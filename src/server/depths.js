// Every floor past the ones made by hand (FLOOR_DATA in constants.js). What lives on a floor depends only on its number, so
// floor 23 is the same place for everyone and after every restart. Its layout is new each time it's opened, like the others.
const Constants = require('../shared/constants');
const { slotsAt } = require('./fused-skill');

const SIZE = Constants.MAP_SIZE;
const LAST_MADE = Math.max(...Object.keys(Constants.FLOOR_DATA).map(Number));
const BOSS_EVERY = 5;

// speed: ticks between steps, 20 a second. chase: how many tiles away it notices somebody and comes after them.
// color: what it wears where a theme doesn't say otherwise
const MONSTERS = {
  flamelet: { name: 'Flamelet', color: 'ember', hp: 1, strength: 1, speed: 20, slow: 0.8 },
  bat: { name: 'Gloom Bat', color: 'crypt', hp: 0.6, strength: 0.8, speed: 10, chase: 4, slow: 0.4 },
  sporeling: { name: 'Sporeling', color: 'spore', hp: 1.2, strength: 0.8, speed: 20 },
  prickle: { name: 'Prickle', color: 'dune', hp: 1.3, strength: 1.3, speed: 30, slow: 0.8 },
  ghost: { name: 'Wisp', color: 'crypt', hp: 0.8, strength: 0.9, speed: 16, chase: 4, slow: 0.5 },
  golem: { name: 'Shardback', color: 'crystal', hp: 1.8, strength: 1.2, speed: 30, chase: 2 },
  frog: { name: 'Croaker', color: 'leaf', hp: 1, strength: 0.9, speed: 14 },
  crab: { name: 'Pincher', color: 'coral', hp: 1.4, strength: 1.2, speed: 20, chase: 2, slow: 0.8 },
  cub: { name: 'Bamboo Cub', color: 'leaf', hp: 1.6, strength: 1, speed: 24 },
  snowling: { name: 'Snowling', color: 'snow', hp: 1.1, strength: 1, speed: 20, chase: 3 },
  woolly: { name: 'Woolly', color: 'stone', hp: 1.5, strength: 0.7, speed: 24 },
  petal: { name: 'Petalkin', color: 'rose', hp: 0.8, strength: 1.1, speed: 16 },
};
// skill scrolls: who drops one, how often, and on which floors. A null is anybody
const SCROLLS = [
  ['quick_heal', ['frog', 'snowling'], 0.005, 5, 8],
  ['haste', ['bat'], 0.005, 5, 8],
  ['feral_claw', ['cub', 'bat'], 0.005, 5, 14],
  ['triple_shot', ['petal'], 0.005, 5, 14],
  ['golden_touch', ['golem'], 0.005, 5, 14],
  ['intuition', ['ghost'], 0.005, 5, 14],
  ['vampiric', ['bat'], 0.003, 15, 29],
  ['burst_blade', null, 0.0005, 40, Infinity],
];
const scrollsOn = (n, shape) => Object.fromEntries(SCROLLS.filter(([, who, , from, to]) => n >= from && n <= to && (!who || who.includes(shape)))
  .map(([skill, , chance]) => [`${skill}_skill_scroll`, chance]));
