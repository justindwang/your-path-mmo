// The blacksmith: gold for a better version of a weapon somebody already has.
//
// Sharpening adds a share of the weapon's Strength each time. There's no last level, and each one costs more than the one before.
// Raising brings a weapon up to a deeper floor's strength and keeps its name, its look, its range and its sharpening. It uses up
// a weapon found on that floor, so nobody gets a deep one by running down the stairs.
//
// What's been done to a weapon is in its type, 'excalibur~60~5' for one raised to floor 60 and sharpened 5 times, so a save has
// nothing new to keep. It sells for what the plain one does: gold put in here never comes back out, or gold from PokeLabyrinth
// could go in as sharpening and come out as something sold.
const { deepItem, curve, goldAt } = require('./depths');
const { lucky } = require('../shared/stats');

const SHARPER = 0.04;                           // of the weapon's Strength, for each level
const KILLS = { sharpen: 60, raise: 300 };      // what they cost, in what a kill on their deepest floor is worth
const STEEPER = 1.5;
const LEAST_GOLD = 6;                           // a kill's worth on the first floors
const DEEP_POWER = { Vit: 1.15, Agi: 1, Int: 0.7 }; // hammers, sabres and staffs, as in depths.js
const GRADE = { S: 1.5, A: 1.25 };              // a raised shop weapon against a floor's own. A boss's is 1.5 too
const REACH = { 1: 1, 2: 1.2, 3: 1 / 0.7, 4: 1.7, 5: 2 };

const gives = (weapon, stat) => [1, 2, 3].reduce((sum, i) => sum + (weapon['stat' + i] === stat ? weapon['stat' + i + 'Modifier'] : 0), 0);
// what each point of a weapon's Strength is worth, with its reach and what else it gives (shared/stats.js says what those do)
const extras = weapon => REACH[weapon.range] * (1 + Math.min(100, gives(weapon, 'Agi')) / 200) * (1 + gives(weapon, 'Vit') / 50)
  * (1 + gives(weapon, 'Int') / 200) * (1 + lucky(gives(weapon, 'Luck')));
// two figures, so a price is easy to read: 5,634 is 5,600
const tidy = (n) => { const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.round(n / step) * step; };

const WORKED = /^([a-z_\d]+)~(\d{1,6})~(\d{1,6})$/;
function readType(type) {
  const found = WORKED.exec(type);
  return found ? { plain: found[1], floor: Number(found[2]), level: Number(found[3]) } : { plain: type, floor: 0, level: 0 };
}
const writeType = ({ plain, floor, level }) => (floor || level ? `${plain}~${floor}~${level}` : plain);
const foundOn = plain => { const deep = /^deep_(\d+)(_king)?$/.exec(plain); return deep ? { floor: Number(deep[1]), king: !!deep[2] } : null; };

function sharpened(strength, level) {
  return Math.max(strength + level, Math.round(strength * (1 + SHARPER * level))); // a weak one still gains a point each time
}
// the plain weapon's numbers -> the ones it has now
function worked(data, { plain, floor, level }) {
  if (data.group !== 'weapon' || data.stat1Modifier === undefined) return data;
  const slot = [1, 2, 3].find(i => data['stat' + i] === 'Str');
  if (!slot) return data;
  const out = { ...data };
  if (floor) {
    const own = foundOn(plain);
    const like = deepItem(`deep_${floor}${own && own.king ? '_king' : ''}`);
    if (own) {
      out['stat' + slot + 'Modifier'] = Math.round(curve(floor).weapon * DEEP_POWER[data.stat2] * (own.king ? 1.5 : 1));
      out.stat2Modifier = like.stat2Modifier;
      out.rank = like.rank;
    } else {
      out['stat' + slot + 'Modifier'] = Math.round(curve(floor).weapon * (GRADE[data.rank] || 1) / extras(data));
    }
    out.name = `${data.name.replace(/ \+\d+$/, '')} +${floor}`;
  }
  out['stat' + slot + 'Modifier'] = sharpened(out['stat' + slot + 'Modifier'], level);
  if (level) out.name += ` ★${level}`;
  // a floor's weapon writes its own line, from before any of this
  const line = [1, 2, 3].filter(i => out['stat' + i]).map(i => `+${out['stat' + i + 'Modifier']} ${out['stat' + i]}`).join(', ');
  out.getStats = () => line;
  return out;
}

