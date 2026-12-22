// What bosses do besides hitting whoever's next to them. The tiles about to be hit turn red first, and after WARN_TICKS
// everyone still on one is hurt, once, and the tiles flash. So it can be walked out of, and stunning the boss stops it.
// Its ordinary hits stay clear of that on both sides. One used to land just before the red came up, so it looked like the
// red was hurting, or right after, so it looked like the red hit for more than it does
const Constants = require('../shared/constants');
const { randomColor, getRandomFromRate, random } = require('../shared/util');

const WARN_TICKS = 26; // 1.3 seconds: two steps for the slowest player
const REST_TICKS = 120;
const FLASH_TICKS = 8; // how long the tiles light up when it lands
const CLEAR_TICKS = 12; // between an ordinary hit and the red, longer than the number from the hit is up
const NOTICES = 7; // tiles
const POWER = 2; // times its ordinary hit
const HELPERS = 3;

const RED = [232, 67, 47];
const FLASH = [255, 241, 196];

const box = (x, y, r) => {
  const out = [];
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) out.push([x + i, y + j]);
  return out;
};
const lines = (x, y, ways, length) => ways.reduce((out, [dx, dy]) => out.concat(Array.from({ length }, (_, i) => [x + dx * (i + 1), y + dy * (i + 1)])), []);
const PLUS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

// each: the tiles to hit, from where the boss (b), the nearest player (p) and everyone near (all) are
const SPECIALS = {
  // jumps on you
  frog: (b, p) => box(p.x, p.y, 1),
  // a cloud all around it
  sporeling: b => box(b.x, b.y, 2),
  // claws shut along both its lines, the way you'd stand to hit it
  crab: b => lines(b.x, b.y, PLUS, 8),
  // every other tile
  petal: b => box(b.x, b.y, 4).filter(([x, y]) => (x + y + b.x + b.y) % 2),
  // under everyone's feet, and next to them
  ghost: (b, p, all) => all.reduce((out, o) => out.concat([[o.x, o.y]], lines(o.x, o.y, PLUS, 1)), []),
  // a ring of falling rock. Right up against it is safe
  golem: b => box(b.x, b.y, 3).filter(([x, y]) => Math.max(Math.abs(x - b.x), Math.abs(y - b.y)) > 1),
  // charges your way, three wide
  woolly: (b, p) => {
    const across = Math.abs(p.x - b.x) >= Math.abs(p.y - b.y);
    const way = across ? [Math.sign(p.x - b.x), 0] : [0, Math.sign(p.y - b.y)];
    return [-1, 0, 1].reduce((out, side) => out.concat(lines(b.x + (across ? 0 : side), b.y + (across ? side : 0), [way], 8)), []);
  },
  // calls for help instead: see land()
  bat: b => box(b.x, b.y, 3).filter(() => Math.random() < 0.3).slice(0, HELPERS),
  // needles all eight ways
  prickle: b => lines(b.x, b.y, PLUS.concat(DIAGONAL), 5),
  // fire falling here and there, and on you
  flamelet: (b, p) => [[p.x, p.y]].concat(Array.from({ length: 22 }, () => [b.x + random(-4, 4), b.y + random(-4, 4)])),
  // snow in rows, with a clear row between them
  snowling: b => box(b.x, b.y, 5).filter(([, y]) => (y - b.y) % 2 === 0),
  // rolls around in a big diamond
  cub: b => box(b.x, b.y, 3).filter(([x, y]) => Math.abs(x - b.x) + Math.abs(y - b.y) <= 3),
};

const near = (boss, floor) => floor.entityManager.objects
  .filter(o => o.type === 'player' && !o.dead)
  .map(o => ({ o, far: Math.max(Math.abs(o.x - boss.x), Math.abs(o.y - boss.y)) }))
  .filter(({ far }) => far <= NOTICES)
  .sort((a, b) => a.far - b.far)
  .map(({ o }) => o);

function strike(boss, floor, player) {
  const hurt = Math.floor(boss.strength * POWER * (1 - player.damageReduction));
  const note = { cd: Constants.DEFAULT_CD, val: hurt, offsetX: 0, offsetY: 0, color: randomColor('red') };
  if (player.dodges > 0) {
    player.dodges -= 1;
    note.val = 'MISS';
    note.color = randomColor('purple');
  } else {
    player.takeDamage(hurt);
  }
  floor.damageLayer.set(player.x, player.y, note);
}

function land(boss, floor) {
  const { warned } = floor;
  floor.warned = null;
  if (boss.special === 'bat') {
    const Entity = boss.constructor;
    warned.forEach((key) => {
      const [x, y] = key.split(',').map(Number);
      const monsters = floor.entityManager.objects.filter(o => o.type !== 'player').length;
      if (monsters <= floor.monsterTarget + HELPERS && boss.canMoveTo(x, y)) floor.entityManager.add(floor.number, x, y, new Entity(boss.game, getRandomFromRate(floor.entitySpawner)));
    });
    return;
  }
  floor.landed = warned;
  floor.landedFor = FLASH_TICKS;
  floor.entityManager.objects.filter(o => o.type === 'player' && !o.dead && warned.has(o.x + ',' + o.y)).forEach(o => strike(boss, floor, o));
}

// one tick. True while it's busy with this, and so doesn't walk or hit
function useSpecial(boss) {
  const floor = boss.game.floors[boss.floor];
  if (floor.landed && --floor.landedFor <= 0) floor.landed = null;
  if (floor.warned) {
    if (boss.stunCd > 0) {
      floor.warned = null;
      boss.specialCd = REST_TICKS;
      return false;
    }
    if (--boss.specialCd > 0) return true;
    land(boss, floor);
    boss.specialCd = REST_TICKS;
    boss.currActionCd = boss.maxActionCd;
    return true;
  }
  if (boss.stunCd > 0) return false;
  if (boss.specialCd === undefined) boss.specialCd = REST_TICKS / 2;
  if (--boss.specialCd > 0) return false;
  // it has only just hit somebody, so the red waits a moment
  if (boss.maxActionCd - boss.currActionCd < CLEAR_TICKS) {
    boss.specialCd = 1;
    return false;
  }
  const all = near(boss, floor);
  if (!all.length) {
    boss.specialCd = 10; // looks again in a moment
    return false;
  }
  const tiles = SPECIALS[boss.special](boss, all[0], all).filter(([x, y]) => floor.map.canMoveThroughTile(x, y));
  floor.warned = new Set(tiles.map(([x, y]) => x + ',' + y));
  floor.warnedBy = boss;
  boss.specialCd = WARN_TICKS;
  return true;
}

// what a tile looks like just before it's hit and as it is: redder the closer it gets, and then a flash. Nothing otherwise
function warningAt(floor, key) {
  if (floor.landed && floor.landed.has(key)) return { color: FLASH, share: 1 };
  if (!floor.warned || !floor.warned.has(key)) return null;
  const gone = 1 - floor.warnedBy.specialCd / WARN_TICKS;
  return { color: RED, share: 0.7 + 0.1 * Math.min(3, Math.floor(gone * 4)) };
}

module.exports = { useSpecial, warningAt, SPECIALS, WARN_TICKS, CLEAR_TICKS, FLASH_TICKS };
