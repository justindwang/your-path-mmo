const { request } = require('undici');
const sqlite3 = require('sqlite3').verbose();
const express = require('express');
const webpack = require('webpack');
const webpackDevMiddleware = require('webpack-dev-middleware');
const socketio = require('socket.io');
const fs = require('fs');
const path = require('path');

const Constants = require('../shared/constants');
const Game = require('./game');
const { draw } = require('../shared/art');
const { makeChecker, guestKey, isGuest } = require('./link');
const { makeReporter } = require('./report');
const { makeAdmin } = require('./admin');
const { Watching, inLane } = require('./watch');
const webpackConfig = require('../../webpack.dev.js');

// The Discord app's client secret is never in the code. It comes from the environment, or from a file called .env
// in the project folder (one line, DISCORD_CLIENT_SECRET=...), which git ignores
function readSecret(name) {
  if (process.env[name]) return process.env[name].trim();
  try {
    const lines = fs.readFileSync(path.join(__dirname, '../../.env'), 'utf8').split(/\r?\n/);
    const line = lines.filter((l) => l.startsWith(`${name}=`)).pop();
    return line ? line.slice(name.length + 1).trim() : '';
  } catch (error) {
    return '';
  }
}
const DISCORD_CLIENT_SECRET = readSecret('DISCORD_CLIENT_SECRET');
const LINK_SECRET = readSecret('YOURPATH_LINK_SECRET');
const checkPass = makeChecker(LINK_SECRET);
const report = makeReporter(LINK_SECRET);
console.log(DISCORD_CLIENT_SECRET ? 'Discord secret found' : 'No DISCORD_CLIENT_SECRET, so Discord login is off');

// Setup an Express server
const PORT = process.env.PORT || 3000;
const app = express();
// pictures and fonts are kept for an hour, so coming back doesn't ask about every one of them again
app.use(express.static(path.join(__dirname, '../../public'), { maxAge: '1h' }));
// pictures drawn by code (shared/art.js)
app.get('/assets/gen/:file', (req, res) => {
  const svg = draw('gen/' + req.params.file);
  if (svg) res.set('Cache-Control', 'public, max-age=3600').type('svg').send(svg);
  else res.sendStatus(404);
});
app.use(express.static(path.join(__dirname, '../client')));

if (process.env.NODE_ENV === 'development') {
  // Setup Webpack for development
  const compiler = webpack(webpackConfig);
  app.use(webpackDevMiddleware(compiler));
} else {
  // Static serve the dist/ folder in production
  app.use(express.static(path.join(__dirname, '../../dist')));
}

// Each player gets the map around them 30 times a second, and most of it is the same as last time,
// so squeezing it before it goes out saves nearly all of the traffic
const SOCKET_OPTIONS = { perMessageDeflate: { threshold: 1024 } };

// listen on 3000
if (process.env.NODE_ENV === 'development') {
  const server = app.listen(PORT);
  console.log('Server listening on port ' + PORT);
  var io = socketio(server, SOCKET_OPTIONS);
} else {
  // Listen on http
  // const httpPort = process.env.HTTP_PORT || 80;
  // const server = app.listen(httpPort);
  // console.log(`Server listening on port ${httpPort}`);

  // Listen on https
  // const httpPort = process.env.HTTPS_PORT || 80;
  // const privateKey = fs.readFileSync('/etc/letsencrypt/live/yourpathmmo.com/privkey.pem', 'utf8');
  // const certificate = fs.readFileSync('/etc/letsencrypt/live/yourpathmmo.com/fullchain.pem', 'utf8');
  // const credentials = { key: privateKey, cert: certificate };

  // const httpsServer = https.createServer(credentials, app);
  const server = app.listen(PORT);
  console.log('Server listening on port ' + PORT);
  var io = socketio(server, SOCKET_OPTIONS);
}

// Setup socket.io
// const io = socketio(httpsServer);

// Every message a page sends has something in it. One that doesn't is dropped here
io.use((socket, next) => {
  // And what a watcher sends never gets to the game (watch.js)
  socket.use(([type, data], pass) => {
    if (data !== undefined && data !== null && inLane(socket, type)) pass();
  });
  next();
});