const deepest = player => Math.max(player.floor, (player.stats.find(s => s.key === 'highest_floor') || {}).count || 1);
const killWorth = player => Math.max(LEAST_GOLD, goldAt(deepest(player)));
const sharpenCost = (player, level) => tidy(KILLS.sharpen * killWorth(player) * level ** STEEPER);
const raiseCost = player => tidy(KILLS.raise * killWorth(player));

const strengthOf = item => gives(item, 'Str');
// the weapon raising this one would use up: from the deepest floor they have one of, and a boss's only if there's no other
function fuel(player, floor) {
  return player.inventory.map(([item]) => ({ item, from: foundOn(item.type) }))
    .filter(({ from }) => from && from.floor > floor)
    .sort((a, b) => b.from.floor - a.from.floor || a.from.king - b.from.king)[0];
}

function makeSmith(Item) {
  const make = (game, parts) => new Item(game, writeType(parts));
  // -1 is the weapon in hand, and the rest are places in the bag
  const at = (player, index) => (index === -1 ? player.weapon : (player.inventory[index] || [])[0]);

  function offers(game, player, item) {
    const now = readType(item.type);
    const next = make(game, { ...now, level: now.level + 1 });
    const own = foundOn(now.plain);
    const uses = fuel(player, now.floor || (own ? own.floor : 0));
    const raised = uses && make(game, { ...now, floor: uses.from.floor });
    return {
      sharpen: { type: next.type, name: next.name, strength: strengthOf(next), cost: sharpenCost(player, now.level + 1) },
      // never one that would make it weaker, as Excalibur is stronger than a floor 10 weapon
      raise: raised && strengthOf(raised) > strengthOf(item)
        ? { type: raised.type, name: raised.name, strength: strengthOf(raised), cost: raiseCost(player), uses: uses.item.name, usesType: uses.item.type } : null,
    };
  }
  // what the screen shows: every weapon with Strength they have, the one in hand first
  function look(game, player) {
    return [[player.weapon, 1, -1], ...player.inventory.map(([item, amount], i) => [item, amount, i])]
      .filter(([item]) => item.group === 'weapon' && strengthOf(item) > 0)
      .map(([item, amount, index]) => ({
        index, amount, type: item.type, name: item.name, rank: item.rank, sprite: item.sprite, stats: item.getStats(), strength: strengthOf(item),
        ...offers(game, player, item),
      }));
  }

  // `type` and `cost` are what the screen showed. If either has changed since, nothing happens
  function work(game, player, { index, type, what, cost, uses }) {
    const item = Number.isInteger(index) ? at(player, index) : null;
    if (!item || item.type !== type || item.group !== 'weapon' || !(strengthOf(item) > 0) || !['sharpen', 'raise'].includes(what)) return { no: 'That weapon has moved, so pick it again' };
    const offer = offers(game, player, item)[what];
    if (!offer || offer.cost !== cost || offer.usesType !== uses) return { no: 'That has changed, so have another look' };
    if (player.gold < offer.cost) return { no: "Sorry, but you're broke" };

    player.gold -= offer.cost;
    // gold from PokeLabyrinth is spent first, as in the shop (exchange.js), and the dashboard counts it as spent (earned.js)
    if (player.swappable > player.gold) player.swappable = player.gold;
    if (game.earned) game.earned.add(player, 'spent', offer.cost);

    const better = new Item(game, offer.type);
    if (index === -1) {
      player.removeWeaponStats(item);
      player.weapon = better;
      player.applyWeaponStats(better);
      player.wearHealth();
      player.applyPace();
    } else {
      game.removeItemFromInventory(item, player);
      game.addItemToInventory(better, player);
    }
    if (what === 'raise') game.removeItemFromInventory(player.inventory.find(([i]) => i.type === offer.usesType)[0], player);
    return { done: `${what === 'raise' ? 'Raised' : 'Sharpened'} to ${better.name}`, type: better.type };
  }
  return { look, work };
}

module.exports = { makeSmith, worked, readType, extras, tidy, gives };
