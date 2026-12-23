const crypto = require('crypto');
const fs = require('fs');
const sqlite3 = require('sqlite3');
const { isGuest, sign, good } = require('./link');
const { makeGrants } = require('./grants');
const { summarise } = require('./earned');
const { makeExchange } = require('./exchange');

// What the YourPath tab in PokeLabyrinth's admin dashboard asks for: who's on, a player's save, linking a guest to an account,
// taking a link back, and the latest errors. Only PokeLabyrinth's server can ask, signed with the secret the two share, and it
// only asks for whoever holds its admin token. Each question works once, for half a minute.
// Links are written down in the same log as scripts/bind-guest.js, so either one can undo the other's.
const LOG = 'bind-log.jsonl';
const KEY = /^(\d{17,20}|pl_[\w:-]{1,64})$/;
const GUEST = /^g_[0-9a-f]{32}$/;
const ANYONE = /^(\d{17,20}|pl_[\w:-]{1,64}|g_[0-9a-f]{32})$/;

// the last errors, as they were printed
const errors = [];
const print = console.error;
console.error = (...args) => {
  errors.push({ at: Date.now(), text: args.map((a) => (a instanceof Error ? a.stack : String(a))).join(' ').slice(0, 600) });
  if (errors.length > 50) errors.shift();
  print(...args);
};

const readLog = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const note = (entry) => fs.appendFileSync(LOG, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, { mode: 0o600 });
// the newest link that hasn't been taken back
const lastLink = (log) => log.filter((e, i) => e.did === 'bind' && !log.slice(i + 1).some((l) => l.discordId === e.discordId && l.did !== 'bind')).pop();

const read = (sql, params) => new Promise((resolve, reject) => {
  const db = new sqlite3.Database('./playerdata.db', sqlite3.OPEN_READONLY);
  db.configure('busyTimeout', 5000);
  db.all(sql, params, (err, rows) => { db.close(); if (err) reject(err); else resolve(rows); });
});
const saved = async (key) => (await read('SELECT * FROM players WHERE discordId = ?', [key]))[0] || null;
const brief = (p) => p && { key: p.discordId || null, name: p.name, level: p.level, job: p.job && p.job.type ? p.job.type : p.job, gold: p.gold };

