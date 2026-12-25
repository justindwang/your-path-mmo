// How to play: a card of short pages over the game. It opens by itself the first time somebody new plays in this browser, and
// from the button by the map (in the You tab on a phone or with a controller). Every line here is a rule in server/, so
// change it here when it changes there
import { getCurrentState } from './state';

// each page: its name, then a picture, a title and what to know. { mouse, touch, pad } is for whoever's playing with that,
// and {Y} is what that button is called on their controller
const PAGES = [
  ['Basics', [
    ['knight', 'Move', { mouse: 'WASD or the arrow keys. Walk into a door to open it.', touch: 'Lean the joystick. Walk into a door to open it.', pad: 'Left stick or d-pad. Walk into a door to open it.' }],
    ['../wooden_sword', 'Attack', { mouse: 'Click a monster that’s in reach of your weapon, or hold the button to keep attacking.', touch: 'Hold the weapon button, and you hit whoever’s closest.', pad: 'Hold the attack button, and you hit whoever’s closest.' }],
    ['drops', 'Drops', { mouse: 'Right click a monster to see everything it can drop, and how often. Click anywhere to put the list away.', touch: 'Tap a monster on the map to see everything it can drop, and how often.', pad: 'Press {Y} to see everything the nearest monster can drop, and how often. Aim with the right stick to pick another.' }],
    ['../exit', 'Stairs', 'They take you up a floor. On every fifth one, they only open once you’ve beaten the boss.'],
    ['tombstone', 'Dying', 'You keep everything, but you wake up on floor 1.'],
    ['../discord', 'Saving', 'A guest’s character is saved for this browser only. Log in with Discord to keep it anywhere.'],
  ]],
  ['Fights', [
    ['weapon', 'Close up', 'You take 30% less damage with a weapon of range 1.'],
    ['ranger', 'From afar', 'You hit from further away, but you don’t get that protection.'],
    ['../goblin_king', 'Bosses', 'There’s one every fifth floor. It drops a weapon, and opens the stairs for everyone who fought it.'],
    ['special', 'Red tiles', 'A boss is about to hit there, so step off before it lands.'],
    ['heal', 'HP and MP', 'MP comes back by itself. HP doesn’t, so carry potions.'],
  ]],
  ['Skills', [
    ['skills', 'Pick one', 'Fuse a skill in Skills, and it’s ready to use.'],
    ['../fireball', 'Use it', { mouse: 'Point where you want it and press E.', touch: 'Tap the skill button, or drag from it to aim.', pad: 'Press the skill button. The right stick aims.' }],
    ['mage', 'Two at once', 'Fuse two and they go off together, for the MP of both.'],
    ['sorceress', 'Double up', 'Fuse the same one again, and it goes off twice for twice the MP.'],
    ['up', 'More at once', 'Floor 50 lets you fuse three, and floor 100 four.'],
    ['job', 'Get more', 'They come from skill scrolls and new jobs.'],
  ]],
  ['Stats', [
    ['stats', 'Points', 'You get one every level. Use the arrows next to your stats.'],
    ['warrior', 'Strength', 'You hit harder.'],
    ['heal', 'Vitality', 'You have more HP.'],
    ['ninja', 'Agility', 'You walk and attack faster.'],
    ['mana', 'Intelligence', 'You have more MP, and skills come back sooner.'],
    ['gold', 'Luck', 'More hits count twice, and more monsters drop something.'],
    ['up', 'Reset', 'Older characters can take every point back, once.'],
  ]],
  ['Weapons', [
    ['weapon', 'Blacksmith', 'It’s in the shop, and makes a weapon you own better for gold.'],
    ['../wooden_sword', 'Sharpen', 'Adds Strength every time. ★3 means it’s been done three times.'],
    ['up', 'Raise', 'Makes it as strong as weapons from a higher floor. It uses one of those up.'],
    ['special', 'Numbers', 'Sabre (12) is as strong as a weapon from floor 12.'],
  ]],
  ['Items', [
    ['../hp_potion', 'Potions', { mouse: 'Red ones heal and blue ones give MP. Use them from your bag.', touch: 'Red ones heal and blue ones give MP. They have their own buttons.', pad: 'Red ones heal and blue ones give MP. They have their own buttons.' }],
    ['../monster_shard', 'Monster shards', 'They’re only good for gold, so sell them.'],
    ['../skill_scrollC', 'Skill Scroll', 'Teaches you a skill. Sell it if you know that one already.'],
    ['../job_change_ticket', 'Job Change Ticket', 'Gives you a random job you don’t have, with its outfit and skill.'],
    ['../ascension_crystal', 'Ascension Shard', 'Takes you to floor 1 or any fifth floor you’ve been to. Every trip costs gold in the shop.'],
    ['../descension_crystal', 'Descension Crystal', 'Takes you down one floor. It’s free and never runs out.'],
  ]],
];
const SEEN = 'yourpath-howto-seen';

