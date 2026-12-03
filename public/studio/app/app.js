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
  const FX = window.GravleFX || { sfx() {}, burst() {}, confetti() {}, centerOf: () => [0, 0], anim() {}, REDUCED: true, isMuted: () => true, setMuted() {} };

  const state = { pick: ['scythe', 'flail'], next: 0, style: 'photo', pool: [], chosen: null, clip: null, simId: 0, mode: 'battle', sel: [], origin: 'fight', event: null, hookPreset: '' };
  const MODE = { cup: { min: 3, max: 8 }, league: { min: 3, max: 99 } };

  /* ---------------- dibujo de retratos ---------------- */
  function drawPortrait(canvas, id, flip, crown, an) {          // an: animación (bote, giro, escala, mirada)
    const d = CHARACTERS[id], ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
    const span = 28 + 28 + d.bladeLen + 8, s = Math.min((w * 0.92) / span, (h * 0.8) / 64) * (an ? an.scale : 1);
    ctx.translate(w / 2 + (an ? an.dx : 0), h * 0.56 + (an ? an.bob * (h / 100) : 0)); ctx.scale(flip ? -s : s, s); ctx.translate(-(d.bladeLen / 2 - 4), 0);
    if (an) ctx.rotate(an.tilt);
    Looks.portrait(ctx, d, an ? an.t : 0, crown, an ? an.a : 0);
  }

  /* ---------------- retratos vivos: respiran, se balancean y miran al cursor ---------------- */
  const live = new Map();                                         // canvas → { id, flip, crown, kind, el, ph, pop, slam }
  function liveSet(canvas, id, flip, kind, el, crown) {
    const o = live.get(canvas) || { ph: Math.random() * 6.283, pop: 0, slam: 0 };
    Object.assign(o, { id, flip, kind, el: el || canvas, crown }); live.set(canvas, o);
    drawPortrait(canvas, id, flip, crown);
    return o;
  }
  let pointer = null;
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') pointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
  function liveLoop(ts) {
    requestAnimationFrame(liveLoop);
    if (document.hidden || FX.REDUCED) return;
    const t = ts / 1000;
    for (const [c, o] of live) {
      if (!c.isConnected) { live.delete(c); continue; }
      if (c.offsetParent === null) continue;                      // pantalla oculta
      const r = c.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue;
      const hover = o.el.matches && o.el.matches(':hover'), sel = o.kind === 'slot' || o.kind === 'champ' || (o.el.classList && (o.el.classList.contains('sel') || o.el.getAttribute('aria-checked') === 'true'));
      const sp = hover ? 2.3 : sel ? 1.5 : 1, amp = hover ? 1.15 : sel ? 0.85 : 0.5;
      let a;
      if (pointer && (o.kind === 'tile' || o.kind === 'slot')) a = Math.atan2(pointer.y - (r.top + r.height * 0.56), pointer.x - (r.left + r.width / 2));
      else a = o.kind === 'slot' ? 0 : Math.sin(t * 0.8 + o.ph) * 0.9;
      if (o.flip) a = Math.PI - a;
      o.pop = Math.max(0, o.pop - 0.06); o.slam = Math.max(0, o.slam - 0.075);
      const popS = o.pop > 0 ? Math.sin(o.pop * Math.PI) * 0.28 : 0, slamS = o.slam > 0 ? Math.pow(o.slam, 2) * 0.55 : 0;
      drawPortrait(c, o.id, o.flip, o.crown, {
        t: t * 60, a, scale: 1 + popS + slamS + (o.kind === 'champ' ? Math.sin(t * 3) * 0.03 : 0),
        bob: Math.sin(t * 2.6 * sp + o.ph) * 3.2 * amp - (o.kind === 'champ' ? Math.abs(Math.sin(t * 3.2)) * 5 : 0),
        tilt: Math.sin(t * 1.6 * sp + o.ph) * 0.07 * amp + (hover ? Math.sin(t * 9) * 0.04 : 0),
        dx: o.slam > 0.5 ? (Math.random() - 0.5) * 6 * o.slam : 0,
      });
    }
  }
  requestAnimationFrame(liveLoop);
  // el luchador «vuela» de la ficha a su hueco P1/P2 y cae con un golpe
  function flyTo(fromEl, toCanvas, id, flip, done) {
    if (FX.REDUCED || !fromEl || !toCanvas.getBoundingClientRect || !document.body.animate) { done(); return; }
    const a = fromEl.getBoundingClientRect(), b = toCanvas.getBoundingClientRect();
    const c = document.createElement('canvas'); c.width = 144; c.height = 88; drawPortrait(c, id, flip);
    c.style.cssText = 'position:fixed;left:' + a.left + 'px;top:' + a.top + 'px;width:' + a.width + 'px;height:' + a.height + 'px;pointer-events:none;z-index:55';
    document.body.appendChild(c);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), k = b.width / a.width;
    const an = c.animate([{ transform: 'translate(0,0) scale(1) rotate(0deg)' }, { transform: 'translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 60) + 'px) scale(' + (1 + k) / 2 * 1.15 + ') rotate(' + (flip ? 10 : -10) + 'deg)', offset: 0.55 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ') rotate(0deg)' }], { duration: 300, easing: 'cubic-bezier(.5,0,.6,1)' });
    an.onfinish = () => { c.remove(); done(); };
  }
  function slamSlot(i) {
    const el = $('slot' + i), o = live.get(el.querySelector('canvas'));
    if (o) o.slam = 1;
    FX.anim(el, 'slam'); FX.anim(document.querySelector('.versus .vs'), 'vs-hit');
    const [x, y] = FX.centerOf(el.querySelector('canvas')); FX.burst(x, y + 20, [CHARACTERS[state.pick[i]].color, '#ffd166', '#ffffff'], 18, 1.2);
    FX.sfx('slam');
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
      state.sel.forEach((id, i) => { const li = document.createElement('li'), n = document.createElement('i'); n.textContent = i + 1; n.style.setProperty('--c', CHARACTERS[id].color); li.append(n, CHARACTERS[id].name); if (id === state.lastAdded) li.className = 'pop-in'; ol.appendChild(li); });
      state.lastAdded = null;
      label.textContent = (state.mode === 'cup' ? 'Create tournament' : 'Create league') + (state.sel.length ? ' · ' + state.sel.length + ' ' : ' ');
      $('toFight').disabled = state.sel.length < M.min || state.sel.length > max;
    } else { label.textContent = 'Find an epic fight '; $('toFight').disabled = false; }
    state.pick.forEach((id, i) => {
      const d = CHARACTERS[id], el = $('slot' + i);
      el.style.setProperty('--c', d.color); el.style.setProperty('--glow', lighten(d.color));
      liveSet(el.querySelector('canvas'), id, i === 1, 'slot', el);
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
        liveSet(b.querySelector('canvas'), id, false, 'tile', b);
        b.onclick = () => choose(id, b);
        b.onpointerenter = (e) => { if (e.pointerType === 'mouse') FX.sfx('hover'); };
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
  const tileOf = (id) => document.querySelector('#roster .tile[data-id="' + id + '"]');
  function popTile(b, color, n) {
    if (!b) return; const o = live.get(b.querySelector('canvas')); if (o) o.pop = 1;
    FX.anim(b, 'pop'); const [x, y] = FX.centerOf(b); FX.burst(x, y, [color, '#ffffff'], n || 12, 0.8);
  }
  let busy = false;                                               // mientras gira el sorteo no se puede elegir
  function choose(id, b) {
    if (busy) return;
    b = b || tileOf(id); const col = CHARACTERS[id].color;
    if (state.mode !== 'battle') {
      const i = state.sel.indexOf(id), max = Math.min(MODE[state.mode].max, ORDER.length);
      if (i >= 0) { state.sel.splice(i, 1); FX.sfx('unselect'); FX.anim(b, 'pop'); }
      else if (state.sel.length < max) { state.sel.push(id); FX.sfx('select', state.sel.length - 1); popTile(b, col); state.lastAdded = id; }
      else { FX.sfx('nope'); FX.anim(b, 'shake'); FX.anim($('lineupHint'), 'shake'); }
      renderPick(); return;
    }
    if (state.pick.includes(id)) { state.next = state.pick.indexOf(id) === 0 ? 1 : 0; FX.sfx('tap'); popTile(b, col, 6); renderPick(); return; }
    const slot = state.next;
    state.pick[slot] = id; state.next = 1 - state.next; state.pool = [];
    FX.sfx('select', slot); popTile(b, col);
    flyTo(b, $('slot' + slot).querySelector('canvas'), id, slot === 1, () => { if (state.pick[slot] === id && !$('s-pick').hidden) slamSlot(slot); });   // la animación nunca bloquea otros toques
    renderPick();
  }
  $('slot0').onclick = () => { state.next = 0; FX.sfx('tap'); FX.anim($('slot0'), 'pop'); renderPick(); };
  $('slot1').onclick = () => { state.next = 1; FX.sfx('tap'); FX.anim($('slot1'), 'pop'); renderPick(); };
  document.querySelectorAll('.modes button').forEach((b) => { b.onclick = () => { if (state.mode === b.dataset.mode) return; state.mode = b.dataset.mode; FX.sfx('whoosh'); FX.anim(b, 'pop'); renderPick(); FX.anim($('s-pick').querySelector('.roster'), 'rise'); }; });
  // «Random»: sorteo tipo tragaperras que va frenando hasta caer en la pareja (o el grupo) final
  $('randomBtn').onclick = () => {
    if (busy) return; busy = true; FX.anim($('randomBtn'), 'spin');
    const multi = state.mode !== 'battle', delays = [40, 45, 50, 60, 70, 85, 100, 120, 150, 190];
    let final;
    if (multi) { const max = Math.min(MODE[state.mode].max, ORDER.length), k = Math.max(MODE[state.mode].min, Math.min(max, state.sel.length || 4)); final = ORDER.slice().sort(() => Math.random() - 0.5).slice(0, k); }
    else { const a = ORDER[Math.floor(Math.random() * ORDER.length)]; let b = a; while (b === a) b = ORDER[Math.floor(Math.random() * ORDER.length)]; final = [a, b]; }
    if (FX.REDUCED) delays.length = 0;
    let i = 0;
    const spin = () => {
      if (i < delays.length) {
        FX.sfx('tick', 1 + (i % 3) * 0.12);
        if (multi) { document.querySelectorAll('#roster .tile').forEach((t) => t.classList.remove('flash')); const t = document.querySelectorAll('#roster .tile')[i % ORDER.length]; if (t) t.classList.add('flash'); }
        else { [0, 1].forEach((s) => { const el = $('slot' + s), o = live.get(el.querySelector('canvas')), id = ORDER[(i * 3 + s * 5 + Math.floor(Math.random() * 3)) % ORDER.length];
          if (o) o.id = id; el.querySelector('b').textContent = CHARACTERS[id].name; el.style.setProperty('--c', CHARACTERS[id].color); el.style.setProperty('--glow', lighten(CHARACTERS[id].color)); }); }
        setTimeout(spin, delays[i++]); return;
      }
      document.querySelectorAll('#roster .tile.flash').forEach((t) => t.classList.remove('flash'));
      busy = false;
      if (multi) { state.sel = final; renderPick(); final.forEach((id, k) => setTimeout(() => { FX.sfx('select', k); popTile(tileOf(id), CHARACTERS[id].color, 8); }, k * 70)); }
      else { state.pick = final; state.pool = []; renderPick(); slamSlot(0); setTimeout(() => slamSlot(1), 120); }
    };
    spin();
  };
  $('toFight').onclick = () => { if (busy) return; FX.sfx('confirm'); if (state.mode !== 'battle') { createEvent(); return; } go('fight'); if (!state.pool.length) simulate(false); };

  /* ---------------- 2 · buscar el combate ---------------- */
  let worker = null;
  function simulate(add) {
    if (!add) state.pool = [];
    state.chosen = null; renderResults();
    const id = ++state.simId, n = 300;
    if (worker) worker.terminate();
    worker = new Worker('finder.js?v=10');
    $('simProgress').hidden = false; $('simProgress').querySelector('span').style.width = '0%';
    worker.onmessage = (e) => {
      const m = e.data; if (m.id !== id) return;
      if (m.type === 'progress') $('simProgress').querySelector('span').style.width = Math.round((m.done / m.n) * 100) + '%';
      if (m.type === 'done') { state.pool = state.pool.concat(m.fights); $('simProgress').hidden = true; state.fresh = true; renderResults(); worker.terminate(); worker = null; FX.sfx('ding'); }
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
    else if (f.clutch) t.push('Clutch power');
    else if (f.dodges >= 3) t.push(f.dodges + ' dodges');
    else if (f.freeze) t.push('Time stop');
    else if (f.combo >= 3) t.push('Combo ×' + f.combo);
    else t.push(f.powers + ' power-ups');
    return t;
  }
  const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function renderResults() {
    const box = $('results'); box.innerHTML = '';
    document.querySelectorAll('#styles button').forEach((b) => b.setAttribute('aria-checked', b.dataset.style === state.style ? 'true' : 'false'));
    const chip = $('pairChip'); chip.innerHTML = '';
    state.pick.forEach((id, i) => {
      const c = document.createElement('canvas'); c.width = 88; c.height = 56; liveSet(c, id, i === 1, 'mini');
      const s = document.createElement('span'); s.textContent = CHARACTERS[id].name; s.style.color = CHARACTERS[id].color;
      if (i === 0) { chip.append(c, s); const v = document.createElement('span'); v.textContent = 'vs'; v.style.color = 'var(--muted)'; chip.append(v); }
      else chip.append(s, c);
    });
    if (!state.pool.length) { $('toCustom').disabled = true; return; }
    const top = rank(state.style, state.pool);
    if (!state.chosen || !top.includes(state.chosen)) state.chosen = top[0] || null;
    if (!top.length) { box.innerHTML = '<p class="empty">No knockouts this time. Try Re-roll.</p>'; }
    const fresh = state.fresh; state.fresh = false;
    top.forEach((f, k) => {
      const d = CHARACTERS[state.pick[f.winner]], b = document.createElement('button');
      if (fresh) { b.classList.add('rise'); b.style.animationDelay = k * 60 + 'ms'; }
      b.type = 'button'; b.className = 'fight'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', f === state.chosen ? 'true' : 'false');
      const wide = matchMedia('(min-width: 900px)').matches;
      b.innerHTML = '<canvas width="' + (wide ? 288 : 144) + '" height="' + (wide ? 120 : 100) + '"></canvas><span class="info"><span class="who"></span><span class="tags"></span><span class="meta"></span></span><span class="dot"></span>';
      liveSet(b.querySelector('canvas'), state.pick[f.winner], f.winner === 1, 'card', b);
      const who = b.querySelector('.who'); who.textContent = d.name + ' wins'; who.style.color = d.color;
      tagsFor(f).forEach((t) => { const s = document.createElement('span'); s.textContent = t; b.querySelector('.tags').appendChild(s); });
      b.querySelector('.meta').textContent = mmss(f.secs) + ' · ' + f.hits + ' hits';
      b.onclick = () => { if (state.chosen !== f) FX.sfx('select', 1); state.chosen = f; renderResults(); const nb = box.children[top.indexOf(f)]; if (nb) { FX.anim(nb, 'pop'); const [x, y] = FX.centerOf(nb.querySelector('.dot')); FX.burst(x, y, ['#ffd166', d.color], 8, 0.6); } };
      box.appendChild(b);
    });
    $('toCustom').disabled = !state.chosen;
  }
  document.querySelectorAll('#styles button').forEach((b) => { b.onclick = () => { if (state.style !== b.dataset.style) { FX.sfx('whoosh'); FX.anim(b, 'pop'); state.fresh = true; } state.style = b.dataset.style; state.chosen = null; renderResults(); }; });
  $('reroll').onclick = () => { FX.sfx('tap'); FX.anim($('reroll'), 'spin'); simulate(true); };
  $('toCustom').onclick = () => { if (!state.chosen) return; FX.sfx('confirm'); state.origin = 'fight'; state.hookPreset = ''; state.ctaPreset = ''; track('app-fight', { style: state.style, a: state.pick[0], b: state.pick[1] }); openCustom(); };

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
    FX.sfx('confirm');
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
    FX.sfx('fanfare'); setTimeout(() => FX.confetti(['#ffd166', CHARACTERS[state.pick[0]].color, CHARACTERS[state.pick[1]].color, '#ffffff'], 90), 150);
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
      if (!evWorker) evWorker = new Worker('finder.js?v=10');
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
    state.eventFresh = 1; go('event'); renderEvent();
  }
  $('eventName').oninput = () => { if (state.event) state.event.name = $('eventName').value.trim() || (state.event.type === 'cup' ? 'Gravle Cup' : 'Gravle League'); };

  function sideEl(id, m, emptyText) {
    const el = document.createElement('div'); el.className = 'side';
    if (!id) { el.classList.add('empty'); el.textContent = emptyText; return el; }
    const c = document.createElement('canvas'); c.width = 96; c.height = 60; liveSet(c, id, false, 'mini', el);
    const n = document.createElement('span'); n.textContent = CHARACTERS[id].name; n.style.color = CHARACTERS[id].color;
    el.append(c, n);
    if (m.winner) el.classList.add(m.winner === id ? 'win' : 'lose');
    return el;
  }
  function matchEl(m, label) {
    const box = document.createElement('div'); box.className = 'match' + (m === state.justDone ? ' just' : '');
    if (state.eventFresh) { box.classList.add('rise'); box.style.animationDelay = (state.eventFresh++ - 1) * 45 + 'ms'; }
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
        const c = document.createElement('canvas'); c.width = 80; c.height = 50; liveSet(c, r.id, false, 'mini', tr);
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
    state.eventFresh = 0;
    $('champion').hidden = !champ;
    if (champ) {
      liveSet($('champion').querySelector('canvas'), champ, false, 'champ', $('champion'), true);
      $('champion').querySelector('b').textContent = CHARACTERS[champ].name; $('champion').querySelector('b').style.color = CHARACTERS[champ].color;
      $('champion').querySelector('em').textContent = ev.name;
    }
  }
  $('simEvent').onclick = async () => {
    const ev = state.event; if (!ev || ev.running) return;
    FX.sfx('confirm');
    ev.running = true; $('simEvent').disabled = true; $('eventProgress').hidden = false;
    const todo = allMatches(ev).filter((m) => !m.winner), bar = $('eventProgress').querySelector('span'), msg = $('eventProgress').querySelector('em');
    let done = 0;
    const step = async (m) => {
      msg.textContent = 'Fight ' + (done + 1) + ' of ' + todo.length + ': ' + CHARACTERS[m.a].name + ' vs ' + CHARACTERS[m.b].name;
      let f = await findFight(m.a, m.b, 120); if (!f) f = await findFight(m.a, m.b, 240);
      if (f) { m.fight = f; m.winner = f.winner === 0 ? m.a : m.b; state.justDone = m; FX.sfx('hit'); }
      done++; bar.style.width = Math.round((done / todo.length) * 100) + '%';
    };
    if (ev.type === 'cup') {
      for (const r of ev.rounds) { for (const m of r) if (!m.winner && m.a && m.b) { await step(m); propagate(ev.rounds); renderEvent(); } }
    } else {
      for (const m of ev.days.flat()) { await step(m); renderEvent(); }
    }
    ev.done = true; ev.running = false; $('eventProgress').hidden = true; $('simEvent').hidden = true; state.justDone = null;
    track('app-event-done', { type: ev.type, n: ev.ids.length }); renderEvent();
    // campeón: fanfarria, confeti y golpe de la tarjeta
    const ch = $('champion'); if (!ch.hidden) {
      ch.scrollIntoView({ behavior: FX.REDUCED ? 'auto' : 'smooth', block: 'center' });
      setTimeout(() => { FX.sfx('fanfare'); FX.anim(ch, 'champ-in'); const o = live.get(ch.querySelector('canvas')); if (o) o.slam = 1;
        const c = CHARACTERS[ev.done && (ev.type === 'cup' ? ev.rounds[ev.rounds.length - 1][0].winner : standings(ev)[0].id)]; const [x, y] = FX.centerOf(ch);
        FX.burst(x, y, ['#ffd166', c ? c.color : '#ffffff', '#ffffff'], 30, 1.6); FX.confetti(['#ffd166', c ? c.color : '#4cc9f0', '#ef476f', '#06d6a0', '#ffffff'], 140); }, 350);
    }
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
    FX.anim($(SCREENS[name]), 'enter'); if (name !== 'custom' && name !== 'done') FX.sfx('whoosh');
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
  // sonido de la app (se recuerda); toques suaves en interruptores y botones de la pantalla de personalizar
  const sndBtn = $('sndBtn');
  if (sndBtn) {
    const paint = () => { sndBtn.setAttribute('aria-pressed', String(!FX.isMuted())); sndBtn.setAttribute('aria-label', FX.isMuted() ? 'Sound off' : 'Sound on'); };
    sndBtn.onclick = () => { FX.setMuted(!FX.isMuted()); paint(); FX.sfx('tap'); }; paint();
  }
  document.querySelectorAll('.opts input[type="checkbox"]').forEach((i) => i.addEventListener('change', () => FX.sfx('tick', i.checked ? 1.2 : 0.8)));
  document.querySelectorAll('#looks .look').forEach((b) => b.addEventListener('click', () => { FX.sfx('select', 2); FX.anim(b, 'pop'); }));
  window.GravleApp = { go, state, refreshRoster, drawPortrait, track, simDefs, SCREENS, FX };
  renderPick();
  track('app-open');
})();
