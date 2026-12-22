// What a point in each stat does. The server plays by it, and the client and the menu read it from here.
//
// A point counts from the moment it's spent, whenever that is, and one on a weapon counts while it's in hand.
// Strength: 1% more of the weapon's, for each of their own (player.js, power.js)
// Agility: quicker, a little with each point. Steps stop at 100, and attacks go on gaining more slowly
// Vitality: 2% more health
// Intelligence: 1 more MP, and skills come back sooner, half a percent more often with each point
// Luck: the chance a hit counts twice, and that a monster with nothing on it is looked over again
const PACE = [[1, 10], [10, 9], [25, 8], [50, 7], [75, 6], [100, 5]]; // Agility, and ticks between steps
function stepTicks(agility) {
  if (agility >= 100) return 5;
  const i = Math.max(1, PACE.findIndex(([at]) => agility < at));
  const [[a, from], [b, to]] = [PACE[i - 1], PACE[i]];
  return from + (to - from) * Math.max(0, agility - a) / (b - a);
}
const attackTicks = agility => stepTicks(agility) / (1 + Math.max(0, agility - 100) / 200);
const healthAt = level => 20 + 10 * (level - 1);
const healthFor = (level, vitality) => Math.floor(healthAt(level) * (1 + vitality / 50));
const mpFor = (level, intelligence) => 20 + level + intelligence;
const skillTicks = (maxCd, intelligence) => Math.round(maxCd / (1 + intelligence / 200));
const lucky = luck => luck / (luck + 400);

module.exports = { stepTicks, attackTicks, healthAt, healthFor, mpFor, skillTicks, lucky };