// Floors 5 to 30, by the names Justin wrote down for them in the first Your Path (js/floor.js there, January 2023).
// Misty Lake was going to be 4, but Salty Flats took its place. The colors are the floor's and the walls'
const theme = (name, floor, wall, common, rare, block, ground, weapon, adj = name.split(' ')[0]) => {
  const [a, b, c, d] = [common, rare, block, ground].map(x => x.split('-'));
  return { name, floor, wall, common: a, rare: b, block: c, ground: d, weapon, adj };
};
const THEMES = [
  theme('Misty Lake', '#6f9aa8', '#3c5a70', 'frog-water', 'ghost-frost', 'reeds-marsh', 'lily-rose', 'staff'),
  theme('Bamboo Woods', '#6d8f4e', '#3b5230', 'cub-leaf', 'bat-leaf', 'bamboo-leaf', 'tuft-leaf', 'staff'),
  theme('Frozen Fields', '#b9d6e4', '#3d5f86', 'snowling-snow', 'golem-frost', 'crystal-frost', 'patch-frost', 'sabre'),
  theme('Crater of Fire', '#6b3a34', '#2a1a24', 'flamelet-ember', 'golem-ember', 'rubble-ember', 'patch-ember', 'hammer', 'Fire'),
  theme('Peaceful Pastures', '#7fae55', '#8a6a42', 'woolly-stone', 'petal-gold', 'hay-gold', 'tuft-leaf', 'hammer'),
  theme('Sunken Marsh', '#566246', '#2d3529', 'sporeling-marsh', 'frog-marsh', 'reeds-marsh', 'patch-marsh', 'staff'),
  theme('Forgotten City', '#8b8778', '#4a4842', 'golem-stone', 'ghost-stone', 'pillar-stone', 'rubble-stone', 'sabre'),
  theme('Sunset Shore', '#e2b184', '#a35a58', 'crab-coral', 'flamelet-coral', 'shell-coral', 'patch-water', 'sabre'),
  theme('Enchanted Garden', '#5f9a78', '#5a4478', 'petal-spore', 'sporeling-rose', 'flowers-spore', 'tuft-leaf', 'staff'),
  theme('Windswept Mesa', '#c98f62', '#7e4836', 'bat-ember', 'prickle-dune', 'rubble-sand', 'tuft-sand', 'sabre'),
  theme("Ocean's Edge", '#d9c79a', '#2f6a94', 'crab-water', 'frog-coral', 'shell-rose', 'patch-water', 'hammer', 'Ocean'),
  theme('Boulder Field', '#8d9273', '#545a52', 'golem-stone', 'woolly-marsh', 'rubble-stone', 'tuft-marsh', 'hammer'),
  theme('Arid Wasteland', '#c4a06a', '#7a5236', 'prickle-dune', 'flamelet-sand', 'deadtree-sand', 'rubble-sand', 'hammer'),
  theme('Snowy Steppes', '#d3dfe9', '#6b7f95', 'snowling-snow', 'woolly-frost', 'pine-crystal', 'patch-frost', 'staff'),
  theme('Wildflower Woods', '#5e9150', '#4c3a2c', 'petal-rose', 'bat-rose', 'flowers-rose', 'tuft-leaf', 'sabre'),
  theme('Mythic Glade', '#3f7a74', '#2f2f5e', 'petal-crystal', 'ghost-crystal', 'shrooms-crystal', 'lily-spore', 'staff'),
  theme('Serene Pond', '#6aa79a', '#3c6670', 'frog-leaf', 'petal-rose', 'bamboo-leaf', 'lily-rose', 'staff'),
  theme('Stone Mountain', '#7d8290', '#3f4350', 'golem-stone', 'bat-stone', 'rubble-stone', 'patch-stone', 'hammer'),
  theme('Pine Hills', '#5a8a5a', '#463a30', 'cub-crystal', 'sporeling-ember', 'pine-leaf', 'tuft-leaf', 'hammer'),
  theme('Desolate Marsh', '#4d5248', '#25282a', 'ghost-marsh', 'sporeling-crypt', 'deadtree-crypt', 'patch-marsh', 'sabre'),
  theme('Moonlit Path', '#4a4d68', '#1f2033', 'ghost-crypt', 'bat-crypt', 'pine-crypt', 'tuft-crypt', 'sabre'),
  theme('Fertile Fields', '#8a7a3e', '#5d4327', 'woolly-gold', 'sporeling-ember', 'hay-gold', 'tuft-gold', 'hammer'),
  theme('Underground Lake', '#2f5f7a', '#182338', 'frog-crystal', 'golem-water', 'crystal-water', 'lily-crystal', 'staff'),
  theme('Ancient Catacombs', '#5b5648', '#26221f', 'ghost-gold', 'bat-stone', 'grave-stone', 'rubble-gold', 'sabre'),
  theme('Shifting Sands', '#d9b873', '#96683c', 'prickle-gold', 'crab-sand', 'cactus-dune', 'tuft-sand', 'hammer'),
  theme('Magma Chambers', '#5a2a2a', '#1c1218', 'golem-ember', 'flamelet-coral', 'crystal-ember', 'patch-ember', 'hammer'),
];
const WEAPONS = {
  hammer: { name: 'Hammer', stat2: 'Vit', range: 1, power: 1.15 },
  sabre: { name: 'Sabre', stat2: 'Agi', range: 1, power: 1 },
  staff: { name: 'Staff', stat2: 'Int', range: 3, power: 0.7 },
};
// past floor 30 they come round again under another name, darker, and with another second monster. When these run out they
// go in pairs, 'Lost Silent Misty Lake', and so on, so there's always another floor and none share a name
const ROUNDS = ['Deep', 'Lost', 'Silent', 'Cursed', 'Hollow', 'Shattered', 'Forsaken', 'Endless', 'Drowned', 'Burning', 'Starless', 'Nameless'];
const roundName = (round) => {
  const words = [];
  for (let left = round; left > 0; left = Math.floor((left - 1) / ROUNDS.length)) words.unshift(ROUNDS[(left - 1) % ROUNDS.length]);
  return words.join(' ');
};

