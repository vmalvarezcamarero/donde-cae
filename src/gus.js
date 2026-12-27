// Gus, la mascota, en el ranking: una puntuación floja cada día para que siempre haya alguien
// a quien ganar. Va aparte de los jugadores: no cuenta en el total ni ocupa puesto, y la web
// lo pinta con su cara, su amarillo y la etiqueta «mascot» para que nadie lo tome por una persona.
// Es determinista (semilla = fecha): el mismo día siempre saca lo mismo. Con GUS = "0" se apaga.
const FIRST = '2026-12-27';
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0; }

// Entre 90 y 249 de 500: casi todo el mundo le gana.
export function gusScore(date) { return date < FIRST ? null : 90 + hash('gus:' + date) % 160; }

// Suma del periodo (en el semanal, todos sus días), sin pasar de hoy. null si aún no jugaba.
export function gusFor(from, to, today) {
  let score = 0, days = 0;
  for (let t = Date.parse(from + 'T12:00:00Z'); ; t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (d > to || d > today) break;
    const s = gusScore(d);
    if (s != null) { score += s; days++; }
  }
  return days ? { score, days } : null;
}
