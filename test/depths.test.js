const Game = require('../src/server/game');
const Player = require('../src/server/player');
const { Item } = require('../src/server/item');
const { floorData, deepItem, curve, goldAt, isBossFloor } = require('../src/server/depths');
const Entity = require('../src/server/entity');
const { useSpecial, SPECIALS, WARN_TICKS, CLEAR_TICKS } = require('../src/server/boss');
const { draw, PALETTES } = require('../src/shared/art');
const fs = require('fs');
const Constants = require('../src/shared/constants');
const { truncateToFiveCharacters } = require('../src/shared/util');

let game;
beforeAll(() => { jest.useFakeTimers(); game = new Game(); });

const DEEP = Array.from({ length: 96 }, (_, i) => i + 5);
const walkable = (floor, x, y) => { const t = floor.map.get(x, y); return !!t && t.type !== 'wall'; };

test('every spot on a deep floor can be reached, the exit too', () => {
  DEEP.forEach((n) => {
    for (let again = 0; again < 3; again++) {
      delete game.floors[n];
      game.openFloor(n);
      const floor = game.floors[n];
      const open = [];
      floor.map.each((t, x, y) => { if (walkable(floor, x, y)) open.push([x, y]); });
      const todo = [open[0]];
      const seen = new Set([String(open[0])]);
      while (todo.length) {
        const [x, y] = todo.pop();
        [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].forEach((p) => {
          if (walkable(floor, p[0], p[1]) && !seen.has(String(p))) { seen.add(String(p)); todo.push(p); }
        });
      }
      expect(seen.size).toBe(open.length);
      expect(open.filter(([x, y]) => floor.map.get(x, y).type === 'exit').length).toBe(1);
    }
  });
});

test('everything on a deep floor has a picture, and bosses are on every fifth', () => {
  DEEP.forEach((n) => {
    const things = [...game.floors[n].entityManager.objects, ...game.floors[n].furnitureManager.objects];
    things.filter(o => o.sprite.startsWith('gen/')).forEach(o => expect(draw(o.sprite)).toContain('<svg'));
    expect(things.filter(o => o.boss).length).toBe(isBossFloor(n) ? 1 : 0);
    const king = deepItem(`deep_${n}_king`);
    expect(draw(king.sprite)).toContain('<svg');
  });
});

test('a deep item is the same after a save', () => {
  const item = new Item(game, 'deep_12_king');
  expect(new Item(game, item.type).stat1Modifier).toBe(item.stat1Modifier);
  expect(deepItem('deep_4')).toBe(null);
  expect(deepItem('deep_12x')).toBe(null);
});

test('hand-made floors are untouched, and an empty deep floor is let go', () => {
  expect(floorData(3)).toBe(Constants.FLOOR_DATA[3]);
  game.floors[7].lastUsed = 0;
  game.floors[2].lastUsed = 0;
  game.closeEmptyFloors();
  expect(game.floors[7]).toBe(undefined);
  expect(game.floors[2]).toBeTruthy();
});

test('floors 5 to 30 have the names written down for them', () => {
  expect([5, 6, 15, 30, 31, 100].map(n => floorData(n).name)).toEqual(['Misty Lake', 'Bamboo Woods', "Ocean's Edge", 'Magma Chambers', 'Deep Misty Lake', 'Silent Stone Mountain']);
});