// Health, exp and weapons grow by a share each floor, so a weapon from the floor you're on always takes about as many hits.
// Past floor 30 the share is smaller, or floor 100 would be counted in trillions. Damage only grows by a set amount:
// players' health goes up by about the same with every level, so anything faster would end in one hit
const STEEP = 30;
const depth = n => n - LAST_MADE;
const grow = (n, early, late) => early ** (Math.min(n, STEEP) - LAST_MADE) * (Math.max(n, STEEP) / STEEP) ** late;
// About what one kill on a floor is worth, in gold: 19 on floor 5, 43 on floor 10, 94 on floor 30, and never quite 120.
// Whatever sells is priced from this. Selling pays half of what something costs
const goldAt = n => 120 * n ** 1.7 / (n ** 1.7 + 90);
// Shards go on gaining past floor 50, by the square root of how much deeper it is, so 200 pays about twice what 50 does (Justin,
// 12-24). Only shards: a crate has a floor's weapon in it half the time, and nobody has to beat anything for one
const DEEP_PAY = 50;
const shardAt = n => goldAt(n) * Math.sqrt(Math.max(1, n / DEEP_PAY));
// Another fuse slot opens on floors 50 and 100 (SLOT_FLOORS in fused-skill.js), and monsters have this much more health to go with it
const forSlots = n => [1, 1.15, 1.25][slotsAt(n) - 2];
const curve = n => ({
  hp: Math.round(60 * grow(n, 1.308, 4.1) * forSlots(n)),
  strength: Math.round((10 + 4 * Math.min(depth(n), STEEP - LAST_MADE)) * (Math.max(n, STEEP) / STEEP) ** 0.45),
  exp: Math.round(40 * grow(n, 1.22, 3)),
  weapon: 8 + 8 * grow(n, 1.3, 4),
  shard: Math.round(2.4 * shardAt(n)),
  weaponCost: Math.round(12 * goldAt(n)),
});
const rankAt = n => (n < 10 ? 'D' : n < 15 ? 'C' : n < 20 ? 'B' : n < 30 ? 'A' : 'S');

const potionAt = n => (n < 10 ? 'hp_potion' : n < 30 ? 'big_hp_potion' : 'great_hp_potion');

// there's no last floor. This only keeps out nonsense, and health and weapons stop growing somewhere past floor 4,000
const isFloor = n => Number.isInteger(n) && n >= 1 && n <= 999999;
const isBossFloor = n => n > LAST_MADE && n % BOSS_EVERY === 0;
const themeOf = n => THEMES[(depth(n) - 1) % THEMES.length];
const roundOf = n => Math.floor((depth(n) - 1) / THEMES.length);
const nameOf = n => `${roundName(roundOf(n))} ${themeOf(n).name}`.trim();
// the first round has the pair that suits the theme, and after that the second one is somebody new, in their own color
function livesOn(n) {
  const { common, rare } = themeOf(n);
  if (!roundOf(n)) return { common, rare };
  const others = Object.keys(MONSTERS).filter(shape => shape !== common[0]);
  const next = others[(others.indexOf(rare[0]) + roundOf(n) * 4) % others.length];
  return { common, rare: [next, MONSTERS[next].color] };
}
const darker = (hex, by) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - by)).toString(16).padStart(2, '0')).join('');

// A floor's shard and weapon are the color of the monsters that live there, so they look like what dropped them.
// A deep weapon is all in its name, 'deep_12' or 'deep_15_king', so a save only has to keep that
function deepItem(type) {
  const found = /^deep_(\d{1,6})(_king|_shard)?$/.exec(type);
  if (!found || Number(found[1]) <= LAST_MADE || !isFloor(Number(found[1]))) return null;
  const n = Number(found[1]);
  const theme = themeOf(n);
  if (found[2] === '_shard') return { group: 'material', name: theme.adj + ' Shard', sprite: `shards/${theme.common[1]}.png`, rank: 'E', cost: curve(n).shard, getStats: () => 'Material from floor ' + n };
  const kind = WEAPONS[theme.weapon];
  const king = !!found[2];
  const power = Math.round(curve(n).weapon * kind.power * (king ? 1.5 : 1));
  const second = Math.round((5 + Math.min(depth(n), STEEP - LAST_MADE) * (king ? 2 : 1)) * (Math.max(n, STEEP) / STEEP) ** 0.3);
  return {
    group: 'weapon',
    name: (king ? 'Royal ' : '') + theme.adj + ' ' + kind.name + ` (${n})`,
    sprite: `gen/${theme.weapon}-${theme.common[1]}.svg`,
    rank: king ? rankAt(n + 5) : rankAt(n),
    stat1: 'Str', stat1Modifier: power,
    stat2: kind.stat2, stat2Modifier: second,
    range: kind.range,
    cost: curve(n).weaponCost * (king ? 2 : 1),
    getStats: () => `+${power} Str, +${second} ${kind.stat2}`,
  };
}

