const crypto = require('crypto');
const fs = require('fs');
const Constants = require('../shared/constants');
const Player = require('./player');
const { Item, ITEM_TYPES } = require('./item');
const Skill = require('./skill');
const Job = require('./job');
const Outfit = require('./outfit');

// Giving a player things from the dashboard's YourPath tab (admin.js), or taking them away: items, gold, levels, stat points,
// skills, jobs and outfits. Somebody who's playing gets them on the spot, anybody else in their save. What really changed is
// written down in grant-log.jsonl, and undo takes back exactly that, whatever they've done since.
const LOG = 'grant-log.jsonl';
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
// what a level changes, so it can be taken back to the point
// max health is their own, without what a weapon adds. It's still called hpMax in what's been written down
const kept = (k) => (k === 'hpMax' ? 'hpOwn' : k);
const NUMBERS = ['level', 'expForNext', 'hpMax', 'mpMax', 'strength', 'vitality', 'agility', 'intelligence', 'luck', 'statPoints'];
const MOST = { item: 999, gold: 1e9, level: 100, points: 999 };
const LISTS = { skill: ['skills', Constants.SKILL_TYPES], job: ['jobs', Constants.JOB_TYPES], outfit: ['outfits', Constants.OUTFIT_TYPES] };

const readLog = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const note = (entry) => fs.appendFileSync(LOG, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, { mode: 0o600 });

// an item's name, or null when there's no such thing. A floor's own weapons and what the blacksmith made aren't in ITEM_TYPES
const itemName = (id) => {
  if (has(ITEM_TYPES, id)) return ITEM_TYPES[id].name;
  if (typeof id !== 'string' || !/^[a-z_\d]{1,40}(~\d{1,6}~\d{1,6})?$/.test(id) || id.endsWith('~0~0')) return null;
  const it = new Item(null, id);
  return it.group === 'weapon' && it.name || null;
};
const named = (types) => Object.entries(types).map(([id, t]) => ({ id, name: t.name, rank: t.rank })).sort((a, b) => String(a.name).localeCompare(b.name));
// with whatever else this player has, so it can be taken
const catalog = (held) => ({
  item: [...named(ITEM_TYPES).filter((t) => t.id !== 'fists'), ...held.filter((t) => !has(ITEM_TYPES, t.id))],
  skill: named(Constants.SKILL_TYPES),
  job: named(Constants.JOB_TYPES),
  outfit: named(Constants.OUTFIT_TYPES),
});

// [{ kind, id, n }] as asked, or what's wrong with it
function check(list) {
  if (!Array.isArray(list) || !list.length || list.length > 20) return 'Nothing to give';
  for (const c of list) {
    if (!c || typeof c !== 'object') return 'Nothing to give';
    if (has(MOST, c.kind)) {
      if (!Number.isInteger(c.n) || !c.n || Math.abs(c.n) > MOST[c.kind]) return `A whole number, up to ${MOST[c.kind]}`;
      if (c.kind === 'level' && c.n < 0) return "Levels can only be given. Undo takes back ones you gave";
      if (c.kind === 'item' && (!itemName(c.id) || c.id === 'fists')) return `No item called ${c.id}`;
    } else if (!has(LISTS, c.kind) || !has(LISTS[c.kind][1], c.id)) return `No ${c.kind} called ${c.id}`;
    else if (c.n !== 1 && c.n !== -1) return 'Give it or take it';
  }
  return null;
}

