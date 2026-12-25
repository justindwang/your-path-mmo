const sqlite3 = require('sqlite3').verbose();
const Constants = require('../shared/constants');
const Player = require('./player');
const { Item, ITEM_TYPES, jobsLeft } = require('./item');
const smith = require('./smith').makeSmith(Item);
const Skill = require('./skill');
const Job = require('./job');
const Outfit = require('./outfit');
const Floor = require('./floor');
const { isFloor, LAST_MADE } = require('./depths');
const { Earned } = require('./earned');
// const LightingROT = require('./lighting-rot');
const { dropsOn } = require('./loot');
const travel = require('./travel');
const gate = require('./gate');
const { random, apply2D, getRandomFromRate, getTileDistance, selectRandomElement, sortArrayOfObjects, COLORS, truncateToFiveCharacters, rankComparator, randomColor, exportArr, arrFind } = require('../shared/util');

const STAT_NAMES = ['strength', 'vitality', 'agility', 'intelligence', 'luck'];
const STARTING_JOBS = ['knight', 'knightess', 'warrior', 'warrioress', 'ranger', 'archeress', 'mage', 'sorceress', 'ninja', 'kunoichi'];

// Anything can be sent by a page, and an error nobody catches stops the game for everyone. So what comes in is checked,
// and if something still goes wrong it's logged and only that one message is lost
function safely(what, task) {
  try {
    return task();
  } catch (error) {
    console.error(what + ' failed:', error);
  }
}

class Game {
  constructor() {
    this.madeAt = Date.now(); // which set of floors this is, for whereTheyWere
    this.sockets = {};
    this.players = {};
    this.lastUpdateTime = Date.now();
    this.shop = this.generateShop();
    this.earned = new Earned();
    setInterval(() => this.earned.second(Object.values(this.players)), 1000);
    this.keep = new Set(); // guests given something (grants.js), so they're saved whatever they've done

    this.floors = {};
    // populating floors
    Object.keys(Constants.FLOOR_DATA).forEach(floorNumber => {
      this.floors[floorNumber] = new Floor(this, floorNumber);
      this.floors[floorNumber].lastUsed = Date.now();
    });
    setInterval(() => this.closeEmptyFloors(), 60 * 1000);
    setInterval(() => this.busyFloors().forEach(floor => { floor.refillMonsters(); floor.returnBoss(); }), Constants.MONSTER_REFILL_MS);
    setInterval(() => this.busyFloors().forEach(floor => floor.refillCrates()), Constants.CRATE_REFILL_MS);
  }

  // floors past the ones made by hand are only here while somebody's on them, or was a moment ago
  openFloor(number){
    if(!this.floors[number]){
      this.floors[number] = new Floor(this, number);
      if(this.floors[number].boss)
        this.floors[number].spawnBoss();
    }
    this.wakeFloor(number);
  }
  // called just before somebody is put on a floor
  wakeFloor(number){
    var floor = this.floors[number];
    if(floor.lastUsed && !floor.hasPlayers())
      floor.wake(Date.now() - floor.lastUsed);
    floor.lastUsed = Date.now();
  }
  busyFloors(){
    var busy = Object.values(this.floors).filter(floor => floor.hasPlayers());
    busy.forEach(floor => { floor.lastUsed = Date.now(); });
    return busy;
  }
  closeEmptyFloors(){
    Object.values(this.floors).forEach(floor => {
      if(!floor.hasPlayers() && floor.number > LAST_MADE && Date.now() - floor.lastUsed > Constants.EMPTY_FLOOR_MS)
        delete this.floors[floor.number];
    });
  }

  generatePlayerStartPosition(floorNumber){
    let playerStartX = null;
    let playerStartY = null;
    do {
        playerStartX = random(1, Constants.MAP_SIZE - 1);
        playerStartY = random(1, Constants.MAP_SIZE - 1);
    } while (this.getObjectsAtPostion(floorNumber, playerStartX, playerStartY).length > 0 || this.floors[floorNumber].map.get(playerStartX, playerStartY).name !='Floor');
    return [ playerStartX, playerStartY ];
  }
  getObjectsAtPostion(floorNumber, x, y){
    var result = [];

    var entity = this.floors[floorNumber].entityManager.getFirst(x, y);
    if(entity){
        result.push(entity);
    }
    var furniture = this.floors[floorNumber].furnitureManager.getFirst(x, y);
    if(furniture){
        result.push(furniture);
    }
    var item = this.floors[floorNumber].itemManager.getFirst(x, y);
    if(item){
        result.push(item);
    }
    return result;
  }
  entityCanMoveThrough(entity, floorNumber, x, y, ignoreFurniture){
    ignoreFurniture = ignoreFurniture !== void 0 ? ignoreFurniture : false;
    if(!ignoreFurniture){
        var furniture = this.floors[floorNumber].furnitureManager.getFirst(x, y, function(furniture){
            return !furniture.passable;
        });
        if(furniture){
            return false;
        }
    }
    var tile = this.floors[floorNumber].map.get(x, y);
    // if tile blocks movement
    if(!tile || !tile.passable){
        return false;
    }
    return true;
}
  entityCanMoveTo(entity, floorNumber, x, y, ignoreFurniture){
    if(!this.entityCanMoveThrough(entity, floorNumber, x, y, ignoreFurniture)){
      return false;
    }
    // check if occupied by entity
    if(this.floors[floorNumber].entityManager.getFirst(x, y)){
        return false;
    }
    // nothing besides player can move to exit
    if(this.floors[floorNumber].map.get(x,y).type == 'exit')
        return false;
    return true;
  }
  playerCanMoveTo(player, floorNumber, x, y, ignoreFurniture){
    if(!this.entityCanMoveThrough(player, floorNumber, x, y, ignoreFurniture)){
      return false;
    }
    // check if occupied by entity/player
    var obj = this.floors[floorNumber].entityManager.getFirst(x, y);
    if(obj){
      if(obj.type == 'player')
        return true;
      return false;
    }
    return true;
  }
  entityMoveTo(entity, floorNumber, x, y){
    if(entity.bleeds){
      var hpRatio = entity.hp / entity.hpMax;
      var bleedChance = ( 1 - hpRatio) * 0.5;
      if(hpRatio < 1 && Math.random() < bleedChance){
          this.floors[floorNumber].map.get(entity.x, entity.y).blood += bleedChance * 0.5;
      }
    }
    this.floors[floorNumber].entityManager.move(x, y, entity);
    
    var item = this.floors[floorNumber].itemManager.getFirst(x, y);
    if(item && item.canAttachTo(entity)){
        this.addItemToInventory(item, entity);
        if(entity.getClass() == 'player')
          this.earned.pickedUp(entity, item);
        if(item.group == 'weapon')
          entity.countStat('weapons_collected');
        this.floors[floorNumber].itemManager.remove(item);
    }

    // floor traversal TODO change to on entity enter 
    var tile = this.floors[floorNumber].map.get(x, y)
    if(tile.type == 'exit' && entity.getClass() == 'player'){
      this.playerClimb(entity);
    }
  }
  getAdjacentPlayers(floorNumber, x, y){
    var out = [];
    var potentials = this.floors[floorNumber].entityManager.map.getAdjacent(x, y, {withDiagonals: false});
    for (var i = 0; i < potentials.length; i++){
      if(!potentials[i])
        continue;
      if(potentials[i].getClass() == 'player'){
        out.push(potentials[i]);
      }
    }
    return out;
  }
  addItemToInventory(item, player){
    var inv = player.inventory;
    var found = false;
    for(var i = 0; i< inv.length; i++){
      if (inv[i][0].type == item.type){
        found = true;
        inv[i][1]++;
      }
    }
    if(!found)
        inv.push([item,1]);
  }

