// Playing on a phone, or with a controller. Both get the whole screen: the map as big as it fits, health and buttons around
// it, and the menus as one sheet over it. A keyboard and a mouse get the page as it always was.
// Everything is laid out in hand.css, from three classes on the body: hand (either of them), touch and pad.
import { getCurrentState } from '../state';
import { bindStick, bindButtons, noZoom, secondFingerTaps, stillPage } from './touch';
import { potions, anyMonster, showTarget, letGoOfEverything } from './play';
import { startPads, namesFor } from './pad';
import { howtoOpen, openHowto, closeHowto, turnHowto } from '../howto';
import * as nav from './nav';
import { hideDrops } from '../drops';
import { WATCHING } from '../watching';
import './hand.css';

const { truncateToFiveCharacters } = require('../../shared/util');

const isTouch = window.matchMedia('(pointer: coarse)').matches;
const framed = window.self !== window.top;
const body = document.body;
const byId = id => document.getElementById(id);
const make = (tag, props, html) => {
  const element = Object.assign(document.createElement(tag), props);
  if (html) element.innerHTML = html;
  return element;
};

// ---- what's added to the page ----
const button = (does, label) => `<button class="h-btn" id="h-${does}" data-do="${does}" aria-label="${label}"><span class="h-art"></span><i class="h-wait"></i><b class="h-count"></b><kbd></kbd></button>`;
const hud = make('div', { id: 'h-hud' }, `
  <div id="h-bars" class="dark-background border-ui">
    <p><span id="h-name"></span><span id="h-level"></span></p>
    <div class="h-bar h-hp"><i></i><span></span></div>
    <div class="h-bar h-mp"><i></i><span></span></div>
    <div class="h-bar h-exp"><i></i></div>
    <p><span id="h-floor"></span><span id="h-gold"></span></p>
  </div>
  <button id="h-menu" class="dark-background border-ui">Menu<kbd></kbd><em></em></button>
  <p id="h-drops"><kbd></kbd>Drops</p>
  <div id="h-walk"><div id="h-stick"><i></i></div></div>
  <div id="h-buttons">${button('attack', 'Attack')}${button('skill', 'Skill')}${button('healing', 'HP potion')}${button('mp_recovery', 'MP potion')}</div>`);