test('every boss warns first, hurts only who stays on the red, and a stun stops it', () => {
  Object.keys(SPECIALS).forEach((shape) => {
    game.openFloor(10);
    const floor = game.floors[10];
    floor.warned = null;
    floor.entityManager.objects.slice().forEach(o => floor.entityManager.remove(o));
    floor.furnitureManager.objects.slice().forEach(o => floor.furnitureManager.remove(o));
    const boss = new Entity(game, floor.boss);
    boss.special = shape;
    floor.entityManager.add(10, 12, 12, boss);
    game.addPlayer({ id: shape, emit() {} }, shape, 'warrior');
    const player = game.players[shape];
    game.floors[player.floor].entityManager.remove(player);
    floor.entityManager.add(10, 12, 14, player);
    player.hp = player.hpMax = 1e6;
    const until = (done) => { let n = 0; while (!done() && n++ < 300) { boss.currActionCd = 0; useSpecial(boss); } return n; };
    until(() => floor.warned);
    expect(floor.warned.size).toBeGreaterThan(0);
    const spots = [...floor.warned].map(k => k.split(',').map(Number));
    const [x, y] = spots.find(([a, b]) => a !== 12 || b !== 12);
    if (!floor.entityManager.getFirst(x, y)) floor.entityManager.move(x, y, player);
    expect(player.hp).toBe(1e6);
    expect(until(() => !floor.warned)).toBeLessThanOrEqual(WARN_TICKS + 1);
    if (shape !== 'bat') expect(player.hp).toBeLessThan(1e6);
    until(() => floor.warned);
    boss.stunCd = 5;
    const hp = player.hp;
    useSpecial(boss);
    expect(floor.warned).toBe(null);
    expect(player.hp).toBe(hp);
    floor.entityManager.remove(player);
    delete game.players[shape];
    delete game.sockets[shape];
  });
});

