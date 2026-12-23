// Learn more about this file at:
// https://victorzhou.com/blog/build-an-io-game-part-1/#6-client-input-%EF%B8%8F
import { START, explain, healthAt, healthFor } from '../shared/stats';
import { keyInput, mouseMapInput, menuInput, skillInput } from './networking';
import { mouseToPixelCoords, updateHoveredTile, clearHoveredTile, getHoveredCoords } from './renderer';
import { getCurrentState } from './state';
import { WATCHING } from './watching';
import { wrap, itemName } from './console';
import { renderSmith, closeSmith } from './smith';
import { travelRow, renderTravel, closeTravel, travelClicks, renderTravelBar } from './travel';
import { rankToColorHtml, truncateToFiveCharacters, mapGroupToIcon, compareArraysOfObjects, compareObjects } from '../shared/util';

const Constants = require('../shared/constants');

// document elements for menu

// weapon/skill tab
var weaponTab = document.getElementById('skill-weapon');
var skillTab = document.getElementById('skill-skills');
var skillFoot = document.getElementById('skill-foot')
var skillBody = document.getElementById('skill-body');

// ui elements
var shopTab = document.getElementById('shop-buy');
var sellTab = document.getElementById('shop-sell');
var smithTab = document.getElementById('shop-smith');
var smithFoot = document.getElementById('smith-foot');

var inventoryButton = document.getElementById('pr-inventory');
var shopButton = document.getElementById('pr-shop');
var statsButton = document.getElementById('pr-stats');
var skillsButton = document.getElementById('pr-skills');
var jobsButton = document.getElementById('pr-jobs');
var outfitsButton = document.getElementById('pr-outfits');

var inventoryWindowEl = document.getElementById('inventory-window');
var shopWindowEl = document.getElementById('shop-window');
var statsWindowEl = document.getElementById('stats-window');
var skillsWindowEl = document.getElementById('skills-window');
var jobsWindowEl = document.getElementById('jobs-window');
var outfitsWindowEl = document.getElementById('outfits-window');

var inventoryFootType = document.getElementById('inventory-foot-type');
var inventoryFootRarity = document.getElementById('inventory-foot-rarity');
var inventoryFootName = document.getElementById('inventory-foot-name');
var sellFoot = document.getElementById('shop-foot');
var sellFootType = document.getElementById('shop-foot-type');
var sellFootRarity = document.getElementById('shop-foot-rarity');
var sellFootName = document.getElementById('shop-foot-name');
var statsFootType = document.getElementById('stats-foot-type');
var statsFootRarity = document.getElementById('stats-foot-rarity');
var statsFootName = document.getElementById('stats-foot-name');

var skillsFootRarity = document.getElementById('skills-foot-rarity');
var skillsFootName = document.getElementById('skills-foot-name');
var jobsFootName =  document.getElementById('jobs-foot-name');
var outfitsFootName = document.getElementById('outfits-foot-name');

var inventoryBody = document.getElementById('inventory-body');
var outfitsBody = document.getElementById('outfits-body');
var skillsBody = document.getElementById('skills-body');
var jobsBody = document.getElementById('jobs-body');
var shopBody = document.getElementById('shop-body');
var statsBody = document.getElementById('stats-body');

var currDisplay = 'none';
var buyOrSell = 'buy';
var weaponOrSkill = 'weapon';

// state caches
var inventoryCache = [];
var shopCache = [];
var shopInventoryCache = [];
var skillsCache = [];
var jobsCache = [];
var outfitsCache = [];
var fusedSkillCache = [];
var fusedNamesCache = ''; // the ones marked in the list of skills
var skillCdCache = null;
var statPointsCache = null;
var skillWaitCache = null;
var statShown = null; // the stat being explained
var deadCache = null;
var weaponCache = null;

function clearCaches(){
  inventoryCache = [];
  shopCache = [];
  shopInventoryCache = [];
  skillsCache = [];
  jobsCache = [];
  outfitsCache = [];
  fusedSkillCache = [];
  statPointsCache = null;
  deadCache = null;
  weaponCache = null;
}

function renderWeapon(skipCache){
  weaponTab.style.color = '#e5e5e5';
  skillTab.style.color = '#ffffff33';
  var player = getCurrentState().player;
  if(!player){
    return;
  }
  var weapon = player.weapon;
  if(!weapon){
    return;
  }
  if(!skipCache){
    if(compareObjects(weaponCache, weapon))
      return;
  }
  weaponCache = weapon;
  var html = '';
  html += '<div class="weapon-icon"><img src="assets/' + weapon.sprite + '"/></div><div class="newline"></div><div class="tr"><div class="td_weapon" >[Name: ' + wrap(weapon) + ']</div></div><div class="tr"><div class="td_weapon">Weapon Rank: '+ weapon.rank + '</div></div><div class="tr"><div class="td_weapon">Modifiers: ' + weapon.stats + '</div></div><div class="tr"><div class="td_weapon">Range: ' + weapon.range + (weapon.range <= 1 ? ', -' + Math.round(Constants.MELEE_GUARD * 100) + '% damage taken' : '') + '</div></div>';
  skillBody.innerHTML = html;
}

