const Game = require('../src/server/game');
const Player = require('../src/server/player');
const { Item } = require('../src/server/item');
const { goldAt } = require('../src/server/depths');
const smith = require('../src/server/smith').makeSmith(Item);

let game, p;
beforeAll(() => { jest.useFakeTimers(); game = new Game(); });
beforeEach(() => {
  p = new Player(game, null, 'Tester', 'knight', 12, 12, null);
  p.gold = 1e9;
});
const strength = type => new Item(game, type).getStats().match(/\+(\d+) Str/)[1] * 1;
const bag = (...types) => { p.inventory = types.map(t => [new Item(game, t), 1]); };
const found = type => smith.look(game, p).find(w => w.type === type);
const press = (w, what) => smith.work(game, p, { index: w.index, type: w.type, what, cost: w[what].cost, uses: w[what].usesType });
const types = () => p.inventory.map(([i]) => i.type);

test('sharpening always works, gives what it says and takes what it says', () => {
  bag('excalibur');
  const w = found('excalibur');
  expect([w.strength, w.sharpen.strength]).toEqual([400, 416]);
  expect(press(w, 'sharpen').done).toBeTruthy();
  expect(p.gold).toBe(1e9 - w.sharpen.cost);
  expect(types()).toEqual(['excalibur~0~1']);
  expect(p.inventory[0][0].name).toBe('Excalibur ★1');
  const next = found('excalibur~0~1');
  expect(next.sharpen.strength).toBe(432);
  expect(next.sharpen.cost).toBeGreaterThan(w.sharpen.cost);
});

test('the weapon in hand can be sharpened, and its numbers count at once and once', () => {
  p.removeWeaponStats(p.weapon);
  p.weapon = new Item(game, 'excalibur');
  p.applyWeaponStats(p.weapon);
  const own = p.strength - 400;
  press(found('excalibur'), 'sharpen');
  expect([p.weapon.type, p.strength]).toEqual(['excalibur~0~1', own + 416]);
  p.removeWeaponStats(p.weapon);
  expect(p.strength).toBe(own);
});

test('raising uses up a deeper weapon, and keeps the look, the range and the sharpening', () => {
  bag('excalibur~0~5', 'deep_30', 'deep_30_king');
  const w = found('excalibur~0~5');
  expect(w.raise.usesType).toBe('deep_30');
  press(w, 'raise');
  expect(types().sort()).toEqual(['deep_30_king', 'excalibur~30~5']);
  const up = p.inventory.find(([i]) => i.type === 'excalibur~30~5')[0];
  const plain = new Item(game, 'excalibur');
  expect([up.sprite, up.range, up.name]).toEqual([plain.sprite, plain.range, 'Excalibur (30) ★5']);
  expect(up.strength || strength(up.type)).toBe(w.raise.strength);
});

test('raising never makes a weapon weaker, and a worked one is never used up', () => {
  bag('excalibur', 'deep_10');
  const w = found('excalibur');
  expect(w.raise === null || w.raise.strength > w.strength).toBe(true);
  bag('excalibur', 'deep_30~0~1');
  expect(found('excalibur').raise).toBe(null);
});

test('a deep weapon raised to a floor is as strong as one found there', () => {
  ['', '_king'].forEach(k => [30, 60].forEach((n) => {
    const kind = new Item(game, `deep_12${k}`);
    const same = [...Array(40)].map((_, i) => new Item(game, `deep_${n + i}${k}`)).find(i => i.stat2 === kind.stat2);
    expect(strength(`deep_12${k}~${/\d+/.exec(same.type)[0]}~0`)).toBe(strength(same.type));
  }));
});

test('nothing happens without the gold, or when the price or the weapon has changed', () => {
  bag('excalibur');
  const w = found('excalibur');
  p.gold = w.sharpen.cost - 1;
  expect(press(w, 'sharpen').no).toBeTruthy();
  p.gold = 1e9;
  [{ cost: 1 }, { index: 5 }, { index: 'constructor' }, { type: 'deep_30' }, { what: 'look' }, { what: 'raise' }].forEach((wrong) => {
    expect(smith.work(game, p, { index: w.index, type: w.type, what: 'sharpen', cost: w.sharpen.cost, ...wrong }).no).toBeTruthy();
  });
  expect([p.gold, types()]).toEqual([1e9, ['excalibur']]);
});

test('it sells for what the plain one does, and a save brings it back', () => {
  ['excalibur', 'stinger', 'deep_30_king'].forEach(t => expect(new Item(game, `${t}~60~20`).sellPrice()).toBe(new Item(game, t).sellPrice()));
  const again = new Item(game, new Item(game, 'whip_of_fortune~40~3').type);
  expect(again.getStats()).toBe(new Item(game, 'whip_of_fortune~40~3').getStats());
});

test('the price goes by the deepest floor they have been to', () => {
  bag('excalibur');
  const early = found('excalibur').sharpen.cost;
  p.stats.find(s => s.key === 'highest_floor').count = 60;
  const deep = found('excalibur').sharpen.cost;
  expect(deep).toBeGreaterThan(early);
  expect(Math.abs(deep / (60 * goldAt(60)) - 1)).toBeLessThan(0.05);
});

test('gold from PokeLabyrinth is spent first', () => {
  bag('excalibur');
  p.brought = 100;
  press(found('excalibur'), 'sharpen');
  expect(p.brought).toBe(0); // gold from PokeLabyrinth is spent first
});

test('the menu asks for the list and does the work', () => {
  const said = [];
  const socket = { id: 'smithy', emit: (type, data) => said.push([type, data]) };
  game.players.smithy = p;
  bag('excalibur');
  game.onMenuInput(socket, { type: 'smith-look' });
  const w = said[0][1].list.find(x => x.type === 'excalibur');
  game.onMenuInput(socket, { type: 'smith-work', what: 'sharpen', index: w.index, weapon: w.type, cost: w.sharpen.cost });
  delete game.players.smithy;
  expect(said[1][1].now).toEqual({ type: 'excalibur~0~1', inHand: false });
});
