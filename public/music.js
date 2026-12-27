// Música original de Gravle, con estribillo pegadizo. Se sintetiza en directo con Web Audio, sin archivos.
// Hay tres canciones en SONGS; SONG dice cuál suena. Se carga después de juice.js.
(() => {
  const SONG = 'disco';
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // Melodías: [semicorchea, nota MIDI, duración en semicorcheas], un compás por acorde. end = último compás de la vuelta.
  // Acordes: [bajo, ...notas]. A = estribillo, B = estrofa.
  const SONGS = {
    // Nu-disco: bombo a negras, bajo en octavas y un estribillo de tres golpes que se repite
    disco: { bpm: 120, swing: 0, lead: 'synth', groove: 'disco',
      A: [[33, 57, 60, 64, 67], [29, 57, 60, 65, 69], [36, 55, 60, 64, 67], [31, 55, 59, 62, 67]],
      hook: [
        [[0, 76, 3], [3, 76, 3], [6, 76, 2], [8, 79, 2], [10, 76, 2], [12, 74, 2], [14, 72, 2]],
        [[0, 74, 3], [3, 72, 3], [6, 69, 6], [14, 72, 2]],
        [[0, 76, 3], [3, 76, 3], [6, 76, 2], [8, 79, 2], [10, 81, 2], [12, 79, 4]],
        [[0, 74, 3], [3, 76, 3], [6, 74, 6], [14, 74, 2]]],
      end: [[0, 74, 3], [3, 76, 3], [6, 79, 8]],
      B: [[29, 57, 60, 65, 69], [31, 55, 59, 62, 67], [28, 55, 59, 64, 67], [33, 57, 60, 64, 69]],
      verse: [
        [[0, 81, 6], [6, 79, 2], [8, 77, 4], [12, 79, 4]], [[0, 79, 6], [6, 77, 2], [8, 74, 8]],
        [[0, 79, 6], [6, 76, 2], [8, 71, 4], [12, 74, 4]], [[0, 72, 6], [8, 76, 4], [12, 79, 4]]],
      vend: [[0, 72, 4], [4, 76, 4], [8, 79, 4], [12, 83, 4]] },
    // Ska de dibujos animados: guitarra a contratiempo, bajo que camina y silbido
    ska: { bpm: 144, swing: 0.22, lead: 'whistle', groove: 'ska',
      A: [[31, 59, 62, 67], [28, 59, 64, 67], [36, 60, 64, 67], [38, 57, 62, 66]],
      hook: [
        [[0, 74, 2], [2, 79, 2], [4, 79, 2], [6, 83, 2], [8, 81, 4], [12, 79, 2]],
        [[0, 76, 4], [4, 79, 6], [14, 74, 2]],
        [[0, 76, 2], [2, 79, 2], [4, 79, 2], [6, 83, 2], [8, 81, 4], [12, 79, 2]],
        [[0, 81, 4], [4, 78, 2], [6, 81, 2], [8, 74, 6]]],
      end: [[0, 81, 2], [2, 83, 2], [4, 81, 2], [6, 78, 2], [8, 79, 6]],
      B: [[36, 60, 64, 67], [38, 57, 62, 66], [35, 59, 62, 66], [28, 59, 64, 67]],
      verse: [
        [[0, 76, 4], [4, 79, 4], [8, 76, 6]], [[0, 78, 4], [4, 81, 4], [8, 78, 6]],
        [[0, 78, 4], [4, 74, 4], [8, 71, 4], [12, 74, 4]], [[0, 76, 10]]],
      vend: [[0, 76, 4], [4, 78, 4], [8, 79, 4], [12, 81, 4]] },
    // Recreativa: electro con sonido de consola antigua
    arcade: { bpm: 128, swing: 0, lead: 'chip', groove: 'arcade',
      A: [[38, 57, 62, 65], [34, 58, 62, 65], [29, 57, 60, 65], [36, 55, 60, 64]],
      hook: [
        [[0, 74, 2], [2, 77, 2], [4, 81, 2], [6, 81, 2], [8, 79, 2], [10, 77, 2], [12, 79, 4]],
        [[0, 77, 3], [3, 74, 3], [6, 74, 6]],
        [[0, 72, 2], [2, 77, 2], [4, 81, 2], [6, 81, 2], [8, 84, 2], [10, 81, 2], [12, 79, 4]],
        [[0, 79, 3], [3, 76, 3], [6, 72, 6], [14, 72, 2]]],
      end: [[0, 79, 3], [3, 81, 3], [6, 84, 8]],
      B: [[34, 58, 62, 65], [36, 55, 60, 64], [38, 57, 62, 65], [38, 57, 62, 65]],
      verse: [
        [[0, 82, 6], [6, 81, 2], [8, 77, 8]], [[0, 79, 6], [6, 77, 2], [8, 76, 8]],
        [[0, 77, 6], [6, 76, 2], [8, 74, 8]], [[0, 74, 2], [2, 77, 2], [4, 81, 8]]],
      vend: [[0, 74, 4], [4, 77, 4], [8, 79, 4], [12, 81, 4]] },
  };
  // Forma, en bloques de 8 compases: estribillo · estribillo a dos voces · estrofa · estribillo a dos voces.
  const FORM = ['A', 'A2', 'B', 'A2'];

  function engine(ctx, out, mix = {}, name = SONG) {
    const G = SONGS[name], S16 = 60 / G.bpm / 4, lv = (k) => mix[k] ?? 1;
    const node = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; };
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; if (to) b.connect(to); return b; };

    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.14;
    const bus = gain(1, comp); comp.connect(gain(0.8, out));
    const drums = filter('lowpass', 9000, 0.4, gain(lv('drums'), bus));
    const pump = gain(1, bus);                                       // baja un poco con cada bombo: es lo que hace mover la cabeza
    const keys = filter('lowpass', 2600, 0.5, filter('highpass', 180, 0.5, gain(lv('keys'), pump)));
    const low = filter('lowpass', 1100, 0.8, gain(lv('bass'), pump));
    const leadOut = filter('lowpass', G.lead === 'chip' ? 4200 : 3600, 0.6, gain(lv('lead'), bus));
    const dly = ctx.createDelay(1); dly.delayTime.value = S16 * 3;
    const fb = gain(0.28), wet = gain(0.22, bus), dlp = filter('lowpass', 2200, 0.3);
    leadOut.connect(dly); dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(wet);

    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const play = (t, end, ...os) => { for (const o of os) { o.start(t); o.stop(end); } };
    const burst = (t, v, type, f, q, dec) => {
      const s = ctx.createBufferSource(); s.buffer = noise;
      const g = gain(0, drums), bp = filter(type, f, q, g);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      s.connect(bp); s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.02);
    };
    const env = (g, t, peak, a, sus, end, rel) => {
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.setTargetAtTime(peak * sus, t + a, 0.09); g.gain.setTargetAtTime(0.0001, end, rel);
    };
    function kick(t, v = 1) {
      const o = node('sine', 160), g = gain(0, drums);
      o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.08);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.62 * v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g); play(t, t + 0.26, o); burst(t, 0.07 * v, 'highpass', 2500, 0.5, 0.012);
      pump.gain.cancelScheduledValues(t); pump.gain.setValueAtTime(0.55, t); pump.gain.linearRampToValueAtTime(1, t + S16 * 3);
    }
    const clap = (t, v = 1) => { for (const [dt, k] of [[0, 0.7], [0.011, 0.6], [0.022, 1]]) burst(t + dt, 0.3 * v * k, 'bandpass', 1700, 0.8, dt === 0.022 ? 0.15 : 0.03); };
    function snare(t, v = 1) { burst(t, 0.2 * v, 'highpass', 1600, 0.6, 0.12); const o = node('triangle', 210), g = gain(0, drums); g.gain.setValueAtTime(0.16 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); o.connect(g); play(t, t + 0.1, o); }
    const hat = (t, v = 1, open = 0) => burst(t, 0.075 * v, 'highpass', 7500, 0.5, open ? 0.11 : 0.032);
    function chord(notes, t, dur, v) {                               // golpe de teclado, corto y con cuerpo
      const g = gain(0, keys); env(g, t, 0.044 * v, 0.005, 0.45, t + dur, 0.04);
      for (const m of notes) { const f = mtof(m), a = node('sawtooth', f); a.detune.value = (m % 3 - 1) * 6; a.connect(g); play(t, t + dur + 0.18, a); }
    }
    function bass(m, t, dur, v = 1) {
      const f = mtof(m), g = gain(0, low), a = node(G.groove === 'arcade' ? 'square' : 'sawtooth', f), b = node('sine', f), ag = gain(0.32, g), bg = gain(1.1, g);
      a.connect(ag); b.connect(bg); env(g, t, 0.17 * v, 0.006, 0.7, t + dur, 0.03); play(t, t + dur + 0.2, a, b);
    }
    // la melodía: tres voces distintas según la canción
    function lead(m, t, dur, v = 1, light = false) {
      const f = mtof(m), g = gain(0, leadOut);
      if (light) { const a = node(G.lead === 'whistle' ? 'sine' : 'triangle', f); a.connect(g); env(g, t, 0.17 * v, 0.008, 0.6, t + dur * 0.9, 0.04); play(t, t + dur + 0.2, a); return; }
      if (G.lead === 'whistle') {
        const a = node('sine', f), b = node('sine', f * 2), bg = gain(0.1, g), vib = node('sine', 5.6), vg = gain(f * 0.009);
        a.frequency.setValueAtTime(f * 0.94, t); a.frequency.exponentialRampToValueAtTime(f, t + 0.045);
        vib.connect(vg); vg.connect(a.frequency); a.connect(g); b.connect(bg); env(g, t, 0.2 * v, 0.02, 0.8, t + dur * 0.92, 0.035); play(t, t + dur + 0.3, a, b, vib);
      } else if (G.lead === 'chip') {
        const a = node('square', f), b = node('square', f * 2), bg = gain(0.18, g); b.detune.value = 5; a.connect(g); b.connect(bg);
        env(g, t, 0.075 * v, 0.004, 0.6, t + dur * 0.85, 0.02); play(t, t + dur + 0.2, a, b);
      } else {
        const a = node('sawtooth', f), b = node('sawtooth', f), c = node('triangle', f), sg = gain(0.42, g); a.detune.value = 8; b.detune.value = -8;
        a.connect(sg); b.connect(sg); c.connect(g); env(g, t, 0.13 * v, 0.006, 0.5, t + dur * 0.9, 0.045); play(t, t + dur + 0.25, a, b, c);
      }
    }
    // segunda voz: la nota del acorde que queda por debajo, a una tercera o más
    const under = (m, ch) => { let best = m - 12; for (const c of ch.slice(1)) for (const o of [0, 12, 24]) { const x = c + o; if (x <= m - 3 && x > best) best = x; } return best; };

    return {
      S16,
      step(n, t) {
        const bar = Math.floor(n / 16), s = n % 16, intro = bar < 2, b = intro ? 0 : bar - 2;
        const part = intro ? 'I' : FORM[Math.floor(b / 8) % 4], inPart = b % 8, B = part === 'B';
        const ch = (B ? G.B : G.A)[(intro ? bar + 2 : b) % 4], notes = ch.slice(1), root = ch[0];
        const tt = t + (s % 4 === 2 ? G.swing * S16 * 2 : 0), last = inPart === 7 && !intro, build = B && last;
        // batería y acompañamiento, según el estilo
        if (G.groove === 'disco') {
          if (s % 4 === 0 && !(build && s >= 8)) kick(tt, B ? 0.85 : 1);
          if ((s === 4 || s === 12) && !intro) clap(tt, B ? 0.7 : 1);
          if (s % 4 === 2) hat(tt, 1.25, 1); else if (!B) hat(tt, s % 2 ? 0.4 : 0.6);
          const oct = [0, 12, 0, 12, 0, 12, 0, 12][s / 2]; if (s % 2 === 0) bass(root + (root < 33 ? 12 : 0) + oct, tt, S16 * (oct ? 1.1 : 1.7), oct ? 0.75 : 1);
          if (!intro && [3, 6, 11, 14].includes(s)) chord(notes, tt, S16 * 1.3, B ? 0.8 : 1);
          if (B && s === 0) chord(notes, tt, S16 * 10, 0.5);
        } else if (G.groove === 'ska') {
          if (s === 0 || s === 8) kick(tt, 0.9); if ((s === 4 || s === 12) && !intro) snare(tt, B ? 0.8 : 1);
          if (s % 2 === 0) hat(tt, s % 4 === 2 ? 1 : 0.6);
          if (s % 4 === 2) chord(notes.map(m => m + 12), tt, S16 * 0.9, 1.15);
          if (s % 4 === 0) bass(root + (root < 33 ? 12 : 0) + [0, 4 - (root % 12 === 4 || root % 12 === 11 ? 1 : 0), 7, 9 - (root % 12 === 4 || root % 12 === 11 ? -1 : 0)][s / 4], tt, S16 * 3);
        } else {
          if ((B ? [0, 8] : [0, 4, 8, 12]).includes(s) && !(build && s >= 8)) kick(tt); if ((s === 4 || s === 12) && !intro) snare(tt, 0.9);
          hat(tt, s % 4 === 2 ? 1.1 : s % 2 ? 0.35 : 0.55);
          if ([0, 3, 6, 8, 11, 14].includes(s)) bass(root + (root < 33 ? 12 : 0) + (s === 6 || s === 14 ? 12 : 0), tt, S16 * 1.5);
          if (!intro) { const k = notes[s % 3] + 12; if (s % 2 === 0) chord([k], tt, S16 * 0.8, 1.1); }
        }
        // redoble que anuncia la vuelta del estribillo
        if ((build || (intro && bar === 1)) && s >= 8) snare(tt, 0.25 + (s - 8) * 0.09);
        // melodía
        if (!intro) {
          const ph = B ? (last ? G.vend : G.verse[inPart % 4]) : (last ? G.end : G.hook[inPart % 4]);
          for (const [st, m, d] of ph) if (st === s) { lead(m, tt, d * S16, B ? 0.85 : 1); if (part === 'A2') lead(under(m, ch), tt, d * S16, 0.42, true); }
        }
      },
    };
  }
  const BPM = SONGS[SONG].bpm, S16 = 60 / BPM / 4;

  /* ---------- reproductor en la web ---------- */
  const J = window.Juice; if (!J) return;
  const VOL = 0.3;
  const read = () => { try { const v = localStorage.getItem('gravle:music'); return v == null ? true : JSON.parse(v); } catch (e) { return true; } };
  let on = read(), playing = false, eng = null, master = null, filt = null, timer = 0, n = 0, nextT = 0;
  function tick() {
    const c = J.ctx(); if (!c || !playing) return;
    if (nextT < c.currentTime) nextT = c.currentTime + 0.05;           // si la pestaña se durmió, no se acumulan notas
    while (nextT < c.currentTime + 0.25) { eng.step(n++, nextT); nextT += S16; }
  }
  function start() {
    if (playing || !on || !J.sound || document.hidden) return;
    const c = J.ctx(); if (!c) return;
    if (c.state === 'suspended') c.resume();
    if (!eng) {
      filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 14000; filt.Q.value = 0.7;
      master = c.createGain(); master.gain.value = 0; filt.connect(master); master.connect(c.destination);
      eng = engine(c, filt);
    }
    playing = true; n = 0; nextT = c.currentTime + 0.08;
    master.gain.cancelScheduledValues(c.currentTime); master.gain.setTargetAtTime(VOL, c.currentTime, 0.6);
    clearInterval(timer); timer = setInterval(tick, 30); tick();
  }
  function stop(fade = 0.35) {
    if (!playing) return; playing = false; clearInterval(timer);
    const c = J.ctx(); if (!c) return;
    master.gain.cancelScheduledValues(c.currentTime); master.gain.setTargetAtTime(0, c.currentTime, fade / 3);
  }
  // Durante la cámara lenta la música suena «bajo el agua»; al chocar vuelve de golpe.
  function muffle(v) {
    if (!filt) return; const c = J.ctx(); if (!c) return;
    filt.frequency.cancelScheduledValues(c.currentTime);
    filt.frequency.setTargetAtTime(v ? 520 : 14000, c.currentTime, v ? 0.07 : 0.18);
    if (playing) master.gain.setTargetAtTime(v ? VOL * 0.75 : VOL, c.currentTime, 0.1);
  }
  const sync = () => { if (on && J.sound) start(); else stop(); paint(); };

  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V6l10-2v11.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><ellipse cx="6.6" cy="17.6" rx="2.6" ry="2.1" fill="currentColor"/><ellipse cx="16.6" cy="15.6" rx="2.6" ry="2.1" fill="currentColor"/></svg>';
  const ICON_OFF = ICON.replace('</svg>', '<path d="M4 4l16 16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>');
  function paint() {
    const b = document.getElementById('musBtn'); if (!b) return;
    const lit = on && J.sound;
    b.innerHTML = lit ? ICON : ICON_OFF; b.setAttribute('aria-pressed', String(lit));
    b.setAttribute('aria-label', lit ? 'Music on' : 'Music off');
  }
  function toggle() {
    if (!J.sound) { on = true; J.setSound(true); }                // con todo silenciado, el botón de música lo activa
    else on = !on;
    try { localStorage.setItem('gravle:music', JSON.stringify(on)); } catch (e) {}
    sync();
  }
  // El navegador solo deja sonar audio tras un toque: arranca con la primera interacción.
  addEventListener('pointerdown', () => { if (on && J.sound) start(); }, true);
  addEventListener('keydown', () => { if (on && J.sound) start(); }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(0.2); else if (on && J.sound && J.ctx(false)?.state === 'running') start(); });
  document.addEventListener('DOMContentLoaded', () => { paint(); document.getElementById('musBtn')?.addEventListener('click', toggle); });
  if (document.readyState !== 'loading') paint();

  J.music = { start, stop, muffle, sync, toggle, get on() { return on; }, engine, BPM, S16, SONGS: Object.keys(SONGS) };
})();
