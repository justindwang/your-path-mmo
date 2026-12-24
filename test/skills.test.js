const Game = require('../src/server/game');
const Player = require('../src/server/player');
const Skill = require('../src/server/skill');
const Job = require('../src/server/job');
const Entity = require('../src/server/entity');
const { Item, ITEM_TYPES } = require('../src/server/item');
const { floorData } = require('../src/server/depths');
const { draw } = require('../src/shared/art');
const Constants = require('../src/shared/constants');
const { might, times } = require('../src/shared/power');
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
// what a skill does to one monster, for somebody who hits this hard. The numbers themselves are only in power.js
const does = (type, hit) => Math.floor(hit * times(new Skill(game, type)) + 1e-6);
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
  for (let n = 5; n <= 45; n++) { const f = floorData(n); lives.push(...Object.keys(f.entitySpawner)); if (f.boss) lives.push(f.boss); }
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
  expect(hurt(e)).toBe(15);
  p.strength = 102;
  p.fusedSkill.currCd = 0;
  p.queueSkill({ x: 13, y: 12 });
  expect(hurt(e)).toBe(15 + does('slash', 102));
  Object.keys(SKILL_TYPES).forEach(s => expect(new Skill(game, s).description).not.toMatch(/\{|undefined|NaN/));
  // a second line runs into the next skill in the menu
  Object.keys(SKILL_TYPES).forEach(s => expect([s, new Skill(game, s).description.length <= 33]).toEqual([s, true]));
});

test('Salt Spray splashes', () => {
  ready('salt_spray');
  p.strength = 30;
  const [a, b, far] = [dummy(14, 12), dummy(14, 13), dummy(17, 12)];
  p.queueSkill({ x: 14, y: 12 });
  expect([a, b, far].map(hurt)).toEqual([does('salt_spray', 30), does('salt_spray', 30), 0]);
});

test('Haste is quicker for 5 seconds, and leaves agility alone', () => {
  ready('haste');
  const agility = p.agility;
  const before = p.maxMoveCd, attacks = p.maxActionCd;
  p.queueSkill({ x: 13, y: 12 });
  expect(p.maxMoveCd).toBeLessThan(before);
  p.levelUp(); // works out their speed again
  expect(p.maxMoveCd).toBeLessThan(before);
  for (let i = 0; i < 99; i++) p.update();
  expect(p.maxMoveCd).toBeLessThan(before);
  p.update();
  expect([p.maxMoveCd, p.maxActionCd, p.agility]).toEqual([before, attacks, agility]);
});

test('Feral Claw swipes 3 times, and Triple Shot hits the 3 nearest', () => {
  ready('feral_claw');
  p.strength = 100;
  const e = dummy(13, 12);
  p.queueSkill({ x: 13, y: 12 });
  expect(hurt(e)).toBe(3 * does('feral_claw', 100));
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
  const [friend, away, dead] = [[14, 13], [15, 12], [13, 13]].map(([x, y]) => { const q = new Player(game, null, 'Q', 'mage', x, y, null); q.hpMax = 100; q.hp = 10; game.floors[1].entityManager.add(1, x, y, q); return q; });
  dead.dead = true;
  p.hpMax = 100; p.hp = 1; 
  p.queueSkill({ x: 13, y: 12 });
  expect([p.hp, friend.hp, away.hp, dead.hp]).toEqual([15, 24, 10, 10]);
});

test('the passives pay out on normal attacks, and not on skills', () => {
  ready('golden_touch', 'intuition');
  p.mp = 0; p.mpMax = 100;
  const e = dummy(13, 12);
  const roll = jest.spyOn(Math, 'random').mockReturnValue(0.01);
  p.skillAttack(e, 1);
  expect([p.gold, p.mp]).toEqual([0, 0]);
  p.attack(e);
  roll.mockRestore();
  expect([p.gold, p.mp]).toEqual([6, 5]);
});

test('a rarer skill hits harder for the same wait', () => {
  const each = ['F', 'E', 'D', 'C', 'B', 'A', 'S'].map(rank => times({ rank, maxCd: 200, range: 1 }));
  expect([...each].sort((a, b) => a - b)).toEqual(each);
});

