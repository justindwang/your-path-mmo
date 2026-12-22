// Thumbs: a stick that comes up wherever the left one lands, and the buttons on the right. The same way PokeLabyrinth does it
import { walk, wayOf, attack, setAim, skill, drink } from './play';

const REACH = 46; // px the stick can lean
const DEAD = 12;
const AIM_FROM = 18; // px of drag before a press on the skill is aiming it

export function bindStick(zone, stick) {
  const knob = stick.querySelector('i');
  let id = null;
  let from = null;
  const lean = (event) => {
    if (event.pointerId !== id) return;
    let dx = event.clientX - from.x;
    let dy = event.clientY - from.y;
    const far = Math.hypot(dx, dy);
    if (far > REACH) {
      dx *= REACH / far;
      dy *= REACH / far;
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
    from = { x: event.clientX, y: event.clientY };
    try { zone.setPointerCapture(id); } catch (error) { /* it's still ours while it's on the zone */ }
    place();
    stick.classList.add('on');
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