  removeItemFromInventory(item, player){
    var inv = player.inventory;
    for(var i = 0; i< inv.length; i++){
      if (inv[i][0].type == item.type){
          if(inv[i][1] > 1)
              inv[i][1]--;
          else
              inv.splice(i, 1);
          return;
      }
    }
  }

  entityCanSeeThrough(entity, floorNumber, x, y){
    var tile = this.floors[floorNumber].map.get(x, y);
    if(!tile || tile.blocksLos){
        return false;
    }
    var furniture = this.floors[floorNumber].furnitureManager.getFirst(x, y, function(furniture){
        return furniture.blocksLos;
    });

    if(furniture){
        return false;
    }
    return true;
  }
  
  splatter(floorNumber, x, y, amount){
    var tile = this.floors[floorNumber].map.get(x, y);
    tile.blood += amount;
    tile.applyBlood();
    var adj = this.floors[floorNumber].map.getAdjacent(x, y);
    for(var i = adj.length - 1; i >= 0; i--){
        var a = adj[i];
        a.blood += Math.random() * amount * 0.5;
        a.applyBlood();
    }
  }

  generateCrateLoot(rates){
    var rank = getRandomFromRate(rates);
    if(rank.length > 1) // an item of its own, not a rank
      return rank;
    return this.randomItemOfRank(rank);
  }
  getItemOfRank(rank){
    var pool = [];
    for (const [key, value] of Object.entries(ITEM_TYPES)) {
        if(value.rank == rank && value.group=='weapon')
            pool.push(key);
    }
    return pool;
  }
  randomItemOfRank(rank){
    var pool = this.getItemOfRank(rank);
    return selectRandomElement(pool);
  }
  serializeSmashLayerAt(floorNumber, r, c){
    // 2d array
    var result = [...Array(Constants.RENDER_SIZE)].map(e => Array(Constants.RENDER_SIZE));
    let originX = r - Math.floor(Constants.RENDER_SIZE * 0.5);
    let originY = c - Math.floor(Constants.RENDER_SIZE * 0.5);
    
    for (var x = Constants.RENDER_SIZE - 1; x >= 0; x--) {
        for (var y = Constants.RENDER_SIZE - 1; y >= 0; y--) {
            // get the actual map tile coord from view coord using offset
            var tileX = x + originX,
                tileY = y + originY;
            var smash = this.floors[floorNumber].smashLayer.get(tileX, tileY);
            if(smash){
                var offsetX,
                    offsetY,
                    smashColor = 'rgba(255, 255, 255, 0.75)';
                if(smash.type === 'attack'){

                    var vx = (smash.targetX - smash.sourceX);
                    var vy = (smash.targetY - smash.sourceY);
                    var dis = Math.sqrt(vx * vx + vy * vy);
                    vx /= dis;
                    vy /= dis;

                    var targetX = Math.round(vx + smash.sourceX);
                    var targetY = Math.round(vy + smash.sourceY);

                    offsetX = (targetX - smash.sourceX) * 0.5;
                    offsetY = (targetY - smash.sourceY) * 0.5;

                    smashColor = 'rgba(255, 255, 0, 0.75)';
                }

                result[x][y] = {
                    color: smashColor,
                    offsetX: offsetX * Constants.TILE_SIZE,
                    offsetY: offsetY * Constants.TILE_SIZE
                };
            }
        }
    }
    return result;
  }

  serializeDamageLayerAt(floorNumber, r, c){
    var result = [...Array(Constants.RENDER_SIZE)].map(e => Array(Constants.RENDER_SIZE));
    let originX = r - Math.floor(Constants.RENDER_SIZE * 0.5);
    let originY = c - Math.floor(Constants.RENDER_SIZE * 0.5);
    
    for (var x = Constants.RENDER_SIZE - 1; x >= 0; x--) {
        for (var y = Constants.RENDER_SIZE - 1; y >= 0; y--) {
            // get the actual map tile coord from view coord using offset
            var tileX = x + originX,
                tileY = y + originY;
            var damage = this.floors[floorNumber].damageLayer.get(tileX, tileY);
            if(damage){
                result[x][y] = {
                  char: truncateToFiveCharacters(damage.val),
                  offsetX: damage.offsetX,
                  offsetY: damage.offsetY,
                  color: damage.color,
                };
            }
        }
    }
    return result;
  }

