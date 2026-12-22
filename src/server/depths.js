// Every floor past the ones made by hand (FLOOR_DATA in constants.js). What lives on a floor depends only on its number, so
// floor 23 is the same place for everyone and after every restart. Its layout is new each time it's opened, like the others.
const Constants = require('../shared/constants');

const SIZE = Constants.MAP_SIZE;
const LAST_MADE = Math.max(...Object.keys(Constants.FLOOR_DATA).map(Number));
const BOSS_EVERY = 5;

// speed: ticks between steps, 20 a second. chase: how many tiles away it notices somebody and comes after them
const MONSTERS = {
  flamelet: { name: 'Flamelet', hp: 1, strength: 1, speed: 20 },
  bat: { name: 'Gloom Bat', hp: 0.6, strength: 0.8, speed: 10, chase: 4 },
  sporeling: { name: 'Sporeling', hp: 1.2, strength: 0.8, speed: 20 },
  prickle: { name: 'Prickle', hp: 1.3, strength: 1.3, speed: 30 },
  ghost: { name: 'Wisp', hp: 0.8, strength: 0.9, speed: 16, chase: 4 },
  golem: { name: 'Shardback', hp: 1.8, strength: 1.2, speed: 30, chase: 2 },
};
const THEMES = [
  { name: 'Ember Hollow', color: 'ember', floor: '#6b3a34', wall: '#2a1a24', monsters: ['flamelet', 'bat'], block: 'rubble', ground: 'patch', weapon: 'hammer', adj: 'Ember' },
  { name: 'Spore Grotto', color: 'spore', floor: '#3f5a52', wall: '#33264a', monsters: ['sporeling', 'bat'], block: 'shrooms', ground: 'patch', weapon: 'staff', adj: 'Spore' },
  { name: 'Frozen Reach', color: 'frost', floor: '#b9d6e4', wall: '#3d5f86', monsters: ['golem', 'ghost'], block: 'crystal', ground: 'patch', weapon: 'sabre', adj: 'Frost' },
  { name: 'Thorn Dunes', color: 'dune', floor: '#d3b27c', wall: '#7a5236', monsters: ['prickle', 'flamelet'], block: 'deadtree', ground: 'rubble', weapon: 'hammer', adj: 'Thorn' },
  { name: 'Moonlit Crypt', color: 'crypt', floor: '#4a4d68', wall: '#1f2033', monsters: ['ghost', 'bat'], block: 'grave', ground: 'patch', weapon: 'sabre', adj: 'Moon' },
  { name: 'Crystal Vein', color: 'crystal', floor: '#2f5f64', wall: '#1d2c40', monsters: ['golem', 'sporeling'], block: 'crystal', ground: 'patch', weapon: 'staff', adj: 'Shard' },
];
const WEAPONS = {
  hammer: { name: 'Hammer', stat2: 'Vit', range: 1, power: 1.15 },
  sabre: { name: 'Sabre', stat2: 'Agi', range: 1, power: 1 },
  staff: { name: 'Staff', stat2: 'Int', range: 3, power: 0.7 },
};
// the themes come round again deeper down, each time under a new name, darker, and with another second monster
const ROUNDS = ['', 'Deep', 'Lost', 'Silent', 'Broken', 'Hungry', 'Forgotten', 'Cursed', 'Hollowed', 'Ancient', 'Drowned', 'Starless', 'Nameless', 'Endless', 'Dying', 'Last'];

// Health, exp and weapons grow by a share each floor, so a weapon from the floor you're on always takes about as many hits.
// Past floor 30 the share is smaller, or floor 100 would be counted in trillions. Damage only grows by a set amount:
// players' health goes up by about the same with every level, so anything faster would end in one hit
const STEEP = 30;
const depth = n => n - LAST_MADE;
const grow = (n, early, late) => early ** (Math.min(n, STEEP) - LAST_MADE) * late ** Math.max(0, n - STEEP);
const curve = n => ({
  hp: Math.round(60 * grow(n, 1.3, 1.12)),
  strength: Math.round(10 + 3 * depth(n)),
  exp: Math.round(40 * grow(n, 1.22, 1.08)),
  weapon: Math.round(8 * grow(n, 1.3, 1.12)),
  shard: Math.round(20 * grow(n, 1.15, 1.05)),
});
const rankAt = n => (n < 10 ? 'D' : n < 15 ? 'C' : n < 20 ? 'B' : n < 30 ? 'A' : 'S');

