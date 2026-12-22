#!/usr/bin/env node
// Gives a guest who's playing right now a Discord account, so their character is saved, without restarting the game.
// Run it on the server, in the project folder. Nothing changes until you type the guest's name to confirm.
//
//   node scripts/bind-guest.js                      who's on, and which of them are guests
//   node scripts/bind-guest.js <guest> <discordId>  bind one. <guest> is the short code from the list
//   node scripts/bind-guest.js undo                 take back the last one, once that player has left
//
// It only works while the guest is still in the game.
// A Discord account that already has a character is refused, unless you add --replace. What was there is kept in the
// log (bind-log.jsonl, which git ignores), and undo puts it back.
//
// How: it asks the running game to open Node's inspector (this machine only), sets the id on that one player, saves
// them the way the game does, and closes the inspector again.
const { execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');
const readline = require('readline');
const sqlite3 = require('sqlite3');
const { WebSocket } = require('ws');

const args = process.argv.slice(2);
const replace = args.includes('--replace');
const [who, discordId] = args.filter((a) => !a.startsWith('--'));
const stop = (message) => { throw new Error(message); };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function gamePid() {
  const pids = execFileSync('ps', ['-axo', 'pid=,args='], { encoding: 'utf8' }).split('\n')
    .map((l) => l.trim().match(/^(\d+)\s+\S*node\S*\s+(?:\S*\/)?src\/server\/server\.js(?:\s|$)/)).filter(Boolean).map((m) => Number(m[1]));
  if (pids.length !== 1) stop(pids.length ? `Found ${pids.length} games running, so stopped` : "Couldn't find the game running here");
  return pids[0];
}

const targets = () => new Promise((resolve) => {
  http.get({ host: '127.0.0.1', port: 9229, path: '/json/list', timeout: 2000 }, (res) => {
    let body = '';
    res.on('data', (d) => { body += d; });
    res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { resolve(null); } });
  }).on('error', () => resolve(null));
});

