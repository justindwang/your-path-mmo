const Constants = require('../src/shared/constants');
const { Item } = require('../src/server/item');
const { floorData } = require('../src/server/depths');
const { rollLoot, dropsOn, chances } = require('../src/server/loot');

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
  [1, 4, 6, 9, 20].forEach((n) => [1, 200].forEach((luck) => {
    const floor = floorData(n);
    Object.keys(floor.entitySpawner).forEach((type) => {
      const { name, loot } = Constants.ENTITY_TYPES[type];
      const rolls = 40000;
      const got = {};
      for (let i = 0; i < rolls; i++) {
        const item = rollLoot(loot, luck);
        got[item] = (got[item] || 0) + 1;
      }
      const list = dropsOn(floor, luck)[name];
      const types = Object.keys(loot).filter(t => t !== 'nothing');
      list.forEach((d) => {
        const at = types.find((t) => { const item = new Item(null, t); return (item.skillName ? item.skillName + ' Scroll' : item.name) === d.name; });
        expect(Math.abs((got[at] || 0) / rolls - d.chance)).toBeLessThan(0.013);
      });
    });
  }));
  expect(chances({ a: 0.7, b: 1 })).toEqual({ a: 0.7, b: expect.closeTo(0.3) });
});