const sheet = make('div', { id: 'h-sheet' });
const next = make('button', { id: 'h-next', className: 'border-ui', textContent: 'Next' });
const keys = make('div', { id: 'h-keys' }, [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(k => `<button id="h-key-${k}" data-key="${k}">${k}</button>`).join('')
  + '<button id="h-key-space" data-key=" ">Space</button><button id="h-key-delete" data-key="">Delete</button><button id="h-key-done" data-key="done">Done</button>');
byId('game').append(hud, sheet); // in with the menus, so they can lie over one another

byId('start-menu').append(next, keys);

// ---- the menu's tabs: the six that were always there, one for yourself, and the way out ----
const TABS = ['you', 'inventory', 'shop', 'skills', 'jobs', 'outfits', 'stats'];
const tabs = byId('page-right');
const you = make('div', { id: 'pr-you', className: 'dark-background' }, '<img alt=""/><div class="pr-you-bar"><p>You</p></div>');
const close = make('div', { id: 'h-close', className: 'dark-background' }, '<div><p>Close</p></div>');
tabs.prepend(you);
tabs.append(close);
const leave = framed && make('div', { id: 'h-leave', className: 'dark-background' }, '<div><p>Leave</p></div>');
if (leave) {
  tabs.append(leave);
  leave.addEventListener('click', () => window.parent.postMessage({ type: 'yourpath-leave' }, '*'));
}

let tab = null;
function open(name) {
  if (!playing()) return;
  letGoOfEverything();
  if (body.classList.contains('pad')) hideDrops();
  tab = name;
  body.dataset.tab = name;
  body.classList.add('h-open');
  nav.forget();
  TABS.forEach(t => byId(`pr-${t}`).classList.toggle('h-tab', t === name));
}
function shut() {
  tab = null;
  delete body.dataset.tab;
  body.classList.remove('h-open');
  document.dispatchEvent(new MouseEvent('click')); // puts away any "are you sure"
}
TABS.forEach(name => byId(`pr-${name}`).addEventListener('click', () => body.classList.contains('hand') && tab !== name && open(name)));
document.addEventListener('hand-no-skill', () => byId('pr-skills').click());
document.addEventListener('hand-howto', () => { letGoOfEverything(); nav.forget(); });
document.addEventListener('hand-travelling', shut); // the menu would be over the bar
close.addEventListener('click', (event) => { event.stopPropagation(); shut(); });
byId('h-menu').addEventListener('click', () => open('you'));

// ---- your own tab also holds what sits around the map on a computer ----
const stats = document.querySelector('.stats-container');
const looks = document.querySelector('.looks'); // smooth.js's two switches
// their labels start with the key that switches them, which is no use here
const KEYS = ['G - ', 'C - '];
const nameLooks = keyed => [...looks.children].slice(0, KEYS.length).forEach((element, i) => {
  const words = element.textContent.replace(KEYS[i], '');
  const wanted = keyed ? KEYS[i] + words : words;
  if (element.textContent !== wanted) element.textContent = wanted;
});
const credits = byId('console-container').parentElement.querySelector(':scope > p');
const homes = [looks, credits].map(element => ({ element, parent: element.parentElement, before: element.nextSibling }));

// the stick stays put unless they'd rather it followed their thumb
const STICK = 'yourpath-stick';
let stickLocked = true;
try { stickLocked = localStorage.getItem(STICK) !== 'follows'; } catch (error) { /* not remembered, then */ }
const stickRow = make('div', { className: 'h-own' }, '<span class="border-ui dark-background" id="h-stick-switch"></span>');
stats.append(stickRow);
const howtoRow = make('div', { className: 'howto-row' }, '<span class="border-ui dark-background" id="h-howto">How to play</span>');
howtoRow.addEventListener('click', openHowto);
stats.append(howtoRow);
const stickSwitch = byId('h-stick-switch');
const nameStick = () => { stickSwitch.textContent = `Joystick: ${stickLocked ? 'Locked' : 'Follows thumb'}`; };
nameStick();
stickSwitch.addEventListener('click', () => {
  stickLocked = !stickLocked;
  try { localStorage.setItem(STICK, stickLocked ? 'locked' : 'follows'); } catch (error) { /* as above */ }
  nameStick();
});

// ---- which of the three it is ----
// In a PokeLabyrinth cafe computer the window is made for the page as it always was, so it's told which one this is. It
// says back when something of its own is over the game (waiting), and whether they're on a controller already
let waiting = false;
const tellFrame = () => framed && window.parent.postMessage({ type: 'yourpath-hand', on: body.classList.contains('hand') }, '*');
if (framed) window.addEventListener('message', (event) => {
  const data = event.data || {};
  if (event.source !== window.parent || data.type !== 'yourpath-wait') return;
  waiting = !!data.on;
  if (waiting) letGoOfEverything();
  if (data.pad && !body.classList.contains('hand')) { become('pad'); namePad(''); }
});
// looking on (watch.js), nobody touches anything: a small picture's laid out as on a phone, so it can be read
const watchedAs = () => (window.innerHeight < 480 ? 'touch' : null);
function become(mode) {
  if (WATCHING && mode !== watchedAs()) return; // whatever the size it's shown at is best for
  const was = body.classList.contains('hand');
  if (mode ? body.classList.contains(mode) : !was) return; // a mouse presses this every time, and putting things back mid-press loses the click
  letGoOfEverything();
  body.classList.toggle('hand', !!mode);
  document.documentElement.classList.toggle('hand', !!mode);
  body.classList.toggle('touch', mode === 'touch');
  body.classList.toggle('pad', mode === 'pad');
  if (mode !== 'pad') nav.drop();
  if (!mode) {
    shut();
    nameLooks(true);
    homes.forEach(({ element, parent, before }) => parent.insertBefore(element, before));
  } else if (!was) stats.append(stickRow, looks, credits);
  size();
  tellFrame();
  if (howtoOpen()) turnHowto(0); // the same page, in the words for this one
}
// text and buttons grow with the screen, so a tablet or a TV across the room is still readable
function size() {
  const least = Math.min(window.innerWidth, window.innerHeight);
  document.documentElement.style.setProperty('--s', Math.max(1, Math.min(2.4, least / 560)).toFixed(3));
}
window.addEventListener('resize', size);
if (WATCHING) window.addEventListener('resize', () => become(watchedAs()));

function namePad(id) {
  const names = namesFor(id);
  hud.querySelectorAll('[data-do] kbd').forEach((k) => { k.textContent = names[k.parentElement.dataset.do]; });
  byId('h-menu').querySelector('kbd').textContent = names.menu;
  byId('h-drops').querySelector('kbd').textContent = names.drops;
  sheet.textContent = `${names.a} Pick   ${names.b} Back   ${names.tabs} Tabs`;
  if (howtoOpen()) turnHowto(0); // it names a button too
}

// ---- the start screen ----
const nameBox = byId('name-input');
const start = byId('start-menu');
const starting = () => start.style.display !== 'none';
const naming = () => starting() && nameBox.style.visibility === 'visible';
const named = () => nameBox.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
Object.assign(nameBox, { autocomplete: 'off', spellcheck: false, enterKeyHint: 'next' });
// the keyboard goes away with the name box, and the page goes back to where it was if the browser moved it
nameBox.addEventListener('keyup', ({ key }) => { if (key === 'Enter' && isTouch) { nameBox.blur(); window.scrollTo(0, 0); } });
next.addEventListener('click', named);
keys.addEventListener('click', (event) => {
  const { key } = event.target.dataset;
  if (key === undefined) return;
  if (key === 'done') named();
  else if (key === '') nameBox.value = nameBox.value.slice(0, -1);
  else nameBox.value = (nameBox.value + (/[a-z]$/i.test(nameBox.value) ? key.toLowerCase() : key)).slice(0, 30);
});

// ---- the controller's highlight ----
const playing = () => !starting() && !!getCurrentState().player;
const dead = () => { const { player } = getCurrentState(); return !!(player && player.dead); };
const WINDOWS = { you: '.stats-container', inventory: '#inventory-window', shop: '#shop-window', skills: '#skills-window', jobs: '#jobs-window', outfits: '#outfits-window', stats: '#stats-window' };
const PARTS = ['.menu-item', '.menu-head h3[id]', '.menu-foot span', '.player-stat-item', '.td_right[id^="stat-"]', 'span.border-ui', '.menu-button'];

const gone = () => !byId('back-note').hidden; // the connection dropped (index.js)
function highlightable() {
  if (gone()) return nav.choices('#back-note:not(:disabled)');
  if (howtoOpen()) return [...nav.choices('#howto-next'), ...nav.choices('#howto button:not(#howto-next):not(:disabled)')];
  if (starting()) {
    if (naming()) return nav.choices('#h-keys button');
    return nav.choices('#class-select .class-icon, #start-button, #login-button').filter(e => !(e.id === 'start-button' && nav.choices('.class-icon').length));
  }
  if (tab) {
    const sure = nav.choices(`${WINDOWS[tab]} .menu-item-confirm button`);
    return sure.length ? sure : nav.choices(PARTS.map(part => `${WINDOWS[tab]} ${part}`).join(','));
  }
  return dead() ? nav.choices('#respawn-button') : [];
}
const wantsHighlight = () => starting() || !!tab || dead() || gone() || howtoOpen();

startPads({
  waiting: () => waiting || WATCHING,
  used: (id) => { if (padId !== id) namePad(padId = id); become('pad'); },
  menu: wantsHighlight,
  move: way => nav.move(way, highlightable()),
  press: nav.press,
  back: () => {
    if (howtoOpen()) return void closeHowto();
    if (!tab) return;
    const no = nav.choices(`${WINDOWS[tab]} [id*="-confirm-no-"], [data-smith="no"], [data-travel="no"], #reset-no`)[0] || nav.choices('[data-smith="back"], [data-travel="back"]')[0];
    if (no) no.click();
    else shut();
  },
  flip: by => (howtoOpen() ? turnHowto(by) : tab && byId(`pr-${TABS[(TABS.indexOf(tab) + by + TABS.length) % TABS.length]}`).click()),
  open: (name) => { open(name); byId(`pr-${name}`).click(); },
});
let padId = null;

// back to what was used last
if (WATCHING) become(watchedAs());
else if (isTouch) become('touch');
else tellFrame();
document.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch') become('touch');
  else if (event.isTrusted && !isTouch) become(null);
}, true);
document.addEventListener('keydown', event => event.isTrusted && body.classList.contains('pad') && become(isTouch ? 'touch' : null), true);
window.addEventListener('blur', letGoOfEverything);
document.addEventListener('visibilitychange', () => document.hidden && letGoOfEverything());

