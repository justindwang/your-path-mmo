const Game = require('../src/server/game');
const { priceOf, CAST_TICKS, SAFE } = require('../src/server/travel');

let game;
let player;
const sock = { id: 'far', said: [], emit(type, what) { this.said.push(what); } };
const list = () => { game.handleMenuInput(sock, { type: 'travel-look' }); return sock.said[sock.said.length - 1]; };
const go = floor => game.handleMenuInput(sock, { type: 'travel-go', floor, cost: priceOf(floor) });
const wait = (ticks) => { for (let i = 0; i < ticks; i++) game.game_update(); };
const alone = () => game.floors[player.floor].entityManager.objects.filter(o => o !== player).forEach(o => game.floors[player.floor].entityManager.remove(o));

beforeAll(() => {
  jest.useFakeTimers();
  game = new Game();
  game.addPlayer(sock, 'Far', 'knight');
  player = game.players.far;
});
beforeEach(() => {
  game.playerChangeFloor(player, 2);
  player.stats.find(s => s.key === 'highest_floor').count = 23;
  player.gold = 100000;
  player.travel = null;
  player.dead = false;
  player.hp = player.hpMax;
  alone();
  sock.said.length = 0;
});

test('lists floor 1 and every fifth floor they have reached, and deeper ones cost more', () => {
  const floors = list();
  expect(floors.map(f => f.floor)).toEqual([1, 5, 10, 15, 20]);
  floors.slice(1).forEach((f, i) => expect(f.cost).toBeGreaterThan(floors[i].cost));
  game.playerChangeFloor(player, 10);
  expect(list().map(f => f.floor)).toEqual([1, 5, 15, 20]);
});

test('takes them there after standing still, away from the boss, and only then takes the gold', () => {
  go(20);
  wait(CAST_TICKS - 1);
  expect([player.floor, player.gold]).toEqual([2, 100000]);
  wait(1);
  expect([player.floor, player.gold, player.travel]).toEqual([20, 100000 - priceOf(20), null]);
  for (let i = 0; i < 20; i++) {
    game.playerChangeFloor(player, 20, SAFE);
    const boss = game.floors[20].entityManager.objects.find(o => o.boss);
    expect(Math.max(Math.abs(boss.x - player.x), Math.abs(boss.y - player.y))).toBeGreaterThanOrEqual(SAFE);
  }
});

test('a hit or a step stops it, and costs nothing', () => {
  go(10);
  wait(5);
  player.takeDamage(1);
  wait(CAST_TICKS);
  expect([player.floor, player.gold, player.travel]).toEqual([2, 100000, null]);
  expect(sock.said.some(s => /got hit/.test(s.message))).toBe(true);
  go(10);
  const f = game.floors[2];
  const [x, y] = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [player.x + a, player.y + b]).find(([a, b]) => player.canMoveTo(a, b)) || [player.x, player.y];
  f.entityManager.move(x, y, player);
  wait(CAST_TICKS);
  expect([player.floor, player.gold]).toEqual([2, 100000]);
});

test('nowhere they have not been, nothing they cannot pay for, and not when dead', () => {
  [25, 7, 0, -5, 1.5, '20', null, undefined, 1e9].forEach((floor) => { game.handleMenuInput(sock, { type: 'travel-go', floor, cost: 1 }); expect(player.travel).toBe(null); });
  game.handleMenuInput(sock, { type: 'travel-go', floor: 20, cost: 1 });
  expect(player.travel).toBe(null);
  player.gold = priceOf(20) - 1;
  go(20);
  expect(player.travel).toBe(null);
  player.gold = priceOf(20);
  go(20);
  player.gold = 0; // spent while it worked
  wait(CAST_TICKS);
  expect([player.floor, player.gold]).toEqual([2, 0]);
  player.gold = 100000;
  player.dead = true;
  go(20);
  expect(player.travel).toBe(null);
});

test('every fifth floor costs more than the one before, however deep', () => {
  expect(priceOf(1)).toBe(50);
  expect(priceOf(5)).toBeGreaterThan(priceOf(1));
  for (let n = 10; n <= 5000; n += 5) expect(priceOf(n)).toBeGreaterThan(priceOf(n - 5));
  // but by less and less: the first fifty floors past 20 add more than the next fifty
  expect(priceOf(70) - priceOf(20)).toBeGreaterThan(priceOf(120) - priceOf(70));
});
