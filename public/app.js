// App de Physle: cuentas, portada del día, intentos, resultado y ranking.
// El juego en sí (dibujo y animación) está en game.js.
import { firebaseConfig } from './firebase-config.js';
import { COUNTRIES } from './countries.js';
import { SKINS, TRAILS, NAME_COLORS, WELCOME_COINS, rarityOf, dailyDeal, priceOf, STREAK_SKINS } from './shop.js?v=20261227a';
import { publicRound, validPrediction, scorePoints } from './scoring.js?v=20261227a';
import { makeCard, makeStatsCard } from './card.js?v=20261227a';

const $ = (id) => document.getElementById(id);
const FB = 'https://www.gstatic.com/firebasejs/12.18.0/';
const regionName = new Intl.DisplayNames(['en'], { type: 'region' });
const flag = (cc) => cc ? String.fromCodePoint(...[...cc].map(c => 127397 + c.charCodeAt(0))) : '';
const countryName = (cc) => { try { return regionName.of(cc); } catch (e) { return cc; } };
const fmtDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtShort = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const LEVEL = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
const SITE = 'gravle.app';   // dirección que aparece al compartir
const band = (s) => s >= 80 ? 'g' : s >= 40 ? 'y' : 'r';
const squares = (sc) => sc.map(s => s >= 80 ? '🟩' : s >= 40 ? '🟨' : '🟥').join('');

/* ---------- utilidades ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('physle:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('physle:' + k, JSON.stringify(v)); } catch (e) {} },
};
const device = store.get('device') || (() => { const id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); store.set('device', id); return id; })();
// Umami (analítica sin cookies): si el script no carga (bloqueador), no pasa nada.
const track = (name, data) => { try { window.umami?.track(name, data); } catch (e) {} };
let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3800);
}
// Cambiar de pantalla como quien pasa la hoja del cuaderno: hacia delante entra por la
// derecha (portada → partida → resultado → ranking) y al volver, por la izquierda.
const PAGE = { welcome: 0, home: 0, demoHome: 0, play: 1, end: 2, warmEnd: 2, rank: 3, shop: 3, stats: 3 };
let curPage = 'home', homeEnter = true;
function show(id) {
  const prev = curPage; curPage = id;
  for (const s of ['welcome', 'warmEnd', 'home', 'demoHome', 'play', 'end', 'rank', 'shop', 'stats']) $(s).hidden = s !== id;
  window.scrollTo({ top: 0 });
  if (id === 'play') { requestAnimationFrame(() => window.PhysleGame?.fitView?.()); setTimeout(() => window.PhysleGame?.fitView?.(), 300); }   // y que se vea el botón Go si cabe
  if (id === 'home') homeEnter = true;
  window.GusWeb?.on('page', id);
  const J = window.Juice;
  if (!J || J.reduce || prev === id) return;
  const back = PAGE[id] < PAGE[prev], dx = back ? -34 : 34;
  $(id).animate([{ transform: 'translateX(' + dx + 'px) rotate(' + (back ? -0.8 : 0.8) + 'deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
  J.sfx.page();
}
// Los iconos de los experimentos entran uno a uno al llegar a la portada.
function enterHome() {
  const J = window.Juice; if (!J || J.reduce) return;
  document.querySelectorAll('#homeExps li').forEach((li, i) => li.animate([{ transform: 'translateY(12px) scale(.75)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 120 + i * 70, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' }));
}
document.querySelectorAll('dialog [data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

/* ---------- cuentas (Firebase Auth) ---------- */
let fbAuth = null, A = null, user = null;
const testUser = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('testuser');
const accountsOn = !!(firebaseConfig.apiKey || testUser);

async function initAuth() {
  if (testUser) { user = { uid: testUser, email: testUser + '@prueba', getIdToken: async () => 'test:' + testUser, test: true }; return; }
  if (!firebaseConfig.apiKey) return;
  const { initializeApp } = await import(FB + 'firebase-app.js');
  A = await import(FB + 'firebase-auth.js');
  fbAuth = A.getAuth(initializeApp(firebaseConfig));
  fbAuth.languageCode = 'en';
  await new Promise(res => {
    let first = true;
    A.onAuthStateChanged(fbAuth, (u) => { user = u; if (first) { first = false; res(); } else refresh(); });
  });
}
const AUTH_ERRORS = {
  'auth/invalid-email': 'That email address isn’t valid.',
  'auth/missing-password': 'Enter your password.',
  'auth/weak-password': 'Your password needs at least 6 characters.',
  'auth/email-already-in-use': 'There’s already an account with that email. Sign in instead.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/user-not-found': 'There’s no account with that email.',
  'auth/wrong-password': 'Wrong password.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'auth/popup-closed-by-user': 'The Google window was closed before you finished.',
  'auth/unauthorized-domain': 'Sign-in isn’t enabled for this web address yet. Add it to Firebase’s authorized domains.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
};
const authMsg = (e) => AUTH_ERRORS[e.code] || 'That didn’t work. Please try again.';

/* ---------- de dónde llega cada visita ----------
   Se deduce una vez por sesión (?ref=, reto de un vídeo o la web de la que viene) y viaja como
   una etiqueta («youtube», «direct»…). El servidor solo suma contadores por día. */
