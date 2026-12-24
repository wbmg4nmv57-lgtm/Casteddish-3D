/* CASTEDDISH - 5º livello: STAZIONE ORBITALE (curFloor === 5). File autonomo: regole, nemici, suoni e grafica 3D.
   Ombre quantiche: si muovono solo fuori dal fascio della torcia. Droni: corazzati, vulnerabili quando si surriscaldano.
   Griglie elettriche a tempo, batteria della torcia da ricaricare alle colonnine. */
(() => {
const F = 5, L = { bat: 100, bolts: [], grids: [], stations: [], mesh: new Map(), t: 0, flow: null, ft: 0 };
CFG.push({ rooms: 14, min: 7, max: 10, cw: 2 }); FM[F] = 1; ENEMY_OF[F] = 'demon'; DECOR[F] = [];
PAL.push({ fire: [], glow: '90,200,255', fog: [4, 8, 16], amb: 0.6, kind: 'bulb' }); CHSND.push(['l5hum', 'l5hum']); LOUD.l5hum = 0.3;
const bt0 = buildTextures; buildTextures = (f) => bt0(f === F ? 4 : f);

/* ---------- suoni ---------- */
const SR = 44100, TAU = Math.PI * 2, rnd = Math.random;
const mk = (s, fn) => { const x = new Float32Array(Math.round(s * SR)); let lp = 0, ph = 0; const n = (k) => (lp += k * (rnd() * 2 - 1 - lp)); const osc = (f) => Math.sin(ph += TAU * f / SR); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(fn(i / SR, n, osc)); return x; };
const env = (t, s, a) => Math.min(1, t / a) * Math.max(0, 1 - t / s);
const snd = (name, list) => { raw[name] = list; };
const three = (fn) => [0, 1, 2].map(fn);
snd('l5shade_idle', three((v) => mk(2.2, (t, n) => Math.pow(t / 2.2, 2.5) * (1 - Math.max(0, t - 2) * 5) * (n(0.12 + 0.05 * v) * 2.2 * (0.6 + 0.4 * Math.sin(TAU * (9 + v * 4) * t)) + 0.3 * Math.sin(TAU * (55 + v * 7) * t) + 0.3 * Math.sin(TAU * (58.5 + v * 7) * t)))));
snd('l5shade_hurt', three((v) => mk(0.6, (t, n, o) => env(t, 0.6, 0.005) * (o(1500 - 1700 * t + 600 * Math.sin(TAU * (137 + 31 * v) * t)) * 0.7 + n(0.8) * 0.3))));
snd('l5shade_death', [mk(2.6, (t, n, o) => env(t, 2.6, 0.02) * (o(900 * Math.exp(-t) + 300 * Math.sin(TAU * 73 * t) * Math.exp(-t)) * 0.6 + n(0.05 + 0.3 * t / 2.6) * 1.5))]);
snd('l5_zap', [mk(0.8, (t, n) => env(t, 0.8, 0.005) * (n(0.7) * (Math.abs(Math.sin(TAU * 50 * t)) > 0.8 ? 1.6 : 0.2) + 0.3 * Math.sign(Math.sin(TAU * 100 * t))))]);
snd('l5_charge', [mk(1, (t, n, o) => env(t, 1, 0.1) * 0.4 * o(200 + 900 * t * t))]);
snd('loop_l5hum', [mk(2, (t, n) => 0.3 * Math.sin(TAU * 50 * t) + 0.18 * Math.sin(TAU * 100 * t) + 0.07 * Math.sin(TAU * 350 * t) * (1 + Math.sin(TAU * 0.5 * t)) + n(0.02) * 1.2)]);


TYPES.l5shade = Object.assign({}, TYPES.demon, { hp: 140 });
for (const o of [VARS, typeof KIT !== 'undefined' ? KIT : {}, typeof STRIDE !== 'undefined' ? STRIDE : {}]) o.l5shade = o.demon;
function tex(base, draw, rep) {   // colore + mappa di rilievo ricavata dall'altezza
  const n = 256, make = () => { const c = document.createElement('canvas'); c.width = c.height = n; return c; }, c = make(), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, n, n); draw(g, n); for (let i = 0; i < 2500; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.07)'; g.fillRect(rnd() * n, rnd() * n, 2, 1); }
  const h = g.getImageData(0, 0, n, n).data, nc = make(), q = nc.getContext('2d'), im = q.createImageData(n, n), H = (x, y) => h[(((y + n) % n) * n + ((x + n) % n)) * 4] / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (H(x - 1, y) - H(x + 1, y)) * 3, dy = (H(x, y + 1) - H(x, y - 1)) * 3, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4; im.data.set([128 + 127 * dx / l, 128 + 127 * dy / l, 128 + 127 / l, 255], i); }
  q.putImageData(im, 0, 0);
  const t = (cv) => { const x = new THREE.CanvasTexture(cv); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; if (rep) x.repeat.set(rep, rep); return x; };
  const map = t(c); map.encoding = THREE.sRGBEncoding; return { map, normalMap: t(nc) };
}
const panel = (lines) => (g, n) => { g.lineWidth = 6; for (const [x, y, w, h] of lines) { g.strokeStyle = '#111'; g.strokeRect(x, y, w, h); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, w - 10, h - 10); g.lineWidth = 6; g.fillStyle = '#ccc'; for (const [a, b] of [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]]) { g.beginPath(); g.arc(x + a, y + b, 3, 0, TAU); g.fill(); } } };
const std = (o) => new THREE.MeshStandardMaterial(o), glow = (c, k) => std({ color: 0x000000, emissive: c, emissiveIntensity: k || 2 });
const part = (parent, geo, mat, x, y, z, sh) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = sh !== false; m.receiveShadow = true; parent.add(m); return m; };
/* ---------- suoni della creatura ---------- */
const cell = (x, y) => (y | 0) * N + (x | 0), free = (x, y) => !blk[cell(x, y)] && !map[cell(x, y)];
/* */
snd('l5_screech', [mk(1.3, (t, n, o) => env(t, 1.3, 0.008) * (1.3 * o(900 + 700 * Math.sin(TAU * 61 * t) + 900 * Math.sin(Math.PI * t / 1.3)) * (0.6 + 0.4 * Math.sign(Math.sin(TAU * 37 * t))) + n(0.6) * 1.2))]);
snd('l5_sting', [mk(1.1, (t, n) => env(t, 1.1, 0.002) * (n(0.9) * 2 * Math.exp(-t * 8) + [47, 311, 466, 659, 988].reduce((a, f) => a + Math.sin(TAU * f * t * (1 + 0.02 * t)), 0) * 0.4))]);
snd('l5_skitter', [0, 1].map(() => mk(0.9, (t, n) => env(t, 0.9, 0.05) * n(0.5) * ((t * 14) % 1 < 0.12 ? 3 : 0.04))));

