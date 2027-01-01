// Guarda en metricas/pulse.json los totales diarios de gravle.app/api/pulse, para la revisión de la mañana.
// Solo días completos: el de hoy se descarta porque todavía cambia. Son sumas, sin nombres ni identificadores.
// Uso: node scripts/pulso.mjs [--ver]   (--ver enseña el resultado sin escribir el archivo)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const URL_PULSO = 'https://gravle.app/api/pulse?days=14';
const ARCHIVO = new URL('../metricas/pulse.json', import.meta.url);

// Une lo ya guardado con lo nuevo. En los días repetidos manda la lectura más reciente.
export function unir(guardado, lectura, ahora) {
  const dias = new Map((guardado?.days || []).map(d => [d.date, d]));
  for (const d of lectura.days) if (d.date < lectura.to) dias.set(d.date, d);
  const days = [...dias.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  const completo = anterior(lectura.to);
  if (guardado && guardado.complete_until === completo && JSON.stringify(guardado.days) === JSON.stringify(days)) return guardado;
  return { read_at: ahora, complete_until: completo, timezone: lectura.timezone, totals: lectura.totals, days };
}
// El último día completo es el anterior al de la lectura. Un día sin datos no aparece en la lista: fueron ceros.
function anterior(fecha) {
  const d = new Date(fecha + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const r = await fetch(URL_PULSO, { signal: AbortSignal.timeout(20000), headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`pulse respondió ${r.status}`);
  const lectura = await r.json();
  if (!Array.isArray(lectura.days) || !/^\d{4}-\d\d-\d\d$/.test(lectura.to)) throw new Error('pulse devolvió algo inesperado');
  const guardado = existsSync(ARCHIVO) ? JSON.parse(readFileSync(ARCHIVO, 'utf8')) : null;
  const nuevo = unir(guardado, lectura, new Date().toISOString());
  if (process.argv.includes('--ver')) return console.log(JSON.stringify(nuevo, null, 1));
  if (nuevo === guardado) return console.log('Sin días nuevos.');
  mkdirSync(new URL('.', ARCHIVO), { recursive: true });
  writeFileSync(ARCHIVO, JSON.stringify(nuevo, null, 1) + '\n');
  console.log('Guardado hasta', nuevo.complete_until);
}
if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:///').href) await main();
