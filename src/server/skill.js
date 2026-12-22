const Constants = require('../shared/constants');
const { merge, mapRankToColor } = require('../shared/util');
const { power, says } = require('../shared/power');

class Skill {
    constructor(game, type) {
        this.game = game;
        this.type = type;
        this.radial = false;
        this.splash = false;
        this.passive = false;
        this.duration = 0;
        this.maxCd = 0;

        var skillData = Constants.SKILL_TYPES[type];
        merge(this, skillData);
        this.description = this.description.replace('{power}', says(this));
        this.color = mapRankToColor(this.rank);
    }
    serializeForMenuUpdate(){
        return {
            name: this.name,
            sprite: this.sprite,
            color: this.color,
            rank: this.rank,
            mpCost: this.mpCost,
            description: this.description,
        };
    }
    cast(player, coords){
        this.game.playerSkillAttack(player, coords, power(this, player), this.range, this.splash, this.radial);
    }
}
module.exports = Skill;