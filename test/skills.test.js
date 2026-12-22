const Game = require('../src/server/game');
const Player = require('../src/server/player');
const Skill = require('../src/server/skill');
const Entity = require('../src/server/entity');
const { Item, ITEM_TYPES } = require('../src/server/item');
const { floorData } = require('../src/server/depths');
const { draw } = require('../src/shared/art');
const Constants = require('../src/shared/constants');
const fs = require('fs');

const { SKILL_TYPES, JOB_TYPES, OUTFIT_TYPES, ENTITY_TYPES, FLOOR_DATA } = Constants;
let game, p;
beforeAll(() => { jest.useFakeTimers(); game = new Game(); });

// a player in the middle of an empty floor 1, with one skill
function ready(...skills) {
  const floor = game.floors[1];
  [...floor.entityManager.objects].forEach(o => floor.entityManager.remove(o));
  [...floor.furnitureManager.objects].forEach(o => floor.furnitureManager.remove(o));
  floor.map.each((t) => { if (t.type === 'wall') t.type = 'floor'; });
  p = new Player(game, null, 'Tester', 'knight', 12, 12, null);
  p.mpMax = p.mp = 500;
  floor.entityManager.add(1, 12, 12, p);
  skills.forEach(s => p.fusedSkill.add(new Skill(game, s)));
}
function dummy(x, y, hp = 1e6) {
  const e = new Entity(game, 'slime');
  e.hp = e.hpMax = hp;
  game.floors[1].entityManager.add(1, x, y, e);
  return e;
}
const hurt = e => e.hpMax - e.hp;

test('every skill, job, outfit and monster made by hand has a picture', () => {
  const all = [SKILL_TYPES, JOB_TYPES, OUTFIT_TYPES, ENTITY_TYPES].flatMap(t => Object.values(t));
  all.forEach(({ name, sprite }) => {
    if (sprite.startsWith('gen/')) expect([name, !!draw(sprite)]).toEqual([name, true]);
    else expect([name, fs.existsSync(`public/assets/${sprite}`)]).toEqual([name, true]);
  });
  Object.values(JOB_TYPES).concat(Object.values(OUTFIT_TYPES)).forEach(j => expect(fs.existsSync(`public/assets/icons/${j.sprite}`)).toBe(true));
});

test('every skill can be earned, from a job or a scroll something drops', () => {
  const drops = new Set();
  const lives = Object.values(FLOOR_DATA).flatMap(f => Object.keys(f.entitySpawner));
  for (let n = 5; n <= 40; n++) { const f = floorData(n); lives.push(...Object.keys(f.entitySpawner)); if (f.boss) lives.push(f.boss); }
  lives.forEach(t => Object.entries(ENTITY_TYPES[t].loot).forEach(([i, r]) => r > 0 && ITEM_TYPES[i] && drops.add(ITEM_TYPES[i].skillType)));
  const jobs = Object.values(JOB_TYPES).map(j => j.skill);
  Object.keys(SKILL_TYPES).forEach(s => expect([s, jobs.includes(s) || drops.has(s)]).toEqual([s, true]));
});

test('drop rates of the monsters made by hand add up to 1', () => {
  [...Object.keys(FLOOR_DATA)].flatMap(n => Object.keys(FLOOR_DATA[n].entitySpawner)).forEach(t => expect(Object.values(ENTITY_TYPES[t].loot).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6));
});

