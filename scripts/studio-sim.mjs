// Prueba del motor del duelo de Gravle Studio: npm run studio:test
// 1) Determinismo: la misma semilla da exactamente el mismo combate.
// 2) Equilibrio: reparto de victorias y duración media en muchas semillas.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.Matter = require('matter-js');
await import('../public/studio/duel/sim.js');
const { runToEnd } = globalThis.DuelSim;

const N = Number(process.argv[2] || 200);
let ok = true;
for (const seed of [1, 7, 42, 2026]) {
  const a = JSON.stringify(runToEnd(seed)), b = JSON.stringify(runToEnd(seed));
  if (a !== b) { ok = false; console.log('✗ NO determinista, semilla', seed, '\n', a, '\n', b); }
}
console.log(ok ? '✓ Determinista (misma semilla = mismo combate)' : '✗ Fallo de determinismo');

const wins = [0, 0], reasons = { ko: 0, time: 0 };
let steps = 0, min = Infinity, max = 0;
for (let s = 1; s <= N; s++) {
  const r = runToEnd(s * 7919);
  wins[r.winner]++; reasons[r.reason]++; steps += r.steps;
  min = Math.min(min, r.steps); max = Math.max(max, r.steps);
}
const sec = (x) => (x / 60).toFixed(1) + ' s';
console.log(`Sword ${wins[0]} (${((wins[0] / N) * 100).toFixed(0)}%) · Dagger ${wins[1]} (${((wins[1] / N) * 100).toFixed(0)}%) en ${N} combates`);
console.log(`Duración media ${sec(steps / N)} (mín ${sec(min)}, máx ${sec(max)}) · KO ${reasons.ko} · tiempo ${reasons.time}`);
process.exit(ok ? 0 : 1);
