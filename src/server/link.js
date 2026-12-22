const crypto = require('crypto');

// Whose character is whose. A save's key (the players table's discordId) is one of:
//   a Discord id     logged in with Discord, here or on PokeLabyrinth
//   pl_<account>     came from PokeLabyrinth, on an account there with no Discord
//   g_<hash>         a guest, known by a key only their browser has
//
// PokeLabyrinth's server vouches for who somebody is there with a pass:
// <account>.<discord id, or 0>.<good until>.<random>.<signature>. It's signed with a secret only the two servers have
// (YOURPATH_LINK_SECRET, the same on both, 32 characters or more), lasts a minute and works once.
// PokeLabyrinth makes them in its server/src/yourpathLink.js
const LONGEST = 60 * 1000;
const CLOCKS = 30 * 1000; // how far apart the two servers' clocks can be

const sign = (secret, what, body) => crypto.createHmac('sha256', secret).update(`${what}:${body}`).digest();
const good = (secret) => typeof secret === 'string' && secret.length >= 32;

// a pass -> { key, was }: the save it opens, and the one that becomes it if there's none yet (made before they had a Discord)
function makeChecker(secret) {
  const used = new Map(); // the ones already used, until they'd have run out anyway
  return (pass, now = Date.now()) => {
    if (!good(secret) || typeof pass !== 'string' || pass.length > 300) return null;
    const m = pass.match(/^(([\w:-]{1,64})\.(0|\d{17,20})\.(\d{13})\.([0-9a-f]{32}))\.([0-9a-f]{64})$/);
    if (!m) return null;
    const [, body, account, discordId, until, random, signature] = m;
    if (!crypto.timingSafeEqual(sign(secret, 'yourpath-link', body), Buffer.from(signature, 'hex'))) return null;
    if (Number(until) + CLOCKS < now || Number(until) > now + LONGEST + CLOCKS) return null;
    used.forEach((end, key) => { if (end < now) used.delete(key); });
    if (used.has(random)) return null;
    used.set(random, Number(until) + CLOCKS);
    return discordId === '0' ? { key: `pl_${account}`, was: [] } : { key: discordId, was: [`pl_${account}`] };
  };
}

// a guest's browser keeps the long key, and only its hash is ever saved here
const guestKey = (token) => (typeof token === 'string' && /^[0-9a-f]{64}$/.test(token)
  ? `g_${crypto.createHash('sha256').update(token).digest('hex').slice(0, 32)}` : null);
const isGuest = (key) => !key || key.startsWith('g_');

module.exports = { makeChecker, guestKey, isGuest, sign, good };