const SRC = (() => {
  try { const k = sessionStorage.getItem('gravle:src'); if (k) return k; } catch (e) {}
  const q = new URLSearchParams(location.search), ref = (q.get('ref') || q.get('source') || q.get('utm_source') || '').toLowerCase();
  let h = ''; try { h = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
  const known = { youtube: 1, yt: 'youtube', tiktok: 1, instagram: 1, ig: 'instagram', x: 1, twitter: 'x', reddit: 1, push: 1, app: 1, directory: 1 };
  let s = known[ref] === 1 ? ref : known[ref] || '';
  if (!s && q.get('vs')) s = 'friend';
  if (!s && q.get('v')) s = 'video';
  if (!s && h && !h.endsWith('gravle.app')) s = /youtu/.test(h) ? 'youtube' : /tiktok/.test(h) ? 'tiktok' : /instagram/.test(h) ? 'instagram' : /(^|\.)(t\.co|x\.com|twitter\.com)$/.test(h) ? 'x' : /reddit/.test(h) ? 'reddit' : /google|bing|duckduckgo/.test(h) ? 'google' : /playlin|dles|mydles|dailydle/.test(h) ? 'directory' : 'other';
  s = s || 'direct';
  try { sessionStorage.setItem('gravle:src', s); sessionStorage.setItem('gravle:newvisit', '1'); } catch (e) {}
  return s;
})();
function hit(kind, key) { try { fetch('/api/hit', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-src': SRC }, body: JSON.stringify({ kind, key }) }).catch(() => {}); } catch (e) {} }
try { if (sessionStorage.getItem('gravle:newvisit')) { sessionStorage.removeItem('gravle:newvisit'); hit('visit'); } } catch (e) {}

/* ---------- API ---------- */
// Ninguna petición espera para siempre: a los `timeout` ms se corta y se avisa.
// Los fallos de red llevan `retry = true` para poder reintentar sin riesgo.
const NET_MSG = 'Connection problem. Tap again to retry.';
async function api(path, { method = 'GET', body, timeout = 10000 } = {}) {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const headers = { 'x-device': device, 'x-src': SRC };
    if (body) headers['content-type'] = 'application/json';
    if (user) headers.authorization = 'Bearer ' + await Promise.race([
      user.getIdToken(),
      new Promise((_, rej) => ctrl.signal.addEventListener('abort', () => rej(new Error('timeout')))),
    ]);
    let res;
    try { res = await fetch(path, { method, headers, body: body && JSON.stringify(body), signal: ctrl.signal }); }
    catch (e) { const err = new Error(NET_MSG); err.retry = true; throw err; }
    const data = await res.json().catch(() => null);
    if (!data) { const err = new Error(NET_MSG); err.retry = true; throw err; }
    if (!res.ok) { const err = new Error(data.error || NET_MSG); err.retry = res.status >= 500; throw err; }
    return data;
  } catch (e) {
    if (e.message === 'timeout' || e.name === 'AbortError') { const err = new Error(NET_MSG); err.retry = true; throw err; }
    throw e;
  } finally { clearTimeout(timer); }
}

/* ---------- portada ---------- */
let today = null, resetAt = 0;
async function refresh() {
  try {
    today = await api('/api/today');
  } catch (e) {
    $('dayLabel').textContent = 'Offline';
    $('homeNote').textContent = e.message;
    return;
  }
  resetAt = Date.now() + today.resetIn * 1000;
  renderAccount(); renderHome(); tick();
  queueUnlocks(); if (!$('home').hidden) setTimeout(showUnlocks, 900);
  if (user && today.user && !today.user.profile && !$('profileDlg').open && !store.get('skipProfile:' + user.uid)) openProfile(true);
}
const skinOf = (id) => (SKINS.find(x => x.id === id) || SKINS[0]).look;
const colorOf = (id) => NAME_COLORS.find(x => x.id === id) || NAME_COLORS[0];
const trailOf = (id) => (TRAILS.find(x => x.id === id) || TRAILS[0]).look;
function paintName(el, colorId) {
  const c = colorOf(colorId);
  el.classList.remove('rainbow', 'nc-fire', 'nc-ice');
  if (c.css === 'rainbow') el.classList.add('rainbow');
  else if (c.css.startsWith('class:')) el.classList.add(c.css.slice(6));
  el.style.cssText = c.css && c.css !== 'rainbow' && !c.css.startsWith('class:') ? c.css : '';
}
function renderAccount() {
  const p = today?.user?.profile;
  $('coinsBtn').hidden = !p; if (p) $('coinsN').textContent = p.coins;
  window.PhysleGame.setSkin(skinOf(p?.skin)); window.PhysleGame.setTrail(trailOf(p?.trail));
  $('acctAv').textContent = p ? flag(p.country) || p.nickname[0] : user ? (user.email || '?')[0].toUpperCase() : '?';
  $('acctName').textContent = p ? p.nickname : user ? 'Finish your profile' : accountsOn ? 'Sign up' : 'Sign in';
  const guest = accountsOn && !user;
  $('acctBtn').classList.toggle('cta', guest);
  if ($('joinCard')) $('joinCard').hidden = !guest;
  if (!guest && $('endJoin')) $('endJoin').hidden = true;
}
function renderHome() {
  const d = today.day, list = today.attempts, done = list.filter(a => a.finished);
  $('dayLabel').textContent = 'Gravle #' + d.n + ' · ' + fmtDay.format(new Date(d.date + 'T12:00:00'));
  const lv = $('levelLabel'); lv.hidden = false; lv.textContent = LEVEL[d.level]; lv.className = 'badge l' + d.level;
  const best = done.length ? Math.max(...done.map(a => a.total)) : null;
  $('homeTitle').textContent = !list.length ? 'Today’s challenge' : best != null ? 'Your best today: ' + best : 'You have an attempt in progress';
  const tries = $('tries'); tries.innerHTML = '';
  // Los intentos se muestran en el orden en que se jugaron; el reto A es el común.
  // Antes de jugar no se enseñan (en la portada, lo único importante es el botón de jugar).
  const usedA = list.some(x => x.set === 'A');
  tries.hidden = !list.length;
  if (list.length) for (let i = 1; i <= Math.max(today.max, list.length); i++) {
    const a = list[i - 1], row = document.createElement('div');
    row.className = 'try' + (a && a.finished && a.total === best ? ' best' : '') + (!a ? ' free' : '');
    const shared = a ? a.set === 'A' : (!usedA && i === list.length + 1);
    const label = 'Attempt ' + i + ' · ' + (shared ? 'shared' : 'new games');
    const state = !a ? 'Available' : a.finished ? squares(a.scores) : 'In progress (' + a.round + '/5)';
    row.innerHTML = '<span class="k"></span><b></b><span class="st"></span>';
    row.children[0].textContent = label; row.children[1].textContent = a && a.finished ? a.total : a ? '…' : '—'; row.children[2].textContent = state;
    tries.appendChild(row);
  }
  const open = list.find(a => !a.finished), btn = $('playBtn');
  // los iconos muestran los experimentos del intento que toca (el A es el común; el B, los otros cinco)
  const nextSet = open ? open.set : !usedA ? 'A' : 'B';
  renderExps(d.games?.[nextSet] || d.games?.A);
  btn.disabled = false;
  if (open) setPlay('Continue attempt ' + (list.indexOf(open) + 1), 'Round ' + Math.min(5, open.round + 1) + ' of 5');
  else if (list.length >= today.max) { setPlay('All done for today', 'New experiments tomorrow'); btn.disabled = true; }
  else if (list.length) setPlay('Play attempt 2', '5 different experiments · your best one counts');
  else setPlay('Play', '5 puzzles · 2 minutes');
  const note = $('homeNote');
  const p = today.user?.profile;
  if (!accountsOn) note.textContent = 'Leaderboards are coming very soon.';
  else if (!user) note.textContent = '';
  else if (!p) note.innerHTML = 'Finish your profile to appear on the leaderboard. <button class="link" type="button" id="noteProfile">Do it now</button>';
  else note.innerHTML = 'Playing as <b></b> ' + flag(p.country) + '. Your best attempt of the day counts.';
  if (p && note.querySelector('b')) note.querySelector('b').textContent = p.nickname;
  $('noteLogin')?.addEventListener('click', openAuth);
  $('noteProfile')?.addEventListener('click', () => openProfile(true));
  renderHomeStreak();
  savedFx();
  renderVs();
  if (homeEnter && !$('home').hidden) { homeEnter = false; enterHome(); }
  // Baldosas: clasificación y tienda siempre; con cuenta, tus estadísticas; sin ella, cómo se juega.
  $('homeStats').hidden = !p; $('homeHow').hidden = !!p;
  $('shopSub').textContent = p ? p.coins.toLocaleString('en') + ' coins to spend' : 'Marbles & trails';
  const sn = streakCount();
  $('statsSub').textContent = sn ? sn + '-day streak 🔥' : 'Your progress';
}
// Sin cuenta, al acabar: un podio grande con el puesto en el que estarías y el botón de Google.
function paintPodJoin(r) {
  const w = r.rank?.would, head = $('pjHead'), sub = $('pjSub'), ball = $('endJoin').querySelector('.pj-ball');
  const good = w && (w.pos <= 3 || w.pos <= w.of / 2);
  head.textContent = !w ? (r.total >= 300 ? 'Great run!' : 'Join the leaderboard') : w.pos <= 3 ? 'You’d be #' + w.pos + ' today! 🏆' : good ? 'You’d be #' + w.pos + ' of ' + w.of + ' today' : 'Join today’s leaderboard';
  sub.textContent = (w && !good && w.of > 2 ? (w.of - 1) + ' players are already competing. ' : '') + 'Sign up now and your ' + r.total + ' points count for today. It’s free and takes 10 seconds.';
  const [x, y] = w?.pos === 2 ? [55, 72] : w?.pos === 3 ? [165, 80] : [110, 56];
  ball.setAttribute('cx', x); ball.setAttribute('cy', y); ball.nextElementSibling.setAttribute('cx', x - 4); ball.nextElementSibling.setAttribute('cy', y - 4);
  track('podjoin_view', { pos: w?.pos || 0 });
}
// Lo mismo en la pantalla final (segundo intento).
function setAgain(text, sub) { $('againTxt').textContent = text; $('againSub').textContent = sub; }
// El botón grande de jugar: texto y una línea debajo.
function setPlay(text, sub) { $('playTxt').textContent = text; if (sub != null) $('playSub').textContent = sub; }
// Cuenta atrás hasta el próximo Gravle: se mueve cada segundo en la portada y en
// la pantalla final (allí con dígitos que giran al cambiar).
const hms = (s) => [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(v => String(v).padStart(2, '0'));
function tick() {
  if (!resetAt) return;
  const s = Math.max(0, Math.round((resetAt - Date.now()) / 1000));
  if (s === 0) { resetAt = 0; refresh(); return; }
  const p = hms(s);
  $('next').textContent = 'Next challenge in ' + p.join(':');
  if (!$('end').hidden && !$('streakBox').hidden) paintClock(p.join(''));
}
setInterval(tick, 1000);
let clockPrev = '';
function paintClock(str) {
  const el = $('endClock');
  if (el.children.length !== 8) { el.innerHTML = '<i></i><i></i><u>:</u><i></i><i></i><u>:</u><i></i><i></i>'; clockPrev = ''; }
  const ds = el.querySelectorAll('i'), J = window.Juice;
  for (let k = 0; k < 6; k++) if (str[k] !== clockPrev[k]) {
    ds[k].textContent = str[k];
    if (clockPrev && J && !J.reduce) ds[k].animate([{ transform: 'rotateX(90deg)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' });
  }
  clockPrev = str;
}

// Racha: días seguidos con al menos un intento terminado (guardada en este dispositivo).
// Si hoy aún no has jugado, cuenta hasta ayer: la racha sigue viva pero en peligro.
function streakCount(date = today.day.date) {
  const played = store.get('played', {});
  let n = 0, t = Date.parse(date + 'T12:00:00Z');
  if (!played[date]) t -= 864e5;
  while (played[new Date(t).toISOString().slice(0, 10)]) { n++; t -= 864e5; }
  // Con cuenta manda la racha del servidor (cuenta en cualquier dispositivo y respeta los protectores).
  const s = today?.streak;
  if (s && today.day.date === date) n = Math.max(n, s.n + (!s.today && played[date] ? 1 : 0));
  return n;
}
function streakText() { const n = streakCount(); return n ? '🔥 ' + n + '-day streak' : ''; }
// Hitos: solo en estos días hay celebración grande, para que no se gaste.
const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];
const nextMilestone = (n) => MILESTONES.find(m => m > n) || (Math.floor(n / 100) + 1) * 100;
// La llama crece con la racha y cambia de color: naranja, más grande a partir de 7, azul-violeta desde 30.
const flameTier = (n) => n >= 30 ? 3 : n >= 7 ? 2 : 1;
function renderHomeStreak() {
  const el = $('streak'), n = streakCount(), atRisk = n > 0 && !store.get('played', {})[today.day.date] && !today.streak?.today;
  el.innerHTML = '';
  if (!n) return;
  const f = document.createElement('span'); f.className = 'flame sm' + (atRisk ? ' risk' : ''); f.dataset.tier = flameTier(n); f.setAttribute('aria-hidden', 'true');
  const t = document.createElement('span'); t.textContent = n + '-day streak' + (atRisk ? ' · play today to keep it' : '');
  el.append(f, t);
  const fz = today.streak?.freezes || 0;
  if (fz) { const z = document.createElement('span'); z.className = 'fzpill'; z.title = fz + ' streak freeze' + (fz > 1 ? 's' : '') + ' equipped'; z.textContent = '❄️×' + fz; el.appendChild(z); }
}
// El protector de racha ha salvado la racha: se avisa una vez, con hielo que estalla.
function savedFx() {
  const s = today?.streak, key = 'saved:' + today?.day?.date;
  if (s?.saved) store.set(key, s.saved);
  const k = store.get(key, 0); if (!k || store.get(key + ':seen')) return;
  store.set(key + ':seen', true);
  const n = streakCount(), card = document.createElement('div'); card.className = 'savedcard'; card.setAttribute('role', 'status');
  card.innerHTML = '<span class="icecube" aria-hidden="true"></span><div><b>Streak saved!</b><p></p></div><button class="link" type="button">OK</button>';
  card.querySelector('p').textContent = 'Your streak freeze covered ' + (k > 1 ? 'the ' + k + ' days you missed' : 'yesterday') + '. Your ' + n + '-day streak lives on. Play today to keep it going!';
  card.querySelector('button').addEventListener('click', () => card.remove());
  $('home').insertBefore(card, $('home').children[1]);
  const J = window.Juice; if (!J || J.reduce) return;
  card.animate([{ transform: 'scale(.6) rotate(-4deg)', opacity: 0 }, { transform: 'scale(1.05) rotate(1deg)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 300, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' });
  setTimeout(() => {
    const b = card.querySelector('.icecube').getBoundingClientRect();
    J.sfx.ding(); J.sfx.streak(); J.buzz([15, 40, 15]);
    J.confetti(b.left + b.width / 2, b.top + b.height / 2, { n: 70, power: 0.8, colors: ['#bfe9ff', '#7fd8ff', '#ffffff', '#4aa8e0'] });
  }, 650);
}
// Estrellas: 1 con el 30 %, 2 con el 60 % y 3 con el 84 % de los puntos (150 / 300 / 420 de 500).
const starsOf = (total, max) => [0.3, 0.6, 0.84].filter(k => total >= k * max).length;
const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.85 5.95 6.55.85-4.8 4.55 1.2 6.5L12 17.3l-5.8 3.15 1.2-6.5L2.6 9.4l6.55-.85z" stroke-linejoin="round"/></svg>';

/* ---------- jugar ---------- */
$('playBtn').addEventListener('click', maybeGate);
$('again').addEventListener('click', maybeGate);
// Antes de empezar un intento sin cuenta se ofrece registrarse (una vez al día).
let lastEndDemo = false;
function maybeGate() {
  if (lastEndDemo && !$('end').hidden && !lastResult?.attempt.video) { startDemo(); return; }
  const open = today?.attempts?.some(a => !a.finished);
  const key = 'guestOk:' + (today?.day?.date || '');
  // La primera partida nunca se interrumpe con el registro: se ofrece al terminarla.
  const veteran = Object.keys(store.get('played', {})).length > 0;
  if (accountsOn && !user && !open && !store.get(key) && $('guestDlg') && veteran) { $('guestDlg').showModal(); return; }
  startAttempt();
}
$('guestPlay')?.addEventListener('click', () => { store.set('guestOk:' + (today?.day?.date || ''), 1); $('guestDlg').close(); startAttempt(); });
async function startAttempt() {
  let st;
  try { st = await api('/api/attempt', { method: 'POST' }); } catch (e) { toast(e.message); refresh(); return; }
  $('playLabel').textContent = 'Gravle #' + st.day.n + ' · attempt ' + (st.attempt.index || st.attempt.num) + (st.ranked ? ' · counts for the leaderboard' : '');
  show('play');
  vsTally = [0, 0];
  if (vsActive() && st.attempt.set === 'A') track('challenge_accept', { score: vs.total });
  track('game_start', { attempt: st.attempt.index || st.attempt.num, ranked: !!st.ranked, signed_in: !!user });
  window.PhysleGame.play(st, {
    // Si falla la red se reintenta una vez sola: el servidor no puntúa dos veces la misma ronda.
    submit: async (round, prediction) => {
      const send = () => api('/api/attempt/' + st.attempt.id + '/round', { method: 'POST', body: { round, prediction } });
      let res;
      try { res = await send(); }
      catch (e) { if (!e.retry) throw e; await new Promise(r => setTimeout(r, 800)); res = await send(); }
      return vsRound(st, round, res);
    },
    error: (msg) => toast(msg),
    done: showEnd,
  });
}
let lastResult = null;
const starLine = (k) => k ? '  ' + '⭐'.repeat(k) : '';
// Sello de día perfecto: «PERFECT» con la puntuación máxima, «FLAWLESS» si las cinco rondas son verdes (≥80).
function stampOf(r) {
  const max = r.scores.length * 100;
  if (r.total >= max) return { stamp: 'PERFECT', stampSub: max + ' / ' + max };
  if (r.scores.every(s => s >= 80)) return { stamp: 'FLAWLESS', stampSub: 'ALL ' + r.scores.length + ' GREEN' };
  return { stamp: '', stampSub: '' };
}
function placeStamp(st) {
  const el = document.createElement('div'); el.className = 'stamp' + (st.stamp === 'PERFECT' ? ' gold' : '');
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', st.stamp + ' stamp');
  el.innerHTML = '<b></b><small></small>'; el.firstChild.textContent = st.stamp; el.lastChild.textContent = st.stampSub;
  $('end').appendChild(el); return el;
}
// El sello cae sobre la hoja: golpe seco, temblor, salpicadura de tinta y confeti de papel.
function stampFx(st) {
  const J = window.Juice, el = placeStamp(st);
  el.animate([{ transform: 'rotate(-11deg) scale(2.8)', opacity: 0 }, { transform: 'rotate(-11deg) scale(.94)', opacity: 1, offset: 0.6 }, { transform: 'rotate(-11deg) scale(1)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.55,0,.75,.2)' });
  setTimeout(() => {
    J.sfx.stamp(); J.buzz(40); J.shake($('end'), 6, 320);
    const b = el.getBoundingClientRect(), ink = getComputedStyle(el).color;
    J.dust(b.left + b.width / 2, b.bottom - 4, { colors: [ink], n: 26, power: 0.8, ring: ink });
    J.confetti(b.left + b.width / 2, b.top + b.height / 2, { n: 60, power: 0.8 });
  }, 230);
}
// Juice de la pantalla final: total que rueda, filas que entran una a una y
// celebración según la nota (fanfarria y confeti triple solo con 500/500).
// Orden: total que rueda → estrellas una a una → celebración según la nota → racha.
let endRun = 0;
function endFx(r, st) {
  const J = window.Juice, run = ++endRun;
  const max = r.scores.length * 100, t = r.total, num = $('totalN'), stars = [...$('stars').children];
  const calm = !J || J.reduce;
  const wait = (ms) => new Promise(res => setTimeout(res, calm ? 0 : ms));
  const alive = () => run === endRun && !$('end').hidden;
  if (calm) { num.textContent = t; stars.forEach((s, i) => s.classList.toggle('on', i < st.stars)); paintStreak(st, st.n); if (st.stamp) placeStamp(st); return; }
  [...$('rows').children].forEach((d, i) => d.animate([{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 200 + i * 110, easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'backwards' }));
  J.roll(num, t, { ms: 1100 }).then(async () => {
    for (let i = 0; i < st.stars; i++) {
      await wait(i ? 320 : 150); if (!alive()) return;
      const s = stars[i]; s.classList.add('on'); J.sfx.star(i); J.buzz(12);
      s.animate([{ transform: 'scale(2.6) rotate(-35deg)', opacity: 0 }, { transform: 'scale(.85) rotate(8deg)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(.3,1.4,.5,1)' });
      const b = s.getBoundingClientRect();
      J.confetti(b.left + b.width / 2, b.top + b.height / 2, { n: 22, power: 0.5, colors: [J.palette()[2], J.palette()[0]] });
    }
    await wait(st.stars ? 350 : 100); if (!alive()) return;
    const b = num.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    if (t >= max) {
      J.sfx.fanfare(); J.buzz([30, 40, 30, 40, 60]);
      [0, 300, 600].forEach((d, i) => setTimeout(() => J.confetti(innerWidth * (0.2 + 0.3 * i), innerHeight * 0.75, { n: 120, power: 1.25 }), d));
    } else if (st.stars === 3) { J.sfx.good(5, true); J.confetti(x, y, { n: 110 }); }
    else if (st.stars === 2) { J.sfx.ok(); J.confetti(x, y, { n: 40, power: 0.7 }); }
    if (st.stamp) { await wait(t >= max ? 650 : 300); if (!alive()) return; stampFx(st); }
    if (!st.show) return;
    await wait(t >= max ? 1100 : 650); if (!alive()) return;
    streakFx(st);
    if (st.rank && st.rank.passed > 0) { await wait(st.firstToday ? 1300 : 300); if (!alive()) return; passedFx(st.rank); }
  });
}
// Dónde quedas hoy: percentil entre todos los jugadores y, con perfil, tu puesto del ranking.
function renderRank(k) {
  const el = $('rankLine'); el.innerHTML = '';
  if (!k || (k.top == null && k.pos == null)) { el.hidden = true; return; }
  el.hidden = false;
  const chip = (txt, cls) => { const c = document.createElement('span'); c.className = 'rchip ' + (cls || ''); c.textContent = txt; el.appendChild(c); return c; };
  if (k.top != null) chip('Top ' + k.top + '% today', k.top <= 10 ? 'hot' : '');
  if (k.pos != null) chip('#' + k.pos + ' of ' + k.ranked + ' on the leaderboard');
  if (k.passed > 0) chip('↑ passed ' + k.passed, 'up');
}
// Aviso que sube desde abajo: «You passed N players» con el número rodando.
function passedFx(k) {
  const J = window.Juice; if (!J) return;
  document.querySelector('.passup')?.remove();
  const el = document.createElement('div'); el.className = 'passup'; el.setAttribute('role', 'status');
  el.innerHTML = '<span class="arrow" aria-hidden="true">↑</span><span>You passed <b>0</b> players · now <b></b></span>';
  el.querySelectorAll('b')[1].textContent = '#' + k.pos;
  document.body.appendChild(el);
  el.animate([{ transform: 'translate(-50%, 140%)' }, { transform: 'translate(-50%, -8%)', offset: 0.7 }, { transform: 'translate(-50%, 0)' }], { duration: 420, easing: 'ease-out', fill: 'forwards' });
  J.roll(el.querySelector('b'), k.passed, { ms: 900 }).then(() => { J.sfx.good(3); J.buzz(20); });
  setTimeout(() => { const a = el.animate([{ transform: 'translate(-50%, 0)' }, { transform: 'translate(-50%, 160%)' }], { duration: 320, easing: 'ease-in', fill: 'forwards' }); a.onfinish = () => el.remove(); }, 3600);
}
// Pinta el bloque de racha con el número indicado (antes y después de sumar el día de hoy).
function paintStreak(st, n) {
  $('streakN').textContent = n;
  const f = $('flame'); f.dataset.tier = flameTier(n); f.classList.toggle('off', n === 0);
  const sub = $('streakSub');
  if (n === 0) sub.textContent = 'Finish today to start one';
  else if (!st.firstToday) sub.textContent = 'Come back tomorrow to keep it going';
  else if (st.milestone) sub.textContent = 'Next goal: ' + nextMilestone(n) + ' days';
  else if (n === 1) sub.textContent = 'Streak started. Come back tomorrow!';
  else sub.textContent = 'Next goal: ' + nextMilestone(n) + ' days';
  // protectores: cuántos llevas, o una pista para conseguirlos si la racha ya vale algo
  const nx = STREAK_SKINS.find(x => x.streak > n);
  if (n > 0 && !today?.user?.profile) sub.textContent = 'Sign up to collect exclusive streak marbles 🔥';
  else if (nx && n > 0) sub.textContent = (nx.streak - n === 1 ? '1 more day' : (nx.streak - n) + ' more days') + ' to unlock the ' + nx.name + ' marble';
  const fz = today?.streak?.freezes || 0;
  if (n > 0 && fz) sub.textContent += ' · ❄️×' + fz;
  else if (n >= 3 && today?.streak && today.user?.profile) sub.textContent += ' · Protect it with a streak freeze in the shop';
}
function streakFx(st) {
  const J = window.Juice, box = $('streakBox'), wrap = $('flameWrap');
  if (!st.firstToday) return;
  J.roll($('streakN'), st.n, { from: st.n - 1, ms: 450, ticks: false }).then(() => paintStreak(st, st.n));
  wrap.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.9) translateY(-6px)', offset: 0.35 }, { transform: 'scale(.9)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 700, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  setTimeout(() => { $('flame').dataset.tier = flameTier(st.n); }, 250);
  J.sfx.streak(); J.buzz(st.milestone ? [20, 30, 20, 30, 50] : 20);
  const b = wrap.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, pal = J.palette();
  J.confetti(x, y, { n: st.milestone ? 80 : 26, power: st.milestone ? 0.9 : 0.55, colors: st.n >= 30 ? [pal[1], pal[3], pal[2]] : [pal[0], pal[2]] });
  if (st.milestone) {
    setTimeout(() => (st.n >= 7 ? J.sfx.fanfare() : J.sfx.good(3, true)), 250);
    const m = document.createElement('div'); m.className = 'milestone'; m.textContent = st.n + '-DAY MILESTONE';
    box.querySelector('.milestone')?.remove(); box.appendChild(m); box.classList.add('has-milestone');
    m.animate([{ transform: 'translate(-50%, 0) scale(2.4) rotate(-10deg)', opacity: 0 }, { transform: 'translate(-50%, 0) scale(.92) rotate(-3deg)', opacity: 1, offset: 0.6 }, { transform: 'translate(-50%, 0) rotate(-4deg)', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'both' });
  }
}
async function showEnd(r) {
  show('end'); lastResult = r;
  const isDemo = !!r.attempt.demo;
  track(isDemo ? 'lab_complete' : 'game_complete', { score: r.total, attempt: r.attempt.index || r.attempt.num, signed_in: !!user });
  const firstToday = !isDemo && !store.get('played', {})[r.day.date];
  if (!isDemo) { const played = store.get('played', {}); played[r.day.date] = Math.max(played[r.day.date] || 0, r.total); store.set('played', played); }
  window.GusWeb?.on('end', r.total / (r.scores.length * 100));
  const max = r.scores.length * 100, nStars = starsOf(r.total, max), sn = isDemo ? 0 : streakCount(r.day.date);
  const st = { show: !isDemo, n: sn, firstToday, stars: nStars, milestone: firstToday && MILESTONES.includes(sn), ...stampOf(r) };
  $('end').querySelector('.stamp')?.remove();
  st.rank = r.rank || null; renderRank(st.rank);
  $('stars').innerHTML = STAR_SVG.repeat(3); $('stars').setAttribute('aria-label', nStars + ' of 3 stars');
  $('streakBox').hidden = isDemo; $('streakBox').querySelector('.milestone')?.remove(); $('streakBox').classList.remove('has-milestone');
  if (!isDemo) { paintStreak({ ...st, milestone: false }, firstToday ? Math.max(0, sn - 1) : sn); clockPrev = ''; tick(); }
  $('endLabel').textContent = 'Gravle #' + r.day.n + ' · attempt ' + (r.attempt.index || r.attempt.num);
  $('total').firstChild.textContent = r.total; $('total').lastChild.textContent = ' / ' + r.scores.length * 100;
  $('endNote').textContent = r.total >= 420 ? 'You think like a physicist.' : r.total >= 300 ? 'Good eye. Can you beat it?' : 'Physics shows no mercy. Time for a rematch.';
  const rows = $('rows'); rows.innerHTML = '';
  r.scores.forEach((s, i) => {
    const d = document.createElement('div'); d.className = 'row';
    d.innerHTML = '<span class="sq" style="background:var(--' + ({ g: 'good', y: 'warn', r: 'bad' })[band(s)] + ')"></span><span></span><b>' + s + '</b>';
    d.children[1].textContent = (i + 1) + '. ' + window.PhysleGame.TYPE_NAME[r.types[i]] + (r.details[i] ? ' · ' + r.details[i] : '');
    rows.appendChild(d);
  });
  endFx(r, st);
  const earned = $('earned');
  if (r.coins) { earned.hidden = false; earned.innerHTML = '<span class="coin" aria-hidden="true"></span><span></span>'; earned.lastChild.textContent = '+' + r.coins.earned + ' coins · you now have ' + r.coins.balance; }
  else earned.hidden = true;
  if ($('endJoin')) $('endJoin').hidden = !(accountsOn && !user);
  if (accountsOn && !user && !r.attempt.demo) paintPodJoin(r);
  lastEndDemo = isDemo;
  $('vsEnd').hidden = true; $('challengeBtn').hidden = true; renderRemind(isDemo); renderClipBtn(r);
  if (isDemo) {
    $('endLabel').textContent = 'Lab · ' + LEVEL[r.day.level] + ' · ' + r.scores.length + (r.scores.length === 1 ? ' experiment' : ' experiments');
    if ($('endJoin')) $('endJoin').hidden = true;
    $('again').hidden = false; setAgain('Play again', 'New maps, same experiments');
    if (r.attempt.video) {                               // reto de un vídeo: de aquí, al de hoy
      $('endLabel').textContent = 'Video challenge #' + r.attempt.video; setAgain('Play today’s 5', 'New experiments every day');
      $('share').textContent = 'Gravle · video #' + r.attempt.video + '  ' + r.total + '/100\n' + SITE; return;
    }
    $('share').textContent = 'Gravle · lab  ' + r.total + '/' + r.scores.length * 100 + starLine(nStars) + '\n' + squares(r.scores) + '\n' + SITE + '/?lab';
    return;
  }
  await refresh();
  renderVsEnd(r);
  setTimeout(() => { if (!$('end').hidden) showUnlocks(); }, 3600);
  pushState().then(() => renderRemind(false));
  $('challengeBtn').hidden = !today.attempts.some(a => a.set === 'A' && a.finished);
  const left = today.max - today.attempts.length;
  $('again').hidden = left <= 0;
  if (left > 0) setAgain('Second attempt', '5 new experiments · best one counts');
  const pf = today.user?.profile; $('endShopSub').textContent = pf ? pf.coins.toLocaleString('en') + ' coins to spend' : 'Marbles & trails';
  const streak = streakText();
  $('share').textContent = 'Gravle #' + r.day.n + ((r.attempt.index || r.attempt.num) > 1 ? ' (attempt ' + (r.attempt.index || r.attempt.num) + ')' : '') + '  ' + r.total + '/500' + starLine(nStars) + '\n' + squares(r.scores) + (streak ? '\n' + streak : '') + '\n' + SITE;
}
$('copy').addEventListener('click', () => {
  const txt = $('share').textContent, btn = $('copy');
  track('share_copy');
  const done = () => { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy result'; }, 1600); };
  const fallback = () => { const sel = getSelection(), rg = document.createRange(); rg.selectNodeContents($('share')); sel.removeAllRanges(); sel.addRange(rg); btn.textContent = 'Text selected: copy it'; };
  try { navigator.clipboard.writeText(txt).then(done, fallback); } catch (e) { fallback(); }
});
// Compartir la tarjeta como imagen: en el móvil abre el menú de compartir
// (WhatsApp, Instagram, TikTok…); en el ordenador la descarga.
$('shareImg').addEventListener('click', async () => {
  const r = lastResult, btn = $('shareImg'); if (!r) return;
  btn.disabled = true; btn.textContent = 'Making image…';
  track('share_image');
  try {
    const host = SITE;
    const blob = await makeCard({
      title: r.attempt.demo ? 'Gravle · lab' : 'Gravle #' + r.day.n + ((r.attempt.index || r.attempt.num) > 1 ? ' · attempt ' + (r.attempt.index || r.attempt.num) : ''),
      sub: fmtDay.format(new Date(r.day.date + 'T12:00:00')) + ' · ' + LEVEL[r.day.level],
      total: r.total, scores: r.scores, names: r.types.map(t => window.PhysleGame.TYPE_NAME[t]),
      icons: r.types.map(t => (ICONS[t] || '').replace(/<\/svg>[\s\S]*$/, '</svg>')),
      streak: r.attempt.demo ? '' : streakText(), host, stars: starsOf(r.total, r.scores.length * 100), ...stampOf(r),
    });
    const file = new File([blob], 'gravle-' + (r.day.n || 'demo') + '.png', { type: 'image/png' });
    const text = $('share').textContent;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text }); } catch (e) { if (e.name !== 'AbortError') throw e; }
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Image saved. Share it wherever you like!');
    }
  } catch (e) { console.error(e); toast('Couldn’t create the image. Try “Copy result” instead.'); }
  btn.disabled = false; btn.textContent = 'Share image';
});
$('endHome').addEventListener('click', () => { if (lastEndDemo && !lastResult?.attempt.video) { show('demoHome'); labLooks(); return; } show('home'); refresh(); });

/* ---------- «Share your fail»: vídeo de una tirada (clip.js) ---------- */
let clipJob = null, clipOut = null, clipRound = 0;
const clipShots = () => (lastResult?.shots || []).map((s, i) => (s ? { s, i } : null)).filter(Boolean);
function renderClipBtn(r) {
  const list = (r.shots || []).filter(Boolean), ok = !!list.length && !!window.GravleClip?.supported();
  $('clipBtn').hidden = !ok; if (!ok) return;
  $('clipTxt').textContent = Math.min(...list.map(s => s.pts)) < 80 ? 'Share your fail' : 'Share your best shot';
}
$('clipBtn').addEventListener('click', () => {
  const list = clipShots(); if (!list.length) return;
  // Lo gracioso es el peor fallo; si todo fue bien, la mejor tirada.
  const worst = list.reduce((a, b) => (b.s.pts < a.s.pts ? b : a)), best = list.reduce((a, b) => (b.s.pts > a.s.pts ? b : a));
  const first = worst.s.pts < 80 ? worst : best;
  $('clipTitle').textContent = $('clipTxt').textContent;
  const box = $('clipRounds'); box.innerHTML = ''; box.hidden = list.length < 2;
  for (const { s, i } of list) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.round = i;
    b.innerHTML = '<span class="sq ' + band(s.pts) + '"></span><span></span>'; b.lastChild.textContent = (i + 1) + ' · ' + s.pts;
    b.setAttribute('aria-label', 'Round ' + (i + 1) + ', ' + window.PhysleGame.TYPE_NAME[s.pub.type] + ', ' + s.pts + ' points');
    b.addEventListener('click', () => makeClip(i)); box.appendChild(b);
  }
  window.Juice?.ctx(); $('clipDlg').showModal(); track('clip_open'); makeClip(first.i);
});
async function makeClip(i) {
  if (clipJob) { clipJob.stop(); await clipJob.done.catch(() => {}); }
  if (!$('clipDlg').open) return;
  clipRound = i; clipOut = null;
  const shot = lastResult.shots[i], stat = $('clipStat'), full = lastResult.day;
  document.querySelectorAll('#clipRounds .chip').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.round) === i)));
  $('clipShare').disabled = $('clipSave').disabled = true; stat.textContent = 'Recording your shot…';
  window.Juice?.music?.muffle?.(true);
  const job = clipJob = window.GravleClip.record($('clipCv'), full, shot, { n: full.n || 0 });
  try {
    const res = await job.done;
    if (clipJob !== job || !res) return;
    clipOut = new File([res.blob], 'gravle-' + (full.n || 'lab') + '-' + shot.pub.type + '.' + res.ext, { type: res.blob.type });
    const can = navigator.canShare?.({ files: [clipOut] });
    $('clipShare').hidden = !can; $('clipShare').disabled = $('clipSave').disabled = false; $('clipSave').classList.toggle('ghost', !!can);
    stat.textContent = 'Ready! ' + (can ? 'Send it to someone who thinks they’re smarter.' : 'Save it and post it anywhere.');
    track('clip_ready', { type: shot.pub.type, pts: shot.pts }); hit('clip_ready');
  } catch (e) { console.error(e); stat.textContent = 'This browser couldn’t record the video. Try Chrome or Safari.'; }
  finally { if (clipJob === job) { clipJob = null; window.Juice?.music?.muffle?.(false); } }
}
function clipText() {
  const a = myA();
  return 'I got ' + lastResult.shots[clipRound].pts + '/100 on this one 😅 Can you beat me? https://' + SITE + (a && !lastResult.attempt.demo ? '/?vs=' + a.code : '');
}
$('clipShare').addEventListener('click', async () => {
  if (!clipOut) return; track('clip_share', { how: 'native' }); hit('clip_share');
  try { await navigator.share({ files: [clipOut], text: clipText() }); } catch (e) { if (e.name !== 'AbortError') toast('Couldn’t open the share menu. Save the video instead.'); }
});
$('clipSave').addEventListener('click', () => {
  if (!clipOut) return; track('clip_share', { how: 'save' }); hit('clip_share');
  const a = document.createElement('a'); a.href = URL.createObjectURL(clipOut); a.download = clipOut.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Video saved.');
});
$('clipClose').addEventListener('click', () => $('clipDlg').close());
$('clipDlg').addEventListener('close', () => { clipJob?.stop(); });

