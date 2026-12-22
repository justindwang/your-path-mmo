// Pictures drawn by code, for the floors made by code (server/depths.js). A picture is a shape and a color:
// 'gen/bat-frost.svg' is the bat in frost colors. They follow the slime's look: flat colors, no outlines, the left side
// in shade, pill eyes and a small smile. Weapons follow the other weapons instead: thick black lines and sparkles.
const { drawSkill } = require('./skill-art');
const { drawHero } = require('./hero-art');
const { drawItem } = require('./item-art');

// main: the body, extra: ears, wings, shells, glow: eyes and the light parts
const PALETTES = {
  ember: { main: '#f58a5b', extra: '#ffd27a', glow: '#fff1d6' },
  frost: { main: '#8fd3f4', extra: '#e3f4ff', glow: '#ffffff' },
  spore: { main: '#b98be0', extra: '#f7b6d2', glow: '#fff0fa' },
  dune: { main: '#8fc97a', extra: '#ffcf8a', glow: '#fff8dc' },
  crypt: { main: '#7d82b8', extra: '#c9b8f0', glow: '#ffe9a8' },
  crystal: { main: '#5fc9b8', extra: '#c5f5e6', glow: '#ffffff' },
  water: { main: '#5b9fe0', extra: '#a9d8ff', glow: '#ffffff' },
  leaf: { main: '#6fbf73', extra: '#d3ee9a', glow: '#ffffff' },
  marsh: { main: '#8a9a5b', extra: '#d9c77a', glow: '#fff6c9' },
  coral: { main: '#ef7f73', extra: '#ffd0a6', glow: '#ffffff' },
  sand: { main: '#e0b36a', extra: '#fbe6b0', glow: '#fffaf0' },
  rose: { main: '#f09ac0', extra: '#ffe08a', glow: '#ffffff' },
  stone: { main: '#9aa3b5', extra: '#d7dce8', glow: '#ffffff' },
  snow: { main: '#e6eefb', extra: '#ff9d7a', glow: '#ffffff' },
  gold: { main: '#f2c14e', extra: '#fff0b8', glow: '#ffffff' },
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
  frog: p => both(path('M120 420 C60 410 40 450 60 482 L180 482 L190 430Z', dark(p.main)) + oval(162, 148, 62, 62, p.main) + oval(162, 142, 38, 40, '#ffffff') + oval(170, 146, 19, 24, INK) + oval(176, 136, 7, 8, '#ffffff'))
    + lit('b', 'M66 330 C66 220 150 170 256 170 C362 170 446 220 446 330 C446 440 370 480 256 480 C142 480 66 440 66 330Z', p.main, oval(324, 324, 186, 176, light(p.main, 0.12)) + oval(268, 450, 128, 76, p.extra))
    + line('M176 310 Q256 372 336 310', INK, 14) + oval(128, 310, 26, 15, '#f7a9c4', 'opacity=".8"') + oval(384, 310, 26, 15, '#f7a9c4', 'opacity=".8"'),
  crab: p => both(line('M128 390 L62 420 L46 464 M150 420 L98 456 L92 488', dark(p.main, 0.3), 22) + line('M110 300 C60 290 50 250 66 210', dark(p.main), 30)
      + path('M66 216 C10 200 0 130 40 84 C44 116 56 130 76 136 C78 110 92 92 116 84 C146 130 126 206 66 216Z', p.main))
    + both(line('M206 250 L200 180', dark(p.main), 18) + oval(200, 160, 30, 32, '#ffffff') + oval(205, 164, 15, 19, INK))
    + lit('b', 'M76 340 C76 260 160 226 256 226 C352 226 436 260 436 340 C436 420 360 452 256 452 C152 452 76 420 76 340Z', p.main, oval(330, 330, 200, 130, light(p.main, 0.12)) + oval(330, 268, 24, 14, p.extra) + oval(384, 296, 14, 10, p.extra))
    + smile(256, 348) + oval(170, 350, 24, 14, light(p.main, 0.45)) + oval(342, 350, 24, 14, light(p.main, 0.45)),
  // a panda cub
  cub: p => both(oval(136, 130, 60, 60, INK) + oval(136, 134, 30, 30, dark('#5a566b', 0)) + oval(158, 462, 56, 32, INK))
    + lit('b', 'M66 290 C66 170 150 96 256 96 C362 96 446 170 446 290 C446 410 370 474 256 474 C142 474 66 410 66 290Z', '#f3f1f6', oval(330, 284, 200, 220, '#ffffff'))
    + both(`<ellipse cx="172" cy="270" rx="44" ry="56" transform="rotate(24 172 270)" fill="${INK}"/>` + oval(180, 264, 16, 20, '#ffffff'))
    + oval(256, 320, 22, 15, INK) + smile(256, 344, 18) + oval(122, 346, 26, 15, '#f7a9c4') + oval(390, 346, 26, 15, '#f7a9c4')
    + path('M318 390 L436 290 L454 312 L336 412Z', p.main) + path('M436 290 C440 240 470 222 504 226 C504 264 482 292 446 300Z', light(p.main, 0.2)),
  snowling: p => both(line('M112 330 L40 270 M62 290 L30 300 M66 292 L58 250', '#8a6250', 14))
    + lit('b', 'M96 372 C96 290 166 250 256 250 C346 250 416 290 416 372 C416 450 350 486 256 486 C162 486 96 450 96 372Z', p.main, oval(320, 370, 170, 140, '#ffffff'))
    + lit('c', 'M126 180 C126 104 184 56 256 56 C328 56 386 104 386 180 C386 256 328 298 256 298 C184 298 126 256 126 180Z', p.main, oval(310, 178, 144, 136, '#ffffff'))
    + pill(202, 164, 24, 46, INK) + pill(310, 164, 24, 46, INK) + path('M246 184 L330 206 L246 216Z', p.extra) + smile(250, 236, 20)
    + path('M136 262 C200 304 312 304 376 262 L390 300 C312 346 200 346 122 300Z', '#ef5b6b') + path('M318 318 L368 306 L380 402 L332 408Z', '#d9485a')
    + oval(256, 380, 15, 15, INK) + oval(256, 432, 15, 15, INK),
  // a sheep
  woolly: p => both(path('M170 420 L170 484 L212 484 L212 420Z', INK))
    + [[130, 210], [200, 140], [300, 136], [384, 206], [404, 300], [366, 388], [256, 420], [146, 388], [108, 300]].map(([x, y]) => oval(x, y, 76, 72, x < 200 ? dark(p.glow, 0.2) : p.glow)).join('') + oval(262, 280, 160, 150, p.glow)
    + both(path('M154 230 C110 210 84 236 88 270 C118 286 146 276 166 258Z', dark(p.main, 0.1)))
    + lit('b', 'M150 270 C150 200 200 170 256 170 C312 170 362 200 362 270 C362 350 318 392 256 392 C194 392 150 350 150 270Z', p.main, oval(300, 280, 110, 130, light(p.main, 0.2)))
    + pill(210, 276, 22, 44, INK) + pill(302, 276, 22, 44, INK) + smile(256, 316, 18) + oval(256, 158, 66, 44, p.glow),
  // a flower with legs
  petal: p => both(line('M224 420 L212 482 L186 484', dark('#6fbf73'), 18)) + path('M244 330 L268 330 L272 440 L240 440Z', '#6fbf73')
    + both(path('M244 400 C190 340 130 350 96 390 C140 436 200 440 244 420Z', '#6fbf73'))
    + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<g transform="rotate(${a} 256 200)">${oval(256, 74, 54, 72, a > 180 ? dark(p.main) : light(p.main, 0.08))}</g>`).join('')
    + lit('b', 'M138 200 C138 130 190 84 256 84 C322 84 374 130 374 200 C374 270 322 316 256 316 C190 316 138 270 138 200Z', p.extra, oval(306, 200, 126, 136, light(p.extra, 0.3)))
    + pill(210, 192, 22, 46, INK) + pill(302, 192, 22, 46, INK) + smile(256, 222, 20) + oval(178, 236, 20, 12, '#f7a9c4') + oval(334, 236, 20, 12, '#f7a9c4'),
};

// These two live on floors 2 and 4 (constants.js)
Object.assign(MONSTERS, {
  // out of its hole to the waist, with its claws on the edge
  mole: p => oval(256, 440, 226, 58, '#6b4a34') + oval(256, 428, 190, 40, '#4a3124')
    + lit('b', 'M98 430 L98 270 C98 160 166 92 256 92 C346 92 414 160 414 270 L414 430 C370 456 142 456 98 430Z', mix(p.main, '#5d4a5e', 0.62), oval(330, 280, 176, 230, mix(p.main, '#7a6478', 0.62)))
    + oval(268, 306, 118, 84, '#f3d9cf') + both(oval(172, 226, 13, 16, INK)) + oval(268, 262, 44, 32, '#f08fa0') + oval(282, 252, 14, 9, '#ffd3da') + smile(268, 316, 24)
    + path('M250 330 L268 330 L267 356 L252 356Z', '#ffffff') + path('M270 330 L288 330 L286 356 L271 356Z', '#ffffff') + oval(142, 290, 22, 13, '#f7a9c4', 'opacity=".7"') + oval(378, 290, 22, 13, '#f7a9c4', 'opacity=".7"')
    + both(path('M50 420 C46 374 78 350 112 356 C146 362 158 396 148 430Z', '#f3b9a8') + [62, 94, 126].map(x => path(`M${x - 13} 416 L${x + 13} 416 L${x} 462Z`, '#fff4e6')).join(''))
    + oval(60, 470, 34, 16, '#8a6248') + oval(452, 472, 28, 14, '#8a6248'),
  flamingo: p => line('M236 380 L236 486 L204 488', dark(p.main, 0.3), 15) + line('M284 380 L330 420 L288 440', dark(p.main, 0.3), 15)
    + lit('b', 'M90 300 C90 226 160 190 250 196 C300 198 392 176 440 226 C430 330 366 400 262 400 C160 400 90 364 90 300Z', p.main, oval(300, 330, 210, 96, light(p.main, 0.14)))
    + path('M236 266 C300 236 390 240 452 214 C436 300 370 350 296 344 C252 340 226 300 236 266Z', light(p.main, 0.3)) + line('M300 300 C340 300 380 286 404 264 M290 328 C326 332 356 322 380 306', dark(p.main, 0.08), 9)
    + line('M130 300 C70 250 84 190 126 160', p.main, 50)
    + lit('c', 'M66 124 C66 66 112 30 168 30 C224 30 266 70 266 126 C266 182 222 216 168 216 C110 216 66 182 66 124Z', p.main, oval(200, 124, 86, 100, light(p.main, 0.14)))
    + path('M74 112 C36 112 8 134 10 170 C12 196 32 206 46 200 C44 176 62 166 92 164Z', '#fff4e6') + path('M10 170 C12 196 32 206 46 200 C45 186 50 176 60 171 C42 164 24 164 10 170Z', INK)
    + pill(142, 112, 21, 44, INK) + pill(212, 112, 21, 44, INK) + oval(146, 100, 6, 8, '#ffffff') + oval(216, 100, 6, 8, '#ffffff') + oval(226, 152, 20, 12, '#ff7fa8', 'opacity=".7"') + line('M168 34 C176 10 196 4 214 10 M168 34 C166 14 156 6 142 6', dark(p.main, 0.08), 12),
});

Object.assign(MONSTERS, require('./first-monsters')({ INK, dark, light, path, line, oval, pill, both, lit, smile, star }));

// Bosses are the floor's own monster with a crown and a bad mood, like the Goblin King is a goblin
const HEAD = { flamelet: 120, bat: 130, sporeling: 40, prickle: 50, ghost: 40, golem: 74, cub: 92, snowling: 38, woolly: 110, petal: 10 };
const BROW = { flamelet: [268, 270, 105], bat: [268, 230, 74], sporeling: [256, 316, 52], prickle: [268, 222, 78], ghost: [256, 176, 66], golem: [296, 284, 74], frog: [256, 112, 88], crab: [256, 124, 56], cub: [256, 206, 80], snowling: [256, 122, 54], woolly: [256, 236, 46], petal: [256, 150, 46] };
// these have eyes on top of their head, so the crown sits on the head behind them: [bottom edge, size]
const BEHIND = { frog: [226, 1.05], crab: [272, 0.9] };
const crowned = (shape, p) => {
  const [x, y, gap] = BROW[shape];
  const c = HEAD[shape];
  const back = BEHIND[shape];
  const body = `<g transform="translate(26 62) scale(.9)">${MONSTERS[shape](p)}${line(`M${x - gap - 26} ${y - 12} L${x - gap + 24} ${y + 10} M${x + gap + 26} ${y - 12} L${x + gap - 24} ${y + 10}`, INK, 16)}</g>`;
  const crown = `<g transform="${back ? `translate(256 ${back[0]}) scale(${back[1]}) translate(-256 -146)` : `translate(0 ${Math.max(0, c * 0.9 - 26)})`}">`
    + path('M150 128 L128 28 L196 78 L256 4 L316 78 L384 28 L362 128Z', '#ffc93c') + path('M150 128 L128 28 L196 78 L214 128Z', '#f2a922')
    + path('M150 118 L362 118 L358 146 L154 146Z', '#e08e1b')
    + oval(256, 96, 16, 20, '#ef5b6b') + oval(128, 28, 13, 13, '#ef5b6b') + oval(384, 28, 13, 13, '#ef5b6b') + '</g>';
  return back ? crown + body : body + crown;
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
  bamboo: p => [[110, 0], [236, 0], [362, 0]].map(([x], i) => { const c = i === 1 ? p.main : dark(p.main, 0.14); const top = [90, 20, 60][i];
    return `<rect x="${x}" y="${top}" width="46" height="${476 - top}" rx="10" fill="${dark(c)}"/><rect x="${x + 14}" y="${top}" width="32" height="${476 - top}" rx="10" fill="${c}"/>` + [180, 290, 400].map(y => pill(x + 23, y + i * 14, 58, 14, dark(c, 0.3))).join(''); }).join('')
    + path('M282 170 C320 120 370 120 400 146 C366 180 320 190 282 170Z', p.extra) + path('M112 250 C76 206 40 210 14 232 C40 266 80 274 112 250Z', light(p.main, 0.2)) + path('M404 300 C440 262 476 264 500 284 C474 316 436 322 404 300Z', p.extra),
  pine: p => path('M226 400 L286 400 L292 484 L220 484Z', '#8a5a3c') + [[250, 440, 190], [140, 330, 156], [36, 220, 116]].map(([t, b, w]) => path(`M256 ${t} L${256 + w} ${b} L${256 - w} ${b}Z`, dark(p.main, 0.22)) + path(`M256 ${t} L${256 + w} ${b} L${240} ${b}Z`, p.main)).join('')
    + path('M256 36 L306 116 L276 106 L254 126 L230 104 L208 114Z', p.glow),
  reeds: p => [[120, 190, -14], [210, 90, -4], [310, 130, 6], [400, 220, 16]].map(([x, y, a]) => line(`M${256 + (x - 256) * 0.6} 476 Q${x - a} ${y + 160} ${x} ${y}`, dark(p.main, 0.1), 14) + `<rect x="${x - 21}" y="${y - 10}" width="42" height="124" rx="21" fill="#8a5a3c"/><rect x="${x}" y="${y - 10}" width="21" height="124" rx="10" fill="#a9744f"/>`).join('')
    + path('M170 476 C130 380 90 340 40 330 C70 400 110 450 150 476Z', p.main) + path('M330 476 C370 370 420 330 474 316 C450 400 400 456 352 476Z', light(p.main, 0.15)),
  flowers: p => [[130, 230, 1], [270, 130, 1.25], [396, 260, 0.95]].map(([x, y, k]) => line(`M${x} ${y} Q${x + 12} 380 ${256 + (x - 256) * 0.6} 474`, '#5fa865', 14) + `<g transform="translate(${x} ${y}) scale(${k})">` + [0, 72, 144, 216, 288].map(a => `<g transform="rotate(${a})">${oval(0, -44, 30, 40, a > 180 ? dark(p.main) : p.main)}</g>`).join('') + oval(0, 0, 24, 24, p.extra) + '</g>').join('')
    + path('M250 474 C200 400 150 400 110 420 C140 466 200 480 250 474Z', '#6fbf73') + path('M270 474 C310 410 370 400 414 424 C380 468 320 482 270 474Z', '#82cf86'),
  pillar: p => { const c = mix(p.main, '#c9c4b8', 0.6); return `<rect x="96" y="430" width="320" height="50" rx="10" fill="${dark(c)}"/><rect x="180" y="430" width="236" height="50" rx="10" fill="${c}"/>`
    + path('M140 430 L140 120 L190 76 L226 128 L278 60 L330 116 L372 96 L372 430Z', dark(c)) + path('M200 430 L200 92 L226 128 L278 60 L330 116 L372 96 L372 430Z', c)
    + line('M230 170 L230 410 M284 150 L284 410 M336 170 L336 410', dark(c, 0.14), 14) + path('M140 330 C190 310 200 350 240 334 C230 380 160 390 140 370Z', '#6fae6c'); },
  shell: p => lit('b', 'M256 440 L196 440 L186 400 C90 380 40 290 70 200 C100 120 180 84 256 84 C332 84 412 120 442 200 C472 290 422 380 326 400 L316 440Z', p.extra, path('M256 440 L316 440 L326 400 C422 380 472 290 442 200 C412 120 332 84 256 84 C200 84 170 110 160 150 L200 440Z', light(p.extra, 0.3)))
    + line('M240 396 C190 320 160 240 160 140 M256 396 L256 100 M272 396 C322 320 352 240 352 140', p.main, 16),
  cactus: p => MONSTERS.prickle(p).replace(/<rect[^>]*>/g, '').replace(/<path d="M246[^>]*>/, ''),
  hay: p => lit('b', 'M60 300 C60 200 150 150 256 150 C362 150 452 200 452 300 L452 470 L60 470Z', p.main, `<rect x="160" y="140" width="300" height="340" fill="${light(p.main, 0.15)}"/>`)
    + line('M110 250 L150 330 M200 210 L180 300 M300 200 L330 290 M400 260 L370 350 M250 330 L280 420 M130 380 L170 440 M390 400 L350 450', dark(p.main, 0.16), 11) + `<rect x="60" y="340" width="392" height="26" fill="#a9744f"/>`,
  lily: p => path('M60 330 C60 270 150 236 256 236 C362 236 452 270 452 330 C452 390 362 424 256 424 C150 424 60 390 60 330Z', dark('#6fbf73')) + path('M76 318 C80 268 160 240 256 240 C356 240 440 270 440 322 C440 376 356 408 262 408 L256 322 L170 396 C110 380 74 350 76 318Z', '#6fbf73')
    + both(path('M256 312 C200 300 180 250 190 220 C230 226 254 260 256 312Z', p.main)) + path('M256 312 C222 270 226 220 256 190 C286 220 290 270 256 312Z', light(p.main, 0.3)),
  tuft: p => [[110, -30], [160, -14], [215, 0]].map(([x, a]) => path(`M${x} 420 Q${x + a} 330 ${x + a - 10} 270 Q${x + 34} 340 ${x + 40} 420Z`, dark(p.main, 0.05))).join('') + [[290, 10], [340, 30], [380, 46]].map(([x, a]) => path(`M${x} 420 Q${x + a * 0.4} 330 ${x + a} 286 Q${x + 36} 350 ${x + 36} 420Z`, light(p.main, 0.15))).join(''),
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
  if (!king && shape === 'skill') return drawSkill(color);
  if (!king && shape === 'hero') return drawHero(color);
  if (!king && ['item', 'place', 'sign'].includes(shape)) return drawItem(shape, color);
  const p = Object.prototype.hasOwnProperty.call(PALETTES, color) && PALETTES[color];
  const has = set => Object.prototype.hasOwnProperty.call(set, shape);
  if (!p || (king && !has(MONSTERS))) return null;
  const inner = king ? crowned(shape, p) : has(MONSTERS) ? MONSTERS[shape](p) : has(THINGS) ? THINGS[shape](p) : has(WEAPONS) ? WEAPONS[shape](p) : null;
  return inner && `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 512 512">${inner}</svg>`;
}

module.exports = { draw, PALETTES, MONSTERS: Object.keys(MONSTERS), THINGS: Object.keys(THINGS), WEAPONS: Object.keys(WEAPONS) };
