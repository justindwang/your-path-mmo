// Everyone people can look like, drawn by code. 'gen/hero-knight.svg' is the knight. They're whole little people with what
// they fight with in hand, and follow the slime's look: flat colors, no outlines, the left side in shade, pill eyes.
const INK = '#2f2b3d';
const parse = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + parse(a).map((v, i) => Math.round(v + (parse(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const dark = (c, t = 0.2) => mix(c, '#3a2f6b', t);
const light = (c, t = 0.3) => mix(c, '#ffffff', t);

const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const oval = (x, y, rx, ry, fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
const box = (x, y, w, h, r, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const flip = inner => `<g transform="matrix(-1 0 0 1 512 0)">${inner}</g>`;
const both = inner => inner + flip(inner);
const at = (x, y, turn, inner, size = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${inner}</g>`;
const star = (x, y, r, fill) => path(`M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z`, fill);
// a shape with its left side in shade: the same shape again, a little to the right, inside itself
let count = 0;
const lit = (d, color, by = 24) => { const id = 'h' + count++; return `<clipPath id="${id}"><path d="${d}"/></clipPath>${path(d, dark(color))}<g clip-path="url(#${id})"><path d="${d}" fill="${color}" transform="translate(${by} 0)"/></g>`; };

const SKIN = { fair: '#ffd9c2', warm: '#f3bd94', tan: '#cf9068', deep: '#9a6243' };

// hair behind the head, and over the forehead
const BACK = {
  long: c => lit('M128 180 C120 60 392 60 384 180 L408 384 C376 412 336 402 326 372 L186 372 C176 402 136 412 104 384Z', dark(c, 0.12)),
  bob: c => lit('M120 190 C112 60 400 60 392 190 L398 282 C382 316 336 318 322 300 L190 300 C176 318 130 316 114 282Z', dark(c, 0.12)),
  tail: c => lit('M330 96 C420 60 478 130 462 220 C454 280 424 318 398 336 C414 270 396 206 330 176Z', dark(c, 0.08)),
  twin: c => both(lit('M142 150 C84 130 44 184 52 262 C56 310 76 344 98 362 C104 310 118 260 158 220Z', dark(c, 0.08))),
  braids: c => both([0, 1, 2].map(i => oval(112 - i * 5, 262 + i * 46, 30 - i * 3, 30, i % 2 ? dark(c, 0.2) : dark(c, 0.08))).join('')),
};
const FRONT = {
  fringe: c => lit('M130 208 C112 84 190 58 262 58 C334 58 400 90 382 208 C374 176 360 156 338 146 C318 164 292 168 276 142 C258 170 214 174 192 150 C160 156 142 178 130 208Z', c),
  side: c => lit('M130 214 C108 88 184 54 262 56 C340 58 404 96 382 214 C378 182 364 160 344 150 C290 154 236 142 210 116 C200 150 156 164 130 214Z', c),
  straight: c => lit('M128 236 C108 88 184 56 256 56 C328 56 404 88 384 236 L352 236 L352 164 L160 164 L160 236Z', c),
  spiky: c => lit('M126 214 L104 150 L142 144 L128 88 L180 98 L196 42 L242 74 L282 30 L306 76 L364 58 L358 108 L410 122 L382 160 L388 214 L350 154 L318 178 L290 142 L250 176 L220 142 L178 176 L162 160Z', c),
  curls: c => [[142, 168, 40], [160, 118, 46], [208, 84, 48], [264, 74, 50], [318, 92, 46], [358, 132, 44], [374, 178, 36]].map(([x, y, r]) => oval(x, y, r, r, x < 200 ? dark(c, 0.16) : c)).join('') + oval(256, 116, 86, 34, c),
};

const HEAD = 'M134 196 C134 118 186 80 256 80 C326 80 378 118 378 196 C378 268 326 304 256 304 C186 304 134 268 134 196Z';
const head = (skin, eyes = INK) => both(oval(134, 214, 20, 24, dark(skin, 0.14))) + lit(HEAD, skin, 18)
  + both(oval(180, 244, 22, 13, mix(skin, '#ff6f7d', 0.42)) + box(198, 194, 20, 40, 10, eyes) + oval(211, 203, 5, 7, '#ffffff')) + line('M238 254 Q256 270 274 254', INK, 9);

// what they wear: a top with legs, or something down to the floor
const TOP = 'M196 292 L316 292 C340 300 348 330 346 360 L340 424 L172 424 L166 360 C164 330 172 300 196 292Z';
const ROBE = 'M200 292 L312 292 C340 306 354 370 384 474 C340 490 172 490 128 474 C158 370 172 306 200 292Z';
const legs = (cloth, boots) => box(190, 404, 52, 66, 12, dark(cloth)) + box(270, 404, 52, 66, 12, cloth) + path('M178 456 L242 456 L242 492 L166 492 C164 474 168 462 178 456Z', dark(boots)) + path('M270 456 L334 456 C344 462 348 474 346 492 L270 492Z', boots);
const top = c => lit(TOP, c);
const robe = c => lit(ROBE, c);
const skirt = c => lit('M178 384 L334 384 L378 448 C330 466 182 466 134 448Z', c);
const arms = (sleeve, hand) => lit('M194 298 C150 306 128 350 122 396 L164 404 C172 370 186 350 204 338Z', sleeve, 14) + path('M318 298 C362 306 384 350 390 396 L348 404 C340 370 326 350 308 338Z', sleeve)
  + oval(142, 408, 24, 22, dark(hand, 0.1)) + oval(370, 408, 24, 22, hand);
const belt = (c, buckle) => path('M170 388 L342 388 L340 414 L172 414Z', c) + box(238, 382, 36, 38, 8, buckle);
const cape = c => lit('M186 290 L326 290 C380 330 408 410 414 470 L98 470 C104 410 132 330 186 290Z', c);
const plates = (c, trim) => top(c) + path('M256 292 L256 424', trim) + line('M200 338 C226 356 286 356 312 338', dark(c, 0.3), 9) + both(lit('M206 286 C158 282 130 312 130 350 C156 358 186 352 206 334Z', light(c, 0.2), 12) + line('M136 346 C160 350 184 346 202 332', trim, 8));
const scarf = c => lit('M178 286 C206 314 306 314 334 286 L340 318 C310 346 202 346 172 318Z', c);

// what they hold, around 0,0 where the hand is, pointing up
const blade = (long, c = '#dfe6f2', grip = '#6b4a3c', guard = '#e8b84a') => path(`M-13 -26 L-13 ${-long + 26} L0 ${-long} L13 ${-long + 26} L13 -26Z`, c) + path(`M0 -26 L0 ${-long} L13 ${-long + 26} L13 -26Z`, dark(c, 0.22)) + box(-34, -36, 68, 15, 7, guard) + box(-8, -24, 16, 58, 7, grip);
const katana = (c = '#e6edf7', grip = '#3b3f58') => path('M-8 -26 C-12 -120 -8 -190 22 -250 C28 -180 16 -100 10 -26Z', c) + path('M6 -26 C10 -110 12 -180 22 -250 C28 -180 16 -100 10 -26Z', dark(c, 0.25)) + box(-22, -34, 44, 11, 5, '#e8b84a') + box(-8, -24, 16, 68, 7, grip);
const pole = (up, down, c = '#8a5f42') => box(-8, -up, 16, up + down, 8, c) + box(1, -up, 7, up + down, 4, dark(c));
const axe = c => pole(210, 70) + lit('M-6 -200 C-46 -220 -80 -210 -96 -176 C-104 -144 -92 -110 -64 -92 C-50 -116 -30 -128 -6 -130Z', c, 16) + path('M6 -196 L40 -164 L6 -136Z', dark(c));
const shield = (c, trim, mark) => path('M-62 -66 C-24 -62 24 -62 62 -66 C66 10 44 62 0 86 C-44 62 -66 10 -62 -66Z', trim) + `<g transform="scale(.8)">${lit('M-62 -66 C-24 -62 24 -62 62 -66 C66 10 44 62 0 86 C-44 62 -66 10 -62 -66Z', c, 20)}</g>` + mark;
const bow = c => line('M-8 -130 C70 -90 70 90 -8 130', dark(c), 17) + line('M-8 -130 C66 -88 66 88 -8 130', c, 10) + line('M-8 -130 L-8 130', '#f2efe6', 5);
const arrows = c => both(at(150, 292, -24, box(-26, -30, 52, 120, 14, '#7a4f36') + [-14, 2, 16].map(x => box(x - 3, -74, 6, 60, 3, '#e6d6b8') + path(`M${x - 11} -96 L${x} -80 L${x + 11} -96 L${x + 11} -62 L${x} -48 L${x - 11} -62Z`, c)).join(''))).split('<g transform="matrix')[0];

const HEROES = {
  hoodie: () => legs('#54608a', '#e9ecf4') + top('#5fb3a1') + arms('#5fb3a1', SKIN.warm) + path('M206 372 L306 372 L322 420 L190 420Z', dark('#5fb3a1', 0.16)) + BACK.bob('#4a9484') + head(SKIN.warm) + FRONT.fringe('#7a4b34')
    + lit('M176 292 C206 330 306 330 336 292 L346 322 C312 356 200 356 166 322Z', light('#5fb3a1', 0.18)) + line('M232 338 L228 380 M280 338 L284 380', '#f7f7fb', 8),
  blouse: () => BACK.long('#c9803f') + legs(SKIN.fair, '#b5566c') + skirt('#6d7fc4') + top('#fff3ea') + skirt('#6d7fc4') + arms('#fff3ea', SKIN.fair) + head(SKIN.fair) + FRONT.side('#dc9450')
    + both(path('M256 312 L206 290 L212 336Z', '#ef7f8f')) + oval(256, 314, 13, 13, '#c95a70') + line('M256 340 L256 376', '#e6cfc4', 7),

  knight: () => cape('#3f6fc4') + legs('#8b95ad', '#6d7690') + plates('#b9c3d8', '#e8b84a') + belt('#6b4a3c', '#e8b84a') + arms('#8b95ad', '#cfd7e6') + head(SKIN.fair)
    + lit('M122 226 C106 92 176 52 256 52 C336 52 406 92 390 226 L352 262 L352 172 C318 152 194 152 160 172 L160 262Z', '#c3ccdf') + line('M160 172 C194 152 318 152 352 172', '#e8b84a', 12) + lit('M244 62 C196 20 200 -4 236 8 C290 0 372 26 398 96 C350 74 300 66 262 72Z', '#3f6fc4')
    + at(370, 404, 14, blade(210)) + at(132, 392, 0, shield('#3f6fc4', '#dfe6f2', star(0, -6, 34, '#ffe08a'))),
  knightess: () => cape('#8d4fb0') + BACK.long('#f0c15c') + legs('#99a0bd', '#737b9c') + plates('#d3d9ea', '#c27fe0') + skirt('#8d4fb0') + arms('#99a0bd', '#dfe4f0') + head(SKIN.fair) + FRONT.side('#f5cd70')
    + line('M140 148 C190 104 322 104 372 148', '#dfe4f0', 20) + path('M256 74 L286 118 L256 144 L226 118Z', '#c27fe0') + both(path('M138 150 C104 126 92 90 104 60 C134 78 154 106 160 138Z', '#dfe4f0'))
    + at(372, 404, 12, blade(226, '#f0e9ff', '#5a3f78', '#c27fe0')) + at(134, 396, 0, shield('#8d4fb0', '#dfe4f0', path('M0 -44 L14 -10 L0 40 L-14 -10Z', '#f3dcff'))),
  warrior: () => legs('#7a5238', '#4f3626') + top(SKIN.tan) + path('M186 300 L226 292 L330 420 L280 424Z', '#7a4a30') + belt('#4f3626', '#d9dfe9') + arms(SKIN.tan, SKIN.tan) + both(lit('M212 284 C160 270 120 300 118 344 C150 350 190 340 212 324Z', '#a8683c', 12) + path('M124 320 L98 296 L142 298Z', '#f2ead8')) + head(SKIN.tan) + FRONT.spiky('#b8402e')
    + line('M136 172 C190 146 322 146 376 172', '#f2c14e', 16) + lit('M168 246 C190 262 214 246 256 246 C298 246 322 262 344 246 C350 304 306 340 256 340 C206 340 162 304 168 246Z', '#b8402e') + line('M236 266 Q256 280 276 266', '#fff1e6', 10) + at(384, 404, 8, `<g transform="scale(-1 1)">${axe('#c9d2e2')}</g>`),
  warrioress: () => BACK.braids('#e2703a') + legs(SKIN.warm, '#5f3d2a') + top('#9a5a3a') + skirt('#6e4630') + belt('#4f3626', '#f2c14e') + arms(SKIN.warm, SKIN.warm) + scarf('#efe3cf') + head(SKIN.warm) + FRONT.fringe('#ef8248')
    + line('M136 164 C190 138 322 138 376 164', '#6e4630', 18) + oval(256, 146, 16, 16, '#62c4b4') + both(line('M166 236 L190 252', '#62c4b4', 10)) + both(at(384, 404, 12, `<g transform="scale(-1 1)">${axe('#d9c9a4')}</g>`, 0.8)),
  ranger: () => cape('#4c7a45') + legs('#7a6246', '#54402c') + top('#6da052') + belt('#54402c', '#e8d9a0') + arms('#e8dcb8', '#7a5a3e') + BACK.bob('#3e6639') + head(SKIN.tan) + FRONT.side('#4a352a')
    + lit('M112 236 C92 90 170 34 262 34 C354 40 420 92 400 236 C388 176 350 134 256 132 C162 134 124 176 112 236Z', '#578a4c') + scarf('#4c7a45') + at(384, 372, 0, bow('#a8713f')) + at(140, 404, -30, pole(120, 60, '#d9c08c') + path('M-14 -112 L0 -150 L14 -112Z', '#dfe6f2')),
  archeress: () => arrows('#ff9db5') + BACK.tail('#7ec27a') + legs(SKIN.fair, '#8a6a48') + top('#fdf6e3') + skirt('#8fc97a') + belt('#8a6a48', '#ff9db5') + arms(SKIN.fair, SKIN.fair) + both(path('M136 206 L72 172 L130 246Z', SKIN.fair)) + head(SKIN.fair, '#2f6b4d') + FRONT.side('#93d38c')
    + both(path('M150 120 C124 104 112 78 116 54 C144 62 160 84 164 112Z', '#4f9a5c')) + oval(256, 98, 14, 14, '#ff9db5') + at(384, 372, 0, bow('#e0b060')),
  mage: () => cape('#2c3a7a') + robe('#3d55b0') + path('M236 292 L276 292 L290 484 L222 484Z', '#7fa0f0') + belt('#e8b84a', '#fff0b8') + arms('#3d55b0', SKIN.warm) + BACK.bob('#dfe3ee') + head(SKIN.warm) + FRONT.fringe('#eef1f8')
    + lit('M78 146 C120 104 392 104 434 146 C400 184 112 184 78 146Z', '#2f4496') + lit('M140 136 C170 60 220 40 246 -16 C290 0 350 50 340 84 C366 90 374 116 372 138 C310 154 200 154 140 136Z', '#3d55b0') + line('M142 132 C200 150 312 150 370 134', '#e8b84a', 14) + star(262, 78, 26, '#ffe08a')
    + at(382, 398, 6, pole(200, 80) + oval(0, -222, 32, 32, '#7fd3ff') + oval(9, -232, 11, 11, '#ffffff') + line('M-30 -196 C-52 -232 -34 -268 0 -270 M30 -196 C52 -232 34 -268 0 -270', '#e8b84a', 10)),
  sorceress: () => BACK.long('#5c2f6e') + robe('#a83a74') + both(path('M256 484 L200 484 L238 380Z', '#f08fb8')) + belt('#5c2f6e', '#ffd9ec') + arms('#a83a74', SKIN.tan) + head(SKIN.tan, '#7a1f56') + FRONT.side('#74408a')
    + lit('M70 158 C130 118 382 118 442 158 C396 190 116 190 70 158Z', '#7d2858') + lit('M146 146 C176 76 214 56 276 22 C330 -10 400 0 424 48 C386 38 358 52 350 80 C364 100 368 124 366 146 C306 160 206 160 146 146Z', '#a83a74') + line('M148 142 C206 160 306 160 364 142', '#ffd0e6', 14) + oval(424, 54, 15, 15, '#ffe08a')
    + at(378, 404, 10, `<g transform="translate(0 -96)">${path('M0 -84 C34 -40 46 -12 46 14 C46 44 24 60 0 60 C-24 60 -46 44 -46 14 C-46 -12 -34 -40 0 -84Z', '#ff8a4a') + path('M0 -34 C18 -8 24 8 24 22 C24 40 14 50 0 50 C-14 50 -24 40 -24 22 C-24 8 -18 -8 0 -34Z', '#ffe59a')}</g>`),
  ninja: () => at(256, 330, 38, katana('#e6edf7', '#a83a3a')) + legs('#3a4260', '#262b42') + top('#46507a') + line('M196 296 L316 420 M316 296 L196 420', '#2c3352', 12) + belt('#c24545', '#dfe6f2') + arms('#46507a', '#262b42') + lit(HEAD, SKIN.warm, 18) + both(box(196, 190, 22, 36, 10, INK) + oval(210, 199, 5, 7, '#ffffff'))
    + lit('M122 214 C104 88 176 50 256 50 C336 50 408 88 390 214 C390 282 330 318 256 318 C182 318 122 282 122 214 M160 176 C150 200 152 232 164 244 L348 244 C360 232 362 200 352 176Z', '#3a4260').replace(/<path /g, '<path fill-rule="evenodd" ').replace('<clipPath id="', '<clipPath clip-rule="evenodd" id="')
    + line('M130 150 C190 124 322 124 382 150', '#c24545', 22) + box(222, 118, 68, 34, 8, '#dfe6f2') + line('M384 150 C424 146 452 166 470 200 M384 154 C414 170 426 196 428 228', '#c24545', 16) + at(378, 408, 28, blade(110, '#dfe6f2', '#262b42', '#262b42')) + flip(at(378, 408, 28, blade(110, '#dfe6f2', '#262b42', '#262b42'))),
  kunoichi: () => BACK.twin('#3b2f52') + legs(SKIN.warm, '#4a2f58') + top('#7a3f8f') + skirt('#5a2f6e') + belt('#ffc14e', '#fff0b8') + arms(SKIN.warm, SKIN.warm) + head(SKIN.warm) + FRONT.straight('#4a3b66')
    + both(oval(142, 156, 20, 20, '#ffc14e')) + scarf('#ef5f7f') + line('M332 306 C392 300 436 326 462 372', '#ef5f7f', 24)
    + at(382, 404, 0, [0, 90, 180, 270].map(a => `<g transform="rotate(${a})">${path('M0 -62 L18 -14 L-18 -14Z', '#cfd7e6')}</g>`).join('') + oval(0, 0, 22, 22, '#cfd7e6') + oval(0, 0, 9, 9, INK)) + at(132, 404, -34, blade(120, '#dfe6f2', '#ef5f7f', '#4a2f58')),

  kendoka: () => legs('#28365e', SKIN.warm) + lit('M172 384 L340 384 L372 470 L140 470Z', '#2f4274') + line('M214 400 L200 466 M256 400 L256 468 M298 400 L312 466', '#22305a', 9) + top('#f3f1ea') + line('M206 294 L262 372 L306 294', '#c9c4b6', 13) + belt('#2f4274', '#4a62a4') + arms('#f3f1ea', SKIN.warm) + head(SKIN.warm) + FRONT.spiky('#33303f')
    + line('M132 158 C190 132 322 132 380 158', '#ffffff', 20) + oval(256, 138, 13, 13, '#e0483e') + at(376, 404, 16, box(-10, -236, 20, 210, 9, '#e6c98a') + box(2, -236, 8, 210, 4, '#c4a262') + line('M-10 -170 L10 -170 M-10 -100 L10 -100', '#8a6a3c', 7) + oval(0, -28, 27, 9, '#6b4a3c') + box(-9, -22, 18, 70, 8, '#f3f1ea')),
  reaper: () => BACK.long('#e9e4f4') + robe('#7a6a94') + path('M240 292 L272 292 L284 484 L228 484Z', '#2f2742') + arms('#7a6a94', SKIN.fair) + head(SKIN.fair, '#a3324a') + FRONT.straight('#fbf9ff')
    + lit('M104 262 C78 90 158 22 256 14 C354 22 434 90 408 262 C402 172 356 116 256 114 C156 116 110 172 104 262Z', '#57496f') + line('M112 236 C116 160 170 116 256 114 C342 116 396 160 400 236', '#e8b84a', 10) + scarf('#57496f') + oval(256, 332, 15, 15, '#a3324a') + at(392, 404, 3, pole(330, 76, '#5a5266') + lit('M12 -336 C-70 -390 -190 -372 -256 -270 C-180 -318 -80 -318 12 -286Z', '#e8ecf6', 10) + box(-14, -340, 28, 60, 8, '#a3324a')),
  flower: () => BACK.long('#e58fb4') + legs(SKIN.warm, '#4f8a5a') + top('#6fbf73') + both(path('M256 400 C210 380 150 392 122 444 C172 462 226 450 256 420Z', '#ff9fc0')) + path('M256 392 C226 416 226 454 256 472 C286 454 286 416 256 392Z', '#ffc4d8') + arms(SKIN.warm, SKIN.warm) + both(oval(180, 312, 34, 26, '#ff9fc0') + oval(180, 312, 14, 11, '#ffe08a')) + head(SKIN.warm) + FRONT.side('#f2a3c4')
    + [[160, 118], [212, 84], [272, 76], [330, 98]].map(([x, y], i) => at(x, y, i * 20, [0, 72, 144, 216, 288].map(a => `<g transform="rotate(${a})">${oval(0, -15, 11, 14, ['#ffffff', '#ffd86b', '#ff7fa6', '#ffffff'][i])}</g>`).join('') + oval(0, 0, 9, 9, '#f2a03c'))).join('')
    + at(376, 404, 14, line('M0 40 C-10 -60 8 -120 0 -190', '#4f8a5a', 14) + path('M2 -90 C40 -110 66 -98 78 -72 C46 -58 20 -66 2 -90Z', '#6fbf73') + path('M0 -262 C44 -250 60 -206 38 -176 C20 -160 -20 -160 -38 -176 C-60 -206 -44 -250 0 -262Z', '#e8476f') + path('M0 -240 C20 -224 24 -198 0 -176 C-24 -198 -20 -224 0 -240Z', '#ff86a4')),
  swordsman: () => at(150, 300, -34, blade(150, '#4a5270', '#22263a', '#7a86aa')) + cape('#23273a') + legs('#2c3148', '#191c2b') + top('#343a55') + line('M256 294 L256 424', '#aeb8d4', 10) + line('M196 310 L316 400', '#6b7290', 12) + arms('#23273a', '#191c2b') + both(path('M210 288 L256 322 L178 336 L176 292Z', '#454c6c')) + head(SKIN.fair) + FRONT.spiky('#2a2c3f')
    + at(376, 404, 16, blade(236, '#3a425e', '#22263a', '#aeb8d4') + line('M0 -50 L0 -190', '#7fd3ff', 6)),
  disciple: () => arrows('#e8b84a') + BACK.tail('#2f3a4e') + legs('#8a3f3f', '#4a2a2a') + lit('M172 384 L340 384 L372 470 L140 470Z', '#a84a4a') + line('M214 400 L200 466 M256 400 L256 468 M298 400 L312 466', '#7f3434', 9) + top('#f6efe0') + line('M206 294 L262 372 L306 294', '#d9c9a8', 13) + belt('#e8b84a', '#fff0b8') + arms('#f6efe0', SKIN.warm) + path('M186 318 C204 300 236 296 256 312 L250 370 L190 372Z', '#6b4a3c') + head(SKIN.warm) + FRONT.fringe('#3a475f')
    + line('M334 116 L366 88', '#e8b84a', 20) + at(384, 360, 0, line('M-8 -170 C40 -130 78 -60 40 0 C78 50 40 90 -8 116', '#8a3f3f', 14) + line('M-8 -170 L-8 116', '#f2efe6', 5)),
  preschooler: () => at(256, 30, 0, BACK.bob('#8a5a3c') + legs(SKIN.fair, '#e0483e') + lit(TOP, '#6fb6ee') + skirt('#6fb6ee') + arms('#6fb6ee', SKIN.fair) + both(path('M256 312 L196 292 L188 344 L246 340Z', '#ffffff')) + path('M256 316 L232 366 L280 366Z', '#e0483e') + line('M200 300 L336 408', '#ffd23f', 16) + box(300, 388, 76, 62, 14, '#ffd23f') + oval(338, 418, 9, 9, '#c98a1e') + head(SKIN.fair) + FRONT.straight('#9c6846')
    + lit('M126 148 C126 66 190 26 256 26 C322 26 386 66 386 148 C330 126 182 126 126 148Z', '#ffd23f') + lit('M96 150 C150 116 362 116 416 150 C410 170 380 174 366 166 C310 146 202 146 146 166 C132 174 102 170 96 150Z', '#ffdf6e'), 0.94).replace('translate(256 30) rotate(0) scale(0.94)', 'translate(15 26) scale(.94)')
    + at(118, 420, -20, box(-7, -70, 14, 90, 7, '#e6d6b8') + star(0, -96, 44, '#ff9db5')),
  kitsune: () => both([[-76, 1], [-46, 1.12]].map(([a, k]) => at(214, 440, a, lit('M0 0 C-84 -50 -100 -150 -20 -230 C44 -160 58 -60 0 0Z', '#f0914a') + path('M-20 -214 C2 -190 14 -160 16 -134 C-8 -150 -34 -148 -52 -134 C-50 -166 -38 -194 -20 -214Z', '#fff4e6'), k)).join('')) + BACK.long('#fbe3c4') + legs('#c2413f', '#f3f1ea') + lit('M172 384 L340 384 L378 474 L134 474Z', '#d24a46') + top('#fffaf2') + line('M206 294 L262 372 L306 294', '#d24a46', 13) + belt('#8a2c34', '#ffd86b') + arms('#fffaf2', SKIN.fair)
    + both(lit('M136 130 C108 70 114 14 132 -6 C178 14 214 52 226 92Z', '#f0914a', 14) + path('M150 104 C134 66 136 38 142 24 C170 40 192 62 200 86Z', '#ffe0e0')) + head(SKIN.fair, '#a8531c') + FRONT.fringe('#f7d3a4') + path('M256 108 C268 124 268 138 256 150 C244 138 244 124 256 108Z', '#d24a46')
    + at(380, 396, 0, [[0, -70, 1], [44, -22, 0.6]].map(([x, y, k]) => at(x, y, 0, path('M0 -58 C26 -24 34 -4 34 14 C34 38 18 48 0 48 C-18 48 -34 38 -34 14 C-34 -4 -26 -24 0 -58Z', '#5fb7ff') + path('M0 -14 C12 2 16 10 16 20 C16 34 8 40 0 40 C-8 40 -16 34 -16 20 C-16 10 -12 2 0 -14Z', '#e6f6ff'), k)).join('')),
  businessman: () => legs('#4a5068', '#2a2c3a') + top('#5a6282') + path('M226 292 L286 292 L256 392Z', '#ffffff') + path('M246 306 L266 306 L272 366 L256 386 L240 366Z', '#d8a23a') + both(path('M196 292 L232 292 L254 396 L214 340Z', '#454c68')) + arms('#5a6282', SKIN.tan) + head(SKIN.tan) + FRONT.side('#2f2a30')
    + both(`<rect x="180" y="190" width="58" height="48" rx="14" fill="#ffffff" fill-opacity=".35" stroke="#2f2b3d" stroke-width="9"/>`) + line('M238 208 L274 208', INK, 9) + at(380, 440, 0, line('M-20 -30 C-20 -52 20 -52 20 -30', '#5f3d2a', 11) + lit('M-60 -30 L60 -30 L60 46 L-60 46Z', '#9a6240', 14) + box(-60, 0, 120, 10, 0, '#7a4a30') + box(-12, -8, 24, 24, 6, '#f2c14e'))
    + at(126, 372, -12, [0, 1, 2].map(i => at(0, 0, -26 + i * 26, box(-20, -76, 40, 74, 6, i === 1 ? '#8fd39a' : '#6fbf80') + oval(0, -40, 10, 10, '#e6ffe9'))).join('')),
  maid: () => BACK.twin('#7f8fd8') + legs('#ffffff', '#2f2b46') + robe('#39355a').replace(/474/g, '446').replace(/490/g, '462') + path('M212 330 L300 330 L340 452 C300 462 212 462 172 452Z', '#ffffff') + line('M174 446 Q194 466 214 450 Q234 470 256 452 Q278 470 298 450 Q318 466 338 446', '#e6e3f4', 10) + arms('#39355a', SKIN.fair) + both(oval(184, 308, 34, 26, '#ffffff')) + head(SKIN.fair, '#4a54a8') + FRONT.straight('#93a2e8')
    + line('M150 122 Q170 82 196 104 Q216 62 240 88 Q256 56 272 88 Q296 62 316 104 Q342 82 362 122', '#ffffff', 26) + both(path('M256 312 L214 294 L216 334Z', '#ef5f7f')) + at(384, 400, 8, pole(210, 60, '#b98a5a') + at(0, -214, 180, lit('M-20 -10 L20 -10 L52 84 L-52 84Z', '#f2d07a', 14) + box(-24, -14, 48, 20, 6, '#c2455f'))),
  healer: () => BACK.long('#8fd8c4') + robe('#ffffff') + path('M230 292 L282 292 L296 484 L216 484Z', '#a9ead2') + both(line('M206 292 C180 360 160 420 146 474', '#f2c14e', 9)) + arms('#ffffff', SKIN.deep) + both(line('M126 388 L162 396', '#f2c14e', 10)) + head(SKIN.deep, '#1f3f3a') + FRONT.side('#a5e6d3')
    + `<ellipse cx="256" cy="40" rx="92" ry="22" fill="none" stroke="#ffe08a" stroke-width="15"/>` + path('M246 320 L266 320 L266 340 L286 340 L286 360 L266 360 L266 380 L246 380 L246 360 L226 360 L226 340 L246 340Z', '#3fae86')
    + at(384, 400, 6, pole(190, 80, '#f0e6cf') + line('M-34 -196 C-50 -250 50 -250 34 -196 C26 -170 -26 -170 -34 -196Z', '#f2c14e', 13) + path('M0 -232 L16 -208 L0 -184 L-16 -208Z', '#5fe0b0')),
  valkyrie: () => both(lit('M196 330 C130 330 60 280 20 190 C70 214 90 206 104 196 C112 230 134 240 154 236 C160 266 180 284 206 290Z', '#f7f9ff', 16) + line('M60 226 C100 270 150 300 196 312', '#c9d3ee', 9)) + BACK.braids('#f4d98a') + legs('#c9d3ea', '#e0b24a') + plates('#eef2fb', '#e0b24a') + skirt('#4f8fd0') + belt('#e0b24a', '#ffffff') + arms('#c9d3ea', SKIN.fair) + head(SKIN.fair, '#2f5f9a') + FRONT.fringe('#f7e09a')
    + line('M136 156 C190 122 322 122 376 156', '#e0b24a', 20) + path('M256 88 L280 128 L256 156 L232 128Z', '#7fc4ff') + both(lit('M140 160 C96 150 70 112 66 60 C92 78 104 76 114 72 C120 96 140 104 154 104Z', '#ffffff', 12)) + at(388, 396, 6, pole(200, 90, '#e0b24a') + path('M0 -300 L34 -226 L12 -196 L-12 -196 L-34 -226Z', '#eef6ff') + path('M0 -300 L34 -226 L12 -196 L0 -196Z', '#b9cbe8')),
  enchantress: () => BACK.long('#2f6e7a') + robe('#1f8f8a') + both(path('M256 484 L186 484 L240 392Z', '#f2c14e')) + path('M206 292 L306 292 L256 350Z', SKIN.tan) + belt('#f2c14e', '#ff7f9f') + arms(SKIN.tan, SKIN.tan) + both(line('M124 384 L164 392', '#f2c14e', 12)) + head(SKIN.tan, '#1f5a5a') + FRONT.side('#3a8896')
    + line('M140 160 C196 128 316 128 372 160', '#f2c14e', 12) + path('M256 130 L272 154 L256 184 L240 154Z', '#ff7f9f') + both(path('M124 236 L112 270 L124 292 L136 270Z', '#f2c14e')) + at(384, 372, 14, [-60, -30, 0, 30, 60].map((a, i) => `<g transform="rotate(${a})">${path('M-6 0 L-24 -104 C-10 -124 10 -124 24 -104 L6 0Z', i % 2 ? '#ff9fb6' : '#ff7f9f') + oval(0, -92, 9, 9, '#fff0b8')}</g>`).join('') + oval(0, 0, 14, 14, '#f2c14e')) + path('M118 372 C98 348 70 352 72 376 C74 398 100 412 118 424 C136 412 162 398 164 376 C166 352 138 348 118 372Z', '#ff7f9f'),
};

const NAMES = Object.keys(HEROES);
function drawHero(name) {
  if (!NAMES.includes(name)) return null;
  count = 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 512 512"><g transform="translate(8 18) scale(.97)">${HEROES[name]()}</g></svg>`;
}

module.exports = { drawHero, HERO_PICTURES: NAMES };