// Listen for socket.io connections
io.on('connection', socket => {
  console.log('Player connected!', socket.id);

  socket.on(Constants.MSG_TYPES.AUTHENTICATE, authenticate);
  socket.on(Constants.MSG_TYPES.LINK, link);
  socket.on(Constants.MSG_TYPES.GUEST, guest);
  socket.on(Constants.MSG_TYPES.NEW_PLAYER, newPlayer);
  socket.on(Constants.MSG_TYPES.INPUT, handleInput);
  socket.on(Constants.MSG_TYPES.SKILL_INPUT, handleSkillInput);
  socket.on(Constants.MSG_TYPES.MOUSE_MAP_INPUT, handleMouseMapInput);
  socket.on(Constants.MSG_TYPES.MENU_INPUT, handleMenuInput);
  socket.on(Constants.MSG_TYPES.WATCH, watch);
  socket.on('disconnect', onDisconnect);

  // maybe to fix disconnected sockets
  socket.on('clientError', (error) => {
    console.error('Socket client error:', error);
    socket.destroy();
  });
  
});

function createTable() {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database('./playerdata.db');

    const query = `CREATE TABLE IF NOT EXISTS players (
      discordId TEXT PRIMARY KEY,
      name TEXT,
      sprite TEXT,
      level INTEGER,
      job TEXT,
      outfit TEXT,
      title TEXT,
      gold INTEGER,
      hp INTEGER,
      hpMax INTEGER,
      mp INTEGER,
      mpMax INTEGER,
      strength INTEGER,
      vitality INTEGER,
      agility INTEGER,
      intelligence INTEGER,
      luck INTEGER,
      weapon TEXT,
      inventory TEXT,
      outfits TEXT,
      jobs TEXT,
      stats TEXT,
      exp INTEGER,
      expForNext INTEGER,
      skillSlots INTEGER,
      skills TEXT,
      fusedSkill TEXT,
      statPoints INTEGER,
      uid TEXT,
      statReset INTEGER,
      spot TEXT,
      brought INTEGER,
      bossBeaten INTEGER
    )`;  
    db.run(query, [], function(err) {
      if (err) {
        db.close();
        return reject(err);
      }
      // saves from before stat points, a character's own id, stat resets, where they were and gold from PokeLabyrinth were kept
      db.all('PRAGMA table_info(players)', [], (error, columns) => {
        const finish = (e) => { db.close(); if (e) reject(e); else resolve(); };
        if (error) return finish(error);
        const missing = [['statPoints', 'INTEGER'], ['uid', 'TEXT'], ['statReset', 'INTEGER'], ['spot', 'TEXT'], ['brought', 'INTEGER'], ['bossBeaten', 'INTEGER']].filter(([name]) => !columns.some((c) => c.name === name));
        const next = (e) => {
          if (e) return finish(e);
          const column = missing.shift();
          if (column) return db.run(`ALTER TABLE players ADD COLUMN ${column.join(' ')}`, [], next);
          return db.run('UPDATE players SET uid = lower(hex(randomblob(16))) WHERE uid IS NULL', [], finish);
        };
        next();
      });
    });
  });
}

