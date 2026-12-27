// Servidor de Physle (Cloudflare Worker).
// - Sirve la web estática de public/.
// - Bloquea la descarga directa de los retos (llevan las respuestas).
// - Puntúa cada ronda: el navegador envía la predicción y recibe el resultado.
// - Limita los intentos por día, guarda cuentas y calcula los rankings.
import { publicRound, validPrediction, scorePoints } from '../public/scoring.js';
import { COUNTRIES } from '../public/countries.js';
import { WELCOME_COINS, coinsFor, findItem, priceOf, STREAK_SKINS } from '../public/shop.js';
import { botsFor } from './bots.js';
import { gusFor } from './gus.js';
import { sendPushes, syncSub, vapidPublic, pushMessage } from './push.js';

const MAX_ATTEMPTS = 2;          // en el futuro: +1 viendo un vídeo
const SETS = ['A', 'B', 'B'];    // reto que toca en cada intento
const COUNTRY_SET = new Set(COUNTRIES);

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/days/')) {     // los retos no se descargan: se ve la página 404
      const page = await env.ASSETS.fetch(new Request(new URL('/404.html', url)));
      return new Response(page.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      return await route(req, env, url);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong on our side. Please try again in a moment.' }, 500);
    }
  },
  // Limpieza diaria: las partidas sin cuenta se borran a los 12 meses (como dice la política de privacidad).
  async scheduled(event, env) {
    // Recordatorios: «*/5 16» = los experimentos de hoy ya están; «*/5 20» = tu racha se acaba esta noche.
    if (event.cron.includes(' 16 ') || event.cron.includes(' 20 ')) {
      const d = today(env), kind = event.cron.includes(' 20 ') ? 'risk' : 'new';
      try { console.log('push', kind, JSON.stringify(await sendPushes(env, kind, d, addDays(d, -1)))); } catch (e) { if (!/no such table/i.test(String(e))) throw e; }
      return;
    }
    const limit = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    await env.DB.prepare('DELETE FROM attempts WHERE uid IS NULL AND date < ?').bind(limit).run();
  },
};

/* ---------------- fechas ---------------- */
const tz = (env) => env.TIMEZONE || 'Europe/Madrid';
function today(env) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz(env) }).format(new Date()); }
function secondsToReset(env) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz(env), hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return 86400 - (Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second));
}
function weekRange(date) {               // lunes a domingo
  const d = new Date(date + 'T12:00:00Z'), wd = (d.getUTCDay() + 6) % 7;
  const mon = new Date(d.getTime() - wd * 864e5);
  return [mon.toISOString().slice(0, 10), new Date(mon.getTime() + 6 * 864e5).toISOString().slice(0, 10)];
}
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const minuteNow = (env) => Math.floor((86400 - secondsToReset(env)) / 60);
const dayDiff = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/* ---------------- retos ---------------- */
const dayCache = new Map();
async function loadDay(env, date) {
  if (dayCache.has(date)) return dayCache.get(date);
  const res = await env.ASSETS.fetch(new Request('https://assets.local/days/' + date + '.json'));
  if (!res.ok) throw new HttpError(404, 'There’s no challenge for this day yet.');
  const day = await res.json();
  if (dayCache.size > 8) dayCache.delete(dayCache.keys().next().value);
  dayCache.set(date, day);
  return day;
}
const dayMeta = (d) => ({ n: d.n, date: d.date, level: d.level, W: d.W, H: d.H, FLOOR: d.FLOOR, R: d.R,
  games: { A: d.sets.A.map(r => r.type), B: d.sets.B.map(r => r.type) } });   // qué experimentos tocan hoy

/* ---------------- identidad ---------------- */
async function identify(req, env, { requireUser = false } = {}) {
  const device = req.headers.get('x-device') || '';
  if (!/^[A-Za-z0-9-]{8,64}$/.test(device)) throw new HttpError(400, 'Missing device identifier.');
  let uid = null;
  const auth = req.headers.get('authorization') || '';
  if (auth.startsWith('Bearer ')) uid = await verifyToken(auth.slice(7), env);
  if (requireUser && !uid) throw new HttpError(401, 'You need to sign in.');
  return { device, uid, player: uid ? 'u:' + uid : 'd:' + device };
}

