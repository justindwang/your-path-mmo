const crypto = require('crypto');
const Constants = require('../shared/constants');
const { sign, good } = require('./link');

// Looking on while somebody plays, from a stream in PokeLabyrinth's Low-Key Cafe. A watcher's page sends a pass, and gets what
// that one player sees: their own screen, with the map, their status, skills and menus (Justin, 12-23). Never whose account it
// is, or anything of anybody else's but what's drawn of them. Only somebody in the game can be watched, so there's nothing of a start screen or a login to see.
//
// PokeLabyrinth's server makes a pass once the player has let that watcher in, and a new one every so often while it lasts
// (its server/src/yourpathLink.js): <who>.<who else>.<good until>.<random>.<signature>
//   signed with the secret both servers have, under a name of its own ('yourpath-watch'), so a login pass is no good here and
//   this one is no good for logging in. It works once, and it's watched on for LASTS and no longer without the next one.
//   who: the save's key (link.js), scrambled with the secret. A key can be a Discord id, and a watcher has no business with it.
//   There can be two, for a character still on the key from before they had a Discord. 0 for none
const LONGEST = 60 * 1000; // a pass is used within this
const CLOCKS = 30 * 1000; // how far apart the two servers' clocks can be
const GOOD_FOR = 30 * 1000; // how long PokeLabyrinth makes them good for
const LASTS = 45 * 1000;
const MOST = 200; // watchers at once, over everybody
const EVERY = Math.max(1, Math.round(Constants.TICK_RATE / 10)); // ticks between updates: ten a second

const PASS = /^(([0-9a-f]{32})\.(0|[0-9a-f]{32})\.(\d{13})\.([0-9a-f]{32}))\.([0-9a-f]{64})$/;
const whoIs = (secret, key) => sign(secret, 'yourpath-who', key).toString('hex').slice(0, 32);

// a pass -> who can be watched with it, or null
function makeWatchChecker(secret) {
  const used = new Map();
  return (pass, now = Date.now()) => {
    if (!good(secret) || typeof pass !== 'string' || pass.length > 300) return null;
    const m = pass.match(PASS);
    if (!m) return null;
    const [, body, who, also, until, random, signature] = m;
    if (!crypto.timingSafeEqual(sign(secret, 'yourpath-watch', body), Buffer.from(signature, 'hex'))) return null;
    if (Number(until) + CLOCKS < now || Number(until) > now + LONGEST + CLOCKS) return null;
    used.forEach((end, key) => { if (end < now) used.delete(key); });
    if (used.has(random)) return null;
    used.set(random, Number(until) + CLOCKS);
    return also === '0' ? [who] : [who, also];
  };
}

// What's drawn of anything on the map (client/smooth.js), and nothing else: a player there comes with all they own
const SEEN = ['sprite', 'name', 'hp', 'hpMax', 'stunned', 'size', 'socketId', 'agility', 'dead'];
const seen = (thing) => {
  if (!thing) return thing;
  const out = {};
  SEEN.forEach((key) => { if (thing[key] !== undefined) out[key] = thing[key]; });
  return out;
};

// What the screen of whoever's playing shows of them (client/renderer.js and input.js), and nothing they have besides
const THEIRS = ['socketId', 'name', 'sprite', 'dead', 'travel', 'level', 'exp', 'expForNext', 'job', 'jobStat', 'gear', 'title', 'gold', 'floor', 'x', 'y',
  'hp', 'hpMax', 'mp', 'mpMax', 'strength', 'vitality', 'agility', 'intelligence', 'luck', 'statPoints', 'weapon', 'inventory', 'skills', 'outfits', 'jobs', 'fusedSkill'];
// the lists that are the same for everybody, only while that menu's open
const FOR_MENU = { shop: 'shop', playerList: 'stats' };

// all a watcher gets, out of what the player's own page gets (game.js, createUpdate): their screen, and which menu's open on it
function forWatchers(update, menu = 'none') {
  const { t, floor, map, sprites, smash, damage } = update;
  const player = { menu };
  THEIRS.forEach((key) => { if (update.player[key] !== undefined) player[key] = update.player[key]; });
  const out = { t, floor, map, sprites: sprites.map(row => Array.from(row, seen)), smash, damage, player };
  Object.keys(FOR_MENU).forEach((key) => { if (menu === FOR_MENU[key]) out[key] = update[key]; });
  return out;
}