test('there is no last floor, and every one has its own name', () => {
  expect(new Set(Array.from({ length: 5000 }, (_, i) => floorData(i + 5).name)).size).toBe(5000);
  DEEP.slice(1).forEach(n => {
    ['hp', 'exp', 'weapon'].forEach(k => expect(curve(n)[k]).toBeGreaterThan(curve(n - 1)[k]));
    expect(curve(n).strength).toBeGreaterThanOrEqual(curve(n - 1).strength); // whole numbers, and it climbs slowly down there
    expect(goldAt(n)).toBeGreaterThan(goldAt(n - 1));
    expect(goldAt(n)).toBeLessThan(120);
  });
  [101, 500, 1000, 3000, 99999].forEach((n) => {
    game.openFloor(n);
    const floor = game.floors[n];
    floor.entityManager.objects.forEach(o => ['hp', 'strength', 'exp'].forEach(k => expect(Number.isFinite(o[k]) && o[k] > 0).toBe(true)));
    [`deep_${n}`, `deep_${n}_king`, `deep_${n}_shard`].forEach((type) => {
      const item = new Item(game, type);
      expect(Number.isFinite(item.cost)).toBe(true);
      expect(new Item(game, JSON.parse(JSON.stringify(item.type))).name).toBe(item.name);
    });
    expect(floor.floorBgColor).toMatch(/^#[0-9a-f]{6}$/);
    delete game.floors[n];
  });
});

test('what a kill drops is worth more on every floor than on the one before, whoever lives there', () => {
  const worth = (loot) => { // a roll goes down the list, so the last one gets what is left
    let left = 1, sum = 0;
    Object.entries(loot).forEach(([type, chance]) => {
      const share = Math.min(left, chance);
      left -= share;
      if (type !== 'nothing' && !/scroll|potion/.test(type)) sum += share * new Item(game, type).sellPrice();
    });
    return sum;
  };
  const usual = (n) => {
    let last = 0;
    return Object.entries(floorData(n).entitySpawner).filter(([type]) => type !== 'goblin_king').reduce((sum, [type, upTo]) => {
      const share = Math.min(1, upTo) - last;
      last = Math.min(1, upTo);
      return sum + share * worth(Constants.ENTITY_TYPES[type].loot);
    }, 0);
  };
  for (let n = 5; n <= 60; n++) expect([n, usual(n) >= usual(n - 1)]).toEqual([n, true]);
});

test('no floor is much tougher than its neighbours, and none hits harder than its number says', () => {
  for (let n = 5; n <= 60; n++) {
    const [[a, share], [b]] = Object.entries(floorData(n).entitySpawner);
    const usual = k => share * Constants.ENTITY_TYPES[a][k] + (1 - share) * Constants.ENTITY_TYPES[b][k];
    expect(usual('hp') / curve(n).hp).toBeGreaterThan(0.75);
    expect(usual('hp') / curve(n).hp).toBeLessThan(2);
    expect(usual('strength')).toBeLessThanOrEqual(curve(n).strength + 1);
  }
});

test('big numbers are short', () => {
  expect([999, 1234, 15300000, 2.5e12, 1e15, 4e40].map(truncateToFiveCharacters)).toEqual(['999', '1.2K', '15.3M', '2.5T', '1.0Qa', '4.0e40']);
});

test('a weapon counts for more with more Strength of their own, and no lasting HP', () => {
  game.addPlayer({ id: 'own', emit() {} }, 'own', 'warrior');
  const p = game.players.own;
  p.removeWeaponStats(p.weapon);
  p.strength = 50;
  p.vitality = 20;
  p.weapon = new Item(game, 'desolation');
  p.applyWeaponStats(p.weapon);
  expect([p.strength, p.vitality, p.own('strength'), p.own('vitality')]).toEqual([60, 95, 50, 20]);
  expect(p.hitStrength()).toBe(60 + (10 * 50) / 100);
});

test('potions heal their number or a share, and the dear swords sell for what they did', () => {
  const potion = new Item(game, 'big_hp_potion');
  expect([potion.healsFor(400), potion.healsFor(10000)]).toEqual([500, 3500]);
  expect(new Item(game, 'tiny_hp_potion').healsFor(10000)).toBe(10);
  expect(['excalibur', 'barans_blades', 'big_hp_potion'].map(t => new Item(game, t).sellPrice())).toEqual([7500, 5000, 150]);
});

test('what a deep monster drops adds up, and they all drop as often', () => {
  const loot = n => Object.values(Constants.ENTITY_TYPES).filter(e => e.loot && e.loot[`deep_${n}_shard`]).map(e => [e.name, e.loot]);
  [6, 40].forEach((n) => {
    floorData(n);
    loot(n).forEach(([, l]) => { const v = Object.values(l); expect(v.slice(0, -1).reduce((a, b) => a + b, 0)).toBeCloseTo(0.92, 6); });
  });
  const shard = (n, name) => loot(n).find(([who]) => who === name)[1][`deep_${n}_shard`];
  expect(shard(6, 'Gloom Bat')).toBeCloseTo(0.47, 6);
  expect(shard(40, 'Gloom Bat')).toBeCloseTo(0.47, 6);
});

test('sell all sells every one of that item and nothing else', () => {
  const said = [];
  const socket = { id: 'seller', emit: (type, m) => said.push(m.message) };
  game.addPlayer(socket, 'seller', 'knight');
  const p = game.players.seller;
  p.gold = 0;
  const shard = new Item(game, 'deep_10_shard');
  p.inventory = [[shard, 5], [new Item(game, 'hp_potion'), 4], [new Item(game, 'ascension_crystal'), 2]];
  const sell = m => game.handleMenuInput(socket, { type: 'use-sell', ...m });
  const bag = () => p.inventory.map(([item, n]) => [item.type, n]);
  sell({ index: 0 });
  expect(p.gold).toBe(shard.sellPrice());
  sell({ index: 0, all: shard.name });
  expect(p.gold).toBe(shard.sellPrice() * 5);
  expect(said.pop()).toBe(`- Sold 4x ${shard.name} for ${shard.sellPrice() * 4} gold -`);
  sell({ index: 0, all: shard.name }); // a second click, with potions there now
  sell({ index: 1, all: p.inventory[1][0].name }); // can't be sold
  expect(bag()).toEqual([['hp_potion', 4], ['ascension_crystal', 2]]);
  expect(p.gold).toBe(shard.sellPrice() * 5);
});

test('every monster has a picture, and the slime has its own', () => {
  const { draw } = require('../src/shared/art');
  [5, 20, 60].forEach(n => floorData(n));
  Object.values(Constants.ENTITY_TYPES).filter(e => e.sprite).forEach(e => {
    const has = e.sprite.startsWith('gen/') ? !!draw(e.sprite) : require('fs').existsSync(`public/assets/${e.sprite}`);
    expect([e.name, has]).toEqual([e.name, true]);
  });
  expect(Constants.ENTITY_TYPES.slime.sprite).toBe('slime.png');
});

test('a point in Vitality is worth the same whenever it is spent, and more than the rules give is kept', () => {
  const make = (id, more) => { game.addPlayer({ id, emit() {} }, id, 'knight'); const p = game.players[id]; if (more) p.loadSavedData({ ...p.exportSavedData(), ...more }); return p; };
  const spend = (p, n) => { for (; n > 0; n--) game.playerIncreaseStat(p, 'vitality'); };
  const early = make('early'), late = make('late');
  for (let i = 0; i < 49; i++) { early.levelUp(); spend(early, 1); late.levelUp(); }
  spend(late, 49);
  expect([early.hpMax, late.hpMax]).toEqual([1020, 1020]);
  // from before: more than that stays, and still goes up. Less is made up
  const old = make('old', { level: 50, vitality: 40, hpMax: 1500, hp: 1500 });
  expect(old.hpMax).toBe(1500);
  old.levelUp();
  expect(old.hpMax).toBe(1518);
  expect(make('thin', { level: 50, vitality: 1, hpMax: 69, hp: 69 }).hpMax).toBe(520);
  // on a weapon it's only while it's in hand, and never in a save
  old.inventory.push([new Item(game, 'desolation'), 1], [new Item(game, 'wooden_sword'), 1]);
  const use = (type) => game.playerUseItem(old, old.inventory.findIndex(([i]) => i.type === type), { emit() {} });
  use('desolation');
  expect([old.hpMax, old.exportSavedData().hpMax]).toEqual([1518 + 780, 1518]);
  use('wooden_sword');
  expect(old.hpMax).toBe(1518);
});

test('a deep monster is worth a twentieth of a level at most', () => {
  game.addPlayer({ id: 'skip', emit() {} }, 'skip', 'knight');
  const p = game.players.skip;
  while (p.level < 40) p.levelUp();
  let kills = 0;
  while (p.level < 41) { p.gainExp(10000); kills++; }
  expect(kills).toBeGreaterThanOrEqual(20);
});

test('the red tiles never hurt before they land, and a boss leaves room around them for its ordinary hits', () => {
  [5, 10, 15, 20, 25, 35, 55, 60].forEach((n) => {
    const id = 'red' + n;
    game.addPlayer({ id, emit() {} }, 'Red', 'knight');
    const player = game.players[id];
    game.playerChangeFloor(player, n);
    const floor = game.floors[n];
    floor.entityManager.objects.filter(o => o !== player && !o.boss).forEach(o => floor.entityManager.remove(o));
    const boss = floor.entityManager.objects.find(o => o.boss);
    let tick = 0, up = 0, lastHit = -99, landed = -99, reds = 0, hits = 0;
    player.takeDamage = (amount) => {
      if (amount === player.hurtBy(boss.strength * 2)) {
        expect(up).toBe(WARN_TICKS - 1);
        expect(floor.landed).not.toBe(null);
        landed = tick;
        reds++;
      } else {
        expect(floor.warned).toBeFalsy();
        expect(tick - landed).toBeGreaterThanOrEqual(20);
        lastHit = tick;
        hits++;
      }
    };
    for (; tick < 20 * 60; tick++) {
      if (Math.abs(boss.x - player.x) + Math.abs(boss.y - player.y) > 2) {
        const to = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, y]) => [player.x + x, player.y + y]).find(([x, y]) => boss.canMoveTo(x, y));
        if (to) floor.entityManager.move(to[0], to[1], boss);
      }
      const before = floor.warned;
      boss.update();
      if (floor.warned && !before) { expect(tick - lastHit).toBeGreaterThanOrEqual(CLEAR_TICKS); up = 0; } else if (floor.warned) up++;
    }
    expect(reds).toBeGreaterThan(4);
    expect(hits).toBeGreaterThan(20);
    floor.entityManager.remove(player);
    delete game.players[id];
    delete game.sockets[id];
  });
});