function renderSkill(skipCache){
  weaponTab.style.color = '#ffffff33';
  skillTab.style.color = '#e5e5e5';
  var player = getCurrentState().player;
  if(!player){
    return;
  }
  var fusedSkill = player.fusedSkill;
  if(!fusedSkill){
    return;
  }
  if(!skipCache){
    if(compareArraysOfObjects(fusedSkillCache, fusedSkill.list) && fusedSkill.currCd == skillCdCache && fusedSkill.cd == skillWaitCache)
      return;
  }
  fusedSkillCache = fusedSkill.list;
  skillCdCache = fusedSkill.currCd;
  skillWaitCache = fusedSkill.cd;
  var html = '';
  if(fusedSkillCache.length > 0)
    html += '<div class="skill-icon"><div id="skill-overlay-container"><div id="skill-overlay"></div></div><div class="skill-icon-img" id="skill-icon-img"></div></div>';
  skillBody.innerHTML = html;

  // making skill collage
  let cssStyles = '';
  for (let i = 1; i <= fusedSkill.list.length; i++) {
    cssStyles += `#section${i} { background-position: 0 ${-100 * (i - 1)}%; }`;
  }

  // Create the style element dynamically and set the CSS styles
  const styleElement = document.createElement('style');
  styleElement.innerHTML = `
    .skill-icon-img {
      width:80%;
      height:80%;
      margin-left: 10%;
      margin-top: 10%;
      filter: drop-shadow(0 0 5px 3px rgba(255,255,255,0.5));
      -webkit-filter: drop-shadow(0 0 5px rgba(255,255,255,0.5));
      display: grid;
      grid-template-rows: repeat(${fusedSkill.list.length}, 1fr);
      border-radius: 5px;
      overflow: hidden;
      z-index: 1;
    }
    .collage-section {
      width: 100%;
      height: 100%;
      background-size: 100% ${fusedSkill.list.length * 100}%;
    }
    ${cssStyles}
  `;

  // Remove the old styleElement (if it exists) to avoid cluttering the styles
  const existingStyleElement = document.getElementById('collage-styles');
  if (existingStyleElement) {
    document.head.removeChild(existingStyleElement);
  }

  // Set an id for the new style element
  styleElement.id = 'collage-styles';

  // Append the new style element to the head of the document
  document.head.appendChild(styleElement);

  // Generate the HTML for the collage sections
  const collageContainer = document.getElementById('skill-icon-img');
  for (let i = 0; i < fusedSkill.list.length; i++) {
    const collageSection = document.createElement('div');
    collageSection.classList.add('collage-section');
    collageSection.id = `section${i + 1}`;
    collageSection.style.backgroundImage = `url('assets/${fusedSkill.list[i].sprite}')`;
    collageContainer.appendChild(collageSection);
  }

  // update cd
  var overlay = document.getElementById('skill-overlay');
  if(overlay){
    var currCd = fusedSkill.currCd;
    var cooldownPercentage =  (1 - currCd / (fusedSkill.fromCd || 1)) * 100;

    // Scale the cooldown overlay to the calculated percentage
    overlay.style.transform = `scaleX(${1 - cooldownPercentage / 100})`;
  }
  // Check if the cooldown is complete
  // if (currCd <= 0) {
  //   // Reset the cooldown overlay when the cooldown is complete
  //   overlay.style.transform = 'scaleX(0)';
  // }

  if(fusedSkill.name)
    skillBody.innerHTML += '<div class="newline"></div> <div class="tr"><div class="td_weapon" >[Name: ' + wrap(fusedSkill) + ']</div></div><div class="tr"><div class="td_weapon">Fusion Skill Rank: '+ fusedSkill.rank + '</div></div><div class="tr"><div class="td_weapon">MP Cost: ' + fusedSkill.mpCost + '</div></div><div class="tr"><div class="td_weapon">Cooldown: ' + fusedSkill.cd +' Sec</div></div>';
}

function renderInventory(){
  var player = getCurrentState().player;
  if(!player)
    return;
  var inventory = player.inventory;
  if(!inventory)
    return;
  if(compareArraysOfObjects(inventoryCache, inventory))
    return;
  inventoryCache = inventory;
  var icon = '';
  var color = '';
  var html = '';
  
  for(var i = 0; i<inventory.length; i++){
      icon = '<img src="assets/' +  inventory[i].sprite + '"/>';
      color = rankToColorHtml(inventory[i].rank);
      html += '<div class="menu-item" id="inventory-item-'+ i + '"><div class="menu-item-icon">' + icon + '</div><div class="menu-item-info"><h4>' + color + itemName(inventory[i]) + ' - ​' + inventory[i].rank +'</span><br> <span>' + inventory[i].stats + '</span></h4></div><div class="menu-item-amount"><h4>x' + inventory[i].amount + '</h4></div>' + confirmButtons('inventory', i, [['yes', 'Use']]) + '</div>';
  }
  inventoryBody.innerHTML = html;
  addBodyListeners(inventory, 'inventory', 'use-inventory');
}