/* ---------- retos de los vídeos ----------
   videos.json guarda las rondas que salen en los Shorts: quien llega desde uno juega justo esa. */
let videos = null;
async function loadVideos() {
  try { videos = await (await fetch('videos.json?v=20261227b')).json(); } catch (e) { return; }
  if (!videos?.items?.length) return;
  document.querySelectorAll('[data-videos]').forEach(b => { b.hidden = false; b.addEventListener('click', openVideos); });
  const grid = $('vidGrid'); grid.innerHTML = '';
  for (const it of videos.items.slice().reverse()) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'vidcard';
    b.innerHTML = '<b></b>' + (ICONS[it.round.type] || '').replace(/<\/svg>[\s\S]*$/, '</svg>') + '<small></small>';
    b.firstChild.textContent = '#' + it.n; b.lastChild.textContent = window.PhysleGame.TYPE_NAME[it.round.type];
    b.addEventListener('click', () => { $('vidDlg').close(); playVideo(it); }); grid.appendChild(b);
  }
  const v = Number(QS.get('v')), it = v && videos.items.find(x => x.n === v); if (it) playVideo(it);
}
function openVideos() { track('video_list'); $('vidDlg').showModal(); }
function playVideo(it) {
  track('video_play', { n: it.n }); hit('video', it.n);
  if (!$('welcome').hidden) leaveWelcome('video');
  const full = JSON.parse(JSON.stringify(it.round));
  const st = { day: { n: 0, date: today?.day?.date || '', level: full.level || 2, W: videos.W, H: videos.H, FLOOR: videos.FLOOR, R: videos.R },
    attempt: { id: 'vid' + Date.now(), num: 1, index: 1, round: 0, scores: [], demo: true, video: it.n }, rounds: [publicRound(full)] };
  $('playLabel').textContent = 'Video challenge #' + it.n; show('play');
  window.PhysleGame.play(st, {
    submit: async (i, pred) => {
      if (!validPrediction(full, pred, videos.W)) throw new Error('Invalid prediction.');
      const pts = scorePoints(full, pred);
      return { pts, round: JSON.parse(JSON.stringify(full)), total: pts, finished: true, coins: null };
    },
    error: (msg) => toast(msg), done: showEnd,
  });
}

/* ---------- ranking ---------- */
let rankScope = 'day';
const rankFilter = $('rankFilter');
function fillCountrySelect(sel, first) {
  sel.innerHTML = '';
  if (first) { const o = document.createElement('option'); o.value = ''; o.textContent = first; sel.appendChild(o); }
  COUNTRIES.map(c => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1], 'en')).forEach(([c, n]) => {
    const o = document.createElement('option'); o.value = c; o.textContent = flag(c) + ' ' + n; sel.appendChild(o);
  });
}
fillCountrySelect(rankFilter, '🌍 All countries');
$('rankBtn').addEventListener('click', () => openRank('day'));
$('endRank').addEventListener('click', () => openRank('day'));
$('endShop').addEventListener('click', () => openShop('skin'));
$('rankBack').addEventListener('click', () => { show('home'); refresh(); });
$('tabDay').addEventListener('click', () => openRank('day'));
$('tabWeek').addEventListener('click', () => openRank('week'));
$('tabCountries').addEventListener('click', () => openRank('countries'));
rankFilter.addEventListener('change', () => openRank(rankScope));

