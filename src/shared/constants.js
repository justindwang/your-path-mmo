const { COLORS, findNthTile } = require('./util');
const { power, healing } = require('./power');

const { TICK_RATE } = require('./tick');

module.exports = Object.freeze({
  PLAYER_MAX_HP: 20,
  PLAYER_MAX_MP: 10,

  MAP_SIZE: 25,
  RENDER_SIZE: 10,
  TILE_SIZE: 60,
  TICK_RATE,
  DEFAULT_CD: 20,
  CRATES_PER_FLOOR: 2,
  CRATE_REFILL_MS: 2 * 60 * 1000, // a floor with fewer than that gets one more crate this often
  ART_VERSION: 4, // goes up when a drawing in shared/art.js changes, so nobody keeps seeing the old one
  BOSS_RETURN_MS: 3 * 60 * 1000, // a beaten boss is back after this
  BOSS_NEEDED_MS: 20 * 1000, // or after this, when somebody there still has to beat it to go on (server/gate.js)
  EMPTY_FLOOR_MS: 5 * 60 * 1000, // a generated floor nobody's on is let go after this, and comes back with a new layout
  MELEE_GUARD: 0.3, // how much less it hurts with a weapon of range 1 in hand
  MONSTER_REFILL_MS: 2000, // a floor below its monsterTarget gets one more monster this often

  MSG_TYPES: {
    NEW_PLAYER: 'new_player',
    GAME_UPDATE: 'update',
    LOG_MESSAGE: 'log_message',
    INPUT: 'input',
    MOUSE_MAP_INPUT: 'mouse_map_input',
    MENU_INPUT: 'menu_input',
    SKILL_INPUT: 'skill_input',
    AUTHENTICATE: 'authenticate',
    AUTHENTICATED: 'authenticated',
    LINK: 'link',
    GUEST: 'guest',
    RESPAWN: 'respawn',
    SMITH: 'smith',
    TRAVEL: 'travel',
    WATCH: 'watch', // somebody looking on (server/watch.js)
  },
  MAP_CHAR_TO_TYPE: {
    '#': 'wall',
    '.': 'floor',
    'x': 'exit'
  },
  FLOOR_DATA: {
    1: {
        name: 'Rolling Meadows',
        monsterTarget: 40,
        entities: {
          '.': 0.747,
          'b': 0.2,
          's': 0.05,
          '-': 0.001,
          'g': 0.002,
        },
        entitySpawner: {
          slime: 0.96,
          goober: 0.04,
        },
        furnitureSpawner: {
          bush: 0.995, 
          crate: 0.005,
        },
        floorBgColor: COLORS.green,
        wallBgColor: COLORS.light_brown,
        entityCharToType: {
            s: 'slime',
            g: 'goober'},
        furnitureCharToType: {
            b: 'bush',
            '+': 'door',
            '-': 'crate',},
        itemsCharToType: {},
        crateLoot: {
            F: 0.4,
            E: 0.3,
            D: 0.25,
            C: 0.05
        }
    },
    2: {
        name: 'Verdant Forest',
        monsterTarget: 30,
        entities: {
            '.': 0.649,
            'm': 0.2,
            'T': 0.1,
            'w': 0.035,
            'o': 0.015,
            '-': 0.001
        },
        entitySpawner: {
          wolf: 0.7,
          mole: 0.3,
        },
        furnitureSpawner: {
          leaf_pile: 0.664, 
          oak_tree: 0.332,
          crate: 0.004,
        },
        floorBgColor: COLORS.forest_green,
        wallBgColor: COLORS.oak_brown,  
        entityCharToType: {
            w: 'wolf',
            o: 'mole',},
        furnitureCharToType: {
            m: 'leaf_pile',
            '+': 'door',
            T: 'oak_tree',
            '-': 'crate',},
        itemsCharToType: {},
        crateLoot: {
            F: 0.4,
            E: 0.3,
            D: 0.25,
            C: 0.05
        }
    },
    3: {
        name: 'Goblin Caverns',
        monsterTarget: 30,
        entities: {
            '.': 0.593,
            'g': 0.05,
            'b': 0.15,
            'm': 0.1,
            'w': 0.1,
            's': 0.005,
            'k': 0.001,
            '-': 0.001
        },
        entitySpawner: {
          goblin: 0.995,
          goblin_king: 0.005,
        },
        furnitureSpawner: {
          boulder: 0.421,
          mud: 0.28,
          puddle: 0.294,
          crate: 0.005,
        },
        floorBgColor: COLORS.cave_floor,
        wallBgColor: COLORS.cave_wall,
        entityCharToType: {
            g: 'goblin',
            k: 'goblin_king',},
        furnitureCharToType: {
            b: 'boulder',
            '+': 'door',
            m: 'mud',
            w: 'puddle',
            '-': 'crate',},
        itemsCharToType: {
            s: 'mushroom',
        },
        crateLoot: {
            F: 0.4,
            E: 0.3,
            D: 0.25,
            C: 0.05
        }
    },
    4: {
        name: 'Salty Flats',
        monsterTarget: 30,
        entities: {
            '.': 0.649,
            'r': 0.035,
            'f': 0.015,
            's': 0.15,
            'g': 0.15,
            '-': 0.001
        },
        entitySpawner: {
          rock_snail: 0.7,
          flamingo: 0.3,
        },
        furnitureSpawner: {
          salt: 0.5,
          gravel: 0.495,
          crate: 0.005,
        },
        floorBgColor: COLORS.salt_floor,
        wallBgColor: COLORS.salt_wall,
        entityCharToType: {
            r: 'rock_snail',
            f: 'flamingo',},
        furnitureCharToType: {
            s: 'salt',
            '+': 'door',
            g: 'gravel',
            '-': 'crate',},
        itemsCharToType: {},
        crateLoot: {
            F: 0.2,
            E: 0.4,
            D: 0.3,
            C: 0.1
        }
    },
  },
  ENTITY_TYPES: {
    slime: {
        name: 'Slime',
        sprite: 'slime.png',
        consoleColor: COLORS.blue,
  
        maxTurnsWithoutStumble: 3,
        hp: 10,
        hpMax: 10,
        strength: 1,
        exp: 2,
        aggroRange: 0,
        initialize: function() {
            // this.weapon = new RL.Item(this.game, 'goo');
            // this.applyWeaponStats(this.weapon);
            // RL.Actions.Resolvable.add(this, 'attack');
  
            // RL.Actions.Performable.add(this, 'attack');
  
        },
        loot: {
            nothing: 0.5,
            monster_shard: 0.5,
        },
    },
    goober: {
      name: 'Goober',
      sprite: 'goober.png',

      maxTurnsWithoutStumble: 2,
      hp: 30,
      hpMax: 30,
      strength: 4,
      exp: 5,
      aggroRange: 0,
      initialize: function() {
          // this.weapon = new RL.Item(this.game, 'goo');
          // this.applyWeaponStats(this.weapon);
          // RL.Actions.Resolvable.add(this, 'attack');

          // RL.Actions.Performable.add(this, 'attack');

      },
      loot: {
          monster_shard: 0.6,
          bouncy_skill_scroll: 0.4,
      },
  },
    wolf: {
      name: 'Wolf',
      sprite: 'wolf.png',
      consoleColor: COLORS.dark_gray,
      maxTurnsWithoutStumble: 10,
      hp: 30,
      hpMax: 30,
      strength: 3,
      exp: 10,
      aggroRange: 2,
      initialize: function() {
          // this.weapon = new RL.Item(this.game, 'wolf_fang');
          // this.applyWeaponStats(this.weapon);
          // RL.Actions.Resolvable.add(this, 'attack');

          // RL.Actions.Performable.add(this, 'attack');
      },
      loot: {
          nothing: 0.445,
          monster_shard: 0.45,
          wolf_fang: 0.1,
          chomp_skill_scroll: 0.005,
      },
    },
    goblin: {
      name: 'Goblin',
      sprite: 'goblin.png',
      consoleColor: COLORS.green,
      maxTurnsWithoutStumble: 15,
      hp: 50,
      hpMax: 50,
      strength: 5,
      exp: 20,
      aggroRange: 3,
      initialize: function() {
          // this.weapon = new RL.Item(this.game, 'rusty_dagger');
          // RL.Actions.Resolvable.add(this, 'attack');

          // RL.Actions.Performable.add(this, 'attack');
      },
      loot: {
          nothing: 0.5,
          monster_shard: 0.3,
          rusty_dagger: 0.15,
          coin_stash: 0.05
      },
    },
    goblin_king: {
      name: 'Goblin King',
      sprite: 'goblin_king.png',
      consoleColor: COLORS.dark_green,
      maxTurnsWithoutStumble: 10,
      hp: 100,
      hpMax: 100,
      strength: 10,
      exp: 100,
      aggroRange: 0,
      initialize: function() {
          // this.weapon = new RL.Item(this.game, 'kings_resent');
          // RL.Actions.Resolvable.add(this, 'attack');

          // RL.Actions.Performable.add(this, 'attack');
      },
      loot: {
          kings_resent: 0.5,
          coin_stash: 0.5
      },
    },
    rock_snail: {
        name: 'Rock Snail',
        sprite: 'rock_snail.png',
        consoleColor: COLORS.green,
        maxTurnsWithoutStumble: 2,
        hp: 60,
        hpMax: 60,
        strength: 10,
        exp: 40,
        aggroRange: 1,
        initialize: function() {
            // this.weapon = new RL.Item(this.game, 'rusty_dagger');
            // RL.Actions.Resolvable.add(this, 'attack');
  
            // RL.Actions.Performable.add(this, 'attack');
        },
        loot: {
            nothing: 0.21,
            coin_stash: 0.07,
            monster_shard: 0.7,
            rock_armor_skill_scroll: 0.02,
        },
      },
    mole: {
        name: 'Mole',
        sprite: 'gen/mole-stone.svg',
        consoleColor: COLORS.gray,
        maxTurnsWithoutStumble: 5,
        hp: 45,
        hpMax: 45,
        strength: 2,
        exp: 12,
        maxMoveCd: 30,
        loot: {
            nothing: 0.48,
            monster_shard: 0.5,
            tunnel_skill_scroll: 0.02,
        },
    },
    flamingo: {
        name: 'Flamingo',
        sprite: 'gen/flamingo-rose.svg',
        consoleColor: COLORS.red_alt,
        maxTurnsWithoutStumble: 10,
        hp: 45,
        hpMax: 45,
        strength: 12,
        exp: 35,
        maxMoveCd: 14,
        loot: {
            nothing: 0.305,
            coin_stash: 0.07,
            monster_shard: 0.6,
            salt_spray_skill_scroll: 0.02,
            haste_skill_scroll: 0.005,
        },
    },
  },
  FURNITURE_TYPES: {
    door: {
        name: 'Door',
        hp: 5,
        hpMax: 5,
        sprite: 'door.png',
        consoleColor: COLORS.yellow,
        passable: false,
        blocksLos: true,
        attackable: false,
        pushable: false,
        openable: true,
        mixins: ['door'],
        // init: function(){
        //     RL.Actions.Resolvable.add(this, 'open');
        //     RL.Actions.Resolvable.add(this, 'close');
        // }
    },
    crate: {
        name: 'Crate',
        hp: 5,
        hpMax: 5,
        sprite: 'crate.png',
        consoleColor: COLORS.yellow,
        pushable: false,
        passable: false,
        blocksLos: false,
        attackable: false,
        pushable: false,
        openable: true,
        // init: function(){
        //     RL.Actions.Resolvable.add(this, 'open');
        // }
    },
    // Added by rio
    bush: {
        name: 'Bush',
        hp: 1,
        hpMax: 1,
        sprite: 'bush.png',
        consoleColor: COLORS.green,
        pushable: true,
        passable: false,
        blocksLos: false,
        attackable: true,
        pushable: true,
        // init: function(){
        //     RL.Actions.Resolvable.add(this, 'push');
        //     RL.Actions.Resolvable.add(this, 'attack');
        // }
    },

    leaf_pile: {
        name: 'Leaf Pile',
        hp: 5,
        hpMax: 5,
        sprite: 'leaf_pile.png',
        consoleColor: COLORS.green,
        pushable: false,
        passable: true,
        blocksLos: false,
        attackable: true,
        pushable: false,
        // init: function(){
        //     RL.Actions.Resolvable.add(this, 'attack');
        // }
    },
    oak_tree:{
        name: 'Oak Tree',
        hp: 15,
        hpMax: 15,
        sprite: 'oak_tree.png',
        consoleColor: COLORS.golden_oak,
        pushable: false,
        passable: false,
        blocksLos: true,
        attackable: true,
        pushable: false,
        // init: function(){
        //     RL.Actions.Resolvable.add(this, 'attack');
        // }
    },
    boulder:{
        name: 'Boulder',
        hp: 30,
        hpMax: 30,
        sprite: 'boulder.png',
        consoleColor: COLORS.gray,
        pushable: false,
        passable: false,
        blocksLos: true,
        attackable: true,
        pushable: false,
        // init: function(){
        //     RL.Actions.Resolvable.add(this, 'attack');
        // }
    },
    mud:{
        name: 'Mud',
        hp: 1,
        hpMax: 1,
        sprite: 'mud.png',
        consoleColor: COLORS.brown,
        pushable: false,
        passable: true,
        blocksLos: false,
        attackable: true,
        pushable: false,
        // init: function(){
        // }
    },
    puddle:{
        name: 'Puddle',
        hp: 1,
        hpMax: 1,
        sprite: 'puddle.png',
        consoleColor: COLORS.dirty_water,
        pushable: false,
        passable: false,
        blocksLos: false,
        attackable: true,
        pushable: false,
        // init: function(){
        //     RL.Actions.Resolvable.add(this, 'attack');
        // }
    },
    salt:{
        name: 'Salt',
        hp: 50,
        hpMax: 50,
        sprite: 'salt.png',
        consoleColor: COLORS.dirty_water,
        pushable: false,
        passable: false,
        blocksLos: false,
        attackable: true,
        pushable: false,
        // init: function(){
        //     RL.Actions.Resolvable.add(this, 'attack');
        // }
    },
    gravel:{
        name: 'Gravel',
        hp: 1,
        hpMax: 1,
        sprite: 'gravel.png',
        consoleColor: COLORS.dirty_water,
        pushable: false,
        passable: true,
        blocksLos: false,
        attackable: true,
        pushable: false,
        // init: function(){
        //     RL.Actions.Resolvable.add(this, 'attack');
        // }
    },
    
  },
  OUTFIT_TYPES: {
    casual_hoodie: {
        name: 'Casual Hoodie',
        sprite: 'casual_hoodie.png',
        description: 'warm and comfy',
    },
    casual_blouse: {
        name: 'Casual Blouse',
        sprite: 'casual_blouse.png',
        description: 'comes with cute frills',
    },
    // assignable classes
    keikogi: {
        name: 'Keikogi',
        sprite: 'kendoka.png',
        description: 'made with simple fabrics',
    },
    hooded_cloak: {
        name: 'Hooded Cloak',
        sprite: 'ivory_reaper.png',
        description: 'mysterious but stylish',
    },
    floral_armor: {
        name: 'Floral Armor',
        sprite: 'flower_fighter.png',
        description: 'a sweet fragrance follows',
    },
    midnight_cloak: {
        name: 'Midnight Cloak',
        sprite: 'black_swordsman.png',
        description: 'just a little edgy',
    },
    daopao: {
        name: 'Daopao',
        sprite: 'archery_disciple.png',
        description: 'plain and respectful',
    },
    tiny_dress: {
        name: 'Tiny Dress',
        sprite: 'preschooler.png',
        description: 'handpicked with love',
    },
    patterned_kimono: {
        name: 'Patterned Kimono',
        sprite: 'kitsune.png',
        description: 'beautifully woven',
    },
    work_suit: {
        name: 'Work Suit',
        sprite: 'businessman.png',
        description: 'perfectly ironed',
    },
    lofty_dress: {
        name: 'Lofty Dress',
        sprite: 'battle_maid.png',
        description: 'orderly and spotless',
    },
    winged_robe: {
        name: 'Winged Robe',
        sprite: 'healer.png',
        description: 'soft as a feather',
    },
    winged_helm: {
        name: 'Winged Helm',
        sprite: 'valkyrie.png',
        description: 'worn by the brave',
    },
    autumn_dress: {
        name: 'Autumn Dress',
        sprite: 'enchantress.png',
        description: 'colorful and dazzling',
    },
    
    // base classes
    silver_armor: {
        name: 'Silver Armor',
        sprite: 'knight.png',
        description: 'basic protection',
    },
    cobalt_armor: {
        name: 'Cobalt Armor',
        sprite: 'knightess.png',
        description: 'basic protection',
    },
    trusty_chainmail: {
        name: 'Trusty Chainmail',
        sprite: 'warrior.png',
        description: 'capable of taking hits',
    },
    leather_chainmail: {
        name: 'Leather Chainmail',
        sprite: 'warrioress.png',
        description: 'capable of taking hits',
    },
    green_rags: {
        name: 'Green Rags',
        sprite: 'ranger.png',
        description: 'blends with the forest',
    },
    flowy_rags: {
        name: 'Flowy Rags',
        sprite: 'archeress.png',
        description: 'blends with the forest',
    },
    blue_robe: {
        name: 'Blue Robe',
        sprite: 'mage.png',
        description: 'a magician\'s staple',
    },
    purple_robe: {
        name: 'Purple Robe',
        sprite: 'sorceress.png',
        description: 'a magician\'s staple',
    },
    ninja_gear: {
        name: 'Ninja Gear',
        sprite: 'ninja.png',
        description: 'for hiding in shadows',
    },
    black_haori: {
        name: 'Black Haori',
        sprite: 'kunoichi.png',
        description: 'for hiding in shadows',
    },
  },
  TILE_TYPES: {
    floor: {
        name: 'Floor',
        color: COLORS.green,
        bgColor: COLORS.green,
        passable: true,
        blocksLos: false
    },
    wall: {
        name: 'Wall',
        color: COLORS.light_brown,
        bgColor: COLORS.light_brown,
        passable: false,
        blocksLos: true
    },
    exit: {
        name: 'Exit',
        bgColor: COLORS.green,
        sprite: 'exit.png',
        consoleColor: COLORS.red_alt,
        passable: true,
        blocksLos: false,
        // onEntityEnter: function(entity){
        //     // if(this.game.player !== entity)
        //     //     return;
        //     // this.game.console.logExitReached(entity);
        //     // var y_n_exit = {
        //     //     next_floor: ['Y'],
        //     //     same_floor: ['N'],};
        //     // this.game.input.addBindings(y_n_exit);
            

        // }
    }
  },
  // stat: what a job's skills hit with, if it's not Strength (power.js)
  JOB_TYPES: {
    // assignable classes
    kendoka: {
        name: 'Kendoka',
        sprite: 'kendoka.png',
        description: 'simple and steadfast',
        outfit: 'keikogi',
        skill: 'zen_strike',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    ivory_reaper: {
        name: 'Ivory Reaper',
        sprite: 'ivory_reaper.png',
        description: 'ominous and menacing',
        outfit: 'hooded_cloak',
        skill: 'final_cut',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    flower_fighter: {
        name: 'Flower Fighter',
        sprite: 'flower_fighter.png',
        description: 'graceful and vibrant',
        outfit: 'floral_armor',
        skill: 'photosynthesis',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    black_swordsman: {
        name: 'Black Swordsman',
        sprite: 'black_swordsman.png',
        description: 'skilled and battle-tested',
        outfit: 'midnight_cloak',
        skill: 'evade',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    archery_disciple: {
        name: 'Archery Disciple',
        sprite: 'archery_disciple.png',
        description: 'eager and sharp',
        outfit: 'daopao',
        stat: 'agility',
        skill: 'qi_shot',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    preschooler: {
        name: 'Preschooler',
        sprite: 'preschooler.png',
        description: 'playful and energetic',
        outfit: 'tiny_dress',
        skill: 'temper_tantrum',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    kitsune: {
        name: 'Kitsune',
        sprite: 'kitsune.png',
        description: 'mischievous and wise',
        outfit: 'patterned_kimono',
        stat: 'intelligence',
        skill: 'foxfire',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    businessman: {
        name: 'Businessman',
        sprite: 'businessman.png',
        description: 'hardworking and professional',
        outfit: 'work_suit',
        skill: 'cash_flow',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    battle_maid: {
        name: 'Battle Maid',
        sprite: 'battle_maid.png',
        description: 'reliable and thorough',
        outfit: 'lofty_dress',
        stat: 'agility',
        skill: 'clean_finish',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    healer: {
        name: 'Healer',
        sprite: 'healer.png',
        description: 'gentle and devoted',
        outfit: 'winged_robe',
        stat: 'intelligence',
        skill: 'blessing',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    valkyrie: {
        name: 'Valkyrie',
        sprite: 'valkyrie.png',
        description: 'proud and unwavering',
        outfit: 'winged_helm',
        skill: 'sky_spear',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    enchantress: {
        name: 'Enchantress',
        sprite: 'enchantress.png',
        description: 'mystical and alluring',
        outfit: 'autumn_dress',
        stat: 'intelligence',
        skill: 'embrace',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    
    // base classes
    knight: {
        name: 'Knight',
        sprite: 'knight.png',
        description: 'trustworthy and noble',
        outfit: 'silver_armor',
        skill: 'slash',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    knightess: {
        name: 'Knightess',
        sprite: 'knightess.png',
        description: 'fearless and gentle',
        outfit: 'cobalt_armor',
        skill: 'slash',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    warrior: {
        name: 'Warrior',
        sprite: 'warrior.png',
        description: 'cheerful and durable',
        outfit: 'trusty_chainmail',
        skill: 'smash',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    warrioress: {
        name: 'Warrioress',
        sprite: 'warrioress.png',
        description: 'brave and dependable',
        outfit: 'leather_chainmail',
        skill: 'smash',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    ranger: {
        name: 'Ranger',
        sprite: 'ranger.png',
        description: 'keen and accurate',
        outfit: 'green_rags',
        stat: 'agility',
        skill: 'far_shot',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    archeress: {
        name: 'Archeress',
        sprite: 'archeress.png',
        description: 'swift and majestic',
        outfit: 'flowy_rags',
        stat: 'agility',
        skill: 'far_shot',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    mage: {
        name: 'Mage',
        sprite: 'mage.png',
        description: 'witty and resourceful',
        outfit: 'blue_robe',
        stat: 'intelligence',
        skill: 'fireball',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    sorceress: {
        name: 'Sorceress',
        sprite: 'sorceress.png',
        description: 'young and curious',
        outfit: 'purple_robe',
        stat: 'intelligence',
        skill: 'fireball',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    ninja: {
        name: 'Ninja',
        sprite: 'ninja.png',
        description: 'silent and deadly',
        outfit: 'ninja_gear',
        stat: 'agility',
        skill: 'backstab',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
    kunoichi: {
        name: 'Kunoichi',
        sprite: 'kunoichi.png',
        description: 'patient and agile',
        outfit: 'black_haori',
        stat: 'agility',
        skill: 'backstab',
        equipEffect: function() {
        },
        unequipEffect: function(){
        },
    },
  },
  SKILL_TYPES: {
    // class skills
    zen_strike: {
        name: 'Zen Strike',
        adj: 'Zen',
        noun: 'Strike',
        sprite: 'skills/small/zen_strike.webp',
        rank: 'B',  
        description: '{power} medium-range damage',
        maxCd: TICK_RATE * 7,
        range: 2,
        mpCost: 20,
    },
    final_cut: {
        name: 'Final Cut',
        adj: 'Final',
        noun: 'Cut',
        sprite: 'skills/small/final_cut.webp',
        rank: 'S',
        description: '{power} close-range damage',
        maxCd: TICK_RATE * 15,
        range: 1,
        mpCost: 50,
    },
    photosynthesis: {
        name: 'Photosynthesis',
        adj: 'Sunny',
        noun: 'Light',
        sprite: 'skills/small/photosynthesis.webp',
        rank: 'A',
        description: 'Heals up to {healing} HP by light',
        maxCd: TICK_RATE * 10,
        mpCost: 25,
        // mpCost: 1,
        cast: function(player, coords) {
          // a tile no light reaches has nothing written down for it
          const [light] = this.game.floors[player.floor].lighting.get(player.x, player.y) || [0];
          player.heal(healing(this, player, Math.min(1, light / 100)));
        },
    },
    evade: {
        name: 'Evade',
        adj: 'Evading',
        noun: 'Evasion',
        sprite: 'skills/small/evade.webp',
        rank: 'C',
        description: 'Dodges the next attack',
        maxCd: TICK_RATE * 10,
        mpCost: 10,
        cast: function(player, coords) {
          player.dodges = 1;
        },
    },
    qi_shot: {
        name: 'Qi Shot',
        adj: 'Qi',
        noun: 'Shot',
        sprite: 'skills/small/qi_shot.webp',
        rank: 'S',
        description: '{power} + 300% Luck, range 2',
        maxCd: TICK_RATE * 10,
        share: 1.6,
        range: 2,
        mpCost: 40,
        cast: function(player, coords) {
            this.game.playerSkillAttack(player, coords, power(this, player) + player.luck * 3, this.range, this.splash, this.radial);
        },
    },
    temper_tantrum: {
        name: 'Temper Tantrum',
        adj: 'Temper',
        noun: 'Tantrum',
        sprite: 'skills/small/temper_tantrum.webp',
        rank: 'C',
        description: '0 to 2x {power} around you',
        maxCd: TICK_RATE * 7,
        targets: 2,
        range: 2,
        radial: true,
        mpCost: 10,
        cast: function(player, coords) {
            this.game.playerSkillAttack(player, coords, power(this, player, Math.random() * 2), this.range, this.splash, this.radial);
        },
    },
    foxfire: {
        name: 'Foxfire',
        adj: 'Fox',
        noun: 'Fires',
        sprite: 'skills/small/foxfire.webp',
        rank: 'A',
        description: '{power} splash, medium-range',
        maxCd: TICK_RATE * 10,
        targets: 1.5,
        range: 2,
        splash: true,
        mpCost: 35,
    },
    cash_flow: {
        name: 'Cash Flow',
        adj: 'Cashing',
        noun: 'Income',
        sprite: 'skills/small/cash_flow.webp',
        rank: 'B',
        description: 'Extra gold from a kill within 10s',
        maxCd: TICK_RATE * 10,
        duration: TICK_RATE * 10,
        mpCost: 20,
        cast: function(player, coords) {
          player.cashIn = this.duration;
        },
    },
    clean_finish: {
        name: 'Clean Finish',
        adj: 'Clean',
        noun: 'Finish',
        sprite: 'skills/small/clean_finish.webp',
        rank: 'A',
        description: '{power} close-range damage',
        maxCd: TICK_RATE * 12,
        range: 1,
        mpCost: 30,
    },
    embrace: {
        name: 'Embrace',
        adj: 'Embracing',
        noun: 'Embrace',
        sprite: 'skills/small/embrace.webp',
        rank: 'A',
        description: 'Medium-range 3 second stun',
        maxCd: TICK_RATE * 12,
        mpCost: 20,
        range: 2,
        duration: TICK_RATE * 3,
        cast: function(player, coords) {
          this.game.playerStunAttack(player, coords, this.duration, this.range);
        },
    },
    quick_heal: {
      name: 'Quick Heal',
      adj: 'Healing',
      noun: 'Heal',
      sprite: 'gen/skill-quickheal.svg',
      rank: 'E',
      description: 'Heals {healing} HP',
      maxCd: TICK_RATE * 10,
      least: 10,
      mpCost: 10,
      cast: function(player, coords) {
        player.heal(healing(this, player));
      },
      
  },
    // test skills
    // pancake_torch: {
    //     name: 'Pancake Torch',
    //     sprite: 'evade',
    //     rank: 'B',
    //     description: 'Heals half of one\'s HP immediately',
    //     mpCost: 20,
    //     performEffect: function() {
    //         this.game.player.heal(Math.floor(this.game.player.hpMax/2));
    //     },
        
    // },
    // powerbuff_gorl: {
    //     name: 'Powerbuff Gorl',
    //     sprite: 'evade',
    //     rank: 'B',
    //     description: 'Increases strength stat by 1~10',
    //     mpCost: 20,
    //     performEffect: function() {
    //         this.game.player.statChange('strength', RL.Util.random(1,10));
    //     },
    // },
    // on hit passives
    vampiric: {
        name: 'Vampiric',
        adj: 'Vampiric',
        noun: 'Vampire',
        sprite: 'gen/skill-vampiric.svg',
        rank: 'C',
        description: 'Passive: hits may heal 2% HP',
        passive: true,
        // performOnHit: function() {
        //     if(RL.Util.random(0,1)==1){
        //         this.game.player.hp += 1;
        //         if(this.game.player.hp > this.game.player.hpMax)
        //             this.game.player.hp = this.game.player.hpMax;
        //         RL.Util.arrFind(this.game.menu.stats, 'hp_healed').incrementBy(1);
        //     }
        // },
        onHit: function(player, target) {
          if(Math.random() < 0.1)
            player.heal(Math.ceil(player.hpMax * 0.02));
        },
    },
    // intuition: {
    //     name: 'Intuition',
    //     sprite: 'intuition',
    //     rank: 'C',
    //     description: 'Passive - Chance to restore 1 mp on hit',
    //     mpCost: 0,
    //     passive: true,
    //     performOnHit: function() {
    //         if(RL.Util.random(0,1)==1){
    //             this.game.player.mp += 1;
    //             if(this.game.player.mp > this.game.player.mpMax)
    //                 this.game.player.mp = this.game.player.mpMax;
    //             RL.Util.arrFind(this.game.menu.stats, 'mp_restored').incrementBy(1);
    //         }
    //     },
    // },
    // golden_touch: {
    //     name: 'Golden Touch',
    //     sprite: 'golden_touch',
    //     rank: 'C',
    //     description: 'Passive - Chance to earn 1 gold on hit',
    //     mpCost: 0,
    //     passive: true,
    //     performOnHit: function() {
    //         if(RL.Util.random(0,1)==1){
    //             this.game.player.gold += 1;
    //             RL.Util.arrFind(this.game.menu.stats, 'gold_earned').incrementBy(1);
    //         }
    //     },
    // },
    // base skills
    slash: {
        name: 'Slash',
        adj: 'Slashing',
        noun: 'Slash',
        sprite: 'gen/skill-slash.svg',
        rank: 'F',
        description: '{power} close-range damage',
        maxCd: TICK_RATE * 2,
        least: 15,
        range: 1,
        mpCost: 2,
    },
    smash: {
        name: 'Smash',
        adj: 'Smashing',
        noun: 'Smash',
        sprite: 'gen/skill-smash.svg',
        rank: 'F',
        description: '{power} to all around you',
        maxCd: TICK_RATE * 2,
        targets: 1.5,
        least: 10,
        range: 1,
        radial: true,
        mpCost: 2,
    },
    far_shot: {
        name: 'Far Shot',
        adj: 'Far',
        noun: 'Shot',
        sprite: 'gen/skill-farshot.svg',
        rank: 'F',
        description: '{power} medium-range damage',
        maxCd: TICK_RATE * 2,
        least: 13,
        range: 2,
        mpCost: 2,
    },
    fireball: {
        name: 'Fireball',
        adj: 'Flaming',
        noun: 'Fireball',
        sprite: 'gen/skill-fireball.svg',
        rank: 'F',
        description: '{power} splash, medium-range',
        maxCd: TICK_RATE * 2,
        targets: 1.5,
        least: 10,
        range: 2,
        splash: true,
        mpCost: 2,
    },
    backstab: {
        name: 'Backstab',
        adj: 'Flanking',
        noun: 'Backstab',
        sprite: 'gen/skill-backstab.svg',
        rank: 'F',
        description: '{power} close-range damage',
        maxCd: TICK_RATE * 3,
        least: 20,
        range: 1,
        mpCost: 2,
    },
    haste: {
      name: 'Haste',
      adj: 'Hasty',
      noun: 'Haste',
      sprite: 'gen/skill-haste.svg',
      rank: 'E',
      description: 'Move and attack faster for 5s',
      maxCd: TICK_RATE * 10,
      duration: TICK_RATE * 5,
      mpCost: 5,
      cast: function(player, coords) {
        player.hurry(this.duration);
      }
    },
    //
    bouncy: {
      name: 'Bouncy',
      adj: 'Bouncy',
      noun: 'Bounce',
      sprite: 'gen/skill-bouncy.svg',
      rank: 'F',
      description: 'Does nothing',
      quickens: true,
      maxCd: TICK_RATE * 0.5,
      range: 1,
      mpCost: 5,
      cast: function(player, coords) {
        return;
      }
    },
    tunnel: {
      name: 'Tunnel',
      adj: 'Tunneling',
      noun: 'Tunnel',
      sprite: 'gen/skill-tunnel.svg',
      rank: 'F',
      description: 'Tunnels 2 tiles away',
      maxCd: TICK_RATE * 5,
      range: 1,
      mpCost: 5,
      cast: function(player, coords) {
        var dest = findNthTile(player.x, player.y, coords.x, coords.y, 2);
        if(this.game.entityCanMoveTo(player, player.floor, dest.x, dest.y,)){
          this.game.floors[player.floor].entityManager.move(dest.x, dest.y, player);
        }
      }
    },
    rock_armor: {
      name: 'Rock Armor',
      adj: 'Rock',
      noun: 'Armor',
      sprite: 'gen/skill-rockarmor.svg',
      rank: 'F',
      description: 'Light shielding for 5 seconds',
      maxCd: TICK_RATE * 10,
      range: 1,
      mpCost: 5,
      cast: function(player, coords) {
        player.damageReduction += 0.1;
        setTimeout(
          function() {
            player.damageReduction -= 0.1;
          }, 5000);
      }
    },
    salt_spray: {
      name: 'Salt Spray',
      adj: 'Salty',
      noun: 'Spray',
      sprite: 'gen/skill-saltspray.svg',
      rank: 'F',
      description: '{power} splash, medium-range',
      maxCd: TICK_RATE * 1,
      targets: 1.5,
      least: 10,
      range: 2,
      splash: true,
      mpCost: 2,
  },
    chomp: {
      name: 'Chomp',
      adj: 'Vicious',
      noun: 'Chomp',
      sprite: 'gen/skill-chomp.svg',
      rank: 'F',
      description: '{power} close-range damage',
      maxCd: TICK_RATE * 3,
      least: 35,
      range: 1,
      mpCost: 5,
  },

    // fillin spells to cover ranks
    // slice: {
    //     name: 'Slice',
    //     sprite: 'slice.png',
    //     rank: 'E',
    //     description: 'Deal 100% Agi and Str Dmg (Range: 1)',
    //     mpCost: 5,
    //     performEffect: function() {
    //         this.game.player.skillAttack(this, this.game.player.strength + this.game.player.agility, 1);
    //     },
    // },
    // triple_shot: {
    //     name: 'Triple Shot',
    //     sprite: 'evade',
    //     rank: 'D',
    //     description: 'Deal 50% Luck Dmg (Range: 2, Targets: 3)',
    //     mpCost: 8,
    //     performEffect: function() {
    //         this.game.player.multiSkillAttack(this, Math.ceil(this.game.player.luck * 0.5), 2, 3);
    //     },
    // },
    // shockwave: {
    //     name: 'Shockwave',
    //     rank: 'C',
    //     description: 'Deal 150% Vit Dmg (Range: 3)',
    //     mpCost: 12,
    //     performEffect: function() {
    //         this.game.player.selfAoeSkillAttack(this, Math.ceil(this.game.player.vitality * 1.5), 3);
    //     },
    // },
    // lightning_bolt: {
    //     name: 'Lightning Bolt',
    //     sprite: 'evade',
    //     rank: 'A',
    //     description: 'Deal 200% Int Dmg (Range: 3)',
    //     mpCost: 30,
    //     performEffect: function() {
    //         this.game.player.skillAttack(this, Math.ceil(this.game.player.intelligence * 2), 3);
    //     },
    // },
    // D skills, all from scrolls
    feral_claw: {
        name: 'Feral Claw',
        adj: 'Feral',
        noun: 'Claw',
        sprite: 'gen/skill-feralclaw.svg',
        rank: 'D',
        description: '3 close swipes, {power} each',
        maxCd: TICK_RATE * 4,
        range: 1,
        hits: 3,
        mpCost: 6,
        cast: function(player, coords) {
            for(var i = 0; i < this.hits; i++)
                this.game.playerSkillAttack(player, coords, power(this, player), this.range, this.splash, this.radial);
        },
    },
    triple_shot: {
        name: 'Triple Shot',
        adj: 'Triple',
        noun: 'Volley',
        sprite: 'gen/skill-tripleshot.svg',
        rank: 'D',
        description: '{power} to the 3 nearest',
        maxCd: TICK_RATE * 4,
        most: 3,
        range: 2,
        targets: 2,
        mpCost: 6,
        cast: function(player, coords) {
            this.game.playerMultiAttack(player, power(this, player), this.range, this.most);
        },
    },
    golden_touch: {
        name: 'Golden Touch',
        adj: 'Golden',
        noun: 'Touch',
        sprite: 'skills/small/golden_touch.webp',
        rank: 'D',
        description: 'Passive: attacks may drop gold',
        passive: true,
        onHit: function(player, target, bySkill) {
          if(!bySkill && Math.random() < 0.02)
            player.earnGold(player.killGold());
        },
    },
    intuition: {
        name: 'Intuition',
        adj: 'Intuitive',
        noun: 'Mind',
        sprite: 'skills/small/intuition.webp',
        rank: 'D',
        description: 'Passive: attacks may restore MP',
        passive: true,
        onHit: function(player, target, bySkill) {
          if(!bySkill && Math.random() < 0.05)
            player.restoreMp(Math.ceil(player.mpMax * 0.05));
        },
    },
    // the healer's and the valkyrie's
    blessing: {
        name: 'Blessing',
        adj: 'Blessed',
        noun: 'Blessing',
        sprite: 'gen/skill-blessing.svg',
        rank: 'C',
        description: 'Heals {healing} HP to all nearby',
        maxCd: TICK_RATE * 10,
        friends: true,
        range: 2,
        mpCost: 10,
        cast: function(player, coords) {
            this.game.playersNear(player, this.range).forEach(p => p.heal(healing(this, p)));
        },
    },
    sky_spear: {
        name: 'Sky Spear',
        adj: 'Soaring',
        noun: 'Spear',
        sprite: 'gen/skill-skyspear.svg',
        rank: 'B',
        description: '{power} in a 3 tile line',
        maxCd: TICK_RATE * 8,
        targets: 1.5,
        range: 3,
        mpCost: 20,
        cast: function(player, coords) {
            this.game.playerLineAttack(player, coords, power(this, player), this.range);
        },
    },
    burst_blade: {
        name: 'Burst Blade',
        adj: 'Burst',
        noun: 'Blade',
        sprite: 'gen/skill-burstblade.svg',
        rank: 'S',
        description: '{power} close-range damage',
        maxCd: TICK_RATE * 10,
        range: 1,
        mpCost: 100,
    },
    
  },
  DIRS: {
		"4": [
			[ 0, -1],
			[ 1,  0],
			[ 0,  1],
			[-1,  0]
		],
		"8": [
			[ 0, -1],
			[ 1, -1],
			[ 1,  0],
			[ 1,  1],
			[ 0,  1],
			[-1,  1],
			[-1,  0],
			[-1, -1]
		],
		"6": [
			[-1, -1],
			[ 1, -1],
			[ 2,  0],
			[ 1,  1],
			[-1,  1],
			[-2,  0]
		]
	},
  DIRECTIONS_4: [
    'up',
    'down',
    'left',
    'right'
  ],
  KEY_BINDINGS: {
    up: ['↑', 'W'],
    down: ['↓', 'S'],
    left: ['←', 'A'],
    right: ['→', 'D'],
    skill: ['E'],
    // skill: ['R'],
  },
  KEYCODE_BINDINGS: {
    37: "left",
    38: "up",
    39: "right",
    40: "down",
    65: "left",
    68: "right",
    69: "skill",
    // 82: "skill",
    83: "down",
    87: "up",
  }
});
