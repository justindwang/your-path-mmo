// The monsters of floors 1, 3 and 4 and the wolf of floor 2, in the same look as the ones further down (art.js).
// h: art.js's drawing helpers
module.exports = ({ INK, dark, light, path, line, oval, pill, both, lit, smile, star }) => {
  const blush = (x, y, w = 24) => oval(x, y, w, w * 0.58, '#f7a9c4', 'opacity=".75"');
  const eye = (x, y) => pill(x, y, 30, 54, INK) + oval(x + 4, y - 12, 7, 9, '#ffffff');
  // a drop of jelly, its tip leaning over, with bubbles inside
  const DROP = 'M282 44 C268 96 300 128 352 172 C416 226 456 288 456 356 C456 440 372 476 256 476 C140 476 56 440 56 356 C56 260 128 204 176 150 C208 114 236 72 282 44Z';
  const jelly = (p, inside) => oval(256, 470, 214, 24, dark(p.main, 0.34))
    + lit('b', DROP, p.main, oval(318, 324, 196, 210, light(p.main, 0.14)) + inside) + eye(196, 330) + eye(324, 330) + smile(260, 354, 22) + blush(146, 372) + blush(374, 372);
  const ear = (p, tip) => path(`M150 236 C100 180 50 166 4 176 C16 236 60 290 142 300Z`, dark(p.main, 0.1)) + path('M140 250 C104 212 68 198 36 198 C52 236 84 266 134 280Z', tip);
  const goblin = (p, wear, hat) => both(ear(p, p.extra)) + wear
    + lit('b', 'M106 246 C106 150 170 92 256 92 C342 92 406 150 406 246 C406 338 344 392 256 392 C168 392 106 338 106 246Z', p.main, oval(316, 240, 164, 176, light(p.main, 0.12)))
    + eye(196, 244) + eye(316, 244) + line('M152 196 L224 214 M360 196 L288 214', INK, 14)
    + path('M236 262 C236 246 276 246 278 264 C296 290 280 306 256 306 C232 306 218 290 236 262Z', dark(p.main, 0.16))
    + line('M190 326 Q256 368 322 326', INK, 13) + path('M206 334 L232 346 L214 366Z', '#fffaf0') + path('M306 334 L280 346 L298 366Z', '#fffaf0') + hat;

  return {
    slime: p => jelly(p, oval(150, 420, 20, 20, light(p.main, 0.5)) + oval(394, 420, 14, 14, light(p.main, 0.5)) + oval(268, 190, 17, 17, light(p.main, 0.5)) + oval(310, 236, 10, 10, light(p.main, 0.5))),
    // the rare one: a nugget in the jelly and a shine all over
    goober: p => jelly(p, path('M214 178 L262 146 L314 172 L322 226 L270 258 L218 232Z', dark(p.main, 0.2)) + path('M262 146 L314 172 L270 200Z', '#ffffff') + path('M270 200 L314 172 L322 226 L270 258Z', p.extra))
      + star(98, 146, 50, p.glow) + star(428, 128, 62, p.glow) + star(462, 236, 28, p.glow),
    // sitting, with its tail up behind it
    wolf: p => path('M372 440 C470 440 506 350 474 262 C446 292 424 292 414 330 C404 368 384 384 350 390Z', dark(p.main, 0.2)) + path('M474 262 C446 292 424 292 418 318 C444 322 470 318 486 306 C484 290 480 276 474 262Z', p.extra)
      + lit('c', 'M136 484 C120 400 150 320 256 320 C362 320 392 400 376 484Z', p.main, oval(300, 410, 110, 110, light(p.main, 0.1)) + oval(256, 420, 56, 80, p.extra))
      + both(oval(196, 478, 44, 22, p.extra) + path('M110 210 C92 120 100 60 120 22 C170 50 214 92 232 140Z', dark(p.main, 0.16)) + path('M134 176 C122 120 126 90 134 70 C162 90 184 114 196 144Z', '#f2b8b5'))
      + lit('b', 'M66 270 L98 250 C100 160 170 106 256 106 C342 106 412 160 414 250 L446 270 L412 296 L424 330 L384 330 C352 376 306 396 256 396 C206 396 160 376 128 330 L88 330 L100 296Z', p.main,
        oval(330, 250, 170, 170, light(p.main, 0.12)) + path('M256 230 C300 230 330 262 372 268 C392 330 330 400 256 400 C182 400 120 330 140 268 C182 262 212 230 256 230Z', p.extra))
      + eye(182, 240) + eye(330, 240) + line('M138 192 L206 210 M374 192 L306 210', INK, 14) + oval(256, 292, 30, 21, INK) + oval(248, 285, 9, 5, '#ffffff')
      + line('M256 312 L256 330 M212 332 Q236 354 256 330 Q276 354 300 332', INK, 11) + path('M222 344 L240 346 L230 366Z', '#ffffff') + path('M290 344 L272 346 L282 366Z', '#ffffff'),
    // a leather cap and a patched vest
    goblin: p => goblin(p, path('M146 484 C146 400 190 372 256 372 C322 372 366 400 366 484Z', '#8a5a3c') + path('M256 372 C322 372 366 400 366 484 L256 484Z', '#a9744f') + line('M256 390 L256 484', '#5f3b27', 9) + path('M300 420 L342 414 L346 454 L304 458Z', '#d9b36a') + line('M294 428 l12 0 M298 450 l12 0 M336 424 l14 0 M338 446 l14 0', '#5f3b27', 6),
      path('M104 206 C104 104 172 46 256 46 C340 46 408 104 408 206 C356 158 156 158 104 206Z', '#8a5a3c') + path('M256 46 C340 46 408 104 408 206 C370 170 316 164 256 166Z', '#a9744f') + line('M112 200 C164 154 348 154 400 200', '#5f3b27', 13) + line('M256 52 L256 160', '#5f3b27', 9) + oval(256, 46, 19, 17, '#d9b36a')),
    // a fur cape and a crown of bone
    goblinking: p => `<g transform="translate(12 40) scale(.95)">${goblin(p, path('M56 484 C64 400 140 366 256 366 C372 366 448 400 456 484Z', '#8e3b5e') + path('M256 366 C372 366 448 400 456 484 L256 484Z', '#b04a72')
        + [112, 170, 228, 286, 344, 400].map((x, i) => oval(x, 398 - Math.sin((i + 0.5) / 6 * Math.PI) * 14, 40, 30, i < 3 ? '#dcd3c4' : '#f6efe2')).join('') + oval(256, 418, 24, 24, '#ffc93c') + oval(256, 418, 12, 12, '#ef5b6b'),
      path('M118 178 C108 116 98 70 78 22 C132 38 160 68 178 104 C190 62 200 22 232 -34 C262 0 270 20 280 -20 L300 86 C318 56 350 28 432 12 C410 72 402 120 394 178 C330 128 182 128 118 178Z', '#e2d5b8')
        + path('M280 -20 L300 86 C318 56 350 28 432 12 C410 72 402 120 394 178 C352 144 304 140 256 140 L262 6Z', '#f8efd8') + line('M124 170 C186 124 326 124 388 170', '#c39a3c', 20) + oval(256, 136, 21, 24, '#ef5b6b') + oval(250, 128, 6, 7, '#ffffff'))}</g>`,
    // a snail with a mossy rock for a shell
    rocksnail: p => { const c = '#9b94ad'; return path('M20 450 C30 414 80 412 130 412 L430 412 C470 414 500 440 502 474 L60 474 C34 474 16 468 20 450Z', dark(p.main, 0.12)) + path('M130 412 L430 412 C470 414 500 440 502 474 L200 474Z', p.main)
      + path('M176 420 L158 300 L196 190 L286 128 L396 150 L468 250 L470 352 L436 420Z', dark(c, 0.24)) + path('M250 420 L228 296 L286 128 L396 150 L468 250 L470 352 L436 420Z', c) + path('M286 128 L396 150 L468 250 L340 236Z', light(c, 0.3))
      + line('M352 312 C352 290 384 290 388 316 C392 352 342 364 318 338 C290 304 318 256 362 258 C412 262 436 306 424 352', dark(c, 0.4), 15)
      + path('M196 190 L286 128 L344 140 C330 168 306 160 296 186 C280 206 262 188 246 208 C232 222 210 214 188 214Z', '#83b36a')
      + line('M86 300 L62 214 M150 296 L160 210', dark(p.main, 0.1), 20) + oval(58, 196, 32, 34, '#ffffff') + oval(162, 192, 32, 34, '#ffffff') + oval(54, 200, 15, 19, INK) + oval(156, 196, 15, 19, INK) + oval(58, 192, 5, 7, '#ffffff') + oval(160, 188, 5, 7, '#ffffff')
      + lit('b', 'M20 430 C14 350 44 284 116 284 C188 284 214 340 208 474 L60 474 C34 474 22 460 20 430Z', p.main, oval(148, 380, 98, 116, light(p.main, 0.14)))
      + smile(100, 374, 20) + blush(52, 372, 19) + blush(158, 372, 19); },
  };
};
