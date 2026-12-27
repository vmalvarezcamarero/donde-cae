/* Gus en la web: asomado por detrás del borde del tablero, arriba a la derecha. Sigue el puntero (o el último
   toque) con el ojo y suelta alguna frase. No da pistas: habla de él, nunca de la respuesta.
   El juego le avisa con GusWeb.on(suceso, dato). Si este archivo falta, todo funciona igual. */
(() => {
  const G = window.Gus; if (!G) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SAY = {
    welcome: ['Thirty years in crash testing.', 'Physics? I invented falling.'],
    home: ['Today’s is easy. Trust me.', 'Already played. Flawless.', 'I’d start with a coffee.'],
    aim: ['I don’t need to look.', 'It’s just common sense.', 'My barber told me this one.', 'Three seconds. I’d need two.', 'You go first.'],
    drop: ['Here it comes.', 'Any second now.', 'Wait for it.'],
    good: ['Lucky.', 'That’s exactly what I meant.', 'I taught you that.'],
    mid: ['Close. I’d add tape.', 'The camera adds ten degrees.', 'I’d have said the same.'],
    bad: ['Finally, someone who gets it.', 'That was the wind.', 'I had that one too.'],
    endgood: ['I loosened it up for you.', 'We make a good team.'],
    end: ['We were robbed.', 'Tomorrow we get them all.'],
    rank: ['This list is upside down.', 'I let them win.'],
    shop: ['Always buy the big one.'],
    stats: ['Numbers don’t scare me.'],
    tap: ['Careful. I’m under warranty.', 'I’ve had worse.', 'Gravity. It really brings me down.', 'Number one. In parking.', 'It’s coming back. Wait.', 'Nothing a bit of tape can’t fix.'],
  };
  const last = {}, pick = (k) => { const l = SAY[k]; let i; do i = Math.floor(Math.random() * l.length); while (l.length > 1 && i === last[k]); last[k] = i; return l[i]; };

  const root = document.createElement('div'); root.className = 'gusw'; root.hidden = true;
  root.innerHTML = '<canvas aria-hidden="true"></canvas><button type="button" aria-label="Gus, the Gravle mascot"></button><span class="gusay" aria-hidden="true" hidden></span>';
  const [cv, btn, say] = root.children, g = cv.getContext('2d');
  // medidas en unidades del dibujo: x de 128 a 472, borde del tablero en EDGE y dedos por delante
  const X0 = 128, UW = 344, UH = 336, FING = 34; let k = 0, px = 1;
  function size() { const h = cv.clientHeight; if (!h) return false; px = Math.min(3, devicePixelRatio || 1); k = h / (UH + FING); const w = Math.round(cv.clientWidth * px), H = Math.round(h * px); if (cv.width !== w || cv.height !== H) { cv.width = w; cv.height = H; } return true; }

  const REST = 288, TALK = 336, HIDE = 6;     // cuánto asoma: hasta los dientes, entero o nada
  const s = { up: HIDE, x: 0, y: 0, lid: .2, pop: 0, jaw: 5, brow: 0, screw: 22 };
  let target = null, tAt = 0, talkTill = 0, popTill = 0, blinkAt = 2500, blink = 0, raf = 0, prev = 0, watching = false, dropAt = 0, hideT = 0, wander = [0, 0], wAt = 0, shown = '';

  function gaze(now) {                        // hacia dónde mira, de -1 a 1
    const b = cv.getBoundingClientRect(), cx = b.left + b.width * .42, cy = b.top + b.height * .5;
    let t = null;
    if (watching) { const st = root.parentNode.getBoundingClientRect(), u = Math.min(1, (now - dropAt) / 2600); t = [st.left + st.width * .5, st.top + st.height * u]; }
    else if (target && now - tAt < 6000) t = target;
    if (!t) { if (now > wAt) { wAt = now + 1800 + Math.random() * 2600; wander = Math.random() < .45 ? [0, .1] : [Math.random() * 1.6 - 1, Math.random() * 1.2 - .3]; } return wander; }
    const dx = t[0] - cx, dy = t[1] - cy, d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / 90); return [dx / d * m, dy / d * m];
  }
  function draw() {
    if (!size()) return;
    const talking = performance.now() < talkTill, p = G.mk({ tapes: 1, screw: s.screw, pop: s.pop, jaw: s.jaw, ps: 1 - s.pop * .4,
      lid: Math.max(blink, s.lid * (1 - s.pop)), pup: [s.x * 14, s.y * 15], head: [s.x * 7, s.y * 5, -3 + s.x * 5],
      browL: [-8 - s.brow * 6, -s.brow * 9], browR: [10 + s.brow * 5, -8 - s.brow * 9], armL: { s: 'none' }, armR: { s: 'none' } });
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    const z = k * px; g.setTransform(z, 0, 0, z, -X0 * z, 0);
    g.save(); g.beginPath(); g.rect(X0, 0, UW, UH); g.clip(); G.draw(g, 300, UH + 648 - s.up, 1, p); g.restore();
    const f = Math.max(0, Math.min(1, (s.up - 60) / 150)); if (f > 0) for (const m of [168, 432]) for (let i = -1; i <= 1; i++) {   // dedos agarrados al borde
      g.beginPath(); g.roundRect(m + i * 19 - 9, UH - 14 - 6 * f, 18, (14 + FING - 8) * f, 9); g.fillStyle = '#e79a5b'; g.fill(); g.lineWidth = 5; g.strokeStyle = G.INK; g.stroke(); }
  }
  function step(now) {
    raf = 0; if (root.hidden || document.hidden || !root.isConnected) return;
    const dt = Math.min(.05, (now - prev) / 1000 || .016); prev = now;
    const talking = now < talkTill, [gx, gy] = gaze(now), e = (a, b, v) => a + (b - a) * (1 - Math.exp(-dt * v));
    const up = hideT > now ? HIDE : talking ? TALK : REST;
    s.up = calm ? up : e(s.up, up, 9); s.x = e(s.x, gx, 14); s.y = e(s.y, gy, 14); s.pop = e(s.pop, now < popTill ? 1 : 0, 16);
    s.jaw = e(s.jaw, talking && now < talkTill - 900 && !calm ? 8 + 15 * Math.abs(Math.sin(now / 75) * Math.sin(now / 190)) : now < popTill ? 40 : 5, 22);
    s.brow = e(s.brow, talking || watching ? 1 : 0, 8); s.lid = e(s.lid, watching ? 0 : .2, 8); if (talking && !calm) s.screw += dt * 150;
    if (now > blinkAt) blinkAt = now + 2600 + Math.random() * 3600; blink = !calm && blinkAt - now < 120 ? 1 : 0;
    // quieto no se redibuja: solo cuando algo se ha movido
    const key = [s.up, s.x * 60, s.y * 60, s.pop * 50, s.jaw, s.brow * 20, s.lid * 40, s.screw, blink * 9].map(n => Math.round(n * 2)).join();
    if (key !== shown) { shown = key; draw(); } raf = requestAnimationFrame(step);
  }
  const wake = () => { if (!raf && !root.hidden) { prev = performance.now(); raf = requestAnimationFrame(step); } };
  let sayT = 0, queue = 0;
  function speak(txt, wait = 0) {
    clearTimeout(queue); queue = setTimeout(() => {
      if (root.hidden) return; clearTimeout(sayT); say.textContent = txt; say.hidden = false; const d = 1500 + txt.length * 55; talkTill = performance.now() + d; wake();
      if (!calm) say.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.3,1.6,.5,1)' });
      sayT = setTimeout(() => { say.hidden = true; }, d);
    }, wait);
  }
  const hush = () => { clearTimeout(queue); clearTimeout(sayT); say.hidden = true; talkTill = 0; };
  function place(id) {                        // cada pantalla: en el tablero al jugar, en la hoja en las demás
    const box = id === 'play' ? document.querySelector('#play .stage') : document.getElementById(id);
    if (!box || id === 'demoHome') { root.hidden = true; return; }
    hush(); watching = false; box.appendChild(root); root.hidden = false; s.up = HIDE; shown = ''; hideT = performance.now() + 450; wake();
  }
  let round = 0; const told = {};
  const once = (key, wait) => { if (told[key]) return; told[key] = 1; speak(pick(key), wait); };
  const coached = () => { const c = document.getElementById('coach'); return c && !c.hidden; };
  function on(ev, v) {
    if (ev === 'page') { place(v); if (v === 'play') round = 0; else if (v !== 'end' && SAY[v]) once(v, 1300); }
    if (ev === 'round') { watching = false; hush(); round++; setTimeout(() => { if (round % 2 === 1 && !watching && !coached()) speak(pick('aim')); }, 1500); }
    if (ev === 'drop') { hush(); watching = true; dropAt = performance.now(); if (Math.random() < .4) speak(pick('drop'), 150); }
    if (ev === 'result') { watching = false; if (v >= 85) popTill = performance.now() + 900; speak(pick(v >= 85 ? 'good' : v >= 45 ? 'mid' : 'bad'), 500); }
    if (ev === 'end') speak(pick(v >= .7 ? 'endgood' : 'end'), 2600);
  }
  const look = (e) => { target = [e.clientX, e.clientY]; tAt = performance.now(); };
  addEventListener('pointermove', look, { passive: true }); addEventListener('pointerdown', look, { passive: true });
  btn.addEventListener('click', () => { popTill = performance.now() + 500; speak(pick('tap')); });
  document.addEventListener('visibilitychange', wake); addEventListener('resize', draw);
  window.GusWeb = { on };
  const cur = ['welcome', 'warmEnd', 'home', 'play', 'end', 'rank', 'shop', 'stats'].find(id => { const e = document.getElementById(id); return e && !e.hidden; });
  if (cur) on('page', cur);
})();