// Mientras haya pocos jugadores, solo se enseña el ranking de hoy: tres rankings
// medio vacíos se ven peor que uno lleno. Las pestañas Semana y Países y el filtro
// por país aparecen solos cuando un día supera esta cifra de jugadores.
const FULL_RANKINGS_FROM = 200;
let fullRankings = store.get('fullRankings', false);
function syncRankTabs() {
  document.querySelector('#rank .tabs').hidden = !fullRankings;
  $('rankFilterWrap').hidden = !fullRankings;
}
async function openRank(scope) {
  if (!fullRankings) scope = 'day';
  syncRankTabs();
  rankScope = scope; show('rank'); track('leaderboard_view', { scope });
  for (const [id, s] of [['tabDay', 'day'], ['tabWeek', 'week'], ['tabCountries', 'countries']]) $(id).setAttribute('aria-selected', String(s === scope));
  if (scope === 'countries' && rankFilter.dataset.mode !== 'period') {
    rankFilter.dataset.mode = 'period'; rankFilter.innerHTML = '<option value="day">Today</option><option value="week">This week</option>';
  } else if (scope !== 'countries' && rankFilter.dataset.mode === 'period') {
    rankFilter.dataset.mode = ''; fillCountrySelect(rankFilter, '🌍 All countries');
  }
  const list = $('rankList'), me = $('rankMe');
  list.innerHTML = '<li class="empty">Loading…</li>'; me.hidden = true;
  const q = scope === 'countries' ? 'scope=countries&period=' + (rankFilter.value || 'day') : 'scope=' + scope + (rankFilter.value ? '&country=' + rankFilter.value : '');
  let data;
  try { data = await api('/api/leaderboard?' + q); } catch (e) { list.innerHTML = ''; const li = document.createElement('li'); li.className = 'empty'; li.textContent = e.message; list.appendChild(li); return; }
  if (scope === 'day' && !data.country && data.players >= FULL_RANKINGS_FROM && !fullRankings) { fullRankings = true; store.set('fullRankings', true); syncRankTabs(); }
  const d0 = new Date(data.from + 'T12:00:00'), d1 = new Date(data.to + 'T12:00:00');
  const range = data.from === data.to ? fmtDay.format(d0) : fmtShort.format(d0) + ' – ' + fmtShort.format(d1);
  list.innerHTML = '';
  // Los tres primeros suben al podio; la lista empieza en el 4.º
  const pod = scope === 'countries'
    ? data.rows.slice(0, 3).map((r, i) => ({ pos: i + 1, country: r.country, nickname: countryName(r.country), score: r.score, sub: r.players + (r.players === 1 ? ' player' : ' players'), isCountry: true }))
    : data.rows.filter(r => r.pos <= 3).slice(0, 3);
  renderPodium(pod);
  if (scope === 'countries') {
    $('rankSub').textContent = range + ' · average of their players';
    data.rows.forEach((r, i) => { if (i >= 3) list.appendChild(rankRow(i + 1, r.country, countryName(r.country), r.players + (r.players === 1 ? ' player' : ' players'), r.score)); });
  } else {
    $('rankSub').textContent = range + ' · ' + data.players + (data.players === 1 ? ' player' : ' players');
    data.rows.forEach(r => { if (!pod.includes(r)) list.appendChild(rankRow(r.pos, r.country, r.nickname, scope === 'week' ? r.days + (r.days === 1 ? ' day' : ' days') : '', r.score, r.me, r.color)); });
    if (data.me && !data.rows.some(r => r.me)) { me.innerHTML = ''; me.appendChild(rankRow(data.me.pos, data.me.country, data.me.nickname, '', data.me.score, true, data.me.color)); me.hidden = false; }
  }
  if (scope !== 'countries' && data.gus) {              // Gus, en el sitio que le toca por puntos pero sin número
    const row = gusRow(data.gus.score, data.rows, scope), below = [...list.children].find(li => Number(li.dataset.score) < data.gus.score);
    list.insertBefore(row, below || null);
  }
  // el resto de la lista entra escalonada después del podio
  const J = window.Juice;
  if (J && !J.reduce) [...list.children, ...(me.hidden ? [] : me.children)].forEach((li, i) => li.animate([{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: (pod.length ? 1500 : 100) + Math.min(i, 15) * 45, easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'backwards' }));
  if (!data.rows.length) {
    const li = document.createElement('li'); li.className = 'empty';
    li.textContent = scope === 'countries' ? 'No countries have scores for this period yet.' : 'Nobody has finished this challenge yet. You could be first!';
    list.prepend(li);
  }
}
/* ---------- podio ----------
   Los escalones suben del 3.º al 1.º; en cada uno cae la canica del jugador (su skin de la
   tienda) con goma; al 1.º le cae una corona y sale confeti. Después el campeón da saltitos. */
let podRaf = 0, podState = null;
const CROWN = '<svg viewBox="0 0 40 28" aria-hidden="true"><path d="M3 24 L6 6 L14 15 L20 3 L26 15 L34 6 L37 24 Z" fill="var(--mostaza)" stroke="var(--ink)" stroke-width="2.4" stroke-linejoin="round"/><circle cx="20" cy="17" r="2.6" fill="var(--coral)"/><path d="M5 24 H35" stroke="var(--ink)" stroke-width="2.4"/></svg>';
function renderPodium(rows) {
  const el = $('podium'); el.innerHTML = ''; cancelAnimationFrame(podRaf); podRaf = 0;
  if (!rows.length) { el.hidden = true; podState = null; return; }
  el.hidden = false;
  const J = window.Juice, calm = !J || J.reduce, blocks = [];
  // orden visual: 2.º, 1.º, 3.º — y el que sube antes es el 3.º
  [[1, 0.45], [0, 0.9], [2, 0]].forEach(([k, delay]) => {
    const r = rows[k], col = document.createElement('div');
    col.className = 'pod p' + (k + 1) + (r?.me ? ' me' : '') + (r ? '' : ' none');
    col.innerHTML = '<div class="pav">' + (k === 0 ? '<span class="crown">' + CROWN + '</span>' : '') + '<canvas aria-hidden="true"></canvas></div><div class="pname"></div><div class="pscore"></div><div class="step"><b>' + (k + 1) + '</b></div>';
    if (r) {
      const nm = document.createElement('span'); nm.textContent = r.nickname; if (r.color) paintName(nm, r.color);
      col.querySelector('.pname').append(flag(r.country) + ' ', nm);
      if (r.me) { const y = document.createElement('em'); y.textContent = 'you'; col.querySelector('.pname').appendChild(y); }
      col.querySelector('.pscore').textContent = calm ? r.score : '0';
      col.setAttribute('aria-label', (k + 1) + '. ' + r.nickname + ', ' + r.score + ' points');
    } else col.querySelector('.pname').textContent = '—';
    el.appendChild(col); blocks.push({ col, r, k, delay, cv: col.querySelector('canvas') });
  });
  podState = { t0: performance.now() / 1000 - (calm ? 20 : 0), blocks };
  if (!calm && rows[0]) blocks.find(b => b.k === 0).col.querySelector('.crown').style.opacity = '0';
  if (!calm) blocks.forEach(b => {
    const step = b.col.querySelector('.step'), info = b.col.querySelectorAll('.pname, .pscore');
    step.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1.08)', offset: 0.7 }, { transform: 'scaleY(1)' }], { duration: 420, delay: b.delay * 1000, easing: 'ease-out', fill: 'backwards' });
    info.forEach(n => n.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: (b.delay + 0.75) * 1000, fill: 'backwards' }));
    setTimeout(() => { if (!$('rank').hidden) J.sfx.star(2 - b.k); }, b.delay * 1000 + 120);
    if (!b.r) return;
    setTimeout(() => {                                   // la canica toca el escalón
      if ($('rank').hidden) return;
      J.sfx.tock(b.k === 0 ? 1.2 : 0.7);
      J.roll(b.col.querySelector('.pscore'), b.r.score, { ms: 600, ticks: false });
      if (b.k === 0) {
        J.sfx.fanfare(); J.buzz([20, 30, 40]);
        const cr = b.col.querySelector('.crown'); cr.style.opacity = '';
        cr.animate([{ transform: 'translate(-50%, -60px) rotate(-25deg)', opacity: 0 }, { transform: 'translate(-50%, 4px) rotate(8deg)', opacity: 1, offset: 0.7 }, { transform: 'translate(-50%, 0) rotate(-6deg)', opacity: 1 }], { duration: 520, delay: 250, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'backwards' });
        const bb = b.col.getBoundingClientRect(); setTimeout(() => J.confetti(bb.left + bb.width / 2, bb.top + 30, { n: 90, power: 0.9 }), 300);
      }
    }, (b.delay + 0.7) * 1000);
  });
  podRaf = requestAnimationFrame(podLoop);
}
function podLoop(now) {
  if ($('rank').hidden || !podState) { podRaf = 0; return; }
  const t = now / 1000 - podState.t0, G = window.PhysleGame;
  for (const b of podState.blocks) {
    if (!b.r) continue;
    const g = fitCanvas(b.cv); if (!g) continue;
    const w = b.cv.clientWidth, h = b.cv.clientHeight, rad = b.k === 0 ? 17 : 14, ground = h - 1 - rad, tl = t - b.delay - 0.35;
    g.clearRect(0, 0, w, h);
    if (tl < 0) continue;
    let y = ground, def = null;
    if (tl < 0.35) { const u = tl / 0.35; y = -rad + (ground + rad) * u * u; def = { ax: Math.PI / 2, sx: 1 + 0.25 * u, sy: 1 - 0.12 * u, push: 0 }; }
    else {
      const a = tl - 0.35, s0 = 0.42 * Math.exp(-a * 7) * Math.cos(a * 22);
      if (Math.abs(s0) > 0.015) def = { ax: -Math.PI / 2, sx: 1 - s0, sy: 1 + s0 * 0.7, push: s0 };
      if (b.k === 0 && a > 1.2) {                         // el campeón da saltitos de vez en cuando
        const ph = (a - 1.2) % 2.8;
        if (ph < 0.5) { const u = ph / 0.5; y = ground - 22 * 4 * u * (1 - u); }
        else if (ph < 0.9) { const c = ph - 0.5, s1 = 0.3 * Math.exp(-c * 9) * Math.cos(c * 24); def = { ax: -Math.PI / 2, sx: 1 - s1, sy: 1 + s1 * 0.7, push: s1 }; }
      }
    }
    if (b.r.isCountry) { g.save(); g.translate(w / 2, y); if (def) { g.scale(def.sx > 1 ? 1 / def.sx : 1 + (1 - def.sx), def.sx); } g.font = (rad * 1.9) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(flag(b.r.country), 0, 2); g.restore(); }
    else G.drawMarble(g, w / 2, y, rad, skinOf(b.r.skin), t * (b.k === 0 ? 2 : 1), def);
    if (b.k === 0) {                                      // la corona va encima de la canica, también al saltar
      const cr = b.col.querySelector('.crown'), top = rad * (def ? def.sx : 1);
      if (cr) cr.style.top = Math.round(b.cv.offsetTop + Math.max(y, 0) - top - 18) + 'px';
    }
  }
  podRaf = requestAnimationFrame(podLoop);
}
const MEDALS = { 1: ['🥇', 'gold', '1st place'], 2: ['🥈', 'silver', '2nd place'], 3: ['🥉', 'bronze', '3rd place'] };
function rankRow(pos, cc, name, sub, score, isMe, color) {
  const li = document.createElement('li'), medal = MEDALS[pos];
  li.className = [isMe ? 'me' : '', medal ? medal[1] : ''].join(' ').trim();
  li.innerHTML = '<span class="pos"></span><span class="fl"></span><span class="nm"></span><span class="sc"></span>';
  if (medal) { li.children[0].textContent = medal[0]; li.children[0].classList.add('medal'); li.children[0].setAttribute('aria-label', medal[2]); }
  else li.children[0].textContent = pos + '.';
  li.children[1].textContent = flag(cc); li.children[1].title = countryName(cc);
  const nm = document.createElement('span'); nm.textContent = name; if (color) paintName(nm, color);
  li.children[2].appendChild(nm);
  if (sub) { const s = document.createElement('small'); s.textContent = sub; li.children[2].appendChild(s); }
  li.children[3].textContent = score; li.dataset.score = score;
  return li;
}
// Fila de la mascota: su cara en vez del puesto y una pulla según cómo vayas.
function gusRow(score, rows, scope) {
  const mine = rows.find(r => r.me), when = scope === 'week' ? 'this week' : 'today';
  const say = !mine ? 'Never been right. Beat me!' : mine.score > score ? 'You beat me ' + when + '. Lucky.' : mine.score === score ? 'A tie. I let you.' : 'Told you. I’m a genius.';
  const li = document.createElement('li'); li.className = 'gus'; li.dataset.score = score;
  li.innerHTML = '<img src="gus.png" alt="" width="40" height="40"><span class="nm"><span class="gname">Gus <em>mascot</em></span><small></small></span><span class="sc"></span>';
  li.querySelector('small').textContent = '“' + say + '”';
  li.querySelector('.sc').textContent = score;
  return li;
}

/* ---------- cómo se juega cada experimento ---------- */
const HOW = {
  balance: { title: 'Balance', steps: ['Drag the blue weight onto the beam.', 'Weights pull harder the further they are from the middle: weight × distance must match on both sides.', 'Tap Go and watch the beam.'], pts: 'The closer to perfectly level, the more points.' },
  drop: { title: 'Where will it land?', steps: ['Look at the ramps and pegs. Purple springs bounce hard, yellow sponges don’t bounce.', 'Tap the floor where you think the marble will land.', 'Tap Go and watch it fall.'], pts: 'The closer your mark, the more points.' },
  race: { title: 'Which finishes first?', steps: ['Tap the tracks (or objects) in the order you think they’ll finish.', 'Tip: dropping early builds speed, sand slows marbles down, and ice slides with no friction.', 'Tap Go and watch the race in slow motion.'], pts: 'Picking the winner is worth the most; the full order gets you 100.' },
  pool: { title: 'Bank shot', steps: ['The arrow shows the direction and the bar shows the power.', 'The ball bounces off the cushions and the cloth slows it down.', 'Tap where you think it stops, then tap Go.'], pts: 'The closer to where it stops, the more points.' },
  loop: { title: 'Loop the loop', steps: ['Drag the marble up or down the ramp to choose its starting height.', 'It must keep enough speed to stay on the track upside down at the top of the loop. Carpet slows it down.', 'Find the lowest height that still makes it, then tap Go.'], pts: 'The closer to the minimum height, the more points. Too low and it falls; too high wastes points too.' },
  laser: { title: 'Laser', steps: ['The laser fires along the dotted line.', 'Every mirror reflects it like a pool ball off a cushion: the angle in equals the angle out. Dark blocks absorb it.', 'Tap the wall where you think the beam ends, then tap Go.'], pts: 'The closer to where it hits the wall, the more points.' },
  orbit: { title: 'Orbit', steps: ['A comet flies in along the yellow arrow.', 'Every planet pulls it: bigger planets pull harder, and the pull is much stronger up close.', 'Tap the planet you think it crashes into, or the edge where it flies out.'], pts: 'Right planet: 100. If it escapes, the closer your mark to where it leaves, the more points.' },
  magnet: { title: 'Magnets', steps: ['A steel ball sits still on the table.', 'Every magnet pulls it: ×3 magnets are stronger, but the pull drops fast with distance (strength ÷ distance²).', 'Tap the magnet you think grabs it.'], pts: 'Right magnet: 100.' },
  pour: { title: 'Which glass fills first?', steps: ['The tap pours into glass A.', 'Water rises until it reaches the lowest open pipe, then everything flows down that pipe. Two pipes at the same height share the water. Pipes with ✕ are blocked.', 'Tap the glass you think is full first.'], pts: 'Right glass: 100.' },
  flip: { title: 'Marble run', steps: ['Marbles roll down one after another, starting with #1.', 'Each yellow gate blocks one tube, so the marble takes the open one (green arrow). As it passes, the gate swaps sides for the next marble. Grey gates never move.', 'Tap the cup where the highlighted marble ends up.'], pts: 'Right cup: 100.' },
  jump: { title: 'Bike jump', steps: ['The dotted line is a test jump at a known speed.', 'Speed counts double: twice as fast flies four times as far (half as fast, a quarter as far).', 'Tap the bus where you think the bike lands, or the green ramp if it clears them all.'], pts: 'Right bus: 100. One bus off: 40.' },
  pulley: { title: 'Pulleys', steps: ['Two weights hang from the same rope.', 'Count the ropes holding each weight: the pull of each side is its weight ÷ the number of ropes.', 'Pick which side goes down, or if it stays balanced.'], pts: 'Right answer: 100.' },
  swing: { title: 'Cut the rope', steps: ['The ball swings from where it starts.', 'At the scissors the rope is cut and the ball flies off in the direction it was moving.', 'Tap the floor where you think it lands.'], pts: 'The closer your mark, the more points.' },
  spring: { title: 'Cannon shot', steps: ['Drag the ball back inside the cannon to pull its spring.', 'The dotted line is a test shot with a known pull. Pull twice as far and the ball leaves twice as fast, which carries it much more than twice as far.', 'Find the pull that lands the ball in the middle of the target.'], pts: 'Bullseye: 100. Each ring shows the points: 75, 50 and 25 as you move away from the centre.' },
  bridge: { title: 'Bridge', steps: ['Drag up to grow the plank standing on the edge.', 'When you release, it tips over onto the other side and the marble rolls to the end of it. If the far side is lower, the plank needs to reach diagonally.', 'If the tip lands on the far platform the marble makes it. The red mark is the perfect spot.'], pts: 'Landing on the red mark: 100. Anywhere on the platform: 50 or more. Falling: up to 30 if it was close.' },
  domino: { title: 'Dominoes', steps: ['The first domino gets a push.', 'A falling domino only knocks the next one if it can reach it, and a light domino struggles to topple a heavy one (dark = 3× heavier).', 'Tap the last domino you think will fall, then tap Go.'], pts: 'Exactly right: 100. One off: 45. Two off: 15.' },
  float: { title: 'Float or sink?', steps: ['Look at each object and the water: fresh or very salty.', 'Things lighter than water for their size float; denser ones sink. Salty water is denser, so it holds more up.', 'Tap the ones that float, then tap Go to drop them all in.'], pts: 'Points for every object you get right; all of them gets 100.' },
  clock: { title: 'Stopwatch', steps: ['A marble rolls down the circuit from START to the chequered flag.', 'You know how long ramp 1 takes. After that it keeps its speed, so later ramps are quicker. Ice lets it slide faster; sand slows it down.', 'Drag the stopwatch needle to your time, then tap Go.'], pts: 'Within 0.1 s: 100 points. The further off, the fewer points.' },
  cut: { title: 'Half & Half', steps: ['Drag the knife along the object to choose where to cut it.', 'You want both pieces to weigh exactly the same. That is not the middle: thick parts weigh much more than thin ones (they are round), and some materials are much heavier than others for the same size.', 'Tap Go: the knife cuts and each piece lands on a pan of the balance.'], pts: 'Within 2.5% of an even split: 100 points. The bigger the difference in weight, the fewer points.' },
  bounce: { title: 'Bounce', steps: ['A ball drops onto a floor and bounces again and again.', 'Each bounce keeps the same share of the height: if the 1st bounce reaches half the drop, the 2nd reaches half of that.', 'Tap the height of the bounce they ask for, then tap Go.'], pts: 'Within 3 cm: 100 points. The further off, the fewer points.' },
  gears: { title: 'Gears', steps: ['The blue gear turns clockwise. Meshing gears turn the opposite way; gears on the same axle turn together.', 'A belt keeps the direction, a crossed belt flips it. Small gears spin faster than big ones.', 'Pick how the flagged gear turns, then tap Go.'], pts: 'Direction and speed right: 100. One of the two: 40.' },
  tower: { title: 'Will it stand?', steps: ['Check how each block rests on the one below. Dark blocks weigh 3×.', 'Tap the block that will hit the ground first, or choose “It stands”.', 'Tap Go and watch.'], pts: 'Right answer: 100 points. Right that it falls but wrong block: 25.' },
};
// Iconos de los 10 experimentos (vienen dibujados en index.html) y guía al tocarlos.
const ICONS = {};
document.querySelectorAll('.exp[data-how]').forEach(b => { ICONS[b.dataset.how] = b.innerHTML; });
function renderExps(games) {
  const ul = $('homeExps'); if (!ul || !games) return;
  ul.innerHTML = '';
  for (const g of games) { if (!ICONS[g]) continue; const li = document.createElement('li'); li.innerHTML = '<button class="exp" type="button" data-how="' + g + '">' + ICONS[g] + '</button>'; ul.appendChild(li); }
}
document.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-how]'); if (!btn) return;
  const h = HOW[btn.dataset.how]; if (!h) return;
  $('howTitle').textContent = h.title;
  $('howIcon').innerHTML = btn.querySelector('svg').outerHTML;
  const ol = $('howSteps'); ol.innerHTML = '';
  for (const t of h.steps) { const li = document.createElement('li'); li.textContent = t; ol.appendChild(li); }
  $('howPts').innerHTML = '<b>Points:</b> '; $('howPts').append(h.pts);
  $('howDlg').showModal();
});