test('Vampiric heals 2%, and Quick Heal and Photosynthesis go by health', () => {
  ready('vampiric');
  p.hpMax = 1000; p.hp = 1;
  const e = dummy(13, 12);
  const roll = jest.spyOn(Math, 'random').mockReturnValue(0.05);
  p.attack(e);
  roll.mockRestore();
  expect(p.hp).toBe(21);
  ready('quick_heal'); p.hpMax = 1000; p.hp = 1; p.queueSkill({ x: 13, y: 12 });
  expect(p.hp).toBe(166);
  ready('quick_heal'); p.hpMax = 30; p.hp = 1; p.queueSkill({ x: 13, y: 12 });
  expect(p.hp).toBe(11);
  ready('photosynthesis'); p.hpMax = 1000; p.hp = 1; p.queueSkill({ x: 13, y: 12 });
  expect(p.hp).toBeLessThanOrEqual(271);
});

test('Temper Tantrum rolls from nothing to double, and Qi Shot adds luck', () => {
  ready('temper_tantrum');
  p.luck = 0;
  p.strength = 100;
  const e = dummy(13, 12);
  let last = 0;
  const rolls = Array.from({ length: 200 }, () => { p.mp = 500; p.fusedSkill.currCd = 0; p.queueSkill({ x: 13, y: 12 }); const did = hurt(e) - last; last = hurt(e); return did; });
  expect(Math.max(...rolls)).toBeLessThanOrEqual(2 * does('temper_tantrum', 100));
  expect(Math.max(...rolls)).toBeGreaterThan(1.4 * does('temper_tantrum', 100));
  expect(Math.min(...rolls)).toBeLessThan(0.6 * does('temper_tantrum', 100));
  ready('qi_shot');
  p.strength = 100; p.luck = 10;
  const f = dummy(14, 12);
  p.queueSkill({ x: 14, y: 12 });
  const once = does('qi_shot', 100) + 30;
  expect([once, once * 2]).toContain(hurt(f)); // now and then luck makes it count twice
});

test('a mage hits with Intelligence, or with Strength if there is more of it', () => {
  ready('fireball');
  p.job = new Job('mage');
  Object.assign(p, { strength: 3, intelligence: 90 });
  const e = dummy(14, 12);
  p.queueSkill({ x: 14, y: 12 });
  expect(hurt(e)).toBe(does('fireball', 90));
  p.strength = 300; p.fusedSkill.currCd = 0;
  p.queueSkill({ x: 14, y: 12 });
  expect(hurt(e)).toBe(does('fireball', 90) + does('fireball', 300));
});

test('skills count the weapon like a normal attack does', () => {
  ready();
  p.strength = 100;
  p.weapon = new Item(game, 'desolation');
  p.applyWeaponStats(p.weapon);
  expect(might(p)).toBe(p.hitStrength());
  expect(might(p)).toBe(120);
});

test('there is always enough MP for the job in use: new, levelled, changed and loaded', () => {
  const fresh = new Player(game, null, 'New', 'knight', 0, 0, null);
  expect([fresh.mp, fresh.mpMax]).toEqual([22, 22]);
  for (let i = 0; i < 9; i++) fresh.levelUp();
  expect(fresh.mpMax).toBe(31);
  fresh.jobs.push(new Job('ivory_reaper'));
  game.playerChangeJob(fresh, fresh.jobs.length - 1, { emit() {} });
  expect(fresh.mpMax).toBe(50);
  game.playerChangeJob(fresh, fresh.jobs.length - 1, { emit() {} });
  game.playerChangeJob(fresh, fresh.jobs.length - 1, { emit() {} });
  expect([fresh.mp, fresh.mpMax]).toEqual([50, 50]); // no refill from going back and forth
  const load = (more) => {
    const p2 = new Player(game, null, 'Old', 'knight', 0, 0, null);
    p2.loadSavedData({ ...fresh.exportSavedData(), hp: 10, level: 40, mp: 3, ...more });
    return [p2.mp, p2.mpMax];
  };
  expect(load({ job: 'knight', mpMax: 10 })).toEqual([54, 61]);
  expect(load({ job: 'businessman', mpMax: 300 })).toEqual([3, 300]);
});