bindStick(byId('h-walk'), byId('h-stick'), () => stickLocked);
bindButtons(byId('h-buttons'));
noZoom(hud);
secondFingerTaps();
stillPage(() => body.classList.contains('hand'));
hud.addEventListener('contextmenu', event => event.preventDefault());


// ---- every frame: only what's changed is written ----
const shown = {};
const put = (key, value, write) => { if (shown[key] !== value) write(shown[key] = value); };
const bar = (name, value, max, words) => {
  put(name, `${value}/${max}`, () => {
    const element = hud.querySelector(`.h-${name}`);
    element.querySelector('i').style.width = `${Math.max(0, Math.min(100, (100 * value) / (max || 1)))}%`;
    if (words) element.querySelector('span').textContent = `${name.toUpperCase()} ${truncateToFiveCharacters(value)} / ${truncateToFiveCharacters(max)}`;
  });
};
const text = (id, words) => put(id, words, () => { byId(id).textContent = words; });
const art = (does, pictures) => put(`${does}-art`, pictures.join(), () => {
  // two fused skills share the button, half each, like the picture of them in the skill window
  byId(`h-${does}`).querySelector('.h-art').innerHTML = pictures.map((picture, i) => `<img src="assets/${picture}" alt="" style="clip-path: inset(${(100 * i) / pictures.length}% 0 ${100 - (100 * (i + 1)) / pictures.length}% 0)"/>`).join('');
});

