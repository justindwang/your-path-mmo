// What the monsters on a floor can drop, and how often, for the list shown when one is pointed at (client/drops.js).
// It comes from the same tables the drops are rolled from, so it can't say something else
const Constants = require('../shared/constants');
const { lucky } = require('../shared/stats');
const { Item } = require('./item');

// the chance of each, the way getRandomFromRate rolls them: one after the other, until the whole is used up
function chances(loot) {
  let left = 1;
  const out = {};
  Object.keys(loot).forEach((type) => {
    out[type] = Math.max(0, Math.min(loot[type], left));
    left -= out[type];
  });
  return out;
}

// { 'Slime': [{ name, sprite, rank, chance }] }, the likeliest first. Luck is a second try when nothing drops (player.js)
function dropsOn(floor, luck) {
  const all = {};
  [...Object.keys(floor.entitySpawner), floor.boss].filter(Boolean).forEach((type) => {
    const { name, loot } = Constants.ENTITY_TYPES[type];
    const { nothing = 0, ...rest } = chances(loot);
    all[name] = Object.keys(rest).filter(t => rest[t] > 1e-9).sort((a, b) => rest[b] - rest[a]).map((t) => {
      const item = new Item(null, t);
      // every scroll is called Skill Scroll, which doesn't say what it teaches
      return { name: item.skillName ? item.skillName + ' Scroll' : item.name, sprite: item.sprite, rank: item.rank, chance: rest[t] * (1 + nothing * lucky(luck)) };
    });
  });
  return all;
}

module.exports = { dropsOn, chances };
