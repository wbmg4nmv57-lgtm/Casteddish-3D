/* ============ parte: level4 ============ */
/* ======================================================================
   CASTEDDISH - Piano 4 in 3D (Three.js): il castello di Transilvania (curFloor === 2)
   Pietra gotica annerita con sangue rappreso e crepe, pavimento di marmo a scacchi sporco e incrinato, travi nere sotto il soffitto, torce a braccio,
   lampadari di ferro, finestre ogni tanto con la luna, catene, stendardi strappati, ragnatele, sangue che cola dai muri, statue che piangono sangue,
   bare socchiuse, sarcofagi, troni con lo scheletro e lo spettro in 3D. Usa gli attrezzi di level3.js (l3...) e i raccoglibili, le armi e le mani del piano 1.
   Va caricato DOPO engine-3d.js e level3.js.
   ====================================================================== */
const L4CFG = { ambient: 0.1, hand: 0.95, torch: 1.75, fog: 0.17, fogColor: [0.05, 0.042, 0.07], mobView: 20, view: 26 };   // luminosita del piano 4: alza o abbassa questi numeri
const L4 = { mats: {}, flames: [], pulse: [], chunks: [], wg: {}, ghost: null };
const l4Cv = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
const l4Wrap = (g, n, fn) => { for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.save(); g.translate(ox, oy); fn(); g.restore(); } };   // disegna anche oltre i bordi: la texture si ripete senza giunture
function l4Mat(key, make) { return L4.mats[key] || (L4.mats[key] = make()); }
function l4Pbr(cv, o) { const t = hwTex(cv); return new THREE.MeshStandardMaterial(Object.assign({ map: t, bumpMap: t, bumpScale: 1.4, roughness: 0.9 }, o)); }

/* ---------- texture ---------- */
function l4StoneTex(v) {   // muro a blocchi (v: 0 pulita, 1 con colate di sangue, 2 con crepe e umidita, 3 soffitto scuro)
  const n = 512, c = l4Cv(n), g = c.getContext('2d'), R = hwRng(901 + v * 31), rows = 4, rh = n / rows;
  g.fillStyle = '#0c0c11'; g.fillRect(0, 0, n, n);
  for (let r = 0; r < rows; r++) {
    const k = 2 + (R() * 2 | 0), ws = []; let s = 0, x = R() * n; for (let i = 0; i < k; i++) { ws.push(0.6 + R()); s += ws[i]; }
    for (let i = 0; i < k; i++) {
      const w = ws[i] / s * n, tone = (v === 3 ? 14 : 23) + R() * 12, hue = 220 + R() * 16, y = r * rh;
      for (const dx of [-n, 0, n]) {
        const X = x + dx, gr = g.createLinearGradient(0, y, 0, y + rh);
        gr.addColorStop(0, 'hsl(' + hue + ',9%,' + (tone + 6) + '%)'); gr.addColorStop(1, 'hsl(' + (hue + 3) + ',10%,' + (tone - 5) + '%)');
        g.fillStyle = gr; g.fillRect(X + 3, y + 3, w - 6, rh - 6);
        g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(X + 3, y + 3, w - 6, 3); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(X + 3, y + rh - 7, w - 6, 4);
      }
      x = (x + w) % n;
    }
  }
  for (let i = 0; i < 9000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(200,205,230,0.06)'; g.fillRect(R() * n, R() * n, 1 + R() * 2, 1 + R() * 2); }
  const streaks = [], cracks = [], damp = [];
  for (let i = 0; i < 6; i++) streaks.push([R() * n, R() * n, 90 + R() * 200, 3 + R() * 6]);
  for (let i = 0; i < 3; i++) { const pts = []; let px = R() * n, py = R() * n; for (let j = 0; j < 9; j++) { pts.push([px, py]); px += (R() - 0.5) * 50; py += 18 + R() * 30; } cracks.push(pts); }
  for (let i = 0; i < 6; i++) damp.push([R() * n, R() * n, 40 + R() * 90]);
  l4Wrap(g, n, () => {
    if (v === 1) for (const [x, y, L, w] of streaks) { const gr = g.createLinearGradient(0, y, 0, y + L); gr.addColorStop(0, 'rgba(78,8,11,0.8)'); gr.addColorStop(0.8, 'rgba(52,6,8,0.55)'); gr.addColorStop(1, 'rgba(40,4,6,0)'); g.fillStyle = gr; g.fillRect(x, y, w, L); }
    if (v === 2) {
      for (const [x, y, r] of damp) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(22,38,28,0.4)'); gr.addColorStop(1, 'rgba(22,38,28,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      g.strokeStyle = 'rgba(4,4,6,0.9)'; g.lineWidth = 2; for (const pts of cracks) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }
    }
  });
  return c;
}
function l4FloorTex() {   // marmo a scacchi: 4x4 piastrelle, venature, sporco, crepe e sangue secco; si ripete ogni 4 celle senza giunture
  const n = 1024, c = l4Cv(n), g = c.getContext('2d'), R = hwRng(777), T = n / 4;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const dark = (i + j) & 1; g.fillStyle = 'hsl(' + (dark ? 255 : 38) + ',' + (dark ? 8 : 6) + '%,' + (dark ? 20 + R() * 6 : 56 + R() * 10) + '%)'; g.fillRect(i * T, j * T, T, T);
    for (let k = 0; k < 7; k++) { g.strokeStyle = dark ? 'rgba(120,120,165,0.10)' : 'rgba(60,55,50,0.17)'; g.lineWidth = 0.6 + R() * 1.6; g.beginPath(); let x = i * T + R() * T, y = j * T + R() * T; g.moveTo(x, y); for (let s = 0; s < 6; s++) { x += (R() - 0.3) * 60; y += (R() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  }
  g.fillStyle = 'rgba(4,4,7,0.9)'; for (let i = 0; i <= 4; i++) { g.fillRect(i * T - 2, 0, 4, n); g.fillRect(0, i * T - 2, n, 4); }
  const stains = [], cracks = [], blobs = [];
  for (let i = 0; i < 44; i++) stains.push([R() * n, R() * n, 30 + R() * 110]);
  for (let i = 0; i < 5; i++) { const pts = []; let px = R() * n, py = R() * n; for (let j = 0; j < 10; j++) { pts.push([px, py]); px += (R() - 0.5) * 70; py += (R() - 0.5) * 70; } cracks.push(pts); }
  for (let i = 0; i < 4; i++) { const b = { x: R() * n, y: R() * n, d: [] }; for (let j = 0; j < 9; j++) b.d.push([(R() - 0.5) * 70, (R() - 0.5) * 70, 10 + R() * 26]); for (let j = 0; j < 14; j++) b.d.push([(R() - 0.5) * 190, (R() - 0.5) * 190, 2 + R() * 5]); blobs.push(b); }
  l4Wrap(g, n, () => {
    for (const [x, y, r] of stains) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(8,6,8,0.3)'); gr.addColorStop(1, 'rgba(8,6,8,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    g.strokeStyle = 'rgba(3,3,5,0.9)'; g.lineWidth = 2.2; for (const pts of cracks) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }
    for (const b of blobs) for (const d of b.d) { g.fillStyle = 'rgba(58,8,10,0.75)'; g.beginPath(); g.arc(b.x + d[0], b.y + d[1], d[2], 0, 6.2832); g.fill(); }
  });
  return c;
}
function l4DecalTex(kind) {   // sagome con trasparenza: colate di sangue, ragnatela d'angolo, macchia sul pavimento, crepa
  const c = l4Cv(256), g = c.getContext('2d'), R = hwRng(3000 + kind.length * 7); g.lineCap = 'round';
  if (kind === 'drip') {
    for (let i = 0; i < 5; i++) { const x = 24 + R() * 208, L = 60 + R() * 170, w = 5 + R() * 9, gr = g.createLinearGradient(0, 0, 0, L); gr.addColorStop(0, 'rgba(80,8,11,0.9)'); gr.addColorStop(1, 'rgba(50,5,8,0.85)'); g.strokeStyle = gr; g.lineWidth = w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (R() - 0.5) * 6, L); g.stroke(); g.fillStyle = 'rgba(52,5,8,0.9)'; g.beginPath(); g.arc(x, L, w * 0.75, 0, 6.2832); g.fill(); }
    const gr = g.createLinearGradient(0, 0, 0, 26); gr.addColorStop(0, 'rgba(70,7,10,0.9)'); gr.addColorStop(1, 'rgba(70,7,10,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 26);
  } else if (kind === 'web') {
    g.strokeStyle = 'rgba(215,215,228,0.55)'; g.lineWidth = 1.2;
    for (let a = 0; a <= 6; a++) { const t = a / 6 * 1.5708; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(t) * 250, Math.sin(t) * 250); g.stroke(); }
    for (let r = 36; r < 250; r += 34) for (let a = 0; a < 6; a++) { const t0 = a / 6 * 1.5708, t1 = (a + 1) / 6 * 1.5708, tm = (t0 + t1) / 2, rr = r * (0.82 + R() * 0.08); g.beginPath(); g.moveTo(Math.cos(t0) * r, Math.sin(t0) * r); g.quadraticCurveTo(Math.cos(tm) * rr, Math.sin(tm) * rr, Math.cos(t1) * r, Math.sin(t1) * r); g.stroke(); }
  } else if (kind === 'splat') {
    g.fillStyle = 'rgba(56,7,10,0.9)'; for (let j = 0; j < 10; j++) { g.beginPath(); g.arc(128 + (R() - 0.5) * 70, 128 + (R() - 0.5) * 70, 16 + R() * 30, 0, 6.2832); g.fill(); }
    for (let j = 0; j < 22; j++) { const a = R() * 6.2832, d = 60 + R() * 60; g.beginPath(); g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + R() * 6, 0, 6.2832); g.fill(); }
    g.fillStyle = 'rgba(130,22,24,0.35)'; g.beginPath(); g.arc(120, 118, 14, 0, 6.2832); g.fill();
  } else {
    g.strokeStyle = 'rgba(4,4,5,0.95)'; for (let b = 0; b < 3; b++) { let x = 128, y = 128, a = b * 2.1 + R(); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 9; j++) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * 14; y += Math.sin(a) * 14; g.lineWidth = Math.max(0.8, 3 - j * 0.25); g.lineTo(x, y); } g.stroke(); }
  }
  return c;
}
function l4DecalMat(kind) { return l4Mat('dec_' + kind, () => new THREE.MeshStandardMaterial({ map: hwTex(l4DecalTex(kind)), transparent: true, depthWrite: false, roughness: kind === 'web' ? 1 : 0.4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); }
function l4Decals(list, kind) {   // list: {p: 4 angoli (basso-sx, basso-dx, alto-dx, alto-sx), n: normale, m: specchiata}
  const P = [], Nn = [], U = [], I = [], vv = [0, 0, 1, 1];
  for (const d of list) { const b = P.length / 3, uu = d.m ? [1, 0, 0, 1] : [0, 1, 1, 0]; for (let k = 0; k < 4; k++) { P.push(d.p[k][0], d.p[k][1], d.p[k][2]); Nn.push(d.n[0], d.n[1], d.n[2]); U.push(uu[k], vv[k]); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  return new THREE.Mesh(g, l4DecalMat(kind));
}

/* ---------- forme sul muro ---------- */
const l4P = (f, a, y, b) => [f.cx + f.dx * a - f.dy * b, y, f.cz + f.dy * a + f.dx * b];   // a = distanza dal muro verso la stanza, y = quota, b = posizione lungo il muro
function l4Q(M, p0, p1, p2, p3, col) {   // quadrilatero visibile da entrambi i lati (stoffa, vetri)
  const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  for (const s of [1, -1]) { const o = M.p.length / 3; for (const p of s > 0 ? [p0, p1, p2, p3] : [p3, p2, p1, p0]) { M.p.push(p[0], p[1], p[2]); M.n.push(nx * s, ny * s, nz * s); M.c.push(col[0], col[1], col[2]); } M.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
}

/* ======================================================================
   Costruzione del piano
   ====================================================================== */
function t3Build4() {
  if (typeof gfxDispose === 'function') gfxDispose();
  const sc = T3.scene;
  if (T3.root) sc.remove(T3.root);
  const root = T3.root = new THREE.Group(); sc.add(root);
  for (const m of [T3.mobs, T3.prj, T3.eprj, T3.pick, T3.prop, T3.bars, T3.deb]) m.clear();
  T3.shards.length = T3.puffs.length = T3.rubs.length = 0; T3.chd = []; T3.torchMats = [];
  L4.flames = []; L4.pulse = []; L4.chunks = [];
  const fog = new THREE.Color(L4CFG.fogColor[0], L4CFG.fogColor[1], L4CFG.fogColor[2]);
  sc.fog = new THREE.FogExp2(fog, L4CFG.fog); T3.gl.setClearColor(fog);
  if (typeof T3R !== 'undefined') { if (!T3.l4R) T3.l4R = [T3R.make, T3R.keep]; T3R.make = L4CFG.mobView * L4CFG.mobView; T3R.keep = (L4CFG.mobView + 4) * (L4CFG.mobView + 4); }   // con la nebbia i modelli lontani non si vedono: nascono piu vicino
  if (!T3.l4col) T3.l4orig = [T3.amb.color.getHex(), T3.hand.color.getHex()];
  T3.amb.color.setHex(0x8e96c8); T3.hand.color.setHex(0xd0c8dc); T3.l4col = true;   // luce fredda di luna; viene rimessa com'era se si lascia il piano (l4Restore)
  const inN = (x, y) => x >= 0 && y >= 0 && x < N && y < N, isOpen = (x, y) => inN(x, y) && map[y * N + x] === 0, m4 = new THREE.Matrix4(), D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const open = []; for (let i = 0; i < N * N; i++) if (map[i] === 0) open.push(i);
  root.add(new THREE.Mesh(l3Surf(open, 0, true, 0.25, [1, 1, 1], 0.3), l4Mat('floor', () => l4Pbr(l4FloorTex(), { vertexColors: true, roughness: 0.5, bumpScale: 0.8 }))));   // pavimento: una sola superficie, texture in coordinate del mondo
  root.add(new THREE.Mesh(l3Surf(open, 1, false, 0.5, [0.8, 0.8, 0.86], 0.35), l4Mat('ceil', () => l4Pbr(l4StoneTex(3), { vertexColors: true }))));
  // muri: solo quelli che toccano uno spazio libero; tre varianti di pietra
  T3.wbox = T3.wbox || (() => { const g = t3Box(1, 6, 1), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 6); return g; })();
  const grp = [[], [], []], doors = [], faces = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = map[y * N + x]; if (t === 0) continue;
    let touch = false; for (const [dx, dy] of D4) if (isOpen(x + dx, y + dy)) { touch = true; faces.push({ x, y, t, dx, dy, cx: x + 0.5 + dx * 0.5, cz: y + 0.5 + dy * 0.5 }); }
    if (!touch) continue;
    if (t === 5) { doors.push(x, y); continue; }
    const h = hwHash(x, y, 3); grp[h < 0.12 ? 1 : h < 0.22 ? 2 : 0].push(x, y);
  }
  grp.forEach((list, v) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(T3.wbox, l4Mat('wall' + v, () => l4Pbr(l4StoneTex(v), {})), list.length / 2), cells = [];
    for (let i = 0; i < list.length; i += 2) { m4.setPosition(list[i] + 0.5, 1, list[i + 1] + 0.5); im.setMatrixAt(i / 2, m4); cells.push(list[i + 1] * N + list[i]); }
    if (typeof gfxTint === 'function') gfxTint(im, cells, N, 31 + v); root.add(im);
  });
  if (doors.length && wallTex[5]) {   // la porta delle scale: la stessa del motore 2D (si apre con le tre chiavi)
    const dm = new THREE.MeshStandardMaterial({ map: t3Tex(wallTex[5]), roughness: 1 }); T3.doorTex = dm.map;
    const im = new THREE.InstancedMesh(T3.wbox, dm, doors.length / 2); for (let i = 0; i < doors.length; i += 2) { m4.setPosition(doors[i] + 0.5, 1, doors[i + 1] + 0.5); im.setMatrixAt(i / 2, m4); } root.add(im);
  }
  // dettagli a colori di vertice, divisi in zone da 8x8 celle (si disegnano solo quelle vicine)
  const CH = new Map(), chunk = (x, y) => { const k = (x >> 3) + ',' + (y >> 3); let c = CH.get(k); if (!c) CH.set(k, c = { M: l3M(), MG: l3M(), x: ((x >> 3) + 0.5) * 8, z: ((y >> 3) + 0.5) * 8, ms: [] }); return c; };
  const iron = l3K(34, 34, 40), wood = l3K(58, 38, 22), stone = l3K(96, 96, 108), bone = l3K(222, 212, 184), wax = l3K(222, 210, 180);
  const tq = new Map(); for (const q of torches) if (!q.k) tq.set((q.y | 0) * N + (q.x | 0), q);
  const drips = [], webs = [], torchDone = new Set();
  for (const f of faces) {
    if (f.t === 5) continue;
    const C = chunk(f.x, f.y), M = C.M, MG = C.MG, H = k => hwHash(f.x * 4 + f.dx + 2, f.y * 4 + f.dy + 2, 40 + k), P = (a, y, b) => l4P(f, a, y, b), cell = f.y * N + f.x;
    if (typeof l4hdWall === 'function' && l4hdWall(f, C, H, root, tq)) { /* rifatto in level4-hd.js */ } else if (f.t === 3) {   // torcia a braccio con la fiamma che sfarfalla; la luce vera sta davanti al muro
      if (torchDone.has(cell)) continue; torchDone.add(cell);
      l3Cyl(M, P(0, 0.6, 0), P(0.03, 0.6, 0), 0.05, 0.05, 8, iron); l3Cyl(M, P(0.02, 0.6, 0), P(0.13, 0.6, 0), 0.013, 0.013, 5, iron, false); l3Cyl(M, P(0.13, 0.52, 0), P(0.13, 0.6, 0), 0.013, 0.013, 5, iron, false);
      l3Cyl(M, P(0.12, 0.5, 0), P(0.18, 0.72, 0), 0.016, 0.026, 6, wood); l3Cyl(M, P(0.16, 0.66, 0), P(0.19, 0.74, 0), 0.03, 0.034, 7, iron);
      l3Ell(MG, P(0.19, 0.78, 0), [0.026, 0.048, 0.026], l3K(255, 168, 56), 6); l3Ell(MG, P(0.19, 0.78, 0), [0.012, 0.028, 0.012], l3K(255, 240, 170), 5);
      const halo = l3Halo(0xff9a40, 0.6, 0.85); halo.position.set(...P(0.19, 0.8, 0)); root.add(halo); L4.flames.push({ sp: halo, op: 0.85, ph: H(9) * 6.28, x: halo.position.x, z: halo.position.z });
      const q = tq.get(cell); if (q) { const lp = P(0.3, 0.68, 0); q.lx = lp[0]; q.ly = lp[1]; q.lz = lp[2]; q.lc = new THREE.Color(1, 0.62, 0.28); }
    } else {
      const r = H(0);
      if (r < 0.13) {   // colonna a muro con basamento e capitello
        l3Cyl(M, P(0.08, 0, 0), P(0.08, 0.07, 0), 0.09, 0.085, 8, stone); l3Cyl(M, P(0.08, 0.07, 0), P(0.08, 0.9, 0), 0.06, 0.055, 8, l3Mul(stone, 0.9));
        l3Cyl(M, P(0.08, 0.9, 0), P(0.08, 0.96, 0), 0.062, 0.095, 8, stone); l3Cyl(M, P(0.08, 0.96, 0), P(0.08, 1, 0), 0.1, 0.1, 8, l3Mul(stone, 0.8));
      } else if (r < 0.19) {   // catene con i ceppi
        for (const b of [-0.05, 0.05]) { const L = 0.45 + H(3) * 0.2; for (let i = 0; i < 12; i++) { const y0 = 1 - i * L / 12; l3Cyl(M, P(0.025, y0, b), P(0.025, y0 - 0.03, b), 0.006, 0.006, 4, iron, false); } l3Cyl(M, P(0.03, 1 - L, b), P(0.03, 1 - L - 0.05, b), 0.025, 0.02, 6, iron); }
      } else if (r < 0.24) {   // stendardo strappato
        l3Cyl(M, P(0.04, 0.92, -0.2), P(0.04, 0.92, 0.2), 0.01, 0.01, 5, wood); const cr = l3K(100, 16, 22), cd = l3K(58, 8, 14);
        for (const [b0, b1, y1] of [[-0.17, -0.06, 0.36], [-0.06, 0.05, 0.5], [0.05, 0.17, 0.42]]) l4Q(M, P(0.03, 0.91, b0), P(0.03, 0.91, b1), P(0.03, y1, b1), P(0.03, y1 + 0.03, b0), cr);
        l4Q(M, P(0.035, 0.78, -0.04), P(0.035, 0.78, 0.04), P(0.035, 0.66, 0.04), P(0.035, 0.66, -0.04), cd);
      } else if (r < 0.28) {   // mensola con teschio e candela
        l3Cyl(M, P(0, 0.5, 0), P(0.13, 0.5, 0), 0.045, 0.05, 6, wood); l3Ell(M, P(0.08, 0.55, -0.02), [0.03, 0.033, 0.03], bone, 7); l3Ell(M, P(0.095, 0.552, -0.02), [0.014, 0.012, 0.012], [0.03, 0.02, 0.02], 5);
        l3Cyl(M, P(0.07, 0.5, 0.05), P(0.07, 0.58, 0.05), 0.008, 0.01, 5, wax); l3Ell(MG, P(0.07, 0.6, 0.05), [0.007, 0.017, 0.007], l3K(255, 190, 80), 5);
        const halo = l3Halo(0xffa850, 0.3, 0.7); halo.position.set(...P(0.07, 0.6, 0.05)); root.add(halo); L4.flames.push({ sp: halo, op: 0.7, ph: H(8) * 6.28, x: halo.position.x, z: halo.position.z });
      }
    }
    if (H(1) < 0.14) { const hw = 0.13 + H(5) * 0.07, hh = 0.2 + H(6) * 0.2, top = 0.55 + H(7) * 0.43, b = (H(4) - 0.5) * 0.4; drips.push({ p: [P(0.004, top - hh * 2, b - hw), P(0.004, top - hh * 2, b + hw), P(0.004, top, b + hw), P(0.004, top, b - hw)], n: [f.dx, 0, f.dy] }); }   // sangue che cola
    if (H(2) < 0.12) { const s = H(10) > 0.5 ? 1 : -1; webs.push({ p: [P(0.005, 0.62, s * 0.5), P(0.005, 0.62, s * 0.5 - s * 0.34), P(0.005, 1, s * 0.5 - s * 0.34), P(0.005, 1, s * 0.5)], n: [f.dx, 0, f.dy], m: false }); }   // ragnatela nell'angolo in alto
  }
  // travi nere sotto il soffitto, dove un passaggio e stretto tra due muri
  for (const i of open) {
    const x = i % N, y = (i / N) | 0; if (hwHash(x, y, 51) > 0.2) continue;
    const C = chunk(x, y), bx = !isOpen(x - 1, y) && !isOpen(x + 1, y), bz = !isOpen(x, y - 1) && !isOpen(x, y + 1);
    if (bx) l3Box(C.M, [x + 0.5, 0.95, y + 0.5], [0.5, 0.05, 0.07], l3K(22, 16, 12)); else if (bz) l3Box(C.M, [x + 0.5, 0.95, y + 0.5], [0.07, 0.05, 0.5], l3K(22, 16, 12));
  }
  // sul pavimento: macchie di sangue e crepe
  const spl = [], crk = [];
  for (const i of open) {
    const x = i % N, y = (i / N) | 0, h = hwHash(x, y, 60); if (h > 0.07) continue;
    const s = 0.22 + hwHash(x, y, 61) * 0.3, a = hwHash(x, y, 62) * 6.28, cx = x + 0.3 + hwHash(x, y, 63) * 0.4, cz = y + 0.3 + hwHash(x, y, 64) * 0.4, co = Math.cos(a), si = Math.sin(a);
    const d = { p: [[-s, -s], [s, -s], [s, s], [-s, s]].map(([u, v]) => [cx + u * co - v * si, 0.004, cz + u * si + v * co]), n: [0, 1, 0] }; (h < 0.04 ? spl : crk).push(d);
  }
  if (drips.length) root.add(l4Decals(drips, 'drip')); if (webs.length) root.add(l4Decals(webs, 'web')); if (spl.length) root.add(l4Decals(spl, 'splat')); if (crk.length) root.add(l4Decals(crk, 'crack'));
  if (typeof l4hdBake === 'function') l4hdBake(CH, root);
  for (const C of CH.values()) {
    if (C.M.p.length) { const m = l3Mesh(C.M, l3Lit()); root.add(m); C.ms.push(m); }
    if (C.MG.p.length) { const m = l3Mesh(C.MG, l3Glow()); root.add(m); C.ms.push(m); }
    if (C.ms.length) L4.chunks.push(C);
  }
  try {   // ombre di contatto: angoli, base e cima dei muri, bordi di pavimento e soffitto (castello cupo: ombre forti)
    gfxAO(root, { N, rows: { f: 2, c: 2, b: 2, t: 1, k: 1 }, fy: () => 0, cy: () => 1, wall: (x, y) => !inN(x, y) || map[y * N + x] !== 0, open: (x, y) => map[y * N + x] === 0 });
  } catch (err) { console.error('Ombre di contatto non disponibili:', err); }
  try { l4WraithParts(); } catch (err) { console.error('Modello dello spettro non preparato:', err); }   // si prepara ora, mentre c'e la schermata di caricamento
  // lampadari: la luce sta sotto
  const cI = new Map(); for (const q of torches) if (q.k === 1.3) cI.set((q.y | 0) * N + (q.x | 0), q);
  for (const c of chands) { const q = cI.get((c.y | 0) * N + (c.x | 0)); if (!q) continue; q.lx = c.x; q.ly = 0.72; q.lz = c.y; q.lc = c.v === 0 ? new THREE.Color(1, 0.74, 0.4) : new THREE.Color(1, 0.55, 0.25); }
  // scale: otto gradini veri che salgono verso il portale
  if (stairs) {
    const g = new THREE.Group(), y0 = stairs.y - 0.5;
    for (let i = 0; i < STAIR_STEPS; i++) { const h = 0.05 * (STAIR_STEPS - i) + 0.04, s = new THREE.Mesh(t3Box(0.8, h, 0.1), t3Mat(i % 2 ? '#4a4a58' : '#5c5c6c')); s.position.set(stairs.x, h / 2, y0 + 0.8 - i * 0.085); g.add(s); }
    const pt = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.9), new THREE.MeshBasicMaterial({ map: t3Tex(stairPortal), transparent: true, fog: false }));
    pt.position.set(stairs.x, 0.5, y0 + 0.1); g.add(pt); root.add(g);
  }
}

