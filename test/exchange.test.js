const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const sqlite3 = require('sqlite3');

// the saves are read from the folder it runs in, so this has one of its own
const home = process.cwd();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exchange-'));
process.chdir(dir);
jest.setTimeout(30000);
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'Date'] });
const Game = require('../src/server/game');
const { Item } = require('../src/server/item');
const { makeAdmin } = require('../src/server/admin');
const { sign } = require('../src/server/link');
afterAll(() => { process.chdir(home); fs.rmSync(dir, { recursive: true }); });

const KEY = '123456789012345678';
const SECRET = 's'.repeat(40);
const sql = (text, params = []) => new Promise((resolve, reject) => {
  const db = new sqlite3.Database('./playerdata.db');
  db.all(text, params, (err, r) => { db.close(); if (err) reject(err); else resolve(r); });
});
const busy = new Map();
const oneAtATime = (key, task) => { const run = (busy.get(key) || Promise.resolve()).then(task); busy.set(key, run.catch(() => {})); return run; };
const id = () => crypto.randomBytes(16).toString('hex');

let game, ask;
beforeAll(() => { game = new Game(); });
beforeEach(async () => {
  process.env.YOURPATH_EXCHANGE = 'on';
  Object.keys(game.players).forEach(leave);
  const admin = makeAdmin({ game, secret: SECRET, oneAtATime });
  ask = (what, secret = SECRET) => new Promise((resolve) => {
    const at = Date.now(), body = JSON.stringify({ ...what, once: id() });
    const res = { code: 200, status(c) { this.code = c; return this; }, end() { resolve(this.code); }, json(j) { resolve(this.code === 200 ? j : this.code); } };
    admin({ body, get: () => `${at}.${sign(secret, 'yourpath-admin', `${at}.${body}`).toString('hex')}` }, res);
  });
  const p = join('seed');
  const columns = Object.keys(p.exportSavedData());
  await sql('DROP TABLE IF EXISTS players');
  await sql('DROP TABLE IF EXISTS swaps');
  await sql(`CREATE TABLE players (${columns.map((c) => (c === 'discordId' ? 'discordId TEXT PRIMARY KEY' : c)).join(', ')})`);
  leave('seed');
});
const socket = (sid, data = {}) => ({ id: sid, data, emit() {} });
const join = (sid, key = KEY, data = {}) => { game.addPlayer(socket(sid, data), 'Test', 'knight', key); return game.players[sid]; };
const leave = (sid) => { const p = game.players[sid]; game.floors[p.floor].entityManager.remove(p); delete game.players[sid]; delete game.sockets[sid]; };
const row = async () => (await sql('SELECT gold, brought FROM players WHERE discordId = ?', [KEY]))[0];
const pickUp = (p, mark = p) => {
  const item = new Item(game, 'coin_stash');
  if (mark) game.earned.dropped(mark, item);
  const [x, y] = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [p.x + a, p.y + b]).find(([a, b]) => game.playerCanMoveTo(p, 1, a, b) && game.floors[1].map.get(a, b).type !== 'exit');
  const there = game.floors[1].itemManager.getFirst(x, y);
  if (there) game.floors[1].itemManager.remove(there);
  game.floors[1].itemManager.add(1, x, y, item);
  game.entityMoveTo(p, 1, x, y);
  return Math.floor(item.cost / 2);
};

test("all their gold can go, however they got it and from before this opened, but not what came from there", async () => {
  const p = join('a');
  const old = { ...p.exportSavedData(), gold: 700 };
  delete old.brought; // a save from before
  p.loadSavedData(old);
  p.earnGold(300);
  pickUp(p);
  expect((await ask({ act: 'purse', keys: [KEY] })).can).toBe(1000);
  expect(await ask({ act: 'swap', id: id(), key: KEY, gold: 400 })).toEqual({ ok: true });
  expect(await ask({ act: 'purse', keys: [KEY] })).toMatchObject({ gold: 1400, can: 1000 });
  await game.saveEveryone();
  expect(await row()).toEqual({ gold: 1400, brought: 400 });
});

test('taking gold from somebody playing, once however often it is asked', async () => {
  const p = join('a');
  p.gold = 1000; p.brought = 400;
  expect(await ask({ act: 'purse', keys: [KEY, 'pl_x'] })).toMatchObject({ key: KEY, gold: 1000, can: 600, level: 1 });
  const swap = { act: 'swap', id: id(), key: KEY, gold: -400 };
  expect(await Promise.all([ask(swap), ask(swap), ask(swap)])).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
  expect([p.gold, p.brought]).toEqual([600, 400]);
  expect(await row()).toEqual({ gold: 600, brought: 400 });
  await game.saveEveryone();
  expect(await row()).toEqual({ gold: 600, brought: 400 });
});

