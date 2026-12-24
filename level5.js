/* CASTEDDISH - 5º livello: STAZIONE ORBITALE (curFloor === 5). File autonomo: regole, nemici, suoni e grafica 3D.
   Ombre quantiche: si muovono solo fuori dal fascio della torcia. Droni: corazzati, vulnerabili quando si surriscaldano.
   Griglie elettriche a tempo, batteria della torcia da ricaricare alle colonnine. */
(() => {
const F = 5, L = { bat: 100, bolts: [], grids: [], stations: [], mesh: new Map(), t: 0, flow: null, ft: 0 };
CFG.push({ rooms: 14, min: 7, max: 10, cw: 2 }); FM[F] = 1; ENEMY_OF[F] = 'demon'; DECOR[F] = [];
PAL.push({ fire: [], glow: '90,200,255', fog: [4, 8, 16], amb: 0.6, kind: 'bulb' }); CHSND.push(['l5hum', 'l5hum']); LOUD.l5hum = 0.3;
for (const o of [VARS, typeof KIT !== 'undefined' ? KIT : {}, typeof STRIDE !== 'undefined' ? STRIDE : {}]) o.l5shade = o.l5drone = o.demon;
const bt0 = buildTextures; buildTextures = (f) => bt0(f === F ? 4 : f);
TYPES.l5shade = Object.assign({}, TYPES.demon, { hp: 130 }); TYPES.l5drone = Object.assign({}, TYPES.demon, { hp: 110 });

/* ---------- suoni ---------- */
const SR = 44100, TAU = Math.PI * 2, rnd = Math.random;
const mk = (s, fn) => { const x = new Float32Array(Math.round(s * SR)); let lp = 0, ph = 0; const n = (k) => (lp += k * (rnd() * 2 - 1 - lp)); const osc = (f) => Math.sin(ph += TAU * f / SR); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(fn(i / SR, n, osc)); return x; };
const env = (t, s, a) => Math.min(1, t / a) * Math.max(0, 1 - t / s);
const snd = (name, list) => { raw[name] = list; };
const three = (fn) => [0, 1, 2].map(fn);
snd('l5shade_idle', three((v) => mk(2.2, (t, n) => Math.pow(t / 2.2, 2.5) * (1 - Math.max(0, t - 2) * 5) * (n(0.12 + 0.05 * v) * 2.2 * (0.6 + 0.4 * Math.sin(TAU * (9 + v * 4) * t)) + 0.3 * Math.sin(TAU * (55 + v * 7) * t) + 0.3 * Math.sin(TAU * (58.5 + v * 7) * t)))));
snd('l5shade_hurt', three((v) => mk(0.6, (t, n, o) => env(t, 0.6, 0.005) * (o(1500 - 1700 * t + 600 * Math.sin(TAU * (137 + 31 * v) * t)) * 0.7 + n(0.8) * 0.3))));
snd('l5shade_death', [mk(2.6, (t, n, o) => env(t, 2.6, 0.02) * (o(900 * Math.exp(-t) + 300 * Math.sin(TAU * 73 * t) * Math.exp(-t)) * 0.6 + n(0.05 + 0.3 * t / 2.6) * 1.5))]);
snd('l5drone_idle', three((v) => mk(1.1, (t, n, o) => env(t, 1.1, 0.05) * 0.35 * o(420 + 90 * v + 60 * Math.sin(TAU * 5 * t)) + ((t % 0.3) < 0.06 && t < 0.6 ? 0.25 * Math.sign(Math.sin(TAU * (1250 + 300 * v) * t)) : 0))));
snd('l5drone_hurt', three((v) => mk(0.4, (t, n) => [523, 1187, 2011, 3391].reduce((a, f) => a + Math.sin(TAU * f * (1 + v * 0.07) * t) * Math.exp(-t * f / 130), 0) * 0.3 + (rnd() < 0.02 ? 0.8 : 0) * Math.exp(-t * 9))));
snd('l5drone_death', [mk(1.8, (t, n, o) => n(0.25) * 3 * Math.exp(-t * 3) + 0.5 * o(Math.max(40, 1400 * Math.exp(-t * 2.5))) * env(t, 1.8, 0.01) + (rnd() < 0.008 ? rnd() * Math.exp(-t * 2) : 0))]);
snd('l5_shot', [mk(0.35, (t, n, o) => env(t, 0.35, 0.002) * (0.7 * o(220 + 2400 * Math.exp(-t * 18)) + n(0.9) * Math.exp(-t * 30)))]);
snd('l5_zap', [mk(0.8, (t, n) => env(t, 0.8, 0.005) * (n(0.7) * (Math.abs(Math.sin(TAU * 50 * t)) > 0.8 ? 1.6 : 0.2) + 0.3 * Math.sign(Math.sin(TAU * 100 * t))))]);
snd('l5_charge', [mk(1, (t, n, o) => env(t, 1, 0.1) * 0.4 * o(200 + 900 * t * t))]);
snd('loop_l5hum', [mk(2, (t, n) => 0.3 * Math.sin(TAU * 50 * t) + 0.18 * Math.sin(TAU * 100 * t) + 0.07 * Math.sin(TAU * 350 * t) * (1 + Math.sin(TAU * 0.5 * t)) + n(0.02) * 1.2)]);

/* ---------- preparazione del piano ---------- */
const cell = (x, y) => (y | 0) * N + (x | 0), free = (x, y) => !blk[cell(x, y)] && !map[cell(x, y)];
function setup() {
  enemies.length = 0; hordes.length = 0; L.bat = 100; L.bolts = []; L.grids = []; L.stations = []; L.scene = null; L.mesh.clear(); L.flow = new Int16Array(N * N); L.ft = 0;
  const d = new Int16Array(N * N); bfs(blk, cell(player.x, player.y), d);
  const cells = []; for (let i = 0; i < N * N; i++) if (d[i] > 12 && d[i] < 9999) cells.push(i);
  const pick = (list, min) => { let c, k = 0; do c = cells[(srand() * cells.length) | 0]; while (k++ < 60 && list.some((o) => Math.hypot(o.x - (c % N) - 0.5, o.y - ((c / N) | 0) - 0.5) < min)); return { x: (c % N) + 0.5, y: ((c / N) | 0) + 0.5 }; };
  for (let i = 0; i < Math.round(34 * DIFF.count); i++) {
    const p = pick(enemies, 3), type = i % 5 < 3 ? 'l5shade' : 'l5drone', hp = TYPES[type].hp * DIFF.hp;
    const e = Object.assign(p, { type, hp, mhp: hp, alive: true, state: 'walk', frame: 0, animTimer: 0, deathTimer: 0, r: 0.42, z0: 0, z1: 1.1, hs: 1, v: 0, vC: 0, vT: 2, t: 0, cd: 1 + srand(), shots: 0, hot: 0, cast: 0, bh: 'normal', bs: 'idle' });
    e.custom = (dt) => ai(e, dt); enemies.push(e);
  }
  for (let i = 0; i < 4; i++) L.stations.push(Object.assign(pick(L.stations, 14), { cd: 0 }));
  for (let i = 0; i < 12; i++) L.grids.push(Object.assign(pick(L.grids, 6), { ph: srand() * 6, st: 0 }));
  say('OMBRE: GUARDALE. DRONI: COLPISCILI QUANDO SONO ROVENTI');
}
const lit = (e) => { const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy) || 1; return L.bat > 0 && d < 11 && (dx * player.dirX + dy * player.dirY) / d > 0.85 && los(player.x, player.y, e.x, e.y); };
function move(e, tx, ty, s) { const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1, nx = e.x + dx / d * s, ny = e.y + dy / d * s; if (free(nx, e.y)) e.x = nx; if (free(e.x, ny)) e.y = ny; }
function chase(e, s) {   // diretto se ti vede, altrimenti lungo il percorso piu breve
  if (los(e.x, e.y, player.x, player.y)) return move(e, player.x, player.y, s);
  let best = L.flow[cell(e.x, e.y)], to = null;
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = L.flow[cell(e.x + a, e.y + b)]; if (v < best) { best = v; to = [(e.x | 0) + a + 0.5, (e.y | 0) + b + 0.5]; } }
  if (to) move(e, to[0], to[1], s);
}
function ai(e, dt) {
  const d = Math.hypot(e.x - player.x, e.y - player.y), see = d < 11 && los(e.x, e.y, player.x, player.y);
  if (see) e.awake = true; if (!e.awake && d > 9) return;
  e.cd -= dt; if ((e.vT -= dt) <= 0 && d < 8) { e.vT = 3 + rnd() * 3; if (!(e.type === 'l5shade' && lit(e))) enemyVoice(e, 'idle'); }
  if (e.type === 'l5shade') {
    e.frozen = lit(e); e.state = e.frozen ? 'idle' : 'walk';
    if (e.frozen) return;
    if (d > 0.75) chase(e, (L.bat > 0 ? 2.5 : 3.4) * dt); else if (e.cd <= 0) { e.cd = 1; hurt(16, e.x, e.y); }
    return;
  }
  if (e.hot > 0) { e.hot -= dt; return; }
  if (!see || d > 7) chase(e, 1.8 * dt); else if (d < 4) move(e, 2 * e.x - player.x, 2 * e.y - player.y, 1.4 * dt); else move(e, e.x - (player.y - e.y), e.y + (player.x - e.x), 0.9 * dt);
  if (see && e.cd <= 0) {
    const a = Math.atan2(player.y - e.y, player.x - e.x) + (rnd() - 0.5) * 0.12; L.bolts.push({ x: e.x, y: e.y, vx: Math.cos(a) * 6.5, vy: Math.sin(a) * 6.5 });
    sfxAt('l5_shot', e.x, e.y, 16, 0.6); e.cd = 0.3; if (++e.shots >= 3) { e.shots = 0; e.hot = 2.4; e.cd = 0.8; }
  }
}
function tick(dt) {
  L.t += dt; L.bat = Math.max(0, L.bat - dt * 1.1);
  if ((L.ft -= dt) <= 0) { L.ft = 0.4; L.flow.fill(9999); bfs(blk, cell(player.x, player.y), L.flow); }
  for (let i = L.bolts.length - 1; i >= 0; i--) { const b = L.bolts[i]; b.x += b.vx * dt; b.y += b.vy * dt; const hit = Math.hypot(b.x - player.x, b.y - player.y) < 0.35; if (hit) hurt(9, b.x - b.vx, b.y - b.vy); if (hit || map[cell(b.x, b.y)]) L.bolts.splice(i, 1); }
  for (const s of L.stations) { s.cd -= dt; if (s.cd <= 0 && L.bat < 90 && Math.hypot(s.x - player.x, s.y - player.y) < 0.9) { L.bat = 100; s.cd = 20; sfx('l5_charge', 0.8); say('TORCIA RICARICATA'); } }
  for (const g of L.grids) {   // ciclo di 6 secondi: spenta, avviso, scarica
    const c = (L.t + g.ph) % 6, st = c < 3.4 ? 0 : c < 4.6 ? 1 : 2;
    if (st === 2 && g.st !== 2) sfxAt('l5_zap', g.x, g.y, 12, 0.7);
    g.st = st; if (st !== 2) continue;
    const on = (o) => Math.abs(o.x - g.x) < 0.75 && Math.abs(o.y - g.y) < 0.75;
    if (on(player)) hurt(22 * dt); for (const e of enemies) if (e.alive && on(e)) damageEnemy(e, 45 * dt, true);
  }
}

