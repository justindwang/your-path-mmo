// What a monster can drop, in a corner of the map. A right click on it shows it until the next click, or another right click
// on the same kind. A tap shows it for a few seconds. A controller has a button for it (hand/pad.js)
import { getCurrentState } from './state';
import { getHoveredCoords, updateHoveredTile } from './renderer';
import { rankToColorHtml } from '../shared/util';

const SHOW_MS = 4000;
const canvas = document.getElementById('map');
const box = document.createElement('div');
box.id = 'drop-list';
box.hidden = true;
canvas.parentElement.appendChild(box);

let byMouse = true;
let shown = null; // { name, left, low, until }
let drawn = '';

function monsterAt({ x, y }) {
  const { sprites, drops } = getCurrentState();
  const thing = drops && sprites && x !== null && sprites[x] && sprites[x][y];
  // players can be called anything, and they're the ones with an id
  return thing && !thing.socketId && drops[thing.name] ? { name: thing.name, left: x < sprites.length / 2, low: y >= sprites.length / 2 } : null;
}

const percent = chance => (chance >= 0.0995 ? Math.round(chance * 100) : Math.round(chance * 1000) / 10) + '%';

function draw() {
  requestAnimationFrame(draw);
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

// at: a tile in view. The same kind again puts it away, and so does no monster there
export function toggleDrops(at) {
  const on = at && monsterAt(at);
  shown = on && !(shown && shown.name === on.name) ? { ...on, until: Infinity } : null;
}
export function hideDrops() {
  shown = null;
}

canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (!byMouse) return; // a long press
  updateHoveredTile(event);
  toggleDrops(getHoveredCoords());
});
document.addEventListener('pointerdown', (event) => {
  byMouse = event.pointerType === 'mouse';
  if (byMouse && event.button === 0) shown = null;
}, true);
canvas.addEventListener('pointerdown', (event) => {
  if (byMouse) return;
  updateHoveredTile(event);
  const on = monsterAt(getHoveredCoords());
  shown = on && { ...on, until: performance.now() + SHOW_MS };
});
