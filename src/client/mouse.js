// The mouse on the map. A press attacks or opens what's under it, and holding the button keeps attacking until it's let go.
// The server decides how fast (queueAttack in server/player.js), so holding hits no more often than clicking can
import { mouseMapInput } from './networking';
import { mouseToPixelCoords, getHoveredCoords, updateHoveredTile } from './renderer';
import { getCurrentState } from './state';
import { swingToward } from './hand/play';
import { howtoOpen } from './howto';

const HOLD_MS = 200; // a press shorter than this is only a click
const SWING_MS = 50;

const map = document.getElementById('map');
let waiting = null;
let swinging = null;
let byMouse = false;

const at = event => mouseMapInput(mouseToPixelCoords(event.clientX, event.clientY));

function swing() {
  const { player } = getCurrentState();
  // dying or How to play opening ends it, so nobody comes back swinging
  if (!player || player.dead || howtoOpen()) return void letGo();
  const tile = getHoveredCoords();
  if (tile.x !== null) swingToward(tile); // null while the mouse is off the map
}

function letGo() {
  clearTimeout(waiting);
  clearInterval(swinging);
  waiting = swinging = null;
}

function press(event) {
  letGo();
  byMouse = event.pointerType === 'mouse';
  // on a Mac, a click with Control down is a right click
  if (!byMouse || event.button !== 0 || event.ctrlKey) return;
  updateHoveredTile(event);
  at(event);
  waiting = setTimeout(() => { swinging = setInterval(swing, SWING_MS); }, HOLD_MS);
}

// a finger's tap. The mouse has already been heard, when it was pressed
function tap(event) {
  if (!byMouse) at(event);
}

// let go somewhere the page couldn't hear it
const moved = (event) => { if (event.pointerType === 'mouse' && !(event.buttons & 1)) letGo(); };
const hidden = () => { if (document.hidden) letGo(); };

const HEARD = [
  [map, 'pointerdown', press], [map, 'click', tap], [map, 'contextmenu', letGo],
  [document, 'pointerup', letGo], [document, 'pointercancel', letGo], [document, 'pointermove', moved],
  [document, 'visibilitychange', hidden], [window, 'blur', letGo],
];

export function startMouse() {
  HEARD.forEach(([on, name, does]) => on.addEventListener(name, does));
}
export function stopMouse() {
  letGo();
  HEARD.forEach(([on, name, does]) => on.removeEventListener(name, does));
}
