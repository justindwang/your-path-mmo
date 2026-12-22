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
console.log(DISCORD_CLIENT_SECRET ? 'Discord secret found' : 'No DISCORD_CLIENT_SECRET, so Discord login is off');

// Setup an Express server
const app = express();
app.use(express.static(path.join(__dirname, '../../public')));
app.use('/assets', express.static(path.join(__dirname, '../../public/assets')));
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
  const server = app.listen(3000);
  console.log('Server listening on port 3000');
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
  const server = app.listen(3000);
  console.log('Server listening on port 3000');
  var io = socketio(server, SOCKET_OPTIONS);
}

// Setup socket.io
// const io = socketio(httpsServer);

// Every message a page sends has something in it. One that doesn't is dropped here
io.use((socket, next) => {
  socket.use(([, data], pass) => {
    if (data !== undefined && data !== null) pass();
  });
  next();
});

// Listen for socket.io connections
io.on('connection', socket => {
  console.log('Player connected!', socket.id);

  socket.on(Constants.MSG_TYPES.AUTHENTICATE, authenticate);
  socket.on(Constants.MSG_TYPES.NEW_PLAYER, newPlayer);
  socket.on(Constants.MSG_TYPES.INPUT, handleInput);
  socket.on(Constants.MSG_TYPES.SKILL_INPUT, handleSkillInput);
  socket.on(Constants.MSG_TYPES.MOUSE_MAP_INPUT, handleMouseMapInput);
  socket.on(Constants.MSG_TYPES.MENU_INPUT, handleMenuInput);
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
      fusedSkill TEXT
    )`;  
    db.run(query, [], function(err) {
      db.close();

      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

// returns player object with discordId from database
function fetchPlayer(discordId) {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database('./playerdata.db');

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
setInterval(function(){
  game.game_update();
}, 1000 / Constants.TICK_RATE);

async function authenticate(code){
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
    data = await userResult.body.json();
    fetchPlayer(data.id)
      .then((playerData) => {
        if(playerData){
          this.emit(Constants.MSG_TYPES.AUTHENTICATED, {message: 'returningPlayer', discordId: data.id});
          game.connectPlayer(this, playerData);
        }
        else{
          this.emit(Constants.MSG_TYPES.AUTHENTICATED, {message: 'newPlayer', discordId: data.id});
        }
    });
  } catch (error) {
    // NOTE: An unauthorized token will not throw an error
    // tokenResponseData.statusCode will be 401
    console.error(error);
  }
}

function newPlayer(player) {
  game.addPlayer(this, player.name, player.job, player.discordId);
}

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

function onDisconnect() {
  game.checkForCharacterUpdateOrRemoval(this);
}


// https://discord.com/api/oauth2/authorize?client_id=1125383741884342312&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2F&response_type=code&scope=identify
