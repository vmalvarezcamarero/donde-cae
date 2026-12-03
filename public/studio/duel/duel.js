// Gravle Studio · pantalla del duelo: dibujo, efectos, música y sonidos sintetizados, ganador y grabación del clip (con audio).
(function () {
  'use strict';
  const { W, H, R, create, CHARACTERS, ORDER } = window.DuelSim;
  const Looks = window.DuelLooks;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const S = canvas.width / 540;          // el lienzo se diseña a 540×960 y se escala (1080×1920 = vertical de TikTok)
  const CW = 540, CH = 960;
  // Zona segura de TikTok (en el lienzo de 540×960): arriba lo tapan las pestañas «Following / For You» (~112),
  // abajo la descripción, la música y la barra (~215), y a la derecha los botones de me gusta/comentarios (~90, desde y≈395).
  const SAFE = { top: 112, bottom: CH - 215, left: 30, right: CW - 30 };       // márgenes simétricos: todo va centrado en la pantalla
  const BTN_X = 437;                                                          // los botones de la derecha empiezan hacia x≈437 (desde y≈395)
  const PANEL_H = 106, ARENA_Y = SAFE.top + PANEL_H + 6;                       // la cabecera va justo bajo la zona tapada
  const SC = Math.min((SAFE.bottom - ARENA_Y) / H, 380 / W);                  // arena de 540×720 escalada; máx. 380 de ancho para no rozar los botones
  const AX = (CW - W * SC) / 2, AY = ARENA_Y + ((SAFE.bottom - ARENA_Y) - H * SC) / 2;
  let guides = false;
  const FPS_STEP = 1000 / 60;
  const INTRO = 180, WIN_OVERLAY = 70, WIN_END = 300;   // fotogramas: presentación, aparece el ganador, fin del clip
  const $ = (id) => document.getElementById(id);
  const rnd = (a, b) => a + Math.random() * (b - a);   // solo para efectos visuales: el combate (sim.js) no usa azar del navegador

  /* =====================================================================
     AUDIO — todo sintetizado (sin archivos). Se mezcla también en la grabación.
     ===================================================================== */
  let audio = null, master = null, recDest = null, musicBus = null, sfxBus = null, noiseBuf = null, muted = false;

  function ensureAudio() {
    if (!audio) {
      try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; return false; }
      master = audio.createGain(); master.gain.value = muted ? 0 : 0.7;
      const comp = audio.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 14; comp.attack.value = 0.003; comp.release.value = 0.2;
      master.connect(comp); comp.connect(audio.destination);
      recDest = audio.createMediaStreamDestination(); comp.connect(recDest);          // lo que se oye = lo que se graba
      musicBus = audio.createGain(); musicBus.gain.value = 0.55; musicBus.connect(master);
      sfxBus = audio.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
      noiseBuf = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (audio.state === 'suspended') audio.resume();
    return true;
  }
  function setMuted(m) {
    muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.7, audio.currentTime, 0.02);
    $('mute').textContent = m ? '🔇 Sound off' : '🔊 Sound on';
  }
  function envelope(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function osc(type, f0, f1, t, dur, peak, dest, attack) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    envelope(g, t, attack || 0.004, peak, dur); o.connect(g).connect(dest || sfxBus); o.start(t); o.stop(t + dur + 0.06);
  }
  function noise(t, dur, peak, ftype, f0, f1, q, dest, attack) {
    const s = audio.createBufferSource(); s.buffer = noiseBuf;
    const f = audio.createBiquadFilter(); f.type = ftype; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q || 1;
    const g = audio.createGain(); envelope(g, t, attack || 0.003, peak, dur);
    s.connect(f).connect(g).connect(dest || sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.06);
  }
  const sfx = {
    hit(n, dmg) {                      // golpe: bajo contundente + chasquido + metal; más grave y fuerte cuanto más daño
      if (!audio) return; const t = audio.currentTime, big = Math.min(1, dmg / 24);
      osc('sine', 170 + n * 5, 36, t, 0.24 + 0.12 * big, 0.95);
      noise(t, 0.14, 0.45 + 0.25 * big, 'highpass', 1400);
      osc('triangle', 650 + n * 45, 240, t, 0.18, 0.2);
      osc('square', 1900 + n * 70, 800, t, 0.05, 0.05);
    },
    clash() {                          // espadas chocando
      if (!audio) return; const t = audio.currentTime;
      osc('triangle', 1760, 1700, t, 0.3, 0.13); osc('triangle', 2637, 2600, t, 0.22, 0.09); osc('square', 3520, 3000, t, 0.06, 0.04);
      noise(t, 0.1, 0.3, 'highpass', 4500);
    },
    slam(power) {                       // golpe seco al entrar cada luchador en la presentación
      if (!audio) return; const t = audio.currentTime;
      osc('sine', 150, 38, t, 0.22, 0.8 * power); noise(t, 0.09, 0.4 * power, 'lowpass', 2800, 300);
    },
    pop(i) { if (audio) osc('triangle', 520 + i * 170, 0, audio.currentTime, 0.14, 0.16); },
    lunge() { if (audio) noise(audio.currentTime, 0.4, 0.32, 'bandpass', 300, 2600, 2.5, null, 0.14); },
    riser() {                          // subida de tensión antes del «FIGHT!»
      if (!audio) return; const t = audio.currentTime;
      noise(t, 0.85, 0.3, 'bandpass', 200, 3500, 3, null, 0.7);
      osc('sawtooth', 110, 440, t, 0.85, 0.07, null, 0.7);
    },
    stinger() {
      if (!audio) return; const t = audio.currentTime;
      osc('sine', 120, 34, t, 0.6, 1); noise(t, 0.35, 0.5, 'highpass', 2000);
      osc('sawtooth', 220, 440, t, 0.4, 0.1); osc('sawtooth', 330, 660, t, 0.4, 0.07);
    },
    ko() {                             // KO: explosión grave
      if (!audio) return; const t = audio.currentTime;
      osc('sine', 120, 26, t, 1.3, 1); osc('sawtooth', 240, 50, t, 0.7, 0.22);
      noise(t, 1, 0.65, 'lowpass', 3500, 160, 0.7); noise(t, 0.25, 0.7, 'highpass', 2200);
    },
    fanfare() {                        // fanfarria del ganador
      if (!audio) return; const t = audio.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { osc('square', f, 0, t + i * 0.11, 0.28, 0.06); osc('triangle', f, 0, t + i * 0.11, 0.3, 0.1); });
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f) => { osc('square', f, 0, t + 0.5, 1.3, 0.04); osc('triangle', f, 0, t + 0.5, 1.4, 0.07); });
      osc('sine', 130.8, 0, t + 0.5, 1.4, 0.3);
    },
  };

  /* música: bucle de 4 compases a 148 bpm (kick, caja, hats, bajo, arpegio), la intensidad sube cuando queda poca vida */
  const BPM = 148, ROOTS = [55, 43.65, 49, 41.2];             // La, Fa, Sol, Mi
  const ARP = [0, 3, 7, 12, 7, 3, 0, 3, 7, 12, 15, 12, 7, 12, 7, 3];
  let mus = null, intensity = 0;
  const semi = (f, n) => f * Math.pow(2, n / 12);
  function musicStart() {
    if (!audio) return; musicStop();
    mus = { step: 0, next: audio.currentTime + 0.05, timer: null, gain: audio.createGain() };
    mus.gain.gain.value = 1; mus.gain.connect(musicBus); schedule();
  }
  function musicStop(fade) {
    if (!mus) return; const m = mus; mus = null; clearTimeout(m.timer);
    if (audio) { m.gain.gain.setTargetAtTime(0, audio.currentTime, fade || 0.05); setTimeout(() => { try { m.gain.disconnect(); } catch (e) {} }, 1500); }
  }
  function schedule() {
    if (!mus || !audio) return;
    while (mus.next < audio.currentTime + 0.2) { musicStep(mus.step, mus.next, mus.gain); mus.next += 60 / BPM / 4; mus.step++; }
    mus.timer = setTimeout(schedule, 40);
  }
  function musicStep(n, t, bus) {
    const s = n % 16, bar = Math.floor(n / 16), root = ROOTS[bar % 4], hot = intensity > 0.55;
    if (s % 4 === 0 || (hot && s === 10)) { osc('sine', 150, 42, t, 0.2, 0.9, bus); }                         // bombo
    if (s === 4 || s === 12) { noise(t, 0.14, 0.32, 'bandpass', 1800, null, 0.8, bus); osc('triangle', 220, 140, t, 0.1, 0.18, bus); }   // caja
    if (s % 2 === 0 || hot) noise(t, 0.04, hot ? 0.14 : 0.1, 'highpass', 7000, null, 1, bus);                  // hi-hat
    if (s === 14) noise(t, 0.18, 0.1, 'highpass', 6000, null, 1, bus);
    if (s % 2 === 0) {                                                                                         // bajo en corcheas
      const f = semi(root, (s === 6 || s === 14) ? 12 : 0), o = audio.createOscillator(), g = audio.createGain(), lp = audio.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(200, t + 0.2);
      envelope(g, t, 0.005, 0.3, 0.2); o.connect(lp).connect(g).connect(bus); o.start(t); o.stop(t + 0.3);
    }
    if (bar >= 1 || hot) {                                                                                     // arpegio
      const f = semi(root * 4, ARP[s]), o = audio.createOscillator(), g = audio.createGain(), lp = audio.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = hot ? 3600 : 1800;
      envelope(g, t, 0.004, hot ? 0.075 : 0.045, 0.13); o.connect(lp).connect(g).connect(bus); o.start(t); o.stop(t + 0.2);
    }
  }
  window.addEventListener('pointerdown', ensureAudio, { capture: true });

  /* =====================================================================
     ESTADO DE LA PANTALLA
     ===================================================================== */
  let sim, seed, intro, popups, flash, shownHp, evIndex, winnerAge;
  let parts, rings, conf, trails, tips, freeze, punch, shakeAmt, whiteFlash, combo, caption;
  let speed = 1, recording = null;
  let camX = W / 2, camY = H / 2, camZ = 1;                          // cámara dentro de la arena: se acerca a los luchadores para que se vean grandes en el móvil
  const CAM_ON = new URLSearchParams(location.search).get('cam') !== '0' && new URLSearchParams(location.search).get('fx') !== '0', CAM_MAX = 1.5, CAM_PAD = 215;
  let camVW = W / 2, camVH = H / 2;                                   // mitad de lo que se ve ahora de la arena (para mantener los textos dentro)
  let pick = [ORDER[0], ORDER[1]], serie = '';                      // pareja elegida y marcador de la serie
  const EMBED = !!new URLSearchParams(location.search).get('embed');   // modo demo: sin botones, combates en bucle
  // Modo app (Battle Maker): la página va dentro de un iframe y la controla /studio/app/ con mensajes.
  const QP = new URLSearchParams(location.search), APP = QP.get('app') === '1';
  const HOOK = (QP.get('hook') || '').slice(0, 60), HANDLE = (QP.get('handle') || '').slice(0, 30);
  const SLOWMO = QP.get('slowmo') === '1', FX = QP.get('fx') !== '0', CAPS = QP.get('cap') !== '0';
  let koStep = Infinity, slowAcc = 0, slowPhase = false, progT = 0;
  // Modo «hype» (app): narra el combate con subtítulos grandes y emojis según lo que pasa, como los vídeos de la cuenta.
  const HYPE = APP && QP.get('hype') !== '0', CTA = (QP.get('cta') || '').slice(0, 60);
  const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  let hype = null, stickers = [], hy = null, nowMs = 0;
  function resetHype() { hype = null; stickers = []; hy = { first: false, low: [false, false], back: [false, false], gap: [0, 0], asked: false, said: 0 }; }
  function say(textStr, color, emoji, prio, big) {                 // un subtítulo nuevo solo pisa al actual si es más importante o el actual ya ha durado
    if (!HYPE) return;
    if (hype && nowMs - hype.t0 < 900 && (prio || 1) < hype.prio) return;
    hype = { text: textStr, color: color || '#ffffff', t0: nowMs, prio: prio || 1, big: !!big };
    if (emoji) sticker(emoji);
  }
  function sticker(ch) {
    const spots = [[0.82, 0.30], [0.18, 0.30], [0.82, 0.70], [0.18, 0.70]], sp = spots[stickers.length % spots.length];
    stickers.push({ ch, x: AX + W * SC * sp[0], y: AY + H * SC * sp[1], t0: nowMs, rot: (Math.random() - 0.5) * 0.5 });
  }
  function drawHype() {
    if (!HYPE) return;
    stickers = stickers.filter((st) => nowMs - st.t0 < 1300);
    for (const st of stickers) {
      const k = (nowMs - st.t0) / 1300, sc = easeOutBack(k * 6) * (k > 0.85 ? (1 - k) / 0.15 : 1);
      ctx.save(); ctx.translate(st.x, st.y); ctx.rotate(st.rot + Math.sin(nowMs / 90) * 0.12); ctx.scale(sc, sc);
      ctx.font = '64px ' + EMOJI_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(st.ch, 0, 0); ctx.restore();
    }
    if (!hype) return;
    const age = nowMs - hype.t0, life = hype.big ? 1600 : 1250; if (age > life) { hype = null; return; }
    const k = easeOutBack(age / 140), fade = age > life - 200 ? (life - age) / 200 : 1, size0 = hype.big ? 58 : 40;
    ctx.save(); ctx.globalAlpha = Math.max(0, fade); ctx.translate(CW / 2, SAFE.bottom + 40); ctx.scale(k, k);
    ctx.font = '900 ' + size0 + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const sz = Math.min(size0, size0 * (CW - 40) / Math.max(1, ctx.measureText(hype.text).width));
    text(hype.text, 0, 0, sz, hype.color, 'center', 900, '#0b0d14'); ctx.restore();
  }

  function validId(id) { return ORDER.includes(id); }
  function fixPair() { if (pick[0] === pick[1]) pick[1] = ORDER[(ORDER.indexOf(pick[0]) + 1) % ORDER.length]; }
  function randomPair() {
    const a = ORDER[Math.floor(Math.random() * ORDER.length)]; let b;
    do { b = ORDER[Math.floor(Math.random() * ORDER.length)]; } while (b === a);
    pick = [a, b];
  }
  function pairFromUrl() {
    const q = new URLSearchParams(location.search), a = q.get('a'), b = q.get('b');
    if (validId(a) && validId(b) && a !== b) pick = [a, b];
  }

  /* rivalidades: cuántas veces ha ganado cada uno en esta pareja (se guarda en el navegador; un mismo combate no cuenta dos veces) */
  const RIV_KEY = 'gravle-studio-rivalries';
  const rivKey = () => [...pick].sort().join('-');
  function rivLoad() { try { return JSON.parse(localStorage.getItem(RIV_KEY)) || {}; } catch (e) { return {}; } }
  function rivSave(all) { try { localStorage.setItem(RIV_KEY, JSON.stringify(all)); } catch (e) {} }
  function rivText() {
    if (APP) return '';
    const r = rivLoad()[rivKey()]; if (!r) return '';
    const wa = r.w[pick[0]] || 0, wb = r.w[pick[1]] || 0; if (!wa && !wb) return '';
    return CHARACTERS[pick[0]].name + ' ' + wa + ' – ' + wb + ' ' + CHARACTERS[pick[1]].name;
  }
  function rivCount() {
    if (APP) return;
    if (EMBED) return;
    const all = rivLoad(), k = rivKey(), r = all[k] || { w: {}, seeds: [] }, id = sim.fighters[sim.state.winner].def.id;
    if (!r.seeds.includes(seed)) { r.seeds.push(seed); if (r.seeds.length > 300) r.seeds.shift(); r.w[id] = (r.w[id] || 0) + 1; all[k] = r; rivSave(all); }
    serie = rivText();
  }

  function randomSeed() { return (Math.random() * 1e9) >>> 0; }
  function seedFromUrl() { const v = new URLSearchParams(location.search).get('seed'); return v && /^\d+$/.test(v) ? Number(v) : null; }

  function start(newSeed) {
    fixPair(); seed = newSeed; sim = create(seed, [CHARACTERS[pick[0]], CHARACTERS[pick[1]]]); serie = rivText();
    $('selA').value = pick[0]; $('selB').value = pick[1];
    intro = INTRO; popups = []; parts = []; rings = []; conf = []; flash = [0, 0]; trails = [[], []]; tips = [[], []];
    evIndex = 0; winnerAge = 0; freeze = 0; punch = 0; shakeAmt = 0; whiteFlash = 0; combo = { who: -1, n: 0 }; intensity = 0;
    shownHp = sim.fighters.map((f) => f.hp); camX = W / 2; camY = H / 2; camZ = 1;
    $('seedLabel').textContent = 'seed ' + seed;
    try { const u = new URL(location.href); u.searchParams.set('seed', seed); u.searchParams.set('a', pick[0]); u.searchParams.set('b', pick[1]); history.replaceState(null, '', u); } catch (e) {}
    caption = { text: sim.fighters[0].def.name + ' vs ' + sim.fighters[1].def.name, color: '#e9ecf5' };
    musicStop(0.03); sfx.riser();
    koStep = Infinity; slowAcc = 0; slowPhase = false;
    resetHype();
    if (SLOWMO || HYPE) try { koStep = window.DuelSim.runToEnd(seed, [CHARACTERS[pick[0]], CHARACTERS[pick[1]]]).steps; } catch (e) {}
  }

  /* ---------------- efectos ---------------- */
  function sparks(x, y, color, n, power) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(1.5, 7) * power;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rnd(16, 34), size: rnd(1.5, 3.5), color: Math.random() < 0.3 ? '#ffffff' : color });
    }
  }
  function ring(x, y, color, maxR, life, width) { rings.push({ x, y, color, r: 6, maxR, life: 0, max: life, width: width || 4 }); }
  function confetti(color) {
    const cols = [color, '#ffffff', '#ffd166', '#ef476f', '#06d6a0'];
    for (let i = 0; i < 140; i++) conf.push({ x: rnd(0, CW), y: rnd(-260, -10), vx: rnd(-1, 1), vy: rnd(1.5, 4), w: rnd(5, 10), h: rnd(3, 6), rot: rnd(0, 6.28), vr: rnd(-0.2, 0.2), color: cols[i % cols.length], sw: rnd(0, 6.28) });
  }

  /* ---------------- eventos del combate → mensajes, efectos y sonidos ---------------- */
  function consumeEvents() {
    while (evIndex < sim.state.events.length) {
      const e = sim.state.events[evIndex++];
      if (e.type === 'hit') {
        const A = sim.fighters[e.by], D = sim.fighters[e.to], col = A.def.color;
        flash[e.to] = 8; freeze = Math.min(9, 4 + Math.floor(e.dmg / 5)); shakeAmt = Math.min(15, 5 + e.dmg * 0.5);
        punch = 1; whiteFlash = Math.min(0.32, 0.12 + e.dmg / 90);
        sparks(e.x, e.y, col, 14 + Math.min(26, e.dmg), 1 + e.dmg / 30); ring(e.x, e.y, col, 50 + e.dmg * 2, 18);
        popups.push({ x: e.x, y: e.y - 36, text: '-' + e.dmg, size: 22 + Math.min(30, e.dmg * 1.6), color: '#ffffff', outline: col, age: 0, max: 46, rise: 34 });
        popups.push({ x: A.ball.position.x, y: A.ball.position.y - 48, text: 'DMG +' + A.def.grow, size: 14, color: col, outline: '#0b0d14', age: 0, max: 42, rise: 22 });
        if (combo.who === e.by) combo.n++; else combo = { who: e.by, n: 1 };
        if (combo.n >= 2) popups.push({ x: W / 2, y: H * 0.18, text: 'COMBO ×' + combo.n, size: 30 + combo.n * 4, color: '#ffd166', outline: '#0b0d14', age: 0, max: 50, rise: 14 });
        if (e.healed > 0) popups.push({ x: A.ball.position.x, y: A.ball.position.y - 70, text: '+' + e.healed + ' HP', size: 20, color: '#06d6a0', outline: '#0b0d14', age: 0, max: 44, rise: 26 });
        caption = { text: A.def.name + ' hits ' + D.def.name + ' for ' + e.dmg + (e.healed > 0 ? '  ·  heals ' + e.healed : '  ·  damage now ' + e.nextDmg), color: col };
        sfx.hit(A.hits, e.dmg);
        if (HYPE) {
          const hpA = A.hp, hpD = D.hp, low = hpD > 0 && hpD / D.def.hp <= 0.2;
          hy.gap[e.by] = Math.max(hy.gap[e.by], hpD - hpA);
          if (!hy.first) { hy.first = true; say('FIRST BLOOD!', col, '⚔️', 2); }
          else if (hpD > 0 && !hy.back[e.by] && hy.gap[e.by] >= 30 && hpA > hpD) { hy.back[e.by] = true; say('COMEBACK!', col, '😱', 4); }
          else if (low && !hy.low[e.to]) { hy.low[e.to] = true; say(Math.ceil(hpD) + ' HP LEFT!', '#ff6b81', '😰', 4); }
          else if (combo.n >= 3) say(A.def.name.toUpperCase() + ' COMBO ×' + combo.n + '!', col, combo.n >= 4 ? '🔥' : null, 3);
          else if (e.dmg >= 16) say('HUGE HIT!', col, '💥', 2);
          else if (e.healed >= 4 && Math.random() < 0.4) say(A.def.name.toUpperCase() + ' HEALS!', '#06d6a0', '💚', 1);
        }
      } else if (e.type === 'clash') {
        sparks(e.x, e.y, '#ffd166', 18, 1.3); ring(e.x, e.y, '#ffd166', 46, 14, 3);
        popups.push({ x: e.x, y: e.y - 20, text: 'CLASH', size: 24, color: '#ffd166', outline: '#0b0d14', age: 0, max: 36, rise: 20 });
        freeze = Math.max(freeze, 2); shakeAmt = Math.max(shakeAmt, 5); sfx.clash();
      } else if (e.type === 'lunge') {
        const f = sim.fighters[e.by];
        popups.push({ x: f.ball.position.x, y: f.ball.position.y - 50, text: '!', size: 34, color: f.def.color, outline: '#0b0d14', age: 0, max: 30, rise: 10 });
        caption = { text: f.def.name + ' charges!', color: f.def.color }; sfx.lunge();
      } else if (e.type === 'win') {
        sfx.ko(); if (HYPE) { hype = null; say('K.O.!', '#ffd166', '💀', 9, true); }
      }
    }
  }

  /* ---------------- dibujo ---------------- */
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function text(str, x, y, size, color, align, weight, outline) {
    ctx.font = (weight || 800) + ' ' + size + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    if (outline) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size * 0.16); ctx.strokeStyle = outline; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }
  const easeOutBack = (k) => { const c = 1.9; k = Math.min(1, Math.max(0, k)); return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

  function fitText(str, x, y, size, minSize, maxW, color, align, weight) {      // reduce la letra hasta que el texto cabe en su columna
    let sz = size; ctx.font = (weight || 600) + ' ' + sz + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    while (sz > minSize && ctx.measureText(str).width > maxW) { sz -= 0.5; ctx.font = (weight || 600) + ' ' + sz + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'; }
    text(str, x, y, sz, color, align, weight);
  }
  function drawPanel(f, side) {
    const gap = 30, w = (SAFE.right - SAFE.left - gap) / 2, x = side === 0 ? SAFE.left : SAFE.left + w + gap, y0 = SAFE.top, d = f.def;
    const low = shownHp[side] / d.hp < 0.25, jit = low && !sim.state.done ? Math.sin(sim.state.step * 1.7) * 1.2 : 0;
    text(d.name, x, y0 + 14, 27, d.color, 'left');
    fitText(d.rule.charAt(0).toUpperCase() + d.rule.slice(1), x, y0 + 38, 15, 11, w, '#b4bbd4', 'left', 700);   // solo la regla: el arma ya se ve en pantalla
    const pct = Math.max(0, shownHp[side] / d.hp), by = y0 + 52 + jit, bh = 25;
    ctx.fillStyle = '#232839'; roundRect(x, by, w, bh, bh / 2); ctx.fill();
    if (pct > 0) {
      const c = pct > 0.5 ? d.color : pct > 0.25 ? '#ffd166' : '#ef476f', bw = Math.max(bh, w * pct);
      ctx.fillStyle = c; roundRect(x, by, bw, bh, bh / 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.25; roundRect(x, by, bw, bh / 2, bh / 4); ctx.fill(); ctx.globalAlpha = 1;
    }
    text(Math.ceil(f.hp) + ' HP', x + w / 2, by + bh / 2 + 1, 16, '#0b0d14', 'center', 900);
    text('DMG ' + f.dmg + '  ·  hits ' + f.hits, x, y0 + 93, 18, '#e9ecf5', 'left', 800);
  }

  function bladeGeometry(f) {                                  // dirección de la hoja y su punta
    const p = f.ball.position, b = f.blade.position, dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d, reach = R + f.def.bladeLen - 6;
    return { ux, uy, tx: p.x + ux * reach, ty: p.y + uy * reach };
  }

  function drawFighter(f, side) {
    const loser = sim.state.done && sim.state.reason === 'ko' && side !== sim.state.winner;
    if (loser && winnerAge > 2) return;                        // el perdedor «estalla» en el KO
    const o = sim.fighters[1 - side].ball.position, p = f.ball.position, col = f.def.color;
    const winner = sim.state.done && side === sim.state.winner;
    const by = winner ? -Math.abs(Math.sin(winnerAge * 0.12)) * 10 : 0;

    // estela del movimiento
    const tr = trails[side];
    for (let i = 0; i < tr.length; i++) { const k = i / tr.length; ctx.globalAlpha = k * 0.22; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(tr[i].x, tr[i].y, R * (0.35 + 0.6 * k), 0, 6.283); ctx.fill(); }
    ctx.globalAlpha = 1;
    // estela de la hoja
    const tp = tips[side];
    if (tp.length > 1) for (let i = 1; i < tp.length; i++) {
      const k = i / tp.length; ctx.globalAlpha = k * 0.65; ctx.strokeStyle = col; ctx.lineWidth = 2 + k * 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tp[i - 1].x, tp[i - 1].y); ctx.lineTo(tp[i].x, tp[i].y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // líneas de velocidad en la embestida
    if (f.lunge > 0 && !sim.state.done) {
      const v = f.body.velocity, s = Math.hypot(v.x, v.y) || 1;
      for (let i = 0; i < 6; i++) {
        const off = rnd(-R, R), nx = -v.y / s, ny = v.x / s, sx = p.x - (v.x / s) * rnd(R, R + 20) + nx * off, sy = p.y - (v.y / s) * rnd(R, R + 20) + ny * off;
        ctx.strokeStyle = col; ctx.globalAlpha = 0.7; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - (v.x / s) * rnd(25, 55), sy - (v.y / s) * rnd(25, 55)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    ctx.save(); ctx.translate(0, by);
    // arma con silueta propia; su brillo crece con cada golpe (la regla de crecimiento se ve)
    const g = bladeGeometry(f);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(g.uy, g.ux));
    Looks.weapon(ctx, f.def, col, Math.min(34, 4 + f.hits * 3 + (f.lunge > 0 ? 12 : 0)) * S);
    ctx.restore();
    // cara: siempre derecha y vuelta hacia el rival (el complemento se ve siempre arriba); las pupilas le siguen
    const dx = o.x - p.x, dy = o.y - p.y, hurt = f.hp / f.def.hp < 0.3;
    if (!f.face || dx * f.face < -12) f.face = dx >= 0 ? 1 : -1;      // margen para no girar de golpe a cada paso
    const face = f.face, al = Math.atan2(dy, dx * face);              // hacia dónde mira, en coordenadas de la cara
    const v = f.body.velocity, tilt = Math.max(-0.28, Math.min(0.28, v.x * 0.035));
    const eyes = Looks.eyesFor(al);
    const dec = { a: al, eyes, t: sim.state.step, col };
    const white = flash[side] > 0, pulse = 1 + (flash[side] > 0 ? flash[side] * 0.012 : 0) + (winner ? 0.08 : 0);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(tilt); ctx.scale(face * pulse, pulse);
    Looks.drawFighterBody(ctx, f.def, dec, white, hurt);
    ctx.restore();
    if (winner) {                                                 // corona
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#0b0d14'; ctx.lineWidth = 2; ctx.beginPath();
      const cx = p.x, cy = p.y - R - 16; ctx.moveTo(cx - 16, cy); ctx.lineTo(cx - 18, cy - 18); ctx.lineTo(cx - 8, cy - 9); ctx.lineTo(cx, cy - 22); ctx.lineTo(cx + 8, cy - 9); ctx.lineTo(cx + 18, cy - 18); ctx.lineTo(cx + 16, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function updateFx(dts) {
    for (const q of parts) { q.x += q.vx * dts; q.y += q.vy * dts; q.vx *= 0.96; q.vy *= 0.96; q.life += dts; }
    parts = parts.filter((q) => q.life < q.max);
    for (const r of rings) r.life += dts; rings = rings.filter((r) => r.life < r.max);
    for (const c of conf) { c.x += c.vx + Math.sin(c.sw + c.y * 0.02) * 0.8; c.y += c.vy; c.rot += c.vr; }
    conf = conf.filter((c) => c.y < CH + 20);
  }

  function render() {
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.fillStyle = '#0b0d14'; ctx.fillRect(0, 0, CW, CH);
    const minPct = Math.min(...sim.fighters.map((f) => f.hp / f.def.hp));
    intensity = 1 - minPct;
    sim.fighters.forEach((f, i) => { shownHp[i] += (f.hp - shownHp[i]) * 0.2; if (flash[i] > 0) flash[i]--; drawPanel(f, i); });
    text('VS', CW / 2, SAFE.top + 65, 18, '#8b93ad', 'center', 900);

    // trazas de movimiento
    if (intro <= 0 && !sim.state.done) sim.fighters.forEach((f, i) => {
      const tr = trails[i], tp = tips[i]; tr.push({ x: f.ball.position.x, y: f.ball.position.y }); if (tr.length > 12) tr.shift();
      const g = bladeGeometry(f); tp.push({ x: g.tx, y: g.ty }); if (tp.length > 7) tp.shift();
    });

    // arena con sacudida y «golpe de cámara»
    punch *= 0.86; shakeAmt *= 0.84; if (!FX) { punch = 0; shakeAmt = 0; }
    const sx = (Math.random() - 0.5) * shakeAmt, sy = (Math.random() - 0.5) * shakeAmt, z = 1 + 0.035 * punch;
    ctx.save(); ctx.translate(AX + (W * SC) / 2 + sx * SC, AY + (H * SC) / 2 + sy * SC); ctx.scale(z * SC, z * SC); ctx.translate(-W / 2, -H / 2);
    const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, H * 0.7); bgGrad.addColorStop(0, '#171b2a'); bgGrad.addColorStop(1, '#0e111b');
    ctx.fillStyle = bgGrad; roundRect(0, 0, W, H, 18); ctx.fill();
    ctx.save(); roundRect(0, 0, W, H, 18); ctx.clip();
    if (CAM_ON) {                                                    // cámara: encuadra a los dos luchadores (nunca sale de la arena)
      const a = sim.fighters[0].ball.position, b = sim.fighters[1].ball.position;
      const tz = intro > 0 ? 1 : Math.max(1, Math.min(slowPhase ? 2.1 : CAM_MAX, W / (Math.abs(a.x - b.x) + CAM_PAD), H / (Math.abs(a.y - b.y) + CAM_PAD)));
      camZ += (tz - camZ) * (tz < camZ ? 0.2 : 0.06);   // se aleja rápido si se separan, se acerca despacio
      const vw = W / camZ / 2, vh = H / camZ / 2; camVW = vw; camVH = vh;
      camX += (Math.min(W - vw, Math.max(vw, (a.x + b.x) / 2)) - camX) * 0.2; camY += (Math.min(H - vh, Math.max(vh, (a.y + b.y) / 2)) - camY) * 0.2;
      camX = Math.min(W - vw, Math.max(vw, camX)); camY = Math.min(H - vh, Math.max(vh, camY));
    }
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(camZ, camZ); ctx.translate(-camX, -camY);
    ctx.strokeStyle = '#1d2336'; ctx.lineWidth = 1;
    const off = (sim.state.step * 0.3) % 45;
    for (let x = -off; x <= W; x += 45) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = -off; y <= H; y += 45) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    sim.fighters.forEach((f, i) => { const g = ctx.createRadialGradient(f.ball.position.x, f.ball.position.y, 0, f.ball.position.x, f.ball.position.y, 150); g.addColorStop(0, f.def.color + '2b'); g.addColorStop(1, f.def.color + '00'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); });
    sim.fighters.forEach((f, i) => drawFighter(f, i));
    // anillos, chispas y números
    for (const r of rings) { const k = r.life / r.max; ctx.globalAlpha = 1 - k; ctx.strokeStyle = r.color; ctx.lineWidth = r.width * (1 - k) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, r.r + (r.maxR - r.r) * (1 - Math.pow(1 - k, 3)), 0, 6.283); ctx.stroke(); }
    ctx.globalAlpha = 1;
    for (const q of parts) { const k = q.life / q.max; ctx.globalAlpha = 1 - k; ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1 - k * 0.5), 0, 6.283); ctx.fill(); }
    ctx.globalAlpha = 1;
    for (const p of popups) {
      const k = p.age / p.max, pop = p.age < 8 ? 1 + (1 - p.age / 8) * 0.7 : 1;
      const hw = p.text.length * p.size * pop * 0.34 + 6, px = Math.min(camX + camVW - hw, Math.max(camX - camVW + hw, p.x)), py = Math.min(camY + camVH - p.size, Math.max(camY - camVH + p.size, p.y - k * p.rise));   // el texto nunca se sale de lo que se ve
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, k - 0.5) * 2); text(p.text, px, py, p.size * pop, p.color, 'center', 900, p.outline); p.age++;
    }
    ctx.globalAlpha = 1; popups = popups.filter((p) => p.age < p.max);
    ctx.restore();                                                   // fin de la cámara: el borde de peligro queda fijo
    if (minPct < 0.25 && !sim.state.done) {                          // peligro: borde rojo que late
      const dg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75); dg.addColorStop(0, '#ef476f00'); dg.addColorStop(1, '#ef476f');
      ctx.globalAlpha = 0.16 + 0.12 * Math.sin(sim.state.step * 0.2); ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.lineWidth = 4; ctx.strokeStyle = minPct < 0.25 ? '#ef476f' : '#2a3045'; roundRect(0, 0, W, H, 18); ctx.stroke();
    ctx.restore();

    // mensaje del último evento y marca de agua, dentro de la arena (zona segura)
    ctx.save(); ctx.translate(AX, AY); ctx.scale(SC, SC);
    if (CAPS) text(caption.text, W / 2, H - 52, 19, caption.color, 'center', 800, '#0b0d14');
    text('gravle.app', W / 2, H - 22, 22, '#ffffff88', 'center', 900, '#0b0d14');
    ctx.restore();
    if (HOOK && intro <= 0 && !sim.state.done && sim.state.step < 200) {     // gancho del usuario al empezar el combate
      const k = easeOutBack(sim.state.step / 10), fade = sim.state.step > 170 ? (200 - sim.state.step) / 30 : 1;
      ctx.save(); ctx.globalAlpha = Math.max(0, fade); ctx.translate(CW / 2, AY + 70); ctx.scale(k, k);
      ctx.font = '900 40px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'; const hs = Math.min(40, 40 * 460 / Math.max(1, ctx.measureText(HOOK).width));
      text(HOOK, 0, 0, hs, '#ffffff', 'center', 900, '#0b0d14'); ctx.restore();
    }
    if (HYPE && intro <= 0 && !sim.state.done && !hy.asked && isFinite(koStep) && sim.state.step > koStep * 0.38) { hy.asked = true; say('WHO ARE YOU BETTING ON?', '#ffffff', '👇', 5); }
    if (HYPE && sim.state.done && winnerAge > 75 && hy.said < 1) { hy.said = 1; const wf = sim.fighters[sim.state.winner]; say(wf.def.name.toUpperCase() + ' WINS!', wf.def.color, '🏆', 9, true); }
    if (slowPhase && !sim.state.done) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, SAFE.top, CW, 14); ctx.fillRect(0, SAFE.bottom - 14, CW, 14); }
    if (intro > 0) renderIntro();
    if (sim.state.done) { renderEnd(); drawConfetti(); }
    if (intro <= 0) drawHype();
    if (guides && !recording) drawGuides();
    if (whiteFlash > 0.01) { ctx.fillStyle = 'rgba(255,255,255,' + whiteFlash + ')'; ctx.fillRect(0, 0, CW, CH); whiteFlash *= 0.8; }
  }

  /* ---------------- presentación y pantalla de victoria (a pantalla completa, dentro de la zona segura) ---------------- */
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const easeOutCubic = (v) => 1 - Math.pow(1 - clamp01(v), 3);
  function pill(x, y, w, h, fill) { ctx.fillStyle = fill; roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill(); }
  function portraitFit(def, maxW, maxS) {                         // tamaño y posición para que bola + arma quepan centradas
    const len = def.bladeLen - 6, s = Math.min(maxS, maxW / (2 * R + len));
    return { s, off: (len / 2) * s };
  }

  function renderIntro() {
    const t = INTRO - intro, A = sim.fighters[0].def, B = sim.fighters[1].def, top = SAFE.top, bot = SAFE.bottom;
    const fade = intro < 10 ? intro / 10 : 1;
    const pa = easeOutCubic(t / 12), pb = easeOutCubic((t - 50) / 12);
    const shake = t >= 148 && t < 156 ? (Math.random() - 0.5) * 8 * (1 - (t - 148) / 8) : 0;
    ctx.save(); ctx.globalAlpha = fade; ctx.translate(shake, shake * 0.6);
    ctx.beginPath(); ctx.rect(0, top, CW, bot - top); ctx.clip();
    ctx.fillStyle = 'rgba(11,13,20,0.94)'; ctx.fillRect(0, top, CW, bot - top);

    // luchador A (arriba a la izquierda)
    ctx.save(); ctx.translate(-(1 - pa) * CW * 1.1, 0);
    let g = ctx.createLinearGradient(0, top, 0, 430); g.addColorStop(0, A.color + '55'); g.addColorStop(1, A.color + '0d');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(CW + 40, top); ctx.lineTo(CW + 40, 350); ctx.lineTo(0, 430); ctx.closePath(); ctx.fill();
    text(A.name.toUpperCase(), 34, top + 50, 46, A.color, 'left', 900, '#0b0d14');
    pill(34 + 38, top + 86, 76, 24, '#ffd166'); text(A.weapon.toUpperCase(), 34 + 38, top + 86.5, 14, '#0b0d14', 'center', 900);
    text(A.rule, 34, top + 118, 18, '#ffffff', 'left', 800, '#0b0d14');
    text('HP ' + A.hp + '  ·  DMG ' + A.dmg, 34, top + 142, 14, '#aab2cc', 'left', 700);
    const fa = portraitFit(A, 230, 2.3);
    ctx.save(); ctx.translate(CW - 150 - fa.off, 300 + Math.sin(t * 0.3) * 3); ctx.scale(fa.s, fa.s); Looks.portrait(ctx, A, t); ctx.restore();
    ctx.restore();

    // luchador B (abajo a la derecha, mirando a la izquierda)
    ctx.save(); ctx.translate((1 - pb) * CW * 1.1, 0);
    g = ctx.createLinearGradient(0, bot, 0, 366); g.addColorStop(0, B.color + '55'); g.addColorStop(1, B.color + '0d');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-40, 446); ctx.lineTo(CW, 366); ctx.lineTo(CW, bot); ctx.lineTo(-40, bot); ctx.closePath(); ctx.fill();
    text(B.name.toUpperCase(), CW - 34, bot - 118, 46, B.color, 'right', 900, '#0b0d14');
    pill(CW - 34 - 38, bot - 82, 76, 24, '#ffd166'); text(B.weapon.toUpperCase(), CW - 34 - 38, bot - 81.5, 14, '#0b0d14', 'center', 900);
    text(B.rule, CW - 34, bot - 50, 18, '#ffffff', 'right', 800, '#0b0d14');
    text('HP ' + B.hp + '  ·  DMG ' + B.dmg, CW - 34, bot - 26, 14, '#aab2cc', 'right', 700);
    const fb = portraitFit(B, 230, 2.3);
    ctx.save(); ctx.translate(150 + fb.off, 540 + Math.sin(t * 0.3 + 2) * 3); ctx.scale(-fb.s, fb.s); Looks.portrait(ctx, B, t); ctx.restore();
    ctx.restore();

    if (serie) { pill(CW / 2, top + 16, 330, 26, 'rgba(255,209,102,0.16)'); text('SERIES · ' + serie, CW / 2, top + 16.5, 15, '#ffd166', 'center', 800); }

    // VS y FIGHT!
    if (t >= 112 && t < 146) { const k = easeOutBack((t - 112) / 8); ctx.save(); ctx.translate(CW / 2, 400); ctx.rotate(-0.08); ctx.scale(k, k); text('VS', 0, 0, 96, '#ffd166', 'center', 900, '#0b0d14'); ctx.restore(); }
    if (t >= 146) { const k = easeOutBack((t - 146) / 6), j = t < 152 ? (Math.random() - 0.5) * 6 : 0; ctx.save(); ctx.translate(CW / 2 + j, 400 + j); ctx.rotate(-0.06); ctx.scale(k, k); text('FIGHT!', 0, 0, 108, '#ffd166', 'center', 900, '#0b0d14'); ctx.restore(); }
    if (!audio && t > 60) text('tap the screen for sound', CW / 2, bot - 6, 12, '#8b93ad', 'center', 700);
    ctx.restore();
  }

  function renderEnd() {
    const age = winnerAge, w = sim.fighters[sim.state.winner], l = sim.fighters[1 - sim.state.winner], d = w.def;
    const ko = sim.state.reason === 'ko', top = SAFE.top, bot = SAFE.bottom;
    if (age < WIN_OVERLAY) {                                          // «K.O.!» enorme sobre la arena
      const k = easeOutBack(age / 9), fade = age > 52 ? 1 - (age - 52) / 18 : 1;
      ctx.globalAlpha = Math.max(0, fade); ctx.save(); ctx.translate(CW / 2, AY + (H * SC) / 2); ctx.rotate(-0.08); ctx.scale(k, k);
      text(ko ? 'K.O.!' : 'TIME!', 0, 0, ko ? 150 : 110, '#ffd166', 'center', 900, '#0b0d14'); ctx.restore(); ctx.globalAlpha = 1;
    }
    const a = clamp01((age - 50) / 16);
    if (a <= 0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, top, CW, bot - top); ctx.clip();
    ctx.fillStyle = 'rgba(11,13,20,' + 0.93 * a + ')'; ctx.fillRect(0, top, CW, bot - top);
    // rayos giratorios y resplandor detrás del ganador
    ctx.save(); ctx.translate(CW / 2, 300); ctx.rotate(age * 0.008); ctx.fillStyle = d.color; ctx.globalAlpha = 0.16 * a;
    for (let i = 0; i < 16; i++) { ctx.rotate((Math.PI * 2) / 16); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(760, -34); ctx.lineTo(760, 34); ctx.closePath(); ctx.fill(); }
    ctx.restore(); ctx.globalAlpha = 1;
    const gl = ctx.createRadialGradient(CW / 2, 300, 10, CW / 2, 300, 250); gl.addColorStop(0, d.color + '66'); gl.addColorStop(1, d.color + '00'); ctx.fillStyle = gl; ctx.fillRect(0, top, CW, bot - top);

    const k = easeOutBack((age - 54) / 14), kk = Math.max(0.001, k);
    // cinta «WINNER!»
    ctx.save(); ctx.translate(CW / 2, top + 26); ctx.scale(kk, kk); pill(0, 0, 200, 40, '#ffd166'); text('WINNER!', 0, 1, 30, '#0b0d14', 'center', 900); ctx.restore();
    // retrato enorme con corona y salto
    const fw = portraitFit(d, 420, 2.4), bounce = -Math.abs(Math.sin(age * 0.11)) * 12;
    ctx.save(); ctx.translate(CW / 2 - fw.off, 322 + bounce); ctx.scale(fw.s * kk, fw.s * kk); Looks.portrait(ctx, d, age, true); ctx.restore();
    // nombre y cómo ganó
    ctx.save(); ctx.translate(CW / 2, 446); ctx.scale(kk, kk);
    text(d.name.toUpperCase(), 0, 0, 62, d.color, 'center', 900, '#0b0d14');
    text(ko ? 'by knockout' : 'on points (time ran out)', 0, 38, 20, '#ffffff', 'center', 800, '#0b0d14'); ctx.restore();
    // tres cifras que suben contando
    const chips = [['HITS', w.hits], ['DAMAGE', w.totalDamage], ['HP LEFT', Math.ceil(w.hp)]];
    chips.forEach((c, i) => {
      const t0 = 62 + i * 8, ck = Math.max(0.001, easeOutBack((age - t0) / 10)), cx = CW / 2 + (i - 1) * 150, cy = 552;
      if (age < t0) return;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(ck, ck);
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; roundRect(-68, -38, 136, 76, 14); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = d.color; ctx.stroke();
      text(c[0], 0, -22, 13, '#aab2cc', 'center', 800);
      text(String(Math.round(c[1] * easeOutCubic((age - t0) / 26))), 0, 8, 40, '#ffffff', 'center', 900, '#0b0d14');
      ctx.restore();
    });
    ctx.save(); ctx.globalAlpha = clamp01((age - 90) / 12);
    text(l.def.name + ' · ' + l.hits + ' hits · ' + l.totalDamage + ' damage', CW / 2, 612, 16, '#aab2cc', 'center', 700);
    if (serie) text('SERIES · ' + serie, CW / 2, 652, 24, '#ffd166', 'center', 900, '#0b0d14');
    const pulse = 1 + Math.sin(age * 0.15) * 0.03;
    ctx.save(); ctx.translate(CW / 2, 694); ctx.scale(pulse, pulse); text(CTA || 'Who should fight next? Comment below!', 0, 0, 19, '#ffffff', 'center', 800, '#0b0d14'); ctx.restore();
    if (HANDLE) { text(HANDLE, CW / 2, 652, 28, '#ffd166', 'center', 900, '#0b0d14'); text('made with gravle.app', CW / 2, bot - 14, 14, '#ffffff77', 'center', 800); }
    else text('gravle.app', CW / 2, bot - 14, 20, '#ffffff77', 'center', 900);
    ctx.restore();
    ctx.restore();
  }
  function drawConfetti() {
    for (const c of conf) { ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.fillStyle = c.color; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); ctx.restore(); }
  }
  function drawGuides() {                                       // guía de TikTok: lo que queda tapado por su interfaz
    ctx.fillStyle = 'rgba(239,71,111,0.28)';
    ctx.fillRect(0, 0, CW, SAFE.top); ctx.fillRect(0, SAFE.bottom, CW, CH - SAFE.bottom); ctx.fillRect(BTN_X, 395, CW - BTN_X, SAFE.bottom - 395);
    ctx.strokeStyle = '#ef476f'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5; ctx.strokeRect(SAFE.left, SAFE.top, SAFE.right - SAFE.left, SAFE.bottom - SAFE.top); ctx.setLineDash([]);
    text('TikTok: tabs / status', CW / 2, SAFE.top / 2, 12, '#fff', 'center', 700); text('TikTok: caption, music, nav bar', CW / 2, (SAFE.bottom + CH) / 2, 12, '#fff', 'center', 700);
  }

  /* =====================================================================
     BUCLE
     ===================================================================== */
  let last = 0, acc = 0;
  function onWinTick() {
    if (winnerAge === 1) {                                           // el golpe final: explosión del perdedor
      rivCount();
      const loser = sim.fighters[1 - sim.state.winner], p = loser.ball.position, col = loser.def.color;
      whiteFlash = 0.6; punch = 1.6; shakeAmt = 22; musicStop(0.25);
      if (sim.state.reason === 'ko') { sparks(p.x, p.y, col, 70, 2.2); ring(p.x, p.y, '#ffffff', 220, 30, 8); ring(p.x, p.y, col, 150, 26, 6); }
    }
    if (winnerAge === 62 || winnerAge === 70 || winnerAge === 78) sfx.pop((winnerAge - 62) / 8);
    if (winnerAge === WIN_OVERLAY - 10) { sfx.fanfare(); confetti(sim.fighters[sim.state.winner].def.color); }
  }
  function frame(now) {
    nowMs = now;
    requestAnimationFrame(frame);
    if (!last) last = now;
    acc += Math.min(100, now - last); last = now;
    let ticks = 0;
    const per = recording ? 1 : speed;
    while (acc >= FPS_STEP && ticks < 8) {
      acc -= FPS_STEP; ticks++;
      if (intro > 0) {
        intro--; { const t = INTRO - intro; if (t === 6 || t === 56) { sfx.slam(0.7); shakeAmt = 6; } if (t === 112) sfx.slam(0.8); if (t === 148) { sfx.slam(1); whiteFlash = 0.3; } }
        if (intro === INTRO - 148) { sfx.stinger(); musicStart(); whiteFlash = 0.25; punch = 0.8; }
        updateFx(1); continue;
      }
      if (freeze > 0) { freeze--; updateFx(0.15); continue; }       // congelado al golpear: da peso a cada impacto
      slowPhase = SLOWMO && ((!sim.state.done && sim.state.step >= koStep - 48) || (sim.state.done && winnerAge < 46));
      if (!sim.state.done && slowPhase) {                            // cámara lenta: un paso de física cada 4 fotogramas
        slowAcc += 0.25; while (slowAcc >= 1 && !sim.state.done) { sim.step(); slowAcc -= 1; } consumeEvents(); updateFx(0.25);
      } else if (!sim.state.done) { for (let k = 0; k < per; k++) { sim.step(); if (sim.state.done) break; } consumeEvents(); updateFx(per); }
      else if (slowPhase && (slowAcc += 0.3) < 1) { updateFx(0.12); }
      else if (slowPhase) { slowAcc -= 1; winnerAge++; onWinTick(); updateFx(0.12); }
      else { winnerAge++; onWinTick(); updateFx(winnerAge < 40 ? 0.35 : 1); if (recording && winnerAge >= WIN_END) stopRecording(); if (EMBED && !APP && winnerAge >= 170) { randomPair(); start(randomSeed()); } }
    }
    if (ticks === 0 && acc > 1000) acc = 0;
    if (APP && recording && now - progT > 250) {
      progT = now; const ks = isFinite(koStep) ? koStep : 1100;
      const p = intro > 0 ? 0.1 * (1 - intro / INTRO) : !sim.state.done ? 0.1 + 0.75 * Math.min(1, sim.state.step / ks) : 0.85 + 0.15 * Math.min(1, winnerAge / WIN_END);
      window.parent.postMessage({ type: 'gravle-progress', p }, location.origin);
    }
    render();
  }

  /* =====================================================================
     GRABAR EL CLIP (vídeo del lienzo + el audio mezclado)
     ===================================================================== */
  function pickMime() {
    const list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    return list.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  }
  function startRecording() {
    if (!window.MediaRecorder || !canvas.captureStream) { if (APP) window.parent.postMessage({ type: 'gravle-error', msg: 'no-recorder' }, location.origin); else alert('This browser can’t record the canvas. Try Chrome or Edge on desktop.'); return; }
    const hasAudio = ensureAudio();                                  // el clic del botón ya cuenta como gesto del usuario
    const tracks = [...canvas.captureStream(60).getVideoTracks()];
    if (hasAudio && recDest) tracks.push(...recDest.stream.getAudioTracks());
    const mime = pickMime(), chunks = [];
    const rec = new MediaRecorder(new MediaStream(tracks), mime ? { mimeType: mime, videoBitsPerSecond: 8e6, audioBitsPerSecond: 192e3 } : {});
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const type = rec.mimeType || mime || 'video/webm', ext = /mp4/.test(type) ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type });
      if (APP && window.parent !== window) window.parent.postMessage({ type: 'gravle-clip', blob, ext, seed }, location.origin);
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'gravle-duel-' + seed + '.' + ext;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      recording = null; $('rec').disabled = false; $('rec').textContent = 'Record clip';
    };
    start(seed);                                                     // repite el combate desde el principio, a velocidad normal
    recording = rec; rec.start(); $('rec').disabled = true; $('rec').textContent = 'Recording…';
  }
  function stopRecording() { if (recording && recording.state !== 'inactive') recording.stop(); }

  /* ---------------- botones ---------------- */
  $('rematch').onclick = () => { if (!recording) start(randomSeed()); };
  $('replay').onclick = () => { if (!recording) start(seed); };
  $('speed').onclick = () => { speed = speed === 1 ? 3 : 1; $('speed').textContent = 'Speed ×' + speed; };
  $('mute').onclick = () => { ensureAudio(); setMuted(!muted); };
  $('rec').onclick = startRecording;
  $('guides').onclick = () => { guides = !guides; $('guides').textContent = guides ? 'TikTok guides: on' : 'TikTok guides: off'; };

  for (const id of ORDER) for (const sel of [$('selA'), $('selB')]) { const o = document.createElement('option'); o.value = id; o.textContent = CHARACTERS[id].name + ' · ' + CHARACTERS[id].weapon; sel.appendChild(o); }
  $('selA').onchange = () => { if (recording) return; pick[0] = $('selA').value; fixPair(); start(randomSeed()); };
  $('selB').onchange = () => { if (recording) return; pick[1] = $('selB').value; if (pick[0] === pick[1]) pick[0] = ORDER[(ORDER.indexOf(pick[1]) + ORDER.length - 1) % ORDER.length]; start(randomSeed()); };
  $('rand').onclick = () => { if (!recording) { randomPair(); start(randomSeed()); } };
  $('resetSeries').onclick = () => { if (recording) return; const all = rivLoad(); delete all[rivKey()]; rivSave(all); start(seed); };

  if (APP) window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.type === 'replay' && !recording) { ensureAudio(); start(seed); }
    if (e.data.type === 'record' && !recording) startRecording();
    if (e.data.type === 'mute') { ensureAudio(); setMuted(!!e.data.on); }
  });
  pairFromUrl(); if (EMBED && !new URLSearchParams(location.search).get('a')) randomPair();
  start(seedFromUrl() ?? randomSeed());
  requestAnimationFrame(frame);
})();
