// What a monster can drop, in a corner of the map. A right click on it shows it until the next click, or another right click
// on the same kind. A tap shows it for a few seconds
import { getCurrentState } from './state';
import { getHoveredCoords, updateHoveredTile } from './renderer';
import { rankToColorHtml } from '../shared/util';
import { log } from './input';

const SHOW_MS = 4000;
const canvas = document.getElementById('map');
const box = document.createElement('div');
box.id = 'drop-list';
box.hidden = true;
canvas.parentElement.appendChild(box);

let byMouse = true;
let shown = null; // { name, left, low, until }
let drawn = '';

function pointedAt() {
  const { sprites, drops } = getCurrentState();
  const { x, y } = getHoveredCoords();
  const thing = drops && sprites && x !== null && sprites[x] && sprites[x][y];
  // players can be called anything, and they're the ones with an id
  return thing && !thing.socketId && drops[thing.name] ? { name: thing.name, left: x < sprites.length / 2, low: y >= sprites.length / 2 } : null;
}

const percent = chance => (chance >= 0.0995 ? Math.round(chance * 100) : Math.round(chance * 1000) / 10) + '%';

// Said after the first kill since the page opened, until they've opened a list once in this browser. Not with a controller,
// which can't open one
const SEEN = 'yourpath-drops-seen';
let seen = false;
try { seen = localStorage.getItem(SEEN) === '1'; } catch (error) { /* said again next time, then */ }
let last = null; // { id, exp }
let said = false;
function hint() {
  const { player } = getCurrentState();
  if (seen || said || !player) return;
  const exp = player.level * 1e12 + player.exp; // it only ever goes up, and only a kill does that
  const killed = last && last.id === player.socketId && exp > last.exp;
  last = { id: player.socketId, exp };
  if (!killed || document.body.classList.contains('pad')) return;
  said = true;
  const how = document.body.classList.contains('touch') ? 'Tap' : 'Right click';
  setTimeout(() => seen || log({ type: 'map', time: 7000, message: `- ${how} a monster to see its drops -` }), 600);
}
function open(on, until) {
  shown = on && { ...on, until };
  if (!on || seen) return;
  seen = true;
  try { localStorage.setItem(SEEN, '1'); } catch (error) { /* as above */ }
}

function draw() {
  requestAnimationFrame(draw);
  hint();
  const now = performance.now();
  const { drops } = getCurrentState();
  const on = shown && now < shown.until && drops && drops[shown.name] ? shown : null;
  const html = on ? `<h4>${on.name}</h4>` + drops[on.name].map(d => `<div><img src="assets/${d.sprite}"/><span>${rankToColorHtml(d.rank)}${d.name}</span></span><b>${percent(d.chance)}</b></div>`).join('') : '';
  // out of the way: at the bottom, or on the other side when the monster is down there
  const side = on && on.low && on.left ? 'right' : '';
  if (html + side === drawn) return;
  drawn = html + side;
  box.hidden = !on;
  if (!on) return;
  box.className = side;
  box.innerHTML = html;
}
draw();

canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (!byMouse) return; // a long press
  updateHoveredTile(event);
  const on = pointedAt();
  open(shown && on && shown.name === on.name ? null : on, Infinity);
});
document.addEventListener('pointerdown', (event) => {
  byMouse = event.pointerType === 'mouse';
  if (byMouse && event.button === 0) shown = null;
}, true);
canvas.addEventListener('pointerdown', (event) => {
  if (byMouse) return;
  updateHoveredTile(event);
  open(pointedAt(), performance.now() + SHOW_MS);
});
