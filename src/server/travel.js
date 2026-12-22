// The Ascension Shard: at the top of the shop, it takes somebody to a floor they've been to, for gold. They have to stand
// still while it works, and a hit or a step stops it, so it isn't a way out of a fight. The gold only goes once they arrive,
// so one that was stopped costs nothing.
const { floorData, goldAt, isBossFloor } = require('./depths');
const { TICK_RATE } = require('../shared/tick');

const EVERY = 5; // floors
const CAST_TICKS = 3 * TICK_RATE;
const priceKills = floor => (floor <= 20 ? 20 + 2 * floor : 60 * Math.sqrt(floor / 20)); // a trip costs what this many kills on that floor are worth. It climbs by less and less past floor 20
const LEAST_PRICE = 50;
const SAFE = 8; // tiles from a boss when they arrive. It notices people at 7

// in steps of 50 at most, so that far down a deeper floor still costs more than the one before
const tidy = (n) => { const step = Math.min(50, 10 ** Math.max(1, Math.floor(Math.log10(n)) - 1)); return Math.round(n / step) * step; };
const priceOf = floor => Math.max(LEAST_PRICE, tidy(priceKills(floor) * goldAt(floor)));
const deepest = player => Math.max(player.floor, (player.stats.find(s => s.key === 'highest_floor') || {}).count || 1);

// floor 1 and every fifth one they've reached, but not the one they're on, running upward
function stops(player) {
  const out = player.floor === 1 ? [] : [1];
  for (let n = EVERY; n <= deepest(player); n += EVERY) if (n !== player.floor) out.push(n);
  return out;
}
const look = player => stops(player).map(floor => ({ floor, name: floorData(floor).name, cost: priceOf(floor), boss: isBossFloor(floor) }));

// `cost` is what the list showed. The answer is why not, if it didn't start
function begin(player, { floor, cost }) {
  if (player.dead) return "You can't travel when dead";
  if (!Number.isInteger(floor) || !stops(player).includes(floor) || priceOf(floor) !== cost) return 'That has changed, so have another look';
  if (player.gold < cost) return "Sorry, but you're broke";
  if (player.travel) return 'You are already on your way';
  player.nextMove = null;
  player.travel = { floor, cost, left: CAST_TICKS, x: player.x, y: player.y, from: player.floor };
  return null;
}

// one tick. Says what to tell them, if anything
function carryOn(game, player) {
  const { travel } = player;
  if (!travel) return null;
  const stop = (why) => { player.travel = null; return why; };
  if (player.dead) return stop(null);
  if (travel.hit) return stop('You got hit, so the shard stopped');
  if (player.x !== travel.x || player.y !== travel.y || player.floor !== travel.from) return stop('You moved, so the shard stopped');
  if (--travel.left > 0) return null;
  if (player.gold < travel.cost) return stop("Sorry, but you're broke");
  player.travel = null;
  player.gold -= travel.cost;
  // gold from PokeLabyrinth is spent first, as in the shop (exchange.js), and the dashboard counts it as spent (earned.js)
  if (player.swappable > player.gold) player.swappable = player.gold;
  if (game.earned) game.earned.add(player, 'spent', travel.cost);
  game.playerChangeFloor(player, travel.floor, SAFE);
  return null;
}

module.exports = { look, begin, carryOn, priceOf, stops, EVERY, CAST_TICKS, SAFE };