// which of the three the shop window is on
function shopTabs(on){
  [shopTab, sellTab, smithTab].forEach(tab => { tab.style.color = tab == on ? '#e5e5e5' : '#ffffff33'; });
  sellFoot.style.display = on == smithTab ? 'none' : '';
  smithFoot.style.display = on == smithTab ? '' : 'none';
  if(on != smithTab)
    closeSmith();
  closeTravel();
}

function renderShop(skipCache){
  hide(sellFoot);
  shopTabs(shopTab);

  var shop = getCurrentState().shop;
  if(!shop)
    return;
  if(!skipCache){
    if(compareArraysOfObjects(shopCache, shop))
      return;
  }
  shopCache = shop;
  var icon = '';
  var color = '';
  var html = '';
  
  for(var i = 0; i < shop.length; i++){
    icon = '<img src="assets/' +  shop[i].sprite + '"/>'; 
    color = rankToColorHtml(shop[i].rank);
    html += '<div class="menu-item" id="shop-item-'+ i + '"><div class="menu-item-icon">' + icon + '</div><div class="menu-item-info"><h4>' + color + itemName(shop[i]) + ' - ​' + shop[i].rank +'</span> <br> <span>' + shop[i].stats + '</span></h4></div><div class="menu-item-amount"><img src="assets/icons/gold.png"/><p>' + truncateToFiveCharacters(shop[i].cost) + '</p></div>' + confirmButtons('shop', i, [['yes', 'Buy', truncateToFiveCharacters(shop[i].cost)]]) + '</div>';
  }
  shopBody.innerHTML = travelRow + html;
  addBodyListeners(shop, 'shop', 'use-shop');
  document.getElementById('shop-travel').addEventListener('click', (event) => {event.stopPropagation(); buyOrSell = 'travel'; showTravel(true);});
}

// the floors the Ascension Shard goes to, in place of what's for sale
function showTravel(fresh){
  if(fresh){
    shopTabs(shopTab);
    sellFoot.style.display = 'none';
    smithFoot.style.display = '';
  }
  renderTravel(fresh);
}

function renderSell(skipCache){
  show(sellFoot);
  shopTabs(sellTab);
  var player = getCurrentState().player;
  if(!player)
    return;
  var inventory = player.inventory;
  if(!inventory)
    return;
  if(!skipCache){
    if(compareArraysOfObjects(shopInventoryCache, inventory))
      return;
  }
  shopInventoryCache = inventory;
  var icon = '';
  var color = '';
  var html = '';
            
  for(var i = 0; i<inventory.length; i++){
    icon = '<img src="assets/' +  inventory[i].sprite + '"/>';
    color = rankToColorHtml(inventory[i].rank);
    html += '<div class="menu-item" id="sell-item-'+ i + '"><div class="menu-item-icon">' + icon + '</div><div class="menu-item-info"><h4>' + color + itemName(inventory[i]) + ' - ​' + inventory[i].rank +'</span><br> <span>' + inventory[i].stats + '</span></h4></div><div class="menu-item-amount"><h4>x' + inventory[i].amount + '</h4></div>' + sellConfirm(inventory[i], i) + '</div>';
  }
  shopBody.innerHTML = html;
  addBodyListeners(inventory, 'sell', 'use-sell');
  inventory.forEach((item, i) => {
    var all = document.getElementById('sell-item-confirm-all-' + i);
    if(all)
      all.addEventListener('click', (event) => {event.stopPropagation(); hide(document.getElementById('sell-item-confirm-' + i)); menuInput({type: 'use-sell', index: i, all: item.name});});
  });
}
// one, or all there are of it, with what they come to
function sellConfirm(item, i){
  var gold = amount => '+' + truncateToFiveCharacters(item.sells * amount);
  if(item.amount < 2 || item.group == 'special')
    return confirmButtons('sell', i, [['yes', 'Sell', item.group == 'special' ? '' : gold(1)]]);
  return confirmButtons('sell', i, [['yes', 'Sell 1', gold(1)], ['all', 'Sell ' + item.amount, gold(item.amount)]]);
}
// what a row asks when it's clicked: a button for each thing to do, with any gold under it, and a No
function confirmButtons(type, i, choices){
  return '<div class="menu-item-confirm' + (choices.length > 1 ? ' wide' : '') + '" id="' + type + '-item-confirm-' + i + '">' + choices.concat([['no', 'No']]).map(([does, label, small]) =>
    '<button class="menu-button' + (does == 'no' ? '' : ' main') + '" id="' + type + '-item-confirm-' + does + '-' + i + '">' + label + (small ? '<small>' + small + '</small>' : '') + '</button>').join('') + '</div>';
}