async function attach(pid) {
  if (await targets()) stop('Something is already being debugged on this machine (port 9229), so stopped');
  process.kill(pid, 'SIGUSR1');
  let list = null;
  for (let i = 0; i < 30 && !list; i++) { await wait(100); list = await targets(); }
  if (!list || !list[0]) stop("The game didn't open its inspector");
  const ws = new WebSocket(list[0].webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  let n = 0;
  const waiting = new Map();
  ws.on('message', (raw) => { const m = JSON.parse(raw); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++n;
    const timer = setTimeout(() => reject(new Error(`No answer from the game (${method})`)), 10000);
    waiting.set(id, (m) => {
      clearTimeout(timer);
      const bad = m.error || (m.result && m.result.exceptionDetails);
      if (bad) reject(new Error((bad.exception && bad.exception.description) || bad.message || bad.text)); else resolve(m.result);
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const value = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  const close = async () => {
    await value("void setTimeout(() => process.mainModule.require('inspector').close(), 50)").catch(() => {});
    ws.terminate();
    for (let i = 0; i < 20 && await targets(); i++) await wait(100);
    if (await targets()) console.error("The game's inspector is still open on this machine (port 9229). It closes when the game restarts");
  };
  try {
    if (await value('process.pid') !== pid) stop('That inspector belongs to another program, so stopped');
    const cwd = await value('process.cwd()');
    const proto = await send('Runtime.evaluate', { expression: "process.mainModule.require('./game.js').prototype" });
    const found = await send('Runtime.queryObjects', { prototypeObjectId: proto.result.objectId });
    // calls fn(games, ...args) inside the game
    const inGame = async (fn, ...rest) => (await send('Runtime.callFunctionOn', {
      objectId: found.objects.objectId, functionDeclaration: `function (...a) { const game = this.find((g) => g.players); return (${fn})(game, ...a); }`,
      arguments: rest.map((v) => ({ value: v })), returnByValue: true, awaitPromise: true,
    })).result.value;
    return { cwd, inGame, close };
  } catch (error) {
    await close();
    throw error;
  }
}

const everyone = (game) => Object.values(game.players).map((p) => ({
  socketId: p.socketId, name: p.name, level: p.level, job: p.job.type, gold: p.gold, floor: p.floor, discordId: p.discordId && !p.discordId.startsWith('g_') ? p.discordId : null,
}));
const code = (p) => p.socketId.slice(0, 6);
const about = (p) => `${JSON.stringify(p.name)}, level ${p.level} ${p.job}, ${p.gold} gold`;

const ask = (question) => new Promise((resolve) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let done = false;
  rl.question(question, (answer) => { done = true; rl.close(); resolve(answer); });
  rl.on('close', () => done || resolve(''));
});

const database = (cwd) => {
  const file = path.join(cwd, 'playerdata.db');
  const db = new sqlite3.Database(file, sqlite3.OPEN_READWRITE);
  db.configure('busyTimeout', 5000);
  const call = (method, sql, params) => new Promise((resolve, reject) => db[method](sql, params, (err, row) => (err ? reject(err) : resolve(row))));
  return { saved: (id) => call('get', 'SELECT * FROM players WHERE discordId = ?', [id]), run: (sql, params) => call('run', sql, params), close: () => db.close() };
};

const readLog = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const note = (file, entry) => fs.appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, { mode: 0o600 });

async function bind({ cwd, inGame }, log) {
  if (!/^\d{17,20}$/.test(discordId)) stop("That isn't a Discord ID. It's 17 to 20 digits (in Discord: Developer Mode on, right click them, Copy User ID)");
  const on = await inGame(everyone);
  const picked = on.filter((p) => p.socketId.startsWith(who) && who.length >= 4);
  if (picked.length !== 1) stop(picked.length ? 'More than one player matches that code' : "Nobody in the game has that code. Run it with nothing after it to see who's on");
  const guest = picked[0];
  if (guest.discordId) stop(`${about(guest)} already has an account (${guest.discordId})`);
  if (on.some((p) => p.discordId === discordId)) stop("That Discord account is in the game now. They'd write over this when they leave, so have them leave first");
  const db = database(cwd);
  try {
    const before = await db.saved(discordId);
    if (before && !replace) stop(`Discord account ${discordId} already has a character: ${about(before)}. Add --replace to put the guest there instead`);
    console.log(`\nGuest:    ${about(guest)}, on floor ${guest.floor}\nDiscord:  ${discordId}${before ? `\n\nWARNING:  this replaces the character that account has now: ${about(before)}` : ' (no character yet)'}\n`);
    if ((await ask("Type the guest's name to bind them, or anything else to stop: ")).trim() !== guest.name.trim()) return console.log('Nothing changed.');
    // written down before anything changes, so there's always a way back
    note(log, { did: 'bind', discordId, guest, before: before || null });
    await inGame(async (game, socketId, id) => {
      const p = game.players[socketId];
      if (!p) throw new Error('They left before you confirmed, so nothing changed');
      if (p.discordId && !p.discordId.startsWith('g_')) throw new Error('They have an account now, so nothing changed');
      if (Object.values(game.players).some((q) => q.discordId === id)) throw new Error('That Discord account just joined, so nothing changed');
      const had = p.discordId;
      p.discordId = id;
      try { await game.addOrUpdatePlayer(p.exportSavedData()); } catch (e) { p.discordId = had; throw e; }
    }, guest.socketId, discordId).catch((e) => { note(log, { did: 'failed', discordId }); throw e; });
    const after = await db.saved(discordId);
    if (!after || after.name !== guest.name) stop('The save is not there after binding. Check bind-log.jsonl');
    console.log(`Done. ${about(after)} is saved to ${discordId}. They can keep playing, and next time they log in with Discord.`);
  } finally { db.close(); }
}

async function undo({ cwd, inGame }, log) {
  const all = readLog(log);
  const last = all.filter((e, i) => e.did === 'bind' && !all.slice(i + 1).some((l) => l.discordId === e.discordId && l.did !== 'bind')).pop();
  if (!last) return console.log("There's nothing to undo.");
  const online = async () => (await inGame(everyone)).some((p) => p.discordId === last.discordId);
  if (await online()) stop("They're in the game now, and would be saved again when they leave. Undo it once they've left");
  const db = database(cwd);
  try {
    const now = await db.saved(last.discordId);
    console.log(`\nDiscord ${last.discordId} has: ${now ? about(now) : 'nothing'}\nAfter:   ${last.before ? about(last.before) : 'no character'}\n`);
    if ((await ask('Type undo to go ahead, or anything else to stop: ')).trim() !== 'undo') return console.log('Nothing changed.');
    if (await online()) stop('They just joined, so nothing changed');
    note(log, { did: 'undo', discordId: last.discordId, removed: now || null });
    if (last.before) {
      const keys = Object.keys(last.before);
      await db.run(`INSERT OR REPLACE INTO players (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, Object.values(last.before));
    } else await db.run('DELETE FROM players WHERE discordId = ?', [last.discordId]);
    console.log('Undone. What was taken off is in the log.');
  } finally { db.close(); }
}

(async () => {
  if (who && who !== 'undo' && !discordId) stop('Give it a guest and a Discord ID, or nothing to see who is on');
  const game = await attach(gamePid());
  try {
    const log = path.join(game.cwd, 'bind-log.jsonl');
    if (!who) {
      const on = await game.inGame(everyone);
      if (!on.length) console.log("Nobody's in the game.");
      on.forEach((p) => console.log(`${code(p)}  ${!p.discordId ? 'GUEST  ' : p.discordId.startsWith('pl_') ? 'PokeLab' : 'Discord'}  ${about(p)}, floor ${p.floor}`));
    } else if (who === 'undo') await undo(game, log);
    else await bind(game, log);
  } finally { await game.close(); }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