class Watching {
  constructor(game, secret) {
    this.game = game;
    this.secret = secret;
    this.check = makeWatchChecker(secret);
    this.seats = new Map(); // socket -> { group, until }
    this.groups = new Map(); // who -> { keys, sockets, sent, on }: everybody watching the same player gets the same update
    this.ended = new Map(); // who -> no pass from before this is any good
    this.names = new WeakMap(); // player -> { key, who }
    this.ticks = 0;
  }

  // a watcher's page has a pass: its first, or one to carry on with
  open(socket, pass) {
    const keys = this.check(pass);
    const seat = this.seats.get(socket);
    if (keys && keys.some(who => Number(pass.split('.')[2]) <= this.ended.get(who))) return false;
    if (!keys || !socket.connected || (!seat && this.seats.size >= MOST)) return false;
    const until = Date.now() + LASTS;
    if (seat && seat.group.keys[0] === keys[0]) {
      seat.group.keys = keys;
      seat.until = until;
      return true;
    }
    this.close(socket);
    let group = this.groups.get(keys[0]);
    if (!group) this.groups.set(keys[0], group = { keys, sockets: new Set(), sent: {}, on: null });
    group.sockets.add(socket);
    group.sent = {}; // they've seen nothing yet, so the next one's whole
    this.seats.set(socket, { group, until });
    socket.emit(Constants.MSG_TYPES.WATCH, { on: !!group.on });
    return true;
  }

  close(socket) {
    const seat = this.seats.get(socket);
    if (!seat) return;
    this.seats.delete(socket);
    seat.group.sockets.delete(socket);
    if (!seat.group.sockets.size) this.groups.delete(seat.group.keys[0]);
  }

  // PokeLabyrinth says a player isn't to be watched any more (admin.js, unwatch): it's over now for whoever's watching, and
  // the passes made until then are no good, used or not. at: when, by the clock that makes the passes
  end(keys, at) {
    const now = Date.now();
    this.ended.forEach((until, who) => { if (until + CLOCKS < now) this.ended.delete(who); });
    keys.map(key => whoIs(this.secret, key)).forEach((who) => {
      this.ended.set(who, at + GOOD_FOR);
      this.groups.forEach((group) => {
        if (!group.keys.includes(who)) return;
        [...group.sockets].forEach((socket) => {
          this.close(socket);
          socket.emit(Constants.MSG_TYPES.WATCH, { over: true });
        });
      });
    });
  }

  whoIs(player) {
    const known = this.names.get(player);
    if (known && known.key === player.discordId) return known.who;
    const who = player.discordId ? whoIs(this.secret, player.discordId) : null;
    this.names.set(player, { key: player.discordId, who });
    return who;
  }

  // Before each round of updates. True when this one goes out to watchers too
  due() {
    if (!this.seats.size || this.ticks++ % EVERY) return false;
    const now = Date.now();
    this.seats.forEach(({ until }, socket) => {
      if (until > now) return;
      this.close(socket);
      socket.emit(Constants.MSG_TYPES.WATCH, { over: true });
    });
    const playing = new Map();
    Object.values(this.game.players).forEach((player) => { const who = this.whoIs(player); if (who) playing.set(who, player); });
    this.groups.forEach((group) => {
      const player = group.keys.map(who => playing.get(who)).find(Boolean) || null;
      if (player === group.on) return;
      group.on = player;
      group.sent = {};
      this.tell(group, Constants.MSG_TYPES.WATCH, { on: !!player });
    });
    return this.groups.size > 0;
  }

  tell(group, type, message) {
    group.sockets.forEach(socket => socket.emit(type, message));
  }

  // a player's own update, on its way to them
  pass(player, update) {
    this.groups.forEach((group) => {
      if (group.on !== player) return;
      this.game.sendChanges({ sent: group.sent, emit: (type, message) => this.tell(group, type, message) }, forWatchers(update, player.lookingAt));
    });
  }
}

// A page is either playing or watching, whichever it was first, so nothing a watcher sends ever gets to the game
function inLane(socket, type) {
  const here = type === Constants.MSG_TYPES.WATCH ? 'watch' : 'play';
  if (!socket.data.here) socket.data.here = here;
  return socket.data.here === here;
}

module.exports = { Watching, inLane, makeWatchChecker, forWatchers, whoIs, LASTS };
