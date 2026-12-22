// Controllers. The buttons sit where PokeLabyrinth has them, as far as the two games share any:
//
//   Left stick or d-pad   walk            Right stick   aim (otherwise the nearest monster)
//   RT or A               attack (hold)   X or RB       skill
//   LB                    HP potion       LT            MP potion
//   Start                 menu            View          bag
//   Y                     what the nearest monster drops, or the one aimed at (Y again or B puts it away)
//
// In a menu: stick or d-pad moves the highlight, A picks, B backs out, LB and RB change tabs.
import { walk, wayOf, attack, setAim, skill, drink, drops } from './play';
import { hideDrops } from '../drops';

const DEAD = 0.3;
const SKILL_MS = 150;

// Pads that don't report the standard layout: which of its own buttons is which (from PokeLabyrinth's gamepad.js)
const ODD_ONES = [
  { match: /8bitdo|2dc8/i, buttons: { 2: 3, 3: 4, 4: 6, 5: 7, 6: 8, 7: 9, 8: 10, 9: 11 } },
];
const PLAYSTATION = /054c|playstation|dualshock|dualsense|wireless controller/i;
const NINTENDO = /057e|nintendo|joy-con|pro controller/i;

export function namesFor(id) {
  const xbox = /xbox|045e|xinput/i.test(id); // some of them call themselves wireless controllers too
  if (!xbox && PLAYSTATION.test(id)) return { a: '✕', b: '○', attack: 'R2', skill: '□', healing: 'L1', mp_recovery: 'L2', menu: 'Options', drops: '△', tabs: 'L1 R1' };
  if (!xbox && NINTENDO.test(id)) return { a: 'B', b: 'A', attack: 'ZR', skill: 'Y', healing: 'L', mp_recovery: 'ZL', menu: '+', drops: 'X', tabs: 'L R' };
  return { a: 'A', b: 'B', attack: 'RT', skill: 'X', healing: 'LB', mp_recovery: 'LT', menu: 'Menu', drops: 'Y', tabs: 'LB RB' };
}

const before = new Map(); // each pad's buttons last time, so an idle one never counts as pressed
let current = null;
let leaning = null;
let leanedAt = 0;
let repeats = 0;
let castAt = 0;
let resting = false; // nothing counts until every button is up: the A that left a menu isn't an attack

const push = (x, y) => (Math.hypot(x, y) < DEAD ? null : { x, y });

// host: { waiting(), used(id), menu() is the highlight wanted, move(way), press(), back(), flip(by), open(tab) }
export function startPads(host) {
  const tick = () => {
    requestAnimationFrame(tick);
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected) : [];
    if (!pads.length) {
      if (current) { current = null; walk(null); attack(false); setAim(null); }
      return;
    }
    let pressed = [];
    pads.forEach((p) => {
      const was = before.get(p.index);
      const now = p.buttons.map(b => b.pressed || b.value > 0.5);
      const fresh = now.map((on, i) => on && !!was && !was[i]);
      before.set(p.index, now);
      if (fresh.some(Boolean) || (p.mapping === 'standard' && was && push(p.axes[0], p.axes[1]))) {
        // whichever was used last is the one that's followed
        current = p.index;
        pressed = fresh;
      }
    });
    const pad = pads.find(p => p.index === current);
    if (!pad) return;
    const odd = pad.mapping !== 'standard' && ODD_ONES.find(o => o.match.test(pad.id));
    const raw = i => (odd && odd.buttons[i] !== undefined ? odd.buttons[i] : i);
    const held = before.get(pad.index);
    const down = i => !!held[raw(i)];
    const hit = i => !!pressed[raw(i)];
    const cross = { x: down(15) - down(14), y: down(13) - down(12) };
    const left = cross.x || cross.y ? cross : push(pad.axes[0] || 0, pad.axes[1] || 0);
    const right = pad.mapping === 'standard' ? push(pad.axes[2] || 0, pad.axes[3] || 0) : null;
    if (pressed.some(Boolean) || left || right) host.used(pad.id);
    if (!document.body.classList.contains('pad')) return;
    if (host.waiting()) {
      resting = true;
      return;
    }

    if (host.menu()) {
      walk(null);
      attack(false);
      setAim(null);
      resting = true;
      const way = left && Math.max(Math.abs(left.x), Math.abs(left.y)) > 0.5
        ? (Math.abs(left.x) > Math.abs(left.y) ? (left.x > 0 ? 'right' : 'left') : (left.y > 0 ? 'down' : 'up')) : null;
      const now = performance.now();
      if (way !== leaning) {
        leaning = way;
        leanedAt = now;
        repeats = 0;
        if (way) host.move(way);
      } else if (way && now - leanedAt > 350 + repeats * 110) {
        repeats++;
        host.move(way);
      }
      if (hit(4)) host.flip(-1);
      if (hit(5)) host.flip(1);
      if (hit(0)) host.press();
      else if (hit(1) || hit(9)) host.back();
      return;
    }

    if (resting) {
      if (held.some(Boolean)) return;
      resting = false;
    }
    leaning = null;
    walk(left ? wayOf(left.x, left.y) : null);
    setAim(right ? Math.atan2(right.y, right.x) : null);
    attack(down(7) || down(0));
    if ((down(2) || down(5)) && performance.now() - castAt > SKILL_MS) {
      castAt = performance.now();
      skill();
    }
    if (hit(4)) drink('healing');
    if (hit(6)) drink('mp_recovery');
    if (hit(3)) drops();
    if (hit(1)) hideDrops();
    if (hit(9)) host.open('you');
    if (hit(8)) host.open('inventory');
  };
  requestAnimationFrame(tick);
}
