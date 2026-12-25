const Game = require('../src/server/game');
const Constants = require('../src/shared/constants');
const { Item } = require('../src/server/item');
const { isBossFloor } = require('../src/server/depths');

let game;
let count;
const said = {};
const join = (floor) => {
  const id = `p${count++}`;
  said[id] = [];
  game.addPlayer({ id, emit(type, what) { if (what && what.message) said[id].push(what.message); } }, id, 'knight');
  const p = game.players[id];
  p.hp = p.hpOwn = p.hpMax = 1e9;
  if (floor) game.playerChangeFloor(p, floor);
  return p;
};
const last = p => said[p.socketId][said[p.socketId].length - 1];
const highest = (p, n) => { const s = p.stats.find(x => x.key === 'highest_floor'); if (n) s.count = n; return s.count; };
const boss = floor => game.floors[floor].entityManager.objects.find(o => o.boss);
const exit = (floor) => { let at; game.floors[floor].map.each((t, x, y) => { if (t.type === 'exit') at = [x, y]; }); return at; };
const climb = (p) => { game.entityMoveTo(p, p.floor, ...exit(p.floor)); return p.floor; };
const put = (p, far) => { // so many tiles from the boss, whatever is there
  const b = boss(p.floor);
  game.floors[p.floor].entityManager.move(b.x > 12 ? b.x - far : b.x + far, b.y, p);
};
const kill = (p) => { const b = boss(p.floor); while (!b.dead) { p.strength = 1e12; p.attack(b); } };

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  count = 0;
  game = new Game();
});
afterEach(() => jest.clearAllTimers());

test('the stairs on a boss floor are shut until they beat it, and every other floor is open', () => {
  const p = join();
  for (let n = 1; n < 5; n++) expect(climb(p)).toBe(n + 1);
  expect(last(p)).toMatch(/Beat the .+ King to open the stairs/);
  expect(climb(p)).toBe(5);
  expect(highest(p)).toBe(5);
  kill(p);
  expect(last(p)).toBe('- The stairs to floor 6 are open -');
  expect(climb(p)).toBe(6);
  // for good, whatever else happens
  game.playerChangeFloor(p, 1);
  game.playerChangeFloor(p, 5);
  expect(climb(p)).toBe(6);
  for (let n = 6; n < 10; n++) climb(p);
  expect(climb(p)).toBe(10);
});

test('an Ascension Crystal does not skip one', () => {
  const p = join(10);
  p.inventory = [[new Item(game, 'ascension_crystal'), 1]];
  game.playerUseItem(p, 0, { emit() {} });
  expect(p.floor).toBe(10);
});

test('beating it and leaving before the stairs still counts, after coming back from a save too', () => {
  const p = join(10);
  kill(p);
  const save = { ...p.exportSavedData(), discordId: 'x' };
  game.connectPlayer({ id: 'x', emit() {} }, save);
  const q = game.players.x;
  expect(q.bossBeaten).toBe(10);
  expect(climb(q)).toBe(11);
});

test('a save from before keeps its highest floor, walks freely up to it, and beats a boss only from there', () => {
  [[23, 25], [25, 25], [26, 30], [347, 350]].forEach(([had, stops]) => {
    game = new Game();
    const old = join();
    highest(old, had);
    const save = { ...old.exportSavedData(), discordId: `o${had}`, spot: '[4,3,3,1]' };
    delete save.bossBeaten;
    said[`o${had}`] = [];
    game.connectPlayer({ id: `o${had}`, emit() {} }, save);
    const p = game.players[`o${had}`];
    p.hp = p.hpOwn = p.hpMax = 1e9;
    expect(highest(p)).toBe(had);
    if (had > 100) game.playerChangeFloor(p, 340);
    while (p.floor < stops) { const was = p.floor; expect(climb(p)).toBe(was + 1); }
    expect(climb(p)).toBe(stops);
    expect(highest(p)).toBe(stops);
    kill(p);
    expect(climb(p)).toBe(stops + 1);
  });
});

test('everyone who hit it or stood by gets through, even dead, and nobody else', () => {
  const [killer, dead, healer, far, gone, back] = [1, 2, 3, 4, 5, 6].map(() => join(15));
  const b = boss(15);
  b.hp = b.hpMax = 1e6;
  [dead, gone, back].forEach((p) => { p.strength = 1; p.attack(b); });
  dead.takeDamage(1e10);
  game.game_update();
  game.playerChangeFloor(gone, 3);
  const save = back.exportSavedData();
  game.checkForCharacterUpdateOrRemoval({ id: back.socketId });
  game.connectPlayer({ id: 'again', emit() {} }, { ...save, discordId: 'again' });
  put(healer, 7); put(far, 8); put(game.players.again, 8);
  kill(killer);
  expect([killer, dead, healer, far, gone, game.players.again].map(p => p.bossBeaten)).toEqual([15, 15, 15, 0, 0, 15]);
  game.playerRespawn(dead);
  game.playerChangeFloor(dead, 15);
  expect(climb(dead)).toBe(16);
  expect(climb(far)).toBe(15);
});

test('one that was just beaten is back in 20 seconds for whoever needs it, and in 3 minutes for anybody else', () => {
  const p = join(20);
  kill(p);
  const wait = ms => jest.advanceTimersByTime(ms);
  wait(60 * 1000);
  expect(boss(20)).toBeUndefined();
  wait(Constants.BOSS_RETURN_MS);
  expect(boss(20)).toBeDefined();
  kill(p);
  const late = join(20);
  expect(last(late)).toMatch(/on its way back/);
  expect(climb(late)).toBe(20);
  wait(Constants.BOSS_NEEDED_MS + Constants.MONSTER_REFILL_MS);
  expect(game.floors[20].entityManager.objects.filter(o => o.boss)).toHaveLength(1);
  kill(late);
  // already long enough ago when somebody comes in: it's there, and not next to them
  wait(60 * 1000);
  const later = join(19);
  expect(climb(later)).toBe(20);
  expect(Math.max(Math.abs(boss(20).x - later.x), Math.abs(boss(20).y - later.y))).toBeGreaterThanOrEqual(8);
  expect(last(later)).toMatch(/Beat the/);
});

test('there is a boss on every fifth floor, however deep', () => {
  for (let n = 5; n <= 3000; n += n < 200 ? 5 : 145) {
    expect(isBossFloor(n)).toBe(true);
    game.openFloor(n);
    expect(boss(n).hp).toBeGreaterThan(0);
    expect(Number.isFinite(boss(n).hp)).toBe(true);
    delete game.floors[n];
  }
});