/* ---------- ventanas de cuenta ---------- */
$('acctBtn').addEventListener('click', () => {
  if (!accountsOn) { toast('Accounts are coming very soon.'); return; }
  if (!user) openAuth(true); else if (!today?.user?.profile) openProfile(true); else openAccount();
});
let signUp = false;
function openAuth(mode = false) {
  if (!accountsOn) { toast('Accounts are coming very soon.'); return; }
  signUp = mode === true; syncAuthMode(); $('authErr').textContent = ''; $('authDlg').showModal();
}
function syncAuthMode() {
  $('authTitle').textContent = signUp ? 'Create your account' : 'Sign in to compete';
  $('emailSubmit').textContent = signUp ? 'Create account' : 'Sign in';
  $('authMode').textContent = signUp ? 'Already have an account? Sign in' : 'No account? Create one';
  $('password').autocomplete = signUp ? 'new-password' : 'current-password';
}
$('authMode').addEventListener('click', () => { signUp = !signUp; syncAuthMode(); });
async function googleSignIn() {
  if (!accountsOn) { toast('Accounts are coming very soon.'); return; }
  $('authErr').textContent = '';
  try {
    const provider = new A.GoogleAuthProvider();
    try { const res = await A.signInWithPopup(fbAuth, provider); track(A.getAdditionalUserInfo?.(res)?.isNewUser ? 'signup' : 'signin', { method: 'google' }); }
    catch (e) { if (e.code === 'auth/popup-blocked') await A.signInWithRedirect(fbAuth, provider); else throw e; }
    for (const d of ['authDlg', 'guestDlg']) if ($(d)?.open) $(d).close();
    await refresh();
  } catch (e) { console.warn('Google sign-in:', e.code, e.message); if ($('authDlg').open) $('authErr').textContent = authMsg(e); else toast(authMsg(e)); }
}
$('googleBtn').addEventListener('click', googleSignIn);
// Botones de registro repartidos por la web (portada, final del intento, aviso antes de jugar).
const G_ICON = $('googleBtn').querySelector('svg').outerHTML;
document.querySelectorAll('[data-google]').forEach(b => { b.insertAdjacentHTML('afterbegin', G_ICON); b.addEventListener('click', googleSignIn); });
const fromGate = (fn) => () => { if ($('guestDlg')?.open) $('guestDlg').close(); fn(); };
document.querySelectorAll('[data-signup]').forEach(b => b.addEventListener('click', fromGate(() => openAuth(true))));
document.querySelectorAll('[data-signin]').forEach(b => b.addEventListener('click', fromGate(() => openAuth(false))));
$('emailForm').addEventListener('submit', async (ev) => {
  ev.preventDefault(); $('authErr').textContent = '';
  const email = $('email').value.trim(), pass = $('password').value;
  try {
    if (signUp) await A.createUserWithEmailAndPassword(fbAuth, email, pass);
    else await A.signInWithEmailAndPassword(fbAuth, email, pass);
    track(signUp ? 'signup' : 'signin', { method: 'email' });
    $('authDlg').close(); await refresh();
  } catch (e) { $('authErr').textContent = authMsg(e); }
});
$('forgot').addEventListener('click', async () => {
  const email = $('email').value.trim();
  if (!email) { $('authErr').textContent = 'Type your email above, then tap this again.'; return; }
  try { await A.sendPasswordResetEmail(fbAuth, email); $('authErr').textContent = 'We’ve sent you an email to reset your password.'; }
  catch (e) { $('authErr').textContent = authMsg(e); }
});

fillCountrySelect($('country'), 'Choose your country');
function openProfile(isNew) {
  const p = today?.user?.profile;
  $('profileTitle').textContent = p ? 'Edit profile' : 'Your player profile';
  $('nick').value = p?.nickname || '';
  const guess = (navigator.language || '').split('-')[1]?.toUpperCase();
  $('country').value = p?.country || (COUNTRIES.includes(guess) ? guess : '');
  $('consent').hidden = !!p; $('profileErr').textContent = '';
  $('profileLater').textContent = p ? 'Cancel' : 'Not now';
  if (!$('profileDlg').open) $('profileDlg').showModal();
}
$('profileLater').addEventListener('click', () => { if (user && !today?.user?.profile) store.set('skipProfile:' + user.uid, true); });
$('profileForm').addEventListener('submit', async (ev) => {
  ev.preventDefault(); $('profileErr').textContent = '';
  try {
    const saved = await api('/api/me', { method: 'PUT', body: { nickname: $('nick').value.trim(), country: $('country').value, over14: $('over14').checked, acceptTerms: $('accept').checked } });
    $('profileDlg').close(); toast(saved.welcome ? 'Profile saved. Here are ' + saved.welcome + ' coins to get you started!' : 'Profile saved.'); await refresh();
  } catch (e) { $('profileErr').textContent = e.message; }
});
function openAccount() {
  const p = today.user.profile;
  $('accountInfo').textContent = p.nickname + ' · ' + flag(p.country) + ' ' + countryName(p.country) + (user.email ? ' · ' + user.email : '');
  $('deleteBox').hidden = true; $('accountDlg').showModal();
}
$('editProfile').addEventListener('click', () => { $('accountDlg').close(); openProfile(false); });
$('logout').addEventListener('click', async () => {
  $('accountDlg').close();
  if (user?.test) user = null; else await A.signOut(fbAuth);
  user = null; await refresh(); toast('You’ve signed out.');
});
$('deleteAsk').addEventListener('click', () => { $('deleteBox').hidden = false; });
$('deleteYes').addEventListener('click', async () => {
  try {
    await api('/api/me', { method: 'DELETE' });
    if (!user.test) {
      try { await A.deleteUser(fbAuth.currentUser); }
      catch (e) { await A.signOut(fbAuth); toast('Your Gravle data is deleted. To remove your sign-in too, sign in again and repeat this.'); }
    }
    user = null; $('accountDlg').close(); await refresh();
    toast('Account deleted.');
  } catch (e) { toast(e.message); }
});

