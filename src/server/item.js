const { merge, mapRankToColor, selectRandomElement, arrFind } = require('../shared/util');
const Constants = require('../shared/constants');
const { deepItem } = require('./depths');
const { worked, readType } = require('./smith');
const Job = require('./job');
const Outfit = require('./outfit');
const Skill = require('./skill');

var makeHealingItem = function(obj){
    return merge(obj, Defaults.healing);
};

var makeMpRecoveryItem = function(obj){
    return merge(obj, Defaults.mp_recovery);
};

var makeWeapon = function(obj){
    return merge(obj, Defaults.weapon);
};

// the jobs somebody doesn't have yet
var jobsLeft = function(player){
    return Object.keys(Constants.JOB_TYPES).filter(type => type != player.job.type && !arrFind(player.jobs, 'type', type));
};

var makeMaterial = function(obj){
    return merge(obj, Defaults.material);
};
var makeSpecialItem = function(obj){
    return merge(obj, Defaults.special);
};
var makeSkillScroll = function(obj){
    return merge(obj, Defaults.skill_scroll);
};
var makeMiscItem = function(obj){
    return merge(obj, Defaults.misc);
};

var Defaults = {
    healing: {
        group: 'healing',
        getConsoleName: function(){
            return {
                name: this.name,
                color: this.color
            };
        },
        getStats: function(){
            return 'Heals ' + this.healAmount + ' HP' + (this.healShare ? ' or ' + Math.round(this.healShare * 100) + '%' : '');
        },
    },
    mp_recovery: {
        group: 'mp_recovery',
        getConsoleName: function(){
            return {
                name: this.name,
                color: this.color
            };
        },
        getStats: function(){
            return 'Recovers ' + this.healAmount + ' MP';
        },
    },
    skill_scroll: {
        group: 'skill_scroll',
        attachTo: function(entity){
            // this.game.console.logAddToInventory(entity, this);
            // this.game.menu.addToInventory(this);
            // RL.Util.arrFind(this.game.menu.stats, 'skill_scrolls_obtained').increment();
        },
        getConsoleName: function(){
            return {
                name: this.name,
                rank: this.rank,
                stats: this.getStats(),
                color: this.color,
                sprite: this.sprite,
            };
        },
        getStats: function(){
            var skill = Constants.SKILL_TYPES[this.skillType];
            return 'Teaches ' + this.skillName + (skill.passive ? ', always on' : ', uses ' + skill.mpCost + ' MP');
        },
    },
    weapon: {
        group: 'weapon',
        attachTo: function(entity){
            // this.game.console.logAddToInventory(entity, this);
            // this.game.menu.addToInventory(this);
            // RL.Util.arrFind(this.game.menu.stats, 'weapons_collected').increment();
        },
        getConsoleName: function(){
            return {
                name: this.name,
                rank: this.rank,
                stats: this.getStats(),
                range: this.range,
                color: this.color,
                sprite: this.sprite,
            };
        },
        getStats: function(){
            var msg = '';
            if(this.stat1){
                if(this.stat1Modifier >= 0)
                    msg += '+';
                else
                    msg += '-';
                msg += this.stat1Modifier + ' ' + this.stat1;
            }
            if(this.stat2){
                msg += ', ';
                if(this.stat2Modifier >= 0)
                    msg += '+';
                else
                    msg += '-';
                msg += this.stat2Modifier + ' ' + this.stat2;
            }
            if(this.stat3){
                msg += ', ';
                if(this.stat3Modifier >= 0)
                    msg += '+';
                else
                    msg += '-';
                msg += this.stat3Modifier + ' ' + this.stat3;
            }
            return msg;
        },
    },
    material: {
        group: 'material',
        // sprite: 'material.png',
        getStats: function(){
            return 'Material';
        },
        getConsoleName: function(){
            return {
                name: this.name,
                stats: this.getStats(),
                color: this.color
            };
        },
    },
    special: {
        group: 'special',
        unsellable: 'true',
        // sprite: 'material.png',
        getConsoleName: function(){
            return {
                name: this.name,
                stats: this.getStats(),
                color: this.color
            };
        },
    },
    misc: {
        group: 'misc',
        getConsoleName: function(){
            return {
                name: this.name,
                stats: this.getStats(),
                color: this.color
            };
        },
    },
};

