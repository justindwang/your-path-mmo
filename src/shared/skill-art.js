// Skill pictures drawn by code, in the style of the ones the first Your Path had: a black shape
// with a glowing white edge, over a painted, lit-up color with dark corners. 'gen/skill-slash.svg' is the one for Slash.

// a shape in the picture: black inside, unless it says otherwise
const shape = (d, fill = '#08070a') => `<path d="${d}" fill="${fill}"/>`;
const edge = (d, width = 11) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
// glowing: the same lines again underneath, blurred, in the picture's own light
const figure = (d, fill) => `<path d="${d}" fill="none" stroke="var(--g)" stroke-width="34" stroke-linejoin="round" filter="url(#soft)"/>${shape(d, fill)}${edge(d)}`;
const streak = (d, width = 14, color = 'var(--g)') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width * 2.4}" stroke-linecap="round" stroke-linejoin="round" opacity=".55" filter="url(#soft)"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" filter="url(#hazy)"/>`;
const haze = (d, color = 'var(--g)', opacity = 0.6) => `<path d="${d}" fill="${color}" opacity="${opacity}" filter="url(#soft)"/>`;
const ring = (x, y, r) => `M${x - r} ${y} A${r} ${r} 0 1 1 ${x + r} ${y} A${r} ${r} 0 1 1 ${x - r} ${y}Z`;
const spin = (n, inner, x = 256, y = 256, from = 0) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${from + i * 360 / n} ${x} ${y})">${inner}</g>`).join('');
const move = (x, y, size, turn, inner) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${inner}</g>`;

// around 0,0, pointing up
const ARROW = 'M0 -120 L34 -52 L12 -60 L12 70 L40 104 L40 140 L0 112 L-40 140 L-40 104 L-12 70 L-12 -60 L-34 -52Z';
const BLADE = 'M0 -210 L34 -160 L34 70 L-34 70 L-34 -160Z';
const HILT = 'M-88 70 L88 70 L88 104 L22 104 L22 190 L-22 190 L-22 104 L-88 104Z';
const CROSS = 'M206 116 L306 116 L306 206 L396 206 L396 306 L306 306 L306 396 L206 396 L206 306 L116 306 L116 206 L206 206Z';

// light: the middle, dark: the corners, glow: edges and streaks
const PICTURES = {
  slash: { light: '#6b62a8', dark: '#100d20', glow: '#c9c0ff', draw: () => haze('M60 420 C60 180 200 60 450 50 C300 120 190 230 170 440Z', '#a79be8', 0.75)
    + streak('M78 380 C100 200 220 90 420 70', 12) + streak('M130 420 C150 260 260 150 440 120', 8) + move(270, 268, 1.05, 48, figure(BLADE) + figure(HILT)) },
  smash: { light: '#a85a1e', dark: '#1d0b04', glow: '#ffb04a', draw: () => haze(ring(256, 356, 150), '#ff9a2e', 0.7)
    + spin(12, streak('M256 176 L256 128', 13), 256, 340) + `<ellipse cx="256" cy="366" rx="166" ry="62" fill="none" stroke="#fff" stroke-width="10" filter="url(#hazy)"/>`
    + figure('M190 -20 L322 -20 L322 190 C366 206 372 250 356 292 C346 346 318 372 256 372 C190 372 160 342 154 288 C150 240 160 204 190 190Z') + edge('M204 366 L208 300 M256 370 L256 304 M308 364 L304 300', 9) },
  farshot: { light: '#3f7d5a', dark: '#06140e', glow: '#b6ffd2', draw: () => streak(ring(256, 256, 164), 12) + streak('M256 44 L256 132 M256 380 L256 468 M44 256 L132 256 M380 256 L468 256', 12)
    + haze(ring(256, 256, 90), '#a8ffcb', 0.4) + move(256, 256, 1.35, 45, figure(ARROW)) },
  fireball: { light: '#c43a12', dark: '#260503', glow: '#ffb545', draw: () => haze('M470 30 C330 60 190 150 110 300 C80 400 160 470 260 440 C400 380 450 210 470 30Z', '#ff7a1e', 0.95)
    + streak('M452 58 C360 110 300 160 262 214 M470 150 C410 200 360 240 330 290 M340 50 C260 90 200 140 168 200', 12)
    + figure('M88 338 C84 250 150 196 226 200 C214 168 232 136 262 120 C262 166 300 184 316 226 C340 292 322 440 210 446 C134 448 90 406 88 338Z', '#ffcf5a') + haze(ring(200, 350, 60), '#fffbe0', 1) },
  backstab: { light: '#8a2020', dark: '#190404', glow: '#ff8a7a', draw: () => streak('M60 40 L190 190 M130 20 L222 164 M30 110 L160 214', 13, '#ff5a4a')
    + figure('M404 176 A52 52 0 1 1 300 176 A52 52 0 1 1 404 176Z') + figure('M296 214 C220 214 168 268 150 348 L70 372 L64 424 L190 424 L250 352 L312 340 L356 440 L456 440 L456 398 L398 390 L352 262 C340 232 322 216 296 214Z') + move(208, 222, 0.62, 138, figure(BLADE) + figure(HILT)) },
  quickheal: { light: '#2fa56c', dark: '#04170f', glow: '#aaffd6', draw: () => haze(ring(256, 256, 170), '#7dffbf', 0.6) + `<path d="${CROSS}" fill="none" stroke="var(--g)" stroke-width="46" filter="url(#soft)"/>` + shape(CROSS, '#eafff4') + edge(CROSS, 10)
    + streak('M96 120 L96 68 M70 94 L122 94 M420 420 L420 372 M396 396 L444 396 M424 110 L424 78 M408 94 L440 94', 9) },
  vampiric: { light: '#9c1630', dark: '#1a0208', glow: '#ff7d92', draw: () => haze(ring(256, 220, 150), '#ff3558', 0.55)
    + figure('M256 60 C320 160 382 236 382 316 C382 392 326 446 256 446 C186 446 130 392 130 316 C130 236 192 160 256 60Z', '#c3123a') + haze('M190 330 C190 270 214 236 236 206 C222 270 214 330 230 392 C206 380 190 360 190 330Z', '#ffb3c0', 0.8)
    + figure('M174 262 C226 288 286 288 338 262 L318 362 L290 288 L222 288 L194 362Z', '#fff4f2') },
  haste: { light: '#3c8f3a', dark: '#071506', glow: '#ccff8a', draw: () => streak('M34 200 L170 200 M20 280 L142 280 M44 360 L166 360', 14) + haze(ring(320, 270, 150), '#b8ff6a', 0.35)
    + figure('M212 74 L342 74 L336 262 C372 296 440 300 458 346 C466 370 462 392 458 406 L206 406 C196 372 204 330 212 292Z') + edge('M206 370 L460 370 M222 128 L340 128', 9) + streak('M110 128 L150 72 L190 128 M110 172 L150 116 L190 172', 11) },
  bouncy: { light: '#6a55c4', dark: '#120b2c', glow: '#d3b8ff', draw: () => streak('M110 456 C200 484 312 484 402 456', 11) + streak('M96 90 C116 60 140 50 166 48 M416 90 C396 60 372 50 346 48', 11)
    + figure('M86 300 C74 196 150 122 256 122 C362 122 438 196 426 300 C420 384 350 404 256 404 C162 404 92 384 86 300Z', '#9a7df0') + haze('M140 260 C140 200 190 160 250 158 C200 190 176 230 172 290Z', '#ffffff', 0.75) + shape(ring(204, 282, 20)) + shape(ring(308, 282, 20)) + `<path d="M226 318 Q256 346 286 318" fill="none" stroke="#08070a" stroke-width="12" stroke-linecap="round"/>` },
  tunnel: { light: '#8c5a2c', dark: '#170b04', glow: '#ffcf8f', draw: () => haze(ring(256, 280, 190), '#d98e45', 0.5) + figure('M70 440 C70 230 140 110 256 110 C372 110 442 230 442 440Z', '#6b3d1c') + figure('M136 440 C136 290 180 200 256 200 C332 200 376 290 376 440Z')
    + haze('M214 440 C214 350 230 306 256 306 C282 306 298 350 298 440Z', '#fff0c8', 0.95) + streak('M60 90 L96 126 M452 90 L416 126 M256 34 L256 74', 11) },
  rockarmor: { light: '#7c7f8f', dark: '#121319', glow: '#dfe6ff', draw: () => haze(ring(256, 256, 180), '#b9c4ee', 0.4) + figure('M256 56 L420 116 L408 290 L336 404 L256 456 L176 404 L104 290 L92 116Z', '#4d505e')
    + shape('M256 56 L92 116 L104 290 L200 238Z', '#767a8c') + shape('M256 56 L420 116 L320 210Z', '#8f94a8') + shape('M176 404 L256 456 L336 404 L262 330Z', '#30323d') + edge('M256 56 L200 238 L104 290 M200 238 L320 210 L420 116 M320 210 L262 330 L176 404 M262 330 L336 404 M320 210 L408 290', 8) },
  saltspray: { light: '#5fa0b5', dark: '#081820', glow: '#e6fbff', draw: () => haze('M70 440 L470 60 L470 330Z', '#dff8ff', 0.6)
    + [[196, 214, 40, 12], [286, 150, 52, 40], [390, 104, 44, 70], [300, 268, 46, 20], [404, 214, 54, 55], [398, 330, 40, 8], [214, 318, 32, 60]].map(([x, y, r, turn]) => move(x, y, r / 50, turn, figure('M-42 -42 L42 -42 L42 42 L-42 42Z', '#f4fdff') + `<path d="M-42 -42 L42 42 M42 -42 L-42 42" stroke="#9cc9d8" stroke-width="7"/>`)).join('') + streak('M66 446 L150 362 M50 372 L118 322 M140 462 L196 396', 12) },
  chomp: { light: '#a01c1c', dark: '#180303', glow: '#ff9d8a', draw: () => haze(ring(256, 256, 170), '#ff3a2a', 0.5) + shape('M66 170 C150 80 362 80 446 170 L446 342 C362 432 150 432 66 342Z', '#2a0508')
    + figure('M60 176 C150 76 362 76 452 176 L410 262 L366 184 L318 280 L256 190 L194 280 L146 184 L102 262Z', '#fff6ee') + figure('M66 344 C150 440 362 440 446 344 L406 280 L360 346 L306 272 L256 344 L206 272 L152 346 L106 280Z', '#fff6ee') },
  burstblade: { light: '#3f8fd6', dark: '#04101f', glow: '#bfe9ff', draw: () => haze(ring(256, 256, 130), '#dff5ff', 0.9) + spin(8, streak('M256 150 L256 26', 13), 256, 256, 22) + spin(8, streak('M256 160 L256 90', 9), 256, 256)
    + move(256, 262, 1.02, 225, figure(BLADE) + figure(HILT)) },
  feralclaw: { light: '#a8411c', dark: '#1c0703', glow: '#ffa05a', draw: () => haze('M80 60 L430 60 L430 460 L80 460Z', '#ff6a2a', 0.35)
    + [[150, 92], [256, 62], [362, 92]].map(([x, y]) => figure(`M${x + 40} ${y} C${x + 46} ${y + 130} ${x + 10} ${y + 250} ${x - 70} ${y + 350} C${x - 36} ${y + 230} ${x - 14} ${y + 120} ${x + 40} ${y}Z`, '#fff1e0')).join('') },
  tripleshot: { light: '#2a8f94', dark: '#03161a', glow: '#9ffcff', draw: () => streak('M60 300 L150 230 M90 420 L190 330 M210 456 L290 378', 12) + move(214, 176, 1.05, 52, figure(ARROW, '#0c3a40')) + move(280, 262, 1.3, 52, figure(ARROW)) + move(368, 372, 1.05, 52, figure(ARROW, '#0c3a40')) },
  blessing: { light: '#e0a83c', dark: '#3a1f06', glow: '#fff3b8', draw: () => haze(ring(256, 200, 170), '#fff6c8', 0.85) + spin(12, streak('M256 60 L256 14', 9), 256, 236)
    + `<ellipse cx="256" cy="110" rx="82" ry="24" fill="none" stroke="var(--g)" stroke-width="34" filter="url(#soft)"/><ellipse cx="256" cy="110" rx="82" ry="24" fill="none" stroke="#fff" stroke-width="13"/>`
    + `<g>${[1, -1].map(way => `<g transform="translate(256 0) scale(${way} 1)">${figure('M36 300 C70 200 150 150 226 156 C222 200 206 226 184 240 C200 246 206 256 202 272 C186 296 164 304 144 304 C154 316 152 330 142 340 C108 360 66 350 36 340Z', '#fffdf2')}</g>`).join('')}</g>`
    + figure('M304 196 A48 48 0 1 1 208 196 A48 48 0 1 1 304 196Z') + figure('M256 250 C312 250 330 300 336 446 L176 446 C182 300 200 250 256 250Z') },
  skyspear: { light: '#4a78d8', dark: '#070f2c', glow: '#cfe0ff', draw: () => haze('M20 500 L500 20 L500 190 L190 500Z', '#a9c6ff', 0.65) + streak('M40 330 L230 140 M180 472 L372 280 M70 440 L130 380', 12)
    + move(268, 244, 1.15, 45, figure('M-12 -70 L12 -70 L12 236 L-12 236Z', '#141b38') + figure('M0 -226 L46 -128 L20 -66 L-20 -66 L-46 -128Z', '#f2f7ff')
      + [1, -1].map(way => `<g transform="scale(${way} 1)">${figure('M14 -46 C60 -74 112 -68 146 -96 C146 -48 112 -14 60 -8 C44 -4 26 -8 14 -16Z', '#fff')}</g>`).join('')) },
  zenstrike: { light: '#b98a4a', dark: '#1d1006', glow: '#ffe9b0', draw: () => streak('M352 96 C200 40 70 150 84 290 C98 420 260 480 372 400 C450 340 456 220 396 146', 30) + move(256, 262, 1.1, 14, figure('M-15 -230 L15 -230 L15 90 L-15 90Z', '#2b1a0c') + figure('M-46 90 L46 90 L46 112 L-46 112Z') + figure('M-13 112 L13 112 L13 210 L-13 210Z')) + edge('M226 140 L254 134 M240 226 L268 220', 7) },
  finalcut: { light: '#5a5fd0', dark: '#080920', glow: '#d3dcff', draw: () => haze(ring(300, 200, 150), '#aab8ff', 0.6) + figure('M330 40 C190 60 110 180 150 310 C180 410 290 470 400 430 C290 410 220 340 214 250 C208 160 250 84 330 40Z', '#eef2ff')
    + streak('M40 440 L470 90', 20, '#ffffff') + streak('M120 470 L480 180', 9) + figure('M330 214 L350 256 L394 262 L362 292 L370 336 L330 314 L290 336 L298 292 L266 262 L310 256Z') },
  photosynthesis: { light: '#7fae2e', dark: '#0f1c05', glow: '#f6ff9a', draw: () => haze(ring(256, 130, 130), '#fff59a', 0.9) + spin(10, streak('M256 40 L256 8', 11), 256, 130) + figure(ring(256, 130, 58), '#ffe45a')
    + figure('M242 452 L242 330 C180 336 120 300 104 226 C176 216 236 250 254 306 C270 250 334 210 412 226 C396 304 336 340 272 330 L272 452Z') + figure('M120 452 C160 414 352 414 392 452Z') + edge('M150 256 Q200 282 236 316 M362 256 Q314 280 280 316', 8) },
  evade: { light: '#5f8fae', dark: '#07141d', glow: '#dcf6ff', draw: () => haze(ring(230, 300, 170), '#cdeeff', 0.6) + [[150, 330, 74], [240, 380, 82], [330, 330, 78], [200, 250, 70], [292, 246, 74]].map(([x, y, r]) => haze(ring(x, y, r), '#ffffff', 0.3)).join('')
    + streak('M96 250 C96 170 190 150 210 210 C222 252 170 270 160 240 M416 400 C450 330 370 290 340 340 C326 372 360 396 378 372 M120 430 C190 470 300 474 360 446', 14, '#ffffff') + streak('M60 120 L150 90 M90 60 L170 40', 9) + move(300, 210, 0.98, 232, figure(BLADE) + figure(HILT)) },
  qishot: { light: '#1f8fa8', dark: '#03161c', glow: '#a4fff4', draw: () => streak('M40 470 C120 430 150 350 210 300 M30 380 C90 360 130 310 180 262 M130 484 C200 450 230 390 262 336', 15) + haze(ring(318, 200, 160), '#7dfff0', 0.75) + figure(ring(318, 200, 104), '#0b4a56')
    + streak('M318 200 C318 170 356 170 358 204 C360 250 290 262 274 214 C258 150 330 110 382 142', 13, '#ffffff') + spin(3, streak('M318 66 L318 40', 11), 318, 200, 30) },
  tempertantrum: { light: '#c4451c', dark: '#210603', glow: '#ffc06a', draw: () => haze(ring(256, 290, 190), '#ff7a2e', 0.7) + spin(9, streak('M256 58 L256 22', 14), 256, 270) + figure('M96 290 C96 190 166 130 256 130 C346 130 416 190 416 290 C416 390 346 440 256 440 C166 440 96 390 96 290Z', '#2a0a06')
    + edge('M150 226 L226 264 M362 226 L286 264', 20) + shape(ring(202, 296, 17), '#fff') + shape(ring(310, 296, 17), '#fff') + figure('M186 384 C200 338 312 338 326 384 C300 402 212 402 186 384Z', '#ff8a5a') },
  foxfire: { light: '#3a5fd0', dark: '#070a26', glow: '#9fd8ff', draw: () => haze(ring(256, 280, 190), '#5fb4ff', 0.7) + figure('M256 24 C300 96 380 120 412 200 C456 310 400 470 256 474 C112 470 56 310 100 200 C116 156 150 150 160 100 C200 120 236 96 256 24Z', '#1f6fe0')
    + figure('M146 214 L206 252 L306 252 L366 214 C382 300 340 392 256 430 C172 392 130 300 146 214Z', '#f4fbff') + shape('M190 306 L236 326 L196 334Z') + shape('M322 306 L276 326 L316 334Z') + shape('M238 384 L274 384 L256 406Z') },
  cashflow: { light: '#3c8f56', dark: '#06170c', glow: '#ffe88a', draw: () => haze(ring(256, 300, 170), '#ffe06a', 0.5) + figure('M206 150 L306 150 C410 220 436 330 400 410 C376 460 136 460 112 410 C76 330 102 220 206 150Z') + figure('M180 74 C220 96 236 70 256 74 C276 70 292 96 332 74 L306 150 L206 150Z') + figure(ring(256, 312, 74), '#ffd24a')
    + edge('M256 362 L256 262 M226 302 L256 262 L286 302', 14) + [[84, 130], [430, 120], [66, 250], [452, 236]].map(([x, y]) => figure(ring(x, y, 26), '#ffd24a')).join('') },
  cleanfinish: { light: '#4aa0c8', dark: '#06161f', glow: '#e2fbff', draw: () => haze('M40 420 C140 240 300 160 480 180 L480 330 C320 320 180 380 100 480Z', '#dff8ff', 0.8) + streak('M50 410 C160 250 300 190 470 200 M90 460 C200 330 320 270 470 276', 13, '#ffffff') + move(280, 236, 1, 38, figure('M-13 -230 L13 -230 L13 60 L-13 60Z') + figure('M-54 60 L54 60 L92 214 L-92 214Z') + edge('M-34 110 L-46 206 M0 110 L0 206 M34 110 L46 206', 8))
    + [[110, 150, 46], [400, 400, 40], [196, 80, 28]].map(([x, y, r]) => figure(`M${x} ${y - r} L${x + r * 0.24} ${y - r * 0.24} L${x + r} ${y} L${x + r * 0.24} ${y + r * 0.24} L${x} ${y + r} L${x - r * 0.24} ${y + r * 0.24} L${x - r} ${y} L${x - r * 0.24} ${y - r * 0.24}Z`, '#fff')).join('') },
  embrace: { light: '#c4457a', dark: '#240616', glow: '#ffc3dc', draw: () => haze(ring(256, 250, 170), '#ff7fb0', 0.65) + figure('M256 420 C120 330 80 240 116 166 C150 104 226 112 256 176 C286 112 362 104 396 166 C432 240 392 330 256 420Z', '#e0356f')
    + figure('M40 300 C110 250 180 262 250 300 C262 316 250 336 230 332 L160 318 C120 330 90 352 62 384Z') + figure('M472 246 C402 196 332 208 262 246 C250 262 262 282 282 278 L352 264 C392 276 422 298 450 330Z') + streak('M90 90 L90 50 M70 70 L110 70 M424 100 L424 60 M404 80 L444 80', 9) },
  goldentouch: { light: '#c98a1c', dark: '#241403', glow: '#fff0a0', draw: () => haze(ring(300, 140, 150), '#fff2a0', 0.95) + spin(10, streak('M300 34 L300 6', 12), 300, 132) + figure('M300 60 L318 114 L372 132 L318 150 L300 204 L282 150 L228 132 L282 114Z', '#fffbe0')
    + figure('M270 214 C292 206 312 218 312 242 L312 320 C350 312 400 324 404 366 L396 480 L200 480 C190 440 140 410 128 372 C132 346 164 344 184 362 L228 400 L244 240 C246 226 256 216 270 214Z') + edge('M312 330 L312 376 M356 330 L354 380', 9) },
  intuition: { light: '#7a3fb8', dark: '#12061f', glow: '#eec3ff', draw: () => haze(ring(256, 270, 170), '#d88aff', 0.6) + [-50, -25, 0, 25, 50].map(a => `<g transform="rotate(${a} 256 300)">${streak('M256 88 L256 40', 13)}</g>`).join('') + figure('M40 280 C120 170 200 136 256 136 C312 136 392 170 472 280 C392 390 312 424 256 424 C200 424 120 390 40 280Z') + figure(ring(256, 280, 92), '#b45cf0') + shape(ring(256, 280, 44)) + shape(ring(284, 250, 18), '#fff') },
};

const NAMES = Object.keys(PICTURES);
function drawSkill(name) {
  if (!NAMES.includes(name)) return null;
  const { light, dark, glow, draw } = PICTURES[name];
  const seed = NAMES.indexOf(name) + 3;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 512 512"><defs>`
    + `<radialGradient id="bg" cx=".5" cy=".46" r=".72"><stop offset="0" stop-color="${light}"/><stop offset=".55" stop-color="${light}" stop-opacity=".72"/><stop offset="1" stop-color="${dark}"/></radialGradient>`
    + `<radialGradient id="corners" r=".74"><stop offset=".62" stop-color="${dark}" stop-opacity="0"/><stop offset="1" stop-color="${dark}" stop-opacity=".85"/></radialGradient>`
    + '<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="15"/></filter><filter id="hazy" x="-50%" y="-50%" width="200%" height="200%" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="2.5"/></filter>'
    // brush marks: stretched noise, only light and dark
    + `<filter id="paint" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006 .019" numOctaves="4" seed="${seed}"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  2.6 0 0 0 -1.05"/></filter>`
    + '<clipPath id="card"><rect width="512" height="512" rx="84"/></clipPath></defs>'
    + `<g clip-path="url(#card)" style="--g:${glow}"><rect width="512" height="512" fill="${dark}"/><rect width="512" height="512" fill="url(#bg)"/><g transform="rotate(-38 256 256)"><rect x="-140" y="-140" width="792" height="792" filter="url(#paint)" opacity=".2"/></g>`
    + `${draw()}<rect width="512" height="512" fill="url(#corners)"/></g></svg>`;
}

module.exports = { drawSkill, SKILL_PICTURES: NAMES };
