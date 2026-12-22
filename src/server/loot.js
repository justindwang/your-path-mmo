// What monsters drop, and the list of it shown when one is pointed at (client/drops.js). Both are here, so the list says
// what really gets rolled
const Constants = require('../shared/constants');
const { getRandomFromRate } = require('../shared/util');
const { finds } = require('../shared/stats');
const { Item } = require('./item');

// Luck is a second try when nothing drops
function rollLoot(loot, luck) {
  const got = getRandomFromRate(loot);
  return got === 'nothing' && Math.random() < finds(luck) ? getRandomFromRate(loot) : got;
}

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

// { 'Slime': [{ name, sprite, rank, chance }] }, the likeliest first
function dropsOn(floor, luck) {
  const all = {};
  [...Object.keys(floor.entitySpawner), floor.boss].filter(Boolean).forEach((type) => {
    const { name, loot } = Constants.ENTITY_TYPES[type];
    const { nothing = 0, ...rest } = chances(loot);
    all[name] = Object.keys(rest).filter(t => rest[t] > 1e-9).sort((a, b) => rest[b] - rest[a]).map((t) => {
      const item = new Item(null, t);
      // every scroll is called Skill Scroll, which doesn't say what it teaches
      return { name: item.skillName ? item.skillName + ' Scroll' : item.name, sprite: item.sprite, rank: item.rank, chance: rest[t] * (1 + nothing * finds(luck)) };
    });
  });
  return all;
}

module.exports = { rollLoot, dropsOn, chances };