/* ---------- tienda ---------- */
// Arriba, una vista previa animada de lo que eliges (pruébalo antes de comprarlo); debajo,
// la oferta del día y las tarjetas. Al comprar, las monedas vuelan de tu cartera al artículo.
const SHOP = { skin: SKINS, trail: TRAILS, color: NAME_COLORS };
let shopTab = 'skin', shopSel = null, shopRaf = 0, shopCards = [];
$('shopBtn').addEventListener('click', () => openShop('skin'));
$('coinsBtn').addEventListener('click', () => openShop('skin'));
$('shopBack').addEventListener('click', () => { show('home'); refresh(); });
$('tabSkins').addEventListener('click', () => openShop('skin'));
$('tabTrails').addEventListener('click', () => openShop('trail'));
$('tabColors').addEventListener('click', () => openShop('color'));
$('heroBtn').addEventListener('click', () => { if (shopSel) heroAction(); });
$('shopDeal').addEventListener('click', () => { const d = dailyDeal(today.day.date); openShop(d.kind, d.id); });
const equippedId = (kind, p) => kind === 'skin' ? (p?.skin || 'classic') : kind === 'trail' ? (p?.trail || 'classic') : (p?.name_color || 'default');
const ownsIt = (kind, it, p) => (it.price === 0 && !it.streak) || !!p?.owned.includes(kind + ':' + it.id);
const streakNow = () => today?.streak?.n ?? streakCount();
function openShop(tab, selId) {
  shopTab = tab; show('shop');
  [['skin', 'tabSkins'], ['trail', 'tabTrails'], ['color', 'tabColors']].forEach(([k, id]) => $(id).setAttribute('aria-selected', String(k === tab)));
  shopSel = SHOP[tab].find(x => x.id === (selId || equippedId(tab, today?.user?.profile))) || SHOP[tab][0];
  renderShop();
  if (!shopRaf) shopRaf = requestAnimationFrame(shopLoop);
}
// Dibuja cada fotograma la vista grande, las tarjetas y la oferta mientras la tienda está abierta.
function shopLoop(now) {
  if ($('shop').hidden) { shopRaf = 0; return; }
  const t = window.Juice?.reduce ? 1.2 : now / 1000, p = today?.user?.profile, G = window.PhysleGame;
  const look = shopTab === 'skin' && shopSel ? shopSel.look : skinOf(p?.skin), tl = shopTab === 'trail' && shopSel ? shopSel.look : trailOf(p?.trail);
  const hc = $('heroCv'), hg = fitCanvas(hc); if (hg) G.preview(hg, hc.clientWidth, hc.clientHeight, look, tl, t, false);
  for (const c of shopCards) {
    const g = fitCanvas(c.cv); if (!g) continue;
    if (c.kind === 'skin') { g.clearRect(0, 0, 64, 64); G.drawMarble(g, 32, 32, 22, c.it.look, t * 0.8 + c.i); }
    else if (c.kind === 'trail') G.preview(g, 64, 64, skinOf(p?.skin), c.it.look, t + c.i * 0.3, true);
  }
  const d = today?.day && dailyDeal(today.day.date), dc = $('dealCv'), dg = !$('shopDeal').hidden && fitCanvas(dc);
  if (dg && d) {
    const it = SHOP[d.kind].find(x => x.id === d.id);
    if (d.kind === 'skin') { dg.clearRect(0, 0, 44, 44); G.drawMarble(dg, 22, 22, 16, it.look, t); }
    else if (d.kind === 'trail') G.preview(dg, 44, 44, skinOf(p?.skin), it.look, t, true);
    else { dg.clearRect(0, 0, 44, 44); dg.font = '800 22px "Bricolage Grotesque", system-ui, sans-serif'; dg.textAlign = 'center'; dg.fillStyle = '#e3b341'; dg.fillText('Aa', 22, 30); }
  }
  shopRaf = requestAnimationFrame(shopLoop);
}
function fitCanvas(cv) {
  const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return null;
  const dpr = Math.min(devicePixelRatio || 1, 2), W2 = Math.round(w * dpr), H2 = Math.round(h * dpr);
  if (cv.width !== W2 || cv.height !== H2) { cv.width = W2; cv.height = H2; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return g;
}
function priceNow(kind, it) { return today?.day ? priceOf(kind, it, today.day.date) : it.price; }
function renderShop() {
  const p = today?.user?.profile, note = $('shopNote');
  $('walletN').textContent = p ? p.coins : 0;
  if (!accountsOn) note.textContent = 'The shop opens together with accounts, very soon.';
  else if (!user) note.innerHTML = 'Coins are saved to your account. <button class="link" type="button" id="shopLogin">Sign in or sign up</button> to start earning ' + WELCOME_COINS + ' as a welcome gift.';
  else if (!p) note.innerHTML = 'Finish your profile to unlock the shop. <button class="link" type="button" id="shopProfile">Do it now</button>';
  else note.textContent = { skin: 'Your marble in every marble game. Tap one to try it.', trail: 'The trail your marble leaves behind. Tap one to try it.', color: 'How your name looks on the leaderboards.' }[shopTab];
  $('shopLogin')?.addEventListener('click', openAuth);
  $('shopProfile')?.addEventListener('click', () => openProfile(true));
  // oferta del día
  const d = today?.day && dailyDeal(today.day.date), dealIt = d && SHOP[d.kind].find(x => x.id === d.id);
  $('shopDeal').hidden = !dealIt || ownsIt(d.kind, dealIt, p);
  if (dealIt) { $('dealName').textContent = dealIt.name + ' · ' + ({ skin: 'marble', trail: 'trail', color: 'name color' })[d.kind]; $('dealWas').textContent = d.was; $('dealPrice').textContent = d.price; }
  renderFreeze();
  // tarjetas
  const box = $('items'); box.innerHTML = ''; shopCards = [];
  const eq = equippedId(shopTab, p);
  SHOP[shopTab].forEach((it, i) => {
    const owned = ownsIt(shopTab, it, p), on = eq === it.id, rar = rarityOf(it.price), price = priceNow(shopTab, it);
    const card = document.createElement('button'); card.type = 'button';
    card.className = 'item' + (on ? ' on' : '') + (shopSel === it ? ' sel' : '') + (rar ? ' r-' + rar.id : '') + (owned ? ' owned' : '');
    card.setAttribute('aria-pressed', String(shopSel === it));
    if (shopTab === 'color') {
      const sw = document.createElement('div'); sw.className = 'sw';
      const nm = document.createElement('span'); nm.textContent = p?.nickname || 'Your name'; paintName(nm, it.id); sw.appendChild(nm); card.appendChild(sw);
    } else { const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); card.appendChild(cv); shopCards.push({ cv, it, kind: shopTab, i }); }
    const name = document.createElement('div'); name.className = 'in'; name.textContent = it.name; card.appendChild(name);
    const st = document.createElement('div'); st.className = 'pr';
    if (on) st.innerHTML = '<span class="tick">✓</span> Equipped';
    else if (owned) st.textContent = 'Owned';
    else if (it.streak) {                                // canica de racha: candado y progreso
      card.classList.add('streaklock'); st.textContent = '🔒 ' + it.streak + '-day streak';
      const bar = document.createElement('span'); bar.className = 'need streak'; bar.innerHTML = '<i></i>'; bar.firstChild.style.width = Math.min(100, Math.round(100 * streakNow() / it.streak)) + '%';
      card.appendChild(st); card.appendChild(bar);
    } else {
      st.innerHTML = '<span class="coin" aria-hidden="true"></span>' + (price < it.price ? '<s>' + it.price + '</s> ' : '') + price;
      if (p && p.coins < price) { const bar = document.createElement('span'); bar.className = 'need'; bar.innerHTML = '<i></i>'; bar.firstChild.style.width = Math.round(100 * p.coins / price) + '%'; card.appendChild(st); card.appendChild(bar); }
    }
    if (!card.contains(st)) card.appendChild(st);
    if (rar || it.streak) { const b = document.createElement('span'); b.className = 'rtag' + (it.streak ? ' streak' : ''); b.textContent = it.streak ? 'Streak' : rar.name; card.appendChild(b); }
    if (it.streak) card.classList.add('r-streak');
    card.addEventListener('click', () => { shopSel = it; window.Juice?.sfx.tap(); renderShop(); const J = window.Juice; if (J && !J.reduce) $('heroCv').animate([{ transform: 'scale(.96)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.3,1.6,.5,1)' }); });
    box.appendChild(card);
  });
  renderHero();
}
function renderHero() {
  const p = today?.user?.profile, it = shopSel, kind = shopTab; if (!it) return;
  const rar = rarityOf(it.price), owned = ownsIt(kind, it, p), on = equippedId(kind, p) === it.id, price = priceNow(kind, it), btn = $('heroBtn');
  $('heroRar').textContent = it.streak ? '🔥 Streak reward' : rar ? rar.name : 'Free'; $('heroRar').className = 'rar' + (it.streak ? ' r-streak' : rar ? ' r-' + rar.id : '');
  $('heroName').textContent = it.name;
  const nick = $('heroNick'); nick.hidden = kind !== 'color';
  if (kind === 'color') { nick.textContent = p?.nickname || 'Your name'; paintName(nick, it.id); }
  $('shopHero').className = 'hero' + (it.streak ? ' r-streak' : rar ? ' r-' + rar.id : '');
  btn.disabled = false; btn.classList.remove('ghost');
  if (on) { btn.textContent = 'Equipped ✓'; btn.disabled = true; }
  else if (owned) { btn.textContent = 'Equip'; btn.disabled = !p; }
  else if (it.streak) { btn.textContent = '🔒 Play ' + it.streak + ' days in a row (' + Math.min(streakNow(), it.streak) + '/' + it.streak + ')'; btn.disabled = true; btn.classList.add('ghost'); }
  else if (!p) { btn.textContent = 'Sign in to buy'; btn.disabled = !accountsOn; }
  else if (p.coins < price) { btn.textContent = 'Need ' + (price - p.coins) + ' more coins'; btn.disabled = true; }
  else btn.innerHTML = 'Buy for <span class="coin" aria-hidden="true"></span> ' + price;
}
async function heroAction() {
  const p = today?.user?.profile, it = shopSel, kind = shopTab;
  if (!p) { openAuth(); return; }
  const owned = ownsIt(kind, it, p);
  $('heroBtn').disabled = true;
  try {
    if (!owned) {
      const before = p.coins, res = await api('/api/shop/buy', { method: 'POST', body: { kind, id: it.id } });
      today.user.profile = res.profile;
      track('shop_buy', { kind, item: it.id });
      await buyFx(it, before, res.profile.coins);
    }
    const eq = await api('/api/shop/equip', { method: 'POST', body: { kind, id: it.id } });
    today.user.profile = eq.profile;
    if (owned) equipFx(it);
    renderAccount(); renderShop();
  } catch (e) { toast(e.message); renderHero(); }
}
// Compra: las monedas vuelan de la cartera al artículo, el saldo baja rodando y el artículo se desbloquea.
// Protector de racha: se compra aparte (no se equipa) y se guarda hasta 2.
function renderFreeze() {
  const p = today?.user?.profile, s = today?.streak, box = $('shopFreeze');
  box.hidden = !p || !s || s.on === false;
  if (box.hidden) return;
  const n = s.freezes || 0, btn = $('fzBtn');
  $('fzSlots').innerHTML = Array.from({ length: s.max }, (_, i) => '<i class="' + (i < n ? 'on' : '') + '"></i>').join('') + '<span>' + n + ' / ' + s.max + ' equipped</span>';
  btn.disabled = n >= s.max || fzBusy;
  btn.innerHTML = n >= s.max ? 'Full' : '<span class="coin" aria-hidden="true"></span>' + s.price;
  btn.classList.toggle('ghost', n >= s.max || p.coins < s.price);
}
let fzBusy = false;
$('fzBtn').addEventListener('click', async () => {
  const p = today?.user?.profile, s = today?.streak; if (!p || !s || fzBusy) return;
  if (p.coins < s.price) { toast('You need ' + (s.price - p.coins) + ' more coins. Keep playing!'); return; }
  fzBusy = true; renderFreeze();
  try {
    const before = p.coins, res = await api('/api/shop/freeze', { method: 'POST' });
    today.user.profile = res.profile; today.streak = res.streak;
    track('shop_buy', { kind: 'freeze', item: 'freeze' });
    await freezeFx(before, res.profile.coins);
  } catch (e) { toast(e.message); }
  fzBusy = false; renderAccount(); renderShop();
});
function freezeFx(from, to) {
  const J = window.Juice;
  if (!J || J.reduce) { toast('Streak freeze equipped ❄️'); return Promise.resolve(); }
  const a = $('walletCoin').getBoundingClientRect(), b = $('fzCube').getBoundingClientRect();
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2, n = 8;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('span'); c.className = 'coin flycoin'; c.style.left = x0 + 'px'; c.style.top = y0 + 'px'; document.body.appendChild(c);
    const mx = (x0 + x1) / 2 + (Math.random() - 0.5) * 100, my = Math.min(y0, y1) - 30 - Math.random() * 50;
    c.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: `translate(calc(-50% + ${mx - x0}px), calc(-50% + ${my - y0}px)) scale(1.2)`, offset: 0.5 }, { transform: `translate(calc(-50% + ${x1 - x0}px), calc(-50% + ${y1 - y0}px)) scale(.6)`, opacity: 0.4 }],
      { duration: 480, delay: i * 45, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'backwards' }).onfinish = () => { c.remove(); J.sfx.tick(); };
  }
  J.roll($('walletN'), to, { from, ms: 500 + n * 45, ticks: false });
  return new Promise(res => setTimeout(() => {
    J.sfx.ding(); J.sfx.good(3, true); J.buzz([20, 30]);
    $('fzCube').animate([{ transform: 'rotate(-8deg) scale(1)' }, { transform: 'rotate(6deg) scale(1.3)', offset: 0.35 }, { transform: 'rotate(-3deg) scale(.95)', offset: 0.7 }, { transform: 'rotate(-8deg) scale(1)' }], { duration: 520, easing: 'ease-out' });
    J.confetti(x1, y1, { n: 60, power: 0.75, colors: ['#bfe9ff', '#7fd8ff', '#ffffff', '#4aa8e0'] });
    res();
  }, 480 + n * 45));
}
function buyFx(it, from, to) {
  const J = window.Juice;
  if (!J || J.reduce) { $('walletN').textContent = to; toast('Unlocked: ' + it.name + '!'); return Promise.resolve(); }
  const a = $('walletCoin').getBoundingClientRect(), b = $('heroCv').getBoundingClientRect();
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2, n = 12;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('span'); c.className = 'coin flycoin'; c.style.left = x0 + 'px'; c.style.top = y0 + 'px'; document.body.appendChild(c);
    const mx = (x0 + x1) / 2 + (Math.random() - 0.5) * 120, my = Math.min(y0, y1) - 40 - Math.random() * 60;
    const an = c.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: `translate(calc(-50% + ${mx - x0}px), calc(-50% + ${my - y0}px)) scale(1.2)`, offset: 0.5 }, { transform: `translate(calc(-50% + ${x1 - x0}px), calc(-50% + ${y1 - y0}px)) scale(.6)`, opacity: 0.4 }],
      { duration: 520, delay: i * 45, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'backwards' });
    an.onfinish = () => { c.remove(); J.sfx.tick(); };
  }
  J.roll($('walletN'), to, { from, ms: 600 + n * 45, ticks: false });
  return new Promise(res => setTimeout(() => {
    const rar = rarityOf(it.price)?.id, big = rar === 'epic' || rar === 'legendary';
    big ? J.sfx.fanfare() : J.sfx.good(4, true); J.buzz([20, 30, 40]);
    const hero = $('shopHero');
    hero.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)', offset: 0.3 }, { transform: 'scale(.98)', offset: 0.6 }, { transform: 'none' }], { duration: 520, easing: 'ease-out' });
    const fl = document.createElement('div'); fl.className = 'hflash'; hero.appendChild(fl);
    fl.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }).onfinish = () => fl.remove();
    const pal = { common: ['#22a37a', '#e3b341'], rare: ['#2c7be5', '#7fd8ff'], epic: ['#8b5cd6', '#ff4fd8'], legendary: ['#e3b341', '#ff8a1f', '#fff2b0'] }[rar] || undefined;
    J.confetti(x1, y1, { n: big ? 140 : 70, power: big ? 1.1 : 0.8, colors: pal });
    const st = document.createElement('div'); st.className = 'ustamp'; st.textContent = 'UNLOCKED'; hero.appendChild(st);
    st.animate([{ transform: 'translate(-50%,-50%) rotate(-12deg) scale(2.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(-12deg) scale(.95)', opacity: 1, offset: 0.6 }, { transform: 'translate(-50%,-50%) rotate(-12deg) scale(1)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.55,0,.75,.2)', fill: 'both' });
    setTimeout(() => st.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }).onfinish = () => st.remove(), 1500);
    res();
  }, 520 + n * 45));
}
function equipFx(it) {
  const J = window.Juice; if (!J) return;
  J.sfx.pick(); J.buzz(12);
  if (!J.reduce) $('shopHero').animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-6px)', offset: 0.35 }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,1.6,.5,1)' });
  toast(it.name + ' equipped.');
}
// cuenta atrás de la oferta del día
setInterval(() => { if ($('shop').hidden || $('shopDeal').hidden || !resetAt) return; const s = Math.max(0, Math.round((resetAt - Date.now()) / 1000)); $('dealClock').textContent = 'ends in ' + hms(s).join(':'); }, 1000);