// Verificación de los tokens de Firebase Auth (JWT firmado por Google, RS256).
let jwks = null, jwksExpiry = 0;
async function googleKeys() {
  if (jwks && Date.now() < jwksExpiry) return jwks;
  const res = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  const body = await res.json();
  const maxAge = Number((res.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 3600);
  jwks = body.keys; jwksExpiry = Date.now() + maxAge * 1000;
  return jwks;
}
const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function verifyToken(token, env) {
  // Solo para desarrollo local (.dev.vars): nunca se activa en producción.
  if (env.ALLOW_TEST_AUTH === '1' && token.startsWith('test:')) return token.slice(5);
  const project = env.FIREBASE_PROJECT_ID;
  if (!project) throw new HttpError(503, 'Accounts aren’t set up yet.');
  const parts = token.split('.');
  if (parts.length !== 3) throw new HttpError(401, 'Invalid session. Please sign in again.');
  const header = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
  const jwk = (await googleKeys()).find(k => k.kid === header.kid);
  if (header.alg !== 'RS256' || !jwk) throw new HttpError(401, 'Invalid session. Please sign in again.');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  const now = Date.now() / 1000;
  if (!ok || claims.aud !== project || claims.iss !== 'https://securetoken.google.com/' + project ||
      !claims.sub || claims.exp < now || claims.iat > now + 300) throw new HttpError(401, 'Your session expired. Please sign in again.');
  return claims.sub;
}

/* ---------------- rutas ---------------- */
async function route(req, env, url) {
  const path = url.pathname, method = req.method;
  if (path === '/api/today' && method === 'GET') return getToday(req, env);
  if (path === '/api/attempt' && method === 'POST') return startAttempt(req, env);
  let m = path.match(/^\/api\/attempt\/(\d+)\/round$/);
  if (m && method === 'POST') return playRound(req, env, Number(m[1]));
  if (path === '/api/leaderboard' && method === 'GET') return leaderboard(req, env, url);
  if (path === '/api/pulse' && method === 'GET') return pulse(env, url);
  if (path === '/api/hit' && method === 'POST') return hit(req, env);
  m = path.match(/^\/api\/challenge\/([0-9a-z]{1,8})$/);
  if (m && method === 'GET') return getChallenge(req, env, m[1]);
  if (path === '/api/shop/buy' && method === 'POST') return shopBuy(req, env);
  if (path === '/api/shop/equip' && method === 'POST') return shopEquip(req, env);
  if (path === '/api/shop/freeze' && method === 'POST') return buyFreeze(req, env);
  if (path.startsWith('/api/push/')) return pushRoute(req, env, url, path, method);
  if (path === '/api/waitlist' && method === 'POST') return joinWaitlist(req, env);
  if (path === '/api/waitlist/count' && method === 'GET') return waitlistCount(env);
  if (path === '/api/stats' && method === 'GET') return getStats(req, env);
  if (path === '/api/me') {
    if (method === 'GET') return getMe(req, env);
    if (method === 'PUT') return putMe(req, env);
    if (method === 'DELETE') return deleteMe(req, env);
  }
  throw new HttpError(404, 'Not found.');
}

/* ---------------- pulso diario (retrospectiva) ----------------
   Contadores agregados por día: cuántas partidas llegan de cada red, cuántas veces se juega
   cada reto de un vídeo y cuántos clips se crean. Son sumas: no guardan quién fue. La tabla
   se crea sola la primera vez. */
const SOURCES = new Set(['youtube', 'tiktok', 'instagram', 'x', 'reddit', 'google', 'friend', 'video', 'push', 'app', 'directory', 'other', 'direct']);
const HITS = new Set(['visit', 'video', 'clip_ready', 'clip_share', 'challenge_share']);
async function bump(env, kind, key) {
  const run = () => env.DB.prepare('INSERT INTO daily_counts (date, kind, key, n) VALUES (?, ?, ?, 1) ON CONFLICT (date, kind, key) DO UPDATE SET n = n + 1').bind(today(env), kind, key).run();
  try { await run(); } catch (e) {
    if (!/no such table/i.test(String(e))) throw e;
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS daily_counts (date TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (date, kind, key))').run();
    await run();
  }
}
const sourceOf = (req) => { const s = req.headers.get('x-src') || 'direct'; return SOURCES.has(s) ? s : 'other'; };
async function hit(req, env) {
  const b = await req.json().catch(() => ({}));
  if (!HITS.has(b.kind)) throw new HttpError(400, 'Unknown event.');
  const key = b.kind === 'video' ? String(Math.trunc(Number(b.key))) : sourceOf(req);
  if (b.kind === 'video' && !/^[1-9]\d{0,3}$/.test(key)) throw new HttpError(400, 'Unknown event.');
  await bump(env, b.kind, key);
  return json({ ok: true });
}
// Resumen de los últimos días para la retrospectiva: solo totales, sin nombres ni identificadores.
async function pulse(env, url) {
  const days = Math.max(1, Math.min(60, Number(url.searchParams.get('days')) || 14)), to = today(env), from = addDays(to, 1 - days);
  const { results: play } = await env.DB.prepare(
    `WITH p AS (SELECT player, date, MAX(finished) AS fin, MAX(CASE WHEN finished = 1 THEN total END) AS best, MAX(uid IS NOT NULL) AS acc FROM attempts GROUP BY player, date),
          f AS (SELECT player, MIN(date) AS first FROM p GROUP BY player)
     SELECT p.date, COUNT(*) AS players, SUM(p.fin) AS finished, SUM(f.first = p.date) AS new_players, SUM(p.acc) AS with_account,
            SUM(EXISTS (SELECT 1 FROM p q WHERE q.player = p.player AND q.date = date(p.date, '-1 day'))) AS back_from_yesterday, ROUND(AVG(p.best)) AS avg_score
     FROM p JOIN f ON f.player = p.player WHERE p.date BETWEEN ?1 AND ?2 GROUP BY p.date ORDER BY p.date`).bind(from, to).all();
  let counts = [];
  try { counts = (await env.DB.prepare('SELECT date, kind, key, n FROM daily_counts WHERE date BETWEEN ? AND ? ORDER BY date, kind, n DESC').bind(from, to).all()).results; }
  catch (e) { if (!/no such table/i.test(String(e))) throw e; }
  const total = await env.DB.prepare('SELECT COUNT(DISTINCT player) AS players, SUM(finished) AS games FROM attempts').first();
  const users = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  const by = Object.fromEntries(play.map(r => [r.date, { ...r, counts: {} }]));
  for (const c of counts) { const d = by[c.date] ||= { date: c.date, players: 0, finished: 0, new_players: 0, with_account: 0, back_from_yesterday: 0, avg_score: null, counts: {} }; (d.counts[c.kind] ||= {})[c.key] = c.n; }
  return json({ from, to, timezone: tz(env), totals: { players: total?.players || 0, games_finished: total?.games || 0, accounts: users?.n || 0 }, days: Object.values(by).sort((a, b) => (a.date < b.date ? -1 : 1)) });
}

/* ---------------- lista de espera de Gravle Studio ---------------- */
const USE_CASES = new Set(['tiktok', 'youtube', 'fun']);
async function joinWaitlist(req, env) {
  let b; try { b = await req.json(); } catch { throw new HttpError(400, 'Invalid request.'); }
  if (b && b.website) return json({ ok: true });                       // campo trampa: lo rellenan los bots, no las personas
  const email = String((b && b.email) || '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
  // Freno sencillo contra avalanchas de registros falsos (sin guardar IPs): máximo 30 altas por minuto en total.
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM waitlist WHERE created_at > ?').bind(Date.now() - 60000).first();
  if (recent && recent.n >= 30) throw new HttpError(429, 'Lots of people are signing up right now. Please try again in a minute.');
  const use = USE_CASES.has(b.use) ? b.use : null;
  const source = String(b.source || '').replace(/[^a-z0-9_.-]/gi, '').slice(0, 40) || null;
  await env.DB.prepare('INSERT OR IGNORE INTO waitlist (email, use_case, source, created_at) VALUES (?, ?, ?, ?)').bind(email, use, source, Date.now()).run();
  return json({ ok: true });                                           // misma respuesta si el email ya estaba: no se revela quién está apuntado
}
async function waitlistCount(env) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM waitlist').first();
  return new Response(JSON.stringify({ count: (r && r.n) || 0 }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=120' } });
}

async function attemptsToday(env, who, date) {
  // Cuentan los intentos de la cuenta y los del dispositivo: así no se puede
  // practicar sin cuenta y luego jugar con ventaja ya conectado.
  const { results } = await env.DB.prepare(
    `SELECT id, num, set_id, round, scores, total, finished, player, device FROM attempts
     WHERE date = ?1 AND (player = ?2 OR device = ?3 ${who.uid ? 'OR uid = ?4' : ''}
       OR uid IN (SELECT uid FROM attempts WHERE date = ?1 AND device = ?3 AND uid IS NOT NULL)) ORDER BY started_at`
  ).bind(date, who.player, who.device, ...(who.uid ? [who.uid] : [])).all();
  return results.map(a => ({ ...a, scores: JSON.parse(a.scores) }));
}
// Las partidas jugadas hoy en este dispositivo sin haber iniciado sesión pasan a la
// cuenta en cuanto la persona entra con un perfil creado: así cuentan para el ranking
// y dan monedas. Solo las de hoy, para no adoptar partidas antiguas de otra persona.
async function claimDevice(env, who, date) {
  if (!who.uid) return;
  const has = await env.DB.prepare('SELECT 1 FROM users WHERE uid = ?').bind(who.uid).first();
  if (!has) return;
  // Nunca más de MAX_ATTEMPTS por cuenta y día: si la cuenta ya jugó sus intentos en
  // otro dispositivo, las partidas de invitado se quedan fuera del ranking.
  const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE uid = ? AND date = ?').bind(who.uid, date).first();
  const room = MAX_ATTEMPTS - used.n;
  if (room <= 0) return;
  const { results } = await env.DB.prepare(
    `UPDATE attempts SET uid = ?1 WHERE id IN (SELECT id FROM attempts WHERE device = ?2 AND date = ?3 AND uid IS NULL ORDER BY started_at LIMIT ?4)
     RETURNING id, scores, finished`
  ).bind(who.uid, who.device, date, room).all();
  for (const a of results || []) {
    if (!a.finished) continue;
    const earned = coinsFor(JSON.parse(a.scores));
    if (!earned) continue;
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET coins = coins + ? WHERE uid = ?').bind(earned, who.uid),
      env.DB.prepare('UPDATE attempts SET coins = ? WHERE id = ?').bind(earned, a.id),
    ]);
  }
}
// La columna «trail» llega con migrations/0003_trails.sql; si aún no existe, todo sigue
// funcionando con la estela clásica.
let hasTrail = true;
const profileOf = async (env, uid) => {
  if (!uid) return null;
  let p = null;
  if (hasTrail) try { p = await env.DB.prepare('SELECT nickname, country, coins, skin, name_color, trail, owned FROM users WHERE uid = ?').bind(uid).first(); }
    catch (e) { if (/no such column/i.test(String(e))) hasTrail = false; else throw e; }
  if (!hasTrail) p = await env.DB.prepare('SELECT nickname, country, coins, skin, name_color, owned FROM users WHERE uid = ?').bind(uid).first();
  return p && { trail: 'classic', ...p, owned: JSON.parse(p.owned) };
};

async function getToday(req, env) {
  const who = await identify(req, env);
  const date = today(env), day = await loadDay(env, date);
  await claimDevice(env, who, date);
  const list = await attemptsToday(env, who, date);
  return json({
    day: dayMeta(day), max: MAX_ATTEMPTS, resetIn: secondsToReset(env),
    attempts: list.map(a => ({ id: a.id, code: challengeCode(a.id), num: a.num, set: a.set_id, round: a.round, scores: a.scores, total: a.total, finished: !!a.finished, mine: a.player === who.player })),
    user: who.uid ? { uid: who.uid, profile: await profileOf(env, who.uid) } : null,
    streak: who.uid ? await streakOf(env, who.uid, date).catch(e => { console.error('streak', e); return null; }) : null,
  });
}

/* ---------------- estadísticas personales ---------------- */
let dayIndex = null, dayIndexAt = 0;
async function loadIndex(env) {
  if (dayIndex && Date.now() - dayIndexAt < 3600e3) return dayIndex;
  const res = await env.ASSETS.fetch(new Request('https://assets.local/days/index.json'));
  dayIndex = res.ok ? await res.json() : { games: {} }; dayIndexAt = Date.now();
  return dayIndex;
}
const starsFor = (t) => [150, 300, 420].filter(k => t >= k).length;
async function getStats(req, env) {
  const who = await identify(req, env);
  const p = who.uid ? await profileOf(env, who.uid) : null;
  const d = today(env);
  const { results: rows } = await env.DB.prepare(
    `SELECT date, set_id, scores, total, finished_at FROM attempts WHERE finished = 1 AND ${p ? 'uid = ?' : 'player = ?'} AND date <= ? ORDER BY date, finished_at`
  ).bind(p ? who.uid : who.player, d).all();
  const idx = await loadIndex(env), per = {}, byDay = {};
  let perfect = 0, stars = 0, best = null, sum = 0;
  for (const a of rows) {
    const sc = JSON.parse(a.scores), types = idx.games?.[a.date]?.[a.set_id === 'A' ? 0 : 1] || [];
    sum += a.total; stars += starsFor(a.total);
    sc.forEach((v, i) => {
      if (v === 100) perfect++;
      const t = types[i]; if (!t) return;
      const e = per[t] || (per[t] = { n: 0, sum: 0, best: 0, perfect: 0 });
      e.n++; e.sum += v; e.best = Math.max(e.best, v); if (v === 100) e.perfect++;
    });
    byDay[a.date] = Math.max(byDay[a.date] ?? 0, a.total);
    if (!best || a.total > best.total) best = { date: a.date, n: idx.dates ? idx.dates.indexOf(a.date) + 1 : null, total: a.total, scores: sc, types };
  }
  if (best) { try { best.n = (await loadDay(env, best.date)).n; } catch (e) {} }
  // racha actual (con cuenta, la del servidor con protectores) y mejor racha
  let frozen = new Set(), streak = null;
  if (p) {
    streak = await streakOf(env, who.uid, d).catch(() => null);
    if (hasFreeze) try { frozen = new Set((await env.DB.prepare('SELECT date FROM frozen_days WHERE uid = ?').bind(who.uid).all()).results.map(r => r.date)); } catch (e) {}
  }
  const days = Object.keys(byDay).sort();
  let bestStreak = 0, run = 0, prev = null;
  for (let x = days[0]; x && x <= d; x = addDays(x, 1)) {
    if (byDay[x] != null) { run++; bestStreak = Math.max(bestStreak, run); }
    else if (!frozen.has(x)) { if (x !== d) run = 0; }
    prev = x;
  }
  let cur = streak?.n;
  if (cur == null) { cur = 0; for (let x = byDay[d] != null ? d : addDays(d, -1); byDay[x] != null; x = addDays(x, -1)) cur++; }
  const calendar = [];
  for (let k = 41; k >= 0; k--) { const x = addDays(d, -k); calendar.push({ date: x, best: byDay[x] ?? null, frozen: frozen.has(x) }); }
  let since = null;
  if (p) { const u = await env.DB.prepare('SELECT created_at FROM users WHERE uid = ?').bind(who.uid).first(); since = u?.created_at || null; }
  return json({
    profile: p ? { nickname: p.nickname, country: p.country, skin: p.skin, color: p.name_color, since } : null,
    played: rows.length, days: days.length, avg: rows.length ? Math.round(sum / rows.length) : 0, best, perfect, stars,
    streak: cur, bestStreak: Math.max(bestStreak, cur), first: days[0] || null, today: d,
    experiments: Object.entries(per).map(([type, e]) => ({ type, n: e.n, avg: Math.round(e.sum / e.n), best: e.best, perfect: e.perfect })).sort((a, b) => b.avg - a.avg || b.n - a.n),
    calendar,
  });
}

/* ---------------- recordatorios (src/push.js) ---------------- */
async function pushRoute(req, env, url, path, method) {
  try {
    if (path === '/api/push/key' && method === 'GET') return json({ key: await vapidPublic(env) });
    if (path === '/api/push/msg' && method === 'GET') {
      const row = await env.DB.prepare('SELECT kind, streak, last_play FROM push_subs WHERE endpoint = ?').bind(url.searchParams.get('e') || '').first();
      const d = today(env);
      return json(pushMessage(row || { kind: 'new', streak: 0 }, d, addDays(d, -1), Math.floor(secondsToReset(env) / 3600)));
    }
    if (path === '/api/push/sync' && method === 'POST') {
      const who = await identify(req, env);
      if (!(await syncSub(env, who, await req.json().catch(() => null), today(env)))) throw new HttpError(400, 'Invalid subscription.');
      return json({ ok: true });
    }
    if (path === '/api/push/off' && method === 'POST') {
      const b = await req.json().catch(() => ({}));
      if (typeof b.endpoint === 'string') await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(b.endpoint).run();
      return json({ ok: true });
    }
  } catch (e) {
    if (/no such table/i.test(String(e))) throw new HttpError(503, 'Reminders are almost ready. Try again soon.');
    throw e;
  }
  throw new HttpError(404, 'Not found.');
}

/* ---------------- racha y protectores ---------------- */
// Con cuenta, la racha se calcula aquí (vale en cualquier dispositivo). Los protectores
// (migrations/0004_freezes.sql) cubren días sin jugar: si al volver faltan días y tienes
// protectores para todos, se gastan solos y la racha sigue (los días cubiertos no suman).
const MAX_FREEZES = 2, FREEZE_PRICE = 200;
let hasFreeze = true;
const noSuch = (e) => /no such (column|table)/i.test(String(e));
async function streakOf(env, uid, date) {
  const { results } = await env.DB.prepare('SELECT DISTINCT date FROM attempts WHERE uid = ? AND finished = 1 AND date > ? AND date <= ?')
    .bind(uid, addDays(date, -400), date).all();
  const played = new Set(results.map(r => r.date));
  let frozen = new Set(), freezes = 0, saved = 0;
  if (hasFreeze) try {
    frozen = new Set((await env.DB.prepare('SELECT date FROM frozen_days WHERE uid = ?').bind(uid).all()).results.map(r => r.date));
    freezes = (await env.DB.prepare('SELECT freezes FROM users WHERE uid = ?').bind(uid).first())?.freezes || 0;
  } catch (e) { if (noSuch(e)) hasFreeze = false; else throw e; }
  const kept = (d) => played.has(d) || frozen.has(d);
  if (hasFreeze && freezes > 0) {
    const gap = []; let d = addDays(date, -1);
    while (!kept(d) && gap.length <= MAX_FREEZES) { gap.push(d); d = addDays(d, -1); }
    if (gap.length && gap.length <= freezes && kept(d)) {
      // Primero se marcan los días (la clave primaria evita gastar dos veces si llegan dos peticiones).
      const ins = await env.DB.batch(gap.map(g => env.DB.prepare('INSERT OR IGNORE INTO frozen_days (uid, date) VALUES (?, ?)').bind(uid, g)));
      if (ins.every(r => r.meta.changes)) {
        const res = await env.DB.prepare('UPDATE users SET freezes = freezes - ?1 WHERE uid = ?2 AND freezes >= ?1').bind(gap.length, uid).run();
        if (res.meta.changes) { gap.forEach(g => frozen.add(g)); freezes -= gap.length; saved = gap.length; }
        else await env.DB.batch(gap.map(g => env.DB.prepare('DELETE FROM frozen_days WHERE uid = ? AND date = ?').bind(uid, g)));
      }
    }
  }
  let n = 0, d = played.has(date) ? date : addDays(date, -1);
  while (kept(d)) { if (played.has(d)) n++; d = addDays(d, -1); }
  // Canicas de racha (3, 10 y 30 días): se regalan al llegar; «unlocked» avisa una sola vez.
  let unlocked = [];
  const due = STREAK_SKINS.filter(x => n >= x.streak);
  if (due.length) {
    const p = await profileOf(env, uid);
    const missing = p ? due.filter(x => !p.owned.includes('skin:' + x.id)) : [];
    if (missing.length) {
      const res = await env.DB.prepare('UPDATE users SET owned = ?1 WHERE uid = ?2 AND owned = ?3')
        .bind(JSON.stringify([...p.owned, ...missing.map(x => 'skin:' + x.id)]), uid, JSON.stringify(p.owned)).run();
      if (res.meta.changes) unlocked = missing.map(x => x.id);
    }
  }
  const next = STREAK_SKINS.find(x => x.streak > n);
  return { n, today: played.has(date), freezes, max: MAX_FREEZES, price: FREEZE_PRICE, saved, on: hasFreeze, unlocked, next: next ? { id: next.id, at: next.streak } : null };
}
async function buyFreeze(req, env) {
  const who = await identify(req, env, { requireUser: true });
  const p = await profileOf(env, who.uid);
  if (!p) throw new HttpError(403, 'Create your player profile first.');
  if (!hasFreeze) throw new HttpError(503, 'Streak freezes are almost ready. Try again soon.');
  let res;
  try {
    res = await env.DB.prepare('UPDATE users SET coins = coins - ?1, freezes = freezes + 1 WHERE uid = ?2 AND coins >= ?1 AND freezes < ?3')
      .bind(FREEZE_PRICE, who.uid, MAX_FREEZES).run();
  } catch (e) { if (noSuch(e)) { hasFreeze = false; throw new HttpError(503, 'Streak freezes are almost ready. Try again soon.'); } throw e; }
  if (!res.meta.changes) {
    const s = await streakOf(env, who.uid, today(env));
    throw new HttpError(409, s.freezes >= MAX_FREEZES ? 'You already have ' + MAX_FREEZES + ' streak freezes equipped.' : 'Not enough coins yet. Keep playing!');
  }
  return json({ profile: await profileOf(env, who.uid), streak: await streakOf(env, who.uid, today(env)) });
}

async function startAttempt(req, env) {
  const who = await identify(req, env);
  const date = today(env), day = await loadDay(env, date);
  await claimDevice(env, who, date);
  const list = await attemptsToday(env, who, date);
  // Se retoma el intento a medias de esta cuenta o de este mismo dispositivo.
  let a = list.find(x => !x.finished && (x.player === who.player || x.device === who.device));
  if (!a) {
    if (list.some(x => !x.finished)) throw new HttpError(409, 'You have an attempt in progress on another device. Finish it there or wait until tomorrow.');
    if (list.length >= MAX_ATTEMPTS) throw new HttpError(403, 'You’ve used your ' + MAX_ATTEMPTS + ' attempts for today. New challenge tomorrow!');
    // Toca el reto que aún no has jugado hoy: primero el común (A), después el B.
    const used = new Set(list.map(x => x.set_id));
    const set = !used.has('A') ? 'A' : !used.has('B') ? 'B' : SETS[Math.min(list.length, SETS.length - 1)];
    // El número interno solo tiene que ser único para este jugador y día; no se calcula
    // contando, porque la lista puede incluir partidas de otro dispositivo o sin cuenta.
    const insert = async () => {
      const m = await env.DB.prepare('SELECT COALESCE(MAX(num), 0) AS m FROM attempts WHERE player = ? AND date = ?').bind(who.player, date).first();
      const num = m.m + 1;
      const res = await env.DB.prepare(
        'INSERT INTO attempts (player, uid, device, date, num, set_id, started_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id'
      ).bind(who.player, who.uid, who.device, date, num, set, Date.now()).first();
      return { id: res.id, num };
    };
    let row;
    try { row = await insert(); } catch (e) { row = await insert(); }   // si dos pestañas pulsan a la vez
    a = { id: row.id, num: row.num, set_id: set, round: 0, scores: [], total: 0 };
    list.push(a);
    try { await bump(env, 'start', sourceOf(req)); } catch (e) { console.error('pulse', e); }
  }
  const rounds = day.sets[a.set_id];
  return json({
    day: dayMeta(day),
    attempt: { id: a.id, num: a.num, index: list.indexOf(list.find(x => x.id === a.id)) + 1 || list.length, set: a.set_id, round: a.round, scores: a.scores, total: a.total },
    rounds: rounds.map(publicRound),
    ranked: !!(who.uid && await profileOf(env, who.uid)),
  });
}

async function playRound(req, env, id) {
  const who = await identify(req, env);
  const body = await req.json().catch(() => ({}));
  let a = await env.DB.prepare('SELECT * FROM attempts WHERE id = ?').bind(id).first();
  if (!a || (a.player !== who.player && a.device !== who.device)) throw new HttpError(404, 'Attempt not found.');
  const day = await loadDay(env, a.date);
  // Si esta ronda ya se jugó (se perdió la respuesta, doble toque u otra pestaña),
  // se devuelve el resultado guardado en vez de un error: la web lo muestra como si nada.
  const replay = async (att) => {
    const scores = JSON.parse(att.scores);
    let coins = null;
    if (att.finished && att.uid) {
      const u = await env.DB.prepare('SELECT coins FROM users WHERE uid = ?').bind(att.uid).first();
      if (u) coins = { earned: att.coins, balance: u.coins };
    }
    return json({ pts: scores[body.round], round: day.sets[att.set_id][body.round], total: att.total, finished: !!att.finished, coins, replay: true });
  };
  if (Number.isInteger(body.round) && body.round >= 0 && body.round < a.round) return replay(a);
  if (a.finished) throw new HttpError(409, 'This attempt is already finished.');
  if (body.round !== a.round) throw new HttpError(409, 'That round was already played. Please reload the page.');
  const r = day.sets[a.set_id][a.round];
  if (!validPrediction(r, body.prediction, day.W)) throw new HttpError(400, 'Invalid prediction.');
  const pts = scorePoints(r, body.prediction);
  const scores = [...JSON.parse(a.scores), pts], preds = [...JSON.parse(a.predictions), body.prediction];
  const total = scores.reduce((s, x) => s + x, 0), finished = scores.length === 5 ? 1 : 0;
  const upd = await env.DB.prepare(
    `UPDATE attempts SET round = round + 1, scores = ?, predictions = ?, total = ?, finished = ?, finished_at = ?
     WHERE id = ? AND round = ?`
  ).bind(JSON.stringify(scores), JSON.stringify(preds), total, finished, finished ? Date.now() : null, id, a.round).run();
  if (!upd.meta.changes) {
    // Otra petición ganó la carrera: devolvemos lo que quedó guardado.
    a = await env.DB.prepare('SELECT * FROM attempts WHERE id = ?').bind(id).first();
    if (a && body.round < a.round) return replay(a);
    throw new HttpError(409, 'That round was already played. Please reload the page.');
  }
  // Al terminar, las cuentas con perfil ganan monedas.
  let coins = null;
  if (finished && a.uid) {
    const earned = coinsFor(scores);
    const res = await env.DB.prepare('UPDATE users SET coins = coins + ? WHERE uid = ? RETURNING coins').bind(earned, a.uid).first();
    if (res) {
      await env.DB.prepare('UPDATE attempts SET coins = ? WHERE id = ?').bind(earned, id).run();
      coins = { earned, balance: res.coins };
    }
  }
  // Lo que hizo la gente en esta ronda y, al terminar, tu puesto del día. Si algo falla
  // aquí no se rompe la partida: simplemente no se muestra.
  let crowd = null, rank = null;
  try { crowd = await crowdStats(env, a, body.round, pts, body.prediction, r.type); } catch (e) { console.error('crowd', e); }
  if (finished) try { rank = await rankStats(env, who, a, id, total); } catch (e) { console.error('rank', e); }
  if (finished) try { await bump(env, 'finish', sourceOf(req)); } catch (e) { console.error('pulse', e); }
  return json({ pts, round: r, total, finished: !!finished, coins, crowd, rank });
}

/* ---------------- retos entre amigos ---------------- */
// El enlace lleva el número de intento disfrazado (multiplicación invertible módulo 2^32),
// para que no se pueda ir recorriendo intentos con números seguidos.
const CK = 0x5bd1e995, CM = 2654435761;
const CMI = (() => { let x = CM; for (let i = 0; i < 5; i++) x = Math.imul(x, 2 - Math.imul(CM, x)); return x >>> 0; })();
const challengeCode = (id) => ((Math.imul(id, CM) ^ CK) >>> 0).toString(36);
const challengeId = (code) => Math.imul((parseInt(code, 36) ^ CK) >>> 0, CMI) >>> 0;
// El reto siempre es el intento del reto común (A) de ese jugador y día: es el mismo para
// todos, así que quien lo acepta juega exactamente los mismos cinco experimentos.
async function getChallenge(req, env, code) {
  const who = await identify(req, env).catch(() => ({}));
  let a = await env.DB.prepare('SELECT * FROM attempts WHERE id = ?').bind(challengeId(code)).first();
  if (a && a.set_id !== 'A') a = await env.DB.prepare("SELECT * FROM attempts WHERE player = ? AND date = ? AND set_id = 'A' AND finished = 1").bind(a.player, a.date).first();
  if (!a || !a.finished) throw new HttpError(404, 'This challenge link doesn’t work anymore.');
  const day = await loadDay(env, a.date);
  const u = a.uid ? await env.DB.prepare('SELECT nickname, country, skin, name_color FROM users WHERE uid = ?').bind(a.uid).first() : null;
  return json({
    code: challengeCode(a.id), date: a.date, n: day.n, today: a.date === today(env),
    total: a.total, scores: JSON.parse(a.scores), types: day.sets.A.map(r => r.type),
    player: u ? { nickname: u.nickname, country: u.country, skin: u.skin, color: u.name_color } : null,
    mine: !!who.player && (a.player === who.player || a.device === who.device),
  });
}

/* ---------------- lo que hizo la gente ---------------- */
// Clave de la opción elegida en los experimentos de elegir (null en los de posición libre).
function choiceKey(type, p) {
  if (['magnet', 'pour', 'pulley', 'flip', 'jump', 'tower', 'domino', 'gears'].includes(type)) return String(p);
  if (type === 'race') return Array.isArray(p) ? String(p[0]) : null;          // el ganador que elegiste
  if (type === 'orbit') return Array.isArray(p) ? (p.length === 1 ? 'k' + p[0] : 'escape') : null;
  return null;
}
const MIN_CROWD = 3;
// Compara tu ronda con la misma ronda del mismo reto (mismo día y mismo set) de los demás.
async function crowdStats(env, a, idx, pts, pred, type) {
  const path = '$[' + idx + ']';
  const { results } = await env.DB.prepare(
    'SELECT json_extract(predictions, ?1) AS p, json_extract(scores, ?1) AS s FROM attempts WHERE date = ?2 AND set_id = ?3 AND round > ?4 AND id != ?5 AND player != ?6'
  ).bind(path, a.date, a.set_id, idx, a.id, a.player).all();
  const rows = results.filter(x => typeof x.s === 'number');
  const n = rows.length;
  if (n < MIN_CROWD) return { n };
  const pct = (k) => Math.round(100 * k / n);
  const below = rows.filter(x => x.s < pts).length, ties = rows.filter(x => x.s === pts).length;
  const out = { n, nailed: pct(rows.filter(x => x.s >= 80).length), beat: pct(below + ties / 2) };
  const mine = choiceKey(type, pred);
  if (mine != null) {
    const same = rows.filter(x => { let p = x.p; if (typeof p === 'string') try { p = JSON.parse(p); } catch (e) {} return choiceKey(type, p) === mine; }).length;
    out.same = pct(same);
  }
  return out;
}
// Al terminar: percentil del día entre todos los jugadores (con y sin cuenta, su mejor
// intento) y, para cuentas con perfil, puesto en el ranking y a cuántos has adelantado.
async function rankStats(env, who, a, id, total) {
  const all = await env.DB.prepare(
    `SELECT COUNT(*) AS n, SUM(best < ?2) AS below, SUM(best = ?2) AS ties
     FROM (SELECT player, MAX(total) AS best FROM attempts WHERE date = ?1 AND finished = 1 GROUP BY player) WHERE player != ?3`
  ).bind(a.date, total, a.player).first();
  const bots = await botsOn(env, a.date, a.date).then(b => b.filter(x => x.date === a.date));
  const n = (all.n || 0) + bots.length;
  const below = (all.below || 0) + bots.filter(b => b.score < total).length, ties = (all.ties || 0) + bots.filter(b => b.score === total).length;
  const out = { players: n + 1, top: n >= MIN_CROWD ? Math.max(1, Math.round(100 * (n - below - ties / 2) / (n + 1))) : null };
  if (!a.uid || !(await profileOf(env, a.uid))) {
    // Sin cuenta: en qué puesto estarías hoy si te registraras (para animarte a hacerlo).
    const g = await env.DB.prepare(`SELECT COUNT(*) AS n, SUM(best > ?3) AS above FROM (SELECT b.uid, b.best FROM (${BEST_SQL}) b JOIN users u ON u.uid = b.uid)`)
      .bind(a.date, a.date, total).first();
    out.would = { pos: (g?.above || 0) + bots.filter(b => b.score > total).length + 1, of: (g?.n || 0) + bots.length + 1 };
    return out;
  }
  // Tu mejor marca de hoy antes de este intento y ahora.
  const prev = await env.DB.prepare('SELECT MAX(total) AS best FROM attempts WHERE date = ? AND uid = ? AND finished = 1 AND id != ?').bind(a.date, a.uid, id).first();
  const old = prev && prev.best != null ? prev.best : null, best = Math.max(total, old ?? -1);
  const ranked = `SELECT b.uid, b.best FROM (${BEST_SQL}) b JOIN users u ON u.uid = b.uid WHERE b.uid != ?3`;
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS n, SUM(best > ?4) AS above, SUM(best < ?4 AND (?5 IS NULL OR best >= ?5)) AS passed FROM (${ranked})`
  ).bind(a.date, a.date, a.uid, best, total > (old ?? -1) ? old : best).first();
  const improved = total > (old ?? -1), from = improved ? old : best;
  out.pos = (r.above || 0) + bots.filter(b => b.score > best).length + 1;
  out.ranked = (r.n || 0) + bots.length + 1;
  out.passed = improved ? (r.passed || 0) + bots.filter(b => b.score < best && (from == null || b.score >= from)).length : 0;
  out.improved = old != null && total > old;
  return out;
}

/* ---------------- rankings ---------------- */
// Mejor puntuación de cada jugador con perfil en cada día del periodo.
const BEST_SQL = `
  SELECT a.uid, a.date, MAX(a.total) AS best, MIN(a.finished_at) AS t
  FROM attempts a WHERE a.finished = 1 AND a.uid IS NOT NULL AND a.date BETWEEN ?1 AND ?2
  GROUP BY a.uid, a.date`;

// Bots de relleno (src/bots.js) de cada día del periodo, sin pasar de hoy. Cada día rellenan
// hasta un objetivo de jugadores; para hoy solo salen los que «ya han jugado» a esta hora.
async function botsOn(env, f, t) {
  if (env.BOTS === '0') return [];
  const now = today(env), last = t < now ? t : now;
  if (f > last) return [];
  const { results } = await env.DB.prepare(
    `SELECT b.date, COUNT(*) AS n FROM (${BEST_SQL}) b JOIN users u ON u.uid = b.uid GROUP BY b.date`).bind(f, last).all();
  const real = Object.fromEntries(results.map(r => [r.date, r.n]));
  const midnight = Date.now() - (86400 - secondsToReset(env)) * 1000, out = [];
  for (let d = f; d <= last; d = addDays(d, 1)) {
    const base = midnight + dayDiff(d, now) * 864e5;
    for (const b of botsFor(d, real[d] || 0, d === now ? minuteNow(env) : null)) out.push({ ...b, date: d, t: base + b.minute * 60000 });
  }
  return out;
}

async function leaderboard(req, env, url) {
  const who = await identify(req, env).catch(() => ({ uid: null }));
  const scope = url.searchParams.get('scope') || 'day';
  const date = isDate(url.searchParams.get('date')) ? url.searchParams.get('date') : today(env);
  const country = (url.searchParams.get('country') || '').toUpperCase();
  const [from, to] = scope === 'day' ? [date, date] : weekRange(date);
  const period = scope === 'countries' ? (url.searchParams.get('period') === 'week' ? 'week' : 'day') : scope;
  const [f, t] = period === 'day' ? [date, date] : [from, to];

  // Bots sumados por jugador en el periodo (en el semanal, todos sus días).
  const perBot = new Map();
  for (const b of await botsOn(env, f, t)) {
    const x = perBot.get(b.uid);
    if (x) { x.score += b.score; x.days++; x.t = Math.min(x.t, b.t); }
    else perBot.set(b.uid, { uid: b.uid, nickname: b.nickname, country: b.country, name_color: b.name_color, skin: b.skin, score: b.score, days: 1, t: b.t });
  }
  const totals = `SELECT b.uid, SUM(b.best) AS score, COUNT(*) AS days, MIN(b.t) AS t FROM (${BEST_SQL}) b GROUP BY b.uid`;
  if (scope === 'countries') {
    const { results } = await env.DB.prepare(
      `SELECT u.country, SUM(x.score) AS sum, COUNT(*) AS players
       FROM (${totals}) x JOIN users u ON u.uid = x.uid GROUP BY u.country`
    ).bind(f, t).all();
    const by = new Map(results.map(r => [r.country, { country: r.country, sum: r.sum, players: r.players }]));
    for (const b of perBot.values()) { const c = by.get(b.country) || { country: b.country, sum: 0, players: 0 }; c.sum += b.score; c.players++; by.set(b.country, c); }
    const rows = [...by.values()].map(c => ({ country: c.country, score: Math.round(c.sum / c.players), players: c.players }))
      .sort((x, y) => y.score - x.score || y.players - x.players).slice(0, 100);
    return json({ scope, period, from: f, to: t, rows });
  }
  if (country && !COUNTRY_SET.has(country)) throw new HttpError(400, 'Invalid country.');
  const filter = country ? 'WHERE u.country = ?3' : '';
  const ranked = `SELECT u.uid, u.nickname, u.country, u.name_color, u.skin, x.score, x.days,
                  RANK() OVER (ORDER BY x.score DESC) AS pos, x.t
                  FROM (${totals}) x JOIN users u ON u.uid = x.uid ${filter}`;
  const args = country ? [f, t, country] : [f, t];
  const { results } = await env.DB.prepare(`${ranked} ORDER BY pos, t LIMIT 1000`).bind(...args).all();
  const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM (${ranked})`).bind(...args).first();
  // Mezcla con los bots (sin repetir el apodo de alguien real) y vuelve a numerar.
  const taken = new Set(results.map(r => r.nickname.toLowerCase()));
  const bots = [...perBot.values()].filter(b => (!country || b.country === country) && !taken.has(b.nickname.toLowerCase()));
  const all = results.concat(bots).sort((x, y) => y.score - x.score || x.t - y.t);
  all.forEach((r, i) => { r.pos = i && r.score === all[i - 1].score ? all[i - 1].pos : i + 1; });
  let me = who.uid ? all.find(r => r.uid === who.uid) : null;
  if (who.uid && !me) {                                // más allá de los 1000 primeros: posición aproximada
    me = await env.DB.prepare(`SELECT * FROM (${ranked}) WHERE uid = ?${args.length + 1}`).bind(...args, who.uid).first();
    if (me) me.pos += bots.filter(b => b.score > me.score).length;
  }
  const strip = (r) => r && ({ pos: r.pos, nickname: r.nickname, country: r.country, color: r.name_color, skin: r.skin, score: r.score, days: r.days, me: r.uid === who.uid });
  // Gus, la mascota, viaja aparte: ni cuenta como jugador ni ocupa puesto (src/gus.js).
  const gus = env.GUS === '0' || country ? null : gusFor(f, t, today(env));
  return json({ scope, from: f, to: t, country: country || null, players: count.n + bots.length, rows: all.slice(0, 100).map(strip), me: strip(me), gus });
}