function renderSkills(){
  var player = getCurrentState().player;
  if(!player)
    return;
  var skills = player.skills;
  if(!skills)
    return;
  var fused = ((player.fusedSkill || {}).list || []).map(s => s.name);
  if(compareArraysOfObjects(skillsCache, skills) && fusedNamesCache == fused.join())
    return;
  skillsCache = skills;
  fusedNamesCache = fused.join();
  var icon = '';
  var color = '';
  var html = '';
  
  for(var i = 0; i<skills.length; i++){
      icon = '<img src="assets/' +  skills[i].sprite + '" class="skills-img"/>';
      color = rankToColorHtml(skills[i].rank);
      let times = fused.filter(name => name == skills[i].name).length;
      html += '<div class="menu-item" id="skills-item-'+ i + '"><div class="menu-item-icon2">' + icon + '</div><div class="menu-item-info"><h4>' + color + skills[i].name + ' - ​' + skills[i].rank +'</span>' + (times ? ' <span class="is-fused">Fused' + (times > 1 ? ' x' + times : '') + '</span>' : '') + '<br> <span>' + skills[i].description + '</span></h4></div>' + confirmButtons('skills', i, !times ? [['yes', 'Fuse']] : times < player.fusedSkill.slots ? [['again', 'Fuse x' + (times + 1)], ['yes', 'Unfuse']] : [['yes', 'Unfuse']]) + '</div>';
  }
  skillsBody.innerHTML = html;
  skills.forEach((skill, i) => {
    addItemListeners('skills', i, {type: fused.includes(skill.name) ? 'unfuse-skills' : 'fuse-skills', index: i});
    const again = document.getElementById('skills-item-confirm-again-' + i);
    if(again)
      again.addEventListener('click', (event) => {event.stopPropagation(); hide(document.getElementById('skills-item-confirm-' + i)); menuInput({type: 'fuse-skills', index: i});});
  });
}

function renderJobs(){
  var player = getCurrentState().player;
  if(!player)
    return;
  var jobs = player.jobs;
  if(!jobs)
    return;
  if(compareArraysOfObjects(jobsCache, jobs))
    return;
  jobsCache = jobs;
  var icon = '';
  var html = '';
  
  for(var i = 0; i<jobs.length; i++){
      icon = '<img src="assets/icons/' +  jobs[i].sprite + '"/>';
      html += '<div class="menu-item" id="job-item-'+ i + '"><div class="menu-item-icon">' + icon + '</div><div class="menu-item-info"><h4>' + jobs[i].name + '<br> <span style="color: #ffffff33;">' + jobs[i].description + '</span></h4></div>' + confirmButtons('job', i, [['yes', 'Change']]) + '</div>';
  }
  jobsBody.innerHTML = html;
  addBodyListeners(jobs, 'job', 'use-job');
}

function renderOutfits(){
  var player = getCurrentState().player;
  if(!player)
    return;
  var outfits = player.outfits;
  if(!outfits)
    return;
  if(compareArraysOfObjects(outfitsCache, outfits))
    return;
  outfitsCache = outfits;
  var icon = '';
  var html = '';
  
  for(var i = 0; i<outfits.length; i++){
      icon = '<img src="assets/icons/' +  outfits[i].sprite + '"/>';

      html += '<div class="menu-item" id="outfit-item-'+ i + '"><div class="menu-item-icon">' + icon + '</div><div class="menu-item-info"><h4>' + outfits[i].name + '<br> <span style="color: #ffffff33;">' + outfits[i].description + '</span></h4></div>' + confirmButtons('outfit', i, [['yes', 'Wear']]) + '</div>';
  }
  outfitsBody.innerHTML = html;
  addBodyListeners(outfits, 'outfit', 'use-outfit');
}

// need to add stats cache
// function renderStats(){
//   var player = getCurrentState().player;
//   if(!player)
//     return;
//   var stats = player.stats;
//   if(!stats)
//     return;
//   var icon = '';
//   var color = '';
//   var html = '';       
//   for(var i = 0; i< stats.length; i++){
//       icon = mapGroupToIcon(stats[i].group);
//       color = rankToColorHtml(stats[i].rank);
//       html += '<div class="menu-item" id="stats-item-'+ i + '"><div class="menu-item-icon">' + icon + '</div><div class="menu-item-info"><h4>' + color + stats[i].name + ' - ​' + stats[i].rank +'</span> <br> <span>' + stats[i].count + '</span></h4></div></div>';
//   }
//   statsBody.innerHTML = html;
// }

// using stats window to render online players
function renderStats(){
  var playerList = getCurrentState().playerList;
  if(!playerList)
    return;
  // var stats = player.stats;
  // if(!stats)
  //   return;
  var icon = '';
  var html = '';       
  for(var i = 0; i< playerList.length; i++){
      icon = '<img src="assets/icons/' +  playerList[i].sprite + '"/>';
      html += '<div class="menu-item" id="stats-item-'+ i + '"><div class="menu-item-icon">' + icon + '</div><div class="menu-item-info"><h4>' + playerList[i].name + '</span> <br> <span style="color: #ffffff33;">' + playerList[i].job + ' - Lvl ​' + playerList[i].level + '</span></h4></div></div>';
  }
  statsBody.innerHTML = html;
}