// Some are over much quicker than the rest, mostly the ones that come running. It starts to count at floor 20 and is all there by 40
const slowAt = (n, { slow = 1 }) => 1 - (1 - slow) * Math.min(1, Math.max(0, (n - 20) / 20));
// How tough the monsters on a floor are next to the usual, going by how many of each live there. Each floor's health and
// damage are divided by it, or a floor of Shardbacks takes twice as long and twice the potions as the one after it, for the
// same gold. One that comes running lands more of its hits and saves the walk. No floor is made to hit harder than its number says
// HEALTH evens out what's left, like the weapon to be had by then. It's from bots with only what these floors drop, so that an
// hour's gold after potions climbs a little on every floor. Measure again after changing what lives on one or what drops there
const HEALTH = { 6: 0.95, 8: 0.9, 9: 1.2, 10: 1.3, 11: 1.4, 12: 1.2, 13: 1.15, 14: 1.1, 15: 1.35, 16: 1.1, 17: 1.3, 18: 0.9, 19: 1.05, 20: 0.8 };
// The share of a monster's hit that lands on these floors, where people died most in the first day of real play (12-22).
// Floor 5 isn't here: it's the boss that kills there, and softer hits didn't change how often
const SOFTER = { 3: 0.8, 4: 0.8, 6: 0.8, 7: 0.65 };
const hitShare = n => SOFTER[n] || 1;
function toughness(n) {
  const { common, rare } = livesOn(n);
  const usual = of => 0.65 * of(MONSTERS[common[0]]) + 0.35 * of(MONSTERS[rare[0]]);
  const running = usual(m => (m.chase ? 1 : 0));
  return {
    hp: usual(m => m.hp * slowAt(n, m)) / (1 + 0.15 * running) / (HEALTH[n] || 1),
    strength: Math.max(1, usual(m => m.strength * (m.chase ? 1.5 : 1))),
  };
}
function drops(n, scrolls) {
  const potion = 0.08;
  const [shard, weapon] = [0.47, 0.05];
  const scroll = Object.values(scrolls).reduce((a, b) => a + b, 0);
  return { nothing: 1 - potion - shard - weapon - scroll, ...scrolls, [`deep_${n}_shard`]: shard, [`deep_${n}`]: weapon, [potionAt(n)]: 1 };
}

function monster(n, [shape, color], king) {
  const base = MONSTERS[shape];
  const at = curve(n);
  const by = king ? { hp: 1, strength: 1 } : toughness(n); // a boss is as strong as it is
  const hp = Math.round(at.hp * base.hp / by.hp * (king ? 30 : 1));
  const type = `deep_${n}_${king ? 'king_' : ''}${shape}`;
  Constants.ENTITY_TYPES[type] = {
    name: king ? base.name + ' King' : base.name,
    sprite: `gen/${king ? 'king-' : ''}${shape}-${color}.svg`,
    maxTurnsWithoutStumble: 10,
    hp, hpMax: hp,
    strength: Math.round(at.strength * base.strength / by.strength * (king ? 2 : 1)),
    exp: Math.round(at.exp * base.hp / by.hp * (king ? 12 : 1)),
    maxMoveCd: base.speed,
    chase: king ? 6 : base.chase || 0,
    boss: !!king,
    special: king ? shape : null,
    size: king ? 1.6 : 1,
    loot: king ? { [`deep_${n}_king`]: 1 } : drops(n, scrollsOn(n, shape)),
  };
  return type;
}

function furniture([shape, color], solid) {
  const type = `deep_${shape}_${color}${solid ? '' : '_flat'}`;
  Constants.FURNITURE_TYPES[type] = {
    name: shape, sprite: `gen/${shape}-${color}.svg`, hp: solid ? 40 : 1, hpMax: solid ? 40 : 1,
    passable: !solid, blocksLos: false, attackable: true, pushable: false,
  };
  return type;
}

