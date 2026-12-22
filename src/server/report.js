const { request } = require('undici');
const { isGuest, sign, good } = require('./link');

// Level, enemies killed, gold earned, the highest floor reached, jobs changed and skills used go to PokeLabyrinth's leaderboards and quests, for people
// it knows. Signed with the secret the two servers share, so nobody else can send any. Guests are never sent. PokeLabyrinth
// drops the ones it doesn't know.
const HOME = (process.env.POKELABYRINTH_URL || 'https://pokelabyrinth.com').replace(/\/$/, '');
const MOST = 100; // in one go

const count = (stats, key) => { try { return JSON.parse(stats)[key].count || 0; } catch (error) { return 0; } };
const lineOf = (save) => ({
  id: save.discordId, uid: save.uid, level: save.level, kills: count(save.stats, 'enemies_killed'), gold: count(save.stats, 'gold_earned'),
  floor: count(save.stats, 'highest_floor'), jobs: count(save.stats, 'jobs_changed'), skills: count(save.stats, 'skills_used'),
});

function makeReporter(secret) {
  const sent = new Map(); // what PokeLabyrinth has already been told, so only news goes
  let down = false; // said so already
  // true once PokeLabyrinth has them all. Otherwise they're for trying again
  return async (saves) => {
    if (!good(secret)) return true;
    const news = saves.filter((s) => !isGuest(s.discordId)).map(lineOf).filter((l) => sent.get(l.id) !== JSON.stringify(l));
    for (let i = 0; i < news.length; i += MOST) {
      const lines = news.slice(i, i + MOST);
      const body = JSON.stringify(lines);
      const at = Date.now();
      try {
        const res = await request(`${HOME}/api/yourpath/stats`, {
          method: 'POST', body, headersTimeout: 5000, bodyTimeout: 5000,
          headers: { 'content-type': 'application/json', 'x-yourpath-sign': `${at}.${sign(secret, 'yourpath-stats', `${at}.${body}`).toString('hex')}` },
        });
        await res.body.text();
        if (res.statusCode !== 200) throw new Error(`it answered ${res.statusCode}`);
        down = false;
        lines.forEach((l) => sent.set(l.id, JSON.stringify(l)));
      } catch (error) {
        if (!down) console.error("Couldn't send stats to PokeLabyrinth, and will keep trying:", error.message);
        down = true;
        return false;
      }
    }
    return true;
  };
}

module.exports = { makeReporter };