/* ---------- buio totale: solo il fascio, con sfumatura di un metro oltre il cono ---------- */
const beam = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb *= 1.0 - smoothstep(0.0, 1.0, length(vViewPosition.xy) - vViewPosition.z * 0.32);'); };
const conv = new Map();
function dark(root) {
  root.traverse((c) => {
    if (c.isSprite) { c.visible = false; return; } if (!c.material || Array.isArray(c.material)) return;
    let m = conv.get(c.material);
    if (!m) { const o = c.material; m = o.isMeshStandardMaterial ? o.clone() : std({ color: o.color || 0x888888, map: o.map || null, transparent: o.transparent, opacity: o.opacity }); m.emissive.setHex(0); m.onBeforeCompile = beam; conv.set(o, m); conv.set(m, m); }
    c.material = m; c.castShadow = c.receiveShadow = true;
  });
}

/* ---------- nemici: preparazione ---------- */
function setup() {
  enemies.length = 0; hordes.length = 0; L.bat = 100; L.grids = []; L.stations = []; L.scene = null; L.mesh.clear(); conv.clear(); L.flow = new Int16Array(N * N); L.ft = 0; L.shake = 0; L.red = 0;
  L.c = { st: 'hide', t: 9, x: 1.5, y: 1.5, hp: 320, keys: 0, pend: 0, cd: 2, a: 0, yaw: 0, ph: 0, step: 0 };
  const d = new Int16Array(N * N); bfs(blk, cell(player.x, player.y), d);
  const cells = []; for (let i = 0; i < N * N; i++) if (d[i] > 12 && d[i] < 9999) cells.push(i);
  const pick = (list, min) => { let c, k = 0; do c = cells[(srand() * cells.length) | 0]; while (k++ < 60 && list.some((o) => Math.hypot(o.x - (c % N) - 0.5, o.y - ((c / N) | 0) - 0.5) < min)); return { x: (c % N) + 0.5, y: ((c / N) | 0) + 0.5 }; };
  for (let i = 0; i < Math.round(24 * DIFF.count); i++) {
    const hp = TYPES.l5shade.hp * DIFF.hp;
    const e = Object.assign(pick(enemies, 4), { type: 'l5shade', hp, mhp: hp, alive: true, state: 'walk', frame: 0, animTimer: 0, deathTimer: 0, r: 0.42, z0: 0, z1: 1.1, hs: 1, v: 0, vC: 0, vT: 2, cd: 1, atk: 0, ph: srand() * 6, pose: 0, cast: 0, bh: 'normal', bs: 'idle' });
    e.custom = (dt) => ai(e, dt); enemies.push(e);
  }
  for (let i = 0; i < 4; i++) L.stations.push(Object.assign(pick(L.stations, 14), { cd: 0 }));
  for (let i = 0; i < 10; i++) L.grids.push(Object.assign(pick(L.grids, 6), { ph: srand() * 6, st: 0 }));
  say('BUIO TOTALE. LE MACCHINE SI FERMANO SOLO SE LE ILLUMINI');
}
const lit = (e) => { const dx = e.x - player.x, dy = e.y - player.y, f = dx * player.dirX + dy * player.dirY, r = Math.abs(dy * player.dirX - dx * player.dirY); return L.bat > 0 && f > 0 && f < 11 && r < f * 0.32 + 0.5 && los(player.x, player.y, e.x, e.y); };
function move(e, tx, ty, s) { const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1; s = Math.min(s, d); const nx = e.x + dx / d * s, ny = e.y + dy / d * s; if (free(nx, e.y)) e.x = nx; if (free(e.x, ny)) e.y = ny; }
function chase(e, s) {
  if (los(e.x, e.y, player.x, player.y)) return move(e, player.x, player.y, s);
  let best = L.flow[cell(e.x, e.y)], to = null;
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = L.flow[cell(e.x + a, e.y + b)]; if (v < best) { best = v; to = [(e.x | 0) + a + 0.5, (e.y | 0) + b + 0.5]; } }
  if (to) move(e, to[0], to[1], s);
}
function ai(e, dt) {
  const d = Math.hypot(e.x - player.x, e.y - player.y), was = e.frozen;
  if (d < 9 && los(e.x, e.y, player.x, player.y)) e.awake = true;
  e.frozen = lit(e); if (e.frozen && !was) e.pose = (rnd() * 4) | 0;
  if (!e.awake && d > 9) return;
  e.cd -= dt; if (e.atk > 0 && !e.frozen) e.atk -= dt;
  e.state = e.frozen ? 'idle' : 'walk'; if (e.frozen) return;
  if ((e.vT -= dt) <= 0 && d < 7) { e.vT = 3 + rnd() * 3; enemyVoice(e, 'idle'); }
  if (d > 0.75) chase(e, (L.bat > 0 ? 2.3 : 3.2) * dt); else if (e.cd <= 0) { e.cd = 1.1; e.atk = 0.6; hurt(16, e.x, e.y); }
}

