// Equilibrio de Gravle Studio: todos contra todos. npm run studio:matrix [combates por pareja]
// Muestra el % de victorias de cada personaje (fila) contra cada rival (columna), la media y la duración.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.Matter = require('matter-js');
await import('../public/studio/duel/sim.js');
const { runToEnd, CHARACTERS, ORDER } = globalThis.DuelSim;
const N = Number(process.argv[2] || 60);
const n = ORDER.length, wins = ORDER.map(() => ORDER.map(() => 0)), dur = [0, 0];
for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
  for (let k = 1; k <= N; k++) {
    const swap = k % 2 === 0;                                   // la mitad de los combates con los lados cambiados
    const defs = swap ? [CHARACTERS[ORDER[j]], CHARACTERS[ORDER[i]]] : [CHARACTERS[ORDER[i]], CHARACTERS[ORDER[j]]];
    const r = runToEnd(k * 7919 + i * 131 + j, defs);
    const winnerIsI = swap ? r.winner === 1 : r.winner === 0;
    wins[winnerIsI ? i : j][winnerIsI ? j : i]++; dur[0] += r.steps; dur[1]++;
  }
}
const pad = (s, w) => String(s).padStart(w);
console.log(''.padEnd(8) + ORDER.map((id) => pad(id, 8)).join('') + pad('MEDIA', 8));
ORDER.forEach((id, i) => {
  let tot = 0;
  const row = ORDER.map((_, j) => { if (i === j) return pad('·', 8); const p = Math.round((wins[i][j] / N) * 100); tot += p; return pad(p + '%', 8); });
  console.log(id.padEnd(8) + row.join('') + pad(Math.round(tot / (n - 1)) + '%', 8));
});
console.log(`Duración media ${(dur[0] / dur[1] / 60).toFixed(1)} s en ${dur[1]} combates`);