function makeAdmin({ game, secret, oneAtATime }) {
  const used = new Map();
  const allowed = (header, body, now = Date.now()) => {
    const m = String(header || '').match(/^(\d{13})\.([0-9a-f]{64})$/);
    if (!good(secret) || !m || typeof body !== 'string' || Math.abs(now - Number(m[1])) > 30000) return false;
    if (!crypto.timingSafeEqual(sign(secret, 'yourpath-admin', `${m[1]}.${body}`), Buffer.from(m[2], 'hex'))) return false;
    used.forEach((end, key) => { if (end < now) used.delete(key); });
    if (used.has(m[2])) return false;
    used.set(m[2], now + 70000);
    return true;
  };
  const on = (key) => Object.values(game.players).some((p) => p.discordId === key);

  const grants = makeGrants({ game, saved, oneAtATime });
  // one player, by the key they're saved under, or a guest without one by who's playing
  const whom = ({ key, code, name }) => (ANYONE.test(key || '') ? { key, name } : !key && typeof code === 'string' && code ? { code, name } : null);
  const about = (act) => async (ask) => { const who = whom(ask); return who ? grants[act]({ ...who, list: ask.list }) : { error: 'nobody named' }; };

  const exchange = makeExchange({ game, saved, oneAtATime });
  const acts = {
    // a player's stream has ended, so nobody watches them from it any more (watch.js)
    unwatch({ keys, at }) {
      if (!Array.isArray(keys) || !keys.length || keys.length > 2 || !keys.every(k => KEY.test(k)) || !Number.isFinite(at) || Math.abs(Date.now() - at) > 60000) return { error: 'nobody named' };
      game.watching.end(keys, at);
      return { ok: true };
    },
    // gold to and from PokeLabyrinth, at its cafe's computers (exchange.js)
    purse: exchange.purse,
    swap: exchange.swap,
    // things given and taken away (grants.js)
    person: about('person'),
    grant: about('grant'),
    ungrant: ({ id }) => grants.ungrant({ id: String(id) }),
    async look({ q }) {
      const words = String(q || '').trim().slice(0, 64);
      const log = readLog();
      const last = lastLink(log);
      return {
        up: Math.round(process.uptime()),
        online: Object.values(game.players).map((p) => ({ ...brief(p), code: p.socketId, guest: isGuest(p.discordId), floor: p.floor, dead: !!p.dead })),
        saves: (await read('SELECT COUNT(*) AS n FROM players', []))[0].n,
        found: words ? (await read("SELECT * FROM players WHERE discordId = ? OR instr(lower(name), lower(?)) > 0 ORDER BY level DESC LIMIT 30", [words, words]))
          .map((p) => ({ ...brief(p), guest: isGuest(p.discordId), on: on(p.discordId), stats: p.stats })) : null,
        links: log.slice(-20).reverse().map((e) => ({ at: e.at, did: e.did, key: e.discordId, name: e.guest ? e.guest.name : e.removed ? e.removed.name : null, over: brief(e.before) })),
        undo: last ? { at: last.at, key: last.discordId, name: last.guest.name, back: brief(last.before) } : null,
        errors: errors.slice().reverse(),
      };
    },
    // what people really earn an hour, by level, over the last few days (earned.js)
    async earnings({ days }) {
      const n = Math.min(60, Math.max(1, Math.floor(Number(days)) || 7));
      const since = new Date(Date.now() - (n - 1) * 86400000).toISOString().slice(0, 10);
      const there = await read("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'earned'", []);
      return { days: n, since, list: there.length ? summarise(await read('SELECT * FROM earned WHERE day >= ?', [since])) : [] };
    },
    // whether an account has a character here, before linking a guest to it
    async who({ key }) {
      if (!KEY.test(key)) return { error: 'not an account' };
      return { key, on: on(key), has: brief(await saved(key)) };
    },
    // a guest who isn't playing, by the key they're saved under. The account gets a copy, and theirs stays in their browser,
    // as it does when one who's playing is linked, so an undo has nothing to put back there. Locked in the order a login
    // locks them: the account, then the guest
    linkSaved({ from, name, key, replace }) {
      if (!KEY.test(key)) return { error: "That isn't an account" };
      if (!GUEST.test(from)) return { error: "That isn't a guest" };
      return oneAtATime(key, () => oneAtATime(from, async () => {
        const row = await saved(from);
        const before = await saved(key);
        if (!row || row.name !== name) return { error: "That guest isn't saved there any more. Refresh and look again" };
        if (on(from)) return { error: "They're in the game now. Refresh, and link them from the On now list" };
        if (on(key)) return { error: "That account is in the game now, and would save over this. Have them leave first" };
        if (before && replace !== true) return { error: 'That account already has a character', has: brief(before) };
        note({ did: 'bind', discordId: key, guest: { ...brief(row), key: undefined }, from, before });
        try {
          await game.addOrUpdatePlayer({ ...row, discordId: key });
        } catch (error) {
          note({ did: 'failed', discordId: key });
          throw error;
        }
        return { ok: true, now: brief(await saved(key)) };
      }));
    },
    link({ code, name, key, replace }) {
      if (!KEY.test(key)) return { error: "That isn't an account" };
      return oneAtATime(key, async () => {
        const before = await saved(key);
        // nothing waits from here to the change, so nobody can come or go in between
        const p = Object.values(game.players).find((q) => q.socketId === code);
        if (!p || p.name !== name) return { error: 'They left the game, so nothing changed' };
        if (!isGuest(p.discordId)) return { error: 'They already have an account' };
        if (on(key)) return { error: "That account is in the game now, and would save over this. Have them leave first" };
        if (before && replace !== true) return { error: 'That account already has a character', has: brief(before) };
        note({ did: 'bind', discordId: key, guest: { ...brief(p), key: undefined }, before });
        const had = p.discordId;
        p.discordId = key;
        const socket = game.sockets[p.socketId];
        if (socket && socket.data) socket.data.key = key;
        try {
          await game.addOrUpdatePlayer(p.exportSavedData());
        } catch (error) {
          p.discordId = had;
          if (socket && socket.data) socket.data.key = had;
          note({ did: 'failed', discordId: key });
          throw error;
        }
        return { ok: true, now: brief(await saved(key)) };
      });
    },
    undo({ at }) {
      const last = lastLink(readLog());
      if (!last || last.at !== at) return { error: "That isn't the latest link any more. Refresh and look again" };
      const key = last.discordId;
      return oneAtATime(key, async () => {
        const now = await saved(key);
        if (on(key)) return { error: "They're in the game, and would be saved again when they leave. Undo it once they've left" };
        note({ did: 'undo', discordId: key, removed: now });
        if (last.before) {
          const keys = Object.keys(last.before);
          await game.write((db, done) => db.run(`INSERT OR REPLACE INTO players (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, Object.values(last.before), (err) => done(err)));
        } else await game.write((db, done) => db.run('DELETE FROM players WHERE discordId = ?', [key], (err) => done(err)));
        return { ok: true, now: brief(await saved(key)) };
      });
    },
  };

  return async (req, res) => {
    if (!allowed(req.get('x-yourpath-sign'), req.body)) return res.status(404).end();
    try {
      const ask = JSON.parse(req.body);
      const act = Object.prototype.hasOwnProperty.call(acts, ask.act) && acts[ask.act];
      return res.json(act ? await act(ask) : { error: 'no such thing to ask' });
    } catch (error) {
      console.error('Admin:', error);
      return res.status(500).json({ error: 'YourPath had an error. It is in the list of errors' });
    }
  };
}

module.exports = { makeAdmin };