// scrolls for skills that aren't any job's, in their skill's rank. They sell for half of this
const SCROLL_COST = { F: 50, E: 200, D: 600, C: 2000, S: 20000 };
const SCROLLS = ['haste', 'quick_heal', 'tunnel', 'rock_armor', 'salt_spray', 'feral_claw', 'triple_shot', 'golden_touch', 'intuition', 'vampiric', 'burst_blade'];
const scrolls = (types) => Object.fromEntries(types.map((type) => {
    const { name, rank } = Constants.SKILL_TYPES[type];
    return [type + '_skill_scroll', makeSkillScroll({ name: 'Skill Scroll', skillName: name, skillType: type, sprite: 'skill_scroll' + rank + '.png', rank: rank, cost: SCROLL_COST[rank] })];
}));

var ITEM_TYPES = {
    // revive items
    soulstone: {
        group: 'revive',
        name: 'Soulstone',
        sprite: 'soulstone.png',
        rank: 'B',
        healAmount: 1,
        cost: 5000,
        getStats: function(){
            return 'Revives players with 1 HP';
        },
    },
    // healing items
    tiny_hp_potion: makeHealingItem({
        name: 'Tiny HP Potion',
        sprite: 'hp_potion.png',
        rank: 'F',
        healAmount: 10,
        cost: 10,
    }),
    tiny_mp_potion: makeMpRecoveryItem({
        name: 'Tiny MP Potion',
        sprite: 'mp_potion.png',
        rank: 'F',
        healAmount: 5,
        cost: 10,
    }),
    mushroom: makeHealingItem({
        name: 'Mushroom',
        sprite: 'mushroom.png',
        rank: 'F',
        healAmount: 3,
        cost: 5,
    }),
    hp_potion: makeHealingItem({
        name: 'HP Potion',
        sprite: 'hp_potion.png',
        rank: 'E',
        healAmount: 100,
        healShare: 0.15,
        cost: 75,
    }),
    big_hp_potion: makeHealingItem({
        name: 'Big HP Potion',
        sprite: 'hp_potion.png',
        rank: 'C',
        healAmount: 500,
        healShare: 0.35,
        cost: 300,
    }),
    great_hp_potion: makeHealingItem({
        name: 'Great HP Potion',
        sprite: 'hp_potion.png',
        rank: 'A',
        healAmount: 2000,
        healShare: 0.6,
        cost: 1000,
    }),
    mp_potion: makeMpRecoveryItem({
        name: 'MP Potion',
        sprite: 'mp_potion.png',
        rank: 'E',
        healAmount: 30,
        cost: 75,
    }),
    big_mp_potion: makeMpRecoveryItem({
        name: 'Big MP Potion',
        sprite: 'mp_potion.png',
        rank: 'C',
        healAmount: 120,
        cost: 300,
    }),

    // enemy weapons
    // goo: makeWeapon({
    //     name: 'Goo',
    //     sprite: 'slime_goo.png',
    //     rank: 'F',
    //     stat1: 'Str',
    //     stat1Modifier: 1,
    //     range: 1,
    //     cost: 10,
    // }),
    wolf_fang: makeWeapon({
        name: 'Wolf Fang',
        sprite: 'wolf_fang.png',
        rank: 'E',
        stat1: 'Str',
        stat2: 'Agi',
        stat1Modifier: 2,
        stat2Modifier: 2,
        range: 1,
        cost: 110,
    }),
    rusty_dagger: makeWeapon({
        name: 'Rusty Dagger',
        sprite: 'rusty_dagger.png',
        rank: 'F',
        stat1: 'Agi',
        stat1Modifier: 1,
        range: 1,
        cost: 10,
    }),
    kings_resent: makeWeapon({
        name: 'King\'s Resent',
        sprite: 'kings_resent.png',
        rank: 'C',
        stat1: 'Str',
        stat2: 'Vit',
        stat1Modifier: 10,
        stat2Modifier: 5,
        range: 1,
        sells: 500,
        cost: 1000,
    }),

    // melee weapons
    fists: makeWeapon({
        name: 'Fists',
        sprite: 'fists.png',
        rank: 'F',
        // stat1: 'Str',
        // stat1Modifier: 0,
        range: 1,
        cost: 5,
    }),
    wooden_sword: makeWeapon({
        name: 'Wooden Sword',
        sprite: 'wooden_sword.png',
        rank: 'F',
        stat1: 'Str',
        stat1Modifier: 2,
        range: 1,
        cost: 20,
    }),
    wooden_shield: makeWeapon({
        name: 'Wooden Shield',
        sprite: 'wooden_shield.png',
        rank: 'F',
        stat1: 'Vit',
        stat1Modifier: 2,
        range: 1,
        cost: 20,
    }),

    copper_dagger: makeWeapon({
        name: 'Copper Dagger',
        sprite: 'copper_dagger.png',
        rank: 'F',
        stat1: 'Str',
        stat1Modifier: 1,
        stat2: 'Agi',
        stat2Modifier: 1,
        range: 1,
        cost: 20,
    }),

    // ranged weapons
    sharp_rock: makeWeapon({
        name: 'Sharp Rock',
        sprite: 'sharp_rock.png',
        rank: 'F',
        stat1: 'Str',
        stat2: 'Luck',
        stat1Modifier: 1,
        stat2Modifier: 1,
        range: 2,
        cost: 20,
    }),

    javelin: makeWeapon({
        name: 'Javelin',
        sprite: 'javelin.png',
        rank: 'F',
        stat1: 'Luck',
        stat1Modifier: 2,
        range: 2,
        cost: 20,
    }),

    nails: makeWeapon({
        name: 'Nails',
        sprite: 'nails.png',
        rank: 'F',
        stat1: 'Agi',
        stat1Modifier: 1,
        range: 3,
        cost: 20,
    }),

    twig: makeWeapon({
        name: 'Twig',
        sprite: 'twig.png',
        rank: 'F',
        stat1: 'Int',
        stat1Modifier: 2,
        range: 2,
        cost: 20,
    }),

    // material
    monster_shard: makeMaterial({
        name: 'Monster Shard',
        sprite: 'monster_shard.png',
        rank: 'F',
        cost: 20,
    }),

    slime_goo: makeMaterial({
        name: 'Slime Goo',
        sprite: 'slime_goo.png',
        rank: 'F',
        cost: 10,
    }),

    wolf_fur: makeMaterial({
        name: 'Wolf Fur',
        sprite: 'wolf_fur.png',
        rank: 'F',
        cost: 50,
    }),

    coin_stash: makeMaterial({
        name: 'Coin Stash',
        sprite: 'coin_stash.png',
        rank: 'E',
        cost: 200,
    }),

    // skill scrolls
    bouncy_skill_scroll: makeSkillScroll({
        name: 'Skill Scroll',
        skillName: 'Bouncy',
        skillType: 'bouncy',
        sprite: 'skill_scrollF.png',
        rank: 'F',
        cost: 50,
    }),
    chomp_skill_scroll: makeSkillScroll({
        name: 'Skill Scroll',
        skillName: 'Chomp',
        skillType: 'chomp',
        sprite: 'skill_scrollE.png',
        rank: 'E',
        cost: 200,
    }),
    ...scrolls(SCROLLS),
    // misc items
    job_change_ticket: makeMiscItem({
        name: 'Job Change Ticket',
        sprite: 'job_change_ticket.png',
        rank: 'S',
        cost: 1000,
        getStats: function(){
            return 'Assigns a new job';
        },
        performUse: function(player, socket){
            // only a job they don't have yet. With every one of them, the ticket stays in the bag
            var pool = jobsLeft(player);
            if(!pool.length){
                socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'inventory', message: '- You already have every job -'});
                return false;
            }
            var newJob = new Job(selectRandomElement(pool));
            player.jobs.push(newJob);
            var newOutfit = new Outfit(newJob.outfit);
            player.outfits.push(newOutfit);
            if(!arrFind(player.skills, 'type', newJob.skill)){
                player.skills.push(new Skill(this.game, newJob.skill));
            }
            socket.emit(Constants.MSG_TYPES.LOG_MESSAGE, {type:'inventory', message: '- ' +newJob.name+ ' added to jobs -<br>- '+ newOutfit.name + ' added to outfits -'});
        },
    }),
    // special items
    ascension_crystal: makeSpecialItem({
        name: 'Ascension Crystal',
        sprite: 'ascension_crystal.png',
        rank: 'A',
        cost: 0,
        getStats: function(){
            return 'For traversing floors';
        },
        performUse: function(player, socket){
            // trying floors on your own machine goes past the bosses (readyToTry in game.js)
            if(process.env.YOURPATH_TRY)
                this.game.playerChangeFloor(player, player.floor + 1);
            else
                this.game.playerClimb(player);
        },
    }),

    descension_crystal: makeSpecialItem({
        name: 'Descension Crystal',
        sprite: 'descension_crystal.png',
        rank: 'A',
        cost: 0,
        getStats: function(){
            return 'For traversing floors';
        },
        performUse: function(player, socket){
            this.game.playerChangeFloor(player, player.floor - 1);
        },
    }),

    // fillin rank items
    stinger: makeWeapon({
        name: 'Stinger',
        sprite: 'stinger.png',
        rank: 'D',
        stat1: 'Str',
        stat1Modifier: 5,
        stat2: 'Agi',
        stat2Modifier: 2,
        range: 1,
        cost: 500,
    }),
    secret_rocks: makeMaterial({
        name: 'Secret Rocks',
        rank: 'B',
        cost: 2000,
    }),
    desolation: makeWeapon({
        name: 'Desolation',
        sprite: 'desolation.png',
        rank: 'B',
        stat1: 'Vit',
        stat1Modifier: 75,
        stat2: 'Str',
        stat2Modifier: 10,
        range: 1,
        sells: 1000,
        cost: 2000,
    }),
    // The big four's prices come from what each earns, measured with a bot at level 15 on floors 1 to 6 and level 25 on floors 7 to 12:
    // about two hours of the gold it brings in beyond King's Resent, with the first six floors and the best floor it can farm counting
    // the same. Reach is worth a lot there, since it's less walking between monsters. `sells` is what a shop gives for one
    whip_of_fortune: makeWeapon({
        name: 'Whip of Fortune',
        sprite: 'whip_of_fortune.png',
        rank: 'A',
        stat1: 'Str',
        stat1Modifier: 100,
        stat2: 'Int',
        stat2Modifier: 50,
        range: 3,
        sells: 2500,
        cost: 41000,
    }),
    barans_blades: makeWeapon({
        name: 'Baran\'s Blades',
        sprite: 'barans_blades.png',
        rank: 'S',
        stat1: 'Str',
        stat1Modifier: 220,
        stat2: 'Agi',
        stat2Modifier: 100,
        range: 1,
        sells: 5000,
        cost: 86000,
    }),
    excalibur: makeWeapon({
        name: 'Excalibur',
        sprite: 'excalibur.png',
        rank: 'S',
        stat1: 'Str',
        stat1Modifier: 400,
        range: 1,
        sells: 7500,
        cost: 47000,
    }),
    heavens_arrow: makeWeapon({
        name: 'Heaven\'s Arrow',
        sprite: 'heavens_arrow.png',
        rank: 'S',
        stat1: 'Str',
        stat1Modifier: 50,
        range: 5,
        sells: 7500,
        cost: 30000,
    }),
}

