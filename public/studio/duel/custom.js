// Gravle Studio · luchadores creados por el usuario.
// Se guardan en este navegador (localStorage) y se registran en DuelSim.CHARACTERS / ORDER al cargar,
// para que el duelo, la app, los torneos y la grabación los traten igual que a los de serie.
(function (root) {
  'use strict';
  const KEY = 'gravle-fighters-v1';
  const Sim = root.DuelSim;

  // Física de cada arma (tamaño de la hoja de colisión), igual que la de los luchadores de serie.
  const WEAPONS = {
    sword: { name: 'Sword', bladeLen: 74, bladeW: 10 },
    dagger: { name: 'Dagger', bladeLen: 44, bladeW: 8 },
    axe: { name: 'Axe', bladeLen: 56, bladeW: 22 },
    spear: { name: 'Spear', bladeLen: 96, bladeW: 6 },
    hammer: { name: 'Hammer', bladeLen: 52, bladeW: 28 },
    rapier: { name: 'Rapier', bladeLen: 84, bladeW: 6 },
    scythe: { name: 'Scythe', bladeLen: 78, bladeW: 18 },
    flail: { name: 'Flail', bladeLen: 62, bladeW: 24 },
  };
  // Escalera de poderes por defecto (para luchadores creados antes de que existieran los poderes).
  const DEFAULT_LADDER = [{ fx: 'overdrive', name: '' }, { fx: 'shockwave', name: '' }, { fx: 'lightning', name: '' }];
  // Los poderes que se desbloquean en el combate: siempre 3, con un efecto de la lista general y un nombre libre.
  function ladder(list) {
    const P = (Sim && Sim.POWERS) || {};
    return [0, 1, 2].map((i) => {
      const p = (list || DEFAULT_LADDER)[i] || DEFAULT_LADDER[i], fx = P[p.fx] ? p.fx : DEFAULT_LADDER[i].fx;
      const name = String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 18);
      return { fx, name: name || (P[fx] ? P[fx].name : fx) };
    });
  }
  // Regla de crecimiento: lo que mejora con cada golpe acertado.
  const POWERS = {
    dmg2: { label: '+2 damage per hit', grow: 2 },
    heavy: { label: '+1 damage per hit', grow: 1 },
    heal: { label: 'Heals 3 HP every hit', grow: 1, heal: 3 },
    faster: { label: 'Faster every hit', grow: 1, speedGrow: 1.06, spinGrow: 1.04 },
    spin: { label: 'Spins faster every hit', grow: 1, spinGrow: 1.07 },
  };
  // Límites de las estadísticas (el editor no deja salir de aquí).
  const STATS = {
    hp: { label: 'Health', min: 60, max: 300, step: 5, def: 150 },
    dmg: { label: 'Damage', min: 2, max: 12, step: 1, def: 5 },
    speed: { label: 'Speed', min: 3, max: 8, step: 0.1, def: 5 },
    spin: { label: 'Spin', min: 0.015, max: 0.1, step: 0.005, def: 0.045 },
  };
  const clamp = (v, k) => Math.min(STATS[k].max, Math.max(STATS[k].min, Number(v)));

  function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function store(list) { localStorage.setItem(KEY, JSON.stringify(list)); }   // puede lanzar si no hay espacio: quien llama lo avisa

  // Solo física (se puede mandar a un Web Worker).
  function physics(c) {
    const w = WEAPONS[c.weapon] || WEAPONS.sword, p = POWERS[c.power] || POWERS.heavy;
    return {
      id: c.id, name: c.name, weapon: w.name, color: c.color, custom: true,
      hp: clamp(c.hp, 'hp'), dmg: clamp(c.dmg, 'dmg'), speed: clamp(c.speed, 'speed'), spin: clamp(c.spin, 'spin'),
      grow: p.grow, heal: p.heal || 0, spinGrow: p.spinGrow || 1, speedGrow: p.speedGrow || 1,
      bladeLen: w.bladeLen, bladeW: w.bladeW, rule: p.label.charAt(0).toLowerCase() + p.label.slice(1),
      weaponId: c.weapon, look: c.look || 'none', face: c.face || 'classic', faceMode: c.faceMode || 'preset',
      powers: ladder(c.powers),
    };
  }
  const imgCache = {};
  function image(src) { if (!src) return null; if (!imgCache[src]) { const im = new Image(); im.decoding = 'async'; im.onload = () => { try { root.dispatchEvent && root.dispatchEvent(new Event('gravle-img')); } catch (e) {} }; im.src = src; imgCache[src] = im; } return imgCache[src]; }
  function toDef(c) {
    const d = physics(c);
    if (d.faceMode === 'photo') d.photoImg = image(c.photo);
    if (d.faceMode === 'draw') d.drawingImg = image(c.drawing);
    return d;
  }
  // Registra (o vuelve a registrar) todos los luchadores guardados.
  function register() {
    if (!Sim) return [];
    const list = load();
    for (const id of Object.keys(Sim.CHARACTERS)) if (Sim.CHARACTERS[id].custom && !list.some((c) => c.id === id)) delete Sim.CHARACTERS[id];
    for (let i = Sim.ORDER.length - 1; i >= 0; i--) if (!Sim.CHARACTERS[Sim.ORDER[i]]) Sim.ORDER.splice(i, 1);
    list.forEach((c) => { Sim.CHARACTERS[c.id] = toDef(c); if (!Sim.ORDER.includes(c.id)) Sim.ORDER.push(c.id); });
    return list;
  }
  function save(c) {
    const list = load(), i = list.findIndex((x) => x.id === c.id);
    if (i >= 0) list[i] = c; else list.push(c);
    store(list); register();
  }
  function remove(id) { store(load().filter((c) => c.id !== id)); register(); }
  const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  root.GravleCustom = { WEAPONS, POWERS, STATS, ladder, DEFAULT_LADDER, load, save, remove, register, physics, toDef, newId };
  register();
})(typeof window !== 'undefined' ? window : globalThis);
