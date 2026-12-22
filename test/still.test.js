const Game = require('../src/server/game');
const Constants = require('../src/shared/constants');

let game;
beforeAll(() => { jest.useFakeTimers(); game = new Game(); });

const join = (id) => {
  const got = [];
  const socket = { id, emit: (type, message) => { if (type === Constants.MSG_TYPES.GAME_UPDATE) got.push(JSON.parse(JSON.stringify(message))); } };
  game.addPlayer(socket, id, 'warrior');
  return { got, socket, player: game.players[id] };
};

test('nothing moves on a floor nobody is on, and it catches up when somebody comes', () => {
  const { player } = join('walker');
  const floor = game.floors[2];
  const spots = () => JSON.stringify(floor.entityManager.objects.map(o => [o.x, o.y]));
  const before = spots();
  for (let i = 0; i < 100; i++) game.game_update();
  expect(spots()).toBe(before);
  floor.furnitureManager.objects.filter(o => o.type === 'crate').forEach(o => floor.furnitureManager.remove(o));
  floor.entityManager.objects.slice(0, 5).forEach(o => floor.entityManager.remove(o));
  const left = floor.entityManager.objects.length;
  floor.lastUsed = Date.now() - 10 * 60 * 1000;
  game.playerChangeFloor(player, 2);
  expect(floor.countCrates()).toBe(2);
  expect(floor.entityManager.objects.length - 1).toBeGreaterThanOrEqual(Math.min(left + 5, floor.monsterTarget));
  const then = spots();
  for (let i = 0; i < 100; i++) game.game_update();
  expect(spots()).not.toBe(then);
});

test('a page that puts the changes together has exactly what the full update says', () => {
  const { got, player } = join('watcher');
  let page = {};
  for (let i = 0; i < 300; i++) {
    if (i % 7 === 0) game.handleInput({ id: 'watcher' }, ['up', 'down', 'left', 'right'][i % 4]);
    if (i === 100) game.playerChangeFloor(player, 3);
    if (i === 150) player.takeDamage(1e9);
    if (i === 200) game.playerRespawn(player);
    got.length = 0;
    game.game_update();
    got.forEach((u) => { page = Object.assign({}, page, u, { player: Object.assign({}, page.player, u.player) }); });
    const full = JSON.parse(JSON.stringify(game.createUpdate(player)));
    ['t'].forEach((k) => { delete full[k]; });
    const { t, ...have } = page;
    Object.keys(have.player).forEach((k) => { if (have.player[k] === null) delete have.player[k]; });
    expect(have).toEqual(full);
  }
});
