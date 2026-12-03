// Gravle Studio · estilos visuales del combate. Solo dibuja: la física y los combates son los mismos en todos los estilos.
//   neon  — el de siempre (oscuro, brillos)
//   lab   — «Cuaderno de laboratorio»: papel cuadriculado, tinta azul, boli rojo, fosforito, cinta y sello de K.O.
//   comic — «Choque de cómic»: viñetas con contorno negro, trama de puntos, onomatopeyas y explosiones
(function (root) {
  'use strict';
  const BASE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || (typeof location !== 'undefined' ? location.href : '');

  const FONTS = {
    lab: [['Caveat', 'fonts/caveat.woff2', '400 700'], ['IBM Plex Mono', 'fonts/plexmono-500.woff2', '500'], ['IBM Plex Mono', 'fonts/plexmono-700.woff2', '700']],
    comic: [['Bangers', 'fonts/bangers.woff2', '400'], ['Comic Neue', 'fonts/comicneue-bold.woff2', '700']],
    fight: [['Anton', 'fonts/anton.woff2', '400'], ['Barlow Condensed', 'fonts/barlowc-600.woff2', '600'], ['Barlow Condensed', 'fonts/barlowc-800.woff2', '800']],
    toy: [['Fredoka', 'fonts/fredoka-700.woff2', '700'], ['Nunito', 'fonts/nunito-800.woff2', '800']],
  };
  function loadFonts(id) {
    const list = FONTS[id]; if (!list || !root.FontFace || !document.fonts) return Promise.resolve();
    return Promise.all(list.map(([fam, url, w]) => {
      const f = new FontFace(fam, 'url(' + new URL(url, BASE).href + ')', { weight: w, display: 'block' });
      document.fonts.add(f); return f.load().catch(() => null);
    }));
  }

  /* ---------- color ---------- */
  function hex(c) { c = c.replace('#', ''); if (c.length === 3) c = c.split('').map((x) => x + x).join(''); return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)); }
  function toHex(r, g, b) { return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join(''); }
  function mix(a, b, k) { const x = hex(a), y = hex(b); return toHex(x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k); }
  function lum(c) { const [r, g, b] = hex(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }

  /* ---------- azar fijo (para que el trazo a mano no parpadee) ---------- */
  function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  /* =====================================================================
     CUADERNO DE LABORATORIO
     ===================================================================== */
  const LAB = {
    id: 'lab', paper: '#f6f1e3', card: '#fffdf7', ink: '#23324d', red: '#e63946', hi: '#ffe066', grey: '#6b7790', blue: '#7fb3d5',
    gridMinor: '#dde7ec', gridMajor: '#c5d6df', margin: '#f0a3a8',
    // tinta del luchador: los colores muy claros se oscurecen para leerse sobre papel
    inkOf(c) { const l = lum(c); return mix(c, '#23324d', l > 0.7 ? 0.5 : l > 0.5 ? 0.32 : 0.12); },
    font(weight, size) {
      return weight >= 900 ? '700 ' + (size * 1.22).toFixed(1) + 'px Caveat, "Comic Sans MS", cursive'
        : (weight >= 800 ? '700 ' : '500 ') + (size * 0.9).toFixed(1) + 'px "IBM Plex Mono", ui-monospace, monospace';
    },
    color(c) {
      const m = { '#ffffff': this.ink, '#fff': this.ink, '#e9ecf5': this.ink, '#ffd166': this.red, '#ef476f': this.red, '#ff6b81': this.red, '#06d6a0': '#1f8a70',
        '#aab2cc': this.grey, '#b4bbd4': this.grey, '#8b93ad': this.grey, '#0b0d14': this.ink, '#ffffff88': '#23324d88', '#ffffff77': '#23324d88' };
      return m[c.toLowerCase()] || (c.length === 7 && lum(c) > 0.45 ? this.inkOf(c) : c);
    },
    outline() { return this.paper; },
  };

  /* =====================================================================
     CÓMIC
     ===================================================================== */
  const COMIC = {
    id: 'comic', paper: '#fffdf5', ink: '#111111', yellow: '#ffde00', red: '#ff3b30', cyan: '#00b7ff', grey: '#555555',
    font(weight, size) {
      return weight >= 800 ? '400 ' + (size * 1.14).toFixed(1) + 'px Bangers, Impact, sans-serif'
        : '700 ' + size.toFixed(1) + 'px "Comic Neue", "Comic Sans MS", sans-serif';
    },
    color(c, outline) {
      const m = { '#ffd166': this.yellow, '#ef476f': this.red, '#ff6b81': this.red, '#06d6a0': '#00c27a', '#0b0d14': this.ink, '#ffffff88': '#11111166', '#ffffff77': '#11111166' };
      const out = m[c.toLowerCase()] || c;
      if (!outline && out.length === 7 && lum(out) > 0.72) return this.ink;            // sin contorno, el texto claro no se vería sobre blanco
      if (!outline && (c === '#aab2cc' || c === '#b4bbd4' || c === '#8b93ad')) return this.grey;
      return out;
    },
    outline() { return this.ink; },
    sfx: { sword: 'CLANG!', dagger: 'STAB!', axe: 'CHOP!', spear: 'POKE!', hammer: 'BONK!', rapier: 'ZING!', scythe: 'SHHK!', flail: 'WHAM!' },
  };

  /* =====================================================================
     NOCHE DE COMBATE (retransmisión de boxeo)
     ===================================================================== */
  const FIGHT = {
    id: 'fight', bg: '#0d0d0f', ink: '#0b0b0c', gold: '#f2b705', red: '#d62828', cream: '#f4f1ea', grey: '#9a968c', mat: '#1c1a16',
    font(weight, size) {
      return weight >= 900 ? '400 ' + (size * 1.04).toFixed(1) + 'px Anton, Impact, sans-serif'
        : (weight >= 800 ? '800 ' : '600 ') + (size * 1.1).toFixed(1) + 'px "Barlow Condensed", "Arial Narrow", sans-serif';
    },
    color(c) {
      const m = { '#ffd166': this.gold, '#ef476f': this.red, '#ff6b81': '#ff5a5a', '#e9ecf5': this.cream, '#ffffff': this.cream, '#aab2cc': this.grey, '#b4bbd4': this.grey, '#8b93ad': this.grey };
      return m[c.toLowerCase()] || c;
    },
    outline() { return '#0b0b0c'; },
  };

  /* =====================================================================
     CAJA DE JUGUETES (figuras de vinilo sobre un tapete)
     ===================================================================== */
  const TOY = {
    id: 'toy', cream: '#fff4e6', ink: '#4a2c5e', pink: '#f2588f', blue: '#5cc4f2', felt: '#7fc8a9', peach: '#f3c6ad', grey: '#a98aa0', shadow: '#ecd3c3',
    inkOf(c) { const l = lum(c); return l > 0.55 ? mix(c, '#4a2c5e', l > 0.75 ? 0.5 : 0.3) : c; },
    font(weight, size) {
      return weight >= 800 ? '700 ' + (size * 1.06).toFixed(1) + 'px Fredoka, "Arial Rounded MT Bold", sans-serif'
        : '800 ' + size.toFixed(1) + 'px Nunito, "Arial Rounded MT Bold", sans-serif';
    },
    color(c, outline) {
      const m = { '#ffd166': this.pink, '#ef476f': this.pink, '#ff6b81': this.pink, '#06d6a0': '#2fae7d', '#0b0d14': this.ink, '#e9ecf5': this.ink,
        '#aab2cc': this.grey, '#b4bbd4': this.grey, '#8b93ad': this.grey, '#ffffff88': '#4a2c5e88', '#ffffff77': '#4a2c5e88' };
      if (c === '#fffffe') return '#ffffff';                                          // blanco a propósito (texto sobre pastilla oscura)
      const out = m[c.toLowerCase()] || c;
      if (!outline && out.length === 7 && lum(out) > 0.72) return this.ink;
      if (!outline && out.length === 7) return this.inkOf(out);
      return out;
    },
    outline() { return this.ink; },
  };

  /* =====================================================================
     PIEZAS DE DIBUJO
     ===================================================================== */
  // rectángulo «a mano»: los lados tiemblan un poco; cambia de forma cada pocos fotogramas (línea que «hierve», como en animación dibujada)
  function wobbleRect(ctx, x, y, w, h, seed, amp) {
    const r = rng(seed), a = amp == null ? 1.4 : amp, j = () => (r() - 0.5) * 2 * a;
    const pts = [];
    const side = (x0, y0, x1, y1) => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 60)); for (let i = 0; i < n; i++) { const k = i / n; pts.push([x0 + (x1 - x0) * k + j(), y0 + (y1 - y0) * k + j()]); } };
    side(x, y, x + w, y); side(x + w, y, x + w, y + h); side(x + w, y + h, x, y + h); side(x, y + h, x, y);
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= pts.length; i++) { const p = pts[i % pts.length], q = pts[(i - 1) % pts.length]; ctx.quadraticCurveTo(q[0], q[1], (q[0] + p[0]) / 2, (q[1] + p[1]) / 2); }
    ctx.closePath();
  }
  // círculo de boli: da una vuelta y un poco más, como cuando rodeas algo a mano
  function penCircle(ctx, x, y, rx, ry, seed, k) {
    const r = rng(seed), turns = 1.12 * (k == null ? 1 : k), start = r() * 6.28, n = 40;
    ctx.beginPath();
    for (let i = 0; i <= n * turns; i++) {
      const t = start + (i / n) * 6.283, wob = 1 + (r() - 0.5) * 0.06 + (i / n) * 0.05;
      const px = x + Math.cos(t) * rx * wob, py = y + Math.sin(t) * ry * wob;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
  }
  // subrayado de fosforito detrás de un texto
  function highlighter(ctx, x, y, w, h, color, seed) {
    const r = rng(seed || 7);
    ctx.save(); ctx.globalAlpha = 0.62; ctx.fillStyle = color || LAB.hi; ctx.beginPath();
    ctx.moveTo(x + r() * 4, y + r() * 3); ctx.lineTo(x + w - r() * 4, y + r() * 2); ctx.lineTo(x + w + r() * 3, y + h - r() * 3); ctx.lineTo(x - r() * 3, y + h); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // trozo de cinta adhesiva
  function tape(ctx, x, y, w, h, rot, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = color || 'rgba(255,224,102,.72)';
    ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2);
    for (let i = 0; i <= 4; i++) ctx.lineTo(-w / 2 + (i % 2 ? 2.5 : 0), -h / 2 + (h * i) / 4);
    ctx.lineTo(w / 2, h / 2); for (let i = 4; i >= 0; i--) ctx.lineTo(w / 2 - (i % 2 ? 2.5 : 0), -h / 2 + (h * i) / 4);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // sello de goma (marco doble, tinta con huecos)
  function stamp(ctx, label, x, y, size, color, rot, paper, seed) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.font = '700 ' + size + 'px "IBM Plex Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width, w = tw + size * 0.9, h = size * 1.45;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.globalAlpha = 0.9;
    ctx.lineWidth = size * 0.09; wobbleRect(ctx, -w / 2, -h / 2, w, h, seed || 3, size * 0.03); ctx.stroke();
    ctx.lineWidth = size * 0.035; wobbleRect(ctx, -w / 2 + size * 0.16, -h / 2 + size * 0.16, w - size * 0.32, h - size * 0.32, (seed || 3) + 1, size * 0.02); ctx.stroke();
    ctx.fillText(label, 0, size * 0.04);
    ctx.globalAlpha = 1; ctx.fillStyle = paper; const r = rng(seed || 3);            // huecos de tinta: el sello no carga igual en todas partes
    for (let i = 0; i < 70; i++) { ctx.globalAlpha = 0.35 + r() * 0.5; ctx.beginPath(); ctx.arc((r() - 0.5) * w, (r() - 0.5) * h, 0.6 + r() * size * 0.035, 0, 6.283); ctx.fill(); }
    ctx.restore();
  }
  // explosión de cómic (estrella irregular)
  function burst(ctx, x, y, rOut, rIn, n, seed, rot) {
    const r = rng(seed); ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const t = (rot || 0) + (i / (n * 2)) * 6.283, rr = i % 2 ? rIn * (0.85 + r() * 0.3) : rOut * (0.8 + r() * 0.4);
      i ? ctx.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr) : ctx.moveTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr);
    }
    ctx.closePath();
  }
  // trama de puntos (de pequeños a grandes en la dirección dada)
  function halftone(ctx, x, y, w, h, color, step, rmax, dir) {
    ctx.fillStyle = color; const d = dir || [0, 1];
    for (let yy = 0; yy <= h; yy += step) for (let xx = ((yy / step) % 2) * step / 2; xx <= w; xx += step) {
      const k = Math.max(0, Math.min(1, (d[0] ? (d[0] > 0 ? xx / w : 1 - xx / w) : 0) * Math.abs(d[0]) + (d[1] ? (d[1] > 0 ? yy / h : 1 - yy / h) : 0) * Math.abs(d[1])));
      const rr = rmax * k; if (rr < 0.4) continue; ctx.beginPath(); ctx.arc(x + xx, y + yy, rr, 0, 6.283); ctx.fill();
    }
  }
  // lienzo fijo dibujado una sola vez (fondos), a la escala real del canvas
  function cached(w, h, scale, draw) {
    const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const g = c.getContext('2d'); g.scale(scale, scale); draw(g); return c;
  }
  function graph(ctx, x, y, w, h, minor, major, cMinor, cMajor, off) {
    const ox = off ? off[0] : 0, oy = off ? off[1] : 0;
    ctx.lineWidth = 1;
    for (let gx = x - (ox % minor); gx <= x + w; gx += minor) { const mj = Math.abs(((gx - x + ox) % major + major) % major) < 0.5; ctx.strokeStyle = mj ? cMajor : cMinor; ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke(); }
    for (let gy = y - (oy % minor); gy <= y + h; gy += minor) { const mj = Math.abs(((gy - y + oy) % major + major) % major) < 0.5; ctx.strokeStyle = mj ? cMajor : cMinor; ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke(); }
  }

  const THEMES = { lab: LAB, comic: COMIC, fight: FIGHT, toy: TOY };
  root.GravleThemes = {
    get(id) { return THEMES[id] || null; }, ids: ['neon', 'lab', 'comic', 'fight', 'toy'], loadFonts,
    mix, lum, rng, wobbleRect, penCircle, highlighter, tape, stamp, burst, halftone, cached, graph,
  };
})(typeof window !== 'undefined' ? window : globalThis);