  sortInventoryByKey(arr, key) {
    if(key == 'rank')
      return arr.sort((a, b) => (rankComparator(a[0], b[0])));
    return arr.sort((a, b) => (a[0][key] > b[0][key] ? 1 : -1));
  }

  generateShop(){
    let items = ['tiny_hp_potion', 'tiny_mp_potion', 'wooden_sword', 'wooden_shield', 'sharp_rock', 'twig', 'nails', 'javelin', 'hp_potion', 'mp_potion', 'big_hp_potion', 'big_mp_potion', 'great_hp_potion', 'stinger', 'kings_resent', 'desolation', 'whip_of_fortune', 'barans_blades', 'excalibur', 'heavens_arrow', 'job_change_ticket'];
    // let temp = [new Item(this, 'tiny_hp_potion'), new Item(this, 'tiny_mp_potion')];
    // temp.push(new Item(this, this.randomItemOfRank('D')));
    // temp.push(new Item(this, this.randomItemOfRank('C')));
    // temp.push(new Item(this, this.randomItemOfRank('B')));
    // temp.push(new Item(this, this.randomItemOfRank('A')));
    // temp.push(new Item(this, this.randomItemOfRank('S')));
    // temp.push(new Item(this, 'job_change_ticket'));
    let temp = []
    for(var i = 0; i < items.length; i++){
      temp.push(new Item(this, items[i]));
    }
    return temp;
  }

  serializeShop() {
    var arr = [];
    for(var i = 0; i<this.shop.length; i++){
      arr.push(this.shop[i].serializeForMenuUpdate());
    }
    return arr;
  }

  serializePlayerList() {
    return Object.values(this.players).sort((a, b) => b.level - a.level).map(player => player.serializeForPlayerList());
  }

