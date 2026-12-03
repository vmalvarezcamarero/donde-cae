// Gravle Studio · motor del duelo (solo física y reglas, sin dibujar).
// Determinista: misma semilla = mismo combate, siempre. Paso fijo de 1/60 s, sin reloj ni Math.random.
// Necesita Matter.js cargado antes (window.Matter). Se usa igual en el navegador y en el test de Node.
(function (root) {
  'use strict';
  const { Engine, Bodies, Body, Composite, Events } = root.Matter;

  const W = 540, H = 720;          // tamaño de la arena
  const DT = 1000 / 60;            // un paso = 1/60 s
  const R = 28;                    // radio de las bolas
  const MAX_STEPS = 60 * 60;       // 60 s: si nadie gana, gana quien tenga más vida
  const HIT_COOLDOWN = 12;         // pasos entre dos golpes del mismo luchador (evita golpes dobles)
  // steer: cuánto se curva cada bola hacia su rival · stall: pasos sin golpes antes de buscar una embestida
  // lunge*: embestida (solo si el arma va a apuntar al rival) · back: retroceso cuando el arma rival te apunta y la tuya no
  // dodge*: esquive ocasional (probabilidad, enfriamiento, duración, invulnerabilidad)
  const TUNE = { steer: 0.06, stall: 45, lungeLen: 26, lungeSpeed: 1.9, lungeSteer: 0.6, lungeCd: 50, ramp: 0.5, back: 0.035,
    dodge: 0.1, dodgeCd: 600, dodgeLen: 13, dodgeSpeed: 2.5, invuln: 16, dodgeRetry: 70 };

  /* ---------------- PODERES ----------------
     Cada luchador tiene hasta 3 poderes que se desbloquean por orden al llenar su energía.
     La energía sube con el daño que haces (100 %) y con el que recibes (60 %), así el que va perdiendo también remonta.
     Umbrales: 22 %, 50 % y 80 % de la vida máxima del rival. */
  const POWERS = {
    freeze:    { name: 'Time Stop',   dur: 96,  desc: 'Freezes the rival in time' },
    giant:     { name: 'Giant',       dur: 330, desc: 'Grows huge and hits 40% harder' },
    lightning: { name: 'Thunder',               desc: 'Lightning strike: damage and stun' },
    fury:      { name: 'Fury',        dur: 300, desc: 'Spins twice as fast, hits more often' },
    shield:    { name: 'Shield',      dur: 300, desc: 'Blocks the next 2 hits' },
    overdrive: { name: 'Overdrive',   dur: 300, desc: 'Much faster, dodges more' },
    spikes:    { name: 'Spike Trap',  dur: 420, desc: 'Spikes around the rival' },
    magnet:    { name: 'Magnet',      dur: 150, desc: 'Pulls the rival onto your weapon' },
    heal:      { name: 'Second Wind',           desc: 'Heals 24 HP' },
    shockwave: { name: 'Shockwave',             desc: 'Blast that knocks the rival away' },
  };
  const POWER_IDS = Object.keys(POWERS);
  const THRESH = [0.22, 0.5, 0.8];
  const P = (fx, name) => ({ fx, name });

  // Personajes. Cada uno tiene una regla de crecimiento: lo que mejora con cada golpe acertado.
  //   grow = daño que suma por golpe · spinGrow = multiplica el giro · speedGrow = multiplica la velocidad.
  const CHARACTERS = {
    sword: {
      id: 'sword', name: 'Sir Slash', weapon: 'Sword', color: '#4cc9f0',
      hp: 150, dmg: 4, grow: 2, spin: 0.040, spinGrow: 1, speedGrow: 1, bladeLen: 74, bladeW: 10, speed: 5,
      rule: '+2 damage per hit',
      powers: [P('shield', 'Royal Guard'), P('overdrive', 'Charge!'), P('lightning', 'Excalibolt')],
    },
    dagger: {
      id: 'dagger', name: 'Pip', weapon: 'Dagger', color: '#f72585',
      hp: 165, dmg: 5, grow: 1, spin: 0.085, spinGrow: 1.07, speedGrow: 1, bladeLen: 44, bladeW: 8, speed: 6,
      rule: '+1 damage and spins faster',
      powers: [P('overdrive', 'Zoomies'), P('spikes', 'Caltrops'), P('fury', 'Stab Frenzy')],
    },
    axe: {
      id: 'axe', name: 'Brutus', weapon: 'Axe', color: '#ff9f1c',
      hp: 150, dmg: 8, grow: 1, spin: 0.04, spinGrow: 1, speedGrow: 1, bladeLen: 56, bladeW: 22, speed: 5,
      rule: 'heavy hits, +1 damage per hit',
      powers: [P('fury', 'Berserk'), P('shockwave', 'War Cry'), P('giant', 'Titan')],
    },
    spear: {
      id: 'spear', name: 'Rook', weapon: 'Spear', color: '#06d6a0',
      hp: 150, dmg: 4, grow: 2, spin: 0.050, spinGrow: 1, speedGrow: 1, bladeLen: 96, bladeW: 6, speed: 5.2,
      rule: 'long reach, +2 damage per hit',
      powers: [P('magnet', 'Hook'), P('spikes', 'Phalanx'), P('lightning', 'Sky Spear')],
    },
    hammer: {
      id: 'hammer', name: 'Thump', weapon: 'Hammer', color: '#b388ff',
      hp: 175, dmg: 8, grow: 1, spin: 0.025, spinGrow: 1, speedGrow: 1, bladeLen: 52, bladeW: 28, speed: 4,
      rule: 'huge hits, +1 damage per hit',
      powers: [P('shockwave', 'Quake'), P('giant', 'Giant'), P('lightning', 'Thunderclap')],
    },
    rapier: {
      id: 'rapier', name: 'Zap', weapon: 'Rapier', color: '#c6f432',
      hp: 150, dmg: 5, grow: 1, spin: 0.070, spinGrow: 1.04, speedGrow: 1.03, bladeLen: 84, bladeW: 6, speed: 6.2,
      rule: '+1 damage, faster every hit',
      powers: [P('overdrive', 'Flash Step'), P('lightning', 'Zap!'), P('fury', 'Thousand Cuts')],
    },
    scythe: {
      id: 'scythe', name: 'Grim', weapon: 'Scythe', color: '#e2e8f0',
      hp: 150, dmg: 5, grow: 1, heal: 3, spin: 0.045, spinGrow: 1, speedGrow: 1, bladeLen: 78, bladeW: 18, speed: 5,
      rule: 'heals 3 HP every hit',
      powers: [P('heal', 'Reaper\'s Mark'), P('freeze', 'Stop'), P('magnet', 'Harvest')],
    },
    flail: {
      id: 'flail', name: 'Blaze', weapon: 'Flail', color: '#ff4040',
      hp: 150, dmg: 5, grow: 1, spin: 0.032, spinGrow: 1.04, speedGrow: 1.06, bladeLen: 62, bladeW: 24, speed: 4.6,
      rule: 'faster and wilder every hit',
      powers: [P('fury', 'Inferno'), P('spikes', 'Fire Trail'), P('shockwave', 'Eruption')],
    },
  };
  const ORDER = ['sword', 'dagger', 'axe', 'spear', 'hammer', 'rapier', 'scythe', 'flail'];

  // Generador de números con semilla (mulberry32).
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeFighter(def, idx, x, y, angle, heading) {
    const opt = { restitution: 1, friction: 0, frictionStatic: 0, frictionAir: 0 };
    const ball = Bodies.circle(x, y, R, { ...opt, label: 'body' });
    const blade = Bodies.rectangle(x + R + def.bladeLen / 2 - 6, y, def.bladeLen, def.bladeW, { ...opt, label: 'blade' });
    ball.owner = idx; blade.owner = idx;
    const body = Body.create({ parts: [ball, blade], ...opt });
    Body.rotate(body, angle);
    Body.setVelocity(body, { x: Math.cos(heading) * def.speed, y: Math.sin(heading) * def.speed });
    return {
      idx, def, body, ball, blade,
      hp: def.hp, dmg: def.dmg, spin: def.spin, speed: def.speed,
      hits: 0, nextHit: 0, totalDamage: 0, lunge: 0, lungeCd: 0,
      // poderes y estados
      powers: (def.powers || []).filter((p) => p && POWERS[p.fx]).slice(0, 3), pw: 0, energy: 0, taken: 0,
      scale: 1, giant: 0, frozen: 0, stun: 0, knock: 0, shield: 0, shieldT: 0, fury: 0, over: 0, magnet: 0,
      dodge: 0, dodgeCd: 90, invuln: 0, dodges: 0, blocks: 0, frozenVel: null,
    };
  }

  /** Crea un combate. chars = [definiciónA, definiciónB] (por defecto espada vs daga). */
  function create(seed, chars) {
    const defs = chars || [CHARACTERS.sword, CHARACTERS.dagger];
    const rand = rng(seed);
    const engine = Engine.create({ enableSleeping: false });
    engine.gravity.x = 0; engine.gravity.y = 0; engine.gravity.scale = 0;

    const t = 200, wall = { isStatic: true, restitution: 1, friction: 0, frictionStatic: 0, label: 'wall' };
    Composite.add(engine.world, [
      Bodies.rectangle(W / 2, -t / 2, W + 2 * t, t, wall),
      Bodies.rectangle(W / 2, H + t / 2, W + 2 * t, t, wall),
      Bodies.rectangle(-t / 2, H / 2, t, H, wall),
      Bodies.rectangle(W + t / 2, H / 2, t, H, wall),
    ]);

    const fighters = [
      makeFighter(defs[0], 0, W * 0.27, H * 0.5, rand() * Math.PI * 2, (rand() - 0.5) * 1.6),
      makeFighter(defs[1], 1, W * 0.73, H * 0.5, rand() * Math.PI * 2, Math.PI + (rand() - 0.5) * 1.6),
    ];
    Composite.add(engine.world, fighters.map((f) => f.body));

    const state = { seed, step: 0, done: false, winner: null, reason: null, events: [], shake: 0, lastHit: 0, hazards: [], freezeBy: -1 };
    const ev = (o) => { o.step = state.step; state.events.push(o); return o; };

    function finish(winner, reason) {
      state.done = true; state.winner = winner; state.reason = reason;
      ev({ type: 'win', by: winner });
    }
    // daño desde cualquier fuente; devuelve el daño que contó
    function damage(A, D, amount, kind, x, y) {
      const removed = Math.min(amount, D.hp);
      D.hp -= removed; A.totalDamage += removed;
      A.energy += removed * (kind === 'hit' ? 1 : 0.5); D.energy += removed * 0.6; D.taken += removed;
      return removed;
    }
    function checkPowers() {
      for (const f of fighters) {
        if (state.done || f.pw >= f.powers.length) continue;
        const max = Math.max(80, fighters[1 - f.idx].def.hp);
        if (f.energy / max >= THRESH[f.pw]) activate(f, f.powers[f.pw++]);
      }
    }
    function bladeTip(f, k) {                                     // punta del arma dentro de k pasos (predicción)
      const a = f.body.angle + f.body.angularVelocity * (k || 0), L = (R + f.def.bladeLen - 6) * f.scale, p = f.ball.position, v = f.body.velocity;
      return { x: p.x + v.x * (k || 0) + Math.cos(a) * L, y: p.y + v.y * (k || 0) + Math.sin(a) * L, a };
    }
    function setScale(f, k) { Body.scale(f.body, k / f.scale, k / f.scale); f.scale = k; }

    function activate(f, p) {
      const o = fighters[1 - f.idx], def = POWERS[p.fx], op = o.ball.position, fp = f.ball.position;
      const e = ev({ type: 'power', by: f.idx, fx: p.fx, name: p.name || def.name, level: f.pw, x: fp.x, y: fp.y });
      switch (p.fx) {
        case 'freeze': o.frozen = def.dur; o.frozenVel = { x: o.body.velocity.x, y: o.body.velocity.y }; state.freezeBy = f.idx; break;
        case 'giant': if (!f.giant) setScale(f, 1.45); f.giant = def.dur; break;
        case 'lightning': {
          const dealt = damage(f, o, Math.round(8 + f.dmg * 0.6), 'power');
          o.stun = 30; e.x = op.x; e.y = op.y; e.dmg = dealt; e.hp = o.hp;
          if (o.hp <= 0) finish(f.idx, 'ko');
          break;
        }
        case 'fury': f.fury = def.dur; break;
        case 'shield': f.shield = 2; f.shieldT = def.dur; break;
        case 'overdrive': f.over = def.dur; break;
        case 'spikes': {                                          // tres trampas alrededor del rival y delante de su camino
          const v = o.body.velocity, sp = Math.hypot(v.x, v.y) || 1, base = Math.atan2(v.y, v.x);
          e.spikes = [];
          for (let k = 0; k < 3; k++) {
            const a = base + (k - 1) * 0.9 + (rand() - 0.5) * 0.4, d = 85 + rand() * 40;
            const h = { x: Math.max(30, Math.min(W - 30, op.x + Math.cos(a) * d)), y: Math.max(30, Math.min(H - 30, op.y + Math.sin(a) * d)), r: 20, life: def.dur, arm: 18, by: f.idx, id: state.step * 4 + k };
            state.hazards.push(h); e.spikes.push({ x: h.x, y: h.y, id: h.id });
          }
          break;
        }
        case 'magnet': f.magnet = def.dur; break;
        case 'heal': { const hl = Math.min(24, f.def.hp - f.hp); f.hp += hl; e.healed = hl; break; }
        case 'shockwave': {
          const dx = op.x - fp.x, dy = op.y - fp.y, d = Math.hypot(dx, dy) || 1;
          e.radius = 240;
          if (d < 240 + R) {
            const dealt = damage(f, o, 6, 'power'); e.dmg = dealt; e.hp = o.hp;
            o.knock = 18; o.stun = 50; Body.setVelocity(o.body, { x: (dx / d) * o.speed * 2.2, y: (dy / d) * o.speed * 2.2 });
            if (o.hp <= 0) finish(f.idx, 'ko');
          }
          break;
        }
      }
    }

    Events.on(engine, 'collisionStart', (e) => {
      if (state.done) return;
      for (const p of e.pairs) {
        const a = p.bodyA, b = p.bodyB;
        if (a.label === 'blade' && b.label === 'blade' && a.owner !== b.owner) {
          ev({ type: 'clash', x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 });
          continue;
        }
        let atk = null, def = null;
        if (a.label === 'blade' && b.label === 'body' && a.owner !== b.owner) { atk = a.owner; def = b.owner; }
        else if (b.label === 'blade' && a.label === 'body' && a.owner !== b.owner) { atk = b.owner; def = a.owner; }
        if (atk === null) continue;
        const A = fighters[atk], D = fighters[def];
        if (state.step < A.nextHit || A.frozen > 0 || D.invuln > 0) continue;
        A.nextHit = state.step + (A.fury > 0 ? 6 : HIT_COOLDOWN);
        state.lastHit = state.step; fighters[0].lunge = 0; fighters[1].lunge = 0;
        if (D.shield > 0) {                                         // escudo: para el golpe y el atacante rebota
          D.shield--; D.blocks++; A.nextHit = state.step + HIT_COOLDOWN * 2;
          ev({ type: 'block', by: def, to: atk, left: D.shield, x: D.ball.position.x, y: D.ball.position.y });
          if (!D.shield) D.shieldT = 0;
          continue;
        }
        const dealt = Math.round(A.dmg * (A.giant > 0 ? 1.4 : 1));
        damage(A, D, dealt, 'hit');
        A.hits++;
        const healed = A.def.heal ? Math.min(A.def.heal, A.def.hp - A.hp) : 0; A.hp += healed;   // robo de vida (Grim)
        A.dmg += A.def.grow;                                   // regla de crecimiento
        A.spin = Math.min(0.2, A.spin * A.def.spinGrow);
        A.speed = Math.min(A.def.speed * 1.5, A.speed * (A.def.speedGrow || 1));
        state.shake = 8;
        ev({ type: 'hit', by: atk, to: def, dmg: dealt, hp: D.hp, nextDmg: A.dmg, healed, x: D.ball.position.x, y: D.ball.position.y });
        if (D.hp <= 0) { finish(atk, 'ko'); return; }
      }
    });

    // ¿va el arma de A a tocar a D en los próximos pasos? (para esquivar y para embestir con sentido)
    function threat(A, D) {
      const dp = D.ball.position, dv = D.body.velocity, reach = R * D.scale + A.def.bladeW * 0.5 * A.scale + 3;
      for (let k = 3; k <= 9; k += 2) {
        const p = A.ball.position, v = A.body.velocity, a = A.body.angle + A.body.angularVelocity * k;
        const sx = p.x + v.x * k, sy = p.y + v.y * k, L0 = (R - 6) * A.scale, L1 = (R + A.def.bladeLen - 6) * A.scale;
        const ux = Math.cos(a), uy = Math.sin(a), qx = dp.x + dv.x * k - sx, qy = dp.y + dv.y * k - sy;
        const t = Math.max(L0, Math.min(L1, qx * ux + qy * uy)), cx = sx + ux * t, cy = sy + uy * t;
        const d = Math.hypot(dp.x + dv.x * k - cx, dp.y + dv.y * k - cy);
        if (d < reach) return { k, cx, cy };
      }
      return null;
    }
    // pasos que tarda el arma de f en girar un ángulo dado (las armas lentas miran más adelante)
    const ahead = (f, rad, lo, hi) => Math.max(lo, Math.min(hi, Math.round(rad / Math.max(0.01, Math.abs(f.body.angularVelocity) || f.spin))));
    // cuánto apunta el arma de f hacia su rival dentro de k pasos (1 = de lleno, -1 = al contrario)
    function aim(f, k) {
      const o = fighters[1 - f.idx].ball.position, p = f.ball.position, a = f.body.angle + f.body.angularVelocity * k;
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1;
      return (Math.cos(a) * dx + Math.sin(a) * dy) / d;
    }

    function stepOnce() {
      if (state.done) return;
      const stall = state.step - state.lastHit;                // pasos sin ningún golpe
      // embestida: tras un rato sin golpes, se lanza quien tenga el arma a punto de apuntar al rival
      if (stall >= TUNE.stall) {
        const ready = fighters.filter((f) => f.lungeCd <= 0 && !f.lunge && !f.frozen && !f.stun && !f.knock && aim(f, ahead(f, 0.5, 6, 30)) > 0.75);
        const late = stall > TUNE.stall + 150;                  // si nadie se alinea en mucho rato, se lanza igualmente
        const pick = ready.length ? ready[(stall >> 4) % ready.length] : late ? fighters[(stall >> 5) % 2] : null;
        if (pick && (ready.length || pick.lungeCd <= 0)) {
          pick.lunge = TUNE.lungeLen; pick.lungeCd = TUNE.lungeCd;
          ev({ type: 'lunge', by: pick.idx });
        }
      }
      // esquive: si un golpe va a entrar, de vez en cuando el defensor se aparta en el último momento
      for (const D of fighters) {
        if (state.done) break;
        const A = fighters[1 - D.idx];
        if (D.dodgeCd > 0 || D.frozen || D.stun || D.knock || D.dodge || A.frozen || state.step < A.nextHit || D.shield > 0) continue;
        const th = threat(A, D); if (!th) continue;
        const chance = TUNE.dodge + (D.over > 0 ? 0.3 : 0) + (D.def.dodge || 0);
        if (rand() < chance) {
          const p = D.ball.position, dx = p.x - th.cx, dy = p.y - th.cy, d = Math.hypot(dx, dy) || 1;
          let nx = dx / d, ny = dy / d;
          if (p.x + nx * 60 < 30 || p.x + nx * 60 > W - 30) nx = -nx;   // no esquivar contra la pared
          if (p.y + ny * 60 < 30 || p.y + ny * 60 > H - 30) ny = -ny;
          D.dodge = TUNE.dodgeLen; D.invuln = TUNE.invuln; D.dodgeCd = TUNE.dodgeCd; D.dodges++;
          Body.setVelocity(D.body, { x: nx * D.speed * TUNE.dodgeSpeed, y: ny * D.speed * TUNE.dodgeSpeed });
          ev({ type: 'dodge', by: D.idx, from: A.idx, x: p.x, y: p.y, nx, ny });
        } else D.dodgeCd = TUNE.dodgeRetry;                     // si no esquiva, tarda un poco en volver a intentarlo
      }
      for (const f of fighters) Body.setAngularVelocity(f.body, f.frozen ? 0 : f.spin * (f.fury > 0 ? 1.9 : 1) * (f.stun ? 0.4 : 1));
      Engine.update(engine, DT);
      const ramp = 1 + Math.min(TUNE.ramp, Math.max(0, stall - TUNE.stall) / 400);   // cuanto más rato sin golpes, más rápido
      for (const f of fighters) {
        const o = fighters[1 - f.idx];
        if (f.frozen) { Body.setVelocity(f.body, { x: 0, y: 0 }); continue; }
        const v = f.body.velocity, s = Math.hypot(v.x, v.y);
        if (s <= 0.01) { Body.setVelocity(f.body, { x: f.speed * (f.idx ? -1 : 1), y: 0.3 }); continue; }
        if (f.dodge > 0) { f.dodge--; Body.setVelocity(f.body, { x: (v.x / s) * f.speed * TUNE.dodgeSpeed * (0.55 + 0.45 * f.dodge / TUNE.dodgeLen), y: (v.y / s) * f.speed * TUNE.dodgeSpeed * (0.55 + 0.45 * f.dodge / TUNE.dodgeLen) }); continue; }
        if (f.knock > 0) { f.knock--; const ks = f.speed * (1 + 1.2 * f.knock / 18); Body.setVelocity(f.body, { x: (v.x / s) * ks, y: (v.y / s) * ks }); continue; }
        let tx = o.ball.position.x, ty = o.ball.position.y;
        const p = f.ball.position, lunging = f.lunge > 0; if (lunging) f.lunge--;
        // con el rival congelado, ir a por él con todo
        let k;
        if (o.frozen) k = 0.3;
        else if (lunging) k = TUNE.lungeSteer;
        else {
          const mine = aim(f, ahead(f, 0.7, 8, 34)), theirs = aim(o, ahead(o, 0.4, 4, 18));
          k = TUNE.steer * (mine > 0 ? 0.35 + 0.65 * mine : 0.3);   // se acerca más si su arma va a apuntar al rival
          if (mine < -0.2 && theirs > 0.6) k = -TUNE.back;          // si el arma rival le apunta y la suya no, retrocede un poco
        }
        if (f.magnet > 0) { /* el imán tira del rival, no de uno mismo */ }
        if (o.magnet > 0) { const tip = bladeTip(o, 0); tx = tip.x; ty = tip.y; k = Math.max(k, 0.28); }   // el rival te atrae hacia su arma
        const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
        const sp = f.speed * ramp * (lunging ? TUNE.lungeSpeed : 1) * (f.over > 0 ? 1.6 : 1) * (f.stun ? 0.35 : 1) * (f.giant > 0 ? 0.9 : 1);
        let nx = v.x / s + (dx / d) * k, ny = v.y / s + (dy / d) * k;
        const n = Math.hypot(nx, ny) || 1;
        Body.setVelocity(f.body, { x: (nx / n) * sp, y: (ny / n) * sp });
      }
      // trampas de pinchos
      for (const h of state.hazards) {
        h.life--; if (h.arm > 0) { h.arm--; continue; }
        const o = fighters[1 - h.by], A = fighters[h.by], p = o.ball.position;
        if (h.life > 0 && !state.done && o.invuln <= 0 && Math.hypot(p.x - h.x, p.y - h.y) < h.r + R * o.scale) {
          h.life = 0;
          const dealt = damage(A, o, 7, 'power'); o.stun = 20;
          const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy) || 1;
          Body.setVelocity(o.body, { x: (dx / d) * o.speed * 1.8, y: (dy / d) * o.speed * 1.8 }); o.knock = 12;
          ev({ type: 'spike', by: h.by, to: o.idx, id: h.id, dmg: dealt, hp: o.hp, x: h.x, y: h.y });
          if (o.hp <= 0) finish(h.by, 'ko');
        }
      }
      state.hazards = state.hazards.filter((h) => h.life > 0);
      // relojes de los estados
      for (const f of fighters) {
        if (f.lungeCd > 0) f.lungeCd--; if (f.dodgeCd > 0) f.dodgeCd--; if (f.invuln > 0) f.invuln--; if (f.stun > 0) f.stun--;
        if (f.fury > 0) f.fury--; if (f.over > 0) f.over--; if (f.magnet > 0) f.magnet--;
        if (f.shieldT > 0 && --f.shieldT === 0) { f.shield = 0; ev({ type: 'powerEnd', by: f.idx, fx: 'shield' }); }
        if (f.frozen > 0 && --f.frozen === 0) {
          const fv = f.frozenVel || { x: f.speed, y: 0 }, fs = Math.hypot(fv.x, fv.y) || 1;
          Body.setVelocity(f.body, { x: (fv.x / fs) * f.speed, y: (fv.y / fs) * f.speed }); state.freezeBy = -1;
          ev({ type: 'powerEnd', by: 1 - f.idx, fx: 'freeze' });
        }
        if (f.giant > 0 && --f.giant === 0) { setScale(f, 1); ev({ type: 'powerEnd', by: f.idx, fx: 'giant' }); }
      }
      if (!state.done) checkPowers();
      state.step++;
      if (state.shake > 0) state.shake--;
      if (!state.done && state.step >= MAX_STEPS) {
        const [a, b] = fighters;
        finish(a.hp >= b.hp ? 0 : 1, 'time');
      }
    }

    return { seed, defs, fighters, state, engine, step: stepOnce };
  }

  // Simula un combate entero sin dibujar (para tests y para precalcular).
  function runToEnd(seed, chars) {
    const sim = create(seed, chars);
    let hash = 0;
    while (!sim.state.done) {
      sim.step();
      if (sim.state.step % 30 === 0) {
        for (const f of sim.fighters) hash = (Math.imul(hash, 31) + Math.round(f.body.position.x * 100) + Math.round(f.body.position.y * 100)) | 0;
      }
    }
    const { winner, reason, step } = sim.state;
    return { winner, reason, steps: step, hp: sim.fighters.map((f) => f.hp), hits: sim.fighters.map((f) => f.hits), hash };
  }

  root.DuelSim = { W, H, DT, R, TUNE, CHARACTERS, ORDER, POWERS, POWER_IDS, THRESH, create, runToEnd, rng };
})(typeof window !== 'undefined' ? window : globalThis);
