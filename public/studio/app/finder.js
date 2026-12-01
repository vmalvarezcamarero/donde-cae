// Gravle Studio · buscador de combates (Web Worker).
// Simula muchos combates de la misma pareja (la física es determinista: misma semilla = mismo combate)
// y devuelve sus datos para que la app elija los más épicos sin bloquear la pantalla.
importScripts('/studio/duel/matter.min.js', '/studio/duel/sim.js');

const { create, CHARACTERS } = self.DuelSim;

function analyse(seed, a, b) {
  const sim = create(seed, [CHARACTERS[a], CHARACTERS[b]]);
  let seen = 0, maxGap = [0, 0], combo = { who: -1, n: 0 }, maxCombo = 0, healed = [0, 0];
  while (!sim.state.done) {
    sim.step();
    const ev = sim.state.events;
    for (; seen < ev.length; seen++) {
      const e = ev[seen];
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
    behind: maxGap[winner], combo: maxCombo, healed: healed[winner],
    secs: Math.round(3 + step / 60 + hits * 0.12 + 5),               // presentación + combate + golpes congelados + cierre
  };
}

self.onmessage = (e) => {
  const { a, b, n, id } = e.data;
  const out = [];
  for (let i = 0; i < n; i++) {
    const seed = (Math.random() * 1e9) >>> 0;
    const r = analyse(seed, a, b);
    if (r.reason === 'ko' && r.steps >= 480 && r.steps <= 1400) out.push(r);
    if (i % 10 === 9) self.postMessage({ type: 'progress', id, done: i + 1, n });
  }
  self.postMessage({ type: 'done', id, fights: out });
};