  playerUseItem(player, index, socket){
    var item = player.inventory[index][0];
    var amount = player.inventory[index][1];
    if(player.dead){
      if(item.group == 'revive'){
        player.dead = false;
        player.sprite = player.outfit.sprite;
        // the dead are taken off their floor, so they're put back where they fell
        var manager = this.floors[player.floor].entityManager;
        manager.remove(player);
        manager.add(player.floor, player.x, player.y, player);
        player.heal(item.healAmount);
        if(amount>1)
            player.inventory[index][1]--;
        else
            player.inventory.splice(index, 1);
        socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'inventory', message: '- Not even close -<br>- Restored ' + item.healAmount + ' HP -'});
      }
      else
        socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'inventory', message: '- Cannot use ' + item.name + ' when dead -'});
    }
    else{
      if(item.group == 'revive')
        socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'inventory', message: '- Cannot use ' + item.name + ' when alive -'});
      else {
        if(item.group == 'healing'){
          var heals = item.healsFor(player.hpMax);
          player.heal(heals);
          if(amount>1)
              player.inventory[index][1]--;
          else
              player.inventory.splice(index, 1);
          socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'inventory', message: '- Restored ' + heals + ' HP -'});
        }
        else if(item.group == 'mp_recovery'){  
          player.restoreMp(item.healAmount);
          if(amount>1)
              player.inventory[index][1]--;
          else
              player.inventory.splice(index, 1);
              socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'inventory', message: '- Restored ' + item.healAmount + ' MP -'});
        }
        else if(item.group == 'weapon'){
            var currWeapon = player.weapon;
            player.weapon = item;
            if(amount>1)
                player.inventory[index][1]--;
            else
                player.inventory.splice(index, 1);
            // add current weapon to inventory
            this.addItemToInventory(currWeapon, player);
            player.removeWeaponStats(currWeapon);
            player.applyWeaponStats(item);
            player.wearHealth();
            player.applyPace(); // its Agility counts at once
            socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'inventory', message: '- Equipped ' + item.name + ' -'});
        }
        else if (item.group == 'skill_scroll'){
            let newSkill = new Skill(this, item.skillType);
            if(amount>1)
                player.inventory[index][1]--;
            else
                player.inventory.splice(index, 1);
            if (arrFind(player.skills, 'type', newSkill.type)){
              socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'inventory', message: '- Learnt duplicate skill ' + newSkill.name + ' -'});
            }
            else{
              player.skills.push(newSkill);
              socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'inventory', message: '- Learnt new skill ' + newSkill.name + ' -'});
            }
            // }
            // else{
            //     this.game.menu.renderSkills();
            //     this.game.console.logReplaceSkillDescription(item, new_skill);
            //     this.game.menu.addSkillReplaceListeners(new_skill);
            //     this.game.input.addBindings({cancel_replace: ['esc']});
            // }
        }
        else if (item.group == 'misc'){
          // passing socket for log message. false is for one that did nothing, so it isn't used up
          if(item.performUse(player, socket) === false)
            return;
          if(amount>1)
              player.inventory[index][1]--;
          else
              player.inventory.splice(index, 1);
        }
        else if(item.group == 'special'){
          item.performUse(player, socket);
        }
      }
    }
  }

  playerBuyItem(player, index, socket){
    var item = this.shop[index];
    if(item.type == 'job_change_ticket' && !jobsLeft(player).length){
      socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'shop', message: '- You already have every job -'});
      return;
    }
    if(player.gold >= item.cost){
        player.spendGold(item.cost);
        this.earned.add(player, 'spent', item.cost);
        this.addItemToInventory(item, player);
        socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'shop', message: '- Purchased 1x ' + item.name + ' -'});
    }
    else{
      socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'shop', message: '- Sorry, but you\'re broke -'});
        // this.game.console.logNotEnoughMoney(item);
    }
  }

  // one of an item, or every one of it when 'all' is its name. The name is there so a bag that's changed since the click
  // doesn't sell a whole stack of something else
  playerSellItem(player, index, socket, all){
    var [item, amount] = player.inventory[index];
    if(all && item.name !== all)
      return;
    if(item.group == 'special'){
      socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'shop', message: '- Special items can\'t be sold -'});
        return;
    }
    var count = all ? amount : 1;
    player.earnGold(item.sellPrice() * count);
    this.earned.add(player, 'sold', item.sellPrice() * count);
    socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'shop', message: '- Sold ' + count + 'x ' + item.name + ' for ' + item.sellPrice() * count + ' gold -'});
    if(all)
      player.inventory.splice(index, 1);
    else
      this.removeItemFromInventory(item, player);
  }

  playerChangeJob(player, index, socket){
    var newJob = player.jobs[index];
    if(!newJob)
      return;
    var currJob = player.job;
    var jobs = player.jobs;
    jobs.splice(index, 1);
    jobs.push(currJob);
    player.job = newJob;
    player.enoughOfBoth();
    player.countStat('jobs_changed');
    // currJob.unequipEffect(player);
    // newJob.equipEffect(player);
    socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'jobs', message: '- Changed job to ' + newJob.name + ' -'});
  }

  playerChangeOutfit(player, index, socket){
    var newOutfit = player.outfits[index];
    var currOutfit = player.outfit;
    var outfits = player.outfits;
    outfits.splice(index, 1);
    outfits.push(currOutfit);
    player.outfit = newOutfit;
    player.sprite = newOutfit.sprite;
    socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'outfits', message: '- Changed into ' + newOutfit.name + ' -'});
  }

  playerFuseSkill(player, index, socket){
    player.fusedSkill.add(player.skills[index]);
    socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'skills', message: '- Fused ' + player.skills[index].name + ' -'});
  }

  playerUnfuseSkill(player, index, socket){
    const { type, name } = player.skills[index], fused = player.fusedSkill;
    if(!fused.list.some(s => s.type === type))
      return;
    fused.unfuse(type);
    socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'skills', message: '- Unfused ' + name + ' -'});
  }

  playerIncreaseStat(player, stat){
    if(!(player.statPoints > 0) || STAT_NAMES.indexOf(stat) === -1)
      return;
    player.statPoints--;
    player.growing(() => { player[stat]++; });
  }

  playerResetStats(player, socket){
    const points = player.resetStats();
    if(points)
      socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'shop', message: '- You got ' + points + ' stat points back -'});
  }

  playerSmith(player, { index, weapon, what, cost, uses }, socket){
    const { no, done, type } = smith.work(this, player, { index, type: weapon, what, cost, uses });
    // what it did shows on the weapon itself, so only a no needs saying
    if(no)
      socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'shop', message: '- ' + no + ' -'});
    socket.emit(Constants.MSG_TYPES.SMITH, { list: smith.look(this, player), now: done && { type, inHand: index === -1 } });
  }

  playerRespawn(player){
    // it heals fully, so it's only for the dead
    if(!player.dead)
      return;
    let pos = this.generatePlayerStartPosition(1);
    player.fullHeal();
    player.sprite = player.outfit.sprite;
    player.dead = false;
    this.playerChangeFloor(player, 1);
  }

  playerTravel(player, input, socket){
    const no = travel.begin(player, input);
    if(no)
      socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'shop', message: '- ' + no + ' -'});
  }

  tell(player, message){
    const socket = this.sockets[player.socketId];
    if(socket)
      socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'map', message: '- ' + message + ' -'});
  }
  // up the stairs, unless there's a boss to beat first. They come out clear of the next one
  playerClimb(player){
    if(gate.shutFor(player))
      this.tell(player, gate.why(this.floors[player.floor]));
    else
      this.playerChangeFloor(player, player.floor + 1, travel.SAFE);
  }

  // away: at least this many tiles from the floor's boss, or as far as it finds
  playerChangeFloor(player, floor, away){
    if(isFloor(floor)){
      this.openFloor(floor);
      this.floors[floor].returnBoss(player);
      player.nextMove = null;
      this.floors[player.floor].entityManager.remove(player);
      let pos = this.generatePlayerStartPosition(floor);
      const boss = away && this.floors[floor].entityManager.objects.find(o => o.boss);
      const far = ([x, y]) => Math.max(Math.abs(x - boss.x), Math.abs(y - boss.y));
      for(let tries = 0; boss && far(pos) < away && tries < 200; tries++){
        const other = this.generatePlayerStartPosition(floor);
        if(far(other) > far(pos))
          pos = other;
      }
      this.floors[floor].entityManager.add(floor, pos[0], pos[1], player);
      const opened = player.reachFloor(floor);
      var onto = this.sockets[player.socketId];
      if(onto)
        onto.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'map', message: '- Floor ' + floor + ': ' + this.floors[floor].name + ' -' + (opened ? '<br>- You can fuse ' + player.skillSlots + ' skills now -' : '') + (gate.shutFor(player) ? '<br>- ' + gate.why(this.floors[floor]) + ' -' : '')});
    }
    else{
      var socket = this.sockets[player.socketId];
      if(socket)
        socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'map', message: floor < 1 ? '- You\'re already on the first floor -' : '- This is the last floor -'});
    }
  }

  playerSkillAttack(player, coords, damage, range, splash, radial){
    if(player.dead)
      return;
    if(radial){
      var lis = this.floors[player.floor].entityManager.map.getWithinSquareRadius(player.x, player.y, {radius: range}).flat();
      lis.forEach(e => {
        if(e.type != 'player')
          player.skillAttack(e, damage);
      });
      return;
    }
    var entity = this.findTargetInRange(player, coords.x, coords.y, range);
    if(!entity)
      return;
    if(entity.type == 'player')
      return;
    player.skillAttack(entity, damage);
    if(splash){
      var lis = this.floors[player.floor].entityManager.map.getWithinSquareRadius(entity.x, entity.y).flat();
      lis.forEach(e => {
        if(e.type != 'player')
          player.skillAttack(e, damage);
      });
    }
  }
  // the nearest few monsters, wherever they clicked
  playerMultiAttack(player, damage, range, targets){
    if(player.dead)
      return;
    this.floors[player.floor].entityManager.map.getWithinSquareRadius(player.x, player.y, {radius: range}).flat()
      .filter(e => e.type != 'player')
      .sort((a, b) => getTileDistance(player.x, player.y, a.x, a.y) - getTileDistance(player.x, player.y, b.x, b.y))
      .slice(0, targets)
      .forEach(e => player.skillAttack(e, damage));
  }
  // everything in a straight line, the way they clicked. Walls stop it
  playerLineAttack(player, coords, damage, range){
    if(player.dead)
      return;
    var dx = coords.x - player.x, dy = coords.y - player.y;
    if(!dx && !dy)
      return;
    var way = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    var floor = this.floors[player.floor];
    for(var i = 1; i <= range; i++){
      var x = player.x + way[0] * i, y = player.y + way[1] * i, tile = floor.map.get(x, y);
      if(!tile || tile.type == 'wall')
        return;
      var entity = floor.entityManager.getFirst(x, y);
      if(entity && entity.type != 'player')
        player.skillAttack(entity, damage);
    }
  }
  // them, and every other living player within so many tiles
  playersNear(player, range){
    return this.floors[player.floor].entityManager.objects
      .filter(o => o.type == 'player' && !o.dead && Math.max(Math.abs(o.x - player.x), Math.abs(o.y - player.y)) <= range);
  }
  playerStunAttack(player, coords, duration, range){
    var entity = this.findTargetInRange(player, coords.x, coords.y, range);
    if(!entity)
      return;
    if(entity.type == 'player')
      return;
    if(!entity.stun(duration)){
      this.floors[player.floor].damageLayer.set(entity.x, entity.y, { cd: Constants.DEFAULT_CD, val: 'RESIST', offsetX: 0, offsetY: 0, color: randomColor('purple') });
      return;
    }
    var smash = {
      cd: Constants.DEFAULT_CD/2,
      source: player,
      type: 'attack',
      targetX: coords.x,
      targetY: coords.y,
      sourceX: player.x,
      sourceY: player.y
    };
    this.floors[player.floor].smashLayer.set(player.x, player.y, smash);
  }
  findTargetInRange(player, clickedX, clickedY, n) {
    var deltaX = Math.abs(clickedX - player.x);
    var deltaY = Math.abs(clickedY - player.y);
    var signX = player.x < clickedX ? 1 : -1;
    var signY = player.y < clickedY ? 1 : -1;
    let error = deltaX - deltaY;
  
    let x = player.x;
    let y = player.y;
    let tilesVisited = 0;
  
    while (x !== clickedX || y !== clickedY) {
      if (tilesVisited == n) 
        return null;
      tilesVisited++;
      const doubleError = 2 * error;
      // Determine the next step
      if (doubleError > -deltaY) {
        error -= deltaY;
        x += signX;
      }
      if (doubleError < deltaX) {
        error += deltaX;
        y += signY;
      }
      var entity = this.floors[player.floor].entityManager.getFirst(x, y);
      if(entity){
        if(entity.type != 'player')
          return entity;
      }
    }
    var clicked = this.floors[player.floor].entityManager.getFirst(clickedX, clickedY);
    if(clicked){
      if(clicked.type != 'player')
        return clicked;
    }
    return null;
  }

  // networking functions
  addPlayer(socket, name, job, discordId) {

    // making sure the same socket doesnt request more players
    if(this.sockets[socket.id])
      return;
    if(typeof name != 'string' || STARTING_JOBS.indexOf(job) === -1)
      return;
    this.sockets[socket.id] = socket;
    // Generate a position to start this player at.
    this.wakeFloor(1);
    let pos = this.generatePlayerStartPosition(1);
    var player = new Player(this, socket.id, name, job, pos[0], pos[1], discordId);
    this.players[socket.id] = player;
    this.floors[1].entityManager.add(1, pos[0], pos[1], player);
    player.sprite = job + '.png';
    
    // give starting skill
    // var skill = null;
    // switch(job){
    //   case 'knight': case 'knightess': skill = 'slash'; break;
    //   case 'warrior': case 'warrioress': skill = 'smash'; break;
    //   case 'mage': case 'sorceress': skill = 'fireball'; break;
    //   case 'ranger': case 'archeress': skill = 'far_shot'; break;
    //   case 'ninja': case 'kunoichi': skill = 'backstab'; break;
    // }
    player.skills.push(new Skill(this, player.job.skill));
    this.readyToTry(player);
    // console.log('adding player with name: ' + name + ' at ('+ pos[0] + ', ' + pos[1] + ') called by socket: '+ socket.id);
  }

  // for trying the deep floors on your own machine: YOURPATH_TRY=1
  readyToTry(player) {
    if(!process.env.YOURPATH_TRY)
      return;
    // at the top of the bag, where it's seen without scrolling
    const at = player.inventory.findIndex(([item]) => item.name == 'Ascension Crystal');
    if(at >= 0){
      player.inventory.unshift(player.inventory.splice(at, 1)[0]);
      return;
    }
    player.inventory.unshift([new Item(this, 'ascension_crystal'), 1]);
    player.inventory.push([new Item(this, 'hp_potion'), 50]);
    Object.entries({ strength: 40, vitality: 40, agility: 50, gold: 5000 }).forEach(([key, least]) => {
      player[key] = Math.max(player[key], least);
    });
    player.hpOwn = Math.max(player.hpOwn, 400);
    player.enoughOfBoth();
    // every scroll, and the jobs that would take a lucky ticket
    Object.keys(ITEM_TYPES).filter(type => type.endsWith('_skill_scroll')).forEach(type => player.inventory.push([new Item(this, type), 1]));
    ['healer', 'valkyrie'].map(type => new Job(type)).forEach(job => {
      player.jobs.push(job);
      player.outfits.push(new Outfit(job.outfit));
      player.skills.push(new Skill(this, job.skill));
    });
    player.hp = player.hpMax;
    player.mp = player.mpMax;
    player.applyAgility();
  }

  // The floor and tile somebody left from. When something's there now it's the closest free one, clear of a boss. Floor 1 for
  // whoever has no spot saved
  whereTheyWere(spot){
    let at = null;
    try { at = JSON.parse(spot); } catch(error) { /* floor 1, then */ }
    const [floor, x, y, madeAt] = Array.isArray(at) && at.every(Number.isInteger) && isFloor(at[0]) ? at : [1];
    this.openFloor(floor);
    if(x === undefined || y === undefined)
      return [floor, ...this.generatePlayerStartPosition(floor)];
    const free = (a, b) => this.floors[floor].map.get(a, b).name == 'Floor' && !this.getObjectsAtPostion(floor, a, b).length;
    const inside = n => n >= 1 && n < Constants.MAP_SIZE - 1;
    const boss = this.floors[floor].entityManager.objects.find(o => o.boss);
    const clear = (a, b) => !boss || Math.max(Math.abs(boss.x - a), Math.abs(boss.y - b)) >= travel.SAFE;
    // every floor is laid out anew when the server starts, so a boss can be where there wasn't one
    if(inside(x) && inside(y) && free(x, y) && (madeAt === this.madeAt || clear(x, y)))
      return [floor, x, y];
    const near = [];
    for(let a = 1; a < Constants.MAP_SIZE - 1; a++)
      for(let b = 1; b < Constants.MAP_SIZE - 1; b++)
        if(free(a, b) && clear(a, b))
          near.push([floor, a, b]);
    const far = ([, a, b]) => Math.hypot(a - x, b - y);
    return near.sort((p, q) => far(p) - far(q))[0] || [floor, ...this.generatePlayerStartPosition(floor)];
  }

  connectPlayer(socket, playerData) {
    this.sockets[socket.id] = socket;

    var player = new Player(this, socket.id, playerData.name, playerData.job, 0, 0, playerData.discordId);
    player.loadSavedData(playerData);
    const [floor, x, y] = this.whereTheyWere(player.spot);
    this.players[socket.id] = player;
    this.readyToTry(player);
    this.floors[floor].entityManager.add(floor, x, y, player);
    console.log('connecting player with id: ' + playerData.discordId);
  }
  // Everything that writes to the saves goes through here, one at a time and in order: an older save can't land on a
  // newer one, and two people leaving at once don't lock each other out of the file
  write(task){
    const run = (this.writing || Promise.resolve()).then(() => new Promise((resolve, reject) => {
      const db = new sqlite3.Database('./playerdata.db');
      db.configure('busyTimeout', 5000);
      task(db, (err, result) => {
        db.close();
        if (err) reject(err);
        else resolve(result);
      });
    }));
    this.writing = run.catch(() => {});
    return run;
  }

  // Function to add or update a player in the database
  addOrUpdatePlayer(playerData){
    // a guest who hasn't done anything yet isn't worth a row
    if(playerData.discordId.startsWith('g_') && playerData.level === 1 && !playerData.exp && !playerData.gold && !this.keep.has(playerData.discordId))
      return Promise.resolve();

    const { discordId, ...fields } = playerData;

    // Extract field names and values from the player object
    const fieldNames = Object.keys(fields);
    const fieldValues = Object.values(fields);

    // Generate placeholders for the SQL statement
    const placeholders = fieldNames.map(() => '?').join(', ');

    // Generate the SQL statement dynamically
    const sql = `
      INSERT INTO players (discordId, ${fieldNames.join(', ')})
      VALUES (?, ${placeholders})
      ON CONFLICT(discordId) DO UPDATE SET ${fieldNames.map(field => `${field} = excluded.${field}`).join(', ')}
    `;
    return this.write((db, done) => db.run(sql, [discordId, ...fieldValues], (err) => done(err)))
      .then(() => { if(this.onSaved) this.onSaved([playerData]); });
  }

  // A character saved under one key becomes another's, only if that one has none. True if it moved
  moveSave(from, to){
    return this.write((db, done) => db.run('UPDATE players SET discordId = ? WHERE discordId = ? AND NOT EXISTS (SELECT 1 FROM players WHERE discordId = ?)',
      [to, from, to], function(err){ done(err, this && this.changes > 0); }));
  }

  // everyone who has somewhere to be saved, as they are now: every minute, and before the server stops
  saveEveryone(){
    const players = Object.values(this.players).filter((p) => p.discordId).map((p) =>
      this.addOrUpdatePlayer(p.exportSavedData()).catch((error) => console.error('Error saving player:', error)));
    return Promise.all([...players, this.earned.save((task) => this.write(task))]);
  }

  // Whoever's playing on this account in another window is saved and let go, so what's loaded next is up to date
  async releaseAccount(discordId, exceptId) {
    const others = Object.keys(this.players).filter((id) => id !== exceptId && this.players[id].discordId === discordId);
    for (const id of others) {
      const socket = this.sockets[id];
      await this.checkForCharacterUpdateOrRemoval(socket || { id });
      if (this.players[id]) throw new Error('could not save the character that was playing');
      if (socket) socket.disconnect(true);
    }
  }

  checkForCharacterUpdateOrRemoval(socket) {
    var player = this.players[socket.id];
    // no player session created yet (e.g. disconnected for discord login)
    if(!player){
      return;
    }
    if(player.discordId){
      delete this.sockets[socket.id];
      return this.addOrUpdatePlayer(player.exportSavedData())
        .then(() => {
          // another window's login may have let them go already
          if(!this.players[socket.id])
            return;
          this.floors[player.floor].entityManager.remove(player);
          delete this.players[socket.id];
        })
        .catch((error) => {
          console.error('Error exporting player:', error);
        });
    }
    else{
      this.floors[player.floor].entityManager.remove(player);
       delete this.players[socket.id];
    }
    delete this.sockets[socket.id];
  }

  handleInput(socket, action) {
    safely('Input', () => this.onInput(socket, action));
  }

  onInput(socket, action) {
    var player = this.players[socket.id];
    if (player) {
      this.earned.acted(player);
      player.reading = false;
      if(player.dead)
        return;
      // a direction, or { move: direction } for a key that was just pressed
      var pressed = action.move !== void 0;
      var direction = pressed ? action.move : action;
      if(Constants.DIRECTIONS_4.indexOf(direction) !== -1)
        player.queueMove(direction, pressed);
    }
  }

  handleSkillInput(socket, coords) {
    safely('SkillInput', () => this.onSkillInput(socket, coords));
  }

  onSkillInput(socket, coords) {
    var player = this.players[socket.id];
    if (player) {
      this.earned.acted(player);
      player.reading = false;
      if(player.dead)
        return;
      var mapCoords = player.hoverToTileCoords(coords.x, coords.y);
        // tile = this.floors[player.floor].map.get(mapCoords.x, mapCoords.y);
      player.queueSkill(mapCoords);
      // console.log(mapCoords);
    }
  }

  handleMouseMapInput(socket, coords) {
    safely('MouseMapInput', () => this.onMouseMapInput(socket, coords));
  }

  onMouseMapInput(socket, coords) {
    if(!Number.isFinite(coords.x) || !Number.isFinite(coords.y))
      return;
    var player = this.players[socket.id];
    if(player){
      this.earned.acted(player);
      player.reading = false;
      if (player.dead)
        return;
      var mapCoords = player.pixelToTileCoords(coords.x, coords.y),
          tile = this.floors[player.floor].map.get(mapCoords.x, mapCoords.y);
      if(!tile)
          return;
      if(mapCoords.x == player.x && mapCoords.y == player.y)
        return;
      var entity = this.floors[player.floor].entityManager.getFirst(mapCoords.x, mapCoords.y);
      if(entity){
        // in range and not player
        if(entity.type == 'player')
          return;
        var dist = getTileDistance(entity.x, entity.y, player.x, player.y);
        if ( dist <= player.weapon.range)
          player.queueAttack(entity);
        return;
      }
      var furniture = this.floors[player.floor].furnitureManager.getFirst(mapCoords.x, mapCoords.y);
      if(furniture){
        var dist = getTileDistance(furniture.x, furniture.y, player.x, player.y);
        if ( dist <= 1 && furniture.openable){
          // should be able to insta open things 
          player.open(furniture);
          return;
        }
        if ( dist <= player.weapon.range && furniture.attackable){
          player.queueAttack(furniture);
        }
        return;
      }
      // var item = this.itemManager.get(x, y);
      // if(item){
      //     result.push(item);
      // }
    }
  }

  handleMenuInput(socket, input) {
    safely('MenuInput', () => this.onMenuInput(socket, input));
  }

  onMenuInput(socket, input) {
    var player = this.players[socket.id];
    if(player){
      // a slot that isn't there, like the last of an item clicked twice
      var slots = {
        'use-inventory': player.inventory,
        'use-sell': player.inventory,
        'use-shop': this.shop,
        'fuse-skills': player.skills,
        'unfuse-skills': player.skills,
        'use-job': player.jobs,
        'use-outfit': player.outfits,
      }[input.type];
      if(slots && !(Number.isInteger(input.index) && slots[input.index]))
        return;
      switch(input.type){
        case 'looking-at': if(['none', 'inventory', 'shop', 'stats', 'skills', 'jobs', 'outfits'].includes(input.menu)) player.lookingAt = input.menu; return; // (watch.js)
        case 'sort-inventory-type': player.inventory = this.sortInventoryByKey(player.inventory, 'group');return;
        case 'sort-inventory-name': player.inventory = this.sortInventoryByKey(player.inventory, 'name'); return;
        case 'sort-inventory-rarity': player.inventory = this.sortInventoryByKey(player.inventory, 'rank'); return;
        case 'sort-jobs-name': player.jobs = sortArrayOfObjects(player.jobs, 'name'); return;
        case 'sort-outfits-name': player.outfits = sortArrayOfObjects(player.outfits, 'name'); return;
        case 'sort-stats-type': player.stats = sortArrayOfObjects(player.stats, 'group'); return;
        case 'sort-stats-name': player.stats = sortArrayOfObjects(player.stats, 'name'); return;
        case 'sort-stats-rarity': player.stats = sortArrayOfObjects(player.stats, 'rank'); return;
        case 'sort-skills-rarity': player.skills = sortArrayOfObjects(player.skills, 'rank'); return;
        case 'sort-skills-name': player.skills = sortArrayOfObjects(player.skills, 'name'); return;
        case 'use-inventory': this.playerUseItem(player, input.index, socket); return;
        case 'use-shop': this.playerBuyItem(player, input.index, socket); return;
        case 'use-sell': this.playerSellItem(player, input.index, socket, input.all); return;
        case 'fuse-skills': this.playerFuseSkill(player, input.index, socket); return;
        case 'unfuse-skills': this.playerUnfuseSkill(player, input.index, socket); return;
        case 'use-job': this.playerChangeJob(player, input.index, socket); return;
        case 'use-outfit': this.playerChangeOutfit(player, input.index, socket); return;
        case 'travel-look': socket.emit(Constants.MSG_TYPES.TRAVEL, travel.look(player)); return;
        case 'travel-go': this.playerTravel(player, input, socket); return;
        case 'smith-look': socket.emit(Constants.MSG_TYPES.SMITH, { list: smith.look(this, player) }); return;
        case 'smith-work': this.playerSmith(player, input, socket); return;
        case 'up-stat': this.playerIncreaseStat(player, input.stat); return;
        case 'reset-stats': this.playerResetStats(player, socket); return;
        case 'respawn': this.playerRespawn(player); return;
      }
    }
  }

  effectUpdates(effectLayer){
    for(var x = effectLayer.width - 1; x >= 0; x--){
      for(var y = effectLayer.height - 1; y >= 0; y--){
          var val = effectLayer.get(x, y);
          if(val){
            if(val.cd > 0)
              val.cd--;
            else
              effectLayer.remove(x, y);
          }
      }
    }
  }

  // the game moves TICK_RATE times a second (server.js), and then everyone's told what changed
  game_update(){
    var _this = this;
    Object.values(_this.players).forEach(player => safely('Move', () => player.takeNextMove()));
    Object.values(_this.players).filter(player => player.travel).forEach(player => safely('Travel', () => {
      const why = travel.carryOn(_this, player);
      const socket = _this.sockets[player.socketId];
      if(why && socket)
        socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'map', message: '- ' + why + ' -'});
    }));
    _this.busyFloors().forEach(floor => {
      floor.entityManager.update();
      _this.effectUpdates(floor.smashLayer);
      _this.effectUpdates(floor.damageLayer);
      floor.furnitureManager.update();
      floor.map.update();
    });
    _this.update();
  }

  update() {
    // Calculate time elapsed
    const now = Date.now();
    const dt = (now - this.lastUpdateTime) / 1000;
    this.lastUpdateTime = now;

    // this.entityManager.update();


    // Update each player
    // Object.keys(this.sockets).forEach(playerID => {
    //   const player = this.players[playerID];
    //   player.update();
    // });

    // Check if any players are dead
    // Object.keys(this.sockets).forEach(playerID => {
    //   const socket = this.sockets[playerID];
    //   const player = this.players[playerID];
    //   if (player.hp <= 0) {

    //     // player.sprite = 'tombstone.png';
    //     // bro idk about this
    //     // this.removeAndUpdatePlayer(socket);
    //   }
    // });

    // the shop and the list of players are the same for everybody, so they're only put together once
    const shop = this.serializeShop(), playerList = this.serializePlayerList();
    this.sameForAll = { shop, playerList, texts: { shop: JSON.stringify(shop), playerList: JSON.stringify(playerList) } };
    const watched = this.watching && this.watching.due(); // (watch.js)
    Object.keys(this.sockets).forEach(playerID => {
      const player = this.players[playerID];
      if(!player)
        return;
      const update = this.createUpdate(player);
      this.sendChanges(this.sockets[playerID], update);
      if(watched)
        this.watching.pass(player, update);
    });
    this.sameForAll = null;
  }

  // Only what's different from what this page already has goes out, and nothing if nothing is. The page keeps the rest
  // (client/state.js). The player's own things are compared one by one, since their position changes far more than their bag
  sendChanges(socket, update) {
    const sent = socket.sent || (socket.sent = {});
    const changed = (parts, prefix) => {
      const out = {};
      Object.keys(parts).forEach(key => {
        const value = parts[key] === undefined ? null : parts[key];
        const text = this.sameForAll && this.sameForAll.texts[key] && this.sameForAll[key] === value ? this.sameForAll.texts[key] : JSON.stringify(value);
        if(sent[prefix + key] === text)
          return;
        sent[prefix + key] = text;
        out[key] = value;
      });
      return Object.keys(out).length ? out : null;
    };
    const { t, player, ...rest } = update;
    const out = changed(rest, '') || {};
    const own = changed(player, 'player.');
    if(own)
      out.player = own;
    if(Object.keys(out).length)
      socket.emit(Constants.MSG_TYPES.GAME_UPDATE, { t, ...out });
  }

  // the same until they change floors or their luck does
  dropsFor(player) {
    const key = player.floor + ' ' + player.luck;
    if(player.dropsKey !== key){
      player.dropsKey = key;
      player.drops = dropsOn(this.floors[player.floor], player.luck);
    }
    return player.drops;
  }

  createUpdate(player) {
    // serializing all layers
    var floorNumber = player.floor;
    let tileLayer = this.floors[floorNumber].map.serializeMapAt(player.x, player.y);
    var base = [...Array(Constants.RENDER_SIZE)].map(e => Array(Constants.RENDER_SIZE));
    let furnitureLayer = this.floors[floorNumber].furnitureManager.serializeObjectsAt(player.x, player.y, base);
    let itemLayer = this.floors[floorNumber].itemManager.serializeObjectsAt(player.x, player.y, furnitureLayer);
    let spriteLayer = this.floors[floorNumber].entityManager.serializeObjectsAt(player.x, player.y, itemLayer);
    let smashLayer = this.serializeSmashLayerAt(floorNumber, player.x, player.y);
    let damageLayer = this.serializeDamageLayerAt(floorNumber, player.x, player.y);

    return {
      t: Date.now(),
      player: player.serializeForUpdate(),
      floor: floorNumber,
      map: tileLayer,
      sprites: spriteLayer,
      drops: this.dropsFor(player),
      smash: smashLayer,
      damage: damageLayer,
      shop: this.sameForAll ? this.sameForAll.shop : this.serializeShop(),
      playerList: this.sameForAll ? this.sameForAll.playerList : this.serializePlayerList(),
    };
  }
}

module.exports = Game;
