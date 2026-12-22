const Constants = require('../src/shared/constants');
const { getRandomFromRate } = require('../src/shared/util');
const { lucky } = require('../src/shared/stats');
const { floorData } = require('../src/server/depths');
const { dropsOn, chances } = require('../src/server/loot');

const FLOORS = [1, 2, 3, 4, 5, 9, 10, 20, 37, 100, 250];

test('every monster on a floor is listed, with only things it has in its table', () => {
  FLOORS.forEach((n) => {
    const floor = floorData(n);
    const all = dropsOn(floor, 1);
    const types = [...Object.keys(floor.entitySpawner), floor.boss].filter(Boolean);
    // they're told apart by name
    expect(Object.keys(all)).toHaveLength(types.length);
    types.forEach((type) => {
      const { name, loot } = Constants.ENTITY_TYPES[type];
      const listed = all[name];
      expect(listed.length).toBeGreaterThan(0);
      expect(listed.length).toBeLessThanOrEqual(Object.keys(loot).filter(t => t !== 'nothing').length);
      expect(new Set(listed.map(d => d.name)).size).toBe(listed.length);
      expect(listed.map(d => d.name)).not.toContain('Skill Scroll');
      listed.forEach((d) => { expect(d.name && d.sprite && d.rank).toBeTruthy(); expect(d.chance).toBeGreaterThan(0); expect(d.chance).toBeLessThanOrEqual(1); });
    });
  });
});

test('the chances are the ones that get rolled, luck included', () => {
  const luck = 200;
  const floor = floorData(6);
  Object.keys(floor.entitySpawner).forEach((type) => {
    const { name, loot } = Constants.ENTITY_TYPES[type];
    const rolls = 100000;
    let dropped = 0;
    for (let i = 0; i < rolls; i++) {
      let got = getRandomFromRate(loot);
      if (got === 'nothing' && Math.random() < lucky(luck)) got = getRandomFromRate(loot);
      if (got !== 'nothing') dropped++;
    }
    const said = dropsOn(floor, luck)[name].reduce((sum, d) => sum + d.chance, 0);
    expect(Math.abs(dropped / rolls - said)).toBeLessThan(0.012);
  });
  expect(chances({ a: 0.7, b: 1 })).toEqual({ a: 0.7, b: expect.closeTo(0.3) });
});
