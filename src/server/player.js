const crypto = require('crypto');
const Constants = require('../shared/constants');
const { getOffsetCoordsFromDirection, COLORS, mapAbbrToStat, randomColor, serializeArray, exportArr } = require('../shared/util');
const { Item } = require('./item');
const Outfit = require('./outfit');
const Job = require('./job');
const Skill = require('./skill');
const FusedSkill = require('./fused-skill');
const { slotsAt } = FusedSkill;
const { Stat, STAT_TYPES } = require('./stat');
const { goldAt, LAST_MADE } = require('./depths');
const { rollLoot } = require('./loot');
const { CAST_TICKS } = require('./travel');
const gate = require('./gate');
const { START, walkTicks, attackTicks, healthAt, healthFor, mpFor, skillTicks, lucky } = require('../shared/stats');

class Player{
  constructor(game, socketId, name, job, x, y, discordId) {
    this.game = game;
    this.socketId = socketId;
    this.discordId = discordId;
    this.type = 'player';
    this.sprite = '';
    this.inventory = [[new Item(this.game, 'descension_crystal'), 1], [new Item(this.game, 'tiny_hp_potion'), 5],[new Item(this.game, 'tiny_mp_potion'), 5]];
    this.skills = [];
    // does not include current job
    this.jobs = [];
    this.outfits = [new Outfit('casual_hoodie'), new Outfit('casual_blouse')];
    this.stats = this.initializeStats();
    // this character's own id, for good: it stays the same when they're linked to another account (PokeLabyrinth's quests)
    this.uid = crypto.randomBytes(16).toString('hex');

    // other players' pages put it in their HTML
    this.name = String(name).replace(/[<>]/g, '').slice(0, 30);
    this.job = new Job(job);
    this.outfit = new Outfit(this.job.outfit);
    this.title = 'none';

    this.level = 1;
    this.gold = 0;
    this.bossBeaten = 0; // the deepest floor whose boss they've beaten, which opens its stairs (gate.js)
    this.brought = 0; // how much of it came from PokeLabyrinth, so it can't go back there (exchange.js)

    this.floor = 1;
    this.x = x;
    this.y = y;

    this.hp = Constants.PLAYER_MAX_HP;
    this.hpMax = this.hpOwn = Constants.PLAYER_MAX_HP;
    this.mp = Constants.PLAYER_MAX_MP;
    this.mpMax = Constants.PLAYER_MAX_MP;

    // this.hp = 200;
    // this.hpMax = 200;

    this.exp = 0;
    this.expForNext = 10;

    Object.assign(this, START);

    this.statPoints = 0;
    this.statReset = 0; // stat resets they can still use. Only characters from before stats changed have one (loadSavedData)

    this.pendingAction = false;
    this.bleeds = true;

    // this.maxMoveCd = 10;
    // this.currMoveCd = 10;
    // this.maxActionCd = 10;
    // this.currActionCd = 10;
    this.mpRegenCd = 60;
    this.maxMpRegenCd = 60;

    this.applyAgility();

    this.weapon = new Item(this.game, 'fists');
    this.fusedSkill = new FusedSkill(this);
    this.skillSlots = slotsAt(1);
    this.applyWeaponStats(this.weapon);

    // battle mechanics
    this.dodges = 0;
    this.hurryCd = 0; // ticks of Haste left
    this.cashIn = 0; // and of Cash Flow
    this.damageReduction = 0;
    this.enoughOfBoth();

  }
  getClass(){
    return 'player';
  }

  canMoveTo(x, y){
    return this.game.playerCanMoveTo(this, this.floor, x, y);
  }
  moveTo(x, y) {
    return this.game.entityMoveTo(this, this.floor, x, y);
  }
  // keep: a key that was just pressed. If it's too soon for another step, it's the next one
  queueMove(action, keep){
    if(keep)
      this.nextMove = action;
    if(this.currMoveCd <= 0){
      action = this.nextMove || action;
      this.nextMove = null;
      this.currMoveCd += this.maxMoveCd;
      return this.move(action);
    }
  }
  takeNextMove(){
    if(this.dead)
      this.nextMove = null;
    if(this.nextMove)
      this.queueMove(this.nextMove);
  }
  queueAttack(target){
    if(this.currActionCd <= 0){
      this.currActionCd += this.maxActionCd;
      return this.attack(target);
    }
  }

