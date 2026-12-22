// Thumbs: a stick on the left and the buttons on the right. The stick stays where it is, or comes up wherever the thumb lands
// and follows it, whichever they've picked (hand.js, in the You tab)
import { walk, wayOf, attack, setAim, skill, drink } from './play';

const REACH = 46; // px the stick can lean
const DEAD = 12;
const AIM_FROM = 18; // px of drag before a press on the skill is aiming it

// locked(): the stick keeps its place, and which way is from its own middle
export function bindStick(zone, stick, locked) {
  const knob = stick.querySelector('i');
  let id = null;
  let from = null;
  let fixed = true;
  const lean = (event) => {
    if (event.pointerId !== id) return;
    let dx = event.clientX - from.x;
    let dy = event.clientY - from.y;
    const far = Math.hypot(dx, dy);
    if (far > REACH) {
      dx *= REACH / far;
      dy *= REACH / far;
    }
    if (far > REACH && !fixed) {
      // the stick comes along behind a thumb that slides further, so turning back is always a short way
      from.x = event.clientX - dx;
      from.y = event.clientY - dy;
      place();
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    walk(far < DEAD ? null : wayOf(dx, dy));
  };
  const place = () => {
    const box = zone.getBoundingClientRect();
    stick.style.left = `${from.x - box.left}px`;
    stick.style.top = `${from.y - box.top}px`;
  };
  const end = (event) => {
    if (event.pointerId !== id) return;
    id = null;
    knob.style.transform = stick.style.left = stick.style.top = '';
    stick.classList.remove('on');
    walk(null);
  };
  zone.addEventListener('pointerdown', (event) => {
    // a finger whose letting go got lost (iOS drops it sometimes) gives way to the new one
    if (id !== null) end({ pointerId: id });
    id = event.pointerId;
    fixed = locked();
    const box = stick.getBoundingClientRect();
    from = fixed ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: event.clientX, y: event.clientY };
    try { zone.setPointerCapture(id); } catch (error) { /* it's still ours while it's on the zone */ }
    if (!fixed) place();
    stick.classList.add('on');
    lean(event); // landing on one side of a stick that's staying put is already leaning it
  });
  zone.addEventListener('pointermove', lean);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => zone.addEventListener(name, end));
}

export function bindButtons(zone) {
  const presses = new Map();
  zone.addEventListener('pointerdown', (event) => {
    const button = event.target.closest('[data-do]');
    if (!button) return;
    try { button.setPointerCapture(event.pointerId); } catch (error) { /* as above */ }
    presses.set(event.pointerId, { button, does: button.dataset.do, x: event.clientX, y: event.clientY });
    button.classList.add('down');
    if (button.dataset.do === 'attack') attack(true);
  });
  zone.addEventListener('pointermove', (event) => {
    const press = presses.get(event.pointerId);
    if (!press || press.does !== 'skill') return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.aiming && Math.hypot(dx, dy) < AIM_FROM) return;
    press.aiming = true;
    setAim(Math.atan2(dy, dx));
  });
  const end = (event, dropped) => {
    const press = presses.get(event.pointerId);
    if (!press) return;
    presses.delete(event.pointerId);
    press.button.classList.remove('down');
    if (press.does === 'attack') attack(false);
    else if (!dropped && press.does === 'skill') skill();
    else if (!dropped) drink(press.does);
    if (press.does === 'skill') setAim(null);
  };
  zone.addEventListener('pointerup', event => end(event, false));
  ['pointercancel', 'lostpointercapture'].forEach(name => zone.addEventListener(name, event => end(event, true)));
}

// iOS zooms in on two quick taps whatever the page says
export function noZoom(element) {
  let last = 0;
  element.addEventListener('touchend', (event) => {
    if (event.timeStamp - last < 350) event.preventDefault();
    last = event.timeStamp;
  }, { passive: false });
  document.addEventListener('gesturestart', event => event.preventDefault());
}

// The page itself never moves under a finger, and neither does what the keyboard leaves of it. A list that's longer than its
// menu still does, up to its ends: a pull past one would drag the page along
export function stillPage(wanted) {
  let y = 0;
  const list = (element) => {
    for (let e = element; e && e !== document.body; e = e.parentElement) {
      if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e;
    }
    return null;
  };
  document.addEventListener('touchstart', (event) => { y = event.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (!wanted() || !event.cancelable) return;
    const down = event.touches[0].clientY - y; // the finger, so the list goes the other way
    y = event.touches[0].clientY;
    const over = event.touches.length === 1 && list(event.target instanceof Element ? event.target : null);
    const more = over && (down > 0 ? over.scrollTop > 0 : over.scrollTop < over.scrollHeight - over.clientHeight - 1);
    if (!more) event.preventDefault();
  }, { passive: false });
}

// Only the first finger down makes a click, so with a thumb on the stick the menu button heard nothing
export function secondFingerTaps() {
  const taps = new Map();
  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || event.isPrimary) return;
    const button = event.target.closest('button');
    if (button && !button.dataset.do) taps.set(event.pointerId, button);
  }, true);
  document.addEventListener('pointerup', (event) => {
    const button = taps.get(event.pointerId);
    taps.delete(event.pointerId);
    if (button && button.contains(document.elementFromPoint(event.clientX, event.clientY))) button.click();
  }, true);
  document.addEventListener('pointercancel', event => taps.delete(event.pointerId), true);
}
