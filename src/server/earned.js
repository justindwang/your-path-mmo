// What people really earn in YourPath: how long they played and the gold they found, for each day, character, ten levels and
// floor. The dashboard reads it to set gold from here against gold from PokeLabyrinth (admin.js, 'earnings').
//
// Found is what a drop sells for, counted when whoever earned it picks it up, sold or not. Things bought, given or picked up
// after somebody else don't count, so selling them never looks like farming. Sold and spent are the shop's side of it.
// A second counts as played if a key, click or skill came in the 60 before it, so standing still isn't farming slowly.
const IDLE_MS = 60 * 1000;
const FIELDS = ['seconds', 'found', 'sold', 'spent', 'kills', 'deaths'];
const TABLE = `CREATE TABLE IF NOT EXISTS earned (
  day TEXT, who TEXT, band INTEGER, floor INTEGER, ${FIELDS.map((f) => `${f} INTEGER NOT NULL DEFAULT 0`).join(', ')},
  PRIMARY KEY (day, who, band, floor))`;
const ADD = `INSERT INTO earned (day, who, band, floor, ${FIELDS.join(', ')}) VALUES (?, ?, ?, ?, ${FIELDS.map(() => '?').join(', ')})
  ON CONFLICT(day, who, band, floor) DO UPDATE SET ${FIELDS.map((f) => `${f} = ${f} + excluded.${f}`).join(', ')}`;

const bandOf = (level) => Math.floor(level / 10) * 10;
const who = (player) => player.discordId || player.socketId;
const worth = (item) => (item.group === 'special' ? 0 : item.sellPrice ? item.sellPrice() : Math.floor((item.cost || 0) / 2));

class Earned {
  constructor(clock = Date.now) {
    this.clock = clock;
    this.lines = new Map(); // not written down yet
  }
  add(player, field, n = 1) {
    if (!player.discordId || !(n > 0)) return; // no save, so nobody to count it for
    const day = new Date(this.clock()).toISOString().slice(0, 10);
    const at = [day, player.discordId, bandOf(player.level), Number(player.floor)];
    const key = at.join('|');
    if (!this.lines.has(key)) this.lines.set(key, { at, n: Object.fromEntries(FIELDS.map((f) => [f, 0])) });
    this.lines.get(key).n[field] += n;
  }
  acted(player) { player.actedAt = this.clock(); }
  second(players) {
    const now = this.clock();
    players.forEach((p) => { if (!p.dead && now - (p.actedAt || 0) < IDLE_MS) this.add(p, 'seconds'); });
  }
  // a drop belongs to whoever beat the monster or opened the crate
  dropped(player, item) { item.earnedBy = who(player); }
  pickedUp(player, item) {
    if (item.earnedBy && item.earnedBy === who(player)) this.add(player, 'found', worth(item));
    delete item.earnedBy;
  }
  // write: game.write, one at a time with everything else that writes. Kept for the next go if it fails
  save(write) {
    const lines = [...this.lines.values()];
    if (!lines.length) return Promise.resolve();
    this.lines = new Map();
    return write((db, done) => db.serialize(() => {
      let failed = null;
      const note = (err) => { failed = failed || err; };
      db.run('BEGIN', note);
      db.run(TABLE, note);
      lines.forEach((l) => db.run(ADD, [...l.at, ...FIELDS.map((f) => l.n[f])], note));
      db.get('SELECT 1', () => db.run(failed ? 'ROLLBACK' : 'COMMIT', (err) => done(failed || err)));
    })).catch((error) => {
      lines.forEach((l) => {
        const key = l.at.join('|');
        const now = this.lines.get(key);
        if (now) FIELDS.forEach((f) => { now.n[f] += l.n[f]; });
        else this.lines.set(key, l);
      });
      console.error('Error saving what was earned:', error);
    });
  }
}

const middle = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return !s.length ? 0 : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
// rows of the table -> a line for each ten levels. Somebody who played under ten minutes there says nothing about an hour
const LEAST = 600;
function summarise(rows) {
  const people = new Map();
  rows.forEach((r) => {
    const key = `${r.band}|${r.who}`;
    const p = people.get(key) || { band: r.band, floor: 0, ...Object.fromEntries(FIELDS.map((f) => [f, 0])) };
    FIELDS.forEach((f) => { p[f] += r[f]; });
    p.floor = Math.max(p.floor, r.floor);
    people.set(key, p);
  });
  const enough = [...people.values()].filter((p) => p.seconds >= LEAST);
  return [...new Set(enough.map((p) => p.band))].sort((a, b) => a - b).map((band) => {
    const here = enough.filter((p) => p.band === band);
    const seconds = here.reduce((n, p) => n + p.seconds, 0);
    const hourly = here.map((p) => (p.found * 3600) / p.seconds);
    const all = (f) => Math.round((here.reduce((n, p) => n + p[f], 0) * 3600) / seconds);
    return { band, players: here.length, hours: Math.round(seconds / 360) / 10, middle: Math.round(middle(hourly)), most: Math.round(Math.max(...hourly)),
      found: all('found'), sold: all('sold'), spent: all('spent'), kills: all('kills'), deaths: Math.round((here.reduce((n, p) => n + p.deaths, 0) * 36000) / seconds) / 10, floor: Math.max(...here.map((p) => p.floor)) };
  });
}

module.exports = { Earned, summarise, worth };