  queueSkill(coords){
    if(this.fusedSkill.currCd <= 0 && this.mp >= this.fusedSkill.mpCost){
      this.mp -= this.fusedSkill.mpCost;
      this.fusedSkill.fromCd = this.fusedSkill.currCd = skillTicks(this.fusedSkill.maxCd, this.intelligence);
      if(this.fusedSkill.list.length > 0)
        this.countStat('skills_used');
      return this.fusedSkill.cast(coords);
    }
  }

  queueOpen(target){
    if(this.currActionCd <= 0){
      this.currActionCd += this.maxActionCd;
      return this.open(target);
    }
  }
  // what a hit of this strength does to them. A weapon that only reaches the next tile makes them harder to hurt, since whoever
  // holds one has to stand where the monsters are
  hurtBy(strength){
    return Math.floor(strength * (1 - this.damageReduction) * (this.weapon.range <= 1 ? 1 - Constants.MELEE_GUARD : 1));
  }
  takeDamage(amount) {
    // somebody brand new is still reading How to play, and nothing hurts them until they do something
    if(this.reading)
      return;
    this.hp -= amount;
    if(this.travel)
      this.travel.hit = true; // travel.js
    if(this.hp <= 0) {
        this.color = COLORS.hp_red;
        this.dead = true;
        this.sprite = 'tombstone.png';
        this.game.earned.add(this, 'deaths');
    }
  }
  // the counters in stat.js, saved with the character
  countStat(key, amount = 1){
    var stat = this.stats.find(s => s.key == key);
    if(stat)
      stat.count += amount;
  }
  reachFloor(floor){
    var stat = this.stats.find(s => s.key == 'highest_floor');
    if(stat && floor > stat.count)
      stat.count = floor;
    return this.openSlots(floor);
  }
  // how many skills can be fused together goes by the deepest floor they've been to. True if that's just gone up
  openSlots(floor){
    const slots = slotsAt(floor), more = slots > this.skillSlots;
    if(more)
      this.skillSlots = slots;
    return more;
  }
  earnGold(amount){
    this.gold += amount;
    this.countStat('gold_earned', amount);
  }
  // gold brought from PokeLabyrinth goes first (exchange.js)
  spendGold(amount){
    this.gold -= amount;
    this.brought = Math.max(0, this.brought - amount);
  }
  // Cash Flow pays on the next monster they beat, if it's soon enough
  cashFlow(){
    if(!(this.cashIn > 0))
      return;
    this.cashIn = 0;
    this.earnGold(this.killGold());
  }
  // about what a kill on this floor is worth
  killGold(){
    return this.floor <= LAST_MADE ? 6 : Math.round(goldAt(this.floor));
  }
  // one monster is never worth more than a twentieth of a level, or a boss a quarter, so a deep floor can't skip somebody ahead
  gainExp(expGain, boss){
    this.exp += Math.min(expGain, Math.max(5, Math.floor(this.expForNext / (boss ? 4 : 20))));
    // level up, as many times as it's enough for. What's left counts towards the next one
    while(this.exp >= this.expForNext){
        this.exp -= this.expForNext;
        this.levelUp();
    }
  }
  // Nobody has less max health or MP than their level and their own points come to (shared/stats.js), and nobody has less MP
  // than their job's own skill costs. Somebody from before that who has more keeps what's over, and still gains with every level
  enoughOfBoth(){
    var own = Constants.SKILL_TYPES[this.job.skill];
    this.grow(Math.max(0, healthFor(this.level, this.own('vitality')) - this.hpOwn),
      Math.max(0, Math.max(mpFor(this.level, this.own('intelligence')), own && own.mpCost || 0) - this.mpMax));
  }
  // what they have goes up with the most they can have
  grow(hp, mp){
    this.hpOwn += hp;
    this.mpMax += mp;
    this.hp += hp;
    this.mp += mp;
    this.wearHealth();
  }
  // Vitality on a weapon is health for as long as it's in hand, so it's never saved with their own
  wearHealth(){
    this.hpMax = this.hpOwn + Math.floor(healthAt(this.level) * this.fromWeapon('vitality') / 50);
    this.hp = Math.min(this.hp, this.hpMax);
    this.mp = Math.min(this.mp, this.mpMax);
  }
  // run a change to their level or their own points, and give them the health and MP that comes with it
  growing(change){
    var had = [healthFor(this.level, this.own('vitality')), mpFor(this.level, this.own('intelligence'))];
    change();
    this.grow(healthFor(this.level, this.own('vitality')) - had[0], mpFor(this.level, this.own('intelligence')) - had[1]);
    this.enoughOfBoth();
    this.applyAgility();
  }
  // every point they've put into their stats, which a reset gives back
  pointsSpent(){
    return Object.keys(START).reduce((sum, stat) => sum + Math.max(0, this.own(stat) - START[stat]), 0);
  }
  // All of it back to spend again, once. Their health and MP are then what the rules give, so what they had over that goes
  resetStats(){
    var points = this.pointsSpent();
    if(this.dead || !(this.statReset > 0) || !points)
      return 0;
    this.statReset--;
    Object.keys(START).forEach(stat => { this[stat] -= Math.max(0, this.own(stat) - START[stat]); });
    this.statPoints += points;
    this.hpOwn = healthFor(this.level, this.own('vitality'));
    this.mpMax = mpFor(this.level, this.own('intelligence'));
    this.wearHealth();
    this.enoughOfBoth();
    this.applyAgility();
    return points;
  }
  levelUp(){
    this.growing(() => {
      this.level++;
      this.strength += this.job.strengthGrowth;
      this.intelligence += this.job.intelligenceGrowth;
      this.vitality += this.job.vitalityGrowth;
      this.agility += this.job.agilityGrowth;
      this.luck += this.job.luckGrowth;
    });
    this.expForNext = this.exptoNextLevel(this.level);
    this.statPoints++;
  }
  heal(amount){
    this.countStat('hp_healed', Math.max(0, Math.min(amount, this.hpMax - this.hp)));
    this.hp += amount;
    if(this.hp > this.hpMax){
        this.hp = this.hpMax;
    }
  }
  restoreMp(amount){
    this.countStat('mp_restored', Math.max(0, Math.min(amount, this.mpMax - this.mp)));
    this.mp += amount;
    if(this.mp > this.mpMax){
        this.mp = this.mpMax;
    }
  }