/* ======================================================================
   Oggetti di scena del castello
   ====================================================================== */
const L4_KNOWN = ['statue', 'coffin', 'vase', 'candelabra', 'knight', 'pew', 'bookshelf', 'throne', 'clock', 'gargoyle', 'bust', 'harp', 'casks', 'sarcophagus', 'mirror', 'table', 'globe', 'armchair', 'chess', 'rug', 'books', 'helm'];
const L4_HALO = { candelabra: [0xffa850, 0.7, 0.5, 0.62] };   // colore, grandezza, opacita, quota
function l4PropBuild(B, n, v) {
  const R = B.R, BN = '#e2d6b6', W = '#3a2616', W2 = '#24160d', ST = '#8a8a94', IR = '#3a3a44', GD = '#a8883c', RD = '#5a0e18', BL = '#4a0709';
  const blood = (x, y, z, w, h) => B.box('flesh', [w, h, 0.004], [x, y, z], BL, { ao: false });
  if (n === 'statue') {
    B.box('stone', [0.26, 0.1, 0.26], [0, 0.05, 0], '#6a6a74'); B.cyl('stone', [0.075, 0.12, 0.4, 9], [0, 0.3, 0], ST); B.sph('stone', [0.06, 0.07, 0.06], [0, 0.57, 0], ST, { w: 8, h: 6 });
    B.seg('stone', [-0.1, 0.48, 0], [-0.05, 0.36, 0.1], 0.025, 0.02, ST, 5); B.seg('stone', [0.1, 0.48, 0], [0.05, 0.36, 0.1], 0.025, 0.02, ST, 5);
    if (v === 0) { B.box('stone', [0.18, 0.3, 0.025], [-0.12, 0.55, -0.08], '#7a7a84', { r: [0, 0.4, 0.5] }); B.box('stone', [0.1, 0.12, 0.025], [0.2, 0.2, 0.05], '#7a7a84', { r: [0.3, 0.2, 1] }); }
    else if (v === 1) B.cone('stone', [0.09, 0.14, 8], [0, 0.64, -0.01], '#6a6a74'); else B.sword(0, 0.36, 0.1, 0.32, 3.14, '#9aa0b0');
    blood(0.02, 0.55, 0.058, 0.012, 0.09); blood(-0.025, 0.53, 0.057, 0.01, 0.07);
  } else if (n === 'coffin') {
    B.box('wood', [0.24, 0.16, 0.62], [0, 0.09, 0], W2); B.box('flesh', [0.18, 0.01, 0.52], [0, 0.175, 0], '#120608', { ao: false }); B.box('wood', [0.25, 0.025, 0.5], [0.05, 0.2, 0.1], W, { r: [0, 0.35, 0.12] });
    B.hand([0.07, 0.2, 0.26], [0, 0.2, 0], 'bone', BN); B.box('iron', [0.012, 0.1, 0.012], [0.05, 0.22, 0.1], GD, { r: [0, 0.35, 0.12] }); B.box('iron', [0.06, 0.012, 0.012], [0.05, 0.24, 0.1], GD, { r: [0, 0.35, 0.12] });
  } else if (n === 'vase') {
    B.lat('stone', [[0, 0], [0.06, 0], [0.09, 0.08], [0.07, 0.2], [0.04, 0.25], [0.055, 0.3]], [0, 0, 0], v === 0 ? '#3a4a6a' : v === 1 ? '#5a3a2a' : '#4a5a48', { w: 10 });
    for (let i = 0; i < 4; i++) B.seg('wood', [0, 0.28, 0], [(R() - 0.5) * 0.2, 0.5 + R() * 0.12, (R() - 0.5) * 0.2], 0.006, 0.003, '#2a2418', 4);
  } else if (n === 'candelabra') {
    B.cyl('iron', [0.07, 0.09, 0.03, 8], [0, 0.015, 0], IR); B.cyl('iron', [0.012, 0.018, 0.5, 6], [0, 0.28, 0], IR); B.sph('iron', [0.026, 0.026, 0.026], [0, 0.3, 0], IR);
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1; B.seg('iron', [0, 0.5, 0], [x, 0.56, z], 0.008, 0.008, IR, 4); B.candle([x, 0.56, z], 0.04 + R() * 0.04); }
    B.candle([0, 0.54, 0], 0.07);
  } else if (n === 'knight') {
    B.box('stone', [0.22, 0.04, 0.22], [0, 0.02, 0], '#4a4a54'); B.box('iron', [0.05, 0.28, 0.05], [-0.04, 0.18, 0], '#6a6a74'); B.box('iron', [0.05, 0.28, 0.05], [0.04, 0.18, 0], '#6a6a74');
    B.sph('iron', [0.11, 0.15, 0.08], [0, 0.42, 0], '#767680', { w: 8, h: 6 }); B.sph('iron', [0.05, 0.06, 0.05], [0, 0.62, 0], '#767680', { w: 8, h: 6 }); B.box('flesh', [0.05, 0.006, 0.01], [0, 0.62, 0.046], '#050505', { ao: false });
    B.seg('iron', [-0.11, 0.5, 0], [-0.13, 0.33, 0.04], 0.03, 0.025, '#6a6a74', 5); B.seg('iron', [0.11, 0.5, 0], [0.13, 0.33, 0.04], 0.03, 0.025, '#6a6a74', 5); B.sword(0.13, 0.31, 0.06, 0.34, 3.14, '#8a8a96'); B.skull([0.02, 0.07, 0.04], 0.6, [0, 0, 0]);
  } else if (n === 'pew') {
    B.box('wood', [0.5, 0.025, 0.16], [0, 0.15, 0], W); B.box('wood', [0.5, 0.22, 0.02], [0, 0.26, -0.08], W2); for (const s of [-1, 1]) B.box('wood', [0.025, 0.3, 0.2], [s * 0.24, 0.15, -0.02], W2);
  } else if (n === 'bookshelf') {
    B.box('wood', [0.62, 0.9, 0.16], [0, 0.45, -0.02], W2, { ao: false }); for (let r = 0; r < 4; r++) { B.box('wood', [0.58, 0.02, 0.15], [0, 0.18 + r * 0.21, 0.0], W); let x = -0.27; while (x < 0.26) { const w = 0.02 + R() * 0.03, h = 0.1 + R() * 0.07; B.box('wood', [w, h, 0.11], [x + w / 2, 0.19 + r * 0.21 + h / 2, 0.0], ['#4a1a1a', '#1a2a4a', '#3a3a1a', '#2a1a2a', '#5a3a1a'][(R() * 5) | 0]); x += w + 0.004; } }
  } else if (n === 'throne') {
    B.box('wood', [0.3, 0.05, 0.28], [0, 0.22, 0], W2); B.box('wood', [0.3, 0.5, 0.05], [0, 0.45, -0.13], W2); for (const s of [-1, 1]) { B.box('wood', [0.04, 0.26, 0.26], [s * 0.17, 0.13, 0], W2); B.cone('bone', [0.025, 0.1, 5], [s * 0.15, 0.78, -0.13], BN); }
    B.cone('bone', [0.03, 0.14, 5], [0, 0.82, -0.13], BN); B.box('flesh', [0.24, 0.02, 0.22], [0, 0.26, 0.01], RD); B.ribs([0, 0.32, -0.02], [0, 0, 0], 4, 0.05); B.skull([0, 0.58, -0.02], 0.9, [0.2, 0, 0]); B.tor('iron', [0.045, 0.008, 4, 10], [0, 0.65, -0.02], GD, { r: [1.57, 0, 0] });
  } else if (n === 'clock') {
    B.box('wood', [0.26, 0.8, 0.14], [0, 0.4, 0], W2); B.cyl('bone', [0.08, 0.08, 0.02, 14], [0, 0.66, 0.075], BN, { r: [1.57, 0, 0], ao: false }); B.box('iron', [0.008, 0.06, 0.006], [0, 0.69, 0.088], '#111', { ao: false }); B.box('iron', [0.008, 0.045, 0.006], [0.02, 0.65, 0.088], '#111', { ao: false, r: [0, 0, 1.2] });
    B.box('iron', [0.01, 0.2, 0.01], [0, 0.35, 0.075], '#8a7a4a'); B.sph('iron', [0.03, 0.03, 0.01], [0, 0.25, 0.075], GD); blood(0.03, 0.62, 0.09, 0.012, 0.1);
  } else if (n === 'gargoyle') {
    B.sph('stone', [0.11, 0.1, 0.14], [0, 0.17, 0], '#585862', { w: 8, h: 6 }); B.sph('stone', [0.065, 0.06, 0.07], [0, 0.3, 0.12], '#585862', { w: 8, h: 6 });
    for (const s of [-1, 1]) { B.box('stone', [0.2, 0.22, 0.02], [s * 0.18, 0.28, -0.05], '#4a4a54', { r: [0, s * 0.4, s * 0.6] }); B.cone('stone', [0.014, 0.07, 4], [s * 0.04, 0.38, 0.1], '#4a4a54'); B.sph('glow', [0.011, 0.007, 0.007], [s * 0.03, 0.31, 0.185], '#ff3020', { w: 5, h: 4 }); B.seg('stone', [s * 0.07, 0.1, 0.08], [s * 0.08, 0.0, 0.14], 0.03, 0.025, '#585862', 5); }
    B.box('stone', [0.24, 0.06, 0.34], [0, 0.03, 0], '#484850');
  } else if (n === 'bust') {
    B.box('stone', [0.16, 0.2, 0.16], [0, 0.1, 0], '#5a5a64'); B.sph('stone', [0.09, 0.07, 0.06], [0, 0.26, 0], ST, { w: 8, h: 6 }); B.sph('stone', [0.055, 0.07, 0.055], [0, 0.35, 0], ST, { w: 8, h: 6 }); blood(0.012, 0.34, 0.052, 0.01, 0.06);
  } else if (n === 'harp') {
    B.tor('wood', [0.2, 0.014, 4, 14, 2.4], [0, 0.22, 0], GD, { r: [0, 0, 0.35] }); B.box('wood', [0.025, 0.46, 0.03], [-0.17, 0.25, 0], W); B.box('wood', [0.2, 0.025, 0.03], [0, 0.03, 0], W);
    for (let i = 0; i < 7; i++) if (R() > 0.2) B.box('iron', [0.003, 0.3 - i * 0.025, 0.003], [-0.12 + i * 0.03, 0.22 + i * 0.01, 0], '#9a9a8a');
  } else if (n === 'casks') {
    for (const [x, y, z] of [[-0.12, 0.13, 0], [0.12, 0.13, 0.02], [0, 0.37, 0.01]]) { B.cyl('wood', [0.1, 0.1, 0.26, 9], [x, y, z], W, { r: [0, 0, 1.57] }); for (const d of [-0.07, 0.07]) B.tor('iron', [0.1, 0.008, 4, 10], [x + d, y, z], IR, { r: [0, 1.57, 0] }); }
  } else if (n === 'sarcophagus') {
    B.box('stone', [0.3, 0.2, 0.7], [0, 0.1, 0], '#6a6a74'); B.box('flesh', [0.22, 0.01, 0.6], [0, 0.205, 0], '#0a0608', { ao: false }); B.box('stone', [0.31, 0.05, 0.5], [0.07, 0.24, 0.08], '#767680', { r: [0, 0.3, 0.1] });
    B.ribs([-0.02, 0.21, -0.12], [0, 0.4, 0], 4, 0.06); B.skull([0.0, 0.21, 0.18], 0.9, [0, 0.3, 0]); B.bone([-0.06, 0.21, 0.02], [0.05, 0.21, -0.1], BN);
  } else if (n === 'mirror') {
    B.box('wood', [0.32, 0.56, 0.03], [0, 0.4, 0], GD); B.box('iron', [0.26, 0.5, 0.01], [0, 0.4, 0.016], '#0a1018', { ao: false }); B.box('wood', [0.28, 0.04, 0.12], [0, 0.02, 0], W2);
    for (const k of [[0, 0.42, 0.02, 0.2, 0.002, 0.4], [-0.04, 0.5, 0.02, 0.12, 0.002, -0.9]]) B.box('iron', [k[3], k[4], 0.002], [k[0], k[1], k[2]], '#8a96a8', { ao: false, r: [0, 0, k[5]] }); blood(0.05, 0.3, 0.018, 0.1, 0.1);
  } else if (n === 'table') {
    B.box('wood', [0.5, 0.03, 0.3], [0, 0.26, 0], W); for (const [x, z] of [[-0.22, -0.12], [0.22, -0.12], [-0.22, 0.12], [0.22, 0.12]]) B.box('wood', [0.03, 0.25, 0.03], [x, 0.125, z], W2);
    B.candle([-0.1, 0.275, 0], 0.05); B.skull([0.08, 0.31, 0.03], 0.7, [0, 0.5, 0]); B.cyl('iron', [0.02, 0.016, 0.04, 6], [0.17, 0.295, -0.06], GD);
  } else if (n === 'globe') {
    B.cyl('wood', [0.04, 0.06, 0.04, 8], [0, 0.02, 0], W2); B.cyl('wood', [0.012, 0.012, 0.16, 5], [0, 0.1, 0], W2); B.sph('wood', [0.09, 0.09, 0.09], [0, 0.26, 0], v === 0 ? '#5a4a30' : '#3a4a5a', { w: 10, h: 8 }); B.tor('iron', [0.1, 0.007, 4, 14], [0, 0.26, 0], GD, { r: [0, 0.5, 0.4] });
  } else if (n === 'armchair') {
    B.box('flesh', [0.3, 0.1, 0.28], [0, 0.15, 0], RD); B.box('flesh', [0.3, 0.3, 0.06], [0, 0.32, -0.12], RD); for (const s of [-1, 1]) B.box('flesh', [0.05, 0.18, 0.26], [s * 0.17, 0.2, 0], '#4a0a14'); for (const [x, z] of [[-0.13, -0.11], [0.13, -0.11], [-0.13, 0.11], [0.13, 0.11]]) B.box('wood', [0.03, 0.08, 0.03], [x, 0.04, z], W2);
  } else if (n === 'chess') {
    B.box('wood', [0.34, 0.03, 0.34], [0, 0.22, 0], W); B.box('stone', [0.28, 0.01, 0.28], [0, 0.24, 0], '#c8c0a8'); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) & 1) B.box('stone', [0.07, 0.012, 0.07], [-0.105 + i * 0.07, 0.245, -0.105 + j * 0.07], '#1a1a1e');
    B.cyl('wood', [0.04, 0.05, 0.22, 6], [0, 0.11, 0], W2); for (let i = 0; i < 5; i++) B.cone('bone', [0.015, 0.05, 6], [(R() - 0.5) * 0.22, 0.27, (R() - 0.5) * 0.22], i & 1 ? '#222' : BN); B.skull([0.06, 0.28, 0.04], 0.45, [0, 0, 0]);
  } else if (n === 'rug') {
    B.box('flesh', [0.62, 0.006, 0.42], [0, 0.003, 0], v === 0 ? RD : '#24182a', { ao: false }); B.box('flesh', [0.66, 0.005, 0.46], [0, 0.002, 0], '#8a6a30', { ao: false }); B.box('flesh', [0.3, 0.008, 0.2], [0.05, 0.005, 0], '#3a0709', { ao: false });
  } else if (n === 'books') {
    for (let i = 0; i < 4; i++) B.box('wood', [0.14 - i * 0.012, 0.025, 0.1], [(R() - 0.5) * 0.04, 0.0125 + i * 0.026, (R() - 0.5) * 0.03], ['#4a1a1a', '#1a2a4a', '#3a3a1a', '#2a1a2a'][i], { r: [0, (R() - 0.5) * 0.6, 0] }); B.box('bone', [0.1, 0.01, 0.07], [0.12, 0.005, 0.04], BN, { r: [0, 0.5, 0] });
  } else if (n === 'helm') {
    B.sph('iron', [0.07, 0.08, 0.075], [0, 0.07, 0], '#767680', { w: 8, h: 6 }); B.box('flesh', [0.08, 0.008, 0.01], [0, 0.07, 0.07], '#050505', { ao: false }); B.cone('flesh', [0.01, 0.12, 4], [0, 0.17, -0.02], RD, { r: [0.3, 0, 0] }); B.skull([0.1, 0.03, 0.05], 0.5, [0, 0.8, 0]);
  }
}
function t3Props4(q) {
  const n = q.type === 'deco' && DECOR[2][q.k] ? DECOR[2][q.k].n : q.type;
  if (L4_KNOWN.indexOf(n) < 0) return t3Props(q);   // casse, bauli, barili: gli stessi del piano 1
  const hs = Math.abs(Math.floor(q.x * 7.3 + q.y * 11.1)), g = new THREE.Group(), v = hs % 3, key = 'l4_' + n + '#' + v;
  for (const p of t3PropGeo(key, B => l4PropBuild(B, n, v))) g.add(new THREE.Mesh(p.g, p.m));
  g.userData.brk = key; g.userData.nm = key;
  const hl = L4_HALO[n]; if (hl) { const sp = l3Halo(hl[0], hl[1], hl[2]); sp.position.set(0, hl[3], 0); g.add(sp); L4.pulse.push({ sp, op: hl[2], sd: hs, sp0: hl[1] }); }
  if (q.flip) g.rotation.y = Math.PI; g.rotation.y += (q.x * 7.3 + q.y * 3.1) % 1.2;
  return g;
}
function l4RubbleCat(q) {   // macerie: la categoria dipende dal materiale dell'arredo (le stesse del piano 3)
  const m = q.mat || 'wood';
  return m === 'stone' || m === 'glass' ? 'l3stone' : m === 'bone' ? 'l3bone' : (m === 'metal' || m === 'rust') ? 'l3iron' : 'l3wood';
}
function t3Chand4(c) {   // lampadari di ferro battuto (candele) o bracieri appesi
  const g = new THREE.Group(), M = l3M(), MG = l3M(), R = hwRng((c.x * 7919 + c.y * 104729) | 0), iron = l3K(34, 34, 40); let halo;
  g.position.set(c.x, 1.0, c.y);
  if (c.v === 0) {
    for (let i = 0; i < 5; i++) l3Cyl(M, [0, -i * 0.04, 0], [0, -i * 0.04 - 0.03, 0], 0.005, 0.005, 4, iron, false);
    const ring = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * 6.2832; ring.push([Math.cos(a) * 0.15, -0.26, Math.sin(a) * 0.15]); } l3Tube(M, ring, 0.011, 0.011, 5, iron, false);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832, x = Math.cos(a) * 0.15, z = Math.sin(a) * 0.15; l3Cyl(M, [0, -0.2, 0], [x, -0.26, z], 0.004, 0.004, 4, iron, false); l3Cyl(M, [x, -0.26, z], [x, -0.19 + R() * 0.02, z], 0.011, 0.013, 6, l3K(222, 210, 180)); l3Ell(MG, [x, -0.17, z], [0.008, 0.02, 0.008], l3K(255, 190, 80), 5); }
    halo = l3Halo(0xffa850, 1.1, 0.55); halo.position.y = -0.2;
  } else {
    l3Cyl(M, [0, -0.3, 0], [0, -0.21, 0], 0.045, 0.11, 8, iron); for (const [x, z] of [[0.09, 0], [-0.09, 0], [0, 0.09], [0, -0.09]]) l3Cyl(M, [0, 0, 0], [x, -0.21, z], 0.004, 0.004, 4, iron, false);
    l3Ell(MG, [0, -0.17, 0], [0.065, 0.09, 0.065], l3K(255, 140, 40), 7); l3Ell(MG, [0, -0.17, 0], [0.035, 0.06, 0.035], l3K(255, 230, 150), 6);
    halo = l3Halo(0xff8a3a, 1.3, 0.6); halo.position.y = -0.17;
  }
  g.add(l3Mesh(M, l3Lit())); g.add(l3Mesh(MG, l3Glow())); g.add(halo);
  g.userData.halo = halo; g.userData.hop = halo.material.opacity; g.userData.sd = R() * 6.28; g.userData.chand4 = true;
  return g;
}

