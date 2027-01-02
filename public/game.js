// Motor del juego de Physle: dibuja las escenas, recoge la predicción y
// reproduce el resultado que devuelve el servidor. La app (app.js) lo arranca
// con PhysleGame.play(intento, hooks).
(() => {
  // Medidas del mundo; las fija el archivo del día al cargarlo.
  let W = 400, H = 600, FLOOR = 556, R = 10;
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLOR_NAME = { coral: 'Coral', azul: 'Blue', mostaza: 'Mustard', violeta: 'Violet' };
  const KIND_NAME = { recta: 'straight', cicloide: 'curve', caida: 'drop and flat', joroba: 'gentle, then steep', valle: 'valley', olas: 'waves' };
  const ORD = (k) => ['1st', '2nd', '3rd', '4th'][k];
  const OBJ_NAME = { canica: 'Marble', rueda: 'Solid wheel', aro: 'Hoop', hielo: 'Ice cube' };
  const TYPE_NAME = { balance: 'Balance', drop: 'Where will it land?', race: 'Which finishes first?', pool: 'Bank shot', tower: 'Will it stand?',
    loop: 'Loop the loop', laser: 'Laser', domino: 'Dominoes', bridge: 'Bridge',
    orbit: 'Orbit', magnet: 'Magnets', pour: 'Which glass fills first?', pulley: 'Pulleys', swing: 'Cut the rope', spring: 'Cannon shot', flip: 'Marble run', jump: 'Bike jump', float: 'Float or sink?', gears: 'Gears', clock: 'Stopwatch', bounce: 'Bounce', cut: 'Half & Half' };
  const num = (x, d = 1) => x.toFixed(d);
  const side = (u) => Math.abs(u) < 0.05 ? 'center' : num(Math.abs(u)) + (u < 0 ? ' left' : ' right');

  /* ---------- Vida: goma, golpes y un detalle propio en cada experimento ----------
     Todo es solo dibujo: no cambia la física ni la puntuación. */
  const nowS = () => performance.now() / 1000;
  let wfx = [], wlast = 0, wraf = 0, vida = { hits: {}, seen: {}, until: 0 };
  function vidaReset() { wfx = []; vida = { hits: {}, seen: {}, until: 0 }; }
  function keepAlive(sec) { vida.until = Math.max(vida.until, nowS() + sec); if (!wraf) wraf = requestAnimationFrame(wloop); }
  // Sigue redibujando mientras haya partículas o algo vibrando, aunque la animación haya terminado.
  function wloop() { wraf = 0; if (!wfx.length && nowS() >= vida.until) return; if (phase !== 'playing') { try { draw(); } catch (e) {} } wraf = requestAnimationFrame(wloop); }
  function hit(key, sec = 0.8) { vida.hits[key] = nowS(); keepAlive(sec); }
  const since = (key) => vida.hits[key] == null ? 99 : nowS() - vida.hits[key];
  function once(key) { if (vida.seen[key]) return false; vida.seen[key] = 1; return true; }
  function wspawn(p) { if (reduce) return; p.t = 0; wfx.push(p); keepAlive(0); }
  // Partículas en coordenadas del mundo (se dibujan dentro de la cámara, así que el zoom les afecta).
  function wdraw() {
    const now = performance.now(), dt = wlast ? Math.min(0.05, (now - wlast) / 1000) : 0; wlast = now;
    wfx = wfx.filter(p => {
      p.t += dt; const k = p.t / p.life; if (k >= 1) return false;
      ctx.save(); ctx.globalAlpha = (p.a ?? 1) * (1 - k);
      if (p.kind === 'ring') { const rr = 4 + k * p.size; ctx.strokeStyle = p.col; ctx.lineWidth = (p.w || 2.4) * (1 - k) + 0.5; ctx.beginPath(); ctx.ellipse(p.x, p.y, rr, rr * (p.flat ?? 0.32), p.ang || 0, 0, Math.PI * 2); ctx.stroke(); }
      else if (p.kind === 'flash') { const rr = p.size * (0.35 + k); const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr); g.addColorStop(0, p.col); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI * 2); ctx.fill(); }
      else { p.vy += (p.g ?? 600) * dt; p.vx *= Math.pow(0.3, dt); p.x += p.vx * dt; p.y += p.vy * dt; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill(); }
      ctx.restore(); return true;
    });
  }
  function burst(x, y, nx, ny, o = {}) {
    const n = o.n ?? 7, sp = o.sp ?? 120, cols = o.cols || [C.ink, C['ink-2']];
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(ny, nx) + (Math.random() - 0.5) * (o.spread ?? 2.2), v = sp * (0.4 + Math.random() * 0.8);
      wspawn({ kind: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (o.size ?? 1.6) * (0.6 + Math.random() * 0.8), col: cols[i % cols.length], life: 0.35 + Math.random() * 0.3, g: o.g ?? 600 });
    }
    if (o.ring !== false) wspawn({ kind: 'ring', x, y, size: o.ringSize ?? 18, ang: Math.atan2(ny, nx) + Math.PI / 2, col: o.ringCol || C.ink, life: 0.4, w: 2.4 });
  }
  // Golpes de una trayectoria a 60 fotogramas por segundo: cambios bruscos de velocidad o de dirección.
  function impactsOf(r, key, n, get) {
    const c = r['_imp' + key]; if (c && c.n === n) return c.list;
    const list = [];
    for (let k = 2; k < n; k++) {
      const a = get(k - 2), b = get(k - 1), q = get(k);
      const v0x = b[0] - a[0], v0y = b[1] - a[1], v1x = q[0] - b[0], v1y = q[1] - b[1];
      const dx = v1x - v0x, dy = v1y - v0y, j = Math.hypot(dx, dy), s0 = Math.hypot(v0x, v0y), s1 = Math.hypot(v1x, v1y);
      if (j < 1.8 || s0 < 0.8) continue;
      const turn = s1 > 0.2 ? Math.acos(Math.max(-1, Math.min(1, (v0x * v1x + v0y * v1y) / (s0 * s1)))) : Math.PI;
      if (turn < 0.35 && s1 > 0.6 * s0) continue;
      const prev = list[list.length - 1];
      if (prev && k - prev.k < 4) { if (j > prev.j) list[list.length - 1] = { k, j, nx: dx / j, ny: dy / j }; continue; }
      list.push({ k, j, nx: dx / j, ny: dy / j });
    }
    r['_imp' + key] = { n, list }; return list;
  }
  // Goma: se aplasta contra lo que golpea (con rebote) y se estira cuando va rápida.
  function rubberAt(imps, get, n, fi) {
    if (phase !== 'playing' || reduce) return null;
    let best = null;
    for (const im of imps) {
      const age = fi - im.k; if (age < 0 || age > 10) continue;
      const sq = Math.min(0.42, im.j * 0.06) * Math.exp(-age / 3) * Math.cos(age * 0.8);
      if (!best || Math.abs(sq) > Math.abs(best.s)) best = { s: sq, ax: Math.atan2(im.ny, im.nx) };
    }
    if (best && Math.abs(best.s) > 0.015) return { ax: best.ax, sx: 1 - best.s, sy: 1 + best.s * 0.7, push: best.s };
    if (fi >= 1 && fi < n) {
      const a = get(fi - 1), b = get(fi), vx = b[0] - a[0], vy = b[1] - a[1], sp = Math.hypot(vx, vy);
      const st = Math.min(0.24, Math.max(0, sp - 2.5) * 0.03);
      if (st > 0.01) return { ax: Math.atan2(vy, vx), sx: 1 + st, sy: 1 - st * 0.5, push: 0 };
    }
    return null;
  }
  // Polvo, onda y «toc» cada vez que la animación pasa por un golpe (una sola vez por golpe).
  function vidaTrack(key, imps, get, fi, rad, onHit, o = {}) {
    if (phase !== 'playing' || !anim) return;
    const lf = vida.seen['f' + key] ?? -1; vida.seen['f' + key] = fi;
    for (const im of imps) if (im.k > lf && im.k <= fi) {
      const [x, y] = get(im.k), cx = x - im.nx * rad, cy = y - im.ny * rad, pw = Math.min(1.4, im.j / 5);
      burst(cx, cy, im.nx, im.ny, { n: (o.n ?? 4) + Math.round(pw * 6), sp: 60 + pw * 120, ringSize: (o.ring ?? 10) + pw * 18, cols: o.cols, size: o.size });
      if (o.sound === 'thud') JU()?.sfx.thud(pw); else if (o.sound !== false) JU()?.sfx.tock(pw);
      if (onHit) onHit(cx, cy, im, pw);
    }
  }
  function applyDef(g, def, rad) {
    if (!def) return;
    const c = Math.cos(def.ax), s = Math.sin(def.ax);
    if (def.push) g.translate(-c * def.push * rad, -s * def.push * rad);
    g.rotate(def.ax); g.scale(def.sx, def.sy); g.rotate(-def.ax);
  }
  // Canica de goma siguiendo unos fotogramas: dibuja, deforma y lanza los golpes.
  function rubberBall(r, key, n, get, fi, rad, ang, onHit, o) {
    const imps = impactsOf(r, key, n, get);
    vidaTrack(key, imps, get, fi, rad, onHit, o);
    const [x, y] = get(fi);
    drawSkin(ctx, x, y, rad, skin, ang, rubberAt(imps, get, n, fi));
  }

  /* ---------- colores desde los tokens ---------- */
  let C = {};
  function readColors() {
    const s = getComputedStyle(document.documentElement);
    for (const k of ['paper', 'plate', 'grid', 'grid-major', 'ink', 'ink-2', 'line', 'coral', 'azul', 'mostaza', 'violeta', 'good', 'warn', 'bad', 'felt', 'wood'])
      C[k] = s.getPropertyValue('--' + k).trim();
  }
  readColors();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readColors(); draw(); });
  new MutationObserver(() => { readColors(); draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------- estado ---------- */
  // mark: drop → x mundo; balance → posición en unidades; pool → [x,y]; tower → índice de bloque o -1 (aguanta); race → usa order
  let day, roundIdx, phase, scores, details, mark, order, anim;
  let shots = [], stageOn = false;      // tiradas de la partida (para el clip) y modo «teatro»
  let hooks = null, attempt = null, serverPts = 0, sending = false, lastCoins = null, lastCrowd = null, lastRank = null, lastVs = null;

  /* ---------- juice: cámara lenta, zoom, impacto (ver juice.js) ---------- */
  const JU = () => window.Juice;
  // Experimentos con un instante de impacto claro: llevan cámara lenta al final, hit-stop y polvo.
  const SLOW = new Set(['drop', 'swing', 'pool', 'laser', 'orbit', 'magnet', 'jump', 'spring', 'bridge', 'loop', 'domino', 'flip', 'race', 'tower', 'clock', 'bounce']);
  const POWER = { clock: 0.7, bounce: 0.5, drop: 1, swing: 1, jump: 1.2, tower: 1.1, orbit: 0.9, magnet: 0.8, domino: 0.8, spring: 0.9, bridge: 0.9, loop: 0.8, flip: 0.7, race: 0.6, pool: 0.5, laser: 0.4 };
  const SLOW_WIN = 0.55, SLOW_F = 0.3, ZOOM = 0.6;
  let cam = { z: 1, x: 200, y: 300 }, camRaf = 0, slowActive = false;
  // Punto donde todo termina: hacia ahí va el zoom y de ahí sale el polvo.
  function focusOf(r) {
    const p = focusRaw(r);
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
    return [Math.max(0, Math.min(W, p[0])), Math.max(0, Math.min(H - 20, p[1]))];
  }
  function focusRaw(r) {
    try {
      const last = (fr) => fr && fr.length ? fr[fr.length - 1] : null;
      if (r.type === 'drop') return [r.impactX, FLOOR];
      if (r.type === 'clock') return clockFinish(r);
      if (r.type === 'bounce') return [200, BF - r.answer - BALL_R[r.ball]];
      if (r.type === 'cut') return [CUTG.piv[0], CUTG.piv[1] + 40];
      if (r.type === 'swing') return [r.impactX, r.impactY ?? FLOOR];
      if (r.type === 'pool') return r.stop;
      if (r.type === 'laser') return r.end;
      if (r.type === 'orbit' || r.type === 'magnet' || r.type === 'jump') { const f = last(r.frames); if (f && typeof f[0] === 'number') return [f[0], f[1]]; }
      // muelle: donde acaba la bola (dentro del cubo, en la plataforma o en el suelo)
      if (r.type === 'spring') return last((r.sim || (r.sim = springPath(r, mark))).pts);
      // marble run: el cubo donde cae la última canica
      if (r.type === 'flip') { const g = flipGeo(r), [cx, cy] = g.P(g.D, r.answer); return [cx, cy + g.cupH / 2]; }
      // rizo: donde termina la canica (arriba del todo si da la vuelta, o donde cae)
      if (r.type === 'loop') { const f = last(r.sim || (r.sim = loopFrames(r, mark))); if (f) return [f[0], f[1]]; }
      // puente: la canica al final ([ángulo, x, y, giro])
      if (r.type === 'bridge') { const f = last((r.sim || (r.sim = bridgeFrames(r, mark))).frames); if (f) return [f[1], f[2]]; }
      // torre: el bloque que toca el suelo primero
      if (r.type === 'tower') { const f = last(r.frames); if (f && r.answer >= 0 && f[r.answer]) return [f[r.answer][0], 540]; }
      // dominó: la última ficha que cae (la escena va ampliada ×DZ desde el suelo)
      if (r.type === 'domino') { const d = r.dominoes[r.answer]; if (d) return [(d.x + d.w / 2) * DZ, DFLOOR - 20]; }
      // carrera: la meta de la pista ganadora
      if (r.type === 'race') { const t = r.tracks[r.order[0]]; const q = t && last(t.pts); if (q) return [r.finishX ?? q[0], q[1]]; }
    } catch (e) {}
    return null;
  }
  // Momento del impacto dentro de la animación (algunas siguen un poco después).
  function impactT(r, dur) {
    if (r.type === 'laser') return Math.min(dur, r.len / LASER_SPEED);
    if (r.type === 'orbit' || r.type === 'magnet' || r.type === 'swing') return Math.min(dur, r.frames.length / 60);
    if (r.type === 'flip') return Math.max(0, dur - 0.4);
    if (r.type === 'clock') return Math.min(dur, r.answer);
    if (r.type === 'bounce') return Math.min(dur, r.apexT);
    if (r.type === 'spring' && r.sim) return Math.min(dur, Math.max(0, r.sim.pts.length - 20) / 60);   // los 20 últimos son pausa
    return dur;
  }
  const ease = (k) => k * k * (3 - 2 * k);
  function camAt(r) {
    const c = cam, z = c.z, hw = W / 2 / z, hh = H / 2 / z;
    return [Math.max(hw, Math.min(W - hw, c.x)), Math.max(hh, Math.min(H - hh, c.y)), z];
  }
  function toScreen(p) {
    const b = cv.getBoundingClientRect(), [cx, cy, z] = camAt();
    return [b.left + ((p[0] - cx) * z + W / 2) / W * b.width, b.top + ((p[1] - cy) * z + H / 2) / H * b.height];
  }
  function camOut(delay) {
    cancelAnimationFrame(camRaf);
    if (cam.z <= 1.001) return;
    const z0 = cam.z, x0 = cam.x, y0 = cam.y, t0 = performance.now() + delay;
    const f = (now) => {
      const k = Math.max(0, Math.min(1, (now - t0) / 450)), e = ease(k);
      cam.z = z0 + (1 - z0) * e; cam.x = x0 + (W / 2 - x0) * e; cam.y = y0 + (H / 2 - y0) * e;
      try { draw(); } catch (err) {}
      if (k < 1) camRaf = requestAnimationFrame(f);
    };
    camRaf = requestAnimationFrame(f);
  }
  const stageEl = () => cv.parentElement;
  function impactFx(r) {
    const J = JU(); if (!J) return;
    const good = serverPts >= 80, pw = POWER[r.type] || 0.8;
    J.sfx.impact(pw); J.buzz(good ? [18, 30, 26] : 40);
    J.flash(stageEl(), 0.35 + 0.2 * pw);
    setTimeout(() => J.shake(stageEl(), (good ? 7 : 4) * pw), 100);
    const p = anim && anim.focus || focusOf(r);
    if (p) { const [sx, sy] = toScreen(p); J.dust(sx, sy, { power: pw, ring: C.ink }); }
  }
  const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
  function resultFx(s) {
    const J = JU(); if (!J) return;
    const pts = s.pts, b = band(pts), st = stageEl();
    let streak = 0; for (let i = scores.length - 1; i >= 0 && scores[i] >= 80; i--) streak++;
    J.roll($('rPts'), pts, { prefix: '+', ms: 650 });
    if (!J.reduce) $('result').animate([{ transform: 'translateY(12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    if (b === 'g') {
      J.sfx.good(streak, pts === 100);
      J.slam(st, pts === 100 ? pickOne(['PERFECT!', 'BULLSEYE!', 'NAILED IT!']) : pickOne(['GREAT!', 'SHARP!', 'SO GOOD!']), 'g', streak >= 2 ? streak + ' in a row' : '');
      const p = anim && anim.focus || focusOf(round()), sb = st.getBoundingClientRect();
      const [x, y] = p ? toScreen(p) : [sb.left + sb.width / 2, sb.top + sb.height * 0.45];
      setTimeout(() => J.confetti(x, y, { n: pts === 100 ? 120 : 70, power: pts === 100 ? 1.1 : 0.85 }), 120);
    } else if (b === 'y') {
      J.sfx.ok(); J.slam(st, pickOne(['CLOSE!', 'NOT BAD', 'ALMOST']), 'y');
    } else {
      J.sfx.bad(); J.slam(st, pickOne(['MISS', 'GRAVITY WINS', 'NOPE']), 'r');
    }
    const pips = $('pips').children, pip = pips[scores.length - 1];
    if (pip) J.pop(pip, 1.8);
    camOut(650);
  }
  const DKEY = (id) => 'physle:detalles:' + id;
  function play(payload, h) {
    hooks = h; attempt = payload.attempt; lastRank = null; shots = []; stageOn = false;
    day = { ...payload.day, rounds: payload.rounds };
    ({ W, H, FLOOR, R } = day);
    roundIdx = attempt.round; scores = attempt.scores.slice();
    try { details = JSON.parse(sessionStorage.getItem(DKEY(attempt.id))) || []; } catch (e) { details = []; }
    while (details.length < scores.length) details.push('—');
    $('play').hidden = false;
    startRound(); fit();
  }
  const predictionOf = (r) => r.type === 'race' ? order.slice() : mark;
  const round = () => day.rounds[roundIdx];
  const PROMPTS = {
    balance: (r) => 'Place the blue ' + r.M + ' kg weight so the beam balances.<small>Drag along the beam. The beam itself weighs nothing: only the weights count.</small>',
    drop: (r) => {
      const k = new Set(r.planks.map(p => p.kind));
      const legend = [k.has('muelle') ? '<b style="color:var(--violeta)">Spring</b>: bounces hard.' : '', k.has('esponja') ? '<b style="color:var(--mostaza)">Sponge</b>: soaks up the hit, no bounce.' : ''].filter(Boolean).join(' ');
      return 'Tap the floor where you think the marble will land.<small>' + (legend || 'Drag to fine-tune. Keyboard: arrow keys and Enter.') + '</small>';
    },
    race: (r) => r.format === 'objetos'
      ? 'Each lane carries a different object. In what order do they cross the line?<small>Marble, wheel and hoop roll; the ice cube slides with no friction. Tap the lanes in order.</small>'
      : r.format === 'terrenos'
        ? 'Watch out for the sand: it slows the marbles down. In what order do they finish?<small>Tap the tracks in order, starting with the one you think wins.</small>'
        : 'They all start together, with no friction. In what order do they finish?<small>Tap the tracks in order, starting with the one you think wins.</small>',
    pool: () => 'The ball leaves along the arrow and bounces off the cushions. Where does it stop?<small>Above the table you can see how far it would roll in a straight line; every cushion it hits keeps about 2/3 of what’s left. Rail ticks are every 20 cm.</small>',
    tower: (r) => { const mats = [...new Set(r.blocks.map(b => b.mat || (b.d > 1 ? 'steel' : 'wood')))];
      return 'If the tower falls, which block hits the ground first?<small>Tap that block, or choose “It stands”. Same size, different weight: ' + mats.map(m => MAT_NAME[m] + ' ×' + MAT_W[m]).join(' · ') + '.</small>'; },
    loop: (r) => 'What’s the lowest height that gets the marble all the way round the loop?<small>Drag the marble up or down the ramp. Too low and it falls off the loop.' + (r.carpet ? ' The carpet slows it down.' : '') + '</small>',
    laser: (r) => 'The laser bounces off every mirror it hits. Where does the beam end?<small>' + (r.v >= 2 ? 'The dotted line shows where the beam starts. Each mirror bounces it like a pool ball: angle in = angle out. ' : '') + 'Tap the wall where you think it lands. Dark blocks absorb light.</small>',
    bridge: (r) => 'How long must the plank be to bridge the gap?<small>Drag up to grow the plank. It tips over onto the other side and the marble rolls to its tip: too short or too long and it falls.' + (r.yb > r.ya ? ' The far side is lower.' : r.yb < r.ya ? ' The far side is higher: the plank will rest on its edge and the marble drops from the tip.' : '') + '</small>',
    orbit: () => 'Where does the comet end up?<small>Gravity bends its path: bigger planets pull harder. Tap the planet it crashes into, or the edge where it leaves.</small>',
    magnet: () => 'The steel ball starts still. Which magnet grabs it?<small>Stronger magnets (×3) pull more, but the pull fades fast with distance. Tap a magnet.</small>',
    pour: () => 'The tap fills glass A. Which glass is full first?<small>Water leaves through the lowest open pipe. Pipes marked ✕ are blocked. Tap a glass.</small>',
    flip: (r) => 'Marbles 1 to ' + r.n + ' roll down one after another. Which cup does marble #' + r.n + ' end up in?<small>Each yellow gate blocks one tube, so the marble takes the open one (green arrow). Then the gate swaps sides for the next marble. Grey gates never move. Tap a cup.</small>',
    jump: (r) => 'At ' + r.kmh + ' km/h, where does the bike land?<small>The dotted line is a test jump at ' + r.test + ' km/h. Twice as fast flies four times as far. Tap a bus, or the green ramp if it clears them all.</small>',
    pulley: () => 'Which side goes down?<small>Count the ropes holding each weight: every extra rope shares the load. Tap the weight that drops, or ⚖ if it stays balanced.</small>',
    swing: (r) => 'The ball swings and the rope is cut at the scissors. Where does it land?<small>Tap the floor.' + (r.step ? ' Careful with the step.' : '') + '</small>',
    spring: (r) => r.target ? 'How far do you pull the cannon’s spring to hit the bullseye?<small>The dotted line is a test shot. Pull twice as far and the ball leaves twice as fast, which carries it much more than twice as far. Drag the ball back inside the cannon.</small>'
      : 'How far do you pull the spring to land the ball in the bucket?<small>The dotted line is a test shot. Pulling twice as far launches twice as fast, and that goes much more than twice as far. Drag the ball back.</small>',
    domino: () => 'Someone pushes the first domino. Which is the last one to fall?<small>Tap that domino. Dark dominoes weigh three times as much.</small>',
    float: (r) => 'Which of these float' + (r.salty ? ' in very salty water' : ' in water') + '?<small>Tap the ones that float; the rest will sink.' + (r.salty ? ' Salt water is denser than fresh water, so it pushes harder.' : '') + '</small>',
    gears: () => 'The first gear turns clockwise. How does the gear with the flag turn?<small>Tap its direction (or the flagged gear) and whether it spins faster or slower than the first one.</small>',
    clock: (r) => 'How long does the marble take to reach the finish?<small>Ramp 1 alone takes ' + r.split.toFixed(2) + ' s. Ice is slippery and fast; sand slows it down. Drag the stopwatch needle.</small>',
    bounce: (r) => 'A ' + BALL_NAME[r.ball] + ' drops onto ' + FLOOR_NAME[r.floor] + '. How high does it get after the ' + NTH(r.n) + ' bounce?<small>' + (r.level < 3 ? 'The blue line is its 1st bounce.' : 'Blue test: dropped from ' + cm(r.testFrom) + ' cm, it bounced to ' + cm(r.test) + ' cm.') + ' Every bounce keeps the same share of the height. Tap the height.</small>',
    cut: (r) => 'Where do you cut the ' + (CUT_ITEM[r.item] || 'object') + ' so both pieces weigh exactly the same?<small>' + (r.mats.length > 1
      ? 'Weight per cm³: ' + r.mats.slice().sort((a, b) => CUT_RHO[b] - CUT_RHO[a]).map(m => CUT_MAT[m] + ' ' + CUT_RHO[m] + ' g').join(' · ') + '. '
      : '') + 'It’s round, so a part twice as thick weighs about 4× as much. Drag the knife.</small>',
  };
  function startRound() {
    cancelAnimationFrame(anim && anim.raf);
    anim = null; phase = 'aim'; mark = null; order = [];
    cancelAnimationFrame(camRaf); cam = { z: 1, x: W / 2, y: H / 2 }; slowActive = false; vidaReset();
    if (JU()) JU().clearSlam(stageEl());
    const r = round();
    $('tag').textContent = 'Round ' + (roundIdx + 1) + ' · ' + TYPE_NAME[r.type];
    $('slowmo').hidden = true; $('result').hidden = true; $('prompt').hidden = false;
    $('go').textContent = 'Go!'; $('go').disabled = true;
    $('prompt').innerHTML = PROMPTS[r.type](r);
    $('chips').hidden = true;
    if (r.type === 'race') buildRaceChips();
    if (r.type === 'float') { mark = []; buildFloatChips(); }
    gearSel = { dir: null, fast: null };
    $('dial').hidden = r.type !== 'clock';
    if (r.type === 'clock') buildDial(r.dial);
    if (r.type === 'loop') prepLoop(r);
    renderPips(); ready(); draw(); window.GusWeb?.on('round');
    requestAnimationFrame(fitView);
  }
  // Que se vea la escena entera y, si cabe, también el botón (o la esfera del cronómetro):
  // si la ronda anterior dejó la página bajada se vuelve arriba; si el botón queda justo por debajo, se sube un poco.
  // La app también la llama al mostrar la pantalla de juego (porque entonces vuelve arriba del todo).
  function fitView() {
    if (phase !== 'aim' || $('play').hidden || !$('play').offsetHeight || !day) return;
    const r = round(), top = $('play').getBoundingClientRect().top, low = $(r.type === 'clock' ? 'dial' : 'go').getBoundingClientRect().bottom - innerHeight + 20;
    const dy = top < -4 ? top - 8 : low > 0 ? Math.min(low, top - 8) : 0;
    if (Math.abs(dy) > 4) scrollTo({ top: Math.max(0, scrollY + dy), behavior: reduce ? 'auto' : 'smooth' });
  }
  function renderPips() {
    const p = $('pips'); p.innerHTML = ''; p.classList.toggle('many', day.rounds.length > 6);
    for (let i = 0; i < day.rounds.length; i++) {
      const d = document.createElement('span'); d.className = 'pip';
      if (i < scores.length) d.classList.add(band(scores[i]));
      else if (i === roundIdx) d.classList.add('now');
      p.appendChild(d);
    }
  }
  const band = (s) => s >= 80 ? 'g' : s >= 40 ? 'y' : 'r';
  function ready() {
    const r = round();
    $('go').disabled = r.type === 'race' ? order.length !== r.tracks.length : r.type === 'float' ? false : mark == null;
    syncGo();
  }
  // Botón «Go!» flotante: en móviles el botón de abajo suele quedar fuera de la pantalla, así que
  // cuando ya puedes soltar (o pasar de ronda) y no se ve, aparece uno fijo abajo, sin tener que deslizar.
  // En el cronómetro no hace falta: el «Go!» va en el centro de la esfera.
  let goSeen = true;
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => { goSeen = es[es.length - 1].isIntersecting; syncGo(); }, { threshold: 0.85 }).observe($('go'));
  function syncGo() {
    const g = $('go'), f = $('goFloat'); if (!f) return;
    const r = day && day.rounds && round(), aimIng = phase === 'aim';
    g.classList.toggle('hot', aimIng && !g.disabled);
    const on = !g.disabled && !goSeen && (aimIng || phase === 'result') && !(aimIng && r && r.type === 'clock');
    if (on) f.innerHTML = aimIng ? 'Go! <span aria-hidden="true">▶</span>' : g.textContent + ' <span aria-hidden="true">→</span>';
    g.classList.toggle('floated', on);        // no se ven dos botones a la vez
    if (on === !f.hidden) return;
    f.hidden = !on;
    if (on && !reduce) f.animate([{ transform: 'translate(-50%, 140%) scale(.7)' }, { transform: 'translate(-50%, -8%) scale(1.06)', offset: 0.65 }, { transform: 'translate(-50%, 0) scale(1)' }], { duration: 380, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }
  $('goFloat')?.addEventListener('click', () => { JU()?.sfx.tap?.(); $('go').click(); });

  /* ---------- chips ---------- */
  function buildRaceChips() {
    const r = round(), box = $('chips'); box.hidden = false; box.innerHTML = '';
    r.tracks.forEach((t, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.id = 'chip' + i;
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<span class="dot" style="background:var(--' + t.color + ')"></span>' + (t.obj ? OBJ_NAME[t.obj] : COLOR_NAME[t.color]);
      b.addEventListener('click', () => pickTrack(i));
      box.appendChild(b);
    });
    const clr = document.createElement('button'); clr.type = 'button'; clr.className = 'linkbtn'; clr.textContent = 'Clear order';
    clr.addEventListener('click', () => { if (phase !== 'aim') return; order = []; refreshRaceChips(); draw(); });
    box.appendChild(clr);
  }
  function pickTrack(i) {
    if (phase !== 'aim' || order.includes(i)) return;
    const r = round(); order.push(i);
    if (order.length === r.tracks.length - 1) order.push(r.tracks.findIndex((_, j) => !order.includes(j)));
    refreshRaceChips(); draw();
  }
  function refreshRaceChips() {
    round().tracks.forEach((t, i) => {
      const b = $('chip' + i), pos = order.indexOf(i);
      b.setAttribute('aria-pressed', pos >= 0 ? 'true' : 'false');
      b.querySelector('.dot').textContent = pos >= 0 ? (pos + 1) : '';
    });
    ready();
  }
  function buildTowerChips() {
    const box = $('chips'); box.hidden = false; box.innerHTML = '';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.id = 'chipHold';
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = '<span class="dot" style="background:var(--good)">✓</span>It stands, no fall';
    b.addEventListener('click', () => { if (phase !== 'aim') return; mark = -1; refreshTower(); });
    box.appendChild(b);
  }
  function refreshTower() { const b = $('chipHold'); if (b) b.setAttribute('aria-pressed', mark === -1 ? 'true' : 'false'); ready(); draw(); }

  /* ---------- entrada en el canvas ---------- */
  function toWorld(ev) {
    const b = cv.getBoundingClientRect();
    return [(ev.clientX - b.left) / b.width * W, (ev.clientY - b.top) / b.height * H];
  }
  const BAL = { cx: 200, y: 330, unit: 16, half: 10.5 };
  let dragging = false;
  function aimAt(x, y, isDown) {
    const r = round();
    if (r.type === 'drop') mark = Math.max(R, Math.min(W - R, x));
    else if (r.type === 'balance') mark = Math.round(Math.max(-BAL.half, Math.min(BAL.half, (x - BAL.cx) / BAL.unit)) * 20) / 20;
    else if (r.type === 'pool') { const t = r.table, m = r.br; mark = [Math.max(t.x0 + m, Math.min(t.x1 - m, x)), Math.max(t.y0 + m, Math.min(t.y1 - m, y))]; }
    else if (r.type === 'loop') { if (!aimLoop(r, x, y)) return; }
    else if (r.type === 'laser') mark = snapWall(x, y);
    else if (r.type === 'bridge') { if (!aimBridge(r, x, y)) return; }
    else if (r.type === 'spring') { if (!aimSpring(r, x, y)) return; }
    else if (r.type === 'swing') mark = Math.max(R, Math.min(W - R, x));
    else if (r.type === 'bounce') mark = Math.round(Math.max(10, Math.min(BF - 70, BF - y)));
    else if (r.type === 'cut') mark = Math.round(Math.max(r.x0 + 3, Math.min(r.x1 - 3, x)) * 2) / 2;
    else if (r.type === 'pulley' && isDown) { const k = pickPulley(r, x, y); if (k == null) return; mark = k; JU()?.sfx.pick(); }
    else if (r.type === 'gears' && isDown) { if (!gearTap(r, x, y)) return; }
    else if (r.type === 'orbit' && isDown) { const k = pickPlanet(r, x, y); mark = k >= 0 ? [k] : snapWall(x, y); }
    else if (r.type === 'magnet' && isDown) { const k = pickMagnet(r, x, y); if (k < 0) return; mark = k; }
    else if (r.type === 'flip' && isDown) { const k = pickCup(r, x, y); if (k < 0) return; mark = k; }
    else if (r.type === 'jump' && isDown) { const k = pickBus(x, y); if (k < 0) return; mark = k; }
    else if (r.type === 'pour' && isDown) { const k = pickGlass(r, x, y); if (k < 0) return; mark = k; }
    else if (r.type === 'domino' && isDown) { const k = pickDomino(r, x, y); if (k < 0) return; mark = k; }
    else if (r.type === 'float' && isDown) { const k = pickFloat(r, x, y); if (k < 0) return; toggleFloat(k); return; }
    else if (r.type === 'tower' && isDown) {
      if (inBox(x, y, STANDS_BTN)) { mark = -1; JU()?.sfx.pick(); refreshTower(); return; }
      const k = r.blocks.findIndex(b => x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 2 && y <= b.y + b.h + 2);
      if (k >= 1) { mark = k; refreshTower(); }
      return;
    } else if (r.type === 'race' && isDown) {
      let best = -1, bd = 22;
      r.tracks.forEach((t, i) => { for (const [px, py] of t.pts) { const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; } } });
      if (best >= 0) pickTrack(best);
      return;
    } else return;
    ready(); draw();
  }
  cv.addEventListener('pointerdown', (ev) => {
    if (phase !== 'aim' || sending) return;
    const [x, y] = toWorld(ev); const t = round().type;
    if (t === 'drop' || t === 'balance' || t === 'pool' || t === 'loop' || t === 'laser' || t === 'bridge' || t === 'spring' || t === 'swing' || t === 'bounce' || t === 'cut') { dragging = true; cv.setPointerCapture(ev.pointerId); }
    aimAt(x, y, true);
  });
  cv.addEventListener('pointermove', (ev) => { if (dragging && phase === 'aim') { const [x, y] = toWorld(ev); aimAt(x, y, false); } });
  cv.addEventListener('pointerup', () => { dragging = false; });
  cv.addEventListener('pointercancel', () => { dragging = false; });
  cv.addEventListener('keydown', (ev) => {
    if (phase !== 'aim') return;
    const r = round(), k = ev.key, f = ev.shiftKey ? 5 : 1;
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[k]) {
      ev.preventDefault(); const [dx, dy] = arrows[k];
      if (r.type === 'drop') aimAt((mark ?? W / 2) + dx * 4 * f, 0);
      if (r.type === 'balance') aimAt(BAL.cx + ((mark ?? 0) + dx * 0.25 * f) * BAL.unit, 0);
      if (r.type === 'pool') { const p = mark ?? [200, 300]; aimAt(p[0] + dx * 4 * f, p[1] + dy * 4 * f); }
      if (r.type === 'bridge') { mark = Math.max(10, Math.min(r.ya - 20, (mark ?? 100) - dy * 2 * f + dx * 2 * f)); ready(); draw(); }
      if (r.type === 'loop') { mark = Math.max(LOOPC.minH, Math.min(LOOPC.maxH, (mark ?? 150) - dy * 2 * f + dx * 2 * f)); ready(); draw(); }
      if (r.type === 'bounce') { mark = Math.max(10, Math.min(BF - 70, (mark ?? 150) - dy * 2 * f + dx * 2 * f)); ready(); draw(); }
      if (r.type === 'cut') { mark = Math.max(r.x0 + 3, Math.min(r.x1 - 3, (mark ?? (r.x0 + r.x1) / 2) + (dx - dy) * f)); ready(); draw(); }
      if (r.type === 'clock') setDialMark(Math.round(((mark ?? r.dial / 2) + (dx - dy) * 0.1 * f) * 10) / 10);
      if (r.type === 'tower') { const n = r.blocks.length; mark = mark == null || mark < 1 ? 1 : Math.max(1, Math.min(n - 1, mark + (dy ? -dy : dx))); refreshTower(); }
    } else if (k === 'Enter' && !$('go').disabled) { ev.preventDefault(); release(); }
  });

  /* ---------- soltar ---------- */
  $('go').addEventListener('click', () => { if (phase === 'aim') release(); else if (phase === 'result') next(); });
  function duration(r) {
    if (r.type === 'drop' || r.type === 'pool') return r.frames.length / 60;
    if (r.type === 'race') return Math.max(...r.tracks.map(t => t.times.at(-1)));
    if (r.type === 'balance') return 2.4;
    if (r.type === 'tower') return r.frames ? r.frames.length / 60 : 1.2;
    if (r.type === 'loop') { if (!r.sim) r.sim = loopFrames(r, mark); return r.sim.length / 60; }
    if (r.type === 'laser') return r.len / LASER_SPEED + 0.5;
    if (r.type === 'domino') return r.frames.length / 60;
    if (r.type === 'bridge') { if (!r.sim) r.sim = bridgeFrames(r, mark); return r.sim.frames.length / 60; }
    if (r.type === 'orbit' || r.type === 'magnet' || r.type === 'swing') return r.frames.length / 60 + 0.3;
    if (r.type === 'pour') return r.frames.length / (60 * (r.speed || 1));
    if (r.type === 'pulley') return 2.0;
    if (r.type === 'flip') return flipPlan(r).dur + 0.4;
    if (r.type === 'jump') return r.frames.length / 60;
    if (r.type === 'spring') { if (!r.sim) r.sim = springPath(r, mark); return r.sim.pts.length / 60; }
    if (r.type === 'float') return 3.4;
    if (r.type === 'gears') return 3.2;
    if (r.type === 'clock' || r.type === 'bounce') return r.frames.length / 60;
    if (r.type === 'cut') return 3.5;
  }
  async function release() {
    if (phase !== 'aim' || sending) return;
    sending = true; $('go').disabled = true; $('go').classList.add('busy'); $('go').textContent = 'Checking'; syncGo(); paintDial(null);
    let res;
    try { res = await hooks.submit(roundIdx, predictionOf(round())); }
    catch (e) { sending = false; $('go').classList.remove('busy'); $('go').textContent = 'Go!'; ready(); paintDial(null); hooks.error(e.message); return; }
    sending = false; $('go').classList.remove('busy'); $('go').textContent = 'Watch…';
    shots[roundIdx] = { pub: round(), full: JSON.parse(JSON.stringify(res.round)), mark: mark == null ? null : JSON.parse(JSON.stringify(mark)), order: order.slice(), pts: res.pts };
    day.rounds[roundIdx] = res.round; serverPts = res.pts; lastCoins = res.coins; lastCrowd = res.crowd || null; lastVs = res.vs || null; if (res.rank) lastRank = res.rank;   // ahora sí: la ronda completa con su resultado
    const r = round(); phase = 'playing'; window.GusWeb?.on('drop');
    const speed = r.type === 'race' ? 0.5 : 1;
    // Torre que aguanta: no se mueve nada, así que se avisa y se acorta la espera.
    const stands = r.type === 'tower' && r.answer < 0;
    $('slowmo').textContent = stands ? 'Still standing…' : 'Slow motion ×0.5';
    $('slowmo').hidden = !(r.type === 'race' || stands);
    // Pase lo que pase con la animación, el resultado siempre se muestra: si algo
    // falla al dibujar o tarda demasiado, se salta al final en vez de quedarse en "Watch…".
    anim = { t: 0, raf: 0 };
    let dur = 0;
    try { dur = stands ? Math.min(duration(r), 1.6) : duration(r); } catch (e) { console.error('Gravle animation:', e); }
    if (!(dur > 0) || !Number.isFinite(dur)) dur = 0.05;
    // Juice: el último tramo antes del impacto va a cámara lenta con zoom; al tocar,
    // 110 ms congelado (hit-stop), destello, temblor y polvo.
    const fxOn = !!JU() && !reduce;
    let iT = dur; try { iT = impactT(r, dur); } catch (e) {}
    const slowOn = fxOn && SLOW.has(r.type) && !stands && iT > 0.7;
    anim.focus = slowOn ? focusOf(r) : null;
    let hitDone = !(fxOn && SLOW.has(r.type) && !stands), freezeUntil = 0, tPrev = performance.now();
    vidaReset();
    if (fxOn) JU().sfx.release();
    if (fxOn && r.type === 'pool') JU().sfx.tock(1.4);
    if (fxOn && r.type === 'spring' && r.target) { JU().sfx.boom(); JU().buzz(30); JU().shake(stageEl(), 3, 220); }
    let ended = false;
    const end = () => { if (ended) return; ended = true; JU()?.music?.muffle(false); cancelAnimationFrame(anim.raf); clearTimeout(watchdog); anim.t = dur; slowActive = false; try { finishRound(); } catch (e) { console.error('Gravle result:', e); } };
    const watchdog = setTimeout(end, (dur / speed + (slowOn ? SLOW_WIN / SLOW_F : 0) + 4) * 1000);
    const step = (now) => {
      if (ended) return;
      const dt = Math.min(0.05, Math.max(0, (now - tPrev) / 1000)); tPrev = now;
      if (reduce) anim.t = dur;
      else if (now >= freezeUntil) {
        let f = speed;
        const inSlow = slowOn && !hitDone && anim.t >= iT - SLOW_WIN;
        if (inSlow) {
          f *= SLOW_F;
          if (!slowActive) { slowActive = true; $('slowmo').textContent = 'Slow-mo ×' + num(SLOW_F * speed, 2).replace(/0$/, ''); $('slowmo').hidden = false; JU().sfx.slow(); JU().music?.muffle(true); }
        }
        let nt = anim.t + dt * f;
        if (!hitDone && nt >= iT) { nt = iT; hitDone = true; if (slowActive) $('slowmo').hidden = true; slowActive = false; JU()?.music?.muffle(false); freezeUntil = now + 110; try { impactFx(r); } catch (e) { console.error(e); } }
        anim.t = Math.min(dur, nt);
      }
      // zoom hacia el punto de impacto durante la cámara lenta
      if (anim.focus) {
        const k = ease(Math.max(0, Math.min(1, (anim.t - (iT - SLOW_WIN)) / SLOW_WIN)));
        cam.z = 1 + ZOOM * k; cam.x = W / 2 + (anim.focus[0] - W / 2) * k; cam.y = H / 2 + (anim.focus[1] - H / 2) * k;
      }
      try { draw(); } catch (e) { console.error('Gravle draw:', e); end(); return; }
      if (anim.t < dur || now < freezeUntil) anim.raf = requestAnimationFrame(step); else end();
    };
    anim.raf = requestAnimationFrame(step);
  }

  /* ---------- puntuación ---------- */
  function scoreRound(r) {
    if (r.type === 'drop') {
      const uM = mark / 4, uR = r.impactX / 4, err = Math.abs(uM - uR);
      return { pts: err <= 2 ? 100 : Math.round(100 * Math.exp(-(err - 2) / 20)), l1: err <= 2 ? 'Spot on!' : err <= 7 ? 'Very close' : err <= 18 ? 'Close' : 'Way off',
        l2: 'Landed at ' + uR.toFixed(0) + ' · your mark ' + uM.toFixed(0) + ' · off by ' + err.toFixed(0), d: 'Landed at ' + uR.toFixed(0) + ', you said ' + uM.toFixed(0) };
    }
    if (r.type === 'race') {
      const n = r.tracks.length, win = order[0] === r.order[0];
      let rest = 0; for (let i = 1; i < n; i++) if (order[i] === r.order[i]) rest++;
      let pts = Math.round((win ? 70 : 0) + 30 * rest / (n - 1)); if (!win) pts = Math.min(pts, 30);
      const w = r.tracks[r.order[0]];
      const wn = w.obj ? OBJ_NAME[w.obj].toLowerCase() : COLOR_NAME[w.color].toLowerCase();
      return { pts, l1: win ? (pts === 100 ? 'Perfect order' : 'You picked the winner') : (w.obj ? 'The ' + wn : 'The ' + wn + ' track') + ' won',
        l2: r.order.map((i, k) => ORD(k) + ' ' + (r.tracks[i].obj ? OBJ_NAME[r.tracks[i].obj] : COLOR_NAME[r.tracks[i].color]) + ' ' + num(r.tracks[i].times.at(-1), 2) + ' s').join(' · '),
        d: (w.obj ? OBJ_NAME[w.obj] : COLOR_NAME[w.color] + ' (' + KIND_NAME[w.kind] + ')') + ' won' };
    }
    if (r.type === 'balance') {
      const err = Math.abs(mark - r.answer);
      const pts = err <= 0.3 ? 100 : Math.round(100 * Math.exp(-(err - 0.3) / 3.2));
      return { pts, l1: err <= 0.3 ? 'Perfectly level' : err <= 1 ? 'Almost level' : err <= 2.5 ? 'Tilts a little' : 'Off balance',
        l2: 'Balance point ' + side(r.answer) + ' · yours ' + side(mark), d: 'Balance ' + side(r.answer) + ', you put ' + side(mark) };
    }
    if (r.type === 'pool') {
      const dcm = Math.hypot(mark[0] - r.stop[0], mark[1] - r.stop[1]) / 2;
      const pts = dcm <= 5 ? 100 : Math.round(100 * Math.exp(-(dcm - 5) / 35));
      return { pts, l1: dcm <= 5 ? 'Spot on!' : dcm <= 15 ? 'Very close' : dcm <= 35 ? 'Close' : 'Way off',
        l2: r.hits + (r.hits === 1 ? ' cushion' : ' cushions') + ' · you were ' + Math.round(dcm) + ' cm away', d: r.hits + (r.hits === 1 ? ' cushion' : ' cushions') + ', ' + Math.round(dcm) + ' cm away' };
    }
    if (r.type === 'tower') {
      const ans = r.answer, pick = mark;
      const pts = pick === ans ? 100 : (ans >= 1 && pick >= 1) ? 25 : 0;
      const name = (k) => k < 0 ? 'it stands' : 'block ' + (k + 1);
      return { pts, l1: pts === 100 ? (ans < 0 ? 'It stands. Well spotted!' : 'Well spotted') : ans < 0 ? 'It stood' : pick < 0 ? 'It falls' : 'It falls, but another block lands first',
        l2: (ans < 0 ? 'No fall' : 'First to hit the ground: block ' + (ans + 1)) + ' · you: ' + name(pick), d: ans < 0 ? 'It stood' : 'Block ' + (ans + 1) + ' landed first' };
    }
  }
  function scoreNew(r) {
    if (r.type === 'loop') {
      const err = Math.abs(mark - r.answer) / 2, made = mark >= r.answer;
      return { pts: 0, l1: err <= 2 ? 'Perfect height!' : made ? (err <= 8 ? 'Made it, with a little to spare' : 'Made it, but you could start lower') : (err <= 8 ? 'So close: it just fell off' : 'Too low: it fell off'),
        l2: 'Needed at least ' + cm(r.answer) + ' cm · you ' + cm(mark) + ' cm', d: 'Needed ' + cm(r.answer) + ' cm, you said ' + cm(mark) };
    }
    if (r.type === 'laser') {
      let dpx = Math.abs(perimPos(mark) - perimPos(r.end)); dpx = Math.min(dpx, PERIM - dpx); const d = Math.round(dpx / 2);
      return { pts: 0, l1: dpx <= 6 ? 'Bullseye!' : dpx <= 30 ? 'Very close' : dpx <= 80 ? 'Close' : 'Way off', l2: (r.path.length - 2) + ' reflections · you were ' + d + ' cm away along the wall', d: (r.path.length - 2) + ' reflections, ' + d + ' cm away' };
    }
    if (r.type === 'orbit') {
      const name = (i) => ({ coral: 'red', azul: 'blue', mostaza: 'yellow', violeta: 'purple', good: 'green' })[r.planets[i].c] + ' planet';
      if (r.crash >= 0) { const ok = mark.length === 1 && mark[0] === r.crash; return { pts: 0, l1: ok ? 'Direct hit!' : 'It crashed into the ' + name(r.crash), l2: mark.length === 1 ? 'You picked the ' + name(mark[0]) : 'You thought it would escape', d: 'Crashed into the ' + name(r.crash) }; }
      if (mark.length !== 2) return { pts: 0, l1: 'It escaped!', l2: 'You thought it would hit the ' + name(mark[0]), d: 'Escaped' };
      let d = Math.abs(perimPos(mark) - perimPos(r.end)); d = Math.min(d, PERIM - d);
      return { pts: 0, l1: d <= 10 ? 'Spot on!' : d <= 40 ? 'Very close' : d <= 100 ? 'Close' : 'Way off', l2: 'It escaped · you were ' + Math.round(d / 2) + ' cm away along the edge', d: 'Escaped, ' + Math.round(d / 2) + ' cm away' };
    }
    if (r.type === 'magnet') { const m = r.mags[r.win]; return { pts: 0, l1: mark === r.win ? 'Right magnet!' : 'The ×' + m.s + ' magnet won', l2: 'Strength ×' + m.s + ' · distance matters a lot', d: '×' + m.s + ' magnet won' }; }
    if (r.type === 'pour') return { pts: 0, l1: mark === r.first ? 'Right glass!' : 'Glass ' + GL(r.first) + ' filled first', l2: 'Glass ' + GL(r.first) + ' · you picked ' + GL(mark), d: 'Glass ' + GL(r.first) + ' first' };
    if (r.type === 'flip') { const ok = mark === r.answer;
      return { pts: 0, l1: ok ? 'Right cup!' : 'Marble #' + r.n + ' went into cup ' + GL(r.answer), l2: 'Cup ' + GL(r.answer) + ' · you picked ' + GL(mark) + ' · every flipper switches after each marble', d: 'Cup ' + GL(r.answer) + ', you said ' + GL(mark) }; }
    if (r.type === 'jump') { const off = Math.abs(mark - r.answer), nm = (i) => i >= 6 ? 'the green ramp' : 'bus ' + (i + 1);
      return { pts: 0, l1: off === 0 ? (r.answer >= 6 ? 'Cleared them all. Spot on!' : 'Perfect landing!') : off === 1 ? 'One bus off' : 'Way off',
        l2: r.kmh + ' km/h landed on ' + nm(r.answer) + ' · you said ' + nm(mark) + (r.lipY === JP.roof ? ' · ×' + (r.kmh / r.test).toFixed(2) + ' speed = ×' + ((r.kmh / r.test) ** 2).toFixed(2) + ' distance' : ' · the high ramp adds extra fall'), d: 'Landed on ' + nm(r.answer) + ', you said ' + nm(mark) }; }
    if (r.type === 'pulley') { const txt = r.answer === 0 ? 'balanced' : (r.answer < 0 ? 'left' : 'right') + ' goes down';
      return { pts: 0, l1: mark === r.answer ? 'Correct: ' + txt : 'Not quite: ' + txt, l2: 'Left ' + r.left.m + ' kg ÷ ' + r.left.a + ' = ' + (r.left.m / r.left.a).toFixed(1) + ' · right ' + r.right.m + ' kg ÷ ' + r.right.a + ' = ' + (r.right.m / r.right.a).toFixed(1), d: txt[0].toUpperCase() + txt.slice(1) }; }
    if (r.type === 'swing') { const err = Math.abs(mark - r.impactX) / 4;
      return { pts: 0, l1: err <= 2 ? 'Spot on!' : err <= 7 ? 'Very close' : err <= 18 ? 'Close' : 'Way off', l2: 'Landed at ' + (r.impactX / 4).toFixed(0) + ' · your mark ' + (mark / 4).toFixed(0) + ' · off by ' + err.toFixed(0), d: 'Landed at ' + (r.impactX / 4).toFixed(0) + ', you said ' + (mark / 4).toFixed(0) }; }
    if (r.type === 'spring' && r.target) {
      const land = (r.sim || (r.sim = springPath(r, mark))).land, off = Math.abs(land - r.tx) / 2, side = land < r.tx ? 'short' : 'past';
      return { pts: 0, l1: off <= 4 ? 'Bullseye!' : off <= 10 ? 'Very close' : off <= 25 ? 'Close' : land < r.tx ? 'Too soft: fell short' : 'Too hard: flew past',
        l2: (off <= 4 ? 'In the bullseye' : Math.round(off) + ' cm ' + side) + ' · perfect pull ' + (r.answer / 2).toFixed(1) + ' cm · you ' + (mark / 2).toFixed(1) + ' cm',
        d: off <= 4 ? 'Bullseye' : Math.round(off) + ' cm ' + side };
    }
    if (r.type === 'spring') { const ok = mark >= r.lo && mark <= r.hi, off = Math.abs(mark - r.answer) / 2;
      return { pts: 0, l1: ok ? (off <= 1 ? 'Swish! Perfect pull' : 'In the bucket!') : mark < r.lo ? 'Too soft: fell short' : 'Too hard: flew over', l2: 'Perfect pull ' + (r.answer / 2).toFixed(1) + ' cm · you ' + (mark / 2).toFixed(1) + ' cm', d: 'Perfect ' + (r.answer / 2).toFixed(1) + ' cm, you ' + (mark / 2).toFixed(1) }; }
    if (r.type === 'bridge') {
      const ok = mark >= r.lo && mark <= r.hi, off = Math.abs(mark - r.answer) / 2;
      return { pts: 0, l1: ok ? (off <= 2 ? 'Perfect plank!' : 'Made it across') : mark < r.lo ? 'Too short: into the void' : 'Too long: it rolled off the end',
        l2: 'Safe from ' + cm(r.lo) + ' to ' + cm(r.hi) + ' cm · perfect ' + cm(r.answer) + ' · you ' + cm(mark), d: 'Perfect ' + cm(r.answer) + ' cm, you said ' + cm(mark) };
    }
    if (r.type === 'domino') {
      const off = Math.abs(mark - r.answer), all = r.answer === r.dominoes.length - 1;
      return { pts: 0, l1: off === 0 ? (all ? 'They all fall. Well spotted!' : 'Exactly right') : off === 1 ? 'So close: one off' : 'Not quite',
        l2: (all ? 'All ' + r.dominoes.length + ' fell' : 'Last to fall: #' + (r.answer + 1)) + ' · you: #' + (mark + 1), d: all ? 'All fell' : 'Stopped at #' + (r.answer + 1) };
    }
    if (r.type === 'float') {
      const right = r.items.filter((_, i) => mark.includes(i) === r.answer.includes(i)).length;
      const fl = r.answer.map(i => FLOAT_NAME[r.items[i]]).join(', ');
      return { pts: 0, l1: right === r.items.length ? 'All correct!' : right + ' of ' + r.items.length + ' right', l2: 'Floats: ' + fl, d: right + '/' + r.items.length + ' right' };
    }
    if (r.type === 'clock') { const err = Math.abs(mark - r.answer);
      return { pts: 0, l1: err <= 0.12 ? 'Split-second perfect!' : err <= 0.4 ? 'Very close' : err <= 1 ? 'Close' : mark < r.answer ? 'Slower than you thought' : 'Faster than you thought',
        l2: 'It took ' + r.answer.toFixed(2) + ' s · you said ' + mark.toFixed(1) + ' s', d: 'Took ' + r.answer.toFixed(2) + ' s, you said ' + mark.toFixed(1) }; }
    if (r.type === 'cut') { const tot = r.grams || 100, gl = Math.round(tot * cutShareAt(r, mark)), gr = tot - gl, d = Math.abs(gl - gr) / tot;
      const tol = r.v >= 2 ? 0.025 : 0.04;
      return { pts: 0, l1: d <= tol ? 'Perfectly even!' : d <= 0.08 ? 'Very close' : d <= 0.2 ? 'Close' : gl > gr ? 'The left piece is heavier' : 'The right piece is heavier',
        l2: 'Left ' + gl + ' g · right ' + gr + ' g', d: gl + ' g / ' + gr + ' g' }; }
    if (r.type === 'bounce') { const err = Math.abs(mark - r.answer) / 2;
      return { pts: 0, l1: err <= 3 ? 'Spot on!' : err <= 8 ? 'Very close' : err <= 20 ? 'Close' : mark > r.answer ? 'Lower than you thought' : 'Higher than you thought',
        l2: NTH(r.n) + ' bounce: ' + cm(r.answer) + ' cm · you ' + cm(mark) + ' cm', d: NTH(r.n) + ' bounce ' + cm(r.answer) + ' cm, you ' + cm(mark) }; }
    if (r.type === 'gears') {
      const wl = r.w[r.parts.length - 1], dir = wl > 0 ? 'clockwise' : 'counter-clockwise', sp = Math.abs(wl);
      const pd = mark < 2 ? 1 : -1, pf = mark % 2 === 0, okd = pd === Math.sign(wl), oks = pf === sp > 1;
      return { pts: 0, l1: okd && oks ? 'Spot on' : okd ? 'Right direction, wrong speed' : oks ? 'Right speed, wrong direction' : 'It went the other way',
        l2: 'It turns ' + dir + ' at ' + sp.toFixed(2) + '× the speed of the first gear', d: dir[0].toUpperCase() + dir.slice(1) + ', ' + sp.toFixed(2) + '×' };
    }
  }
  // Lo que hizo la gente en esta misma ronda (lo calcula el servidor; la demo no lo tiene).
  function renderCrowd(c) {
    const el = $('rCrowd');
    if (!c || c.n == null) { el.hidden = true; return; }
    el.hidden = false; el.innerHTML = '';
    if (c.n < 3) { el.hidden = true; return; }
    const rows = [['You beat', c.beat, 'you'], ['Nailed it', c.nailed, 'ok']];
    if (c.same != null) rows.push(['Same pick', c.same, 'same']);
    for (const [txt, v, cls] of rows) {
      const d = document.createElement('div'); d.className = 'crow ' + cls;
      d.innerHTML = '<span></span><span class="cbar"><i></i></span><b></b>';
      d.children[0].textContent = txt; d.querySelector('i').style.setProperty('--w', v + '%'); d.children[2].textContent = v + '%';
      el.appendChild(d);
    }
    const f = document.createElement('small'); f.textContent = c.n + ' other players so far'; el.appendChild(f);
  }
  // Reto de un amigo: lo que sacó en esta misma ronda y cómo va el marcador.
  function renderVsRound(v, pts) {
    const el = $('rVs'); if (!el) return;
    if (!v) { el.hidden = true; return; }
    el.hidden = false; el.className = 'rvs ' + (pts > v.pts ? 'win' : pts < v.pts ? 'lose' : 'tie');
    el.innerHTML = '<span class="rvs-who"></span><b class="rvs-pts"></b><span class="rvs-verdict"></span><span class="rvs-tally"></span>';
    el.children[0].textContent = v.name; el.children[1].textContent = v.pts;
    el.children[2].textContent = pts > v.pts ? 'You take this round' : pts < v.pts ? v.name + ' takes it' : 'Tie';
    el.children[3].textContent = 'You ' + v.tally[0] + ' – ' + v.tally[1] + ' ' + v.name;
    if (JU() && !reduce) el.animate([{ transform: 'translateY(8px) scale(.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: 380, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' });
  }
  function finishRound() {
    const r = round(); phase = 'result';
    const s = scoreRound(r) || scoreNew(r); s.pts = serverPts;              // los puntos que valen son los del servidor
    scores.push(s.pts); details.push(s.d);
    try { sessionStorage.setItem(DKEY(attempt.id), JSON.stringify(details)); } catch (e) {}
    $('rPts').textContent = '+' + s.pts; $('rPts').className = 'pts ' + band(s.pts);
    $('rL1').textContent = s.l1; $('rL2').textContent = s.l2;
    $('result').hidden = false; $('prompt').hidden = true; $('chips').hidden = true;
    $('go').disabled = false; $('go').textContent = roundIdx < lastN() ? 'Next round' : 'See result';
    renderPips(); try { draw(); } catch (e) { console.error('Gravle draw:', e); }
    try { renderCrowd(lastCrowd, s.pts); } catch (e) { console.error('Gravle crowd:', e); }
    try { renderVsRound(lastVs, s.pts); } catch (e) { console.error('Gravle vs:', e); }
    window.GusWeb?.on('result', s.pts);
    try { resultFx(s); } catch (e) { console.error('Gravle juice:', e); }
    $('go').focus({ preventScroll: true });
    // En pantallas bajas el resultado y el botón pueden quedar fuera: se baja hasta ellos.
    const rb = $('result').getBoundingClientRect(), fl = $('goFloat') ? 96 : 8;
    if (rb.bottom > innerHeight - fl || rb.top < 0) scrollTo({ top: Math.max(0, scrollY + rb.bottom - innerHeight + fl), behavior: reduce ? 'auto' : 'smooth' });
    syncGo();
  }
  function next() {
    if (roundIdx < lastN()) {
      phase = 'wipe'; syncGo();
      const n = roundIdx + 2, go = () => { roundIdx++; startRound(); };
      if (JU()) JU().wipe(stageEl(), 'Round ' + n + ' / ' + day.rounds.length, TYPE_NAME[day.rounds[roundIdx + 1].type] || '', go); else go();
      return;
    }
    $('play').hidden = true; phase = 'done'; syncGo();
    hooks.done({ attempt, day, scores, details, total: scores.reduce((a, b) => a + b, 0), types: day.rounds.map(r => r.type), coins: lastCoins, rank: lastRank, shots: shots.slice() });
  }

  /* ---------- dibujo: utilidades ---------- */
  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3), w = cv.clientWidth;
    if (!w || stageOn) return;
    cv.width = Math.round(w * dpr); cv.height = Math.round(w * 1.5 * dpr);
    draw();
  }
  new ResizeObserver(fit).observe(cv);
  function draw() {
    if (!day || !cv.width || (!stageOn && $('play').hidden) || !phase) return;
    const s = cv.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (cam.z > 1.001) { const [cx, cy, z] = camAt(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-cx, -cy); }
    paper();
    const r = round(); if (!r) return;
    if (phase === 'playing' && !anim) return;
    ({ drop: drawDrop, race: drawRace, balance: drawBalance, pool: drawPool, tower: drawTower, loop: drawLoop, laser: drawLaser, domino: drawDomino, float: drawFloat, gears: drawGears, bridge: drawBridge, orbit: drawOrbit, magnet: drawMagnet, pour: drawPour, pulley: drawPulley, flip: drawFlip, jump: drawJump, swing: drawSwing, spring: drawSpring, clock: drawClock, bounce: drawBounce, cut: drawCut })[r.type](r);
    wdraw();
    // viñeta de cámara lenta, fija a la pantalla
    if (slowActive) {
      ctx.setTransform(s, 0, 0, s, 0, 0);
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.78);
      g.addColorStop(0, 'rgba(10,18,30,0)'); g.addColorStop(1, 'rgba(10,18,30,.32)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }
  function paper() {
    ctx.fillStyle = C.plate; ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 1 / (cv.width / W);
    for (let x = 0; x <= W; x += 10) { ctx.strokeStyle = x % 50 === 0 ? C['grid-major'] : C.grid; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 10) { ctx.strokeStyle = y % 50 === 0 ? C['grid-major'] : C.grid; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }
  /* ---------- skins de la canica (las compra el jugador en la tienda) ---------- */
  let skin = { kind: 'solid', base: 'var:coral' };
  const col = (v) => (v || '').startsWith('var:') ? C[v.slice(4)] : v;
  function drawSkin(g, x, y, rad, look, ang, def) {
    const base = col(look.base), alt = col(look.alt);
    g.save(); g.translate(x, y); applyDef(g, def, rad);
    g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.closePath();
    if (look.kind === 'metal') {
      const gr = g.createRadialGradient(-rad * 0.35, -rad * 0.4, rad * 0.1, 0, 0, rad);
      gr.addColorStop(0, alt); gr.addColorStop(0.55, base); gr.addColorStop(1, look.dark);
      g.fillStyle = gr;
    } else if (look.kind === 'galaxy') {
      const gr = g.createRadialGradient(rad * 0.2, rad * 0.1, 0, 0, 0, rad);
      gr.addColorStop(0, alt); gr.addColorStop(1, base); g.fillStyle = gr;
    } else if (look.kind === 'ice') {
      const gr = g.createLinearGradient(-rad, -rad, rad, rad);
      gr.addColorStop(0, alt); gr.addColorStop(0.5, base); gr.addColorStop(1, look.dark); g.fillStyle = gr;
    } else if (look.kind === 'lava') {
      const gr = g.createRadialGradient(-rad * 0.2, -rad * 0.2, 0, 0, 0, rad);
      gr.addColorStop(0, alt); gr.addColorStop(0.45, '#c2410c'); gr.addColorStop(1, base); g.fillStyle = gr;
    } else if (look.kind === 'prism') {
      if (g.createConicGradient) { const gr = g.createConicGradient((ang || 0) * 0.5, 0, 0); ['#ff8a8a', '#ffd36e', '#9ef2a6', '#7fd8ff', '#c9a2ff', '#ff8a8a'].forEach((c, i) => gr.addColorStop(i / 5, c)); g.fillStyle = gr; }
      else { const gr = g.createLinearGradient(-rad, 0, rad, 0); ['#ff8a8a', '#ffd36e', '#9ef2a6', '#7fd8ff', '#c9a2ff'].forEach((c, i) => gr.addColorStop(i / 4, c)); g.fillStyle = gr; }
    } else if (look.kind === 'ember') {
      const gr = g.createRadialGradient(rad * 0.15, rad * 0.25, 0, 0, 0, rad);
      gr.addColorStop(0, '#5a2a14'); gr.addColorStop(1, base); g.fillStyle = gr;
    } else if (look.kind === 'aurora') {
      const gr = g.createRadialGradient(-rad * 0.2, -rad * 0.3, 0, 0, 0, rad);
      gr.addColorStop(0, '#1d3a66'); gr.addColorStop(1, base); g.fillStyle = gr;
    } else if (look.kind === 'nova') {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.28, base); gr.addColorStop(0.55, '#ffb347'); gr.addColorStop(0.8, alt); gr.addColorStop(1, '#5b1f8a'); g.fillStyle = gr;
    } else g.fillStyle = base;
    // Canicas de racha: un aura que late alrededor.
    const T = performance.now() / 1000, aura = { ember: alt, aurora: alt, nova: '#ffd36e' }[look.kind];
    if (aura) { g.shadowColor = aura; g.shadowBlur = rad * (look.kind === 'nova' ? 1.1 : 0.7) * (0.75 + 0.25 * Math.sin(T * 4)); }
    g.fill(); g.shadowBlur = 0;
    g.save(); g.clip(); g.rotate(ang || 0);
    if (look.kind === 'solid') {
      g.strokeStyle = C.plate; g.globalAlpha = 0.7; g.lineWidth = rad * 0.22; g.lineCap = 'round';
      g.beginPath(); g.arc(0, 0, rad * 0.58, -0.5, 1.1); g.stroke();
      g.beginPath(); g.arc(0, 0, rad * 0.58, Math.PI - 0.5, Math.PI + 1.1); g.stroke();
    } else if (look.kind === 'swirl') {
      g.strokeStyle = alt; g.lineWidth = rad * 0.32; g.lineCap = 'round';
      g.beginPath(); g.arc(-rad * 0.35, 0, rad * 0.45, -Math.PI, 0); g.arc(rad * 0.35, 0, rad * 0.45, Math.PI, 0, true); g.stroke();
    } else if (look.kind === 'stripe') {
      g.fillStyle = alt; g.fillRect(-rad, -rad * 0.3, rad * 2, rad * 0.6);
    } else if (look.kind === 'eight') {
      g.fillStyle = alt; g.beginPath(); g.arc(rad * 0.15, -rad * 0.1, rad * 0.48, 0, Math.PI * 2); g.fill();
      g.fillStyle = base; g.font = '800 ' + (rad * 0.62) + 'px "Bricolage Grotesque", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('8', rad * 0.15, -rad * 0.06);
    } else if (look.kind === 'melon') {
      g.strokeStyle = alt; g.lineWidth = rad * 0.16;
      for (const k of [-0.66, -0.22, 0.22, 0.66]) { g.beginPath(); g.ellipse(k * rad * 1.4, 0, rad * 0.25, rad * 1.1, 0, 0, Math.PI * 2); g.stroke(); }
    } else if (look.kind === 'metal') {
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = rad * 0.14; g.beginPath(); g.arc(0, 0, rad * 0.7, -0.3, 0.5); g.stroke();
    } else if (look.kind === 'galaxy') {
      g.fillStyle = '#fff';
      for (const [sx, sy, sr] of [[-0.5, -0.3, 0.08], [0.3, -0.55, 0.06], [0.55, 0.2, 0.09], [-0.2, 0.5, 0.06], [0.05, 0.05, 0.05], [-0.62, 0.25, 0.05]]) { g.beginPath(); g.arc(sx * rad, sy * rad, sr * rad, 0, Math.PI * 2); g.fill(); }
    } else if (look.kind === 'disco') {
      const t = rad / 2.6;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { g.fillStyle = (i + j) % 2 ? alt : base; g.fillRect(i * t - t / 2 + 0.4, j * t - t / 2 + 0.4, t - 0.8, t - 0.8); }
    } else if (look.kind === 'tennis') {
      g.strokeStyle = alt; g.lineWidth = rad * 0.15; g.lineCap = 'round';
      g.beginPath(); g.arc(-rad * 1.08, 0, rad * 0.78, -1.05, 1.05); g.stroke();
      g.beginPath(); g.arc(rad * 1.08, 0, rad * 0.78, Math.PI - 1.05, Math.PI + 1.05); g.stroke();
    } else if (look.kind === 'smile') {
      g.fillStyle = alt; for (const sx of [-0.32, 0.32]) { g.beginPath(); g.ellipse(sx * rad, -rad * 0.2, rad * 0.1, rad * 0.16, 0, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = alt; g.lineWidth = rad * 0.11; g.lineCap = 'round'; g.beginPath(); g.arc(0, rad * 0.02, rad * 0.48, 0.22 * Math.PI, 0.78 * Math.PI); g.stroke();
    } else if (look.kind === 'football') {
      const pent = (cx, cy, pr, rot) => { g.beginPath(); for (let k = 0; k < 5; k++) { const a = rot + k * Math.PI * 2 / 5 - Math.PI / 2; g.lineTo(cx + Math.cos(a) * pr, cy + Math.sin(a) * pr); } g.closePath(); g.fill(); };
      g.fillStyle = alt; pent(0, 0, rad * 0.36, 0);
      for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5 + Math.PI / 2; pent(Math.cos(a) * rad * 0.98, Math.sin(a) * rad * 0.98, rad * 0.3, Math.PI); }
      g.strokeStyle = alt; g.lineWidth = rad * 0.06; for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5 - Math.PI / 2; g.beginPath(); g.moveTo(Math.cos(a) * rad * 0.36, Math.sin(a) * rad * 0.36); g.lineTo(Math.cos(a) * rad * 0.7, Math.sin(a) * rad * 0.7); g.stroke(); }
    } else if (look.kind === 'basket') {
      g.strokeStyle = alt; g.lineWidth = rad * 0.08;
      g.beginPath(); g.moveTo(0, -rad); g.lineTo(0, rad); g.moveTo(-rad, 0); g.lineTo(rad, 0); g.stroke();
      g.beginPath(); g.arc(-rad * 1.15, 0, rad * 0.82, -1.2, 1.2); g.stroke();
      g.beginPath(); g.arc(rad * 1.15, 0, rad * 0.82, Math.PI - 1.2, Math.PI + 1.2); g.stroke();
    } else if (look.kind === 'ice') {
      g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = rad * 0.07;
      g.beginPath(); g.moveTo(-rad * 0.6, -rad * 0.2); g.lineTo(-rad * 0.1, -rad * 0.55); g.lineTo(rad * 0.45, -rad * 0.3); g.lineTo(rad * 0.2, rad * 0.35); g.lineTo(-rad * 0.35, rad * 0.4); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(-rad * 0.1, -rad * 0.55); g.lineTo(rad * 0.2, rad * 0.35); g.stroke();
    } else if (look.kind === 'planet') {
      [[-0.62, 0.14], [-0.22, 0.12], [0.18, 0.16], [0.6, 0.12]].forEach(([y0, hh], k) => { g.fillStyle = k % 2 ? 'rgba(255,240,215,.7)' : alt; g.fillRect(-rad, y0 * rad, rad * 2, hh * rad); });
      g.fillStyle = '#c0442a'; g.beginPath(); g.ellipse(rad * 0.28, rad * 0.4, rad * 0.22, rad * 0.11, 0, 0, Math.PI * 2); g.fill();
    } else if (look.kind === 'lava') {
      g.strokeStyle = alt; g.lineWidth = rad * 0.08; g.lineJoin = 'round'; g.shadowColor = alt; g.shadowBlur = rad * 0.5;
      for (const pl of [[[-0.9, -0.2], [-0.4, -0.05], [-0.1, -0.45], [0.3, -0.35]], [[-0.3, 0.9], [-0.1, 0.35], [0.4, 0.2], [0.85, 0.45]], [[-0.1, 0.35], [-0.55, 0.3]]]) {
        g.beginPath(); pl.forEach(([x, y], i) => i ? g.lineTo(x * rad, y * rad) : g.moveTo(x * rad, y * rad)); g.stroke(); }
      g.shadowBlur = 0;
    } else if (look.kind === 'neon') {
      g.shadowColor = alt; g.shadowBlur = rad * 0.7; g.strokeStyle = alt; g.lineWidth = rad * 0.16; g.beginPath(); g.arc(0, 0, rad * 0.68, 0, Math.PI * 2); g.stroke();
      g.shadowColor = look.dark; g.strokeStyle = look.dark; g.lineWidth = rad * 0.1; g.beginPath(); g.arc(0, 0, rad * 0.36, 0.3, Math.PI * 1.6); g.stroke(); g.shadowBlur = 0;
    } else if (look.kind === 'ember') {
      // brasas que se encienden y se apagan
      g.shadowColor = alt;
      [[-0.45, -0.3, 0.16, 0], [0.3, -0.5, 0.11, 1.3], [0.5, 0.25, 0.15, 2.1], [-0.15, 0.45, 0.13, 3.2], [0.05, -0.02, 0.1, 4.4], [-0.6, 0.2, 0.09, 5.1]].forEach(([ex, ey, er, ph]) => {
        const k = 0.55 + 0.45 * Math.sin(T * 3 + ph); g.globalAlpha = 0.5 + 0.5 * k; g.shadowBlur = rad * 0.5 * k;
        g.fillStyle = k > 0.7 ? '#ffd36e' : alt; g.beginPath(); g.arc(ex * rad, ey * rad, er * rad * (0.8 + 0.3 * k), 0, Math.PI * 2); g.fill();
      });
      g.globalAlpha = 1; g.shadowBlur = 0;
    } else if (look.kind === 'aurora') {
      // cortinas de luz que ondulan
      g.globalCompositeOperation = 'lighter';
      [[alt, -0.25, 0], ['#4cc9ff', 0.1, 1.7], ['#b47cff', 0.42, 3.1]].forEach(([c, oy, ph]) => {
        g.strokeStyle = c; g.globalAlpha = 0.55; g.lineWidth = rad * 0.26; g.lineCap = 'round'; g.beginPath();
        for (let k = 0; k <= 16; k++) { const u = -1 + k / 8, yy = (oy + 0.16 * Math.sin(u * 3 + T * 1.6 + ph)) * rad; k ? g.lineTo(u * rad, yy) : g.moveTo(u * rad, yy); }
        g.stroke();
      });
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.9; g.fillStyle = '#fff';
      for (const [sx, sy] of [[-0.55, -0.6], [0.4, -0.65], [0.65, 0.55], [-0.4, 0.7]]) { g.beginPath(); g.arc(sx * rad, sy * rad, rad * 0.045, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
    } else if (look.kind === 'nova') {
      // destello de cuatro puntas que gira y late
      g.rotate(T * 0.8); const k = 0.85 + 0.15 * Math.sin(T * 5);
      g.fillStyle = 'rgba(255,255,255,.95)';
      for (const rot of [0, Math.PI / 2]) { g.save(); g.rotate(rot); g.beginPath(); g.moveTo(0, -rad * 0.95 * k); g.lineTo(rad * 0.1, 0); g.lineTo(0, rad * 0.95 * k); g.lineTo(-rad * 0.1, 0); g.closePath(); g.fill(); g.restore(); }
      g.globalAlpha = 0.6; g.rotate(Math.PI / 4);
      for (const rot of [0, Math.PI / 2]) { g.save(); g.rotate(rot); g.beginPath(); g.moveTo(0, -rad * 0.55 * k); g.lineTo(rad * 0.06, 0); g.lineTo(0, rad * 0.55 * k); g.lineTo(-rad * 0.06, 0); g.closePath(); g.fill(); g.restore(); }
      g.globalAlpha = 1;
    } else if (look.kind === 'prism') {
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = rad * 0.06;
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); g.stroke(); }
      g.beginPath(); g.arc(0, 0, rad * 0.45, 0, Math.PI * 2); g.stroke();
    }
    g.restore();
    g.globalAlpha = 0.45; g.fillStyle = '#fff'; g.beginPath(); g.arc(-rad * 0.35, -rad * 0.35, rad * 0.3, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1; g.strokeStyle = C.ink; g.lineWidth = Math.max(1.2, rad * 0.11); g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.stroke();
    g.restore();
  }
  function marble(x, y, rad, col, ang) {
    ctx.save();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang || 0);
    ctx.strokeStyle = C.plate; ctx.globalAlpha = 0.7; ctx.lineWidth = rad * 0.22; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, rad * 0.58, -0.5, 1.1); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, rad * 0.58, Math.PI - 0.5, Math.PI + 1.1); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 0.45; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - rad * 0.35, y - rad * 0.35, rad * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  const mono = (size, weight) => (weight || 600) + ' ' + size + 'px "IBM Plex Mono", ui-monospace, monospace';
  function label(x, y, text, col) {
    ctx.font = mono(11); const w = ctx.measureText(text).width + 12;
    const lx = Math.max(4, Math.min(W - 4 - w, x - w / 2));
    ctx.fillStyle = col; roundRect(lx, y - 12, w, 17, 4); ctx.fill();
    ctx.fillStyle = C.plate; ctx.textAlign = 'left'; ctx.fillText(text, lx + 6, y + 0.5);
  }
  function roundRect(x, y, w, h, rr) { ctx.beginPath(); ctx.moveTo(x + rr, y); ctx.arcTo(x + w, y, x + w, y + h, rr); ctx.arcTo(x + w, y + h, x, y + h, rr); ctx.arcTo(x, y + h, x, y, rr); ctx.arcTo(x, y, x + w, y, rr); ctx.closePath(); }
  function arrow(x0, y0, x1, y1, col, wdt) {
    const a = Math.atan2(y1 - y0, x1 - x0);
    ctx.strokeStyle = col; ctx.lineWidth = wdt || 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - Math.cos(a) * 6, y1 - Math.sin(a) * 6); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - Math.cos(a - 0.45) * 12, y1 - Math.sin(a - 0.45) * 12); ctx.lineTo(x1 - Math.cos(a + 0.45) * 12, y1 - Math.sin(a + 0.45) * 12); ctx.closePath(); ctx.fill();
  }

  /* ---------- ¿Dónde cae? ---------- */
  function drawDrop(r) {
    ctx.fillStyle = C.paper; ctx.fillRect(0, FLOOR, W, H - FLOOR);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, FLOOR); ctx.lineTo(W, FLOOR); ctx.stroke();
    ctx.lineWidth = 1; ctx.fillStyle = C['ink-2']; ctx.font = mono(10); ctx.textAlign = 'center';
    for (let u = 0; u <= 100; u += 2.5) {
      const x = u * 4, big = u % 10 === 0, mid = u % 5 === 0;
      ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.moveTo(x, FLOOR); ctx.lineTo(x, FLOOR + (big ? 12 : mid ? 8 : 4)); ctx.stroke();
      if (big && u > 0 && u < 100) ctx.fillText(String(u), x, FLOOR + 25);
    }
    ctx.lineCap = 'round';
    r.planks.forEach((p, i) => {
      const t = since('pk' + i);
      if (t < 0.7) {                                    // la tabla vibra al recibir el golpe
        const L = Math.hypot(p.x2 - p.x1, p.y2 - p.y1) || 1, nx = -(p.y2 - p.y1) / L, ny = (p.x2 - p.x1) / L;
        const amp = (p.kind === 'muelle' ? 6 : p.kind === 'esponja' ? 2 : 3) * Math.exp(-7 * t) * Math.sin(45 * t);
        ctx.save(); ctx.translate(nx * amp, ny * amp); plank(p); ctx.restore();
      } else plank(p);
    });
    r.pegs.forEach((c, i) => {
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.plate; ctx.beginPath(); ctx.arc(c.x, c.y, 2.2, 0, Math.PI * 2); ctx.fill();
      const t = since('pg' + i);
      if (t < 0.5) { ctx.save(); ctx.globalAlpha = 1 - t / 0.5; ctx.strokeStyle = C.mostaza; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(c.x, c.y, c.r + 3 + 16 * t, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
    });
    { const x = r.startX, y1 = r.startY - 4;
      ctx.fillStyle = C.paper; ctx.fillRect(x - 15, 16, 30, y1 - 16);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 15, y1); ctx.lineTo(x - 15, 16); ctx.lineTo(x + 15, 16); ctx.lineTo(x + 15, y1); ctx.stroke(); }
    if (Math.abs(r.startVx) > 8 && phase === 'aim') {
      const dir = Math.sign(r.startVx), len = 10 + Math.abs(r.startVx) * 0.4, y = r.startY, x0 = r.startX + dir * (R + 5);
      arrow(x0, y, x0 + dir * (len + 6), y, C.coral, 2);
    }
    if (mark != null) {
      ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = C.azul; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(mark, 70); ctx.lineTo(mark, FLOOR); ctx.stroke(); ctx.restore();
      ctx.fillStyle = C.azul; ctx.beginPath(); ctx.moveTo(mark, FLOOR - 1); ctx.lineTo(mark - 7, FLOOR - 13); ctx.lineTo(mark + 7, FLOOR - 13); ctx.closePath(); ctx.fill();
      label(mark, FLOOR - 22, 'you ' + (mark / 4).toFixed(0), C.azul);
    }
    let fi = anim ? Math.min(r.frames.length - 1, Math.floor(anim.t * 60)) : 0;
    if (phase === 'result') fi = r.frames.length - 1;
    trail(r.frames, fi, C.coral);
    if (phase === 'result') {
      const x = r.impactX;
      ctx.strokeStyle = C.coral; ctx.lineWidth = 2;
      for (const rr of [16, 26]) { ctx.globalAlpha = rr === 16 ? 0.6 : 0.3; ctx.beginPath(); ctx.ellipse(x, FLOOR, rr, rr * 0.3, 0, Math.PI, 0); ctx.stroke(); }
      ctx.globalAlpha = 1;
      label(x, FLOOR + 40, 'landed ' + (x / 4).toFixed(0), C.coral);
    }
    rubberBall(r, 'd', r.frames.length, (k) => r.frames[k], fi, R, r.frames[fi][2], (x, y) => dropHit(r, x, y));
  }
  // Qué ha golpeado la canica: la tabla o el clavo más cercano al punto de contacto.
  function dropHit(r, x, y) {
    let bi = -1, bd = R + 9;
    r.planks.forEach((p, i) => {
      const dx = p.x2 - p.x1, dy = p.y2 - p.y1, L2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - p.x1) * dx + (y - p.y1) * dy) / L2));
      const d = Math.hypot(x - (p.x1 + dx * u), y - (p.y1 + dy * u)); if (d < bd) { bd = d; bi = i; }
    });
    if (bi >= 0) { hit('pk' + bi, 0.7); if (r.planks[bi].kind === 'muelle') JU()?.sfx.boing(); return; }
    r.pegs.forEach((c, i) => { if (Math.hypot(x - c.x, y - c.y) < c.r + 8) { hit('pg' + i, 0.5); JU()?.sfx.ping(i % 5); } });
  }
  function plank(p) {
    const dx = p.x2 - p.x1, dy = p.y2 - p.y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    ctx.lineCap = 'round';
    if (p.kind === 'muelle') {
      ctx.strokeStyle = C.violeta; ctx.globalAlpha = 0.25; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.strokeStyle = C.violeta; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.beginPath();
      const steps = Math.max(6, Math.round(L / 9));
      for (let i = 0; i <= steps; i++) { const t = i / steps, o = i === 0 || i === steps ? 0 : (i % 2 ? 4 : -4); const x = p.x1 + dx * t + nx * o, y = p.y1 + dy * t + ny * o; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
      ctx.fillStyle = C.violeta; for (const [x, y] of [[p.x1, p.y1], [p.x2, p.y2]]) { ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); }
    } else if (p.kind === 'esponja') {
      ctx.strokeStyle = C.mostaza; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
      ctx.fillStyle = C.plate; ctx.globalAlpha = 0.75;
      for (let d = 8; d < L - 4; d += 9) { const o = (Math.round(d / 9) % 2 ? 1.8 : -1.8); ctx.beginPath(); ctx.arc(p.x1 + ux * d + nx * o, p.y1 + uy * d + ny * o, 1.4, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
    }
  }
  // Estelas (se compran en la tienda): la de siempre, lápiz, morse, cometa, destellos, fuego y arcoíris.
  let trailLook = { style: 'line' };
  // La estela se apaga sola; debajo queda el recorrido entero, para ver dónde se torció la predicción.
  function trail(frames, fi, col) { pathLine(frames, fi); trailOn(ctx, frames, fi, col, trailLook); }
  function pathLine(frames, fi) {
    if (fi < 1) return;
    ctx.save(); ctx.strokeStyle = C.coral; ctx.globalAlpha = 0.6; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([1, 6]);
    ctx.beginPath(); for (let k = 0; k <= fi; k++) k ? ctx.lineTo(frames[k][0], frames[k][1]) : ctx.moveTo(frames[k][0], frames[k][1]);
    ctx.stroke(); ctx.restore();
  }
  function trailOn(g, frames, fi, col, look) {
    if (fi < 1) return;
    const st = (look && look.style) || 'line', t0 = performance.now() / 1000;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    for (let k = Math.max(1, fi - 40); k <= fi; k++) {
      const a = (k - (fi - 40)) / 40, [x0, y0] = frames[k - 1], [x1, y1] = frames[k];
      if (x0 === x1 && y0 === y1) continue;
      const seg = (w) => { g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      if (st === 'line') { g.globalAlpha = a * 0.35; g.strokeStyle = col; seg(3); }
      else if (st === 'pencil') {
        g.strokeStyle = C.ink; g.globalAlpha = a * 0.55; const j = ((k * 7) % 5 - 2) * 0.6, i = ((k * 11) % 5 - 2) * 0.6;
        g.lineWidth = 1.1; g.beginPath(); g.moveTo(x0 + j, y0 - i); g.lineTo(x1 + i, y1 - j); g.stroke();
        g.globalAlpha = a * 0.3; g.beginPath(); g.moveTo(x0 - i, y0 + j); g.lineTo(x1 - j, y1 + i); g.stroke();
      } else if (st === 'dots') { if (k % 3) continue; g.globalAlpha = 0.25 + a * 0.6; g.fillStyle = k % 9 ? C.ink : col; g.beginPath(); g.arc(x1, y1, k % 9 ? 1.8 : 3, 0, Math.PI * 2); g.fill(); }
      else if (st === 'comet') { g.globalAlpha = a * 0.3; g.strokeStyle = C.azul; seg(2 + a * 9); g.globalAlpha = a * 0.8; g.strokeStyle = C.plate; seg(1 + a * 2.5); }
      else if (st === 'sparkle') {
        g.globalAlpha = a * 0.2; g.strokeStyle = C.mostaza; seg(2);
        if (k % 3 === 0) { const tw = 0.6 + 0.4 * Math.sin(t0 * 14 + k), sz = (1.5 + a * 4) * tw; g.globalAlpha = 0.3 + a * 0.7; g.fillStyle = k % 6 ? C.mostaza : C.plate;
          g.beginPath(); g.moveTo(x1, y1 - sz); g.lineTo(x1 + sz * 0.3, y1 - sz * 0.3); g.lineTo(x1 + sz, y1); g.lineTo(x1 + sz * 0.3, y1 + sz * 0.3); g.lineTo(x1, y1 + sz); g.lineTo(x1 - sz * 0.3, y1 + sz * 0.3); g.lineTo(x1 - sz, y1); g.lineTo(x1 - sz * 0.3, y1 - sz * 0.3); g.closePath(); g.fill(); }
      } else if (st === 'fire') {
        const L = Math.hypot(x1 - x0, y1 - y0) || 1, fl = Math.sin(t0 * 26 + k * 1.7) * a * 2.2, nx = -(y1 - y0) / L * fl, ny = (x1 - x0) / L * fl;
        g.globalAlpha = a * 0.55; g.strokeStyle = a > 0.75 ? '#ffd23f' : a > 0.4 ? '#ff8a1f' : '#e2412f';
        g.lineWidth = 2 + a * 8; g.beginPath(); g.moveTo(x0 + nx, y0 + ny); g.lineTo(x1 + nx, y1 + ny); g.stroke();
      } else if (st === 'rainbow') { g.globalAlpha = 0.25 + a * 0.6; g.strokeStyle = 'hsl(' + ((k * 14) % 360) + ',85%,58%)'; seg(4.5); }
    }
    g.restore();
  }
  // Vista previa animada para la tienda: canica que bota (con goma) y deja su estela.
  function preview(g, w, h, look, tl, t, small) {
    readColors();
    const rad = small ? 6 : 15, floor = small ? h - 8 : h - 22, Hj = small ? h * 0.5 : h * 0.55, P = small ? 0.7 : 0.95;
    const posAt = (tt) => { const u = (tt * (small ? 0.45 : 0.28)) % 2, x = (u < 1 ? u : 2 - u), ph = ((tt % P) + P) % P / P;
      return [w * 0.12 + w * 0.76 * x, floor - rad - Hj * 4 * ph * (1 - ph), ph]; };
    g.clearRect(0, 0, w, h);
    if (!small) {
      g.fillStyle = C.plate; g.fillRect(0, 0, w, h);
      g.strokeStyle = C.grid; g.lineWidth = 1; for (let x = 0; x <= w; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0; y <= h; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      g.strokeStyle = C.ink; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, floor); g.lineTo(w, floor); g.stroke();
    }
    const fr = []; for (let k = 40; k >= 0; k--) fr.push(posAt(t - k / 60));
    trailOn(g, fr, fr.length - 1, C.coral, tl);
    const [x, y, ph] = fr[fr.length - 1], e = Math.min(ph, 1 - ph), s = Math.max(0, 1 - e / 0.07) * 0.34;
    const def = s > 0.01 ? { ax: -Math.PI / 2, sx: 1 - s, sy: 1 + s * 0.7, push: s } : null;
    if (!small) { g.save(); g.globalAlpha = 0.15; g.fillStyle = C.ink; g.beginPath(); g.ellipse(x, floor + 1, rad * (1.1 - ph * 0), rad * 0.25, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
    drawSkin(g, x, y, rad, look, t * 4, def);
  }

  /* ---------- ¿Cuál llega antes? ---------- */
  function posAt(t, time) {
    const T = t.times; if (!T) return [...t.pts[0], 0];       // antes de jugar no hay tiempos
    if (time >= T.at(-1)) return [...t.pts.at(-1), t.pts.length - 2];
    let lo = 0, hi = T.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= time) lo = m; else hi = m; }
    const f = (time - T[lo]) / (T[hi] - T[lo] || 1);
    return [t.pts[lo][0] + (t.pts[hi][0] - t.pts[lo][0]) * f, t.pts[lo][1] + (t.pts[hi][1] - t.pts[lo][1]) * f, lo];
  }
  const OBJ_R = { canica: 8.5, rueda: 9.5, aro: 10, hielo: 9 };
  function drawObject(t, x, y, nx, ny, ang, slope) {
    const kind = t.obj || 'canica', rad = OBJ_R[kind], cx = x + nx * (rad + 1.5), cy = y + ny * (rad + 1.5), col = C[t.color];
    if (kind === 'canica') return marble(cx, cy, rad, col, ang);
    ctx.save(); ctx.translate(cx, cy);
    if (kind === 'rueda') {
      ctx.rotate(ang); ctx.fillStyle = col; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = C.plate; ctx.lineWidth = 1.6; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(k * 2.09) * rad * 0.75, Math.sin(k * 2.09) * rad * 0.75); ctx.stroke(); }
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'aro') {
      ctx.rotate(ang); ctx.strokeStyle = C.ink; ctx.lineWidth = 6.5; ctx.beginPath(); ctx.arc(0, 0, rad - 2.5, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, rad - 2.5, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = C.plate; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(rad - 4.5, 0); ctx.lineTo(rad - 0.5, 0); ctx.stroke();
    } else {
      ctx.rotate(slope); ctx.fillStyle = col; ctx.globalAlpha = 0.45; roundRect(-rad, -rad, rad * 2, rad * 2, 3); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = col; ctx.lineWidth = 2; roundRect(-rad, -rad, rad * 2, rad * 2, 3); ctx.stroke();
      ctx.strokeStyle = C.plate; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-rad + 4, -rad + 9); ctx.lineTo(-rad + 9, -rad + 4); ctx.stroke();
    }
    ctx.restore();
  }
  function drawRace(r) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.font = mono(10); ctx.fillStyle = C['ink-2'];
    if (r.format === 'objetos') {
      const fx = r.finishX + 12;
      ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, 88); ctx.lineTo(fx, 520); ctx.stroke(); ctx.restore();
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? C.ink : C.plate; ctx.fillRect(fx + 2 + j * 8, 88 + i * 8, 8, 8); }
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.strokeRect(fx + 2, 88, 16, 32);
      ctx.fillStyle = C['ink-2']; ctx.textAlign = 'right'; ctx.fillText('FINISH', fx - 4, 100);
      r.tracks.forEach(t => { ctx.fillStyle = C.ink; ctx.fillRect(t.pts[0][0] - 30, t.pts[0][1] - 2, 32, 5); });
    } else {
      const [ax, ay] = r.A, [bx, by] = r.B;
      ctx.fillStyle = C.ink; ctx.fillRect(bx + 10, by - 70, 3, 90);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? C.ink : C.plate; ctx.fillRect(bx + 13 + j * 8, by - 70 + i * 8, 8, 8); }
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.strokeRect(bx + 13, by - 70, 16, 32);
      ctx.fillStyle = C['ink-2']; ctx.textAlign = 'right'; ctx.fillText('FINISH', bx + 29, by + 34);
      ctx.fillStyle = C.ink; ctx.fillRect(ax - 30, ay - 3, 34, 6);
      ctx.textAlign = 'left'; ctx.fillText('START', ax - 30, ay - 22);
    }
    // arena
    let sandLabel = false;
    r.tracks.forEach(t => (t.sand || []).forEach(([i0, i1]) => {
      ctx.strokeStyle = C.wood; ctx.lineWidth = 15; ctx.beginPath();
      for (let j = i0; j <= i1; j++) j === i0 ? ctx.moveTo(...t.pts[j]) : ctx.lineTo(...t.pts[j]); ctx.stroke();
      ctx.fillStyle = C.ink; ctx.globalAlpha = 0.35;
      for (let j = i0; j <= i1; j += 2) { const [x, y] = t.pts[j]; ctx.fillRect(x + ((j * 7) % 9) - 4, y + ((j * 5) % 9) - 4, 1.6, 1.6); }
      ctx.globalAlpha = 1;
      if (!sandLabel) { sandLabel = true; const [x, y] = t.pts[Math.round((i0 + i1) / 2)]; label(x, y + 24, 'sand', C['ink-2']); }
    }));
    r.tracks.forEach((t, i) => {
      ctx.strokeStyle = C[t.color]; ctx.lineWidth = 5; ctx.globalAlpha = phase === 'aim' && order.length && !order.includes(i) ? 0.55 : 1;
      ctx.beginPath(); t.pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    r.tracks.forEach((t, i) => {
      const pos = order.indexOf(i), [x, y] = t.pts[Math.floor(t.pts.length * (r.format === 'objetos' ? 0.5 : 0.55))];
      ctx.fillStyle = C[t.color]; ctx.beginPath(); ctx.arc(x, y + (r.format === 'objetos' ? 18 : 0), 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = C.plate; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = mono(11, 600); ctx.textAlign = 'center';
      ctx.fillText(pos >= 0 ? String(pos + 1) : (t.obj ? OBJ_NAME[t.obj] : COLOR_NAME[t.color])[0], x, y + (r.format === 'objetos' ? 18 : 0) + 4);
    });
    const time = phase === 'result' ? Infinity : anim ? anim.t : 0;
    const arrived = [];
    r.tracks.forEach((t, i) => {
      const [x, y, k] = posAt(t, time);
      const a = t.pts[k], b = t.pts[k + 1];
      let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
      if (ny > 0) { nx = -nx; ny = -ny; }
      if (!t.cum) { t.cum = [0]; for (let j = 1; j < t.pts.length; j++) t.cum.push(t.cum[j - 1] + Math.hypot(t.pts[j][0] - t.pts[j - 1][0], t.pts[j][1] - t.pts[j - 1][1])); }
      const sd = t.cum[k] + Math.hypot(x - t.pts[k][0], y - t.pts[k][1]);
      drawObject(t, x, y, nx, ny, sd / (OBJ_R[t.obj || 'canica']), Math.atan2(b[1] - a[1], b[0] - a[0]));
      if (phase === 'playing' && t.times && time < t.times.at(-1) && (t.sand || []).some(([i0, i1]) => k >= i0 && k <= i1) && Math.random() < 0.6)
        wspawn({ kind: 'dot', x: x - (b[0] - a[0]) * 0.5, y: y - 2, vx: (Math.random() - 0.5) * 50 - (b[0] - a[0]) * 6, vy: -30 - Math.random() * 50, r: 1.6, col: C.wood, life: 0.5, g: 300 });
      if (t.times && time >= t.times.at(-1)) {
        arrived.push(i);
        if (phase === 'playing' && once('fin' + i)) {             // foto finish al cruzar la meta
          const first = arrived.length === 1, [ex, ey] = t.pts.at(-1);
          wspawn({ kind: 'flash', x: ex, y: ey, size: first ? 60 : 30, col: first ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.6)', life: first ? 0.5 : 0.3 });
          burst(ex, ey, 0, -1, { n: first ? 12 : 5, sp: first ? 150 : 80, cols: [C[t.color], C.ink], ring: first, ringCol: C[t.color], g: 300 });
          if (first) JU()?.sfx.ding(); else JU()?.sfx.tock(0.5);
        }
      }
    });
    if (anim || phase === 'result') {
      r.order.filter(i => arrived.includes(i)).forEach((i, k) => {
        const t = r.tracks[i], txt = ORD(k) + ' ' + (t.obj ? OBJ_NAME[t.obj] : COLOR_NAME[t.color]) + ' ' + num(t.times.at(-1), 2) + ' s';
        if (r.format === 'objetos') label(110, 30 + k * 22, txt, C[t.color]);
        else label(r.B[0] - 40, r.B[1] + 60 + k * 22, txt, C[t.color]);
      });
    }
  }

  /* ---------- Equilibrio ---------- */
  const boxSize = (m) => 28 + m * 4;
  function balanceAngle(r, t) {
    const tau = r.weights.reduce((s, w) => s + w.m * w.p, 0) + r.M * mark;
    const target = Math.abs(tau) <= r.M * 0.2 ? 0 : Math.max(-0.2, Math.min(0.2, tau * 0.006));
    if (target === 0) return Math.sin(t * 9) * 0.01 * Math.exp(-t * 2.5);
    return target * (1 - Math.exp(-4 * t) * (Math.cos(8 * t) + 0.5 * Math.sin(8 * t)));
  }
  function drawBalance(r) {
    const { cx, y, unit, half } = BAL, floorY = 420;
    ctx.fillStyle = C.paper; ctx.fillRect(0, floorY, W, H - floorY);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(W, floorY); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.moveTo(cx, y + 5); ctx.lineTo(cx - 34, floorY); ctx.lineTo(cx + 34, floorY); ctx.closePath(); ctx.fill();
    const ang = phase === 'aim' ? 0 : balanceAngle(r, phase === 'result' ? 9 : anim.t);
    ctx.save(); ctx.translate(cx, y); ctx.rotate(ang);
    // barra con escala
    ctx.fillStyle = C.wood; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    roundRect(-half * unit - 6, -4, (half * 2) * unit + 12, 10, 3); ctx.fill(); ctx.stroke();
    ctx.font = mono(9, 500); ctx.textAlign = 'center';
    for (let u = -10; u <= 10; u++) {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(u * unit, 6); ctx.lineTo(u * unit, u % 2 ? 11 : 15); ctx.stroke();
      if (u % 2 === 0 && u !== 0) { ctx.fillStyle = C['ink-2']; ctx.fillText(String(Math.abs(u)), u * unit, 26); }
    }
    for (const w of r.weights) weightBox(w.p * unit, w.m, C.ink, C.plate);
    if (mark != null) {
      const tw = phase === 'playing' && anim && !reduce ? anim.t : 9, T0 = 0.2;
      if (tw < T0) { const dy = -42 * (1 - (tw / T0) ** 2); ctx.save(); ctx.translate(0, dy); weightBox(mark * unit, r.M, C.azul, '#fff'); ctx.restore(); }
      else {
        const a = tw - T0, sq = a < 0.6 ? 0.22 * Math.exp(-a * 9) * Math.cos(a * 28) : 0;
        ctx.save(); ctx.translate(mark * unit, -4); ctx.scale(1 + sq, 1 - sq); ctx.translate(-mark * unit, 4); weightBox(mark * unit, r.M, C.azul, '#fff'); ctx.restore();
        if (tw < 9 && once('bw')) { JU()?.sfx.thud(0.8); const ca = Math.cos(ang), sa = Math.sin(ang), wx = cx + mark * unit * ca, wy = y + mark * unit * sa - 4; burst(wx, wy, 0, -1, { n: 8, sp: 80, ringSize: 20 }); }
      }
    }
    if (phase === 'result') {
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = C.coral; ctx.lineWidth = 2;
      const s = boxSize(r.M); ctx.strokeRect(r.answer * unit - s / 2, -4 - s, s, s); ctx.restore();
    }
    ctx.restore();
    if (mark == null && phase === 'aim') {
      // la pesa espera en la bandeja
      const s = boxSize(r.M);
      ctx.save(); ctx.translate(cx, 150); weightBox(0, r.M, C.azul, '#fff'); ctx.restore();
      ctx.font = mono(11); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'center'; ctx.fillText('drag it onto the beam', cx, 150 + 18);
      void s;
    }
    if (phase === 'result') {
      label(cx + r.answer * unit, y - 70, 'balance ' + side(r.answer), C.coral);
      if (mark != null) label(cx + mark * unit, y + 60, 'you ' + side(mark), C.azul);
    }
  }
  function weightBox(x, m, fill, text) {
    const s = boxSize(m);
    ctx.fillStyle = fill; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
    roundRect(x - s / 2, -4 - s, s, s, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = text; ctx.textAlign = 'center';
    ctx.font = '800 ' + (13 + m) + 'px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillText(String(m), x, -4 - s / 2 + 3);
    ctx.font = mono(9, 600); ctx.fillText('kg', x, -4 - s / 2 + 14);
  }

  /* ---------- Carambola ---------- */
  function drawPool(r) {
    const t = r.table, b = 12;
    ctx.fillStyle = C.ink; roundRect(t.x0 - b, t.y0 - b, t.x1 - t.x0 + 2 * b, t.y1 - t.y0 + 2 * b, 10); ctx.fill();
    ctx.fillStyle = C.felt; ctx.fillRect(t.x0, t.y0, t.x1 - t.x0, t.y1 - t.y0);
    ctx.fillStyle = C.plate;
    for (const [dx, dy] of [[0.25, 0], [0.5, 0], [0.75, 0], [0.25, 1], [0.5, 1], [0.75, 1]]) { ctx.beginPath(); ctx.arc(t.x0 + (t.x1 - t.x0) * dx, dy ? t.y1 + b / 2 : t.y0 - b / 2, 2, 0, Math.PI * 2); ctx.fill(); }
    ctx.font = mono(10); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'center';
    ctx.fillText('160 × 210 cm table · each cushion keeps about 2/3 of the roll left', W / 2, t.y1 + b + 22);
    // regla en las bandas: una marca cada 20 cm
    ctx.fillStyle = C.plate; ctx.globalAlpha = 0.85;
    for (let x = t.x0 + 40; x < t.x1; x += 40) { ctx.fillRect(x - 0.75, t.y0 - b + 2, 1.5, 6); ctx.fillRect(x - 0.75, t.y1 + b - 8, 1.5, 6); }
    for (let y = t.y0 + 40; y < t.y1; y += 40) { ctx.fillRect(t.x0 - b + 2, y - 0.75, 6, 1.5); ctx.fillRect(t.x1 + b - 8, y - 0.75, 6, 1.5); }
    ctx.globalAlpha = 1;
    // fuerza y cuánto rodaría en línea recta (sin bandas): v² / (2·deceleración), 2 px = 1 cm
    const v = Math.hypot(r.v[0], r.v[1]), f = Math.min(1, v / 700), roll = v * v / (2 * 230) / 2;
    ctx.textAlign = 'left'; ctx.fillStyle = C['ink-2']; ctx.fillText('POWER', t.x0 - b, 46);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.strokeRect(t.x0 + 50, 37, 200, 12);
    ctx.fillStyle = C.coral; ctx.fillRect(t.x0 + 51.5, 38.5, 197 * f, 9);
    ctx.fillStyle = C.ink; ctx.font = mono(11); ctx.fillText('rolls ' + (roll / 100).toFixed(1) + ' m in a straight line', t.x0 + 50, 70);
    ctx.font = mono(10); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'right'; ctx.fillText('ticks: 20 cm', t.x1 + b, 70);
    const [sx, sy] = r.start;
    if (phase === 'aim') arrow(sx, sy, sx + r.v[0] / v * (24 + 70 * f), sy + r.v[1] / v * (24 + 70 * f), C.coral, 3);
    if (mark) {
      const [mx, my] = mark;
      ctx.strokeStyle = C.azul; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx, my, r.br + 4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx - 16, my); ctx.lineTo(mx - 8, my); ctx.moveTo(mx + 8, my); ctx.lineTo(mx + 16, my);
      ctx.moveTo(mx, my - 16); ctx.lineTo(mx, my - 8); ctx.moveTo(mx, my + 8); ctx.lineTo(mx, my + 16); ctx.stroke();
    }
    let fi = anim ? Math.min(r.frames.length - 1, Math.floor(anim.t * 60)) : 0;
    if (phase === 'result') fi = r.frames.length - 1;
    if (phase !== 'aim') {
      ctx.save(); ctx.setLineDash([2, 5]); ctx.strokeStyle = C.ink; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.5;
      ctx.beginPath(); r.frames.slice(0, fi + 1).forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.restore();
    }
    if (phase === 'result') {
      if (mark) { ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(mark[0], mark[1]); ctx.lineTo(r.stop[0], r.stop[1]); ctx.stroke(); ctx.restore(); }
      label(r.stop[0], r.stop[1] - 22, 'stopped here', C.coral);
    }
    // bandas que se iluminan al rebotar
    for (let sd = 0; sd < 4; sd++) {
      const tt = since('cu' + sd); if (tt >= 0.4) continue;
      ctx.save(); ctx.globalAlpha = 0.85 * (1 - tt / 0.4); ctx.fillStyle = C.mostaza;
      if (sd === 0) ctx.fillRect(t.x0, t.y0 - b, t.x1 - t.x0, b); else if (sd === 1) ctx.fillRect(t.x1, t.y0, b, t.y1 - t.y0);
      else if (sd === 2) ctx.fillRect(t.x0, t.y1, t.x1 - t.x0, b); else ctx.fillRect(t.x0 - b, t.y0, b, t.y1 - t.y0);
      ctx.restore();
    }
    // el taco golpea la bola al soltar y se retira
    if (phase === 'playing' && anim && anim.t < 0.45 && !reduce) {
      const ux = -r.v[0] / v, uy = -r.v[1] / v, d0 = r.br + 2 + Math.max(0, anim.t - 0.04) * 110, [bx0, by0] = r.frames[0];
      ctx.save(); ctx.globalAlpha = Math.min(1, (0.45 - anim.t) / 0.2); ctx.lineCap = 'round';
      ctx.strokeStyle = C.ink; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(bx0 + ux * d0, by0 + uy * d0); ctx.lineTo(bx0 + ux * (d0 + 170), by0 + uy * (d0 + 170)); ctx.stroke();
      ctx.strokeStyle = C.wood; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(bx0 + ux * (d0 + 6), by0 + uy * (d0 + 6)); ctx.lineTo(bx0 + ux * (d0 + 170), by0 + uy * (d0 + 170)); ctx.stroke();
      ctx.strokeStyle = C.azul; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(bx0 + ux * d0, by0 + uy * d0); ctx.lineTo(bx0 + ux * (d0 + 5), by0 + uy * (d0 + 5)); ctx.stroke();
      ctx.restore();
    }
    let dist = 0; for (let k = 1; k <= fi; k++) dist += Math.hypot(r.frames[k][0] - r.frames[k - 1][0], r.frames[k][1] - r.frames[k - 1][1]);
    rubberBall(r, 'p', r.frames.length, (k) => r.frames[k], fi, r.br, dist / r.br, (x, y) => {
      const ds = [Math.abs(y - t.y0), Math.abs(x - t.x1), Math.abs(y - t.y1), Math.abs(x - t.x0)], m = Math.min(...ds);
      if (m < r.br + 8) hit('cu' + ds.indexOf(m), 0.4);
    }, { cols: [C.ink, C.felt] });
  }

  /* ---------- ¿Aguanta? ---------- */
  // Bloques de madera, piedra, acero u oro: cada uno con su aspecto
  const MAT_NAME = { wood: 'Wood', stone: 'Stone', steel: 'Steel', gold: 'Gold' }, MAT_W = { wood: 1, stone: 2, steel: 4, gold: 6 };
  function blockMaterial(mat, w, h) {
    ctx.save(); roundRect(-w / 2, -h / 2, w, h, 4);
    if (mat === 'wood') ctx.fillStyle = C.wood;
    else if (mat === 'stone') ctx.fillStyle = '#9aa1a9';
    else if (mat === 'steel') { const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#c9d3dc'); g.addColorStop(0.45, '#6f7c89'); g.addColorStop(1, '#46525e'); ctx.fillStyle = g; }
    else { const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, '#fff2b0'); g.addColorStop(0.35, '#e3b341'); g.addColorStop(0.7, '#b8860b'); g.addColorStop(1, '#f5d76e'); ctx.fillStyle = g; }
    ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke(); ctx.clip();
    if (mat === 'wood') { ctx.strokeStyle = 'rgba(120,70,20,.3)'; ctx.lineWidth = 1; for (const f of [-0.22, 0.18]) { ctx.beginPath(); ctx.moveTo(-w / 2 + 6, h * f); ctx.quadraticCurveTo(0, h * f - 3, w / 2 - 6, h * f + 2); ctx.stroke(); } }
    if (mat === 'stone') { ctx.fillStyle = 'rgba(40,46,54,.22)'; for (let k = 0; k < 9; k++) { const sx = ((k * 37) % 100) / 100 * w - w / 2, sy = ((k * 53) % 100) / 100 * h - h / 2; ctx.beginPath(); ctx.arc(sx, sy, 1.8 + (k % 3), 0, Math.PI * 2); ctx.fill(); } }
    if (mat === 'steel') { ctx.fillStyle = '#e6ecf1'; for (const sx of [-w / 2 + 7, w / 2 - 7]) for (const sy of [-h / 2 + 7, h / 2 - 7]) { ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fill(); } }
    if (mat === 'gold') { ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-w / 2 + 10, -h / 2 + 8); ctx.lineTo(-w / 2 + 26, -h / 2 + 8); ctx.stroke(); }
    ctx.restore();
  }
  function drawTower(r) {
    const floorY = 540;
    ctx.fillStyle = C.paper; ctx.fillRect(0, floorY, W, H - floorY);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(W, floorY); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.globalAlpha = 0.85; ctx.fillRect(0, 230, 8, floorY - 230); ctx.fillRect(W - 8, 230, 8, floorY - 230); ctx.globalAlpha = 1;
    let fr = null;
    if (r.frames && phase !== 'aim') fr = r.frames[phase === 'result' ? r.frames.length - 1 : Math.min(r.frames.length - 1, Math.floor(anim.t * 60))];
    const wob = !r.frames && anim && phase === 'playing' ? Math.sin(anim.t * 14) * 0.012 * Math.exp(-anim.t * 3) : 0;
    if (r.frames && phase === 'playing') {
      const fiT = Math.min(r.frames.length - 1, Math.floor(anim.t * 60));
      r.blocks.forEach((b, i) => {
        const get = (k) => r.frames[k][i];
        vidaTrack('t' + i, impactsOf(r, 't' + i, r.frames.length, get), get, fiT, b.h / 2, null, { sound: 'thud', n: 8, ring: 20, cols: [C.ink, C['ink-2'], C.wood] });
      });
    }
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, floorY); ctx.clip();
    r.blocks.forEach((b, i) => {
      ctx.save();
      const [cx, cy, a] = fr ? fr[i] : [b.x + b.w / 2, b.y + b.h / 2, 0];
      if (wob && i > 0) { ctx.translate(200, floorY); ctx.rotate(wob * i / r.blocks.length); ctx.translate(-200, -floorY); }
      ctx.translate(cx, cy); ctx.rotate(a);
      const mat = b.mat || (b.d > 1 ? 'steel' : 'wood'), w = b.w - 3, h = b.h - 3;
      blockMaterial(mat, w, h);
      const dark = mat === 'steel' || mat === 'stone';
      ctx.fillStyle = dark ? '#fff' : C.ink; ctx.textAlign = 'center';
      ctx.font = '800 16px "Bricolage Grotesque", system-ui, sans-serif'; ctx.fillText(String(i + 1), b.d > 1 ? -10 : 0, 6);
      if (b.d > 1) { ctx.font = mono(10); ctx.fillText('×' + b.d, 12, 5); }
      if (mark === i && phase !== 'playing') { ctx.strokeStyle = C.azul; ctx.lineWidth = 3.5; roundRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 6); ctx.stroke(); }
      if (phase === 'result' && r.answer === i) { ctx.strokeStyle = C.coral; ctx.lineWidth = 3.5; roundRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 6); ctx.stroke(); }
      ctx.restore();
    });
    ctx.restore();
    if (phase === 'result') {
      if (r.answer >= 0) { const [cx, cy] = fr ? fr[r.answer] : [0, 0]; label(cx, Math.min(cy - 34, floorY - 50), 'lands first: ' + (r.answer + 1), C.coral); }
      else label(200, r.blocks.at(-1).y - 22, 'it stands!', C.good);
    }
    drawTowerPick();
  }


  /* =================== Juegos nuevos =================== */

  /* ---------- Loop the loop ---------- */
  const LOOPC = { floorY: 470, x0: 34, x1: 150, topY: 92, rb: 9, minH: 24, maxH: 340, g: 980 };
  const cm = (px) => Math.round(px / 2);                 // 2 px = 1 cm
  function loopPath(r) {
    if (r._path) return r._path;
    const { floorY, x0, x1, topY, rb } = LOOPC, R = r.R, cx = r.cx, cy = floorY - R, rho = R - rb;
    const pts = [];
    const push = (x, y, seg, a) => pts.push({ x, y, seg, a });
    // rampa: cuarto de elipse, vertical arriba y horizontal abajo
    const N = 160;
    for (let i = 0; i <= N; i++) {
      const t = i / N, tx = x0 + (x1 - x0) * (1 - Math.cos(t * Math.PI / 2)), ty = topY + (floorY - topY) * Math.sin(t * Math.PI / 2);
      const dx = (x1 - x0) * Math.sin(t * Math.PI / 2), dy = (floorY - topY) * Math.cos(t * Math.PI / 2), L = Math.hypot(dx, dy) || 1;
      push(tx + dy / L * rb, ty - dx / L * rb, 'ramp');
    }
    for (let x = x1 + 2; x < cx; x += 2) push(x, floorY - rb, 'flat');
    for (let i = 0; i <= 240; i++) { const a = i / 240 * Math.PI * 2; push(cx + rho * Math.sin(a), cy + rho * Math.cos(a), 'loop', a); }
    for (let x = cx + 2; x <= 440; x += 2) push(x, floorY - rb, 'exit');
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const h = (p) => (floorY - rb) - p.y;
    let maxH = 0; for (const p of pts) if (p.seg === 'ramp') maxH = Math.max(maxH, h(p));
    LOOPC.maxH = Math.floor(maxH - 6);
    r._path = { pts, cum, cx, cy, rho, h };
    return r._path;
  }
  function prepLoop(r) { loopPath(r); }
  function aimLoop(r, x, y) { mark = Math.max(LOOPC.minH, Math.min(LOOPC.maxH, (LOOPC.floorY - LOOPC.rb) - y)); return true; }
  function rampIndex(P, h0) { let k = 0; for (let i = 0; i < P.pts.length && P.pts[i].seg === 'ramp'; i++) if (P.h(P.pts[i]) >= h0) k = i; return k; }
  function atS(P, s) {
    const c = P.cum; s = Math.max(0, Math.min(c.at(-1), s));
    let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
    const f = (s - c[lo]) / (c[hi] - c[lo] || 1), a = P.pts[lo], b = P.pts[hi];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, seg: a.seg, a: a.a, i: lo, dy: (b.y - a.y) / (c[hi] - c[lo] || 1), dx: (b.x - a.x) / (c[hi] - c[lo] || 1) };
  }
  // Simula la canica desde la altura elegida (misma física que la respuesta del servidor).
  function loopFrames(r, h0) {
    const P = loopPath(r), g = LOOPC.g, out = [], dt = 1 / 240;
    let s = P.cum[Math.min(P.pts.length - 1, rampIndex(P, h0) + 1)], mode = 'track', v = 0, carpetDist = 0, t = 0, failT = null, fx = 0, fy = 0, fvx = 0, fvy = 0, spin = 0, lastX = null;
    const inCarpet = (p) => r.carpet && p.seg === 'flat' && p.x >= r.carpet.x0 && p.x <= r.carpet.x1;
    const inCarpet2 = (p) => r.carpet2 && p.seg === 'exit' && p.x >= r.carpet2.x0 && p.x <= r.carpet2.x1;
    let carpet2Dist = 0;
    for (let step = 0; step < 240 * 9; step++, t += dt) {
      let pos;
      if (mode === 'track') {
        const p = atS(P, s);
        const K = g * (h0 - P.h(p)) - g * (r.carpet ? r.carpet.mu : 0) * carpetDist - g * (r.carpet2 ? r.carpet2.mu : 0) * carpet2Dist;
        if (K <= 0) { mode = 'damped'; v = 0; failT = t; }
        else {
          v = Math.sqrt(Math.max(0, K) / 0.7);
          if (p.seg === 'loop' && v * v / P.rho + g * Math.cos(p.a) < -1e-6) {   // se despega del rizo
            mode = 'fly'; failT = t; fx = p.x; fy = p.y; fvx = p.dx * v; fvy = p.dy * v;
          } else { const ds = v * dt; s += ds; if (inCarpet(p)) carpetDist += ds; if (inCarpet2(p)) carpet2Dist += ds; }
        }
        pos = atS(P, s);
        if (pos.x > 430) break;
      }
      if (mode === 'fly') {
        fvy += g * dt; fx += fvx * dt; fy += fvy * dt;
        const d = Math.hypot(fx - P.cx, fy - P.cy);
        if (d >= P.rho || fy >= LOOPC.floorY - LOOPC.rb) {
          // vuelve a tocar el rizo: sigue rodando por él, ya sin fuerza para subir
          let best = 0, bd = Infinity;
          P.pts.forEach((q, i) => { if (q.seg !== 'loop') return; const e = Math.hypot(q.x - fx, q.y - fy); if (e < bd) { bd = e; best = i; } });
          s = P.cum[best]; v = 0; mode = 'damped';
        }
        pos = { x: fx, y: fy };
      }
      if (mode === 'damped') {
        const p = atS(P, s);
        const acc = (5 / 7) * g * p.dy - 2.2 * v - (r.carpet && inCarpet(p) ? Math.sign(v) * g * r.carpet.mu * 5 / 7 : 0);
        v += acc * dt; s += v * dt; s = Math.max(0, Math.min(P.cum.at(-1), s));
        pos = atS(P, s);
        if (t - failT > 3) break;
      }
      if (lastX != null) spin += Math.hypot(pos.x - lastX[0], pos.y - lastX[1]) / LOOPC.rb * (mode === 'damped' ? Math.sign(v) || 1 : 1);
      lastX = [pos.x, pos.y];
      if (step % 4 === 0) out.push([pos.x, pos.y, spin]);
    }
    for (let k = 0; k < 18; k++) out.push(out.at(-1));
    return out;
  }
  function drawLoop(r) {
    const P = loopPath(r), { floorY, rb } = LOOPC;
    ctx.fillStyle = C.paper; ctx.fillRect(0, floorY, W, H - floorY);
    // regla de alturas
    const rx = 14;
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(rx, floorY - rb); ctx.lineTo(rx, LOOPC.topY - 10); ctx.stroke();
    ctx.font = mono(9, 500); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'left';
    for (let c = 0; c * 2 <= LOOPC.maxH + 4; c += 10) {
      const y = floorY - rb - c * 2, big = c % 50 === 0;
      ctx.beginPath(); ctx.moveTo(rx, y); ctx.lineTo(rx + (big ? 9 : 5), y); ctx.stroke();
      if (big && c) ctx.fillText(String(c), rx + 10, y + 3);
    }
    ctx.save(); ctx.translate(rx - 4, 300); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('HEIGHT (cm)', 0, 0); ctx.restore();
    // pista
    const track = (pred) => { ctx.beginPath(); let on = false; for (const p of P.pts) { if (!pred(p)) { on = false; continue; }
      const k = p.seg === 'loop' ? 1 + rb / P.rho : 1;
      const x = p.seg === 'loop' ? P.cx + (p.x - P.cx) * k : p.seg === 'ramp' ? p.x - (p.x - p.x) : p.x, y = p.seg === 'loop' ? P.cy + (p.y - P.cy) * k : p.y + rb;
      on ? ctx.lineTo(x, y) : ctx.moveTo(x, y); on = true; } ctx.stroke(); };
    // la rampa: la pista real está desplazada rb hacia fuera de la trayectoria del centro
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = C.ink; ctx.lineWidth = 6;
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) { const t = i / 80, x = LOOPC.x0 + (LOOPC.x1 - LOOPC.x0) * (1 - Math.cos(t * Math.PI / 2)), y = LOOPC.topY + (floorY - LOOPC.topY) * Math.sin(t * Math.PI / 2); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.lineTo(W + 10, floorY); ctx.stroke();
    ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(P.cx, P.cy, r.R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = C.plate; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(P.cx, P.cy, r.R, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    void track;
    // soporte de la rampa
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.globalAlpha = 0.35;
    for (const xx of [LOOPC.x0 + 6, LOOPC.x0 + 40]) { ctx.beginPath(); ctx.moveTo(xx, floorY); ctx.lineTo(xx, LOOPC.topY + 40); ctx.stroke(); }
    ctx.globalAlpha = 1;
    if (r.carpet) {
      const { x0, x1 } = r.carpet;
      ctx.fillStyle = C.violeta; roundRect(x0, floorY - 4, x1 - x0, 8, 2); ctx.fill();
      ctx.fillStyle = C.plate; ctx.globalAlpha = 0.6; for (let x = x0 + 3; x < x1 - 2; x += 5) ctx.fillRect(x, floorY - 2, 2, 4); ctx.globalAlpha = 1;
      label((x0 + x1) / 2, floorY + 26, 'carpet', C.violeta);
    }
    if (r.carpet2) {
      const { x0, x1 } = r.carpet2;
      ctx.fillStyle = C.violeta; roundRect(x0, floorY - 4, x1 - x0, 8, 2); ctx.fill();
      ctx.fillStyle = C.plate; ctx.globalAlpha = 0.6; for (let x = x0 + 3; x < x1 - 2; x += 5) ctx.fillRect(x, floorY - 2, 2, 4); ctx.globalAlpha = 1;
      label((x0 + x1) / 2, floorY + 26, 'carpet', C.violeta);
    }
    label(P.cx, P.cy + 4, 'loop ' + cm(r.R * 2) + ' cm', C['ink-2']);
    // líneas de altura
    const hy = (h) => floorY - rb - h;
    if (phase === 'result') {
      ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = C.coral; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(rx, hy(r.answer)); ctx.lineTo(LOOPC.x1 + 40, hy(r.answer)); ctx.stroke(); ctx.restore();
      label(LOOPC.x1 + 70, hy(r.answer) + 4, 'needed ' + cm(r.answer) + ' cm', C.coral);
    }
    if (mark != null) {
      ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = C.azul; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(rx, hy(mark)); ctx.lineTo(LOOPC.x1, hy(mark)); ctx.stroke(); ctx.restore();
      if (phase !== 'result' || Math.abs(mark - r.answer) > 14) label(LOOPC.x1 + 56, hy(mark) + 4, 'you ' + cm(mark) + ' cm', C.azul);
    }
    // canica
    if (phase === 'aim') {
      const k = rampIndex(P, mark ?? LOOPC.maxH * 0.6), p = P.pts[k];
      ctx.globalAlpha = mark == null ? 0.55 : 1; drawSkin(ctx, p.x, p.y, rb, skin, 0); ctx.globalAlpha = 1;
      if (mark == null) { ctx.font = mono(11); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'left'; ctx.fillText('drag the marble', p.x + 16, p.y + 4); }
    } else {
      const F = r.sim || (r.sim = loopFrames(r, mark));
      const fi = phase === 'result' || !anim ? F.length - 1 : Math.max(0, Math.min(F.length - 1, Math.floor(anim.t * 60) || 0));
      trail(F, fi, C.coral);
      const get = (k) => [Math.min(F[k][0], W - rb), F[k][1]];
      if (r._top == null) { let best = -1, by = Infinity; F.forEach((q, k) => { if (Math.abs(q[0] - P.cx) < P.rho * 0.35 && q[1] < P.cy && q[1] < by) { by = q[1]; best = k; } }); r._top = by < P.cy - P.rho * 0.8 ? best : -1; }
      if (phase === 'playing' && r._top >= 0 && fi >= r._top && once('top')) {
        const [tx, ty] = get(r._top); JU()?.sfx.ding();
        wspawn({ kind: 'flash', x: tx, y: ty, size: 40, col: 'rgba(255,214,90,.9)', life: 0.5 });
        burst(tx, ty, 0, -1, { n: 10, sp: 140, cols: [C.mostaza, C.coral], ring: false, g: 200 });
      }
      rubberBall(r, 'l' + mark, F.length, get, fi, rb, F[fi][2], null);
    }
  }

  /* ---------- Laser ---------- */
  const LROOM = { x0: 24, y0: 76, x1: 376, y1: 536 }, LASER_SPEED = 520;
  function snapWall(x, y) {
    const { x0, y0, x1, y1 } = LROOM;
    const d = [Math.abs(y - y0), Math.abs(x - x1), Math.abs(y - y1), Math.abs(x - x0)], s = d.indexOf(Math.min(...d));
    const cx = Math.max(x0 + 2, Math.min(x1 - 2, x)), cy = Math.max(y0 + 2, Math.min(y1 - 2, y));
    return s === 0 ? [cx, y0] : s === 1 ? [x1, cy] : s === 2 ? [cx, y1] : [x0, cy];
  }
  function perimPos([x, y]) {
    const { x0, y0, x1, y1 } = LROOM, w = x1 - x0, h = y1 - y0;
    const d = [Math.abs(y - y0), Math.abs(x - x1), Math.abs(y - y1), Math.abs(x - x0)], s = d.indexOf(Math.min(...d));
    return s === 0 ? x - x0 : s === 1 ? w + (y - y0) : s === 2 ? w + h + (x1 - x) : 2 * w + h + (y1 - y);
  }
  const PERIM = 2 * (LROOM.x1 - LROOM.x0) + 2 * (LROOM.y1 - LROOM.y0);
  const ROOMBG = '#0e1620';
  function beam(pts, upto) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = () => { ctx.beginPath(); let left = upto, tip = null; ctx.moveTo(...pts[0]);
      for (let k = 1; k < pts.length; k++) { const [ax, ay] = pts[k - 1], [bx, by] = pts[k], L = Math.hypot(bx - ax, by - ay);
        if (left >= L) { ctx.lineTo(bx, by); left -= L; tip = [bx, by]; } else { tip = [ax + (bx - ax) * left / L, ay + (by - ay) * left / L]; ctx.lineTo(...tip); break; } }
      return tip; };
    ctx.shadowColor = '#ff3b30'; ctx.shadowBlur = 14; ctx.strokeStyle = 'rgba(255,70,55,.55)'; ctx.lineWidth = 7; path(); ctx.stroke();
    ctx.shadowBlur = 0; ctx.strokeStyle = '#ff6a55'; ctx.lineWidth = 3; path(); ctx.stroke();
    ctx.strokeStyle = '#fff2ee'; ctx.lineWidth = 1.2; const tip = path(); ctx.stroke();
    ctx.restore();
    return tip;
  }
  // distancia desde el emisor hasta lo primero que toca el rayo (un espejo, un bloque o la pared)
  function laserFirstHit(r) {
    if (r._fh != null) return r._fh;
    const [sx, sy] = r.src, dx = Math.cos(r.ang), dy = Math.sin(r.ang); let best = Infinity;
    for (const m of r.mirrors) {
      const ex = m.x2 - m.x1, ey = m.y2 - m.y1, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((m.x1 - sx) * ey - (m.y1 - sy) * ex) / den, u = ((m.x1 - sx) * dy - (m.y1 - sy) * dx) / den;
      if (t > 1 && u >= 0 && u <= 1) best = Math.min(best, t);
    }
    const { x0, y0, x1, y1 } = LROOM, tw = Math.min(dx > 0 ? (x1 - sx) / dx : dx < 0 ? (x0 - sx) / dx : Infinity, dy > 0 ? (y1 - sy) / dy : dy < 0 ? (y0 - sy) / dy : Infinity);
    return (r._fh = Math.min(best, tw));
  }
  function drawLaser(r) {
    const { x0, y0, x1, y1 } = LROOM;
    ctx.fillStyle = ROOMBG; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1;
    for (let x = x0 + 20; x < x1; x += 20) { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); }
    for (let y = y0 + 20; y < y1; y += 20) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
    ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.strokeRect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6);
    ctx.font = mono(10); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'center'; ctx.fillText('mirrors reflect on both sides', W / 2, y1 + 28);
    for (const m of r.mirrors) {
      if (m.kind === 'block') {
        ctx.save(); ctx.translate((m.x1 + m.x2) / 2, (m.y1 + m.y2) / 2); ctx.rotate(Math.atan2(m.y2 - m.y1, m.x2 - m.x1));
        const L = Math.hypot(m.x2 - m.x1, m.y2 - m.y1); ctx.fillStyle = '#2b3440'; ctx.strokeStyle = '#4b5866'; ctx.lineWidth = 1.5;
        roundRect(-L / 2, -6, L, 12, 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.12)'; for (let x = -L / 2 + 4; x < L / 2; x += 6) { ctx.beginPath(); ctx.moveTo(x, -6); ctx.lineTo(x + 6, 6); ctx.stroke(); }
        ctx.restore(); continue;
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#7d8b99'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(m.x1, m.y1); ctx.lineTo(m.x2, m.y2); ctx.stroke();
      ctx.strokeStyle = '#e8f1f8'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(m.x1, m.y1); ctx.lineTo(m.x2, m.y2); ctx.stroke();
    }
    // emisor
    const [sx, sy] = r.src;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(r.ang);
    ctx.fillStyle = '#d7dde3'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; roundRect(-14, -9, 24, 18, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(10, 0, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (phase === 'aim') {
      ctx.save(); ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(255,90,74,.8)'; ctx.lineWidth = 2;
      // v2: guía más larga (fácil y medio) o hasta el primer espejo (difícil)
      const reachG = r.v >= 2 ? Math.min(r.level === 3 ? Infinity : 130, laserFirstHit(r)) : 44;
      ctx.beginPath(); ctx.moveTo(sx + Math.cos(r.ang) * 12, sy + Math.sin(r.ang) * 12); ctx.lineTo(sx + Math.cos(r.ang) * reachG, sy + Math.sin(r.ang) * reachG); ctx.stroke(); ctx.restore();
      if (r.v >= 2 && r.level === 3 && Number.isFinite(laserFirstHit(r))) { const hx = sx + Math.cos(r.ang) * reachG, hy = sy + Math.sin(r.ang) * reachG; ctx.fillStyle = 'rgba(255,90,74,.9)'; ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill(); }
    } else {
      const reach = phase === 'result' ? Infinity : anim.t * LASER_SPEED;
      const tip = beam(r.path, reach);
      // cada espejo destella cuando le llega el rayo
      if (!r._cum) { r._cum = [0]; for (let k = 1; k < r.path.length; k++) r._cum.push(r._cum[k - 1] + Math.hypot(r.path[k][0] - r.path[k - 1][0], r.path[k][1] - r.path[k - 1][1])); }
      for (let k = 1; k < r.path.length; k++) {
        if (reach < r._cum[k]) break;
        const last = k === r.path.length - 1, [px, py] = r.path[k];
        if (phase === 'playing' && once('mir' + k)) {
          if (last) { burst(px, py, (LROOM.x0 + LROOM.x1) / 2 - px, (LROOM.y0 + LROOM.y1) / 2 - py, { n: 14, sp: 160, cols: ['#ffd2c8', '#ff6a55', '#fff'], ring: false, g: 0, size: 1.4 }); }
          else { JU()?.sfx.ping(k); wspawn({ kind: 'flash', x: px, y: py, size: 34, col: 'rgba(255,240,235,.95)', life: 0.45 }); }
        }
      }
      if (tip && (phase === 'result' || anim.t * LASER_SPEED >= r.len)) {
        const [ex, ey] = r.end;
        ctx.save(); ctx.shadowColor = '#ff3b30'; ctx.shadowBlur = 18; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, 5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        ctx.strokeStyle = '#ff6a55'; ctx.lineWidth = 2; for (const rr of [10, 16]) { ctx.globalAlpha = rr === 10 ? 0.7 : 0.35; ctx.beginPath(); ctx.arc(ex, ey, rr, 0, Math.PI * 2); ctx.stroke(); } ctx.globalAlpha = 1;
      }
    }
    if (mark) {
      const [mx, my] = mark;
      ctx.strokeStyle = C.azul; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(mx, my, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = C.azul; ctx.beginPath(); ctx.arc(mx, my, 3, 0, Math.PI * 2); ctx.fill();
      const ly = my < y0 + 5 ? my - 16 : my > y1 - 5 ? my + 30 : my + 4;
      if (phase !== 'result') label(mx < x0 + 5 ? mx + 34 : mx > x1 - 5 ? mx - 34 : mx, ly, 'you', C.azul);
    }
    if (phase === 'result') {
      const [ex, ey] = r.end, ly = ey < y0 + 5 ? ey - 16 : ey > y1 - 5 ? ey + 30 : ey - 18;
      label(ex < x0 + 5 ? ex + 50 : ex > x1 - 5 ? ex - 50 : ex, ly, 'beam ends here', '#e2412f');
    }
  }

  /* ---------- Dominoes ---------- */
  const DFLOOR = 470, DZ = 1.35;                         // la escena del dominó se ve ampliada
  function pickDomino(r, x, y) {
    x = x / DZ; y = DFLOOR + (y - DFLOOR) / DZ;
    let best = -1, bd = 22;
    r.dominoes.forEach((d, i) => { const dd = Math.abs(x - d.x); if (dd < bd && y > d.base - d.h - 60 && y < DFLOOR + 40) { bd = dd; best = i; } });
    return best;
  }
  function drawDomino(r) {
    ctx.fillStyle = C.paper; ctx.fillRect(0, DFLOOR, W, H - DFLOOR);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, DFLOOR); ctx.lineTo(W, DFLOOR); ctx.stroke();
    ctx.save(); ctx.translate(0, DFLOOR); ctx.scale(DZ, DZ); ctx.translate(0, -DFLOOR);
    if (r.platform) {
      const ds = r.dominoes.filter(d => d.base < DFLOOR), a = ds[0], b = ds.at(-1);
      const x0 = a.x - a.w / 2 - 13, x1 = b.x + b.w / 2 + 13, top = a.base;
      ctx.fillStyle = C.wood; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.fillRect(x0, top, x1 - x0, DFLOOR - top); ctx.strokeRect(x0, top, x1 - x0, DFLOOR - top);
    }
    const fr = r.frames && phase !== 'aim' ? r.frames[phase === 'result' ? r.frames.length - 1 : Math.min(r.frames.length - 1, Math.floor(anim.t * 60))] : null;
    r.dominoes.forEach((d, i) => {
      const th = fr ? fr[i] : 0;
      ctx.save(); ctx.translate(d.x + d.w / 2, d.base); ctx.rotate(th);
      const heavy = d.d > 1;
      ctx.fillStyle = heavy ? C['ink-2'] : C.plate; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
      roundRect(-d.w, -d.h, d.w, d.h, Math.min(3, d.w / 3)); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = heavy ? C.plate : C.ink; ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-d.w + 2, -d.h / 2); ctx.lineTo(-2, -d.h / 2); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = heavy ? C.plate : C.ink;
      for (const f of [0.22, 0.75]) { ctx.beginPath(); ctx.arc(-d.w / 2, -d.h * f, Math.max(1, d.w * 0.14), 0, Math.PI * 2); ctx.fill(); }
      if (mark === i && phase !== 'playing') { ctx.strokeStyle = C.azul; ctx.lineWidth = 3; roundRect(-d.w - 4, -d.h - 4, d.w + 8, d.h + 8, 4); ctx.stroke(); }
      if (phase === 'result' && r.answer === i) { ctx.strokeStyle = C.coral; ctx.lineWidth = 3; roundRect(-d.w - 7, -d.h - 7, d.w + 14, d.h + 14, 5); ctx.stroke(); }
      ctx.restore();
    });
    if (phase === 'aim') { const d = r.dominoes[0]; arrow(d.x - 20, d.base - d.h + 6, d.x - d.w / 2 - 3, d.base - d.h + 6, C.coral, 2.2); }
    ctx.restore();
    r.dominoes.forEach((d, i) => {
      if (phase !== 'aim' && phase !== 'result') return;
      ctx.font = mono(10, 600); ctx.textAlign = 'center'; ctx.fillStyle = mark === i ? C.azul : phase === 'result' && r.answer === i ? C.coral : C['ink-2'];
      ctx.fillText(String(i + 1), d.x * DZ, DFLOOR + 18);
    });
    if (phase === 'result') {
      const d = r.dominoes[r.answer];
      label(Math.max(60, Math.min(W - 60, d.x * DZ)), DFLOOR - (DFLOOR - d.base + d.h) * DZ - 26, r.answer === r.dominoes.length - 1 ? 'they all fall!' : 'last to fall: #' + (r.answer + 1), C.coral);
    }
  }

  /* ---------- Float or sink? ---------- */
  const FLOAT_NAME = { apple: 'Apple', egg: 'Egg', ice: 'Ice cube', golf: 'Golf ball', pingpong: 'Ping-pong ball', cork: 'Cork', lemon: 'Lemon', lime: 'Lime',
    potato: 'Potato', cola: 'Cola can', diet: 'Diet cola can', candle: 'Candle', pine: 'Pine block', ebony: 'Ebony block', coin: 'Coin', grape: 'Grape',
    orange: 'Orange', peeled: 'Peeled orange', eraser: 'Eraser', cap: 'Bottle cap' };
  const FL = { shelf: 200, surface: 330, bottom: 532, x0: 22, x1: 378 };
  const fx = (r, i) => FL.x0 + 30 + i * ((FL.x1 - FL.x0 - 60) / (r.items.length - 1));
  function pickFloat(r, x, y) {
    if (y < FL.shelf - 50 || y > FL.shelf + 50) return -1;
    let best = -1, bd = 30; r.items.forEach((_, i) => { const d = Math.abs(x - fx(r, i)); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  function toggleFloat(k) {
    if (phase !== 'aim') return;
    mark = mark.includes(k) ? mark.filter(i => i !== k) : [...mark, k].sort((a, b) => a - b);
    refreshFloatChips(); draw();
  }
  function buildFloatChips() {
    const r = round(), box = $('chips'); box.hidden = false; box.innerHTML = '';
    r.items.forEach((k, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.id = 'chipF' + i; b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<span class="dot" style="background:var(--azul)"></span>' + FLOAT_NAME[k];
      b.addEventListener('click', () => toggleFloat(i)); box.appendChild(b);
    });
    refreshFloatChips();
  }
  function refreshFloatChips() { round().items.forEach((_, i) => { const b = $('chipF' + i); if (!b) return; const on = mark.includes(i); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.querySelector('.dot').textContent = on ? '↑' : ''; }); ready(); }
  function drawItem(kind, x, y, s, ang) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang || 0);
    const ink = C.ink; ctx.lineWidth = 1.6; ctx.strokeStyle = ink;
    const circ = (rr, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
    const ell = (rx, ry, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
    const box = (w, h, fill, rr = 3) => { ctx.fillStyle = fill; roundRect(-w / 2, -h / 2, w, h, rr); ctx.fill(); ctx.stroke(); };
    const shine = (rx, ry, rr) => { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.fill(); };
    const h = s / 2;
    switch (kind) {
      case 'apple': circ(h * 0.9, '#d93a32'); ctx.strokeStyle = '#6b3b1d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -h * 0.8); ctx.lineTo(2, -h * 1.15); ctx.stroke(); ctx.fillStyle = '#4caf50'; ctx.beginPath(); ctx.ellipse(6, -h * 1.0, 5, 2.5, -0.5, 0, Math.PI * 2); ctx.fill(); shine(-h * 0.35, -h * 0.3, h * 0.2); break;
      case 'egg': ell(h * 0.7, h * 0.92, '#f6ead2'); shine(-h * 0.25, -h * 0.4, h * 0.16); break;
      case 'ice': ctx.globalAlpha = 0.85; box(s * 0.85, s * 0.85, '#bfe6f5', 5); ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-h * 0.5, -h * 0.2); ctx.lineTo(-h * 0.2, -h * 0.5); ctx.stroke(); break;
      case 'golf': circ(h * 0.75, '#fbfbf7'); ctx.fillStyle = 'rgba(0,0,0,.18)'; for (const [a, b] of [[-4, -3], [3, -5], [5, 2], [-2, 4], [-6, 2], [1, -1]]) { ctx.beginPath(); ctx.arc(a * h / 12, b * h / 12, 1.3, 0, Math.PI * 2); ctx.fill(); } break;
      case 'pingpong': circ(h * 0.62, '#ff9f43'); shine(-h * 0.2, -h * 0.25, h * 0.15); break;
      case 'cork': ctx.fillStyle = '#c99a63'; ctx.beginPath(); ctx.moveTo(-h * 0.45, -h * 0.7); ctx.lineTo(h * 0.45, -h * 0.7); ctx.lineTo(h * 0.35, h * 0.7); ctx.lineTo(-h * 0.35, h * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(80,40,0,.35)'; for (const [a, b] of [[-3, -4], [2, 0], [-1, 5], [3, -6]]) ctx.fillRect(a * h / 10, b * h / 10, 1.8, 1.8); break;
      case 'lemon': ctx.fillStyle = '#f5d33b'; ctx.beginPath(); ctx.ellipse(0, 0, h * 0.95, h * 0.68, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(h * 0.9, 0); ctx.lineTo(h * 1.12, 0); ctx.stroke(); shine(-h * 0.3, -h * 0.25, h * 0.15); break;
      case 'lime': ell(h * 0.78, h * 0.66, '#6fba3a'); shine(-h * 0.25, -h * 0.25, h * 0.14); break;
      case 'potato': ctx.fillStyle = '#b58a54'; ctx.beginPath(); ctx.ellipse(0, 0, h * 0.95, h * 0.62, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(70,40,10,.45)'; for (const [a, b] of [[-4, -1], [3, 2], [5, -3], [-1, 3]]) { ctx.beginPath(); ctx.arc(a * h / 10, b * h / 10, 1.2, 0, Math.PI * 2); ctx.fill(); } break;
      case 'cola': case 'diet': {
        const fill = kind === 'cola' ? '#d62828' : '#c9ced4', band = kind === 'cola' ? '#ffffff' : '#d62828';
        box(s * 0.62, s * 1.0, fill, 4); ctx.fillStyle = band; ctx.beginPath(); ctx.moveTo(-s * 0.31, 2); ctx.quadraticCurveTo(0, -6, s * 0.31, 1); ctx.lineTo(s * 0.31, 5); ctx.quadraticCurveTo(0, -2, -s * 0.31, 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#9aa3ab'; ctx.fillRect(-s * 0.24, -s * 0.5 - 2, s * 0.48, 3); break; }
      case 'candle': box(s * 0.42, s * 0.95, '#fff5d6', 2); ctx.strokeStyle = ink; ctx.beginPath(); ctx.moveTo(0, -h * 0.95); ctx.lineTo(0, -h * 1.2); ctx.stroke(); break;
      case 'pine': case 'ebony': box(s * 0.95, s * 0.6, kind === 'pine' ? '#e7c48a' : '#3a2a20', 2); ctx.strokeStyle = kind === 'pine' ? 'rgba(120,70,20,.4)' : 'rgba(255,255,255,.15)'; ctx.lineWidth = 1; for (const f of [-0.12, 0.08]) { ctx.beginPath(); ctx.moveTo(-h * 0.8, f * s); ctx.quadraticCurveTo(0, f * s - 3, h * 0.8, f * s + 1); ctx.stroke(); } break;
      case 'coin': ell(h * 0.62, h * 0.62, '#d9a23b'); ctx.strokeStyle = '#8a5d10'; ctx.beginPath(); ctx.arc(0, 0, h * 0.42, 0, Math.PI * 2); ctx.stroke(); break;
      case 'grape': circ(h * 0.45, '#7b3fbf'); shine(-h * 0.14, -h * 0.15, h * 0.1); break;
      case 'orange': circ(h * 0.85, '#f28c1e'); ctx.fillStyle = 'rgba(255,255,255,.25)'; for (const [a, b] of [[-3, -2], [2, -4], [4, 3], [-2, 4]]) ctx.fillRect(a * h / 10, b * h / 10, 1.5, 1.5); break;
      case 'peeled': circ(h * 0.75, '#ffb257'); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(k * 1.047) * h * 0.72, Math.sin(k * 1.047) * h * 0.72); ctx.stroke(); } break;
      case 'eraser': box(s * 0.9, s * 0.45, '#f4a6b8', 3); ctx.fillStyle = '#3d6fd6'; ctx.fillRect(0, -s * 0.225 + 1, s * 0.44, s * 0.45 - 2); break;
      case 'cap': box(s * 0.6, s * 0.36, '#2c7be5', 2); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * s * 0.1, -s * 0.16); ctx.lineTo(k * s * 0.1, s * 0.16); ctx.stroke(); } break;
    }
    ctx.restore();
  }
  function floatPos(r, i, t) {
    const x = fx(r, i), s = 40, y0 = FL.shelf, d = r.dens[i], wd = r.water, delay = i * 0.12, gg = 1400;
    const tt = Math.max(0, t - delay), fallT = Math.sqrt(2 * (FL.surface - y0) / gg);
    if (tt <= fallT) return [x, y0 + 0.5 * gg * tt * tt, 0, false];
    const u = tt - fallT;
    if (d < wd) {
      const yEq = FL.surface + s * (d / wd - 0.5) * 0.9;
      const A = FL.surface - yEq + 26;
      return [x, yEq + A * Math.exp(-3.2 * u) * Math.cos(7 * u), Math.sin(u * 3) * 0.08 * Math.exp(-u), true];
    }
    const vs = 70 + 260 * Math.min(1, (d - wd) / 0.6), yEnd = FL.bottom - s * 0.38;
    const y = FL.surface + Math.min(yEnd - FL.surface, vs * u * (1 - Math.exp(-u * 4)) + 18 * (1 - Math.exp(-u * 6)));
    return [x, y, Math.min(0.5, u * 0.3) * (i % 2 ? 1 : -1), true];
  }
  function drawFloat(r) {
    // estante
    ctx.fillStyle = C.wood; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.fillRect(FL.x0 + 8, FL.shelf + 24, FL.x1 - FL.x0 - 16, 8); ctx.strokeRect(FL.x0 + 8, FL.shelf + 24, FL.x1 - FL.x0 - 16, 8);
    // tanque
    const t = phase === 'result' ? 99 : anim ? anim.t : 0;
    ctx.fillStyle = r.salty ? 'rgba(80,190,170,.28)' : 'rgba(60,140,230,.22)'; ctx.fillRect(FL.x0, FL.surface, FL.x1 - FL.x0, FL.bottom - FL.surface);
    ctx.strokeStyle = r.salty ? 'rgba(40,150,130,.7)' : 'rgba(40,110,210,.7)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let x = FL.x0; x <= FL.x1; x += 4) { const y = FL.surface + Math.sin(x / 14 + t * 4) * 1.6; x === FL.x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(FL.x0, FL.surface - 50); ctx.lineTo(FL.x0, FL.bottom); ctx.lineTo(FL.x1, FL.bottom); ctx.lineTo(FL.x1, FL.surface - 50); ctx.stroke();
    ctx.font = mono(10); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'center';
    ctx.fillText(r.salty ? 'VERY SALTY WATER (like the Dead Sea)' : 'FRESH WATER', W / 2, FL.bottom + 22);
    r.items.forEach((k, i) => {
      const [x, y, a, wet] = phase === 'aim' ? [fx(r, i), FL.shelf, 0, false] : floatPos(r, i, t);
      if (wet && anim && phase === 'playing') {                     // salpicadura al entrar
        const te = t - i * 0.12 - Math.sqrt(2 * (FL.surface - FL.shelf) / 1400);
        if (te > 0 && te < 0.6) { ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.5; ctx.globalAlpha = 1 - te / 0.6; ctx.beginPath(); ctx.ellipse(x, FL.surface, 12 + te * 50, 3 + te * 6, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
      }
      drawItem(k, x, y, 40, a);
      const on = mark && mark.includes(i);
      if (phase === 'aim') {
        if (on) { ctx.strokeStyle = C.azul; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 25, 0, Math.PI * 2); ctx.stroke(); label(x, y - 32, 'floats', C.azul); }
        ctx.font = mono(9, 600); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'center';
        const words = FLOAT_NAME[k].split(' '), l1 = words.length > 1 ? words.slice(0, -1).join(' ') : words[0], l2 = words.length > 1 ? words.at(-1) : '';
        ctx.fillText(l1, x, FL.shelf + 46); if (l2) ctx.fillText(l2, x, FL.shelf + 57);
      }
      if (phase === 'result') {
        const ok = on === r.answer.includes(i);
        ctx.font = mono(9, 600); ctx.textAlign = 'center'; ctx.fillStyle = C.ink;
        const ly = r.answer.includes(i) ? FL.surface - 30 : FL.bottom - 46;
        ctx.fillStyle = ok ? C.good : C.bad; ctx.fillText((ok ? '✓ ' : '✗ ') + String(r.dens[i]).replace(/^0/, '0'), x, ly);
      }
    });
    if (phase === 'result') { ctx.font = mono(9); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'center'; ctx.fillText('density in g/cm³ · water ' + r.water.toFixed(2), W / 2, FL.bottom + 36); }
  }

  /* ---------- Gears ---------- */
  const GEAR_LABEL = ['↻ Clockwise · faster', '↻ Clockwise · slower', '↺ Counter-clockwise · faster', '↺ Counter-clockwise · slower'];
  function buildGearChips() {
    const box = $('chips'); box.hidden = false; box.innerHTML = '';
    GEAR_LABEL.forEach((t, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.id = 'chipG' + i; b.setAttribute('aria-pressed', 'false');
      b.textContent = t; b.addEventListener('click', () => { if (phase !== 'aim') return; mark = i; GEAR_LABEL.forEach((_, j) => $('chipG' + j).setAttribute('aria-pressed', j === i ? 'true' : 'false')); ready(); draw(); });
      box.appendChild(b);
    });
  }
  function gearPhases(r) {
    if (r._ph) return r._ph;
    const ph = r.parts.map(() => null); ph[0] = 0.1;
    for (let it = 0; it < r.parts.length; it++) for (const l of r.links) for (const [i, j] of [[l.a, l.b], [l.b, l.a]]) {
      if (ph[i] == null || ph[j] != null) continue;
      if (l.kind === 'mesh') {
        const A = r.parts[i], B = r.parts[j], al = Math.atan2(B.y - A.y, B.x - A.x);
        ph[j] = (al + Math.PI) - Math.PI / B.t + (al - ph[i]) * A.t / B.t;
      } else ph[j] = ph[i] * 0.37 + j;
    }
    return (r._ph = ph);
  }
  function gearShape(p, ang, fill) {
    ctx.save(); ctx.translate(p.x, p.y);
    if (p.kind === 'pulley') {
      ctx.fillStyle = C['ink-2']; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.plate; ctx.beginPath(); ctx.arc(0, 0, p.r * 0.72, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.rotate(ang); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(k * 2.094) * p.r * 0.7, Math.sin(k * 2.094) * p.r * 0.7); ctx.stroke(); }
    } else {
      const n = p.t, pitch = Math.PI * 2 / n, ro = p.r + 2.6, ri = p.r - 2.8;
      ctx.rotate(ang); ctx.fillStyle = fill; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let k = 0; k < n; k++) { const a0 = k * pitch;
        for (const [rr, da] of [[ri, -0.32], [ro, -0.17], [ro, 0.17], [ri, 0.32]]) { const a = a0 + da * pitch; (k || da > -0.3) ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,.12)'; if (p.r > 22) for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(Math.cos(k * Math.PI / 2 + 0.785) * p.r * 0.5, Math.sin(k * Math.PI / 2 + 0.785) * p.r * 0.5, p.r * 0.16, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function belt(A, B, crossed, offset) {
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
    const be = Math.acos(Math.max(-1, Math.min(1, crossed ? (A.r + B.r) / d : (A.r - B.r) / d)));
    ctx.save(); ctx.strokeStyle = C.ink; ctx.globalAlpha = 0.85; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.setLineDash([10, 5]); ctx.lineDashOffset = -offset;
    for (const sg of [1, -1]) {
      const a = th + sg * be, pa = [A.x + A.r * Math.cos(a), A.y + A.r * Math.sin(a)];
      const b = crossed ? a + Math.PI : a, pb = [B.x + B.r * Math.cos(b), B.y + B.r * Math.sin(b)];
      ctx.beginPath(); ctx.moveTo(...pa); ctx.lineTo(...pb); ctx.stroke();
    }
    ctx.setLineDash([]); ctx.lineWidth = 4; for (const P of [A, B]) { ctx.beginPath(); ctx.arc(P.x, P.y, P.r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  function drawGears(r) {
    const ph = gearPhases(r), t = phase === 'result' ? 3.2 : anim ? anim.t : 0;
    const w = r.w || r.parts.map(() => 0), om = Math.PI;      // el primero: media vuelta por segundo
    const angOf = (i) => ph[i] + (phase === 'aim' ? 0 : w[i] * om * t);
    const last = r.parts.length - 1;
    // centrar y ampliar el mecanismo para que llene la escena
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    r.parts.forEach(p => { bx0 = Math.min(bx0, p.x - p.r - 14); bx1 = Math.max(bx1, p.x + p.r + 14); by0 = Math.min(by0, p.y - p.r - 44); by1 = Math.max(by1, p.y + p.r + 40); });
    const Z = Math.min(1.45, 380 / (bx1 - bx0), 470 / (by1 - by0));
    const mx = (bx0 + bx1) / 2, my = (by0 + by1) / 2, scr = (x, y) => [W / 2 + (x - mx) * Z, H / 2 - 18 + (y - my) * Z];
    ctx.save(); ctx.translate(W / 2, H / 2 - 18); ctx.scale(Z, Z); ctx.translate(-mx, -my);
    const order = r.parts.map((p, i) => i).sort((a, b) => (r.parts[a].front ? 1 : 0) - (r.parts[b].front ? 1 : 0) || r.parts[b].r - r.parts[a].r);
    const fillOf = (i) => i === 0 ? C.azul : i === last ? C.coral : r.parts[i].front ? C.violeta : C.mostaza;
    // primero los de atrás, luego las correas, luego los de delante
    order.filter(i => !r.parts[i].front).forEach(i => gearShape(r.parts[i], angOf(i), fillOf(i)));
    r.links.filter(l => l.kind === 'belt').forEach(l => belt(r.parts[l.a], r.parts[l.b], l.crossed, angOf(l.a) * r.parts[l.a].r));
    r.links.filter(l => l.kind === 'belt').forEach(l => { gearShape(r.parts[l.a], angOf(l.a)); gearShape(r.parts[l.b], angOf(l.b)); });
    order.filter(i => r.parts[i].front).forEach(i => gearShape(r.parts[i], angOf(i), fillOf(i)));
    if (phase === 'playing' && anim && !reduce) {
      // estelas de giro alrededor de cada rueda
      ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 2;
      r.parts.forEach((p, i) => { if (!w[i]) return; const a = angOf(i), sg = Math.sign(w[i]), len = Math.min(0.9, 0.35 * Math.abs(w[i]) + 0.2);
        for (const q of [0, Math.PI]) { ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 6, a + q - sg * len, a + q, sg < 0); ctx.stroke(); } });
      ctx.restore();
      // chispas donde engranan dos ruedas dentadas
      r.links.forEach(l => { if (l.kind === 'belt' || Math.random() > 0.25) return; const A = r.parts[l.a], B = r.parts[l.b], d = Math.hypot(B.x - A.x, B.y - A.y) || 1;
        const cx = A.x + (B.x - A.x) * A.r / d, cy = A.y + (B.y - A.y) * A.r / d;
        const [sx, sy] = scr(cx, cy); wspawn({ kind: 'dot', x: sx, y: sy, vx: (Math.random() - 0.5) * 80, vy: -40 - Math.random() * 60, r: 1.4, col: C.mostaza, life: 0.35, g: 400 }); });
    }
    // flecha del primero
    const p0 = r.parts[0];
    ctx.strokeStyle = C.azul; ctx.lineWidth = 3; ctx.lineCap = 'round'; const R0 = p0.r + 12;
    ctx.beginPath(); ctx.arc(p0.x, p0.y, R0, -2.4, -0.9); ctx.stroke();
    const ea = -0.9; ctx.fillStyle = C.azul; ctx.beginPath(); ctx.moveTo(p0.x + Math.cos(ea) * R0 + 6, p0.y + Math.sin(ea) * R0 + 3); ctx.lineTo(p0.x + Math.cos(ea) * R0 - 5, p0.y + Math.sin(ea) * R0 - 6); ctx.lineTo(p0.x + Math.cos(ea) * R0 - 4, p0.y + Math.sin(ea) * R0 + 7); ctx.closePath(); ctx.fill();
    const startAt = [p0.x, p0.y - R0 - 12];
    // bandera del último
    const pl = r.parts[last];
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(pl.x, pl.y); ctx.lineTo(pl.x, pl.y - pl.r - 26); ctx.stroke();
    { // bandera: ondea mientras giran
      const fy = pl.y - pl.r - 26, wv = phase === 'playing' && anim && !reduce ? anim.t : 0;
      ctx.fillStyle = C.coral; ctx.beginPath(); ctx.moveTo(pl.x, fy);
      for (let q = 1; q <= 6; q++) { const x = pl.x + q * 3.6, y = fy + q * 1 + (wv ? Math.sin(wv * 12 - q * 0.9) * q * 0.45 : 0); ctx.lineTo(x, y); }
      for (let q = 6; q >= 1; q--) { const x = pl.x + q * 3.6, y = fy + 12 - q * 1 + (wv ? Math.sin(wv * 12 - q * 0.9) * q * 0.45 : 0); ctx.lineTo(x, y); }
      ctx.lineTo(pl.x, fy + 12); ctx.closePath(); ctx.fill();
    }
    // marca giratoria en el último para ver el sentido
    ctx.save(); ctx.translate(pl.x, pl.y); ctx.rotate(angOf(last)); ctx.fillStyle = '#fff'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(pl.r * 0.55, 0, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    // dientes de cada engranaje
    ctx.font = mono(9, 600); ctx.textAlign = 'center';
    r.parts.forEach((p, i) => { if (p.kind !== 'gear' || i === 0) return; const yy = p.front ? p.y + 4 : p.y + p.r * 0.5 + 4; ctx.fillStyle = p.front ? '#fff' : C.ink; if (p.r > 20 || p.front) ctx.fillText(String(p.t), p.x, yy); });
    ctx.restore();
    label(...scr(...startAt), 'START · ' + p0.t + ' teeth', C.azul);
    const [lx, ly] = scr(pl.x, pl.y + pl.r + 4);
    if (phase === 'result') {
      const wl = r.w[last];
      label(lx, Math.min(H - 14, ly + 20), (wl > 0 ? '↻ clockwise' : '↺ counter-clockwise') + ' · ' + Math.abs(wl).toFixed(2) + '× speed', C.coral);
    } else if (mark != null && phase !== 'aim') label(lx, Math.min(H - 14, ly + 20), GEAR_LABEL[mark].replace('Counter-clockwise', 'CCW').replace('Clockwise', 'CW'), C.azul);
    { const [gx, gy] = scr(pl.x, pl.y); r._gz = { x: gx, y: gy, rad: pl.r * Z }; }
    drawGearPick(r);
  }


  /* ---------- Bridge ---------- */
  const BR = { rb: 9, v: 210, g: 980 };
  function bridgeAngle(r, L) {
    const dy = r.yb - r.ya, ang = (px, py) => Math.atan2(px - r.xa, r.ya - py);
    if (dy < 0) {                                                                 // destino más alto
      const gap = r.xb - r.xa, thB = ang(r.xb, r.yb);
      if (L >= Math.hypot(gap, -dy) - 0.01) return { th: thB, ok: L >= r.lo - 0.01 && L <= r.hi + 0.01 };   // apoyada en la esquina
      if (L >= gap) return { th: Math.asin(gap / L), ok: false, wall: true };      // apoyada en la pared
      return { th: Math.PI, ok: false };
    }
    if (L >= r.lo - 0.01 && L <= r.hi + 0.01) return { th: Math.acos(Math.max(-1, Math.min(1, -dy / L))), ok: true };
    if (L > r.hi) return { th: ang(r.xc, r.yb), ok: false };                       // se apoya en la esquina lejana
    // corta: como el destino nunca está más alto, la punta no llega a tocar nada y la tabla cuelga en el vacío
    return { th: Math.PI, ok: false };
  }
  function bridgeFrames(r, L) {
    const { th: thL, ok, wall } = bridgeAngle(r, L), rb = BR.rb, out = [];
    const Tf = 0.45 + 0.2 * thL / Math.PI, dt = 1 / 60;
    const dir = [Math.sin(thL), -Math.cos(thL)], nrm = [-Math.cos(thL), -Math.sin(thL)];
    const hx = r.xa, hy = r.ya, steep = thL > 2.2;
    // recorrido de la canica: plataforma → tabla → (destino o caída)
    let bx = r.xa - 34, by = r.ya - rb, spin = 0, mode = 'wait', u = 0, vx = 0, vy = 0, t = 0, stop = null;
    for (let k = 0; k < 60 * 9; k++, t += dt) {
      const th = t < Tf ? thL * (t / Tf) ** 2 : thL;
      if (mode === 'wait' && t >= Tf + 0.25) mode = 'top';
      if (mode === 'top') {
        bx += BR.v * dt; spin += BR.v * dt / rb;
        if (bx >= hx) { bx = hx; if (steep) { mode = 'fall'; vx = BR.v * 0.6; vy = 0; } else { mode = 'plank'; u = 0; } }
      } else if (mode === 'plank') {
        const sp = BR.v + Math.max(0, -Math.cos(thL)) * 180;           // cuesta abajo va algo más rápida
        u += sp * dt; spin += sp * dt / rb;
        if (u >= L) {
          u = L;
          if (ok) { mode = 'land'; stop = (r.xb + r.xc) / 2; vy = 0; }
          else { mode = 'fall'; vx = wall ? -15 : dir[0] * sp; vy = wall ? 0 : dir[1] * sp; }
        }
        bx = hx + dir[0] * u + nrm[0] * rb; by = hy + dir[1] * u + nrm[1] * rb;
      } else if (mode === 'land') {
        if (by < r.yb - rb - 0.5) { vy += BR.g * dt; by = Math.min(r.yb - rb, by + vy * dt); out.push([th, bx, by, spin]); continue; }   // cae desde la punta
        by = r.yb - rb; const step = Math.sign(stop - bx) * Math.min(Math.abs(stop - bx), BR.v * 0.7 * dt); bx += step; spin += step / rb;
        if (Math.abs(stop - bx) < 0.5) { mode = 'done'; stop = t; }
      } else if (mode === 'fall') {
        vy += BR.g * dt; bx += vx * dt; by += vy * dt; spin += 0.25;
        if (by > 660) { mode = 'done'; stop = t; }
      } else if (mode === 'done' && t - stop > 0.5) break;
      out.push([th, bx, by, spin]);
    }
    return { frames: out, ok, th: thL };
  }
  function aimBridge(r, x, y) { mark = Math.max(10, Math.min(r.ya - 20, r.ya - y)); return true; }
  function drawBridge(r) {
    const rb = BR.rb;
    // vacío
    const grd = ctx.createLinearGradient(0, 380, 0, H); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = grd; ctx.fillRect(0, 380, W, H - 380);
    // plataformas
    const pillar = (x0, x1, y) => { ctx.fillStyle = C.ink; ctx.fillRect(x0, y, x1 - x0, H - y + 2); ctx.fillStyle = C.wood; ctx.fillRect(x0, y, x1 - x0, 6); };
    pillar(-2, r.xa, r.ya); pillar(r.xb, r.xc, r.yb);
    ctx.fillStyle = C.coral; ctx.fillRect((r.xb + r.xc) / 2 - 4, r.yb - 1, 8, 4);
    const S = phase === 'aim' ? null : (r.sim || (r.sim = bridgeFrames(r, mark)));
    const fi = !S ? 0 : phase === 'result' || !anim ? S.frames.length - 1 : Math.max(0, Math.min(S.frames.length - 1, Math.floor(anim.t * 60) || 0));
    const f = S ? S.frames[fi] : null;
    // tabla ideal (resultado)
    if (phase === 'result') {
      const cx = (r.xb + r.xc) / 2, ti = bridgeAngle(r, r.answer).th;
      ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = C.coral; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r.xa, r.ya); ctx.lineTo(r.xa + r.answer * Math.sin(ti), r.ya - r.answer * Math.cos(ti)); ctx.stroke(); ctx.restore();
      label(Math.min(W - 70, cx + 10), r.yb + 40, 'perfect ' + cm(r.answer) + ' cm', C.coral);
    }
    // tabla (rebota al terminar de caer)
    const L = mark ?? 0;
    let wob = 0;
    if (S) {
      if (r._kf == null) r._kf = S.frames.findIndex(q => Math.abs(q[0] - S.th) < 1e-9);
      if (r._kf >= 0 && fi >= r._kf) {
        const age = (fi - r._kf) / 60; if (phase === 'playing') wob = 0.07 * Math.exp(-7 * age) * Math.sin(30 * age);
        if (phase === 'playing' && once('slam')) { const tx = r.xa + L * Math.sin(S.th), ty = r.ya - L * Math.cos(S.th); JU()?.sfx.thud(0.7); burst(tx, ty, 0, -1, { n: 8, sp: 90, cols: [C.wood, C.ink] }); }
      }
    }
    if (L > 0 || phase !== 'aim') {
      const th = (f ? f[0] : 0) + wob;
      ctx.save(); ctx.translate(r.xa, r.ya); ctx.rotate(th);
      ctx.fillStyle = C.wood; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6; roundRect(-6, -L, 6, L, 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = C.ink; ctx.globalAlpha = 0.2; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-3, -L + 4); ctx.lineTo(-3, -4); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.restore();
    }
    if (phase === 'aim') {
      if (mark == null) {
        ctx.save(); ctx.setLineDash([4, 5]); ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r.xa - 3, r.ya); ctx.lineTo(r.xa - 3, r.ya - 70); ctx.stroke(); ctx.restore();
        arrow(r.xa - 3, r.ya - 40, r.xa - 3, r.ya - 90, C.azul, 2.5);
        ctx.font = mono(11); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'left'; ctx.fillText('drag up to grow the plank', Math.max(8, r.xa - 60), r.ya - 104);
      }
      drawSkin(ctx, r.xa - 34, r.ya - rb, rb, skin, 0);
    } else rubberBall(r, 'b' + mark, S.frames.length, (k) => [S.frames[k][1], S.frames[k][2]], fi, rb, f[3], null);
    if (phase === 'result' && mark != null) label(Math.max(60, r.xa - 10), r.ya - 30, 'you ' + cm(mark) + ' cm', C.azul);
  }


  /* =================== Seis experimentos más =================== */
  const lastN = () => day.rounds.length - 1;
  function floorRuler(fy) {
    ctx.fillStyle = C.paper; ctx.fillRect(0, fy, W, H - fy);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(W, fy); ctx.stroke();
    ctx.lineWidth = 1; ctx.fillStyle = C['ink-2']; ctx.font = mono(10); ctx.textAlign = 'center';
    for (let u = 0; u <= 100; u += 2.5) { const x = u * 4, big = u % 10 === 0, mid = u % 5 === 0;
      ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.moveTo(x, fy); ctx.lineTo(x, fy + (big ? 12 : mid ? 8 : 4)); ctx.stroke();
      if (big && u > 0 && u < 100) ctx.fillText(String(u), x, fy + 25); }
  }
  function floorMark(fy) {
    if (mark == null) return;
    ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = C.azul; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(mark, 70); ctx.lineTo(mark, fy); ctx.stroke(); ctx.restore();
    ctx.fillStyle = C.azul; ctx.beginPath(); ctx.moveTo(mark, fy - 1); ctx.lineTo(mark - 7, fy - 13); ctx.lineTo(mark + 7, fy - 13); ctx.closePath(); ctx.fill();
    label(mark, fy - 22, 'you ' + (mark / 4).toFixed(0), C.azul);
  }
  const frameAt = (fr, mult = 1) => !fr ? 0 : phase === 'result' || !anim ? fr.length - 1 : Math.max(0, Math.min(fr.length - 1, Math.floor(anim.t * 60 * mult) || 0));

  /* ---------- Orbit ---------- */
  const PCOL = (c) => C[c] || C.coral;
  function pickPlanet(r, x, y) { let best = -1, bd = Infinity; r.planets.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < p.r + 14 && d < bd) { bd = d; best = i; } }); return best; }
  function drawOrbit(r) {
    const { x0, y0, x1, y1 } = LROOM;
    ctx.fillStyle = '#0b1120'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = '#fff';
    for (let k = 0; k < 70; k++) { const sx = x0 + ((k * 97) % 353), sy = y0 + ((k * 211) % 460); ctx.globalAlpha = 0.25 + ((k * 13) % 10) / 20; ctx.fillRect(sx, sy, k % 7 === 0 ? 2 : 1.2, k % 7 === 0 ? 2 : 1.2); }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.strokeRect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6);
    ctx.font = mono(10); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'center'; ctx.fillText('bigger planet = stronger gravity', W / 2, y1 + 28);
    r.planets.forEach((p, i) => {
      const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.1, p.x, p.y, p.r); g.addColorStop(0, '#fff'); g.addColorStop(0.25, PCOL(p.c)); g.addColorStop(1, '#111827');
      ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      if (p.r > 26) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.6, p.r * 0.45, -0.35, 0, Math.PI * 2); ctx.stroke(); }
      if (Array.isArray(mark) && mark.length === 1 && mark[0] === i && phase !== 'playing') { ctx.strokeStyle = C.azul; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 8, 0, Math.PI * 2); ctx.stroke(); label(p.x, p.y - p.r - 16, 'you', C.azul); }
    });
    const [sx, sy] = r.start;
    if (phase === 'aim') {
      const sp = Math.hypot(r.vel[0], r.vel[1]), ux = r.vel[0] / sp, uy = r.vel[1] / sp;
      arrow(sx + ux * 10, sy + uy * 10, sx + ux * (30 + sp * 0.18), sy + uy * (30 + sp * 0.18), '#ffd166', 2.5);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      const fi = frameAt(r.frames);
      ctx.lineCap = 'round';
      for (let k = Math.max(1, fi - (phase === 'result' ? r.frames.length : 40)); k <= fi; k++) {
        ctx.globalAlpha = phase === 'result' ? 0.45 : (k - (fi - 40)) / 40 * 0.8; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(...r.frames[k - 1]); ctx.lineTo(...r.frames[k]); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const [cx, cy] = r.frames[fi];
      ctx.save(); ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 14; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      if (phase === 'result') {
        if (r.crash >= 0) { const p = r.planets[r.crash]; ctx.strokeStyle = C.coral; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 12, 0, Math.PI * 2); ctx.stroke(); label(p.x, p.y + p.r + 26, 'crashed here!', C.coral); }
        else { const [ex, ey] = r.end; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; for (const rr of [9, 15]) { ctx.beginPath(); ctx.arc(ex, ey, rr, 0, Math.PI * 2); ctx.stroke(); } label(ex < x0 + 5 ? ex + 50 : ex > x1 - 5 ? ex - 50 : ex, ey < y0 + 5 ? ey - 16 : ey > y1 - 5 ? ey + 30 : ey - 18, 'left here', C.coral); }
      }
    }
    if (Array.isArray(mark) && mark.length === 2) {
      const [mx, my] = mark; ctx.strokeStyle = C.azul; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(mx, my, 9, 0, Math.PI * 2); ctx.stroke();
      if (phase !== 'result') label(mx < x0 + 5 ? mx + 34 : mx > x1 - 5 ? mx - 34 : mx, my < y0 + 5 ? my - 16 : my > y1 - 5 ? my + 30 : my + 4, 'you', C.azul);
    }
  }

  /* ---------- Magnets ---------- */
  function pickMagnet(r, x, y) { let best = -1, bd = Infinity; r.mags.forEach((m, i) => { const d = Math.hypot(m.x - x, m.y - y); if (d < m.r + 22 && d < bd) { bd = d; best = i; } }); return best; }
  function drawMagnet(r) {
    const T = { x0: 30, y0: 90, x1: 370, y1: 520 };
    ctx.fillStyle = C.ink; roundRect(T.x0 - 10, T.y0 - 10, T.x1 - T.x0 + 20, T.y1 - T.y0 + 20, 12); ctx.fill();
    ctx.fillStyle = '#e8e2d4'; ctx.fillRect(T.x0, T.y0, T.x1 - T.x0, T.y1 - T.y0);
    ctx.font = mono(10); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'center'; ctx.fillText('pull = strength ÷ distance²', W / 2, T.y1 + 32);
    const ft = phase === 'playing' && anim ? anim.t : 0;
    r.mags.forEach((m, i) => {
      // ondas de campo: en la partida fluyen hacia el imán, más rápido cuanto más fuerte
      const span = (m.s + 1) * 14;
      ctx.lineWidth = 1.5;
      for (let k = 1; k <= m.s + 1; k++) {
        const o = ((k * 14 - ft * 22 * m.s) % span + span) % span, rr = m.r + 6 + o;
        ctx.strokeStyle = 'rgba(200,40,40,' + (0.24 * (1 - o / span) + 0.05).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(m.x, m.y, rr, 0, Math.PI * 2); ctx.stroke();
      }
      const tw = since('mg' + i), shk = tw < 0.5 ? Math.sin(55 * tw) * 3 * Math.exp(-8 * tw) : 0;
      ctx.save(); ctx.translate(m.x + shk, m.y);
      ctx.fillStyle = '#d62828'; ctx.beginPath(); ctx.arc(0, 0, m.r, Math.PI / 2, Math.PI * 1.5); ctx.fill();
      ctx.fillStyle = '#2c68d0'; ctx.beginPath(); ctx.arc(0, 0, m.r, -Math.PI / 2, Math.PI / 2); ctx.fill();
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, m.r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '800 ' + (11 + m.s * 3) + 'px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('×' + m.s, 0, 5 + m.s);
      ctx.restore();
      if (mark === i && phase !== 'playing') { ctx.strokeStyle = C.azul; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(m.x, m.y, m.r + 9, 0, Math.PI * 2); ctx.stroke(); label(m.x, m.y - m.r - 18, 'you', C.azul); }
      if (phase === 'result' && r.win === i) { ctx.strokeStyle = C.coral; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(m.x, m.y, m.r + 14, 0, Math.PI * 2); ctx.stroke(); label(m.x, m.y + m.r + 30, 'grabbed it!', C.coral); }
    });
    const fi = phase === 'aim' ? 0 : frameAt(r.frames);
    const [bx, by] = phase === 'aim' ? r.start : r.frames[fi];
    if (phase !== 'aim') { ctx.save(); ctx.setLineDash([2, 5]); ctx.strokeStyle = C.ink; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.5; ctx.beginPath(); r.frames.slice(0, fi + 1).forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.restore(); }
    let def = null;
    if (phase !== 'aim') {
      const get = (k) => r.frames[k], imps = impactsOf(r, 'm', r.frames.length, get);
      vidaTrack('m', imps, get, fi, 9, () => { hit('mg' + r.win, 0.5); JU()?.sfx.clank(); }, { sound: false, cols: [C.mostaza, '#9aa6b2'] });
      def = rubberAt(imps, get, r.frames.length, fi);
    }
    ctx.save(); ctx.translate(bx, by); applyDef(ctx, def, 9); ctx.translate(-bx, -by);
    const g = ctx.createRadialGradient(bx - 3, by - 3, 1, bx, by, 9); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#9aa6b2'); g.addColorStop(1, '#3c4652');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
    if (phase === 'aim') label(bx, by - 22, 'steel ball', C['ink-2']);
  }

  /* ---------- Pour ---------- */
  const GL = (i) => String.fromCharCode(65 + i);
  function pipePath(r, p) {
    const a = r.glasses[p.from], b = r.glasses[p.to], sx = a.x + p.side * a.w / 2, sy = a.y - p.h;
    const ex = b.x + (b.x > sx ? -1 : 1) * Math.min(8, b.w / 4), top = b.y - b.h - 10;
    return [[sx, sy], [ex, sy], [ex, top]];
  }
  function pickGlass(r, x, y) { let best = -1; r.glasses.forEach((g, i) => { if (x > g.x - g.w / 2 - 10 && x < g.x + g.w / 2 + 10 && y > g.y - g.h - 14 && y < g.y + 22) best = i; }); return best; }
  function drawPour(r) {
    const fr = r.frames ? r.frames[frameAt(r.frames, r.speed || 1)] : null, levels = fr ? fr.slice(0, r.glasses.length) : r.glasses.map(() => 0), flowing = fr ? fr[r.glasses.length] : [];
    const G0 = r.glasses[0], tapY = G0.y - G0.h - 46;
    // grifo
    ctx.fillStyle = '#9aa6b2'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    roundRect(G0.x - 60, tapY - 20, 66, 16, 4); ctx.fill(); ctx.stroke(); roundRect(G0.x - 4, tapY - 20, 14, 26, 3); ctx.fill(); ctx.stroke();
    if (phase !== 'aim') { ctx.fillStyle = 'rgba(60,140,230,.75)'; ctx.fillRect(G0.x, tapY + 6, 5, G0.y - tapY - 6 - levels[0]); }
    // tuberías
    r.pipes.forEach((p, k) => {
      const pts = pipePath(r, p);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = C.ink; ctx.lineWidth = 9; ctx.beginPath(); pts.forEach((q, j) => j ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke();
      ctx.strokeStyle = '#c9d1d9'; ctx.lineWidth = 5; ctx.beginPath(); pts.forEach((q, j) => j ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke();
      if (flowing.includes(k)) {
        ctx.strokeStyle = 'rgba(60,140,230,.9)'; ctx.lineWidth = 3.5; ctx.beginPath(); pts.forEach((q, j) => j ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke();
        const b = r.glasses[p.to], [ex, ey] = pts[2]; ctx.fillStyle = 'rgba(60,140,230,.75)'; ctx.fillRect(ex - 2, ey, 4, Math.max(0, b.y - ey - levels[p.to]));
      }
      if (p.closed) { const [x, y] = pts[0]; const cx = x + p.side * 12; ctx.strokeStyle = '#d62828'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(cx - 6, y - 6); ctx.lineTo(cx + 6, y + 6); ctx.moveTo(cx + 6, y - 6); ctx.lineTo(cx - 6, y + 6); ctx.stroke(); }
    });
    // vasos
    r.glasses.forEach((g, i) => {
      const lx = g.x - g.w / 2, ty = g.y - g.h;
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(lx, ty, g.w, g.h);
      if (levels[i] > 0) { ctx.fillStyle = 'rgba(60,140,230,.55)'; ctx.fillRect(lx, g.y - levels[i], g.w, levels[i]); }
      ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lx, ty); ctx.lineTo(lx, g.y); ctx.lineTo(lx + g.w, g.y); ctx.lineTo(lx + g.w, ty); ctx.stroke();
      ctx.fillStyle = C.ink; ctx.font = '800 15px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(GL(i), g.x, g.y + 18);
      if (mark === i && phase !== 'playing') { ctx.strokeStyle = C.azul; ctx.lineWidth = 3; roundRect(lx - 6, ty - 6, g.w + 12, g.h + 12, 6); ctx.stroke(); }
      if (phase === 'result' && r.first === i) { ctx.strokeStyle = C.coral; ctx.lineWidth = 3.5; roundRect(lx - 9, ty - 9, g.w + 18, g.h + 18, 8); ctx.stroke(); label(g.x, ty - 20, 'full first!', C.coral); }
    });
  }

  /* ---------- Pulleys ---------- */
  const PUL_LABEL = [['⬅ Left goes down', -1], ['Right goes down ➡', 1], ['⚖ Stays balanced', 0]];
  function buildPulleyChips() {
    const box = $('chips'); box.hidden = false; box.innerHTML = '';
    PUL_LABEL.forEach(([t, v], i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.id = 'chipP' + i; b.setAttribute('aria-pressed', 'false'); b.textContent = t;
      b.addEventListener('click', () => { if (phase !== 'aim') return; mark = v; PUL_LABEL.forEach((_, j) => $('chipP' + j).setAttribute('aria-pressed', j === i ? 'true' : 'false')); ready(); draw(); });
      box.appendChild(b);
    });
  }
  function drawPulley(r) {
    const t = phase === 'result' ? 1 : phase === 'playing' && anim ? Math.min(1, anim.t / 1.6) : 0;
    // llegan con un rebote, como si colgaran de un muelle
    const tp = phase === 'playing' && anim ? anim.t : 9, e = phase === 'aim' ? 0 : reduce ? 1 : 1 - Math.exp(-3.4 * tp) * (Math.cos(6.5 * tp) + 0.52 * Math.sin(6.5 * tp));
    const sway = phase === 'playing' && !reduce ? Math.sin(tp * 6) * 0.07 * Math.exp(-1.8 * tp) : 0;
    const dir = phase === 'aim' ? 0 : r.answer, travel = 70;
    ctx.fillStyle = C.ink; ctx.fillRect(30, 84, 340, 12);
    for (let x = 36; x < 370; x += 14) { ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, 84); ctx.lineTo(x - 8, 76); ctx.stroke(); }
    const pc = [200, 128], pr = 20;
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(200, 96); ctx.lineTo(200, 128); ctx.stroke();
    const side = (s, sgn) => {
      const a = s.a, x = 200 + sgn * 110, down = dir === 0 ? Math.sin((anim ? anim.t : 0) * 12) * 2 * (1 - t) : (dir === sgn ? 1 : -1) * travel * e / a;
      const blockY = 300 + down, w = 18 + a * 12;
      // cuerda principal desde la polea central
      ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(200 + sgn * pr, 128); ctx.lineTo(x - (a > 1 ? sgn * 0 : 0) + (a > 1 ? -(a - 1) * 6 : 0), a > 1 ? 160 : 160); ctx.stroke();
      if (a === 1) { ctx.beginPath(); ctx.moveTo(x, 160); ctx.lineTo(x, blockY); ctx.stroke(); }
      else {
        // polipasto: bloque fijo arriba y bloque móvil abajo, unidos por "a" tramos de cuerda
        ctx.fillStyle = '#9aa6b2'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; roundRect(x - w / 2, 160, w, 16, 5); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, 96); ctx.lineTo(x, 160); ctx.stroke();
        ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 2.5;
        for (let k = 0; k < a; k++) { const rx = x - (a - 1) * 6 + k * 12; ctx.beginPath(); ctx.moveTo(rx, 176); ctx.lineTo(rx, blockY - 8); ctx.stroke(); }
        ctx.fillStyle = '#9aa6b2'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; roundRect(x - w / 2, blockY - 10, w, 16, 5); ctx.fill(); ctx.stroke();
        label(x + sgn * (w / 2 + 34), 240 + down / 2, a + ' ropes', C.azul);
      }
      // gancho y peso
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, blockY + 6); ctx.lineTo(x, blockY + 22); ctx.stroke();
      const bs = 36 + s.m * 3.2;
      ctx.save(); ctx.translate(x, blockY + 22); ctx.rotate(sway * sgn); ctx.translate(-x, -(blockY + 22));
      ctx.fillStyle = C['ink-2']; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; roundRect(x - bs / 2, blockY + 22, bs, bs, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '800 ' + Math.round(14 + s.m) + 'px "Bricolage Grotesque", system-ui, sans-serif'; ctx.fillText(s.m + ' kg', x, blockY + 22 + bs / 2 + 6);
      ctx.restore();
      if (a === 1) label(x + sgn * 40, 240 + down / 2, '1 rope', C.azul);
    };
    // polea central
    side(r.left, -1); side(r.right, 1);
    ctx.fillStyle = '#c9d1d9'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(pc[0], pc[1], pr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    { // radios que giran con la cuerda
      const rot = dir * travel * e / pr * 0.5; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6;
      for (let q = 0; q < 3; q++) { const a = rot + q * Math.PI * 2 / 3; ctx.beginPath(); ctx.moveTo(pc[0], pc[1]); ctx.lineTo(pc[0] + Math.cos(a) * (pr - 3), pc[1] + Math.sin(a) * (pr - 3)); ctx.stroke(); }
    }
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(pc[0], pc[1], 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.paper; ctx.fillRect(0, 556, W, H - 556); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, 556); ctx.lineTo(W, 556); ctx.stroke();
    if (phase === 'result') label(200, 520, r.answer === 0 ? 'balanced: it doesn’t move' : (r.answer < 0 ? 'left' : 'right') + ' side goes down', C.coral);
    drawPulleyPick(r);
  }

  /* ---------- Swing (cut the rope) ---------- */
  function drawSwing(r) {
    const fy = SWING_FLOOR;
    floorRuler(fy);
    if (r.step) { ctx.fillStyle = C.wood; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.fillRect(r.step.x0, r.step.y, r.step.x1 - r.step.x0, fy - r.step.y); ctx.strokeRect(r.step.x0, r.step.y, r.step.x1 - r.step.x0, fy - r.step.y); }
    // soporte
    ctx.fillStyle = C.ink; ctx.fillRect(r.px - 30, r.py - 10, 60, 8);
    ctx.beginPath(); ctx.arc(r.px, r.py, 4, 0, Math.PI * 2); ctx.fill();
    // arco del recorrido y tijeras
    const P = (th) => [r.px + r.L * Math.sin(th), r.py + r.L * Math.cos(th)];
    ctx.save(); ctx.setLineDash([3, 5]); ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let k = 0; k <= 40; k++) { const th = r.th0 + (r.thc - r.th0) * k / 40, [x, y] = P(th); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); ctx.restore();
    const [cx, cy] = P(r.thc);
    const fi = phase === 'aim' ? -1 : frameAt(r.frames);
    const f = fi < 0 ? [...P(r.th0), 1] : r.frames[fi];
    if (f[2] === 1) { ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(r.px, r.py); ctx.lineTo(f[0], f[1]); ctx.stroke(); }
    let snipAge = 9;
    if (fi >= 0 && f[2] !== 1) {
      // el trozo de cuerda que queda colgando se balancea hasta pararse
      const ci = r.cutIdx ?? r.frames.findIndex(q => q[2] !== 1), age = Math.max(0, (fi - ci) / 60); snipAge = age;
      const th = r.thc * Math.exp(-2.2 * age) * Math.cos(7 * age), Ls = r.L * 0.55, ex = r.px + Ls * Math.sin(th), ey = r.py + Ls * Math.cos(th);
      ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(r.px, r.py); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.lineWidth = 1.2; for (const o of [-3, 0, 3]) { ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + o + Math.sin(th) * 4, ey + 5); ctx.stroke(); }
      if (phase === 'playing' && once('cut')) { JU()?.sfx.snip(); burst(cx, cy, 0, -1, { n: 8, sp: 90, cols: [C.mostaza, '#8a6d3b'], ring: false, g: 300 }); }
    }
    const sc = 1 + 0.5 * Math.exp(-9 * snipAge);
    ctx.save(); ctx.translate(cx + Math.cos(r.thc) * 22 * (r.thc >= 0 ? 1 : -1), cy - 8); ctx.scale(sc, sc);
    ctx.font = '22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('✂️', 0, 0); ctx.restore();
    label(cx, cy + 30, 'cut here', C['ink-2']);
    if (phase !== 'aim') trail(r.frames, fi, C.coral);
    floorMark(fy);
    if (phase === 'result') {
      const x = r.impactX, y = r.impactY;
      ctx.strokeStyle = C.coral; ctx.lineWidth = 2; for (const rr of [16, 26]) { ctx.globalAlpha = rr === 16 ? 0.6 : 0.3; ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.3, 0, Math.PI, 0); ctx.stroke(); }
      ctx.globalAlpha = 1; label(x, fy + 40, 'landed ' + (x / 4).toFixed(0), C.coral);
    }
    // retos antiguos en los que la bola empieza fuera de la lámina: se señala por dónde está
    if (f[2] === 1 && (f[0] < 4 || f[0] > W - 4)) {
      const d = f[0] < 4 ? -1 : 1, ex = d < 0 ? 0 : W;
      ctx.save(); ctx.globalAlpha = 0.55; drawSkin(ctx, ex - d * 30, f[1], 10, skin, 0); ctx.restore();
      arrow(ex - d * 16, f[1], ex - d * 3, f[1], C.coral, 2);
      if (phase === 'aim') label(ex - d * 46, f[1] - 24, 'ball starts out here', C.coral);
    }
    if (fi < 0) drawSkin(ctx, f[0], f[1], 10, skin, 0);
    else rubberBall(r, 's', r.frames.length, (k) => r.frames[k], fi, 10, fi * 0.2, null);
  }
  const SWING_FLOOR = 556;

  /* ---------- Cannon shot: cañón de muelle con diana (retos desde el 28 oct 2026) ---------- */
  // Misma fórmula que cannonLand y CANNON_RINGS en scoring.js, que es con la que puntúa el servidor.
  const CN = { G: 980, ground: 556, rb: 9, barrel: 92, rings: [8, 19.5, 35.7, 63.5] };
  function cannonPath(r, pull) {
    const v = r.k * pull, vx = v * Math.cos(r.ang), vy = v * Math.sin(r.ang), h = CN.ground - CN.rb - r.ly;
    const T = (vy + Math.sqrt(vy * vy + 2 * CN.G * h)) / CN.G, pts = [];
    for (let t = 0; t < T; t += 1 / 60) pts.push([r.lx + vx * t, r.ly - vy * t + CN.G * t * t / 2]);
    const land = [r.lx + vx * T, CN.ground - CN.rb]; pts.push(land);
    for (let k = 0; k < 20; k++) pts.push(land);
    return { pts, land: land[0], into: false };
  }
  // La bola se ve dentro del cañón: al tirar hacia atrás se mete y comprime el muelle.
  const ballBack = (pull) => 10 + pull;
  function drawTarget(cx, y) {
    const cols = [C.plate, C.coral, C.plate, C.coral];
    for (let i = CN.rings.length - 1; i >= 0; i--) {
      const rx = CN.rings[i]; ctx.beginPath(); ctx.ellipse(cx, y, rx, Math.max(3, rx * 0.24), 0, 0, Math.PI * 2);
      ctx.fillStyle = cols[CN.rings.length - 1 - i] || C.coral; ctx.fill();
      ctx.strokeStyle = C.ink; ctx.lineWidth = i === CN.rings.length - 1 ? 2.5 : 1.2; ctx.stroke();
    }
    // banderín en el centro para que se vea dónde está el blanco
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx, y - 34); ctx.stroke();
    ctx.fillStyle = C.coral; ctx.beginPath(); ctx.moveTo(cx, y - 34); ctx.lineTo(cx + 15, y - 29); ctx.lineTo(cx, y - 24); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.stroke();
  }
  function drawCannon(r) {
    const G0 = CN.ground, ca = Math.cos(r.ang), sa = Math.sin(r.ang);
    ctx.fillStyle = C.paper; ctx.fillRect(0, G0, W, H - G0); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, G0); ctx.lineTo(W, G0); ctx.stroke();
    drawTarget(r.tx, G0);
    // tiro de prueba
    const T = cannonPath(r, r.test), tp = T.pts.slice(0, T.pts.length - 20);
    ctx.save(); ctx.setLineDash([3, 5]); ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 1.5; ctx.beginPath(); tp.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.restore();
    const tlx = T.land; ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tlx - 6, G0 - 12); ctx.lineTo(tlx + 6, G0); ctx.moveTo(tlx + 6, G0 - 12); ctx.lineTo(tlx - 6, G0); ctx.stroke();
    label(tlx, G0 + 26, 'test: ' + (r.test / 2).toFixed(1) + ' cm pull', C['ink-2']);
    // tiempo de la animación: retroceso, muelle que se suelta, fogonazo y humo
    const t = phase === 'playing' && anim ? anim.t : phase === 'result' ? 99 : -1;
    const recoil = t >= 0 && t < 0.3 ? 7 * (1 - t / 0.3) ** 2 : 0;
    const pull = phase === 'aim' ? (mark ?? 0) : t >= 0 && t < 0.05 ? (mark || 0) * (1 - t / 0.05) : 0;
    const mx = r.lx - recoil * ca, my = r.ly + recoil * sa;              // boca del cañón
    const L = CN.barrel, at = (sx, off) => [mx + ca * sx + sa * off, my - sa * sx + ca * off];   // punto del cañón: a lo largo y hacia abajo
    const A = at(-L + 2, 16), B = at(-24, 16), top = Math.max(A[1], B[1]) + 8;
    const wr = 14, wx = B[0] + 8, wy = top - wr;
    // base: taco de madera o torre de ladrillo si el cañón está alto
    if (G0 - top > 2) {
      const bx0 = Math.min(A[0] - 14, wx - wr) - 4, bx1 = Math.max(B[0] + 10, wx + wr) + 6, tall = G0 - top > 60;
      ctx.fillStyle = tall ? C['ink-2'] : C.wood; ctx.fillRect(bx0, top, bx1 - bx0, G0 - top);
      if (tall) { ctx.strokeStyle = C.plate; ctx.globalAlpha = 0.35; ctx.lineWidth = 1;
        for (let y = top + 12, row = 0; y < G0; y += 12, row++) { ctx.beginPath(); ctx.moveTo(bx0, y); ctx.lineTo(bx1, y); ctx.stroke();
          for (let x = bx0 + (row % 2 ? 10 : 20); x < bx1; x += 20) { ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x, y); ctx.stroke(); } }
        ctx.globalAlpha = 1; }
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.strokeRect(bx0, top, bx1 - bx0, G0 - top);
    }
    // caballete de madera que sujeta el cañón
    ctx.fillStyle = C.wood; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(B[0] + 8, top); ctx.lineTo(A[0] - 10, top); ctx.closePath(); ctx.fill(); ctx.stroke();
    // cañón (girado): cuerpo, ventana donde se ven el muelle y la bola, aros y boca
    ctx.save(); ctx.translate(mx, my); ctx.rotate(-r.ang);
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.moveTo(-L, -16); ctx.lineTo(0, -13); ctx.lineTo(0, 13); ctx.lineTo(-L, 16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(-L - 5, 0, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.plate; roundRect(-L + 6, -10, L - 12, 20, 5); ctx.fill();
    const bb = -ballBack(pull);
    ctx.strokeStyle = C.violeta; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.beginPath();
    const s0 = -L + 8, s1 = bb - 9, coils = 9;
    for (let k = 0; k <= coils * 2; k++) { const xx = s0 + (s1 - s0) * k / (coils * 2), yy = k % 2 ? -7 : 7; k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke();
    ctx.fillStyle = C.ink; ctx.fillRect(s1 - 2, -9, 4, 18);
    ctx.fillStyle = C['ink-2']; for (const sx of [-L + 3, -L / 2]) ctx.fillRect(sx, -16, 3, 32);
    ctx.fillStyle = C.ink; roundRect(-4, -15, 9, 30, 3); ctx.fill();
    if (phase === 'aim') { ctx.fillStyle = C.plate; for (let c = 0; c <= 35; c += 5) ctx.fillRect(-10 - c * 2 - 0.5, 10, 1, c % 10 ? 3 : 5); }
    ctx.restore();
    if (phase === 'aim') drawSkin(ctx, r.lx + bb * ca, r.ly - bb * sa, CN.rb, skin, 0);
    // rueda (por delante del carro)
    ctx.fillStyle = C.wood; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(wx, wy, wr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1.6; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr); ctx.stroke(); }
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(wx, wy, 3.5, 0, Math.PI * 2); ctx.fill();
    // la bola: dentro del cañón al apuntar, en vuelo después
    if (phase !== 'aim') { const S = r.sim || (r.sim = springPath(r, mark)), i = frameAt(S.pts); trail(S.pts, i, C.coral); rubberBall(r, 'c' + mark, S.pts.length, (k) => S.pts[k], i, CN.rb, i * 0.25, null); }
    // fogonazo y humo
    if (t >= 0 && t < 1.1) {
      if (t < 0.13) { const k = 1 - t / 0.13, fx = mx + ca * 12, fy = my - sa * 12;
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(-r.ang); ctx.beginPath();
        for (let q = 0; q < 14; q++) { const a = q * Math.PI / 7, rad = (q % 2 ? 8 : 24) * k + 4; ctx.lineTo(Math.cos(a) * rad * 1.3, Math.sin(a) * rad * 0.8); }
        ctx.closePath(); ctx.fillStyle = C.mostaza; ctx.fill(); ctx.fillStyle = C.plate; ctx.beginPath(); ctx.arc(0, 0, 7 * k + 2, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      for (let q = 0; q < 6; q++) {
        const d = 14 + q * 6 + t * (30 + q * 8), ox = (q % 3 - 1) * 7 * t * 3;
        ctx.globalAlpha = Math.max(0, 0.45 * (1 - t / 1.1)); ctx.fillStyle = C['ink-2'];
        ctx.beginPath(); ctx.arc(r.lx + ca * d + ox, r.ly - sa * d - t * 14 * (q % 2 + 1), 5 + t * 16 + q, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // etiquetas
    const lbx = Math.max(60, r.lx + 6), lby = Math.max(90, r.ly - 110);
    if (mark != null && phase !== 'playing') label(lbx, lby, 'pull ' + (mark / 2).toFixed(1) + ' cm', C.azul);
    if (phase === 'aim' && mark == null) label(lbx + 30, lby, 'drag the ball back ↙', C['ink-2']);
    if (phase === 'result') {
      label(r.tx, G0 - 52, 'perfect: ' + (r.answer / 2).toFixed(1) + ' cm', C.coral);
      const S = r.sim, off = Math.abs(S.land - r.tx) / 2;
      if (off > 4) label(Math.max(30, Math.min(W - 30, S.land)), G0 - 26, Math.round(off) + ' cm ' + (S.land < r.tx ? 'short' : 'past'), C.azul);
    }
  }
  function springPath(r, pull) {
    if (r.target) return cannonPath(r, pull);
    const v = r.k * pull, ca = Math.cos(r.ang), sa = Math.sin(r.ang); const G = 980, dt = 1 / 600, pts = [];
    let x = r.lx, y = r.ly, vx = v * ca, vy = -v * sa, into = false, crossed = false;
    for (let s = 0; s < 600 * 6; s++) {
      vy += G * dt; x += vx * dt; y += vy * dt;
      if (!crossed && vy > 0 && y >= r.ty) { crossed = true; if (Math.abs(x - r.tx) <= r.bw / 2 - 9) into = true; }
      const ground = into ? r.ty + 40 - 9 : (r.platform && x >= r.platform.x0 && x <= r.platform.x1 && crossed && y < r.ty + 50 ? r.ty + 40 : 556 - 9);
      if (y >= ground) { y = ground; pts.push([x, y]); break; }
      if (s % 10 === 0) pts.push([x, y]);
      if (x > 430) break;
    }
    for (let k = 0; k < 20; k++) pts.push(pts[pts.length - 1]);
    return { pts, into };
  }
  function aimSpring(r, x, y) {
    const ux = Math.cos(r.ang), uy = -Math.sin(r.ang), d = (r.lx - x) * ux + (r.ly - y) * uy;
    mark = Math.round(Math.max(4, Math.min(70, r.target ? d - 10 : d)) * 2) / 2; return true;
  }
  function drawSpring(r) {
    if (r.target) { drawCannon(r); return; }
    ctx.fillStyle = C.paper; ctx.fillRect(0, 556, W, H - 556); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, 556); ctx.lineTo(W, 556); ctx.stroke();
    // cubo sobre su pilar
    const bx0 = r.tx - r.bw / 2, by = r.ty;
    ctx.fillStyle = C.ink; ctx.fillRect(bx0 - 10, by + 40, r.bw + 20, 556 - by - 40);
    ctx.fillStyle = '#e9cf9a'; ctx.strokeStyle = C.ink; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(bx0 - 4, by); ctx.lineTo(bx0 + 3, by + 40); ctx.lineTo(bx0 + r.bw - 3, by + 40); ctx.lineTo(bx0 + r.bw + 4, by); ctx.stroke();
    ctx.fillStyle = 'rgba(233,207,154,.6)'; ctx.fill();
    // tiro de prueba
    const T = springPath(r, r.test);
    ctx.save(); ctx.setLineDash([3, 5]); ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 1.5; ctx.beginPath(); T.pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.restore();
    const tl = T.pts[T.pts.length - 1]; ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tl[0] - 6, tl[1] - 6); ctx.lineTo(tl[0] + 6, tl[1] + 6); ctx.moveTo(tl[0] + 6, tl[1] - 6); ctx.lineTo(tl[0] - 6, tl[1] + 6); ctx.stroke();
    label(tl[0], tl[1] - 22, 'test shot: ' + (r.test / 2).toFixed(1) + ' cm pull', C['ink-2']);
    // lanzador
    const pull = phase === 'aim' ? (mark ?? 0) : (anim && anim.t < 0.12 ? mark * (1 - anim.t / 0.12) : 0);
    ctx.save(); ctx.translate(r.lx, r.ly); ctx.rotate(-r.ang);
    ctx.fillStyle = '#c9d1d9'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; roundRect(-92, -14, 100, 28, 6); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = C.violeta; ctx.lineWidth = 2.4; ctx.beginPath(); const sx0 = -88, sx1 = -12 - pull, coils = 9;
    for (let k = 0; k <= coils * 2; k++) { const xx = sx0 + (sx1 - sx0) * k / (coils * 2), yy = k % 2 ? -9 : 9; k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke();
    ctx.fillStyle = C.ink; ctx.fillRect(sx1 - 3, -11, 5, 22);
    if (phase === 'aim') { ctx.fillStyle = C.ink; for (let c = 0; c <= 35; c += 5) ctx.fillRect(-12 - c * 2 - 0.5, 14, 1, c % 10 ? 4 : 7); }
    ctx.restore();
    // soporte del lanzador
    ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.lineCap = 'round';
    const mx = r.lx - Math.cos(r.ang) * 50, my = r.ly + Math.sin(r.ang) * 50;
    ctx.beginPath(); ctx.moveTo(mx, my + 10); ctx.lineTo(mx - 18, 556); ctx.moveTo(mx, my + 10); ctx.lineTo(mx + 22, 556); ctx.stroke();
    let bxp, byp;
    if (phase === 'aim') { bxp = r.lx - Math.cos(r.ang) * (pull + 1); byp = r.ly + Math.sin(r.ang) * (pull + 1); }
    else { const S = r.sim || (r.sim = springPath(r, mark)), i = frameAt(S.pts); [bxp, byp] = S.pts[i]; trail(S.pts, i, C.coral); }
    if (mark != null && phase !== 'playing') label(r.lx + 10, r.ly - 120, 'pull ' + (mark / 2).toFixed(1) + ' cm', C.azul);
    if (phase === 'aim' && mark == null) label(r.lx + 40, r.ly - 120, 'drag the ball back ↙', C['ink-2']);
    if (phase === 'result') label(r.tx, r.ty - 26, 'perfect: ' + (r.answer / 2).toFixed(1) + ' cm', C.coral);
    drawSkin(ctx, bxp, byp, 9, skin, 0);
  }

  /* ---------- Marble run (palancas) ---------- */
  function flipGeo(r) {
    const D = r.rows.length, SP = D === 2 ? 110 : D === 3 ? 88 : 74, DY = D === 2 ? 120 : D === 3 ? 100 : 78, Y0 = D === 4 ? 160 : 170;
    const P = (k, j) => [200 + (j - k / 2) * SP, Y0 + k * DY];
    return { D, SP, DY, Y0, P, cupW: Math.min(64, SP * 0.74), cupH: 52 };
  }
  function pickCup(r, x, y) { const g = flipGeo(r); for (let j = 0; j <= g.D; j++) { const [cx, cy] = g.P(g.D, j); if (Math.abs(x - cx) < g.SP / 2 && y > cy - 60) return j; } return -1; }
  function simFlipClient(rows, n) {
    const st = rows.map(row => row.map(p => p.d)), paths = [];
    for (let m = 0; m < n; m++) { let j = 0; const path = [0]; for (let k = 0; k < rows.length; k++) { const d = st[k][j]; if (rows[k][j].t === 'f') st[k][j] = -d; if (d > 0) j++; path.push(j); } paths.push(path); }
    return paths;
  }
  function flipPlan(r) {
    if (r._plan) return r._plan;
    const g = flipGeo(r), paths = simFlipClient(r.rows, r.n), ms = [], flips = [];
    let t = 0;
    paths.forEach((path, m) => {
      const f = m === r.n - 1 ? 1 : 0.5, tIn = 0.34 * f, seg = 0.32 * f, s0 = t;
      for (let k = 0; k < g.D; k++) if (r.rows[k][path[k]].t === 'f') flips.push({ t: s0 + tIn + k * seg + seg * 0.25, k, j: path[k] });
      const end = s0 + tIn + g.D * seg + 0.12 * f;
      ms.push({ path, s0, tIn, seg, end, f });
      t = end + 0.08;
    });
    return (r._plan = { ms, flips, dur: t });
  }
  const queuePos = (g, m) => [176 - m * 21, g.Y0 - 62];
  function drawFlip(r) {
    const g = flipGeo(r), { D, P } = g;
    const T = phase === 'aim' ? -1 : phase === 'result' ? 1e9 : (anim ? anim.t : 0);
    const plan = T >= 0 ? flipPlan(r) : null;
    // estado de cada compuerta en el instante T (con el giro animado)
    const FLIPT = 0.2, st = r.rows.map(row => row.map(p => p.d)), prog = r.rows.map(row => row.map(() => 1));
    if (plan) plan.flips.forEach((e, q) => { if (e.t <= T) { st[e.k][e.j] *= -1; const p = (T - e.t) / FLIPT; if (p < 1) prog[e.k][e.j] = p; if (phase === 'playing' && once('gt' + q)) JU()?.sfx.tock(0.25); } });
    // canicas que acaban de caer en su cubo: el cubo se tambalea
    if (plan && phase === 'playing') plan.ms.forEach((M, m) => { if (T >= M.end && once('cup' + m)) { hit('cup' + M.path[D], 0.6); JU()?.sfx.tock(0.7); } });
    const tube = (pts, w) => {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = C.ink; ctx.lineWidth = w + 5; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke();
      ctx.strokeStyle = C.paper; ctx.lineWidth = w; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke();
    };
    // bandeja de salida y tubo de entrada
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(176 - (r.n - 1) * 21 - 14, g.Y0 - 52); ctx.lineTo(188, g.Y0 - 52); ctx.stroke();
    tube([[200, g.Y0 - 60], [200, g.Y0]], 16);
    // tubos
    for (let k = 0; k < D; k++) for (let j = 0; j <= k; j++) {
      const [x, y] = P(k, j);
      for (const dj of [0, 1]) { const [x2, y2] = P(k + 1, j + dj); tube([[x, y], [x2, k + 1 === D ? y2 + 4 : y2]], 16); }
    }
    for (let k = 0; k < D; k++) for (let j = 0; j <= k; j++) { const [x, y] = P(k, j); ctx.fillStyle = C.paper; ctx.beginPath(); ctx.arc(x, y, 10.5, 0, Math.PI * 2); ctx.fill(); }
    // cubos
    for (let j = 0; j <= D; j++) {
      const [cx, cy] = P(D, j), x0 = cx - g.cupW / 2, tw = since('cup' + j);
      ctx.save();
      if (tw < 0.6) { ctx.translate(cx, cy + g.cupH); ctx.rotate(0.07 * Math.exp(-7 * tw) * Math.sin(32 * tw)); ctx.translate(-cx, -(cy + g.cupH)); }
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x0, cy, g.cupW, g.cupH);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, cy); ctx.lineTo(x0 + 3, cy + g.cupH); ctx.lineTo(x0 + g.cupW - 3, cy + g.cupH); ctx.lineTo(x0 + g.cupW, cy); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = C.ink; ctx.font = '800 16px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(GL(j), cx, cy + g.cupH + 20);
      if (mark === j && phase !== 'playing') { ctx.strokeStyle = C.azul; ctx.lineWidth = 3; roundRect(x0 - 6, cy - 6, g.cupW + 12, g.cupH + 34, 7); ctx.stroke(); if (phase === 'aim') label(cx, cy - 16, 'you', C.azul); }
      if (phase === 'result' && r.answer === j) { ctx.strokeStyle = C.coral; ctx.lineWidth = 3.5; roundRect(x0 - 10, cy - 10, g.cupW + 20, g.cupH + 42, 9); ctx.stroke(); label(cx, cy - 20, 'marble #' + r.n, C.coral); }
    }
    // compuertas: la pala tapa el tubo cerrado y una flecha verde marca el abierto
    const gate = (x, y, ang, fixed, s = 1) => {
      // pieza en T que gira sobre el eje: el travesaño corta el tubo cerrado
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const col = fixed ? '#9aa6b2' : '#f2b705';
      ctx.strokeStyle = C.ink; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(20, 0); ctx.moveTo(20, -15); ctx.lineTo(20, 15); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 6.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(20, 0); ctx.moveTo(20, -15); ctx.lineTo(20, 15); ctx.stroke();
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = fixed ? '#9aa6b2' : '#fff'; ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    const chevron = (x, y, ang, col) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.strokeStyle = col; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const o of [-6, 4]) { ctx.beginPath(); ctx.moveTo(o - 4, -5.5); ctx.lineTo(o + 2, 0); ctx.lineTo(o - 4, 5.5); ctx.stroke(); } ctx.restore();
    };
    for (let k = 0; k < D; k++) for (let j = 0; j <= k; j++) {
      const [x, y] = P(k, j), d = st[k][j], fixed = r.rows[k][j].t === 'r';
      const angTo = (dj) => { const [x2, y2] = P(k + 1, j + dj); return Math.atan2(y2 - y, x2 - x); };
      const openA = angTo(d > 0 ? 1 : 0), closedA = angTo(d > 0 ? 0 : 1), oldClosed = angTo(d > 0 ? 1 : 0);
      const p = prog[k][j], e = p >= 1 ? 1 : 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2, ga = oldClosed + (closedA - oldClosed) * e;   // con rebote al final
      if (p >= 1) { const [x2, y2] = P(k + 1, j + (d > 0 ? 1 : 0)); chevron(x + (x2 - x) * 0.42, y + (y2 - y) * 0.42, openA, C.good); }
      gate(x, y, ga, fixed);
    }
    // canicas
    const ball = (x, y, m) => {
      const last = m === r.n - 1;
      ctx.fillStyle = last ? C.coral : '#9aa6b2'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '800 10px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(m + 1), x, y + 3.5);
    };
    const inCup = {};
    for (let m = 0; m < r.n; m++) {
      const M = plan ? plan.ms[m] : null;
      if (!M || T < M.s0) { const [qx, qy] = queuePos(g, m); ball(qx, qy, m); if (phase === 'aim' && m === r.n - 1) label(qx, qy - 22, 'marble #' + r.n, C.coral); continue; }
      const cup = M.path[D];
      if (T >= M.end) { const q = inCup[cup] = (inCup[cup] || 0) + 1; const [cx, cy] = P(D, cup); ball(cx + (q % 2 ? -9 : 9), cy + g.cupH - 10 - Math.floor((q - 1) / 2) * 16, m); continue; }
      let x, y; const tt = T - M.s0;
      if (tt < M.tIn) { const [qx, qy] = queuePos(g, m), u = tt / M.tIn; if (u < 0.4) { x = qx + (200 - qx) * u / 0.4; y = qy; } else { x = 200; y = qy + (g.Y0 - qy) * (u - 0.4) / 0.6; } }
      else {
        const s = (tt - M.tIn) / M.seg, k = Math.min(D - 1, Math.floor(s)), u = Math.min(1, s - k);
        const [xa, ya] = P(k, M.path[k]), [xb, yb0] = P(k + 1, M.path[k + 1]), yb = k + 1 === D ? yb0 + g.cupH - 10 : yb0;
        x = xa + (xb - xa) * u; y = ya + (yb - ya) * u;
      }
      ball(x, y, m);
    }
    // leyenda
    gate(26, 584, -1.2, false, 0.7); ctx.font = mono(10); ctx.fillStyle = C['ink-2']; ctx.textAlign = 'left'; ctx.fillText('swaps sides after each marble', 52, 583);
    gate(232, 584, -1.2, true, 0.7); ctx.fillText('never moves', 258, 583);
  }

  /* ---------- Bike jump ---------- */
  const JP = { ground: 520, roof: 476, lx: 96, bus0: 112, busW: 38, gap: 4, nBus: 6, land0: 364, kpx: 6.4 };
  const busX = (i) => JP.bus0 + i * (JP.busW + JP.gap);
  const slotC = (i) => i >= 6 ? 382 : busX(i) + JP.busW / 2;
  function pickBus(x, y) { if (y < 200) return -1; if (x >= JP.land0 - 2) return 6; for (let i = 0; i < 6; i++) if (x >= busX(i) - 2 && x <= busX(i) + JP.busW + 2) return i; return -1; }
  function jumpArc(r, kmh) {
    const v = kmh * JP.kpx, vx = v * Math.cos(r.ang), vy0 = -v * Math.sin(r.ang), pts = [];
    for (let t = 0; t < 3; t += 1 / 120) { const x = JP.lx + vx * t, y = r.lipY + vy0 * t + 490 * t * t; pts.push([x, y]); if (vy0 + 980 * t > 0 && y >= JP.roof) break; }
    return pts;
  }
  function drawBike(x, y, ang, ghost) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); if (ghost) ctx.globalAlpha = 0.3;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3;
    for (const wx of [-12, 12]) { ctx.beginPath(); ctx.arc(wx, -7, 6.5, 0, Math.PI * 2); ctx.stroke(); }
    ctx.strokeStyle = ghost ? C['ink-2'] : C.coral; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(-12, -7); ctx.lineTo(-4, -15); ctx.lineTo(8, -15); ctx.lineTo(12, -7); ctx.stroke();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(8, -15); ctx.lineTo(10, -20); ctx.stroke();
    ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(-3, -16); ctx.lineTo(0, -28); ctx.lineTo(9, -21); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(2, -32, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function drawJump(r) {
    const { ground, roof } = JP;
    // fondo: cielo, nubes y ciudad a lo lejos
    ctx.fillStyle = 'rgba(90,150,220,.10)'; ctx.fillRect(0, 0, W, ground);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (const [cx, cy, s] of [[80, 330, 1], [300, 300, 1.3], [210, 380, 0.8]]) { ctx.beginPath(); ctx.ellipse(cx, cy, 30 * s, 10 * s, 0, 0, Math.PI * 2); ctx.ellipse(cx + 16 * s, cy - 7 * s, 18 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = 'rgba(60,72,92,.12)';
    let bx = 0; for (let k = 0; bx < W; k++) { const w = 22 + (k * 37) % 26, h = 40 + (k * 53) % 70; ctx.fillRect(bx, ground - 44 - h, w, h + 44); bx += w + 3; }
    ctx.fillStyle = C.paper; ctx.fillRect(0, ground, W, H - ground);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, ground); ctx.lineTo(W, ground); ctx.stroke();
    // plataforma y rampa
    const hw = Math.min(ground - r.lipY, 36), baseY = r.lipY + hw, footX = JP.lx - hw / Math.tan(r.ang);
    if (baseY < ground) { ctx.fillStyle = C['ink-2']; ctx.fillRect(-2, baseY, JP.lx + 2, ground - baseY); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(-2, baseY, JP.lx + 2, ground - baseY); }
    ctx.fillStyle = C.wood; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(footX, baseY); ctx.lineTo(JP.lx, r.lipY); ctx.lineTo(JP.lx, baseY); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.font = mono(10); ctx.fillStyle = C.ink; ctx.textAlign = 'right'; ctx.fillText(r.deg + '°', JP.lx - 6, baseY - 4);
    // autobuses
    for (let i = 0; i < 6; i++) {
      const x = busX(i), bh = ground - 6 - roof;
      ctx.fillStyle = C.mostaza; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; roundRect(x, roof, JP.busW, bh, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#dfe9f3'; for (let w = 0; w < 3; w++) { roundRect(x + 4 + w * 11, roof + 7, 8, 10, 2); ctx.fill(); }
      ctx.fillStyle = C.ink; for (const wx of [x + 9, x + JP.busW - 9]) { ctx.beginPath(); ctx.arc(wx, ground - 5, 5, 0, Math.PI * 2); ctx.fill(); }
      ctx.font = '800 15px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), x + JP.busW / 2, ground + 22);
    }
    // rampa de aterrizaje
    ctx.fillStyle = C.good; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(JP.land0, roof); ctx.lineTo(W + 2, roof + 36 * 0.9); ctx.lineTo(W + 2, ground); ctx.lineTo(JP.land0, ground); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.font = '800 11px "Bricolage Grotesque", system-ui, sans-serif'; ctx.fillText('ALL', 382, ground + 20);
    // panel de velocidades
    ctx.fillStyle = C.paper; ctx.strokeStyle = C.line; ctx.lineWidth = 2; roundRect(24, 178, 352, 62, 10); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.font = mono(10); ctx.fillStyle = C['ink-2']; ctx.fillText('test jump', 112, 196); ctx.fillText('this jump', 288, 196);
    ctx.font = '800 24px "Bricolage Grotesque", system-ui, sans-serif'; ctx.fillStyle = C['ink-2']; ctx.fillText(r.test + ' km/h', 112, 226);
    ctx.fillStyle = C.coral; ctx.fillText(r.kmh + ' km/h', 288, 226);
    ctx.fillStyle = C['ink-2']; ctx.font = '800 18px system-ui, sans-serif'; ctx.fillText('→', 200, 222);
    // salto de prueba
    const TP = jumpArc(r, r.test);
    ctx.save(); ctx.setLineDash([3, 5]); ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 1.5; ctx.beginPath(); TP.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.restore();
    const [tx, ty] = TP[TP.length - 1]; drawBike(tx, ty, 0, true);
    label(tx, ty - 48, 'test ' + r.test + ' km/h', C['ink-2']);
    // marca
    if (mark != null && phase !== 'playing') {
      const cx = slotC(mark), x0 = mark >= 6 ? JP.land0 - 4 : busX(mark) - 4, w = mark >= 6 ? W - JP.land0 + 2 : JP.busW + 8;
      ctx.strokeStyle = C.azul; ctx.lineWidth = 3; roundRect(x0, roof - 6, w, ground - roof + 36, 6); ctx.stroke();
      if (phase === 'aim') label(cx, roof - 18, 'you', C.azul);
    }
    if (phase === 'result') {
      const cx = slotC(r.answer), x0 = r.answer >= 6 ? JP.land0 - 8 : busX(r.answer) - 8, w = r.answer >= 6 ? W - JP.land0 + 6 : JP.busW + 16;
      ctx.strokeStyle = C.coral; ctx.lineWidth = 3.5; roundRect(x0, roof - 10, w, ground - roof + 44, 8); ctx.stroke();
      label(cx, ground + 46, 'landed here', C.coral);
    }
    // moto
    const fi = phase === 'aim' ? 13 : frameAt(r.frames), f = r.frames ? r.frames[fi] : null;
    if (phase !== 'aim' && f) { trail(r.frames.map(q => [q[0], q[1] - 10]), fi, C.coral); drawBike(f[0], f[1], f[2], false); }
    else { const x = Math.max(14, footX - 26); drawBike(x, baseY, 0, false); }
  }


  /* ---------- Stopwatch: ¿cuánto tarda la canica en llegar a la meta? ---------- */
  const CLK_MAT = { ice: 'ICE', sand: 'SAND' };
  // Cronómetro semicircular (DOM) para elegir el tiempo y, al soltar, ver correr el tiempo de verdad.
  const DIAL = { cx: 160, cy: 152, r: 128 };
  let dialMax = 6, dialTick = -1;
  const dialAng = (v) => Math.PI * (1 - Math.max(0, Math.min(1, v / dialMax)));
  const dialPt = (v, rr) => { const a = dialAng(v); return [DIAL.cx + Math.cos(a) * rr, DIAL.cy - Math.sin(a) * rr]; };
  function buildDial(max) {
    dialMax = max; dialTick = -1;
    const box = $('dial'); box.hidden = false;
    const { cx, cy, r } = DIAL, arc = (rr, v0, v1) => { const [x0, y0] = dialPt(v0, rr), [x1, y1] = dialPt(v1, rr); return 'M' + x0 + ' ' + y0 + ' A' + rr + ' ' + rr + ' 0 0 1 ' + x1 + ' ' + y1; };
    let svg = '<svg viewBox="0 0 320 182" role="slider" tabindex="0" aria-label="Time in seconds" aria-valuemin="0" aria-valuemax="' + max + '">';
    svg += '<path class="dtrack" d="' + arc(r + 4, 0, max) + '"/>';
    svg += '<path class="dfill" id="dFill" d=""/>';
    for (let v = 0; v <= max + 1e-6; v += 0.25) {
      const big = Math.abs(v - Math.round(v)) < 1e-6, half = !big && Math.abs(v * 2 - Math.round(v * 2)) < 1e-6;
      const [x0, y0] = dialPt(v, r - (big ? 16 : half ? 10 : 6)), [x1, y1] = dialPt(v, r - 1);
      svg += '<line class="' + (big ? 'dtk big' : 'dtk') + '" x1="' + x0.toFixed(1) + '" y1="' + y0.toFixed(1) + '" x2="' + x1.toFixed(1) + '" y2="' + y1.toFixed(1) + '"/>';
      if (big) { const [lx, ly] = dialPt(v, r - 30); svg += '<text class="dlab" x="' + lx.toFixed(1) + '" y="' + (ly + 4).toFixed(1) + '">' + v + '</text>'; }
    }
    svg += '<line class="dlive" id="dLive" x1="' + cx + '" y1="' + cy + '" x2="' + cx + '" y2="' + cy + '"/>';
    svg += '<g id="dUser" class="duser" opacity="0"><line id="dUserL" x1="' + cx + '" y1="' + cy + '" x2="' + cx + '" y2="' + cy + '"/><circle id="dUserC" r="9" cx="' + cx + '" cy="' + cy + '"/></g>';
    svg += '<circle class="dhub" cx="' + cx + '" cy="' + cy + '" r="10"/>';
    svg += '<g id="dGo" class="dgo" visibility="hidden"><circle class="dgoring" cx="' + cx + '" cy="' + cy + '" r="24"/><circle class="dgoc" cx="' + cx + '" cy="' + cy + '" r="24"/><text class="dgot" x="' + cx + '" y="' + (cy + 7) + '">GO</text></g>';
    svg += '<text class="dread" id="dRead" x="' + cx + '" y="' + (cy - 54) + '">?</text><text class="dsub" id="dSub" x="' + cx + '" y="' + (cy - 34) + '">drag the needle</text></svg>';
    box.innerHTML = svg;
    const el = box.querySelector('svg');
    const setFrom = (ev) => {
      if (phase !== 'aim' || sending) return;
      const b = el.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width * 320, y = (ev.clientY - b.top) / b.height * 182;
      let a = Math.atan2(DIAL.cy - y, x - DIAL.cx); if (a < 0) a = x < DIAL.cx ? Math.PI : 0;
      setDialMark(Math.round((1 - a / Math.PI) * dialMax * 10) / 10);
    };
    let drag = false;
    el.addEventListener('pointerdown', (ev) => {
      // el botón GO del centro de la esfera suelta la canica
      const b = el.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width * 320, y = (ev.clientY - b.top) / b.height * 182;
      if (phase === 'aim' && !sending && mark != null && Math.hypot(x - DIAL.cx, y - DIAL.cy) < 30) { ev.preventDefault(); JU()?.sfx.tap?.(); release(); return; }
      drag = true; el.setPointerCapture(ev.pointerId); setFrom(ev);
    });
    el.addEventListener('pointermove', (ev) => { if (drag) setFrom(ev); });
    el.addEventListener('pointerup', () => { drag = false; }); el.addEventListener('pointercancel', () => { drag = false; });
    el.addEventListener('keydown', (ev) => {
      if (phase !== 'aim') return;
      const d = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1 }[ev.key];
      if (d) { ev.preventDefault(); setDialMark(Math.round(((mark ?? dialMax / 2) + d * (ev.shiftKey ? 5 : 1)) * 10) / 10); }
      else if (ev.key === 'Enter' && !$('go').disabled) { ev.preventDefault(); release(); }
    });
    paintDial(null);
  }
  function setDialMark(v) {
    v = Math.max(0, Math.min(dialMax, v));
    const prev = mark; mark = v; paintDial(null);
    // pantallas bajas: al tocar la esfera por primera vez se sube lo justo para ver su botón GO
    if (prev == null) { const b = $('dial').getBoundingClientRect(); if (b.bottom > innerHeight) scrollBy({ top: b.bottom - innerHeight + 10, behavior: reduce ? 'auto' : 'smooth' }); }
    if (prev == null || Math.floor(prev * 2) !== Math.floor(v * 2)) JU()?.sfx.tick();
    ready(); draw();
  }
  // live = tiempo que corre al soltar (null antes); también pinta tu aguja.
  function paintDial(live, final) {
    const q = (id) => document.getElementById(id); if (!q('dRead')) return;
    const u = q('dUser');
    q('dGo')?.setAttribute('visibility', live == null && phase === 'aim' && !sending && mark != null ? 'visible' : 'hidden');
    if (mark != null) {
      const [x, y] = dialPt(mark, DIAL.r - 18); u.setAttribute('opacity', '1');
      q('dUserL').setAttribute('x2', x.toFixed(1)); q('dUserL').setAttribute('y2', y.toFixed(1)); q('dUserC').setAttribute('cx', x.toFixed(1)); q('dUserC').setAttribute('cy', y.toFixed(1));
    }
    const lv = q('dLive'), fill = q('dFill');
    if (live == null) {
      lv.setAttribute('x2', DIAL.cx); lv.setAttribute('y2', DIAL.cy); fill.setAttribute('d', '');
      q('dRead').textContent = mark == null ? '?' : mark.toFixed(1) + ' s'; q('dSub').textContent = mark == null ? 'drag the needle' : 'your guess';
      q('dRead').setAttribute('class', 'dread');
      return;
    }
    const [x, y] = dialPt(live, DIAL.r - 6); lv.setAttribute('x2', x.toFixed(1)); lv.setAttribute('y2', y.toFixed(1));
    const [x0, y0] = dialPt(0, DIAL.r + 4), [x1, y1] = dialPt(live, DIAL.r + 4);
    fill.setAttribute('d', live > 0.01 ? 'M' + x0 + ' ' + y0 + ' A' + (DIAL.r + 4) + ' ' + (DIAL.r + 4) + ' 0 0 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) : '');
    q('dRead').textContent = live.toFixed(2) + ' s';
    q('dSub').textContent = final ? 'you said ' + (mark ?? 0).toFixed(1) + ' s' : 'running…';
    q('dRead').setAttribute('class', 'dread live' + (final ? ' ' + band(serverPts) : ''));
  }
  function clockFinish(r) { const s = r.segs[r.segs.length - 1]; return [s.xb, s.yb]; }
  function clockLaps(r) {
    if (r._laps) return r._laps;
    const laps = [];
    r.segs.forEach((s, i) => {
      if (i === r.segs.length - 1) return;
      let best = 0, bd = Infinity; r.frames.forEach((f, k) => { const d = Math.hypot(f[0] - s.xb, f[1] - s.yb); if (d < bd) { bd = d; best = k; } });
      laps.push({ k: best, x: s.xb, y: s.yb });
    });
    return (r._laps = laps);
  }
  function drawClock(r) {
    const fiLive = phase === 'aim' ? -1 : phase === 'result' ? r.frames.length - 1 : Math.min(r.frames.length - 1, Math.floor(anim.t * 60));
    const tNow = phase === 'aim' ? 0 : phase === 'result' ? r.answer : Math.min(anim.t, r.answer);
    // raíles y curvas
    ctx.lineCap = 'round';
    r.segs.forEach((s, i) => {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(s.xa, s.ya); ctx.lineTo(s.xb, s.yb); ctx.stroke();
      if (s.mat !== 'plain') {
        const ax = s.xa + (s.xb - s.xa) * s.u0, ay = s.ya + (s.yb - s.ya) * s.u0, bx = s.xa + (s.xb - s.xa) * s.u1, by = s.ya + (s.yb - s.ya) * s.u1;
        if (s.mat === 'ice') {
          ctx.strokeStyle = '#8fd3ff'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(ax, ay - 3); ctx.lineTo(bx, by - 3); ctx.stroke();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([6, 10]); ctx.beginPath(); ctx.moveTo(ax, ay - 5); ctx.lineTo(bx, by - 5); ctx.stroke(); ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = '#d9b26a'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(ax, ay - 4); ctx.lineTo(bx, by - 4); ctx.stroke();
          ctx.fillStyle = '#a07a3a'; const n = Math.floor(Math.hypot(bx - ax, by - ay) / 7);
          for (let q = 0; q < n; q++) { const u = (q + 0.5) / n; ctx.beginPath(); ctx.arc(ax + (bx - ax) * u + ((q * 37) % 5) - 2, ay + (by - ay) * u - 6 + ((q * 13) % 4), 1.2, 0, Math.PI * 2); ctx.fill(); }
        }
        label((ax + bx) / 2, (ay + by) / 2 + 22, CLK_MAT[s.mat], s.mat === 'ice' ? '#2f7fc1' : '#8a6422');
      }
      if (i < r.segs.length - 1) { const sg = s.xb > s.xa ? 1 : -1; ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(s.xb, s.yb + r.rb, r.rb, sg > 0 ? -Math.PI / 2 : Math.PI / 2, sg > 0 ? Math.PI / 2 : Math.PI * 1.5); ctx.stroke(); }
    });
    // salida, pista del primer tramo y meta con cubo
    const s0 = r.segs[0], [fx, fy] = clockFinish(r), sgL = r.segs.at(-1).xb > r.segs.at(-1).xa ? 1 : -1;
    label(s0.xa + (s0.xb > s0.xa ? 22 : -22), s0.ya - 24, 'START', C.ink);
    const l0 = clockLaps(r)[0];
    if (l0) { ctx.strokeStyle = C.azul; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(l0.x, l0.y + 2); ctx.lineTo(l0.x, l0.y - 30); ctx.stroke(); ctx.fillStyle = C.azul; ctx.beginPath(); ctx.moveTo(l0.x, l0.y - 30); ctx.lineTo(l0.x - (s0.xb > s0.xa ? 16 : -16), l0.y - 25); ctx.lineTo(l0.x, l0.y - 20); ctx.fill(); label(l0.x - (s0.xb > s0.xa ? 52 : -52), l0.y - 38, 'ramp 1: ' + r.split.toFixed(2) + ' s', C.azul); }
    // bandera de meta a cuadros
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 42); ctx.stroke();
    for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { ctx.fillStyle = (a + b) % 2 ? C.plate : C.ink; ctx.fillRect(fx + (sgL > 0 ? -1 : 1) * (a * 7) - (sgL > 0 ? 7 : 0), fy - 42 + b * 7, 7, 7); }
    const [cupX, cupY] = r.cup; ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cupX - 18, cupY - 24); ctx.lineTo(cupX - 16, cupY + 2); ctx.lineTo(cupX + 16, cupY + 2); ctx.lineTo(cupX + 18, cupY - 24); ctx.stroke();
    // tiempos de paso al cruzar cada curva
    if (phase !== 'aim') clockLaps(r).forEach((l, i) => { if (fiLive >= l.k) { label(l.x + (l.x > 200 ? -26 : 26), l.y + r.rb + 4, (l.k / 60).toFixed(2) + ' s', C['ink-2']); if (phase === 'playing' && once('lap' + i)) JU()?.sfx.tock(0.8); } });
    // la canica
    if (fiLive < 0) drawSkin(ctx, r.frames[0][0], r.frames[0][1], R, skin, 0);
    else { trail(r.frames, fiLive, C.coral); rubberBall(r, 'k', r.frames.length, (k) => r.frames[k], fiLive, R, r.frames[fiLive][2], null, { sound: false }); }
    // cronómetro en grande dentro de la escena y en el dial
    if (phase !== 'aim') {
      if (cam.z < 1.02) {      // con el zoom de la cámara lenta se saldría de la escena
        ctx.save(); ctx.font = '800 34px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = 'right';
        ctx.fillStyle = phase === 'result' ? C.coral : C.ink; ctx.fillText(tNow.toFixed(2) + ' s', W - 18, 56); ctx.restore();
      }
      paintDial(tNow, phase === 'result');
      const sec = Math.floor(tNow); if (phase === 'playing' && sec > dialTick) { dialTick = sec; if (sec > 0) JU()?.sfx.tick(); }
    }
    if (phase === 'result') label(fx, fy + 48, 'finish: ' + r.answer.toFixed(2) + ' s', C.coral);
  }

  /* ---------- Bounce: ¿a qué altura llega tras el bote N? ---------- */
  const BF = 540;
  const BALL_LOOK = { tennis: { kind: 'tennis', base: '#d4ea3c', alt: '#ffffff' }, basket: { kind: 'basket', base: '#e8742c', alt: '#2b1407' },
    golf: { kind: 'solid', base: '#f2f2ec' }, super: { kind: 'swirl', base: '#ff4fd8', alt: '#7fd8ff' } };
  const BALL_R = { super: 12, tennis: 15, basket: 22, golf: 10 };
  const BALL_NAME = { super: 'superball', tennis: 'tennis ball', basket: 'basketball', golf: 'golf ball' };
  const FLOOR_NAME = { mat: 'a rubber mat', wood: 'a wooden floor', carpet: 'carpet', concrete: 'concrete', trampoline: 'a trampoline' };
  const NTH = (n) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  function drawBounceFloor(r, dip) {
    const F = BF;
    ctx.fillStyle = C.paper; ctx.fillRect(0, F, W, H - F);
    if (r.floor === 'trampoline') {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(90, F); ctx.lineTo(110, F + 40); ctx.moveTo(310, F); ctx.lineTo(290, F + 40); ctx.stroke();
      ctx.strokeStyle = '#151515'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(80, F); ctx.quadraticCurveTo(200, F + dip * 2, 320, F); ctx.stroke();
      ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 1.5; for (const x of [96, 120, 280, 304]) { ctx.beginPath(); for (let k = 0; k <= 6; k++) ctx.lineTo(x + (k % 2 ? 4 : -4), F - 6 + k * 2); ctx.stroke(); }
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, F + 40); ctx.lineTo(W, F + 40); ctx.stroke();
      return;
    }
    const col = { mat: '#3e9b6a', wood: C.wood, carpet: '#c0504d', concrete: '#a8b0b8' }[r.floor];
    ctx.fillStyle = col; ctx.fillRect(60, F, 280, 16);
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
    if (r.floor === 'wood') for (let x = 90; x < 340; x += 46) { ctx.beginPath(); ctx.moveTo(x, F); ctx.lineTo(x, F + 16); ctx.stroke(); }
    if (r.floor === 'mat') for (let x = 66; x < 340; x += 9) { ctx.beginPath(); ctx.moveTo(x, F + 3); ctx.lineTo(x, F + 13); ctx.stroke(); }
    if (r.floor === 'carpet') { ctx.strokeStyle = 'rgba(255,255,255,.35)'; for (let x = 63; x < 340; x += 4) { ctx.beginPath(); ctx.moveTo(x, F); ctx.lineTo(x + 1, F - 3); ctx.stroke(); } }
    if (r.floor === 'concrete') { ctx.fillStyle = 'rgba(0,0,0,.22)'; for (let q = 0; q < 40; q++) { ctx.beginPath(); ctx.arc(64 + (q * 71) % 272, F + 3 + (q * 37) % 11, 1, 0, Math.PI * 2); ctx.fill(); } }
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.strokeRect(60, F, 280, 16); ctx.beginPath(); ctx.moveTo(0, F + 16); ctx.lineTo(W, F + 16); ctx.stroke();
  }
  function drawBounce(r) {
    const F = BF, rb = BALL_R[r.ball], look = BALL_LOOK[r.ball], hy = (h) => F - h;      // h en px desde el suelo (base de la pelota)
    const fi = phase === 'aim' ? -1 : phase === 'result' ? r.frames.length - 1 : Math.min(r.frames.length - 1, Math.floor(anim.t * 60));
    // regla
    ctx.fillStyle = C.plate; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.fillRect(14, 60, 30, F - 60); ctx.strokeRect(14, 60, 30, F - 60);
    ctx.font = mono(9); ctx.textAlign = 'left'; ctx.fillStyle = C['ink-2'];
    for (let cmv = 0; cmv * 2 <= F - 64; cmv += 5) { const y = F - cmv * 2, big = cmv % 50 === 0; ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.moveTo(44, y); ctx.lineTo(44 - (big ? 14 : cmv % 10 === 0 ? 9 : 5), y); ctx.stroke(); if (big && cmv) ctx.fillText(String(cmv), 16, y + 3); }
    // trampolín: se hunde con cada bote
    let dip = 0;
    if (r.floor === 'trampoline' && fi > 0) for (const im of impactsOf(r, 'b', r.frames.length, (k) => r.frames[k])) { const age = (fi - im.k) / 60; if (age >= 0 && age < 0.25) dip = Math.max(dip, 9 * Math.sin(age / 0.25 * Math.PI) * Math.min(1.4, im.j / 6)); }
    drawBounceFloor(r, dip);
    // altura de salida, pista y tu marca
    const line = (y, col, txt, dash, x0 = 50) => { ctx.save(); if (dash) ctx.setLineDash(dash); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(W - 20, y); ctx.stroke(); ctx.restore(); if (txt) label(W - 70, y - 10, txt, col); };
    line(hy(r.h0), C['ink-2'], 'start ' + cm(r.h0) + ' cm', [2, 5]);
    if (r.level < 3) line(hy(r.test), C.azul, '1st bounce ' + cm(r.test) + ' cm', [6, 5]);
    else {               // bote de prueba desde otra altura, a un lado
      const tx = 360; ctx.fillStyle = C.azul; ctx.strokeStyle = C.azul; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tx, hy(r.testFrom)); ctx.lineTo(tx, hy(r.test)); ctx.stroke();
      for (const [h, t] of [[r.testFrom, 'test drop ' + cm(r.testFrom)], [r.test, 'bounced ' + cm(r.test)]]) { ctx.beginPath(); ctx.arc(tx, hy(h), 4, 0, Math.PI * 2); ctx.fill(); label(tx - 50, hy(h) - 8, t + ' cm', C.azul); }
    }
    if (mark != null) { line(hy(mark), phase === 'result' ? C['ink-2'] : C.coral, phase === 'aim' ? 'you: ' + cm(mark) + ' cm' : null, [8, 6]); if (phase === 'aim') { ctx.fillStyle = C.coral; ctx.beginPath(); ctx.arc(W - 20, hy(mark), 7, 0, Math.PI * 2); ctx.fill(); } }
    // marcas de cada bote (al pasar por arriba)
    if (fi > 0) {
      let b = 0;
      for (let k = 1; k < fi && k < r.frames.length - 1; k++) {
        const a = r.frames[k - 1][1], c = r.frames[k][1], d = r.frames[k + 1][1];
        if (c > a + 0.5 && b === 0) continue;
        if (c < a && c <= d) { b++; const h = F - rb - c; ctx.strokeStyle = b === r.n ? C.coral : C['ink-2']; ctx.lineWidth = b === r.n ? 3 : 1.5; ctx.beginPath(); ctx.moveTo(150, c + rb); ctx.lineTo(250, c + rb); ctx.stroke();
          ctx.fillStyle = b === r.n ? C.coral : C['ink-2']; ctx.font = mono(10, 700); ctx.textAlign = 'left'; ctx.fillText(NTH(b), 256, c + rb + 4);
          if (phase === 'playing' && once('apex' + b)) JU()?.sfx.ping(b); }
      }
    }
    // la pelota: suelta con una pinza arriba, luego bota con goma
    if (fi < 0) {
      const [x, y] = r.frames[0];
      ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, 40); ctx.lineTo(x, y - rb - 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - rb - 4, y - rb + 4); ctx.lineTo(x - rb + 2, y - rb - 8); ctx.lineTo(x + rb - 2, y - rb - 8); ctx.lineTo(x + rb + 4, y - rb + 4); ctx.stroke();
      drawSkin(ctx, x, y, rb, look, 0);
    } else {
      const get = (k) => r.frames[k], imps = impactsOf(r, 'b', r.frames.length, get);
      vidaTrack('b', imps, get, fi, rb, (x, y, im, pw) => { JU()?.sfx.boing(); }, { sound: false, n: 6, ring: 14, cols: [C.ink, C['ink-2']] });
      let def = rubberAt(imps, get, r.frames.length, fi);
      if (def && r.floor === 'trampoline') def = { ...def, sx: 1 - (1 - def.sx) * 1.4, sy: 1 + (def.sy - 1) * 1.4 };
      const [x, y] = get(fi);
      ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = C.ink; const sh = Math.max(0.3, 1 - (F - rb - y) / 500); ctx.beginPath(); ctx.ellipse(x, F - 1, rb * sh * 1.1, rb * 0.22 * sh, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      drawSkin(ctx, x, y + dip, rb, look, 0, def);
      let b = 0; for (const im of imps) if (im.k <= fi) b++;
      label(x, 76, b ? NTH(Math.min(b, r.n)) + ' bounce' : 'falling…', b >= r.n ? C.coral : C['ink-2']);
    }
    if (phase === 'result') label(200, hy(r.answer) - 22, NTH(r.n) + ' bounce: ' + cm(r.answer) + ' cm', C.coral);
  }

  /* ---------- Half & Half: corta un objeto en dos mitades que pesen lo mismo ---------- */
  const CUTG = { y: 196, bx0: 22, bx1: 378, by0: 112, by1: 282, piv: [200, 404], arm: 128, hang: 64, panW: 118 };
  const CUT_ITEM = { banana: 'banana', carrot: 'carrot', bat: 'baseball bat', pin: 'bowling pin', screwdriver: 'screwdriver', broom: 'broom', lollipop: 'lollipop', kebab: 'kebab skewer', golf: 'golf club' };
  const CUT_MAT = { fruit: 'banana', carrot: 'carrot', wood: 'wood', pinwood: 'maple', steel: 'steel', rubber: 'rubber', candy: 'hard candy', paper: 'paper stick', meat: 'meat', pepper: 'pepper', onion: 'onion', tomato: 'tomato', plastic: 'plastic', graphite: 'graphite', bristle: 'bristles' };
  const CUT_RHO = { fruit: 0.95, carrot: 1.0, wood: 0.7, pinwood: 0.7, steel: 7.8, rubber: 1.2, candy: 1.5, paper: 0.45, meat: 1.05, pepper: 0.45, onion: 0.9, tomato: 0.95, plastic: 1.2, graphite: 1.6, bristle: 0.1 };
  const CUT_COL = { fruit: '#f4d23c', carrot: '#ef8a22', wood: '#c9925a', pinwood: '#f3eee4', steel: '#b4bec8', rubber: '#2c3038', candy: '#ff5a8a', paper: '#f4efe4', meat: '#8d4a2f', pepper: '#3e9d4a', onion: '#efe3ef', tomato: '#e0412f', plastic: '#e2583a', graphite: '#3a3f47', bristle: '#dcb45c' };
  // reparto de la masa a la izquierda de x (con la tabla acumulada que llega tras soltar)
  function cutShareAt(r, x) { const i = x - r.x0; if (!r.cum || i <= 0) return 0; if (i >= r.cum.length) return 1; const k = Math.floor(i), p = k > 0 ? r.cum[k - 1] : 0; return p + (r.cum[k] - p) * (i - k); }
  function cutYRange(r) {
    if (r._yr) return r._yr;
    let lo = Infinity, hi = -Infinity;
    for (const p of r.parts) {
      if (p.k === 'tube') for (const q of p.pts) { lo = Math.min(lo, q[1] - q[2]); hi = Math.max(hi, q[1] + q[2]); }
      else if (p.k === 'block') { lo = Math.min(lo, p.y0); hi = Math.max(hi, p.y1); }
      else { lo = Math.min(lo, p.cy - p.R); hi = Math.max(hi, p.cy + p.R); }
    }
    return (r._yr = [lo, hi]);
  }
  // contorno de un tubo (a lo largo de su eje, con su radio en cada punto)
  function tubePath(pts, grow = 0) {
    const L = [], Rr = [];
    pts.forEach((q, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, rr = q[2] + grow;
      L.push([q[0] + nx * rr, q[1] + ny * rr]); Rr.push([q[0] - nx * rr, q[1] - ny * rr]);
    });
    ctx.beginPath(); L.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    const e = pts[pts.length - 1], s = pts[0];
    const ae = Math.atan2(e[1] - pts[pts.length - 2][1], e[0] - pts[pts.length - 2][0]); ctx.arc(e[0], e[1], e[2] + grow, ae + Math.PI / 2, ae - Math.PI / 2, true);
    for (let i = Rr.length - 1; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]);
    const as = Math.atan2(pts[1][1] - s[1], pts[1][0] - s[0]); ctx.arc(s[0], s[1], s[2] + grow, as - Math.PI / 2, as - Math.PI * 1.5, true);
    ctx.closePath();
  }
  // a lo largo del eje: punto y normal en la fracción u
  function tubeAt(pts, u) { const f = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i, a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return { x: a[0] + dx * t, y: a[1] + dy * t, r: a[2] + (b[2] - a[2]) * t, nx: -dy / l, ny: dx / l }; }
  function drawCutObj(r) {
    const ink = C.ink;
    for (const p of r.parts) {
      const col = p.col || CUT_COL[p.m];
      ctx.save(); ctx.lineJoin = 'round'; ctx.strokeStyle = ink; ctx.lineWidth = 2;
      if (p.k === 'tube') {
        if (p.deco === 'carrot') {                                   // hojas en el extremo gordo
          const big = p.pts[0][2] > p.pts[p.pts.length - 1][2] ? p.pts[0] : p.pts[p.pts.length - 1], dir = big === p.pts[0] ? -1 : 1;
          ctx.strokeStyle = '#3f9a3a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
          const bx = big[0] + dir * big[2] * 0.7; for (const a of [-0.6, -0.25, 0.1, 0.45]) { ctx.beginPath(); ctx.moveTo(bx, big[1]); ctx.quadraticCurveTo(bx + dir * 24, big[1] + a * 26, bx + dir * 44, big[1] + a * 58); ctx.stroke(); }
          ctx.strokeStyle = ink; ctx.lineWidth = 2;
        }
        tubePath(p.pts); ctx.fillStyle = col; ctx.fill(); ctx.stroke();
        ctx.save(); tubePath(p.pts); ctx.clip();
        // brillo
        ctx.globalAlpha = 0.28; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath();
        for (let k = 0; k <= 20; k++) { const q = tubeAt(p.pts, 0.04 + k * 0.046), up = q.ny <= 0 ? 1 : -1; const x = q.x + up * q.nx * q.r * 0.45, y = q.y + up * q.ny * q.r * 0.45; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke(); ctx.globalAlpha = 1;
        if (p.deco === 'banana') { ctx.fillStyle = '#5b3a1a'; for (const q of [p.pts[0], p.pts[p.pts.length - 1]]) { ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(4, q[2] + 1), 0, Math.PI * 2); ctx.fill(); }
          ctx.strokeStyle = 'rgba(150,110,20,.45)'; ctx.lineWidth = 1.5; ctx.beginPath(); for (let k = 2; k <= 58; k++) { const q = tubeAt(p.pts, k / 60); const x = q.x + q.nx * q.r * 0.25, y = q.y + q.ny * q.r * 0.25; k > 2 ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
        if (p.deco === 'carrot') { ctx.strokeStyle = 'rgba(120,50,0,.4)'; ctx.lineWidth = 1.4; for (let k = 1; k < 9; k++) { const q = tubeAt(p.pts, k / 9); ctx.beginPath(); ctx.moveTo(q.x - 3, q.y - q.r * 0.6); ctx.quadraticCurveTo(q.x + 2, q.y, q.x - 3, q.y + q.r * 0.5); ctx.stroke(); } }
        if (p.deco === 'bat' || p.deco === 'handle' || p.deco === 'skewer') { ctx.strokeStyle = 'rgba(90,50,10,.28)'; ctx.lineWidth = 1.2; for (const o of [-0.35, 0.3]) { ctx.beginPath(); for (let k = 0; k <= 30; k++) { const q = tubeAt(p.pts, k / 30); const x = q.x + q.nx * q.r * o, y = q.y + q.ny * q.r * o; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); } }
        if (p.deco === 'pin') { ctx.strokeStyle = '#d62828'; ctx.lineWidth = 3.5; for (const u of [0.6, 0.66]) { const q = tubeAt(p.pts, p.pts[0][2] > p.pts[p.pts.length - 1][2] ? u : 1 - u); ctx.beginPath(); ctx.moveTo(q.x, q.y - q.r - 2); ctx.lineTo(q.x, q.y + q.r + 2); ctx.stroke(); } }
        if (p.deco === 'grip') { ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1.5; for (let k = 1; k < 12; k++) { const q = tubeAt(p.pts, k / 12); ctx.beginPath(); ctx.moveTo(q.x, q.y - q.r); ctx.lineTo(q.x, q.y + q.r); ctx.stroke(); } }
        if (p.deco === 'sdhandle') { ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 2; for (const o of [-0.5, 0, 0.5]) { ctx.beginPath(); for (let k = 2; k <= 28; k++) { const q = tubeAt(p.pts, k / 30); const x = q.x + q.nx * q.r * o, y = q.y + q.ny * q.r * o; k > 2 ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); } }
        if (p.deco === 'shaft' && p.m === 'steel') { ctx.fillStyle = '#7d8893'; const e = p.pts[0][2] < p.pts[p.pts.length - 1][2] ? p.pts[0] : p.pts[p.pts.length - 1]; ctx.fillRect(e[0] - 4, e[1] - 1, 8, 2); }
        ctx.restore();
      } else if (p.k === 'block') {
        const w = p.x1 - p.x0, h = p.y1 - p.y0;
        if (p.deco === 'bristles') {
          ctx.fillStyle = col; roundRect(p.x0, p.y0, w, h, 6); ctx.fill();
          ctx.strokeStyle = 'rgba(110,80,20,.55)'; ctx.lineWidth = 1.2; const d = p.dir || 1;
          for (let y = p.y0 + 4; y < p.y1 - 2; y += 4.5) { ctx.beginPath(); ctx.moveTo(d > 0 ? p.x0 : p.x1, y); ctx.lineTo(d > 0 ? p.x1 - 2 : p.x0 + 2, y + (y - (p.y0 + p.y1) / 2) * 0.12); ctx.stroke(); }
          ctx.strokeStyle = ink; ctx.lineWidth = 2; roundRect(p.x0, p.y0, w, h, 6); ctx.stroke();
        } else if (p.deco === 'tomato') {
        } else {
          const rr = p.deco === 'meat' ? 6 : p.deco === 'pepper' ? 9 : p.deco === 'onion' ? 7 : 3;
          ctx.fillStyle = col; roundRect(p.x0, p.y0, w, h, rr); ctx.fill(); ctx.stroke();
          if (p.m === 'steel') { const g = ctx.createLinearGradient(p.x0, p.y0, p.x1, p.y1); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.18)'); ctx.fillStyle = g; roundRect(p.x0, p.y0, w, h, rr); ctx.fill();
            if (p.deco === 'clubhead') { ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 1; for (let y = p.y0 + h * 0.45; y < p.y1 - 3; y += 4) { ctx.beginPath(); ctx.moveTo(p.x0 + 4, y); ctx.lineTo(p.x1 - 4, y); ctx.stroke(); } } }
          if (p.deco === 'meat') { ctx.strokeStyle = 'rgba(30,10,0,.55)'; ctx.lineWidth = 2.5; for (const f of [0.3, 0.65]) { ctx.beginPath(); ctx.moveTo(p.x0 + w * 0.15, p.y0 + h * f); ctx.lineTo(p.x1 - w * 0.15, p.y0 + h * (f + 0.12)); ctx.stroke(); } }
          if (p.deco === 'pepper') { ctx.fillStyle = 'rgba(255,255,255,.25)'; roundRect(p.x0 + 4, p.y0 + 4, w * 0.3, h - 8, 4); ctx.fill(); }
          if (p.deco === 'onion') { ctx.strokeStyle = 'rgba(150,90,150,.5)'; ctx.lineWidth = 1.3; for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(p.x0 + w * k / 4, p.y0 + 3); ctx.lineTo(p.x0 + w * k / 4, p.y1 - 3); ctx.stroke(); } }
          if (p.deco === 'ferrule') { ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(p.x0 + 2, p.y0 + 3, 3, h - 6); }
        }
      } else if (p.k === 'ball') {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.cx, p.cy, p.R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(p.cx - p.R * 0.35, p.cy - p.R * 0.35, p.R * 0.28, 0, Math.PI * 2); ctx.fill();
        if (p.deco === 'tomato') { ctx.strokeStyle = '#2f7a2a'; ctx.lineWidth = 2.5; for (let k = 0; k < 5; k++) { const a = k * 1.256 - 1.57; ctx.beginPath(); ctx.moveTo(p.cx, p.cy - p.R + 2); ctx.lineTo(p.cx + Math.cos(a) * 6, p.cy - p.R + 2 + Math.sin(a) * 4 + 3); ctx.stroke(); } }
      } else if (p.k === 'disc') {
        ctx.fillStyle = '#fff4f7'; ctx.beginPath(); ctx.arc(p.cx, p.cy, p.R, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.arc(p.cx, p.cy, p.R, 0, Math.PI * 2); ctx.clip();
        const cols = ['#ff5a8a', '#ffd166', '#5ec2ff'];
        for (let k = 0; k < 3; k++) { ctx.strokeStyle = cols[k]; ctx.lineWidth = p.R * 0.16; ctx.beginPath(); for (let a = 0; a < Math.PI * 6; a += 0.12) { const rr = (a / (Math.PI * 6)) * p.R; const x = p.cx + Math.cos(a + k * 2.09) * rr, y = p.cy + Math.sin(a + k * 2.09) * rr; a ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
        ctx.restore(); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.cx, p.cy, p.R, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.ellipse(p.cx - p.R * 0.4, p.cy - p.R * 0.45, p.R * 0.25, p.R * 0.12, -0.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }
  // una mitad del objeto (clip a un lado del corte) dibujada con su base en (x, y), girada y a escala
  function drawCutHalf(r, c, left, x, y, s, rot) {
    const [lo, hi] = cutYRange(r), a = left ? r.x0 : c, b = left ? c : r.x1;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); ctx.translate(-(a + b) / 2, -hi);
    ctx.beginPath(); ctx.rect(a - 2, lo - 80, b - a + 2, hi - lo + 160); ctx.clip();
    drawCutObj(r);
    // cara del corte
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c, lo); ctx.lineTo(c, hi); ctx.stroke();
    ctx.restore();
  }
  const cutFit = (r, c, left) => { const [lo, hi] = cutYRange(r), w = left ? c - r.x0 : r.x1 - c; return Math.min(0.62, (CUTG.panW - 12) / Math.max(10, w), 70 / Math.max(10, hi - lo)); };
  function cutCleaver(x, yb, alpha = 1) {             // cuchillo de cocina con el filo en (x, yb)
    ctx.save(); ctx.globalAlpha = alpha; ctx.lineJoin = 'round';
    ctx.fillStyle = '#d7dde3'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 6, yb - 92); ctx.lineTo(x + 6, yb - 92); ctx.lineTo(x + 6, yb - 6); ctx.quadraticCurveTo(x + 2, yb + 2, x - 6, yb); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x - 4, yb - 88, 2.5, 80);
    ctx.fillStyle = '#2c3038'; roundRect(x - 7.5, yb - 140, 15, 50, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d7dde3'; for (const yy of [yb - 128, yb - 110]) { ctx.beginPath(); ctx.arc(x, yy, 2.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  function drawCut(r) {
    const G = CUTG, t = phase === 'playing' ? anim.t : phase === 'result' ? 99 : -1, c = mark ?? (r.x0 + r.x1) / 2;
    const T_CUT = 0.8, T_SPLIT = 1.15, T_FLY = 1.95, total = r.grams || 100;
    // tabla de cortar
    ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.08)'; roundRect(G.bx0 + 4, G.by0 + 6, G.bx1 - G.bx0, G.by1 - G.by0, 14); ctx.fill();
    ctx.fillStyle = '#e8c48e'; roundRect(G.bx0, G.by0, G.bx1 - G.bx0, G.by1 - G.by0, 14); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(140,90,30,.22)'; ctx.lineWidth = 1.5; for (let y = G.by0 + 16; y < G.by1 - 8; y += 15) { ctx.beginPath(); ctx.moveTo(G.bx0 + 10, y); ctx.bezierCurveTo(140, y + 4, 260, y - 4, G.bx1 - 10, y + 2); ctx.stroke(); }
    ctx.fillStyle = C.paper; ctx.beginPath(); ctx.ellipse(G.bx1 - 22, G.by0 + 20, 10, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.font = mono(10, 700); ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(70,45,10,.75)'; ctx.fillText((CUT_ITEM[r.item] || r.item).toUpperCase() + ' · ' + total + ' g', G.bx0 + 12, G.by1 - 10);
    // balanza de dos platillos
    const L = cutShareAt(r, c), gl = Math.round(total * L), gr = total - gl, diff = r.cum ? (gr - gl) / total : 0;
    const thF = Math.max(-0.3, Math.min(0.3, diff * 2.4)), tau = t - T_FLY;
    const th = t < T_FLY ? 0 : thF * (1 - Math.exp(-3.2 * tau) * Math.cos(8.5 * tau));
    const [px, py] = G.piv, ex = Math.cos(th) * G.arm, ey = Math.sin(th) * G.arm;
    const hl = [px - ex, py - ey], hr = [px + ex, py + ey];
    ctx.save(); ctx.strokeStyle = C.ink; ctx.fillStyle = C.ink; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, 532); ctx.stroke();
    roundRect(px - 52, 530, 104, 12, 5); ctx.fill();
    ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hl[0], hl[1]); ctx.lineTo(hr[0], hr[1]); ctx.stroke();
    ctx.fillStyle = C.mostaza; ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
    // aguja
    ctx.strokeStyle = C.coral; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.sin(th) * 40, py - Math.cos(th) * 40); ctx.stroke();
    ctx.restore();
    const pans = [hl, hr].map(([hx, hy]) => {
      const y = hy + G.hang;
      ctx.save(); ctx.strokeStyle = C['ink-2']; ctx.lineWidth = 1.5;
      for (const dx of [-G.panW / 2 + 6, 0, G.panW / 2 - 6]) { ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + dx, y); ctx.stroke(); }
      ctx.fillStyle = C.plate; ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(hx - G.panW / 2, y); ctx.quadraticCurveTo(hx, y + 26, hx + G.panW / 2, y); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore(); return [hx, y];
    });
    // el objeto: entero (antes de cortar) o en dos mitades que acaban en los platillos
    if (t < T_CUT) drawCutObj(r);
    else {
      const k1 = Math.min(1, (t - T_CUT) / (T_SPLIT - T_CUT)), k2 = Math.max(0, Math.min(1, (t - T_SPLIT) / (T_FLY - T_SPLIT))), e2 = ease(k2), [lo, hi] = cutYRange(r);
      for (const left of [true, false]) {
        const a = left ? r.x0 : c, b = left ? c : r.x1, sgn = left ? -1 : 1, s1 = cutFit(r, c, left), [tx, ty] = pans[left ? 0 : 1];
        const x0 = (a + b) / 2 + sgn * 14 * ease(k1), y0 = hi, rot0 = sgn * 0.06 * ease(k1);
        const x = x0 + (tx - x0) * e2, y = y0 + (ty + 4 - y0) * e2 - Math.sin(k2 * Math.PI) * 70, s = 1 + (s1 - 1) * e2, rot = rot0 * (1 - e2);
        drawCutHalf(r, c, left, x, y, s, rot);
      }
      if (phase === 'playing' && t >= T_FLY && once('cutland')) { JU()?.sfx.thud(0.8); JU()?.sfx.tock(1.2); for (const [x, y] of pans) burst(x, y, 0, -1, { n: 6, sp: 90, size: 1.6, ringSize: 22 }); }
    }
    // pesos en cada platillo
    const showW = t >= T_FLY, kW = Math.max(0, Math.min(1, (t - T_FLY) / 0.6));
    pans.forEach(([x, y], i) => {
      const g = i ? gr : gl, txt = showW ? Math.round(g * ease(kW)) + ' g' : '? g';
      const win = showW && kW >= 1 && Math.abs(gl - gr) / total <= (r.v >= 2 ? 0.025 : 0.04);
      ctx.font = mono(14, 700); const w = ctx.measureText(txt).width + 18;
      ctx.fillStyle = win ? C.good : C.ink; roundRect(x - w / 2, y + 22, w, 24, 6); ctx.fill();
      ctx.fillStyle = C.plate; ctx.textAlign = 'center'; ctx.fillText(txt, x, y + 39);
    });
    if (showW && kW >= 1 && Math.abs(gl - gr) / total <= (r.v >= 2 ? 0.025 : 0.04) && phase === 'playing' && once('cuteq')) JU()?.sfx.ding();
    // el cuchillo: bajando, cortando y subiendo; antes de soltar, el que arrastras
    if (t < 0) {
      ctx.save(); ctx.setLineDash([7, 6]); ctx.strokeStyle = C.coral; ctx.lineWidth = 2.5; const [lo, hi] = cutYRange(r);
      ctx.beginPath(); ctx.moveTo(c, lo - 14); ctx.lineTo(c, hi + 14); ctx.stroke(); ctx.restore();
      if (mark != null) cutCleaver(c, lo - 16, 0.95);
      else label(200, G.by0 - 14, 'drag the knife along the ' + (CUT_ITEM[r.item] || 'object'), C['ink-2']);
      if (mark != null) { ctx.fillStyle = C.coral; ctx.beginPath(); ctx.moveTo(c - 7, hi + 14); ctx.lineTo(c + 7, hi + 14); ctx.lineTo(c, hi + 4); ctx.closePath(); ctx.fill(); }
    } else if (t < T_SPLIT + 0.4) {
      const [lo, hi] = cutYRange(r), k = Math.min(1, t / T_CUT), yb = t < T_CUT ? (lo - 120) + (hi + 4 - (lo - 120)) * k * k : hi + 4 - Math.min(1, (t - T_CUT) / 0.4) * 160;
      cutCleaver(c, yb, t < T_CUT ? 1 : Math.max(0, 1 - (t - T_CUT) / 0.5));
      if (phase === 'playing' && t >= T_CUT && once('chop')) {
        const J = JU(); if (J) { J.sfx.impact(0.55); J.sfx.snip(); J.buzz(30); J.shake(stageEl(), 4, 200); }
        burst(c, (lo + hi) / 2, -1, -0.4, { n: 8, sp: 140, size: 1.8, cols: [C.ink, C['ink-2']] }); burst(c, (lo + hi) / 2, 1, -0.4, { n: 8, sp: 140, size: 1.8, ring: false });
        wspawn({ kind: 'flash', x: c, y: (lo + hi) / 2, size: 60, col: 'rgba(255,255,255,.9)', life: 0.25 });
      }
    }
    // resultado: el objeto en fantasma con el corte justo y el tuyo
    if (phase === 'result' && r.answer != null) {
      ctx.save(); ctx.globalAlpha = 0.22; drawCutObj(r); ctx.restore();
      const [lo, hi] = cutYRange(r);
      const vline = (x, col, dash, txt, up) => { ctx.save(); ctx.setLineDash(dash); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, lo - 10); ctx.lineTo(x, hi + 10); ctx.stroke(); ctx.restore(); label(x, up ? lo - 16 : hi + 26, txt, col); };
      const close = Math.abs(c - r.answer) < 30;
      vline(r.answer, C.good, [], 'equal weight', true);
      if (Math.abs(c - r.answer) >= 2) vline(c, C.coral, [7, 5], 'your cut', !close ? true : false);
    }
  }

  /* ---------- Botones dentro de la escena (poleas, engranajes, torre) ---------- */
  function sceneButton(x, y, w, h, text, on, col, sub) {
    ctx.save();
    ctx.fillStyle = C.ink; roundRect(x - w / 2 + 3, y - h / 2 + 4, w, h, 12); ctx.fill();
    ctx.fillStyle = on ? col : C.plate; roundRect(x - w / 2, y - h / 2, w, h, 12); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = on ? '#fff' : C.ink; ctx.font = '800 ' + (sub ? 15 : 17) + 'px "Bricolage Grotesque", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + (sub ? -6 : 1));
    if (sub) { ctx.font = mono(9, 600); ctx.fillText(sub, x, y + 11); }
    ctx.textBaseline = 'alphabetic'; ctx.restore();
  }
  const inBox = (x, y, b) => Math.abs(x - b[0]) <= b[2] / 2 && Math.abs(y - b[1]) <= b[3] / 2;
  // Poleas: se toca el peso que baja, o el botón de la balanza
  const PUL_BAL = [200, 498, 200, 46];
  function pulleyBox(r, sgn) { const s = sgn < 0 ? r.left : r.right, bs = 36 + s.m * 3.2; return [200 + sgn * 110, 322 + bs / 2, bs + 30, bs + 40]; }
  function pickPulley(r, x, y) { if (inBox(x, y, PUL_BAL)) return 0; for (const sgn of [-1, 1]) if (inBox(x, y, pulleyBox(r, sgn))) return sgn; return null; }
  function drawPulleyPick(r) {
    if (phase !== 'aim') return;
    for (const sgn of [-1, 1]) {
      const [x, y, w, h] = pulleyBox(r, sgn), on = mark === sgn;
      ctx.save(); ctx.strokeStyle = on ? C.coral : C.azul; ctx.lineWidth = on ? 3.5 : 2; if (!on) ctx.setLineDash([5, 5]);
      roundRect(x - w / 2, y - h / 2 + 8, w, h - 16, 10); ctx.stroke(); ctx.restore();
      if (on) { arrow(x, y + h / 2, x, y + h / 2 + 34, C.coral, 4); label(x, y + h / 2 + 50, 'goes down', C.coral); }
      else if (mark == null) label(x, y + h / 2 + 4, 'tap', C.azul);
    }
    sceneButton(PUL_BAL[0], PUL_BAL[1], PUL_BAL[2], PUL_BAL[3], '⚖ Stays balanced', mark === 0, C.good);
  }
  // Engranajes: sentido y velocidad con botones dibujados en la escena (o tocando la rueda de la bandera)
  const GEAR_BTN = { cw: [70, 566, 92, 46, '↻', 'clockwise'], ccw: [166, 566, 92, 46, '↺', 'counter'], fast: [262, 566, 92, 46, '🐇', 'faster'], slow: [346, 566, 72, 46, '🐢', 'slower'] };
  let gearSel = { dir: null, fast: null };
  function gearMark() { mark = gearSel.dir != null && gearSel.fast != null ? (gearSel.dir === 1 ? 0 : 2) + (gearSel.fast ? 0 : 1) : null; }
  function gearTap(r, x, y) {
    let hit = false;
    for (const [k, b] of Object.entries(GEAR_BTN)) if (inBox(x, y, b)) { hit = true; if (k === 'cw' || k === 'ccw') gearSel.dir = k === 'cw' ? 1 : -1; else gearSel.fast = k === 'fast'; }
    const g = r._gz; if (!hit && g && Math.hypot(x - g.x, y - g.y) < g.rad + 14) { hit = true; gearSel.dir = gearSel.dir === 1 ? -1 : 1; }
    if (!hit) return false;
    gearMark(); JU()?.sfx.pick(); return true;
  }
  function drawGearPick(r) {
    if (phase !== 'aim') return;
    for (const [k, b] of Object.entries(GEAR_BTN)) {
      const on = (k === 'cw' && gearSel.dir === 1) || (k === 'ccw' && gearSel.dir === -1) || (k === 'fast' && gearSel.fast === true) || (k === 'slow' && gearSel.fast === false);
      sceneButton(b[0], b[1], b[2], b[3], b[4], on, k === 'fast' || k === 'slow' ? C.mostaza : C.coral, b[5]);
    }
    const g = r._gz;
    if (g && gearSel.dir) {             // flecha grande alrededor de la rueda de la bandera
      const R0 = g.rad + 12, a0 = gearSel.dir === 1 ? -2.6 : -0.5, a1 = gearSel.dir === 1 ? -0.5 : -2.6;
      ctx.strokeStyle = C.coral; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(g.x, g.y, R0, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke();
      const ex = g.x + Math.cos(a1) * R0, ey = g.y + Math.sin(a1) * R0, tg = a1 + (gearSel.dir === 1 ? Math.PI / 2 : -Math.PI / 2);
      ctx.fillStyle = C.coral; ctx.beginPath(); ctx.moveTo(ex + Math.cos(tg) * 10, ey + Math.sin(tg) * 10); ctx.lineTo(ex + Math.cos(tg + 2.2) * 9, ey + Math.sin(tg + 2.2) * 9); ctx.lineTo(ex + Math.cos(tg - 2.2) * 9, ey + Math.sin(tg - 2.2) * 9); ctx.closePath(); ctx.fill();
    }
    if (g && gearSel.fast != null) { ctx.font = '26px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(gearSel.fast ? '🐇' : '🐢', g.x + g.rad + 22, g.y - g.rad - 6); }
    if (gearSel.dir == null && gearSel.fast == null) label(200, 532, 'pick a direction and a speed', C.azul);
  }
  // Torre: sello «It stands!» dentro de la escena
  const STANDS_BTN = [200, 118, 210, 52];
  function drawTowerPick() {
    if (phase !== 'aim') return;
    sceneButton(STANDS_BTN[0], STANDS_BTN[1], STANDS_BTN[2], STANDS_BTN[3], mark === -1 ? '✓ It stands!' : '🧱 It stands!', mark === -1, C.good, mark === -1 ? null : 'or tap the block that lands first');
  }

  /* ---------- teatro: repite una tirada fuera de la partida ----------
     Lo usa clip.js para grabar «Comparte tu fallo» (y para montar los vídeos de promoción).
     Dibuja en el mismo lienzo del juego, con la misma cámara lenta y los mismos golpes, pero
     el tiempo lo marca quien llama con tick(dt). */
  function theater(meta, shot, px = 2) {
    if (anim) cancelAnimationFrame(anim.raf);
    cancelAnimationFrame(camRaf); stageOn = true; sending = false;
    day = { ...meta, rounds: [JSON.parse(JSON.stringify(shot.pub))] };
    ({ W, H, FLOOR, R } = day);
    cv.width = Math.round(W * px); cv.height = Math.round(H * px);
    roundIdx = 0; scores = []; details = []; anim = null; phase = 'aim'; slowActive = false; vidaReset();
    cam = { z: 1, x: W / 2, y: H / 2 };
    order = (shot.order || []).slice(); mark = shot.mark; gearSel = { dir: null, fast: null };
    if (shot.pub.type === 'loop') prepLoop(day.rounds[0]);
    if (shot.pub.type === 'clock') { buildDial(shot.pub.dial); if (mark != null) setDialMark(mark); }
    let dur = 0, iT = 0, slowOn = false, hitDone = false, freeze = 0, back = 0, z0 = 1, x0 = 0, y0 = 0;
    const type = shot.pub.type, speed = type === 'race' ? 0.5 : 1, stands = type === 'tower' && shot.full.answer < 0;
    const setCam = (k, z, x, y) => { cam.z = 1 + (z - 1) * k; cam.x = W / 2 + (x - W / 2) * k; cam.y = H / 2 + (y - H / 2) * k; };
    return {
      canvas: cv, type,
      get phase() { return phase; }, get slow() { return slowActive; },
      mark(v, ord) { mark = v; if (ord) order = ord.slice(); if (type === 'clock' && v != null) setDialMark(v); },
      release() {
        day.rounds[0] = JSON.parse(JSON.stringify(shot.full)); serverPts = shot.pts; phase = 'playing'; anim = { t: 0, raf: 0 };
        const r = round();
        try { dur = stands ? 1.6 : duration(r); } catch (e) { dur = 0.05; }
        iT = dur; try { iT = impactT(r, dur); } catch (e) {}
        slowOn = SLOW.has(type) && !stands && iT > 0.7; hitDone = !SLOW.has(type) || stands; anim.focus = slowOn ? focusOf(r) : null;
        vidaReset(); JU()?.sfx.release();
        if (type === 'spring' && r.target) JU()?.sfx.boom();
      },
      // Avanza dt segundos. Devuelve 'hit' en el golpe y 'end' al terminar la animación.
      tick(dt) {
        let ev = null;
        if (phase === 'playing') {
          if (freeze > 0) freeze -= dt;
          else {
            const inSlow = slowOn && !hitDone && anim.t >= iT - SLOW_WIN;
            if (inSlow && !slowActive) { slowActive = true; JU()?.sfx.slow(); }
            let nt = anim.t + dt * speed * (inSlow ? SLOW_F : 1);
            if (!hitDone && nt >= iT) { nt = iT; hitDone = true; slowActive = false; freeze = 0.11; ev = 'hit'; JU()?.sfx.impact(POWER[type] || 0.8); }
            anim.t = Math.min(dur, nt);
          }
          if (anim.focus) setCam(ease(Math.max(0, Math.min(1, (anim.t - (iT - SLOW_WIN)) / SLOW_WIN))), 1 + ZOOM, anim.focus[0], anim.focus[1]);
          if (anim.t >= dur && freeze <= 0) { phase = 'result'; slowActive = false; back = 0; z0 = cam.z; x0 = cam.x; y0 = cam.y; ev = 'end'; }
        } else if (phase === 'result' && z0 > 1.001) {
          back += dt; const e = ease(Math.max(0, Math.min(1, (back - 0.5) / 0.45)));
          cam.z = z0 + (1 - z0) * e; cam.x = x0 + (W / 2 - x0) * e; cam.y = y0 + (H / 2 - y0) * e;
        }
        return ev;
      },
      draw() { try { draw(); } catch (e) { console.error('Gravle clip:', e); } },
      text() { const r = round(); return phase === 'result' ? (scoreRound(r) || scoreNew(r)) : null; },
      close() { stageOn = false; phase = 'done'; anim = null; slowActive = false; cam = { z: 1, x: W / 2, y: H / 2 }; },
    };
  }

  window.PhysleGame = { theater, play, fitView: () => fitView(), redraw: () => draw(), TYPE_NAME, setSkin: (look) => { skin = look || skin; draw(); }, setTrail: (look) => { trailLook = look || trailLook; },
    drawMarble: (g, x, y, r, look, ang, def) => { readColors(); drawSkin(g, x, y, r, look, ang, def); }, preview };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => draw());
})();