/* ---------- laboratorio (/?lab, antes /?demo): todos los experimentos, sin límite ---------- */
const QS = new URLSearchParams(location.search), DEMO = QS.has('lab') || QS.has('demo');
const LAB_DAILY = ['clock', 'bounce', 'drop', 'pool', 'laser', 'swing', 'balance', 'loop', 'bridge', 'spring', 'race', 'tower', 'gears', 'magnet', 'pulley'];
const LAB_OLD = ['flip', 'float', 'orbit', 'pour', 'jump'];
const LAB_NEW = ['cut'];
const labData = {}, labPick = new Set([...LAB_NEW, ...LAB_DAILY]);
let demoLevel = 2, demoRun = 0, labShuffle = false, labSkin = null, labTrail = null;
function labPaint() {
  document.querySelectorAll('[data-lab]').forEach(b => b.setAttribute('aria-pressed', labPick.has(b.dataset.lab) ? 'true' : 'false'));
  const n = labPick.size;
  $('demoPlay').textContent = n ? 'Play ' + n + (n === 1 ? ' experiment' : ' experiments') : 'Pick at least one';
  $('demoPlay').disabled = !n;
}
function labBuild() {
  for (const [id, list] of [['labNew', LAB_NEW], ['labDaily', LAB_DAILY], ['labOld', LAB_OLD]]) {
    const ul = $(id); ul.innerHTML = '';
    for (const g of list) { if (!ICONS[g]) continue; const li = document.createElement('li'); li.innerHTML = '<button class="exp" type="button" data-lab="' + g + '">' + ICONS[g] + '</button>'; ul.appendChild(li); }
  }
  // canicas de la tienda para probarlas aquí sin comprarlas
  const sk = $('labSkins'); sk.innerHTML = '';
  for (const it of SKINS) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'labskin'; b.dataset.skin = it.id; b.title = it.name; b.setAttribute('aria-label', it.name);
    b.innerHTML = '<canvas aria-hidden="true"></canvas>'; sk.appendChild(b);
  }
  const tr = $('labTrails'); tr.innerHTML = '';
  for (const it of TRAILS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.trail = it.id; b.textContent = it.name; tr.appendChild(b); }
  labPaint(); labLooks();
}
function labLooks() {
  const me = today?.user?.profile;
  const skin = labSkin || me?.skin || 'classic', trail = labTrail || me?.trail || 'classic';
  document.querySelectorAll('#labSkins [data-skin]').forEach(b => {
    b.setAttribute('aria-pressed', b.dataset.skin === skin ? 'true' : 'false');
    const g = fitCanvas(b.querySelector('canvas')); if (!g) return;
    const w = b.querySelector('canvas').clientWidth; g.clearRect(0, 0, w, w);
    window.PhysleGame.drawMarble(g, w / 2, w / 2, w / 2 - 3, skinOf(b.dataset.skin), 0.6);
  });
  document.querySelectorAll('#labTrails [data-trail]').forEach(b => b.setAttribute('aria-pressed', b.dataset.trail === trail ? 'true' : 'false'));
  window.PhysleGame.setSkin(skinOf(skin)); window.PhysleGame.setTrail(trailOf(trail));
}
$('demoHome').addEventListener('click', (ev) => {
  const t = ev.target.closest('button'); if (!t) return;
  const J = window.Juice;
  if (t.dataset.lab) { labPick.has(t.dataset.lab) ? labPick.delete(t.dataset.lab) : labPick.add(t.dataset.lab); J?.sfx.tap(); labPaint(); }
  else if (t.id === 'labAll') { [...LAB_NEW, ...LAB_DAILY].forEach(g => labPick.add(g)); J?.sfx.tap(); labPaint(); }
  else if (t.id === 'labNone') { labPick.clear(); J?.sfx.tap(); labPaint(); }
  else if (t.dataset.level) {
    demoLevel = Number(t.dataset.level); J?.sfx.tap();
    document.querySelectorAll('#demoLevels [data-level]').forEach(x => x.setAttribute('aria-pressed', x === t ? 'true' : 'false'));
  } else if (t.dataset.order) {
    labShuffle = t.dataset.order === 'shuffle'; J?.sfx.tap();
    document.querySelectorAll('#labOrder [data-order]').forEach(x => x.setAttribute('aria-pressed', x === t ? 'true' : 'false'));
  } else if (t.dataset.skin) { labSkin = t.dataset.skin; J?.sfx.pick(); labLooks(); t.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
  else if (t.dataset.trail) { labTrail = t.dataset.trail; J?.sfx.pick(); labLooks(); }
});
async function startDemo() {
  if (!labPick.size) return;
  let data = labData[demoLevel];
  try { data = data || (labData[demoLevel] = await (await fetch('lab/' + demoLevel + '.json?v=20261227a')).json()); } catch (e) { toast('Couldn’t load the lab.'); return; }
  let games = [...LAB_NEW, ...LAB_DAILY, ...LAB_OLD].filter(g => labPick.has(g) && data.games[g]);
  if (labShuffle) for (let i = games.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [games[i], games[j]] = [games[j], games[i]]; }
  const run = demoRun++;
  const full = games.map(g => { const vs = data.games[g]; return JSON.parse(JSON.stringify(vs[(run + Math.floor(Math.random() * vs.length)) % vs.length])); });
  const dayMeta = { n: 0, date: new Date().toISOString().slice(0, 10), level: demoLevel, W: data.W, H: data.H, FLOOR: data.FLOOR, R: data.R };
  const st = { day: dayMeta, attempt: { id: 'lab' + Date.now(), num: 1, index: 1, round: 0, scores: [], demo: true }, rounds: full.map(publicRound) };
  $('playLabel').textContent = 'Lab · ' + LEVEL[demoLevel];
  labLooks();
  show('play');
  let total = 0;
  window.PhysleGame.play(st, {
    submit: async (i, pred) => {
      if (!validPrediction(full[i], pred, data.W)) throw new Error('Invalid prediction.');
      const pts = scorePoints(full[i], pred); total += pts;
      return { pts, round: JSON.parse(JSON.stringify(full[i])), total, finished: i === full.length - 1, coins: null };
    },
    error: (msg) => toast(msg),
    done: showEnd,
  });
}
$('demoPlay').addEventListener('click', startDemo);

/* ---------- retos entre amigos (?vs=código) ----------
   Al terminar, «Challenge a friend» comparte un enlace con tu intento del reto común (A).
   Quien lo abre juega los mismos cinco experimentos, ve ronda a ronda lo que sacaste tú
   y al final quién gana. El reto se guarda en el navegador hasta que acaba el día. */
let vs = null, vsTally = [0, 0];
const VS_URL = new URLSearchParams(location.search).get('vs');
const vsName = () => vs?.player?.nickname || 'Your friend';
const vsActive = () => !!(vs && vs.today && !vs.mine);
const myA = () => today?.attempts?.find(a => a.set === 'A' && a.finished) || null;
async function loadChallenge() {
  const saved = store.get('vs', null);
  const code = VS_URL || (saved && saved.date === today?.day?.date ? saved.code : null);
  if (!code) return;
  try { vs = await api('/api/challenge/' + code); }
  catch (e) { vs = null; store.set('vs', null); if (VS_URL) toast(e.message); return; }
  if (vs.today && !vs.mine) store.set('vs', { code: vs.code, date: vs.date });
  if (VS_URL) {
    track('challenge_open', { today: vs.today, mine: vs.mine });
    const u = new URL(location.href); u.searchParams.delete('vs'); history.replaceState(null, '', u.pathname + u.search + u.hash);
  }
  vs.fromUrl = !!VS_URL;
  renderVs();
}
function vsRound(st, round, res) {
  if (!vsActive() || st.attempt.set !== 'A' || res.replay || vs.scores[round] == null) return res;
  const them = vs.scores[round];
  if (res.pts > them) vsTally[0]++; else if (res.pts < them) vsTally[1]++;
  return { ...res, vs: { name: vsName(), pts: them, tally: vsTally.slice() } };
}
function vsMarble(cv, skin, r = 15) {
  const g = fitCanvas(cv); if (!g) return;
  const w = cv.clientWidth, h = cv.clientHeight; g.clearRect(0, 0, w, h);
  window.PhysleGame.drawMarble(g, w / 2, h / 2, Math.min(r, w / 2 - 2), skinOf(skin), 0.5);
}
function vsWho(el, pl) {
  el.textContent = '';
  if (pl?.country) el.append(flag(pl.country) + ' ');
  const nm = document.createElement('b'); nm.textContent = pl?.nickname || 'Your friend'; if (pl?.color) paintName(nm, pl.color); el.appendChild(nm);
}
function renderVs() {
  const card = $('vsCard'), hc = $('homeChallenge');
  const mine = myA();
  hc.hidden = !mine;
  if (!vs || (!vs.today && !vs.fromUrl) || (vs.mine && !vs.fromUrl)) { card.hidden = true; return; }
  card.hidden = false; card.className = 'vs';
  card.innerHTML = '<canvas class="vs-ball" aria-hidden="true"></canvas><div class="vs-txt"><div class="vs-who"></div><p class="vs-msg"></p></div>';
  vsWho(card.querySelector('.vs-who'), vs.player);
  const msg = card.querySelector('.vs-msg'), btn = $('playBtn');
  if (vs.mine) { card.classList.add('mine'); card.querySelector('.vs-who').textContent = 'Your challenge link'; msg.textContent = 'This is the link you shared. Send it to a friend and see who wins!'; }
  else if (!vs.today) { msg.textContent = 'This challenge was for Gravle #' + vs.n + '. Today’s experiments are new: play them and challenge ' + vsName() + ' back!'; }
  else if (mine) {
    const d = mine.total - vs.total; card.classList.add(d > 0 ? 'won' : d < 0 ? 'lost' : 'tied');
    msg.innerHTML = 'You <b></b> · ' + '<span></span> <b></b> — <em></em>';
    const b = msg.querySelectorAll('b'); b[0].textContent = mine.total; b[1].textContent = vs.total; msg.querySelector('span').textContent = vsName();
    msg.querySelector('em').textContent = d > 0 ? 'you win by ' + d + '!' : d < 0 ? vsName() + ' wins by ' + (-d) : 'it’s a tie!';
  } else {
    card.classList.add('open');
    msg.innerHTML = 'challenges you: <b></b> on Gravle #<span></span>. Same 5 experiments. Can you beat it?';
    msg.querySelector('b').textContent = vs.total + ' / 500'; msg.querySelector('span').textContent = vs.n;
    if (!btn.disabled && !today.attempts.some(a => !a.finished)) setPlay('Accept the challenge', 'Same 5 experiments as ' + vsName());
  }
  requestAnimationFrame(() => vsMarble(card.querySelector('.vs-ball'), vs.mine ? today?.user?.profile?.skin : vs.player?.skin, 17));
}
function renderVsEnd(r) {
  const el = $('vsEnd');
  if (!vsActive() || r.attempt.set !== 'A') { el.hidden = true; return; }
  const me = today.user?.profile, d = r.total - vs.total, J = window.Juice;
  el.hidden = false; el.className = 'vsend ' + (d > 0 ? 'won' : d < 0 ? 'lost' : 'tied');
  el.innerHTML = '<div class="vse-head"></div><div class="vse-sides"><div class="vse-side you"><canvas aria-hidden="true"></canvas><span class="vse-name">You</span><b class="vse-total"></b></div>'
    + '<span class="vse-vs">VS</span><div class="vse-side them"><canvas aria-hidden="true"></canvas><span class="vse-name"></span><b class="vse-total"></b></div></div><div class="vse-rounds"></div>';
  el.querySelector('.vse-head').textContent = d > 0 ? 'You beat ' + vsName() + '!' : d < 0 ? vsName() + ' wins this one' : 'Dead heat!';
  vsWho(el.querySelector('.them .vse-name'), vs.player);
  el.querySelector('.you .vse-total').textContent = r.total; el.querySelector('.them .vse-total').textContent = vs.total;
  const rounds = el.querySelector('.vse-rounds');
  r.scores.forEach((s, i) => {
    const t = vs.scores[i] ?? 0, row = document.createElement('div');
    row.className = 'vse-row ' + (s > t ? 'w' : s < t ? 'l' : 't');
    row.innerHTML = '<b class="a"></b><span class="bar a"><i></i></span><span class="nm"></span><span class="bar b"><i></i></span><b class="b"></b>';
    row.querySelector('b.a').textContent = s; row.querySelector('b.b').textContent = t;
    row.querySelector('.nm').textContent = window.PhysleGame.TYPE_NAME[r.types[i]];
    row.querySelector('.bar.a i').style.setProperty('--w', s + '%'); row.querySelector('.bar.b i').style.setProperty('--w', t + '%');
    row.style.setProperty('--d', (1.9 + i * 0.12) + 's');
    rounds.appendChild(row);
  });
  requestAnimationFrame(() => { vsMarble(el.querySelector('.you canvas'), me?.skin, 18); vsMarble(el.querySelector('.them canvas'), vs.player?.skin, 18); });
  track('challenge_result', { win: d > 0, diff: d });
  if (J && !J.reduce) {
    el.animate([{ transform: 'translateY(16px) scale(.97)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 1500, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' });
    setTimeout(() => {
      if ($('end').hidden) return;
      const b = el.getBoundingClientRect();
      if (d > 0) { J.sfx.fanfare(); J.confetti(b.left + b.width / 2, b.top + 30, { n: 110, power: 1 }); J.slam(el, 'YOU WIN!', 'g'); }
      else if (d === 0) J.sfx.ok();
      else J.sfx.bad();
    }, 1900);
  }
}
async function shareChallenge() {
  const a = myA(); if (!a) { toast('Finish today’s shared challenge first.'); return; }
  const url = 'https://' + SITE + '/?vs=' + a.code;
  const text = 'I scored ' + a.total + '/500 on Gravle #' + today.day.n + ' 🧪 Same 5 physics experiments. Can you beat me?';
  track('challenge_share', { score: a.total, native: !!navigator.share }); hit('challenge_share');
  if (navigator.share) { try { await navigator.share({ title: 'Gravle challenge', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text + '\n' + url); toast('Challenge link copied! Send it to a friend.'); }
  catch (e) { prompt('Copy your challenge link:', url); }
}
$('challengeBtn').addEventListener('click', shareChallenge);
$('homeChallenge').addEventListener('click', shareChallenge);

/* ---------- canicas de racha: celebración al desbloquear ---------- */
function queueUnlocks() {
  const u = today?.streak?.unlocked;
  if (u?.length) store.set('unlockQ', [...new Set([...store.get('unlockQ', []), ...u])]);
}
function showUnlocks() {
  const q = store.get('unlockQ', []);
  if (!q.length || document.querySelector('.unlock')) return;
  store.set('unlockQ', q.slice(1));
  const it = SKINS.find(x => x.id === q[0]); if (!it) return showUnlocks();
  const J = window.Juice, calm = !J || J.reduce;
  const ov = document.createElement('div'); ov.className = 'unlock'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'New marble unlocked: ' + it.name);
  ov.innerHTML = '<div class="ucard"><div class="urays" aria-hidden="true"></div><small class="ustreak"></small><canvas class="uball" aria-hidden="true"></canvas>'
    + '<b class="utitle">New marble!</b><span class="uname"></span><p class="unote">Exclusive: it can’t be bought, only earned.</p>'
    + '<div class="ubtns"><button class="btn" type="button" data-eq>Equip it</button><button class="btn ghost" type="button" data-close>Later</button></div></div>';
  ov.querySelector('.ustreak').textContent = '🔥 ' + it.streak + '-day streak reward';
  ov.querySelector('.uname').textContent = it.name;
  document.body.appendChild(ov);
  const cv = ov.querySelector('.uball'), t0 = performance.now();
  let raf = 0;
  const loop = (now) => {
    if (!ov.isConnected) return;
    const g = fitCanvas(cv);
    if (g) {
      const w = cv.clientWidth, h = cv.clientHeight, t = (now - t0) / 1000, rad = w * 0.34, ground = h / 2;
      let y = ground, def = null;
      if (!calm && t < 0.45) { const u = t / 0.45; y = -rad + (ground + rad) * u * u; def = { ax: Math.PI / 2, sx: 1 + 0.25 * u, sy: 1 - 0.12 * u, push: 0 }; }
      else if (!calm) { const a = t - 0.45, s0 = 0.4 * Math.exp(-a * 6) * Math.cos(a * 20); if (Math.abs(s0) > 0.01) def = { ax: -Math.PI / 2, sx: 1 - s0, sy: 1 + s0 * 0.7, push: s0 }; y = ground - 6 * Math.sin(t * 2.2); }
      g.clearRect(0, 0, w, h);
      window.PhysleGame.drawMarble(g, w / 2, y, rad, it.look, t * 1.6, def);
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const close = () => { cancelAnimationFrame(raf); ov.remove(); setTimeout(showUnlocks, 400); };
  ov.querySelector('[data-close]').addEventListener('click', close);
  ov.querySelector('[data-eq]').addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    try { const res = await api('/api/shop/equip', { method: 'POST', body: { kind: 'skin', id: it.id } }); today.user.profile = res.profile; renderAccount(); toast(it.name + ' equipped!'); J?.sfx.pick(); }
    catch (e) { toast(e.message); }
    close();
  });
  track('streak_unlock', { item: it.id });
  if (calm) return;
  ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
  ov.querySelector('.ucard').animate([{ transform: 'scale(.5) rotate(-6deg)', opacity: 0 }, { transform: 'scale(1.06) rotate(1deg)', opacity: 1, offset: 0.65 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.3,1.5,.5,1)' });
  setTimeout(() => {
    J.sfx.fanfare(); J.buzz([20, 40, 60]);
    const b = cv.getBoundingClientRect(), pal = { ember: ['#ff7a1a', '#ffd36e', '#c2410c'], aurora: ['#3cffb0', '#4cc9ff', '#b47cff'], nova: ['#ffd36e', '#ff4fd8', '#ffffff'] }[it.id];
    J.confetti(b.left + b.width / 2, b.top + b.height / 2, { n: it.streak >= 30 ? 180 : 120, power: 1.1, colors: pal });
    setTimeout(() => J.confetti(b.left + b.width / 2, b.top + b.height / 2, { n: 80, power: 0.9, colors: pal }), 450);
  }, 480);
}

/* ---------- primera visita: bienvenida y calentamiento ----------
   Quien entra por primera vez juega antes de leer: dos rondas fáciles guiadas con un dedo
   (tocar dónde cae y elegir un imán), su primer acierto con todo el «juice», y de ahí
   directo al reto de hoy. El registro se ofrece después de la primera partida, no antes. */
const FIRST = !DEMO && !store.get('ftue') && !Object.keys(store.get('played', {})).length;
let warm = null, welcomeRaf = 0, coachTimer = 0;
function openWelcome() {
  show('welcome'); track('ftue_view');
  const cv = $('welcomeCv'); cancelAnimationFrame(welcomeRaf);
  const loop = (now) => {
    if ($('welcome').hidden) { welcomeRaf = 0; return; }
    const g = fitCanvas(cv); if (g) window.PhysleGame.preview(g, cv.clientWidth, cv.clientHeight, skinOf(today?.user?.profile?.skin), trailOf('rainbow'), now / 1000, false);
    welcomeRaf = requestAnimationFrame(loop);
  };
  welcomeRaf = requestAnimationFrame(loop);
}
function leaveWelcome(how) {
  store.set('ftue', how); cancelAnimationFrame(welcomeRaf); welcomeRaf = 0;
}
$('warmSkip').addEventListener('click', () => { leaveWelcome('skipped'); track('ftue_skip'); show('home'); if (today) renderHome(); });
$('warmGo').addEventListener('click', startWarmup);
async function startWarmup() {
  track('ftue_start');
  let data;
  try { data = await (await fetch('warmup.json?v=20261227a')).json(); } catch (e) { leaveWelcome('skipped'); show('home'); return; }
  leaveWelcome('started');
  const full = data.rounds.map(r => JSON.parse(JSON.stringify(r)));
  const st = { day: { n: 0, date: today?.day?.date || '', level: 1, W: data.W, H: data.H, FLOOR: data.FLOOR, R: data.R },
    attempt: { id: 'warm' + Date.now(), num: 1, index: 1, round: 0, scores: [], demo: true }, rounds: full.map(publicRound) };
  $('playLabel').textContent = 'Warm-up · doesn’t count';
  show('play');
  warm = { scores: [], rounds: st.rounds }; $('play').classList.add('warming');
  window.PhysleGame.play(st, {
    submit: async (i, pred) => {
      const pts = scorePoints(full[i], pred); warm.scores.push(pts); track('ftue_round', { round: i + 1, pts });
      return { pts, round: JSON.parse(JSON.stringify(full[i])), total: warm.scores.reduce((a, b) => a + b, 0), finished: i === full.length - 1, coins: null };
    },
    error: (m) => toast(m),
    done: warmDone,
  });
  clearInterval(coachTimer); coachTimer = setInterval(coachTick, 120); coachTick();
}
// El «entrenador»: un bocadillo y un dedo que señalan qué hacer en cada momento.
function coachTick() {
  const c = $('coach'), go = $('go');
  if (!warm || $('play').hidden) { c.hidden = true; $('play').classList.remove('warming'); go.classList.remove('coachpulse'); clearInterval(coachTimer); return; }
  const i = warm.scores.length, r = warm.rounds[i], label = go.textContent;
  const aim = label === 'Go!' && $('result').hidden;
  let msg = '', finger = null;
  if (aim && go.disabled) {
    if (r?.type === 'drop') { msg = 'Where will the marble land? <b>Tap the floor</b> where you think it hits.'; finger = 'scan'; }
    else if (r?.type === 'magnet') { msg = 'Which magnet grabs the steel ball? <b>Tap a magnet.</b>'; finger = 'mags'; }
    else msg = 'Make your guess on the scene.';
  } else if (aim) msg = 'Locked in? <b>Hit Go!</b> and watch what happens!';
  go.classList.toggle('coachpulse', (aim && !go.disabled) || (!$('result').hidden && !go.disabled));
  if (!msg) { c.hidden = true; return; }
  if (c.hidden || c.dataset.msg !== msg) {
    c.hidden = false; c.dataset.msg = msg; $('coachMsg').innerHTML = msg;
    const f = $('coachFinger'); f.className = 'cfinger' + (finger ? ' ' + finger : ''); f.hidden = !finger;
    if (finger === 'mags' && r.mags) r.mags.slice(0, 2).forEach((m, k) => { f.style.setProperty('--x' + (k + 1), (m.x / 4) + '%'); f.style.setProperty('--y' + (k + 1), (m.y / 6) + '%'); });
    const J = window.Juice; if (J && !J.reduce) c.querySelector('.cbubble').animate([{ opacity: 0, scale: '.94' }, { opacity: 1, scale: '1' }], { duration: 280, easing: 'cubic-bezier(.3,1.5,.5,1)' });
  }
}
function warmDone() {
  $('play').classList.remove('warming');
  clearInterval(coachTimer); $('coach').hidden = true; $('go').classList.remove('coachpulse');
  store.set('ftue', 'done');
  const sc = warm.scores, tot = sc.reduce((a, b) => a + b, 0); warm = null;
  track('ftue_done', { score: tot });
  $('weTitle').textContent = tot >= 160 ? 'You’re a natural!' : tot >= 90 ? 'Not bad for a first try!' : 'Physics is sneaky, right?';
  $('weSub').textContent = tot >= 160 ? 'Your physics instinct is strong. Let’s see how you do on today’s real experiments.' : 'That’s the fun: it looks easy until you see what really happens. The real ones are just as surprising.';
  const box = $('weScores'); box.innerHTML = '';
  sc.forEach((p, k) => { const d = document.createElement('div'); d.className = 'wes ' + band(p); d.innerHTML = '<small></small><b>+0</b>'; d.firstChild.textContent = ['Landing', 'Magnets'][k] || 'Round ' + (k + 1); box.appendChild(d); });
  const ul = $('weExps'); ul.innerHTML = '';
  for (const g of today?.day?.games?.A || []) if (ICONS[g]) { const li = document.createElement('li'); li.innerHTML = '<button class="exp" type="button" data-how="' + g + '">' + ICONS[g] + '</button>'; ul.appendChild(li); }
  $('weGo').textContent = vsActive() ? 'Accept ' + vsName() + '’s challenge' : 'Play today’s 5 experiments';
  show('warmEnd');
  const J = window.Juice; if (!J || J.reduce) { box.querySelectorAll('b').forEach((b, k) => { b.textContent = '+' + sc[k]; }); return; }
  box.querySelectorAll('.wes').forEach((el, k) => {
    el.animate([{ transform: 'scale(.4) rotate(-8deg)', opacity: 0 }, { transform: 'scale(1.1) rotate(2deg)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 250 + k * 260, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' });
    setTimeout(() => { J.roll(el.querySelector('b'), sc[k], { ms: 500, prefix: '+' }); J.sfx.tick(); }, 300 + k * 260);
  });
  setTimeout(() => { const b = $('weTitle').getBoundingClientRect(); J.sfx.fanfare(); J.confetti(b.left + b.width / 2, b.top + 20, { n: 110, power: 1 }); }, 300);
  ul.querySelectorAll('li').forEach((li, k) => li.animate([{ transform: 'translateY(12px) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 900 + k * 90, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' }));
  $('weGo').animate([{ transform: 'scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 400, delay: 1400, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' });
}
$('weGo').addEventListener('click', () => { track('ftue_play'); if (today) renderHome(); startAttempt(); });

/* ---------- recordatorios y app instalable ----------
   Un aviso al día cuando salen los experimentos nuevos, y otro si tu racha se acaba esa noche.
   Se ofrece al terminar una partida (el mejor momento para pedir permiso). En iPhone los
   avisos solo funcionan con Gravle en la pantalla de inicio, así que allí se explica cómo. */
const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let swReg = null, installEvt = null, pushOn = false;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then(r => { swReg = r; pushState(); }).catch(() => {});
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
const b64ToBytes = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function pushState() {
  if (!PUSH_OK || !swReg || Notification.permission !== 'granted') { pushOn = false; return; }
  const sub = await swReg.pushManager.getSubscription().catch(() => null);
  pushOn = !!sub;
  if (sub && today) syncPush(sub);
}
function syncPush(sub) {
  const played = store.get('played', {}), last = Object.keys(played).sort().pop() || null;
  const j = sub.toJSON();
  api('/api/push/sync', { method: 'POST', body: { endpoint: j.endpoint, keys: j.keys, streak: streakCount(), played: !!(played[today.day.date] || today.streak?.today), lastPlay: last } }).catch(() => {});
}
async function enablePush(btn) {
  if (btn) btn.disabled = true;
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast(perm === 'denied' ? 'Notifications are blocked. You can allow them in your browser settings.' : 'No problem, maybe later.'); return false; }
    swReg = swReg || await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const { key } = await api('/api/push/key');
    const sub = await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    syncPush(sub); pushOn = true; track('push_on', { ios: IOS, app: STANDALONE });
    const J = window.Juice; J?.sfx.ding(); J?.buzz([15, 30]);
    toast('Reminders on 🔔 See you tomorrow!');
    return true;
  } catch (e) { console.error(e); toast('Couldn’t turn on reminders in this browser. Try Chrome, or add Gravle to your Home Screen.'); return false; }
  finally { if (btn) btn.disabled = false; }
}
function renderRemind(isDemo) {
  const card = $('remindCard');
  const snoozed = (store.get('remindSnooze', 0) || 0) > Date.now();
  const iosHelp = IOS && !STANDALONE;
  if (isDemo || pushOn || snoozed || (!PUSH_OK && !iosHelp)) { card.hidden = true; return; }
  const n = streakCount();
  card.hidden = false; card.innerHTML = '';
  const head = document.createElement('div'); head.className = 'rhead';
  head.innerHTML = '<span class="bell" aria-hidden="true">🔔</span><div><b></b><p></p></div>';
  head.querySelector('b').textContent = n >= 2 ? 'Don’t lose your ' + n + '-day streak' : 'Never miss a Gravle';
  head.querySelector('p').textContent = iosHelp ? 'Add Gravle to your Home Screen to get a reminder when new experiments drop.' : 'One reminder when new experiments drop, and one if your streak is about to end. No spam.';
  card.appendChild(head);
  if (iosHelp) {
    const ol = document.createElement('ol'); ol.className = 'ios-steps';
    ol.innerHTML = '<li>Tap <b>Share</b> <span class="ios-share" aria-hidden="true"></span> in Safari</li><li>Choose <b>Add to Home Screen</b></li><li>Open Gravle from your Home Screen and tap <b>Remind me</b></li>';
    card.appendChild(ol);
  }
  const bar = document.createElement('div'); bar.className = 'rbar';
  if (!iosHelp) { const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = '🔔 Remind me'; b.addEventListener('click', async () => { if (await enablePush(b)) { card.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.96)' }], { duration: 260, fill: 'forwards' }).onfinish = () => { card.hidden = true; }; } }); bar.appendChild(b); }
  if (installEvt && !STANDALONE) { const b = document.createElement('button'); b.className = 'btn ghost'; b.type = 'button'; b.textContent = 'Install app'; b.addEventListener('click', async () => { installEvt.prompt(); const r = await installEvt.userChoice.catch(() => null); track('app_install', { outcome: r?.outcome }); installEvt = null; renderRemind(); }); bar.appendChild(b); }
  const later = document.createElement('button'); later.className = 'linkbtn'; later.type = 'button'; later.textContent = 'Not now';
  later.addEventListener('click', () => { store.set('remindSnooze', Date.now() + 3 * 864e5); track('push_later'); card.hidden = true; });
  bar.appendChild(later); card.appendChild(bar);
  const J = window.Juice; if (J && !J.reduce) card.animate([{ transform: 'translateY(12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: 2600, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' });
}

/* ---------- estadísticas personales ----------
   Números que ruedan, tu «ADN de físico» por experimento, el calendario de las últimas
   6 semanas y tu mejor partida. Se puede compartir como imagen. */
let statsData = null, statsBack = 'home';
async function openStats(from) {
  statsBack = from || curPage; show('stats'); track('stats_view');
  $('stTiles').innerHTML = '<p class="note">Loading your stats…</p>'; $('stDna').innerHTML = ''; $('stCal').innerHTML = ''; $('stBest').innerHTML = '';
  try { statsData = await api('/api/stats'); } catch (e) { $('stTiles').innerHTML = ''; toast(e.message); return; }
  renderStats(statsData);
}
function renderStats(d) {
  const J = window.Juice, calm = !J || J.reduce, p = d.profile;
  $('stName').textContent = ''; 
  if (p) { const nm = document.createElement('span'); nm.textContent = p.nickname; paintName(nm, p.color); $('stName').append(flag(p.country) + ' ', nm); }
  else $('stName').textContent = 'Guest player';
  $('stSince').textContent = d.first ? 'Playing since ' + fmtShort.format(new Date(d.first + 'T12:00:00')) + ' · ' + d.days + (d.days === 1 ? ' day' : ' days') : 'No games yet';
  requestAnimationFrame(() => { const cv = $('stBall'), g = fitCanvas(cv); if (g) { g.clearRect(0, 0, cv.clientWidth, cv.clientHeight); window.PhysleGame.drawMarble(g, cv.clientWidth / 2, cv.clientHeight / 2, cv.clientWidth / 2 - 3, skinOf(p?.skin), 0.5); } });
  // fichas
  const tiles = [['Games', d.played, ''], ['Average', d.avg, '/500'], ['Best', d.best?.total ?? 0, '/500'], ['Streak', d.streak, d.streak === 1 ? ' day' : ' days', 'fire'], ['Best streak', d.bestStreak, d.bestStreak === 1 ? ' day' : ' days'], ['Perfect rounds', d.perfect, '', 'gold']];
  const box = $('stTiles'); box.innerHTML = '';
  tiles.forEach(([k, v, unit, cls], i) => {
    const t = document.createElement('div'); t.className = 'sttile' + (cls ? ' ' + cls : '');
    t.innerHTML = '<small></small><b>0</b><span></span>'; t.children[0].textContent = k; t.children[2].textContent = unit;
    box.appendChild(t);
    if (calm) t.children[1].textContent = v;
    else { t.animate([{ transform: 'translateY(10px) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: 80 + i * 70, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' }); setTimeout(() => J.roll(t.children[1], v, { ms: 700, ticks: i === 0 }), 150 + i * 70); }
  });
  // ADN: media por experimento
  const dna = $('stDna'); dna.innerHTML = '';
  const ex = d.experiments;
  $('stDnaNote').textContent = !ex.length ? 'Play a few days to see which experiments are your thing.' : ex.length < 3 ? 'Keep playing: the more experiments you try, the clearer your profile gets.'
    : 'Strongest: ' + window.PhysleGame.TYPE_NAME[ex[0].type] + ' · Needs work: ' + window.PhysleGame.TYPE_NAME[ex[ex.length - 1].type];
  ex.forEach((e, i) => {
    const row = document.createElement('div'); row.className = 'dnarow ' + band(e.avg) + (i === 0 && ex.length >= 3 ? ' top' : '') + (i === ex.length - 1 && ex.length >= 3 ? ' low' : '');
    row.innerHTML = '<span class="dico"></span><span class="dnm"></span><span class="dbar"><i></i></span><b></b>';
    row.querySelector('.dico').innerHTML = (ICONS[e.type] || '').replace(/<\/svg>[\s\S]*$/, '</svg>');
    row.querySelector('.dnm').textContent = window.PhysleGame.TYPE_NAME[e.type] + ' ×' + e.n;
    row.querySelector('i').style.setProperty('--w', e.avg + '%'); row.querySelector('i').style.animationDelay = (0.5 + i * 0.06) + 's';
    row.querySelector('b').textContent = e.avg;
    dna.appendChild(row);
  });
  // calendario (lunes a domingo)
  const cal = $('stCal'); cal.innerHTML = '';
  ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach(x => { const h = document.createElement('span'); h.className = 'cwd'; h.textContent = x; cal.appendChild(h); });
  // empieza en la semana de tu primera partida (como mucho 6 semanas atrás, como poco 2)
  const mon = (iso) => { const t = new Date(iso + 'T12:00:00Z'); return new Date(t.getTime() - ((t.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); };
  let from = d.first ? mon(d.first) : d.calendar[d.calendar.length - 14].date;
  if (from > d.calendar[d.calendar.length - 14].date) from = mon(d.calendar[d.calendar.length - 14].date);
  const days = d.calendar.filter(c => c.date >= from);
  const first = new Date(days[0].date + 'T12:00:00Z'), pad = (first.getUTCDay() + 6) % 7;
  for (let i = 0; i < pad; i++) cal.appendChild(document.createElement('span'));
  days.forEach((c, i) => {
    const el = document.createElement('span');
    el.className = 'cday' + (c.best != null ? ' ' + (c.best >= 420 ? 'g' : c.best >= 300 ? 'y' : 'r') : c.frozen ? ' fz' : '') + (c.date === d.today ? ' today' : '');
    el.title = c.date + (c.best != null ? ' · ' + c.best : c.frozen ? ' · streak freeze' : '');
    el.textContent = c.frozen && c.best == null ? '❄' : String(Number(c.date.slice(8)));
    if (!calm && c.best != null) el.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.15)', offset: 0.6 }, { transform: 'none' }], { duration: 320, delay: 600 + i * 18, easing: 'ease-out', fill: 'backwards' });
    cal.appendChild(el);
  });
  // mejor partida
  $('stBestBox').hidden = !d.best;
  if (d.best) {
    const b = $('stBest'); b.innerHTML = '<div class="sbtop"><b></b><span></span></div><div class="sbrows"></div>';
    b.querySelector('b').textContent = d.best.total; b.querySelector('span').textContent = (d.best.n ? 'Gravle #' + d.best.n + ' · ' : '') + fmtShort.format(new Date(d.best.date + 'T12:00:00'));
    d.best.scores.forEach((v, i) => { const r = document.createElement('div'); r.className = 'sbrow'; r.innerHTML = '<span class="sq ' + band(v) + '"></span><span></span><b></b>'; r.children[1].textContent = window.PhysleGame.TYPE_NAME[d.best.types[i]] || 'Round ' + (i + 1); r.children[2].textContent = v; b.querySelector('.sbrows').appendChild(r); });
  }
  $('stGuest').hidden = !!p;
  if (!p) $('stGuest').innerHTML = 'These stats live on this device only. <button class="link" type="button" id="stSign">Sign up</button> to keep them everywhere and collect streak marbles.';
  $('stSign')?.addEventListener('click', () => openAuth(true));
  $('stShare').hidden = !d.played;
}
$('statsBack').addEventListener('click', () => { if (statsBack === 'end') show('end'); else { show('home'); if (today) renderHome(); } });
$('homeStats').addEventListener('click', () => openStats('home'));
$('homeHow').addEventListener('click', () => { track('howto_tile'); startWarmup(); });
$('endStats').addEventListener('click', () => openStats('end'));
$('acctStats').addEventListener('click', () => { $('accountDlg').close(); openStats(curPage === 'end' ? 'end' : 'home'); });
$('stShare').addEventListener('click', async () => {
  const d = statsData, btn = $('stShare'); if (!d) return;
  btn.disabled = true; btn.textContent = 'Making image…'; track('stats_share');
  try {
    const ex = d.experiments;
    const blob = await makeStatsCard({
      name: d.profile ? d.profile.nickname : 'My Gravle stats', flag: d.profile ? flag(d.profile.country) : '',
      tiles: [['Games', d.played], ['Average', d.avg], ['Best', d.best?.total ?? 0], ['Best streak', d.bestStreak]],
      top: ex.slice(0, 3).map(e => ({ name: window.PhysleGame.TYPE_NAME[e.type], avg: e.avg, icon: (ICONS[e.type] || '').replace(/<\/svg>[\s\S]*$/, '</svg>') })),
      calendar: d.calendar.slice(-28), host: SITE,
    });
    const file = new File([blob], 'gravle-stats.png', { type: 'image/png' });
    const text = 'My Gravle stats 🧪 ' + d.played + ' games · best ' + (d.best?.total ?? 0) + '/500 · ' + d.bestStreak + '-day best streak. Can you beat me? https://' + SITE;
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text }); } catch (e) { if (e.name !== 'AbortError') throw e; } }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Image saved. Share it wherever you like!'); }
  } catch (e) { console.error(e); toast('Couldn’t create the image.'); }
  btn.disabled = false; btn.textContent = 'Share my stats';
});

/* ---------- arranque ---------- */
(async () => {
  if (FIRST) openWelcome();                 // sin esperar a la red: nada de parpadeos
  try { await initAuth(); } catch (e) { console.error(e); }
  await refresh();
  if (!DEMO) await loadChallenge();
  loadVideos();
  pushState();
  // Si en realidad ya jugaba (con cuenta, desde otro dispositivo), no hace falta bienvenida.
  if (FIRST && (today?.attempts?.length || today?.streak?.n) && !$('welcome').hidden) { leaveWelcome('returning'); show('home'); renderHome(); }
  if (!$('home').hidden) setTimeout(showUnlocks, 900);
  if (DEMO) { show('demoHome'); labBuild(); }
})();
