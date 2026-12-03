// Gravle Studio · efectos de la app: sonidos sintetizados (sin archivos), partículas y pequeñas animaciones.
// Los sonidos solo suenan tras un toque del usuario (los navegadores lo exigen) y se pueden silenciar (se recuerda).
(function (root) {
  'use strict';
  const REDUCED = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let AC = null, master = null, muted = false;
  try { muted = localStorage.getItem('gravle-sfx') === 'off'; } catch (e) {}

  function audio() {
    if (muted) return null;
    if (!AC) {
      const C = root.AudioContext || root.webkitAudioContext; if (!C) return null;
      AC = new C(); const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      master = AC.createGain(); master.gain.value = 0.55; master.connect(comp); comp.connect(AC.destination);
    }
    if (AC.state === 'suspended') AC.resume();
    return AC;
  }
  // tono con caída rápida (opcionalmente desliza de frecuencia)
  function tone(f, dur, type, vol, f2, delay) {
    const a = audio(); if (!a) return; const t = a.currentTime + (delay || 0);
    const o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  let noiseBuf = null;
  function noise(dur, freq, q, vol, delay, sweepTo) {
    const a = audio(); if (!a) return; const t = a.currentTime + (delay || 0);
    if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = noiseBuf;
    f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur); f.Q.value = q || 1;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  let lastHover = 0;
  const SFX = {
    tap() { tone(900, 0.05, 'triangle', 0.12, 640); },
    hover() { const n = performance.now(); if (n - lastHover < 70) return; lastHover = n; tone(1500, 0.03, 'sine', 0.035); },
    select(i) { const k = 1 + (i || 0) * 0.07; tone(420 * k, 0.11, 'sine', 0.28, 980 * k); tone(840 * k, 0.08, 'triangle', 0.08, 1500 * k, 0.015); },
    unselect() { tone(760, 0.12, 'sine', 0.2, 300); },
    slam() { tone(140, 0.3, 'sine', 0.5, 42); noise(0.16, 700, 0.8, 0.28); tone(620, 0.32, 'square', 0.045, 600, 0.01); tone(931, 0.28, 'square', 0.035, 925, 0.01); },
    whoosh() { noise(0.28, 380, 1.2, 0.16, 0, 2600); },
    tick(p) { tone(1700 * (p || 1), 0.018, 'square', 0.05); },
    confirm() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.16, null, i * 0.06)); },
    nope() { tone(220, 0.09, 'square', 0.07, 160); tone(220, 0.09, 'square', 0.07, 160, 0.11); },
    ding() { tone(1320, 0.5, 'sine', 0.16); tone(1980, 0.35, 'sine', 0.06, null, 0.01); },
    hit() { tone(180, 0.16, 'sine', 0.3, 60); noise(0.08, 1800, 1, 0.12); },
    fanfare() {
      [[392, 0], [523, 0.12], [659, 0.24]].forEach(([f, d]) => { tone(f, 0.18, 'sawtooth', 0.07, null, d); tone(f * 2, 0.16, 'triangle', 0.05, null, d); });
      [523, 659, 784, 1047].forEach((f) => { tone(f, 0.9, 'sawtooth', 0.05, null, 0.4); tone(f, 0.9, 'triangle', 0.06, null, 0.4); });
      noise(0.5, 6000, 0.6, 0.05, 0.4);
    },
  };
  function sfx(name, arg) { try { if (!muted && SFX[name]) SFX[name](arg); } catch (e) {} }
  function setMuted(v) { muted = !!v; try { localStorage.setItem('gravle-sfx', muted ? 'off' : 'on'); } catch (e) {} if (muted && AC) AC.suspend(); }

  /* ---------------- partículas en una capa por encima de todo ---------------- */
  let cv = null, g = null, parts = [], running = false;
  function layer() {
    if (cv) return;
    cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60';
    document.body.appendChild(cv); g = cv.getContext('2d');
  }
  function size() { const d = Math.min(2, root.devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; g.setTransform(d, 0, 0, d, 0, 0); }
  function run() {
    if (running) return; running = true; size();
    const step = () => {
      g.clearRect(0, 0, innerWidth, innerHeight);
      parts = parts.filter((p) => p.life < p.max);
      for (const p of parts) {
        p.life++; const k = p.life / p.max;
        p.vy += p.grav; p.vx *= p.drag; p.vy *= p.drag; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        g.save(); g.globalAlpha = Math.min(1, (1 - k) * 1.6); g.translate(p.x, p.y);
        if (p.kind === 'ring') { g.strokeStyle = p.color; g.lineWidth = 3 * (1 - k) + 0.5; g.beginPath(); g.arc(0, 0, p.r + p.grow * p.life, 0, 6.283); g.stroke(); }
        else if (p.kind === 'spark') { g.strokeStyle = p.color; g.lineWidth = p.size; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-p.vx * 2.2, -p.vy * 2.2); g.stroke(); }
        else if (p.kind === 'star') { g.rotate(p.rot); g.fillStyle = p.color; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? p.size * 0.45 : p.size, a = (i / 10) * 6.283; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); }
        else { g.rotate(p.rot); g.fillStyle = p.color; g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); }
        g.restore();
      }
      if (parts.length) requestAnimationFrame(step); else { running = false; g.clearRect(0, 0, innerWidth, innerHeight); }
    };
    requestAnimationFrame(step);
  }
  function add(p) { parts.push(Object.assign({ life: 0, vx: 0, vy: 0, grav: 0, drag: 0.92, rot: Math.random() * 6, vr: 0, size: 3, r: 4, grow: 2.4, max: 30 }, p)); }
  // estallido en un punto (al elegir, al ganar…)
  function burst(x, y, colors, n, power) {
    if (REDUCED) return; layer(); const cols = [].concat(colors), pw = power || 1;
    add({ kind: 'ring', x, y, color: cols[0], r: 10, grow: 3.2 * pw, max: 20 });
    for (let i = 0; i < (n || 16); i++) {
      const a = Math.random() * 6.283, v = (2.5 + Math.random() * 5) * pw;
      add({ kind: i % 3 ? 'spark' : 'star', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: cols[i % cols.length], size: i % 3 ? 2.6 : 4 + Math.random() * 3, vr: (Math.random() - 0.5) * 0.3, max: 22 + Math.random() * 14, grav: 0.08 });
    }
    run();
  }
  // confeti desde arriba (campeón)
  function confetti(colors, n) {
    if (REDUCED) return; layer(); const cols = [].concat(colors);
    for (let i = 0; i < (n || 120); i++) add({ kind: 'confetti', x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.4, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, grav: 0.06, drag: 0.99, size: 7 + Math.random() * 7, vr: (Math.random() - 0.5) * 0.25, color: cols[i % cols.length], max: 140 + Math.random() * 60 });
    run();
  }
  function centerOf(el) { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
  // reinicia una animación CSS en un elemento
  function anim(el, cls) { if (!el || REDUCED) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  root.addEventListener('resize', () => { if (cv) size(); });

  root.GravleFX = { sfx, setMuted, isMuted: () => muted, burst, confetti, centerOf, anim, REDUCED };
})(window);
