// What a thumb or a controller does in the game. It all goes to the server as the same messages the keyboard and mouse send
// (input.js), so nothing here can do more than they can. The one thing added is picking who to hit, since there's no mouse
import { keyInput, mouseMapInput, menuInput, skillInput } from '../networking';
import { getCurrentState } from '../state';
import { pointAt } from '../smooth';
import { toggleDrops } from '../drops';

const { RENDER_SIZE, TILE_SIZE } = require('../../shared/constants');

const HALF = Math.floor(RENDER_SIZE * 0.5); // where the player is in the view the server sends
const REPEAT_MS = 33;
const SWING_MS = 50;
const OFFSETS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

let walking = null;
let walkTimer = null;
let swinging = null;
let facing = 'down';
let aim = null; // an angle, while a stick or a drag gives one

// ---- walking: one of the four ways, or null ----
export function walk(direction) {
  if (direction === walking) return;
  walking = direction;
  clearInterval(walkTimer);
  if (!direction) return;
  facing = direction;
  keyInput({ move: direction });
  walkTimer = setInterval(() => keyInput(walking), REPEAT_MS);
}

// A stick only counts as the way it leans most. It keeps to the way it's going until the other is clearly more,
// so a thumb near a diagonal doesn't flicker between two
export function wayOf(x, y) {
  const across = Math.abs(x) * (walking === 'left' || walking === 'right' ? 1.35 : 1);
  const along = Math.abs(y) * (walking === 'up' || walking === 'down' ? 1.35 : 1);
  if (across > along) return x > 0 ? 'right' : 'left';
  return y > 0 ? 'down' : 'up';
}

// ---- who to hit ----
function monsters() {
  const { sprites } = getCurrentState();
  const found = [];
  for (let x = 0; sprites && x < RENDER_SIZE; x++) {
    for (let y = 0; y < RENDER_SIZE; y++) {
      const thing = sprites[x][y];
      // as smooth.js tells them apart: people have a socketId, and only what moves can be stunned
      if (thing && thing.stunned !== undefined && thing.socketId === undefined) {
        const dx = x - HALF;
        const dy = y - HALF;
        found.push({ x, y, far: Math.max(Math.abs(dx), Math.abs(dy)), line: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) });
      }
    }
  }
  return found;
}

const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function nearest(range, toward = aim) {
  const near = monsters().filter(m => m.far > 0 && m.far <= range && (toward === null || turn(m.angle, toward) < 0.9));
  const [dx, dy] = OFFSETS[facing];
  const ahead = Math.atan2(dy, dx);
  // the closest, and of two as close, the one more in front
  return near.sort((a, b) => a.far - b.far || a.line - b.line || turn(a.angle, ahead) - turn(b.angle, ahead))[0] || null;
}

const tileThatWay = angle => ({ x: HALF + Math.round(Math.cos(angle) * 4), y: HALF + Math.round(Math.sin(angle) * 4) });

const hit = at => mouseMapInput({ x: (at.x + 0.5) * TILE_SIZE, y: (at.y + 0.5) * TILE_SIZE });

function swing() {
  const { player, sprites } = getCurrentState();
  if (!player || player.dead || !player.weapon) return;
  let at = nearest(player.weapon.range || 1);
  if (!at) {
    // nobody there: whatever's in front, like a crate or a bush
    const [dx, dy] = OFFSETS[facing];
    const thing = sprites[HALF + dx][HALF + dy];
    if (thing && thing.hp) at = { x: HALF + dx, y: HALF + dy };
  }
  if (at) hit(at);
}

// The mouse held down on a tile in view (mouse.js): the monster there, or if it's stepped away or is out of reach, the nearest
// that way. With no monster to hit, whatever's on the tile, like a crate or a bush
export function swingToward({ x, y }) {
  const { player, sprites } = getCurrentState();
  if (!player || !player.weapon || !sprites || !sprites[x]) return;
  const range = player.weapon.range || 1;
  const dx = x - HALF;
  const dy = y - HALF;
  const thing = sprites[x][y];
  const at = monsters().find(m => m.x === x && m.y === y && m.far > 0 && m.far <= range)
    || nearest(range, dx || dy ? Math.atan2(dy, dx) : null)
    || (thing && thing.hp && thing.socketId === undefined ? { x, y } : null);
  if (at) hit(at);
}

export function attack(on) {
  if (on === !!swinging) return;
  clearInterval(swinging);
  swinging = null;
  if (!on) return;
  swing();
  swinging = setInterval(swing, SWING_MS);
}

export function setAim(angle) {
  aim = angle;
}

export function skill() {
  const { player } = getCurrentState();
  if (!player || player.dead) return;
  // none picked yet: the button goes to where you pick one
  if (player.fusedSkill && !player.fusedSkill.list.length) {
    document.dispatchEvent(new Event('hand-no-skill'));
    return;
  }
  const [dx, dy] = OFFSETS[facing];
  const ahead = tileThatWay(Math.atan2(dy, dx));
  // Tunnel takes you where it's pointed, so it never picks a monster to go to
  const moves = player.fusedSkill && player.fusedSkill.list.some(s => s.name === 'Tunnel');
  const at = (!moves && nearest(HALF)) || (aim !== null ? tileThatWay(aim) : ahead); // aiming narrows who's nearest
  skillInput({ x: at.x, y: at.y });
}

// ---- what a monster drops: the nearest in view, or the nearest the way they're aiming ----
export const anyMonster = () => monsters().length > 0;
export function drops() {
  toggleDrops(nearest(HALF));
}

// ---- potions ----
const amountOf = item => Number((/\d+/.exec(item.stats) || [0])[0]);
export function potions(group) {
  const { player } = getCurrentState();
  const all = ((player && player.inventory) || []).map((item, index) => ({ item, index })).filter(p => p.item.group === group);
  return { all, count: all.reduce((sum, p) => sum + p.item.amount, 0) };
}
// the smallest that fills them up, or the biggest there is
export function drink(group) {
  const { player } = getCurrentState();
  const { all } = potions(group);
  if (!player || player.dead || !all.length) return;
  const missing = group === 'healing' ? player.hpMax - player.hp : player.mpMax - player.mp;
  if (missing <= 0) return;
  all.sort((a, b) => amountOf(a.item) - amountOf(b.item));
  menuInput({ type: 'use-inventory', index: (all.find(p => amountOf(p.item) >= missing) || all[all.length - 1]).index });
}

// The game's own cursor sits on who would be hit, or where a skill is being aimed
const canvas = document.getElementById('map');
export function showTarget() {
  const { player } = getCurrentState();
  let at = null;
  if (player && !player.dead) at = nearest((player.weapon && player.weapon.range) || 1) || (aim !== null ? tileThatWay(aim) : null);
  if (!at) return pointAt(null);
  const box = canvas.getBoundingClientRect();
  const tile = canvas.clientWidth / RENDER_SIZE;
  return pointAt({ clientX: box.left + canvas.clientLeft + (at.x + 0.5) * tile, clientY: box.top + canvas.clientTop + (at.y + 0.5) * tile });
}

export function letGoOfEverything() {
  walk(null);
  attack(false);
  setAim(null);
}
