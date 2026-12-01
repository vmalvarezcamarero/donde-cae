// Gravle Studio · aspecto de los luchadores: armas con silueta propia y complementos para cada personaje.
// Solo dibuja (la física no cambia: la hoja de colisión sigue siendo un rectángulo del mismo tamaño).
// Coordenadas locales: el origen es el centro de la bola y +x apunta por donde va el arma.
(function (root) {
  'use strict';
  const R = 28, DARK = '#0b0d14', INK = '#2a2f45';

  /* ---------- utilidades ---------- */
  function paint(ctx, fill, lw) { ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = lw || 1.6; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); }
  function steel(ctx, glow, col) {                              // metal con brillo; el halo de color crece con los golpes
    const g = ctx.createLinearGradient(0, -9, 0, 9); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#dfe7ee'); g.addColorStop(1, '#8f9db5');
    ctx.shadowColor = col; ctx.shadowBlur = glow; paint(ctx, g, 1.6); ctx.shadowBlur = 0;
  }
  function wood(ctx, x, y, w, h) { ctx.beginPath(); ctx.rect(x, y, w, h); paint(ctx, '#9a6a35', 1.4); }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function dome(ctx, y0, rr) {                                   // casquete: la parte de la bola que queda por encima de y0
    const s = Math.asin(Math.min(1, -y0 / rr));
    ctx.beginPath(); ctx.arc(0, 0, rr, Math.PI + s, 2 * Math.PI - s, false); ctx.closePath();
  }

  /* ---------- armas ---------- */
  const WEAPONS = {
    sword(ctx, xb, x1, hw, col, glow) {                          // espada: hoja larga con acanaladura y gran guarda dorada
      ctx.beginPath(); ctx.rect(xb, -13, 7, 26); paint(ctx, '#ffd166', 1.4);
      ctx.beginPath(); ctx.moveTo(xb + 7, -hw); ctx.lineTo(x1 - 18, -hw); ctx.lineTo(x1, 0); ctx.lineTo(x1 - 18, hw); ctx.lineTo(xb + 7, hw); ctx.closePath(); steel(ctx, glow, col);
      ctx.strokeStyle = '#8f9db5'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(xb + 10, 0); ctx.lineTo(x1 - 22, 0); ctx.stroke();
    },
    dagger(ctx, xb, x1, hw, col, glow) {                         // daga: mango envuelto, guarda corta y hoja de hoja de laurel
      ctx.beginPath(); ctx.rect(xb, -3.5, 10, 7); paint(ctx, '#2a1740', 1.2);
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; for (const x of [xb + 3, xb + 6.5]) { ctx.beginPath(); ctx.moveTo(x, -3.5); ctx.lineTo(x, 3.5); ctx.stroke(); }
      ctx.beginPath(); ctx.rect(xb + 10, -8, 4, 16); paint(ctx, col, 1.2);
      ctx.beginPath(); ctx.moveTo(xb + 14, -hw + 1); ctx.quadraticCurveTo(xb + 28, -hw - 4, x1, 0); ctx.quadraticCurveTo(xb + 28, hw + 4, xb + 14, hw - 1); ctx.closePath(); steel(ctx, glow, col);
    },
    axe(ctx, xb, x1, hw, col, glow) {                            // hacha de dos filos con remache de color
      wood(ctx, xb, -2.7, x1 - xb, 5.4);
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(x1 - 20, s * 2); ctx.lineTo(x1 - 27, s * 4);
        ctx.quadraticCurveTo(x1 - 32, s * (hw + 5), x1 - 14, s * (hw + 6)); ctx.quadraticCurveTo(x1 - 1, s * (hw + 3), x1 - 6, s * 4); ctx.closePath(); steel(ctx, glow, col);
      }
      ctx.beginPath(); ctx.arc(x1 - 15, 0, 3.6, 0, 6.283); paint(ctx, col, 1.2);
    },
    spear(ctx, xb, x1, hw, col, glow) {                          // lanza: asta fina, punta de hoja y cintas del color del personaje
      wood(ctx, xb, -2.2, x1 - xb - 26, 4.4);
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x1 - 34, 0); ctx.quadraticCurveTo(x1 - 42, -9, x1 - 52, -5); ctx.moveTo(x1 - 34, 0); ctx.quadraticCurveTo(x1 - 44, 8, x1 - 50, 5); ctx.stroke();
      ctx.beginPath(); ctx.rect(x1 - 31, -3.6, 5, 7.2); paint(ctx, '#ffd166', 1.2);
      ctx.beginPath(); ctx.moveTo(x1 - 27, 0); ctx.lineTo(x1 - 21, -7); ctx.lineTo(x1, 0); ctx.lineTo(x1 - 21, 7); ctx.closePath(); steel(ctx, glow, col);
    },
    hammer(ctx, xb, x1, hw, col, glow) {                         // martillo: cabeza enorme con dos bandas de color
      wood(ctx, xb, -3.2, x1 - xb - 8, 6.4);
      rrect(ctx, x1 - 28, -hw, 30, hw * 2, 4); steel(ctx, glow, col);
      ctx.fillStyle = col; for (const x of [x1 - 24, x1 - 6]) ctx.fillRect(x, -hw + 0.8, 4, hw * 2 - 1.6);
      ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x1 - 18, -hw + 3); ctx.lineTo(x1 - 10, -hw + 3); ctx.stroke();
    },
    rapier(ctx, xb, x1, hw, col, glow) {                         // estoque: hoja finísima y guarda de copa
      ctx.beginPath(); ctx.rect(xb, -2, 9, 4); paint(ctx, '#2a2f45', 1.2);
      ctx.beginPath(); ctx.moveTo(xb + 16, -2.3); ctx.lineTo(x1 - 6, -1.6); ctx.lineTo(x1, 0); ctx.lineTo(x1 - 6, 1.6); ctx.lineTo(xb + 16, 2.3); ctx.closePath(); steel(ctx, glow, col);
      ctx.beginPath(); ctx.arc(xb + 4, 0, 11.5, -Math.PI / 2, Math.PI / 2); ctx.closePath(); paint(ctx, '#ffd166', 1.4);
      ctx.beginPath(); ctx.arc(xb + 4, 0, 6.5, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fillStyle = '#7a5a12'; ctx.fill();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(xb + 15, -9); ctx.lineTo(xb + 15, 9); ctx.stroke();
    },
    scythe(ctx, xb, x1, hw, col, glow) {                        // guadaña: asta larga y hoja curva en la punta que apunta hacia delante
      ctx.beginPath(); ctx.rect(xb, -2.6, x1 - xb - 4, 5.2); paint(ctx, '#3b2a20', 1.4);
      ctx.fillStyle = col; for (const x of [xb + 8, xb + 14]) ctx.fillRect(x, -2.6, 2.5, 5.2);
      ctx.beginPath(); ctx.moveTo(x1 - 14, -1);
      ctx.quadraticCurveTo(x1 - 16, -hw - 22, x1 + 14, -hw - 20);            // lomo de la hoja
      ctx.quadraticCurveTo(x1 - 4, -hw - 10, x1 - 3, -1);                    // filo, abierto hacia delante
      ctx.closePath(); steel(ctx, glow, col);
      ctx.beginPath(); ctx.rect(x1 - 16, -4, 14, 8); paint(ctx, '#8f9db5', 1.2);
    },
    flail(ctx, xb, x1, hw, col, glow) {                          // lucero del alba: mango corto, cadena y bola con pinchos
      wood(ctx, xb, -3, 16, 6); ctx.beginPath(); ctx.rect(xb + 15, -4.5, 4, 9); paint(ctx, col, 1.2);
      const r = hw + 1, bx = x1 - r - 6;
      ctx.strokeStyle = '#c3ccdb'; ctx.lineWidth = 3;
      for (let x = xb + 21, k = 0; x < bx - r - 2; x += 7, k++) { ctx.beginPath(); ctx.ellipse(x + 3.5, 0, 4.2, k % 2 ? 1.6 : 3.2, 0, 0, 6.283); ctx.stroke(); }
      ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ctx.moveTo(bx + Math.cos(a - 0.22) * r, Math.sin(a - 0.22) * r); ctx.lineTo(bx + Math.cos(a) * (r + 9), Math.sin(a) * (r + 9)); ctx.lineTo(bx + Math.cos(a + 0.22) * r, Math.sin(a + 0.22) * r); }
      ctx.closePath(); steel(ctx, glow, col);
      ctx.beginPath(); ctx.arc(bx, 0, r, 0, 6.283); steel(ctx, glow, col);
      ctx.beginPath(); ctx.arc(bx, 0, r * 0.38, 0, 6.283); paint(ctx, col, 1.2);
    },
  };
  function weapon(ctx, def, col, glow) {
    (WEAPONS[def.id] || WEAPONS.sword)(ctx, R, R + def.bladeLen - 6, def.bladeW / 2, col, glow);
  }

  /* ---------- complementos de cada personaje ----------
     back: detrás de la bola · mid: sobre la bola y bajo los ojos · front: encima de todo.
     o = { a: hacia dónde mira, eyes: [{x, y}, {x, y}] en locales, t: paso del combate, col } */
  function helmetGradient(ctx, c1, c2) { const g = ctx.createLinearGradient(0, -R, 0, -8); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; }
  const LOOKS = {
    sword: {                                                     // Sir Slash: caballero con casco y penacho rojo
      mid(ctx) {
        dome(ctx, -10, R + 1.5); paint(ctx, helmetGradient(ctx, '#f4f8fc', '#8f9db5'), 2);
        ctx.strokeStyle = '#56627d'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, -R - 1); ctx.lineTo(0, -10); ctx.stroke();
      },
      front(ctx) {
        ctx.beginPath(); ctx.moveTo(2, -R); ctx.bezierCurveTo(0, -R - 18, -18, -R - 22, -30, -R - 8); ctx.bezierCurveTo(-18, -R - 12, -9, -R - 5, -3, -R + 3); ctx.closePath(); paint(ctx, '#ef476f', 1.6);
      },
    },
    dagger: {                                                    // Pip: capucha morada con pico caído y ribete rosa
      mid(ctx, o) {
        ctx.beginPath(); ctx.moveTo(-17, -R + 5); ctx.quadraticCurveTo(-8, -R - 6, -16, -R - 24); ctx.quadraticCurveTo(6, -R - 14, 17, -R + 4); ctx.closePath(); paint(ctx, '#4a2d7a', 1.6);
        ctx.beginPath(); ctx.arc(0, 0, R + 2.5, 0, 6.283); ctx.arc(0, 2.5, R - 6, 0, 6.283); ctx.fillStyle = '#4a2d7a'; ctx.fill('evenodd');
        ctx.beginPath(); ctx.arc(0, 2.5, R - 6, 0, 6.283); ctx.lineWidth = 2.6; ctx.strokeStyle = o.col; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, R + 2.5, 0, 6.283); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
      },
    },
    axe: {                                                       // Brutus: vikingo con cuernos, casco de bronce y barba
      back(ctx) {
        for (const s of [-1, 1]) {
          ctx.save(); ctx.scale(s, 1);
          ctx.beginPath(); ctx.moveTo(-R + 3, -12); ctx.bezierCurveTo(-R - 12, -10, -R - 15, -24, -R - 6, -35); ctx.bezierCurveTo(-R - 6, -23, -R + 2, -20, -R + 11, -20); ctx.closePath(); paint(ctx, '#f4ecd8', 1.6);
          ctx.restore();
        }
      },
      mid(ctx) {
        ctx.beginPath(); ctx.moveTo(-R + 7, 6); ctx.bezierCurveTo(-R + 4, R + 8, R - 4, R + 8, R - 7, 6); ctx.bezierCurveTo(R - 12, 16, -R + 12, 16, -R + 7, 6); ctx.closePath(); paint(ctx, '#9a4a12', 1.4);
        dome(ctx, -10, R + 1.5); paint(ctx, helmetGradient(ctx, '#e0b574', '#a8793a'), 2);
        ctx.fillStyle = '#5a3a14'; for (const x of [-14, 0, 14]) { ctx.beginPath(); ctx.arc(x, -13 - Math.abs(x) * 0.25, 1.8, 0, 6.283); ctx.fill(); }
      },
    },
    spear: {                                                     // Rook: guerrero con casco de bronce y cresta verde
      mid(ctx) {
        dome(ctx, -9, R + 1.5); paint(ctx, helmetGradient(ctx, '#e8b868', '#a8793a'), 2);
        ctx.strokeStyle = '#5a3a14'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, 1); ctx.stroke();
      },
      front(ctx, o) {
        ctx.beginPath(); ctx.moveTo(-19, -R + 4); ctx.quadraticCurveTo(0, -R - 40, 19, -R + 4); ctx.quadraticCurveTo(0, -R - 14, -19, -R + 4); ctx.closePath(); paint(ctx, o.col, 1.6);
      },
    },
    hammer: {                                                    // Thump: cinta morada con colas al viento y una cicatriz
      mid(ctx) {
        ctx.lineCap = 'butt'; ctx.beginPath(); ctx.arc(0, 0, R - 3, Math.PI * 1.18, Math.PI * 1.82); ctx.lineWidth = 7.5; ctx.strokeStyle = '#7c4dff'; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, R - 5.5, Math.PI * 1.2, Math.PI * 1.8); ctx.lineWidth = 2; ctx.strokeStyle = '#c9b6ff'; ctx.stroke();
        ctx.strokeStyle = 'rgba(11,13,20,.7)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-14, 14); ctx.lineTo(-5, 3); ctx.moveTo(-14, 8); ctx.lineTo(-9, 12); ctx.moveTo(-10, 4); ctx.lineTo(-5, 8); ctx.stroke();
      },
      front(ctx, o) {
        ctx.lineCap = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = '#7c4dff';
        for (let k = 0; k < 2; k++) {
          const w = Math.sin(o.t * 0.25 + k * 1.7) * 5;
          ctx.beginPath(); ctx.moveTo(-21, -13); ctx.quadraticCurveTo(-31, -9 + w, -38 - k * 5, -3 + k * 7 + w); ctx.stroke();
        }
      },
    },
    rapier: {                                                    // Zap: espadachín enmascarado con sombrero de pluma
      mid(ctx, o) {
        ctx.lineCap = 'round'; ctx.lineWidth = 17; ctx.strokeStyle = DARK;
        ctx.beginPath(); ctx.moveTo(o.eyes[0].x, o.eyes[0].y); ctx.lineTo(o.eyes[1].x, o.eyes[1].y); ctx.stroke();
      },
      front(ctx, o) {
        ctx.beginPath(); ctx.moveTo(-15, -R + 4); ctx.bezierCurveTo(-15, -R - 14, 15, -R - 14, 15, -R + 4); ctx.closePath(); paint(ctx, '#2b2d42', 1.6);
        ctx.beginPath(); ctx.ellipse(0, -R + 4, 27, 6.5, 0, 0, 6.283); paint(ctx, '#3a3d5c', 1.6);
        ctx.fillStyle = o.col; ctx.fillRect(-15, -R + 0.5, 30, 3.5);
        ctx.lineCap = 'round'; ctx.strokeStyle = o.col; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(10, -R - 3); ctx.bezierCurveTo(26, -R - 20, 38, -R - 8, 33, -R + 9); ctx.stroke();
        ctx.strokeStyle = '#f2ffb0'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(12, -R - 4); ctx.bezierCurveTo(26, -R - 17, 35, -R - 8, 31, -R + 5); ctx.stroke();
      },
    },
    scythe: {                                                    // Grim: capucha negra de bordes rasgados, cara en sombra
      back(ctx, o) {
        ctx.beginPath(); ctx.moveTo(-R - 4, 4);
        for (let k = 0; k <= 6; k++) { const x = -R - 4 + k * ((2 * R + 8) / 6); ctx.lineTo(x, R + 6 + (k % 2 ? 7 : 0) + Math.sin(o.t * 0.2 + k) * 2); }
        ctx.lineTo(R + 4, 4); ctx.closePath(); paint(ctx, '#151826', 1.6);
      },
      mid(ctx) {
        ctx.beginPath(); ctx.arc(0, 0, R + 3, 0, 6.283); ctx.ellipse(3, 3, R - 9, R - 5, 0, 0, 6.283); ctx.fillStyle = '#151826'; ctx.fill('evenodd');
        ctx.beginPath(); ctx.arc(0, 0, R + 3, 0, 6.283); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-6, -R - 2); ctx.quadraticCurveTo(-24, -R - 16, -30, -R + 2); ctx.quadraticCurveTo(-20, -R - 2, -14, -R + 6); ctx.closePath(); paint(ctx, '#151826', 1.6);
      },
    },
    flail: {                                                     // Blaze: pelo de llamas que se mueve
      front(ctx, o) {
        const f = [[-16, 18, '#ff8c42'], [-4, 26, '#ffd166'], [9, 21, '#ff8c42'], [-10, 12, '#ffe8a3'], [3, 15, '#ffe8a3']];
        for (const [x, h, c] of f) {
          const w = Math.sin(o.t * 0.35 + x) * 3;
          ctx.beginPath(); ctx.moveTo(x - 9, -R + 8); ctx.quadraticCurveTo(x - 7, -R - h * 0.5, x + w, -R - h); ctx.quadraticCurveTo(x + 7, -R - h * 0.45, x + 9, -R + 8); ctx.closePath();
          paint(ctx, c, c === '#ff8c42' ? 1.6 : 0.01);
        }
      },
    },
  };
  function deco(ctx, id, stage, o) { const l = LOOKS[id]; if (l && l[stage]) { ctx.save(); l[stage](ctx, o); ctx.restore(); } }

  /* ---------- cara: dos ojos uno al lado del otro, girados hacia donde mira (a = ángulo en coordenadas de la cara, que mira a +x) ---------- */
  function eyesFor(a) {
    const lx = Math.cos(a) * 4, ly = 2 + Math.sin(a) * 4;
    return [-1, 1].map((k) => ({ x: 5 + lx + k * 8.5, y: ly }));
  }
  function drawEyes(ctx, eyes, a, hurt) {
    for (const e of eyes) {
      ctx.beginPath(); ctx.arc(e.x, e.y, 6, 0, 6.283); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * 2.2, e.y + Math.sin(a) * 2.2, hurt ? 2 : 3.2, 0, 6.283); ctx.fillStyle = hurt ? '#ef476f' : DARK; ctx.fill();
    }
  }

  /* ---------- retrato (para pruebas y para enseñar al personaje en grande) ---------- */
  function portrait(ctx, def, t, crown) {
    const col = def.color, a = 0, eyes = eyesFor(0);
    const o = { a, eyes, t: t || 0, col };
    ctx.save(); weapon(ctx, def, col, 6); ctx.restore();
    deco(ctx, def.id, 'back', o);
    const rg = ctx.createRadialGradient(-8, -9, 3, 0, 0, R); rg.addColorStop(0, '#ffffffcc'); rg.addColorStop(0.35, col); rg.addColorStop(1, col);
    ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fillStyle = rg; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = DARK; ctx.stroke();
    deco(ctx, def.id, 'mid', o);
    drawEyes(ctx, eyes, 0, false);
    deco(ctx, def.id, 'front', o);
    if (crown) {
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = DARK; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
      const cy = -R - 16; ctx.moveTo(-16, cy); ctx.lineTo(-18, cy - 18); ctx.lineTo(-8, cy - 9); ctx.lineTo(0, cy - 22); ctx.lineTo(8, cy - 9); ctx.lineTo(18, cy - 18); ctx.lineTo(16, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  root.DuelLooks = { weapon, deco, portrait, eyesFor, drawEyes };
})(typeof window !== 'undefined' ? window : globalThis);
