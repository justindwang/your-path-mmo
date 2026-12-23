const crypto = require('crypto');
const { sign, makeChecker } = require('../src/server/link');
const { Watching, makeWatchChecker, inLane, whoIs, LASTS } = require('../src/server/watch');
const Constants = require('../src/shared/constants');
const { WATCH, GAME_UPDATE } = Constants.MSG_TYPES;

const SECRET = 's'.repeat(40);
const KEY = '123456789012345678';
const random = () => crypto.randomBytes(16).toString('hex');
// as PokeLabyrinth makes them
const pass = (key = KEY, { secret = SECRET, label = 'yourpath-watch', until = Date.now() + 30000, also = '0' } = {}) => {
  const body = `${whoIs(secret, key)}.${also}.${until}.${random()}`;
  return `${body}.${sign(secret, label, body).toString('hex')}`;
};
const loginPass = () => {
  const body = `ab12.${KEY}.${Date.now() + 60000}.${random()}`;
  return `${body}.${sign(SECRET, 'yourpath-link', body).toString('hex')}`;
};
const page = () => ({ connected: true, data: {}, heard: [], emit(type, m) { this.heard.push([type, m]); }, got(type) { return this.heard.filter(([t]) => t === type).map(([, m]) => m); } });

const empty = () => [...Array(10)].map(() => Array(10));
const everything = () => ({ gold: 4321, inventory: [{ name: 'Potion', sprite: 'potion.png', rank: 'F', amount: 5, cost: 777 }], stats: [1], statPoints: 3, strength: 9 });
const update = (more = {}) => {
  const sprites = empty();
  sprites[5][5] = { sprite: 'me.png', name: 'Hero', hp: 5, hpMax: 9, socketId: 'x', ...everything() };
  return { t: 1, floor: 2, map: empty(), sprites, smash: empty(), damage: empty(), shop: ['shop'], playerList: ['list'], drops: ['drops'],
    player: { socketId: 'x', name: 'Hero', hp: 5, hpMax: 9, x: 3, y: 3, floor: 2, weapon: { name: 'Twig', sprite: 'twig.png', cost: 5 }, fusedSkill: { list: [] }, ...everything(), ...more } };
};

let game, watching, hero;
beforeEach(() => {
  jest.useFakeTimers({ now: 1.8e12 });
  hero = { discordId: KEY };
  const Game = { sendChanges: jest.requireActual('../src/server/game').prototype.sendChanges };
  game = { players: { x: hero }, sameForAll: null, ...Game };
  watching = new Watching(game, SECRET);
});
afterEach(() => jest.useRealTimers());
const round = (u = update()) => { for (let i = 0; i < 2; i++) if (watching.due()) watching.pass(hero, u); };

test('a watch pass logs nobody in, and a login pass watches nobody', () => {
  expect(makeChecker(SECRET)(pass())).toBe(null);
  expect(makeWatchChecker(SECRET)(loginPass())).toBe(null);
  expect(makeWatchChecker(SECRET)(pass(KEY, { label: 'yourpath-link' }))).toBe(null);
  expect(makeChecker(SECRET)(loginPass())).toMatchObject({ key: KEY });
});

test('a pass is signed, works once and runs out', () => {
  const check = makeWatchChecker(SECRET), one = pass();
  expect(check(one)).toEqual([whoIs(SECRET, KEY)]);
  expect(check(one)).toBe(null);
  expect(check(pass(KEY, { secret: 'x'.repeat(40) }))).toBe(null);
  expect(check(pass(KEY, { until: Date.now() - 31000 }))).toBe(null);
  expect(check(pass(KEY, { until: Date.now() + 10 * 60000 }))).toBe(null);
  expect(makeWatchChecker('')(pass())).toBe(null);
  [null, 5, {}, '', 'a.b.c', 'x'.repeat(5000)].forEach(bad => expect(check(bad)).toBe(null));
  expect(pass()).not.toContain(KEY); // whose it is can't be read from it
});

