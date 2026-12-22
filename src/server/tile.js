const { merge, fromString, interpolate, toRGB } = require('../shared/util');
const Constants = require('../shared/constants');

const BLOOD = [120, 25, 25];
const MOST_BLOOD = 0.4; // how much of a tile's color blood can be

class Tile {
    constructor(type, x, y) {
      this.type = type;
      this.x = x;
      this.y = y;
      var typeData = Constants.TILE_TYPES[type];
      this.sprite = null;
      this.blood = 0;
      this.maxBlood = 0.7;
      merge(this, typeData);
    }

    // the floor's own color, with no blood on it
    clean(color){
        this.cleanColor = this.bgColor = color;
        this.blood = 0;
    }

    // always mixed from the clean floor, so a long fight on one spot stops at a stain instead of turning it all red
    applyBlood(){
        this.blood = Math.min(this.blood, this.maxBlood);
        if(this.blood > 0 && this.cleanColor)
            this.bgColor = toRGB(interpolate(fromString(this.cleanColor), BLOOD, this.blood / this.maxBlood * MOST_BLOOD).map(Math.round));
    }

    serializeForUpdate() {
        if(this.sprite){
            return {
                bgColor: this.bgColor,
                sprite: this.sprite,
            };
        }
        else{
            return {
                bgColor: this.bgColor
            };
        }
    }
}
module.exports = Tile;