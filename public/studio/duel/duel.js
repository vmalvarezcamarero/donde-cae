// Gravle Studio · pantalla del duelo: dibujo, efectos, música y sonidos sintetizados, ganador y grabación del clip (con audio).
(function () {
  'use strict';
  const { W, H, R, create, CHARACTERS, ORDER, POWERS, THRESH } = window.DuelSim;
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
    powerUp(level) {                   // subida brillante al desbloquear un poder (más aguda cuanto más alto el nivel)
      if (!audio) return; const t = audio.currentTime, k = 1 + level * 0.12;
      [0, 4, 7, 12].forEach((n, i) => osc('triangle', semi(392 * k, n), 0, t + i * 0.05, 0.22, 0.13));
      noise(t, 0.5, 0.22, 'highpass', 5000, 9000, 1, null, 0.1); osc('sine', 80, 160, t, 0.35, 0.4);
    },
    freeze() { if (!audio) return; const t = audio.currentTime; osc('sine', 1600, 140, t + 0.05, 1.1, 0.16); osc('sine', 60, 30, t, 0.8, 0.6); noise(t, 1.2, 0.18, 'bandpass', 9000, 600, 4, null, 0.4); for (let i = 0; i < 4; i++) osc('square', 2400, 2300, t + 0.3 + i * 0.28, 0.02, 0.06); },
    thunder() { if (!audio) return; const t = audio.currentTime; noise(t, 0.12, 0.8, 'highpass', 2500); noise(t + 0.03, 1.1, 0.7, 'lowpass', 1200, 90, 0.7); osc('sine', 70, 28, t, 1.1, 0.8); },
    wave() { if (!audio) return; const t = audio.currentTime; osc('sine', 110, 26, t, 0.7, 1); noise(t, 0.6, 0.6, 'lowpass', 2400, 120, 0.8); },
    block() { if (!audio) return; const t = audio.currentTime; osc('triangle', 980, 940, t, 0.35, 0.3); osc('triangle', 1470, 1400, t, 0.3, 0.2); osc('sine', 300, 200, t, 0.2, 0.3); noise(t, 0.08, 0.3, 'highpass', 3000); },
    dodge() { if (!audio) return; const t = audio.currentTime; noise(t, 0.22, 0.4, 'bandpass', 600, 4200, 3, null, 0.02); osc('sine', 900, 1800, t, 0.12, 0.06); },
    spike() { if (!audio) return; const t = audio.currentTime; noise(t, 0.18, 0.55, 'bandpass', 2600, 900, 2); osc('sine', 160, 50, t, 0.25, 0.6); },
    heal() { if (!audio) return; const t = audio.currentTime; [0, 4, 7, 11, 14].forEach((n, i) => osc('sine', semi(784, n), 0, t + i * 0.06, 0.35, 0.09)); },
    grow() { if (!audio) return; const t = audio.currentTime; osc('sawtooth', 220, 55, t, 0.7, 0.16); osc('sine', 110, 40, t, 0.8, 0.5); },
    magnet() { if (!audio) return; const t = audio.currentTime; for (let i = 0; i < 5; i++) osc('sine', 300 + (i % 2) * 120, 0, t + i * 0.07, 0.08, 0.12); },
    fury() { if (!audio) return; const t = audio.currentTime; noise(t, 0.7, 0.4, 'bandpass', 400, 1800, 1.5, null, 0.2); osc('sawtooth', 90, 180, t, 0.6, 0.12); },
    rev() { if (!audio) return; const t = audio.currentTime; osc('sawtooth', 120, 900, t, 0.5, 0.1); noise(t, 0.5, 0.2, 'bandpass', 800, 5000, 2, null, 0.1); },
    shield() { if (!audio) return; const t = audio.currentTime; osc('sine', 660, 0, t, 0.6, 0.14); osc('sine', 990, 0, t + 0.04, 0.6, 0.1); osc('triangle', 1320, 0, t + 0.08, 0.5, 0.06); },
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
  let parts, rings, conf, trails, tips, booms = [], labels = [], ghosts = [], bolts = [], waves = [], freezeFx = null, fxSlow = 0, freeze, punch, shakeAmt, whiteFlash, combo, caption;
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
  // Estilo visual: neon (el de siempre) · lab (cuaderno de laboratorio) · comic. Solo cambia el dibujo, nunca el combate.
  const GT = window.GravleThemes, STY = GT && GT.get(QP.get('style')) ? QP.get('style') : 'neon', TH = STY === 'neon' ? null : GT.get(STY);
  if (Looks.setStyle) Looks.setStyle(STY);
  if (TH) GT.loadFonts(STY);
  let pageCache = null, boil = 0;
  const expNo = () => String(seed % 1000).padStart(3, '0');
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
    ctx.font = fontOf(900, size0);
    const sz = Math.min(size0, size0 * (CW - 60) / Math.max(1, ctx.measureText(hype.text).width));
    if (TH) {
      ctx.font = fontOf(900, sz); const tw = ctx.measureText(hype.text).width;
      if (STY === 'lab') GT.highlighter(ctx, -tw / 2 - 12, -sz * 0.5, tw + 24, sz * 0.92, TH.hi, 11);
      else if (STY === 'comic') { ctx.fillStyle = TH.color(hype.color, true) === TH.yellow ? '#ffffff' : TH.yellow; ctx.strokeStyle = TH.ink; ctx.lineWidth = 4; ctx.beginPath(); ctx.rect(-tw / 2 - 16, -sz * 0.62, tw + 32, sz * 1.2); ctx.fill(); ctx.stroke(); }
      else if (STY === 'fight') {                                     // rótulo de televisión: barra negra inclinada con filo dorado
        ctx.save(); ctx.transform(1, 0, -0.18, 1, 0, 0); ctx.fillStyle = 'rgba(11,11,12,.92)'; ctx.fillRect(-tw / 2 - 20, -sz * 0.66, tw + 40, sz * 1.28);
        ctx.fillStyle = TH.gold; ctx.fillRect(-tw / 2 - 20, sz * 0.56, tw + 40, 5); ctx.fillRect(-tw / 2 - 20, -sz * 0.66, 7, sz * 1.28); ctx.restore();
      } else {                                                        // juguete: pastilla blanca con sombra
        roundRect(-tw / 2 - 20, -sz * 0.6 + 6, tw + 40, sz * 1.2, sz * 0.6); ctx.fillStyle = TH.ink; ctx.fill();
        roundRect(-tw / 2 - 20, -sz * 0.6, tw + 40, sz * 1.2, sz * 0.6); ctx.fillStyle = '#ffffff'; ctx.fill();
      }
    }
    text(hype.text, 0, 0, sz, hype.color, 'center', 900, STY === 'lab' || STY === 'toy' ? null : '#0b0d14'); ctx.restore();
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
    intro = INTRO; popups = []; booms = []; labels = []; ghosts = []; bolts = []; waves = []; freezeFx = null; fxSlow = 0; parts = []; rings = []; conf = []; flash = [0, 0]; trails = [[], []]; tips = [[], []];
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
  function ring(x, y, color, maxR, life, width) { rings.push({ x, y, color, r: 6, maxR, life: 0, max: life, width: width || 4, seed: (Math.random() * 1e6) | 0 }); }
  function confetti(color) {
    const cols = STY === 'fight' ? ['#f2b705', '#f4f1ea', '#d62828', color, '#f2b705'] : STY === 'toy' ? [color, '#f2588f', '#5cc4f2', '#f6c453', '#7fc8a9'] : STY === 'lab' ? [TH.inkOf(color), '#e63946', '#ffe066', '#7fb3d5', '#fffdf7'] : STY === 'comic' ? [color, '#ffde00', '#ff3b30', '#00b7ff', '#111111'] : [color, '#ffffff', '#ffd166', '#ef476f', '#06d6a0'];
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
        popups.push({ kind: 'dmg', x: e.x, y: e.y - (STY === 'comic' ? 74 : 36), text: '-' + e.dmg, size: 22 + Math.min(30, e.dmg * 1.6), color: STY === 'lab' ? '#e63946' : '#ffffff', outline: STY === 'comic' ? '#0b0d14' : col, age: 0, max: 46, rise: 34, seed: (Math.random() * 1e6) | 0 });
        if (!labelBusy()) popups.push({ kind: 'grow', x: A.ball.position.x, y: A.ball.position.y - 48, text: STY === 'lab' ? 'dmg+' + A.def.grow : 'DMG +' + A.def.grow, size: 14, color: col, outline: '#0b0d14', age: 0, max: 42, rise: 22 });
        if (STY === 'comic') booms.push({ x: e.x, y: e.y, text: TH.sfx[A.def.weaponId || A.def.id] || 'POW!', size: 24 + Math.min(14, e.dmg * 0.7), age: 0, max: 30, seed: (Math.random() * 1e6) | 0, rot: (Math.random() - 0.5) * 0.5, col });
        if (combo.who === e.by) combo.n++; else combo = { who: e.by, n: 1 };
        if (combo.n >= 2 && !labelBusy()) popups.push({ kind: 'combo', x: W / 2, y: H * 0.18, text: 'COMBO ×' + combo.n, size: 30 + combo.n * 4, color: '#ffd166', outline: '#0b0d14', age: 0, max: 50, rise: 14 });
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
        if (STY === 'comic') booms.push({ x: e.x, y: e.y, text: 'KRAK!', size: 26, age: 0, max: 26, seed: (Math.random() * 1e6) | 0, rot: (Math.random() - 0.5) * 0.5, col: '#ffde00' });
        if (STY !== 'comic') popups.push({ kind: 'clash', x: e.x, y: e.y - 20, text: STY === 'lab' ? 'clash!' : 'CLASH', size: 24, color: '#ffd166', outline: '#0b0d14', age: 0, max: 36, rise: 20 });
        freeze = Math.max(freeze, 2); shakeAmt = Math.max(shakeAmt, 5); sfx.clash();
      } else if (e.type === 'lunge') {
        const f = sim.fighters[e.by];
        if (!labelBusy()) popups.push({ x: f.ball.position.x, y: f.ball.position.y - 50, text: '!', size: 34, color: f.def.color, outline: '#0b0d14', age: 0, max: 30, rise: 10 });
        caption = { text: f.def.name + ' charges!', color: f.def.color }; sfx.lunge();
      } else if (e.type === 'power') {                                 // ¡poder desbloqueado!
        const f = sim.fighters[e.by], col = f.def.color, o = sim.fighters[1 - e.by];
        // si ya hay un rótulo en pantalla, este espera su turno (nunca se pisan)
        const first = labels.length ? Math.min(...labels.map((l) => l.age)) : 99;
        labels.push({ side: e.by, name: e.name, fx: e.fx, level: e.level, age: first < 64 ? first - 64 : 0, max: 110 });
        popups = popups.filter((q) => q.kind !== 'combo' && q.kind !== 'grow');
        fxSlow = Math.max(fxSlow, 34); punch = Math.max(punch, 0.6); whiteFlash = Math.max(whiteFlash, 0.18);
        sparks(f.ball.position.x, f.ball.position.y, col, 26, 1.3); ring(f.ball.position.x, f.ball.position.y, col, 120, 26, 6); ring(f.ball.position.x, f.ball.position.y, '#ffffff', 80, 18, 3);
        sfx.powerUp(e.level);
        caption = { text: f.def.name + ' unlocks ' + e.name + (e.name !== POWERS[e.fx].name ? ' (' + POWERS[e.fx].name + ')' : '') + '!', color: col };
        if (e.fx === 'freeze') { freezeFx = { by: e.by, age: 0 }; sfx.freeze(); }
        else if (e.fx === 'lightning') { bolts.push({ x: e.x, y: e.y, age: 0, max: 24, seed: (Math.random() * 1e6) | 0, col }); whiteFlash = 0.45; shakeAmt = 14; sfx.thunder();
          if (e.dmg) popups.push({ kind: 'dmg', x: e.x, y: e.y - 40, text: '-' + e.dmg, size: 40, color: STY === 'lab' ? '#e63946' : '#ffffff', outline: STY === 'comic' ? '#0b0d14' : col, age: 0, max: 50, rise: 30, seed: (Math.random() * 1e6) | 0 });
          if (STY === 'comic') booms.push({ x: e.x + (e.x < W / 2 ? 80 : -80), y: e.y + 60, text: 'ZZAK!', size: 32, age: 0, max: 30, seed: (Math.random() * 1e6) | 0, rot: -0.2, col }); flash[1 - e.by] = 10; }
        else if (e.fx === 'shockwave') { waves.push({ x: e.x, y: e.y, r: e.radius || 240, age: 0, max: 22, col }); shakeAmt = 16; sfx.wave();
          if (e.dmg) { popups.push({ kind: 'dmg', x: o.ball.position.x, y: o.ball.position.y - 40, text: '-' + e.dmg, size: 30, color: STY === 'lab' ? '#e63946' : '#ffffff', outline: STY === 'comic' ? '#0b0d14' : col, age: 0, max: 46, rise: 30, seed: 1 }); flash[1 - e.by] = 8; }
          if (STY === 'comic') booms.push({ x: e.x, y: e.y, text: 'BOOM!', size: 34, age: 0, max: 30, seed: (Math.random() * 1e6) | 0, rot: 0.15, col }); }
        else if (e.fx === 'heal') { if (e.healed) popups.push({ x: f.ball.position.x, y: f.ball.position.y - 60, text: '+' + e.healed + ' HP', size: 28, color: '#06d6a0', outline: '#0b0d14', age: 0, max: 54, rise: 30 }); sparks(f.ball.position.x, f.ball.position.y, '#06d6a0', 20, 0.8); sfx.heal(); }
        else if (e.fx === 'giant') sfx.grow();
        else if (e.fx === 'magnet') sfx.magnet();
        else if (e.fx === 'fury') sfx.fury();
        else if (e.fx === 'overdrive') sfx.rev();
        else if (e.fx === 'shield') sfx.shield();
        else if (e.fx === 'spikes') sfx.spike();
        if (HYPE) {
          if (e.fx === 'freeze') say('TIME STOP!', col, '⏱️', 5);
          else if (e.level >= 3) say('FINAL POWER: ' + e.name.toUpperCase() + '!', col, '⚡', 5);
          else if (e.level === 1 && o.pw === 0) say(f.def.name.toUpperCase() + ' POWERS UP FIRST!', col, '⚡', 3);
        }
      } else if (e.type === 'powerEnd') {
        const f = sim.fighters[e.by];
        if (e.fx === 'freeze') freezeFx = null;
        if (e.fx === 'giant' || e.fx === 'shield') sparks(f.ball.position.x, f.ball.position.y, '#ffffff', 12, 0.8);
      } else if (e.type === 'dodge') {                                 // esquive: queda una sombra donde estaba
        const f = sim.fighters[e.by], col = f.def.color;
        ghosts.push({ x: e.x, y: e.y, nx: e.nx, ny: e.ny, side: e.by, age: 0, max: 26 });
        popups.push({ kind: 'dodge', x: e.x, y: e.y - 46, text: STY === 'lab' ? 'miss!' : STY === 'toy' ? 'Whoosh!' : 'DODGE!', size: 26, color: col, outline: '#0b0d14', age: 0, max: 40, rise: 22 });
        fxSlow = Math.max(fxSlow, 14); sfx.dodge();
        caption = { text: f.def.name + ' dodges ' + sim.fighters[e.from].def.name + '!', color: col };
        if (HYPE && Math.random() < 0.65) say(f.dodges >= 2 ? 'UNTOUCHABLE!' : 'WHAT A DODGE!', col, '💨', 3);
      } else if (e.type === 'block') {
        const f = sim.fighters[e.by], col = f.def.color;
        ring(e.x, e.y, '#ffffff', 60, 16, 5); sparks(e.x, e.y, '#9be7ff', 16, 1); shakeAmt = Math.max(shakeAmt, 6); freeze = Math.max(freeze, 3);
        popups.push({ kind: 'block', x: e.x, y: e.y - 50, text: STY === 'lab' ? 'blocked!' : 'BLOCKED!', size: 26, color: '#9be7ff', outline: '#0b0d14', age: 0, max: 40, rise: 20 });
        sfx.block(); caption = { text: f.def.name + '’s shield blocks the hit' + (e.left ? ' (1 left)' : ' and breaks'), color: col };
      } else if (e.type === 'spike') {
        const A = sim.fighters[e.by], col = A.def.color;
        sparks(e.x, e.y, col, 20, 1.2); ring(e.x, e.y, col, 60, 16); flash[e.to] = 8; shakeAmt = Math.max(shakeAmt, 9); freeze = Math.max(freeze, 4);
        popups.push({ kind: 'dmg', x: e.x, y: e.y - 36, text: '-' + e.dmg, size: 30, color: STY === 'lab' ? '#e63946' : '#ffffff', outline: STY === 'comic' ? '#0b0d14' : col, age: 0, max: 44, rise: 30, seed: e.id });
        if (STY === 'comic') booms.push({ x: e.x, y: e.y, text: 'SHUNK!', size: 26, age: 0, max: 26, seed: e.id, rot: 0.1, col });
        sfx.spike(); caption = { text: sim.fighters[e.to].def.name + ' steps on a spike: -' + e.dmg, color: col };
      } else if (e.type === 'win') {
        sfx.ko(); if (HYPE) { hype = null; say('K.O.!', '#ffd166', '💀', 9, true); }
      }
    }
  }

  /* ---------------- dibujo ---------------- */
  function roundRectOn(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  const SYS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  function fontOf(weight, size) { return TH ? TH.font(weight || 800, size) : (weight || 800) + ' ' + size + 'px ' + SYS; }
  function text(str, x, y, size, color, align, weight, outline) {
    ctx.font = fontOf(weight || 800, size);
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    if (TH) { color = TH.color(color, outline); if (outline) outline = TH.outline(); }
    if (outline) {
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size * (STY === 'comic' ? 0.2 : STY === 'toy' ? 0.2 : 0.16)); ctx.strokeStyle = outline;
      if (STY === 'comic' && size >= 18) ctx.strokeText(str, x + size * 0.06, y + size * 0.07);     // sombra dura de cómic
      if (STY === 'toy' && size >= 18) ctx.strokeText(str, x, y + size * 0.09);                     // juguete: borde grueso abajo, como plástico
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }
  const easeOutBack = (k) => { const c = 1.9; k = Math.min(1, Math.max(0, k)); return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

  function fitText(str, x, y, size, minSize, maxW, color, align, weight, outline) {      // reduce la letra hasta que el texto cabe en su columna
    let sz = size; ctx.font = fontOf(weight || 600, sz);
    while (sz > minSize && ctx.measureText(str).width > maxW) { sz -= 0.5; ctx.font = fontOf(weight || 600, sz); }
    text(str, x, y, sz, color, align, weight, outline === true ? '#0b0d14' : outline);
  }
  function drawPanel(f, side) {
    if (STY === 'lab') return drawPanelLab(f, side);
    if (STY === 'comic') return drawPanelComic(f, side);
    if (STY === 'fight') return drawPanelFight(f, side);
    if (STY === 'toy') return drawPanelToy(f, side);
    const gap = 30, w = (SAFE.right - SAFE.left - gap) / 2, x = side === 0 ? SAFE.left : SAFE.left + w + gap, y0 = SAFE.top, d = f.def;
    const low = shownHp[side] / d.hp < 0.25, jit = low && !sim.state.done ? Math.sin(sim.state.step * 1.7) * 1.2 : 0;
    text(d.name, x, y0 + 14, 27, d.color, 'left'); powerPips(f, x + w, y0 + 14, 'right');
    fitText(ruleOf(f), x, y0 + 38, 15, 11, w, ruleCol(f, '#b4bbd4'), 'left', 700);   // la regla o el último poder: el arma ya se ve en pantalla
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

  function drawPanelLab(f, side) {                              // cuaderno: nombre a mano, barra rayada a lápiz y datos a máquina
    const gap = 30, w = (SAFE.right - SAFE.left - gap) / 2, x = side === 0 ? SAFE.left : SAFE.left + w + gap, y0 = SAFE.top, d = f.def, ink = TH.inkOf(d.color);
    text(d.name, x, y0 + 17, 30, d.color, 'left', 900); powerPips(f, x + w, y0 + 17, 'right');
    fitText(ruleOf(f), x, y0 + 41, 14, 10, w, ruleCol(f, '#b4bbd4'), 'left', 700);
    const pct = Math.max(0, shownHp[side] / d.hp), by = y0 + 54, bh = 24, sd = side * 31 + boil;
    ctx.fillStyle = TH.card; GT.wobbleRect(ctx, x, by, w, bh, sd, 1); ctx.fill();
    if (pct > 0) {
      ctx.save(); GT.wobbleRect(ctx, x, by, w, bh, sd, 1); ctx.clip();
      ctx.globalAlpha = 0.55; ctx.fillStyle = pct > 0.25 ? d.color : TH.red; ctx.fillRect(x, by - 3, w * pct, bh + 6);
      ctx.globalAlpha = 0.6; ctx.strokeStyle = pct > 0.25 ? ink : TH.red; ctx.lineWidth = 1.3;
      for (let hx = x - bh; hx < x + w * pct; hx += 5) { ctx.beginPath(); ctx.moveTo(hx, by + bh + 2); ctx.lineTo(Math.min(x + w * pct, hx + bh + 4), by - 2); ctx.stroke(); }
      ctx.restore();
    }
    ctx.strokeStyle = TH.ink; ctx.lineWidth = 2; GT.wobbleRect(ctx, x, by, w, bh, sd, 1); ctx.stroke();
    ctx.lineWidth = 1.2; for (let i = 1; i < 10; i++) { const tx = x + (w * i) / 10; ctx.beginPath(); ctx.moveTo(tx, by + bh); ctx.lineTo(tx, by + bh - (i === 5 ? 7 : 4)); ctx.stroke(); }
    text(Math.ceil(f.hp) + ' HP', x + w / 2, by + bh / 2 + 1, 16, '#0b0d14', 'center', 800, '#0b0d14');
    text('dmg ' + f.dmg + ' · hits ' + f.hits, x, y0 + 94, 17, '#e9ecf5', 'left', 800);
  }
  function drawPanelComic(f, side) {                            // cómic: nombre con contorno y sombra, barra plana con borde negro
    const gap = 30, w = (SAFE.right - SAFE.left - gap) / 2, x = side === 0 ? SAFE.left : SAFE.left + w + gap, y0 = SAFE.top, d = f.def;
    const low = shownHp[side] / d.hp < 0.25, jit = low && !sim.state.done ? Math.sin(sim.state.step * 1.7) * 1.5 : 0;
    text(d.name.toUpperCase(), x, y0 + 16, 28, d.color, 'left', 900, '#0b0d14'); powerPips(f, x + w, y0 + 16, 'right');
    fitText(ruleOf(f), x, y0 + 41, 15, 11, w, f.pw > 0 ? '#ff3b30' : '#b4bbd4', 'left', 700);
    const pct = Math.max(0, shownHp[side] / d.hp), by = y0 + 54 + jit, bh = 25;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, by, w, bh);
    if (pct > 0) { ctx.fillStyle = pct > 0.5 ? d.color : pct > 0.25 ? TH.yellow : TH.red; ctx.fillRect(x, by, w * pct, bh); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(x, by + 3, w * pct, 4); }
    ctx.strokeStyle = TH.ink; ctx.lineWidth = 3.5; ctx.strokeRect(x, by, w, bh);
    text(Math.ceil(f.hp) + ' HP', x + w / 2, by + bh / 2 + 1, 17, '#ffffff', 'center', 900, '#0b0d14');
    text('DMG ' + f.dmg + '  ·  HITS ' + f.hits, x, y0 + 94, 18, '#111111', 'left', 800);
  }
  function drawPanelFight(f, side) {                            // marcador de tele: caja negra, franja del color, barra plana
    const gap = 34, w = (SAFE.right - SAFE.left - gap) / 2, x = side === 0 ? SAFE.left : SAFE.left + w + gap, y0 = SAFE.top - 4, d = f.def, R0 = side === 1;
    ctx.fillStyle = 'rgba(11,11,12,.92)'; ctx.fillRect(x, y0, w, 104); ctx.strokeStyle = '#3a3a3e'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y0 + 0.5, w - 1, 103);
    ctx.fillStyle = d.color; ctx.fillRect(R0 ? x + w - 6 : x, y0, 6, 104);
    const L = R0 ? x + w - 16 : x + 16, al = R0 ? 'right' : 'left';
    fitText(d.name.toUpperCase(), L, y0 + 22, 28, 16, w - 90, '#ffffff', al, 900); powerPips(f, R0 ? x + 14 : x + w - 14, y0 + 22, R0 ? 'left' : 'right');
    fitText(ruleOf(f).toUpperCase(), L, y0 + 46, 13, 10, w - 30, ruleCol(f, '#aab2cc'), al, 800);
    const pct = Math.max(0, shownHp[side] / d.hp), bx = x + 16, bw = w - 32, by = y0 + 60, bh = 12;
    ctx.fillStyle = '#2a2a2e'; ctx.fillRect(bx, by, bw, bh);
    if (pct > 0) { ctx.fillStyle = pct > 0.5 ? d.color : pct > 0.25 ? TH.gold : TH.red; const pw = bw * pct; ctx.fillRect(R0 ? bx + bw - pw : bx, by, pw, bh); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(R0 ? bx + bw - pw : bx, by, pw, 3); }
    text(Math.ceil(f.hp) + ' HP', L, y0 + 88, 18, TH.gold, al, 900);
    text('DMG ' + f.dmg + ' · ' + f.hits + ' HITS', R0 ? x + 16 : x + w - 16, y0 + 88, 15, '#e9ecf5', R0 ? 'left' : 'right', 800);
  }
  function drawPanelToy(f, side) {                              // pastilla blanca con sombra, barra de caramelo
    const gap = 26, w = (SAFE.right - SAFE.left - gap) / 2, x = side === 0 ? SAFE.left : SAFE.left + w + gap, y0 = SAFE.top, d = f.def;
    roundRect(x, y0 + 5, w, 98, 22); ctx.fillStyle = TH.shadow; ctx.fill(); roundRect(x, y0, w, 98, 22); ctx.fillStyle = '#ffffff'; ctx.fill();
    text(d.name, x + 16, y0 + 22, 26, d.color, 'left', 800); powerPips(f, x + w - 14, y0 + 22, 'right');
    fitText(ruleOf(f), x + 16, y0 + 44, 13, 10, w - 30, ruleCol(f, '#aab2cc'), 'left', 700);
    const pct = Math.max(0, shownHp[side] / d.hp), bx = x + 14, bw = w - 28, by = y0 + 56, bh = 18;
    roundRect(bx, by, bw, bh, bh / 2); ctx.fillStyle = '#f4e6dc'; ctx.fill();
    if (pct > 0) { const pw = Math.max(bh, bw * pct), g = ctx.createLinearGradient(0, by, 0, by + bh), c = pct > 0.25 ? d.color : TH.pink;
      g.addColorStop(0, GT.mix(c, '#ffffff', 0.45)); g.addColorStop(1, c); roundRect(bx, by, pw, bh, bh / 2); ctx.fillStyle = g; ctx.fill();
      roundRect(bx + 6, by + 3, Math.max(0, pw - 12), 4, 2); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fill(); }
    text(Math.ceil(f.hp) + ' HP', bx + bw / 2, by + bh / 2 + 1, 13, '#ffffff', 'center', 800, '#0b0d14');
    text(f.dmg + ' dmg · ' + f.hits + ' hits', x + 16, y0 + 86, 14, '#e9ecf5', 'left', 700);
  }
  // fondo de la página (se dibuja una vez y se reutiliza)
  function makePage() {
    return GT.cached(CW, CH, S, (g) => {
      if (STY === 'lab') {
        g.fillStyle = TH.paper; g.fillRect(0, 0, CW, CH);
        GT.graph(g, 0, 0, CW, CH, 15, 75, TH.gridMinor, TH.gridMajor);
        g.strokeStyle = TH.margin; g.lineWidth = 1.4; for (const mx of [20, 24]) { g.beginPath(); g.moveTo(mx, 0); g.lineTo(mx, CH); g.stroke(); }
        const r = GT.rng(99); g.fillStyle = 'rgba(120,100,60,.05)';                  // grano del papel
        for (let i = 0; i < 2600; i++) g.fillRect(r() * CW, r() * CH, 1, 1);
      } else if (STY === 'fight') {                                   // pabellón a oscuras con un foco cálido arriba
        g.fillStyle = TH.bg; g.fillRect(0, 0, CW, CH);
        const sp = g.createRadialGradient(CW / 2, AY + 120, 20, CW / 2, AY + 200, 520); sp.addColorStop(0, 'rgba(255,236,190,.20)'); sp.addColorStop(1, 'rgba(255,236,190,0)'); g.fillStyle = sp; g.fillRect(0, 0, CW, CH);
        g.fillStyle = 'rgba(255,240,200,.06)'; g.beginPath(); g.moveTo(CW / 2 - 60, 0); g.lineTo(CW / 2 + 60, 0); g.lineTo(CW / 2 + 260, CH * 0.8); g.lineTo(CW / 2 - 260, CH * 0.8); g.closePath(); g.fill();
        const r = GT.rng(5); for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(255,240,200,' + (0.03 + r() * 0.08) + ')'; g.beginPath(); g.arc(r() * CW, SAFE.bottom + 20 + r() * 180, 1 + r() * 2.5, 0, 6.283); g.fill(); }   // flashes del público
      } else if (STY === 'toy') {                                     // crema con lunares suaves
        g.fillStyle = TH.cream; g.fillRect(0, 0, CW, CH); g.fillStyle = '#ffe6d2';
        for (let y = 0; y < CH; y += 34) for (let x = (y / 34) % 2 ? 17 : 0; x < CW; x += 34) { g.beginPath(); g.arc(x, y, 5, 0, 6.283); g.fill(); }
      } else {
        g.fillStyle = TH.paper; g.fillRect(0, 0, CW, CH);
        GT.halftone(g, 0, 0, CW, ARENA_Y, '#ffde00', 9, 3.4, [0, -1]);
        GT.halftone(g, 0, SAFE.bottom - 40, CW, CH - SAFE.bottom + 40, '#00b7ff', 9, 3.2, [0, 1]);
      }
    });
  }
  let arenaCache = null;
  function makeArena() {
    return GT.cached(W, H, 2, (g) => {
      if (STY === 'lab') { g.fillStyle = TH.card; g.fillRect(0, 0, W, H); GT.graph(g, 0, 0, W, H, 15, 75, '#e7eef2', '#d2dfe6'); }
      else if (STY === 'fight') {                                     // lona del ring con logo y focos
        g.fillStyle = TH.mat; g.fillRect(0, 0, W, H);
        const sp = g.createRadialGradient(W / 2, H * 0.45, 20, W / 2, H / 2, H * 0.7); sp.addColorStop(0, 'rgba(255,240,200,.16)'); sp.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = sp; g.fillRect(0, 0, W, H);
        g.strokeStyle = 'rgba(242,183,5,.16)'; g.lineWidth = 6; g.beginPath(); g.arc(W / 2, H / 2, 120, 0, 6.283); g.stroke();
        g.fillStyle = 'rgba(242,183,5,.14)'; g.font = '400 64px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GRAVLE', W / 2, H / 2);
        g.font = '800 22px "Barlow Condensed", sans-serif'; g.fillText('FIGHT NIGHT', W / 2, H / 2 + 50);
      } else if (STY === 'toy') {                                     // tapete de fieltro con costura
        g.fillStyle = TH.felt; g.fillRect(0, 0, W, H); const r = GT.rng(8);
        for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(40,90,70,.10)'; g.fillRect(r() * W, r() * H, 2, 2); }
        g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.setLineDash([3, 12]); g.lineCap = 'round'; roundRectOn(g, 16, 16, W - 32, H - 32, 30); g.stroke(); g.setLineDash([]);
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.beginPath(); g.arc(W / 2, H / 2, 90, 0, 6.283); g.stroke(); g.beginPath(); g.moveTo(16, H / 2); g.lineTo(W - 16, H / 2); g.stroke();
      }
      else { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); GT.halftone(g, 0, 0, W, H, '#c9ecff', 14, 4.2, [0.6, 0.6]); }
    });
  }

  function bladeGeometry(f) {                                  // dirección de la hoja y su punta
    const p = f.ball.position, b = f.blade.position, dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d, reach = (R + f.def.bladeLen - 6) * (f.scale || 1);
    return { ux, uy, tx: p.x + ux * reach, ty: p.y + uy * reach };
  }

  /* ---------------- poderes activos: lo que rodea a cada luchador ---------------- */
  const inkCol = () => (STY === 'lab' || STY === 'comic' ? TH.ink : STY === 'toy' ? TH.ink : '#0b0d14');
  function drawAuraBack(f, side, p, sc) {
    const t = sim.state.step, col = f.def.color;
    if (f.over > 0) {                                                  // Overdrive: imágenes fantasma detrás
      const tr = trails[side];
      for (let i = Math.max(0, tr.length - 10); i < tr.length - 1; i += 3) {
        const q = tr[i], k = (i - tr.length + 10) / 10;
        ctx.globalAlpha = 0.12 + 0.2 * k; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(q.x, q.y, R * sc, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (f.fury > 0) {                                                  // Fury: aura de llamas que parpadea
      const r0 = R * sc + 6, n = 14;
      ctx.save(); ctx.translate(p.x, p.y); ctx.beginPath();
      for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * 6.283 + t * 0.05, rr = i % 2 ? r0 : r0 + 10 + 6 * Math.sin(t * 0.5 + i * 1.7); i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath();
      if (STY === 'lab') { ctx.strokeStyle = TH.red; ctx.lineWidth = 2; ctx.stroke(); }
      else if (STY === 'comic') { ctx.fillStyle = '#ff3b30'; ctx.fill(); ctx.strokeStyle = TH.ink; ctx.lineWidth = 3; ctx.stroke(); }
      else { ctx.globalAlpha = 0.55 + 0.2 * Math.sin(t * 0.7); ctx.fillStyle = STY === 'toy' ? '#ff8a5c' : '#ff5a1f'; ctx.fill(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, 0, r0 + 3, 0, 6.283); ctx.fill(); }
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
  function drawAuraFront(f, side, p, sc) {
    const t = sim.state.step, col = f.def.color, r = R * sc;
    if (f.shield > 0) {                                                // Shield: burbuja con sus cargas
      const rr = r + 14 + Math.sin(t * 0.2) * 1.5;
      ctx.save(); ctx.translate(p.x, p.y);
      ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.283);
      if (STY === 'lab') { ctx.setLineDash([4, 4]); ctx.strokeStyle = TH.inkOf('#4cc9f0'); ctx.lineWidth = 2; ctx.stroke(); }
      else if (STY === 'comic') { ctx.fillStyle = 'rgba(0,183,255,.18)'; ctx.fill(); ctx.strokeStyle = TH.ink; ctx.lineWidth = 3.5; ctx.stroke(); }
      else { ctx.fillStyle = 'rgba(155,231,255,.14)'; ctx.fill(); ctx.strokeStyle = 'rgba(155,231,255,.85)'; ctx.lineWidth = 3; ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, rr - 5, 3.6, 4.6); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2.5; ctx.stroke(); }
      for (let i = 0; i < f.shield; i++) { ctx.beginPath(); ctx.arc(-6 + i * 12, -rr - 8, 4, 0, 6.283); ctx.fillStyle = STY === 'lab' ? TH.ink : '#9be7ff'; ctx.fill(); }
      ctx.restore();
    }
    if (f.frozen > 0) {                                                // congelado: capa de hielo con cristales
      ctx.save(); ctx.translate(p.x, p.y);
      ctx.beginPath(); ctx.arc(0, 0, r + 5, 0, 6.283); ctx.fillStyle = STY === 'lab' ? 'rgba(127,179,213,.35)' : 'rgba(170,225,255,.42)'; ctx.fill();
      ctx.strokeStyle = STY === 'comic' ? TH.ink : STY === 'lab' ? TH.ink : '#e8f7ff'; ctx.lineWidth = STY === 'comic' ? 3 : 2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6)); ctx.lineTo(Math.cos(a) * (r + 9), Math.sin(a) * (r + 9)); ctx.stroke(); }
      ctx.restore();
    }
    if (f.stun > 0 && !f.frozen) {                                     // aturdido: estrellitas girando
      for (let i = 0; i < 3; i++) {
        const a = t * 0.18 + i * 2.094, x = p.x + Math.cos(a) * (r * 0.8), y = p.y - r - 12 + Math.sin(a) * 5;
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.2); ctx.beginPath();
        for (let k = 0; k < 10; k++) { const rr = k % 2 ? 2.6 : 6, aa = (k / 10) * 6.283; ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr); }
        ctx.closePath(); ctx.fillStyle = STY === 'lab' ? TH.red : '#ffd166'; ctx.fill(); if (STY === 'comic') { ctx.strokeStyle = TH.ink; ctx.lineWidth = 1.5; ctx.stroke(); }
        ctx.restore();
      }
    }
    if (f.magnet > 0 && !sim.state.done) {                             // Magnet: líneas que tiran del rival hacia el arma
      const o = sim.fighters[1 - side].ball.position, g = bladeGeometry(f);
      ctx.save(); ctx.strokeStyle = STY === 'lab' ? TH.ink : STY === 'comic' ? TH.ink : col; ctx.lineWidth = STY === 'comic' ? 3 : 2; ctx.setLineDash([6, 8]); ctx.lineDashOffset = -t * 1.5;
      for (const k of [-1, 0, 1]) {
        const mx = (o.x + g.tx) / 2 - (g.ty - o.y) * 0.15 * k, my = (o.y + g.ty) / 2 + (g.tx - o.x) * 0.15 * k;
        ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.quadraticCurveTo(mx, my, g.tx, g.ty); ctx.stroke();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
  // pinchos en el suelo, rayos, ondas y sombras de los esquives
  function drawHazards() {
    for (const h of sim.state.hazards) {
      const A = sim.fighters[h.by], k = Math.min(1, 1 - h.arm / 18), blink = h.life < 60 && Math.floor(h.life / 6) % 2;
      if (blink) continue;
      ctx.save(); ctx.translate(h.x, h.y); ctx.scale(k, k);
      ctx.beginPath(); ctx.arc(0, 0, h.r, 0, 6.283); ctx.fillStyle = STY === 'lab' ? 'rgba(35,50,77,.08)' : 'rgba(0,0,0,.18)'; ctx.fill();
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047 + (h.id % 7) * 0.3, b = a + 0.5;
        ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.35) * 8, Math.sin(a - 0.35) * 8); ctx.lineTo(Math.cos(a) * (h.r + 6), Math.sin(a) * (h.r + 6)); ctx.lineTo(Math.cos(a + 0.35) * 8, Math.sin(a + 0.35) * 8); ctx.closePath();
        ctx.fillStyle = STY === 'lab' ? '#fffdf7' : '#e9edf5'; ctx.fill(); ctx.strokeStyle = STY === 'lab' || STY === 'comic' || STY === 'toy' ? TH.ink : A.def.color; ctx.lineWidth = STY === 'comic' ? 2.5 : 1.6; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, 6.283); ctx.fillStyle = A.def.color; ctx.fill(); ctx.strokeStyle = inkCol(); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    }
    for (const g of ghosts) {                                          // esquive: silueta que se desvanece y líneas de velocidad
      const k = g.age / g.max, f = sim.fighters[g.side], col = f.def.color;
      ctx.globalAlpha = 0.45 * (1 - k); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(g.x, g.y, R * (f.scale || 1) * (1 + k * 0.2), 0, 6.283); ctx.fill();
      ctx.strokeStyle = STY === 'lab' || STY === 'comic' ? TH.ink : '#ffffff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.7 * (1 - k);
      for (const o of [-14, 0, 14]) { const sx = g.x - g.ny * o, sy = g.y + g.nx * o; ctx.beginPath(); ctx.moveTo(sx - g.nx * 10, sy - g.ny * 10); ctx.lineTo(sx - g.nx * (40 + 30 * k), sy - g.ny * (40 + 30 * k)); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    for (const w of waves) {                                           // Shockwave: onda que barre la arena
      const k = w.age / w.max, rr = w.r * (1 - Math.pow(1 - k, 2.2));
      ctx.globalAlpha = (1 - k) * 0.9; ctx.strokeStyle = STY === 'lab' ? TH.red : STY === 'comic' ? TH.ink : w.col; ctx.lineWidth = 14 * (1 - k) + 2;
      ctx.beginPath(); ctx.arc(w.x, w.y, rr, 0, 6.283); ctx.stroke();
      ctx.globalAlpha = (1 - k) * 0.18; ctx.fillStyle = STY === 'lab' ? TH.red : w.col; ctx.fill(); ctx.globalAlpha = 1;
    }
  }
  function drawBolts() {
    for (const b of bolts) {                                           // Thunder: rayo que cae desde arriba
      const k = b.age / b.max; if (k > 0.75 && Math.floor(b.age) % 2) continue;
      const r = GT ? GT.rng(b.seed + Math.floor(b.age / 3)) : Math.random, pts = [];
      let x = b.x + (r() - 0.5) * 80; const n = 10;
      for (let i = 0; i <= n; i++) { const y = -40 + (b.y + 40) * (i / n); pts.push([i === n ? b.x : x, y]); x += (r() - 0.5) * 46; x += (b.x - x) * 0.25; }
      const path = () => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); };
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (STY === 'lab') { path(); ctx.strokeStyle = TH.red; ctx.lineWidth = 6; ctx.stroke(); path(); ctx.strokeStyle = TH.ink; ctx.lineWidth = 1.5; ctx.stroke(); }
      else if (STY === 'comic') { path(); ctx.strokeStyle = TH.ink; ctx.lineWidth = 20; ctx.stroke(); path(); ctx.strokeStyle = TH.yellow; ctx.lineWidth = 12; ctx.stroke(); }
      else { ctx.shadowColor = b.col; ctx.shadowBlur = 30; path(); ctx.strokeStyle = b.col; ctx.globalAlpha = 0.6 * (1 - k * 0.6); ctx.lineWidth = 24; ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1 - k * 0.4; path(); ctx.strokeStyle = STY === 'toy' ? '#ffe066' : '#ffffff'; ctx.lineWidth = 8; ctx.stroke(); }
      // chispas eléctricas alrededor de quien recibe el rayo
      ctx.strokeStyle = STY === 'lab' ? TH.red : STY === 'comic' ? TH.ink : STY === 'toy' ? '#f6c453' : '#ffffff'; ctx.lineWidth = STY === 'comic' ? 3 : 2.2;
      for (let i = 0; i < 6; i++) {
        const a = r() * 6.283, r0 = 30 + r() * 10; let x0 = b.x + Math.cos(a) * r0, y0 = b.y + Math.sin(a) * r0;
        ctx.beginPath(); ctx.moveTo(x0, y0);
        for (let j = 0; j < 3; j++) { x0 += Math.cos(a) * 9 + (r() - 0.5) * 12; y0 += Math.sin(a) * 9 + (r() - 0.5) * 12; ctx.lineTo(x0, y0); }
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = (1 - k) * 0.7; ctx.fillStyle = STY === 'lab' ? TH.red : '#ffffff'; ctx.beginPath(); ctx.arc(b.x, b.y, 44 * (1 - k) + 10, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
      if (k < 0.15 && STY !== 'lab') { ctx.globalAlpha = 0.35 * (1 - k / 0.15); ctx.fillStyle = '#ffffff'; ctx.fillRect(-60, -60, W + 120, H + 120); ctx.globalAlpha = 1; }   // destello de toda la arena
    }
  }
  // Time Stop: todo pierde el color menos quien para el tiempo
  function drawFreeze() {
    if (!freezeFx || sim.state.done) return;
    const fz = sim.fighters[freezeFx.by], p = fz.ball.position, k = Math.min(1, freezeFx.age / 16), rad = k * 900;
    ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, 6.283); ctx.clip();
    ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#808080'; ctx.fillRect(-60, -60, W + 120, H + 120);
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = STY === 'neon' || STY === 'fight' ? 'rgba(160,170,200,.10)' : 'rgba(80,90,120,.08)'; ctx.fillRect(-60, -60, W + 120, H + 120);
    ctx.restore();
    if (k < 1) { ctx.globalAlpha = 1 - k; ctx.strokeStyle = STY === 'lab' || STY === 'comic' ? TH.ink : '#ffffff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
    drawFighter(fz, freezeFx.by);                                     // quien para el tiempo sigue a color
    // reloj encima de la arena
    const left = Math.max(0, sim.fighters[1 - freezeFx.by].frozen / 60);
    text(left.toFixed(1) + 's', W / 2, 40, 30, '#ffffff', 'center', 900, '#0b0d14');
  }
  const labelBusy = () => labels.some((l) => l.age > -70 && l.age < 70);
  // «POWER UP!» + nombre del poder encima del luchador
  function drawLabels() {
    for (const l of labels) {
      if (l.age < 0) continue;
      const f = sim.fighters[l.side], p = f.ball.position, k = l.age / l.max, pop = easeOutBack(l.age / 8), sc = f.scale || 1;
      const x = Math.max(110, Math.min(W - 110, p.x)), y = Math.max(70, p.y - R * sc - 44);
      ctx.save(); ctx.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1; ctx.translate(x, y); ctx.scale(pop, pop);
      text(l.level >= 3 ? 'FINAL POWER!' : 'POWER UP!', 0, -22, 15, '#ffffff', 'center', 900, '#0b0d14');
      if (STY === 'lab') { ctx.font = fontOf(900, 30); const tw = ctx.measureText(l.name).width; GT.highlighter(ctx, -tw / 2 - 8, -14, tw + 16, 30, TH.hi, 3); }
      text(l.name, 0, 2, 30, f.def.color, 'center', 900, STY === 'lab' ? null : '#0b0d14');
      ctx.restore();
    }
  }
  // rombos de poder en el marcador: desbloqueados llenos, el siguiente se va llenando con la energía
  function powerPips(f, x, y, align) {
    const n = f.powers.length; if (!n) return;
    const o = sim.fighters[1 - f.idx], max = Math.max(80, o.def.hp), e = f.energy / max;
    const on = STY === 'lab' ? TH.red : STY === 'comic' ? TH.yellow : STY === 'toy' ? TH.pink : STY === 'fight' ? TH.gold : '#ffd166';
    const off = STY === 'lab' ? '#c5d6df' : STY === 'comic' ? '#ffffff' : STY === 'toy' ? '#f4e6dc' : '#3a4160';
    for (let i = 0; i < n; i++) {
      const cx = align === 'right' ? x - (n - 1 - i) * 17 - 7 : x + i * 17 + 7, lo = i ? THRESH[i - 1] : 0, fill = i < f.pw ? 1 : i === f.pw ? Math.max(0, Math.min(1, (e - lo) / (THRESH[i] - lo))) : 0;
      ctx.save(); ctx.translate(cx, y); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = off; ctx.fillRect(-5, -5, 10, 10);
      if (fill > 0) { ctx.fillStyle = on; ctx.fillRect(-5, 5 - 10 * fill, 10, 10 * fill); }
      if (i < f.pw && labels.some((l) => l.side === f.idx && l.age < 30)) { ctx.shadowColor = on; ctx.shadowBlur = 12; ctx.fillRect(-5, -5, 10, 10); }
      ctx.strokeStyle = STY === 'comic' || STY === 'lab' || STY === 'toy' ? TH.ink : '#0b0d14'; ctx.lineWidth = STY === 'comic' ? 2 : 1.2; ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();
    }
  }
  // segunda línea del marcador: la regla del luchador o, desde el primer poder, el último poder conseguido
  const ruleOf = (f) => f.pw > 0 ? f.powers[f.pw - 1].name : f.def.rule.charAt(0).toUpperCase() + f.def.rule.slice(1);
  const ruleCol = (f, c) => f.pw > 0 ? '#ffd166' : c;

  function drawFighter(f, side) {
    const loser = sim.state.done && sim.state.reason === 'ko' && side !== sim.state.winner;
    if (loser && winnerAge > 2) return;                        // el perdedor «estalla» en el KO
    const o = sim.fighters[1 - side].ball.position, p = f.ball.position, col = f.def.color;
    const winner = sim.state.done && side === sim.state.winner;
    const by = winner ? -Math.abs(Math.sin(winnerAge * 0.12)) * 10 : 0;

    // estela del movimiento
    const tr = trails[side], tp = tips[side];
    if (STY === 'lab') {                                          // cuaderno: la trayectoria queda «trazada» a puntos, como un experimento
      if (tr.length > 1) { ctx.save(); ctx.strokeStyle = TH.inkOf(col); ctx.globalAlpha = 0.55; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.setLineDash([0.5, 7]); ctx.beginPath(); ctx.moveTo(tr[0].x, tr[0].y); for (const q of tr) ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.restore(); }
      if (tp.length > 1) { ctx.save(); ctx.strokeStyle = TH.ink; ctx.globalAlpha = 0.3; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(tp[0].x, tp[0].y); for (const q of tp) ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.restore(); }
    } else if (STY === 'comic') {                                 // cómic: líneas de velocidad detrás de la bola
      if (tr.length > 3) {
        const a = tr[Math.max(0, tr.length - 8)], dx = p.x - a.x, dy = p.y - a.y, dd = Math.hypot(dx, dy);
        if (dd > 26) { const nx = -dy / dd, ny = dx / dd; ctx.save(); ctx.strokeStyle = TH.ink; ctx.lineCap = 'round';
          for (const [o, lw] of [[-0.6, 2.5], [0, 3.5], [0.6, 2.5]]) { ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(p.x - (dx / dd) * (R + 6) + nx * o * R, p.y - (dy / dd) * (R + 6) + ny * o * R); ctx.lineTo(p.x - dx * 1.1 + nx * o * R, p.y - dy * 1.1 + ny * o * R); ctx.stroke(); }
          ctx.restore(); }
      }
      if (tp.length > 1) { ctx.save(); ctx.strokeStyle = TH.ink; ctx.globalAlpha = 0.5; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(tp[0].x, tp[0].y); for (const q of tp) ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.restore(); }
    } else {
      for (let i = 0; i < tr.length; i++) { const k = i / tr.length; ctx.globalAlpha = k * 0.22; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(tr[i].x, tr[i].y, R * (0.35 + 0.6 * k), 0, 6.283); ctx.fill(); }
      ctx.globalAlpha = 1;
      // estela de la hoja
      if (tp.length > 1) for (let i = 1; i < tp.length; i++) {
        const k = i / tp.length; ctx.globalAlpha = k * 0.65; ctx.strokeStyle = col; ctx.lineWidth = 2 + k * 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tp[i - 1].x, tp[i - 1].y); ctx.lineTo(tp[i].x, tp[i].y); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // líneas de velocidad en la embestida
    if (f.lunge > 0 && !sim.state.done) {
      const v = f.body.velocity, s = Math.hypot(v.x, v.y) || 1;
      for (let i = 0; i < 6; i++) {
        const off = rnd(-R, R), nx = -v.y / s, ny = v.x / s, sx = p.x - (v.x / s) * rnd(R, R + 20) + nx * off, sy = p.y - (v.y / s) * rnd(R, R + 20) + ny * off;
        ctx.strokeStyle = STY === 'lab' || STY === 'comic' ? TH.ink : col; ctx.globalAlpha = 0.7; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - (v.x / s) * rnd(25, 55), sy - (v.y / s) * rnd(25, 55)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const sc = f.scale || 1;
    drawAuraBack(f, side, p, sc);
    ctx.save(); ctx.translate(0, by);
    if (f.invuln > 0 && !sim.state.done) ctx.globalAlpha = 0.55 + 0.25 * Math.sin(sim.state.step * 1.3);   // esquivando: medio transparente
    // arma con silueta propia; su brillo crece con cada golpe (la regla de crecimiento se ve)
    const g = bladeGeometry(f);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(g.uy, g.ux)); ctx.scale(sc, sc);
    Looks.weapon(ctx, f.def, col, Math.min(34, 4 + f.hits * 3 + (f.lunge > 0 ? 12 : 0) + (f.fury > 0 ? 14 : 0)) * S);
    ctx.restore();
    // cara: siempre derecha y vuelta hacia el rival (el complemento se ve siempre arriba); las pupilas le siguen
    const dx = o.x - p.x, dy = o.y - p.y, hurt = f.hp / f.def.hp < 0.3;
    if (!f.face || dx * f.face < -12) f.face = dx >= 0 ? 1 : -1;      // margen para no girar de golpe a cada paso
    const face = f.face, al = Math.atan2(dy, dx * face);              // hacia dónde mira, en coordenadas de la cara
    const v = f.body.velocity, tilt = Math.max(-0.28, Math.min(0.28, v.x * 0.035));
    const eyes = Looks.eyesFor(al);
    const dec = { a: al, eyes, t: sim.state.step, col };
    const white = flash[side] > 0, pulse = 1 + (flash[side] > 0 ? flash[side] * 0.012 : 0) + (winner ? 0.08 : 0);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(f.frozen ? 0 : tilt); ctx.scale(face * pulse * sc, pulse * sc);
    Looks.drawFighterBody(ctx, f.def, dec, white, hurt);
    ctx.restore();
    ctx.globalAlpha = 1;
    drawAuraFront(f, side, p, sc);
    if (winner) {                                                 // corona
      ctx.fillStyle = STY === 'comic' ? '#ffde00' : '#ffd166'; ctx.strokeStyle = TH ? TH.ink : '#0b0d14'; ctx.lineWidth = STY === 'comic' ? 3.5 : 2; ctx.beginPath();
      const cx = p.x, cy = p.y - R * sc - 16; ctx.moveTo(cx - 16, cy); ctx.lineTo(cx - 18, cy - 18); ctx.lineTo(cx - 8, cy - 9); ctx.lineTo(cx, cy - 22); ctx.lineTo(cx + 8, cy - 9); ctx.lineTo(cx + 18, cy - 18); ctx.lineTo(cx + 16, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function updateFx(dts) {
    for (const q of parts) { q.x += q.vx * dts; q.y += q.vy * dts; q.vx *= 0.96; q.vy *= 0.96; q.life += dts; }
    parts = parts.filter((q) => q.life < q.max);
    for (const r of rings) r.life += dts; rings = rings.filter((r) => r.life < r.max);
    for (const b of booms) b.age += dts; booms = booms.filter((b) => b.age < b.max);
    for (const l of labels) l.age += dts; labels = labels.filter((l) => l.age < l.max);
    for (const g of ghosts) g.age += dts; ghosts = ghosts.filter((g) => g.age < g.max);
    for (const b of bolts) b.age += dts; bolts = bolts.filter((b) => b.age < b.max);
    for (const w of waves) w.age += dts; waves = waves.filter((w) => w.age < w.max);
    if (freezeFx) freezeFx.age += dts;
    for (const c of conf) { c.x += c.vx + Math.sin(c.sw + c.y * 0.02) * 0.8; c.y += c.vy; c.rot += c.vr; }
    conf = conf.filter((c) => c.y < CH + 20);
  }

  function render() {
    ctx.setTransform(S, 0, 0, S, 0, 0);
    boil = Math.floor(nowMs / 140);                                   // las líneas «a mano» cambian un poco cada 140 ms
    if (TH) { if (!pageCache) pageCache = makePage(); ctx.drawImage(pageCache, 0, 0, CW, CH); }
    else { ctx.fillStyle = '#0b0d14'; ctx.fillRect(0, 0, CW, CH); }
    const minPct = Math.min(...sim.fighters.map((f) => f.hp / f.def.hp));
    intensity = 1 - minPct;
    sim.fighters.forEach((f, i) => { shownHp[i] += (f.hp - shownHp[i]) * 0.2; if (flash[i] > 0) flash[i]--; drawPanel(f, i); });
    if (STY === 'comic') { ctx.fillStyle = TH.red; ctx.strokeStyle = TH.ink; ctx.lineWidth = 2.5; GT.burst(ctx, CW / 2, SAFE.top + 66, 21, 14, 9, 4); ctx.fill(); ctx.stroke(); text('VS', CW / 2, SAFE.top + 67, 16, '#ffde00', 'center', 900, '#0b0d14'); }
    else if (STY === 'fight') { ctx.fillStyle = TH.gold; ctx.fillRect(CW / 2 - 15, SAFE.top + 34, 30, 30); text('VS', CW / 2, SAFE.top + 50, 17, '#0b0b0c', 'center', 900); }
    else if (STY === 'toy') { ctx.fillStyle = TH.ink; ctx.beginPath(); ctx.arc(CW / 2, SAFE.top + 50, 14, 0, 6.283); ctx.fill(); text('VS', CW / 2, SAFE.top + 51, 12, '#fffffe', 'center', 800); }
    else text('VS', CW / 2, SAFE.top + 65, STY === 'lab' ? 22 : 18, STY === 'lab' ? '#ffd166' : '#8b93ad', 'center', 900);

    // trazas de movimiento
    if (intro <= 0 && !sim.state.done) sim.fighters.forEach((f, i) => {
      const tr = trails[i], tp = tips[i]; tr.push({ x: f.ball.position.x, y: f.ball.position.y }); if (tr.length > (STY === 'lab' ? 44 : 12)) tr.shift();
      const g = bladeGeometry(f); tp.push({ x: g.tx, y: g.ty }); if (tp.length > 7) tp.shift();
    });

    // arena con sacudida y «golpe de cámara»
    punch *= 0.86; shakeAmt *= 0.84; if (!FX) { punch = 0; shakeAmt = 0; }
    const sx = (Math.random() - 0.5) * shakeAmt, sy = (Math.random() - 0.5) * shakeAmt, z = 1 + 0.035 * punch;
    ctx.save(); ctx.translate(AX + (W * SC) / 2 + sx * SC, AY + (H * SC) / 2 + sy * SC); ctx.scale(z * SC, z * SC); ctx.translate(-W / 2, -H / 2);
    const AR = STY === 'lab' ? 4 : STY === 'comic' ? 0 : STY === 'toy' ? 34 : STY === 'fight' ? 6 : 18;
    if (STY === 'toy') { roundRect(-14, -14 + 7, W + 28, H + 28, 46); ctx.fillStyle = '#e3ad93'; ctx.fill(); roundRect(-14, -14, W + 28, H + 28, 46); ctx.fillStyle = TH.peach; ctx.fill(); }
    if (STY === 'lab') { ctx.fillStyle = 'rgba(35,50,77,.13)'; ctx.fillRect(7, 9, W, H); }                    // sombra de la ficha sobre el papel
    if (STY === 'comic') { ctx.fillStyle = TH.ink; ctx.fillRect(10, 10, W, H); }                              // sombra dura de viñeta
    if (STY === 'lab' || STY === 'comic') { ctx.fillStyle = STY === 'lab' ? TH.card : '#ffffff'; ctx.fillRect(0, 0, W, H); }
    else { const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, H * 0.7); bgGrad.addColorStop(0, '#171b2a'); bgGrad.addColorStop(1, '#0e111b');
      ctx.fillStyle = bgGrad; roundRect(0, 0, W, H, 18); ctx.fill(); }
    ctx.save(); roundRect(0, 0, W, H, AR); ctx.clip();
    if (CAM_ON) {                                                    // cámara: encuadra a los dos luchadores (nunca sale de la arena)
      const a = sim.fighters[0].ball.position, b = sim.fighters[1].ball.position;
      const tz = intro > 0 ? 1 : Math.max(1, Math.min(slowPhase ? 2.1 : CAM_MAX, W / (Math.abs(a.x - b.x) + CAM_PAD), H / (Math.abs(a.y - b.y) + CAM_PAD)));
      camZ += (tz - camZ) * (tz < camZ ? 0.2 : 0.06);   // se aleja rápido si se separan, se acerca despacio
      const vw = W / camZ / 2, vh = H / camZ / 2; camVW = vw; camVH = vh;
      camX += (Math.min(W - vw, Math.max(vw, (a.x + b.x) / 2)) - camX) * 0.2; camY += (Math.min(H - vh, Math.max(vh, (a.y + b.y) / 2)) - camY) * 0.2;
      camX = Math.min(W - vw, Math.max(vw, camX)); camY = Math.min(H - vh, Math.max(vh, camY));
    }
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(camZ, camZ); ctx.translate(-camX, -camY);
    if (TH) { if (!arenaCache) arenaCache = makeArena(); ctx.drawImage(arenaCache, 0, 0, W, H); }
    else {
      ctx.strokeStyle = '#1d2336'; ctx.lineWidth = 1;
      const off = (sim.state.step * 0.3) % 45;
      for (let x = -off; x <= W; x += 45) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = -off; y <= H; y += 45) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      sim.fighters.forEach((f, i) => { const g = ctx.createRadialGradient(f.ball.position.x, f.ball.position.y, 0, f.ball.position.x, f.ball.position.y, 150); g.addColorStop(0, f.def.color + '2b'); g.addColorStop(1, f.def.color + '00'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); });
    }
    drawHazards();
    sim.fighters.forEach((f, i) => drawFighter(f, i));
    drawFreeze();
    drawBolts();
    // anillos, chispas y números
    if (STY === 'lab') for (const r of rings) {                        // boli rojo: rodea el golpe
      if (r.maxR > 160) continue;
      const k = r.life / r.max, rr = r.r + (r.maxR - r.r) * (1 - Math.pow(1 - k, 3)) * 0.8;
      ctx.globalAlpha = 1 - k * k; ctx.strokeStyle = r.color === '#ffffff' || r.color === '#ffd166' ? TH.red : TH.inkOf(r.color); ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      GT.penCircle(ctx, r.x, r.y, rr, rr * 0.86, r.seed, Math.min(1, k * 4)); ctx.stroke();
    } else if (STY === 'comic') for (const r of rings) {               // cómic: un aro negro grueso que se abre
      const k = r.life / r.max; if (k > 0.5) continue; ctx.globalAlpha = 1 - k * 2; ctx.strokeStyle = TH.ink; ctx.lineWidth = 5 * (1 - k * 2) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r + (r.maxR - r.r) * k * 2, 0, 6.283); ctx.stroke();
    } else for (const r of rings) { const k = r.life / r.max; ctx.globalAlpha = 1 - k; ctx.strokeStyle = r.color; ctx.lineWidth = r.width * (1 - k) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, r.r + (r.maxR - r.r) * (1 - Math.pow(1 - k, 3)), 0, 6.283); ctx.stroke(); }
    ctx.globalAlpha = 1;
    if (STY === 'lab' || STY === 'comic') for (const q of parts) {   // chispas como trazos (lápiz o tinta de cómic)
      const k = q.life / q.max; ctx.globalAlpha = 1 - k; ctx.lineCap = 'round';
      ctx.strokeStyle = STY === 'comic' ? (q.color === '#ffffff' ? '#ffde00' : TH.ink) : (q.color === '#ffffff' || q.color === '#ffd166' ? TH.red : TH.inkOf(q.color));
      ctx.lineWidth = STY === 'comic' ? q.size * 1.1 + 0.5 : q.size * 0.7 + 0.4;
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 2.4, q.y - q.vy * 2.4); ctx.stroke();
    } else for (const q of parts) { const k = q.life / q.max; ctx.globalAlpha = 1 - k; ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1 - k * 0.5), 0, 6.283); ctx.fill(); }
    ctx.globalAlpha = 1;
    for (const b of booms) {                                           // cómic: onomatopeya dentro de una explosión
      const k = b.age / b.max, sc = easeOutBack(b.age / 5) * (k > 0.75 ? (1 - k) / 0.25 : 1), rr = b.size * 1.9;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot); ctx.scale(sc, sc);
      ctx.fillStyle = TH.yellow; ctx.strokeStyle = TH.ink; ctx.lineWidth = 3.5; ctx.lineJoin = 'miter'; GT.burst(ctx, 0, 0, rr, rr * 0.62, 11, b.seed); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; GT.burst(ctx, 0, 0, rr * 0.55, rr * 0.38, 9, b.seed + 1); ctx.fill();
      text(b.text, 0, 1, b.size, TH.red, 'center', 900, '#0b0d14'); ctx.restore();
    }
    for (const p of popups) {
      const k = p.age / p.max, pop = p.age < 8 ? 1 + (1 - p.age / 8) * 0.7 : 1;
      const hw = p.text.length * p.size * pop * 0.34 + 6, px = Math.min(camX + camVW - hw, Math.max(camX - camVW + hw, p.x)), py = Math.min(camY + camVH - p.size, Math.max(camY - camVH + p.size, p.y - k * p.rise));   // el texto nunca se sale de lo que se ve
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, k - 0.5) * 2);
      if (STY === 'comic') { if (ctx.globalAlpha < 0.45) { p.age++; continue; } ctx.globalAlpha = 1; }   // la tinta de cómic no se difumina: desaparece de golpe
      if (STY === 'lab' && p.kind === 'combo') { ctx.font = fontOf(900, p.size * pop); const tw = ctx.measureText(p.text).width; GT.highlighter(ctx, px - tw / 2 - 8, py - p.size * 0.5, tw + 16, p.size * 0.95, TH.hi, 5); }
      if (STY === 'lab' && p.kind === 'grow') text(p.text, px, py, 13, '#aab2cc', 'center', 800);
      else text(p.text, px, py, p.size * pop, p.color, 'center', 900, STY === 'lab' ? (p.kind === 'dmg' ? '#0b0d14' : null) : p.outline);
      if (STY === 'lab' && p.kind === 'dmg') {                         // número rodeado con boli rojo, que se dibuja al momento
        ctx.font = fontOf(900, p.size); const tw = ctx.measureText(p.text).width;
        ctx.strokeStyle = TH.red; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; GT.penCircle(ctx, px, py + 1, tw / 2 + 12, p.size * 0.62, p.seed, Math.min(1, p.age / 7)); ctx.stroke();
      }
      p.age++;
    }
    ctx.globalAlpha = 1; popups = popups.filter((p) => p.age < p.max);
    drawLabels();
    ctx.restore();                                                   // fin de la cámara: el borde de peligro queda fijo
    if ((!TH || STY === 'fight') && minPct < 0.25 && !sim.state.done) {                   // peligro: borde rojo que late
      const dg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75); dg.addColorStop(0, '#ef476f00'); dg.addColorStop(1, '#ef476f');
      ctx.globalAlpha = 0.16 + 0.12 * Math.sin(sim.state.step * 0.2); ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (STY === 'lab') {                                                 // borde a tinta (rojo si alguien está en las últimas) y cinta en las esquinas
      const danger = minPct < 0.25 && !sim.state.done;
      ctx.strokeStyle = danger ? TH.red : TH.ink; ctx.lineWidth = danger ? 3.4 + Math.sin(sim.state.step * 0.25) : 2.8; GT.wobbleRect(ctx, 0, 0, W, H, boil, 1.8); ctx.stroke();
      GT.tape(ctx, 10, 6, 74, 24, -0.6); GT.tape(ctx, W - 10, 6, 74, 24, 0.6); GT.tape(ctx, W - 14, H - 4, 70, 22, -0.5);
      ctx.save(); ctx.translate(W / 2, 2); ctx.rotate(-0.02); ctx.fillStyle = 'rgba(255,253,247,.96)'; ctx.fillRect(-150, -15, 300, 30); ctx.strokeStyle = TH.ink; ctx.lineWidth = 1.4; ctx.strokeRect(-150, -15, 300, 30);
      const lab = 'EXP. ' + expNo() + ' · ' + sim.fighters[0].def.weapon.toUpperCase() + ' vs ' + sim.fighters[1].def.weapon.toUpperCase();
      fitText(lab, 0, 1, 17, 11, 280, '#e9ecf5', 'center', 800); ctx.restore();
    } else if (STY === 'comic') {
      ctx.lineWidth = 7; ctx.strokeStyle = TH.ink; ctx.strokeRect(0, 0, W, H);
      if (minPct < 0.25 && !sim.state.done) { ctx.lineWidth = 4; ctx.strokeStyle = TH.red; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(sim.state.step * 0.3); ctx.strokeRect(8, 8, W - 16, H - 16); ctx.globalAlpha = 1; }
      ctx.save(); ctx.translate(16, 0); ctx.rotate(-0.03); ctx.fillStyle = TH.yellow; ctx.fillRect(0, -16, 180, 34); ctx.lineWidth = 4; ctx.strokeRect(0, -16, 180, 34);
      text('ISSUE #' + expNo(), 90, 2, 22, '#111111', 'center', 900); ctx.restore();
    } else if (STY === 'fight') {                                       // cuerdas del ring con esquinas
      const danger = minPct < 0.25 && !sim.state.done;
      for (const [o, c] of [[-4, danger ? TH.red : '#b8860b'], [4, danger ? '#ff5a5a' : TH.gold]]) { ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.strokeRect(o, o, W - 2 * o, H - 2 * o); }
      for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) { ctx.fillStyle = '#2a2620'; ctx.fillRect(cx - 11, cy - 11, 22, 22); ctx.fillStyle = TH.gold; ctx.fillRect(cx - 7, cy - 7, 14, 14); }
      ctx.fillStyle = TH.red; ctx.fillRect(18, 18, 58, 26); text('LIVE', 47, 32, 17, '#ffffff', 'center', 800);
      text('ROUND 1 · MAIN EVENT', 86, 32, 16, '#f2b705', 'left', 800);
    } else if (STY === 'toy') {
      if (minPct < 0.25 && !sim.state.done) { ctx.globalAlpha = 0.55 + 0.45 * Math.sin(sim.state.step * 0.25); ctx.strokeStyle = TH.pink; ctx.lineWidth = 6; roundRect(-3, -3, W + 6, H + 6, 36); ctx.stroke(); ctx.globalAlpha = 1; }
      roundRect(W / 2 - 110, -30, 220, 40, 20); ctx.fillStyle = TH.ink; ctx.fill(); text('Toy Battle #' + expNo(), W / 2, -10, 20, '#fffffe', 'center', 800);
    } else { ctx.lineWidth = 4; ctx.strokeStyle = minPct < 0.25 ? '#ef476f' : '#2a3045'; roundRect(0, 0, W, H, 18); ctx.stroke(); }
    ctx.restore();

    // mensaje del último evento y marca de agua, dentro de la arena (zona segura)
    ctx.save(); ctx.translate(AX, AY); ctx.scale(SC, SC);
    if (CAPS && STY === 'comic') {                                     // cuadro de narración de cómic
      ctx.font = fontOf(700, 18); const tw = Math.min(W - 70, ctx.measureText(caption.text).width);
      ctx.fillStyle = TH.yellow; ctx.strokeStyle = TH.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.rect(W / 2 - tw / 2 - 12, H - 68, tw + 24, 32); ctx.fill(); ctx.stroke();
      fitText(caption.text, W / 2, H - 51, 18, 11, W - 70, '#111111', 'center', 700);
    } else if (CAPS && STY === 'fight') {                             // rótulo inferior de televisión
      ctx.font = fontOf(800, 17); const tw = Math.min(W - 150, ctx.measureText(caption.text.toUpperCase()).width), bx = W / 2 - (tw + 74) / 2;
      ctx.fillStyle = TH.red; ctx.fillRect(bx, H - 68, 50, 30); text('PBP', bx + 25, H - 52, 15, '#ffffff', 'center', 800);
      ctx.fillStyle = TH.cream; ctx.fillRect(bx + 50, H - 68, tw + 24, 30); fitText(caption.text.toUpperCase(), bx + 62 + tw / 2, H - 52, 17, 10, W - 150, '#0b0b0c', 'center', 800);
    } else if (CAPS && STY === 'toy') fitText(caption.text, W / 2, H - 52, 17, 11, W - 70, '#ffffff', 'center', 800, true);
    else if (CAPS && STY === 'lab') fitText('> ' + caption.text.toLowerCase(), W / 2, H - 52, 18, 11, W - 50, caption.color, 'center', 800);
    else if (CAPS) text(caption.text, W / 2, H - 52, 19, caption.color, 'center', 800, '#0b0d14');
    if (STY === 'lab') text('gravle.app', W / 2, H - 22, 22, '#ffffff88', 'center', 900);
    else if (STY === 'comic') text('gravle.app', W / 2, H - 20, 20, '#11111166', 'center', 900);
    else if (STY === 'toy') text('gravle.app', W / 2, H - 24, 20, 'rgba(255,255,255,.7)', 'center', 800);
    else text('gravle.app', W / 2, H - 22, 22, '#ffffff88', 'center', 900, '#0b0d14');
    ctx.restore();
    if (HOOK && intro <= 0 && !sim.state.done && sim.state.step < 200) {     // gancho del usuario al empezar el combate
      const k = easeOutBack(sim.state.step / 10), fade = sim.state.step > 170 ? (200 - sim.state.step) / 30 : 1;
      ctx.save(); ctx.globalAlpha = Math.max(0, fade); ctx.translate(CW / 2, AY + 70); ctx.scale(k, k);
      ctx.font = '900 40px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'; const hs = Math.min(40, 40 * 460 / Math.max(1, ctx.measureText(HOOK).width));
      text(HOOK, 0, 0, hs, '#ffffff', 'center', 900, '#0b0d14'); ctx.restore();
    }
    if (HYPE && intro <= 0 && !sim.state.done && !hy.asked && isFinite(koStep) && sim.state.step > koStep * 0.38) { hy.asked = true; say('WHO ARE YOU BETTING ON?', '#ffffff', '👇', 5); }
    if (HYPE && sim.state.done && winnerAge > 75 && hy.said < 1) { hy.said = 1; const wf = sim.fighters[sim.state.winner]; say(wf.def.name.toUpperCase() + ' WINS!', wf.def.color, '🏆', 9, true); }
    if (slowPhase && !sim.state.done) {
      if (TH) { ctx.fillStyle = STY === 'lab' ? 'rgba(35,50,77,.22)' : STY === 'toy' ? 'rgba(74,44,94,.85)' : '#111111'; ctx.fillRect(0, SAFE.top - 22, CW, 16); ctx.fillRect(0, SAFE.bottom + 4, CW, 16); }
      else { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, SAFE.top, CW, 14); ctx.fillRect(0, SAFE.bottom - 14, CW, 14); }
    }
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
    if (STY === 'lab') return renderIntroLab(t, A, B, top, bot, fade, pa, pb, shake);
    if (STY === 'comic') return renderIntroComic(t, A, B, top, bot, fade, pa, pb, shake);
    if (STY === 'fight') return renderIntroFight(t, A, B, top, bot, fade, pa, pb, shake);
    if (STY === 'toy') return renderIntroToy(t, A, B, top, bot, fade, pa, pb, shake);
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
    if (TH) return renderEndThemed(age, w, l, d, ko, top, bot);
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

  /* ---------------- presentación y final: CUADERNO DE LABORATORIO ---------------- */
  function labCard(x, y, w, h, rot, label, D, alignRight) {       // ficha de espécimen con cinta, renglones y datos
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rot);
    ctx.fillStyle = 'rgba(35,50,77,.14)'; ctx.fillRect(-w / 2 + 6, -h / 2 + 7, w, h);
    ctx.fillStyle = TH.card; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.lineWidth = 1; ctx.strokeStyle = TH.blue; ctx.globalAlpha = 0.45;
    for (let ly = -h / 2 + 58; ly < h / 2 - 4; ly += 24) { ctx.beginPath(); ctx.moveTo(-w / 2, ly); ctx.lineTo(w / 2, ly); ctx.stroke(); }
    ctx.globalAlpha = 0.7; ctx.strokeStyle = TH.red; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2 + 32); ctx.lineTo(w / 2, -h / 2 + 32); ctx.stroke(); ctx.globalAlpha = 1;
    GT.tape(ctx, 0, -h / 2 - 2, 78, 22, -rot * 4);
    const L = alignRight ? w / 2 - 14 : -w / 2 + 14, al = alignRight ? 'right' : 'left';
    text(label, L, -h / 2 + 17, 12, '#aab2cc', al, 800);
    text(D.name, L, -h / 2 + 55, 42, D.color, al, 900);
    text('WEAPON: ' + D.weapon.toUpperCase(), L, -h / 2 + 91, 13, '#e9ecf5', al, 800);
    fitText(D.rule, L, -h / 2 + 116, 20, 13, w - 28, '#e9ecf5', al, 900);
    text('HP ' + D.hp + ' · DMG ' + D.dmg, L, -h / 2 + 141, 13, '#aab2cc', al, 800);
    ctx.restore();
  }
  function renderIntroLab(t, A, B, top, bot, fade, pa, pb, shake) {
    if (!pageCache) pageCache = makePage();
    ctx.save(); ctx.globalAlpha = fade; ctx.translate(shake, shake * 0.6);
    ctx.beginPath(); ctx.rect(0, top, CW, bot - top); ctx.clip();
    ctx.drawImage(pageCache, 0, 0, CW, CH);
    text('EXPERIMENT #' + expNo() + ' · ' + A.weapon.toUpperCase() + ' vs ' + B.weapon.toUpperCase(), CW / 2, top + 14, 14, '#aab2cc', 'center', 800);
    ctx.save(); ctx.translate(-(1 - pa) * CW * 1.1, 0);
    labCard(38, top + 42, 280, 158, -0.03, 'SPECIMEN A', A, false);
    const fa = portraitFit(A, 220, 2.2);
    ctx.save(); ctx.translate(CW - 140 - fa.off, 322 + Math.sin(t * 0.3) * 3); ctx.scale(fa.s, fa.s); Looks.portrait(ctx, A, t); ctx.restore();
    ctx.restore();
    ctx.save(); ctx.translate((1 - pb) * CW * 1.1, 0);
    labCard(CW - 38 - 280, bot - 36 - 158, 280, 158, 0.025, 'SPECIMEN B', B, true);
    const fb = portraitFit(B, 220, 2.2);
    ctx.save(); ctx.translate(140 + fb.off, 510 + Math.sin(t * 0.3 + 2) * 3); ctx.scale(-fb.s, fb.s); Looks.portrait(ctx, B, t); ctx.restore();
    ctx.restore();
    if (serie) { ctx.font = fontOf(800, 15); const tw = ctx.measureText('SERIES · ' + serie).width; GT.highlighter(ctx, CW / 2 - tw / 2 - 8, top + 26, tw + 16, 20, TH.hi, 3); text('SERIES · ' + serie, CW / 2, top + 36, 15, '#e9ecf5', 'center', 800); }
    if (t >= 112 && t < 146) {                                         // «vs» a boli rojo, rodeado mientras aparece
      ctx.save(); ctx.translate(CW / 2, 416); ctx.rotate(-0.08);
      text('vs', 0, 0, 92, '#ffd166', 'center', 900);
      ctx.strokeStyle = TH.red; ctx.lineWidth = 4; ctx.lineCap = 'round'; GT.penCircle(ctx, 0, 6, 92, 66, 77, Math.min(1, (t - 112) / 10)); ctx.stroke(); ctx.restore();
    }
    if (t >= 146) {                                                    // «FIGHT!» con doble subrayado
      const k = Math.min(1, (t - 146) / 5);
      ctx.save(); ctx.translate(CW / 2, 416); ctx.rotate(-0.06); ctx.scale(1.35 - 0.35 * k, 1.35 - 0.35 * k);
      ctx.font = fontOf(900, 100); const tw = ctx.measureText('FIGHT!').width; GT.highlighter(ctx, -tw / 2 - 14, -52, tw + 28, 96, TH.hi, 9);
      text('FIGHT!', 0, 0, 100, '#ffd166', 'center', 900);
      ctx.strokeStyle = TH.red; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (const yy of [54, 66]) { ctx.beginPath(); ctx.moveTo(-tw / 2, yy); ctx.quadraticCurveTo(0, yy + 6, tw / 2 + 6, yy - 3); ctx.stroke(); }
      ctx.restore();
    }
    if (!audio && t > 60) text('tap the screen for sound', CW / 2, bot - 8, 12, '#8b93ad', 'center', 800);
    ctx.restore();
  }

  /* ---------------- presentación: CÓMIC ---------------- */
  function comicPanel(path, D) {                                       // viñeta inclinada con el color del luchador y trama de puntos
    ctx.save(); path(); ctx.clip();
    ctx.fillStyle = GT.mix(D.color, '#ffffff', 0.62); ctx.fillRect(0, 0, CW, CH);
    ctx.globalAlpha = 0.55; GT.halftone(ctx, 0, SAFE.top, CW, SAFE.bottom - SAFE.top, D.color, 11, 4.6, [0.7, 0.7]); ctx.globalAlpha = 1;
    ctx.restore(); path(); ctx.lineWidth = 6; ctx.strokeStyle = TH.ink; ctx.lineJoin = 'miter'; ctx.stroke();
  }
  function comicTag(str, x, y, size, fill, align, rot) {               // rótulo con caja y borde negro
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.font = fontOf(900, size); const tw = ctx.measureText(str).width;
    const bx = align === 'right' ? -tw - 12 : align === 'center' ? -tw / 2 - 12 : -12;
    ctx.fillStyle = fill; ctx.fillRect(bx, -size * 0.7, tw + 24, size * 1.4); ctx.lineWidth = 3.5; ctx.strokeStyle = TH.ink; ctx.strokeRect(bx, -size * 0.7, tw + 24, size * 1.4);
    text(str, bx + 12 + tw / 2, 1, size, '#111111', 'center', 900); ctx.restore();
  }
  function renderIntroComic(t, A, B, top, bot, fade, pa, pb, shake) {
    if (!pageCache) pageCache = makePage();
    ctx.save(); ctx.globalAlpha = fade; ctx.translate(shake, shake * 0.6);
    ctx.beginPath(); ctx.rect(0, top, CW, bot - top); ctx.clip();
    ctx.drawImage(pageCache, 0, 0, CW, CH);
    ctx.save(); ctx.translate(-(1 - pa) * CW * 1.1, 0);
    comicPanel(() => { ctx.beginPath(); ctx.moveTo(12, top + 10); ctx.lineTo(CW - 12, top + 10); ctx.lineTo(CW - 12, 372); ctx.lineTo(12, 432); ctx.closePath(); }, A);
    text(A.name.toUpperCase(), 34, top + 52, 50, A.color, 'left', 900, '#0b0d14');
    comicTag(A.weapon.toUpperCase(), 46, top + 96, 17, TH.yellow, 'left', -0.03);
    fitText(A.rule, 34, top + 132, 18, 12, 260, '#111111', 'left', 700);
    text('HP ' + A.hp + '  ·  DMG ' + A.dmg, 34, top + 156, 15, '#8b93ad', 'left', 700);
    const fa = portraitFit(A, 220, 2.25);
    ctx.save(); ctx.translate(CW - 150 - fa.off, 292 + Math.sin(t * 0.3) * 3); ctx.scale(fa.s, fa.s); Looks.portrait(ctx, A, t); ctx.restore();
    ctx.restore();
    ctx.save(); ctx.translate((1 - pb) * CW * 1.1, 0);
    comicPanel(() => { ctx.beginPath(); ctx.moveTo(12, 456); ctx.lineTo(CW - 12, 396); ctx.lineTo(CW - 12, bot - 10); ctx.lineTo(12, bot - 10); ctx.closePath(); }, B);
    text(B.name.toUpperCase(), CW - 34, bot - 128, 50, B.color, 'right', 900, '#0b0d14');
    comicTag(B.weapon.toUpperCase(), CW - 46, bot - 86, 17, TH.yellow, 'right', 0.03);
    fitText(B.rule, CW - 34, bot - 52, 18, 12, 260, '#111111', 'right', 700);
    text('HP ' + B.hp + '  ·  DMG ' + B.dmg, CW - 34, bot - 28, 15, '#8b93ad', 'right', 700);
    const fb = portraitFit(B, 220, 2.25);
    ctx.save(); ctx.translate(150 + fb.off, 548 + Math.sin(t * 0.3 + 2) * 3); ctx.scale(-fb.s, fb.s); Looks.portrait(ctx, B, t); ctx.restore();
    ctx.restore();
    comicTag('ISSUE #' + expNo(), CW - 30, top + 34, 16, '#ffffff', 'right', 0.04);
    if (serie) comicTag('SERIES · ' + serie, CW / 2, 414, 15, '#ffffff', 'center', -0.05);
    if (t >= 112 && t < 146) {
      const k = easeOutBack((t - 112) / 8); ctx.save(); ctx.translate(CW / 2, 414); ctx.rotate(-0.08); ctx.scale(k, k);
      ctx.fillStyle = TH.red; ctx.strokeStyle = TH.ink; ctx.lineWidth = 5; GT.burst(ctx, 0, 0, 96, 62, 12, 21); ctx.fill(); ctx.stroke();
      text('VS', 0, 4, 78, '#ffde00', 'center', 900, '#0b0d14'); ctx.restore();
    }
    if (t >= 146) {
      const k = easeOutBack((t - 146) / 6), j = t < 152 ? (Math.random() - 0.5) * 6 : 0; ctx.save(); ctx.translate(CW / 2 + j, 414 + j); ctx.rotate(-0.06); ctx.scale(k, k);
      ctx.fillStyle = TH.yellow; ctx.strokeStyle = TH.ink; ctx.lineWidth = 6; GT.burst(ctx, 0, 0, 200, 118, 16, 33); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; GT.burst(ctx, 0, 0, 120, 86, 12, 34); ctx.fill();
      text('FIGHT!', 0, 4, 92, '#ff3b30', 'center', 900, '#0b0d14'); ctx.restore();
    }
    if (!audio && t > 60) text('tap the screen for sound', CW / 2, bot - 4, 12, '#8b93ad', 'center', 700);
    ctx.restore();
  }

  /* ---------------- presentación: NOCHE DE COMBATE ---------------- */
  function renderIntroFight(t, A, B, top, bot, fade, pa, pb, shake) {
    if (!pageCache) pageCache = makePage();
    ctx.save(); ctx.globalAlpha = fade; ctx.translate(shake, shake * 0.6);
    ctx.beginPath(); ctx.rect(0, top, CW, bot - top); ctx.clip();
    ctx.drawImage(pageCache, 0, 0, CW, CH);
    ctx.fillStyle = TH.red; ctx.fillRect(CW / 2 - 118, top + 8, 52, 24); text('LIVE', CW / 2 - 92, top + 20, 15, '#ffffff', 'center', 800);
    text('GRAVLE FIGHT NIGHT', CW / 2 + 26, top + 20, 18, '#ffd166', 'center', 800);
    text('TALE OF THE TAPE', CW / 2, top + 50, 15, '#aab2cc', 'center', 800);
    const side = (D, k, right) => {                                     // mitad de cada luchador: franja de color, nombre y ficha
      const x0 = right ? CW / 2 + 6 : 0, w = CW / 2 - 6, y0 = top + 70;
      ctx.save(); ctx.translate((right ? 1 : -1) * (1 - k) * CW * 0.7, 0);
      const g = ctx.createLinearGradient(0, y0, 0, bot); g.addColorStop(0, D.color + '55'); g.addColorStop(1, D.color + '00'); ctx.fillStyle = g; ctx.fillRect(x0, y0, w, bot - y0);
      ctx.fillStyle = D.color; ctx.fillRect(right ? CW - 8 : 0, y0, 8, bot - y0);
      const fx = portraitFit(D, 200, 2.1), cx = right ? CW * 0.75 : CW * 0.25;
      ctx.save(); ctx.translate(cx + (right ? fx.off : -fx.off), y0 + 120 + Math.sin(t * 0.3 + (right ? 2 : 0)) * 3); ctx.scale(right ? -fx.s : fx.s, fx.s); Looks.portrait(ctx, D, t); ctx.restore();
      fitText(D.name.toUpperCase(), cx, y0 + 240, 50, 26, w - 30, '#ffffff', 'center', 900, true);
      const rows = [['WEAPON', D.weapon.toUpperCase()], ['HEALTH', D.hp + ' HP'], ['DAMAGE', D.dmg + ' / HIT']];
      rows.forEach((r, i) => { const yy = y0 + 290 + i * 34; ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(x0 + 18, yy - 14, w - 36, 28);
        text(r[0], x0 + 28, yy, 14, '#aab2cc', 'left', 800); text(r[1], x0 + w - 28, yy, 18, '#ffffff', 'right', 800); });
      fitText(D.rule.toUpperCase(), cx, y0 + 408, 15, 10, w - 30, '#ffd166', 'center', 800);
      ctx.restore();
    };
    side(A, easeOutCubic(t / 12), false); side(B, easeOutCubic((t - 50) / 12), true);
    if (serie) text('SERIES · ' + serie, CW / 2, bot - 22, 16, '#ffd166', 'center', 800);
    const banner = (str, size, k) => { ctx.save(); ctx.translate(CW / 2, 330); ctx.scale(k, k); ctx.transform(1, 0, -0.16, 1, 0, 0); ctx.font = fontOf(900, size); const tw = ctx.measureText(str).width;
      ctx.fillStyle = TH.gold; ctx.fillRect(-tw / 2 - 22, -size * 0.66, tw + 44, size * 1.32); ctx.fillStyle = TH.ink; ctx.fillRect(-tw / 2 - 22, size * 0.58, tw + 44, 6); ctx.restore();
      ctx.save(); ctx.translate(CW / 2, 330); ctx.scale(k, k); text(str, 0, 2, size, '#0b0b0c', 'center', 900); ctx.restore(); };
    if (t >= 112 && t < 146) banner('VS', 70, easeOutBack((t - 112) / 8));
    if (t >= 146) banner('FIGHT!', 84, easeOutBack((t - 146) / 6));
    if (!audio && t > 60) text('tap the screen for sound', CW / 2, bot - 6, 12, '#8b93ad', 'center', 800);
    ctx.restore();
  }

  /* ---------------- presentación: CAJA DE JUGUETES ---------------- */
  function toyBox(x, y, w, h, D, k, label, right) {                    // caja sorpresa con ventana y el juguete dentro
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(right ? 0.035 : -0.035);
    roundRect(-w / 2, -h / 2 + 8, w, h, 26); ctx.fillStyle = TH.ink; ctx.fill();
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, GT.mix(D.color, '#ffffff', 0.25)); g.addColorStop(1, GT.mix(D.color, '#4a2c5e', 0.25));
    roundRect(-w / 2, -h / 2, w, h, 26); ctx.fillStyle = g; ctx.fill();
    roundRect(-w / 2 + 16, -h / 2 + 16, w - 32, h - 96, 60); ctx.fillStyle = 'rgba(255,255,255,.32)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.stroke();
    const fx = portraitFit(D, w - 60, 1.9);
    ctx.save(); ctx.translate((right ? fx.off : -fx.off), -h / 2 + 16 + (h - 96) / 2 + Math.sin(k * 6) * 2); ctx.scale(right ? -fx.s : fx.s, fx.s); Looks.portrait(ctx, D, k * 60); ctx.restore();
    roundRect(-w / 2 + 16, h / 2 - 72, w - 32, 56, 18); ctx.fillStyle = '#ffffff'; ctx.fill();
    fitText(D.name, 0, h / 2 - 52, 30, 16, w - 60, D.color, 'center', 800);
    fitText(label + ' · ' + D.weapon, 0, h / 2 - 28, 14, 10, w - 60, '#aab2cc', 'center', 700);
    ctx.restore();
  }
  function renderIntroToy(t, A, B, top, bot, fade, pa, pb, shake) {
    if (!pageCache) pageCache = makePage();
    ctx.save(); ctx.globalAlpha = fade; ctx.translate(shake, shake * 0.6);
    ctx.beginPath(); ctx.rect(0, top, CW, bot - top); ctx.clip();
    ctx.drawImage(pageCache, 0, 0, CW, CH);
    roundRect(CW / 2 - 120, top + 6, 240, 38, 19); ctx.fillStyle = TH.ink; ctx.fill(); text('Toy Battle #' + expNo(), CW / 2, top + 25, 20, '#fffffe', 'center', 800);
    const base = ORDER.filter((id) => !CHARACTERS[id].custom), tag = (D) => D.custom || base.indexOf(D.id) < 0 ? 'Custom' : 'Series 1 · ' + (base.indexOf(D.id) + 1) + '/' + base.length;   // los creados por el usuario no son de la colección
    ctx.save(); ctx.translate(-(1 - pa) * CW * 1.1, 0); toyBox(34, top + 60, 250, 300, A, t / 60, tag(A), false); ctx.restore();
    ctx.save(); ctx.translate((1 - pb) * CW * 1.1, 0); toyBox(CW - 34 - 250, bot - 300 - 16, 250, 300, B, t / 60, tag(B), true); ctx.restore();
    if (serie) { roundRect(CW / 2 - 150, 396, 300, 28, 14); ctx.fillStyle = '#ffffff'; ctx.fill(); text('Series · ' + serie, CW / 2, 410, 15, '#e9ecf5', 'center', 700); }
    const pillBig = (str, size, k, fill) => { ctx.save(); ctx.translate(CW / 2, 410); ctx.rotate(-0.07); ctx.scale(k, k); ctx.font = fontOf(800, size); const tw = ctx.measureText(str).width;
      roundRect(-tw / 2 - 28, -size * 0.7 + 9, tw + 56, size * 1.4, size * 0.7); ctx.fillStyle = TH.ink; ctx.fill(); roundRect(-tw / 2 - 28, -size * 0.7, tw + 56, size * 1.4, size * 0.7); ctx.fillStyle = fill; ctx.fill();
      text(str, 0, 2, size, fill === '#ffffff' ? '#ffd166' : '#ffffff', 'center', 800, fill === '#ffffff' ? null : '#0b0d14'); ctx.restore(); };
    if (t >= 112 && t < 146) pillBig('VS', 64, easeOutBack((t - 112) / 8), '#ffffff');
    if (t >= 146) pillBig('FIGHT!', 76, easeOutBack((t - 146) / 6), TH.pink);
    if (!audio && t > 60) text('tap the screen for sound', CW / 2, bot - 6, 12, '#8b93ad', 'center', 700);
    ctx.restore();
  }

  /* ---------------- K.O. y pantalla del ganador (cuaderno, cómic, noche de combate y juguetes) ---------------- */
  function renderEndThemed(age, w, l, d, ko, top, bot) {
    const lab = STY === 'lab', comic = STY === 'comic', fight = STY === 'fight', toy = STY === 'toy';
    if (age < WIN_OVERLAY) {
      const fade = age > 52 ? 1 - (age - 52) / 18 : 1, cx = CW / 2, cy = AY + (H * SC) / 2;
      ctx.save(); ctx.globalAlpha = Math.max(0, fade); ctx.translate(cx, cy);
      if (lab) {                                                       // sello de goma: cae fuerte y se queda
        const k = Math.min(1, age / 5), sc = 1.9 - 0.9 * k; ctx.scale(sc, sc); ctx.globalAlpha *= Math.min(1, 0.3 + k);
        GT.stamp(ctx, ko ? 'K.O.' : 'TIME', 0, 0, 96, TH.red, -0.16, TH.card, seed % 97);
      } else if (comic) {
        const k = easeOutBack(age / 8); ctx.scale(k, k); ctx.rotate(-0.08);
        ctx.fillStyle = TH.yellow; ctx.strokeStyle = TH.ink; ctx.lineWidth = 7; GT.burst(ctx, 0, 0, 220, 130, 18, 51); ctx.fill(); ctx.stroke();
        ctx.fillStyle = TH.red; GT.burst(ctx, 0, 0, 140, 104, 14, 52); ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
        text(ko ? 'K.O.!!' : 'TIME!', 0, 6, ko ? 104 : 84, '#ffffff', 'center', 900, '#0b0d14');
      } else if (fight) {                                              // rótulo dorado que entra de lado
        const k = easeOutCubic(age / 7), str = ko ? 'KNOCKOUT!' : 'DECISION!';
        ctx.translate((1 - k) * -CW, 0); ctx.font = fontOf(900, 76); const tw = ctx.measureText(str).width;
        ctx.save(); ctx.transform(1, 0, -0.18, 1, 0, 0); ctx.fillStyle = TH.ink; ctx.fillRect(-tw / 2 - 30, -56, tw + 60, 118); ctx.fillStyle = TH.gold; ctx.fillRect(-tw / 2 - 24, -50, tw + 48, 106); ctx.restore();
        text(str, 0, 4, 76, '#0b0b0c', 'center', 900);
      } else {                                                         // «POP! K.O.» en pastilla que bota
        const k = easeOutBack(age / 9); ctx.scale(k, k); ctx.rotate(-0.08); const str = ko ? 'POP! K.O.' : 'TIME!';
        ctx.font = fontOf(800, 70); const tw = ctx.measureText(str).width;
        roundRect(-tw / 2 - 30, -50 + 10, tw + 60, 100, 50); ctx.fillStyle = TH.ink; ctx.fill(); roundRect(-tw / 2 - 30, -50, tw + 60, 100, 50); ctx.fillStyle = '#ffffff'; ctx.fill();
        text(str, 0, 3, 70, '#ffd166', 'center', 800);
      }
      ctx.restore();
    }
    const a = clamp01((age - 50) / 16);
    if (a <= 0) return;
    if (!pageCache) pageCache = makePage();
    ctx.save(); ctx.beginPath(); ctx.rect(0, top, CW, bot - top); ctx.clip();
    ctx.globalAlpha = a; ctx.drawImage(pageCache, 0, 0, CW, CH); ctx.globalAlpha = 1;
    const k = easeOutBack((age - 54) / 14), kk = Math.max(0.001, k);
    if (comic || fight) {                                              // rayos detrás del ganador (sol de cómic / focos)
      ctx.save(); ctx.translate(CW / 2, 300); ctx.rotate(age * 0.006); ctx.fillStyle = comic ? TH.yellow : 'rgba(242,183,5,.13)'; ctx.globalAlpha = (comic ? 0.85 : 1) * a;
      for (let i = 0; i < 14; i++) { ctx.rotate((Math.PI * 2) / 14); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(760, -60); ctx.lineTo(760, 60); ctx.closePath(); ctx.fill(); }
      ctx.restore(); ctx.globalAlpha = 1;
    } else if (lab) text('EXPERIMENT #' + expNo() + ' · RESULT', CW / 2, top + 14, 14, '#aab2cc', 'center', 800);
    else { ctx.save(); ctx.globalAlpha = 0.5 * a; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(CW / 2, 318, 170, 0, 6.283); ctx.fill(); ctx.restore(); }
    // «WINNER»
    ctx.save(); ctx.translate(CW / 2, top + (lab ? 46 : 32)); ctx.scale(kk, kk);
    if (lab) GT.stamp(ctx, 'WINNER', 0, 0, 26, TH.red, -0.05, TH.paper, 5);
    else if (comic) comicTag('WINNER!', 0, 0, 34, TH.red, 'center', -0.04);
    else if (fight) { ctx.save(); ctx.transform(1, 0, -0.16, 1, 0, 0); ctx.fillStyle = TH.gold; ctx.fillRect(-110, -22, 220, 46); ctx.restore(); text('WINNER', 0, 2, 34, '#0b0b0c', 'center', 900); }
    else { roundRect(-100, -24 + 6, 200, 48, 24); ctx.fillStyle = TH.ink; ctx.fill(); roundRect(-100, -24, 200, 48, 24); ctx.fillStyle = TH.pink; ctx.fill(); text('Winner!', 0, 1, 30, '#fffffe', 'center', 800); }
    ctx.restore();
    // retrato con corona
    const fw = portraitFit(d, 380, 2.1), bounce = -Math.abs(Math.sin(age * 0.11)) * 12;
    if (lab) { ctx.save(); ctx.globalAlpha = 0.5 * a; ctx.strokeStyle = TH.red; ctx.lineWidth = 3; GT.penCircle(ctx, CW / 2, 318, 150, 104, 13, Math.min(1, (age - 56) / 14)); ctx.stroke(); ctx.restore(); }
    ctx.save(); ctx.translate(CW / 2 - fw.off, 322 + bounce); ctx.scale(fw.s * kk, fw.s * kk); Looks.portrait(ctx, d, age, true); ctx.restore();
    // nombre
    ctx.save(); ctx.translate(CW / 2, 446); ctx.scale(kk, kk);
    const how = ko ? 'by knockout' : 'on points (time ran out)';
    if (lab) {
      text(d.name, 0, -4, 58, d.color, 'center', 900);
      ctx.font = fontOf(900, 58); const tw = ctx.measureText(d.name).width; ctx.strokeStyle = TH.red; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-tw / 2, 30); ctx.quadraticCurveTo(0, 36, tw / 2 + 8, 26); ctx.stroke();
      text(how, 0, 50, 17, '#aab2cc', 'center', 800);
    } else if (comic) {
      text(d.name.toUpperCase(), 0, 0, 62, d.color, 'center', 900, '#0b0d14');
      comicTag(ko ? 'BY KNOCKOUT!' : 'ON POINTS!', 0, 46, 17, '#ffffff', 'center', 0.03);
    } else if (fight) {
      text(d.name.toUpperCase(), 0, 0, 60, '#ffffff', 'center', 900, '#0b0d14');
      text((ko ? 'WINS BY KNOCKOUT' : 'WINS BY DECISION') + '  ·  NEW RECORD', 0, 44, 17, '#ffd166', 'center', 800);
    } else {
      text(d.name, 0, 0, 58, d.color, 'center', 800, '#0b0d14');
      text(how, 0, 44, 17, '#aab2cc', 'center', 700);
    }
    ctx.restore();
    // tres cifras
    const chips = [['HITS', w.hits], ['DAMAGE', w.totalDamage], ['HP LEFT', Math.ceil(w.hp)]];
    chips.forEach((c, i) => {
      const t0 = 62 + i * 8, ck = Math.max(0.001, easeOutBack((age - t0) / 10)), cx = CW / 2 + (i - 1) * 150, cy = 556;
      if (age < t0) return;
      const val = String(Math.round(c[1] * easeOutCubic((age - t0) / 26)));
      ctx.save(); ctx.translate(cx, cy); ctx.scale(ck, ck);
      if (lab) {
        ctx.rotate((i - 1) * 0.03); ctx.fillStyle = TH.card; ctx.fillRect(-64, -38, 128, 76); ctx.strokeStyle = TH.ink; ctx.lineWidth = 2; GT.wobbleRect(ctx, -64, -38, 128, 76, i * 9 + boil, 1.2); ctx.stroke();
        text(c[0], 0, -22, 12, '#aab2cc', 'center', 800); text(val, 0, 10, 40, '#e9ecf5', 'center', 900);
      } else if (comic) {
        ctx.fillStyle = TH.ink; ctx.fillRect(-62, -34, 132, 76); ctx.fillStyle = '#ffffff'; ctx.fillRect(-66, -38, 132, 76); ctx.lineWidth = 4; ctx.strokeStyle = TH.ink; ctx.strokeRect(-66, -38, 132, 76);
        text(c[0], 0, -22, 13, '#8b93ad', 'center', 700); text(val, 0, 8, 38, d.color, 'center', 900, '#0b0d14');
      } else if (fight) {
        ctx.fillStyle = 'rgba(11,11,12,.9)'; ctx.fillRect(-66, -38, 132, 76); ctx.fillStyle = TH.gold; ctx.fillRect(-66, 34, 132, 4);
        text(c[0], 0, -22, 14, '#aab2cc', 'center', 800); text(val, 0, 8, 38, '#ffffff', 'center', 900);
      } else {
        roundRect(-64, -38 + 5, 128, 76, 22); ctx.fillStyle = TH.shadow; ctx.fill(); roundRect(-64, -38, 128, 76, 22); ctx.fillStyle = '#ffffff'; ctx.fill();
        text(c[0], 0, -21, 12, '#aab2cc', 'center', 700); text(val, 0, 9, 36, d.color, 'center', 800);
      }
      ctx.restore();
    });
    ctx.save(); ctx.globalAlpha = clamp01((age - 90) / 12);
    text(l.def.name + ' · ' + l.hits + ' hits · ' + l.totalDamage + ' damage', CW / 2, 616, 15, '#8b93ad', 'center', 700);
    const cta = CTA || 'Who should fight next? Comment below!', pulse = 1 + Math.sin(age * 0.15) * 0.03, plain = lab || toy;
    if (serie && !HANDLE) text('SERIES · ' + serie, CW / 2, 652, 22, '#ffd166', 'center', 900, plain ? null : '#0b0d14');
    if (HANDLE) text(HANDLE, CW / 2, 652, 26, '#ffd166', 'center', 900, plain ? null : '#0b0d14');
    ctx.save(); ctx.translate(CW / 2, 694); ctx.scale(pulse, pulse);
    if (lab) { ctx.font = fontOf(900, 24); const tw = ctx.measureText(cta).width, sz = Math.min(24, 24 * 470 / tw); ctx.font = fontOf(900, sz); const tw2 = ctx.measureText(cta).width;
      GT.highlighter(ctx, -tw2 / 2 - 10, -sz * 0.55, tw2 + 20, sz * 1.05, TH.hi, 17); text(cta, 0, 0, sz, '#e9ecf5', 'center', 900); }
    else if (comic) {                                                  // bocadillo
      ctx.font = fontOf(800, 20); const tw = Math.min(460, ctx.measureText(cta).width);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = TH.ink; ctx.lineWidth = 3.5; roundRect(-tw / 2 - 18, -22, tw + 36, 44, 22); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-30, 20); ctx.lineTo(-44, 38); ctx.lineTo(-10, 21); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-32, 17, 20, 6);
      fitText(cta, 0, 1, 20, 12, 460, '#111111', 'center', 800);
    } else if (fight) {                                                // rótulo inferior: encuesta
      ctx.font = fontOf(800, 20); const tw = Math.min(400, ctx.measureText(cta.toUpperCase()).width);
      ctx.fillStyle = TH.red; ctx.fillRect(-tw / 2 - 52, -18, 62, 36); text('POLL', -tw / 2 - 21, 0, 17, '#ffffff', 'center', 800);
      ctx.fillStyle = TH.cream; ctx.fillRect(-tw / 2 + 10, -18, tw + 30, 36); fitText(cta.toUpperCase(), 25, 0, 20, 12, 400, '#0b0b0c', 'center', 800);
    } else {
      ctx.font = fontOf(800, 20); const tw = Math.min(440, ctx.measureText(cta).width);
      roundRect(-tw / 2 - 22, -22 + 6, tw + 44, 44, 22); ctx.fillStyle = TH.ink; ctx.fill(); roundRect(-tw / 2 - 22, -22, tw + 44, 44, 22); ctx.fillStyle = '#ffffff'; ctx.fill();
      fitText(cta, 0, 1, 20, 12, 440, '#e9ecf5', 'center', 800);
    }
    ctx.restore();
    text(HANDLE ? 'made with gravle.app' : 'gravle.app', CW / 2, bot - 14, HANDLE ? 14 : 20, '#ffffff77', 'center', HANDLE ? 800 : 900);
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
      } else if (!sim.state.done && fxSlow > 0) {                     // poder o esquive: medio segundo a cámara lenta
        fxSlow--; slowAcc += 0.4; while (slowAcc >= 1 && !sim.state.done) { sim.step(); slowAcc -= 1; } consumeEvents(); updateFx(0.4);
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
