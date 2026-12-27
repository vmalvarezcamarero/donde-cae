// «Share your fail»: monta un vídeo vertical con una tirada del jugador (su apuesta, la
// caída a cámara lenta y el resultado) y lo graba en el propio navegador. No se sube nada.
(() => {
  const CW = 720, CH = 1280, SX = 94, SY = 206, SW = 532, SH = 798;      // la escena (2:3) dentro del vídeo
  const ASK = { drop: 'Where does it land?', swing: 'Where does it land?', race: 'Which one wins?', pool: 'Where does it stop?', tower: 'What falls first?',
    balance: 'Where does it balance?', loop: 'Will it make the loop?', laser: 'Where does the laser end?', bridge: 'Long enough?', float: 'Float or sink?', gears: 'Which way does it turn?',
    magnet: 'Which magnet wins?', pulley: 'Which side drops?', spring: 'Can you hit the target?', clock: 'How long does it take?', bounce: 'How high does it bounce?', cut: 'Where do you cut it?' };
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue('--' + n).trim();
  const FD = '"Bricolage Grotesque", system-ui, sans-serif', FM = '"IBM Plex Mono", ui-monospace, monospace';
  const out = (k) => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
  const pop = (k) => { k = Math.max(0, Math.min(1, k)); return 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); };

  function mime() {
    const l = ['video/mp4;codecs=avc1.4D0028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    return l.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  }
  const supported = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && mime());

  // Texto que se encoge hasta caber.
  function fitText(g, txt, x, y, max, size, font = FD, w = 800) {
    do { g.font = w + ' ' + size + 'px ' + font; if (g.measureText(txt).width <= max) break; size -= 2; } while (size > 14);
    g.fillText(txt, x, y); return size;
  }
  const verdict = (p) => p >= 95 ? 'NAILED IT!' : p >= 80 ? 'SO GOOD!' : p >= 40 ? 'ALMOST…' : p >= 15 ? 'NOT EVEN CLOSE' : 'TOTAL FAIL';

  // Un vídeo es una sucesión de fotogramas: frame(dt) avanza y pinta; done dice si ha acabado.
  function build(cv, meta, shot, { n } = {}) {
    cv.width = CW; cv.height = CH;
    const g = cv.getContext('2d'), th = window.PhysleGame.theater(meta, shot, 2);
    const C = Object.fromEntries(['paper', 'plate', 'grid', 'grid-major', 'ink', 'ink-2', 'coral', 'good', 'warn', 'bad', 'mostaza'].map(k => [k, css(k)]));
    let t = 0, tEnd = -1, shake = 0, played = false; const AIM = 1.7, HOLD = 2.8;
    const bandCol = shot.pts >= 80 ? C.good : shot.pts >= 40 ? C.warn : C.bad;
    function frame(dt) {
      t += dt; shake = Math.max(0, shake - dt * 3);
      if (th.phase === 'aim' && t >= AIM) th.release();
      const ev = th.tick(dt); if (ev === 'hit') shake = 1;
      if (ev === 'end') { tEnd = t; }
      if (tEnd >= 0 && !played && t - tEnd > 0.25) { played = true; const s = window.Juice?.sfx; shot.pts >= 80 ? s?.good(3, shot.pts === 100) : shot.pts >= 40 ? s?.ok() : s?.bad(); }
      th.draw();
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = C.paper; g.fillRect(0, 0, CW, CH);
      g.lineWidth = 1; for (let x = 0; x <= CW; x += 24) { g.strokeStyle = x % 120 ? C.grid : C['grid-major']; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, CH); g.stroke(); }
      for (let y = 0; y <= CH; y += 24) { g.strokeStyle = y % 120 ? C.grid : C['grid-major']; g.beginPath(); g.moveTo(0, y); g.lineTo(CW, y); g.stroke(); }
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.fillStyle = C['ink-2']; g.font = '600 22px ' + FM; g.fillText(n ? 'GRAVLE #' + n : 'GRAVLE', CW / 2, 104);
      g.fillStyle = C.ink; fitText(g, ASK[th.type] || 'Can you predict it?', CW / 2, 168, 620, 58);
      const dx = shake ? Math.sin(t * 90) * 9 * shake : 0, dy = shake ? Math.cos(t * 77) * 7 * shake : 0;
      g.fillStyle = C.ink; g.fillRect(SX + 10, SY + 10, SW, SH);
      g.drawImage(th.canvas, SX + dx, SY + dy, SW, SH); g.strokeStyle = C.ink; g.lineWidth = 4; g.strokeRect(SX + dx, SY + dy, SW, SH);
      const cy = 1062;
      if (tEnd < 0) {
        const lbl = th.phase === 'aim' ? 'My guess is locked in…' : th.slow ? 'Please… please…' : 'Here we go';
        g.fillStyle = C.ink; fitText(g, lbl, CW / 2, cy, 560, 38);
      } else {
        const a = t - tEnd, tx = th.text();
        const k = pop((a - 0.2) / 0.35);
        if (a > 0.2) {                                                     // sello con el veredicto
          g.save(); g.translate(CW / 2, SY + 74); g.rotate(-0.09); g.scale(k, k);
          g.font = '800 74px ' + FD; const v = verdict(shot.pts), w = Math.min(600, g.measureText(v).width + 56), fs = Math.min(74, 74 * 544 / Math.max(1, g.measureText(v).width));
          g.fillStyle = C.ink; g.fillRect(-w / 2 + 8, -58 + 8, w, 112); g.fillStyle = bandCol; g.fillRect(-w / 2, -58, w, 112); g.lineWidth = 4; g.strokeStyle = C.ink; g.strokeRect(-w / 2, -58, w, 112);
          g.fillStyle = '#fff'; g.font = '800 ' + fs + 'px ' + FD; g.fillText(v, 0, 24); g.restore();
        }
        g.fillStyle = C.ink; g.font = '800 46px ' + FD; g.fillText(Math.round(shot.pts * out(a / 0.7)) + ' / 100', CW / 2, cy - 4);
        if (tx?.l1) { g.fillStyle = C['ink-2']; fitText(g, tx.l1, CW / 2, cy + 32, 580, 24, FM, 600); }
      }
      // pie con la invitación
      const inv = tEnd >= 0 && t - tEnd > 0.9;
      g.fillStyle = C.coral; g.fillRect(SX, 1120, SW, 74); g.lineWidth = 3; g.strokeStyle = C.ink; g.strokeRect(SX, 1120, SW, 74);
      g.fillStyle = '#fff'; fitText(g, inv ? 'Can you beat me?  gravle.app' : 'gravle.app', CW / 2, 1169, SW - 40, 36);
      return tEnd >= 0 && t - tEnd >= HOLD;
    }
    return { frame, close: () => th.close() };
  }

  // Graba en tiempo real y devuelve { blob, ext }. onProgress no hace falta: se ve en el propio lienzo.
  function record(cv, meta, shot, opts = {}) {
    let stopped = false;
    const p = (async () => {
      try { await Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 1200))]); } catch (e) {}
      const mv = build(cv, meta, shot, opts), aud = window.Juice?.sound ? window.Juice.tap() : null;
      const tracks = [...cv.captureStream(30).getVideoTracks(), ...(aud?.tracks || [])], type = mime(), chunks = [];
      const rec = new MediaRecorder(new MediaStream(tracks), { mimeType: type, videoBitsPerSecond: 5e6 });
      rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      const ended = new Promise((res, rej) => { rec.onstop = res; rec.onerror = () => rej(new Error('recorder')); });
      mv.frame(0); rec.start(500);
      let last = performance.now();
      await new Promise((res) => {
        const loop = (now) => { const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; let fin = false; try { fin = mv.frame(dt); } catch (e) { console.error(e); fin = true; } if (fin || stopped) res(); else requestAnimationFrame(loop); };
        requestAnimationFrame(loop);
      });
      rec.stop(); await ended; aud?.stop(); mv.close(); tracks.forEach(x => x.stop());
      if (stopped) return null;
      const t = (rec.mimeType || type).split(';')[0];
      return { blob: new Blob(chunks, { type: t }), ext: /mp4/.test(t) ? 'mp4' : 'webm' };
    })();
    return { done: p, stop() { stopped = true; } };
  }
  window.GravleClip = { supported, build, record, ASK, W: CW, H: CH };
})();
