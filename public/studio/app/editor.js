// Gravle Studio · editor de luchadores.
// Nombre, color (rueda cromática), cara (predefinida, dibujada o foto ajustada a la bola), complemento, arma, poder
// y estadísticas (equilibrio automático contra la plantilla o a mano, con prueba de % de victorias).
(function () {
  'use strict';
  const App = window.GravleApp, C = window.GravleCustom, Looks = window.DuelLooks, Sim = window.DuelSim;
  const $ = (id) => document.getElementById(id);
  const R = 28;

  const FACE_NAMES = { classic: 'Classic', angry: 'Angry', happy: 'Happy', sleepy: 'Sleepy', cyclops: 'Cyclops', shades: 'Shades', cute: 'Cute', robot: 'Robot' };
  const LOOK_NAMES = { none: 'None', sword: 'Knight', dagger: 'Hood', axe: 'Viking', spear: 'Crest', hammer: 'Bandana', rapier: 'Masked hat', scythe: 'Reaper', flail: 'Flames' };
  const SWATCHES = ['#ff4d4d', '#ff9f1c', '#ffd166', '#c6f432', '#06d6a0', '#4cc9f0', '#4361ee', '#b388ff', '#f72585', '#e2e8f0', '#8d6e63', '#3a3f55'];

  let ed = null, editingId = null, raf = 0, dirtyBalance = true, busy = false;

  /* ---------------- color ---------------- */
  function hsv2hex(h, s, v) {
    const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }
  function hex2hsv(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return null;
    const n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0; if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: mx ? d / mx : 0, v: mx };
  }
  let wheelBase = null;
  function drawWheel() {
    const cv = $('wheel'), ctx = cv.getContext('2d'), W = cv.width, r0 = W / 2;
    if (!wheelBase) {
      wheelBase = ctx.createImageData(W, W);
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        const dx = x - r0, dy = y - r0, r = Math.hypot(dx, dy), i = (y * W + x) * 4;
        if (r > r0) continue;
        const hex = hsv2hex((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, r / r0, 1), n = parseInt(hex.slice(1), 16);
        wheelBase.data[i] = n >> 16 & 255; wheelBase.data[i + 1] = n >> 8 & 255; wheelBase.data[i + 2] = n & 255; wheelBase.data[i + 3] = r > r0 - 1 ? 120 : 255;
      }
    }
    ctx.putImageData(wheelBase, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,' + (1 - ed.v) + ')'; ctx.beginPath(); ctx.arc(r0, r0, r0, 0, 6.283); ctx.fill();
    const a = ed.h * Math.PI / 180, mx = r0 + Math.cos(a) * ed.s * (r0 - 6), my = r0 + Math.sin(a) * ed.s * (r0 - 6);
    ctx.lineWidth = 5; ctx.strokeStyle = '#0b0d14'; ctx.beginPath(); ctx.arc(mx, my, 14, 0, 6.283); ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(mx, my, 14, 0, 6.283); ctx.stroke();
    $('wheel').setAttribute('aria-valuetext', ed.color.toUpperCase());
  }
  function setColor(hex, from) {
    const v = hex2hsv(hex); if (!v) return;
    if (from !== 'wheel') { ed.h = v.h; ed.s = v.s; }
    if (from !== 'value') ed.v = from === 'wheel' ? ed.v : v.v;
    ed.color = from === 'wheel' || from === 'value' ? hsv2hex(ed.h, ed.s, ed.v) : hex.toLowerCase();
    if (from !== 'hex') $('edHex').value = ed.color.toUpperCase();
    $('edValue').value = Math.round(ed.v * 100);
    drawWheel(); paintSwatches(); changed(false);
  }
  function wheelPick(e) {
    const cv = $('wheel'), r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
    ed.h = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; ed.s = Math.min(1, Math.hypot(x, y));
    if (ed.v < 0.25) ed.v = 0.25;
    setColor(hsv2hex(ed.h, ed.s, ed.v), 'wheel');
  }
  $('wheel').addEventListener('pointerdown', (e) => { $('wheel').setPointerCapture(e.pointerId); wheelPick(e); });
  $('wheel').addEventListener('pointermove', (e) => { if (e.buttons) wheelPick(e); });
  $('wheel').addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key]; if (!k) return;
    e.preventDefault(); ed.h = (ed.h + k[0] + 360) % 360; ed.s = Math.max(0, Math.min(1, ed.s + k[1])); setColor(hsv2hex(ed.h, ed.s, ed.v), 'wheel');
  });
  $('edValue').oninput = () => { ed.v = $('edValue').value / 100; setColor(hsv2hex(ed.h, ed.s, ed.v), 'value'); };
  $('edHex').oninput = () => { let v = $('edHex').value.trim(); if (v[0] !== '#') v = '#' + v; if (/^#[0-9a-f]{6}$/i.test(v)) setColor(v, 'hex'); };
  function paintSwatches() {
    const box = $('swatches');
    if (!box.children.length) SWATCHES.forEach((c) => {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.dataset.c = c; b.setAttribute('aria-label', 'Color ' + c);
      b.onclick = () => setColor(c, 'swatch'); box.appendChild(b);
    });
    for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.c === ed.color ? 'true' : 'false');
  }

  /* ---------------- definición en vivo y vista previa ---------------- */
  function stored() {                                             // lo que se guarda (y desde lo que se dibuja)
    return {
      id: editingId || 'preview', name: ($('edName').value.trim() || 'Rookie').slice(0, 16), color: ed.color,
      face: ed.face, faceMode: ed.faceMode, drawing: ed.faceMode === 'draw' ? ed.drawing : null, photo: ed.faceMode === 'photo' ? ed.photo : null,
      look: ed.look, weapon: ed.weapon, power: ed.power, hp: ed.hp, dmg: ed.dmg, speed: ed.speed, spin: ed.spin, powers: C.ladder(ed.powers),
      statsMode: ed.statsMode, winrate: ed.winrate,
    };
  }
  const liveDef = () => C.toDef(stored());
  function previewLoop(t) {
    raf = requestAnimationFrame(previewLoop);
    const cv = $('edCanvas'), ctx = cv.getContext('2d'), d = liveDef(), sec = t / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    const s = 3.2, cx = cv.width / 2, cy = cv.height * 0.44 + Math.sin(sec * 2.2) * 6;
    const wa = sec * (d.spin * 60) * 0.55, a = Math.sin(sec * 1.3) * 0.9;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
    ctx.save(); ctx.rotate(wa); Looks.weapon(ctx, d, d.color, 10); ctx.restore();
    ctx.rotate(Math.sin(sec * 1.7) * 0.08);
    Looks.drawFighterBody(ctx, d, { a, eyes: Looks.eyesFor(a), t: sec * 60, col: d.color }, false, false);
    ctx.restore();
  }
  function changed(physicsChanged) {
    const d = liveDef();
    $('edTagName').textContent = d.name; $('edTagRule').textContent = d.weapon + ' · ' + d.rule;
    document.querySelector('.ed-preview').style.setProperty('--glow', d.color + '66');
    document.querySelector('.ed-tag').style.setProperty('--c', d.color);
    $('drawCanvas').style.setProperty('--ball', d.color);
    if (physicsChanged) { dirtyBalance = true; if (ed.statsMode === 'auto') setMeter(null); }
    paintThumbs();
  }

  /* ---------------- miniaturas: caras, complementos, armas ---------------- */
  function thumb(canvas, def, withWeapon) {
    const ctx = canvas.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (withWeapon === 'only') {
      const s = Math.min(canvas.width / (def.bladeLen + 20), 2.2); ctx.translate(canvas.width / 2 - (R + def.bladeLen / 2 - 6) * s, canvas.height / 2); ctx.scale(s, s);
      Looks.weapon(ctx, def, def.color, 6); return;
    }
    const s = canvas.height / 76; ctx.translate(canvas.width / 2, canvas.height * 0.62); ctx.scale(s, s);
    Looks.drawFighterBody(ctx, def, { a: 0.3, eyes: Looks.eyesFor(0.3), t: 0, col: def.color }, false, false);
  }
  function optionGrid(box, items, current, onPick, draw) {
    if (box.children.length !== items.length) {
      box.innerHTML = '';
      items.forEach(([key, label]) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'opt-tile'; b.dataset.k = key; b.setAttribute('role', 'radio');
        b.innerHTML = '<canvas width="128" height="84"></canvas><span></span>'; b.querySelector('span').textContent = label;
        b.onclick = () => onPick(key); box.appendChild(b);
      });
    }
    for (const b of box.children) { b.setAttribute('aria-checked', b.dataset.k === current ? 'true' : 'false'); draw(b.querySelector('canvas'), b.dataset.k); }
  }
  function paintThumbs() {
    const base = stored();
    optionGrid($('faceGrid'), Object.entries(FACE_NAMES), ed.faceMode === 'preset' ? ed.face : null, (k) => { ed.face = k; ed.faceMode = 'preset'; showFaceMode(); changed(false); },
      (cv, k) => thumb(cv, C.toDef(Object.assign({}, base, { face: k, faceMode: 'preset', look: 'none' }))));
    optionGrid($('lookGrid'), Object.entries(LOOK_NAMES), ed.look, (k) => { ed.look = k; changed(false); },
      (cv, k) => thumb(cv, C.toDef(Object.assign({}, base, { look: k }))));
    optionGrid($('weaponGrid'), Object.keys(C.WEAPONS).map((k) => [k, C.WEAPONS[k].name]), ed.weapon, (k) => { ed.weapon = k; changed(true); },
      (cv, k) => thumb(cv, C.toDef(Object.assign({}, base, { weapon: k })), 'only'));
    const pc = $('powerChips');
    if (!pc.children.length) Object.entries(C.POWERS).forEach(([k, p]) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.k = k; b.textContent = p.label;
      b.onclick = () => { ed.power = k; changed(true); }; pc.appendChild(b);
    });
    for (const b of pc.children) b.setAttribute('aria-checked', b.dataset.k === ed.power ? 'true' : 'false');
    paintPowers();
  }
  // escalera de 3 poderes: efecto (de la lista general) + nombre propio
  const ORD = ['1st power · early', '2nd power · mid fight', '3rd power · late'];
  function paintPowers() {
    const box = $('pwList'), P = Sim.POWERS;
    ed.powers = C.ladder(ed.powers).map((p, i) => ({ fx: p.fx, name: (ed.powers && ed.powers[i] && ed.powers[i].name) || '' }));
    if (!box.children.length) [0, 1, 2].forEach((i) => {
      const row = document.createElement('div'); row.className = 'pw-row';
      row.innerHTML = '<i aria-hidden="true">' + (i + 1) + '</i><div class="pw-f"><label><span class="sr">' + ORD[i] + ': effect</span><select></select></label>' +
        '<label><span class="sr">' + ORD[i] + ': name</span><input type="text" maxlength="18" autocomplete="off" spellcheck="false"></label><small></small></div>';
      const sel = row.querySelector('select');
      Sim.POWER_IDS.forEach((k) => { const o = document.createElement('option'); o.value = k; o.textContent = P[k].name; sel.appendChild(o); });
      sel.onchange = () => { ed.powers[i].fx = sel.value; paintPowers(); changed(true); };
      row.querySelector('input').oninput = (e) => { ed.powers[i].name = e.target.value; changed(false); };
      box.appendChild(row);
    });
    [...box.children].forEach((row, i) => {
      const p = ed.powers[i], sel = row.querySelector('select'), inp = row.querySelector('input');
      sel.value = p.fx; if (document.activeElement !== inp) inp.value = p.name;
      inp.placeholder = P[p.fx].name; row.querySelector('small').textContent = ORD[i] + ' · ' + P[p.fx].desc;
    });
  }

  /* ---------------- cara: modo ---------------- */
  function showFaceMode() {
    document.querySelectorAll('#faceTabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.fm === ed.faceMode ? 'true' : 'false'));
    $('faceGrid').hidden = ed.faceMode !== 'preset'; $('faceDraw').hidden = ed.faceMode !== 'draw'; $('facePhoto').hidden = ed.faceMode !== 'photo';
    if (ed.faceMode === 'draw') initDraw();
    if (ed.faceMode === 'photo') renderPhoto();
  }
  document.querySelectorAll('#faceTabs button').forEach((b) => { b.onclick = () => { ed.faceMode = b.dataset.fm; showFaceMode(); changed(false); }; });

  /* ---------------- cara: dibujo ---------------- */
  const BRUSH = ['#0b0d14', '#ffffff', '#ef476f', '#ffd166', '#4cc9f0', '#06d6a0'];
  let draw = { color: '#0b0d14', size: 18, erase: false, undo: [], ready: false, last: null };
  function initDraw() {
    const cv = $('drawCanvas'), ctx = cv.getContext('2d');
    if (!draw.ready) {
      draw.ready = true;
      const tools = $('drawTools');
      BRUSH.forEach((c) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'swatch'; b.style.background = c; b.dataset.c = c; b.setAttribute('aria-label', 'Brush color ' + c); b.onclick = () => { draw.color = c; draw.erase = false; toolState(); }; tools.appendChild(b); });
      [['S', 8], ['M', 18], ['L', 36]].forEach(([n, z]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.dataset.z = z; b.setAttribute('aria-label', 'Brush size ' + n); b.onclick = () => { draw.size = z; toolState(); }; tools.appendChild(b); });
      [['Eraser', () => { draw.erase = !draw.erase; toolState(); }], ['Eyes', stampEyes], ['Undo', undo], ['Clear', () => { snapshot(); ctx.clearRect(0, 0, cv.width, cv.height); saveDrawing(); }]]
        .forEach(([n, f]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.dataset.t = n; b.onclick = f; tools.appendChild(b); });
      const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * cv.width, y: (e.clientY - r.top) / r.height * cv.height }; };
      cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); snapshot(); draw.last = pos(e); stroke(draw.last, draw.last); });
      cv.addEventListener('pointermove', (e) => { if (!draw.last || !e.buttons) return; const p = pos(e); stroke(draw.last, p); draw.last = p; });
      const end = () => { if (draw.last) { draw.last = null; saveDrawing(); } };
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
      toolState();
    }
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (ed.drawing) { const im = new Image(); im.onload = () => ctx.drawImage(im, 0, 0, cv.width, cv.height); im.src = ed.drawing; }
  }
  function toolState() {
    for (const b of $('drawTools').children) {
      const on = (b.dataset.c && b.dataset.c === draw.color && !draw.erase) || (b.dataset.z && +b.dataset.z === draw.size) || (b.dataset.t === 'Eraser' && draw.erase);
      if (b.dataset.c || b.dataset.z || b.dataset.t === 'Eraser') b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  function stroke(a, b) {
    const ctx = $('drawCanvas').getContext('2d');
    ctx.globalCompositeOperation = draw.erase ? 'destination-out' : 'source-over';
    ctx.strokeStyle = draw.color; ctx.lineWidth = draw.size; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x + 0.01, b.y); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
  }
  function snapshot() { const cv = $('drawCanvas'); draw.undo.push(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height)); if (draw.undo.length > 25) draw.undo.shift(); }
  function undo() { const s = draw.undo.pop(); if (s) { $('drawCanvas').getContext('2d').putImageData(s, 0, 0); saveDrawing(); } }
  function stampEyes() {                                          // ojos de partida para quien no quiere dibujarlos
    snapshot(); const cv = $('drawCanvas'), ctx = cv.getContext('2d'), k = cv.width / (2 * R);
    ctx.save(); ctx.translate(cv.width / 2, cv.height / 2); ctx.scale(k, k); Looks.drawEyes(ctx, Looks.eyesFor(0), 0, false); ctx.restore(); saveDrawing();
  }
  function saveDrawing() {
    const cv = $('drawCanvas'), out = document.createElement('canvas'); out.width = out.height = 256;
    out.getContext('2d').drawImage(cv, 0, 0, 256, 256);
    const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let any = false;
    for (let i = 3; i < px.length; i += 16) if (px[i]) { any = true; break; }
    ed.drawing = any ? out.toDataURL('image/png') : null; changed(false);
  }

  /* ---------------- cara: foto ajustada a la bola ---------------- */
  let photo = { img: null, cx: 0, cy: 0, size: 0, base: 0, drag: null };
  $('photoIn').onchange = async () => {
    const f = $('photoIn').files[0]; if (!f) return;
    $('photoNote').textContent = 'Loading…';
    try {
      const bmp = await loadImage(f);
      photo.img = bmp; await autoFit();
      $('photoLabel').textContent = 'Change photo'; $('photoZoom').value = 100;
      renderPhoto(true); App.track('app-create-photo');
    } catch (e) { $('photoNote').textContent = 'That file could not be read. Try a JPG or PNG.'; }
    $('photoIn').value = '';
  };
  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {                                         // se reduce a 1024 px como mucho: va más rápido y ocupa menos
        const k = Math.min(1, 1024 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c);
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(); }; im.src = url;
    });
  }
  async function autoFit() {
    const im = photo.img, w = im.width, h = im.height;
    let fx = w / 2, fy = h * 0.4, size = Math.min(w, h), found = false;
    if ('FaceDetector' in window) {                               // si el navegador sabe encontrar caras, se centra en la cara
      try {
        const faces = await new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }).detect(im);
        if (faces[0]) { const b = faces[0].boundingBox; fx = b.x + b.width / 2; fy = b.y + b.height * 0.45; size = Math.min(Math.max(b.width, b.height) * 1.45, Math.min(w, h)); found = true; }
      } catch (e) {}
    }
    photo.base = size; photo.size = size; photo.cx = fx; photo.cy = fy; clampPhoto();
    $('photoNote').textContent = found ? 'Face found and fitted to the ball. Drag or zoom to adjust.' : 'Centered on the top of the photo. Drag or zoom to fit the face.';
  }
  function clampPhoto() {
    const im = photo.img; if (!im) return;
    photo.size = Math.min(photo.size, Math.min(im.width, im.height));
    photo.cx = Math.min(im.width - photo.size / 2, Math.max(photo.size / 2, photo.cx));
    photo.cy = Math.min(im.height - photo.size / 2, Math.max(photo.size / 2, photo.cy));
  }
  let photoT = 0;
  function renderPhoto(commit) {
    const cv = $('photoCanvas'), ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!photo.img) {
      if (ed.photo) { const im = new Image(); im.onload = () => ctx.drawImage(im, 0, 0, cv.width, cv.height); im.src = ed.photo; }
      return;
    }
    const s = photo.size; ctx.drawImage(photo.img, photo.cx - s / 2, photo.cy - s / 2, s, s, 0, 0, cv.width, cv.height);
    clearTimeout(photoT); photoT = setTimeout(() => {                     // se guarda a 256 px en JPEG (unos 15-25 KB)
      const out = document.createElement('canvas'); out.width = out.height = 256; out.getContext('2d').drawImage(cv, 0, 0, 256, 256);
      ed.photo = out.toDataURL('image/jpeg', 0.86); changed(false);
    }, commit ? 0 : 120);
  }
  $('photoZoom').oninput = () => { if (!photo.img) return; photo.size = photo.base / ($('photoZoom').value / 100); clampPhoto(); renderPhoto(); };
  $('photoCanvas').addEventListener('pointerdown', (e) => { if (!photo.img) return; $('photoCanvas').setPointerCapture(e.pointerId); photo.drag = { x: e.clientX, y: e.clientY, cx: photo.cx, cy: photo.cy }; });
  $('photoCanvas').addEventListener('pointermove', (e) => {
    if (!photo.drag || !e.buttons) return;
    const r = $('photoCanvas').getBoundingClientRect(), k = photo.size / r.width;
    photo.cx = photo.drag.cx - (e.clientX - photo.drag.x) * k; photo.cy = photo.drag.cy - (e.clientY - photo.drag.y) * k; clampPhoto(); renderPhoto();
  });
  $('photoCanvas').addEventListener('pointerup', () => { photo.drag = null; });

  /* ---------------- estadísticas y equilibrio ---------------- */
  function showStats() {
    document.querySelectorAll('#statTabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.sm === ed.statsMode ? 'true' : 'false'));
    const auto = ed.statsMode === 'auto';
    $('statNote').textContent = auto ? 'We tune its health so it wins about half its fights against the roster. Fair fights make better videos.' : 'Set every stat yourself. Test it to see how strong it is.';
    const box = $('statSliders'); box.innerHTML = '';
    Object.entries(C.STATS).forEach(([k, st]) => {
      if (auto && k === 'hp') return;
      const l = document.createElement('label'), sp = document.createElement('span'), inp = document.createElement('input'), out = document.createElement('output');
      sp.textContent = st.label; inp.type = 'range'; inp.min = st.min; inp.max = st.max; inp.step = st.step; inp.value = ed[k]; inp.id = 'st-' + k;
      const fmt = (v) => k === 'spin' ? (v * 1000).toFixed(0) : k === 'speed' ? (+v).toFixed(1) : String(Math.round(v));
      out.textContent = fmt(ed[k]);
      inp.oninput = () => { ed[k] = +inp.value; out.textContent = fmt(inp.value); changed(true); };
      l.append(sp, inp, out); box.appendChild(l);
    });
    $('testBtn').textContent = auto ? 'Balance now' : 'Test now';
  }
  document.querySelectorAll('#statTabs button').forEach((b) => { b.onclick = () => { ed.statsMode = b.dataset.sm; dirtyBalance = true; showStats(); setMeter(ed.statsMode === 'custom' ? ed.winrate : null); }; });
  function verdict(r) { return r < 0.3 ? ['Underdog', '#4cc9f0'] : r < 0.42 ? ['A bit weak', '#4cc9f0'] : r <= 0.58 ? ['Fair', '#06d6a0'] : r <= 0.72 ? ['Strong', '#ffd166'] : ['Overpowered', '#ef476f']; }
  function setMeter(r) {
    if (r == null) { $('meterVal').textContent = '–'; $('meterFill').style.left = '50%'; $('meterLabel').textContent = 'Not tested yet'; $('meterLabel').style.color = ''; return; }
    const [t, c] = verdict(r);
    $('meterVal').textContent = Math.round(r * 100) + '%'; $('meterFill').style.left = Math.round(r * 100) + '%';
    $('meterLabel').textContent = t; $('meterLabel').style.color = c;
  }
  let wWorker = null;
  function winrate(def, per) {
    return new Promise((res) => {
      if (!wWorker) wWorker = new Worker('finder.js?v=10');
      const id = 'w' + Math.random(), plain = Object.assign({}, def); delete plain.photoImg; delete plain.drawingImg; plain.id = '__test';
      const opps = Sim.ORDER.filter((x) => !Sim.CHARACTERS[x].custom).map((x) => Sim.CHARACTERS[x]);
      const h = (e) => { if (e.data.id !== id) return; wWorker.removeEventListener('message', h); res(e.data.rate); };
      wWorker.addEventListener('message', h); wWorker.postMessage({ type: 'winrate', id, def: plain, opps, per });
    });
  }
  async function balance() {                                       // busca la vida que deja el % de victorias cerca del 50 %
    let lo = C.STATS.hp.min, hi = C.STATS.hp.max, best = ed.hp;
    for (let i = 0; i < 6; i++) {
      const mid = Math.round((lo + hi) / 10) * 5; ed.hp = mid;
      $('meterLabel').textContent = 'Balancing… ' + Math.round(((i + 1) / 7) * 100) + '%';
      const r = await winrate(liveDef(), 6);
      best = mid; if (r > 0.5) hi = mid; else lo = mid;
      if (hi - lo <= 10) break;
    }
    ed.hp = best;
    if (ed.hp >= C.STATS.hp.max - 10 && lo >= C.STATS.hp.max - 20) ed.hp = C.STATS.hp.max;            // ni con la vida al máximo llega: tope
    $('meterLabel').textContent = 'Checking…';
    ed.winrate = await winrate(liveDef(), 14); dirtyBalance = false; setMeter(ed.winrate);
    $('statNote').textContent = ed.hp >= C.STATS.hp.max && ed.winrate < 0.42
      ? 'Health set to ' + ed.hp + ' (the maximum) and it’s still an underdog. Give it more damage or speed, or stronger powers.'
      : ed.hp <= C.STATS.hp.min && ed.winrate > 0.58 ? 'Health set to ' + ed.hp + ' (the minimum) and it’s still very strong. Lower its damage or speed.'
      : 'Balanced: health set to ' + ed.hp + ' so it wins about half its fights against the roster.';
  }
  async function test() {
    if (busy) return; busy = true; $('testBtn').disabled = true; $('edSave').disabled = true;
    try {
      if (ed.statsMode === 'auto') await balance();
      else { $('meterLabel').textContent = 'Testing…'; ed.winrate = await winrate(liveDef(), 14); dirtyBalance = false; setMeter(ed.winrate); }
    } finally { busy = false; $('testBtn').disabled = false; $('edSave').disabled = false; }
  }
  $('testBtn').onclick = () => { test(); App.track('app-create-test', { mode: ed.statsMode }); };

  /* ---------------- guardar, borrar, abrir ---------------- */
  function err(m) { $('edErr').textContent = m || ''; }
  $('edSave').onclick = async () => {
    err('');
    if (!$('edName').value.trim()) { err('Give your fighter a name.'); $('edName').focus(); return; }
    if (ed.faceMode === 'photo' && !ed.photo) { err('Choose a photo, or pick another face.'); return; }
    if (ed.faceMode === 'photo' && !$('edConsent').checked) { err('Tick the box to confirm you have permission to use this photo.'); $('edConsent').focus(); return; }
    if (ed.faceMode === 'draw' && !ed.drawing) { err('Draw a face first, or pick one.'); return; }
    if (ed.statsMode === 'auto' && dirtyBalance) { $('edSaveLabel').textContent = 'Balancing…'; await test(); }
    const c = stored(); c.id = editingId || C.newId();
    try { C.save(c); } catch (e) { err('This browser is out of space for fighters. Delete one, or use a smaller photo.'); $('edSaveLabel').textContent = 'Save fighter'; return; }
    App.track('app-create-done', { face: c.faceMode, mode: c.statsMode });
    close(c.id);
  };
  let delArmed = 0;
  $('edDelete').onclick = () => {
    if (!editingId) return;
    if (Date.now() - delArmed > 3000) { delArmed = Date.now(); $('edDelete').textContent = 'Tap again to delete'; setTimeout(() => { $('edDelete').textContent = 'Delete this fighter'; }, 3000); return; }
    C.remove(editingId); App.track('app-create-delete'); close(null);
  };
  $('edBack').onclick = () => close(null, true);
  function close(selectId, cancelled) {
    cancelAnimationFrame(raf); raf = 0;
    const st = App.state;
    App.refreshRoster();
    if (selectId && !cancelled) {
      if (st.mode === 'battle') { if (!st.pick.includes(selectId)) { st.pick[st.next] = selectId; st.next = 1 - st.next; } }
      else if (!st.sel.includes(selectId)) st.sel.push(selectId);
      App.refreshRoster();
    }
    App.go('pick');
  }
  const STARTERS = [['overdrive', 'shockwave', 'lightning'], ['shield', 'fury', 'giant'], ['heal', 'magnet', 'freeze'], ['spikes', 'overdrive', 'lightning'], ['shockwave', 'shield', 'freeze']];
  function open(id) {
    const c = id ? C.load().find((x) => x.id === id) : null;
    editingId = c ? c.id : null;
    const hue = Math.floor(Math.random() * 360);
    ed = c ? Object.assign({}, c) : {
      color: hsv2hex(hue, 0.75, 1), face: 'classic', faceMode: 'preset', drawing: null, photo: null, look: 'none', weapon: 'sword', power: 'heavy',
      hp: C.STATS.hp.def, dmg: C.STATS.dmg.def, speed: C.STATS.speed.def, spin: C.STATS.spin.def, statsMode: 'auto', winrate: null,
      powers: STARTERS[Math.floor(Math.random() * STARTERS.length)].map((fx) => ({ fx, name: '' })),
    };
    if (!ed.powers) ed.powers = C.ladder(null).map((p) => ({ fx: p.fx, name: '' }));
    const hv = hex2hsv(ed.color) || { h: hue, s: 0.75, v: 1 }; ed.h = hv.h; ed.s = hv.s; ed.v = hv.v;
    photo = { img: null, cx: 0, cy: 0, size: 0, base: 0, drag: null };
    draw.undo = [];
    $('edName').value = c ? c.name : ''; $('edName').placeholder = 'Rookie';
    $('edTitle').textContent = c ? 'Edit fighter' : 'New fighter';
    $('edDelete').hidden = !c; $('edDelete').textContent = 'Delete this fighter';
    $('edConsent').checked = !!(c && c.faceMode === 'photo'); $('photoLabel').textContent = c && c.photo ? 'Change photo' : 'Choose a photo';
    $('photoNote').textContent = 'We fit the face to the ball automatically. Drag to adjust.';
    $('edSaveLabel').textContent = c ? 'Save changes' : 'Save fighter'; err('');
    dirtyBalance = !c;
    setColor(ed.color, 'open'); showFaceMode(); showStats(); setMeter(c ? c.winrate : null); changed(false);
    App.go('editor'); App.track('app-create-open', { edit: !!c });
    if (!raf) raf = requestAnimationFrame(previewLoop);
  }
  $('edName').oninput = () => changed(false);

  window.GravleEditor = { open };
})();
