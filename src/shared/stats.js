// What a point in each stat does. The server plays by it, and the client and the menu read it from here.
//
// A point counts from the moment it's spent, whenever that is, and one on a weapon counts while it's in hand.
// Strength: 1% more of the weapon's, for each of their own (player.js, power.js)
// Agility: quicker, a little with each point. Steps stop at 100, and attacks go on gaining more slowly
// Vitality: 2% more health
// Intelligence: 1 more MP, and skills come back sooner, half a percent more often with each point
// Luck: the chance a hit counts twice (lucky), and that a monster with nothing on it is looked over again (finds)
const { TICK_RATE } = require('./tick');
const PACE = [[1, 10], [10, 9], [25, 8], [50, 7], [75, 6], [100, 5]]; // Agility, and ticks between steps
function stepTicks(agility) {
  if (agility >= 100) return 5;
  const i = Math.max(1, PACE.findIndex(([at]) => agility < at));
  const [[a, from], [b, to]] = [PACE[i - 1], PACE[i]];
  return from + (to - from) * Math.max(0, agility - a) / (b - a);
}
// Walking starts closer to its fastest than attacking does, since getting to the next monster is most of a fight
const walkTicks = agility => Math.min(stepTicks(agility), 7.5 - 2.5 * Math.min(agility, 100) / 100);
const attackTicks = agility => stepTicks(agility) / (1 + Math.max(0, agility - 100) / 400);
const START = { strength: 2, vitality: 1, agility: 1, intelligence: 1, luck: 1 }; // what everybody begins with
const healthAt = level => 20 + 10 * (level - 1);
const healthFor = (level, vitality) => Math.floor(healthAt(level) * (1 + vitality / 50));
const mpFor = (level, intelligence) => 20 + level + intelligence;
const skillTicks = (maxCd, intelligence) => Math.round(maxCd / (1 + intelligence / 200));
const finds = luck => luck / (luck + 200);
const lucky = luck => luck / (luck + 400);

// What a stat does, in words, and what the next point changes. `me` is a player as the client has it, or the server's own
const two = x => String(Math.round(x * 100) / 100);
const big = x => Math.floor(x + 1e-6).toLocaleString('en-US');
const hitWith = (own, weapon) => own + weapon + weapon * own / 100;
function explain(stat, me) {
  const own = s => me[s] - me.gear[s];
  const from = me[stat], then = (does, say, a, b, points = 1) => ({ does, say, now: a, next: b, points });
  const skill = me.fusedSkill && me.fusedSkill.list.length ? me.fusedSkill.maxCd : 0;
  // the server counts whole ticks, so a short cooldown can take a few points to change
  let sooner = 1;
  while (skill && sooner < 400 && skillTicks(skill, from + sooner) === skillTicks(skill, from)) sooner++;
  const lines = {
    strength: () => [then('Every hit does more damage, and your weapon counts for more.', 'Damage a hit', ...[0, 1].map(n => big(hitWith(own('strength') + n, me.gear.strength))))],
    vitality: () => [then('You have more health.', 'Max HP', ...[0, 1].map(n => big(me.hpMax + healthFor(me.level, own('vitality') + n) - healthFor(me.level, own('vitality')))))],
    agility: () => [
      then('You attack and walk faster. Walking is as fast as it gets at 100.', 'Attacks a second', ...[0, 1].map(n => two(TICK_RATE / attackTicks(from + n)))),
      from < 100 && then('', 'Steps a second', ...[0, 1].map(n => two(TICK_RATE / walkTicks(from + n)))),
    ],
    intelligence: () => [
      then('You have more MP, and your skill comes back sooner.', 'Max MP', ...[0, 1].map(n => big(me.mpMax + n))),
      skill ? then('', 'Skill cooldown', ...[0, sooner].map(n => two(skillTicks(skill, from + n) / TICK_RATE) + 's'), sooner) : then('', 'Cooldowns', ...[0, 1].map(n => two(100 / (1 + (from + n) / 200)) + '%')),
    ],
    luck: () => [then('A hit can count twice, and a monster that drops nothing can get a second chance to drop something.', 'Chance to hit twice as hard', ...[0, 1].map(n => two(100 * lucky(from + n)) + '%')),
      then('', 'Chance to look again', ...[0, 1].map(n => two(100 * finds(from + n)) + '%'))],
  }[stat]().filter(Boolean);
  // skills hit with the job's own stat when it's higher than Strength (might in power.js)
  if (me.jobStat === stat && stat !== 'strength') {
    const best = n => Math.max(own('strength'), own(stat) + n);
    lines.push(then(`As ${/^[aeiou]/i.test(me.job) ? 'an' : 'a'} ${me.job}, your skills hit with this when it's higher than your Strength.`, 'Skill strength', ...[0, 1].map(n => big(hitWith(best(n), me.gear.strength)))));
  }
  return lines;
}

module.exports = { START, explain, stepTicks, walkTicks, attackTicks, healthAt, healthFor, mpFor, skillTicks, lucky, finds };
