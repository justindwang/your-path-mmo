const Game = require('../src/server/game');
const { attackTicks } = require('../src/shared/stats');
const { RENDER_SIZE, TILE_SIZE } = require('../src/shared/constants');

// Holding the mouse sends an attack many times a second, so the server has to be what keeps the pace
test('asking to attack every tick hits no faster than the weapon allows', () => {
  jest.useFakeTimers();
  const game = new Game();
  const socket = { id: 'me', emit() {} };
  game.addPlayer(socket, 'Me', 'knight');
  const player = game.players.me;
  const { entityManager } = game.floors[player.floor];
  const dummy = { type: 'dummy', x: player.x + 1, y: player.y };
  jest.spyOn(entityManager, 'getFirst').mockReturnValue(dummy);
  const attack = jest.spyOn(player, 'attack').mockReturnValue(true);
  const half = Math.floor(RENDER_SIZE * 0.5);
  const at = { x: (half + 1.5) * TILE_SIZE, y: (half + 0.5) * TILE_SIZE };
  const TICKS = 600;
  for (let i = 0; i < TICKS; i++) {
    for (let n = 0; n < 5; n++) game.handleMouseMapInput(socket, at);
    player.update();
  }
  const most = TICKS / attackTicks(player.agility);
  expect(attack.mock.calls.length).toBeGreaterThan(most * 0.9);
  expect(attack.mock.calls.length).toBeLessThanOrEqual(Math.ceil(most) + 1);
});
