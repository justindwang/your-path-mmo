const Constants = require('../shared/constants');
const { skillTicks } = require('../shared/stats');
const { serializeArray, sortedArrayOfObjectsCopy, mapRankToColor } = require('../shared/util');
const Skill = require('./skill');

class FusedSkill {
    constructor(player){
        this.player = player;
        this.list = [];
        this.name = null;
        this.mpCost = null;
        this.rank = null;
        this.color = null;
        this.currCd = 0;
        this.fromCd = 0; // what it started counting down from, for the circle on the icon
        this.maxCd = 0;
    }

    add(skill){
        // one of each: the same skill twice would cast twice for one cost
        this.list = this.list.filter((s) => s.type !== skill.type);
        this.list.push(skill);
        if(this.list.length > this.player.skillSlots)
            this.list.shift();
        var sortedFusedSkill = sortedArrayOfObjectsCopy(this.list, 'rank');
        if (sortedFusedSkill.length > 1)
            this.name = sortedFusedSkill[1].adj + ' ' + sortedFusedSkill[0].noun;
        else
            this.name = sortedFusedSkill[0].name;
        
        this.mpCost = this.totalMp();
        this.rank = this.averageRank();
        this.maxCd = this.longestCd();
        this.color = mapRankToColor(this.rank);
    }
    // without that one: as if the others had been picked
    drop(type){
        const rest = this.list.filter((s) => s.type !== type);
        this.list = [];
        this.name = this.mpCost = this.rank = this.color = null;
        this.maxCd = this.currCd = 0;
        rest.forEach((s) => this.add(s));
    }
    averageRank() {
        const rankMapping = { F: 1, E: 2, D: 3, C: 4, B: 5, A: 6, S: 7 };
        const reverseRankMapping = { 1: 'F', 2: 'E', 3: 'D', 4: 'C', 5: 'B', 6: 'A', 7: 'S' };
        const rankSum = this.list.reduce((sum, skill) => sum + rankMapping[skill.rank], 0);
        return reverseRankMapping[Math.round(rankSum / this.list.length)];
    }
    totalMp() {
        if (this.list.length === 0) {
          return 0;
        }
        var actives = this.getActiveSkills();
        if(actives.length == 0)
            return 0;
        const manaSum = actives.reduce((sum, skill) => sum + skill.mpCost, 0);
        return manaSum;
    }
    longestCd() {
        if (this.list.length === 0) {
          return 0;
        }
        var actives = this.getActiveSkills();
        if(actives.length == 0)
            return 0;
        return Math.max(...actives.map((skill) => skill.maxCd));
    }
    cast(coords) {
        for(var i = 0; i < this.list.length; i++){
            if(!this.list[i].passive)
                this.list[i].cast(this.player, coords);
        }
    }
    performOnHits(target, bySkill){
        for(var i = 0; i < this.list.length; i++){
            if(this.list[i].onHit)
                this.list[i].onHit(this.player, target, bySkill);
        }
    }
    serializeForMenuUpdate(){
        return {
            name: this.name,
            list: serializeArray(this.list),
            rank: this.rank,
            color: this.color,
            mpCost: this.mpCost,
            cd: Math.round(skillTicks(this.maxCd, this.player.intelligence) / Constants.TICK_RATE * 10) / 10, // rounding to 1 decimal place
            currCd: this.currCd,
            fromCd: this.fromCd,
            maxCd: this.maxCd,
        };
    }
    load(fusedSkillString){
        var arr = JSON.parse(fusedSkillString);
        for(var s = 0; s < arr.length; s++){
            this.add(new Skill(this.player.game, arr[s]));
        }
    }
    getActiveSkills(){
        var lis = [];
        for(var i = 0; i < this.list.length; i++){
            if(!this.list[i].passive)
                lis.push(this.list[i]);
        }
        return lis;
    }
}
module.exports = FusedSkill;