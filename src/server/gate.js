// The stairs on a boss floor stay shut for somebody until they've beaten its boss, so nobody gets deep by only running
// (Justin, 12-24). It's each player's own: nobody waits for anybody else, and beating one counts for good. Floors somebody
// had already been to when this came in stay open to them, so it only ever asks on the deepest floor they've reached.
const Constants = require('../shared/constants');
const { isBossFloor } = require('./depths');

const NEAR = 7; // tiles from the boss, as far as it notices people
const deepest = player => (player.stats.find(s => s.key === 'highest_floor') || {}).count || 1;
const shutFor = (player, floor = player.floor) => isBossFloor(floor) && deepest(player) <= floor && player.bossBeaten < floor;

// who hit it, by their character's id, so leaving and coming back in the middle of a fight doesn't lose it
function hit(boss, player) {
  if (boss.boss) (boss.hitBy || (boss.hitBy = new Set())).add(player.uid);
}

// Everyone on the floor who hit it counts, even if it got them first, and so does whoever stood near without hitting (a healer).
// Gives back who it opened the stairs for
function beaten(game, floor, boss) {
  const helped = p => (boss.hitBy && boss.hitBy.has(p.uid)) || (!p.dead && Math.max(Math.abs(p.x - boss.x), Math.abs(p.y - boss.y)) <= NEAR);
  return Object.values(game.players).filter(p => p.floor === floor.number && helped(p) && shutFor(p)).map((p) => {
    p.bossBeaten = floor.number;
    return p;
  });
}

const bossName = floor => Constants.ENTITY_TYPES[floor.boss].name;
const bossOn = floor => floor.entityManager.objects.find(o => o.boss);
const why = floor => (bossOn(floor) ? `Beat the ${bossName(floor)} to open the stairs` : `The ${bossName(floor)} is on its way back. Beat it to open the stairs`);

module.exports = { shutFor, hit, beaten, bossOn, why, NEAR };
