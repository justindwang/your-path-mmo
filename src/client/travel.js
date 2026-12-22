// The Ascension Shard's part of the shop: its row at the top of what's for sale, the list of floors, and the bar over the
// map while it works. The floors and prices come from the server (server/travel.js)
import { menuInput } from './networking';
import { getCurrentState } from './state';

const body = document.getElementById('shop-body');
const foot = document.getElementById('smith-foot');
const bar = document.createElement('div');
bar.id = 'travel-bar';
bar.hidden = true;
document.getElementById('map-container').appendChild(bar);

const count = n => n.toLocaleString('en-US');
const ICON = '<div class="menu-item-icon"><img src="assets/ascension_crystal.png"/></div>';
export const travelRow = `<div class="menu-item" id="shop-travel">${ICON}<div class="menu-item-info"><h4><span style="color:orchid">Ascension Shard - A</span><br> <span>Go to a floor you've been to</span></h4></div></div>`;

let open = false;
let floors = null;
let picked = null;
let asked = '';
let shownGold = null;
let going = '';

function draw() {
  const { player } = getCurrentState();
  if (!open || !player || !floors) return;
  shownGold = player.gold;
  foot.innerHTML = `<p>Your gold</p><p>${count(player.gold)}</p>`;
  body.innerHTML = '<div class="travel-top"><h4>Where to?</h4><button class="menu-button" id="travel-back" data-travel="back">Back</button></div>'
    + (floors.map(f => `<div class="menu-item" id="travel-${f.floor}" data-travel="pick" data-floor="${f.floor}">${ICON}<div class="menu-item-info"><h4>Floor ${f.floor}<br> <span>${f.name}</span></h4></div>`
      + `<div class="menu-item-amount${player.gold < f.cost ? ' short' : ''}"><img src="assets/icons/gold.png"/><p>${count(f.cost)}</p></div>`
      + (picked === f.floor ? '<div class="menu-item-confirm" style="visibility: visible; opacity: 1"><button class="menu-button main" id="travel-confirm-yes-0" data-travel="go">Go</button><button class="menu-button" id="travel-confirm-no-0" data-travel="no">No</button></div>' : '')
      + '</div>').join('') || '<p class="smith-note">Reach floor 5 first</p>');
}

// asks again when they're on another floor, since the one they're on isn't in the list
export function renderTravel(fresh) {
  const { player } = getCurrentState();
  if (!player) return;
  open = true;
  if (fresh) {
    picked = floors = null;
    body.innerHTML = '';
  }
  if (fresh || String(player.floor) !== asked) {
    asked = String(player.floor);
    menuInput({ type: 'travel-look' });
  }
  if (player.gold !== shownGold) draw();
}
export function closeTravel() {
  open = false;
}
export function travelAnswer(list) {
  floors = list;
  draw();
  body.scrollTop = body.scrollHeight; // they run upward, and the deepest is the one most trips are to
}

// what's pressed in the list. `leave` goes back to the shop
export function travelClicks(leave) {
  body.addEventListener('click', (event) => {
    const el = open && event.target.closest('[data-travel]');
    if (!el) return;
    event.stopPropagation();
    const what = el.dataset.travel;
    if (what === 'back') {
      leave();
      return;
    }
    if (what === 'pick') {
      const floor = Number(el.dataset.floor);
      picked = picked === floor ? null : floor;
    } else {
      const to = floors.find(f => f.floor === picked);
      if (what === 'go' && to) menuInput({ type: 'travel-go', floor: to.floor, cost: to.cost });
      picked = null;
    }
    draw();
  });
}

// the bar fills by itself (main.css), so the server only has to say when it starts and stops
export function renderTravelBar() {
  const { player } = getCurrentState();
  const to = player && player.travel;
  const now = to ? `${to.floor} ${to.seconds}` : '';
  if (now === going) return;
  going = now;
  bar.hidden = !to;
  if (to) document.dispatchEvent(new Event('hand-travelling'));
  bar.innerHTML = to ? `<h4>Going to floor ${to.floor}</h4><p>Stand still</p><i><b style="animation-duration: ${to.seconds}s"></b></i>` : '';
}