test("a no stays a no, even once they'd have enough", async () => {
  const p = join('a');
  p.gold = 1000; p.brought = 900;
  const swap = { act: 'swap', id: id(), key: KEY, gold: -400 };
  expect((await ask(swap)).no).toBeTruthy();
  p.brought = 0;
  expect((await ask(swap)).no).toBeTruthy();
  expect(p.gold).toBe(1000);
  expect((await ask({ act: 'swap', id: id(), key: 'pl_nobody', gold: 50 })).no).toBeTruthy();
});

test("somebody who isn't on, and gold coming in can't go back out", async () => {
  const p = join('a');
  p.gold = 100;
  await game.addOrUpdatePlayer(p.exportSavedData());
  leave('a');
  expect(await ask({ act: 'swap', id: id(), key: KEY, gold: 900 })).toEqual({ ok: true });
  expect(await row()).toEqual({ gold: 1000, brought: 900 });
  expect((await ask({ act: 'swap', id: id(), key: KEY, gold: -101 })).no).toBeTruthy();
  expect(await ask({ act: 'swap', id: id(), key: KEY, gold: -100 })).toEqual({ ok: true });
  expect(await row()).toEqual({ gold: 900, brought: 900 });
});

test("gold from there is spent first, and what's spent can't be made good with more of it", async () => {
  const p = join('a');
  p.gold = 100;
  expect(await ask({ act: 'swap', id: id(), key: KEY, gold: 400 })).toEqual({ ok: true });
  const buy = (cost) => { game.shop[0] = Object.assign(Object.create(Object.getPrototypeOf(game.shop[0])), game.shop[0], { cost }); game.playerBuyItem(p, 0, socket('a')); };
  buy(350);
  expect([p.gold, p.brought]).toEqual([150, 50]);
  buy(120);
  expect([p.gold, p.brought]).toEqual([30, 0]);
  expect(await ask({ act: 'swap', id: id(), key: KEY, gold: 400 })).toEqual({ ok: true });
  expect((await ask({ act: 'swap', id: id(), key: KEY, gold: -31 })).no).toBeTruthy();
});

test('a write that fails changes nothing, and asking again works', async () => {
  const p = join('a');
  p.gold = 1000;
  const swap = { act: 'swap', id: id(), key: KEY, gold: -400 };
  await ask({ act: 'purse', keys: [KEY] });
  const write = game.write.bind(game);
  let n = 0;
  const spy = jest.spyOn(game, 'write').mockImplementation((task) => (++n === 2 ? Promise.reject(new Error('no disk')) : write(task))); // the save goes through, the swap doesn't
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  expect(await ask(swap)).toBe(500);
  quiet.mockRestore();
  spy.mockRestore();
  expect([p.gold, p.brought]).toEqual([1000, 0]);
  expect(await ask(swap)).toEqual({ ok: true });
  expect([p.gold, p.brought]).toEqual([600, 0]);
});

test('off, unsigned or made up, nothing moves', async () => {
  const p = join('a');
  p.gold = 1000;
  const swap = { act: 'swap', id: id(), key: KEY, gold: -400 };
  expect(await ask(swap, 'x'.repeat(40))).toBe(404);
  for (const bad of [{ gold: 1.5 }, { gold: 0 }, { gold: '5' }, { gold: -1e13 }, { id: 'x' }, { key: `g_${'a'.repeat(32)}` }]) expect((await ask({ ...swap, ...bad })).error).toBeTruthy();
  process.env.YOURPATH_EXCHANGE = 'off';
  expect((await ask(swap)).error).toBeTruthy();
  expect((await ask({ act: 'purse', keys: [KEY] })).error).toBeTruthy();
  expect(p.gold).toBe(1000);
});

test('a file switches it off at once, and a swap that was halfway finishes once it is gone', async () => {
  const p = join('a');
  p.gold = 1000;
  const swap = { act: 'swap', id: id(), key: KEY, gold: -400 };
  fs.writeFileSync('exchange.off', '');
  try {
    expect((await ask({ act: 'purse', keys: [KEY] })).error).toBeTruthy();
    const said = await ask(swap); // neither a yes nor a no, so PokeLabyrinth keeps it and asks again
    expect([said.ok, said.no, p.gold]).toEqual([undefined, undefined, 1000]);
  } finally { fs.unlinkSync('exchange.off'); }
  expect(await ask(swap)).toEqual({ ok: true });
  expect(p.gold).toBe(600);
});

test('the dashboard can ask what people earn', async () => {
  expect(await ask({ act: 'earnings', days: 7 })).toMatchObject({ days: 7, list: [] });
});