  exptoNextLevel(level){
    return 10*Math.floor(level*1.055**(level-1));
  }
  // a stat without what the weapon in hand adds to it
  own(stat){
    return this[stat] - this.fromWeapon(stat);
  }
  fromWeapon(stat){
    return [1, 2, 3].reduce((sum, i) => {
      var name = this.weapon['stat' + i];
      return name && mapAbbrToStat(name) == stat ? sum + this.weapon['stat' + i + 'Modifier'] : sum;
    }, 0);
  }
  // How hard they hit. Each point of their own Strength makes the weapon's count one percent more, so it still matters
  // when a weapon gives thousands
  hitStrength(){
    return this.strength + this.fromWeapon('strength') * this.own('strength') / 100;
  }
  // Haste: quicker for this many ticks. It's not part of their agility, so it can't end up in a save
  hurry(ticks){
    this.hurryCd = ticks;
    this.applyPace();
  }
  applyAgility(){
    this.applyPace();
    this.currMoveCd = this.maxMoveCd;
    this.currActionCd = this.maxActionCd;
  }
  // ticks between steps, and between attacks. Not whole ones, so what's over counts towards the next (queueMove, queueAttack)
  applyPace(){
    var quick = cd => this.hurryCd > 0 ? Math.max(Math.min(4, cd), cd - 3) : cd;
    this.maxMoveCd = quick(walkTicks(this.agility));
    this.maxActionCd = quick(attackTicks(this.agility));
  }
  update() {
    // movecd 
    if(this.currMoveCd > 0)
      this.currMoveCd--;
    // actioncd
    if(this.currActionCd > 0)
      this.currActionCd--;
    if(this.hurryCd > 0 && --this.hurryCd == 0)
      this.applyPace();
    if(this.cashIn > 0)
      this.cashIn--;
    // skillcd
    if(this.fusedSkill.currCd > 0)
      this.fusedSkill.currCd--;
    // mp regen
    if(this.mpRegenCd > 0)
      this.mpRegenCd--;
    else{
      this.restoreMp(Math.floor(this.mpMax * 0.1));
      this.mpRegenCd = this.maxMpRegenCd;
    }
    return;
  }
  move(direction){
    var offset = getOffsetCoordsFromDirection(direction),
        x = this.x + offset.x,
        y = this.y + offset.y;

    if(this.canMoveTo(x, y)){
        this.moveTo(x, y);
        this.countStat('tiles_traveled');
        return true;

    }
    else {
      if(this.movePush(x, y)){
          return true;
      }
      if(this.moveAttack(x, y)){
          return true;
      }
      if(this.moveOpen(x, y)){
          return true;
      }
    }
    return false;
  }