// what a stat does and what the next point changes, while the mouse is on it or after a tap
function renderStatHelp(){
  var player = getCurrentState().player;
  var help = document.getElementById('stat-help');
  help.hidden = !(statShown && player && player.gear);
  if(help.hidden)
    return;
  var html = '<h4>' + statShown[0].toUpperCase() + statShown.slice(1) + '</h4>' + explain(statShown, player).map(l =>
    (l.does ? '<p>' + l.does + '</p>' : '') + '<p class="stat-next">' + l.say + ': ' + l.now + '</p>' + '<p class="stat-next">After ' + l.points + ' more point' + (l.points > 1 ? 's' : '') + ': ' + l.next + '</p>').join('');
  if(html != help.dataset.shown)
    help.innerHTML = help.dataset.shown = html;
}

// one reset for characters from before stats changed. The button's only there while it would give something back
function renderStatReset(){
  var player = getCurrentState().player;
  var points = player && player.canReset || 0;
  document.getElementById('stat-reset').hidden = !points;
  if(!points)
    document.getElementById('reset-ask').hidden = true;
  if(document.getElementById('reset-ask').hidden)
    return;
  var health = healthFor(player.level, START.vitality) + Math.floor(healthAt(player.level) * player.gear.vitality / 50);
  var says = 'You get all ' + points + ' points back to spend again. Your max HP goes from ' + player.hpMax.toLocaleString('en-US') + ' to ' + health.toLocaleString('en-US')
    + ' until you put points in Vitality, and you can only do this once.';
  if(document.getElementById('reset-says').textContent != says)
    document.getElementById('reset-says').textContent = says;
}

function renderStatPoints(){
  renderStatHelp();
  renderStatReset();
  var player = getCurrentState().player;
  if(!player)
    return;
  var statPoints = player.statPoints;
  if(statPoints == null)
    return;
  if(statPointsCache == statPoints)
    return;
  statPointsCache = statPoints;
  if(statPoints > 0){
    let statPointsEl = document.getElementById('stat-points');
    statPointsEl.innerHTML = '(Stat Points: ' + statPoints + ')';
    let elements = document.querySelectorAll('.player-stat-item');
    for (let element of elements) 
      show(element);
    show(statPointsEl);
  }
  else{
    let elements = document.querySelectorAll('.player-stat-item');
    for (let element of elements) 
      hide(element);
    hide(document.getElementById('stat-points'));
  }
}

function renderRespawn(){
  var player = getCurrentState().player;
  if(!player)
    return;
  var dead = player.dead;
  if(deadCache == dead)
    return;
  deadCache = dead;
  let dark = document.getElementById('game-over-overlay');
  let respawn = document.getElementById('respawn-menu');
  if(!dead){
    hide(dark);
    hide(respawn);
    dark.style.zIndex = -1;
    respawn.style.zIndex = -1;
    dead = false;
  }
  else{
    dark.style.zIndex = 5;
    show(dark);
    respawn.style.zIndex = 6;
    show(respawn);
  }
}

// For somebody looking on (watch.js), the menus are drawn as they are for whoever's playing, and open when theirs are
const MENUS = { inventory: displayInventoryMenu, shop: displayShopMenu, stats: displayStatsMenu, skills: displaySkillsMenu, jobs: displayJobsMenu, outfits: displayOutfitsMenu };
export function openMenu(name){
  if(currDisplay != name && MENUS[name])
    MENUS[name]();
}
export function turnSkillWindow(side){
  if(weaponOrSkill == side)
    return;
  weaponOrSkill = side;
  if(side == 'weapon')
    renderWeapon(true);
  else
    renderSkill(true);
}
// and the server's told which one's open, when that changes
let toldMenu = 'none';
function tellMenu(){
  if(WATCHING || toldMenu == currDisplay)
    return;
  toldMenu = currDisplay;
  menuInput({type: 'looking-at', menu: currDisplay});
}

export function renderMenu(){
  tellMenu();
  if(weaponOrSkill == 'weapon')
    renderWeapon();
  else
    renderSkill();
  renderStatPoints();
  renderRespawn();
  renderTravelBar();
  switch(currDisplay){
    case 'shop': 
      if(buyOrSell == 'buy')
        renderShop(false);
      else if(buyOrSell == 'smith')
        renderSmith(false);
      else if(buyOrSell == 'travel')
        showTravel(false);
      else
        renderSell(false);
      return;
    case 'inventory': renderInventory(); return;
    case 'jobs': renderJobs(); return;
    case 'outfits': renderOutfits(); return;
    case 'stats': renderStats(); return;
    case 'skills': renderSkills(); return;
  }
}


function displayInventoryMenu(){
  currDisplay = 'inventory';
  show(inventoryWindowEl);
  hide(shopWindowEl);
  hide(statsWindowEl);
  hide(skillsWindowEl);
  hide(jobsWindowEl);
  hide(outfitsWindowEl);
}