// returns player object with discordId from database
function fetchPlayer(discordId) {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database('./playerdata.db');
    db.configure('busyTimeout', 5000);

    // Prepare the SQL query to fetch player data
    const sql = 'SELECT * FROM players WHERE discordId = ?';

    // Execute the query with the discordId parameter
    db.get(sql, [discordId], (err, row) => {
      db.close();
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

// const player = {
//   discordId: '12345',
//   name: 'john',
//   sprite: 'casual_hoodie.png',
//   level: 1,
//   job: 'ninja',
//   title: 'none',
//   gold: 0,
//   hp: 10,
//   hpMax: 10,
//   mp: 10,
//   mpMax: 10,
//   strength: 2,
//   vitality: 1,
//   agility: 1,
//   intelligence: 1,
//   luck: 1,
//   weapon: 'yoo',
//   inventory: 'bruhh',
//   outfits: 'nice',
//   jobs: 'opp',
//   stats: 'gimme',
// };

createTable()
  .then(() => {
    console.log('Created table');
  })
  // .then(() => {
  //   return fetchPlayer('12346');
  // })
  // .then((data) => {
  //   console.log('Fetched player data:', data);
  // })
  .catch((error) => {
    console.error('Error inserting or fetching player data:', error);
  });


// Setup the Game
const game = new Game();
game.watching = new Watching(game, LINK_SECRET);
setInterval(function(){
  game.game_update();
}, 1000 / Constants.TICK_RATE);

// Everyone's saved every minute and before the server stops, so a restart costs nobody more than a reconnect.
// What was saved goes on to PokeLabyrinth's leaderboards a little after (report.js)
let toReport = [];
game.onSaved = (saves) => { toReport.push(...saves); };
const tellPokelabyrinth = () => {
  const saves = [...new Map(toReport.map((s) => [s.discordId, s])).values()];
  toReport = [];
  return report(saves).then((sent) => { if (!sent) toReport.unshift(...saves); }); // anything saved since is newer, and wins
};
setInterval(() => game.saveEveryone(), 60 * 1000);
setInterval(tellPokelabyrinth, 15 * 1000);
// and once at the start, everybody saved from before
setTimeout(() => {
  const db = new sqlite3.Database('./playerdata.db');
  db.configure('busyTimeout', 5000);
  db.all('SELECT discordId, uid, level, stats FROM players', [], (err, rows) => {
    db.close();
    if (err) console.error('Error reading players:', err);
    else toReport.unshift(...rows); // anything saved since is newer, and wins
  });
}, 10 * 1000);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await game.saveEveryone();
  await Promise.race([tellPokelabyrinth(), new Promise((resolve) => setTimeout(resolve, 3000))]);
  process.exit(0);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

async function authenticate(code, token){
  try {
    console.log('authenticating..');
    const tokenResponseData = await request('https://discord.com/api/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: '1125383741884342312',
        client_secret: DISCORD_CLIENT_SECRET,
        code,
        grant_type: 'authorization_code',
        redirect_uri: `https://www.yourpathmmo.com`,
        scope: 'identify',
      }).toString(),
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    const oauthData = await tokenResponseData.body.json();
    if (!oauthData.access_token) {
      // a wrong secret or an old code. Going on would treat somebody with a character as brand new
      console.error('Discord login refused:', oauthData.error);
      return;
    }
    const userResult = await request('https://discord.com/api/users/@me', {
	    headers: {
		    authorization: `${oauthData.token_type} ${oauthData.access_token}`,
	    },
    });
    const data = await userResult.body.json();
    if (!data.id) return;
    await login(this, data.id, guestsOf(token));
  } catch (error) {
    // NOTE: An unauthorized token will not throw an error
    // tokenResponseData.statusCode will be 401
    console.error(error);
  }
}

// One thing at a time for each account, so two logins at once can't both load the same character
const busy = new Map();
function oneAtATime(discordId, task) {
  const run = (busy.get(discordId) || Promise.resolve()).then(task);
  const done = run.catch(() => {}).then(() => { if (busy.get(discordId) === done) busy.delete(discordId); });
  busy.set(discordId, done);
  return run;
}

const holding = (keys, task) => (keys.length ? oneAtATime(keys[0], () => holding(keys.slice(1), task)) : task());

// Somebody we know, by the key their character is saved under (link.js). It opens if they have one, and if not, the next one
// this socket makes is saved to that key. `was`: keys of theirs from before, like a guest who has now logged in with Discord.
// With no character on the new key, the first of those with one gives it over. Otherwise the old ones are left alone.
// The keys always come in the same order (Discord, PokeLabyrinth, guest), so two logins can't wait on each other
function login(socket, key, was = []) {
  return holding([key, ...was], async () => {
    if (game.players[socket.id]) return; // already playing: nobody's character is swapped out from under them
    await game.releaseAccount(key, socket.id);
    let playerData = await fetchPlayer(key);
    for (const old of was) {
      if (playerData) break;
      await game.releaseAccount(old, socket.id);
      if (await game.moveSave(old, key)) playerData = await fetchPlayer(key);
    }
    if (!socket.connected || game.players[socket.id]) return;
    socket.data.key = key;
    socket.emit(Constants.MSG_TYPES.AUTHENTICATED, {message: playerData ? 'returningPlayer' : 'newPlayer'});
    if (playerData) game.connectPlayer(socket, playerData);
    tellIfGuest(socket);
  });
}
const guestsOf = (token) => (guestKey(token) ? [guestKey(token)] : []);

// Signed in from PokeLabyrinth (link.js)
async function link(pass, token) {
  const who = checkPass(pass);
  try {
    if (who) return await login(this, who.key, [...who.was, ...guestsOf(token)]);
    console.log(LINK_SECRET ? 'Link refused: the pass was old, used or signed with another secret' : 'Link refused: no YOURPATH_LINK_SECRET here');
  } catch (error) {
    console.error('Link failed:', error);
  }
  this.emit(Constants.MSG_TYPES.AUTHENTICATED, {message: 'linkFailed'});
}

// Playing as a guest: saved under a key their browser made and keeps
async function guest(token) {
  const key = guestKey(token);
  try {
    if (key) return await login(this, key);
  } catch (error) {
    console.error('Guest login failed:', error);
  }
  this.emit(Constants.MSG_TYPES.AUTHENTICATED, {message: 'newPlayer'}); // still gets to play, only not saved
}

// said once they're in the game
function tellIfGuest(socket) {
  const player = game.players[socket.id];
  if (!player || !isGuest(player.discordId)) return;
  socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type: 'map', time: 9000, message: player.discordId
    ? '- Saved in this browser only. Log in with Discord to keep this character anywhere -'
    : "- This character can't be saved here, and is gone when you leave. Log in with Discord to keep one -"});
}

