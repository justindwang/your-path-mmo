// Looking on while somebody else plays: the page a stream in PokeLabyrinth's Low-Key Cafe opens (/?watch). It asks the page
// it's in for a pass, over and over while it's up, and the server sends what that one player sees (src/server/watch.js).
// It never signs in, and has nothing to press.
//   to the page it's in:  { type: 'yourpath-watching', state: 'ask' | 'on' | 'off' }   off: they're not in the game
//   from it:              { type: 'yourpath-watch', pass }
import { connect, look } from './networking';
import { startRendering, stopRendering } from './renderer';
import { openMenu, turnSkillWindow } from './input';
import { initState, getCurrentState } from './state';
import './css/watch.css';

const ASK_MS = 20 * 1000; // a pass is good for 45 seconds of watching
let on = false;

let asked = 0;
let given = 0; // when it last had a pass
const tell = state => window.parent.postMessage({ type: 'yourpath-watching', state }, '*');

// not again right away: the page it's in may have no pass to give
function ask() {
  if (document.hidden || Date.now() - asked < 3000) return; // (put away: it stops by itself, till they're back)
  asked = Date.now();
  tell('ask');
}

// The game's own screen (renderer.js), drawn from what the server sends. Their bag is up while they've no other menu open, and
// their skills are, till they take another weapon
const SHOWS_WEAPON = 4000;
let weapon = null;
let changed = 0;
function follow() {
  if (!on) return;
  requestAnimationFrame(follow);
  const { player } = getCurrentState();
  if (!player || !player.weapon) return;
  if (weapon !== player.weapon.name) {
    if (weapon) changed = Date.now();
    weapon = player.weapon.name;
  }
  openMenu(!player.menu || player.menu === 'none' ? 'inventory' : player.menu);
  const { list } = player.fusedSkill || {};
  turnSkillWindow(!list || !list.length || Date.now() - changed < SHOWS_WEAPON ? 'weapon' : 'skill');
}

// what the server says about the watching itself: { on } they're in the game or not, { over } the pass has run out
export function watchAnswer(m) {
  const now = !!(m && m.on);
  if (m && m.over) ask();
  if (now === on) return;
  on = now;
  document.body.classList.toggle('w-on', on);
  if (on) {
    initState();
    startRendering();
    follow();
  } else stopRendering();
  tell(on ? 'on' : 'off');
}

export function watch() {
  window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (event.source === window.parent && data.type === 'yourpath-watch' && typeof data.pass === 'string') {
      given = Date.now();
      look(data.pass);
    }
  });
  connect(() => watchAnswer({ on: false })).then(() => {
    ask();
    setInterval(() => Date.now() - given > ASK_MS && ask(), 4000);
    document.addEventListener('visibilitychange', ask);
  });
}