function displayShopMenu(){
  currDisplay = 'shop';
  show(shopWindowEl);
  hide(inventoryWindowEl);
  hide(statsWindowEl);
  hide(skillsWindowEl);
  hide(jobsWindowEl);
  hide(outfitsWindowEl);
}

function displayStatsMenu() {
  currDisplay = 'stats';
  show(statsWindowEl);
  hide(inventoryWindowEl);
  hide(shopWindowEl);
  hide(skillsWindowEl);
  hide(jobsWindowEl);
  hide(outfitsWindowEl);
}

function displaySkillsMenu() {
  currDisplay = 'skills';
  show(skillsWindowEl);
  hide(inventoryWindowEl);
  hide(shopWindowEl);
  hide(statsWindowEl);
  hide(jobsWindowEl);
  hide(outfitsWindowEl);
}

function displayJobsMenu() {
  currDisplay = 'jobs';
  show(jobsWindowEl);
  hide(inventoryWindowEl);
  hide(shopWindowEl);
  hide(statsWindowEl);
  hide(skillsWindowEl);
  hide(outfitsWindowEl);
}

function displayOutfitsMenu() {
  currDisplay = 'outfits';
  show(outfitsWindowEl);
  hide(inventoryWindowEl);
  hide(shopWindowEl);
  hide(statsWindowEl);
  hide(skillsWindowEl);
  hide(jobsWindowEl);
}

function sortInventoryType() {
  if(inventoryFootType.style.color == 'rgb(229, 229, 229)')
    inventoryFootType.style.color = '#ffffff33';
  else
    inventoryFootType.style.color = '#e5e5e5';
  inventoryFootRarity.style.color = '#ffffff33';
  inventoryFootName.style.color = '#ffffff33';
  menuInput({type:'sort-inventory-type'});
}

function sortInventoryName() {
  if(inventoryFootName.style.color == 'rgb(229, 229, 229)')
    inventoryFootName.style.color = '#ffffff33';
  else
    inventoryFootName.style.color = '#e5e5e5';
  inventoryFootType.style.color = '#ffffff33';
  inventoryFootRarity.style.color = '#ffffff33';
  menuInput({type:'sort-inventory-name'});
}

function sortInventoryRarity() {
  if(inventoryFootRarity.style.color == 'rgb(229, 229, 229)')
    inventoryFootRarity.style.color = '#ffffff33';
  else
    inventoryFootRarity.style.color = '#e5e5e5'
  inventoryFootType.style.color = '#ffffff33';
  inventoryFootName.style.color = '#ffffff33';
  menuInput({type:'sort-inventory-rarity'});
}

function sortSellType() {
  if(sellFootType.style.color == 'rgb(229, 229, 229)')
    sellFootType.style.color = '#ffffff33';
  else
    sellFootType.style.color = '#e5e5e5';
  sellFootRarity.style.color = '#ffffff33';
  sellFootName.style.color = '#ffffff33';
  menuInput({type:'sort-inventory-type'});
}

function sortSellRarity() {
  if(sellFootRarity.style.color == 'rgb(229, 229, 229)')
    sellFootRarity.style.color = '#ffffff33';
  else
    sellFootRarity.style.color = '#e5e5e5'
  sellFootType.style.color = '#ffffff33';
  sellFootName.style.color = '#ffffff33';
  menuInput({type:'sort-inventory-rarity'});
}

function sortSellName() {
  if(sellFootName.style.color == 'rgb(229, 229, 229)')
    sellFootName.style.color = '#ffffff33';
  else
    sellFootName.style.color = '#e5e5e5';
  sellFootType.style.color = '#ffffff33';
  sellFootRarity.style.color = '#ffffff33';
  menuInput({type:'sort-inventory-name'});
}

function sortJobsName(){
  if(jobsFootName.style.color == 'rgb(229, 229, 229)')
    jobsFootName.style.color = '#ffffff33';
  else
    jobsFootName.style.color = '#e5e5e5'
  menuInput({type:'sort-jobs-name'});
}

function sortOutfitsName(){
  if(outfitsFootName.style.color == 'rgb(229, 229, 229)')
    outfitsFootName.style.color = '#ffffff33';
  else
    outfitsFootName.style.color = '#e5e5e5'
  menuInput({type:'sort-outfits-name'});
}

function sortStatsType() {
  if(statsFootType.style.color == 'rgb(229, 229, 229)')
    statsFootType.style.color = '#ffffff33';
  else
    statsFootType.style.color = '#e5e5e5';
  statsFootRarity.style.color = '#ffffff33';
  statsFootName.style.color = '#ffffff33';
  menuInput({type:'sort-stats-type'});
}

function sortStatsRarity() {
  if(statsFootRarity.style.color == 'rgb(229, 229, 229)')
    statsFootRarity.style.color = '#ffffff33';
  else
    statsFootRarity.style.color = '#e5e5e5'
  statsFootType.style.color = '#ffffff33';
  statsFootName.style.color = '#ffffff33';
  menuInput({type:'sort-stats-rarity'});
}