/* ---------------- cuenta ---------------- */
const BANNED = ['fuck', 'shit', 'cunt', 'bitch', 'nigg', 'fag', 'rape', 'nazi', 'hitler', 'puta', 'puto', 'polla', 'coño', 'mierda', 'maric', 'admin', 'physle', 'gravle'];
function checkNickname(n) {
  if (typeof n !== 'string' || !/^[A-Za-z0-9_.\-ÁÉÍÓÚÜÑáéíóúüñ]{3,16}$/.test(n)) throw new HttpError(400, 'Names need 3 to 16 letters, numbers, dots, hyphens or underscores.');
  const low = n.toLowerCase();
  if (BANNED.some(w => low.includes(w))) throw new HttpError(400, 'That name isn’t allowed. Try another one.');
}
async function getMe(req, env) {
  const who = await identify(req, env, { requireUser: true });
  return json({ uid: who.uid, profile: await profileOf(env, who.uid) });
}
async function putMe(req, env) {
  const who = await identify(req, env, { requireUser: true });
  const b = await req.json().catch(() => ({}));
  checkNickname(b.nickname);
  if (!COUNTRY_SET.has(b.country)) throw new HttpError(400, 'Choose a country from the list.');
  const exists = await profileOf(env, who.uid);
  if (!exists && !(b.over14 === true && b.acceptTerms === true)) throw new HttpError(400, 'To create an account, confirm you are 16 or older and accept the privacy policy.');
  const taken = await env.DB.prepare('SELECT uid FROM users WHERE nickname = ? COLLATE NOCASE AND uid <> ?').bind(b.nickname, who.uid).first();
  if (taken) throw new HttpError(409, 'That name is taken. Try another one.');
  await env.DB.prepare(
    `INSERT INTO users (uid, nickname, country, created_at, coins) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(uid) DO UPDATE SET nickname = ?2, country = ?3`
  ).bind(who.uid, b.nickname, b.country, Date.now(), WELCOME_COINS).run();
  // Los intentos de hoy hechos con esta cuenta antes de tener perfil pasan a contar.
  await claimDevice(env, who, today(env));
  return json({ uid: who.uid, profile: await profileOf(env, who.uid), welcome: exists ? 0 : WELCOME_COINS });
}
async function deleteMe(req, env) {
  const who = await identify(req, env, { requireUser: true });
  await env.DB.batch([
    env.DB.prepare('DELETE FROM attempts WHERE uid = ?').bind(who.uid),
    env.DB.prepare('DELETE FROM users WHERE uid = ?').bind(who.uid),
  ]);
  return json({ deleted: true });
}