/* ---------- il Braccatore: appare, spaventa, poi caccia ---------- */
function glimpse(c) {   // attraversa di corsa il fascio, in lontananza
  for (let k = 0; k < 20; k++) {
    const d = 3.5 + rnd() * 5, x = player.x + player.dirX * d, y = player.y + player.dirY * d;
    if (!free(x, y) || !los(player.x, player.y, x, y)) continue;
    const reach = (s) => { let l = 0; while (l < 4 && free(x - player.dirY * s * (l + 0.5), y + player.dirX * s * (l + 0.5))) l += 0.5; return l; };
    const a = reach(1), b = reach(-1); if (a + b < 1) continue;
    Object.assign(c, { st: 'run', x: x - player.dirY * a, y: y + player.dirX * a, tx: x + player.dirY * b, ty: y - player.dirX * b, t: 0 });
    sfxAt('l5_skitter', x, y, 16, 0.9); return true;
  }
  return false;
}
function scare(c) { Object.assign(c, { st: 'scare', t: 0, hit: false, move: 'scare' }); sfx('l5_sting', 1); sfx('l5_screech', 1); L.shake = 0.7; L.red = 0.5; }
function stalker(dt) {
  const c = L.c, px = player.x, py = player.y; c.cd -= dt; c.flinch = Math.max(0, (c.flinch || 0) - dt);
  if (keys > c.keys) { c.keys = keys; if (keys >= 3) { c.st = 'hide'; c.t = 1.5; say('È A CACCIA. CORRI!'); } else c.pend = 1.8; }
  if (c.pend > 0 && (c.pend -= dt) <= 0) scare(c);
  const d = Math.hypot(c.x - px, c.y - py), ox = c.x, oy = c.y;
  if (c.st !== 'hide') for (let i = projectiles.length - 1; i >= 0; i--) { const p = projectiles[i]; if (Math.hypot(p.x - c.x, p.y - c.y) < 0.55) { c.hp -= p.dmg; c.flinch = 0.2; projectiles.splice(i, 1); if (c.hp <= 0) { sfxAt('l5_screech', c.x, c.y, 18, 1); c.hp = 320; c.st = 'flee'; c.t = 0; c.back = 8; } } }
  if (c.st === 'hide') {
    if ((c.t -= dt) > 0) return;
    if (c.keys >= 3) {   // riappare alle spalle
      for (let k = 0; k < 30; k++) { const a = rnd() * TAU, r = 4 + rnd() * 4, x = px + Math.cos(a) * r, y = py + Math.sin(a) * r; if (free(x, y) && (x - px) * player.dirX + (y - py) * player.dirY < 0) { Object.assign(c, { st: 'hunt', x, y, cd: 0.8 }); sfxAt('l5_screech', x, y, 20, 0.9); break; } }
    } else if (!glimpse(c)) c.t = 0.7;
    return;
  }
  if (c.st === 'run') { move(c, c.tx, c.ty, 6.5 * dt); if ((c.t += dt) > 1.6 || Math.hypot(c.tx - c.x, c.ty - c.y) < 0.2) { c.st = 'hide'; c.t = 8 + rnd() * 8; } }
  else if (c.st === 'scare') {
    let r = 1.05; while (r > 0.4 && !free(px + player.dirX * r, py + player.dirY * r)) r -= 0.1;
    r -= 0.35 * Math.max(0, Math.sin(Math.PI * clamp01((c.t - 0.4) / 0.5))); c.x = px + player.dirX * r; c.y = py + player.dirY * r; c.t += dt;
    if (!c.hit && c.t > 0.6) { c.hit = true; hurt(15, c.x, c.y); L.shake = 0.5; }
    if (c.t > 1.5) { c.st = 'flee'; c.t = 0; c.back = 10; }
    c.yaw = Math.atan2(px - c.x, py - c.y); return;
  } else if (c.st === 'flee') { move(c, c.x * 2 - px, c.y * 2 - py, 7 * dt); if ((c.t += dt) > 1.1) { c.st = 'hide'; c.t = c.back || 6; } }
  else {   // caccia continua: artigliate, balzo, urlo
    if (c.move) {
      c.t += dt; const dur = c.move === 'pounce' ? 0.9 : 0.7;
      if (c.move === 'pounce' && c.t > 0.25 && c.t < 0.7 && d > 0.8) move(c, px, py, 6 * dt);
      if (!c.hit && c.t > dur * 0.6) { c.hit = true; if (d < 1.4) { hurt(c.move === 'pounce' ? 24 : 14, c.x, c.y); L.shake = 0.35; L.red = 0.3; } }
      if (c.t > dur) { c.move = null; c.cd = 0.5 + rnd() * 0.5; }
    } else {
      chase(c, 3 * dt); const see = los(c.x, c.y, px, py);
      if (c.cd <= 0 && see && d < 3.2) { c.move = d > 1.5 ? 'pounce' : rnd() < 0.5 ? 'slashL' : 'slashR'; c.t = 0; c.hit = false; sfxAt('l5_screech', c.x, c.y, 16, 0.7); }
      if ((c.step -= dt) <= 0) { c.step = 0.8; sfxAt('l5_skitter', c.x, c.y, 14, 0.7); }
    }
  }
  const mv = Math.hypot(c.x - ox, c.y - oy); c.ph += mv * 7;
  if (c.st === 'hunt' && c.move) c.yaw = Math.atan2(px - c.x, py - c.y); else if (mv > 0.002) c.yaw = Math.atan2(c.x - ox, c.y - oy);
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function tick(dt) {
  L.t += dt; L.bat = Math.max(0, L.bat - dt * 0.6); L.shake = Math.max(0, L.shake - dt); L.red = Math.max(0, L.red - dt);
  if ((L.ft -= dt) <= 0) { L.ft = 0.4; L.flow.fill(9999); bfs(blk, cell(player.x, player.y), L.flow); }
  stalker(dt);
  for (const s of L.stations) { s.cd -= dt; if (s.cd <= 0 && L.bat < 90 && Math.hypot(s.x - player.x, s.y - player.y) < 0.9) { L.bat = 100; s.cd = 20; sfx('l5_charge', 0.8); say('TORCIA RICARICATA'); } }
  for (const g of L.grids) {
    const c = (L.t + g.ph) % 6, st = c < 3.4 ? 0 : c < 4.6 ? 1 : 2;
    if (st === 2 && g.st !== 2) sfxAt('l5_zap', g.x, g.y, 12, 0.7);
    g.st = st; if (st !== 2) continue;
    const on = (o) => Math.abs(o.x - g.x) < 0.75 && Math.abs(o.y - g.y) < 0.75;
    if (on(player)) hurt(22 * dt); for (const e of enemies) if (e.alive && on(e)) damageEnemy(e, 45 * dt, true);
  }
}

/* ---------- modelli ---------- */
let M = null;
const G = {}, geo = (k, f) => G[k] || (G[k] = f());
const cyl = (a, b, h) => geo('c' + [a, b, h], () => new THREE.CylinderGeometry(a, b, h, 14)), ball = (r) => geo('s' + r, () => new THREE.SphereGeometry(r, 24, 18)), box = (x, y, z) => geo('b' + [x, y, z], () => new THREE.BoxGeometry(x, y, z)), cone = (r, h) => geo('k' + [r, h], () => new THREE.ConeGeometry(r, h, 10));
const joint = (p, x, y, z) => { const j = new THREE.Group(); j.position.set(x || 0, y || 0, z || 0); p.add(j); return j; };
const seg = (p, len, r, m) => { part(p, ball(r * 1.4), M.chrome, 0, 0, 0); part(p, cyl(r, r * 0.6, len), m, 0, -len / 2, 0); part(p, cyl(r * 0.25, r * 0.25, len * 0.8), M.chrome, r * 1.15, -len / 2, -r * 0.7); return joint(p, 0, -len, 0); };
const cable = (p, pts, r) => part(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), 16, r, 6), M.cable, 0, 0, 0);
const blotch = (cols, k) => (g, n) => { for (let i = 0; i < k; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); g.ellipse(rnd() * n, rnd() * n, 2 + rnd() * 22, 2 + rnd() * 10, rnd() * 3, 0, TAU); g.fill(); } };
const veins = (col, k) => (g, n) => { g.strokeStyle = col; for (let i = 0; i < k; i++) { let x = rnd() * n, y = rnd() * n; g.lineWidth = 0.6 + rnd() * 2; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 8; j++) g.lineTo(x += rnd() * 30 - 15, y += rnd() * 30 - 15); g.stroke(); } };
const mat = (base, draw, rough, metal) => std(Object.assign({ roughness: rough, metalness: metal }, tex(base, draw)));
function materials() {
  M = { rust: mat('#4a4240', blotch(['rgba(120,60,25,.55)', 'rgba(20,10,8,.6)', 'rgba(90,5,5,.45)'], 140), 0.55, 0.6), mask: mat('#d8d0c4', (g, n) => { blotch(['rgba(90,60,40,.18)', 'rgba(110,8,8,.35)'], 30)(g, n); veins('#2a1c18', 28)(g, n); }, 0.28, 0.05),
    flesh: mat('#b7aa9c', (g, n) => { blotch(['rgba(140,70,80,.35)', 'rgba(70,80,60,.25)'], 90)(g, n); veins('rgba(70,20,50,.75)', 70)(g, n); }, 0.3, 0.1), chrome: std({ color: 0xaab0b8, metalness: 0.8, roughness: 0.25 }), black: std({ color: 0x050405, roughness: 0.9 }), cable: std({ color: 0x1a0f0f, roughness: 0.4 }), eye: std({ color: 0xc07010, metalness: 0.3, roughness: 0.05 }), tooth: std({ color: 0xcdbf96, roughness: 0.3 }), red: std({ color: 0x5a0808, roughness: 0.2 }),
    hazard: mat('#c9a11c', (g, n) => { g.fillStyle = '#14120e'; for (let x = -n; x < n * 2; x += 56) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 28, 0); g.lineTo(x + 28 - n, n); g.lineTo(x - n, n); g.fill(); } blotch(['rgba(0,0,0,.35)'], 60)(g, n); }, 0.6, 0.3) };
}
function robot() {   // androide scorticato: maschera di porcellana crepata, costole, pistoni, cavi, dita a lama
  const g = new THREE.Group(), u = g.userData; g.scale.setScalar(0.9); u.hips = joint(g, 0, 0.5);
  part(u.hips, box(0.18, 0.07, 0.11), M.rust, 0, 0, 0);
  u.torso = joint(u.hips); for (let i = 0; i < 5; i++) { part(u.torso, cyl(0.035, 0.035, 0.035), i % 2 ? M.chrome : M.rust, 0, 0.04 + i * 0.045, -0.04); }
  const chest = joint(u.torso, 0, 0.27); part(chest, ball(0.07), M.black, 0, 0, -0.01); part(chest, ball(0.03), M.red, 0.01, -0.01, 0.05);
  for (let i = 0; i < 4; i++) { const rib = part(chest, geo('rib' + i, () => new THREE.TorusGeometry(0.115 - i * 0.012, 0.011, 8, 28, Math.PI * 1.7)), M.rust, 0, 0.075 - i * 0.047, 0); rib.rotation.set(Math.PI / 2, 0, Math.PI * 0.65); }
  part(chest, cyl(0.02, 0.02, 0.36), M.rust, 0, 0.1, -0.03).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) cable(u.torso, [[s * 0.05, 0.36, -0.06], [s * 0.17, 0.2, -0.1], [s * 0.04, 0.02, -0.06]], 0.012);
  u.head = joint(chest, 0, 0.16, 0.01); part(u.head, cyl(0.022, 0.03, 0.09), M.chrome, 0, -0.03, 0);
  part(u.head, ball(0.085), M.rust, 0, 0.06, -0.015).scale.set(1, 1.15, 1);
  part(u.head, ball(0.078), M.mask, 0, 0.062, 0.025).scale.set(0.98, 1.2, 0.72);
  for (const s of [-1, 1]) part(u.head, ball(0.024), M.black, s * 0.032, 0.08, 0.072).scale.set(1, 1.3, 0.55);
  part(u.head, ball(0.008), M.eye, -0.032, 0.08, 0.09); cable(u.head, [[0.032, 0.08, 0.08], [0.06, 0.04, 0.1], [0.05, -0.01, 0.09]], 0.004); part(u.head, ball(0.017), M.tooth, 0.05, -0.02, 0.09);
  u.jaw = joint(u.head, 0, 0.02, 0.02); part(u.jaw, box(0.085, 0.022, 0.06), M.rust, 0, -0.025, 0.035);
  for (let i = -3; i <= 3; i++) { part(u.jaw, cone(0.005, 0.028), M.tooth, i * 0.012, -0.004, 0.062); part(u.head, cone(0.005, 0.025), M.tooth, i * 0.012, 0.02, 0.078).rotation.x = Math.PI; }
  u.arm = []; u.fore = []; u.leg = []; u.shin = [];
  for (const s of [-1, 1]) {
    const a = joint(chest, s * 0.18, 0.1); const f = seg(a, 0.25, 0.022, M.rust); const h = seg(f, 0.25, 0.018, M.mask);
    for (let k = -1.5; k <= 1.5; k++) { const fg = joint(h, k * 0.014); fg.rotation.z = k * 0.16; fg.rotation.x = -0.25; part(fg, cyl(0.006, 0.005, 0.08), M.chrome, 0, -0.04, 0); part(fg, cone(0.006, 0.09), M.chrome, 0, -0.115, 0.012).rotation.x = Math.PI - 0.3; }
    u.arm.push(a); u.fore.push(f);
    const t = joint(u.hips, s * 0.07); const k = seg(t, 0.24, 0.028, M.rust); const ft = seg(k, 0.24, 0.022, M.chrome); part(ft, box(0.055, 0.025, 0.13), M.rust, 0, 0, 0.035); u.leg.push(t); u.shin.push(k);
  }
  dark(g); L.scene.add(g); return g;
}
function creature() {   // il Braccatore: quattro zampe a trampolo, torso scarno, fauci nel petto, grappolo di occhi
  const g = new THREE.Group(), u = g.userData; u.body = joint(g, 0, 0.5);
  part(u.body, ball(0.14), M.flesh, 0, 0, -0.08).scale.set(1, 0.8, 1.5);
  u.torso = joint(u.body, 0, 0.04, 0.08); part(u.torso, cyl(0.12, 0.06, 0.34), M.flesh, 0, 0.17, 0); part(u.torso, box(0.07, 0.24, 0.02), M.red, 0, 0.18, 0.09);
  u.maw = [-1, 1].map((s) => { const j = joint(u.torso, s * 0.085, 0.18, 0.085); part(j, box(0.085, 0.27, 0.035), M.flesh, -s * 0.042, 0, 0.012); for (let i = 0; i < 9; i++) part(j, cone(0.008, 0.055), M.tooth, -s * 0.085, -0.12 + i * 0.03, 0.01).rotation.z = s * Math.PI / 2; return j; });
  for (let i = 0; i < 14; i++) { const q = part(u.torso, cone(0.012, 0.11 + (i % 3) * 0.05), M.tooth, (i % 2 ? 1 : -1) * 0.05, 0.05 + i * 0.024, -0.11); q.rotation.set(-1.2, 0, (i % 2 ? -1 : 1) * 0.5); }
  u.head = joint(u.torso, 0, 0.37, 0.04); part(u.head, ball(0.085), M.flesh, 0, 0.04, 0).scale.set(1.15, 0.9, 1);
  [[-0.05, 0.06, 0.02], [0.02, 0.09, 0.016], [0.05, 0.05, 0.024], [-0.015, 0.045, 0.012], [0.07, 0.085, 0.01], [-0.07, 0.025, 0.011], [0.005, 0.02, 0.009]].forEach(([x, y, r]) => part(u.head, ball(r), M.eye, x, y, 0.082 - Math.abs(x) * 0.3));
  u.jaw = [-1, 1].map((s) => { const j = joint(u.head, s * 0.05, -0.01, 0.05); part(j, cone(0.02, 0.16), M.tooth, -s * 0.015, -0.06, 0.03).rotation.set(Math.PI - 0.5, 0, s * -0.35); return j; });
  u.arm = []; u.fore = [];
  for (const s of [-1, 1]) { const a = joint(u.torso, s * 0.14, 0.28); const f = seg(a, 0.3, 0.025, M.flesh); const h = seg(f, 0.3, 0.02, M.flesh); for (let k = -1; k <= 1; k++) { const b = joint(h, k * 0.02); b.rotation.set(-0.5, 0, k * 0.3); part(b, cone(0.014, 0.24), M.tooth, 0, -0.12, 0).rotation.x = Math.PI; } u.arm.push(a); u.fore.push(f); }
  u.leg = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => { const hip = joint(u.body, sx * 0.09, 0, sz * 0.12), yaw = Math.atan2(-sz * 0.8, sx); hip.rotation.y = yaw; const th = joint(hip); th.rotation.z = 2.1; const kn = seg(th, 0.34, 0.028, M.flesh); kn.rotation.z = -2; const ft = seg(kn, 0.68, 0.022, M.flesh); part(ft, cone(0.022, 0.12), M.tooth, 0, -0.01, 0).rotation.x = Math.PI; return { hip, th, kn, yaw }; });
  g.scale.setScalar(1.12); dark(g); L.scene.add(g); return g;
}
function chest(q) {   // contenitore stagno della stazione
  const g = new THREE.Group(), big = q.type === 'chest', w = big ? 0.56 : 0.42, h = big ? 0.24 : 0.3, d = 0.34, inner = joint(g);
  part(inner, box(w, h, d), M.rust, 0, h / 2 + 0.02, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) part(inner, box(0.05, h + 0.05, 0.05), M.chrome, x * w / 2, h / 2 + 0.02, z * d / 2);
  part(inner, box(w * 0.78, h * 0.34, 0.012), M.hazard, 0, h * 0.45, d / 2 + 0.006);
  const lid = joint(inner, 0, h + 0.03, -d / 2); part(lid, box(w + 0.02, 0.07, d + 0.02), M.rust, 0, 0.035, d / 2); for (const x of [-0.3, 0, 0.3]) part(lid, box(0.04, 0.025, d), M.chrome, x * w, 0.078, d / 2);
  part(lid, box(0.1, 0.06, 0.02), M.chrome, 0, 0.02, d + 0.016); part(lid, ball(0.012), M.red, 0, 0.02, d + 0.03);
  if (big) g.userData.lid = lid; inner.rotation.y = ((q.cell * 7) % 4) * Math.PI / 2; return g;
}
const ease = (o, k, x, y, z) => { const r = o.rotation; r.x += ((x || 0) - r.x) * k; r.y += ((y || 0) - r.y) * k; r.z += ((z || 0) - r.z) * k; };
const POSES = [[0.1, 0.6, -2.5, 0.2, -0.4, 1.1, -1.6], [0.45, -0.5, -1.5, -0.1, -1.5, 0.1, -0.2], [-0.25, 0.2, 0.5, 1.3, 0.5, -1.3, -2.1], [0.7, -0.7, -0.3, 0.9, -2.8, -0.2, -0.9]];   // torso, testa, braccio sx x/z, braccio dx x/z, gomiti
function animRobot(m, e, dt) {
  const u = m.userData, moved = Math.hypot(e.x - (u.x ?? e.x), e.y - (u.y ?? e.y)); u.x = e.x; u.y = e.y; e.ph += moved * 9;
  if (!e.alive) { const k = 1 - Math.exp(-dt * 7); u.hips.position.y += (0.07 - u.hips.position.y) * k * 0.6; ease(u.torso, k, 1.5, 0.4, 0.3); ease(u.head, k, 0.6, 0.8, 0.7); ease(u.jaw, k, 0.9); for (let i = 0; i < 2; i++) { ease(u.leg[i], k, -1.4, 0, i ? 0.7 : -0.7); ease(u.shin[i], k, 2.2); ease(u.arm[i], k, -0.4, 0, i ? 1.4 : -1.4); } return; }
  m.position.set(e.x, 0, e.y);
  if (e.frozen) { const p = POSES[e.pose], k = 1 - Math.exp(-dt * 30); ease(u.torso, k, p[0]); ease(u.head, k, 0.15, 0, p[1]); ease(u.arm[0], k, p[2], 0, p[3]); ease(u.arm[1], k, p[4], 0, p[5]); ease(u.fore[0], k, p[6]); ease(u.fore[1], k, p[6] * 0.5); ease(u.jaw, k, 0.5); return; }
  m.rotation.y = Math.atan2(player.x - e.x, player.y - e.y);
  const k = 1 - Math.exp(-dt * 14), s = Math.sin(e.ph), a = e.atk > 0 ? 1 - e.atk / 0.6 : -1;
  u.hips.position.y = 0.5 + Math.abs(Math.cos(e.ph)) * 0.025;
  ease(u.torso, k, 0.32 + 0.06 * s, s * 0.18, s * 0.06); ease(u.head, k, -0.2 + (rnd() < 0.03 ? rnd() - 0.5 : 0), -s * 0.2, rnd() < 0.04 ? rnd() * 1.4 - 0.7 : u.head.rotation.z * 0.9); ease(u.jaw, k, a >= 0 ? 1 : 0.15 + 0.15 * s);
  for (let i = 0; i < 2; i++) { const q = i ? -s : s, c = (i ? -1 : 1) * Math.cos(e.ph); ease(u.leg[i], k, q * 0.75 - 0.15); ease(u.shin[i], k, Math.max(0, -c) * 1.3 + 0.15); ease(u.arm[i], k, a >= 0 ? (a < 0.4 ? -2.8 : -0.5) : -1.15 - q * 0.45, 0, (i ? 1 : -1) * (a >= 0 && a < 0.4 ? 0.9 : 0.15)); ease(u.fore[i], k, a >= 0 ? -0.3 : -0.55 + q * 0.3); }
}
function animCreature(m, c, dt) {
  const u = m.userData, k = 1 - Math.exp(-dt * 18), mv = c.move, p = clamp01(c.t / (mv === 'pounce' ? 0.9 : 0.7)), scr = c.st === 'scare', run = c.st === 'run' || c.st === 'flee';
  m.visible = c.st !== 'hide'; m.position.set(c.x, mv === 'pounce' ? Math.sin(Math.PI * clamp01((p - 0.25) / 0.6)) * 0.3 : 0, c.y); m.rotation.y = c.yaw;
  u.body.position.y += ((scr ? 0.2 + 0.08 * Math.sin(Math.PI * clamp01(c.t / 0.5)) : run ? 0.38 : mv === 'pounce' && p < 0.28 ? 0.3 : 0.48) - u.body.position.y) * k;
  const rear = scr ? (c.t < 0.45 ? -0.35 : 0.35) : run ? 0.9 : mv ? (p < 0.45 ? -0.3 : 0.6) : 0.35, sh = scr || c.flinch ? (rnd() - 0.5) * 0.25 : 0;
  ease(u.torso, k, rear + sh, mv === 'slashL' ? 0.6 - p * 1.2 : mv === 'slashR' ? p * 1.2 - 0.6 : 0);
  ease(u.head, k, -rear * 0.8 + sh * 2, sh, scr ? 0.35 * Math.sin(c.t * 23) : 0.2 * Math.sin(L.t * 3));
  const open = scr || mv ? 1 : 0.08 + 0.06 * Math.sin(L.t * 5);
  u.maw.forEach((j, i) => ease(j, k, 0, (i ? 1 : -1) * open * 1.3)); u.jaw.forEach((j, i) => ease(j, k, 0, 0, (i ? 1 : -1) * open * 0.7));
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, hitting = scr || mv === 'pounce' || mv === (i ? 'slashR' : 'slashL'), up = scr ? c.t < 0.45 : p < 0.45;
    ease(u.arm[i], k, hitting ? (up ? -2.7 : -0.7) : run ? 0.8 : -0.5 + 0.25 * Math.sin(c.ph + i * 3), 0, s * (hitting ? (up ? 1.2 : 0.1) : 0.35)); ease(u.fore[i], k, hitting ? (up ? -1.2 : -0.1) : -0.9);
  }
  u.leg.forEach((l, i) => { const a = c.ph + (i === 0 || i === 3 ? 0 : Math.PI); ease(l.hip, k, 0, l.yaw + Math.sin(a) * 0.45 * (i % 2 ? -1 : 1)); ease(l.th, k, 0, 0, 2.1 + Math.max(0, Math.cos(a)) * 0.45); ease(l.kn, k, 0, 0, -2 - Math.max(0, Math.cos(a)) * 0.2); });
}