function sortStatsName() {
  if(statsFootName.style.color == 'rgb(229, 229, 229)')
    statsFootName.style.color = '#ffffff33';
  else
    statsFootName.style.color = '#e5e5e5';
  statsFootType.style.color = '#ffffff33';
  statsFootRarity.style.color = '#ffffff33';
  menuInput({type:'sort-stats-name'});
}

function sortSkillsRarity() {
  if(skillsFootRarity.style.color == 'rgb(229, 229, 229)')
    skillsFootRarity.style.color = '#ffffff33';
  else
    skillsFootRarity.style.color = '#e5e5e5';
  skillsFootName.style.color = '#ffffff33';
  menuInput({type:'sort-skills-rarity'});
}

function sortSkillsName() {
  if(skillsFootName.style.color == 'rgb(229, 229, 229)')
    skillsFootName.style.color = '#ffffff33';
  else
    skillsFootName.style.color = '#e5e5e5';
  skillsFootRarity.style.color = '#ffffff33';
  menuInput({type:'sort-skills-name'});
}

export function hide(element){
  element.style.visibility = 'hidden';
  element.style.opacity = 0;
}

export function show(element){
  element.style.visibility = 'visible';
  element.style.opacity = 1;
}

function toggleShow(element){
  if(element.style.opacity == 1)
    hide(element);
  else
    show(element);
}

function addBodyListeners(arr, type, message){
  for(let i = 0; i<arr.length; i++)
    addItemListeners(type, i, {type: message, index: i});
}
// a click on a row asks if they're sure, and yes sends the message
function addItemListeners(type, id, message){
  const confirm = document.getElementById(type + '-item-confirm-' + id);
  document.getElementById(type + '-item-' + id).addEventListener('click', (event) => {event.stopPropagation(); toggleShow(confirm); });
  document.getElementById(type + '-item-confirm-yes-' + id).addEventListener('click', (event) => {event.stopPropagation(); hide(confirm); menuInput(message);});
  document.getElementById(type + '-item-confirm-no-' + id).addEventListener('click', (event) => {event.stopPropagation(); hide(confirm);});
}

const logTimers = {};
export function log(obj){
  clearTimeout(logTimers[obj.type]); // the last message's, which would put this one away early
  document.getElementById(obj.type + '-console-h4').innerHTML = obj.message;
  show(document.getElementById(obj.type + '-console'));
  logTimers[obj.type] = setTimeout(() => {
    hide(document.getElementById(obj.type + '-console'));
  }, obj.time || 3000);
}

function getActionFromKeyCode(keyCode) {
  if (keyCode in Constants.KEYCODE_BINDINGS) {
      return Constants.KEYCODE_BINDINGS[keyCode];
  }
  return false;
}

// The directions being held, last pressed at the end, which is the one that counts. Repeated from here and not by the
// keyboard, which stops repeating a key once another is pressed
const HELD_MS = 33;
var held = [];
var heldTimer = null;

function hold(direction) {
  if (held.includes(direction))
    return;
  held.push(direction);
  keyInput({ move: direction });
  if (!heldTimer)
    heldTimer = setInterval(() => keyInput(held[held.length - 1]), HELD_MS);
}

function letGo(direction) {
  held = held.filter(d => d !== direction);
  if (!held.length) {
    clearInterval(heldTimer);
    heldTimer = null;
  }
}

function letGoOfAll() {
  held.slice().forEach(letGo);
}

function onKeyUp(event) {
  letGo(getActionFromKeyCode(event.keyCode));
  // a Mac never says a key was let go of while Command was down
  if (event.key === 'Meta')
    letGoOfAll();
}

function onKeyboardInput(event) {
  // ignore if modifer keys pressed
  if(event.ctrlKey || event.shiftKey || event.altKey || event.metaKey){
      return true;
  }
  var keyCode = event.keyCode;
  var action = getActionFromKeyCode(keyCode);
  // if no action bound to this keycode resolve the keydown event normally
  if (action === false) {
      return true;
  }
  if (action == 'skill'){
    skillInput(getHoveredCoords());
  }
  else
    hold(action);

  // cancel default browser keypress behavior
  event.preventDefault();
  return false;
}

function onMouseMapInput(event) {
  var coords = mouseToPixelCoords(event.clientX, event.clientY);
  mouseMapInput(coords);
}

