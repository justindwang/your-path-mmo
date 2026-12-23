const fs = require('fs');
const sqlite3 = require('sqlite3');

// Gold going to PokeLabyrinth and coming from it, at a computer in its cafe. Its server sets the rate, the fee and who's asking,
// and moves the gold on its own side (server/src/yourpathSwap.js there). This side only says what somebody has, and takes gold
// away or gives it, once for each swap's id. Asked through admin.js, so only that server can, signed with the shared secret.
//
// All of somebody's gold can go, what they had before this opened too (Justin, 12-22), except what came from PokeLabyrinth, which
// can't go back. `brought` is how much of that they still have: it's spent first, and it's in the character's own row, so it and
// the gold are always saved together.
//
// A swap's answer is written down with the change to the gold, both or neither, and asking again with the same id gets the same
// answer and changes nothing. A no is written down too: PokeLabyrinth hands gold back after one, so it can't turn into a yes.
//
// To stop it at once, both ways, with no restart: `touch exchange.off` in the folder playerdata.db is in. Delete the file and it's
// on again. A swap that was halfway waits, and finishes then. YOURPATH_EXCHANGE=off does the same from the start
const TABLE = 'CREATE TABLE IF NOT EXISTS swaps (id TEXT PRIMARY KEY, who TEXT, gold INTEGER, answer TEXT, at INTEGER)';
const KEY = /^(\d{17,20}|pl_[\w:-]{1,64})$/;
const ID = /^[0-9a-f]{32}$/;
const MOST = 1e12;

const isOn = () => (process.env.YOURPATH_EXCHANGE || '').trim() !== 'off' && !fs.existsSync('./exchange.off');

const canGo = (p) => Math.max(0, p.gold - (p.brought || 0));

function makeExchange({ game, saved, oneAtATime }) {
  const playing = (key) => Object.values(game.players).find((p) => p.discordId === key);
  const off = { error: 'The exchange is off in YourPath' };

  const answered = (id) => new Promise((resolve, reject) => {
    const db = new sqlite3.Database('./playerdata.db');
    db.configure('busyTimeout', 5000);
    db.serialize(() => {
      db.run(TABLE);
      db.get('SELECT answer FROM swaps WHERE id = ?', [id], (err, row) => { db.close(); if (err) reject(err); else resolve(row ? JSON.parse(row.answer) : null); });
    });
  });

  // the change to their row, if there is one, and the answer. All of it or none
  const settle = (id, key, gold, answer) => game.write((db, done) => db.serialize(() => {
    let failed = null;
    const note = (err) => { failed = failed || err; };
    db.run('BEGIN IMMEDIATE', note);
    if (answer.ok) {
      db.run('UPDATE players SET gold = gold + ?, brought = COALESCE(brought, 0) + ? WHERE discordId = ? AND gold + ? >= 0', [gold, Math.max(0, gold), key, gold],
        function changed(err) { note(err || (this.changes === 1 ? null : new Error('that character has changed'))); });
    }
    db.run('INSERT INTO swaps (id, who, gold, answer, at) VALUES (?, ?, ?, ?, ?)', [id, key, gold, JSON.stringify(answer), Date.now()], note);
    db.get('SELECT 1', () => db.run(failed ? 'ROLLBACK' : 'COMMIT', (err) => done(failed || err)));
  }));

  return {
    // keys: what they could be saved under, best first (their Discord, then their account there)
    async purse({ keys }) {
      if (!isOn()) return off;
      for (const key of Array.isArray(keys) ? keys.slice(0, 2) : []) {
        const p = KEY.test(key) && (playing(key) || await saved(key));
        if (p) return { key, name: p.name, level: p.level, gold: p.gold, can: canGo(p) };
      }
      return { none: true };
    },
    // gold: below 0 takes it from them, above 0 gives it
    swap({ id, key, gold }) {
      if (!isOn()) return off;
      if (!ID.test(id) || !KEY.test(key) || !Number.isInteger(gold) || !gold || Math.abs(gold) > MOST) return { error: "That isn't a swap" };
      return oneAtATime(key, async () => {
        const before = await answered(id);
        if (before) return before;
        // what's in the database is brought up to date first, so the change is made to what they really have
        const p = playing(key);
        if (p) await game.addOrUpdatePlayer(p.exportSavedData());
        const row = p || await saved(key);
        const no = !row ? "There's no character there" : gold < 0 && canGo(row) < -gold ? 'They have less than that to swap' : null;
        const answer = no ? { no } : { ok: true };
        // whoever's playing changes at the same moment as the queue takes the job, so no save of the old gold can come after it
        const live = answer.ok && playing(key);
        const came = Math.max(0, gold);
        if (live) { live.gold += gold; live.brought += came; }
        try {
          await settle(id, key, gold, answer);
        } catch (error) {
          if (live) { live.gold -= gold; live.brought -= came; }
          throw error;
        }
        return answer;
      });
    },
  };
}

module.exports = { makeExchange, isOn };