/* ======================================================================
   Lo spettro (wraith) in 3D - terza versione.
   - Triangoli: circa il triplo di prima (da vicino ~225 mila: mantello ~96 mila, cappuccio ~24 mila, maniche ~15 mila, mano scheletrica ~90 mila); da lontano modelli leggeri.
     La mano ha la maggior parte dei triangoli: ogni osso e un solido liscio con le estremita piu grosse, giunti a sfera, carpo, metacarpi, radio e ulna, artigli.
   - Mantello e maniche: tessuto spettrale liscio e traslucido (si vede attraverso, soprattutto al centro; i bordi si illuminano di un azzurro freddo e diventano piu opachi),
     senza buchi netti; si disegna prima il dietro e poi il davanti per non avere difetti di trasparenza.
   - Cappuccio: opaco, il volto e una zona di NERO PERFETTO con bordo sfumato (colore dei vertici a zero) piu un vuoto nero dentro: la testa non c'e, solo ombra.
   - Brezza: onde che corrono attorno e lungo il mantello (piu forti verso l'orlo), una brezza lenta che cambia direzione, in piu il trascinamento del movimento e la torsione nelle curve.
   - Mano: sempre visibile fuori dalla manica destra (l'unica che si vede); quando attacca si alza, l'indice si tende e punta il bersaglio.
   Andatura, raggio nero con spirale bianca e particelle: come prima (vedi t3AnimWraith e l4WraithFx).
   ====================================================================== */
