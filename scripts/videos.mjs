// Genera public/videos.json: las rondas que quedan «sin respuesta» en los Shorts.
// Quien llega desde un vídeo juega exactamente la que vio (gravle.app/?v=N).
// Para añadir un vídeo, suma una línea a LIST y ejecuta: node scripts/videos.mjs
import { writeFileSync } from 'node:fs';
import { W, H, FLOOR, R, genDrop, genRace, genTower, genPool } from './rounds.mjs';
import { genMagnets, genSwing } from './rounds3.mjs';
import { genBounce } from './rounds5.mjs';
export const GEN = { drop: genDrop, tower: genTower, pool: genPool, magnet: genMagnets, swing: genSwing, bounce: genBounce, race: (s, l) => genRace(s, l === 3 ? 4 : 3, 'curvas') };
// n = número que se ve en el vídeo
export const LIST = [
  { n: 1, type: 'drop', seed: 10929, level: 3 },
  { n: 2, type: 'race', seed: 11803, level: 3 },
  { n: 3, type: 'magnet', seed: 12677, level: 3 },
  { n: 4, type: 'tower', seed: 11803, level: 3 },
  { n: 5, type: 'swing', seed: 11840, level: 3 },
  { n: 6, type: 'drop', seed: 13043, level: 3 },
  { n: 7, type: 'race', seed: 13032, level: 3 },
  { n: 8, type: 'magnet', seed: 14049, level: 3 },
  { n: 9, type: 'tower', seed: 14063, level: 3 },
  { n: 10, type: 'swing', seed: 14000, level: 3 },
];
if (process.argv[1]?.endsWith('videos.mjs')) {
  const items = LIST.map(v => ({ n: v.n, round: GEN[v.type](v.seed, v.level) }));
  writeFileSync(new URL('../public/videos.json', import.meta.url), JSON.stringify({ W, H, FLOOR, R, items }));
  console.log(items.length + ' retos de vídeo.');
}
