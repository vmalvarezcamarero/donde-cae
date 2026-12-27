/* GUS 07 · muñeco articulado de Gravle. Dibuja en un canvas 2D: Gus.draw(ctx, x, y, escala, pose)
   (x, y) es la cintura. Las poses son números: se pueden mezclar (Gus.mix) para animar. */
(function (root) {
  const INK = '#0d0b12', YEL = '#ffd21f', SUIT = '#2b50b8', NAVY = '#17307c', BONE = '#fdf6ea', TAU = Math.PI * 2;
  const rad = (d) => d * Math.PI / 180, P = (d) => new Path2D(d), cl = (v, a, b) => Math.max(a, Math.min(b, v));
  let S = 31; const R = () => (S = (S * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + (b - a) * R();
  const SCR = [...Array(26)].map(() => [rr(210, 392), rr(92, 236), rr(6, 26), rr(-7, 7), rr(1, 2.6), R() < .6 ? '#8a4a22' : '#ffe6c6', rr(.25, .6)]);
  const SKULL = P('M300 62 C 392 62 420 130 414 204 C 410 252 398 284 376 306 L 226 306 C 204 284 190 252 187 204 C 182 130 208 62 300 62Z');
  let g;
  const st = (c, w, cap = 'round') => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = cap; g.lineJoin = 'round'; };
  const line = (d, c, w, a = 1) => { g.save(); g.globalAlpha *= a; st(c, w); g.stroke(P(d)); g.restore(); };
  const shape = (d, f, w = 5, c = INK) => { const p = typeof d === 'string' ? P(d) : d; g.fillStyle = f; g.fill(p); if (w) { st(c, w); g.stroke(p); } };
  const at = (x, y, r, f, sx = 1, sy = sx) => { g.save(); g.translate(x, y); g.rotate(rad(r)); g.scale(sx, sy); f(); g.restore(); };
  const lg = (x0, y0, x1, y1, ...s) => { const q = g.createLinearGradient(x0, y0, x1, y1); s.forEach(([o, c]) => q.addColorStop(o, c)); return q; };
  const vinyl = (x0, y0, x1, y1) => lg(x0, y0, x1, y1, [0, '#ffcf95'], [.45, '#f0a463'], [1, '#b9632f']);
  const metal = (r) => lg(-r, -r, r, r, [0, '#f4f6f8'], [.5, '#9aa2ab'], [1, '#555c66']);
  const cap = (x0, y0, x1, y1, w, f) => { st(INK, w + 9); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); st(f, w); g.stroke(); };

  // Marca: símbolo del centro de gravedad
  function mark(x, y, r, rot = 0, bg = YEL) { at(x, y, rot, () => { g.fillStyle = INK; g.beginPath(); g.arc(0, 0, r * 1.12, 0, TAU); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.fillStyle = INK; for (const a of [-Math.PI / 2, Math.PI / 2]) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, a, a + Math.PI / 2); g.fill(); } st('rgba(255,255,255,.75)', r * .11); g.beginPath(); g.arc(0, 0, r * .8, rad(200), rad(250)); g.stroke(); }); }
  function tape(x, y, w, h, r, c = '#c3c8cd') { at(x, y, r, () => { const a = -w / 2, b = w / 2, t = -h / 2; let d = `M${a} ${t}`; const n = 4, s = h / n; for (let i = 0; i < n; i++) d += ` l${i % 2 ? -4 : 4} ${s / 2} l${i % 2 ? 4 : -4} ${s / 2}`; d += ` H${b}`; for (let i = 0; i < n; i++) d += ` l${i % 2 ? 4 : -4} ${-s / 2} l${i % 2 ? -4 : 4} ${-s / 2}`; d += 'Z'; shape(d, c, 2.6, c === '#191720' ? '#191720' : '#5b6168'); line(`M${a + 9} ${t + h * .3} H${b - 9} M${a + 15} ${t + h * .66} H${b - 18}`, c === '#191720' ? '#5a5665' : '#eef1f3', 2.6, .7); }); }

  /* ---- Manos. La muñeca está en (0,0) y los dedos apuntan hacia arriba. m = -1 refleja ---- */
  const FG = () => vinyl(-28, -60, 30, 10);
  function hand(kind, m, k = 1) {
    if (kind === 'none') return; g.save(); g.scale(m * k, k); const f = FG(), W = 14.5;
    const palm = () => shape('M-24 7 C -33 -16 -29 -44 0 -47 C 29 -44 33 -16 24 7 Z', f);
    const fist = () => shape('M-25 7 C -36 -14 -33 -46 -4 -49 C 27 -52 38 -20 26 7 Z', f);
    const fan = (xs) => xs.forEach(([x, a, l]) => cap(x, -40, x + Math.sin(rad(a)) * l, -40 - Math.cos(rad(a)) * l, W, f));
    const curls = () => line('M-14 -45 V-30 M0 -47 V-31 M14 -45 V-30', INK, 4);
    if (kind === 'open') { fan([[-18, -16, 34], [-6, -5, 41], [7, 6, 41], [18, 18, 33]]); palm(); g.fillStyle = f; g.fillRect(-20, -44, 40, 14); cap(-22, -14, -48, -34, 15, f); g.fillStyle = f; g.beginPath(); g.arc(-16, -14, 12, 0, TAU); g.fill(); line('M-10 -10 C -4 -20 6 -22 14 -18', '#9c5526', 3.4, .8); }
    else if (kind === 'rest') { shape('M-22 6 C -29 -16 -27 -44 -20 -58 C -12 -68 14 -68 21 -58 C 29 -42 29 -14 23 6 Z', f); line('M-9 -61 V-40 M5 -63 V-41', INK, 4); cap(-21, -18, -27, -44, 13, f); }
    else if (kind === 'fist') { fist(); curls(); cap(-20, -14, 6, -19, 14, f); }
    else if (['point', 'two', 'three'].includes(kind)) { const n = { point: [[-13, -3, 50]], two: [[-13, -10, 47], [4, 9, 48]], three: [[-16, -15, 42], [-1, 0, 48], [14, 15, 42]] }[kind]; fan(n); fist(); g.fillStyle = f; n.forEach(([x]) => g.fillRect(x - 6, -46, 12, 12)); if (kind === 'point') line('M4 -46 V-31 M17 -44 V-29', INK, 4); if (kind === 'two') line('M19 -43 V-28', INK, 4); cap(-20, -13, 8, -18, 14, f); }
    else if (kind === 'thumb') { cap(-13, -34, -17, -76, 18, f); shape('M-28 6 C -36 -12 -34 -42 -14 -46 H 14 C 34 -46 36 -8 26 6 Z', f); g.fillStyle = f; g.fillRect(-21, -45, 17, 12); line('M2 -33 H27 M4 -20 H30 M4 -7 H28', INK, 4); }
    else if (kind === 'pinch') { fan([[2, 4, 42], [13, 15, 40], [22, 28, 33]]); palm(); g.fillStyle = f; g.fillRect(-4, -44, 26, 12); const ring = () => { g.beginPath(); g.ellipse(-25, -50, 15, 17, 0, 0, TAU); g.stroke(); }; st(INK, 23); ring(); st(f, 14); ring(); g.fillStyle = f; g.beginPath(); g.arc(-12, -30, 10, 0, TAU); g.fill(); }
    else if (kind === 'mitt') { shape('M-20 7 C -27 -18 -25 -62 -14 -84 C -6 -94 8 -93 14 -84 C 25 -62 30 -16 22 7 Z', f); line('M-6 -86 C -7 -72 -7 -62 -6 -52 M6 -86 C 7 -72 8 -62 7 -52', INK, 3.6); cap(-19, -16, -40, -44, 14, f); g.fillStyle = f; g.beginPath(); g.arc(-13, -17, 10, 0, TAU); g.fill(); }
    else if (kind === 'you') { shape('M-30 14 C -40 -10 -34 -44 0 -50 C 38 -52 50 -16 32 14 Z', f); line('M16 -44 C 26 -36 28 -26 26 -14 M30 -38 C 38 -28 38 -18 35 -8', INK, 4); cap(-26, 6, 8, 8, 15, f); st(INK, 49); g.beginPath(); g.moveTo(2, -20); g.lineTo(-9, -34); g.stroke(); st(f, 40); g.stroke(); g.fillStyle = '#ffd9a6'; g.beginPath(); g.ellipse(-13, -38, 15, 15, 0, 0, TAU); g.fill(); line('M-31 -28 C -30 -16 -20 -11 -8 -13', '#9c5526', 3.4, .8); line('M-20 -46 C -16 -50 -9 -51 -4 -48', '#fff', 4, .8); }
    line('M-24 6 C -10 11 10 11 24 6', INK, 5); g.restore();
  }
  const SH = { L: [178, 436], R: [424, 436] };
  // brazo con codo: cinemática inversa sencilla y tubo suave
  function armPath(side, a) {
    const [sx, sy] = SH[side], [wx, wy] = a.h, dx = wx - sx, dy = wy - sy, d = Math.hypot(dx, dy) || 1, L = Math.max(94, d / 1.93), h = Math.sqrt(Math.max(0, L * L - d * d / 4)), mx = sx + dx / 2, my = sy + dy / 2;
    // los dos codos posibles; b elige: fuera (por defecto), dentro, abajo o arriba
    const E = [1, -1].map((k) => [mx - k * dy / d * h, my + k * dx / d * h]), m = a.b || 'out', sc = { out: (e) => Math.abs(e[0] - 300), in: (e) => -Math.abs(e[0] - 300), down: (e) => e[1], up: (e) => -e[1] }[m], [ex, ey] = sc(E[0]) >= sc(E[1]) ? E[0] : E[1];
    return { sx, sy, wx, wy, ex, ey, cx: 2 * ex - (sx + wx) / 2, cy: 2 * ey - (sy + wy) / 2 };
  }
  function sleeve(q, stump) {
    const cv = (t0, t1) => { g.beginPath(); for (let i = 0; i <= 18; i++) { const t = t0 + (t1 - t0) * i / 18, u = 1 - t; g.lineTo(u * u * q.sx + 2 * u * t * q.cx + t * t * q.wx, u * u * q.sy + 2 * u * t * q.cy + t * t * q.wy); } };
    const e = stump ? .5 : 1; st(INK, 62); cv(0, e); g.stroke(); st(SUIT, 50); g.stroke(); g.save(); g.translate(-11, -9); st('#6f94f0', 8); cv(.12, e * .82); g.globalAlpha *= .65; g.stroke(); g.restore();
    const t = .72, u = 1 - t; return [u * u * q.sx + 2 * u * t * q.cx + t * t * q.wx, u * u * q.sy + 2 * u * t * q.cy + t * t * q.wy, Math.atan2(2 * u * (q.cy - q.sy) + 2 * t * (q.wy - q.cy), 2 * u * (q.cx - q.sx) + 2 * t * (q.wx - q.cx)) * 180 / Math.PI, () => { const x = .25 * q.sx + .5 * q.cx + .25 * q.wx, y = .25 * q.sy + .5 * q.cy + .25 * q.wy; return [x, y]; }];
  }
  function arm(side, p) {
    const a = p['arm' + side], q = armPath(side, a), off = p.off === 'arm' + side, s = sleeve(q, off);
    if (off) { const [x, y] = s[3](); wires(x, y, side === 'L' ? 150 : 30); return; }
    if (side === 'R') tape(s[0], s[1], 34, 66, s[2]);
    if (a.p) prop(a.p, q.wx, q.wy, a);
    at(q.wx, q.wy, a.r, () => hand(a.s, (side === 'R' ? 1 : -1) * (a.f || 1), a.k || 1));
  }
  function wires(x, y, r) { at(x, y, r, () => { shape('M-6 -23 C 6 -26 12 -8 12 0 C 12 10 6 25 -6 23Z', '#24222c'); line('M6 -9 C 22 -12 20 -26 36 -24', '#c0392b', 7); line('M8 3 C 26 4 26 14 42 8', YEL, 7); line('M4 12 C 18 18 16 30 30 32', '#3fae6b', 7); }); }

  /* ---- Utensilios ---- */
  function prop(k, x, y, a) {
    if (k === 'mug') at(x + (a.px ?? -46), y + (a.py ?? -28), a.pr || 0, () => { st(INK, 21); g.beginPath(); g.ellipse(34, 4, 17, 20, 0, 0, TAU); g.stroke(); st('#fff', 11); g.stroke(); shape('M-36 -40 H36 V26 C 36 42 26 48 0 48 C -26 48 -36 42 -36 26Z', '#ffffff'); g.fillStyle = '#4a2413'; g.beginPath(); g.ellipse(0, -40, 36, 9, 0, 0, TAU); g.fill(); st(INK, 5); g.stroke(); g.fillStyle = '#e2583a'; g.font = '400 40px "Saira Stencil One"'; g.textAlign = 'center'; g.fillText('#1', -8, 22); line('M-26 -22 V18', '#c9d2dc', 5); });
    if (k === 'marble') at(x + (a.px ?? 0), y + (a.py ?? -70), 0, () => ball(0, 0, 27));
    if (k === 'roll') at(x + (a.px ?? 0), y + (a.py ?? -46), a.pr || 0, () => { g.fillStyle = '#c3c8cd'; g.beginPath(); g.arc(0, 0, 36, 0, TAU); g.arc(0, 0, 17, 0, TAU, true); g.fill('evenodd'); st(INK, 5); g.beginPath(); g.arc(0, 0, 36, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 17, 0, TAU); g.stroke(); st('#8b9299', 3); g.beginPath(); g.arc(0, 0, 27, 0, TAU); g.stroke(); });
    if (k === 'arm') at(x + (a.px ?? 0), y + (a.py ?? -20), a.pr || 0, () => { st(INK, 62); g.beginPath(); g.moveTo(0, 34); g.quadraticCurveTo(16, -30, 0, -84); g.stroke(); st(SUIT, 50); g.stroke(); tape(8, -40, 66, 32, 0); at(0, -96, 4, () => hand('open', 1)); wires(0, 40, 90); });
    if (k === 'jaw') at(x + (a.px ?? 0), y + (a.py ?? -40), a.pr || 0, () => { g.translate(-301, -306); jaw(0); });
  }
  function ball(x, y, r) { g.fillStyle = '#e2583a'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); st(INK, Math.max(3, r * .18)); g.stroke(); st('#ffd9c4', r * .2); g.beginPath(); g.arc(x, y, r * .6, rad(190), rad(250)); g.stroke(); }

  /* ---- Cabeza ---- */
  function jaw(chin) { shape('M247 262 H355 V300 C 355 334 336 350 301 350 C 266 350 247 334 247 300Z', vinyl(250, 256, 350, 350), 6); shape('M256 268 H346 V282 H256Z', BONE, 4); line('M274 268 v14 M292 268 v14 M310 268 v14 M328 268 v14', INK, 3); line('M280 318 C 292 326 310 326 322 318', '#9c5526', 4); }
  function brow(x, y, r, w) { tape(x, y, w, 19, r, '#191720'); }
  function head(p) {
    const j = p.jaw, h = p.head; g.save(); g.translate(300 + h[0], 335 + h[1]); g.rotate(rad(h[2])); g.translate(-300, -335);
    shape(`M246 ${254 + j} C 246 ${322 + j} 262 ${336 + j} 300 ${336 + j} C 340 ${336 + j} 356 ${322 + j} 356 ${254 + j}Z`, '#1d0d10', 0);
    shape(SKULL, vinyl(190, 62, 414, 306), 6);
    g.save(); g.clip(SKULL);
    g.fillStyle = lg(330, 180, 424, 214, [0, 'rgba(125,58,22,0)'], [1, 'rgba(125,58,22,.62)']); g.fillRect(180, 50, 250, 270);
    { const q = g.createRadialGradient(246, 112, 6, 246, 128, 78); q.addColorStop(0, 'rgba(255,245,222,.85)'); q.addColorStop(1, 'rgba(255,245,222,0)'); g.fillStyle = q; g.fillRect(180, 50, 160, 170); }
    for (const [x, y, l, d, w, c, a] of SCR) line(`M${x} ${y} l${l} ${d}`, c, w, a);
    line('M300 62 V 150', '#9c5526', 3, .6);
    at(366, 104, 34, () => { g.fillStyle = '#a95c2b'; g.beginPath(); g.ellipse(0, 0, 36, 23, 0, 0, TAU); g.fill(); g.fillStyle = '#d98f55'; g.beginPath(); g.ellipse(5, 6, 27, 14, 0, 0, TAU); g.fill(); }); line('M338 84 C 352 78 378 88 394 112', '#6b3213', 4.5); g.restore();
    st(INK, 6); g.stroke(SKULL);
    // cortinilla de cables
    if (p.hair !== 0) for (const [d, w] of [['M206 104 C 236 62 300 46 362 70 C 378 76 386 84 392 92', 6.5], ['M202 118 C 232 78 296 62 346 80', 5.5], ['M214 90 C 246 46 312 34 372 60 C 388 68 396 66 402 58', 5.5]]) line(d, INK, w);
    mark(222, 128, 19, -14);
    g.fillStyle = '#1d0d10'; g.fillRect(243, 252, 116, 20 + j); if (j > 20) { g.save(); g.beginPath(); g.rect(246, 252, 110, 18 + j); g.clip(); g.fillStyle = '#a83b3b'; g.beginPath(); g.ellipse(300, 274 + j, 42, 6 + j * .32, 0, 0, TAU); g.fill(); g.restore(); }
    if (p.off !== 'jaw') { g.save(); g.translate(0, j); jaw(); g.restore(); }
    else line('M262 262 V292 M300 262 V306 M338 262 V290', '#8a4a22', 5);
    shape('M252 250 H350 V266 H252Z', BONE, 4); line('M272 250 v16 M291 250 v16 M328 250 v16', INK, 3); g.fillStyle = INK; g.fillRect(310, 250, 18, 16);
    if (p.off !== 'jaw') line(`M240 244 L 247 ${278 + j * .8} M362 244 L 355 ${278 + j * .8}`, INK, 5); for (const x of [238, 364]) at(x, 244, 0, () => { g.fillStyle = metal(7); g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill(); st(INK, 3.5); g.stroke(); });
    // palillo
    if (p.pick !== 0 && p.off !== 'jaw') { const a = p.pick ?? -16; at(337, 268 + j * .5, a, () => { st(INK, 11); g.beginPath(); g.moveTo(0, 0); g.lineTo(66, 0); g.stroke(); st('#f3d9a0', 5.5); g.stroke(); }); }
    // ojo impreso
    const ex = 256, ey = 196, s = p.ps, open = P(`M${ex + 27} ${ey} A 27 33 0 1 1 ${ex - 27} ${ey} A 27 33 0 1 1 ${ex + 27} ${ey}Z`); shape(open, BONE, 5);
    g.save(); g.clip(open); const px = ex + cl(p.pup[0], -14, 14), py = ey + cl(p.pup[1], -17, 17); g.fillStyle = INK; g.beginPath(); g.ellipse(px, py, 13 * s, 17 * s, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(px - 5 * s, py - 7 * s, 4.8 * s, 0, TAU); g.fill();
    if (p.lid > .85) { g.fillStyle = '#e79a5b'; g.fillRect(ex - 32, ey - 40, 64, 80); const u = p.arc ? -1 : 1; line(`M${ex - 17} ${ey + 4 - u * 5} Q ${ex} ${ey + 4 + u * 17} ${ex + 17} ${ey + 4 - u * 5}`, INK, 6.5); } else if (p.lid > 0) { const y = ey - 34 + 68 * p.lid; g.fillStyle = '#e79a5b'; g.fillRect(ex - 32, ey - 40, 64, y - ey + 40); line(`M${ex - 32} ${y} Q ${ex} ${y + 4} ${ex + 32} ${y}`, INK, 6); } g.restore(); st(INK, 5); g.stroke(open);
    // ojo tornillo, con muelle si salta
    const o = p.pop || 0, X = 346 + o * 74, Y0 = 196 - o * 34; if (o > .02) { g.fillStyle = '#1d0d10'; g.beginPath(); g.arc(346, 196, 31, 0, TAU); g.fill(); st(INK, 5); g.stroke(); let d = 'M346 196'; for (let i = 1; i <= 7; i++) { const t = i / 7.4; d += ` L${346 + (X - 346) * t + (i % 2 ? 9 : -9)} ${196 + (Y0 - 196) * t + (i % 2 ? 13 : -13)}`; } d += ` L${X} ${Y0}`; line(d, INK, 10); line(d, '#aab2bb', 4.5); }
    at(X, Y0, 0, () => { g.fillStyle = '#2a2730'; g.beginPath(); g.arc(0, 0, 33, 0, TAU); g.fill(); g.fillStyle = metal(29); g.beginPath(); g.arc(0, 0, 29, 0, TAU); g.fill(); st(INK, 4); g.stroke(); at(0, 0, p.screw, () => { shape('M-6 -19 h12 v13 h13 v12 h-13 v13 h-12 v-13 h-13 v-12 h13Z', '#1b1922', 0); line('M-5 -17 h10 M-18 -5 h11', '#fff', 2.5, .5); }); line('M-19 -15 A 24 24 0 0 1 -2 -24', '#fff', 5, .9); });
    if (o < .3) line('M372 226 l9 11 M322 228 l-6 11', INK, 3.5);
    brow(252, 146 + p.browL[1], p.browL[0], 74); brow(350, 143 + p.browR[1], p.browR[0], 78);
    line('M196 246 l16 8 M194 260 l17 5 M200 274 l16 3', INK, 4, .7);
    if (p.tapes > 0) tape(328, 306 + 0, 58, 24, -24); if (p.tapes > 1) tape(214, 214, 46, 22, 62); if (p.tapes > 2) tape(286, 90, 62, 24, 12);
    g.restore();
  }

  function torso(p) {
    if (p.legs) { for (const [hx, fx] of [[236, 222], [366, 380]]) { st(INK, 96); g.beginPath(); g.moveTo(hx, 640); g.quadraticCurveTo((hx + fx) / 2 + (hx < 300 ? -10 : 10), 730, fx, 806); g.lineCap = 'butt'; g.stroke(); st(SUIT, 84, 'butt'); g.stroke(); } line('M206 660 C 194 720 186 770 184 812', '#7f9ff0', 9, .5); tape(368, 742, 66, 34, -8); for (const [x, m] of [[214, -1], [388, 1]]) { g.save(); g.translate(x, 838); g.scale(m, 1); shape('M-44 -34 H42 V6 C 66 8 78 24 78 42 H-46 Z', '#24222c', 6); shape('M-48 40 H80 V54 H-48Z', '#0d0b12', 0); line('M-22 -14 H26 M-22 2 H30', '#f2b531', 5); g.restore(); } }
    const B = P('M176 396 C 206 374 250 366 300 366 C 350 366 394 374 424 396 C 446 414 450 470 448 ' + (p.legs ? 648 : 760) + ' H152 C 150 470 154 414 176 396Z'); shape(B, lg(152, 366, 448, 640, [0, '#4a74df'], [.5, SUIT], [1, NAVY]), 6);
    line('M186 412 C 172 440 168 520 170 560', '#7f9ff0', 10, .55); line('M300 392 V570', INK, 4); g.setLineDash([4, 6]); g.lineDashOffset = 0; line('M300 392 V570', '#c3c8cd', 2.4); g.setLineDash([]);
    shape('M250 370 L 300 420 L 350 370 L 366 380 L 308 444 H292 L 234 380Z', NAVY, 5);
    mark(232, 500, 34); at(366, 496, 0, () => { shape('M-42 -30 H42 V30 H-42Z', '#f3ead8', 4); g.fillStyle = INK; g.textAlign = 'center'; g.font = '400 44px "Saira Stencil One"'; g.fillText('07', 0, 22); g.font = '400 13px "Saira Stencil One"'; g.fillText('G . U . S .', 0, -15); });
    g.save(); g.clip(B); g.fillStyle = YEL; g.fillRect(150, 567, 300, 24); g.fillStyle = INK; for (let x = 146; x < 460; x += 34) { g.beginPath(); g.moveTo(x, 591); g.lineTo(x + 14, 567); g.lineTo(x + 31, 567); g.lineTo(x + 17, 591); g.fill(); } g.restore(); line('M153 566 H447 M153 592 H447', INK, 4);
    // flexómetro al cinto
    at(196, 590, 0, () => { shape('M-26 -14 C -26 -26 22 -26 26 -8 V26 H-26Z', '#e2583a', 5); g.fillStyle = BONE; g.beginPath(); g.arc(-2, 4, 12, 0, TAU); g.fill(); st(INK, 3.5); g.stroke(); shape('M24 16 h16 v9 h-16Z', '#f6d96a', 3.5); });
    if (p.tapes > 3) tape(266, 470, 70, 30, -20);
  }
  function neck(p) { const n = 3 + Math.round(cl(-p.head[1], 0, 60) / 11); for (let i = 0; i < n; i++) { const t = i / Math.max(1, n - 1); g.fillStyle = i % 2 ? '#24222c' : '#47444f'; g.beginPath(); g.ellipse(300 + p.head[0] * t * .6, 374 - i * 11, 45 - (i % 2) * 5, 12, 0, 0, TAU); g.fill(); st(INK, 4); g.stroke(); } }

  const BASE = { x: 0, y: 0, lean: 0, head: [0, 0, -4], jaw: 5, lid: .2, pup: [3, 3], ps: 1, browL: [-8, 0], browR: [10, -8], screw: 22, pop: 0, pick: -16, tapes: 0, armL: { h: [106, 556], r: 186, s: 'rest', z: 1 }, armR: { h: [498, 556], r: 174, s: 'rest', z: 0 } };
  const mk = (o) => ({ ...BASE, ...o, armL: { ...BASE.armL, ...(o.armL || {}) }, armR: { ...BASE.armR, ...(o.armR || {}) } });
  const HIP = { h: [160, 566], r: 70, s: 'fist', z: 0 };
  // z: 0 detrás del cuerpo · 1 delante del cuerpo · 2 delante de la cabeza
  const POSES = {
    talk: mk({ jaw: 16, armR: { h: [500, 448], r: 38, s: 'mitt', b: 'down' } }),
    hook: mk({ jaw: 20, head: [0, 0, 5], pup: [9, -9], lid: .05, browL: [-12, -10], browR: [14, -14], armR: { h: [506, 296], r: 6, s: 'point' }, armL: HIP }),
    bar: mk({ lean: 5, head: [10, 14, 7], lid: .42, pup: [8, 2], browR: [14, -16], pick: -26, armR: { h: [402, 392], r: -40, s: 'fist', z: 2, b: 'down' }, armL: { h: [230, 560], r: 98, s: 'rest', z: 1 } }),
    think: mk({ head: [0, 2, -8], lid: .12, pup: [10, -13], browL: [-2, 4], browR: [16, -20], jaw: 2, pick: -34, armR: { h: [392, 408], r: -40, s: 'point', z: 2, b: 'down' }, armL: { h: [330, 560], r: 82, s: 'rest', z: 1 } }),
    simple: mk({ jaw: 14, head: [0, 0, -7], lid: .42, pup: [4, 2], browL: [-6, -4], browR: [12, -14], armR: { h: [486, 408], r: 8, s: 'pinch' }, armL: HIP }),
    trust: mk({ jaw: 10, head: [0, 0, 6], lid: .36, browL: [-14, -8], browR: [14, -10], armR: { h: [408, 520], r: -82, s: 'mitt', z: 1 }, armL: HIP }),
    bet: mk({ jaw: 26, head: [0, -2, 5], lid: .04, browL: [-14, -10], browR: [14, -14], armR: { h: [500, 400], r: 6, s: 'thumb', k: 1.12 } }),
    cross: mk({ head: [0, 0, -5], lid: .48, pup: [5, 1], browL: [6, 2], browR: [-4, -4], jaw: 3, armR: { h: [206, 524], r: -92, s: 'none', z: 1, b: 'down' }, armL: { h: [372, 512], r: 80, s: 'mitt', z: 1, b: 'down' } }),
    mug: mk({ head: [0, 0, 6], lid: .5, pup: [6, 3], jaw: 4, browR: [12, -12], armR: { h: [506, 440], r: -14, s: 'fist', z: 1, p: 'mug', px: -60, py: -24, b: 'down' }, armL: HIP }),
    three: mk({ jaw: 12, lid: .1, pup: [2, 0], armR: { h: [498, 372], r: 4, s: 'three', k: 1.12 }, armL: HIP }),
    two: mk({ jaw: 12, lid: .1, pup: [2, 0], armR: { h: [498, 372], r: 4, s: 'two', k: 1.12 }, armL: HIP }),
    one: mk({ jaw: 12, lid: .1, pup: [2, 0], armR: { h: [498, 372], r: 4, s: 'point', k: 1.12 }, armL: HIP }),
    watch: mk({ head: [4, 6, 8], lid: 0, pup: [10, -15], jaw: 8, browL: [-16, -12], browR: [16, -14], armR: { h: [398, 556], r: -20, s: 'fist', z: 1 }, armL: { h: [204, 556], r: 20, s: 'fist', z: 1 } }),
    shock: mk({ head: [0, -34, 0], lid: 0, ps: .5, pup: [0, 0], jaw: 50, pop: 1, screw: 0, browL: [-20, -26], browR: [20, -26], pick: 40, armR: { h: [512, 344], r: 14, s: 'open' }, armL: { h: [88, 344], r: -14, s: 'open', z: 0 } }),
    shrug: mk({ head: [0, 6, 12], lid: .3, pup: [-8, -4], jaw: 10, browL: [-20, -14], browR: [20, -16], armR: { h: [514, 436], r: 66, s: 'mitt', f: -1 }, armL: { h: [88, 436], r: -66, s: 'mitt', f: -1, z: 0, b: 'down' } }),
    blame: mk({ head: [-4, 0, -9], lid: .22, pup: [-10, 2], jaw: 18, browL: [16, 4], browR: [-14, 2], armR: { h: [520, 424], r: 78, s: 'point', k: 1.1, b: 'down' }, armL: { h: [214, 500], r: 74, s: 'mitt', z: 1 } }),
    offended: mk({ head: [-6, -6, -10], lid: .08, pup: [8, 4], jaw: 22, browL: [-18, -16], browR: [18, -18], armR: { h: [402, 486], r: -76, s: 'open', z: 1 } }),
    whisper: mk({ lean: 4, head: [14, 4, 10], lid: .34, pup: [13, 0], jaw: 10, pick: -50, browL: [-6, -4], browR: [16, -18], armR: { h: [440, 352], r: -14, s: 'mitt', z: 2, f: -1 }, armL: HIP }),
    laugh: mk({ lean: -4, head: [-4, -6, -13], lid: 1, arc: 1, jaw: 40, browL: [-18, -8], browR: [18, -10], armR: { h: [372, 520], r: -80, s: 'open', z: 1 }, armL: { h: [90, 470], r: -30, s: 'open', z: 0, b: 'down' } }),
    sleep: mk({ lean: 5, head: [8, 22, 15], lid: 1, jaw: 12, browL: [-4, 8], browR: [4, 8], pick: 30, armR: { h: [398, 412], r: -34, s: 'fist', z: 2, b: 'down' }, armL: { h: [230, 560], r: 98, s: 'rest', z: 1 } }),
    nohead: mk({ off: 'head', head: [-150, 178, -12], lid: .3, pup: [9, -6], jaw: 12, browL: [-12, -6], browR: [12, -12], armL: { h: [92, 640], r: 24, s: 'open', z: 1 }, armR: { h: [506, 440], r: 60, s: 'mitt', f: -1, b: 'down' } }),
    noarm: mk({ off: 'armR', head: [0, 0, -6], lid: .12, pup: [-10, 6], jaw: 14, browL: [-10, -8], browR: [12, -12], armR: { h: [600, 470], z: 1, b: 'up' }, armL: { h: [84, 470], r: -8, s: 'fist', z: 0, p: 'arm', px: 4, py: -46, pr: -14, b: 'down' } }),
    nojaw: mk({ off: 'jaw', head: [0, 0, -4], lid: .04, pup: [6, 12], jaw: 0, browL: [-14, -12], browR: [14, -14], armR: { h: [512, 446], r: 8, s: 'fist', z: 1, p: 'jaw', px: -6, py: -62, pr: 10, b: 'down' }, armL: HIP }),
    noeye: mk({ pop: 1, screw: 0, head: [0, 4, 10], lid: .24, pup: [-8, 2], jaw: 12, browL: [-18, -12], browR: [18, -18], armR: { h: [514, 436], r: 66, s: 'mitt', f: -1, b: 'down' }, armL: { h: [88, 436], r: -66, s: 'mitt', f: -1, z: 0, b: 'down' } }),
    fix: mk({ tapes: 3, head: [0, 0, 5], lid: .3, pup: [-6, 6], jaw: 8, browL: [6, 0], browR: [-4, -4], armL: { h: [94, 452], r: -10, s: 'fist', z: 0, p: 'roll', py: -52, b: 'down' }, armR: { h: [430, 330], r: -36, s: 'thumb', z: 2 } }),
    win: mk({ head: [0, -14, 4], lid: 0, pup: [0, -4], ps: .85, jaw: 40, browL: [-18, -20], browR: [18, -22], armR: { h: [500, 292], r: 14, s: 'fist' }, armL: { h: [100, 292], r: -14, s: 'fist', z: 0 } }),
    told: mk({ head: [0, 0, 5], lid: .46, pup: [4, 2], jaw: 10, browL: [-12, -8], browR: [14, -14], armR: { h: [470, 500], r: -58, s: 'thumb', z: 1, f: -1 }, armL: { h: [130, 500], r: 58, s: 'thumb', z: 1, f: -1 } }),
    you: mk({ lean: 2, head: [6, 4, 7], lid: .2, pup: [3, 4], jaw: 20, browL: [4, -2], browR: [6, -10], armR: { h: [452, 520], r: -8, s: 'you', z: 2, k: 1.35 }, armL: HIP }),
    mira: mk({ head: [0, 0, 3], lid: 0, pup: [3, -16], jaw: 20, browL: [-16, -16], browR: [16, -20], pick: -24 }),
    left: mk({ head: [-4, 0, -6], lid: .1, pup: [-10, 3], jaw: 20, browL: [-14, -12], browR: [10, -10], armL: { h: [74, 440], r: -78, s: 'point', z: 0, k: 1.12, b: 'down' }, armR: { h: [440, 566], r: -70, s: 'fist', z: 0 } }),
    down: mk({ head: [0, 0, 6], lid: .16, pup: [6, 12], jaw: 18, browL: [-12, -10], browR: [14, -14], armR: { h: [520, 486], r: 180, s: 'point', k: 1.12, z: 1, b: 'up' }, armL: HIP }),
    stand: mk({ legs: 1, armL: { h: [112, 552], r: 186, s: 'rest', z: 1 }, armR: { h: [506, 440], r: -14, s: 'fist', z: 1, p: 'mug', px: -60, py: -24, b: 'down' } }),
  };
  function draw(ctx, x, y, s, pose) {
    const p = typeof pose === 'string' ? POSES[pose] : pose, o = g; g = ctx; g.save(); g.translate(x, y); g.scale(s, s); g.translate(-300 + p.x, -648 + p.y);
    g.translate(300, 648); g.rotate(rad(p.lean)); g.translate(-300, -648);
    const L = p.armL.z, Rr = p.armR.z; if (Rr === 0) arm('R', p); if (L === 0) arm('L', p); torso(p);
    if (p.off === 'head') { neck({ head: [0, 0] }); wires(300, 350, -90); } else neck(p);
    if (L === 1) arm('L', p); if (Rr === 1) arm('R', p); head(p); if (L >= 2) arm('L', p); if (Rr >= 2) arm('R', p); g.restore(); g = o;
  }
  const num = (a, b, k) => a + (b - a) * k;
  // mezcla dos poses: lo discreto (forma de la mano, pieza perdida) cambia a mitad de camino
  function mix(a, b, k) { if (typeof a === 'string') a = POSES[a]; if (typeof b === 'string') b = POSES[b]; const o = {}; for (const q of new Set([...Object.keys(a), ...Object.keys(b)])) { const u = a[q], v = b[q]; if (Array.isArray(u) && Array.isArray(v)) o[q] = u.map((n, i) => num(n, v[i], k)); else if (typeof u === 'number' && typeof v === 'number' && q !== 'z' && q !== 'b' && q !== 'f' && q !== 'tapes') o[q] = num(u, v, k); else if (u && v && typeof u === 'object' && typeof v === 'object') o[q] = mix(u, v, k); else o[q] = k < .5 ? u : v; } return o; }
  root.Gus = { draw, mix, mark: (c, ...a) => { const o = g; g = c; mark(...a); g = o; }, ball: (c, ...a) => { const o = g; g = c; ball(...a); g = o; }, POSES, BASE, mk, INK, YEL };
})(typeof window !== 'undefined' ? window : globalThis);