/* ---------------- tienda ---------------- */
const b_kind = (key) => key.split(':')[0];
async function shopUser(req, env) {
  const who = await identify(req, env, { requireUser: true });
  const p = await profileOf(env, who.uid);
  if (!p) throw new HttpError(403, 'Create your player profile first.');
  const b = await req.json().catch(() => ({}));
  const item = findItem(b.kind, b.id);
  if (!item) throw new HttpError(400, 'That item doesn’t exist.');
  return { who, p, item, key: b.kind + ':' + b.id, kind: b.kind };
}
async function shopBuy(req, env) {
  const { who, p, item, key } = await shopUser(req, env);
  const price = priceOf(b_kind(key), item, today(env));             // con la oferta del día
  if (item.streak) throw new HttpError(403, 'This marble can’t be bought: reach a ' + item.streak + '-day streak to unlock it.');
  if (item.price === 0 || p.owned.includes(key)) throw new HttpError(409, 'You already own this.');
  if (p.coins < price) throw new HttpError(402, 'Not enough coins yet. Keep playing!');
  const owned = JSON.stringify([...p.owned, key]);
  // Solo se cobra si el saldo y lo comprado siguen como los leímos (evita compras dobles).
  const res = await env.DB.prepare('UPDATE users SET coins = coins - ?1, owned = ?2 WHERE uid = ?3 AND coins >= ?1 AND owned = ?4')
    .bind(price, owned, who.uid, JSON.stringify(p.owned)).run();
  if (!res.meta.changes) throw new HttpError(409, 'Something changed in the meantime. Please try again.');
  return json({ profile: await profileOf(env, who.uid) });
}
async function shopEquip(req, env) {
  const { who, p, item, key, kind } = await shopUser(req, env);
  if ((item.price > 0 || item.streak) && !p.owned.includes(key)) throw new HttpError(403, item.streak ? 'Reach a ' + item.streak + '-day streak to unlock it.' : 'Buy it first.');
  if (kind === 'trail' && !hasTrail) throw new HttpError(503, 'Trails are almost ready. Try again in a moment.');
  const col = { skin: 'skin', trail: 'trail', color: 'name_color' }[kind];
  try { await env.DB.prepare(`UPDATE users SET ${col} = ? WHERE uid = ?`).bind(item.id, who.uid).run(); }
  catch (e) { if (kind === 'trail' && /no such column/i.test(String(e))) { hasTrail = false; throw new HttpError(503, 'Trails are almost ready. Try again in a moment.'); } throw e; }
  return json({ profile: await profileOf(env, who.uid) });
}