/* ---------- scena ---------- */
function build() {
  const S = L.scene = new THREE.Scene(); S.background = new THREE.Color(0); materials();
  const wallM = mat('#6d7684', panel([[0, 0, 256, 70], [0, 70, 128, 150], [128, 70, 128, 150], [0, 220, 256, 36]]), 0.45, 0.45);
  const floorM = mat('#444b56', panel([[0, 0, 128, 128], [128, 0, 128, 128], [0, 128, 128, 128], [128, 128, 128, 128]]), 0.4, 0.5), ceilM = mat('#39404a', panel([[0, 0, 256, 256]]), 0.7, 0.3);
  for (const m of [floorM.map, floorM.normalMap, ceilM.map, ceilM.normalMap]) m.repeat.set(N, N);
  part(S, new THREE.PlaneGeometry(N, N), floorM, N / 2, 0, N / 2, false).rotation.x = -Math.PI / 2; part(S, new THREE.PlaneGeometry(N, N), ceilM, N / 2, 1.15, N / 2, false).rotation.x = Math.PI / 2;
  const walls = [], pipes = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = y * N + x; if (!map[c] || c === doorCell) continue;
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => x + a >= 0 && x + a < N && y + b >= 0 && y + b < N && !map[c + a + b * N]); if (!side) continue;
    walls.push([x + 0.5, y + 0.5]); if ((x * 31 + y * 17) % 7 === 0) pipes.push([x + 0.5 + side[0] * 0.56, y + 0.5 + side[1] * 0.56]);
  }
  const inst = (g, m, list) => { const I = new THREE.InstancedMesh(g, m, list.length), o = new THREE.Object3D(); list.forEach((p, i) => { o.position.set(p[0], 0.575, p[1]); o.updateMatrix(); I.setMatrixAt(i, o.matrix); }); I.frustumCulled = false; S.add(I); };
  inst(box(1, 1.15, 1), wallM, walls); inst(cyl(0.055, 0.055, 1.15), M.rust, pipes);
  L.spot = new THREE.SpotLight(0xe8f0ff, 2.6, 14, 1.15, 0.3, 1.3); L.spot.castShadow = true; L.spot.shadow.mapSize.set(1024, 1024); L.spot.shadow.camera.near = 0.1; L.spot.shadow.bias = -0.001; S.add(L.spot, L.spot.target);
  L.cam = new THREE.PerspectiveCamera(T3.cam.fov, T3.cam.aspect, 0.05, 40);
  for (const g of L.grids) { g.m = std({ color: 0x333a44, metalness: 0.7, roughness: 0.3 }); g.mesh = joint(S); for (let i = -3; i <= 3; i++) part(g.mesh, box(1.4, 0.015, 0.035), g.m, g.x, 0.01, g.y + i * 0.2, false); }
  for (const s of L.stations) { part(S, cyl(0.16, 0.22, 0.55), wallM, s.x, 0.27, s.y); part(S, cyl(0.19, 0.19, 0.05), std({ color: 0x20c070, roughness: 0.3 }), s.x, 0.6, s.y); }
  if (stairs) { L.door = part(S, box(1, 1.15, 1), M.hazard, (doorCell % N) + 0.5, 0.575, ((doorCell / N) | 0) + 0.5); part(S, cyl(0.42, 0.42, 0.03), M.chrome, stairs.x, 0.015, stairs.y, false); }
  S.traverse((o) => { if (o.material) { o.material.onBeforeCompile = beam; conv.set(o.material, o.material); } });
  L.beast = creature();
}
function item(o, fn, x, z, y) {
  let m = L.mesh.get(o);
  if (!m) { try { m = fn(); } catch (err) { m = new THREE.Mesh(box(0.3, 0.2, 0.3), M.chrome); } dark(m); L.scene.add(m); L.mesh.set(o, m); }
  m.position.set(x, y, z); return m;
}
function draw() {
  if (!L.scene) build();
  const S = L.scene, px = player.x, py = player.y, cam = L.cam, now = performance.now(), dt = Math.min(0.05, (now - (L.last || now)) / 1000) || 0.016, seen = new Set(); L.last = now;
  const j = () => (rnd() - 0.5) * L.shake * 0.07;
  cam.position.set(px + j(), 0.5 + j(), py + j()); cam.lookAt(px + player.dirX, 0.5 + j(), py + player.dirY);
  L.spot.position.set(px - player.dirY * 0.1, 0.56, py + player.dirX * 0.1); L.spot.target.position.set(px + player.dirX * 4, 0.45, py + player.dirY * 4);
  L.spot.intensity = 2.6 * (L.bat <= 0 ? 0.22 : L.bat < 20 && rnd() < 0.15 ? 0.3 : 1) * (L.c.st === 'scare' && rnd() < 0.25 ? 0.15 : 1);
  for (const e of enemies) { let m = L.mesh.get(e); if (!m) { m = robot(); L.mesh.set(e, m); m.position.set(e.x, 0, e.y); } if (Math.hypot(e.x - px, e.y - py) < 12) { m.visible = true; animRobot(m, e, dt); } else m.visible = false; }
  animCreature(L.beast, L.c, dt);
  for (const q of pickups) { const m = L.mesh.get(q); if (q.taken) { if (m) m.visible = false; continue; } item(q, () => t3Pickup(q.kind === 'arm' ? 'arm' + q.t : q.kind === 'ammo' ? 'ammo' + q.w : q.kind), q.x, q.y, 0.22 + Math.sin(tNow * 2.5 + q.x) * 0.03).rotation.y = tNow * 1.5; }
  for (const q of props) { seen.add(q); const m = item(q, () => chest(q), q.x, q.y, 0), lid = m.userData.lid; if (lid) lid.rotation.x += ((q.open ? -1.7 : 0) - lid.rotation.x) * (1 - Math.exp(-dt * 6)); }
  for (const [o, m] of L.mesh) if (o.cell !== undefined && !seen.has(o)) m.visible = false;
  for (const g of L.grids) g.m.color.setHex(g.st === 2 ? (rnd() < 0.5 ? 0xffffff : 0x40b0ff) : g.st === 1 && Math.sin(tNow * 18) > 0 ? 0xffc020 : 0x333a44);
  if (L.door) L.door.visible = !doorOpen;
  const R = T3.gl, old = [R.toneMapping, R.toneMappingExposure, R.outputEncoding, R.shadowMap.enabled];
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.2; R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.render(S, cam);
  [R.toneMapping, R.toneMappingExposure, R.outputEncoding, R.shadowMap.enabled] = old;
}

/* ---------- agganci al gioco ---------- */
const load0 = loadFloor, update0 = update, render0 = render3D;
loadFloor = function (p) { load0(p); if (curFloor === F) setup(); };
update = function (dt) { update0(dt); if (curFloor === F && player.hp > 0) tick(dt); };
render3D = function () {
  if (curFloor !== F || !gameStarted || typeof THREE === 'undefined') return render0();
  try {
    if (!T3.on) t3Init(); T3.cv.style.display = ''; draw();
    T3.vmOn = false; if (!T3.vmFailed) { try { t3VMRender(); T3.vmOn = true; } catch (err) { T3.gl.autoClear = true; } }
    ctx.clearRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT); if (L.red > 0) { ctx.fillStyle = 'rgba(120,0,0,' + L.red * 0.7 + ')'; ctx.fillRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT); } renderGun(); renderMinimap();
    ctx.fillStyle = '#000a'; ctx.fillRect(8, 36, 62, 7); ctx.fillStyle = L.bat < 20 ? '#ff5040' : '#7fd8ff'; ctx.fillRect(9, 37, 0.6 * L.bat, 5);
    return true;
  } catch (err) { console.error('Livello 5:', err); return false; }
};
})();
