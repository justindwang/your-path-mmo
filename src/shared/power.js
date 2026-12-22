// How hard skills hit, how much they heal, and what a kill is worth in gold. Every number comes from here.
//
// These are the ones proposed in "YourPath gold exchange and balance proposal" (December 22, 2026). Justin hasn't
// approved them yet, so change them here and nowhere else.
const { TICK_RATE } = require('./tick');

const SHARE = { F: 0.5, E: 0.55, D: 0.6, C: 0.7, B: 0.8, A: 0.9, S: 1 };
const BASIC = ['F', 'E', 'D'];
const whole = x => Math.floor(x + 1e-6); // 13.999999999 is 14
const seconds = skill => skill.maxCd / TICK_RATE;

// What skills hit with: the same as a normal attack, but from the job's own stat if they have more of that than Strength.
// own() and fromWeapon() come with the floors branch, and until then it goes by the plain totals
function might(player) {
  const own = stat => (player.own ? player.own(stat) : player[stat]);
  const weapon = player.fromWeapon ? player.fromWeapon('strength') : 0;
  const best = Math.max(own('strength'), own(player.job.stat || 'strength'));
  return best + weapon + weapon * best / 200;
}

// How many times their hitting strength a skill does to each monster, with every swipe counted by itself. In SKILL_TYPES, `targets` is how many
// it usually hits, `hits` is how many swipes it has, and `share` is for one that doesn't go by its rank
function times(skill) {
  const reach = skill.range >= 2 && !skill.splash && BASIC.includes(skill.rank) ? 0.9 : 1;
  return (skill.share || SHARE[skill.rank]) * 2 * seconds(skill) / (skill.targets || 1) / (skill.hits || 1) * reach;
}
// `least`: a basic skill never does less than it used to
const power = (skill, player, luck = 1) => Math.max(skill.least || 0, whole(might(player) * times(skill) * luck));

// the part of somebody's health it heals. `friends` is for one that heals a group
const mending = skill => SHARE[skill.rank] * 0.03 * seconds(skill) / (skill.friends ? 1.5 : 1);
const healing = (skill, player, light = 1) => Math.max(skill.least || 0, whole(player.hpMax * mending(skill) * light));

// about what one monster is worth on this floor
const killGold = n => (n <= 4 ? 6 : Math.round(120 * n * n / (n * n + 250)));

// for a skill's description: {power} and {healing}
const percent = x => `${Math.round(x * 100)}%`;
const says = skill => skill.description.replace('{power}', () => percent(times(skill)) + ' attack').replace('{healing}', () => percent(mending(skill)));

module.exports = { times, power, healing, killGold, says };
