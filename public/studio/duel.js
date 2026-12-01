// Gravle Studio · pantalla del duelo: dibuja el combate de sim.js, sonidos, ganador y grabación del clip.
(function () {
  'use strict';
  const { W, H, DT, R, create } = window.DuelSim;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const S = canvas.width / 540;          // el lienzo se diseña a 540×960 y se escala (1080×1920 = vertical de TikTok)
  const CW = 540, CH = 960, TOP = 130;   // la arena (540×720) va entre la cabecera y el pie
  const FPS_STEP = 1000 / 60;
  const $ = (id) => document.getElementById(id);

  /* ---------------- sonido (sintetizado, sin archivos) ---------------- */
  let audio = null;
  function tone(freq, dur, type, gain, slide) {
    if (!audio) return;
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(gain || 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  }
  const sfx = {
    hit(n) { tone(220 + n * 25, 0.12, 'square', 0.09, 0.5); },
    clash() { tone(1200, 0.07, 'triangle', 0.05, 0.6); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.09), i * 110)); },
  };
  window.addEventListener('pointerdown', () => {
    if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; } }
  }, { once: true });

  /* ---------------- estado de la pantalla ---------------- */
  let sim, seed, intro, popups, flash, shownHp, evIndex, winnerAge, holdAfterWin;
  let speed = 1, recording = null;

  function randomSeed() { return (Math.random() * 1e9) >>> 0; }
  function seedFromUrl() { const v = new URLSearchParams(location.search).get('seed'); return v && /^\d+$/.test(v) ? Number(v) : null; }

  function start(newSeed) {
    seed = newSeed;
    sim = create(seed);
    intro = 75; popups = []; flash = [0, 0]; evIndex = 0; winnerAge = 0; holdAfterWin = 0;
    shownHp = sim.fighters.map((f) => f.hp);
    $('seedLabel').textContent = 'seed ' + seed;
    try { const u = new URL(location.href); u.searchParams.set('seed', seed); history.replaceState(null, '', u); } catch (e) {}
    caption = { text: sim.fighters[0].def.name + ' vs ' + sim.fighters[1].def.name, color: '#e9ecf5', age: 0 };
  }
  let caption = { text: '', color: '#fff', age: 0 };

  /* ---------------- eventos del combate → mensajes, números y sonidos ---------------- */
  function consumeEvents() {
    while (evIndex < sim.state.events.length) {
      const e = sim.state.events[evIndex++];
      if (e.type === 'hit') {
        const A = sim.fighters[e.by], D = sim.fighters[e.to];
        flash[e.to] = 7;
        popups.push({ x: e.x, y: e.y - 30, text: '-' + e.dmg, color: A.def.color, age: 0 });
        caption = { text: A.def.name + ' hits ' + D.def.name + ' for ' + e.dmg + '  ·  damage now ' + e.nextDmg, color: A.def.color, age: 0 };
        sfx.hit(A.hits);
      } else if (e.type === 'clash') {
        popups.push({ x: e.x, y: e.y, text: 'CLASH', color: '#ffd166', age: 0 });
        sfx.clash();
      } else if (e.type === 'win') {
        sfx.win();
      }
    }
  }

  /* ---------------- dibujo ---------------- */
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function text(str, x, y, size, color, align, weight) {
    ctx.font = (weight || 800) + ' ' + size + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle'; ctx.fillText(str, x, y);
  }

  function drawPanel(f, side) {
    const x = side === 0 ? 16 : CW / 2 + 16, w = CW / 2 - 32, d = f.def;
    text(d.name, x, 26, 20, d.color, 'left');
    text(d.weapon + ' · ' + d.rule, x, 48, 11, '#8b93ad', 'left', 600);
    // barra de vida
    const pct = Math.max(0, shownHp[side] / d.hp);
    ctx.fillStyle = '#232839'; roundRect(x, 62, w, 18, 9); ctx.fill();
    if (pct > 0) { ctx.fillStyle = pct > 0.5 ? d.color : pct > 0.25 ? '#ffd166' : '#ef476f'; roundRect(x, 62, Math.max(18, w * pct), 18, 9); ctx.fill(); }
    text(Math.ceil(f.hp) + ' HP', x + w / 2, 71.5, 11, '#0b0d14', 'center', 800);
    text('DMG ' + f.dmg + '   ·   hits ' + f.hits, x, 98, 13, '#e9ecf5', 'left', 700);
  }

  function drawFighter(f, side) {
    const o = sim.fighters[1 - side].ball.position, p = f.ball.position;
    // espada / daga
    const v = f.blade.vertices;
    ctx.beginPath(); ctx.moveTo(v[0].x, v[0].y); for (let i = 1; i < v.length; i++) ctx.lineTo(v[i].x, v[i].y); ctx.closePath();
    ctx.fillStyle = '#dfe7ee'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#7d8aa3'; ctx.stroke();
    // bola
    const white = flash[side] > 0;
    ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2);
    ctx.fillStyle = white ? '#ffffff' : f.def.color; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#0b0d14'; ctx.stroke();
    // ojos mirando al rival
    const a = Math.atan2(o.y - p.y, o.x - p.x), ex = Math.cos(a) * 5, ey = Math.sin(a) * 5;
    for (const k of [-1, 1]) {
      const cx = p.x + ex + Math.cos(a + Math.PI / 2) * 8 * k, cy = p.y + ey + Math.sin(a + Math.PI / 2) * 8 * k;
      ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 2, cy + Math.sin(a) * 2, 3, 0, Math.PI * 2); ctx.fillStyle = '#0b0d14'; ctx.fill();
    }
  }

  function render() {
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.fillStyle = '#0b0d14'; ctx.fillRect(0, 0, CW, CH);
    sim.fighters.forEach((f, i) => { shownHp[i] += (f.hp - shownHp[i]) * 0.2; if (flash[i] > 0) flash[i]--; drawPanel(f, i); });
    text('VS', CW / 2, 40, 16, '#8b93ad', 'center');

    // arena (con sacudida al golpear)
    const sh = sim.state.shake, dx = sh ? (Math.sin(sim.state.step * 7) * sh * 0.5) : 0, dy = sh ? (Math.cos(sim.state.step * 5) * sh * 0.5) : 0;
    ctx.save(); ctx.translate(dx, TOP + dy);
    ctx.fillStyle = '#12151f'; roundRect(0, 0, W, H, 18); ctx.fill();
    ctx.save(); roundRect(0, 0, W, H, 18); ctx.clip();
    ctx.strokeStyle = '#1b2030'; ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 45) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 45) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    sim.fighters.forEach((f, i) => drawFighter(f, i));
    for (const p of popups) {
      const k = p.age / 40; ctx.globalAlpha = Math.max(0, 1 - k);
      text(p.text, p.x, p.y - k * 30, 26 - k * 4, p.color, 'center', 900); ctx.globalAlpha = 1; p.age++;
    }
    popups = popups.filter((p) => p.age < 40);
    ctx.restore();
    ctx.lineWidth = 4; ctx.strokeStyle = '#2a3045'; roundRect(0, 0, W, H, 18); ctx.stroke();
    ctx.restore();

    // pie: mensaje del último evento + marca de agua
    text(caption.text, CW / 2, TOP + H + 38, 16, caption.color, 'center', 800);
    text('gravle.app', CW / 2, CH - 30, 22, '#ffffff66', 'center', 900);
    text('seed ' + seed, CW / 2, CH - 10, 10, '#8b93ad', 'center', 600);

    if (intro > 0) {                                           // presentación
      ctx.fillStyle = '#0b0d14cc'; ctx.fillRect(0, TOP, CW, H);
      const f0 = sim.fighters[0].def, f1 = sim.fighters[1].def;
      text(f0.name, CW / 2, TOP + 250, 44, f0.color, 'center', 900);
      text('vs', CW / 2, TOP + 310, 24, '#8b93ad', 'center', 700);
      text(f1.name, CW / 2, TOP + 370, 44, f1.color, 'center', 900);
      text(intro < 30 ? 'FIGHT!' : '', CW / 2, TOP + 470, 38, '#ffd166', 'center', 900);
    }

    if (sim.state.done) {                                      // pantalla de ganador
      const age = Math.min(1, winnerAge / 20), w = sim.fighters[sim.state.winner], l = sim.fighters[1 - sim.state.winner];
      ctx.fillStyle = 'rgba(11,13,20,' + 0.82 * age + ')'; ctx.fillRect(0, TOP, CW, H);
      ctx.save(); ctx.translate(CW / 2, TOP + 270); ctx.scale(0.6 + 0.4 * age, 0.6 + 0.4 * age); ctx.globalAlpha = age;
      text('WINNER', 0, -70, 22, '#8b93ad', 'center', 800);
      text(w.def.name.toUpperCase(), 0, -15, 54, w.def.color, 'center', 900);
      text(sim.state.reason === 'ko' ? 'by knockout' : 'on points (time ran out)', 0, 35, 16, '#e9ecf5', 'center', 700);
      text(w.def.name + ': ' + w.hits + ' hits · ' + w.totalDamage + ' damage · ' + Math.ceil(w.hp) + ' HP left', 0, 90, 14, '#e9ecf5', 'center', 600);
      text(l.def.name + ': ' + l.hits + ' hits · ' + l.totalDamage + ' damage', 0, 115, 14, '#8b93ad', 'center', 600);
      text('Fight ' + Math.round(sim.state.step / 60) + ' s · same seed replays it exactly', 0, 155, 12, '#8b93ad', 'center', 600);
      ctx.restore();
    }
  }

  /* ---------------- bucle ---------------- */
  let last = 0, acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!last) last = now;
    acc += Math.min(100, now - last); last = now;
    let steps = 0;
    const per = recording ? 1 : speed;
    while (acc >= FPS_STEP && steps < 8) {
      acc -= FPS_STEP;
      if (intro > 0) { intro--; continue; }
      if (!sim.state.done) { for (let k = 0; k < per; k++) { sim.step(); if (sim.state.done) break; } consumeEvents(); }
      else { winnerAge++; if (recording && ++holdAfterWin > 150) stopRecording(); }
      steps++;
    }
    if (steps === 0 && acc > 1000) acc = 0;
    render();
  }

  /* ---------------- grabar el clip (vídeo del lienzo) ---------------- */
  function pickMime() {
    const list = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    return list.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  }
  function startRecording() {
    if (!window.MediaRecorder || !canvas.captureStream) { alert('This browser can’t record the canvas. Try Chrome or Edge on desktop.'); return; }
    const mime = pickMime(), chunks = [];
    const rec = new MediaRecorder(canvas.captureStream(60), mime ? { mimeType: mime, videoBitsPerSecond: 8e6 } : {});
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const type = rec.mimeType || mime || 'video/webm', ext = /mp4/.test(type) ? 'mp4' : 'webm';
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(chunks, { type })); a.download = 'gravle-duel-' + seed + '.' + ext;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      recording = null; $('rec').disabled = false; $('rec').textContent = 'Record clip';
    };
    start(seed);                      // repite el combate desde el principio, a velocidad normal
    recording = rec; rec.start(); $('rec').disabled = true; $('rec').textContent = 'Recording…';
  }
  function stopRecording() { if (recording && recording.state !== 'inactive') recording.stop(); }

  /* ---------------- botones ---------------- */
  $('rematch').onclick = () => { if (!recording) start(randomSeed()); };
  $('replay').onclick = () => { if (!recording) start(seed); };
  $('speed').onclick = () => { speed = speed === 1 ? 3 : 1; $('speed').textContent = 'Speed ×' + speed; };
  $('rec').onclick = startRecording;

  start(seedFromUrl() ?? randomSeed());
  requestAnimationFrame(frame);
})();