// How to play opens over the game for somebody new, so nothing hurts them until they do something (player.js, takeDamage)
function isReading(socket) {
  const player = game.players[socket.id];
  if (player) player.reading = true;
}

// The account a new character is saved to is the one this socket logged in with, never one the page sends:
// anybody could send somebody else's, and write over their character
async function newPlayer(player) {
  if (!player) return;
  const key = this.data.key;
  if (!key) {
    game.addPlayer(this, player.name, player.job);
    isReading(this);
    return tellIfGuest(this);
  }
  try {
    await oneAtATime(key, async () => {
      if (game.players[this.id]) return;
      await game.releaseAccount(key, this.id);
      const playerData = await fetchPlayer(key); // made one in another window since: that one, not a new one over it
      if (!this.connected || game.players[this.id]) return;
      if (playerData) game.connectPlayer(this, playerData);
      else {
        game.addPlayer(this, player.name, player.job, key);
        isReading(this);
      }
      tellIfGuest(this);
    });
  } catch (error) {
    console.error('New player failed:', error);
  }
}

// PokeLabyrinth's admin dashboard (admin.js)
app.post('/api/admin', express.text({ type: '*/*', limit: '16kb' }), makeAdmin({ game, secret: LINK_SECRET, oneAtATime }));

function handleInput(action) {
  game.handleInput(this, action);
}

function handleSkillInput(coords) {
  game.handleSkillInput(this, coords);
}

function handleMouseMapInput(coords) {
  game.handleMouseMapInput(this, coords);
}

function handleMenuInput(input) {
  console.log(input);
  game.handleMenuInput(this, input);
}

// Looking on from PokeLabyrinth (watch.js)
function watch(pass) {
  if (!game.watching.open(this, pass)) this.emit(Constants.MSG_TYPES.WATCH, { over: true });
}

function onDisconnect() {
  game.watching.close(this);
  game.checkForCharacterUpdateOrRemoval(this);
}


// https://discord.com/api/oauth2/authorize?client_id=1125383741884342312&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2F&response_type=code&scope=identify