  attack(target){
    if(target.dead)
      return false;
    var finalDamage = Math.floor(this.hitStrength() * (1 - target.damageReduction)) * (Math.random() < lucky(this.luck) ? 2 : 1);
    // if(this.game.player.attemptCrit())
    //     finalDamage = Math.floor(2.5 * source.strength);
    // else
    //     finalDamage = this.strength;
    // for(var s = 0; s < this.game.player.skills.length; s++){
    //     this.game.player.skills[s].performOnHit();
    //     this.game.player.renderHtml();
    // }
    var smash = {
      cd: Constants.DEFAULT_CD/2,
      source: this,
      target: target,
      type: 'attack',
      targetX: target.x,
      targetY: target.y,
      sourceX: this.x,
      sourceY: this.y
    };

    var damage = {
      cd: Constants.DEFAULT_CD/2,
      val: finalDamage,
      offsetX: Constants.TILE_SIZE * (Math.random() * 0.6 - 0.3),
      offsetY: Constants.TILE_SIZE * (Math.random() * 0.6 - 0.3),
      color: randomColor('red'), 
    };

    this.game.floors[this.floor].smashLayer.set(this.x, this.y, smash);
    this.game.floors[this.floor].damageLayer.set(target.x, target.y, damage);

    gate.hit(target, this);
    target.takeDamage(finalDamage);
    var class_ = target.getClass();
    if(class_ == 'entity')
      this.fusedSkill.performOnHits(target, false);
    if(target.dead){
      if(class_ == 'entity'){
        var loot = rollLoot(target.loot, this.luck);
        if (loot != 'nothing' && !this.game.floors[this.floor].itemManager.getFirst(target.x, target.y)){
            loot = new Item(this.game, loot);
            this.game.earned.dropped(this, loot);
            this.game.floors[this.floor].itemManager.add(target.floor, target.x, target.y, loot);
        }
        this.game.floors[this.floor].entityManager.remove(target);
        this.gainExp(target.exp, target.boss);
        this.cashFlow();
        if(target.boss)
          this.game.floors[this.floor].bossBeaten(target);
        else
          this.game.floors[this.floor].spawnEnemy();
        this.countStat('enemies_killed');
        this.game.earned.add(this, 'kills');
      }
      else if (class_ == 'furniture'){
        this.game.floors[this.floor].furnitureManager.remove(target);
        this.game.floors[this.floor].spawnFurniture();
        this.countStat('objects_destroyed');
      }
    }
    if(target.bleeds){
      var splatter = 0.1;
      if(target.dead){
          splatter *= 1.5;
      }
      this.game.splatter(target.floor, target.x, target.y, splatter);
    }
    return true;
  }