// the same shape as an entry in FLOOR_DATA, so a floor doesn't know which kind it is
const made = {};
function floorData(n) {
  if (Constants.FLOOR_DATA[n]) return Constants.FLOOR_DATA[n];
  if (!isFloor(n)) return null;
  if (made[n]) return made[n];
  const theme = themeOf(n);
  const lives = livesOn(n);
  const common = monster(n, lives.common);
  const rare = monster(n, lives.rare);
  const shade = Math.min(0.55, roundOf(n) * 0.12); // any darker and the walls can't be told from the floor
  const block = furniture(theme.block, true);
  const ground = furniture(theme.ground, false);
  const boss = isBossFloor(n);
  made[n] = {
    name: nameOf(n),
    monsterTarget: boss ? 12 : 30,
    boss: boss ? monster(n, lives.common, true) : null,
    layout: boss ? arena : [rooms, cave][n % 2],
    entities: { a: boss ? 0.015 : 0.04, b: boss ? 0.008 : 0.02, p: boss ? 0.02 : 0.1, q: 0.08, '-': boss ? 0.004 : 0.002, '.': 1 },
    entitySpawner: { [common]: 0.65, [rare]: 1 },
    furnitureSpawner: { [block]: 0.55, [ground]: 1 },
    floorBgColor: darker(theme.floor, shade),
    wallBgColor: darker(theme.wall, shade),
    entityCharToType: { a: common, b: rare },
    furnitureCharToType: { p: block, q: ground, '+': 'door', '-': 'crate' },
    itemsCharToType: {},
    crateLoot: { [`deep_${n}`]: 0.5, F: 0.1, E: 0.2, D: 0.2 },
  };
  return made[n];
}

// Layouts, as rows of characters: # wall, . floor, + door. 'rooms' is how the first four floors are cut up
const blank = char => Array.from({ length: SIZE }, (_, y) => Array.from({ length: SIZE }, (__, x) => (x && y && x < SIZE - 1 && y < SIZE - 1 ? char : '#')));
const isOpen = (map, x, y) => map[y] && map[y][x] !== undefined && map[y][x] !== '#';

function rooms(floor) {
  return floor.bsp(blank('.'), Math.floor(Math.log2(SIZE * SIZE)) - 1);
}
function cave() {
  let map = blank('.').map(row => row.map(c => (c === '#' || Math.random() < 0.42 ? '#' : '.')));
  for (let turn = 0; turn < 4; turn++) {
    map = map.map((row, y) => row.map((c, x) => {
      if (!x || !y || x === SIZE - 1 || y === SIZE - 1) return '#';
      let walls = 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (!isOpen(map, x + i, y + j)) walls++;
      return walls >= 5 ? '#' : '.';
    }));
  }
  return map;
}
function arena() {
  const map = blank('.');
  const mid = (SIZE - 1) / 2;
  map.forEach((row, y) => row.forEach((c, x) => { if (Math.hypot(x - mid, y - mid) > mid - 0.5) row[x] = '#'; }));
  [[-5, -5], [5, -5], [-5, 5], [5, 5]].forEach(([x, y]) => { for (let i = 0; i < 4; i++) map[mid + y + (i >> 1)][mid + x + (i & 1)] = '#'; });
  return map;
}

// Everything that can be reached from the biggest open part stays, and the rest is filled in, so nobody starts walled off
function joined(map) {
  const seen = new Set();
  let best = [];
  map.forEach((row, y) => row.forEach((c, x) => {
    if (c === '#' || seen.has(y * SIZE + x)) return;
    const part = [[x, y]];
    seen.add(y * SIZE + x);
    for (let i = 0; i < part.length; i++) {
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
        const [nx, ny] = [part[i][0] + dx, part[i][1] + dy];
        if (isOpen(map, nx, ny) && !seen.has(ny * SIZE + nx)) {
          seen.add(ny * SIZE + nx);
          part.push([nx, ny]);
        }
      });
    }
    if (part.length > best.length) best = part;
  }));
  const keep = new Set(best.map(([x, y]) => y * SIZE + x));
  map.forEach((row, y) => row.forEach((c, x) => { if (!keep.has(y * SIZE + x)) row[x] = '#'; }));
  return best.length;
}
function layOut(floor) {
  let map;
  do map = floor.layout(floor); while (joined(map) < SIZE * SIZE * 0.4);
  return map;
}

module.exports = { hitShare, floorData, deepItem, layOut, isBossFloor, isFloor, curve, goldAt, LAST_MADE };
