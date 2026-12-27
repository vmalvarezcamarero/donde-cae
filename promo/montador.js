// Montador de Shorts (solo para producir vídeos; no va en la web).
window.Short = (() => {
  const CW = 1080, CH = 1920, SX = 200, SY = 285, SW = 660, SH = 990, K = SW / 400;
  const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH; let g = cv.getContext('2d');
  const FD = '"Bricolage Grotesque"', FM = '"IBM Plex Mono"';
  const INK = '#13233a', PAPER = '#e9efeb', CORAL = '#e2583a', BLUE = '#2c6fd6', GOLD = '#e3b341', GREEN = '#22a35a', RED = '#d6402b';
  const cl = (k) => Math.max(0, Math.min(1, k)), out = (k) => 1 - Math.pow(1 - cl(k), 3), back = (k) => { k = cl(k); return 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); };
  let S, th = null, stage = 0, shake = 0, fr = 0, froze = false;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  function fit(t, x, y, max, size, font = FD, w = 800) { do { g.font = w + ' ' + size + 'px ' + font; if (g.measureText(t).width <= max) break; size -= 2; } while (size > 16); g.fillText(t, x, y); return size; }

  /* ---- Prof. Oops: un matraz con patas, pajarita y demasiada confianza ---- */
  function prof(x, y, s, o) {
    const { t, mouth, mood } = o, sad = mood === 'fail', bob = Math.sin(t * 3.1) * 5 + (mouth * -9);
    g.save(); g.translate(x, y + bob); g.scale(s, s); if (sad) g.translate(Math.sin(t * 42) * 2.2, 0); g.rotate(Math.sin(t * 1.7) * 0.025 + (o.lean || 0));
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 7;
    // piernas
    g.beginPath(); g.moveTo(-42, 118); g.lineTo(-46, 160 - bob); g.lineTo(-68, 162 - bob); g.moveTo(42, 118); g.lineTo(46, 160 - bob); g.lineTo(68, 162 - bob); g.stroke();
    // brazos
    const up = o.point ? out(o.point) : 0;
    g.beginPath(); g.moveTo(-84, 40); g.quadraticCurveTo(-132, sad ? -10 : 70, sad ? -78 : -112, sad ? -62 : 104); g.stroke();
    g.beginPath(); g.moveTo(84, 40); g.quadraticCurveTo(128, 30 - 40 * up, 138 + 10 * up, (sad ? -20 : 84) - 170 * up); g.stroke();
    if (up > 0.05) { g.lineWidth = 5; g.beginPath(); g.moveTo(148, -86 * up + 10 * (1 - up)); g.lineTo(158, -150 * up); g.stroke(); g.lineWidth = 7; }
    // cuerpo
    const body = () => { g.beginPath(); g.moveTo(-34, -150); g.lineTo(-34, -84); g.quadraticCurveTo(-36, -66, -52, -40); g.lineTo(-112, 78); g.quadraticCurveTo(-128, 122, -84, 124); g.lineTo(84, 124); g.quadraticCurveTo(128, 122, 112, 78); g.lineTo(52, -40); g.quadraticCurveTo(36, -66, 34, -84); g.lineTo(34, -150); g.closePath(); };
    body(); g.fillStyle = '#f8fbfa'; g.fill(); g.save(); body(); g.clip();
    const lv = sad ? -70 : -8 + Math.sin(t * 2) * 4, col = sad ? '#ff7a5c' : '#5fc7b4';
    g.fillStyle = col; g.beginPath(); g.moveTo(-140, lv); for (let i = -140; i <= 140; i += 14) g.lineTo(i, lv + Math.sin(i / 22 + t * (sad ? 9 : 3.2)) * (sad ? 7 : 4)); g.lineTo(140, 140); g.lineTo(-140, 140); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 7; i++) { const u = (t * (sad ? 0.9 : 0.35) + i * 0.37) % 1, bx = -70 + (i * 53) % 140; g.beginPath(); g.arc(bx, 120 - u * (120 - lv), 4 + (i % 3) * 2.5, 0, 7); g.fill(); }
    g.restore(); body(); g.stroke();
    g.beginPath(); g.moveTo(-44, -150); g.lineTo(44, -150); g.lineWidth = 11; g.stroke(); g.lineWidth = 7;
    if (sad) for (let i = 0; i < 4; i++) { const u = (t * 0.8 + i / 4) % 1; g.globalAlpha = 0.6 * (1 - u); g.fillStyle = '#8a97a3'; g.beginPath(); g.arc(Math.sin(i * 9 + u * 4) * 22, -165 - u * 70, 8 + u * 18, 0, 7); g.fill(); } g.globalAlpha = 1;
    // gafas y ojos
    const bl = (t % 3.3) < 0.12 ? 0.1 : 1, ey = 10, lx = (o.look?.[0] || 0) * 9, ly = (o.look?.[1] || 0) * 8;
    for (const q of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(q * 34, ey, 30, 0, 7); g.fill(); g.lineWidth = 6; g.stroke(); g.fillStyle = INK; g.beginPath(); g.ellipse(q * 34 + lx, ey + ly, sad ? 7 : 11, (sad ? 7 : 12) * bl, 0, 0, 7); g.fill(); }
    g.beginPath(); g.moveTo(-5, ey - 3); g.lineTo(5, ey - 3); g.stroke();
    // cejas
    g.lineWidth = 9; const br = sad ? 12 : mood === 'smug' ? -9 : 0; g.beginPath(); g.moveTo(-56, ey - 38 + br * 0.6); g.lineTo(-16, ey - 40 - br); g.moveTo(16, ey - 40 - (mood === 'smug' ? -4 : br)); g.lineTo(56, ey - 38 + (mood === 'smug' ? -12 : br * 0.6)); g.stroke();
    // boca
    g.lineWidth = 6; g.fillStyle = '#7c1f1a';
    if (mouth > 0.08) { g.beginPath(); g.ellipse(0, 66, 17 + mouth * 9, 4 + mouth * 20, 0, 0, 7); g.fill(); g.stroke(); }
    else { g.beginPath(); if (sad) { g.moveTo(-20, 72); g.quadraticCurveTo(-10, 60, 0, 70); g.quadraticCurveTo(10, 80, 20, 68); } else { g.moveTo(-18, 62); g.quadraticCurveTo(4, 78, 24, 58); } g.stroke(); }
    // pajarita
    g.fillStyle = CORAL; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -72); g.lineTo(-34, -92); g.lineTo(-34, -52); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -72); g.lineTo(34, -92); g.lineTo(34, -52); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.arc(0, -72, 9, 0, 7); g.fill(); g.stroke();
    g.restore();
  }
  function badge(o, i, st, t) {                      // opción A/B/C sobre la escena
    const [x, y] = [SX + o.x * K, SY + o.y * K], k = back((t - st.t0 - 0.25 - i * 0.12) / 0.3); if (k <= 0) return;
    const on = st.pick === i && t >= st.tPick, dim = st.pick != null && t >= st.tPick && !on ? 0.55 : 1, z = k * (on ? 1.16 + 0.05 * Math.sin(t * 9) : 1);
    g.save(); g.translate(x, y); g.scale(z, z); g.globalAlpha = dim; const col = [BLUE, GREEN, '#8b5cd6', '#c98a00'][i];
    const txt = o.txt || 'ABCD'[i]; g.font = '800 ' + (o.txt ? 40 : 54) + 'px ' + FD; const w = Math.max(78, g.measureText(txt).width + 44), h = 78;
    g.fillStyle = INK; rr(-w / 2 + 5, -h / 2 + 5, w, h, 20); g.fill(); g.fillStyle = on ? CORAL : col; rr(-w / 2, -h / 2, w, h, 20); g.fill(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(txt, 0, o.txt ? 14 : 19);
    if (on) { g.font = '600 24px ' + FM; const l = "PROF'S PICK", lw = g.measureText(l).width + 20; g.fillStyle = INK; rr(-lw / 2, -h / 2 - 42, lw, 36, 6); g.fill(); g.fillStyle = '#fff'; g.fillText(l, 0, -h / 2 - 16); }
    g.restore();
  }
  function init(spec) { S = spec; stage = 0; shake = 0; froze = false; load(0); }
  function load(i) { if (th) th.close(); th = PhysleGame.theater(S.meta, S.rounds[i].shot, 1.8); th.mark(null, []); froze = false; }
  function measure(shot) { const h = PhysleGame.theater(S?.meta || { n: 1, W: 400, H: 600, FLOOR: 556, R: 10 }, shot, 0.3); h.release(); let k = 0, hit = 0, slow = 0; for (; k < 3000; k++) { const e = h.tick(1 / 30); if (h.slow && !slow) slow = k / 30; if (e === 'hit') hit = k / 30; if (e === 'end') break; } h.close(); return { end: k / 30, hit, slow }; }
  function frame(t, dt, mouth) {
    const T = S.T, two = t >= T.r2; if (two && stage === 0) { stage = 1; load(1); Juice.sfx.wipe(); }
    const R = S.rounds[stage], st = stage ? { t0: T.r2, pick: null } : { t0: -0.2, pick: S.rounds[0].pick, tPick: T.pick };
    const rel = stage ? T.rel2 : T.rel1; shake = Math.max(0, shake - dt * 3);
    if (th.phase === 'aim' && t >= rel) { th.mark(R.hideMark ? null : R.shot.mark, R.shot.order); th.release(); }
    if (stage && t >= T.freeze && !froze) { froze = true; Juice.sfx.clank(); shake = 0.7; }
    if (!froze) { const e = th.tick(dt); if (e === 'hit') shake = 1; } th.draw();
    for (const c of S.cues) if (!c.done && t >= c.t) { c.done = 1; Juice.sfx[c.s](...(c.a || [])); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = PAPER; g.fillRect(0, 0, CW, CH); g.lineWidth = 1.5;
    for (let i = 0; i <= CH; i += 36) { g.strokeStyle = i % 180 ? 'rgba(19,35,58,.05)' : 'rgba(19,35,58,.11)'; g.beginPath(); g.moveTo(0, i); g.lineTo(CW, i); if (i <= CW) { g.moveTo(i, 0); g.lineTo(i, CH); } g.stroke(); }
    g.textAlign = 'center';
    const failed = t >= T.fail; g.font = '600 32px ' + FM; g.fillStyle = '#4a5b70'; g.fillText('PROF. OOPS   0 WINS · ' + (S.fails + (failed ? 1 : 0)) + ' FAIL' + (S.fails + (failed ? 1 : 0) === 1 ? '' : 'S'), CW / 2, 118);
    const tk = stage ? back((t - T.r2) / 0.3) : 1; g.save(); g.translate(CW / 2, 225); g.scale(0.7 + 0.3 * tk, 0.7 + 0.3 * tk); g.fillStyle = INK; fit(stage ? S.title2 : S.title, 0, 0, 900, 92); g.restore();
    // escena
    const dx = Math.sin(t * 90) * 13 * shake, dy = Math.cos(t * 77) * 10 * shake, sl = stage ? (1 - out((t - T.r2) / 0.32)) * 1000 : 0;
    g.save(); g.translate(dx + sl, dy); g.fillStyle = INK; g.fillRect(SX + 13, SY + 13, SW, SH); g.drawImage(th.canvas, SX, SY, SW, SH); g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(SX, SY, SW, SH);
    if (th.phase === 'aim' && R.cover) { g.fillStyle = '#f7faf9'; g.fillRect(SX + R.cover[0] * K, SY + R.cover[1] * K, R.cover[2] * K, R.cover[3] * K); }
    if (th.phase === 'aim' || R.keep) R.opts.forEach((o, i) => badge(o, i, st, t));
    else if (!stage && t > T.fail + 0.75 && !R.cover) badge(R.opts[st.pick], st.pick, st, t);
    g.restore();
    // cuenta atrás
    const c0 = stage ? T.cd2 : T.cd1, step = S.step; if (t >= c0 && t < c0 + 3 * step) {
      const i = Math.floor((t - c0) / step), u = (t - c0) / step - i, x = SX + SW - 74, y = SY + 80; g.save(); g.translate(x, y); g.scale(1.25 - 0.25 * out(u * 3), 1.25 - 0.25 * out(u * 3));
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 56, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); g.strokeStyle = CORAL; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - u)); g.stroke(); g.fillStyle = INK; g.font = '800 58px ' + FD; g.fillText(3 - i, 0, 21); g.restore();
    }
    // sello
    const stamp = (txt, col, t0, y, size = 104) => { const k = back((t - t0) / 0.28); if (t < t0) return; g.save(); g.translate(SX + SW / 2, y); g.rotate(-0.08); g.scale(2 - Math.min(1, k) * 1, 2 - Math.min(1, k) * 1); g.globalAlpha = cl((t - t0) / 0.1); g.font = '800 ' + size + 'px ' + FD; const w = g.measureText(txt).width + 70, h = size * 1.45; g.fillStyle = INK; g.fillRect(-w / 2 + 10, -h / 2 + 10, w, h); g.fillStyle = col; g.fillRect(-w / 2, -h / 2, w, h); g.lineWidth = 6; g.strokeStyle = INK; g.strokeRect(-w / 2, -h / 2, w, h); g.fillStyle = '#fff'; g.fillText(txt, 0, size * 0.35); g.restore(); };
    if (!stage && failed) stamp(S.stamp, RED, T.fail, SY + 150);
    if (stage && t >= T.freeze) {
      const k = out((t - T.freeze) / 0.2); g.fillStyle = 'rgba(19,35,58,' + 0.55 * k + ')'; g.fillRect(SX, SY, SW, SH);
      stamp('YOUR TURN', CORAL, T.freeze + 0.08, SY + SH * 0.36, 96);
      const q = back((t - T.freeze - 0.45) / 0.3); if (q > 0) { g.save(); g.translate(SX + SW / 2, SY + SH * 0.62); g.scale(q, q); g.fillStyle = '#fff'; rr(-285, -112, 570, 224, 18); g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); g.fillStyle = INK; g.font = '800 88px ' + FD; g.fillText('gravle.app', 0, 0); g.font = '600 34px ' + FM; g.fillStyle = CORAL; g.fillText('play video #' + S.n + ' · free', 0, 62); g.restore(); }
    }
    // profesor y bocadillo
    const line = S.lines.find(l => t >= l.t - 0.05 && t < l.t + l.d + 0.45), mood = !stage && failed ? 'fail' : t >= T.pick && !stage ? 'smug' : 'ok';
    const look = th.phase === 'playing' && !froze ? [0.7, -0.9] : line ? [0.1, 0] : [0.6, -0.8];
    prof(262, 1445, 0.98, { t, mouth, mood, look, point: !stage && t >= T.pick && t < T.fail ? (t - T.pick) / 0.25 : stage && t >= T.freeze ? (t - T.freeze) / 0.25 : 0 });
    if (line) {
      const k = back((t - line.t + 0.05) / 0.22), words = line.x.split(' '), max = 470; g.font = '800 46px ' + FD; g.textAlign = 'left';
      const rows = [[]]; let w = 0; words.forEach((q, i) => { const l = g.measureText(q + ' ').width; if (w + l > max && rows.at(-1).length) { rows.push([]); w = 0; } rows.at(-1).push([q, i, w]); w += l; });
      const bw = Math.max(...rows.map(r => r.at(-1)[2] + g.measureText(r.at(-1)[0]).width)) + 60, bh = rows.length * 54 + 44, bx = 440, by = 1420 - bh / 2;
      g.save(); g.translate(bx, 1420); g.scale(k, k); g.translate(-bx, -1420); g.lineWidth = 6; g.strokeStyle = INK; g.fillStyle = INK; rr(bx + 8, by + 8, bw, bh, 22); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(bx + 4, 1398); g.lineTo(bx - 34, 1424); g.lineTo(bx + 4, 1442); rr(bx, by, bw, bh, 22); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(bx + 3, 1400); g.lineTo(bx - 34, 1424); g.lineTo(bx + 3, 1440); g.fill(); g.stroke(); g.fillRect(bx + 3, 1401, 8, 38);
      const cur = Math.floor(cl((t - line.t) / line.d) * words.length);
      rows.forEach((r, j) => r.forEach(([q, i, x]) => { g.fillStyle = i <= cur ? (i === cur && t < line.t + line.d ? CORAL : INK) : '#a9b4bf'; g.fillText(q, bx + 30 + x, by + 60 + j * 54); }));
      g.restore(); g.textAlign = 'center';
    }
    fr++;
  }
  // Dibuja al profesor en cualquier lienzo (avatares, banners).
  const drawProf = (ctx, ...a) => { const o = g; g = ctx; try { prof(...a); } finally { g = o; } };
  return { cv, init, frame, measure, drawProf };
})();