  skillAttack(target, damage){
    if(target.dead)
      return false;
    var finalDamage = Math.floor(damage * (1 - target.damageReduction)) * (Math.random() < lucky(this.luck) ? 2 : 1);
    // if(this.game.player.attemptCrit())
    //     finalDamage = Math.floor(2.5 * source.strength);
    // else
    //     finalDamage = this.strength;
    // for(var s = 0; s < this.game.player.skills.length; s++){
    //     this.game.player.skills[s].performOnHit();
    //     this.game.player.renderHtml();
    // }
    var smash = {
      cd: Constants.DEFAULT_CD/2,
      source: this,
      target: target,
      type: 'attack',
      targetX: target.x,
      targetY: target.y,
      sourceX: this.x,
      sourceY: this.y
    };

    var damage = {
      cd: Constants.DEFAULT_CD/2,
      val: finalDamage,
      offsetX: Constants.TILE_SIZE * (Math.random() * 0.6 - 0.3),
      offsetY: Constants.TILE_SIZE * (Math.random() * 0.6 - 0.3),
      color: randomColor('blue'), 
    };

    this.game.floors[this.floor].smashLayer.set(this.x, this.y, smash);
    this.game.floors[this.floor].damageLayer.set(target.x, target.y, damage);

    gate.hit(target, this);
    target.takeDamage(finalDamage);
    var class_ = target.getClass();
    if(class_ == 'entity')
      this.fusedSkill.performOnHits(target, true);
    if(target.dead){
      if(class_ == 'entity'){
        var loot = rollLoot(target.loot, this.luck);
        if (loot != 'nothing' && !this.game.floors[this.floor].itemManager.getFirst(target.x, target.y)){
            loot = new Item(this.game, loot);
            this.game.earned.dropped(this, loot);
            this.game.floors[this.floor].itemManager.add(target.floor, target.x, target.y, loot);
        }
        this.game.floors[this.floor].entityManager.remove(target);
        this.gainExp(target.exp, target.boss);
        this.cashFlow();
        if(target.boss)
          this.game.floors[this.floor].bossBeaten(target);
        else
          this.game.floors[this.floor].spawnEnemy();
        this.countStat('enemies_killed');
        this.game.earned.add(this, 'kills');
      }
    }
    if(target.bleeds){
      var splatter = 0.1;
      if(target.dead){
          splatter *= 1.5;
      }
      this.game.splatter(target.floor, target.x, target.y, splatter);
    }
    return true;
  }

  open(target){
    if(target.type == 'door'){
      target.passable = true;
      target.blocksLos = false;
      target.sprite = 'door_open.png';
      return true;
  }
  else if(target.type == 'crate'){
      this.countStat('crates_opened');
      this.game.floors[this.floor].furnitureManager.remove(target);
      // need to change for diff floors
      var loot = new Item(this.game, this.game.generateCrateLoot(this.game.floors[this.floor].crateLoot));
      this.game.earned.dropped(this, loot);
      this.game.floors[this.floor].itemManager.add(target.floor, target.x, target.y, loot);
      return true;
  }
  }

  movePush(x, y){
    // var _this = this;
    // var furniture = this.game.furnitureManager.getFirst(x, y, function(furniture){
    //     return _this.canPerformAction('push', furniture);
    // });

    // if(!furniture){
    //     return false;
    // }
    // return this.performAction('push', furniture);
  }

  moveAttack(x, y){
    var entity = this.game.floors[this.floor].entityManager.getFirst(x, y);
    if(!entity){
        return false;
    }
    return this.attack(entity);
  }

  moveOpen(x, y){
    var furniture = this.game.floors[this.floor].furnitureManager.getFirst(x, y);
    if(!furniture){
        return false;
    }
    if(furniture.openable)
      return this.open(furniture);
    return false;
  }

  pixelToTileCoords(x, y){
    return {
        x: Math.floor(x / Constants.TILE_SIZE) + (this.x - Math.floor(Constants.RENDER_SIZE * 0.5)),
        y: Math.floor(y / Constants.TILE_SIZE) + (this.y - Math.floor(Constants.RENDER_SIZE * 0.5))
    };
  }
  hoverToTileCoords(x, y){
    return {
        x: x + (this.x - Math.floor(Constants.RENDER_SIZE * 0.5)),
        y: y + (this.y - Math.floor(Constants.RENDER_SIZE * 0.5))
    };
  }