const L4W = { cu: 240, cv: 200, lu: 56, lv: 40, hu: 130, hv: 92 };   // risoluzione del mantello (vicino/lontano) e del cappuccio
L4.T = { value: 0 };   // tempo condiviso dai vertex shader del mantello
const l4Sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const l4Strip = a => Math.pow(Math.max(0, Math.sin(9 * a + 1.6 * Math.sin(3 * a + 0.7))), 0.7) + 0.4 * Math.pow(Math.max(0, Math.sin(23 * a + 2 * Math.sin(5 * a))), 1.2);   // lingue appuntite dell'orlo
const L4_PROF = [[0, 0.27], [0.1, 0.255], [0.3, 0.19], [0.5, 0.14], [0.68, 0.175], [0.8, 0.165], [0.92, 0.1], [1, 0.075]];   // raggio del mantello dall'orlo al collo
function l4Prof(t) { for (let i = 0; i < L4_PROF.length - 1; i++) { const A = L4_PROF[i], B = L4_PROF[i + 1]; if (t <= B[0]) return A[1] + (B[1] - A[1]) * l4Sm(A[0], B[0], t); } return L4_PROF[L4_PROF.length - 1][1]; }
function l4Seam(g, nu, nv) {   // le normali sulla cucitura del giro vengono mediate: nessuna riga visibile
  const n = g.attributes.normal; if (!n) return;
  for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
}
function l4Grid(P, U, nu, nv) {   // indici di una griglia (nu+1) x (nv+1)
  const I = [], w = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = j * w + i; I.push(p, p + w, p + 1, p + 1, p + w, p + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); l4Seam(g, nu, nv); return g;
}
function l4CloakGeo(nu, nv) {   // mantello cencioso: pieghe profonde, squarcio nero sul davanti, orlo a lunghi brandelli
  const P = [], U = [], C = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = i / nu * 6.2832, t = j / nv, y0 = 0.36 - 0.35 * Math.min(1, l4Strip(a) * (0.75 + 0.35 * Math.sin(4 * a + 2))), y = y0 + t * (0.66 - y0);
    const f = Math.sqrt(Math.abs(Math.sin(6.5 * a + 1.4 * Math.sin(2 * a) + 1.1 * Math.sin(t * 4)))) - 0.65, f2 = Math.sin(21 * a + 3 * Math.sin(t * 5 + a));
    const da = Math.min(a, 6.2832 - a), slit = l4Sm(0.1, 0, da - 0.2 * Math.sin(3.14 * t) - 0.04 * Math.sin(t * 37 + a)) * l4Sm(0.1, 0.35, t) * (1 - l4Sm(0.92, 1, t));
    const r = (l4Prof(t) + (f * 0.07 + f2 * 0.008) * (1 - 0.6 * t)) * (1 - 0.3 * slit);
    P.push(Math.sin(a) * r, y, Math.cos(a) * r * 0.78 + 0.09 * t * t * t); U.push(i / nu * 2, t);
    const k = Math.max(0.2, 1 + f * 1.5 + f2 * 0.15) * (1 - 0.97 * slit); C.push(k, k * 1.04, k);
  }
  const g = l4Grid(P, U, nu, nv); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
