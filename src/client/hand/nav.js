// The highlight a controller moves around menus and the start screen. It goes to whatever can be pressed that's closest that way
let on = null; // the element
let was = null; // its id and where it was, since the menus are drawn again whenever something in them changes

const middle = (box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

function seen(element) {
  if (!element.getClientRects().length) return false;
  for (let e = element; e && e !== document.body; e = e.parentElement) {
    if (e.style.opacity === '0') return false;
  }
  return getComputedStyle(element).visibility === 'visible';
}

export const choices = (selector) => [...document.querySelectorAll(selector)].filter(seen);

function put(element) {
  if (on === element && (!element || element.classList.contains('h-on'))) return;
  if (on) {
    on.classList.remove('h-on');
    on.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  }
  on = element;
  if (!on) return;
  on.classList.add('h-on');
  on.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' })); // what a stat does comes up for a mouse that's on it
  on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// every frame a highlight is wanted
export function keep(list) {
  if (!list.length) return put(null);
  if (!list.includes(on)) {
    const same = was && was.id && list.find(e => e.id === was.id);
    const near = was && list.slice().sort((a, b) => gap(a, was) - gap(b, was))[0];
    put(same || near || list[0]);
  }
  put(on);
  was = { id: on.id, ...middle(on.getBoundingClientRect()) };
}
const gap = (element, at) => {
  const m = middle(element.getBoundingClientRect());
  return Math.hypot(m.x - at.x, m.y - at.y);
};

export function drop() {
  put(null);
  was = null;
}
export const forget = () => { was = null; };

export function move(way, list) {
  if (!on) return;
  const from = on.getBoundingClientRect();
  const across = way === 'left' || way === 'right';
  const sign = way === 'right' || way === 'down' ? 1 : -1;
  const a = middle(from);
  let best = null;
  list.forEach((element) => {
    if (element === on) return;
    const box = element.getBoundingClientRect();
    const b = middle(box);
    const ahead = (across ? b.x - a.x : b.y - a.y) * sign;
    if (ahead < 4) return;
    // how far off to the side, once their edges stop lining up
    const aside = across ? Math.max(0, box.top - from.bottom, from.top - box.bottom) : Math.max(0, box.left - from.right, from.left - box.right);
    if (across && aside > ahead) return; // off the end of a row is the end of it, not somewhere far below
    const cost = ahead + aside * 3 + Math.abs(across ? b.y - a.y : b.x - a.x) * 0.3;
    if (!best || cost < best.cost) best = { element, cost };
  });
  if (best) put(best.element);
}

export function press() {
  if (on) on.click();
}