test('it hurts 30% less with a weapon that only reaches the next tile, from anything', () => {
  game.addPlayer({ id: 'close', emit() {} }, 'close', 'knight');
  const p = game.players.close;
  const hurt = (type) => { p.weapon = new Item(game, type); return p.hurtBy(100); };
  expect(['fists', 'excalibur', 'deep_7', 'twig', 'deep_6', 'heavens_arrow'].map(hurt)).toEqual([70, 70, 70, 100, 100, 100]);
  p.hp = p.hpMax = 1000;
  p.weapon = new Item(game, 'excalibur');
  const wolf = new Entity(game, 'wolf');
  Object.assign(wolf, { strength: 100, floor: p.floor, x: p.x, y: p.y });
  wolf.attack(p);
  expect(p.hp).toBe(930);
  p.weapon = new Item(game, 'twig');
  wolf.attack(p);
  expect(p.hp).toBe(830);
});

test("a boss's red attack hurts 30% less with a melee weapon too", () => {
  const hurtWith = (weapon, id) => {
    game.addPlayer({ id, emit() {} }, 'Red', 'knight');
    const player = game.players[id];
    game.playerChangeFloor(player, 5);
    const floor = game.floors[5];
    floor.warned = null;
    const boss = floor.entityManager.objects.find(o => o.boss);
    floor.entityManager.objects.filter(o => o !== player && o !== boss).forEach(o => floor.entityManager.remove(o));
    const [x, y] = [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1]].map(([a, b]) => [boss.x + a, boss.y + b]).find(([a, b]) => player.canMoveTo(a, b));
    floor.entityManager.move(x, y, player);
    player.weapon = new Item(game, weapon);
    player.hp = player.hpMax = 1e6;
    boss.specialCd = 1;
    let ticks = 0;
    do { boss.currActionCd = 0; useSpecial(boss); } while (player.hp === 1e6 && ticks++ < 100);
    floor.entityManager.remove(player);
    delete game.players[id];
    delete game.sockets[id];
    return [1e6 - player.hp, boss.strength * 2];
  };
  const [far, full] = hurtWith('twig', 'redfar');
  const [close] = hurtWith('excalibur', 'redclose');
  expect(far).toBe(full);
  expect(close).toBe(Math.floor(full * 0.7));
});

