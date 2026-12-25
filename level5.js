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
    if (c.isSprite) { c.visible = false; return; } if (c.material && c.material.isShaderMaterial) return; if (!c.material || Array.isArray(c.material)) return;
    let m = conv.get(c.material);
    if (!m) { const o = c.material; m = o.isMeshStandardMaterial ? o.clone() : std({ color: o.color || 0x888888, map: o.map || null, transparent: o.transparent, opacity: o.opacity }); m.emissive.setHex(0); m.onBeforeCompile = beam; conv.set(o, m); conv.set(m, m); }
    c.material = m; c.castShadow = c.receiveShadow = true;
  });
}

/* ---------- nemici: preparazione ---------- */
function setup() {
  enemies.length = 0; hordes.length = 0; L.bat = 100; L.grids = []; L.stations = []; L.scene = null; L.mesh.clear(); conv.clear(); L.flow = new Int16Array(N * N); L.ft = 0; L.shake = 0; L.red = 0;
  L.c = { st: 'roam', t: 0, x: 1.5, y: 1.5, hp: 320, keys: 0, cd: 1, yaw: 0, face: 0, ph: 0, step: 0, wait: 0, spd: 0, field: null, n: null };
  const d = new Int16Array(N * N); bfs(blk, cell(player.x, player.y), d);
  const cells = []; for (let i = 0; i < N * N; i++) if (d[i] > 12 && d[i] < 9999) cells.push(i);
  const pick = (list, min) => { let c, k = 0; do c = cells[(srand() * cells.length) | 0]; while (k++ < 60 && list.some((o) => Math.hypot(o.x - (c % N) - 0.5, o.y - ((c / N) | 0) - 0.5) < min)); return { x: (c % N) + 0.5, y: ((c / N) | 0) + 0.5 }; };
  { const q = pick([], 0); Object.assign(L.c, { x: q.x, y: q.y, field: new Int16Array(N * N).fill(9999) }); }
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

/* ---------- il mostro: sempre presente nella mappa, cammina solo nei corridoi ---------- */
function walk(c, field, speed, dt) {   // da centro cella a centro cella: non puo attraversare i muri
  let left = speed * dt;
  while (left > 0) {
    if (!c.n) { let best = field[cell(c.x, c.y)]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = field[cell(c.x + a, c.y + b)]; if (v < best && free(c.x + a, c.y + b)) { best = v; c.n = { x: (c.x | 0) + a + 0.5, y: (c.y | 0) + b + 0.5 }; } } if (!c.n) return false; }
    const dx = c.n.x - c.x, dy = c.n.y - c.y, d = Math.hypot(dx, dy); if (d > 0.01) c.face = Math.atan2(dx, dy);
    if (d <= left) { c.x = c.n.x; c.y = c.n.y; c.n = null; left -= d; } else { c.x += dx / d * left; c.y += dy / d * left; left = 0; }
  }
  return true;
}
function goal(c, lo, hi, ahead) {
  for (let k = 0; k < 300; k++) {
    const x = 1.5 + ((rnd() * (N - 2)) | 0), y = 1.5 + ((rnd() * (N - 2)) | 0), f = L.flow[cell(x, y)];
    if (!free(x, y) || f < lo || f > hi) continue;
    if (ahead && k < 220) { const dx = x - player.x, dy = y - player.y; if ((dx * player.dirX + dy * player.dirY) / (Math.hypot(dx, dy) || 1) < 0.75 || !los(player.x, player.y, x, y)) continue; }
    c.field.fill(9999); bfs(blk, cell(x, y), c.field); return;
  }
}
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
function stalker(dt) {
  const c = L.c, px = player.x, py = player.y, d = Math.hypot(c.x - px, c.y - py), see = los(c.x, c.y, px, py), ox = c.x, oy = c.y;
  c.cd -= dt; c.flinch = Math.max(0, (c.flinch || 0) - dt);
  if (keys > c.keys) { c.keys = keys; c.move = null; c.wait = 0; c.st = keys >= 3 ? 'hunt' : 'rush'; sfxAt('l5_screech', c.x, c.y, 40, 1); if (keys >= 3) say('È A CACCIA. CORRI!'); }
  for (let i = projectiles.length - 1; i >= 0; i--) { const p = projectiles[i]; if (Math.hypot(p.x - c.x, p.y - c.y) < 0.45) { c.hp -= p.dmg; c.flinch = 0.25; projectiles.splice(i, 1); if (c.hp <= 0) { c.hp = 320; c.st = 'flee'; c.t = 0; c.move = null; goal(c, 16, 99); sfxAt('l5_screech', c.x, c.y, 20, 1); } } }
  if (c.st === 'roam') {
    if (c.wait > 0) { c.wait -= dt; c.face = Math.atan2(px - c.x, py - c.y); }
    else {
      if (d < 3 && c.run !== 2) { c.run = 2; goal(c, 12, 30); }
      if (!walk(c, c.field, c.run ? 4.2 : 1.3, dt)) { goal(c, 4, 16, rnd() < 0.65); c.run = rnd() < 0.65 ? 1 : 0; if (d > 4 && d < 10 && see && rnd() < 0.4) c.wait = 1.5 + rnd() * 1.5; }
    }
  } else if (c.st === 'rush') {
    walk(c, L.flow, 6, dt);
    if (d < 1.8 && see) { Object.assign(c, { st: 'scare', t: 0, hit: false, n: null }); sfx('l5_sting', 1); sfx('l5_screech', 1); L.shake = 0.8; L.red = 0.4; }
  } else if (c.st === 'scare') {
    c.t += dt; const a = Math.atan2(player.dirY, player.dirX), na = a + turn(a, Math.atan2(c.y - py, c.x - px)) * Math.min(1, dt * 14);   // lo sguardo scatta verso di lui
    player.dirX = Math.cos(na); player.dirY = Math.sin(na); player.planeX = -player.dirY * 0.9; player.planeY = player.dirX * 0.9;
    if (d > 0.9 && c.t > 0.3) move(c, px, py, 4 * dt);
    if (!c.hit && c.t > 0.65) { c.hit = true; hurt(15, c.x, c.y); L.shake = 0.5; }
    if (c.t > 1.7) { c.st = 'flee'; c.t = 0; goal(c, 18, 99); }
  } else if (c.st === 'flee') { if (!walk(c, c.field, 6, dt) || (c.t += dt) > 3) { c.st = 'roam'; c.run = 1; goal(c, 6, 18); } }
  else if (c.move) {   // caccia: artigliate e affondi
    c.t += dt; if (c.move === 'lunge' && c.t > 0.3 && c.t < 0.65 && d > 0.8) move(c, px, py, 4.5 * dt);
    if (!c.hit && c.t > 0.5) { c.hit = true; if (d < 1.45 && see) { hurt(c.move === 'lunge' ? 22 : 13, c.x, c.y); L.shake = 0.35; L.red = 0.3; } }
    if (c.t > 0.85) { c.move = null; c.cd = 0.4 + rnd() * 0.5; }
  } else {
    if (c.cd <= 0 && see && d < 1.7) { c.move = d > 1.2 ? 'lunge' : rnd() < 0.5 ? 'slashL' : 'slashR'; c.t = 0; c.hit = false; c.n = null; sfxAt('l5_screech', c.x, c.y, 16, 0.7); }
    else if (d > 0.95) walk(c, L.flow, d > 3.5 ? 4.3 : 2.7, dt);
  }
  const mv = Math.hypot(c.x - ox, c.y - oy); c.spd += (mv / dt - c.spd) * Math.min(1, dt * 8); c.ph += mv * (c.spd > 3.2 ? 4.5 : 7);
  const want = c.st === 'scare' || c.move || (c.st === 'hunt' && d < 1.2) ? Math.atan2(px - c.x, py - c.y) : c.face; c.yaw += turn(c.yaw, want) * Math.min(1, dt * 10);
  if (mv > 0 && (c.step -= dt) <= 0) { c.step = c.spd > 3.2 ? 0.6 : 1.2; sfxAt('l5_skitter', c.x, c.y, 14, 0.7); }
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
const dent = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + k * Math.sin(x * 91 + y * 53 + 1) * Math.sin(y * 77 + z * 61 + 2) * Math.sin(z * 83 + x * 47 + 3); p.setXYZ(i, x * f, y * f, z * f); } g.computeVertexNormals(); return g; };
const cyl = (a, b, h) => geo('c' + [a, b, h], () => dent(new THREE.CylinderGeometry(a, b, h, 42, 5), 0.14)), ball = (r) => geo('s' + r, () => dent(new THREE.SphereGeometry(r, 42, 31), 0.13)), box = (x, y, z) => geo('b' + [x, y, z], () => dent(new THREE.BoxGeometry(x, y, z, 4, 4, 4), 0.07)), cone = (r, h) => geo('k' + [r, h], () => new THREE.ConeGeometry(r, h, 30, 3));
function wreck(g) {   // danni diversi per ogni androide: lamiere piegate, cavi penzolanti, a volte un avambraccio strappato
  const u = g.userData; u.tilt = rnd() * 1.1 - 0.55; u.limp = rnd() < 0.6 ? (rnd() < 0.5 ? 0 : 1) : -1;
  for (let i = 0; i < 7; i++) { const to = [u.torso, u.leg[0], u.leg[1], u.arm[0], u.arm[1]][i % 5], q = part(to, box(0.05 + rnd() * 0.04, 0.07 + rnd() * 0.05, 0.006), M.rust, rnd() * 0.12 - 0.06, to === u.torso ? 0.08 + rnd() * 0.2 : -rnd() * 0.18, rnd() < 0.5 ? 0.06 : -0.06); q.rotation.set(rnd() - 0.5, rnd() * 3, rnd() * 1.6 - 0.8); }
  for (let i = 0; i < 5; i++) { const x = rnd() * 0.2 - 0.1, z = rnd() * 0.1 - 0.02; cable(u.torso, [[x * 0.4, 0.3, 0], [x, 0.14, z + 0.07], [x * 1.4, -0.06 - rnd() * 0.14, z]], 0.004 + rnd() * 0.004); }
  if (rnd() < 0.4) { const i = rnd() < 0.5 ? 0 : 1, f = u.fore[i]; f.visible = false; for (let k = 0; k < 4; k++) cable(u.arm[i], [[0, -0.23, 0], [rnd() * 0.06 - 0.03, -0.3, rnd() * 0.06], [rnd() * 0.1 - 0.05, -0.36 - rnd() * 0.08, rnd() * 0.04]], 0.004); }
}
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
  wreck(g);
  dark(g); L.scene.add(g); return g;
}
function creature() {   // scheletrico e nero: testa liscia senza occhi, bocca spalancata, braccia fino a terra, dita lunghissime
  const g = new THREE.Group(), u = g.userData;
  const skin = mat('#2b2724', (gx, n) => { blotch(['rgba(0,0,0,.55)', 'rgba(95,80,66,.3)', 'rgba(60,20,20,.25)'], 160)(gx, n); veins('rgba(8,5,5,.85)', 110)(gx, n); }, 0.34, 0.12);
  const lathe = (pts, sg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), sg || 36);
  const sculpt = (gm, fn) => { const p = gm.attributes.position; for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, v[0], v[1], v[2]); } gm.computeVertexNormals(); return gm; };
  const limb = (p, len, a, b, c) => { part(p, lathe([[0.001, -len - c * 0.5], [c * 1.25, -len * 0.96], [c * 0.8, -len * 0.82], [b * 0.75, -len * 0.62], [b, -len * 0.3], [a * 0.8, -len * 0.1], [a, -len * 0.02], [0.001, a * 0.5]]), skin, 0, 0, 0); return joint(p, 0, -len, 0); };
  const knob = (p, r, x, y, z) => part(p, ball(r), skin, x, y, z);
  u.hips = joint(g, 0, 0.54); knob(u.hips, 0.052, 0, 0, 0).scale.set(1.3, 0.9, 0.8);
  u.spine = joint(u.hips); u.chest = joint(u.spine, 0, 0.17);
  const trunk = (prof, ribs) => { const pts = []; for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < 8; k++) pts.push([prof[i][0] + (prof[i + 1][0] - prof[i][0]) * k / 8, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * k / 8]); pts.push(prof[prof.length - 1]);
    return sculpt(lathe(pts, 96), (x, y, z) => { const r = Math.hypot(x, z) || 1; let f = 1; if (ribs) f += 0.13 * Math.pow(Math.max(0, Math.sin((y + Math.abs(x) * 0.35) * 170)), 3) - (z > 0 && Math.abs(x) < 0.012 ? 0.12 : 0); const spine = z < 0 && Math.abs(x) < 0.02 ? 0.016 * Math.max(0, Math.sin(y * 150)) : 0; return [x * f, y, z * f * 0.62 - spine]; }); };
  part(u.spine, trunk([[0.05, -0.01], [0.036, 0.06], [0.03, 0.11], [0.055, 0.18]], false), skin, 0, 0, 0);
  part(u.chest, trunk([[0.052, -0.01], [0.09, 0.05], [0.108, 0.1], [0.11, 0.135], [0.06, 0.165], [0.001, 0.18]], true), skin, 0, 0, 0);
  u.neck = joint(u.chest, 0, 0.15, 0.015); limb(joint(u.neck, 0, 0.08), 0.08, 0.025, 0.022, 0.028);
  u.head = joint(u.neck, 0, 0.075, 0.01);
  part(u.head, sculpt(new THREE.SphereGeometry(0.066, 72, 56), (x, y, z) => { const jaw = y < -0.01 ? 1 + (y + 0.01) * 4 : 1, sock = z > 0 ? 0.011 * Math.max(0, 1 - ((Math.abs(x) - 0.026) ** 2 + (y - 0.018) ** 2) / 0.0004) : 0, mouth = z > 0 ? 0.03 * Math.max(0, 1 - (x / 0.03) ** 2 - ((y + 0.028) / 0.045) ** 2) : 0; return [x * jaw * 0.94, y * (y < 0 ? 1.55 : 1.25), z * jaw - sock - mouth]; }), skin, 0, 0.035, 0);
  u.mouth = joint(u.head, 0, -0.008, 0.047); part(u.mouth, ball(0.027), M.black, 0, 0, -0.004).scale.set(0.95, 1.75, 0.45);
  part(u.mouth, geo('lip', () => new THREE.TorusGeometry(0.027, 0.006, 16, 56)), skin, 0, 0, 0.006).scale.set(0.98, 1.75, 1);
  for (let i = -3; i <= 3; i++) { part(u.mouth, cone(0.0028, 0.014), M.tooth, i * 0.0065, 0.038 - i * i * 0.0012, 0.008).rotation.x = Math.PI; part(u.mouth, cone(0.0025, 0.012), M.tooth, i * 0.0065, -0.039 + i * i * 0.0012, 0.008); }
  u.arm = []; u.fore = []; u.hand = []; u.leg = []; u.shin = []; u.foot = [];
  for (const s of [-1, 1]) {
    const a = joint(u.chest, s * 0.115, 0.125); knob(a, 0.04, 0, 0, 0); cable(u.chest, [[s * 0.01, 0.13, 0.055], [s * 0.06, 0.15, 0.05], [s * 0.115, 0.135, 0.02]], 0.008).material = skin;
    const f = limb(a, 0.36, 0.028, 0.022, 0.016); knob(f, 0.02, 0, 0, 0); const h = limb(f, 0.38, 0.018, 0.02, 0.012);
    part(h, ball(0.026), skin, 0, -0.035, 0).scale.set(1.15, 1.7, 0.55);
    for (let k = -2; k <= 2; k++) { const f1 = joint(h, k * 0.014, -0.05, 0); f1.rotation.set(-0.25, 0, k * 0.24); const f2 = limb(f1, 0.085, 0.009, 0.007, 0.0065); f2.rotation.x = -0.5; const f3 = limb(f2, 0.075, 0.0065, 0.005, 0.0045); f3.rotation.x = -0.45; part(f3, cone(0.0045, 0.045), M.black, 0, -0.022, 0).rotation.x = Math.PI; }
    u.arm.push(a); u.fore.push(f); u.hand.push(h);
    const t = joint(u.hips, s * 0.055, -0.01); const k = limb(t, 0.27, 0.036, 0.029, 0.02); knob(k, 0.026, 0, 0, 0.006); const ft = limb(k, 0.27, 0.022, 0.024, 0.012);
    part(ft, ball(0.022), skin, 0, -0.008, 0.035).scale.set(1, 0.55, 2.3); for (let j = -2; j <= 2; j++) part(ft, cone(0.006, 0.05), skin, j * 0.009, -0.012, 0.095).rotation.x = Math.PI / 2;
    u.leg.push(t); u.shin.push(k); u.foot.push(ft);
  }
  g.scale.setScalar(1.04); dark(g); L.scene.add(g); return g;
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
  ease(u.torso, k, 0.32 + 0.06 * s, s * 0.18, s * 0.2); ease(u.head, k, -0.2 + (rnd() < 0.03 ? rnd() - 0.5 : 0), -s * 0.2, rnd() < 0.05 ? u.tilt * 3 : u.tilt); ease(u.jaw, k, a >= 0 ? 1 : 0.15 + 0.15 * s);
  for (let i = 0; i < 2; i++) { const q = i ? -s : s, c = (i ? -1 : 1) * Math.cos(e.ph); ease(u.leg[i], k, q * (i === u.limp ? 0.2 : 0.75) - 0.15, 0, i === u.limp ? (i ? 0.22 : -0.22) : 0); ease(u.shin[i], k, Math.max(0, -c) * 1.3 + 0.15); ease(u.arm[i], k, a >= 0 ? (a < 0.4 ? -2.8 : -0.5) : -1.15 - q * 0.45, 0, (i ? 1 : -1) * (a >= 0 && a < 0.4 ? 0.9 : 0.15)); ease(u.fore[i], k, a >= 0 ? -0.3 : -0.55 + q * 0.3); }
}
function animCreature(m, c, dt) {
  const u = m.userData, k = 1 - Math.exp(-dt * 16), s = Math.sin(c.ph), co = Math.cos(c.ph), gal = c.spd > 3.2, moving = c.spd > 0.15, sc = c.st === 'scare', atk = c.move, T = L.t;
  m.position.set(c.x, 0, c.y); m.rotation.y = c.yaw;
  let hip = 0.54, sp = 0.3, ch = 0.12, nk = -0.3, tw = 0, hz = 0.22 * Math.sin(T * 1.3), mouth = 1 + 0.12 * Math.sin(T * 2.6);
  const A = [], F = [], Z = [], H = [], K = [];
  for (let i = 0; i < 2; i++) {
    const q = i ? -s : s, cq = i ? -co : co, side = i ? 1 : -1;
    if (gal) { A[i] = -1.45 + q * 0.75; F[i] = -0.25 - Math.max(0, cq) * 0.9; Z[i] = side * 0.12; H[i] = -0.9 - q * 0.65; K[i] = 1.25 + Math.max(0, cq) * 0.5; }
    else { A[i] = -0.4 - (moving ? q * 0.45 : 0.02 * Math.sin(T * 2 + i * 2)); F[i] = -0.15 - (moving ? Math.max(0, cq) * 0.55 : 0); Z[i] = side * 0.16; H[i] = -0.28 + (moving ? q * 0.5 : 0); K[i] = 0.5 + (moving ? Math.max(0, -cq) * 0.85 : 0); }
    if (sc || atk) {
      const mine = sc || atk === 'lunge' || atk === (i ? 'slashR' : 'slashL'), up = c.t < (sc ? 0.4 : 0.42);
      if (mine) { A[i] = up ? (sc ? -0.9 : -2.7) : -1.95; F[i] = up ? -1.1 : -0.25; Z[i] = side * (up ? 1.35 : atk && atk !== 'lunge' ? -0.35 : 0.42); }
      H[i] = -0.75 + i * 0.3; K[i] = 1.2;
    }
  }
  if (gal) { hip = 0.4 + Math.abs(co) * 0.05; sp = 0.8; ch = 0.55; nk = -1.15; mouth = 1.35; }
  if (sc) { const up = c.t < 0.4; hip = up ? 0.55 : 0.31; sp = up ? -0.15 : 0.6; ch = up ? -0.1 : 0.35; nk = up ? 0.2 : -0.95; mouth = up ? 1.2 : 2.1; hz = up ? 0.7 : (rnd() - 0.5) * 0.5; }
  else if (atk) { hip = atk === 'lunge' ? 0.38 : 0.47; sp = c.t < 0.42 ? 0 : 0.7; ch = 0.25; nk = -0.6; mouth = 1.9; tw = atk === 'slashL' ? 0.7 - c.t * 1.7 : atk === 'slashR' ? c.t * 1.7 - 0.7 : 0; }
  else if (c.wait > 0) { sp = 0.12; nk = -0.15; hz = 0.75 * Math.min(1, Math.sin(T * 0.9) * 3); mouth = 1.25 + 0.4 * Math.sin(T * 1.7); }
  if (c.flinch > 0 || rnd() < 0.025) { tw += (rnd() - 0.5) * 0.7; hz += (rnd() - 0.5) * 1.2; }
  u.hips.position.y += (hip - u.hips.position.y) * k;
  ease(u.spine, k, sp, tw * 0.5, moving && !gal ? s * 0.07 : 0); ease(u.chest, k, ch, tw * 0.6); ease(u.neck, k, nk); ease(u.head, k, 0.05, 0, hz);
  u.mouth.scale.y += (mouth - u.mouth.scale.y) * k; u.mouth.scale.x += (1 + (mouth - 1) * 0.3 - u.mouth.scale.x) * k;
  for (let i = 0; i < 2; i++) { ease(u.arm[i], k, A[i], 0, Z[i]); ease(u.fore[i], k, F[i]); ease(u.hand[i], k, sc || atk ? -0.4 : -0.1); ease(u.leg[i], k, H[i], 0, (i ? 1 : -1) * 0.07); ease(u.shin[i], k, K[i]); ease(u.foot[i], k, -(H[i] + K[i])); }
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
  inst(new THREE.BoxGeometry(1, 1.15, 1), wallM, walls); inst(cyl(0.055, 0.055, 1.15), M.rust, pipes);
  L.spot = new THREE.SpotLight(0xe8f0ff, 2.6, 14, 1.15, 0.3, 1.3); L.spot.castShadow = true; L.spot.shadow.mapSize.set(1024, 1024); L.spot.shadow.camera.near = 0.1; L.spot.shadow.bias = -0.001; S.add(L.spot, L.spot.target);
  L.cam = new THREE.PerspectiveCamera(T3.cam.fov, T3.cam.aspect, 0.05, 40);
  for (const g of L.grids) { g.m = std({ color: 0x333a44, metalness: 0.7, roughness: 0.3 }); g.mesh = joint(S); for (let i = -3; i <= 3; i++) part(g.mesh, box(1.4, 0.015, 0.035), g.m, g.x, 0.01, g.y + i * 0.2, false); }
  for (const s of L.stations) { part(S, cyl(0.16, 0.22, 0.55), wallM, s.x, 0.27, s.y); part(S, cyl(0.19, 0.19, 0.05), std({ color: 0x20c070, roughness: 0.3 }), s.x, 0.6, s.y); }
  if (stairs) { L.door = part(S, box(1, 1.15, 1), M.hazard, (doorCell % N) + 0.5, 0.575, ((doorCell / N) | 0) + 0.5); part(S, cyl(0.42, 0.42, 0.03), M.chrome, stairs.x, 0.015, stairs.y, false); }
  S.traverse((o) => { if (o.material) { o.material.onBeforeCompile = beam; conv.set(o.material, o.material); } });
  L.beast = creature(); L.fp = [];
}
function item(o, fn, x, z, y) {
  let m = L.mesh.get(o);
  if (!m) { try { m = fn(); } catch (err) { m = new THREE.Mesh(box(0.3, 0.2, 0.3), M.chrome); } swap(m); dark(m); L.scene.add(m); L.mesh.set(o, m); }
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
  animCreature(L.beast, L.c, dt); burn(S, L.fp);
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
    const ly = layoutBegin('info', 100, 34.5); ctx.font = 'bold 9px monospace'; ctx.fillStyle = '#dddddd'; ctx.fillText('TORCIA', 8, 73); ctx.fillStyle = '#000a'; ctx.fillRect(48, 66, 62, 7); ctx.fillStyle = L.bat < 20 ? '#ff5040' : '#7fd8ff'; ctx.fillRect(49, 67, 0.6 * L.bat, 5); layoutEnd(ly);
    return true;
  } catch (err) { console.error('Livello 5:', err); return false; }
};
/* ---------- fiamme vere: lingue di fuoco animate che guardano sempre la camera (usate anche dal livello 6) ---------- */
let fmat = null, fgeo = null;
function flame(w, h) {
  if (!fmat) { fgeo = new THREE.PlaneGeometry(1, 1); fgeo.translate(0, 0.5, 0);
    fmat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 v; varying float s; void main(){ v = uv; vec4 c = modelMatrix * vec4(0.,0.,0.,1.); s = c.x * 7. + c.z * 13.; vec4 m = viewMatrix * c; m.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'uniform float t; varying vec2 v; varying float s; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.), f.x), f.y); } void main(){ float q = n(vec2(v.x*4.+s, v.y*3.-t*4.))*.65 + n(vec2(v.x*9., v.y*7.-t*7.+s))*.35; float x = (v.x-.5)*2. + (q-.5)*1.4*v.y; float w = (1.-v.y)*sqrt(v.y)*2.2; float a = smoothstep(0., .5, w - abs(x) + (q-.5)*.9*v.y) * smoothstep(0., .08, v.y); vec3 c = mix(vec3(.85,.1,0.), vec3(1.,.55,.04), smoothstep(0.,.6,a)); c = mix(c, vec3(1.,.95,.7), smoothstep(.6,1.,a) * max(0., 1.-v.y*1.5)); gl_FragColor = vec4(c * 1.4, a); }' }); }
  const m = new THREE.Mesh(fgeo, fmat); m.scale.set(w, h, 1); m.frustumCulled = false; return m;
}
function swap(model) {   // le fiammelle a cono dei modelli (molotov, lanciafiamme) diventano fiamme
  const fm = T3.pk && T3.pk.mat && T3.pk.mat.flame, found = []; if (!fm) return model;
  model.traverse((c) => { if (c.isMesh && c.material === fm) found.push(c); });
  for (const c of found) { const b = new THREE.Box3().setFromBufferAttribute(c.geometry.attributes.position), z = b.getSize(new THREE.Vector3()), o = b.getCenter(new THREE.Vector3()), f = flame(Math.max(z.x, z.z, 0.02) * 2.2, Math.max(z.y, 0.03) * 2.2); f.position.set(o.x, b.min.y, o.z); c.parent.add(f); c.visible = false; }
  return model;
}
function burn(S, pool) {   // incendi a terra e getto del lanciafiamme
  const list = [];
  for (const f of fires) { const k = Math.min(1, f.life); for (let i = 0; i < 8; i++) { const a = i * 2.4, r = f.r * 0.75 * Math.sqrt(i / 8); list.push([f.x + Math.cos(a) * r, 0, f.y + Math.sin(a) * r, (i ? 0.22 : 0.34) * k, (i ? 0.32 : 0.6) * k * (0.85 + 0.25 * Math.sin(tNow * 11 + i * 2 + f.x))]); } }
  for (const p of projectiles) if (p.kind === 'flame' || p.kind === 'fireball') for (let i = 0; i < 3; i++) list.push([p.x - p.dirX * i * 0.16, (p.z === undefined ? 0.45 : p.z) - 0.1, p.y - p.dirY * i * 0.16, 0.24 - i * 0.04, 0.26 - i * 0.03]);
  while (pool.length < list.length) { const m = flame(1, 1); S.add(m); pool.push(m); }
  if (fmat) fmat.uniforms.t.value = tNow;
  pool.forEach((m, i) => { const v = list[i]; m.visible = !!v; if (v) { m.position.set(v[0], v[1], v[2]); m.scale.set(v[3], v[4], 1); } });
}

window.KIT3 = { flame, swap, burn, tex, panel, std, glow, part, joint, cyl, ball, box, cone, blotch, veins, chest, materials, get M() { return M; } };
})();
