// How hard a skill hits, or how much it heals: a set amount (`damage` or `heal` in SKILL_TYPES), plus a share of the
// player's own stats (`scale`). `scale: { strength: 3 }` adds 300% of their Strength. It's all worked out here.
//
// The shares for the ten job skills are the ones Justin gave them in the first Your Path (js/skill.js there). The rest
// are stand-ins until the balance pass, which can change this one function and the numbers in SKILL_TYPES.
const SHORT = { strength: 'Str', agility: 'Agi', intelligence: 'Int', luck: 'Luck', vitality: 'Vit' };

function power(skill, player) {
  const own = Object.entries(skill.scale || {}).reduce((sum, [stat, share]) => sum + player[stat] * share, 0);
  return Math.floor((skill.damage || skill.heal || 0) + own);
}

// '15 + 150% Str', for a skill's description
function says(skill) {
  const set = skill.damage || skill.heal;
  const shares = Object.entries(skill.scale || {}).map(([stat, share]) => `${Math.round(share * 100)}% ${SHORT[stat]}`);
  return [set >= 1000 ? `${set / 1000}k` : set, ...shares].filter(Boolean).join(' + ');
}

module.exports = { power, says };