test('monsters on floors 3, 4, 6 and 7 hit softer, and everywhere else as hard as their numbers say', () => {
  const p = new Player(game, null, 'Tester', 'knight', 12, 12, null);
  p.weapon = new Item(game, 'deep_5'); // it reaches past the next tile, so nothing else softens the hit
  p.reading = false;
  const hit = (floor) => {
    game.openFloor(floor);
    const monster = new Entity(game, Object.keys(floorData(floor).entitySpawner)[0]);
    Object.assign(monster, { floor, x: 5, y: 5 });
    monster.strength = 100;
    p.floor = floor;
    p.hp = p.hpMax = 1000;
    monster.attack(p);
    return 1000 - p.hp;
  };
  expect([2, 3, 4, 5, 6, 7, 8, 20].map(hit)).toEqual([100, 80, 80, 100, 80, 65, 100, 100]);
});

test('a floor\'s shard is the color of the monsters there, and every color has its picture', () => {
  for (let n = 5; n <= 60; n++) {
    const color = Constants.ENTITY_TYPES[Object.keys(floorData(n).entitySpawner)[0]].sprite.match(/-([a-z]+)\.svg$/)[1];
    expect(deepItem(`deep_${n}_shard`).sprite).toBe(`shards/${color}.png`);
  }
  Object.keys(PALETTES).forEach(color => expect(fs.existsSync(`${__dirname}/../public/assets/shards/${color}.png`)).toBe(true));
});

test('shards are worth more and more past floor 50, and what nobody has to fight for is not', () => {
  const sells = type => new Item(null, type).sellPrice();
  expect([30, 50, 100, 200, 400, 1000].map(n => sells(`deep_${n}_shard`))).toEqual([112, 129, 196, 285, 406, 643]);
  for (let n = 51; n < 1000; n++) expect(sells(`deep_${n}_shard`)).toBeGreaterThanOrEqual(sells(`deep_${n - 1}_shard`));
  expect(sells('deep_1000')).toBeLessThanOrEqual(720);
  expect(goldAt(1000)).toBeLessThan(120); // the blacksmith, travel, Cash Flow and Golden Touch go by this
});
