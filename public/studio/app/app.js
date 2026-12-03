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

  const state = { pick: ['scythe', 'flail'], next: 0, style: 'photo', pool: [], chosen: null, clip: null, simId: 0, mode: 'battle', sel: [], origin: 'fight', event: null, hookPreset: '' };
  const MODE = { cup: { min: 3, max: 8 }, league: { min: 3, max: 99 } };

  /* ---------------- dibujo de retratos ---------------- */
  function drawPortrait(canvas, id, flip, crown) {
    const d = CHARACTERS[id], ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
    const span = 28 + 28 + d.bladeLen + 8, s = Math.min((w * 0.92) / span, (h * 0.8) / 64);
    ctx.translate(w / 2, h * 0.56); ctx.scale(flip ? -s : s, s); ctx.translate(-(d.bladeLen / 2 - 4), 0);
    Looks.portrait(ctx, d, 0, crown);
  }
  const lighten = (hex) => hex + '55';

  // los luchadores creados por el usuario viajan al buscador (Web Worker) solo con su física
  function simDefs(ids) {
    return ids.filter((id) => CHARACTERS[id] && CHARACTERS[id].custom).map((id) => { const d = Object.assign({}, CHARACTERS[id]); delete d.photoImg; delete d.drawingImg; return d; });
  }
  function refreshRoster() {
    const ok = (id) => !!CHARACTERS[id];
    state.sel = state.sel.filter(ok);
    state.pick = state.pick.map((id, i) => ok(id) ? id : ORDER.filter((x) => x !== state.pick[1 - i])[i] || ORDER[i]);
    state.pool = [];
    $('roster').innerHTML = ''; renderPick();
  }

  /* ---------------- 1 · elegir ---------------- */
  function renderPick() {
    const multi = state.mode !== 'battle';
    document.querySelectorAll('.modes button').forEach((b) => b.setAttribute('aria-selected', b.dataset.mode === state.mode ? 'true' : 'false'));
    document.querySelector('.versus').hidden = multi; $('lineup').hidden = !multi;
    $('pickSub').textContent = multi ? (state.mode === 'cup' ? 'Knockout cup. The winner takes the trophy.' : 'Everyone fights everyone. Best record wins.') : 'Choose two. Physics decides the rest.';
    const label = $('toFight').firstChild;
    if (multi) {
      const M = MODE[state.mode], max = Math.min(M.max, ORDER.length);
      $('lineupHint').textContent = state.mode === 'cup'
        ? 'Pick ' + M.min + ' to ' + max + ' fighters. The order sets the seeds: top seeds get a bye when the numbers don’t fit.'
        : 'Pick ' + M.min + ' to ' + max + ' fighters. Everyone fights everyone once.';
      const ol = $('lineupList'); ol.innerHTML = '';
      state.sel.forEach((id, i) => { const li = document.createElement('li'), n = document.createElement('i'); n.textContent = i + 1; n.style.setProperty('--c', CHARACTERS[id].color); li.append(n, CHARACTERS[id].name); ol.appendChild(li); });
      label.textContent = (state.mode === 'cup' ? 'Create tournament' : 'Create league') + (state.sel.length ? ' · ' + state.sel.length + ' ' : ' ');
      $('toFight').disabled = state.sel.length < M.min || state.sel.length > max;
    } else { label.textContent = 'Find an epic fight '; $('toFight').disabled = false; }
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
        const d = CHARACTERS[id], w = document.createElement('div'), b = document.createElement('button');
        w.className = 'tile-wrap';
        b.type = 'button'; b.className = 'tile'; b.dataset.id = id; b.style.setProperty('--c', d.color);
        b.innerHTML = '<canvas width="144" height="88"></canvas><span></span>';
        b.querySelector('span').textContent = d.name;
        if (!d.custom && NEW.has(id)) { const n = document.createElement('em'); n.className = 'new'; n.textContent = 'NEW'; b.appendChild(n); }
        drawPortrait(b.querySelector('canvas'), id, false);
        b.onclick = () => choose(id);
        w.appendChild(b);
        if (d.custom) {
          const e = document.createElement('button'); e.type = 'button'; e.className = 'tile-edit'; e.setAttribute('aria-label', 'Edit ' + d.name);
          e.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';
          e.onclick = () => window.GravleEditor && window.GravleEditor.open(id);
          w.appendChild(e);
        }
        roster.appendChild(w);
      });
      $('rosterCount').textContent = ORDER.length;
    }
    for (const b of roster.querySelectorAll('.tile')) {
      const i = (multi ? state.sel : state.pick).indexOf(b.dataset.id), old = b.querySelector('.badge');
      if (old) old.remove();
      b.classList.toggle('sel', i >= 0);
      b.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false');
      b.setAttribute('aria-label', CHARACTERS[b.dataset.id].name + (i >= 0 ? (multi ? ', seed ' : ', selected as P') + (i + 1) : ''));
      if (i >= 0) { const t = document.createElement('i'); t.className = 'badge'; t.textContent = multi ? String(i + 1) : 'P' + (i + 1); b.appendChild(t); }
    }
  }
  function choose(id) {
    if (state.mode !== 'battle') {
      const i = state.sel.indexOf(id), max = Math.min(MODE[state.mode].max, ORDER.length);
      if (i >= 0) state.sel.splice(i, 1); else if (state.sel.length < max) state.sel.push(id);
      renderPick(); return;
    }
    if (state.pick.includes(id)) { state.next = state.pick.indexOf(id) === 0 ? 1 : 0; renderPick(); return; }
    state.pick[state.next] = id; state.next = 1 - state.next; state.pool = []; renderPick();
  }
  $('slot0').onclick = () => { state.next = 0; renderPick(); };
  $('slot1').onclick = () => { state.next = 1; renderPick(); };
  document.querySelectorAll('.modes button').forEach((b) => { b.onclick = () => { state.mode = b.dataset.mode; renderPick(); }; });
  $('randomBtn').onclick = () => {
    if (state.mode !== 'battle') {
      const max = Math.min(MODE[state.mode].max, ORDER.length), k = Math.max(MODE[state.mode].min, Math.min(max, state.sel.length || 4));
      state.sel = ORDER.slice().sort(() => Math.random() - 0.5).slice(0, k); renderPick(); return;
    }
    const a = ORDER[Math.floor(Math.random() * ORDER.length)]; let b = a;
    while (b === a) b = ORDER[Math.floor(Math.random() * ORDER.length)];
    state.pick = [a, b]; state.pool = []; renderPick();
  };
  $('toFight').onclick = () => { if (state.mode !== 'battle') { createEvent(); return; } go('fight'); if (!state.pool.length) simulate(false); };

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
    worker.postMessage({ a: state.pick[0], b: state.pick[1], n, id, defs: simDefs(state.pick) });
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
      const wide = matchMedia('(min-width: 900px)').matches;
      b.innerHTML = '<canvas width="' + (wide ? 288 : 144) + '" height="' + (wide ? 120 : 100) + '"></canvas><span class="info"><span class="who"></span><span class="tags"></span><span class="meta"></span></span><span class="dot"></span>';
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
  $('toCustom').onclick = () => { if (!state.chosen) return; state.origin = 'fight'; state.hookPreset = ''; state.ctaPreset = ''; track('app-fight', { style: state.style, a: state.pick[0], b: state.pick[1] }); openCustom(); };

  /* ---------------- 3 · personalizar ---------------- */
  let reloadT = 0;
  function previewUrl() {
    const q = new URLSearchParams({ embed: '1', app: '1', a: state.pick[0], b: state.pick[1], seed: String(state.chosen.seed),
      hook: $('hookIn').value.trim(), handle: $('handleIn').value.trim(),
      cta: $('ctaIn').value.trim(), hype: $('optHype').checked ? '1' : '0',
      slowmo: $('optSlow').checked ? '1' : '0', fx: $('optFx').checked ? '1' : '0', cap: $('optCap').checked ? '1' : '0', style: state.look });
    return '/studio/duel/?' + q.toString();
  }
  function reloadPreview() { $('previewFrame').src = previewUrl(); $('playBtn').hidden = false; }
  function openCustom() {
    const A = CHARACTERS[state.pick[0]].name, B = CHARACTERS[state.pick[1]].name;
    $('ctaIn').value = state.ctaPreset || 'Who should fight next? Comment below!';
    if (state.hookPreset) { $('hookIn').value = state.hookPreset; delete $('hookIn').dataset.touched; }
    else if (!$('hookIn').dataset.touched) $('hookIn').value = A + ' or ' + B + '?';
    go('custom'); reloadPreview();
  }
  $('hookIn').oninput = $('handleIn').oninput = $('ctaIn').oninput = (e) => { e.target.dataset.touched = '1'; clearTimeout(reloadT); reloadT = setTimeout(reloadPreview, 700); };
  ['optCap', 'optFx', 'optSlow', 'optHype'].forEach((id) => { $(id).onchange = reloadPreview; });
  // estilo del vídeo: se recuerda para la próxima vez
  const LOOKS = ['neon', 'lab', 'comic', 'fight', 'toy'];
  try { const v = localStorage.getItem('gravle-look'); state.look = LOOKS.includes(v) ? v : 'neon'; } catch (e) { state.look = 'neon'; }
  function paintLooks() { document.querySelectorAll('#looks .look').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.look === state.look))); }
  document.querySelectorAll('#looks .look').forEach((b) => {
    b.onclick = () => { if (state.look === b.dataset.look) return; state.look = b.dataset.look; paintLooks(); try { localStorage.setItem('gravle-look', state.look); } catch (e) {} track('app-look', { look: state.look }); reloadPreview(); };
    b.onkeydown = (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const i = (LOOKS.indexOf(state.look) + (e.key === 'ArrowRight' ? 1 : LOOKS.length - 1)) % LOOKS.length;
      document.querySelector('#looks .look[data-look="' + LOOKS[i] + '"]').click(); document.querySelector('#looks .look[data-look="' + LOOKS[i] + '"]').focus(); };
  });
  paintLooks();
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
    $('againBtn').textContent = state.origin === 'event' ? 'Back to the ' + (state.event && state.event.type === 'cup' ? 'tournament' : 'league') : 'Make another battle';
    track('app-export-done', { ext, a: state.pick[0], b: state.pick[1] });
    go('done');
  }
  $('copyBtn').onclick = () => { navigator.clipboard && navigator.clipboard.writeText($('captionText').textContent).then(() => { $('copyBtn').setAttribute('aria-label', 'Copied'); }); };

  /* ---------------- torneo y liga ---------------- */
  // Cada combate es una simulación real: se prueban 120 semillas de esa pareja y se usa una de las más ajustadas.
  let evWorker = null;
  function findFight(a, b, n) {
    return new Promise((resolve) => {
      if (!evWorker) evWorker = new Worker('finder.js');
      const id = 'ev' + Math.random();
      const h = (e) => {
        if (e.data.id !== id || e.data.type !== 'done') return;
        evWorker.removeEventListener('message', h);
        const top = e.data.fights.sort((x, y) => x.hpWin - y.hpWin).slice(0, 3);
        resolve(top.length ? top[Math.floor(Math.random() * top.length)] : null);
      };
      evWorker.addEventListener('message', h);
      evWorker.postMessage({ a, b, n, id, defs: simDefs([a, b]) });
    });
  }
  function buildCup(ids) {
    const size = ids.length <= 4 ? 4 : 8, order = size === 4 ? [1, 4, 2, 3] : [1, 8, 4, 5, 2, 7, 3, 6];
    const rounds = [[]];
    for (let i = 0; i < order.length; i += 2) rounds[0].push({ a: ids[order[i] - 1] || null, b: ids[order[i + 1] - 1] || null });
    while (rounds[rounds.length - 1].length > 1) rounds.push(Array.from({ length: rounds[rounds.length - 1].length / 2 }, () => ({ a: null, b: null })));
    rounds[0].forEach((m) => { if (!m.a || !m.b) { m.bye = true; m.winner = m.a || m.b; } });
    propagate(rounds); return rounds;
  }
  function propagate(rounds) {
    rounds.forEach((r, k) => { if (k + 1 < rounds.length) r.forEach((m, i) => { if (m.winner) rounds[k + 1][i >> 1][i % 2 ? 'b' : 'a'] = m.winner; }); });
  }
  const roundName = (k, total) => ['Final', 'Semifinals', 'Quarterfinals'][total - 1 - k] || 'Round ' + (k + 1);
  const matchName = (k, total) => ['Final', 'Semifinal', 'Quarterfinal'][total - 1 - k] || 'Round ' + (k + 1);
  function buildLeague(ids) {                                       // todos contra todos (método del círculo)
    const L = ids.slice(); if (L.length % 2) L.push(null);
    const n = L.length, days = [];
    for (let r = 0; r < n - 1; r++) {
      const d = [];
      for (let i = 0; i < n / 2; i++) { const a = L[i], b = L[n - 1 - i]; if (a && b) d.push(r % 2 ? { a: b, b: a } : { a, b }); }
      days.push(d); L.splice(1, 0, L.pop());
    }
    return days;
  }
  function standings(ev) {
    const t = {}; ev.ids.forEach((id) => { t[id] = { id, w: 0, l: 0, pts: 0, diff: 0 }; });
    ev.days.flat().forEach((m) => { if (!m.winner) return; const lo = m.winner === m.a ? m.b : m.a, hp = m.fight.hpWin;
      t[m.winner].w++; t[m.winner].pts += 3; t[m.winner].diff += hp; t[lo].l++; t[lo].diff -= hp; });
    return Object.values(t).sort((x, y) => y.pts - x.pts || y.diff - x.diff || ev.ids.indexOf(x.id) - ev.ids.indexOf(y.id));
  }
  function allMatches(ev) { return ev.type === 'cup' ? ev.rounds.flat().filter((m) => !m.bye) : ev.days.flat(); }

  function createEvent() {
    const type = state.mode, ids = state.sel.slice();
    state.event = { type, ids, name: type === 'cup' ? 'Gravle Cup' : 'Gravle League', done: false };
    if (type === 'cup') state.event.rounds = buildCup(ids); else state.event.days = buildLeague(ids);
    $('eventName').value = state.event.name; $('simEvent').hidden = false; $('simEvent').disabled = false;
    track('app-event', { type, n: ids.length });
    go('event'); renderEvent();
  }
  $('eventName').oninput = () => { if (state.event) state.event.name = $('eventName').value.trim() || (state.event.type === 'cup' ? 'Gravle Cup' : 'Gravle League'); };

  function sideEl(id, m, emptyText) {
    const el = document.createElement('div'); el.className = 'side';
    if (!id) { el.classList.add('empty'); el.textContent = emptyText; return el; }
    const c = document.createElement('canvas'); c.width = 96; c.height = 60; drawPortrait(c, id, false);
    const n = document.createElement('span'); n.textContent = CHARACTERS[id].name; n.style.color = CHARACTERS[id].color;
    el.append(c, n);
    if (m.winner) el.classList.add(m.winner === id ? 'win' : 'lose');
    return el;
  }
  function matchEl(m, label) {
    const box = document.createElement('div'); box.className = 'match';
    box.append(sideEl(m.a, m, m.bye ? 'Bye' : 'To be decided'), sideEl(m.b, m, m.bye ? 'Bye' : 'To be decided'));
    const f = document.createElement('div'); f.className = 'mfoot';
    const info = document.createElement('span');
    info.textContent = m.bye ? 'Straight through' : m.fight ? 'Won by ' + m.fight.hpWin + ' HP · ' + mmss(m.fight.secs) : '';
    f.appendChild(info);
    if (m.fight) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'vid-btn'; b.textContent = 'Make video →';
      b.setAttribute('aria-label', 'Make video: ' + label + ', ' + CHARACTERS[m.a].name + ' vs ' + CHARACTERS[m.b].name);
      b.onclick = () => {
        state.pick = [m.a, m.b]; state.chosen = m.fight; state.origin = 'event';
        state.hookPreset = (label + ': ' + CHARACTERS[m.a].name + ' or ' + CHARACTERS[m.b].name + '?').slice(0, 60);
        const list = allMatches(state.event), nx = list[list.indexOf(m) + 1];
        state.ctaPreset = (nx && nx.a && nx.b ? 'Next: ' + CHARACTERS[nx.a].name + ' vs ' + CHARACTERS[nx.b].name + ' · Follow!'
          : nx ? 'Who reaches the final? Follow!' : (CHARACTERS[m.winner] ? CHARACTERS[m.winner].name : 'The') + ' takes the ' + state.event.name + '!').slice(0, 60);
        track('app-event-video', { type: state.event.type }); openCustom();
      };
      f.appendChild(b);
    }
    box.appendChild(f); return box;
  }
  function renderEvent() {
    const ev = state.event; if (!ev) return;
    const cup = ev.type === 'cup';
    $('eventKind').textContent = cup ? 'Tournament' : 'League';
    $('h-event').textContent = ev.name;
    const total = allMatches(ev).length;
    $('eventSub').textContent = ev.ids.length + ' fighters · ' + total + ' fights' + (cup && ev.rounds[0].some((m) => m.bye) ? ' · top seeds get a bye' : '');
    $('bracket').hidden = !cup; $('league').hidden = cup;
    $('eventImgLabel').textContent = cup ? 'Download bracket image' : 'Download table image';
    $('eventImg').disabled = false;
    let champ = null;
    if (cup) {
      const box = $('bracket'); box.innerHTML = '';
      ev.rounds.forEach((r, k) => {
        const col = document.createElement('div'); col.className = 'round';
        const h = document.createElement('h3'); h.textContent = roundName(k, ev.rounds.length); col.appendChild(h);
        r.forEach((m) => col.appendChild(matchEl(m, matchName(k, ev.rounds.length))));
        box.appendChild(col);
      });
      champ = ev.rounds[ev.rounds.length - 1][0].winner || null;
    } else {
      const st = standings(ev), body = $('standings'); body.innerHTML = '';
      st.forEach((r, i) => {
        const tr = document.createElement('tr'); if (i === 0 && ev.done) tr.className = 'lead';
        const c = document.createElement('canvas'); c.width = 80; c.height = 50; drawPortrait(c, r.id, false);
        tr.innerHTML = '<td>' + (i + 1) + '</td><td class="f"></td><td>' + r.w + '</td><td>' + r.l + '</td><td>' + r.pts + '</td><td>' + (r.diff > 0 ? '+' : '') + r.diff + '</td>';
        const nm = document.createElement('span'); nm.textContent = CHARACTERS[r.id].name; nm.style.color = CHARACTERS[r.id].color;
        tr.children[1].append(c, nm); body.appendChild(tr);
      });
      const md = $('matchdays'); md.innerHTML = '';
      ev.days.forEach((d, k) => {
        const sec = document.createElement('div'); sec.className = 'md';
        const h = document.createElement('h3'); h.textContent = 'Matchday ' + (k + 1); sec.appendChild(h);
        d.forEach((m) => sec.appendChild(matchEl(m, 'Matchday ' + (k + 1))));
        md.appendChild(sec);
      });
      if (ev.done) champ = st[0].id;
    }
    $('champion').hidden = !champ;
    if (champ) {
      drawPortrait($('champion').querySelector('canvas'), champ, false, true);
      $('champion').querySelector('b').textContent = CHARACTERS[champ].name; $('champion').querySelector('b').style.color = CHARACTERS[champ].color;
      $('champion').querySelector('em').textContent = ev.name;
    }
  }
  $('simEvent').onclick = async () => {
    const ev = state.event; if (!ev || ev.running) return;
    ev.running = true; $('simEvent').disabled = true; $('eventProgress').hidden = false;
    const todo = allMatches(ev).filter((m) => !m.winner), bar = $('eventProgress').querySelector('span'), msg = $('eventProgress').querySelector('em');
    let done = 0;
    const step = async (m) => {
      msg.textContent = 'Fight ' + (done + 1) + ' of ' + todo.length + ': ' + CHARACTERS[m.a].name + ' vs ' + CHARACTERS[m.b].name;
      let f = await findFight(m.a, m.b, 120); if (!f) f = await findFight(m.a, m.b, 240);
      if (f) { m.fight = f; m.winner = f.winner === 0 ? m.a : m.b; }
      done++; bar.style.width = Math.round((done / todo.length) * 100) + '%';
    };
    if (ev.type === 'cup') {
      for (const r of ev.rounds) { for (const m of r) if (!m.winner && m.a && m.b) { await step(m); propagate(ev.rounds); renderEvent(); } }
    } else {
      for (const m of ev.days.flat()) { await step(m); renderEvent(); }
    }
    ev.done = true; ev.running = false; $('eventProgress').hidden = true; $('simEvent').hidden = true;
    track('app-event-done', { type: ev.type, n: ev.ids.length }); renderEvent();
  };

  /* imagen del cuadro o de la tabla (1080×1920, para publicar) */
  function portraitAt(ctx, id, x, y, s, flip, crown) {
    const d = CHARACTERS[id]; ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s); ctx.translate(-(d.bladeLen / 2 - 4), 0); Looks.portrait(ctx, d, 0, crown); ctx.restore();
  }
  function T(ctx, str, x, y, size, color, align, weight) {
    ctx.font = (weight || 900) + ' ' + size + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.16; ctx.strokeStyle = '#0b0d14'; ctx.strokeText(str, x, y); ctx.fillStyle = color; ctx.fillText(str, x, y);
  }
  $('eventImg').onclick = () => {
    const ev = state.event; if (!ev) return;
    const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920; const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0b0d14'; ctx.fillRect(0, 0, 1080, 1920);
    const g = ctx.createRadialGradient(540, 820, 40, 540, 820, 1000); g.addColorStop(0, '#1d2238'); g.addColorStop(1, '#0b0d14'); ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920);
    T(ctx, ev.name.toUpperCase(), 540, 230, 92, '#ffd166');
    T(ctx, ev.ids.length + ' fighters · ' + (ev.type === 'cup' ? 'knockout' : 'league'), 540, 315, 36, '#b4bbd4', 'center', 700);
    let y = 390;
    if (ev.type === 'cup') {
      const rows = ev.rounds.reduce((n, r) => n + r.filter((m) => !m.bye).length, 0), heads = ev.rounds.length;
      const rh = Math.min(150, (1380 - heads * 64) / Math.max(1, rows));
      ev.rounds.forEach((r, k) => {
        T(ctx, roundName(k, ev.rounds.length).toUpperCase(), 540, y + 22, 30, '#8b93ad', 'center', 800); y += 64;
        r.filter((m) => !m.bye).forEach((m) => {
          ctx.fillStyle = m.winner ? '#181d10' : '#151a2b'; ctx.strokeStyle = m.winner ? '#ffd166' : '#2a3045'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.roundRect(70, y, 940, rh - 16, 26); ctx.fill(); ctx.stroke();
          const cy = y + (rh - 16) / 2, s = Math.min(1.2, (rh - 30) / 64);
          [[m.a, 230, false], [m.b, 850, true]].forEach(([id, x, flip]) => {
            if (!id) { T(ctx, 'TBD', x, cy, 40, '#8b93ad', 'center', 800); return; }
            ctx.globalAlpha = m.winner && m.winner !== id ? 0.3 : 1;
            portraitAt(ctx, id, x + (flip ? 70 : -70), cy, s, flip, m.winner === id);
            T(ctx, CHARACTERS[id].name, x + (flip ? -60 : 60), cy, 42, CHARACTERS[id].color, flip ? 'right' : 'left');
            ctx.globalAlpha = 1;
          });
          T(ctx, m.winner ? '✓' : 'VS', 540, cy, 46, m.winner ? '#ffd166' : '#ffffff');
          y += rh;
        });
      });
    } else {
      const st = standings(ev), rh = Math.min(120, 1250 / st.length);
      T(ctx, 'W', 740, y + 20, 30, '#8b93ad', 'center', 800); T(ctx, 'L', 830, y + 20, 30, '#8b93ad', 'center', 800); T(ctx, 'PTS', 940, y + 20, 30, '#8b93ad', 'center', 800); y += 60;
      st.forEach((r, i) => {
        ctx.fillStyle = i === 0 && ev.done ? '#181d10' : '#151a2b'; ctx.strokeStyle = i === 0 && ev.done ? '#ffd166' : '#2a3045'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.roundRect(70, y, 940, rh - 14, 22); ctx.fill(); ctx.stroke();
        const cy = y + (rh - 14) / 2;
        T(ctx, String(i + 1), 120, cy, 40, '#ffffff');
        portraitAt(ctx, r.id, 250, cy, Math.min(1, (rh - 26) / 64), false, i === 0 && ev.done);
        T(ctx, CHARACTERS[r.id].name, 360, cy, 42, CHARACTERS[r.id].color, 'left');
        T(ctx, String(r.w), 740, cy, 40, '#ffffff'); T(ctx, String(r.l), 830, cy, 40, '#ffffff'); T(ctx, String(r.pts), 940, cy, 44, '#ffd166');
        y += rh;
      });
    }
    const champ = ev.type === 'cup' ? ev.rounds[ev.rounds.length - 1][0].winner : ev.done && standings(ev)[0].id;
    if (champ) { T(ctx, 'CHAMPION', 540, 1760, 34, '#8b93ad', 'center', 800); T(ctx, CHARACTERS[champ].name.toUpperCase(), 540, 1820, 70, CHARACTERS[champ].color); }
    T(ctx, 'gravle.app', 540, 1890, 28, '#ffffff77', 'center', 800);
    cv.toBlob((blob) => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = ev.name.toLowerCase().replace(/\W+/g, '-') + (ev.type === 'cup' ? '-bracket' : '-table') + '.png';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  };

  /* ---------------- navegación ---------------- */
  const SCREENS = { pick: 's-pick', fight: 's-fight', custom: 's-custom', done: 's-done', event: 's-event' };
  function go(name) {
    for (const [k, id] of Object.entries(SCREENS)) $(id).hidden = k !== name;
    if (name !== 'custom') $('previewFrame').src = 'about:blank';
    if (name === 'fight') renderResults();
    if (name === 'pick') renderPick();
    if (name === 'event') renderEvent();
    window.scrollTo(0, 0);
    const h = document.querySelector('#' + SCREENS[name] + ' h1, #' + SCREENS[name] + ' .title');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  $('customBack').onclick = () => go(state.origin);
  $('againBtn').onclick = () => go(state.origin === 'event' ? 'event' : 'pick');
  document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(b.dataset.go); });

  SCREENS.editor = 's-editor';
  $('createBtn').onclick = () => window.GravleEditor && window.GravleEditor.open(null);
  // las fotos y dibujos cargan después del primer dibujo: se repinta lo visible cuando llegan
  let imgT = 0;
  window.addEventListener('gravle-img', () => { clearTimeout(imgT); imgT = setTimeout(() => { if (!$('s-pick').hidden) refreshRoster(); if (!$('s-fight').hidden) renderResults(); if (!$('s-event').hidden) renderEvent(); }, 60); });
  window.GravleApp = { go, state, refreshRoster, drawPortrait, track, simDefs, SCREENS };
  renderPick();
  track('app-open');
})();
