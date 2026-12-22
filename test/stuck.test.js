const Game = require('../src/server/game');
const { Item } = require('../src/server/item');

let game;
let walker;
let other;
const socket = id => ({ id, emit() {} });
const list = () => game.floors[4].entityManager.objects;
const ticks = (n) => { for (let i = 0; i < n; i++) game.game_update(); };
// everyone the floor's tiles show, which is who can be seen and hit
const onTiles = () => { const all = []; game.floors[4].entityManager.map.each(here => all.push(...here)); return all; };
// on a tile with room to walk both ways, and the last one on the floor to have moved
const step = () => {
  const way = ['up', 'down', 'left', 'right'].find((d) => {
    const [x, y] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d];
    return walker.canMoveTo(walker.x + x, walker.y + y) && game.floors[4].map.get(walker.x + x, walker.y + y).type !== 'exit';
  });
  walker.currMoveCd = 0;
  walker.queueMove(way);
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  game = new Game();
  ['walker', 'other'].forEach(id => game.addPlayer(socket(id), id, 'knight'));
  ({ walker, other } = game.players);
  [walker, other].forEach(p => game.playerChangeFloor(p, 4));
  other.takeDamage(1e6);
  ticks(1);
  expect(list()).not.toContain(other); // the dead are taken off the floor
  walker.hp = walker.hpMax = 1e6;
  step();
  expect(list()[list().length - 1]).toBe(walker);
});

const canStillWalk = () => {
  expect(list()).toContain(walker);
  expect(walker.currMoveCd).toBeGreaterThan(0);
  ticks(20);
  expect(walker.currMoveCd).toBeLessThanOrEqual(0);
  expect(onTiles().filter(o => !list().includes(o))).toEqual([]);
};

test('somebody respawning leaves everyone else on that floor able to walk', () => {
  game.handleMenuInput(socket('other'), { type: 'respawn' });
  expect(other.floor).toBe(1);
  canStillWalk();
});

test('so does somebody leaving while dead', () => {
  game.checkForCharacterUpdateOrRemoval(socket('other'));
  expect(game.players.other).toBeUndefined();
  canStillWalk();
});

test('somebody brought back where they fell can walk too', () => {
  const type = Object.keys(require('../src/server/item').ITEM_TYPES).find(t => new Item(game, t).group === 'revive');
  other.inventory = [[new Item(game, type), 1]];
  game.playerUseItem(other, 0, socket('other'));
  expect(other.dead).toBe(false);
  expect(list().filter(o => o === other)).toHaveLength(1);
  other.hp = other.hpMax = 1e6;
  other.currMoveCd = 5;
  ticks(10);
  expect(other.currMoveCd).toBeLessThanOrEqual(0);
});
