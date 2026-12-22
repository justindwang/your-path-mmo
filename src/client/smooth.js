// Draws the map with everything gliding between tiles. The server still moves in whole tiles, exactly as before:
// this only decides where things are drawn on the way there. Both looks can be switched off while playing.
import { getCurrentState } from './state';

const { RENDER_SIZE, TILE_SIZE, TICK_RATE } = require('../shared/constants');

const HALF = Math.floor(RENDER_SIZE * 0.5);
const MONSTER_STEP_MS = 350;
const FADE_MS = 150;
const SOFTEN = 'rgba(38, 46, 58, 0.3)';

const canvas = document.getElementById('map');
const looks = {
  glide: { label: 'Glide', key: 'g', on: load('glide') },
  soft: { label: 'Soft colors', key: 'c', on: load('soft') },
};

let seen = null;        // the last update that was taken in
let floor = null;
let me = null;
let tiles = new Map();  // 'x,y' on the floor -> { x, y, tile, thing }, a little more than fits on screen
let actors = [];        // players and monsters
let camera = { x: 0, y: 0 }; // floor pixels at the top left of the screen
let lastFrame = 0;
let mouse = null;

function load(name) {
  try {
    return localStorage.getItem('yourpath-' + name) !== 'off';
  } catch (error) {
    return true;
  }
}

function toggle(name) {
  looks[name].on = !looks[name].on;
  try {
    localStorage.setItem('yourpath-' + name, looks[name].on ? 'on' : 'off');
  } catch (error) {
    // not remembered, then
  }
  refresh();
}

export function smoothOn() {
  return looks.glide.on || looks.soft.on;
}

// how long the server makes this player wait between steps (applyAgility in server/player.js)
function stepMs(agility) {
  const ticks = agility >= 100 ? 5 : agility >= 75 ? 6 : agility >= 50 ? 7 : agility >= 25 ? 8 : agility >= 10 ? 9 : 10;
  // a bit slower than the steps come, so walking never stops for a moment on every tile
  return (ticks * 1000 / TICK_RATE) * 1.12;
}