class Item {
    constructor(game, type, x, y) {
        this.game = game;
        this.x = x;
        this.y = y;
        this.rank = 'F';
        this.cost = 0;

        this.stat1 = null;
        this.stat2 = null;
        this.stat3 = null;

        this.stat1Modifier = null;
        this.stat2Modifier = null;
        this.stat3Modifier =  null;

        this.range = null;
        this.healAmount = null;

        this.unsellable = false;

        this.type = type;
        // a weapon the blacksmith has worked on is the plain one, with better numbers (smith.js)
        const forged = readType(type);
        const plain = ITEM_TYPES[forged.plain] || deepItem(forged.plain);
        merge(this, plain && forged.plain !== type ? worked(plain, forged) : plain);
        this.color = mapRankToColor(this.rank);
    }
    // what a shop gives for it
    sellPrice(){
        return this.sells || Math.floor(this.cost / 2);
    }
    // what it heals somebody with this much HP: its number, or its share of theirs if that's more
    healsFor(hpMax){
        return Math.max(this.healAmount, Math.floor(hpMax * (this.healShare || 0)));
    }
    canAttachTo(entity){
        return entity.type == 'player';
    }
    attachTo(entity){
        // this.game.console.logAddToInventory(entity, this);
        // this.game.addToInventory(entity, this);
    }
    getClass(){
        return 'item';
    }

    // for map building
    serializeForUpdate(){
        return {
            sprite: this.sprite,
        };
    }
    // for rendering menu ui
    serializeForMenuUpdate(amount){
        return {
            name: this.name,
            sprite: this.sprite,
            color: this.color,
            rank: this.rank,
            cost: this.cost,
            sells: this.sellPrice(),
            group: this.group,
            range: this.range,
            stats: this.getStats(),
            amount: amount,
            unsellable: this.unsellable,
        };
    }
}
module.exports = {Item: Item, ITEM_TYPES: ITEM_TYPES, jobsLeft};