  applyWeaponStats(weapon){
    if(weapon.stat1)
        this[mapAbbrToStat(weapon.stat1)] = Math.max(0, this[mapAbbrToStat(weapon.stat1)] + weapon.stat1Modifier);
    if(weapon.stat2)
        this[mapAbbrToStat(weapon.stat2)] = Math.max(0, this[mapAbbrToStat(weapon.stat2)] + weapon.stat2Modifier);
    if(weapon.stat3)
        this[mapAbbrToStat(weapon.stat3)] = Math.max(0, this[mapAbbrToStat(weapon.stat3)] + weapon.stat3Modifier);
  }

  removeWeaponStats(weapon){
    if(weapon.stat1)
        this[mapAbbrToStat(weapon.stat1)] = Math.max(0, this[mapAbbrToStat(weapon.stat1)] - weapon.stat1Modifier);
    if(weapon.stat2)
        this[mapAbbrToStat(weapon.stat2)] = Math.max(0, this[mapAbbrToStat(weapon.stat2)] - weapon.stat2Modifier);
    if(weapon.stat3)
        this[mapAbbrToStat(weapon.stat3)] = Math.max(0, this[mapAbbrToStat(weapon.stat3)] - weapon.stat3Modifier);
  }

  initializeStats(){
    var list = [];
    for (const [key, value] of Object.entries(STAT_TYPES)) {
        var temp = new Stat(this.game, key);
        list.push(temp);
    }
    return list;
  }

  fullHeal(){
    this.hp = this.hpMax;
    this.mp = this.mpMax;
  }

  // serializeArray(arr) {
  //   var res = [];
  //   for(var i = 0; i<arr.length; i++){
  //     res.push(arr[i].serializeForMenuUpdate());
  //   }
  //   return res;
  // }

  loadInventoryFromSave(inventoryString){
    this.inventory = [];
    var obj = JSON.parse(inventoryString);
    for (const [key, value] of Object.entries(obj)) {
      this.inventory.push([new Item(this.game, key), value]);
    }
  }
  loadStatsFromSave(statsString){
    this.stats = [];
    var obj = JSON.parse(statsString);
    for (const [key, value] of Object.entries(obj)) {
      var temp = new Stat(this.game, key);
      if(value.count)
        temp.count = value.count;
      this.stats.push(temp);
    }
    // counters added since this was saved
    for (const key of Object.keys(STAT_TYPES)) {
      if(!this.stats.some(s => s.key == key))
        this.stats.push(new Stat(this.game, key));
    }
  }

  loadArrFromSave(ObjectConstructor, arrayString, selfRef){
    var res = [];
    var arr = JSON.parse(arrayString);
    for(var s = 0; s < arr.length; s++){
      if(selfRef)
        res.push(new ObjectConstructor(this.game, arr[s]));
      else
        res.push(new ObjectConstructor(arr[s]));
    }
    return res;
  }

  exportInventory(){
    var res = {};
    for(var s = 0; s < this.inventory.length; s++){
      res[this.inventory[s][0].type] = this.inventory[s][1];
    }
    return JSON.stringify(res);
  }

  exportStats(){
    var res = {};
    for(var s = 0; s < this.stats.length; s++){
      res[this.stats[s].key] = this.stats[s].serializeForExport();
    }
    return JSON.stringify(res);
  }

  loadSavedData(playerData){
    this.job = new Job(playerData.job);
    this.outfit = new Outfit(playerData.outfit);
    this.sprite = this.outfit.sprite; // not the saved one, which can be a picture that's gone
    this.level = playerData.level;
    this.title = playerData.title;
    this.gold = playerData.gold;
    this.brought = playerData.brought || 0;
    this.bossBeaten = playerData.bossBeaten || 0;
    this.hp = playerData.hp;
    this.hpOwn = playerData.hpMax;
    this.mp = playerData.mp;
    this.mpMax = playerData.mpMax;
    this.strength = playerData.strength;
    this.vitality = playerData.vitality;
    this.agility = playerData.agility;
    this.intelligence = playerData.intelligence;
    this.luck = playerData.luck;
    this.weapon = new Item(this.game, playerData.weapon);
    this.loadInventoryFromSave(playerData.inventory);
    this.outfits = this.loadArrFromSave(Outfit, playerData.outfits, false);
    this.jobs = this.loadArrFromSave(Job, playerData.jobs, false);
    this.loadStatsFromSave(playerData.stats);

    this.exp = playerData.exp;
    this.expForNext = playerData.expForNext;
    this.skillSlots = playerData.skillSlots;
    this.openSlots((this.stats.find(s => s.key == 'highest_floor') || {}).count || 1); // for somebody who'd been there before it gave one
    this.skills = this.loadArrFromSave(Skill, playerData.skills, true);
    this.fusedSkill.load(playerData.fusedSkill);
    this.statPoints = playerData.statPoints || 0;
    this.statReset = playerData.statReset == null ? 1 : playerData.statReset; // a save from before there was one
    this.uid = playerData.uid || this.uid;
    this.spot = playerData.hp > 0 && playerData.spot || null; // where they left, for game.js to put them back. The dead start over
    this.enoughOfBoth();
    // as quick as their agility makes them, from the start and not only from the next level up
    this.applyAgility();
    // left while dead: they come back the way Respawn would have brought them
    if(this.hp <= 0){
      this.fullHeal();
      this.sprite = this.outfit.sprite;
    }
  }

