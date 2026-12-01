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
  const TUNE = { steer: 0.06, stall: 45, lungeEvery: 40, lungeLen: 26, lungeSpeed: 1.9, lungeSteer: 0.6, ramp: 0.5 };    // cuánto se curva cada bola hacia su rival (0 = rebota en línea recta)

  // Personajes. Cada uno tiene una regla de crecimiento: lo que mejora con cada golpe acertado.
  //   grow = daño que suma por golpe · spinGrow = multiplica el giro · speedGrow = multiplica la velocidad.
  const CHARACTERS = {
    sword: {
      id: 'sword', name: 'Sir Slash', weapon: 'Sword', color: '#4cc9f0',
      hp: 150, dmg: 5, grow: 2, spin: 0.040, spinGrow: 1, speedGrow: 1, bladeLen: 74, bladeW: 10, speed: 5,
      rule: '+2 damage per hit',
    },
    dagger: {
      id: 'dagger', name: 'Pip', weapon: 'Dagger', color: '#f72585',
      hp: 150, dmg: 4, grow: 1, spin: 0.085, spinGrow: 1.07, speedGrow: 1, bladeLen: 44, bladeW: 8, speed: 6,
      rule: '+1 damage and spins faster',
    },
    axe: {
      id: 'axe', name: 'Brutus', weapon: 'Axe', color: '#ff9f1c',
      hp: 150, dmg: 7, grow: 1, spin: 0.036, spinGrow: 1, speedGrow: 1, bladeLen: 56, bladeW: 22, speed: 4.7,
      rule: 'heavy hits, +1 damage per hit',
    },
    spear: {
      id: 'spear', name: 'Rook', weapon: 'Spear', color: '#06d6a0',
      hp: 150, dmg: 4, grow: 2, spin: 0.050, spinGrow: 1, speedGrow: 1, bladeLen: 96, bladeW: 6, speed: 5.2,
      rule: 'long reach, +2 damage per hit',
    },
    hammer: {
      id: 'hammer', name: 'Thump', weapon: 'Hammer', color: '#b388ff',
      hp: 150, dmg: 7, grow: 1, spin: 0.022, spinGrow: 1, speedGrow: 1, bladeLen: 52, bladeW: 28, speed: 4,
      rule: 'huge hits, +1 damage per hit',
    },
    rapier: {
      id: 'rapier', name: 'Zap', weapon: 'Rapier', color: '#c6f432',
      hp: 150, dmg: 3, grow: 2, spin: 0.070, spinGrow: 1.04, speedGrow: 1.05, bladeLen: 84, bladeW: 6, speed: 6.4,
      rule: '+1 damage, faster every hit',
    },
    scythe: {
      id: 'scythe', name: 'Grim', weapon: 'Scythe', color: '#e2e8f0',
      hp: 150, dmg: 5, grow: 1, heal: 4, spin: 0.045, spinGrow: 1, speedGrow: 1, bladeLen: 78, bladeW: 18, speed: 5,
      rule: 'heals 4 HP every hit',
    },
    flail: {
      id: 'flail', name: 'Blaze', weapon: 'Flail', color: '#ff4040',
      hp: 150, dmg: 6, grow: 1, spin: 0.032, spinGrow: 1.04, speedGrow: 1.06, bladeLen: 62, bladeW: 24, speed: 4.6,
      rule: 'faster and wilder every hit',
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
      hits: 0, nextHit: 0, totalDamage: 0, lunge: 0,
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

    const state = { seed, step: 0, done: false, winner: null, reason: null, events: [], shake: 0, lastHit: 0 };

    function finish(winner, reason) {
      state.done = true; state.winner = winner; state.reason = reason;
      state.events.push({ step: state.step, type: 'win', by: winner });
    }

    Events.on(engine, 'collisionStart', (e) => {
      if (state.done) return;
      for (const p of e.pairs) {
        const a = p.bodyA, b = p.bodyB;
        if (a.label === 'blade' && b.label === 'blade' && a.owner !== b.owner) {
          state.events.push({ step: state.step, type: 'clash', x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 });
          continue;
        }
        let atk = null, def = null;
        if (a.label === 'blade' && b.label === 'body' && a.owner !== b.owner) { atk = a.owner; def = b.owner; }
        else if (b.label === 'blade' && a.label === 'body' && a.owner !== b.owner) { atk = b.owner; def = a.owner; }
        if (atk === null) continue;
        const A = fighters[atk], D = fighters[def];
        if (state.step < A.nextHit) continue;
        A.nextHit = state.step + HIT_COOLDOWN;
        state.lastHit = state.step; fighters[0].lunge = 0; fighters[1].lunge = 0;
        const dealt = A.dmg, removed = Math.min(dealt, D.hp);   // el daño que cuenta no pasa de la vida que quedaba
        D.hp -= removed;
        A.hits++; A.totalDamage += removed;
        const healed = A.def.heal ? Math.min(A.def.heal, A.def.hp - A.hp) : 0; A.hp += healed;   // robo de vida (Grim)
        A.dmg += A.def.grow;                                   // regla de crecimiento
        A.spin = Math.min(0.2, A.spin * A.def.spinGrow);
        A.speed = Math.min(A.def.speed * 1.5, A.speed * (A.def.speedGrow || 1));
        state.shake = 8;
        state.events.push({ step: state.step, type: 'hit', by: atk, to: def, dmg: dealt, hp: D.hp, nextDmg: A.dmg, healed, x: D.ball.position.x, y: D.ball.position.y });
        if (D.hp <= 0) { finish(atk, 'ko'); return; }
      }
    });

    function stepOnce() {
      if (state.done) return;
      const stall = state.step - state.lastHit;                // pasos sin ningún golpe
      if (stall >= TUNE.stall && (stall - TUNE.stall) % TUNE.lungeEvery === 0) {   // embestida: alguien se lanza a por el rival
        const who = ((stall - TUNE.stall) / TUNE.lungeEvery) % 2;
        fighters[who].lunge = TUNE.lungeLen;
        state.events.push({ step: state.step, type: 'lunge', by: who });
      }
      for (const f of fighters) Body.setAngularVelocity(f.body, f.spin);
      Engine.update(engine, DT);
      const ramp = 1 + Math.min(TUNE.ramp, Math.max(0, stall - TUNE.stall) / 400);   // cuanto más rato sin golpes, más rápido
      for (const f of fighters) {                              // velocidad constante: la acción nunca se apaga
        const v = f.body.velocity, s = Math.hypot(v.x, v.y);
        if (s <= 0.01) continue;
        const o = fighters[1 - f.idx].ball.position, p = f.ball.position;
        const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1;
        const lunging = f.lunge > 0; if (lunging) f.lunge--;
        const k = lunging ? TUNE.lungeSteer : TUNE.steer, sp = f.speed * ramp * (lunging ? TUNE.lungeSpeed : 1);
        let nx = v.x / s + (dx / d) * k, ny = v.y / s + (dy / d) * k;
        const n = Math.hypot(nx, ny) || 1;
        Body.setVelocity(f.body, { x: (nx / n) * sp, y: (ny / n) * sp });
      }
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

  root.DuelSim = { W, H, DT, R, TUNE, CHARACTERS, ORDER, create, runToEnd, rng };
})(typeof window !== 'undefined' ? window : globalThis);