function startMenuListeners(){
  inventoryButton.addEventListener('click', displayInventoryMenu);
  shopButton.addEventListener('click', displayShopMenu);
  statsButton.addEventListener('click', displayStatsMenu);
  skillsButton.addEventListener('click', displaySkillsMenu);
  jobsButton.addEventListener('click', displayJobsMenu);
  outfitsButton.addEventListener('click', displayOutfitsMenu);

  inventoryFootType.addEventListener('click', (event) => {event.stopPropagation(); sortInventoryType();});
  inventoryFootRarity.addEventListener('click', (event) => {event.stopPropagation(); sortInventoryRarity();});
  inventoryFootName.addEventListener('click', (event) => {event.stopPropagation(); sortInventoryName();});

  sellFootType.addEventListener('click', (event) => {event.stopPropagation(); sortSellType();});
  sellFootRarity.addEventListener('click', (event) => {event.stopPropagation(); sortSellRarity();});
  sellFootName.addEventListener('click', (event) => {event.stopPropagation(); sortSellName();});

  statsFootType.addEventListener('click', sortStatsType);
  statsFootRarity.addEventListener('click', sortStatsRarity);
  statsFootName.addEventListener('click', sortStatsName);
  skillsFootRarity.addEventListener('click', (event) => {event.stopPropagation(); sortSkillsRarity();});
  skillsFootName.addEventListener('click', (event) => {event.stopPropagation(); sortSkillsName();});
  jobsFootName.addEventListener('click', sortJobsName);
  outfitsFootName.addEventListener('click', sortOutfitsName);
  // document.getElementById('skill-foot-next').addEventListener('click', () => {this.nextSkill()});
  // document.getElementById('skill-foot-back').addEventListener('click', () => {this.prevSkill()});

  document.getElementById('shop-buy').addEventListener('click', () => {buyOrSell = 'buy'; renderShop(true);});
  document.getElementById('shop-sell').addEventListener('click', () => {buyOrSell = 'sell'; renderSell(true);});
  travelClicks(() => {buyOrSell = 'buy'; renderShop(true);});
  smithTab.addEventListener('click', () => {buyOrSell = 'smith'; shopTabs(smithTab); renderSmith(true);});

  document.getElementById('skill-weapon').addEventListener('click', () => {weaponOrSkill = 'weapon'; renderWeapon(true);});
  document.getElementById('skill-skills').addEventListener('click', () => {weaponOrSkill = 'skill'; renderSkill(true);});

  
  document.addEventListener('click', () => {
    var elements = document.getElementsByClassName("menu-item-confirm");
    for (var i = 0; i < elements.length; i++) {
      hide(elements[i]);
    }
    });
  ['strength', 'vitality', 'agility', 'intelligence', 'luck'].forEach(stat => {
    ['stat-', 'up-'].forEach(part => {
      const el = document.getElementById(part + stat);
      el.addEventListener('pointerenter', (event) => { if(event.pointerType == 'mouse') { statShown = stat; renderStatHelp(); } });
      el.addEventListener('pointerleave', (event) => { if(event.pointerType == 'mouse') { statShown = null; renderStatHelp(); } });
      el.addEventListener('click', () => { statShown = stat; renderStatHelp(); });
    });
  });
  // on a phone a tap opens it, and a tap anywhere else closes it
  document.addEventListener('pointerdown', (event) => {
    if(!/^(stat|up)-(strength|vitality|agility|intelligence|luck)$/.test(event.target.id)) { statShown = null; renderStatHelp(); }
  });
  const resetAsk = document.getElementById('reset-ask');
  document.getElementById('stat-reset').addEventListener('click', () => { resetAsk.hidden = !resetAsk.hidden; renderStatReset(); });
  document.getElementById('reset-no').addEventListener('click', () => { resetAsk.hidden = true; });
  document.getElementById('reset-yes').addEventListener('click', () => { resetAsk.hidden = true; menuInput({type: 'reset-stats'}); });
  document.getElementById('up-strength').addEventListener('click', () => { menuInput({type: 'up-stat', stat: 'strength'}); });
  document.getElementById('up-vitality').addEventListener('click', () => { menuInput({type: 'up-stat', stat: 'vitality'}); });
  document.getElementById('up-agility').addEventListener('click', () => { menuInput({type: 'up-stat', stat: 'agility'}); });
  document.getElementById('up-intelligence').addEventListener('click', () => { menuInput({type: 'up-stat', stat: 'intelligence'}); });
  document.getElementById('up-luck').addEventListener('click', () => { menuInput({type: 'up-stat', stat: 'luck'}); });
  
  document.getElementById('respawn-button').addEventListener('click', () => { menuInput({type: 'respawn'}); clearCaches();});
}

export function startCapturingInput() {
  document.addEventListener('keydown', onKeyboardInput);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGoOfAll);
  var mapEl = document.getElementById('map');
  mapEl.addEventListener('click', onMouseMapInput);
  mapEl.addEventListener('mousemove', updateHoveredTile);
  mapEl.addEventListener('mouseenter', updateHoveredTile);
  mapEl.addEventListener('mouseleave', clearHoveredTile);
  startMenuListeners();
}

export function stopCapturingInput() {
  document.removeEventListener('keydown', onKeyboardInput);
  document.removeEventListener('keyup', onKeyUp);
  window.removeEventListener('blur', letGoOfAll);
  letGoOfAll();
  var mapEl = document.getElementById('map');
  mapEl.removeEventListener('click', onMouseMapInput);
  mapEl.removeEventListener('mousemove', updateHoveredTile);
  mapEl.removeEventListener('mouseenter', updateHoveredTile);
  mapEl.removeEventListener('mouseleave', clearHoveredTile);
}