/* ---------- grafica: PBR, ACES, ombre morbide della torcia ---------- */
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
function build() {
  const S = L.scene = new THREE.Scene(); S.background = new THREE.Color(0x02040a); S.fog = new THREE.FogExp2(0x040a16, 0.11);
  S.add(new THREE.HemisphereLight(0x6f93c8, 0x10141c, 0.22));
  const wallM = std(Object.assign({ metalness: 0.65, roughness: 0.42 }, tex('#6d7684', panel([[0, 0, 256, 70], [0, 70, 128, 150], [128, 70, 128, 150], [0, 220, 256, 36]]))));
  const floorM = std(Object.assign({ metalness: 0.75, roughness: 0.35 }, tex('#3c434e', (g, n) => { panel([[0, 0, 128, 128], [128, 0, 128, 128], [0, 128, 128, 128], [128, 128, 128, 128]])(g, n); g.fillStyle = '#20242b'; for (let i = 24; i < 110; i += 16) g.fillRect(24, i, 80, 7); }, N)));
  const ceilM = std(Object.assign({ metalness: 0.4, roughness: 0.7 }, tex('#2a303a', panel([[0, 0, 256, 256]]), N)));
  const plane = (mat, y, rx) => { const m = part(S, new THREE.PlaneGeometry(N, N), mat, N / 2, y, N / 2, false); m.rotation.x = rx; };
  plane(floorM, 0, -Math.PI / 2); plane(ceilM, 1.15, Math.PI / 2);
  const walls = [], pipes = [], wins = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = y * N + x; if (!map[c] || c === doorCell) continue;
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => x + a >= 0 && x + a < N && y + b >= 0 && y + b < N && !map[c + a + b * N]); if (!side) continue;
    walls.push([x + 0.5, y + 0.5]); const h = (x * 31 + y * 17) % 13, p = [x + 0.5 + side[0] * 0.56, y + 0.5 + side[1] * 0.56, side];
    if (h === 0 || h === 5) pipes.push(p); else if (h === 3) wins.push(p);
  }
  const inst = (geo, mat, list, y) => { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((p, i) => { o.position.set(p[0], y, p[1]); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; S.add(m); };
  inst(new THREE.BoxGeometry(1, 1.15, 1), wallM, walls, 0.575);
  inst(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 12), std({ color: 0x8a5a30, metalness: 0.9, roughness: 0.3 }), pipes, 0.575);
  const stars = tex('#01020a', (g, n) => { for (let i = 0; i < 160; i++) { g.fillStyle = '#fff'; g.fillRect(rnd() * n, rnd() * n, 2, 2); } const r = g.createRadialGradient(200, 300, 60, 200, 300, 190); r.addColorStop(0, '#2a6fd0'); r.addColorStop(0.75, '#0b2c66'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); }).map;
  const winM = new THREE.MeshBasicMaterial({ map: stars }), winG = new THREE.PlaneGeometry(0.72, 0.5);
  for (const [x, z, [a, b]] of wins) part(S, winG, winM, x - a * 0.055, 0.65, z - b * 0.055, false).rotation.y = Math.atan2(a, b);
  const strip = new THREE.BoxGeometry(0.9, 0.03, 0.14), stripM = glow(0x9fd8ff, 1.6);
  for (const c of chands) part(S, strip, stripM, c.x, 1.135, c.y, false);
  L.lamps = []; for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0x6fbaff, 0, 6.5, 1.7); S.add(l); L.lamps.push(l); }
  L.spot = new THREE.SpotLight(0xe8f1ff, 2.4, 14, 0.52, 0.5, 1.3); L.spot.castShadow = true; L.spot.shadow.mapSize.set(1024, 1024); L.spot.shadow.camera.near = 0.15; L.spot.shadow.bias = -0.002; S.add(L.spot, L.spot.target);
  L.cam = new THREE.PerspectiveCamera(T3.cam.fov, T3.cam.aspect, 0.05, 40);
  for (const g of L.grids) { g.m = glow(0x1a6cff, 0.05); g.mesh = new THREE.Group(); S.add(g.mesh); for (let i = -3; i <= 3; i++) part(g.mesh, new THREE.BoxGeometry(1.4, 0.015, 0.035), g.m, g.x, 0.01, g.y + i * 0.2, false); }
  for (const s of L.stations) { part(S, new THREE.CylinderGeometry(0.16, 0.22, 0.55, 20), wallM, s.x, 0.27, s.y); s.m = glow(0x30ff90, 2); part(S, new THREE.TorusGeometry(0.2, 0.025, 10, 30), s.m, s.x, 0.62, s.y, false).rotation.x = Math.PI / 2; }
  if (stairs) { L.exit = glow(0xff3030, 1.5); part(S, new THREE.CylinderGeometry(0.42, 0.42, 0.03, 32), L.exit, stairs.x, 0.015, stairs.y, false); L.door = part(S, new THREE.BoxGeometry(1, 1.15, 1), std({ color: 0xb08a20, metalness: 0.8, roughness: 0.35 }), (doorCell % N) + 0.5, 0.575, ((doorCell / N) | 0) + 0.5); }
  L.boltG = new THREE.SphereGeometry(0.06, 10, 8); L.boltM = glow(0xff4020, 4); L.boltMeshes = [];
}
function model(e) {
  const g = new THREE.Group(), u = g.userData;
  if (e.type === 'l5shade') {
    const dark = std({ color: 0x07060d, metalness: 0.2, roughness: 0.25 }), eye = glow(0xb060ff, 3), cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 12);
    part(g, cyl(0.17, 0.05, 0.55), dark, 0, 0.52, 0); part(g, new THREE.SphereGeometry(0.1, 16, 12), dark, 0, 0.9, 0.02).scale.y = 1.45;
    for (const s of [-1, 1]) { part(g, cyl(0.035, 0.012, 0.62), dark, s * 0.24, 0.48, 0.05).rotation.z = s * 0.28; part(g, cyl(0.045, 0.02, 0.34), dark, s * 0.08, 0.15, 0); part(g, new THREE.SphereGeometry(0.017, 8, 6), eye, s * 0.035, 0.92, 0.115, false); }
    part(g, new THREE.OctahedronGeometry(0.06), eye, 0, 0.62, 0.13, false);
  } else {
    u.body = std({ color: 0x9aa4b0, metalness: 0.95, roughness: 0.22, emissive: 0xff5000, emissiveIntensity: 0 });
    part(g, new THREE.SphereGeometry(0.2, 28, 20), u.body, 0, 0, 0);
    u.ring = part(g, new THREE.TorusGeometry(0.29, 0.025, 10, 36), u.body, 0, 0, 0);
    part(g, new THREE.SphereGeometry(0.065, 16, 12), glow(0xff2010, 3), 0, 0, 0.17, false);
  }
  L.scene.add(g); return g;
}
function item(o, fn, x, z, y) {   // bauli e raccoglibili: gli stessi modelli degli altri piani
  let m = L.mesh.get(o);
  if (!m) { try { m = fn(); } catch (err) { m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4), std({ color: 0xc09030, emissive: 0x302000 })); } m.traverse((c) => { c.castShadow = true; }); L.scene.add(m); L.mesh.set(o, m); }
  m.position.set(x, y, z); return m;
}
function draw() {
  if (!L.scene) build();
  const S = L.scene, px = player.x, py = player.y, cam = L.cam, seen = new Set();
  cam.position.set(px, 0.5, py); cam.lookAt(px + player.dirX, 0.5, py + player.dirY);
  L.spot.position.set(px - player.dirY * 0.12, 0.56, py + player.dirX * 0.12); L.spot.target.position.set(px + player.dirX * 4, 0.4, py + player.dirY * 4);
  L.spot.intensity = L.bat <= 0 ? 0 : 2.4 * (L.bat < 20 && rnd() < 0.15 ? 0.25 : 1);
  const near = chands.slice().sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py));
  L.lamps.forEach((l, i) => { const c = near[i]; l.intensity = c ? 0.75 + 0.08 * Math.sin(tNow * 3 + i * 7) : 0; if (c) l.position.set(c.x, 1.0, c.y); });
  for (const e of enemies) {
    let m = L.mesh.get(e); if (!m) { m = model(e); L.mesh.set(e, m); }
    const k = e.alive ? 0 : Math.min(1, e.deathTimer / 0.7); m.visible = k < 1 || e.type === 'l5drone';
    if (e.type === 'l5shade') { m.position.set(e.x, 0, e.y); m.scale.set(1 + k, Math.max(0.01, 1 - k), 1 + k); if (e.alive && !e.frozen) { m.position.x += (rnd() - 0.5) * 0.03; m.rotation.y = Math.atan2(px - e.x, py - e.y); } }
    else { m.position.set(e.x, e.alive ? 0.62 + 0.05 * Math.sin(tNow * 3 + e.x) : Math.max(0.12, 0.62 - e.deathTimer * e.deathTimer * 3), e.y); if (e.alive) { m.rotation.y = Math.atan2(px - e.x, py - e.y); m.userData.ring.rotation.set(tNow * 2.3, tNow * 1.7, 0); } m.userData.body.emissiveIntensity = e.alive && e.hot > 0 ? 0.5 + 0.3 * Math.sin(tNow * 20) : 0; }
  }
  for (const q of pickups) { const m = L.mesh.get(q); if (q.taken) { if (m) m.visible = false; continue; } item(q, () => t3Pickup(q.kind === 'arm' ? 'arm' + q.t : q.kind === 'ammo' ? 'ammo' + q.w : q.kind), q.x, q.y, 0.22 + Math.sin(tNow * 2.5 + q.x) * 0.03).rotation.y = tNow * 1.5; }
  for (const q of props) { seen.add(q); const m = item(q, () => t3Props(q), q.x, q.y, 0); if (m.userData.lid) m.userData.lid.rotation.x = q.open ? -1.2 : 0; }
  for (const [o, m] of L.mesh) if (o.cell !== undefined && !seen.has(o)) m.visible = false;
  while (L.boltMeshes.length < L.bolts.length) { const m = new THREE.Mesh(L.boltG, L.boltM); S.add(m); L.boltMeshes.push(m); }
  L.boltMeshes.forEach((m, i) => { const b = L.bolts[i]; m.visible = !!b; if (b) m.position.set(b.x, 0.5, b.y); });
  for (const g of L.grids) g.m.emissiveIntensity = g.st === 2 ? 2.5 + rnd() * 2 : g.st === 1 ? (Math.sin(tNow * 18) > 0 ? 0.8 : 0.1) : 0.04;
  for (const s of L.stations) s.m.emissiveIntensity = s.cd > 0 ? 0.1 : 1.6 + Math.sin(tNow * 4);
  if (L.door) { L.door.visible = !doorOpen; L.exit.emissive.setHex(doorOpen ? 0x30ff70 : 0xff3030); }
  const R = T3.gl, old = [R.toneMapping, R.toneMappingExposure, R.outputEncoding, R.shadowMap.enabled];
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.render(S, cam);
  [R.toneMapping, R.toneMappingExposure, R.outputEncoding, R.shadowMap.enabled] = old;
}

/* ---------- agganci al gioco ---------- */
const load0 = loadFloor, update0 = update, render0 = render3D, damage0 = damageEnemy;
loadFloor = function (p) { load0(p); if (curFloor === F) setup(); };
update = function (dt) { update0(dt); if (curFloor === F && player.hp > 0) tick(dt); };
damageEnemy = function (e, d, s) { if (e.type === 'l5drone') d *= e.hot > 0 ? 2.5 : 0.45; damage0(e, d, s); };
render3D = function () {
  if (curFloor !== F || !gameStarted || typeof THREE === 'undefined') return render0();
  try {
    if (!T3.on) t3Init(); T3.cv.style.display = ''; draw();
    T3.vmOn = false; if (!T3.vmFailed) { try { t3VMRender(); T3.vmOn = true; } catch (err) { T3.gl.autoClear = true; } }
    ctx.clearRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT); renderGun(); renderMinimap();
    ctx.fillStyle = '#000a'; ctx.fillRect(8, 36, 62, 7); ctx.fillStyle = L.bat < 20 ? '#ff5040' : '#7fd8ff'; ctx.fillRect(9, 37, 0.6 * L.bat, 5);
    return true;
  } catch (err) { console.error('Livello 5:', err); return false; }
};
})();