function frame() {
  requestAnimationFrame(frame);
  if (!body.classList.contains('hand')) return;
  put('naming', naming(), on => body.classList.toggle('h-naming', on));
  put('typing', naming() && body.classList.contains('touch'), (on) => { nameBox.placeholder = on ? 'Enter a name' : ''; });
  put('playing', playing(), on => body.classList.toggle('h-playing', on));
  if (body.classList.contains('pad')) {
    if (wantsHighlight()) nav.keep(highlightable());
    else nav.drop();
  }
  const { player, floor } = getCurrentState();
  if (!playing()) return;
  text('h-name', player.name);
  text('h-level', `Lvl ${player.level}`);
  text('h-floor', `Floor ${floor}`);
  text('h-gold', `${truncateToFiveCharacters(player.gold)} gold`);
  bar('hp', Math.max(0, player.hp), player.hpMax, true);
  bar('mp', player.mp, player.mpMax, true);
  bar('exp', player.exp, player.expForNext);
  put('points', player.statPoints > 0 ? String(player.statPoints) : '', (n) => { byId('h-menu').querySelector('em').textContent = n; });
  put('me', player.sprite, (sprite) => { you.querySelector('img').src = `assets/${sprite}`; });
  if (player.weapon) art('attack', [player.weapon.sprite]);
  const fused = player.fusedSkill;
  if (fused) {
    art('skill', fused.list.map(s => s.sprite));
    put('wait', fused.currCd > 0 ? Math.round((100 * fused.currCd) / (fused.fromCd || fused.maxCd || 1)) : 0, (share) => { byId('h-skill').querySelector('.h-wait').style.height = `${Math.min(100, share)}%`; });
    put('short', !fused.list.length || player.mp < fused.mpCost, on => byId('h-skill').classList.toggle('h-off', on));
  }
  ['healing', 'mp_recovery'].forEach((group) => {
    art(group, [group === 'healing' ? 'hp_potion.png' : 'mp_potion.png']);
    put(group, potions(group).count, (count) => {
      byId(`h-${group}`).querySelector('.h-count').textContent = truncateToFiveCharacters(count);
      byId(`h-${group}`).classList.toggle('h-off', !count);
    });
  });
  if (tab === 'you') nameLooks(false);
  if (!tab) showTarget();
  put('drops', anyMonster(), on => byId('h-drops').classList.toggle('h-off', !on));
}
requestAnimationFrame(frame);