test('a watcher is never playing, and somebody playing never watches', () => {
  const a = page(), b = page();
  expect(inLane(a, WATCH)).toBe(true);
  ['input', 'mouse_map_input', 'menu_input', 'skill_input', 'authenticate', 'link', 'guest', 'new_player', 'anything'].forEach(type => expect(inLane(a, type)).toBe(false));
  expect(inLane(a, WATCH)).toBe(true);
  expect(inLane(b, 'link')).toBe(true);
  expect(inLane(b, WATCH)).toBe(false);
});

test('what goes out is what is on their screen, and nothing else of theirs or anybody else\'s', () => {
  const a = page();
  expect(watching.open(a, pass())).toBe(true);
  round(update({ discordId: KEY, brought: 99, key: 'hidden', canReset: 5 }));
  const [first] = a.got(GAME_UPDATE);
  expect(first.player).toMatchObject({ name: 'Hero', hp: 5, gold: 4321, strength: 9, menu: 'none', weapon: { name: 'Twig' }, inventory: [{ name: 'Potion' }], fusedSkill: { list: [] } });
  expect(first.sprites[5][5]).toEqual({ sprite: 'me.png', name: 'Hero', hp: 5, hpMax: 9, socketId: 'x' });
  const words = JSON.stringify(a.heard);
  ['brought', 'hidden', 'canReset', 'discord', 'shop', 'playerList', 'drops', '"stats"', KEY].forEach(word => expect(words).not.toContain(word));
  hero.lookingAt = 'shop';
  round();
  expect(a.got(GAME_UPDATE).pop()).toMatchObject({ shop: ['shop'], player: { menu: 'shop' } });
});

test('whoever sits down later gets all of it, and after that only what changes', () => {
  const a = page(), b = page();
  watching.open(a, pass());
  round();
  round();
  expect(a.got(GAME_UPDATE)).toHaveLength(1);
  watching.open(b, pass());
  round();
  expect(b.got(GAME_UPDATE)[0].map).toBeTruthy();
  round(update({ hp: 4 }));
  expect(b.got(GAME_UPDATE)[1].player).toEqual({ hp: 4 });
  expect(b.got(GAME_UPDATE)[1].map).toBeUndefined();
});

test('it stops without a new pass, and carries on with one', () => {
  const a = page(), b = page();
  watching.open(a, pass());
  watching.open(b, pass());
  jest.advanceTimersByTime(LASTS - 5000);
  expect(watching.open(b, pass())).toBe(true);
  jest.advanceTimersByTime(6000);
  round();
  expect(a.got(WATCH).pop()).toEqual({ over: true });
  expect(a.got(GAME_UPDATE)).toHaveLength(0);
  expect(b.got(GAME_UPDATE)).toHaveLength(1);
  watching.close(b);
  expect([watching.seats.size, watching.groups.size, watching.due()]).toEqual([0, 0, false]);
});

test('a watcher hears it when they leave the game and when they are back', () => {
  const a = page();
  watching.open(a, pass());
  round();
  game.players = {};
  round();
  expect(a.got(WATCH).pop()).toEqual({ on: false });
  game.players = { y: (hero = { discordId: KEY }) };
  round();
  expect(a.got(WATCH).pop()).toEqual({ on: true });
  expect(a.got(GAME_UPDATE).pop().map).toBeTruthy();
});

test('guests who are saved nowhere, and other people, are never what is sent', () => {
  const a = page();
  watching.open(a, pass('pl_somebody'));
  round();
  expect(a.got(GAME_UPDATE)).toHaveLength(0);
  game.players = { z: { discordId: null } };
  round();
  expect(a.got(WATCH).pop()).toEqual({ on: false });
});

test('when their stream ends it is over at once, and older passes are no good', () => {
  const a = page(), b = page(), c = page(), other = page(), kept = pass();
  watching.open(a, pass());
  watching.open(other, pass('pl_other'));
  round();
  watching.end([KEY, 'pl_me'], Date.now());
  expect(a.got(WATCH).pop()).toEqual({ over: true });
  const had = a.got(GAME_UPDATE).length;
  round(update({ hp: 1 }));
  expect(a.got(GAME_UPDATE)).toHaveLength(had);
  expect(watching.open(b, kept)).toBe(false);
  expect(watching.seats.has(other)).toBe(true);
  jest.advanceTimersByTime(1000); // they stream again
  expect(watching.open(c, pass())).toBe(true);
});