test('a skill hits harder with more of its stat, and says what it does', () => {
  ready('slash');
  const e = dummy(13, 12);
  p.queueSkill({ x: 13, y: 12 });
  expect(hurt(e)).toBe(15 + 3);
  p.strength = 102;
  p.fusedSkill.currCd = 0;
  p.queueSkill({ x: 13, y: 12 });
  expect(hurt(e)).toBe(18 + 15 + 153);
  Object.keys(SKILL_TYPES).forEach(s => expect(new Skill(game, s).description).not.toMatch(/\{|undefined|NaN/));
});

test('Salt Spray splashes', () => {
  ready('salt_spray');
  p.intelligence = 10;
  const [a, b, far] = [dummy(14, 12), dummy(14, 13), dummy(17, 12)];
  p.queueSkill({ x: 14, y: 12 });
  expect([a, b, far].map(hurt)).toEqual([15, 15, 0]);
});

test('Haste is quicker for 5 seconds, and leaves agility alone', () => {
  ready('haste');
  const agility = p.agility;
  const before = p.maxMoveCd;
  p.queueSkill({ x: 13, y: 12 });
  expect(p.maxMoveCd).toBeLessThan(before);
  p.levelUp(); // works out their speed again
  expect(p.maxMoveCd).toBeLessThan(before);
  for (let i = 0; i < 99; i++) p.update();
  expect(p.maxMoveCd).toBeLessThan(before);
  p.update();
  expect([p.maxMoveCd, p.maxActionCd, p.agility]).toEqual([before, before, agility]);
});

test('Feral Claw swipes 3 times, and Triple Shot hits the 3 nearest', () => {
  ready('feral_claw');
  p.strength = p.agility = 10;
  const e = dummy(13, 12);
  p.queueSkill({ x: 13, y: 12 });
  expect(hurt(e)).toBe(3 * 32);
  ready('triple_shot');
  const [a, b, c, d] = [dummy(13, 12), dummy(11, 12), dummy(12, 13), dummy(14, 14)];
  p.queueSkill({ x: 0, y: 0 });
  expect([a, b, c, d].map(e2 => hurt(e2) > 0)).toEqual([true, true, true, false]);
});

test('Sky Spear hits a line until a wall, and Blessing heals who is near', () => {
  ready('sky_spear');
  const [a, b, c, side, far] = [dummy(13, 12), dummy(14, 12), dummy(15, 12), dummy(13, 13), dummy(16, 12)];
  p.queueSkill({ x: 15, y: 12 });
  expect([a, b, c, side, far].map(e => hurt(e) > 0)).toEqual([true, true, true, false, false]);
  game.floors[1].map.get(14, 12).type = 'wall';
  p.fusedSkill.currCd = 0;
  const was = hurt(c);
  p.queueSkill({ x: 15, y: 12 });
  expect(hurt(c)).toBe(was);
  ready('blessing');
  const [friend, away, dead] = [[14, 13], [18, 12], [13, 13]].map(([x, y]) => { const q = new Player(game, null, 'Q', 'mage', x, y, null); q.hpMax = 100; q.hp = 10; game.floors[1].entityManager.add(1, x, y, q); return q; });
  dead.dead = true;
  p.hpMax = 100; p.hp = 1; p.intelligence = 5;
  p.queueSkill({ x: 13, y: 12 });
  expect([p.hp, friend.hp, away.hp, dead.hp]).toEqual([31, 40, 10, 10]);
});

test('the passives pay out on hits', () => {
  ready('golden_touch', 'intuition');
  p.mp = 0;
  const e = dummy(13, 12);
  for (let i = 0; i < 400; i++) p.attack(e);
  expect(p.gold).toBeGreaterThan(50);
  expect(p.gold).toBeLessThan(150);
  expect(p.mp).toBeGreaterThan(120);
});

test('the new jobs and scrolls survive a save', () => {
  ready();
  p.fusedSkill.add(new Skill(game, 'sky_spear'));
  p.skills.push(new Skill(game, 'sky_spear'));
  game.addItemToInventory(new Item(game, 'burst_blade_skill_scroll'), p);
  const row = { ...p.exportSavedData(), job: 'valkyrie', outfit: 'winged_helm' };
  const q = new Player(game, null, 'Again', 'knight', 0, 0, null);
  q.loadSavedData(row);
  expect([q.job.name, q.outfit.name, q.skills[0].name, q.fusedSkill.name]).toEqual(['Valkyrie', 'Winged Helm', 'Sky Spear', 'Sky Spear']);
  expect(q.inventory.some(([i]) => i.skillName === 'Burst Blade')).toBe(true);
});

test('Moles are on floor 2 and Flamingos on floor 4', () => {
  const on = n => new Set([1, 2, 3, 4].map(() => { delete game.floors[n]; game.openFloor(n); return game.floors[n].entityManager.objects.map(o => o.type); }).flat());
  expect(on(2).has('mole')).toBe(true);
  expect(on(4).has('flamingo')).toBe(true);
});