test('a scroll says how much MP its skill uses', () => {
  const says = type => new Item(game, type + '_skill_scroll').getStats();
  expect([says('burst_blade'), says('vampiric')]).toEqual(['Teaches Burst Blade, uses 100 MP', 'Teaches Vampiric, always on']);
  Object.keys(ITEM_TYPES).filter(t => t.endsWith('_skill_scroll')).forEach(t => expect(new Item(game, t).getStats()).toMatch(/uses \d+ MP$|always on$/));
});

test('Cash Flow only pays for a monster beaten in time, once', () => {
  ready('cash_flow');
  const cast = () => { p.mp = 500; p.fusedSkill.currCd = 0; p.queueSkill({ x: 13, y: 12 }); };
  cast();
  expect(p.gold).toBe(0);
  p.attack(dummy(13, 12, 1));
  expect(p.gold).toBe(6);
  p.attack(dummy(13, 12, 1));
  expect(p.gold).toBe(6);
  cast();
  for (let i = 0; i < 200; i++) p.update();
  p.attack(dummy(13, 12, 1));
  expect(p.gold).toBe(6);
});

test('fusing takes the longest cooldown and both costs, and the same skill twice is both of them', () => {
  ready('final_cut', 'bouncy');
  expect([p.fusedSkill.maxCd, p.fusedSkill.mpCost]).toEqual([155, 55]); // Bouncy: half of 15 seconds, and its own quarter
  ready('final_cut', 'slash');
  expect(p.fusedSkill.maxCd).toBe(300);
  ready('slash', 'slash');
  expect([p.fusedSkill.list.length, p.fusedSkill.mpCost, p.fusedSkill.maxCd]).toEqual([2, 4, 40]);
  // it takes the place of the other one, whichever went in first
  for (const pair of [['fireball', 'slash'], ['slash', 'fireball']]) {
    ready(...pair);
    p.fusedSkill.add(new Skill(game, 'fireball'));
    expect(p.fusedSkill.list.map(s => s.type)).toEqual(['fireball', 'fireball']);
  }
  expect(p.fusedSkill.name).toBe('Flaming Fireball');
  const q = new Player(game, null, 'Again', 'mage', 0, 0, null);
  q.loadSavedData({ ...p.exportSavedData() });
  expect([q.fusedSkill.list.map(s => s.type), q.fusedSkill.mpCost]).toEqual([['fireball', 'fireball'], 4]);
  p.fusedSkill.unfuse('fireball');
  expect([p.fusedSkill.list.length, p.fusedSkill.name]).toEqual([1, 'Fireball']);
  // one that's taken away goes completely
  q.fusedSkill.drop('fireball');
  expect(q.fusedSkill.list).toEqual([]);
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

test('every picture in the game exists: people, items, skills, places and the page itself', () => {
  const fs = require('fs'), path = require('path'), { draw } = require('../src/shared/art');
  const read = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
  const all = [...['OUTFIT_TYPES', 'JOB_TYPES', 'SKILL_TYPES', 'FURNITURE_TYPES', 'ENTITY_TYPES'].flatMap(k => Object.values(Constants[k])), ...Object.values(ITEM_TYPES)].map(t => t.sprite).filter(Boolean)
    .concat([...(read('client/html/index.html') + read('client/input.js') + read('shared/util.js')).matchAll(/assets\/([\w/-]+\.(?:png|svg|webp))/g)].map(m => m[1]))
    .concat([...(read('client/renderer.js') + read('server/player.js')).matchAll(/'([\w/-]+\.(?:png|svg))'/g)].map(m => m[1]));
  const missing = all.filter(s => s.startsWith('gen/') ? !draw(s) || /NaN|undefined/.test(draw(s)) : !fs.existsSync(path.join(__dirname, '../public/assets', s)));
  expect(all).toContain('slime.png');
  expect(missing).toEqual([]);
});

test('a save with a picture that is gone wears its outfit', () => {
  const p = new Player(game, null, 'Old', 'knight', 0, 0, null);
  p.loadSavedData({ ...p.exportSavedData(), hp: 10, sprite: 'gen/hero-knight.svg' });
  expect(p.sprite).toBe('knight.png');
});

test('shop weapons cost what they earn, and none sells back for more than half', () => {
  const cost = type => new Item({}, type).cost;
  expect(['stinger', 'kings_resent', 'desolation', 'heavens_arrow', 'whip_of_fortune', 'barans_blades', 'excalibur'].map(cost))
    .toEqual([500, 1000, 2000, 30000, 41000, 86000, 47000]);
  Object.keys(ITEM_TYPES).filter(t => ITEM_TYPES[t].group === 'weapon').forEach(t => {
    const item = new Item({}, t);
    expect([t, item.sellPrice() * 2 <= item.cost]).toEqual([t, true]);
  });
});

test('a save wears the outfit they had on, not their job\'s', () => {
  const p = new Player(game, null, 'Old', 'knight', 0, 0, null);
  p.loadSavedData({ ...p.exportSavedData(), hp: 10, outfit: 'keikogi' });
  expect(p.sprite).toBe(OUTFIT_TYPES.keikogi.sprite);
});

test('the stats menu says what the next point really does', () => {
  const { explain } = require('../src/shared/stats');
  const seen = p => JSON.parse(JSON.stringify(p.serializeForUpdate()));
  const num = s => +String(s).replace(/[^0-9.]/g, '');
  ['knight', 'ninja'].forEach(job => ['strength', 'vitality', 'agility', 'intelligence', 'luck'].forEach(stat => {
    const p = new Player(game, null, 'Me', job, 0, 0, null);
    for (let i = 0; i < 40; i++) p.levelUp();
    p.weapon = new Item(game, 'desolation'); p.applyWeaponStats(p.weapon); p.wearHealth();
    const said = explain(stat, seen(p)), once = said.map(l => l.points == 1);
    game.playerIncreaseStat(p, stat);
    const after = explain(stat, seen(p));
    said.forEach((l, i) => expect(after[i].now).toBe(once[i] ? l.next : l.now));
    const next = num(said[0].next);
    if (stat == 'strength') expect(next).toBe(Math.floor(p.hitStrength()));
    if (stat == 'vitality') expect(next).toBe(p.hpMax);
    if (stat == 'intelligence') expect(next).toBe(p.mpMax);
    if (stat == 'agility') expect(next).toBeCloseTo(20 / p.maxActionCd, 2);
    if (job == 'ninja' && stat == 'agility') expect(num(said[2].next)).toBe(Math.floor(require('../src/shared/power').might(p)));
  }));
});

test('the cooldown circle starts full for anybody', () => {
  const p = new Player(game, null, 'Me', 'knight', 0, 0, null);
  p.intelligence = 200; p.mp = p.mpMax = 999;
  p.fusedSkill.maxCd = 100; p.fusedSkill.cast = () => {};
  p.queueSkill({ x: 0, y: 0 });
  const f = p.fusedSkill.serializeForMenuUpdate();
  expect([f.currCd, f.fromCd, f.cd]).toEqual([50, 50, 2.5]);
});

test('a character from before stats changed gets one reset, with every point back and none made', () => {
  const said = [], socket = { id: 'before', emit: (type, m) => said.push(m.message) };
  game.addPlayer(socket, 'before', 'knight');
  const q = game.players.before;
  const saved = q.exportSavedData();
  const load = more => q.loadSavedData({ ...saved, ...more });
  const reset = () => game.handleMenuInput(socket, { type: 'reset-stats' });
  const own = () => ['strength', 'vitality', 'agility', 'intelligence', 'luck'].map(s => q.own(s));
  // a new character has none, saved or not
  q.strength += 5;
  reset();
  expect([q.strength - q.fromWeapon('strength'), q.statPoints, q.exportSavedData().statReset]).toEqual([7, 0, 0]);

  load({ statReset: null, level: 50, hpMax: 5000, hp: 5000, strength: 22, vitality: 106, agility: 6, intelligence: 1, luck: 3, statPoints: 4, weapon: 'desolation' });
  // a save counts what the weapon in hand adds, which is the weapon's own and stays on it
  const [gearStr, gearVit] = [q.fromWeapon('strength'), q.fromWeapon('vitality')];
  expect([gearStr, gearVit]).toEqual([10, 75]);
  const total = own().reduce((a, b) => a + b, 0) + q.statPoints;
  const spent = q.pointsSpent();
  reset();
  expect(own()).toEqual([2, 1, 1, 1, 1]);
  expect(own().reduce((a, b) => a + b, 0) + q.statPoints).toBe(total);
  expect([q.strength, q.vitality]).toEqual([2 + gearStr, 1 + gearVit]);
  expect(q.hpOwn).toBe(Math.floor(510 * (1 + 1 / 50)));
  expect(q.hp).toBeLessThanOrEqual(q.hpMax);
  expect(said.filter(m => /points back/.test(m))).toEqual([`- You got ${spent} stat points back -`]);
  // once: not again now, after spending them, or after a save and a load
  const points = q.statPoints;
  reset();
  game.playerIncreaseStat(q, 'luck');
  reset();
  expect([q.statPoints, q.own('luck')]).toEqual([points - 1, 2]);
  const kept = q.exportSavedData();
  expect(kept.statReset).toBe(0);
  q.loadSavedData(kept);
  reset();
  expect([q.statPoints, q.own('luck')]).toEqual([points - 1, 2]);
});

test('every way to sort works', () => {
  const sock = { id: 'sorter', emit() {} };
  game.addPlayer(sock, 'Sorter', 'knight');
  const p = game.players.sorter;
  p.inventory = ['excalibur', 'twig', 'stinger', 'hp_potion', 'deep_9'].map(t => [new Item(game, t), 1]);
  const failed = jest.spyOn(console, 'error').mockImplementation(() => {});
  ['type', 'name', 'rarity'].forEach(by => game.handleMenuInput(sock, { type: 'sort-inventory-' + by }));
  ['jobs-name', 'outfits-name', 'stats-type', 'stats-name', 'stats-rarity', 'skills-rarity', 'skills-name'].forEach(by => game.handleMenuInput(sock, { type: 'sort-' + by }));
  expect(failed).not.toHaveBeenCalled();
  failed.mockRestore();
  const order = 'FEDCBAS', ranks = p.inventory.map(([i]) => order.indexOf(i.rank));
  const up = [...ranks].sort((a, b) => a - b);
  expect([up, [...up].reverse()]).toContainEqual(ranks);
});

test('a fused skill can be taken out, and the wait goes on', () => {
  ready();
  p.skills = ['slash', 'smash'].map(s => new Skill(game, s));
  const socket = { id: 'fuser', emit() {} };
  game.players.fuser = p;
  const press = (type, index) => game.onMenuInput(socket, { type, index });
  press('fuse-skills', 0); press('fuse-skills', 1);
  Object.assign(p.fusedSkill, { currCd: 30, fromCd: 40 });
  press('unfuse-skills', 0);
  expect([p.fusedSkill.list.map(s => s.type), p.fusedSkill.name, p.fusedSkill.currCd]).toEqual([['smash'], 'Smash', 30]);
  press('unfuse-skills', 0); // it isn't in there any more
  press('unfuse-skills', 1);
  expect([p.fusedSkill.list, p.fusedSkill.name, p.fusedSkill.currCd]).toEqual([[], null, 30]);
  p.fusedSkill.currCd = 0;
  p.queueSkill({ x: 13, y: 12 }); // nothing to cast, and nothing breaks
  p.fusedSkill.load(JSON.stringify([]));
  delete game.players.fuser;
});

test('a Job Change Ticket only gives a job they do not have, and stays with somebody who has them all', () => {
  ready();
  const all = Object.keys(JOB_TYPES), said = [];
  const socket = { id: 'jobs', emit: (type, m) => said.push(m.message) };
  game.players.jobs = p;
  p.gold = 1e6;
  p.inventory = [[new Item(game, 'job_change_ticket'), all.length + 1]];
  p.jobs = [new Job('healer'), new Job('healer')]; // doubles from before stay
  for (let i = 0; i < all.length + 1; i++) game.playerUseItem(p, 0, socket);
  const have = [p.job, ...p.jobs].map(j => j.type);
  expect([...new Set(have)].sort()).toEqual([...all].sort());
  expect(have.length).toBe(all.length + 1);
  expect(p.inventory[0][1]).toBe(3);
  expect(said.pop()).toMatch('every job');
  game.playerBuyItem(p, game.shop.findIndex(i => i.type === 'job_change_ticket'), socket);
  expect([p.gold, p.inventory[0][1]]).toEqual([1e6, 3]);
  delete game.players.jobs;
});

test('Bouncy cuts the cooldown of what it is fused with, in a real cast', () => {
  const wait = (...skills) => {
    ready(...skills);
    p.mp = p.mpMax = 100; p.intelligence = 0;
    p.queueSkill({ x: 0, y: 0 });
    return p.fusedSkill.currCd;
  };
  expect([wait('final_cut'), wait('final_cut', 'bouncy'), wait('bouncy', 'final_cut'), wait('bouncy'), wait('bouncy', 'bouncy'), wait('bouncy', 'vampiric')]).toEqual([300, 155, 155, 10, 10, 10]);
});

test('floors 50 and 100 each open another slot, and it is kept', () => {
  const said = [], sock = { id: 'deep', emit: (type, m) => m && m.message && said.push(m.message) };
  game.addPlayer(sock, 'Deep', 'mage');
  const d = game.players.deep;
  game.playerChangeFloor(d, 49);
  expect(d.skillSlots).toBe(2);
  game.playerChangeFloor(d, 50);
  expect(d.skillSlots).toBe(3);
  expect(said.pop()).toMatch('You can fuse 3 skills now');
  game.playerChangeFloor(d, 1);
  game.playerChangeFloor(d, 50);
  expect(said.pop()).not.toMatch('fuse');
  ['fireball', 'slash', 'smash'].forEach(t => d.fusedSkill.add(new Skill(game, t)));
  expect([d.fusedSkill.list.length, d.fusedSkill.mpCost]).toEqual([3, 6]);
  // an old save from somebody who'd already been past it
  const old = { ...d.exportSavedData(), skillSlots: 2 };
  const q = new Player(game, null, 'Again', 'mage', 0, 0, null);
  q.loadSavedData(old);
  expect([q.skillSlots, q.fusedSkill.list.length]).toEqual([3, 3]);
  game.playerChangeFloor(d, 100);
  expect(d.skillSlots).toBe(4);
  game.removePlayer && game.removePlayer(sock);
});

test('a boss cannot be stunned again until 8 seconds after, and anything else can', () => {
  const Entity = require('../src/server/entity');
  const boss = new Entity(game, game.floors[10] ? game.floors[10].boss : floorData(10).boss), wolf = new Entity(game, 'wolf');
  [boss, wolf].forEach((e) => { e.special = null; e.moveTo = () => {}; e.getChaseTile = e.getRandomAdjacentTile = () => null; e.game = { getAdjacentPlayers: () => [] }; });
  const pass = (e, n) => { for (let i = 0; i < n; i++) e.update(); };
  expect([boss.stun(60), wolf.stun(60)]).toEqual([true, true]);
  pass(boss, 30);
  expect(boss.stun(60)).toBe(true); // two in one cast is one stun, not a longer one
  expect(boss.stunCd).toBe(30);
  pass(boss, 31); pass(wolf, 61);
  expect([boss.stunCd, boss.stun(60), wolf.stun(60)]).toEqual([0, false, true]);
  pass(boss, 160);
  expect(boss.stun(60)).toBe(true);
});

test('Photosynthesis heals nothing in the dark, and what is fused with it still goes off', () => {
  const lighting = game.floors[p.floor].lighting;
  const light = jest.spyOn(lighting, 'get');
  const healed = (seen, ...skills) => {
    ready(...skills);
    light.mockReturnValue(seen);
    p.mp = p.mpMax = 100; p.hpMax = 1000; p.hp = 1;
    p.queueSkill({ x: p.x, y: p.y });
    return p.hp - 1;
  };
  expect(healed(undefined, 'photosynthesis')).toBe(0);
  const quick = healed(undefined, 'quick_heal');
  expect(quick).toBeGreaterThan(0);
  expect(healed(undefined, 'photosynthesis', 'quick_heal')).toBe(quick);
  const lit = healed([100, 100, 100], 'photosynthesis');
  expect(lit).toBeGreaterThan(0);
  expect(healed([50, 50, 50], 'photosynthesis')).toBeCloseTo(lit / 2, -1);
  light.mockRestore();
});