const card = document.createElement('div');
card.id = 'howto';
card.hidden = true;
card.innerHTML = '<div class="dark-background border-ui"><div id="howto-tabs"></div><div id="howto-rows"></div>'
  + '<div id="howto-foot"><button id="howto-back" class="menu-button">Back</button><button id="howto-close" class="menu-button">Close</button><button id="howto-next" class="menu-button main">Next</button></div></div>';
document.body.appendChild(card);
const part = id => document.getElementById(`howto-${id}`);
let page = 0;

function draw() {
  const { classList } = document.body;
  const using = classList.contains('pad') ? 'pad' : classList.contains('touch') ? 'touch' : 'mouse';
  const dropsKey = (document.querySelector('#h-drops kbd') || {}).textContent;
  part('tabs').innerHTML = PAGES.map(([name], i) => `<button id="howto-tab-${i}" data-page="${i}"${i === page ? ' class="on"' : ''}>${name}</button>`).join('');
  part('rows').innerHTML = PAGES[page][1].map(([picture, title, says]) => [picture, title, (says[using] || says).replace('{Y}', dropsKey)])
    .map(([picture, title, says]) => `<div><i><img src="assets/icons/${picture}.png" alt=""/></i><p><b>${title}</b>${says}</p></div>`).join('');
  part('back').disabled = page === 0;
  part('next').textContent = page === PAGES.length - 1 ? 'Play' : 'Next';
}

export const howtoOpen = () => !card.hidden;
export function openHowto() {
  page = 0;
  card.hidden = false;
  draw();
  document.dispatchEvent(new Event('hand-howto'));
}
export function closeHowto() {
  card.hidden = true;
}
export function turnHowto(by) {
  if (page + by >= PAGES.length) return closeHowto();
  page = Math.max(0, page + by);
  return draw();
}

card.addEventListener('click', (event) => {
  event.stopPropagation();
  const on = event.target.closest('button');
  if (event.target === card || (on && on.id === 'howto-close')) closeHowto();
  else if (on && on.id === 'howto-back') turnHowto(-1);
  else if (on && on.id === 'howto-next') turnHowto(1);
  else if (on) { page = Number(on.dataset.page); draw(); }
});
document.addEventListener('keydown', event => event.key === 'Escape' && closeHowto());

const button = document.createElement('span');
button.id = 'howto-button';
button.className = 'dark-background border-ui';
button.textContent = 'How to play';
button.addEventListener('click', openHowto);
document.querySelector('.looks').appendChild(button);

// somebody new gets it once, when they're in the game and have done nothing yet
let seen = false;
try { seen = localStorage.getItem(SEEN) === '1'; } catch (error) { /* every time, then */ }
function first() {
  const { player } = getCurrentState();
  if (seen) return;
  if (!player) { requestAnimationFrame(first); return; }
  seen = true;
  try { localStorage.setItem(SEEN, '1'); } catch (error) { /* as above */ }
  if (player.level === 1 && !player.exp) openHowto();
}
first();