function l4RagGeo() {   // lunghe strisce strappate che pendono dalle spalle e dai fianchi
  const P = [], U = [], I = [], R = hwRng(91);
  for (let k = 0; k < 16; k++) {
    const a = 0.55 + k / 16 * 5.2 + R() * 0.2, t = 0.25 + R() * 0.55, r0 = l4Prof(t) + 0.008, L = 0.18 + R() * 0.22, w = 0.012 + R() * 0.022, ph = R() * 6, b = P.length / 3, y0 = 0.1 + t * 0.56;
    for (let j = 0; j <= 14; j++) {
      const q = j / 14, r = r0 + 0.1 * q * q * (0.4 + Math.abs(Math.sin(a))), an = a + 0.12 * Math.sin(q * 5 + ph) * q, hw = w * (1 - q) * (0.7 + 0.3 * Math.sin(q * 19 + ph));
      for (const d of [-1, 1]) { P.push(Math.sin(an) * r + Math.cos(an) * hw * d, Math.max(0.01, y0 - L * q), (Math.cos(an) * r - Math.sin(an) * hw * d) * 0.78 + 0.09 * t * t * t); U.push(k * 0.13 + d * 0.06, t * (1 - q)); }
    }
    for (let j = 0; j < 14; j++) { const p = b + j * 2; I.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function l4HoodGeo(nu, nv) {   // cappuccio a punta che ricade in avanti, con pieghe e orlo strappato; il volto e NERO PERFETTO
  const g = new THREE.SphereGeometry(1, nu, nv), p = g.attributes.position, col = new Float32Array(p.count * 3), s = 0.092;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const an = Math.atan2(x, z), y1 = y;
    const fw = l4Sm(0.22, 0.75, z) * l4Sm(-0.55, -0.05, y) * (1 - l4Sm(0.5, 0.98, y)) * (1 - l4Sm(0.5, 1.0, Math.abs(x)));
    z *= 1 - 0.6 * fw; x *= 1 - 0.26 * fw;
    if (y > 0) y = y * 1.5 + y * y * 0.6; if (y > 0.08) z += y * 0.48;
    if (z > 0.6 && y > 0.7) y -= (z - 0.6) * 0.45;
    if (y < 0) { const k = 1 + 0.95 * Math.pow(-y, 0.9); x *= k; z *= k; y *= 1.1; }
    const fo = Math.sqrt(Math.abs(Math.sin(5.5 * an + 1.5 * Math.sin(y1 * 3)))) - 0.65, m = 1 + fo * 0.16 * (1 - fw); x *= m; z *= m;
    if (y1 < -0.55) y -= l4Strip(an) * 1.4 * (-y1 - 0.55);
    p.setXYZ(i, x * s, y * s, z * s * 1.05);
    const c = (1 - l4Sm(0.12, 0.6, fw)) * Math.max(0.3, 1 + fo * 1.3); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); l4Seam(g, nu, nv); return g;
}
function l4SleeveGeo(path, nu, nv, tatter) {   // manica: tubo lungo il percorso, si allarga al polso e finisce a brandelli
  const P = [], U = [], V3 = THREE.Vector3;
  for (let j = 0; j <= nv; j++) {
    const t = j / nv, s = t * (path.length - 1), k = Math.min(path.length - 2, s | 0), f = s - k, A = path[k], B = path[k + 1];
    const c = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f], tg = new V3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize();
    const n = new V3().crossVectors(tg, Math.abs(tg.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0)).normalize(), b = new V3().crossVectors(tg, n);
    for (let i = 0; i <= nu; i++) {
      const a = i / nu * 6.2832, r = 0.024 + 0.026 * l4Sm(0.45, 0.9, t) + 0.006 * Math.sin(5 * a + t * 5), back = tatter * l4Strip(a) * 0.1 * l4Sm(0.7, 1, t);
      P.push(c[0] + (n.x * Math.cos(a) + b.x * Math.sin(a)) * r - tg.x * back, c[1] + (n.y * Math.cos(a) + b.y * Math.sin(a)) * r - tg.y * back, c[2] + (n.z * Math.cos(a) + b.z * Math.sin(a)) * r - tg.z * back); U.push(i / nu * 2, 0.15 + t * 0.35);
    }
  }
  return l4Grid(P, U, nu, nv);
}
function l4BoneShade(x, y, z) { return 0.82 + 0.16 * Math.sin(x * 310 + 2 * Math.sin(y * 270)) * Math.sin(z * 290 + 1.7 * Math.sin(x * 240)) + 0.05 * Math.sin(y * 90); }   // grana e macchie dell'osso
/* ---------- mano scheletrica articolata: una sola mesh con scheletro, ogni falange si piega ---------- */
// dita partendo dal lato del pollice (indice, medio, anulare, mignolo, pollice): [x, y della base, lunghezze dei tre segmenti]
const L4_FG = [[0.0165, -0.052, [0.04, 0.026, 0.02]], [0.0045, -0.056, [0.045, 0.03, 0.021]], [-0.008, -0.052, [0.041, 0.028, 0.02]], [-0.0195, -0.045, [0.032, 0.021, 0.018]], [0.017, 0.012, [0.034, 0.029, 0.022]]];
function l4Bone(M, a, b, o) {   // osso: epifisi ingrossate con condili, fusto arcuato, sezione appiattita; serve anche per carpo, cartilagini, tendini e artigli
  const V = THREE.Vector3, A = new V(a[0], a[1], a[2]), d = new V(b[0], b[1], b[2]).sub(A), L = d.length(); d.divideScalar(L);
  const u = new V(0, 0, 1).addScaledVector(d, -d.z).normalize(), w = new V().crossVectors(d, u), seg = M.hi ? o.seg || 22 : 7, rg = M.hi ? o.rg || 28 : 6, base = M.p.length / 3, col = o.col || [0.84, 0.78, 0.62];
  for (let j = 0; j <= rg; j++) {
    const s = j / rg, t = 0.5 * s + 0.25 * (1 - Math.cos(Math.PI * s)), end = Math.min(1, Math.min(t, 1 - t) / (o.cap || 0.09)), cap = Math.sqrt(Math.max(0, end * (2 - end)));
    const e0 = o.ka ? Math.exp(-t * t / 0.018) : 0, e1 = o.kb ? Math.exp(-(1 - t) * (1 - t) / 0.012) : 0, r = o.r * (1 + (o.ka || 0) * e0 + (o.kb || 0) * e1) * cap * (1 - (o.taper || 0) * t);
    const z = -(o.bow || 0) * Math.sin(Math.PI * t) + (o.hook || 0) * t * t, grime = 0.8 * Math.max(e0, e1);
    for (let i = 0; i < seg; i++) {
      const an = i / seg * 6.2832, cs = Math.cos(an), sn = Math.sin(an), m = r * (1 - 0.24 * e1 * Math.pow(sn * sn, 3) + 0.12 * Math.pow(Math.max(0, -sn), 6) + (o.lump || 0) * Math.sin(3 * an + 7 * t + a[0] * 900));
      const p = A.clone().addScaledVector(d, t * L).addScaledVector(w, cs * m).addScaledVector(u, sn * m * 0.86 + z), g = l4BoneShade(p.x, p.y, p.z) * (Math.abs(Math.sin(p.x * 1300 + 2.5 * Math.sin(p.y * 520))) < 0.07 ? 0.72 : 1);
      M.p.push(p.x, p.y, p.z); [0.34, 0.23, 0.13].forEach((dk, k) => M.c.push((col[k] + (dk - col[k]) * grime) * g)); M.s.push(o.bi || 0, 0, 0, 0); M.w.push(1, 0, 0, 0);
    }
  }
  for (let j = 0; j < rg; j++) for (let i = 0; i < seg; i++) { const p = base + j * seg + i, q = base + j * seg + (i + 1) % seg; M.i.push(p, p + seg, q, q, p + seg, q + seg); }
}
function l4HandGeo(hi) {
  const M = { p: [], c: [], i: [], s: [], w: [], hi }, joint = [0.5, 0.4, 0.27], dry = [0.3, 0.2, 0.12];
  l4Bone(M, [0.0085, 0.125, 0], [0.008, 0.027, 0], { r: 0.0064, kb: 0.95, bow: 0.003 }); l4Bone(M, [-0.009, 0.125, 0], [-0.009, 0.029, 0], { r: 0.005, kb: 0.6, bow: -0.001 });   // radio e ulna
  for (const [x, y] of [[0.013, 0.022], [0.002, 0.023], [-0.009, 0.022], [-0.016, 0.019], [0.015, 0.009], [0.004, 0.01], [-0.006, 0.01], [-0.015, 0.008]]) l4Bone(M, [x, y + 0.0068, 14 * x * x], [x * 1.05, y - 0.0068, 14 * x * x], { r: 0.0062, cap: 0.5, lump: 0.16, rg: 14, seg: 18, col: [0.72, 0.64, 0.48] });   // otto ossa del carpo ad arco
  L4_FG.forEach(([x, y, len], f) => {
    const th = f === 4;
    if (!th) { l4Bone(M, [x * 0.6, 0.008, 10 * x * x], [x, y + 0.001, 0], { r: 0.0042, ka: 0.8, kb: 0.9, bow: 0.0045 }); l4Bone(M, [x * 0.4, 0.045, -0.008], [x, y, -0.0075], { r: 0.001, bow: 0.002, col: dry, seg: 7, rg: 14 }); }   // metacarpo e tendine secco
    let py = y;
    for (let s = 0; s < 3; s++) {
      const r = (th ? [0.0052, 0.0047, 0.0037] : [0.0043, 0.0036, 0.003])[s], bi = 1 + f * 3 + s;
      l4Bone(M, [x, py + r * 0.7, 0], [x, py - r * 0.7, 0], { r: r * 1.12, cap: 0.5, col: joint, bi, rg: 10, seg: 14 });
      l4Bone(M, [x, py - 0.0012, 0], [x, py - len[s] + 0.0012, 0], { r, ka: 0.68, kb: s < 2 ? 0.55 : 0.2, bow: 0.0016, bi });
      py -= len[s];
    }
    l4Bone(M, [x, py + 0.003, 0], [x, py - 0.019, 0], { r: 0.0029, taper: 0.94, hook: 0.0042, cap: 0.04, col: [0.2, 0.14, 0.09], bi: 3 + f * 3 });   // artiglio
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(M.c, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(M.s, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(M.w, 4)); g.setIndex(M.i); g.computeVertexNormals(); return g;
}
function l4HandRig(geo, mat) {
  const mesh = new THREE.SkinnedMesh(geo, mat), root = new THREE.Bone(), bones = [root], F = []; mesh.add(root);
  for (const [x, y, len] of L4_FG) { let par = root; const chain = []; for (let s = 0; s < 3; s++) { const b = new THREE.Bone(); b.position.set(s ? 0 : x, s ? -len[s - 1] : y, 0); par.add(b); bones.push(b); chain.push(b); par = b; } F.push(chain); }
  mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); return { mesh, F };
}
// pose: flessione dei tre segmenti e apertura laterale, a riposo e a pugno chiuso
const L4_REST = [[0.16, 0.28, 0.24, 0.13], [0.3, 0.45, 0.3, 0.02], [0.42, 0.55, 0.36, -0.09], [0.52, 0.62, 0.4, -0.2]];
const L4_FIST = [[1, 1.25, 0.8, 0.02], [1.45, 1.6, 1.1, 0], [1.5, 1.65, 1.1, -0.03], [1.55, 1.65, 1.1, -0.07]];
function l4HandPose(F, ez, charging, t) {   // prima le dita si chiudono, poi l'indice si solleva e si tende
  const mix = (a, b, k) => a + (b - a) * k, fist = l4Sm(0, 0.6, ez), lift = l4Sm(0.4, 1, ez);
  for (let f = 0; f < 4; f++) for (let s = 0; s < 3; s++) {
    let v = mix(L4_REST[f][s], L4_FIST[f][s], fist) + 0.08 * (1 - fist) * Math.sin(t * 1.6 + f * 0.8 + s * 0.4) + (charging && f ? 0.035 * Math.sin(t * 31 + f * 2) : 0);
    if (!f) v = mix(v, [-0.08, 0.02, 0.04][s], lift);
    F[f][s].rotation.x = -v; if (!s) F[f][s].rotation.z = mix(L4_REST[f][3], L4_FIST[f][3], fist);
  }
  [[0.25, 0.65, 0.62, 0.2], [0.2, 0.25, -0.05, -0.75], [0.22, 0.35, 0, -0.25]].forEach((p, s) => F[4][s].rotation.set(-mix(p[0], p[1], fist), 0, mix(p[2], p[3], fist)));   // pollice che si ripiega sulle dita
}
function l4HandQuat(d, palm) {   // orienta la mano: d = direzione delle dita, palm = dove guarda il palmo
  const Y = d.clone().negate().normalize(), Z = palm.clone().addScaledVector(Y, -palm.dot(Y)).normalize(), X = new THREE.Vector3().crossVectors(Y, Z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}
const L4_TIP = [0, -0.039, 0.0042];   // punta dell'artiglio dell'indice, nel sistema dell'ultima falange
function l4WraithTex() {   // stoffa marcia: creste chiare e solchi neri, muffa, strappi e sfilacciature
  const n = 512, c = l4Cv(n), g = c.getContext('2d'), R = hwRng(4242), gr = g.createLinearGradient(0, 0, 0, n);
  gr.addColorStop(0, '#2a353a'); gr.addColorStop(0.45, '#161e24'); gr.addColorStop(1, '#06080b'); g.fillStyle = gr; g.fillRect(0, 0, n, n);
  const wrap = draw => { for (const dx of [-n, 0, n]) draw(dx); };
  const fold = (col, w) => { const x = R() * n, y = R() * n * 0.4, b = (R() - 0.5) * 70; g.strokeStyle = col; g.lineWidth = w; wrap(dx => { g.beginPath(); g.moveTo(x + dx, y); g.bezierCurveTo(x + dx + b, n * 0.45, x + dx - b, n * 0.7, x + dx + b * 0.5, n); g.stroke(); }); };
  for (let i = 0; i < 40; i++) fold('rgba(0,0,0,' + (0.25 + R() * 0.4) + ')', 5 + R() * 18);
  for (let i = 0; i < 55; i++) fold('rgba(132,156,146,' + (0.05 + R() * 0.17) + ')', 1 + R() * 5);
  for (let i = 0; i < 1400; i++) { g.fillStyle = R() < 0.6 ? 'rgba(0,0,0,0.3)' : 'rgba(110,130,110,0.13)'; g.fillRect(R() * n, R() * n, 1 + R() * 3, 2 + R() * 9); }
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (let i = 0; i < 46; i++) { const x = R() * n, y = n * (0.42 + 0.58 * Math.sqrt(R())), rx = 2 + R() * 9, ry = rx * (1.5 + R() * 3), J = []; for (let j = 0; j < 11; j++) J.push(0.35 + R()); wrap(dx => { g.beginPath(); J.forEach((q, j) => g.lineTo(x + dx + Math.cos(j * 0.571) * rx * q, y + Math.sin(j * 0.571) * ry * q)); g.fill(); }); }
  for (let i = 0; i < 70; i++) { const x = R() * n, h = 30 + R() * 130, w = 2 + R() * 6; wrap(dx => { g.beginPath(); g.moveTo(x + dx - w, n); g.lineTo(x + dx, n - h); g.lineTo(x + dx + w, n); g.fill(); }); }
  g.globalCompositeOperation = 'source-over'; return c;
}
function l4TendrilTex() {   // volute di fumo arricciate
  const n = 256, c = l4Cv(n), g = c.getContext('2d'), R = hwRng(77); g.lineCap = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 16;
  for (let i = 0; i < 11; i++) {
    let x = n / 2 + (R() - 0.5) * 70, y = n / 2 + (R() - 0.5) * 70, an = R() * 6.28; const turn = (R() - 0.5) * 0.5;
    for (let q = 0; q < 22; q++) { const nx = x + Math.cos(an) * 4.3, ny = y + Math.sin(an) * 4.3, k = 1 - q / 22; g.strokeStyle = 'rgba(255,255,255,' + 0.32 * k + ')'; g.lineWidth = 10 * k + 1; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; an += turn * (1 + q * 0.08); }
  }
  return c;
}
function l4SpiralTex() {   // spirale bianca su fondo trasparente (due eliche): avvolta attorno al cilindro del raggio
  const n = 256, c = l4Cv(n), g = c.getContext('2d'); g.lineCap = 'round';
  for (const off of [0, 128]) for (const sh of [-n, 0, n]) { g.strokeStyle = 'rgba(255,255,255,0.95)'; g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 8; g.lineWidth = 11; g.beginPath(); g.moveTo(-n, off + sh - n); g.lineTo(2 * n, off + sh + 2 * n); g.stroke(); }
  return c;
}
function l4DotTex(white) {   // pallino morbido per le particelle (bianco luminoso o nero)
  const n = 64, c = l4Cv(n), g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, white ? 'rgba(255,255,255,1)' : 'rgba(0,0,0,1)'); gr.addColorStop(0.45, white ? 'rgba(235,240,255,0.55)' : 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); return c;
}
function l4Flutter(mat, U, mode, ghost) {   // brezza e lembi: onde che corrono attorno al mantello, brezza lenta che cambia direzione, trascinamento del moto, torsione nelle curve; ghost = bordo luminoso e traslucido
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = L4.T; sh.uniforms.uDrag = U.drag; sh.uniforms.uTurn = U.turn; sh.uniforms.uMode = { value: mode };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uDrag; uniform float uTurn; uniform float uMode;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      float wH = uMode < 0.5 ? pow(1.0 - clamp(uv.y, 0.0, 1.0), 1.5) : 0.15 * smoothstep(0.30, 0.5, uv.y);
      float ang = atan(position.x, position.z);
      float k1 = sin(ang * 3.0 - uTime * 1.25 + position.y * 5.0), k2 = sin(ang * 5.0 + uTime * 0.85 + position.y * 3.0 + 1.7), k3 = sin(ang * 2.0 - uTime * 0.6);
      float breeze = k1 * 0.5 + k2 * 0.3 + k3 * 0.2;
      vec2 rad = normalize(position.xz + vec2(0.0001, 0.0));
      vec3 off = vec3(rad.x, 0.0, rad.y) * breeze * 0.034 * (0.22 + wH);
      off.y += sin(ang * 4.0 + uTime * 1.1) * 0.012 * wH;
      off += vec3(sin(uTime * 0.31), 0.0, cos(uTime * 0.23)) * 0.045 * wH * (0.6 + 0.4 * k1);
      off += uDrag * wH * (0.55 + 0.45 * sin(ang * 3.0 + uTime * 1.7));
      off.y -= length(uDrag) * wH * 0.3;
      transformed += off;
      float ta = uTurn * wH; transformed.xz = mat2(cos(ta), -sin(ta), sin(ta), cos(ta)) * transformed.xz;`);
    if (ghost) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `
      float fr = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 2.0);
      gl_FragColor.rgb += vec3(0.11, 0.18, 0.22) * fr * 0.8;
      gl_FragColor.a = clamp(gl_FragColor.a * (0.78 + 0.6 * fr), 0.0, 1.0);
      #include <dithering_fragment>`);
  };
  mat.customProgramCacheKey = () => 'l4flutter' + mode + (ghost ? 'g' : '');
}
function l4WraithParts() {   // tutto si costruisce una volta sola e si condivide tra gli spettri (si prepara durante la schermata di caricamento del piano 4)
  if (L4.wp) return L4.wp;
  const tex = hwTex(l4WraithTex()), base = { map: tex, transparent: true, roughness: 0.85, metalness: 0, depthWrite: false, emissive: 0x070d14, emissiveIntensity: 0.5 };
  const sR = [[0, 0, 0], [0.035, -0.08, 0.04], [0.035, -0.15, 0.12], [0.02, -0.19, 0.17]];
  const beam = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true); beam.rotateX(Math.PI / 2); beam.translate(0, 0, 0.5);   // cilindro lungo l'asse z, da 0 a 1
  return (L4.wp = {
    cloak: [l4CloakGeo(L4W.cu, L4W.cv), l4CloakGeo(L4W.lu, L4W.lv)], hood: [l4HoodGeo(L4W.hu, L4W.hv), l4HoodGeo(30, 22)],
    sleeveR: [l4SleeveGeo(sR, 60, 60, 0.75), l4SleeveGeo(sR, 14, 12, 0.75)],
    hand: [l4HandGeo(true), l4HandGeo(false)],
    frontMat: new THREE.MeshStandardMaterial(Object.assign({ side: THREE.FrontSide, vertexColors: true, opacity: 0.97 }, base)), backMat: new THREE.MeshStandardMaterial(Object.assign({ side: THREE.BackSide, vertexColors: true, opacity: 0.85 }, base)), sleeveMat: new THREE.MeshStandardMaterial(Object.assign({ side: THREE.DoubleSide, opacity: 0.9 }, base)),
    hoodMat: new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.FrontSide }), boneMat: new THREE.MeshStandardMaterial({ skinning: true, vertexColors: true, roughness: 0.4, metalness: 0.05, side: THREE.DoubleSide, emissive: 0x1c2230, emissiveIntensity: 0.5 }),
    voidG: new THREE.SphereGeometry(1, 20, 14), voidM: new THREE.MeshBasicMaterial({ color: 0x000000 }), beam,
    spiral: hwTex(l4SpiralTex()), rag: l4RagGeo(), tendril: new THREE.CanvasTexture(l4TendrilTex()), dotW: new THREE.CanvasTexture(l4DotTex(true)), dotB: new THREE.CanvasTexture(l4DotTex(false))
  });
}
function l4WraithFx(m, P) {   // raggio nero con spirale bianca + particelle: si crea la prima volta che lo spettro attacca
  const g = new THREE.Group(), core = new THREE.Mesh(P.beam, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.97, depthWrite: false })), aura = new THREE.Mesh(P.beam, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
  const st = P.spiral.clone(); st.needsUpdate = true; st.wrapS = st.wrapT = THREE.RepeatWrapping;
  const spiral = new THREE.Mesh(P.beam, new THREE.MeshBasicMaterial({ map: st, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  const tipB = new THREE.Sprite(new THREE.SpriteMaterial({ map: P.dotB, transparent: true, opacity: 0, depthWrite: false })), tipW = new THREE.Sprite(new THREE.SpriteMaterial({ map: P.dotW, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })), hitB = new THREE.Sprite(new THREE.SpriteMaterial({ map: P.dotB, transparent: true, opacity: 0, depthWrite: false })), hitW = new THREE.Sprite(new THREE.SpriteMaterial({ map: P.dotW, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.add(core, aura, spiral, tipB, tipW, hitB, hitW); const parts = [];
  for (let i = 0; i < 44; i++) { const white = i % 2 === 0, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: white ? P.dotW : P.dotB, transparent: true, opacity: 0, depthWrite: false, blending: white ? THREE.AdditiveBlending : THREE.NormalBlending })); sp.visible = false; g.add(sp); parts.push({ sp, white, age: 9, max: 1, mode: i < 28 ? 'b' : i < 36 ? 'c' : 'i', a: 0, r: 0, s: 0, vx: 0, vy: 0, vz: 0 }); }
  g.children.forEach(o => { o.renderOrder = 5; }); g.visible = false; m.add(g); return { g, core, aura, spiral, st, tipB, tipW, hitB, hitW, parts, len: 1, t: 0 };
}
function t3Wraith(e) {
  const P = l4WraithParts(), g = new THREE.Group(), u = g.userData, v = (e.v | 0) % 5, ph = hwHash(e.x * 10, e.y * 10, 71) * 6.28, U = { drag: { value: new THREE.Vector3() }, turn: { value: 0 } };
  const tint = [[1, 1, 1], [1.15, 0.95, 1.2], [0.9, 1.15, 1], [1.2, 1, 0.9], [0.95, 1.05, 1.25]][v] || [1, 1, 1], cF = P.frontMat.clone(), cB = P.backMat.clone(), sm = P.sleeveMat.clone(), hm = P.hoodMat.clone();
  for (const mt of [cF, cB, sm, hm]) mt.color.setRGB(tint[0], tint[1], tint[2]);
  l4Flutter(cF, U, 0, true); l4Flutter(cB, U, 0, true); l4Flutter(sm, U, 1, true);
  cB.color.multiplyScalar(0.4); const rm = P.sleeveMat.clone(); rm.color.copy(sm.color); l4Flutter(rm, U, 0, true);
  const bd = new THREE.Group(); g.add(bd);
  const cloakB = new THREE.Mesh(P.cloak[0], cB), cloakF = new THREE.Mesh(P.cloak[0], cF), hood = new THREE.Mesh(P.hood[0], hm); cloakB.renderOrder = 1; cloakF.renderOrder = 2; hood.position.set(0, 0.745, 0.045); bd.add(cloakB, cloakF, hood);   // prima il retro e poi il davanti: la trasparenza del tessuto viene pulita
  const face = new THREE.Mesh(P.voidG, P.voidM); face.position.set(0, 0.735, 0.062); face.scale.set(0.058, 0.082, 0.045); bd.add(face);   // dentro il cappuccio c'e solo nero: niente occhi, niente volto
  const aR = new THREE.Group(); aR.position.set(0.13, 0.56, 0.04); bd.add(aR);
  const sleeveR = new THREE.Mesh(P.sleeveR[0], sm); aR.add(sleeveR); const rags = new THREE.Mesh(P.rag, rm); sleeveR.renderOrder = rags.renderOrder = 3; bd.add(rags);
  const dN = new THREE.Vector3(-0.015, -0.04, 0.05).normalize(), bm = P.boneMat.clone(), rig = l4HandRig(P.hand[0], bm), hand = rig.mesh;   // la mano destra esce dalla manica e resta sempre visibile (l'unica che si vede)
  hand.position.set(0.02 + dN.x * 0.02, -0.19 + dN.y * 0.02, 0.17 + dN.z * 0.02); hand.scale.setScalar(1.15); aR.add(hand);
  const smoke = [], tx = T3.smokeTex || (typeof SH !== 'undefined' && SH.smoke ? (T3.smokeTex = new THREE.CanvasTexture(SH.smoke)) : null);
  for (let i = 0; tx && i < 14; i++) {   // volute nere e foschia bluastra intorno all'orlo e alle spalle
    const dark = i % 2 === 0, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dark ? P.tendril : tx, color: dark ? 0x010205 : 0x4a5a76, transparent: true, opacity: 0, depthWrite: false })); sp.renderOrder = 4;
    sp.userData = { a: i * 0.9 + ph, r: 0.13 + (i % 4) * 0.05, s: 0.24 + (i % 3) * 0.1, y: i > 11 ? 0.5 : 0.02, o: dark ? 0.7 : 0.18 }; bd.add(sp); smoke.push(sp);
  }
  e.bp = true;   // niente pozza di sangue: e uno spettro
  g.scale.setScalar(0.92 + hwHash(e.x * 10, e.y * 10, 72) * 0.2);
  if (typeof SH !== 'undefined' && !SH.sparkK) SH.sparkK = SH.sparkB || SH.bullet;   // il raggio nero ('K') usa le scintille del 2D se si ripiega sul 2D
  Object.assign(u, { ghost: true, bd, cloakB, cloakF, hood, sleeveR, aR, hand, F: rig.F, skel: hand.skeleton, mats: [[cF, 0.97], [cB, 0.85], [sm, 0.9], [hm, 1], [bm, 1], [rm, 0.9]], smoke, U, P, ph, sc: g.scale.x, spd: 0, px: e.x, py: e.y, hd: 0, dt: 0, hi: true, raise: 0, turn: 0, dg: { x: 0, z: 0 }, dv: { x: 0, z: 0 }, fx: null, anim: t3AnimWraith });
  return g;
}
function t3AnimWraith(m, e, mv, d2) {
  const u = m.userData, dt = Math.min(T3.dt || 0.016, 0.05), t = tNow + u.ph, P = u.P, V = THREE.Vector3; mv = mv || 0;
  const hi = d2 < 144, k0 = hi ? 0 : 1;   // da vicino il modello dettagliato, da lontano quello leggero
  if (hi !== u.hi) { u.hi = hi; u.cloakB.geometry = u.cloakF.geometry = P.cloak[k0]; u.hood.geometry = P.hood[k0]; u.sleeveR.geometry = P.sleeveR[k0]; u.hand.geometry = P.hand[k0]; }
  // ---- andatura: scivola con inerzia (la posizione segue il gioco con un ritardo morbido)
  if (u.sx === undefined || Math.hypot(m.position.x - u.sx, m.position.z - u.sz) > 3) { u.sx = m.position.x; u.sz = m.position.z; u.vx = u.vz = 0; }
  const k = 1 - Math.exp(-dt * 6), nx = u.sx + (m.position.x - u.sx) * k, nz = u.sz + (m.position.z - u.sz) * k, a = Math.min(1, dt * 8);
  u.vx += ((nx - u.sx) / dt - u.vx) * a; u.vz += ((nz - u.sz) / dt - u.vz) * a; u.sx = nx; u.sz = nz; m.position.x = nx; m.position.z = nz;
  const yaw0 = m.rotation.y; let da = u.hd - yaw0; da = Math.atan2(Math.sin(da), Math.cos(da)); m.rotation.y += Math.max(-3.2 * dt, Math.min(3.2 * dt, da * Math.min(1, dt * 5)));   // si volta con calma
  u.turn += ((m.rotation.y - yaw0) / dt - u.turn) * Math.min(1, dt * 6);
  const cy = Math.cos(m.rotation.y), sy = Math.sin(m.rotation.y), lx = u.vx * cy - u.vz * sy, lz = u.vx * sy + u.vz * cy, spd = Math.hypot(lx, lz), sp1 = Math.min(1, spd / 2.2);
  // ---- lembi: molla che trascina il mantello in senso opposto al moto (con ritardo e rimbalzo); la brezza e nel vertex shader
  let tx = -lx * 0.1, tz = -lz * 0.1; const tl = Math.hypot(tx, tz); if (tl > 0.26) { tx *= 0.26 / tl; tz *= 0.26 / tl; }
  u.dv.x += ((tx - u.dg.x) * 30 - u.dv.x * 5.5) * dt; u.dv.z += ((tz - u.dg.z) * 30 - u.dv.z * 5.5) * dt; u.dg.x += u.dv.x * dt; u.dg.z += u.dv.z * dt;
  u.U.drag.value.set(u.dg.x, 0, u.dg.z); u.U.turn.value = Math.max(-0.5, Math.min(0.5, u.turn * 0.06));
  // ---- fumo
  for (const s of u.smoke) { const d = s.userData, p = (t * 0.25 + d.a) % 1; s.position.set(Math.cos(d.a + t * 0.3) * d.r - u.dg.x * 2, d.y + p * 0.26, Math.sin(d.a + t * 0.3) * d.r * 0.8 - u.dg.z * 2); s.scale.setScalar(d.s * (0.7 + p * 0.8)); s.material.opacity = (e.alive ? 1 : 0.35) * d.o * Math.sin(p * Math.PI); s.material.rotation = d.a + Math.sin(t * 0.5 + d.a) * 1.3; }
  if (!e.alive) {   // da morto si dissolve: sale un poco e svanisce
    u.dt += dt; const f = Math.min(1, u.dt / 1.8); for (const [mt, b] of u.mats) { mt.transparent = true; mt.opacity = b * (1 - f); } u.bd.position.y += dt * 0.25; if (u.fx) u.fx.g.visible = false; if (f >= 1) m.visible = false; return;
  }
  if (u.mats[3][0].transparent) { u.mats[3][0].transparent = false; for (const [mt, b] of u.mats) mt.opacity = b; }   // il cappuccio torna opaco
  // ---- corpo: fluttua piano, si inclina in avanti quando corre, si piega nelle curve
  u.bd.position.y = 0.05 + 0.045 * Math.sin(1.3 * t) + 0.02 * Math.sin(2.9 * t + 1) * (0.4 + sp1) + 0.07 * u.raise;
  u.bd.rotation.x = 0.04 + 0.24 * sp1 + 0.03 * Math.sin(0.9 * t) - 0.2 * u.raise; u.bd.rotation.z = Math.max(-0.22, Math.min(0.22, -u.turn * 0.05)) + Math.sin(1.1 * t) * 0.04;
  const br = 1 + 0.025 * Math.sin(t * 1.7); u.cloakB.scale.set(br, 1 + 0.03 * sp1 * Math.sin(t * 5), br); u.cloakF.scale.copy(u.cloakB.scale);
  // ---- attacco: braccio che si alza, l'indice si tende e punta, parte il raggio
  const bm = typeof beams !== 'undefined' ? beams.find(b => b.e === e && b.col === 'K') : null, charging = e.wind > 0, firing = !!(bm && bm.t > 0), want = charging || firing ? 1 : 0;
  u.raise += (want - u.raise) * Math.min(1, dt * (want ? 4.5 : 3)); const R = u.raise, ez = R * R * (3 - 2 * R);
  u.aR.rotation.x = -0.15 - 0.95 * ez + Math.sin(t * 1.4) * 0.05 * (1 - ez); u.aR.rotation.z = -0.1 - 0.15 * ez;
  const q = l4HandQuat(new V(-0.12, -0.72, 0.68), new V(-0.35, -0.45, -0.82));   // a riposo: dorso in vista, dita socchiuse
  if (ez > 0.001) {   // attacco: l'indice mira al giocatore, palmo in basso
    m.updateMatrixWorld(true); const inv = u.aR.getWorldQuaternion(new THREE.Quaternion()).invert();
    const dirA = u.aR.worldToLocal(new V(player.x, 0.5, player.y)).sub(u.hand.position).normalize(), palm = new V(-0.6, -0.8, 0).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(inv);
    q.slerp(l4HandQuat(dirA, palm), l4Sm(0, 0.85, ez));
  }
  u.hand.quaternion.copy(q); l4HandPose(u.F, ez, charging, t);
  if (ez > 0.12) l4WraithFxUpdate(m, u, e, dt, t, charging, firing, new V(player.x, 0.5, player.y), bm); else if (u.fx && u.fx.g.visible) u.fx.g.visible = false;
}
function l4WraithFxUpdate(m, u, e, dt, t, charging, firing, tgtW, bm) {   // punta dell'indice, raggio, particelle
  const P = u.P, V = THREE.Vector3, F = u.fx || (u.fx = l4WraithFx(m, P)); F.g.visible = true;
  m.updateMatrixWorld(true); u.hand.updateMatrixWorld(true);
  const tipL = m.worldToLocal(u.F[0][2].localToWorld(new V(L4_TIP[0], L4_TIP[1], L4_TIP[2]))), tgtL = m.worldToLocal(tgtW.clone());
  const dir = tgtL.clone().sub(tipL), dist = dir.length(), len = Math.min(14, dist); dir.normalize();
  F.t += dt; const on = firing ? 1 : 0, pulse = 0.85 + 0.15 * Math.sin(t * 40), chg = charging ? Math.min(1, 1 - e.wind / 0.8) : 1;
  const e1 = new V().crossVectors(dir, Math.abs(dir.y) > 0.9 ? new V(1, 0, 0) : new V(0, 1, 0)).normalize(), e2 = new V().crossVectors(dir, e1);
  // raggio: nucleo nero + alone nero + spirale bianca che corre lungo il raggio
  for (const o of [F.core, F.aura, F.spiral]) { o.visible = firing; o.position.copy(tipL); o.quaternion.setFromUnitVectors(new V(0, 0, 1), dir); }
  if (firing) {
    const grow = Math.min(1, (1.1 - bm.t) / 0.12 + 0.05), L = len * grow; F.core.scale.set(0.022 * pulse, 0.022 * pulse, L); F.aura.scale.set(0.05, 0.05, L); F.spiral.scale.set(0.05 * pulse, 0.05 * pulse, L);
    F.st.repeat.set(1, Math.max(1, L * 1.8)); F.st.offset.y -= dt * 3.2; F.spiral.material.opacity = 0.75 + 0.25 * Math.sin(t * 30);
  }
  // sfere sulla punta del dito (nera + bagliore bianco) e sul punto d'impatto
  F.tipB.position.copy(tipL); F.tipW.position.copy(tipL); F.tipB.scale.setScalar(0.1 + 0.1 * chg + 0.05 * on); F.tipW.scale.setScalar(0.05 + 0.05 * chg + 0.04 * on * pulse); F.tipB.material.opacity = 0.85 * chg; F.tipW.material.opacity = 0.5 + 0.4 * on * pulse;
  const hitP = tipL.clone().add(dir.clone().multiplyScalar(len)); F.hitB.position.copy(hitP); F.hitW.position.copy(hitP); F.hitB.scale.setScalar(0.28 * on * pulse + 0.001); F.hitW.scale.setScalar(0.14 * on * pulse + 0.001); F.hitB.material.opacity = 0.7 * on; F.hitW.material.opacity = 0.45 * on;
  // particelle: 'c' si raccolgono sulla punta mentre carica, 'b' girano attorno al raggio, 'i' schizzano dal punto d'impatto
  for (const p of F.parts) {
    const act = p.mode === 'c' ? charging : p.mode === 'b' ? firing : firing;
    p.age += dt; if (p.age >= p.max) {
      if (!act) { p.sp.visible = false; continue; }
      p.age = 0; p.max = 0.45 + Math.random() * 0.5; p.a = Math.random() * 6.28; p.sp.visible = true;
      if (p.mode === 'b') { p.s = Math.random(); p.r = 0.05 + Math.random() * 0.05; }
      else if (p.mode === 'c') { p.r = 0.2 + Math.random() * 0.15; p.vx = Math.random() * 2 - 1; p.vy = Math.random() * 2 - 1; p.vz = Math.random() * 2 - 1; const l = Math.hypot(p.vx, p.vy, p.vz) || 1; p.vx /= l; p.vy /= l; p.vz /= l; }
      else { p.vx = (Math.random() - 0.5) * 0.9; p.vy = (Math.random() - 0.5) * 0.9; p.vz = (Math.random() - 0.5) * 0.9 - 0.2; }
    }
    const u1 = p.age / p.max, fade = Math.sin(Math.PI * u1);
    if (p.mode === 'b') { const A = p.a + p.age * 9, r = p.r + p.age * 0.22; p.sp.position.copy(tipL).addScaledVector(dir, p.s * len).addScaledVector(e1, Math.cos(A) * r).addScaledVector(e2, Math.sin(A) * r); p.sp.scale.setScalar((p.white ? 0.03 : 0.05) * (0.7 + u1)); }
    else if (p.mode === 'c') { const r = p.r * (1 - u1); p.sp.position.set(tipL.x + p.vx * r, tipL.y + p.vy * r, tipL.z + p.vz * r); p.sp.scale.setScalar((p.white ? 0.025 : 0.04) * (0.6 + u1)); }
    else { p.sp.position.set(hitP.x + p.vx * p.age * 0.5 - dir.x * p.age * 0.15, hitP.y + p.vy * p.age * 0.5 - dir.y * p.age * 0.15, hitP.z + p.vz * p.age * 0.5 - dir.z * p.age * 0.15); p.sp.scale.setScalar((p.white ? 0.035 : 0.06) * (1 + u1)); }
    p.sp.material.opacity = (p.white ? 0.9 : 0.8) * fade;
  }
}
function l4Restore() {   // si lascia il piano 4: le luci tornano com'erano
  if (T3.l4orig) { T3.amb.color.setHex(T3.l4orig[0]); T3.hand.color.setHex(T3.l4orig[1]); }
  if (T3.l4R && typeof T3R !== 'undefined') { T3R.make = T3.l4R[0]; T3R.keep = T3.l4R[1]; }
  T3.l4col = false;
}

