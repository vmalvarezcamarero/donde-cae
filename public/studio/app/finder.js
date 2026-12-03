// Gravle Studio · buscador de combates (Web Worker).
// Simula muchos combates de la misma pareja (la física es determinista: misma semilla = mismo combate)
// y devuelve sus datos para que la app elija los más épicos sin bloquear la pantalla.
importScripts('/studio/duel/matter.min.js', '/studio/duel/sim.js?v=10');

const { create, CHARACTERS } = self.DuelSim;

function analyse(seed, a, b) {
  const sim = create(seed, [CHARACTERS[a], CHARACTERS[b]]);
  let seen = 0, maxGap = [0, 0], combo = { who: -1, n: 0 }, maxCombo = 0, healed = [0, 0], powers = 0, dodges = 0, freeze = false, lastPower = null;
  while (!sim.state.done) {
    sim.step();
    const ev = sim.state.events;
    for (; seen < ev.length; seen++) {
      const e = ev[seen];
      if (e.type === 'power') { powers++; if (e.fx === 'freeze') freeze = true; lastPower = e; continue; }
      if (e.type === 'dodge') { dodges++; continue; }
      if (e.type !== 'hit') continue;
      if (combo.who === e.by) combo.n++; else combo = { who: e.by, n: 1 };
      maxCombo = Math.max(maxCombo, combo.n);
      if (e.healed) healed[e.by] += e.healed;
      const hp = sim.fighters.map((f) => f.hp);
      // cuánto llegó a ir perdiendo cada luchador (para detectar remontadas)
      maxGap[0] = Math.max(maxGap[0], hp[1] - hp[0]);
      maxGap[1] = Math.max(maxGap[1], hp[0] - hp[1]);
    }
  }
  const { winner, reason, step } = sim.state, f = sim.fighters;
  const hits = f[0].hits + f[1].hits;
  return {
    seed, winner, reason, steps: step, hpWin: Math.ceil(f[winner].hp), hits,
    behind: maxGap[winner], combo: maxCombo, healed: healed[winner], powers, dodges, freeze,
    // el último poder del ganador decidió el combate (llegó en los últimos 4 s)
    clutch: !!(lastPower && lastPower.by === winner && step - lastPower.step < 240),
    secs: Math.round(3 + step / 60 + hits * 0.12 + powers * 1.1 + dodges * 0.4 + 5),   // presentación + combate + pausas de golpes y poderes + cierre
  };
}

// Equilibrio: % de victorias de un luchador contra varios rivales (la mitad de los combates con los lados cambiados).
function winrate(def, opps, per) {
  CHARACTERS[def.id] = def;
  let wins = 0, total = 0, steps = 0;
  for (const o of opps) {
    CHARACTERS[o.id] = o;
    for (let k = 0; k < per; k++) {
      const swap = k % 2 === 1, seed = (Math.random() * 1e9) >>> 0;
      const sim = create(seed, swap ? [o, def] : [def, o]);
      while (!sim.state.done) sim.step();
      if (sim.state.winner === (swap ? 1 : 0)) wins++;
      total++; steps += sim.state.step;
    }
  }
  return { rate: wins / Math.max(1, total), fights: total, avgSecs: steps / Math.max(1, total) / 60 };
}

self.onmessage = (e) => {
  (e.data.defs || []).forEach((d) => { CHARACTERS[d.id] = d; });      // luchadores creados por el usuario (solo física)
  if (e.data.type === 'winrate') { self.postMessage({ type: 'winrate', id: e.data.id, ...winrate(e.data.def, e.data.opps, e.data.per || 10) }); return; }
  const { a, b, n, id } = e.data;
  const out = [];
  for (let i = 0; i < n; i++) {
    const seed = (Math.random() * 1e9) >>> 0;
    const r = analyse(seed, a, b);
    if (r.reason === 'ko' && r.steps >= 600 && r.steps <= 2700) out.push(r);
    if (i % 10 === 9) self.postMessage({ type: 'progress', id, done: i + 1, n });
  }
  self.postMessage({ type: 'done', id, fights: out });
};
