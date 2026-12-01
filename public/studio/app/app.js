// Gravle Studio · Battle Maker v0.1
// 1) elegir dos luchadores · 2) buscar el combate más épico entre cientos simulados · 3) personalizar · 4) exportar el vídeo.
// La física y el dibujo son los del duelo (/studio/duel/): la vista previa y la grabación ocurren en un iframe de esa página.
(function () {
  'use strict';
  const { CHARACTERS, ORDER } = window.DuelSim;
  const Looks = window.DuelLooks;
  const $ = (id) => document.getElementById(id);
  const NEW = new Set(['scythe', 'flail']);
  const track = (name, data) => { try { window.umami && window.umami.track(name, data); } catch (e) {} };

  const state = { pick: ['scythe', 'flail'], next: 0, style: 'photo', pool: [], chosen: null, clip: null, simId: 0 };

  /* ---------------- dibujo de retratos ---------------- */
  function drawPortrait(canvas, id, flip, crown) {
    const d = CHARACTERS[id], ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
    const span = 28 + 28 + d.bladeLen + 8, s = Math.min((w * 0.92) / span, (h * 0.8) / 64);
    ctx.translate(w / 2, h * 0.56); ctx.scale(flip ? -s : s, s); ctx.translate(-(d.bladeLen / 2 - 4), 0);
    Looks.portrait(ctx, d, 0, crown);
  }
  const lighten = (hex) => hex + '55';

  /* ---------------- 1 · elegir ---------------- */
  function renderPick() {
    state.pick.forEach((id, i) => {
      const d = CHARACTERS[id], el = $('slot' + i);
      el.style.setProperty('--c', d.color); el.style.setProperty('--glow', lighten(d.color));
      drawPortrait(el.querySelector('canvas'), id, i === 1);
      el.querySelector('b').textContent = d.name;
      el.querySelector('small').textContent = d.weapon + ' · ' + d.rule;
      el.classList.toggle('active', state.next === i);
      el.setAttribute('aria-label', 'Slot P' + (i + 1) + ': ' + d.name + (state.next === i ? ' (next pick goes here)' : ''));
    });
    const roster = $('roster');
    if (!roster.children.length) {
      ORDER.forEach((id) => {
        const d = CHARACTERS[id], b = document.createElement('button');
        b.type = 'button'; b.className = 'tile'; b.dataset.id = id; b.style.setProperty('--c', d.color);
        b.innerHTML = '<canvas width="144" height="88"></canvas><span></span>';
        b.querySelector('span').textContent = d.name;
        if (NEW.has(id)) { const n = document.createElement('em'); n.className = 'new'; n.textContent = 'NEW'; b.appendChild(n); }
        drawPortrait(b.querySelector('canvas'), id, false);
        b.onclick = () => choose(id);
        roster.appendChild(b);
      });
      $('rosterCount').textContent = ORDER.length;
    }
    for (const b of roster.children) {
      const i = state.pick.indexOf(b.dataset.id), old = b.querySelector('.badge');
      if (old) old.remove();
      b.classList.toggle('sel', i >= 0);
      b.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false');
      b.setAttribute('aria-label', CHARACTERS[b.dataset.id].name + (i >= 0 ? ', selected as P' + (i + 1) : ''));
      if (i >= 0) { const t = document.createElement('i'); t.className = 'badge'; t.textContent = 'P' + (i + 1); b.appendChild(t); }
    }
  }
  function choose(id) {
    if (state.pick.includes(id)) { state.next = state.pick.indexOf(id) === 0 ? 1 : 0; renderPick(); return; }
    state.pick[state.next] = id; state.next = 1 - state.next; state.pool = []; renderPick();
  }
  $('slot0').onclick = () => { state.next = 0; renderPick(); };
  $('slot1').onclick = () => { state.next = 1; renderPick(); };
  $('randomBtn').onclick = () => {
    const a = ORDER[Math.floor(Math.random() * ORDER.length)]; let b = a;
    while (b === a) b = ORDER[Math.floor(Math.random() * ORDER.length)];
    state.pick = [a, b]; state.pool = []; renderPick();
  };
  $('toFight').onclick = () => { go('fight'); if (!state.pool.length) simulate(false); };

  /* ---------------- 2 · buscar el combate ---------------- */
  let worker = null;
  function simulate(add) {
    if (!add) state.pool = [];
    state.chosen = null; renderResults();
    const id = ++state.simId, n = 300;
    if (worker) worker.terminate();
    worker = new Worker('finder.js');
    $('simProgress').hidden = false; $('simProgress').querySelector('span').style.width = '0%';
    worker.onmessage = (e) => {
      const m = e.data; if (m.id !== id) return;
      if (m.type === 'progress') $('simProgress').querySelector('span').style.width = Math.round((m.done / m.n) * 100) + '%';
      if (m.type === 'done') { state.pool = state.pool.concat(m.fights); $('simProgress').hidden = true; renderResults(); worker.terminate(); worker = null; }
    };
    worker.onerror = () => { $('simProgress').querySelector('em').textContent = 'Something went wrong. Try Re-roll.'; };
    worker.postMessage({ a: state.pick[0], b: state.pick[1], n, id });
    $('bestTitle').textContent = 'Best of ' + (state.pool.length + n) + ' fights';
  }
  function rank(style, pool) {
    const p = pool.slice();
    const by = {
      photo: () => p.sort((x, y) => x.hpWin - y.hpWin || x.steps - y.steps),
      comeback: () => p.sort((x, y) => y.behind - x.behind || x.hpWin - y.hpWin),
      domination: () => p.sort((x, y) => (y.hpWin - y.steps / 20) - (x.hpWin - x.steps / 20)),
      surprise: () => { for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; },
    };
    const sorted = by[style](), out = sorted.slice(0, 1);
    const other = sorted.find((f) => out[0] && f.winner !== out[0].winner && f !== out[0]);   // variedad: si se puede, uno de cada ganador
    if (other && style !== 'domination') out.push(other);
    for (const f of sorted) { if (out.length >= 3) break; if (!out.includes(f) && !out.some((g) => g.hpWin === f.hpWin && g.winner === f.winner && g.hits === f.hits)) out.push(f); }
    return out;
  }
  function tagsFor(f) {
    const t = ['Won by ' + f.hpWin + ' HP'];
    if (f.behind >= 30) t.push('Was ' + f.behind + ' HP behind');
    else if (f.healed >= 12) t.push('Healed ' + f.healed + ' HP');
    else if (f.combo >= 3) t.push('Combo ×' + f.combo);
    else t.push(f.hits + ' hits');
    return t;
  }
  const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function renderResults() {
    const box = $('results'); box.innerHTML = '';
    document.querySelectorAll('#styles button').forEach((b) => b.setAttribute('aria-checked', b.dataset.style === state.style ? 'true' : 'false'));
    const chip = $('pairChip'); chip.innerHTML = '';
    state.pick.forEach((id, i) => {
      const c = document.createElement('canvas'); c.width = 88; c.height = 56; drawPortrait(c, id, i === 1);
      const s = document.createElement('span'); s.textContent = CHARACTERS[id].name; s.style.color = CHARACTERS[id].color;
      if (i === 0) { chip.append(c, s); const v = document.createElement('span'); v.textContent = 'vs'; v.style.color = 'var(--muted)'; chip.append(v); }
      else chip.append(s, c);
    });
    if (!state.pool.length) { $('toCustom').disabled = true; return; }
    const top = rank(state.style, state.pool);
    if (!state.chosen || !top.includes(state.chosen)) state.chosen = top[0] || null;
    if (!top.length) { box.innerHTML = '<p class="empty">No knockouts this time. Try Re-roll.</p>'; }
    top.forEach((f) => {
      const d = CHARACTERS[state.pick[f.winner]], b = document.createElement('button');
      b.type = 'button'; b.className = 'fight'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', f === state.chosen ? 'true' : 'false');
      b.innerHTML = '<canvas width="144" height="100"></canvas><span class="info"><span class="who"></span><span class="tags"></span><span class="meta"></span></span><span class="dot"></span>';
      drawPortrait(b.querySelector('canvas'), state.pick[f.winner], f.winner === 1);
      const who = b.querySelector('.who'); who.textContent = d.name + ' wins'; who.style.color = d.color;
      tagsFor(f).forEach((t) => { const s = document.createElement('span'); s.textContent = t; b.querySelector('.tags').appendChild(s); });
      b.querySelector('.meta').textContent = mmss(f.secs) + ' · ' + f.hits + ' hits';
      b.onclick = () => { state.chosen = f; renderResults(); };
      box.appendChild(b);
    });
    $('toCustom').disabled = !state.chosen;
  }
  document.querySelectorAll('#styles button').forEach((b) => { b.onclick = () => { state.style = b.dataset.style; state.chosen = null; renderResults(); }; });
  $('reroll').onclick = () => simulate(true);
  $('toCustom').onclick = () => { if (!state.chosen) return; track('app-fight', { style: state.style, a: state.pick[0], b: state.pick[1] }); openCustom(); };

  /* ---------------- 3 · personalizar ---------------- */
  let reloadT = 0;
  function previewUrl() {
    const q = new URLSearchParams({ embed: '1', app: '1', a: state.pick[0], b: state.pick[1], seed: String(state.chosen.seed),
      hook: $('hookIn').value.trim(), handle: $('handleIn').value.trim(),
      slowmo: $('optSlow').checked ? '1' : '0', fx: $('optFx').checked ? '1' : '0', cap: $('optCap').checked ? '1' : '0' });
    return '/studio/duel/?' + q.toString();
  }
  function reloadPreview() { $('previewFrame').src = previewUrl(); $('playBtn').hidden = false; }
  function openCustom() {
    const A = CHARACTERS[state.pick[0]].name, B = CHARACTERS[state.pick[1]].name;
    if (!$('hookIn').dataset.touched) $('hookIn').value = A + ' or ' + B + '?';
    go('custom'); reloadPreview();
  }
  $('hookIn').oninput = $('handleIn').oninput = (e) => { e.target.dataset.touched = '1'; clearTimeout(reloadT); reloadT = setTimeout(reloadPreview, 700); };
  ['optCap', 'optFx', 'optSlow'].forEach((id) => { $(id).onchange = reloadPreview; });
  $('playBtn').onclick = () => { $('previewFrame').contentWindow.postMessage({ type: 'replay' }, location.origin); $('playBtn').hidden = true; };
  $('exportBtn').onclick = () => {
    $('rendering').hidden = false; $('renderBar').style.width = '0%'; $('playBtn').hidden = true;
    $('previewFrame').contentWindow.postMessage({ type: 'mute', on: false }, location.origin);
    $('previewFrame').contentWindow.postMessage({ type: 'record' }, location.origin);
  };
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    const m = e.data;
    if (m.type === 'gravle-progress') $('renderBar').style.width = Math.round(m.p * 100) + '%';
    if (m.type === 'gravle-error') { $('rendering').hidden = true; alert('This browser can’t record video. Try Chrome on desktop or Android.'); }
    if (m.type === 'gravle-clip') { $('rendering').hidden = true; showDone(m.blob, m.ext); }
  });

  /* ---------------- 4 · listo ---------------- */
  function showDone(blob, ext) {
    if (state.clip) URL.revokeObjectURL(state.clip.url);
    const A = CHARACTERS[state.pick[0]], B = CHARACTERS[state.pick[1]];
    const name = 'gravle-' + A.name.toLowerCase().replace(/\W+/g, '-') + '-vs-' + B.name.toLowerCase().replace(/\W+/g, '-') + '.' + ext;
    state.clip = { url: URL.createObjectURL(blob), blob, name, ext };
    $('outVideo').src = state.clip.url;
    $('downloadBtn').href = state.clip.url; $('downloadBtn').download = name;
    $('outMeta').textContent = '~' + mmss(state.chosen.secs + ($('optSlow').checked ? 4 : 0)) + ' · 1080×1920 · ' + ext.toUpperCase();
    $('outMeta2').textContent = $('outMeta').textContent;
    const cap = ($('hookIn').value.trim() || A.name + ' or ' + B.name + '?') + ' Pick before the K.O. #physics #satisfying #simulation';
    $('captionText').textContent = cap;
    const file = new File([blob], name, { type: blob.type });
    $('shareBtn').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
    $('shareBtn').onclick = () => navigator.share({ files: [file], text: cap }).catch(() => {});
    track('app-export-done', { ext, a: state.pick[0], b: state.pick[1] });
    go('done');
  }
  $('copyBtn').onclick = () => { navigator.clipboard && navigator.clipboard.writeText($('captionText').textContent).then(() => { $('copyBtn').setAttribute('aria-label', 'Copied'); }); };

  /* ---------------- navegación ---------------- */
  const SCREENS = { pick: 's-pick', fight: 's-fight', custom: 's-custom', done: 's-done' };
  function go(name) {
    for (const [k, id] of Object.entries(SCREENS)) $(id).hidden = k !== name;
    if (name !== 'custom') $('previewFrame').src = 'about:blank';
    if (name === 'fight') renderResults();
    if (name === 'pick') renderPick();
    window.scrollTo(0, 0);
    const h = document.querySelector('#' + SCREENS[name] + ' h1, #' + SCREENS[name] + ' .title');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(b.dataset.go); });

  renderPick();
  track('app-open');
})();