/* ======================================================================
   Aggiornamento a ogni fotogramma: fiamme, lampadari che oscillano, zone vicine
   ====================================================================== */
function t3Sync4() {
  const t = tNow, px = player.x, py = player.y; L4.T.value = t;   // tempo per i lembi che svolazzano
  for (const c of L4.chunks) {   // zone da 8x8: non si disegnano quelle lontane ne quelle dietro le spalle
    const dx = c.x - px, dz = c.z - py, d2 = dx * dx + dz * dz, v = d2 < L4CFG.view * L4CFG.view && (d2 < 100 || dx * (player.dirX || 0) + dz * (player.dirY || 0) > 0.2 * Math.sqrt(d2));
    if (v !== c.vis) { c.vis = v; for (const m of c.ms) m.visible = v; }
  }
  for (const f of L4.flames) { const d2 = (f.x - px) ** 2 + (f.z - py) ** 2; f.sp.visible = d2 < 400; if (f.sp.visible) { const fl = 0.75 + 0.25 * Math.sin(t * 13 + f.ph) * Math.sin(t * 7.3 + f.ph * 1.7); f.sp.material.opacity = f.op * fl; } }
  for (const l of L4.pulse) { const f = 0.7 + 0.3 * Math.sin(t * 11 + l.sd) * Math.sin(t * 5.3 + l.sd); l.sp.material.opacity = l.op * f; l.sp.scale.setScalar(l.sp0 * (0.92 + 0.12 * f)); }
  for (const c of chands) {   // lampadari: oscillano piano e la fiamma sfarfalla
    const m = T3.prop.get(c); if (!m || !m.userData.chand4) continue; const u = m.userData, f = 0.8 + 0.2 * Math.sin(t * 11 + u.sd) * Math.sin(t * 6.3 + u.sd * 2);
    m.rotation.z = Math.sin(t * 0.8 + u.sd) * 0.05; m.rotation.x = Math.cos(t * 0.6 + u.sd) * 0.04; u.halo.material.opacity = u.hop * f;
  }
}
;
/* ============ parte: level4-hd ============ */
// Piano 4 "stile Unity": torce, candele, stendardi, finestre, colonne, catene, lampadari e arredi con materiali PBR. Si carica dopo viewmodel-hd.js.
const L4HD = { geo: {}, done: null };
VMHD_K.stone = { p: [0.85, 0, 0.3], a: 'diffuseColor.rgb*=.62+.5*vn(vObj*30.)+.25*vn(vObj*180.);float crack=1.-smoothstep(0.,.02,abs(vn(vObj*22.)-.5));diffuseColor.rgb*=1.-crack*.45;', r: 'roughnessFactor=.72+.24*vn(vObj*60.);', h: 'vn(vObj*90.)*.0012+vn(vObj*350.)*.0003-crack*.001' };
const l4G = (k, make) => L4HD.geo[k] || (L4HD.geo[k] = make());