function takeIn(state) {
  const { player } = state;
  const left = player.x - HALF;
  const top = player.y - HALF;
  if (floor !== state.floor || !me || Math.abs(me.x - player.x) + Math.abs(me.y - player.y) > 2) {
    // a new floor, or a respawn. There's nothing to glide from
    tiles = new Map();
    actors = [];
  }
  floor = state.floor;

  const arrived = [];
  for (let vx = 0; vx < RENDER_SIZE; vx++) {
    for (let vy = 0; vy < RENDER_SIZE; vy++) {
      const x = vx + left;
      const y = vy + top;
      const key = x + ',' + y;
      const tile = state.map[vx][vy];
      const thing = state.sprites[vx][vy];
      if (!tile) {
        tiles.delete(key);
        continue;
      }
      const moves = thing && (thing.socketId !== undefined || thing.stunned !== undefined);
      const before = tiles.get(key);
      let under = moves ? null : thing;
      if (moves) {
        arrived.push({ x, y, data: thing, id: thing.socketId });
        // the server only sends what's on top, so keep showing what they're standing on. Players pick items up
        if (before && before.under && (!thing.socketId || before.under.sprite.startsWith('gen/place-door'))) under = before.under;
      }
      tiles.set(key, { x, y, tile, under });
    }
  }
  tiles.forEach((t, key) => {
    if (t.x < left - 3 || t.x > left + RENDER_SIZE + 2 || t.y < top - 3 || t.y > top + RENDER_SIZE + 2) tiles.delete(key);
  });

  // Monsters have no id, so work out who's who: first whoever stayed put, then whoever is one tile away
  const inView = a => a.x >= left && a.x < left + RENDER_SIZE && a.y >= top && a.y < top + RENDER_SIZE;
  const free = new Set(actors.filter(a => !a.gone));
  const same = (a, b) => a.id === b.id && (a.id || a.data.name === b.data.name);
  const claim = (test) => {
    arrived.forEach((b) => {
      if (b.actor) return;
      const found = [...free].filter(a => same(a, b) && test(a, b));
      if (!found.length) return;
      b.actor = found.find(a => a.data.hp === b.data.hp) || found[0];
      free.delete(b.actor);
    });
  };
  claim((a, b) => a.id);
  claim((a, b) => a.x === b.x && a.y === b.y);
  claim((a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1);

  const now = performance.now();
  arrived.forEach((b) => {
    let a = b.actor;
    if (!a || Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 2) {
      if (a) a.gone = now;
      a = { id: b.id, atX: b.x, atY: b.y, born: actors.length ? now : 0 };
      actors.push(a);
    }
    a.x = b.x;
    a.y = b.y;
    a.data = b.data;
    a.step = b.id ? stepMs(b.data.agility) : MONSTER_STEP_MS;
  });
  // dead or walked off. Those just past the edge stay until the camera has left them behind
  free.forEach((a) => {
    if (inView(a)) a.gone = now;
  });

  // somebody else can be drawn on top of me, on the same tile
  me = actors.find(a => a.id === player.socketId && !a.gone);
  if (!me) {
    me = { id: player.socketId, atX: player.x, atY: player.y, born: 0, data: player };
    actors.push(me);
  }
  me.x = player.x;
  me.y = player.y;
  me.data = player;
  me.step = stepMs(player.agility);
}

function glide(a, ms) {
  const dx = a.x - a.atX;
  const dy = a.y - a.atY;
  const left = Math.sqrt(dx * dx + dy * dy);
  // steady, and faster only when it's fallen more than a tile behind
  const go = (ms / a.step) * Math.max(1, left);
  if (!looks.glide.on || go >= left) {
    a.atX = a.x;
    a.atY = a.y;
  } else {
    a.atX += (dx / left) * go;
    a.atY += (dy / left) * go;
  }
}

// whole screen pixels, or the tiles would show seams
function snap(tilePosition) {
  const ratio = canvas.width / (RENDER_SIZE * TILE_SIZE);
  return Math.round(tilePosition * TILE_SIZE * ratio) / ratio;
}

export function drawSmooth(ctx, draw, cursor) {
  const state = getCurrentState();
  if (!state.player) return;
  if (state !== seen) {
    seen = state;
    takeIn(state);
  }
  const now = performance.now();
  actors.forEach(a => glide(a, now - lastFrame));
  lastFrame = now;
  camera = { x: snap(me.atX - HALF), y: snap(me.atY - HALF) };
  const size = RENDER_SIZE * TILE_SIZE;
  const offScreen = (x, y) => x <= -TILE_SIZE || y <= -TILE_SIZE || x >= size || y >= size;
  actors = actors.filter(a => a === me || !(a.gone && now - a.gone > FADE_MS)
    && !offScreen(snap(a.atX) - camera.x, snap(a.atY) - camera.y));

  const put = (x, y, data) => {
    const sx = snap(x) - camera.x;
    const sy = snap(y) - camera.y;
    if (!offScreen(sx, sy)) draw(sx / TILE_SIZE, sy / TILE_SIZE, data, ctx);
  };

  ctx.imageSmoothingQuality = 'high'; // the pictures are up to 512 across and shrunk to 60
  tiles.forEach(t => put(t.x, t.y, { bgColor: t.tile.bgColor }));
  if (looks.soft.on) {
    ctx.fillStyle = SOFTEN;
    ctx.fillRect(0, 0, size, size);
  }
  tiles.forEach((t) => {
    if (t.tile.sprite) put(t.x, t.y, { sprite: t.tile.sprite });
    if (t.under) put(t.x, t.y, { sprite: t.under.sprite });
  });
  const fade = (a) => {
    const shown = a.gone ? 1 - (now - a.gone) / FADE_MS : (now - a.born) / FADE_MS;
    ctx.globalAlpha = looks.glide.on ? Math.max(0, Math.min(1, shown)) : 1;
  };
  actors.forEach((a) => {
    fade(a);
    put(a.atX, a.atY, { sprite: a.data.sprite, stunned: a.data.stunned, size: a.data.size });
    ctx.globalAlpha = 1;
  });

  // hits go with whoever they're on, if they're on the way somewhere
  const effects = (layer, extra) => {
    for (let vx = 0; vx < RENDER_SIZE; vx++) {
      for (let vy = 0; vy < RENDER_SIZE; vy++) {
        const hit = layer[vx][vy];
        if (hit) {
          const x = vx + state.player.x - HALF;
          const y = vy + state.player.y - HALF;
          const on = actors.find(a => a.x === x && a.y === y && !a.gone);
          put(on ? on.atX : x, on ? on.atY : y, Object.assign({}, hit, extra));
        }
      }
    }
  };
  effects(state.smash, { char: '✹', charStrokeWidth: 0.5 });
  effects(state.damage, { charStrokeWidth: 2, fontSize: 50 });

  tiles.forEach((t) => {
    if (t.under && t.under.hp) put(t.x, t.y, { hp: t.under.hp, hpMax: t.under.hpMax });
  });
  actors.forEach((a) => {
    fade(a);
    put(a.atX, a.atY, { name: a.data.name, hp: a.data.hp, hpMax: a.data.hpMax });
    ctx.globalAlpha = 1;
  });

  const target = pointedAt();
  if (target && cursor) ctx.drawImage(cursor, snap(target.drawX) - camera.x, snap(target.drawY) - camera.y, TILE_SIZE, TILE_SIZE);
}

export function pointAt(event) {
  mouse = event && { x: event.clientX, y: event.clientY };
}

// The tile under the mouse as things are drawn now, which can be a moment behind where the server has them.
// A monster counts wherever it's seen, so clicking one that's on its way still hits it
function pointedAt() {
  if (!mouse || !me || !seen) return null;
  const box = canvas.getBoundingClientRect();
  const scale = (RENDER_SIZE * TILE_SIZE) / canvas.clientWidth;
  const x = ((mouse.x - box.left - canvas.clientLeft) * scale + camera.x) / TILE_SIZE;
  const y = ((mouse.y - box.top - canvas.clientTop) * scale + camera.y) / TILE_SIZE;
  const on = actors.find(a => !a.id && !a.gone && x >= a.atX && x < a.atX + 1 && y >= a.atY && y < a.atY + 1);
  const tile = on ? { x: on.x, y: on.y, drawX: on.atX, drawY: on.atY }
    : { x: Math.floor(x), y: Math.floor(y), drawX: Math.floor(x), drawY: Math.floor(y) };
  // the server counts tiles from the top left of its own view
  tile.viewX = tile.x - (seen.player.x - HALF);
  tile.viewY = tile.y - (seen.player.y - HALF);
  return tile;
}

export function hoveredTile() {
  const tile = pointedAt();
  return tile ? { x: tile.viewX, y: tile.viewY } : { x: null, y: null };
}

const buttons = {};

function refresh() {
  // on sharp screens the border squeezed the picture by 6 pixels, which blurred it
  canvas.style.boxSizing = smoothOn() ? 'content-box' : '';
  Object.keys(looks).forEach((name) => {
    const { label, key, on } = looks[name];
    buttons[name].textContent = `${key.toUpperCase()} - ${label}: ${on ? 'on' : 'off'}`;
    buttons[name].style.opacity = on ? 1 : 0.6;
  });
}

const bar = document.createElement('div');
bar.style.cssText = 'position: absolute; top: 100%; left: 0; margin-top: 8px; white-space: nowrap;';
Object.keys(looks).forEach((name) => {
  const button = document.createElement('span');
  button.className = 'dark-background border-ui';
  button.style.cssText = 'display: inline-block; margin-right: 8px; padding: 4px 12px; color: #e5e5e5; cursor: pointer;';
  button.addEventListener('click', () => toggle(name));
  buttons[name] = button;
  bar.appendChild(button);
});
document.getElementById('map-container').appendChild(bar);
document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.target.tagName === 'INPUT') return;
  const name = Object.keys(looks).find(n => looks[n].key === event.key.toLowerCase());
  if (name) toggle(name);
});
refresh();