const countOf = (p, id) => { const row = p.inventory.find((r) => r[0].type === id); return row ? row[1] : 0; };
function putItem(game, p, id, n) {
  for (let i = 0; i < n; i++) game.addItemToInventory(new Item(game, id), p);
  return n;
}
function takeItem(game, p, id, n) {
  let left = Math.min(n, countOf(p, id));
  const took = left;
  for (; left > 0; left--) game.removeItemFromInventory({ type: id }, p);
  if (took < n && p.weapon.type === id) { // the last one's in their hand
    p.removeWeaponStats(p.weapon);
    p.weapon = new Item(game, 'fists');
    p.applyWeaponStats(p.weapon);
    p.wearHealth();
    p.applyAgility();
    return took + 1;
  }
  return took;
}
const owns = (p, kind, id) => p[LISTS[kind][0]].some((x) => x.type === id) || (kind === 'job' && p.job.type === id) || (kind === 'outfit' && p.outfit.type === id);
function putThing(game, p, kind, id) {
  if (owns(p, kind, id)) return false;
  p[LISTS[kind][0]].push(kind === 'skill' ? new Skill(game, id) : kind === 'job' ? new Job(id) : new Outfit(id));
  return true;
}
function takeThing(p, kind, id) {
  if (!owns(p, kind, id)) return false;
  const list = p[LISTS[kind][0]];
  const at = list.findIndex((x) => x.type === id);
  if (at >= 0) list.splice(at, 1);
  else if (!list.length) return false; // the only one they have, and they're using it
  else if (kind === 'job') p.job = list.shift();
  else {
    p.outfit = list.shift();
    if (!p.dead) p.sprite = p.outfit.sprite;
  }
  if (kind === 'skill' && p.fusedSkill.list.some((s) => s.type === id)) p.fusedSkill.drop(id);
  return true;
}

// does it, and says what really changed
function apply(game, p, list) {
  const did = { items: {}, gold: 0, numbers: {}, skill: [], job: [], outfit: [], lost: { skill: [], job: [], outfit: [] } };
  const already = [];
  const label = (kind, id) => (kind === 'item' ? itemName(id) : LISTS[kind][1][id].name);
  const put = (kind, id) => (putThing(game, p, kind, id) ? did[kind].push(id) : 0);
  for (const c of list) {
    if (c.kind === 'item') {
      const n = c.n > 0 ? putItem(game, p, c.id, c.n) : -takeItem(game, p, c.id, -c.n);
      did.items[c.id] = (did.items[c.id] || 0) + n;
      if (n !== c.n) already.push(`they only had ${-n} ${label('item', c.id)}`);
    } else if (c.kind === 'gold') {
      const n = Math.max(c.n, -p.gold);
      p.gold += n;
      did.gold += n;
    } else if (c.kind === 'level' || c.kind === 'points') {
      const before = NUMBERS.map((k) => p[kept(k)]);
      if (c.kind === 'level') for (let i = 0; i < c.n; i++) p.levelUp();
      else p.statPoints = Math.max(0, p.statPoints + c.n);
      if (p.dead) p.hp = Math.min(p.hp, 0); // a level doesn't bring anyone back
      NUMBERS.forEach((k, i) => { did.numbers[k] = (did.numbers[k] || 0) + p[kept(k)] - before[i]; });
    } else if (c.n > 0) {
      if (!put(c.kind, c.id)) already.push(`they already had the ${label(c.kind, c.id)} ${c.kind}`);
      if (c.kind === 'job') { // as a Job Change Ticket gives it: with its skill and outfit
        put('skill', Constants.JOB_TYPES[c.id].skill);
        put('outfit', Constants.JOB_TYPES[c.id].outfit);
      }
    } else if (takeThing(p, c.kind, c.id)) did.lost[c.kind].push(c.id);
    else already.push(`the ${label(c.kind, c.id)} ${c.kind} couldn't be taken`);
  }
  return { did, already };
}
// takes back what a grant changed. What they've since used, sold or spent is said, not made up for
function revert(game, p, did) {
  const short = [];
  for (const [id, n] of Object.entries(did.items)) {
    if (n < 0) putItem(game, p, id, -n);
    else {
      const took = takeItem(game, p, id, n);
      if (took < n) short.push(`${n - took} of ${n} ${itemName(id)} were gone`);
    }
  }
  if (did.gold > p.gold) short.push(`${did.gold - p.gold} of the gold was spent`);
  p.gold = Math.max(0, p.gold - did.gold);
  p.brought = Math.min(p.brought || 0, p.gold);
  for (const [k, n] of Object.entries(did.numbers)) {
    if (k === 'statPoints' && n > p.statPoints) short.push(`${n - p.statPoints} of the stat points were used`);
    p[kept(k)] = Math.max(k === 'level' || k === 'hpMax' ? 1 : 0, p[kept(k)] - n);
  }
  p.wearHealth();
  p.exp = Math.max(0, Math.min(p.exp, p.expForNext - 1));
  p.applyAgility();
  for (const kind of Object.keys(LISTS)) {
    for (const id of did[kind]) if (!takeThing(p, kind, id)) short.push(`the ${LISTS[kind][1][id].name} ${kind} stayed`);
    for (const id of did.lost[kind]) putThing(game, p, kind, id);
  }
  p.enoughOfBoth();
  return short;
}