  exportSavedData(){
    return {
      discordId: this.discordId,
      name: this.name,
      sprite: this.sprite,
      level: this.level,
      job: this.job.type,
      outfit: this.outfit.type,
      title: this.title,
      gold: this.gold,
      brought: this.brought,
      bossBeaten: this.bossBeaten,
      hp: this.hp,
      hpMax: this.hpOwn, // without what the weapon in hand adds
      mp: this.mp,
      mpMax: this.mpMax,
      strength: this.strength,
      vitality: this.vitality,
      agility: this.agility,
      intelligence: this.intelligence,
      luck: this.luck,
      weapon: this.weapon.type,
      inventory: this.exportInventory(),
      outfits: exportArr(this.outfits),
      jobs: exportArr(this.jobs),
      stats: this.exportStats(),
      statPoints: this.statPoints,
      statReset: this.statReset,
      // whoever's only loaded for an admin to change isn't anywhere, and keeps the one they had
      spot: !this.socketId ? this.spot || null : this.dead ? null : JSON.stringify([this.floor, this.x, this.y, this.game.madeAt]),
      uid: this.uid,

      exp: this.exp,
      expForNext: this.expForNext,
      skillSlots: this.skillSlots,
      fusedSkill: exportArr(this.fusedSkill.list),
      skills: exportArr(this.skills),
    };
  }

  serializeForPlayerList() {
    return {
      name: this.name,
      sprite: this.sprite,
      level: this.level,
      job: this.job.name,
    };
  }

  serializeForUpdate() {
    return {
      socketId: this.socketId,
      name: this.name,
      dead: this.dead,
      travel: this.travel ? { floor: this.travel.floor, seconds: CAST_TICKS / Constants.TICK_RATE } : undefined,
      sprite: this.sprite,
      level: this.level,
      exp: this.exp,
      expForNext: this.expForNext,
      job: this.job.name,
      jobStat: this.job.stat,
      gear: { strength: this.fromWeapon('strength'), vitality: this.fromWeapon('vitality'), agility: this.fromWeapon('agility'), intelligence: this.fromWeapon('intelligence'), luck: this.fromWeapon('luck') }, // what the weapon adds
      title: this.title,
      gold: this.gold,

      floor: this.floor,
      x: this.x,
      y: this.y,

      hp: this.hp,
      hpMax: this.hpMax,
      mp: this.mp,
      mpMax: this.mpMax,
      strength: this.strength,
      vitality: this.vitality,
      agility: this.agility,
      intelligence: this.intelligence,
      luck: this.luck,
      statPoints: this.statPoints,
      canReset: this.statReset > 0 && !this.dead ? this.pointsSpent() : 0, // points a reset would give back

      weapon: this.weapon.serializeForMenuUpdate(),
      inventory: this.inventory.map(function(arr){
        return arr[0].serializeForMenuUpdate(arr[1]);
      }),
      skills: serializeArray(this.skills),
      outfits: serializeArray(this.outfits),
      jobs: serializeArray(this.jobs),
      stats: serializeArray(this.stats),
      fusedSkill: this.fusedSkill.serializeForMenuUpdate(),

      offset: true,
    };
  }
}
module.exports = Player;
