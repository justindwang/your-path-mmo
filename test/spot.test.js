const Game = require('../src/server/game');
const Player = require('../src/server/player');
const { SAFE } = require('../src/server/travel');

let game;
let count = 0;
const join = (save) => {
  const id = `back${count++}`;
  game.connectPlayer({ id, emit() {} }, { ...save, discordId: id });
  return game.players[id];
};
const at = p => [p.floor, p.x, p.y];
let me;
let save;

beforeAll(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  game = new Game();
  game.addPlayer({ id: 'me', emit() {} }, 'Me', 'knight', 'me');
  me = game.players.me;
});
beforeEach(() => {
  game.playerChangeFloor(me, 7);
  save = me.exportSavedData();
  game.floors[7].entityManager.remove(me);
});

test('comes back to the floor and tile they left, after a restart too', () => {
  const was = at(me);
  expect(at(join(save))).toEqual(was);
  const other = new Game();
  other.connectPlayer({ id: 'again', emit() {} }, save);
  const p = other.players.again;
  expect(p.floor).toBe(7);
  expect(other.floors[7].entityManager.getFirst(p.x, p.y)).toBe(p);
  expect(other.floors[7].map.get(p.x, p.y).name).toBe('Floor');
});

test('somebody on their tile puts them on the closest free one', () => {
  const [floor, x, y] = at(join(save));
  const p = join(save);
  expect(p.floor).toBe(floor);
  expect([p.x, p.y]).not.toEqual([x, y]);
  expect(game.floors[7].map.get(p.x, p.y).name).toBe('Floor');
  expect(Math.hypot(p.x - x, p.y - y)).toBeLessThan(6);
});

test('not next to a boss when their tile is taken', () => {
  game.openFloor(5);
  const boss = game.floors[5].entityManager.objects.find(o => o.boss);
  const p = join({ ...save, spot: JSON.stringify([5, boss.x, boss.y]) });
  expect(p.floor).toBe(5);
  expect(Math.max(Math.abs(boss.x - p.x), Math.abs(boss.y - p.y))).toBeGreaterThanOrEqual(SAFE);
});

test('beside a boss only when that is where they left it, not when new floors put one there', () => {
  game.openFloor(10);
  const boss = game.floors[10].entityManager.objects.find(o => o.boss);
  const [x, y] = [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1]].map(([a, b]) => [boss.x + a, boss.y + b])
    .find(([a, b]) => game.floors[10].map.get(a, b).name === 'Floor' && !game.getObjectsAtPostion(10, a, b).length);
  const p = join({ ...save, spot: JSON.stringify([10, x, y, game.madeAt - 1]) });
  expect(Math.max(Math.abs(boss.x - p.x), Math.abs(boss.y - p.y))).toBeGreaterThanOrEqual(SAFE);
  expect(at(join({ ...save, spot: JSON.stringify([10, x, y, game.madeAt]) }))).toEqual([10, x, y]);
});

test('floor 1 for the dead, for older saves, and for a spot that makes no sense', () => {
  me.dead = true;
  expect(me.exportSavedData().spot).toBe(null);
  me.dead = false;
  expect(join({ ...save, hp: 0 }).floor).toBe(1);
  [undefined, null, '', 'x', '[]', '[0,3,3]', '[1.5,3,3]', '[1,-4,900]', '{"a":1}'].forEach(spot => expect(join({ ...save, spot }).floor).toBe(1));
});

test("an admin changing somebody who isn't playing leaves their spot alone", () => {
  const p = new Player(game, null, save.name, save.job, 0, 0, 'me');
  p.loadSavedData(save);
  expect(p.exportSavedData().spot).toBe(save.spot);
});
