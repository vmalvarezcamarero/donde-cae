// Montador de Shorts (solo para producir vídeos; no va en la web).
window.Short = (() => {
  const CW = 1080, CH = 1920, SX = 200, SY = 344, SW = 680, SH = 1020, K = SW / 400;
  const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH; let g = cv.getContext('2d');
  const FD = '"Bricolage Grotesque"', FM = '"IBM Plex Mono"', FS = '"Saira Stencil One"';
  const INK = '#13233a', YEL = '#ffd21f', CORAL = '#e2583a', BLUE = '#2c6fd6', GOLD = '#e3b341', GREEN = '#22a35a', RED = '#d6402b';
  const cl = (k) => Math.max(0, Math.min(1, k)), out = (k) => 1 - Math.pow(1 - cl(k), 3), back = (k) => { k = cl(k); return 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); };
  let S, th = null, stage = 0, shake = 0, fr = 0, froze = false;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  function fit(t, x, y, max, size, font = FD, w = 800) { do { g.font = w + ' ' + size + 'px ' + font; if (g.measureText(t).width <= max) break; size -= 2; } while (size > 16); g.fillText(t, x, y); return size; }

  /* ---- Gus (promo/gus.js): actúa siguiendo S.acts = [[segundo, pose], ...] ---- */
  let act = -1, from = null, cur = null, t0 = 0;
  function gus(t, mouth, look) {
    const A = S.acts; let i = A.length - 1; while (i > 0 && t < A[i][0]) i--;
    if (i !== act) { from = cur || Gus.POSES[A[i][1]]; t0 = t; act = i; }
    const b = Gus.POSES[A[i][1]], p = cur = Gus.mix(from, b, back((t - t0) / 0.26)), talk = mouth > 0.04;
    const q = Gus.mix(p, p, 0); q.head = p.head.slice(); q.pup = p.pup.slice(); q.browL = p.browL.slice(); q.browR = p.browR.slice();
    q.tapes = S.tapes || 0; if (b.off !== 'jaw') q.jaw = Math.min(56, (talk ? p.jaw * 0.35 : p.jaw) + mouth * 34);
    q.head[1] += Math.sin(t * 2.6) * 2 - mouth * 7; q.head[2] += Math.sin(t * 1.9) * 1.6 + mouth * 2.4 * Math.sin(t * 7); q.browL[1] -= mouth * 8; q.browR[1] -= mouth * 11;
    q.pick = (p.pick ?? -16) + Math.sin(t * 3.3) * 4 + mouth * 9; q.y = Math.sin(t * 2.6 + 0.6) * 1.6; if (look) q.pup = look;
    if (t % 3.1 < 0.11 && q.lid < 0.8 && !q.pop) q.lid = 1;
    if (A[i][2] === 'miente') q.screw = p.screw + (t - t0) * 300;                    // el tornillo gira cuando se lo inventa
    Gus.draw(g, 258, 1822, 0.76, q);
  }
  // Barra del taller: Gus se apoya en ella
  function bar(t) {
    g.fillStyle = INK; g.fillRect(-10, 1766, CW + 20, 170); g.fillStyle = '#fff'; g.fillRect(-10, 1773, CW + 20, 20); g.fillStyle = YEL; g.fillRect(-10, 1799, CW + 20, 44); g.fillStyle = INK; for (let x = -60; x < CW + 60; x += 76) { g.beginPath(); g.moveTo(x, 1843); g.lineTo(x + 34, 1799); g.lineTo(x + 70, 1799); g.lineTo(x + 36, 1843); g.fill(); }
  }
  function badge(o, i, st, t) {                      // opción A/B/C sobre la escena
    const [x, y] = [SX + o.x * K, SY + o.y * K], k = back((t - st.t0 - 0.25 - i * 0.12) / 0.3); if (k <= 0) return;
    const on = st.pick === i && t >= st.tPick, dim = st.pick != null && t >= st.tPick && !on ? 0.55 : 1, z = k * (on ? 1.16 + 0.05 * Math.sin(t * 9) : 1);
    g.save(); g.translate(x, y); g.scale(z, z); g.globalAlpha = dim; const col = [BLUE, GREEN, '#8b5cd6', '#c98a00'][i];
    const txt = o.txt || 'ABCD'[i]; g.font = '800 ' + (o.txt ? 40 : 54) + 'px ' + FD; const w = Math.max(78, g.measureText(txt).width + 44), h = 78;
    g.fillStyle = INK; rr(-w / 2 + 5, -h / 2 + 5, w, h, 20); g.fill(); g.fillStyle = on ? CORAL : col; rr(-w / 2, -h / 2, w, h, 20); g.fill(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(txt, 0, o.txt ? 14 : 19);
    if (on) { g.font = '600 24px ' + FM; const l = "GUS SAYS", lw = g.measureText(l).width + 20; g.fillStyle = INK; rr(-lw / 2, -h / 2 - 42, lw, 36, 6); g.fill(); g.fillStyle = '#fff'; g.fillText(l, 0, -h / 2 - 16); }
    g.restore();
  }
  function init(spec) { S = spec; stage = 0; shake = 0; froze = false; act = -1; from = cur = null; load(0); }
  function load(i) { if (th) th.close(); th = PhysleGame.theater(S.meta, S.rounds[i].shot, 1.8); th.mark(null, []); froze = false; }
  function measure(shot) { const h = PhysleGame.theater(S?.meta || { n: 1, W: 400, H: 600, FLOOR: 556, R: 10 }, shot, 0.3); h.release(); let k = 0, hit = 0, slow = 0; for (; k < 3000; k++) { const e = h.tick(1 / 30); if (h.slow && !slow) slow = k / 30; if (e === 'hit') hit = k / 30; if (e === 'end') break; } h.close(); return { end: k / 30, hit, slow }; }
  function frame(t, dt, mouth) {
    const T = S.T, two = !S.corto && t >= T.r2; if (two && stage === 0) { stage = 1; load(1); Juice.sfx.wipe(); }
    const R = S.rounds[stage], st = stage ? { t0: T.r2, pick: null } : { t0: -0.2, pick: S.rounds[0].pick, tPick: T.pick };
    const fin = stage || S.corto; /* corto: una sola ronda, congelada antes de la respuesta */ const rel = stage ? T.rel2 : T.rel1; shake = Math.max(0, shake - dt * 3);
    if (th.phase === 'aim' && t >= rel) { th.mark(R.hideMark ? null : R.shot.mark, R.shot.order); th.release(); }
    if (fin && t >= T.freeze && !froze) { froze = true; Juice.sfx.clank(); shake = 0.7; }
    if (!froze) { const e = th.tick(dt); if (e === 'hit') shake = 1; } th.draw();
    for (const c of S.cues) if (!c.done && t >= c.t) { c.done = 1; Juice.sfx[c.s](...(c.a || [])); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = YEL; g.fillRect(0, 0, CW, CH);
    // papel milimetrado, como la web, pero en amarillo
    g.lineWidth = 1.5; for (let i = 0; i <= CH; i += 36) { g.strokeStyle = i % 180 ? 'rgba(19,35,58,.075)' : 'rgba(19,35,58,.17)'; g.beginPath(); g.moveTo(0, i); g.lineTo(CW, i); if (i <= CW) { g.moveTo(i, 0); g.lineTo(i, CH); } g.stroke(); }
    g.textAlign = 'center';
    const failed = t >= T.fail, days = String(S.days + (failed ? 1 : 0)).replace(/(\d)(?=(\d{3})+$)/g, '$1,'); g.font = '600 27px ' + FM; const l0 = 'DAYS SINCE GUS WAS RIGHT', w0 = g.measureText(l0).width; g.font = '400 40px ' + FS; const w1 = g.measureText(days).width, W0 = w0 + w1 + 66, pop = failed ? 1 + 0.25 * Math.max(0, 1 - (t - T.fail) / 0.4) : 1;
    g.save(); g.translate(CW / 2, 176); g.fillStyle = INK; rr(-W0 / 2, -30, W0, 60, 10); g.fill(); g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = '600 27px ' + FM; g.fillText(l0, -W0 / 2 + 20, 10); g.translate(W0 / 2 - 20 - w1 / 2, 0); g.scale(pop, pop); g.textAlign = 'center'; g.fillStyle = YEL; g.font = '400 40px ' + FS; g.fillText(days, 0, 14); g.restore();
    const tk = stage ? back((t - T.r2) / 0.3) : 1; g.save(); g.translate(CW / 2, 306); g.scale(0.7 + 0.3 * tk, 0.7 + 0.3 * tk); g.fillStyle = INK; fit(stage ? S.title2 : S.title, 0, 0, 930, 96); g.restore();
    // escena
    const dx = Math.sin(t * 90) * 13 * shake, dy = Math.cos(t * 77) * 10 * shake, sl = stage ? (1 - out((t - T.r2) / 0.32)) * 1000 : 0;
    g.save(); g.translate(dx + sl, dy); g.fillStyle = INK; g.fillRect(SX + 14, SY + 14, SW, SH); g.drawImage(th.canvas, SX, SY, SW, SH); g.strokeStyle = INK; g.lineWidth = 9; g.strokeRect(SX, SY, SW, SH);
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
    const stamp = (txt, col, t0, y, size = 104) => { const k = back((t - t0) / 0.28); if (t < t0) return; g.save(); g.translate(SX + SW / 2, y); g.rotate(-0.08); g.scale(2 - Math.min(1, k) * 1, 2 - Math.min(1, k) * 1); g.globalAlpha = cl((t - t0) / 0.1); g.font = '800 ' + size + 'px ' + FD; const w = g.measureText(txt).width + 70, h = size * 1.4; g.fillStyle = INK; g.fillRect(-w / 2 + 10, -h / 2 + 10, w, h); g.fillStyle = col; g.fillRect(-w / 2, -h / 2, w, h); g.lineWidth = 6; g.strokeStyle = INK; g.strokeRect(-w / 2, -h / 2, w, h); g.fillStyle = col === YEL ? INK : '#fff'; g.fillText(txt, 0, size * 0.36); g.restore(); };
    if (!stage && failed) stamp(S.stamp, RED, T.fail, SY + 150, 116);
    if (fin && t >= T.freeze) {
      const k = out((t - T.freeze) / 0.2); g.fillStyle = 'rgba(19,35,58,' + 0.6 * k + ')'; g.fillRect(SX, SY, SW, SH);
      stamp('YOUR TURN', CORAL, T.freeze + 0.08, SY + SH * 0.34, 104);
      const q = back((t - T.freeze - 0.45) / 0.3); if (q > 0) { g.save(); g.translate(SX + SW / 2, SY + SH * 0.62); g.scale(q, q); g.fillStyle = '#fff'; rr(-285, -112, 570, 224, 18); g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); g.fillStyle = INK; g.font = '800 88px ' + FD; g.fillText('gravle.app', 0, 0); g.font = '600 34px ' + FM; g.fillStyle = CORAL; g.fillText('play video #' + S.n + ' · free', 0, 62); g.restore(); }
    }
    // Gus y su bocadillo
    const line = S.lines.find(l => t >= l.t - 0.05 && t < l.t + l.d + 0.45);
    gus(t, mouth, th.phase === 'playing' && !froze ? [9, -15] : null); bar(t);
    if (line) {
      const k = back((t - line.t + 0.05) / 0.22), words = line.x.split(' '), max = 490; g.font = '800 46px ' + FD; g.textAlign = 'left';
      const rows = [[]]; let w = 0; words.forEach((q, i) => { const l = g.measureText(q + ' ').width; if (w + l > max && rows.at(-1).length) { rows.push([]); w = 0; } rows.at(-1).push([q, i, w]); w += l; });
      const bw = Math.max(...rows.map(r => r.at(-1)[2] + g.measureText(r.at(-1)[0]).width)) + 60, bh = rows.length * 54 + 44, bx = 462, by = 1490 - bh / 2;
      g.save(); g.translate(bx, 1490); g.scale(k, k); g.translate(-bx, -1490); g.lineWidth = 6; g.strokeStyle = INK; g.fillStyle = INK; rr(bx + 8, by + 8, bw, bh, 22); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(bx + 4, 1468); g.lineTo(bx - 34, 1494); g.lineTo(bx + 4, 1512); rr(bx, by, bw, bh, 22); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(bx + 3, 1470); g.lineTo(bx - 34, 1494); g.lineTo(bx + 3, 1510); g.fill(); g.stroke(); g.fillRect(bx + 3, 1471, 8, 38);
      const cur = Math.floor(cl((t - line.t) / line.d) * words.length);
      rows.forEach((r, j) => r.forEach(([q, i, x]) => { g.fillStyle = i <= cur ? (i === cur && t < line.t + line.d ? CORAL : INK) : '#a9b4bf'; g.fillText(q, bx + 30 + x, by + 60 + j * 54); }));
      g.restore(); g.textAlign = 'center';
    }
    fr++;
  }
  return { cv, init, frame, measure };
})();