function l4hdMat(key) {
  return l4Mat('hd_' + key, () => {
    const k = VMHD_K[key], iron = key === 'iron';
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: k.p[0], metalness: iron ? 0.55 : 0, envMap: VMHD.env || (VMHD.env = vmhdEnv(T3.gl)), envMapIntensity: iron ? 0.5 : 0.15 });
    m.onBeforeCompile = (s) => {
      s.vertexShader = 'varying vec3 vObj;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj=position*.3;');
      s.fragmentShader = VMHD_GLSL + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + k.a)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + k.r + (key === 'flesh' ? 'roughnessFactor+=.4;' : ''))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{float h=(' + k.h + ')*3.*clamp(1.6-length(vViewPosition)*.45,0.,1.);vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),bumpA=cross(sy,normal),bumpB=cross(normal,sx);float det=dot(sx,bumpA);normal=normalize(abs(det)*normal-sign(det)*(dFdx(h)*bumpA+dFdy(h)*bumpB));}');
    };
    m.extensions = { derivatives: true }; m.customProgramCacheKey = () => 'l4hd_' + key; return m;
  });
}
function l4hdSwap(m) { const K = t3PropKit().mat, k = Object.keys(K).find(n => K[n] === m); return /^(wood|iron|bone|flesh|stone|skin)$/.test(k) ? l4hdMat(k) : m; }

/* ---------- fiamma animata (sempre rivolta verso la camera) ---------- */
const L4_FLAME_V = 'varying vec2 u;varying float ph;void main(){u=uv;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);ph=modelMatrix[3].x*7.+modelMatrix[3].z*13.;c.xy+=position.xy;gl_Position=projectionMatrix*c;}';
const L4_FLAME_F = `uniform float uT;varying vec2 u;varying float ph;
float fh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float fn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fh(i),fh(i+vec2(1,0)),f.x),mix(fh(i+vec2(0,1)),fh(i+vec2(1,1)),f.x),f.y);}
void main(){float t=uT*2.4+ph;float n=fn2(vec2(u.x*4.,u.y*3.-t*1.6))*.65+fn2(vec2(u.x*9.,u.y*7.-t*3.))*.35;
float x=(u.x-.5)*2.+(n-.5)*1.1*u.y,w=(1.-u.y)*sqrt(u.y)*1.9;
float a=(1.-smoothstep(w*.35,w+.001,abs(x)))*smoothstep(0.,.12,u.y)*(1.-smoothstep(.55,1.,u.y+(.5-n)*.6));
vec3 col=mix(vec3(.85,.14,.01),vec3(1.,.6,.1),smoothstep(.1,.7,a));col=mix(col,vec3(1.,.96,.75),smoothstep(.45,.9,a*(1.-u.y)));
gl_FragColor=vec4(col*1.2,a);}`;
function l4hdFlame(p, w, h) {
  const mat = l4Mat('hd_flame', () => new THREE.ShaderMaterial({ uniforms: { uT: L4.T }, vertexShader: L4_FLAME_V, fragmentShader: L4_FLAME_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const m = new THREE.Mesh(l4G('f' + w, () => new THREE.PlaneGeometry(w, h).translate(0, h * 0.4, 0)), mat); m.position.set(p[0], p[1], p[2]); return m;
}

/* ---------- costruttore fitto e candele con colature ---------- */
function l4hdPatch(B) {
  const sph = B.sph, tor = B.tor; vmhdPatch(B);
  B.sph = (k, d, p, c, o) => sph(k, d, p, c, Object.assign({}, o, { w: 20, h: 14 }));
  B.tor = (k, d, p, c, o) => tor(k, [d[0], d[1], 8, 28, d[4]], p, c, o);
  B.seg = (k, a, b, ra, rb, c, n, o) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length() || 0.001, e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    B.add(k, vmhdCyl(ra, rb, L), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], c, Object.assign({}, o, { r: [e.x, e.y, e.z] }));
  };
}
function l4hdCandles(B) {
  const K = t3PropKit().mat;
  K.wax = K.wax || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, emissive: 0x6a3a12, emissiveIntensity: 0.3 });
  B.L.wax = B.L.wax || []; B.fl = [];
  B.candle = (p, h, nf) => {
    const x = p[0], y = p[1], z = p[2], r = 0.014, W = '#e6d9b8', o = { ao: false };
    let it; B.lat('wax', [[0, 0], [r * 1.8, 0], [r * 1.5, 0.004], [r * 1.05, 0.01], [r, h * 0.5], [r * 0.96, h * 0.93], [r * 0.85, h], [r * 0.6, h - 0.002], [0, h - 0.006]], p, W, { w: 18, ao: false }); it = B.L.wax[B.L.wax.length - 1];
    for (let i = 0; i < 5; i++) { const a = i * 1.9 + x * 40, L = h * (0.2 + 0.11 * ((i * 3) % 5)), q = [x + Math.cos(a) * r, y + h - L, z + Math.sin(a) * r]; B.seg('wax', [q[0], y + h - 0.003, q[2]], q, 0.0022, 0.0032, W, 6, o); B.sph('wax', [0.0036, 0.005, 0.0036], q, W, o); }
    B.seg('iron', [x, y + h - 0.006, z], [x + 0.002, y + h + 0.012, z], 0.0013, 0.0008, '#0a0806', 5, o);
    if (!nf) { const v = new THREE.Vector3(x, y + h + 0.006, z); if (it && it.m && it.m.isMatrix4) v.set(0, h + 0.006, 0).applyMatrix4(it.m); B.fl.push([v.x, v.y, v.z]); }
  };
}
function l4hdBuilder(seed) { const B = t3PB(hwRng(seed)); l4hdPatch(B); t3Parts(B); l4hdCandles(B); return B; }

/* ---------- stendardo ---------- */
function l4hdBanner() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d'), R = hwRng(77), gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#7a121c'); gr.addColorStop(1, '#33050b'); g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 2600; i++) { g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.22)' : 'rgba(255,120,110,.09)'; g.fillRect(R() * 256, R() * 512, 2, 3 + R() * 12); }
  g.strokeStyle = '#b8903a'; g.lineWidth = 11; g.strokeRect(14, 14, 228, 520); g.lineWidth = 3; g.strokeRect(29, 29, 198, 500);
  g.fillStyle = '#c9a24a';
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 24, 200); g.quadraticCurveTo(128 + s * 70, 120, 128 + s * 98, 160); g.lineTo(128 + s * 84, 215); g.lineTo(128 + s * 68, 190); g.lineTo(128 + s * 54, 232); g.lineTo(128 + s * 40, 208); g.lineTo(128 + s * 22, 238); g.fill(); }
  g.beginPath(); g.arc(128, 205, 34, 0, 6.29); g.fill(); g.fillRect(108, 225, 40, 30);
  g.beginPath(); g.moveTo(94, 165); g.lineTo(92, 122); g.lineTo(111, 145); g.lineTo(128, 112); g.lineTo(145, 145); g.lineTo(164, 122); g.lineTo(162, 165); g.fill();
  g.fillStyle = '#2a060a'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(128 + s * 13, 205, 9, 11, s * 0.3, 0, 6.29); g.fill(); } for (let i = 0; i < 4; i++) g.fillRect(113 + i * 9, 236, 3, 19);
  g.fillStyle = '#c9a24a'; for (const y of [305, 352, 399]) { g.beginPath(); g.moveTo(128, y - 20); g.lineTo(142, y); g.lineTo(128, y + 20); g.lineTo(114, y); g.fill(); }
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, 512);
  for (let x = 0; x <= 256; x += 16) g.lineTo(x, 420 + R() * 80); g.lineTo(256, 512); g.fill();
  for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(R() * 256, 250 + R() * 190, 3 + R() * 8, 5 + R() * 15, R(), 0, 6.29); g.fill(); }
  const geo = new THREE.PlaneGeometry(0.34, 0.62, 20, 36), P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, 0.02 * Math.sin(x * 44) * (0.35 + 0.31 - y)); }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.82, emissive: 0x100203 });
  mat.onBeforeCompile = (s) => { s.uniforms.uT = L4.T; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z+=sin(uT*1.6+position.y*9.+modelMatrix[3].x*5.+modelMatrix[3].z*3.)*.022*(1.-uv.y);'); };
  mat.customProgramCacheKey = () => 'l4hd_banner';
  return { geo, mat };
}

