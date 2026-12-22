// The blacksmith's side of the shop window: pick a weapon, see what each piece of work gives and costs, and say yes.
// Every number comes from the server (server/smith.js), and it checks them again before it takes any gold
import { menuInput } from './networking';
import { getCurrentState } from './state';
import { itemName } from './console';
import { rankToColorHtml } from '../shared/util';

const body = document.getElementById('shop-body');
const foot = document.getElementById('smith-foot');
const count = n => n.toLocaleString('en-US');

let open = false;
let weapons = null;  // what the server last said
let picked = null;   // the type and place of the one being looked at
let sure = null;     // 'sharpen' or 'raise', once it's been pressed and wants a yes
let asked = '';      // the bag and gold the last answer was for
let shownGold = null;

const same = (w, at) => at && w.type === at.type && w.index === at.index;
const button = (what, text, cls = '') => `<button class="menu-button ${cls}" data-smith="${what}">${text}</button>`;
const price = (cost, gold) => `<span class="smith-price${gold < cost ? ' short' : ''}"><img src="assets/icons/gold.png"/>${count(cost)}</span>`;

function row(w, i) {
  return `<div class="menu-item" data-smith="pick" data-row="${i}"><div class="menu-item-icon"><img src="assets/${w.sprite}"/></div><div class="menu-item-info"><h4>${rankToColorHtml(w.rank)}${itemName(w)}</span><br> <span>${w.stats}</span></h4></div>`
    + `<div class="menu-item-amount"><h4>${w.index === -1 ? 'In hand' : w.amount > 1 ? 'x' + w.amount : ''}</h4></div></div>`;
}
function offer(what, title, o, w, gold) {
  const more = Math.round((o.strength / w.strength - 1) * 100);
  return `<div class="smith-offer"><h4>${title}</h4><p>${count(w.strength)} <span>to</span> <b>${count(o.strength)}</b> Strength${what === 'sharpen' ? ` <span>(+${more}%)</span>` : ''}</p>`
    + (o.uses ? `<p><span>Uses up one</span> ${itemName({ name: o.uses })}</p>` : '')
    + `<div class="smith-pay">${price(o.cost, gold)}${sure === what ? `${button('yes', 'Yes', 'main')}${button('no', 'No')}` : button(what, what === 'raise' ? 'Raise' : 'Sharpen', gold < o.cost ? 'off' : 'main')}</div></div>`;
}
function detail(w, gold) {
  return `<div class="smith-top"><div class="menu-item-icon"><img src="assets/${w.sprite}"/></div><h4>${rankToColorHtml(w.rank)}${itemName(w)}</span><br> <span>${w.stats}</span></h4>${button('back', 'Back')}</div>`
    + offer('sharpen', 'Sharpen', w.sharpen, w, gold)
    + (w.raise ? offer('raise', `Raise to floor ${/\((\d+)\)/.exec(w.raise.name)[1]}`, w.raise, w, gold)
      : '<p class="smith-note">To raise it, bring a weapon from a deeper floor</p>');
}

function draw() {
  const { player } = getCurrentState();
  if (!open || !player || !weapons) return;
  const w = weapons.find(x => same(x, picked));
  if (!w) picked = sure = null;
  shownGold = player.gold;
  foot.innerHTML = `<p>Your gold</p><p>${count(player.gold)}</p>`;
  body.innerHTML = w ? detail(w, player.gold) : weapons.map(row).join('') || '<p class="smith-note">Bring a weapon that gives Strength</p>';
}

// asks again when the bag, the weapon in hand or the floor has changed, since the prices and what can be used up go by them
export function renderSmith(fresh) {
  const { player } = getCurrentState();
  if (!player || !player.weapon) return;
  open = true;
  const now = JSON.stringify([player.weapon, player.inventory, player.floor]);
  if (fresh || now !== asked) {
    asked = now;
    menuInput({ type: 'smith-look' });
  }
  if (fresh) {
    picked = sure = null;
    body.innerHTML = '';
  }
  if (fresh || player.gold !== shownGold) draw();
}
export function closeSmith() {
  open = false;
}
export function smithAnswer({ list, now }) {
  weapons = list;
  if (now) {
    // the one that was worked on stays in view, wherever it went in the bag
    const w = list.find(x => x.type === now.type && (x.index === -1) === now.inHand);
    picked = w && { type: w.type, index: w.index };
    sure = null;
  }
  draw();
}

body.addEventListener('click', (event) => {
  const el = open && event.target.closest('[data-smith]');
  if (!el) return;
  event.stopPropagation();
  const what = el.dataset.smith;
  if (what === 'pick') {
    const { type, index } = weapons[Number(el.dataset.row)];
    picked = { type, index };
  } else if (what === 'back') {
    picked = sure = null;
  } else if (what === 'yes') {
    const w = weapons.find(x => same(x, picked));
    menuInput({ type: 'smith-work', what: sure, index: w.index, weapon: w.type, cost: w[sure].cost, uses: w[sure].usesType });
    sure = null;
  } else if (what === 'no') {
    sure = null;
  } else if (!el.classList.contains('off')) {
    sure = what;
  }
  draw();
});
