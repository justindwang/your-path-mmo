// Looking on while somebody else plays: the page a stream in PokeLabyrinth's Low-Key Cafe opens (/?watch). It asks the page
// it's in for a pass, over and over while it's up, and the server sends what that one player sees (src/server/watch.js).
// It never signs in, and has nothing to press.
//   to the page it's in:  { type: 'yourpath-watching', state: 'ask' | 'on' | 'off' }   off: they're not in the game
//   from it:              { type: 'yourpath-watch', pass }
import { connect, look } from './networking';
import { startWatching, stopRendering } from './renderer';
import { initState, getCurrentState } from './state';
import { rankToColorHtml } from '../shared/util';
import './css/watch.css';

const ASK_MS = 20 * 1000; // a pass is good for 45 seconds of watching
const PARTS = ['name', 'level', 'hp', 'mp', 'exp', 'floor', 'weapon', 'skills'];
const el = {};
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

function layOut() {
  const hud = document.createElement('div');
  hud.id = 'w-hud';
  hud.className = 'dark-background border-ui';
  hud.innerHTML = `<p><span data-w="name"></span><span data-w="level"></span></p>
    <div class="w-bar w-hp"><i></i><span data-w="hp"></span></div>
    <div class="w-bar w-mp"><i></i><span data-w="mp"></span></div>
    <div class="w-bar w-exp"><i></i><span data-w="exp"></span></div>
    <p><span data-w="floor"></span></p>
    <div class="w-has"><span data-w="weapon"></span><span data-w="skills"></span></div>`;
  const bag = document.createElement('div');
  bag.id = 'w-bag';
  bag.className = 'dark-background border-ui';
  bag.innerHTML = '<p><span>Items</span><span data-w="gold"></span></p><div class="w-items"></div>';
  document.getElementById('game').append(hud, bag);
  el.gold = bag.querySelector('[data-w="gold"]');
  el.bag = bag;
  el.items = bag.querySelector('.w-items');
  window.addEventListener('resize', fitBag);
  PARTS.forEach((part) => { el[part] = hud.querySelector(`[data-w="${part}"]`); });
}

const shown = {};
function put(part, words) {
  if (shown[part] === words) return;
  shown[part] = words;
  el[part].textContent = words;
}
const short = n => (n >= 1e6 ? `${Math.floor(n / 1e5) / 10}M` : n >= 1e4 ? `${Math.floor(n / 100) / 10}K` : String(Math.max(0, Math.floor(n || 0))));
function bar(part, value, max, words) {
  put(part, words);
  el[part].previousElementSibling.style.width = `${Math.max(0, Math.min(100, (100 * value) / (max || 1)))}%`;
}
function pictures(part, list) {
  const now = JSON.stringify(list);
  if (shown[part] === now) return;
  shown[part] = now;
  el[part].replaceChildren(...list.map(({ name, sprite }) => Object.assign(document.createElement('img'), { src: `assets/${sprite}`, alt: name })));
}
// Their bag, next to the map where there's room for it. A watcher can't scroll it, so it goes from rows with names to
// pictures alone once there's too much for that, and says how many more there are after that
const tall = () => el.items.scrollHeight > el.items.clientHeight + 1;
function fitBag() {
  const items = [...el.items.querySelectorAll('.w-item')];
  const more = el.items.querySelector('.w-more');
  if (!more || !el.items.clientHeight) return;
  el.bag.classList.remove('w-many');
  items.forEach((item) => { item.hidden = false; });
  more.hidden = true;
  if (!tall()) return;
  el.bag.classList.add('w-many');
  if (!tall()) return;
  more.hidden = false;
  let left = items.length;
  while (left > 0 && tall()) {
    items[--left].hidden = true;
    more.textContent = `+${items.length - left}`;
  }
}
function drawBag(list) {
  const now = JSON.stringify(list);
  if (shown.bag === now) return;
  shown.bag = now;
  el.items.replaceChildren(...list.map(({ name, sprite, rank, amount }) => {
    const item = document.createElement('div');
    item.className = 'w-item';
    item.innerHTML = `${rankToColorHtml(rank)}<img alt=""/><b></b><i></i></span>`;
    item.querySelector('img').src = `assets/${sprite}`;
    item.querySelector('b').textContent = name;
    item.querySelector('i').textContent = `x${short(amount)}`;
    return item;
  }), Object.assign(document.createElement('span'), { className: 'w-more', hidden: true }));
  fitBag();
}
function drawHud() {
  const { player: p } = getCurrentState();
  if (!p) return;
  put('name', p.name);
  put('level', `Lvl ${p.level}`);
  put('floor', `Floor ${p.floor}`);
  bar('hp', p.hp, p.hpMax, `HP ${short(p.hp)} / ${short(p.hpMax)}`);
  bar('mp', p.mp, p.mpMax, `MP ${short(p.mp)} / ${short(p.mpMax)}`);
  bar('exp', p.exp, p.expForNext, `EXP ${short(p.exp)} / ${short(p.expForNext)}`);
  put('gold', `Gold ${short(p.gold)}`);
  drawBag(p.inventory || []);
  pictures('weapon', p.weapon ? [p.weapon] : []);
  pictures('skills', p.skills || []);
  document.body.classList.toggle('w-dead', !!p.dead);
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
    startWatching(drawHud);
  } else stopRendering();
  tell(on ? 'on' : 'off');
}

export function watch() {
  layOut();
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