/* ---------- finestra gotica con vetrata piombata, luna e fascio di luce ---------- */
function l4Arch(T, w, h, y0 = 0) { T.moveTo(-w, y0); T.lineTo(-w, h * 0.62); T.quadraticCurveTo(-w, h * 0.87, 0, h); T.quadraticCurveTo(w, h * 0.87, w, h * 0.62); T.lineTo(w, y0); T.lineTo(-w, y0); return T; }
function l4hdWindow() {
  const sh = l4Arch(new THREE.Shape(), 0.135, 0.62); sh.holes.push(l4Arch(new THREE.Path(), 0.092, 0.555, 0.035));
  const frame = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.009, bevelSegments: 3, curveSegments: 20 });
  frame.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(frame.attributes.position.count * 3).fill(0.36), 3));
  const glass = new THREE.ShapeGeometry(l4Arch(new THREE.Shape(), 0.096, 0.562), 20), P = glass.attributes.position, U = glass.attributes.uv;
  for (let i = 0; i < P.count; i++) U.setXY(i, (P.getX(i) + 0.096) / 0.192, P.getY(i) / 0.562);
  return { frame, glass };
}
// mosaico piombato: colora la vetrata e, proiettato, diventa luce con le ombre dei piombi
function l4Mosaic() {
  const c = document.createElement('canvas'); c.width = 192; c.height = 512; const g = c.getContext('2d'), R = hwRng(31);
  g.filter = 'blur(1.5px)';
  for (let y = 0; y < 512; y += 36) for (let x = -18; x < 210; x += 36) { const ox = x + ((y / 36) & 1) * 18; g.fillStyle = ['#8fa8e0', '#b8c8f0', '#7088c8', '#a0b0d8', '#c8b0d8'][(R() * 5) | 0]; g.beginPath(); g.moveTo(ox, y - 18); g.lineTo(ox + 18, y + 18); g.lineTo(ox, y + 54); g.lineTo(ox - 18, y + 18); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 6; g.stroke(); }
  g.fillStyle = '#000'; g.fillRect(92, 0, 9, 512); for (const y of [180, 340]) g.fillRect(0, y, 192, 10);
  g.lineWidth = 16; g.strokeStyle = '#000'; g.strokeRect(0, 0, 192, 512);
  const t = new THREE.CanvasTexture(c); return t;
}
// vista oltre il vetro: tre quinte di montagne e boschi a distanze diverse, sfocate (parallasse vera)
function l4Vista() {
  const m = l4Mosaic();
  return { m, sky: new THREE.ShaderMaterial({ uniforms: { m: { value: m } },
    vertexShader: 'varying vec3 w, n; varying vec2 v; void main(){ v = uv; w = (modelMatrix * vec4(position, 1.)).xyz; n = normalize(mat3(modelMatrix) * vec3(0., 0., 1.)); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
    fragmentShader: 'uniform sampler2D m; varying vec3 w, n; varying vec2 v; float h(float x){ return fract(sin(x * 127.1) * 43758.5); } float q(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h(i), h(i + 1.), f); } void main(){ vec3 d = normalize(w - cameraPosition); float k = max(dot(d, -n), .12); vec3 t = vec3(n.z, 0., -n.x); vec3 c = mix(vec3(.17,.2,.33), vec3(.025,.035,.09), smoothstep(0., .5, d.y)); float D; vec3 p; float s, e; D = 30.; p = w + d * (D / k); s = dot(p, t); e = .5 + D * (.08 + .17 * q(s * .11) + .05 * q(s * .4)); c = mix(c, vec3(.085,.11,.21), smoothstep(D * .014, -D * .014, p.y - e)); D = 12.; p = w + d * (D / k); s = dot(p, t); e = .5 + D * (.01 + .12 * q(s * .33) + .03 * q(s * 2.)); c = mix(c, vec3(.045,.065,.12), smoothstep(D * .016, -D * .016, p.y - e)); D = 4.5; p = w + d * (D / k); s = dot(p, t); e = .5 + D * (-.13 + .16 * q(s * 1.4) + .06 * q(s * 6.)); c = mix(c, vec3(.014,.022,.04), smoothstep(D * .02, -D * .02, p.y - e)); c += vec3(.05,.065,.1) * exp(-abs(d.y - .04) * 16.); vec3 x = texture2D(m, v).rgb; c *= mix(vec3(1.), x * 1.5, .3); gl_FragColor = vec4(mix(vec3(.01), c * 1.25, smoothstep(.05, .3, x.b)), 1.); }' }),
    light: new THREE.MeshBasicMaterial({ map: m, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }) };
}
// finestra solo se oltre il muro non c'e nessun altro ambiente fino al bordo della mappa
function l4Outer(f) {
  let x = Math.floor(f.cx - f.dx * 0.2), y = Math.floor(f.cz - f.dy * 0.2); if (!map[y * N + x]) return false;
  for (; x >= 0 && y >= 0 && x < N && y < N; x -= f.dx, y -= f.dy) if (!map[y * N + x]) return false;
  return true;
}
// la luce della vetrata: ogni punto del vetro viene proiettato fino al pavimento o al primo muro
function l4Light(f, W, mat) {
  const nx = 16, ny = 30, pos = [], uv = [], idx = [], L = [f.dx + 0.35 * f.dy, -0.7, f.dy - 0.35 * f.dx];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    let [x, y, z] = W(-0.092 + 0.184 * i / nx, 0.28 + 0.51 * j / ny, 0.04);
    for (let k = 0; k < 150; k++) { const a = x + L[0] * 0.02, b = y + L[1] * 0.02, c = z + L[2] * 0.02; if (map[Math.floor(c) * N + Math.floor(a)]) break; x = a; y = b; z = c; if (y <= 0.006) { y = 0.006; break; } }
    pos.push(x, y, z); uv.push(i / nx, j / ny); if (i < nx && j < ny) { const q = j * (nx + 1) + i; idx.push(q, q + 1, q + nx + 2, q, q + nx + 2, q + nx + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return new THREE.Mesh(g, mat);
}

/* ---------- pezzi appesi ai muri (x = lungo il muro, y = quota, z = verso la stanza) ---------- */
function l4hdWall(f, C, H, root, tq) {
  try {
    const r = H(0), cell = f.y * N + f.x, IR = '#3a3a44', ST = '#8a8a94', ry = Math.atan2(f.dx, f.dy);
    const ext = f.t !== 3 && H(11) < 0.6 && l4Outer(f); if (f.t !== 3 && !ext && r >= 0.33) return false;
    if (!C.hd) { C.hd = l4hdBuilder((C.x * 131 + C.z * 17) | 0); C.done = new Set(); }
    const B = C.hd, W = (x, y, z) => [f.cx + f.dy * x + f.dx * z, y, f.cz - f.dx * x + f.dy * z];
    const put = (m) => { root.add(m); C.ms.push(m); return m; };
    const mesh = (geo, mat, p) => { const m = new THREE.Mesh(geo, mat); m.position.set(p[0], p[1], p[2]); m.rotation.y = ry; return put(m); };
    const halo = (col, sc, op, p, flick) => { const h = l3Halo(col, sc, op); h.position.set(p[0], p[1], p[2]); root.add(h); if (flick) L4.flames.push({ sp: h, op, ph: H(9) * 6.28, x: p[0], z: p[2] }); };
    const inWall = (fn) => B.in([f.cx, 0, f.cz], [0, ry, 0], null, fn);
    if (f.t === 3) {
      if (C.done.has(cell)) return true; C.done.add(cell);
      inWall(() => {
        B.box('iron', [0.09, 0.17, 0.016], [0, 0.6, 0.009], IR); for (const x of [-0.03, 0.03]) for (const y of [0.54, 0.66]) B.sph('iron', [0.008, 0.008, 0.008], [x, y, 0.018], '#8a847e');
        B.seg('iron', [0, 0.57, 0.012], [0, 0.55, 0.12], 0.012, 0.012, IR); B.seg('iron', [0, 0.55, 0.12], [0, 0.6, 0.17], 0.012, 0.011, IR); B.tor('iron', [0.036, 0.007, 8, 28, 4.6], [0, 0.52, 0.055], IR, { r: [0, 1.5708, 0] });
        B.seg('wood', [0, 0.47, 0.137], [0, 0.72, 0.2], 0.017, 0.028, '#5a381c'); for (let i = 0; i < 4; i++) B.tor('skin', [0.021 + i * 0.0022, 0.0065], [0, 0.51 + i * 0.045, 0.147 + i * 0.011], '#3a2414', { r: [1.33, 0, 0] });
        B.cyl('iron', [0.047, 0.03, 0.055, 12], [0, 0.74, 0.205], IR, { r: [0.24, 0, 0] }); B.tor('iron', [0.047, 0.0065], [0, 0.766, 0.212], '#7a7068', { r: [1.81, 0, 0] });
        for (let i = 0; i < 7; i++) { const a = i * 0.898; B.cone('iron', [0.007, 0.05, 6], [Math.cos(a) * 0.047, 0.79, 0.212 + Math.sin(a) * 0.047], '#5a544e'); }
        B.sph('flesh', [0.035, 0.032, 0.035], [0, 0.772, 0.212], '#1a0e08');
      });
      put(l4hdFlame(W(0, 0.775, 0.215), 0.14, 0.25)); halo(0xff9a40, 0.62, 0.55, W(0, 0.84, 0.22), true);
      const q = tq.get(cell); if (q) { const lp = W(0, 0.72, 0.3); q.lx = lp[0]; q.ly = lp[1]; q.lz = lp[2]; q.lc = new THREE.Color(1, 0.62, 0.28); }
    } else if (ext) {   // finestra, solo sui muri perimetrali
      const w = l4G('window', l4hdWindow), v = l4G('vista', l4Vista);
      mesh(w.frame, l4hdMat('stone'), W(0, 0.23, 0.012)); mesh(w.glass, v.sky, W(0, 0.25, 0.014)); put(l4Light(f, W, v.light));
      inWall(() => { B.box('stone', [0.32, 0.04, 0.095], [0, 0.215, 0.048], '#6a6a74'); });
      halo(0x6f8ae0, 0.6, 0.18, W(0, 0.6, 0.15));
    } else if (r < 0.13) {   // colonna scanalata
      inWall(() => {
        B.box('stone', [0.21, 0.055, 0.21], [0, 0.028, 0.095], '#6a6a74'); B.lat('stone', [[0, 0], [0.095, 0], [0.1, 0.022], [0.072, 0.04], [0.08, 0.058], [0.06, 0.075], [0, 0.075]], [0, 0.055, 0.095], ST, { w: 28 });
        B.cyl('stone', [0.05, 0.058, 0.76, 20], [0, 0.5, 0.095], '#70707c'); for (let i = 0; i < 12; i++) { const a = i * 0.5236; B.seg('stone', [Math.cos(a) * 0.056, 0.13, 0.095 + Math.sin(a) * 0.056], [Math.cos(a) * 0.049, 0.87, 0.095 + Math.sin(a) * 0.049], 0.009, 0.008, ST); }
        B.lat('stone', [[0, 0], [0.055, 0], [0.07, 0.016], [0.058, 0.032], [0.105, 0.078], [0, 0.078]], [0, 0.87, 0.095], ST, { w: 28 }); B.box('stone', [0.23, 0.055, 0.23], [0, 0.973, 0.095], '#6a6a74');
      });
    } else if (r < 0.19) {   // catene con ceppi
      inWall(() => { for (const x of [-0.08, 0.08]) { const n = 16 + (H(3) * 7 | 0); B.box('iron', [0.05, 0.035, 0.012], [x, 0.975, 0.007], IR); for (let i = 0; i < n; i++) B.tor('iron', [0.016, 0.0046], [x, 0.962 - i * 0.026, 0.03], '#5a5650', { r: [0, (i % 2) * 1.5708, 0], s: [1, 1.35, 1] }); B.tor('iron', [0.035, 0.01], [x, 0.93 - n * 0.026, 0.035], IR); } });
    } else if (r < 0.24) {
      const bn = l4G('banner', l4hdBanner); mesh(bn.geo, bn.mat, W(0, 0.615, 0.055));
      inWall(() => { B.seg('iron', [-0.21, 0.94, 0.055], [0.21, 0.94, 0.055], 0.01, 0.01, '#6a5a3a'); for (const x of [-0.21, 0.21]) { B.sph('iron', [0.02, 0.02, 0.02], [x, 0.94, 0.055], '#b8903a'); B.seg('iron', [x * 0.9, 0.94, 0.055], [x * 0.9, 0.97, 0], 0.007, 0.007, IR); } for (const x of [-0.13, 0, 0.13]) B.tor('iron', [0.017, 0.0045], [x, 0.93, 0.055], '#b8903a', { r: [0, 1.5708, 0] }); });
    } else if (r < 0.28) {   // mensola con teschio e candele
      inWall(() => { B.box('wood', [0.36, 0.036, 0.15], [0, 0.5, 0.078], '#4a3018'); for (const x of [-0.13, 0.13]) { B.seg('iron', [x, 0.49, 0.12], [x, 0.4, 0.008], 0.009, 0.009, IR); B.box('iron', [0.028, 0.13, 0.01], [x, 0.43, 0.006], IR); } B.skull([-0.075, 0.57, 0.08], 0.7, [0, 0.35, 0]); B.candle([0.06, 0.518, 0.08], 0.1); B.candle([0.12, 0.518, 0.055], 0.06); });
      for (const p of B.fl.splice(0)) put(l4hdFlame(p, 0.032, 0.07));
      halo(0xffa850, 0.34, 0.6, W(0.08, 0.63, 0.1), true);
    }
    return true;
  } catch (err) { if (!L4HD.err) { L4HD.err = 1; console.error('Dettaglio HD non disponibile, uso quello di prima:', err); } return false; }
}
function l4hdBake(CH, root) {
  for (const C of CH.values()) if (C.hd) { try { for (const p of t3PBake(C.hd, C.hd.R, 1)) { const m = new THREE.Mesh(p.g, l4hdSwap(p.m)); root.add(m); C.ms.push(m); } } catch (err) { console.error('Dettagli HD non creati:', err); } C.hd = null; }
}
{
  const props = t3Props4, chand = t3Chand4;
  t3Props4 = l4hdProps(props, true);
  t3Chand4 = function (c) {
    if (c.v !== 0) { const g = chand(c); g.add(l4hdFlame([0, -0.18, 0], 0.17, 0.27)); return g; }   // braciere: fiamma viva
    try {
      const g = new THREE.Group(), B = l4hdBuilder((c.x * 7919 + c.y * 104729) | 0), IR = '#3a3a44'; g.position.set(c.x, 1.0, c.y);
      for (let i = 0; i < 7; i++) B.tor('iron', [0.014, 0.004], [0, -0.012 - i * 0.024, 0], IR, { r: [0, (i % 2) * 1.5708, 0], s: [1, 1.35, 1] });
      B.tor('iron', [0.15, 0.012], [0, -0.26, 0], IR, { r: [1.5708, 0, 0] }); B.tor('iron', [0.07, 0.008], [0, -0.215, 0], IR, { r: [1.5708, 0, 0] }); B.sph('iron', [0.03, 0.04, 0.03], [0, -0.19, 0], '#6a5a3a');
      for (let i = 0; i < 6; i++) { const a = i * 1.0472, x = Math.cos(a) * 0.15, z = Math.sin(a) * 0.15; B.seg('iron', [0, -0.18, 0], [x, -0.26, z], 0.005, 0.005, IR); B.cyl('iron', [0.026, 0.016, 0.014, 10], [x, -0.247, z], '#6a5a3a'); B.candle([x, -0.242, z], 0.055); }
      for (const p of t3PBake(B, B.R, 1)) g.add(new THREE.Mesh(p.g, l4hdSwap(p.m)));
      for (const p of B.fl) g.add(l4hdFlame(p, 0.032, 0.07));
      const halo = l3Halo(0xffa850, 1.1, 0.5); halo.position.y = -0.18; g.add(halo);
      g.userData.halo = halo; g.userData.hop = 0.5; g.userData.sd = B.R() * 6.28; g.userData.chand4 = true; return g;
    } catch (err) { console.error('Lampadario HD non disponibile:', err); return chand(c); }
  };
}

/* ============ arredi e segni sui muri "stile Unity" anche per i piani 1-3 ============ */
function l4hdProps(orig, candles) {   // stessi arredi: spigoli smussati, curve fitte, materiali PBR, candele con fiamma viva
  return function (q) {
    if (L4HD.dp) return orig.apply(this, arguments);
    const pb = t3PB, parts = t3Parts; let g;
    L4HD.dp = 1;
    t3PB = (R) => { const B = pb(R); l4hdPatch(B); return B; };
    if (candles) t3Parts = (B) => { parts(B); l4hdCandles(B); };
    try { g = orig.apply(this, arguments); } catch (err) { console.error('Arredo HD non disponibile:', err); } finally { t3PB = pb; t3Parts = parts; L4HD.dp = 0; }
    if (!g) return orig.apply(this, arguments);
    g.traverse((o) => { if (o.isMesh) o.material = l4hdSwap(o.material); });
    const c = candles && T3.pg && g.userData.brk && T3.pg[g.userData.brk]; if (c && c.B && c.B.fl) for (const p of c.B.fl) g.add(l4hdFlame(p, 0.032, 0.07));
    return g;
  };
}
const l4hdDone = [];
function l4hdScene() {   // dopo la costruzione del piano: rilievo, lucentezza e riflessi a tutto cio che sta sui muri
  try {
    const env = VMHD.env || (VMHD.env = vmhdEnv(T3.gl)), G = VMHD_GLSL.replace(/\bvObj\b/g, 'vDet').replace(/\bvh\b/g, 'dh').replace(/\bvn\b/g, 'dn');
    T3.scene.traverse((o) => { for (const m of [].concat(o.material || [])) {
      if (!m.isMeshStandardMaterial || m.skinning || (m.userData && m.userData.hdd) || /^(l4hd|vmhd)_/.test(String(m.customProgramCacheKey()))) continue;
      m.userData = m.userData || {};
      if (m.map && m.transparent && m.polygonOffset) {   // segni piatti (sangue, bruciature, scritte): in rilievo e un po' lucidi
        m.userData.hdd = 1; m.bumpMap = m.bumpMap || m.map; m.bumpScale = Math.max(m.bumpScale || 0, 1.4); m.roughness *= 0.65; m.envMap = env; m.envMapIntensity = 0.25; m.needsUpdate = true;
      } else if (m.vertexColors && !m.map && !m.transparent) {   // pezzi applicati ai muri: grana, ammaccature, riflessi
        m.userData.hdd = 1;
        const old = m.onBeforeCompile, key = m.customProgramCacheKey, sig = 'hddet|' + String(old);
        l4hdDone.push([m, old, key]);
        m.onBeforeCompile = (s, r) => {
          if (old) old.call(m, s, r);
          s.vertexShader = 'varying vec3 vDet;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDet=position;');
          s.fragmentShader = G + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.76+.3*dn(vDet*23.)+.18*dn(vDet*95.);')
            .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(.65+.65*dn(vDet*40.)),.05,1.);')
            .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{float h=(dn(vDet*45.)*.003+dn(vDet*170.)*.0008)*clamp(1.6-length(vViewPosition)*.4,0.,1.);vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),bumpA=cross(sy,normal),bumpB=cross(normal,sx);float det=dot(sx,bumpA);normal=normalize(abs(det)*normal-sign(det)*(dFdx(h)*bumpA+dFdy(h)*bumpB));}');
        };
        m.customProgramCacheKey = () => sig; m.extensions = { derivatives: true }; m.envMap = env; m.envMapIntensity = 0.12; m.needsUpdate = true;
      }
    } });
  } catch (err) { console.error('Rifiniture dei muri non applicate:', err); }
}
{
  const swap = l4hdSwap;
  l4hdSwap = function (m) {   // metallo verniciato, plastica, specchi e vetri del piano 2: riflessi d'ambiente
    const K = t3PropKit().mat, k = Object.keys(K).find(n => K[n] === m), e = { paint: 0.3, plastic: 0.22, mirror: 1.1, glass: 0.8 }[k];
    if (e && !m.envMap) { m.envMap = VMHD.env || (VMHD.env = vmhdEnv(T3.gl)); m.envMapIntensity = e; if (k === 'mirror') m.metalness = 0.85; m.needsUpdate = true; }
    return swap(m);
  };
  if (typeof t3Props === 'function') t3Props = l4hdProps(t3Props, true);
  if (typeof t3Props2 === 'function') t3Props2 = l4hdProps(t3Props2, true);
  if (typeof t3Props3 === 'function') t3Props3 = l4hdProps(t3Props3, true);
  if (typeof t3Chand2 === 'function') t3Chand2 = l4hdProps(t3Chand2, false);
  if (typeof t3Chand3 === 'function') t3Chand3 = l4hdProps(t3Chand3, false);
  const chm = t3MChand; t3MChand = function (B) { l4hdPatch(B); return chm(B); };
  const after = (f) => function () { const r = f.apply(this, arguments); l4hdScene(); return r; };
  if (typeof t3Build === 'function') t3Build = after(t3Build);
  if (typeof t3Build2 === 'function') t3Build2 = after(t3Build2);
  if (typeof t3Build3 === 'function') t3Build3 = after(t3Build3);
  if (typeof t3MarkBuild === 'function') { const mk = t3MarkBuild; t3MarkBuild = function () {   // segni dei colpi sui muri: in rilievo
    const V = mk.apply(this, arguments), m = V && V.im && V.im.material;
    if (m && m.isMeshStandardMaterial && m.map) { m.bumpMap = m.map; m.bumpScale = 1.8; m.roughness *= 0.7; m.envMap = VMHD.env || (VMHD.env = vmhdEnv(T3.gl)); m.envMapIntensity = 0.25; m.needsUpdate = true; }
    return V;
  }; }
  const vm = t3VMRender; t3VMRender = function () {   // protezione: se la scheda grafica rifiuta le rifiniture, tornano i muri di prima
    const r = vm.apply(this, arguments);
    if (l4hdDone.length && (T3.gl.info.programs || []).some(p => p.diagnostics && !p.diagnostics.runnable && String(p.cacheKey).indexOf('hddet|') >= 0)) for (const [m, o, k] of l4hdDone.splice(0)) { m.onBeforeCompile = o; m.customProgramCacheKey = k; m.needsUpdate = true; }
    return r;
  };
}
