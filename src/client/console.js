
function wrapStr(str, color){
    var style = '';
    if(typeof color === 'string'){
        style = ' style="color:' + color + '"';
    }
    return '<span' + style + '>' + str + '</span>';
}

// an item's name, where the number in 'Sunset Sabre (12)' says Floor 12 when it's pointed at or tapped
export function itemName(item){
    return item.name.replace(/\((\d+)\)/, '<span class="floor-tip" data-tip="Floor $1">($1)</span>');
}
export function wrap(obj){
    return wrapStr(itemName(obj), obj.color);
}