const isFloor = n => Number.isInteger(n) && n >= 1 && n <= Constants.LAST_FLOOR;
const isBossFloor = n => n > LAST_MADE && n % BOSS_EVERY === 0;
const themeOf = n => THEMES[(depth(n) - 1) % THEMES.length];
const roundOf = n => Math.floor((depth(n) - 1) / THEMES.length);
const nameOf = n => `${ROUNDS[roundOf(n)]} ${themeOf(n).name}`.trim();
// the first round has the pair that suits the theme, and after that the second one is somebody new, in their own color
function livesOn(n) {
  const [common, second] = themeOf(n).monsters;
  const others = Object.keys(MONSTERS).filter(shape => shape !== common);
  const rare = others[(others.indexOf(second) + roundOf(n)) % others.length];
  return { common, rare, rareColor: roundOf(n) ? THEMES[(depth(n) - 1 + roundOf(n)) % THEMES.length].color : themeOf(n).color };
}
const darker = (hex, by) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - by)).toString(16).padStart(2, '0')).join('');

// A deep weapon is all in its name, 'deep_12' or 'deep_15_king', so a save only has to keep that
function deepItem(type) {
  const found = /^deep_(\d{1,4})(_king|_shard)?$/.exec(type);
  if (!found || Number(found[1]) <= LAST_MADE || !isFloor(Number(found[1]))) return null;
  const n = Number(found[1]);
  const theme = themeOf(n);
  if (found[2] === '_shard') return { group: 'material', name: theme.adj + ' Shard', sprite: 'monster_shard.png', rank: 'E', cost: curve(n).shard, getStats: () => 'Material from floor ' + n };
  const kind = WEAPONS[theme.weapon];
  const king = !!found[2];
  const power = Math.round(curve(n).weapon * kind.power * (king ? 1.5 : 1));
  const second = Math.max(1, Math.round(5 + depth(n) * (king ? 2 : 1)));
  return {
    group: 'weapon',
    name: (king ? 'Royal ' : '') + theme.adj + ' ' + kind.name + ' +' + n,
    sprite: `gen/${theme.weapon}-${theme.color}.svg`,
    rank: king ? rankAt(n + 5) : rankAt(n),
    stat1: 'Str', stat1Modifier: power,
    stat2: kind.stat2, stat2Modifier: second,
    range: kind.range,
    cost: Math.min(5000, power * 12),
    getStats: () => `+${power} Str, +${second} ${kind.stat2}`,
  };
}

function monster(n, shape, color, king) {
  const base = MONSTERS[shape];
  const at = curve(n);
  const hp = Math.round(at.hp * base.hp * (king ? 15 : 1));
  const type = `deep_${n}_${king ? 'king_' : ''}${shape}`;
  Constants.ENTITY_TYPES[type] = {
    name: king ? base.name + ' King' : base.name,
    sprite: `gen/${king ? 'king-' : ''}${shape}-${color}.svg`,
    maxTurnsWithoutStumble: 10,
    hp, hpMax: hp,
    strength: Math.round(at.strength * base.strength * (king ? 2 : 1)),
    exp: Math.round(at.exp * base.hp * (king ? 12 : 1)),
    maxMoveCd: base.speed,
    chase: king ? 6 : base.chase || 0,
    boss: !!king,
    size: king ? 1.6 : 1,
    loot: king ? { [`deep_${n}_king`]: 1 } : { nothing: 0.45, [`deep_${n}_shard`]: 0.5, [`deep_${n}`]: 0.05 },
  };
  return type;
}

function furniture(theme, shape, solid) {
  const type = `deep_${shape}_${theme.color}`;
  Constants.FURNITURE_TYPES[type] = {
    name: shape, sprite: `gen/${shape}-${theme.color}.svg`, hp: solid ? 40 : 1, hpMax: solid ? 40 : 1,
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
  const common = monster(n, lives.common, theme.color);
  const rare = monster(n, lives.rare, lives.rareColor);
  const shade = roundOf(n) * 0.025;
  const block = furniture(theme, theme.block, true);
  const ground = furniture(theme, theme.ground, false);
  const boss = isBossFloor(n);
  made[n] = {
    name: nameOf(n),
    monsterTarget: boss ? 12 : 30,
    boss: boss ? monster(n, lives.common, theme.color, true) : null,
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

module.exports = { floorData, deepItem, layOut, isBossFloor, isFloor, curve, LAST_MADE };
