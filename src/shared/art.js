// Pictures drawn by code, for the floors made by code (server/depths.js). A picture is a shape and a color:
// 'gen/bat-frost.svg' is the bat in frost colors. They follow the slime's look: flat colors, no outlines, the left side
// in shade, pill eyes and a small smile. Weapons follow the other weapons instead: thick black lines and sparkles.

// main: the body, extra: ears, wings, shells, glow: eyes and the light parts
const PALETTES = {
  ember: { main: '#f58a5b', extra: '#ffd27a', glow: '#fff1d6' },
  frost: { main: '#8fd3f4', extra: '#e3f4ff', glow: '#ffffff' },
  spore: { main: '#b98be0', extra: '#f7b6d2', glow: '#fff0fa' },
  dune: { main: '#8fc97a', extra: '#ffcf8a', glow: '#fff8dc' },
  crypt: { main: '#7d82b8', extra: '#c9b8f0', glow: '#ffe9a8' },
  crystal: { main: '#5fc9b8', extra: '#c5f5e6', glow: '#ffffff' },
};
const INK = '#2f2b3d';

const parse = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + parse(a).map((v, i) => Math.round(v + (parse(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const dark = (c, t = 0.18) => mix(c, '#3a2f6b', t);
const light = (c, t = 0.3) => mix(c, '#ffffff', t);

const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const oval = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
const pill = (x, y, w, h, fill) => `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${w / 2}" fill="${fill}"/>`;
const flip = inner => `<g transform="matrix(-1 0 0 1 512 0)">${inner}</g>`;
const both = inner => inner + flip(inner);
// a shape in shade, with its lit side laid over it
const lit = (id, d, color, over) => `<clipPath id="${id}"><path d="${d}"/></clipPath>${path(d, dark(color))}<g clip-path="url(#${id})">${over}</g>`;
const smile = (x, y, w = 22) => line(`M${x - w} ${y} Q${x} ${y + w * 1.3} ${x + w} ${y}`, INK, 14);
const face = (y, p, gap = 105, x = 268) => pill(x - gap, y, 24, 50, p.glow) + pill(x + gap, y, 24, 50, p.glow) + smile(x, y + 12);
const star = (x, y, r, fill) => path(`M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z`, fill);

const DOME = 'M58 356 C58 236 146 150 256 150 C366 150 454 240 454 356 C454 432 438 464 380 471 C300 480 204 480 130 467 C76 460 58 430 58 356Z';

const MONSTERS = {
  // a slime with a flame on its head
  flamelet: p => path('M256 20 C300 72 350 104 336 176 C326 220 186 220 176 172 C168 132 206 126 208 84 C232 96 246 66 256 20Z', p.extra)
    + path('M262 96 C284 124 304 142 296 182 C288 204 226 204 220 178 C216 154 244 146 262 96Z', light(p.extra, 0.6))
    + lit('b', DOME, p.main, oval(330, 330, 196, 210, light(p.main, 0.12)))
    + face(318, p),
  bat: p => both(path('M170 250 C120 150 60 130 8 150 C28 190 26 220 14 262 C46 252 66 266 78 300 C102 284 128 292 146 326Z', dark(p.extra, 0.12))
      + line('M150 270 C110 210 70 176 20 158 M150 286 C126 262 104 262 80 294', dark(p.extra, 0.32), 9)
      + path('M150 190 C130 120 136 80 150 58 C190 76 222 112 232 160Z', dark(p.main))
      + path('M166 172 C152 130 154 106 160 90 C186 106 204 128 212 156Z', p.extra))
    + lit('b', 'M112 290 C112 200 176 142 256 142 C336 142 400 200 400 290 C400 384 336 440 256 440 C176 440 112 384 112 290Z', p.main, oval(312, 290, 158, 180, light(p.main, 0.12)))
    + face(276, p, 74)
    + path('M238 306 L250 306 L244 326Z', '#ffffff') + path('M286 306 L298 306 L292 326Z', '#ffffff')
    + both(path('M196 430 L228 438 L216 466 L204 452 L190 460Z', dark(p.main, 0.35))),
  // a mushroom that walks
  sporeling: p => both(path('M166 440 C150 460 150 482 176 484 L226 484 C234 470 230 452 220 440Z', dark(p.glow, 0.3)))
    + lit('b', 'M150 286 C140 370 140 420 168 446 C200 470 312 470 344 446 C372 420 372 370 362 286Z', p.glow, oval(300, 370, 118, 150, p.glow))
    + pill(204, 358, 22, 46, INK) + pill(308, 358, 22, 46, INK) + smile(256, 372, 18)
    + oval(174, 396, 22, 13, p.extra) + oval(338, 396, 22, 13, p.extra)
    + lit('c', 'M36 262 C36 130 140 44 256 44 C372 44 476 130 476 262 C476 306 440 316 392 312 C300 304 212 304 120 312 C72 316 36 306 36 262Z', p.main,
      oval(330, 170, 246, 190, light(p.main, 0.12)) + oval(170, 150, 40, 32, p.extra) + oval(300, 108, 50, 34, p.extra) + oval(396, 214, 42, 36, p.extra) + oval(246, 226, 34, 24, p.extra) + oval(96, 250, 28, 24, p.extra)),
  prickle: p => both(path('M116 300 C60 306 40 270 44 222 C46 190 92 190 94 222 C94 246 104 250 130 248Z', dark(p.main)))
    + lit('b', 'M112 232 C112 130 170 64 256 64 C342 64 400 130 400 232 L400 400 C400 456 366 476 256 476 C146 476 112 456 112 400Z', p.main,
      oval(326, 280, 178, 250, light(p.main, 0.12)) + line('M190 96 C166 180 166 380 188 470 M326 96 C350 180 350 380 324 470', dark(p.main, 0.1), 10))
    + face(270, p, 78)
    + line('M150 180 l-14 -10 M256 150 l0 -18 M362 180 l14 -10 M148 390 l-16 6 M256 400 l0 16 M366 390 l16 6 M214 210 l-6 -12 M304 210 l6 -12', p.glow, 9)
    + [0, 72, 144, 216, 288].map(a => `<g transform="rotate(${a} 256 62)">${oval(256, 34, 20, 28, p.extra)}</g>`).join('') + oval(256, 62, 17, 17, dark(p.extra, 0.3)),
  ghost: p => lit('b', 'M86 250 C86 126 160 46 256 46 C352 46 426 126 426 250 L426 440 C426 478 392 480 372 448 C352 418 330 424 314 452 C296 484 262 484 246 452 C230 422 206 420 188 450 C168 482 86 490 86 430Z', p.extra,
      oval(330, 250, 194, 260, light(p.extra, 0.35)))
    + pill(190, 226, 34, 62, INK) + pill(322, 226, 34, 62, INK) + oval(196, 210, 8, 11, '#ffffff') + oval(328, 210, 8, 11, '#ffffff')
    + oval(256, 292, 20, 25, INK) + oval(148, 280, 26, 15, '#f7a9c4', 'opacity=".75"') + oval(364, 280, 26, 15, '#f7a9c4', 'opacity=".75"')
    + both(path('M92 300 C56 300 34 326 40 352 C60 362 84 354 100 344Z', dark(p.extra, 0.1))),
  // a boulder with crystals on its back
  golem: p => path('M120 210 L92 96 L150 42 L200 90 L206 190Z', p.extra) + path('M150 42 L200 90 L206 190 L158 190Z', dark(p.extra, 0.2))
    + path('M296 190 L306 60 L356 14 L408 80 L396 220Z', p.extra) + path('M356 14 L408 80 L396 220 L350 200Z', dark(p.extra, 0.2))
    + path('M206 176 L220 96 L256 66 L290 104 L296 180Z', light(p.extra, 0.5))
    + path('M36 330 L96 296 L120 420 L78 462 L30 430Z', dark(p.main, 0.3)) + path('M476 330 L416 296 L392 420 L434 462 L482 430Z', p.main)
    + path('M92 260 L160 168 L350 160 L428 250 L420 420 L360 476 L150 476 L88 420Z', dark(p.main, 0.2))
    + path('M176 262 L230 168 L350 160 L428 250 L420 420 L360 476 L214 476 L170 420Z', p.main)
    + path('M230 168 L350 160 L428 250 L300 226Z', light(p.main, 0.25))
    + face(330, p, 74, 296),
};

// Bosses are the floor's own monster with a crown and a bad mood, like the Goblin King is a goblin
const HEAD = { flamelet: 120, bat: 130, sporeling: 40, prickle: 50, ghost: 40, golem: 74 };
const BROW = { flamelet: [268, 270, 105], bat: [268, 230, 74], sporeling: [256, 316, 52], prickle: [268, 222, 78], ghost: [256, 176, 66], golem: [296, 284, 74] };
const crowned = (shape, p) => {
  const [x, y, gap] = BROW[shape];
  const c = HEAD[shape];
  return `<g transform="translate(26 62) scale(.9)">${MONSTERS[shape](p)}${line(`M${x - gap - 26} ${y - 12} L${x - gap + 24} ${y + 10} M${x + gap + 26} ${y - 12} L${x + gap - 24} ${y + 10}`, INK, 16)}</g>`
    + `<g transform="translate(0 ${Math.max(0, c * 0.9 - 26)})">`
    + path('M150 128 L128 28 L196 78 L256 4 L316 78 L384 28 L362 128Z', '#ffc93c') + path('M150 128 L128 28 L196 78 L214 128Z', '#f2a922')
    + path('M150 118 L362 118 L358 146 L154 146Z', '#e08e1b')
    + oval(256, 96, 16, 20, '#ef5b6b') + oval(128, 28, 13, 13, '#ef5b6b') + oval(384, 28, 13, 13, '#ef5b6b') + '</g>';
};

const THINGS = {
  crystal: p => path('M96 460 L64 300 L122 226 L180 300 L190 460Z', dark(p.extra, 0.22)) + path('M122 226 L180 300 L190 460 L136 460Z', p.extra)
    + path('M330 460 L336 290 L396 214 L452 300 L424 460Z', dark(p.main, 0.12)) + path('M396 214 L452 300 L424 460 L388 460Z', dark(p.main, 0.3))
    + path('M166 470 L150 170 L252 40 L356 170 L346 470Z', p.main) + path('M252 40 L356 170 L346 470 L256 470Z', dark(p.main)) + path('M150 170 L252 40 L256 200Z', light(p.main, 0.45)),
  deadtree: p => { const c = mix(p.main, '#6b4a3c', 0.72); return path('M214 476 C226 380 220 330 196 282 L96 220 L88 130 L118 128 L128 200 L200 240 L196 90 L226 60 L246 96 L252 236 L330 170 L336 84 L368 84 L366 162 L432 150 L438 176 L362 204 L284 292 C284 352 292 410 308 476Z', c)
    + path('M252 236 L330 170 L336 84 L368 84 L366 162 L432 150 L438 176 L362 204 L284 292 C284 352 292 410 308 476 L262 476 C258 400 262 330 252 236Z', dark(c)) + star(118, 90, 26, p.extra) + star(400, 112, 22, p.extra); },
  shrooms: p => pill(170, 392, 62, 150, light(p.glow, 0.2)) + pill(344, 412, 50, 116, dark(p.glow, 0.14))
    + lit('b', 'M50 330 C50 226 110 160 172 160 C234 160 292 226 292 330 C240 348 100 348 50 330Z', p.main, oval(208, 270, 118, 130, light(p.main, 0.12)) + oval(150, 226, 24, 18, p.extra) + oval(226, 284, 28, 20, p.extra))
    + lit('c', 'M250 374 C250 306 296 262 346 262 C398 262 442 306 442 374 C400 388 292 388 250 374Z', p.extra, oval(374, 330, 86, 80, light(p.extra, 0.35))),
  rubble: p => { const c = mix(p.main, '#8a8598', 0.6); return path('M40 440 L70 350 L140 316 L206 360 L214 440Z', dark(c)) + path('M140 316 L206 360 L214 440 L130 440Z', c)
    + path('M250 440 L262 300 L330 246 L424 290 L456 440Z', c) + path('M330 246 L424 290 L456 440 L356 440Z', dark(c)) + path('M262 300 L330 246 L350 330Z', light(c)); },
  grave: p => { const c = mix(p.main, '#a9aec4', 0.6); return lit('b', 'M120 450 L120 210 C120 120 180 70 256 70 C332 70 392 120 392 210 L392 450Z', c, `<rect x="190" y="60" width="220" height="400" fill="${light(c, 0.15)}"/>`)
    + line('M256 170 L256 290 M206 212 L306 212', dark(c, 0.45), 24) + line('M330 330 l22 34 l-16 30', dark(c, 0.4), 9) + path('M70 436 L442 436 C462 436 462 474 442 474 L70 474 C50 474 50 436 70 436Z', mix(p.main, '#5b7a58', 0.6)); },
  patch: p => oval(256, 330, 200, 74, dark(p.main, 0.3)) + oval(272, 322, 168, 56, p.main) + oval(300, 312, 92, 26, light(p.main, 0.4)) + oval(110, 240, 18, 14, p.main) + oval(398, 226, 24, 18, dark(p.main)),
};

// weapons are drawn upright and then leaned over, with the lines on top
const drawn = (d, fill) => `<path d="${d}" fill="${fill}" stroke="#000" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"/>`;
const sparkle = (x, y, r, fill) => star(x, y, r, fill).replace('/>', ' stroke="#000" stroke-width="12" stroke-linejoin="round"/>');
const leaning = inner => `<g transform="translate(12 26) scale(.88) rotate(45 256 256)">${inner}</g>`;
const WEAPONS = {
  sabre: p => leaning(drawn('M226 350 L214 110 C222 40 262 -12 306 -30 C296 20 306 60 302 120 L288 350Z', p.main) + path('M262 340 L262 90 C268 40 282 10 296 -10 C290 40 296 80 292 120 L280 340Z', light(p.main, 0.5))
    + drawn('M172 350 C200 336 314 336 342 350 L334 384 C306 374 208 374 180 384Z', p.extra) + drawn('M236 384 L278 384 L278 500 L236 500Z', '#7a5a4a') + line('M240 416 L274 404 M240 450 L274 438', '#000', 11) + drawn('M257 496 m-28 14 a28 28 0 1 0 56 0 a28 28 0 1 0 -56 0', p.extra))
    + sparkle(120, 150, 40, p.glow) + sparkle(400, 400, 30, p.glow),
  hammer: p => leaning(drawn('M236 130 L276 130 L276 530 L236 530Z', '#a9744f') + line('M240 440 L272 424 M240 480 L272 464', '#000', 11)
    + drawn('M120 0 L392 0 L412 40 L412 130 L392 170 L120 170 L100 130 L100 40Z', p.main) + path('M300 12 L386 12 L402 44 L402 126 L386 158 L300 158Z', dark(p.main, 0.25)) + drawn('M214 -8 L298 -8 L298 178 L214 178Z', p.extra))
    + sparkle(110, 130, 36, p.glow) + sparkle(420, 380, 28, p.glow),
  staff: p => leaning(drawn('M240 130 L272 130 L268 548 L244 548Z', '#8a6250') + drawn('M196 100 C214 128 230 138 256 138 C282 138 298 128 316 100 L300 176 L212 176Z', p.extra)
    + drawn('M256 -60 L316 24 L256 122 L196 24Z', p.main) + path('M256 -38 L256 100 L210 24Z', light(p.main, 0.55)))
    + sparkle(130, 170, 38, p.glow) + sparkle(390, 330, 26, p.glow),
};

// 'gen/bat-frost.svg' or 'gen/king-bat-frost.svg' -> the picture, or nothing if there's no such one
function draw(name) {
  const found = /^gen\/(king-)?([a-z]+)-([a-z]+)\.svg$/.exec(name);
  if (!found) return null;
  const [, king, shape, color] = found;
  const p = Object.prototype.hasOwnProperty.call(PALETTES, color) && PALETTES[color];
  const has = set => Object.prototype.hasOwnProperty.call(set, shape);
  if (!p || (king && !has(MONSTERS))) return null;
  const inner = king ? crowned(shape, p) : has(MONSTERS) ? MONSTERS[shape](p) : has(THINGS) ? THINGS[shape](p) : has(WEAPONS) ? WEAPONS[shape](p) : null;
  return inner && `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 512 512">${inner}</svg>`;
}

module.exports = { draw, PALETTES, MONSTERS: Object.keys(MONSTERS), THINGS: Object.keys(THINGS), WEAPONS: Object.keys(WEAPONS) };
