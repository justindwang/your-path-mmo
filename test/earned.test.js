const fs = require('fs');
const os = require('os');
const path = require('path');
const sqlite3 = require('sqlite3');

// the saves are read from the folder it runs in, so this has one of its own
const home = process.cwd();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'earned-'));
process.chdir(dir);
jest.setTimeout(30000);
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
const Game = require('../src/server/game');
const { Item } = require('../src/server/item');
const { Earned, summarise } = require('../src/server/earned');
afterAll(() => { process.chdir(home); fs.rmSync(dir, { recursive: true }); });

const rows = () => new Promise((resolve, reject) => {
  const db = new sqlite3.Database('./playerdata.db');
  db.all('SELECT * FROM earned', [], (err, r) => { db.close(); if (err) reject(err); else resolve(r); });
});
const socket = (id) => ({ id, emit() {} });
const join = (game, id, key) => { game.addPlayer(socket(id), 'Test', 'knight', key); return game.players[id]; };
const line = (game) => { const [l] = [...game.earned.lines.values()]; return l ? l.n : {}; };

describe('what people earn', () => {
  let game;
  beforeAll(() => { game = new Game(); });
  beforeEach(() => {
    Object.values(game.players).forEach((p) => game.floors[1].entityManager.remove(p));
    game.players = {};
    game.sockets = {};
    game.earned = new Earned();
  });

  test('a drop counts when whoever earned it picks it up, for what it sells for', () => {
    const p = join(game, 'a', '123456789012345678');
    const shard = new Item(game, 'monster_shard');
    game.earned.dropped(p, shard);
    const spot = Array.from({ length: 2500 }, (_, i) => [i % 50, Math.floor(i / 50)]).find(([x, y]) => game.floors[1].map.get(x, y) && game.playerCanMoveTo(p, 1, x, y)); // anywhere free: a spawn can be boxed in
    game.floors[1].itemManager.getFirst(...spot) && game.floors[1].itemManager.remove(game.floors[1].itemManager.getFirst(...spot));
    game.floors[1].itemManager.add(1, spot[0], spot[1], shard);
    game.entityMoveTo(p, 1, ...spot);
    expect(line(game).found).toBe(Math.floor(shard.cost / 2));
    expect(p.inventory.some(([i]) => i.type === 'monster_shard')).toBe(true);
    expect(shard.earnedBy).toBeUndefined();
  });

  test("somebody else's drop, a bought item and a given one don't", () => {
    const p = join(game, 'a', '123456789012345678');
    const other = join(game, 'b', '223456789012345678');
    const shard = new Item(game, 'monster_shard');
    game.earned.dropped(other, shard);
    game.earned.pickedUp(p, shard);
    p.gold = 100000;
    const sword = game.shop.find((i) => i.type === 'excalibur');
    game.playerBuyItem(p, game.shop.findIndex((i) => i.type === 'excalibur'), socket('a'));
    game.playerSellItem(p, p.inventory.findIndex(([i]) => i.type === 'excalibur'), socket('a'));
    expect(line(game)).toMatchObject({ found: 0, sold: sword.sellPrice ? sword.sellPrice() : Math.floor(sword.cost / 2), spent: sword.cost });
  });

  test('sell all counts every one it sold', () => {
    const p = join(game, 'a', '123456789012345678');
    const shard = new Item(game, 'monster_shard');
    p.inventory = [[shard, 7]];
    game.playerSellItem(p, 0, socket('a'), shard.name);
    expect([line(game).sold, p.gold]).toEqual([7 * shard.sellPrice(), 7 * shard.sellPrice()]);
  });

  test('beating a monster and opening a crate mark the drop as theirs', () => {
    const p = join(game, 'a', '123456789012345678');
    p.strength = 1e6;
    let drop = null;
    const add = game.earned.dropped.bind(game.earned);
    game.earned.dropped = (who, item) => { add(who, item); drop = item; };
    for (let i = 0; i < 200 && !drop; i++) p.attack(game.floors[1].entityManager.objects.find((o) => o.type !== 'player'));
    expect(drop.earnedBy).toBe(p.discordId);
    expect(line(game).kills).toBeGreaterThan(0);
    drop = null;
    const crates = () => Object.values(game.floors).flatMap((f) => f.furnitureManager.objects).filter((o) => o.type === 'crate');
    for (let i = 0; i < 50 && !crates().length; i++) game.floors[1].spawnFurniture('crate'); // a map can start with none
    const crate = crates()[0];
    p.floor = crate.floor;
    p.open(crate);
    expect(drop.earnedBy).toBe(p.discordId);
  });

  test('a page is never told who a drop belongs to', () => {
    const p = join(game, 'a', '123456789012345678');
    const shard = new Item(game, 'monster_shard');
    game.earned.dropped(p, shard);
    game.floors[1].itemManager.add(1, p.x, p.y, shard);
    expect(JSON.stringify(game.createUpdate(p))).not.toContain('123456789012345678');
  });

  test('time stops counting a minute after the last key', () => {
    let now = 1e12;
    const e = new Earned(() => now);
    const p = { discordId: 'g_1', level: 12, floor: 2 };
    e.second([p]);
    e.acted(p);
    for (let i = 0; i < 300; i++) { e.second([p]); now += 1000; }
    expect([...e.lines.values()][0].n.seconds).toBe(60);
    expect([...e.lines.values()][0].at).toEqual(['2001-09-09', 'g_1', 10, 2]);
  });

  test('nobody without a save is counted', () => {
    const p = join(game, 'a');
    game.earned.add(p, 'kills');
    expect(game.earned.lines.size).toBe(0);
  });

  test("it's written down, added to, and kept when writing fails", async () => {
    const p = join(game, 'a', '123456789012345678');
    game.earned.add(p, 'found', 5);
    await game.earned.save((t) => game.write(t));
    game.earned.add(p, 'found', 7);
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
    await game.earned.save(() => Promise.reject(new Error('no disk')));
    quiet.mockRestore();
    game.earned.add(p, 'found', 1);
    await game.earned.save((t) => game.write(t));
    expect(await rows()).toMatchObject([{ who: '123456789012345678', band: 0, floor: 1, found: 13 }]);
  });
});

test('an hour is worked out from the time played, and short visits are left out', () => {
  const row = (who, seconds, found, floor = 1) => ({ day: 'd', who, band: 10, floor, seconds, found, sold: 0, spent: 0, kills: 10, deaths: 0 });
  expect(summarise([row('a', 1800, 100), row('a', 1800, 300, 2), row('b', 3600, 1000), row('c', 600, 50), row('d', 30, 9999)]))
    .toMatchObject([{ band: 10, players: 3, hours: 2.2, middle: 400, most: 1000, floor: 2 }]);
});