const view = (p) => ({
  held: [p.weapon, ...p.inventory.map(([it]) => it)].map((it) => ({ id: it.type, name: it.name, rank: it.rank })),
  name: p.name, level: p.level, job: p.job.type, gold: p.gold, points: p.statPoints, weapon: p.weapon.name,
  stats: ['strength', 'vitality', 'agility', 'intelligence', 'luck'].map((k) => [k, p[k]]),
  items: p.inventory.map(([it, n]) => ({ id: it.type, name: it.name, n })),
  skills: p.skills.map((s) => s.name), jobs: [p.job, ...p.jobs].map((j) => j.name), outfits: [p.outfit, ...p.outfits].map((o) => o.name),
});

function makeGrants({ game, saved, oneAtATime }) {
  // whoever this is, playing or not, held still while `task` changes them: task(player, socket). Saved after, unless it says no
  const change = ({ key, code, name }, task) => oneAtATime(key || `socket:${code}`, async () => {
    const row = key ? await saved(key) : null;
    const live = Object.values(game.players).find((p) => (key ? p.discordId === key : p.socketId === code && !p.discordId));
    if (!live && !row) return { error: key ? 'They have no character saved there any more' : 'They left the game, and had nowhere to be saved' };
    let p = live;
    if (!p) {
      p = new Player(game, null, row.name, row.job, 0, 0, key);
      p.loadSavedData(row);
    }
    if (p.name !== name) return { error: `That's ${p.name} now. Refresh and look again` };
    const out = await task(p, live && game.sockets[live.socketId]);
    if (out.error || out.look) return out;
    if (key) {
      game.keep.add(key); // even a guest who hasn't done anything else
      await game.addOrUpdatePlayer(p.exportSavedData());
    }
    return { ok: true, saved: !!key, on: !!live, now: view(p), ...out };
  });

  return {
    async person(who) {
      const out = await change(who, async (p, socket) => ({ look: view(p), on: !!socket }));
      if (out.error) return out;
      const log = readLog();
      const undone = new Set(log.filter((e) => e.did === 'undo').map((e) => e.id));
      return { ...out.look, on: out.on, catalog: catalog(out.look.held), grants: log.filter((e) => e.did === 'grant' && who.key && e.key === who.key).slice(-15).reverse().map((e) => ({ id: e.id, at: e.at, list: e.list, undone: undone.has(e.id) })) };
    },
    async grant({ list, ...who }) {
      const wrong = check(list);
      if (wrong) return { error: wrong };
      return change(who, async (p, socket) => {
        const { did, already } = apply(game, p, list);
        note({ did: 'grant', id: crypto.randomBytes(8).toString('hex'), key: who.key || null, name: p.name, list, changed: did });
        if (socket && list.some((c) => c.n > 0)) socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, { type: 'inventory', message: '- You were given something. Have a look through your menus -' });
        return { already };
      });
    },
    async ungrant({ id }) {
      const log = readLog();
      const e = log.find((x) => x.did === 'grant' && x.id === id);
      if (!e || !e.key) return { error: "That one can't be taken back" };
      const row = await saved(e.key);
      return change({ key: e.key, name: row ? row.name : e.name }, async (p) => {
        if (readLog().some((x) => x.did === 'undo' && x.id === id)) return { error: 'That was taken back already' };
        const short = revert(game, p, e.changed);
        note({ did: 'undo', id, key: e.key, name: p.name, short });
        return { short };
      });
    },
  };
}

module.exports = { makeGrants };
