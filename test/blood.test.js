global.setInterval = () => 0; // the game's own clocks would keep the test open
const Game = require('../src/server/game');
const { fromString } = require('../src/shared/util');

test('a long fight leaves a stain, not a red floor', () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  const game = new Game();
  const map = game.floors[1].map;
  const tile = map.get(10, 10);
  tile.clean('rgb(60, 140, 20)');
  game.splatter(1, 10, 10, 0.1);
  const once = tile.bgColor;
  for (let i = 0; i < 500; i++) game.splatter(1, 10, 10, 0.1);
  const most = fromString(tile.bgColor);
  expect(once).not.toBe('rgb(60, 140, 20)');
  expect(tile.bgColor).not.toBe(once);
  expect(most[0]).toBeLessThan(90);
  expect(most[1]).toBeGreaterThan(most[0]); // still grass
  game.splatter(1, 10, 10, 0.1);
  expect(fromString(tile.bgColor)).toEqual(most);
  map.bloodCd = 0;
  map.update();
  expect(tile.blood).toBe(0);
  expect(tile.bgColor).toBe(tile.cleanColor);
});
