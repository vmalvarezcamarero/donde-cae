// Gravle Studio · aspecto de los luchadores: armas con silueta propia y complementos para cada personaje.
// Solo dibuja (la física no cambia: la hoja de colisión sigue siendo un rectángulo del mismo tamaño).
// Coordenadas locales: el origen es el centro de la bola y +x apunta por donde va el arma.
(function (root) {
  'use strict';
  const R = 28;
  let DARK = '#0b0d14', INK = '#2a2f45', LWK = 1, BALL = 'gloss', GLOWK = 1;   // estilo visual (lo cambia setStyle)
  // Estilos: 'gloss' (neón, el de siempre) · 'lab' (cuaderno: tinta azul y sombreado a lápiz) · 'comic' (contorno grueso y trama de puntos)
  function setStyle(id) {
    if (id === 'lab') { DARK = '#23324d'; INK = '#23324d'; LWK = 1.15; BALL = 'lab'; GLOWK = 0.35; }
    else if (id === 'comic') { DARK = '#111111'; INK = '#111111'; LWK = 1.9; BALL = 'comic'; GLOWK = 0; }
    else if (id === 'toy') { DARK = '#4a2c5e'; INK = '#4a2c5e'; LWK = 1.5; BALL = 'toy'; GLOWK = 0.3; }
    else if (id === 'fight') { DARK = '#0b0b0c'; INK = '#2a2620'; LWK = 1.1; BALL = 'fight'; GLOWK = 0.8; }
    else { DARK = '#0b0d14'; INK = '#2a2f45'; LWK = 1; BALL = 'gloss'; GLOWK = 1; }
  }

  /* ---------- utilidades ---------- */
  function paint(ctx, fill, lw) { ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = (lw || 1.6) * LWK; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); }
  function steel(ctx, glow, col) {                              // metal con brillo; el halo de color crece con los golpes
    const g = ctx.createLinearGradient(0, -9, 0, 9); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#dfe7ee'); g.addColorStop(1, '#8f9db5');
    ctx.shadowColor = col; ctx.shadowBlur = glow * GLOWK; paint(ctx, g, 1.6); ctx.shadowBlur = 0;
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
    scythe(ctx, xb, x1, hw, col, glow) {                        // guadaña: asta larga; la hoja sale de la punta y se curva hacia atrás, con el filo por dentro (hacia el mango)
      ctx.beginPath(); ctx.rect(xb, -2.6, x1 - xb - 2, 5.2); paint(ctx, '#3b2a20', 1.4);
      ctx.fillStyle = col; for (const x of [xb + 8, xb + 14]) ctx.fillRect(x, -2.6, 2.5, 5.2);
      ctx.save(); ctx.scale(1, -1);                                              // la hoja va del lado hacia el que gira el arma (las armas giran en sentido horario)
      ctx.beginPath(); ctx.moveTo(x1 + 3, 1);
      ctx.bezierCurveTo(x1 + 12, -hw - 14, x1 - 10, -hw - 30, x1 - 50, -hw - 20);   // lomo: sube por delante y vuelve hacia el mango
      ctx.quadraticCurveTo(x1 - 14, -hw - 14, x1 - 9, -2);                         // filo cóncavo, mirando hacia dentro
      ctx.closePath(); steel(ctx, glow, col);
      ctx.strokeStyle = '#ffffffb0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x1 - 44, -hw - 19); ctx.quadraticCurveTo(x1 - 15, -hw - 16, x1 - 10, -5); ctx.stroke();   // brillo del filo
      ctx.restore();
      ctx.beginPath(); ctx.rect(x1 - 14, -4.2, 15, 8.4); paint(ctx, '#8f9db5', 1.2);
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
    (WEAPONS[def.weaponId || def.id] || WEAPONS.sword)(ctx, R, R + def.bladeLen - 6, def.bladeW / 2, col, glow);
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

  /* ---------- caras predefinidas (luchadores creados en el editor) ---------- */
  const lookId = (def) => def.look || def.id;                  // complemento: el suyo o el elegido en el editor ('none' = ninguno)
  function pupils(ctx, eyes, a, r, hurt) {
    for (const e of eyes) { ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * 2.2, e.y + Math.sin(a) * 2.2, hurt ? r * 0.6 : r, 0, 6.283); ctx.fillStyle = hurt ? '#ef476f' : DARK; ctx.fill(); }
  }
  function whites(ctx, eyes, r) { for (const e of eyes) { ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, 6.283); ctx.fillStyle = '#fff'; ctx.fill(); } }
  const FACES = {
    classic(ctx, o) { drawEyes(ctx, o.eyes, o.a, o.hurt); },
    angry(ctx, o) {
      drawEyes(ctx, o.eyes, o.a, o.hurt);
      ctx.strokeStyle = DARK; ctx.lineWidth = 3; ctx.lineCap = 'round';
      const [l, r] = o.eyes;
      ctx.beginPath(); ctx.moveTo(l.x - 6, l.y - 11); ctx.lineTo(l.x + 5, l.y - 6.5); ctx.moveTo(r.x - 5, r.y - 6.5); ctx.lineTo(r.x + 6, r.y - 11); ctx.stroke();
    },
    happy(ctx, o) {
      ctx.strokeStyle = DARK; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const e of o.eyes) { ctx.beginPath(); ctx.arc(e.x, e.y + 2, 5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
      const cx = (o.eyes[0].x + o.eyes[1].x) / 2, cy = o.eyes[0].y + 9;
      ctx.beginPath(); ctx.arc(cx, cy, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    },
    sleepy(ctx, o) {
      whites(ctx, o.eyes, 6); pupils(ctx, o.eyes.map((e) => ({ x: e.x, y: e.y + 2 })), o.a * 0.3, 3, o.hurt);
      for (const e of o.eyes) { ctx.beginPath(); ctx.arc(e.x, e.y, 6.6, Math.PI, 0); ctx.closePath(); ctx.fillStyle = o.lid; ctx.fill(); ctx.strokeStyle = DARK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(e.x - 6.6, e.y); ctx.lineTo(e.x + 6.6, e.y); ctx.stroke(); }
    },
    cyclops(ctx, o) {
      const e = { x: (o.eyes[0].x + o.eyes[1].x) / 2, y: o.eyes[0].y - 1 };
      ctx.beginPath(); ctx.arc(e.x, e.y, 10.5, 0, 6.283); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = DARK; ctx.stroke();
      ctx.beginPath(); ctx.arc(e.x + Math.cos(o.a) * 4, e.y + Math.sin(o.a) * 4, o.hurt ? 3.5 : 5.2, 0, 6.283); ctx.fillStyle = o.hurt ? '#ef476f' : DARK; ctx.fill();
      ctx.beginPath(); ctx.arc(e.x + Math.cos(o.a) * 4 + 1.8, e.y + Math.sin(o.a) * 4 - 1.8, 1.4, 0, 6.283); ctx.fillStyle = '#fff'; ctx.fill();
    },
    shades(ctx, o) {
      const [l, r] = o.eyes;
      ctx.fillStyle = DARK; ctx.strokeStyle = DARK; ctx.lineWidth = 2;
      for (const e of o.eyes) { rrect(ctx, e.x - 7.5, e.y - 5, 15, 9.5, 3.5); ctx.fill(); }
      ctx.beginPath(); ctx.moveTo(l.x + 7, l.y - 3); ctx.lineTo(r.x - 7, r.y - 3); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.6;
      for (const e of o.eyes) { ctx.beginPath(); ctx.moveTo(e.x - 4, e.y - 2.5); ctx.lineTo(e.x - 1, e.y - 2.5); ctx.stroke(); }
    },
    cute(ctx, o) {
      whites(ctx, o.eyes, 7.2); pupils(ctx, o.eyes, o.a, 4.6, o.hurt);
      ctx.fillStyle = '#fff'; for (const e of o.eyes) { ctx.beginPath(); ctx.arc(e.x + Math.cos(o.a) * 2.2 + 1.6, e.y + Math.sin(o.a) * 2.2 - 1.8, 1.6, 0, 6.283); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,107,140,.45)'; for (const e of o.eyes) { ctx.beginPath(); ctx.ellipse(e.x, e.y + 9, 4.2, 2.4, 0, 0, 6.283); ctx.fill(); }
    },
    robot(ctx, o) {
      const [l, r] = o.eyes, x0 = l.x - 9, w = r.x - l.x + 18;
      rrect(ctx, x0, l.y - 6, w, 12, 6); ctx.fillStyle = DARK; ctx.fill();
      const sx = (l.x + r.x) / 2 + Math.cos(o.a) * (w / 2 - 6);
      const g = ctx.createRadialGradient(sx, l.y, 0, sx, l.y, 9); g.addColorStop(0, o.hurt ? '#ff3b5c' : '#7ef9ff'); g.addColorStop(1, 'rgba(126,249,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x0, l.y - 6, w, 12);
    },
  };
  const FACE_IDS = Object.keys(FACES);
  // bola: color con brillo, o la foto de la cara recortada en círculo
  function mixW(c, k) {                                           // k>0 aclara hacia blanco, k<0 oscurece hacia negro
    if (!/^#[0-9a-f]{6}$/i.test(c)) return c;
    const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).map((x) => k > 0 ? x + (255 - x) * k : x * (1 + k));
    return '#' + v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
  }
  function drawBall(ctx, def, col, white) {
    ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283);
    const ph = def.photoImg;
    if (white) { ctx.fillStyle = '#ffffff'; ctx.fill(); }
    else if (ph && ph.complete && ph.naturalWidth) { ctx.save(); ctx.clip(); ctx.drawImage(ph, -R, -R, 2 * R, 2 * R); ctx.restore(); }
    else if (BALL === 'lab') {                                         // tinta plana + sombreado a lápiz abajo a la derecha
      ctx.fillStyle = col; ctx.fill();
      ctx.save(); ctx.clip(); ctx.beginPath(); ctx.arc(-7, -8, R * 1.02, 0, 6.283); ctx.rect(R + 4, -R - 4, -2 * R - 8, 2 * R + 8); ctx.clip('evenodd');
      ctx.strokeStyle = DARK; ctx.globalAlpha = 0.42; ctx.lineWidth = 1.3;
      for (let k = -2 * R; k < 2 * R; k += 4.2) { ctx.beginPath(); ctx.moveTo(k, R); ctx.lineTo(k + 2 * R, -R); ctx.stroke(); }
      ctx.restore();
    } else if (BALL === 'comic') {                                     // color plano, trama de puntos en la sombra y brillo blanco
      ctx.fillStyle = col; ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(0,0,0,.34)';
      for (let y = -R; y <= R; y += 5) for (let x = -R + ((y / 5) % 2 ? 2.5 : 0); x <= R; x += 5) {
        const d = (x + y) / (2 * R); if (d < 0.05) continue; ctx.beginPath(); ctx.arc(x, y, Math.min(2.3, d * 2.6), 0, 6.283); ctx.fill();
      }
      ctx.restore();
      ctx.beginPath(); ctx.arc(0, 0, R - 7, Math.PI * 1.08, Math.PI * 1.42); ctx.lineCap = 'round'; ctx.lineWidth = 4.5; ctx.strokeStyle = '#ffffffdd'; ctx.stroke();
    }
    else if (BALL === 'toy') {                                         // vinilo brillante: degradado suave, reflejo grande y mofletes
      const rg = ctx.createRadialGradient(-10, -12, 2, 0, 0, R * 1.05);
      rg.addColorStop(0, mixW(col, 0.7)); rg.addColorStop(0.45, col); rg.addColorStop(1, mixW(col, -0.3)); ctx.fillStyle = rg; ctx.fill();
      ctx.save(); ctx.translate(-10, -14); ctx.rotate(-0.55); ctx.beginPath(); ctx.ellipse(0, 0, 9, 5, 0, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill(); ctx.restore();
      ctx.fillStyle = 'rgba(255,120,160,.45)'; for (const cx of [-6, 19]) { ctx.beginPath(); ctx.ellipse(cx, 13, 4.5, 2.8, 0, 0, 6.283); ctx.fill(); }
    } else if (BALL === 'fight') {                                     // foco cenital: luz arriba, borde oscuro abajo
      const rg = ctx.createRadialGradient(-4, -14, 2, 0, 0, R * 1.05);
      rg.addColorStop(0, mixW(col, 0.55)); rg.addColorStop(0.5, col); rg.addColorStop(1, mixW(col, -0.45)); ctx.fillStyle = rg; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, R - 3, Math.PI * 1.15, Math.PI * 1.85); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,245,214,.75)'; ctx.stroke();
    }
    else { const rg = ctx.createRadialGradient(-8, -9, 3, 0, 0, R); rg.addColorStop(0, '#ffffffcc'); rg.addColorStop(0.35, col); rg.addColorStop(1, col); ctx.fillStyle = rg; ctx.fill(); }
    ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.lineWidth = BALL === 'comic' ? 4.5 : BALL === 'lab' ? 2.6 : BALL === 'toy' ? 3.4 : 3; ctx.strokeStyle = DARK; ctx.stroke();
  }
  function drawFace(ctx, def, eyes, a, hurt) {
    if (def.faceMode === 'photo' && def.photoImg) return;           // la foto ya es la cara
    if (def.faceMode === 'draw' && def.drawingImg) {
      const im = def.drawingImg; if (im.complete && im.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.clip(); ctx.drawImage(im, -R, -R, 2 * R, 2 * R); ctx.restore(); }
      return;
    }
    (FACES[def.face] || FACES.classic)(ctx, { eyes, a, hurt, lid: def.color });
  }
  function drawFighterBody(ctx, def, o, white, hurt) {            // todo menos el arma, en coordenadas de la cara
    deco(ctx, lookId(def), 'back', o);
    drawBall(ctx, def, def.color, white);
    deco(ctx, lookId(def), 'mid', o);
    drawFace(ctx, def, o.eyes, o.a, hurt);
    deco(ctx, lookId(def), 'front', o);
  }

  /* ---------- retrato (para pruebas y para enseñar al personaje en grande) ---------- */
  function portrait(ctx, def, t, crown, a) {
    const col = def.color, eyes = eyesFor(a || 0);
    const o = { a: a || 0, eyes, t: t || 0, col };
    ctx.save(); weapon(ctx, def, col, 6); ctx.restore();
    drawFighterBody(ctx, def, o, false, false);
    if (crown) {
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = DARK; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
      const cy = -R - 16; ctx.moveTo(-16, cy); ctx.lineTo(-18, cy - 18); ctx.lineTo(-8, cy - 9); ctx.lineTo(0, cy - 22); ctx.lineTo(8, cy - 9); ctx.lineTo(18, cy - 18); ctx.lineTo(16, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  root.DuelLooks = { setStyle, ink: () => DARK, weapon, deco, portrait, eyesFor, drawEyes, drawFace, drawBall, drawFighterBody, lookId, FACES, FACE_IDS, LOOK_IDS: Object.keys(LOOKS), WEAPON_IDS: Object.keys(WEAPONS) };
})(typeof window !== 'undefined' ? window : globalThis);
