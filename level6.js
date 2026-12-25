/* CASTEDDISH - 6º livello: FABBRICA TOSSICA (curFloor === 4) in Three.js. Solo grafica: le regole del gioco non cambiano.
   Usa gli attrezzi di level5.js (KIT3). */
(() => {
const K0 = window.KIT3, { tex, panel, std, glow, part, joint, blotch, veins, materials } = K0, TAU = Math.PI * 2, L = { mesh: new Map(), pools: {} };
let HI = false; const hg = {}, rnd = Math.random;
const lumpy = (gm) => { const p = gm.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.11 * Math.sin(x * 91 + y * 53 + 1) * Math.sin(y * 77 + z * 61 + 2) * Math.sin(z * 83 + x * 47 + 3) + 0.035 * Math.sin(x * 260) * Math.sin(y * 240) * Math.sin(z * 250); p.setXYZ(i, x * f, y * f, z * f); } gm.computeVertexNormals(); return gm; };
const hi = (k, base, mk) => (...v) => (HI ? hg[k + v] || (hg[k + v] = mk(...v)) : base(...v));
const cyl = hi('c', K0.cyl, (a, b, h) => lumpy(new THREE.CylinderGeometry(a, b, h, 72, 9))), ball = hi('s', K0.ball, (r) => lumpy(new THREE.SphereGeometry(r, 72, 54))), box = hi('b', K0.box, (x, y, z) => new THREE.BoxGeometry(x, y, z, 7, 7, 7)), cone = hi('k', K0.cone, (r, h) => new THREE.ConeGeometry(r, h, 60, 5));
/* ---------- orrore ---------- */
const face = (p, x, y, z, s, ry) => { const f = joint(p, x, y, z); f.rotation.y = ry || 0; f.rotation.z = rnd() - 0.5; P(f, ball(0.04), L.pale, 0, 0, 0, 0, 0, 0, s, 1.35 * s, 0.6 * s); for (const i of [-1, 1]) P(f, ball(0.01), L.void, i * 0.015 * s, 0.014 * s, 0.022 * s, 0, 0, 0, s, 1.4 * s, 0.6 * s); P(f, ball(0.014), L.void, 0, -0.022 * s, 0.022 * s, 0, 0, 0, s, 1.9 * s, 0.6 * s); };
const chain = (p, x, y, z, n) => { for (let i = 0; i < n; i++) ring(p, 0.017, 0.0045, L.rusty, x, y - i * 0.028, z, 0, i % 2 ? Math.PI / 2 : 0); face(p, x, y - n * 0.028 - 0.03, z, 0.9); };
const guts = (p, x, y, z, n) => { for (let i = 0; i < n; i++) { const a = x + (i - n / 2) * 0.03; tube(p, [[a, y, z], [a + 0.04, y - 0.1 - rnd() * 0.08, z + 0.05], [a - 0.02, y - 0.15 - rnd() * 0.1, z + 0.02], [a, y - 0.24 - rnd() * 0.1, z + 0.04]], 0.008 + rnd() * 0.008, L.gore); } };
const drip = (p, x, y, z, n, w) => { for (let i = 0; i < n; i++) { const a = x + (rnd() - 0.5) * w, l = 0.03 + rnd() * 0.09; P(p, cone(0.006, l), L.gore, a, y - l / 2, z, Math.PI); P(p, ball(0.007), L.gore, a, y - l, z); } };
const spikes = (p, n) => { for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * 0.34, t = 0.3 + rnd() * 0.12; tube(p, [[x * 0.6, 0.02, -0.1], [x, t * 0.6, -0.17], [x * 1.25, t, -0.19]], 0.011, L.rusty); face(p, x * 1.2, t - 0.05, -0.185, 0.85); } };
const maw = (p, y, z, s) => { P(p, ball(0.05), L.void, 0, y, z - 0.012, 0, 0, 0, s, 1.8 * s, 0.45 * s); ring(p, 0.05 * s, 0.012 * s, L.gore, 0, y, z).scale.y = 1.8; for (let i = 0; i < 9; i++) for (const k of [-1, 1]) P(p, cone(0.007 * s, 0.036 * s), L.bone, k * 0.04 * s, y + (i - 4) * 0.018 * s, z + 0.008, 0, 0, k * Math.PI / 2); };
const HORROR = {
  bk(u, c) { spikes(c, 4); face(c, -0.06, 0, 0.05, 1.2); face(c, 0.07, -0.05, 0.04, 1); chain(u.hips, -0.14, -0.02, 0.05, 6); chain(u.hips, 0.14, -0.02, 0.05, 4); drip(u.head, 0, -0.07, 0.09, 6, 0.1); },
  golem(u, c) { [[-0.24, 0.17, 0.12], [0.24, 0.14, 0.12], [-0.09, -0.04, 0.2], [0.11, 0.07, 0.19], [0, 0.19, 0.14]].forEach(([x, y, z]) => face(c, x, y, z, 1.6)); for (let i = 0; i < 10; i++) tube(c, [[Math.sin(i) * 0.14, Math.cos(i * 2) * 0.12, 0.1], [Math.sin(i) * 0.28, Math.cos(i * 2) * 0.2, 0.19 - (i % 3) * 0.1]], 0.012, L.bone); drip(c, 0, -0.08, 0.2, 8, 0.3); },
  lich(u, c) { for (let i = 0; i < 4; i++) chain(c, (i - 1.5) * 0.09, -0.12, 0.13 - Math.abs(i - 1.5) * 0.03, 2 + (i % 2) * 3); guts(c, 0, -0.06, 0.06, 5); for (const s of [-1, 1]) { const a = joint(c, s * 0.1, 0.03, -0.07); a.rotation.z = s * 1.2; const f = bonel(a, 0.22, 0.016, L.bone); f.rotation.x = -1.3; const h = bonel(f, 0.22, 0.012, L.bone); hand(h, 0.032, L.bone); u.extra.push(a); } },
  knight(u, c) { maw(c, -0.01, 0.15, 1.15); for (let i = 0; i < 5; i++) { const q = joint(c, (i - 2) * 0.07, 0.05 + (i % 2) * 0.08, -0.14); q.rotation.set(-2 - rnd() * 0.5, 0, (i - 2) * 0.3); sword(q, L.rusty, L.rusty, 0.3, L.gore); } chain(u.hips, -0.17, -0.03, 0.08, 5); drip(c, 0, -0.1, 0.14, 9, 0.2); drip(u.head, 0, 0.03, 0.1, 4, 0.08); },
  inferno(u, c) { maw(c, -0.03, 0.135, 1.1); P(c, ball(0.02), L.eOr, 0, -0.03, 0.14); for (const s of [-1, 1]) { chain(u.hands[s > 0 ? 1 : 0], 0, -0.02, 0, 7); face(c, s * 0.18, 0.11, 0.08, 1.2, s * 0.5); for (let i = 0; i < 4; i++) tube(u.head, [[s * 0.04 * i * 0.4, 0.11, -0.02 * i], [s * (0.05 + i * 0.02), 0.2 - i * 0.015, -0.05 - i * 0.03]], 0.012, L.horn); } guts(u.hips, 0, 0, 0.1, 4); },
  cyclops(u, c) { for (let i = 0; i < 11; i++) { const y = 0.14 - i * 0.022; P(c, cyl(0.004, 0.004, 0.06), L.leather, -0.08 + i * 0.012, y, 0.15, 0, 0, 0.7); } for (const [x, y] of [[-0.24, 0.17], [-0.18, 0.11], [0.26, 0.15]]) { P(c, ball(0.028), L.white, x, y, 0.09); P(c, ball(0.012), L.eRed, x, y, 0.115); } guts(u.hips, 0.02, 0.07, 0.17, 7); for (const s of [-1, 1]) chain(u.hips, s * 0.2, -0.02, 0.09, 3); drip(u.head, 0, -0.06, 0.14, 7, 0.14); },
  vamp(u, c) { drip(u.head, 0, -0.035, 0.074, 9, 0.05); for (const s of [-1, 1]) { P(u.head, cone(0.008, 0.075), L.white, s * 0.018, -0.045, 0.07, Math.PI); for (let i = 0; i < 4; i++) tube(u.head, [[s * 0.03, 0.05, 0.063], [s * (0.05 + i * 0.008), 0.03 - i * 0.02, 0.055], [s * 0.035, -0.01 - i * 0.03, 0.04]], 0.0022, L.gore); } const h = u.hands[0]; face(h, 0, -0.14, 0.04, 2); drip(h, 0, -0.2, 0.04, 6, 0.08); guts(h, 0, -0.18, 0.02, 3); face(c, -0.2, -0.3, -0.12, 1.1); face(c, 0.19, -0.38, -0.13, 1.2); },
  spider(u, c) { face(c, 0, 0.32, -0.2, 2.4); face(c, -0.13, 0.27, -0.36, 1.5, -0.7); face(c, 0.14, 0.25, -0.38, 1.6, 0.8); for (let i = 0; i < 16; i++) P(c, ball(0.028 + rnd() * 0.02), L.sac, Math.sin(i * 2.4) * 0.16, -0.1 - rnd() * 0.04, -0.3 + Math.cos(i * 2.4) * 0.16); for (let i = 0; i < 12; i++) eyes(u.head, L.eRed, 0.02 + rnd() * 0.08, rnd() * 0.08, 0.085, 0.006); drip(u.head, 0, -0.07, 0.11, 8, 0.1); chain(c, 0, -0.08, -0.44, 4); },
  wyrm(u, c) { for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) tube(c, [[s * 0.08, 0.15, 0.14 - i * 0.055], [s * 0.21, 0.05, 0.14 - i * 0.06], [s * 0.15, -0.12, 0.13 - i * 0.055]], 0.011, L.bone); face(c, s * 0.17, -0.02, -0.14, 1.6, s * 1.57); } guts(c, 0, -0.12, 0.05, 8); drip(u.jaw, 0, -0.02, 0.1, 10, 0.07); drip(u.head, 0, -0.03, 0.15, 6, 0.06); },
  storm(u, c) { ribcage(c, L.bone, 1.05); maw(u.head, -0.005, 0.072, 0.4); for (let i = 0; i < 5; i++) chain(c, (i - 2) * 0.065, -0.1, 0.11 - Math.abs(i - 2) * 0.02, 1 + (i % 3)); for (const s of [-1, 1]) { const q = joint(c, s * 0.3, 0.2, 0.05); hand(q, 0.045, L.pale); guts(q, 0, -0.02, 0, 3); u.float.push(q); } }
};
/* ---------- scheletrini: malconci e con 10 modi diversi di muoversi e attaccare ---------- */
let skelN = 0;
function wreckSkel(u, g) {
  u.skel = true; u.style = skelN++ % 10; u.seed = rnd() * 20; const c = u.chest, h = u.head;
  if (rnd() < 0.25 && u.style !== 1 && u.style !== 5) u.arms[0].visible = false;
  if (u.jaw) { if (rnd() < 0.2) u.jaw.visible = false; else { u.jaw.position.y -= 0.025; u.jaw.rotation.z = rnd() * 0.5 - 0.25; } }
  P(h, ball(0.028), L.void, rnd() * 0.08 - 0.04, 0.11, 0.045, 0, 0, 0, 1, 0.7, 0.6); for (let i = 0; i < 3; i++) tube(h, [[0.01 * i, 0.12, 0.05], [0.03 - i * 0.03, 0.09, 0.09], [0.04 - i * 0.03, 0.06, 0.09]], 0.0025, L.void);
  for (let i = 0; i < 3; i++) { const x = rnd() * 0.16 - 0.08, y = rnd() * 0.14 - 0.06; tube(c, [[x, y, 0.06], [x * 2.6, y + 0.04, 0.24 + rnd() * 0.08]], 0.005, L.wood); }
  guts(c, 0, -0.02, 0.05, 2 + ((rnd() * 3) | 0)); const rag = cape(c, L.rag, 0.3 + rnd() * 0.2); rag.scale.x = 0.55; drip(h, 0, -0.04, 0.09, 4, 0.08); face(u.hips, 0.1, -0.03, 0.03, 0.8);
}
function animSkel(m, e, dt) {
  const u = m.userData, t = tNow + u.seed, p = u.ph, s = Math.sin(p), c = Math.cos(p), a = u.a, w = Math.sin(t * 9), S = u.style, q = Math.floor(t * 7) / 7;
  let hy = 0.43, hx = 0, cx = 0.15, cy = 0, hd = 0, hz = 0, ry = 0, up = 0, A = [s * -0.5, s * 0.5], Z = [-0.2, 0.2], E = [-0.45, -0.45], Lg = [s * 0.65, -s * 0.65], Kn = [Math.max(0, -c) * 0.9, Math.max(0, c) * 0.9];
  if (S === 0) { cx = 0.3 + a * 0.45; hz = 0.45; A = [-1.4 - a * 0.6 + 0.08 * w, -1.2 - a * 0.7]; Lg = [s * 0.6, s * 0.1]; Kn = [Math.max(0, -c), 0.05]; hd = a * w * 0.5; }
  else if (S === 1) { hy = 0.11 + a * 0.12; hx = 1.35 - a * 0.4; hd = -1.25; const r = a > 0.1 ? Math.sin(t * 15) : s; A = [-2.5 + r * 0.8, -2.5 - r * 0.8]; E = [-0.3 - Math.max(0, c) * 0.8, -0.3 - Math.max(0, -c) * 0.8]; Lg = [0.1 + s * 0.15, 0.25 - s * 0.15]; Kn = [0.15, 0.4]; }
  else if (S === 2) { hx = 0.55 + a * 0.35; hd = -0.7; A = a > 0.1 ? [-1.8 + w * 0.3, -1.8 - w * 0.3] : [0.9 + s * 0.2, 0.9 - s * 0.2]; Lg = [s * 1.25 - 0.4, -s * 1.25 - 0.4]; Kn = [Math.max(0, -c) * 1.7, Math.max(0, c) * 1.7]; up = a * Math.abs(w) * 0.07; }
  else if (S === 3) { hy = 0.27; hx = -1.25; cx = -0.35; hd = 1.45; hz = Math.sin(t * 3) * 0.5; A = [2.6 + s * 0.5, 2.6 - s * 0.5]; Lg = [-1.6 + s * 0.45 - a * Math.max(0, w), -1.6 - s * 0.45 - a * Math.max(0, -w)]; Kn = [1.7 - a, 1.7 - a]; }
  else if (S === 4) { const j = (n) => Math.sin(q * n + u.seed); A = [j(7.3) * (1.4 + a) - 0.9, j(5.1) * (1.4 + a) - 0.9]; Z = [-0.3 - Math.abs(j(3.7)), 0.3 + Math.abs(j(4.9))]; E = [j(8.1) - 1, j(6.3) - 1]; hz = j(9.7) * 0.9; cy = j(2.9) * 0.6; Lg = [j(5) * 0.5, -j(5) * 0.5]; }
  else if (S === 5) { cy = 0.45 - a * 0.9 * Math.max(0, Math.sin(t * 6)); const cut = Math.sin(t * 6) > 0 ? 2.3 : 0; A = [-1.1, a > 0.1 ? -2.9 + cut : -0.7 + s * 0.15]; Z = [-0.55, 0.3]; E = [-1.5, -0.6]; Lg = [-0.45 + s * 0.35, 0.35 - s * 0.35]; Kn = [0.45, 0.35]; }
  else if (S === 6) { const hop = Math.abs(Math.sin(p * 0.55)) + a * Math.abs(Math.sin(t * 6)); up = hop * 0.17; cx = 0.5 - hop * 0.3; Lg = [-1 + hop * 0.8, -1 + hop * 0.8]; Kn = [1.7 - hop * 1.4, 1.7 - hop * 1.4]; A = [-0.6 - hop * 2, -0.6 - hop * 2]; hy = 0.36; }
  else if (S === 7) { ry = a > 0.1 ? t * 15 : Math.sin(t * 2.2) * 0.45; Z = [-1.5 - 0.1 * w, 1.5 + 0.1 * w]; A = [0, 0]; E = [-0.1, -0.1]; hz = Math.sin(t * 2) * 0.3; }
  else if (S === 8) { cy = 0.95 * (1 - a); hz = 1.35 + (rnd() < 0.08 ? rnd() - 0.5 : 0); A = [-0.1 - a * 1.6, -1.75 + 0.15 * w]; E = [-0.2, -0.15]; Lg = [s * 0.35, -s * 0.5]; cx = 0.2 + a * 0.5; }
  else { cx = 0.4 + Math.sin(t * 7) * 0.22; hz = Math.sin(t * 17) * 0.45; const v = 13 + a * 9; A = [-2.1 + Math.sin(t * v) * 1.3, -2.1 + Math.cos(t * v * 0.86) * 1.3]; Z = [-0.7, 0.7]; Lg = [s, -s]; }
  if (!e.alive) { const d = Math.min(1, e.deathTimer / 0.8), k = S % 3; m.rotation.x = k === 0 ? -d * d * 1.5 : k === 1 ? d * d * 1.3 : 0; hy = 0.43 - (k === 2 ? 0.37 : 0.12) * d; cx = d * (k === 2 ? 1.3 : 0.3); hz = d * 1.6; A = [-d * 1.5, d]; Z = [-d * 1.7, d * 1.7]; Lg = [-1.5 * d, -0.3 * d]; Kn = [2.3 * d, k === 2 ? 2.3 * d : 0.3]; u.head.position.y += ((k === 2 ? -0.05 : 0.17) - u.head.position.y) * Math.min(1, dt * 6); u.head.position.z += ((k === 2 ? 0.25 : 0.03) - u.head.position.z) * Math.min(1, dt * 6); }
  else { m.position.set(e.x, up, e.y); m.rotation.x = 0; m.rotation.y = Math.atan2(player.x - e.x, player.y - e.y) + ry; }
  const k = 1 - Math.exp(-dt * (S === 4 ? 45 : 16)), to = (o, x, y, z) => { const r = o.rotation; r.x += (x - r.x) * k; r.y += ((y || 0) - r.y) * k; r.z += ((z || 0) - r.z) * k; };
  u.hips.position.y += (hy - u.hips.position.y) * k; to(u.hips, hx); to(u.chest, cx, cy); to(u.head, hd, 0, hz); if (u.jaw) u.jaw.rotation.x = 0.15 + Math.max(0, Math.sin(t * (6 + a * 14))) * (0.25 + a * 0.5);
  for (let i = 0; i < 2; i++) { to(u.arms[i], A[i], 0, Z[i]); to(u.elbows[i], E[i]); to(u.legs[i], Lg[i]); to(u.knees[i], Kn[i]); }
}

/* ---------- modelli: ogni boss ha costruzione, materiali e dettagli suoi ---------- */
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const P = (p, gm, m, x, y, z, rx, ry, rz, sx, sy, sz) => { const o = part(p, gm, m, x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); if (sx) o.scale.set(sx, sy, sz); return o; };
const tube = (p, pts, r, m) => { const c = new THREE.CatmullRomCurve3(pts.map(V)), o = P(p, new THREE.TubeGeometry(c, HI ? 48 : 24, r, HI ? 16 : 10), m); P(p, cone(r * 1.05, r * 4), m, ...pts[pts.length - 1]).quaternion.setFromUnitVectors(V([0, 1, 0]), c.getTangent(1).normalize()); return o; };   // corna, costole, code: curve a punta
const ring = (p, R, r, m, x, y, z, rx, ry, rz) => P(p, new THREE.TorusGeometry(R, r, HI ? 18 : 10, HI ? 80 : 48), m, x, y, z, rx, ry, rz);
const lathe = (p, pts, m, x, y, z, sz) => P(p, new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), HI ? 144 : 48), m, x, y, z, 0, 0, 0, 1, 1, sz || 1);
const muscle = (p, len, r, m) => { P(p, ball(r * 1.15), m); lathe(p, [[r * 0.45, -len], [r * 0.75, -len * 0.82], [r * 0.7, -len * 0.62], [r * 1.12, -len * 0.3], [r * 0.95, -len * 0.08], [r * 0.3, r * 0.4]], m); return joint(p, 0, -len, 0); };
const bonel = (p, len, r, m) => { P(p, ball(r * 1.7), m); P(p, cyl(r * 0.75, r * 0.6, len), m, 0, -len / 2, 0); P(p, cyl(r * 0.3, r * 0.3, len * 0.8), m, r * 1.2, -len / 2, 0); return joint(p, 0, -len, 0); };
const hand = (p, r, m, claw) => { P(p, ball(r), m, 0, -r * 0.5, 0, 0, 0, 0, 1, 1.2, 0.65); for (let i = -1.5; i <= 1.5; i++) { P(p, cyl(r * 0.22, r * 0.18, r * 1.3), m, i * r * 0.45, -r * 1.7, r * 0.15, -0.3); P(p, cone(r * 0.18, r), claw || m, i * r * 0.45, -r * 2.6, r * 0.45, Math.PI - 0.5); } };
const human = (u, g, m, o) => {   // scheletro articolato: anche, petto, testa, braccia, gambe
  const b = o.b || 1, limb = o.limb || muscle, hips = joint(g, 0, 0.43), chest = joint(hips, 0, 0.17), head = joint(chest, 0, o.neck || 0.2, 0.025); u.head = head; u.hands = []; u.hips = hips; u.chest = chest; u.knees = []; u.elbows = [];
  for (const s of [-1, 1]) {
    const a = joint(chest, s * (o.sh || 0.17) * b, 0.1, 0); a.rotation.z = s * 0.2; const f = limb(a, 0.2, 0.04 * b * (o.arm || 1), m); f.rotation.x = -0.45; const h = limb(f, 0.19, 0.033 * b * (o.arm || 1), o.fore || m); hand(h, 0.033 * b * (o.arm || 1), o.fore || m, o.claw); u.arms.push(a); u.hands.push(h); u.elbows.push(f);
    const t = joint(hips, s * 0.07 * b, 0, 0), k = limb(t, 0.21, 0.046 * b, m), ft = limb(k, 0.2, 0.034 * b, m); P(ft, ball(0.042 * b), o.boot || m, 0, 0, 0.035, 0, 0, 0, 1, 0.55, 1.9); u.legs.push(t); u.knees.push(k);
  }
  return { hips, chest, head };
};
const eyes = (h, m, x, y, z, r) => { for (const s of [-1, 1]) P(h, ball(r), m, s * x, y, z); };
const fangs = (p, m, y, z, n, w, len) => { for (let i = 0; i < n; i++) P(p, cone(len * 0.22, len), m, (i / (n - 1) - 0.5) * w, y, z, Math.PI); };
function skull(u, h, m, eye, r) {
  P(h, ball(r), m, 0, r * 0.45, -r * 0.1, 0, 0, 0, 1, 1.05, 1.05); P(h, ball(r * 0.7), m, 0, -r * 0.1, r * 0.35, 0, 0, 0, 1.05, 0.8, 0.9);
  for (const s of [-1, 1]) { P(h, ball(r * 0.27), L.void, s * r * 0.38, r * 0.35, r * 0.78, 0, 0, 0, 1, 1.1, 0.5); P(h, ball(r * 0.09), eye, s * r * 0.38, r * 0.35, r * 0.93); ring(h, r * 0.29, r * 0.07, m, s * r * 0.38, r * 0.37, r * 0.85); }
  P(h, cone(r * 0.11, r * 0.25), L.void, 0, r * 0.05, r * 0.98); fangs(h, m, -r * 0.28, r * 0.86, 7, r * 0.8, r * 0.22);
  u.jaw = joint(h, 0, -r * 0.3, r * 0.1); ring(u.jaw, r * 0.55, r * 0.14, m, 0, -r * 0.3, r * 0.15, Math.PI / 2).scale.set(1, 1.2, 1); fangs(u.jaw, m, -r * 0.22, r * 0.8, 6, r * 0.7, -r * 0.2);
}
const ribcage = (p, m, b) => { for (let i = 0; i < 7; i++) P(p, ball(0.022 * b), m, 0, -0.13 + i * 0.042, -0.05, 0, 0, 0, 1.3, 0.75, 1); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const y = 0.11 - i * 0.04, w = (0.14 - i * 0.012) * b; tube(p, [[0, y, -0.06], [s * w, y - 0.01, -0.02], [s * w * 0.8, y - 0.04, 0.07 * b], [s * 0.015, y - 0.035, 0.085 * b]], 0.009 * b, m); } P(p, box(0.025, 0.17, 0.015), m, 0, 0.02, 0.085 * b); };
const cape = (p, m, len) => { const gm = new THREE.PlaneGeometry(0.46, len, HI ? 42 : 24, HI ? 42 : 24), a = gm.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), d = 0.5 - y / len; a.setXYZ(i, x * (0.7 + d * 0.8), y < -len * 0.42 ? y + Math.abs(Math.sin(x * 55)) * 0.09 : y, -d * 0.12 - Math.sin(x * 38) * 0.028 * d + x * x * 0.5); } gm.computeVertexNormals(); return P(p, gm, m, 0, 0.13 - len / 2, -0.11); };
const sword = (h, m, gold, len, glowM) => { P(h, cyl(0.014, 0.014, 0.12), L.leather, 0, -0.04, 0.02, Math.PI / 2); P(h, ball(0.024), gold, 0, -0.04, -0.05); P(h, box(0.17, 0.03, 0.03), gold, 0, -0.04, 0.09); P(h, box(0.055, 0.014, len), m, 0, -0.04, 0.1 + len / 2); P(h, cone(0.032, 0.1), m, 0, -0.04, len + 0.15, Math.PI / 2, 0, 0, 1, 1, 0.3); P(h, box(0.008, 0.018, len * 0.85), glowM, 0, -0.04, 0.1 + len * 0.45); };

const BUILD = {
  skel(u, g) { const m = L.bone, r = human(u, g, m, { limb: bonel, b: 0.85, neck: 0.17 }); ribcage(r.chest, m, 0.85); ring(r.hips, 0.065, 0.02, m, 0, 0, 0, Math.PI / 2); for (let i = 0; i < 4; i++) P(r.hips, ball(0.018), m, 0, 0.035 * i, -0.04); skull(u, r.head, m, L.eOr, 0.09); sword(u.hands[1], L.rusty, L.rusty, 0.26, L.rusty); P(u.hands[0], cyl(0.11, 0.11, 0.02), L.rusty, 0, -0.04, 0.05, Math.PI / 2); return 0.5; },
  bk(u, g) { const m = L.bone, r = human(u, g, m, { limb: bonel, b: 1.25, neck: 0.21 }), h = r.head; ribcage(r.chest, m, 1.2); P(r.chest, ball(0.04), L.eGr, 0, 0, 0); ring(r.hips, 0.09, 0.028, L.gold, 0, 0, 0, Math.PI / 2); skull(u, h, m, L.eGr, 0.105);
    ring(h, 0.085, 0.016, L.gold, 0, 0.14, -0.01, Math.PI / 2); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x = Math.sin(a) * 0.085, z = Math.cos(a) * 0.085 - 0.01; P(h, cone(0.016, i % 2 ? 0.06 : 0.11), L.gold, x, 0.19, z); P(h, ball(0.011), i % 2 ? L.eGr : L.eRed, x, 0.14, z + 0.016); }
    for (const s of [-1, 1]) { P(r.chest, ball(0.085), L.gold, s * 0.22, 0.13, 0, 0, 0, s * -0.3, 1.1, 0.7, 1); for (let i = 0; i < 3; i++) tube(r.chest, [[s * (0.2 + i * 0.04), 0.16, 0], [s * (0.25 + i * 0.05), 0.23, -0.02], [s * (0.25 + i * 0.07), 0.3, -0.05]], 0.013, m); }
    cape(r.chest, L.cape, 0.62); sword(u.hands[1], L.rusty, L.gold, 0.55, L.eGr); return 1.17; },
  golem(u, g) { const m = L.stone, r = human(u, g, m, { b: 1.75, arm: 1.35, neck: 0.15, sh: 0.15 }), rock = new THREE.DodecahedronGeometry(1, HI ? 1 : 0); const R = (p, x, y, z, s) => P(p, rock, m, x, y, z, x * 9, y * 13, z * 7, s, s * 0.85, s * 0.9);
    R(r.chest, 0, 0.03, 0, 0.21); for (const s of [-1, 1]) { R(r.chest, s * 0.24, 0.16, 0, 0.13); R(r.chest, s * 0.09, 0.06, 0.13, 0.085); } R(r.hips, 0, 0.02, 0, 0.12); R(r.head, 0, 0.03, 0.04, 0.085); eyes(r.head, L.eOr, 0.032, 0.045, 0.118, 0.015);
    for (let i = 0; i < 9; i++) tube(r.chest, [[Math.sin(i * 2.4) * 0.03, 0.03, 0.19], [Math.sin(i * 2.4) * 0.11, Math.cos(i * 2.4) * 0.11, 0.16], [Math.sin(i * 2.4 + 0.3) * 0.17, Math.cos(i * 2.4 + 0.3) * 0.15, 0.09]], 0.007, L.eOr); P(r.chest, ball(0.05), L.eOr, 0, 0.03, 0.17);
    for (const h of u.hands) R(h, 0, -0.05, 0, 0.115); for (let i = 0; i < 7; i++) R(r.chest, Math.sin(i * 1.9) * 0.15, 0.14 + (i % 3) * 0.04, -0.13, 0.06); for (let i = 0; i < 6; i++) P(r.chest, ball(0.035), L.moss, Math.sin(i * 2.1) * 0.2, 0.24, Math.cos(i * 2.1) * 0.08, 0, 0, 0, 1.5, 0.35, 1.3); return 1.22; },
  lich(u, g) { const b = joint(g, 0, 0.42), c = joint(b, 0, 0.17), h = u.head = joint(c, 0, 0.19, 0.02); u.hands = [];
    lathe(b, [[0.3, -0.35], [0.22, -0.2], [0.12, 0], [0.11, 0.1], [0.16, 0.26], [0.06, 0.33]], L.robe, 0, 0, 0, 0.75); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; P(b, cone(0.04, 0.12 + (i % 3) * 0.05), L.robe, Math.sin(a) * 0.27, -0.38, Math.cos(a) * 0.2, Math.PI); }
    ribcage(c, L.bone, 0.7); skull(u, h, L.bone, L.eGr, 0.08); P(h, new THREE.SphereGeometry(0.125, 48, 24, Math.PI * 0.8, Math.PI * 1.4), L.robe, 0, 0.05, -0.02, 0, 0, 0, 1, 1.15, 1.1);
    for (const s of [-1, 1]) { const a = joint(c, s * 0.16, 0.1, 0), f = bonel(a, 0.2, 0.022, L.bone), hd = bonel(f, 0.19, 0.018, L.bone); lathe(f, [[0.085, -0.15], [0.04, 0]], L.robe); hand(hd, 0.03, L.bone); u.arms.push(a); u.hands.push(hd); }
    const st = u.hands[1]; tube(st, [[0, -0.5, 0.03], [0.02, -0.2, 0.05], [-0.01, 0.15, 0.04], [0, 0.42, 0.04]], 0.016, L.wood); skull(u.fx = {}, joint(st, 0, 0.46, 0.04), L.bone, L.eGr, 0.05);
    u.orbs = [0, 1, 2, 3].map(() => { const o = joint(b); skull({}, o, L.bone, L.eGr, 0.035); return o; }); return 1.12; },
  knight(u, g) { const m = L.armor, r = human(u, g, m, { b: 1.35, neck: 0.21, fore: m, boot: m }), h = r.head, c = r.chest;
    lathe(c, [[0.11, -0.14], [0.13, -0.06], [0.19, 0.08], [0.17, 0.14], [0.06, 0.19]], m, 0, 0, 0, 0.72); for (let i = 0; i < 4; i++) ring(r.hips, 0.12 + i * 0.012, 0.016, m, 0, 0.04 - i * 0.03, 0, Math.PI / 2).scale.set(1, 0.75, 1);
    P(c, box(0.025, 0.26, 0.012), L.redm, 0, 0, 0.14); ring(c, 0.05, 0.009, L.redm, 0, 0.05, 0.14);
    lathe(h, [[0.09, -0.06], [0.082, 0.03], [0.092, 0.08], [0.06, 0.14], [0.004, 0.17]], m); P(h, box(0.13, 0.018, 0.03), L.void, 0, 0.05, 0.075); eyes(h, L.eRed, 0.03, 0.05, 0.09, 0.009); P(h, box(0.012, 0.13, 0.02), m, 0, -0.01, 0.088);
    for (const s of [-1, 1]) { tube(h, [[s * 0.08, 0.09, 0], [s * 0.19, 0.14, 0], [s * 0.2, 0.26, 0.04]], 0.022, m); for (let i = 0; i < 3; i++) P(c, ball(0.1 - i * 0.015), m, s * (0.23 + i * 0.015), 0.13 - i * 0.045, 0, 0, 0, s * -0.35, 1.05, 0.55, 1.05); P(c, cone(0.022, 0.11), m, s * 0.25, 0.21, 0, 0, 0, -s * 0.5); }
    for (let i = 0; i < 8; i++) P(h, ball(0.02), L.redm, 0, 0.19 - i * i * 0.004, -0.02 - i * 0.022, 0, 0, 0, 0.6, 1.5, 1.2);
    cape(c, L.cape, 0.64); sword(u.hands[1], m, m, 0.55, L.eRed); P(u.hands[0], cyl(0.16, 0.16, 0.025), m, 0, -0.02, 0.06, Math.PI / 2, 0, 0, 1, 1, 1.35); ring(u.hands[0], 0.16, 0.012, L.redm, 0, -0.02, 0.075).scale.set(1, 1.35, 1); P(u.hands[0], cone(0.04, 0.1), m, 0, -0.02, 0.12, Math.PI / 2); return 1.16; },
  inferno(u, g) { const m = L.lava, r = human(u, g, m, { b: 1.45, neck: 0.18, claw: L.horn, boot: L.horn }), h = r.head, c = r.chest;
    lathe(c, [[0.09, -0.15], [0.12, -0.04], [0.2, 0.09], [0.16, 0.15], [0.04, 0.18]], m, 0, 0, 0, 0.7); for (const s of [-1, 1]) { P(c, ball(0.095), m, s * 0.085, 0.06, 0.07, 0, 0, 0, 1, 0.75, 0.6); for (let i = 0; i < 3; i++) P(c, ball(0.035), m, s * 0.038, -0.03 - i * 0.042, 0.09, 0, 0, 0, 1, 0.75, 0.6); }
    P(h, ball(0.1), m, 0, 0.03, 0, 0, 0, 0, 1, 1.05, 1); P(h, ball(0.065), m, 0, -0.02, 0.06, 0, 0, 0, 1.2, 0.8, 1); eyes(h, L.eOr, 0.038, 0.045, 0.088, 0.016); u.jaw = joint(h, 0, -0.05, 0.03); P(u.jaw, ball(0.06), m, 0, -0.025, 0.035, 0, 0, 0, 1.1, 0.45, 1); fangs(u.jaw, L.bone, 0, 0.09, 6, 0.09, -0.035); fangs(h, L.bone, -0.04, 0.11, 6, 0.09, 0.035); P(h, ball(0.03), L.eOr, 0, -0.05, 0.075);
    for (const s of [-1, 1]) { tube(h, [[s * 0.06, 0.09, 0.02], [s * 0.19, 0.17, -0.02], [s * 0.23, 0.28, 0.03], [s * 0.17, 0.36, 0.09]], 0.032, L.horn); for (let i = 0; i < 3; i++) tube(c, [[s * (0.19 + i * 0.03), 0.14, -0.03], [s * (0.24 + i * 0.04), 0.22 + i * 0.01, -0.07]], 0.02, L.horn); }
    u.wings = [-1, 1].map((s) => { const w = joint(c, s * 0.08, 0.09, -0.11); for (const t of [[0.46, 0.3], [0.52, 0.06], [0.42, -0.17]]) tube(w, [[0, 0, 0], [s * 0.2, 0.19, -0.05], [s * t[0], t[1], -0.09]], 0.012, L.horn); const gm = new THREE.BufferGeometry().setFromPoints([[0, 0, 0], [0.2, 0.19, -0.05], [0.46, 0.3, -0.09], [0, 0, 0], [0.46, 0.3, -0.09], [0.52, 0.06, -0.09], [0, 0, 0], [0.52, 0.06, -0.09], [0.42, -0.17, -0.09]].map(([x, y, z]) => V([x * s, y, z]))); gm.computeVertexNormals(); P(w, gm, L.membrane); return w; });
    u.tail = joint(r.hips, 0, 0, -0.07); tube(u.tail, [[0, 0, 0], [0, -0.17, -0.17], [0.09, -0.34, -0.22], [0.2, -0.31, -0.33]], 0.026, m); return 1.14; },
  cyclops(u, g) { const m = L.hide, r = human(u, g, m, { b: 1.7, arm: 1.2, neck: 0.18, sh: 0.15 }), h = r.head, c = r.chest;
    P(r.hips, ball(0.16), m, 0, 0.09, 0.03, 0, 0, 0, 1.05, 1, 0.9); P(c, ball(0.19), m, 0, 0.04, -0.01, 0, 0, 0, 1.3, 0.95, 0.75); for (const s of [-1, 1]) P(c, ball(0.1), m, s * 0.1, 0.05, 0.08, 0, 0, 0, 1.1, 0.8, 0.55);
    P(h, ball(0.12), m, 0, 0.03, 0); P(h, ball(0.056), L.white, 0, 0.055, 0.09); P(h, ball(0.031), L.eOr, 0, 0.055, 0.137); P(h, ball(0.013), L.void, 0, 0.055, 0.167); ring(h, 0.058, 0.017, m, 0, 0.055, 0.105); P(h, box(0.17, 0.035, 0.05), m, 0, 0.125, 0.085, 0.25); P(h, ball(0.026), m, 0, -0.005, 0.12);
    u.jaw = joint(h, 0, -0.045, 0.03); P(u.jaw, ball(0.085), m, 0, -0.025, 0.035, 0, 0, 0, 1.15, 0.5, 1); for (const s of [-1, 1]) { P(u.jaw, cone(0.016, 0.075), L.bone, s * 0.055, 0.02, 0.105); P(h, ball(0.035), m, s * 0.125, 0.04, -0.01, 0, 0, s * 0.6, 0.5, 1.4, 0.8); }
    tube(h, [[0, 0.14, 0.02], [0, 0.22, 0.05], [0.02, 0.27, 0.1]], 0.028, L.horn); ring(r.hips, 0.14, 0.03, L.leather, 0, 0.01, 0, Math.PI / 2).scale.set(1, 0.85, 1); lathe(r.hips, [[0.17, -0.14], [0.135, 0]], L.leather, 0, 0, 0, 0.85); tube(c, [[-0.22, 0.14, 0.09], [0, 0.01, 0.17], [0.19, -0.11, 0.09]], 0.018, L.leather);
    const cl = u.hands[1]; P(cl, cyl(0.1, 0.035, 0.58), L.wood, 0, -0.03, 0.24, Math.PI / 2); for (let i = 0; i < 14; i++) { const a = i * 2.4; P(cl, cone(0.02, 0.08), L.rusty, Math.cos(a) * 0.1, -0.03 + Math.sin(a) * 0.1, 0.32 + (i % 4) * 0.055, 0, 0, a - Math.PI / 2); } return 1.22; },
  vamp(u, g) { const r = human(u, g, L.suit, { b: 0.95, neck: 0.21, fore: L.suit, claw: L.horn }), h = r.head, c = r.chest;
    lathe(c, [[0.075, -0.16], [0.085, -0.04], [0.15, 0.09], [0.12, 0.14], [0.035, 0.17]], L.suit, 0, 0, 0, 0.65); P(c, cone(0.05, 0.22), L.white, 0, 0.02, 0.085, Math.PI, 0, 0, 1, 1, 0.3); P(c, ball(0.02), L.eRed, 0, 0.09, 0.11); for (let i = 0; i < 4; i++) P(c, ball(0.008), L.gold, 0.05, 0.04 - i * 0.045, 0.092);
    P(h, ball(0.075), L.pale, 0, 0.04, 0, 0, 0, 0, 0.92, 1.18, 0.95); P(h, ball(0.045), L.pale, 0, -0.015, 0.03, 0, 0, 0, 0.85, 1, 0.9); P(h, new THREE.SphereGeometry(0.081, 48, 24, 0, TAU, 0, Math.PI * 0.42), L.hair, 0, 0.055, -0.006, -0.35, 0, 0, 1, 1.18, 1.05);
    eyes(h, L.eRed, 0.027, 0.055, 0.066, 0.011); P(h, cone(0.012, 0.045), L.pale, 0, 0.03, 0.078, 0.3); for (const s of [-1, 1]) { P(h, cone(0.018, 0.09), L.pale, s * 0.075, 0.07, -0.01, 0, 0, -s * 0.7, 1, 1, 0.4); P(h, box(0.042, 0.008, 0.012), L.hair, s * 0.029, 0.078, 0.069, 0, 0, s * 0.35); P(h, cone(0.005, 0.028), L.white, s * 0.014, -0.022, 0.068, Math.PI);
      tube(c, [[s * 0.04, 0.14, -0.08], [s * 0.15, 0.24, -0.08], [s * 0.19, 0.35, -0.04]], 0.028, L.cape).scale.set(1, 1, 1); }
    u.jaw = joint(h, 0, -0.04, 0.02); P(u.jaw, ball(0.03), L.pale, 0, -0.012, 0.022, 0, 0, 0, 1.1, 0.5, 1); u.wings = [-1, 1].map((s) => { const w = joint(c, s * 0.06, 0.05, -0.04); w.rotation.y = s * 0.55; const k = cape(w, L.cape, 0.68); k.position.x = s * 0.17; k.position.z = -0.08; return w; }); return 1.13; },
  spider(u, g) { const b = joint(g, 0, 0.32), m = L.fur, h = u.head = joint(b, 0, 0.01, 0.2); P(b, ball(0.16), m, 0, 0, 0.06, 0, 0, 0, 1.1, 0.75, 1.15); P(b, ball(0.25), m, 0, 0.08, -0.27, -0.15, 0, 0, 1, 0.92, 1.25);
    P(b, box(0.09, 0.02, 0.1), L.eRed, 0, 0.305, -0.22); P(b, box(0.035, 0.02, 0.1), L.eRed, 0, 0.3, -0.33); for (let i = 0; i < 46; i++) { const a = i * 2.4, t = 0.2 + (i % 7) * 0.13; P(b, cone(0.006, 0.09), L.hair, Math.sin(a) * Math.sin(t * 2) * 0.24, 0.08 + Math.cos(t) * 0.23, -0.27 + Math.cos(a) * 0.28, Math.cos(a) * 0.8, 0, -Math.sin(a) * 0.8); }
    P(h, ball(0.11), m, 0, 0, 0, 0, 0, 0, 1.1, 0.85, 1); [[0.03, 0.04, 0.022], [0.075, 0.035, 0.015], [0.025, 0.08, 0.012], [0.065, 0.07, 0.01]].forEach(([x, y, r]) => eyes(h, L.eRed, x, y, 0.1 - x * 0.35, r));
    u.pincers = [-1, 1].map((s) => { const j = joint(h, s * 0.045, -0.04, 0.085); P(j, ball(0.033), m, 0, -0.02, 0.01, 0, 0, 0, 0.9, 1.4, 0.9); tube(j, [[0, -0.05, 0.02], [s * 0.012, -0.12, 0.05], [-s * 0.03, -0.17, 0.02]], 0.014, L.horn); return j; });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const hip = joint(b, s * 0.11, 0, 0.13 - i * 0.085); hip.userData.y = hip.rotation.y = s * (-0.75 + i * 0.5); const th = joint(hip); th.rotation.z = s * 2.15; const kn = muscle(th, 0.32, 0.032, m); kn.rotation.z = -s * 1.95; const an = muscle(kn, 0.34, 0.024, m); an.rotation.z = -s * 0.2; const tip = muscle(an, 0.16, 0.015, m); P(tip, cone(0.012, 0.09), L.horn, 0, -0.02, 0, Math.PI); for (let k = 0; k < 6; k++) P(kn, cone(0.005, 0.06), L.hair, s * 0.025, -0.04 - k * 0.05, 0, 0, 0, -s * 1.3); u.legs.push(hip); } return 1.25; },
  wyrm(u, g) { const m = L.ice, b = joint(g, 0, 0.4); u.seg = []; u.wings = [];
    P(b, ball(0.19), m, 0, 0, 0, 0, 0, 0, 0.95, 0.95, 1.35); let p = joint(b, 0, 0.07, 0.19); for (let i = 0; i < 6; i++) { P(p, ball(0.095 - i * 0.008), m, 0, 0, 0, 0, 0, 0, 1, 1, 1.2); P(p, cone(0.022, 0.09), L.crystal, 0, 0.09 - i * 0.007, -0.02, -0.6); u.seg.push(p); p = joint(p, 0, i < 4 ? 0.065 : 0.01, i < 4 ? 0.055 : 0.085); }
    const h = u.head = p; P(h, ball(0.078), m, 0, 0.01, 0.02, 0, 0, 0, 1.1, 0.85, 1.15); P(h, ball(0.052), m, 0, 0, 0.11, 0, 0, 0, 0.95, 0.65, 1.5); eyes(h, L.eIce, 0.052, 0.042, 0.075, 0.015); eyes(h, L.void, 0.022, 0.018, 0.182, 0.008); fangs(h, L.crystal, -0.03, 0.14, 6, 0.065, 0.035);
    u.jaw = joint(h, 0, -0.03, 0.02); P(u.jaw, ball(0.045), m, 0, -0.012, 0.08, 0, 0, 0, 0.9, 0.35, 1.9); fangs(u.jaw, L.crystal, 0.014, 0.14, 5, 0.055, -0.03);
    for (const s of [-1, 1]) { tube(h, [[s * 0.045, 0.06, 0], [s * 0.1, 0.13, -0.08], [s * 0.11, 0.17, -0.18]], 0.02, L.crystal);
      const w = joint(b, s * 0.13, 0.09, 0); for (const t of [[0.68, 0.22, 0], [0.66, 0.02, -0.18], [0.44, -0.06, -0.3]]) tube(w, [[0, 0, 0], [s * 0.3, 0.3, 0], [s * t[0], t[1], t[2]]], 0.015, m); const gm = new THREE.BufferGeometry().setFromPoints([[0, 0, 0], [0.3, 0.3, 0], [0.68, 0.22, 0], [0, 0, 0], [0.68, 0.22, 0], [0.66, 0.02, -0.18], [0, 0, 0], [0.66, 0.02, -0.18], [0.44, -0.06, -0.3]].map(([x, y, z]) => V([x * s, y, z]))); gm.computeVertexNormals(); P(w, gm, L.iceWing); u.wings.push(w);
      for (const z of [0.12, -0.12]) { const k = muscle(joint(b, s * 0.13, -0.05, z), 0.17, 0.055, m); k.rotation.x = 0.5; u.legs.push(k); const f = muscle(k, 0.18, 0.033, m); f.rotation.x = -0.5; for (let c = -1; c <= 1; c++) P(f, cone(0.013, 0.07), L.crystal, c * 0.026, -0.01, 0.045, Math.PI / 2); } }
    u.tail = joint(b, 0, -0.02, -0.22); tube(u.tail, [[0, 0, 0], [0.04, -0.12, -0.22], [-0.05, -0.25, -0.38], [0.08, -0.22, -0.58]], 0.045, m); for (let i = 0; i < 9; i++) P(b, cone(0.026, 0.13 - (i % 3) * 0.025), L.crystal, 0, 0.19, 0.16 - i * 0.042, -0.5); return 1.12; },
  storm(u, g) { const b = joint(g, 0, 0.42), c = joint(b, 0, 0.17), h = u.head = joint(c, 0, 0.19, 0.02); u.hands = [];
    lathe(b, [[0.27, -0.36], [0.19, -0.2], [0.1, 0], [0.1, 0.1], [0.155, 0.26], [0.05, 0.32]], L.blue, 0, 0, 0, 0.75); for (const y of [-0.34, -0.01]) ring(b, y < -0.1 ? 0.258 : 0.108, 0.012, L.gold, 0, y, 0, Math.PI / 2).scale.set(1, 0.75, 1); P(c, ball(0.03), L.eIce, 0, 0.02, 0.12);
    P(h, ball(0.07), L.pale, 0, 0.03, 0); eyes(h, L.eIce, 0.026, 0.045, 0.062, 0.012); P(h, cone(0.014, 0.05), L.pale, 0, 0.018, 0.074, 0.4); for (let i = -4; i <= 4; i++) tube(h, [[i * 0.012, -0.015, 0.06], [i * 0.022, -0.09, 0.09], [i * 0.016 + 0.01, -0.2 + Math.abs(i) * 0.014, 0.11]], 0.009, L.white);
    P(h, cyl(0.15, 0.15, 0.012), L.blue, 0, 0.09, 0); tube(h, [[0, 0.09, 0], [0, 0.19, -0.01], [-0.02, 0.27, -0.04], [-0.09, 0.3, -0.08]], 0.045, L.blue); ring(h, 0.066, 0.012, L.gold, 0, 0.105, 0, Math.PI / 2);
    for (const s of [-1, 1]) { const a = joint(c, s * 0.155, 0.09, 0), f = muscle(a, 0.19, 0.038, L.blue), hd = muscle(f, 0.18, 0.026, L.blue); lathe(f, [[0.09, -0.16], [0.035, 0]], L.blue); hand(hd, 0.028, L.pale); P(c, ball(0.07), L.gold, s * 0.17, 0.11, 0, 0, 0, -s * 0.3, 1.15, 0.45, 1); u.arms.push(a); u.hands.push(hd); }
    const st = u.hands[1]; P(st, cyl(0.014, 0.014, 0.9), L.wood, 0, 0.02, 0.04); P(st, new THREE.OctahedronGeometry(0.06), L.eIce, 0, 0.53, 0.04); for (let i = 0; i < 3; i++) tube(st, [[0, 0.44, 0.04], [Math.sin(i * 2.1) * 0.09, 0.53, 0.04 + Math.cos(i * 2.1) * 0.09], [Math.sin(i * 2.1) * 0.03, 0.62, 0.04 + Math.cos(i * 2.1) * 0.03]], 0.008, L.gold);
    u.rings = [0, 1].map((i) => ring(b, 0.3 + i * 0.07, 0.006, L.eIce, 0, 0.05, 0)); u.orbs = [0, 1, 2].map(() => { const o = joint(b); P(o, ball(0.032), L.eIce); for (let k = 0; k < 6; k++) P(o, cone(0.005, 0.1), L.eIce, 0, 0, 0, k, k * 2.1, k * 1.3); return o; }); return 1.14; }
};
function materials6() {
  const mk = (base, draw, rough, metal, more) => std(Object.assign({ roughness: rough, metalness: metal }, tex(base, (g, n) => { draw(g, n); blotch(['rgba(85,0,0,.5)', 'rgba(20,4,4,.45)'], 34)(g, n); }), more));
  L.gore = std({ color: 0x5c0505, roughness: 0.12, metalness: 0.3 }); L.sac = std({ color: 0xbdb6a0, roughness: 0.15, transparent: true, opacity: 0.8 }); L.rag = mk('#3a342a', veins('rgba(10,8,5,.8)', 80), 0.95, 0, { side: THREE.DoubleSide });
  const specks = (cols, n) => blotch(cols, n), cracks = veins('rgba(10,8,6,.9)', 45);
  L.bone = mk('#cdbf9c', (g, n) => { specks(['rgba(110,80,40,.35)', 'rgba(60,40,20,.3)'], 110)(g, n); veins('rgba(70,50,30,.55)', 30)(g, n); }, 0.55, 0.05);
  L.stone = mk('#77726a', (g, n) => { specks(['rgba(40,36,30,.5)', 'rgba(180,170,150,.25)'], 220)(g, n); cracks(g, n); }, 0.88, 0.05, { flatShading: true });
  L.armor = mk('#3c404a', (g, n) => { panel([[0, 0, 128, 128], [128, 128, 128, 128]])(g, n); veins('rgba(200,210,230,.35)', 40)(g, n); }, 0.27, 0.85);
  const lavaMap = tex('#000000', veins('#ff6a10', 40)).map; L.lava = mk('#2a110c', (g, n) => { specks(['rgba(90,25,10,.6)', 'rgba(5,2,2,.7)'], 140)(g, n); cracks(g, n); }, 0.6, 0.2, { emissive: 0xffffff, emissiveMap: lavaMap, emissiveIntensity: 1.3 });
  L.hide = mk('#8c6a4c', (g, n) => { specks(['rgba(90,45,30,.35)', 'rgba(190,140,100,.25)'], 180)(g, n); veins('rgba(80,30,30,.45)', 45)(g, n); }, 0.62, 0.05);
  L.fur = mk('#241a15', veins('rgba(150,110,70,.3)', 260), 0.75, 0.1); L.ice = mk('#6fa8cf', (g, n) => { for (let y = 0; y < n; y += 18) for (let x = (y / 18 % 2) * 12; x < n; x += 24) { g.strokeStyle = '#1c3f66'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 12, 0, Math.PI); g.stroke(); } }, 0.18, 0.45);
  L.robe = mk('#24143c', (g, n) => { specks(['rgba(0,0,0,.5)', 'rgba(80,40,110,.3)'], 90)(g, n); veins('rgba(60,200,120,.3)', 12)(g, n); }, 0.85, 0.02, { side: THREE.DoubleSide }); L.blue = mk('#1d3566', veins('rgba(230,200,90,.5)', 18), 0.55, 0.2, { side: THREE.DoubleSide });
  L.cape = mk('#4a060e', specks(['rgba(0,0,0,.45)'], 70), 0.7, 0.05, { side: THREE.DoubleSide }); L.wood = mk('#4c3018', veins('rgba(20,10,4,.8)', 70), 0.7, 0); L.rusty = mk('#7a6a5c', specks(['rgba(130,60,20,.6)', 'rgba(30,20,12,.5)'], 120), 0.45, 0.75);
  const c = (color, rough, metal, more) => std(Object.assign({ color, roughness: rough, metalness: metal || 0 }, more));
  L.suit = c(0x14101a, 0.4, 0.2); L.leather = c(0x3a2416, 0.65); L.horn = c(0x1c1410, 0.3, 0.2); L.pale = c(0xd6c6c4, 0.5); L.white = c(0xe8e2d8, 0.4); L.hair = c(0x0c0808, 0.45, 0.2); L.redm = c(0x7a0a0a, 0.3, 0.6); L.moss = c(0x2f4a18, 0.9); L.void = c(0x000000, 1);
  L.membrane = c(0x3a0c08, 0.6, 0, { side: THREE.DoubleSide, emissive: 0x220500 }); L.iceWing = c(0x90d0ff, 0.15, 0.3, { side: THREE.DoubleSide, transparent: true, opacity: 0.65 }); L.crystal = c(0xbfe8ff, 0.08, 0.5, { emissive: 0x1a5070 });
  L.eRed = glow(0xff1808, 2.6); L.eOr = glow(0xff8a10, 2.4); L.eGr = glow(0x40ff70, 2.4); L.eIce = glow(0x70d8ff, 2.6);
}
function model(e) {
  const g = new THREE.Group(), u = g.userData = { legs: [], arms: [], seg: [], ph: 0, a: 0, hp: e.hp, fl: 0 }, id = BUILD[e.type] ? e.type : 'skel';
  u.form = id === 'spider' ? 'spider' : id === 'lich' || id === 'storm' ? 'float' : id;
  HI = id !== 'skel'; u.extra = []; u.float = []; g.scale.setScalar(BUILD[id](u, g)); if (HI) HORROR[id](u, u.chest || g.children[0]); else wreckSkel(u, g); HI = false;
  const own = new Map(); g.traverse((o) => { const m = o.material; if (m && m.emissive && !m.emissiveMap && m.emissiveIntensity === 1) { if (!own.has(m)) own.set(m, m.clone()); o.material = own.get(m); } });   // copie private: il lampo quando viene colpito e solo suo
  u.mats = [...own.values()].map((m) => [m, m.emissive.getHex()]); L.scene.add(g); return g;
}
const geo = {};
function anim(m, e, dt) {
  const u = m.userData, k = 1 - Math.exp(-dt * 12), moved = Math.hypot(e.x - (u.x ?? e.x), e.y - (u.y ?? e.y)); u.x = e.x; u.y = e.y; u.ph += moved * 9;
  if (e.hp < u.hp) u.fl = 0.1; u.hp = e.hp; u.fl -= dt; for (const [mm, base] of u.mats) mm.emissive.setHex(u.fl > 0 ? 0x661500 : base);
  if (u.skel) { if (e.alive) u.a += ((e.state === 'attack' ? 1 : 0) - u.a) * k; animSkel(m, e, dt); return; }
  if (!e.alive) { const d = Math.min(1, e.deathTimer / 0.9); m.rotation.x = -d * d * 1.45; m.position.y = -d * 0.05; return; }
  u.a += ((e.state === 'attack' ? 1 : 0) - u.a) * k;
  m.position.set(e.x, u.form === 'float' ? 0.07 + 0.05 * Math.sin(tNow * 2.2 + e.x) : 0, e.y); m.rotation.y = Math.atan2(player.x - e.x, player.y - e.y); m.rotation.x = u.form === 'spider' ? -u.a * 0.35 : 0;
  u.legs.forEach((l, i) => { if (u.form === 'spider') { l.rotation.y = l.userData.y + Math.sin(u.ph * 1.4 + i * 1.7) * 0.3; l.position.y = Math.max(0, Math.cos(u.ph * 1.4 + i * 1.7)) * 0.04; } else l.rotation.x = Math.sin(u.ph + i * Math.PI) * 0.65; });
  u.arms.forEach((a, i) => { a.rotation.x = -u.a * (2.3 + 0.4 * Math.sin(tNow * 9 + i)) + (1 - u.a) * (Math.sin(u.ph + (1 - i) * Math.PI) * 0.45 + 0.06 * Math.sin(tNow * 2 + i)); });
  u.seg.forEach((s, i) => { s.position.x = Math.sin(tNow * 3 - i * 0.6) * 0.022 * Math.min(1, i / 3); });
  if (u.chest) { const br = 1 + 0.035 * Math.sin(tNow * 2.4 + e.x); u.chest.scale.set(br, 1, br); }
  u.extra.forEach((x, i) => { x.rotation.x = -u.a * 1.6 + Math.sin(tNow * 5 + i * 2) * 0.35; }); u.float.forEach((x, i) => { x.position.y = 0.2 + Math.sin(tNow * 2.6 + i * 3) * 0.08; x.rotation.z = Math.sin(tNow * 4 + i) * 0.6; });
  if (u.head && rnd() < 0.03) u.head.rotation.z = (rnd() - 0.5) * 0.9; else if (u.head) u.head.rotation.z *= 0.9;
  if (u.jaw) u.jaw.rotation.x = u.a * 0.55 + 0.08 * Math.max(0, Math.sin(tNow * 3 + e.x));
  if (u.wings) u.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (Math.sin(tNow * (u.form === 'wyrm' ? 4 : 2.2)) * (u.form === 'vamp' ? 0.05 : 0.3) + u.a * 0.25); });
  if (u.tail) u.tail.rotation.y = Math.sin(tNow * 2.4) * 0.45;
  if (u.orbs) u.orbs.forEach((o, i) => { const a = tNow * (1.4 + u.a * 3) + i * TAU / u.orbs.length; o.position.set(Math.cos(a) * 0.34, 0.08 + Math.sin(a * 2) * 0.09, Math.sin(a) * 0.34); });
  if (u.pincers) u.pincers.forEach((p, i) => { p.rotation.z = (i ? 1 : -1) * (0.15 + 0.3 * Math.max(0, Math.sin(tNow * (4 + u.a * 8)))); });
  if (u.head) u.head.rotation.x = -u.a * 0.35 + 0.06 * Math.sin(tNow * 1.7); if (u.rings) u.rings.forEach((r, i) => r.rotation.set(tNow * (1.3 + i), tNow * (0.9 - i * 0.4), 0));
}
function build() {
  const S = L.scene = new THREE.Scene(); S.background = new THREE.Color(0x061007); S.fog = new THREE.FogExp2(0x0b1a0d, 0.085); materials(); materials6(); L.mesh.clear(); L.pools = {}; L.fp = [];
  const mat = (base, draw, rough, metal, rep) => std(Object.assign({ roughness: rough, metalness: metal }, tex(base, draw, rep)));
  const rust = blotch(['rgba(120,62,18,.55)', 'rgba(30,70,15,.35)', 'rgba(15,12,8,.45)'], 110);
  const wallM = mat('#666a5c', (g, n) => { panel([[0, 0, 128, 180], [128, 0, 128, 180], [0, 180, 256, 76]])(g, n); rust(g, n); }, 0.45, 0.55);
  const floorM = mat('#45483f', (g, n) => { panel([[0, 0, 128, 128], [128, 0, 128, 128], [0, 128, 128, 128], [128, 128, 128, 128]])(g, n); rust(g, n); }, 0.32, 0.6, N);
  L.iron = mat('#7b8088', rust, 0.3, 0.85); L.bone = std({ color: 0xcfc4a4, roughness: 0.55 }); L.gold = std({ color: 0xd0a030, metalness: 0.9, roughness: 0.25 }); L.cape = std({ color: 0x40040c, roughness: 0.7, side: THREE.DoubleSide }); L.bump = tex('#888888', veins('#222222', 60)).normalMap;
  L.ringG = new THREE.RingGeometry(0.85, 1, 64); L.waveG = new THREE.TorusGeometry(0.5, 0.03, 8, 64); L.beamG = new THREE.CylinderGeometry(0.035, 0.035, 1, 16).rotateX(Math.PI / 2);
  L.rib = new THREE.TorusGeometry(0.085, 0.01, 10, 36); geo.cape = new THREE.CylinderGeometry(0.12, 0.3, 0.66, 40, 6, true, Math.PI * 0.6, Math.PI * 0.8); geo.robe = new THREE.CylinderGeometry(0.09, 0.27, 0.66, 40, 10, true); geo.robe.translate(0, 0.02, 0);
  const inst = (gm, m, list, sh) => { if (!list.length) return; const I = new THREE.InstancedMesh(gm, m, list.length), o = new THREE.Object3D(); list.forEach(([x, y, z, rx, ry, rz], i) => { o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); o.updateMatrix(); I.setMatrixAt(i, o.matrix); }); I.castShadow = sh !== false; I.receiveShadow = true; I.frustumCulled = false; S.add(I); };
  const walls = [], stripe = [], pipes = [], flange = [], vats = [], pools = [], beams3 = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = y * N + x;
    if (!map[c]) { if (liq[c]) pools.push([x + 0.5, 0.012, y + 0.5, -Math.PI / 2]); if (y % 5 === 2) beams3.push([x + 0.5, 1.19, y + 0.5]); continue; }
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => x + a >= 0 && x + a < N && y + b >= 0 && y + b < N && !map[c + a + b * N]); if (!side) continue;
    walls.push([x + 0.5, 0.625, y + 0.5]); stripe.push([x + 0.5, 0.09, y + 0.5]);
    const px = x + 0.5 + side[0] * 0.58, pz = y + 0.5 + side[1] * 0.58, rot = side[0] ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2];
    pipes.push([px, 1.0, pz, ...rot], [px - side[0] * 0.03, 0.86, pz - side[1] * 0.03, ...rot]); if ((x + y) % 2) flange.push([px, 1.0, pz, ...rot]);
    if ((x * 7 + y * 13) % 11 === 0) vats.push([x + 0.5 + side[0] * 0.52, 0.5, y + 0.5 + side[1] * 0.52]);
  }
  inst(new THREE.BoxGeometry(1, 1.25, 1), wallM, walls); inst(new THREE.BoxGeometry(1.03, 0.18, 1.03), K3().hazard, stripe);
  inst(new THREE.CylinderGeometry(0.045, 0.045, 1.02, 20), L.iron, pipes); inst(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 24), L.iron, flange);
  inst(new THREE.BoxGeometry(1, 0.09, 0.08), L.iron, beams3, false);
  const toxic = tex('#1c7a10', blotch(['rgba(150,255,40,.8)', 'rgba(10,60,0,.7)', 'rgba(220,255,120,.6)'], 130)).map; L.toxic = toxic;
  const liqM = std({ color: 0x041400, emissive: 0xffffff, emissiveMap: toxic, emissiveIntensity: 1.1, roughness: 0.08, metalness: 0.2 });
  inst(new THREE.PlaneGeometry(1, 1), liqM, pools, false);
  inst(new THREE.CylinderGeometry(0.2, 0.2, 0.7, 32), std({ color: 0x103000, emissive: 0x9fff60, emissiveMap: toxic, roughness: 0.05, transparent: true, opacity: 0.85 }), vats, false);
  for (const h of [0.12, 0.88]) inst(new THREE.CylinderGeometry(0.23, 0.23, 0.08, 32), L.iron, vats.map(([x, , z]) => [x, h, z]));
  part(S, new THREE.PlaneGeometry(N, N), floorM, N / 2, 0, N / 2, false).rotation.x = -Math.PI / 2; part(S, new THREE.PlaneGeometry(N, N), std({ color: 0x14160f, roughness: 0.8 }), N / 2, 1.25, N / 2, false).rotation.x = Math.PI / 2;
  L.lampM = glow(0xe8ffb0, 2); for (const c of chands) part(S, box(0.4, 0.05, 0.4), L.lampM, c.x, 1.2, c.y, false);
  L.hemi = new THREE.HemisphereLight(0xa8d8a0, 0x201408, 0.5); S.add(L.hemi);
  L.lamps = []; for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xd8ff90, 0, 8, 1.6); S.add(l); L.lamps.push(l); }
  L.key = new THREE.SpotLight(0xfff0d0, 1.6, 13, 1.1, 0.85, 1.2); L.key.castShadow = true; L.key.shadow.mapSize.set(1024, 1024); L.key.shadow.camera.near = 0.1; L.key.shadow.bias = -0.0015; S.add(L.key, L.key.target);
  L.cam = new THREE.PerspectiveCamera(T3.cam.fov, T3.cam.aspect, 0.05, 45);
  const col = { bone: 0xf0e8d0, boulder: 0x6a6258, skull: 0xd8ffd0, plasma: 0x40ff80, dark: 0x9030ff, web: 0xffffff, venom: 0x90ff20, fire: 0xff6a10, ice: 0x80e0ff, bat: 0x301020, bullet: 0xffe080, throw: 0x9a7040 };
  L.sm = {}; for (const k in col) L.sm[k] = k === 'boulder' || k === 'throw' || k === 'bone' ? std({ color: col[k], roughness: 0.7 }) : glow(col[k], 2.2);
  L.add = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
}
const K3 = () => window.KIT3.M;
function sync(key, arr, make, set) {   // un modello per ogni colpo, esplosione, fiamma...
  const p = L.pools[key] || (L.pools[key] = []); while (p.length < arr.length) { const m = make(); L.scene.add(m); p.push(m); }
  p.forEach((m, i) => { const o = arr[i]; m.visible = !!o; if (o) set(m, o, i); });
}
const mesh = (gm, m) => () => new THREE.Mesh(gm, m());
function draw(dt) {
  if (!L.scene) build();
  const S = L.scene, px = player.x, py = player.y, dx = player.dirX, dy = player.dirY, cam = L.cam, k = shake && shake.t > 0 ? shake.a * shake.t / shake.max * 0.004 : 0;
  cam.position.set(px + (Math.random() - 0.5) * k, 0.5 + (Math.random() - 0.5) * k, py); cam.lookAt(px + dx, 0.5, py + dy);
  L.hemi.intensity = 0.55 * powerK; L.key.intensity = 0.3 + 1.4 * powerK; L.key.position.set(px - dy * 0.35, 1.15, py + dx * 0.35); L.key.target.position.set(px + dx * 2.6, 0.2, py + dy * 2.6);
  const near = chands.slice().sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py));
  L.lamps.forEach((l, i) => { const c = near[i]; l.intensity = c ? 1.25 * powerK : 0; if (c) l.position.set(c.x, 1.05, c.y); }); L.lampM.emissiveIntensity = 0.1 + 2 * powerK; L.toxic.offset.set(tNow * 0.03, Math.sin(tNow * 0.4) * 0.1);
  for (const e of enemies) { let m = L.mesh.get(e); const on = Math.hypot(e.x - px, e.y - py) < 18; if (!m) { if (!on) continue; m = model(e); L.mesh.set(e, m); } m.visible = on && !(e.type === 'skel' && !e.alive && e.deathTimer > 5); if (m.visible) anim(m, e, dt); }
  for (const [o, m] of L.mesh) if (o.alive !== undefined && !enemies.includes(o)) m.visible = false;
  const item = (o, fn, x, y, z) => { let m = L.mesh.get(o); if (!m) { try { m = K0.swap(fn()); } catch (err) { m = new THREE.Mesh(box(0.2, 0.2, 0.2), L.gold); } m.traverse((c) => { c.castShadow = true; }); S.add(m); L.mesh.set(o, m); } m.position.set(x, y, z); return m; };
  for (const q of pickups) { if (q.taken) { const m = L.mesh.get(q); if (m) m.visible = false; continue; } item(q, () => t3Pickup(q.kind === 'arm' ? 'arm' + q.t : q.kind === 'ammo' ? 'ammo' + q.w : q.kind), q.x, 0.22 + Math.sin(tNow * 2.5 + q.x) * 0.03, q.y).rotation.y = tNow * 1.5; }
  for (const q of props) { const m = item(q, () => t3Props(q), q.x, 0, q.y), lid = m.userData.lid; if (lid) lid.rotation.x += ((q.open ? -1.7 : 0) - lid.rotation.x) * Math.min(1, dt * 6); }
  sync('es', eShots, mesh(ball(0.07), () => L.sm.fire), (m, s) => { m.material = L.sm[s.kind] || L.sm.fire; m.position.set(s.x, 0.45, s.y); m.scale.setScalar(s.kind === 'boulder' ? 2.6 : s.kind === 'bullet' ? 0.35 : s.big || 1); m.rotation.set(tNow * 9, tNow * 7, 0); });
  sync('pr', projectiles.filter((p) => p.kind !== 'flame' && p.kind !== 'fireball'), mesh(ball(0.03), () => L.sm.bullet), (m, p) => { m.position.set(p.x, p.z === undefined ? 0.45 : p.z, p.y); m.scale.setScalar(p.splash ? 2.2 : 1); });
  sync('ex', explosions, mesh(ball(0.5), () => L.add(0xff8020, 0.8)), (m, x) => { const t = x.timer / x.maxTime; m.position.set(x.x, 0.45, x.y); m.scale.setScalar(0.3 + t * 1.8); m.material.opacity = 0.85 * (1 - t); });
  sync('st', strikes, mesh(L.ringG, () => L.add(0xff2010, 0.8)), (m, s) => { m.position.set(s.x, 0.03, s.y); m.rotation.x = -Math.PI / 2; m.scale.setScalar(s.r); m.material.opacity = 0.45 + 0.4 * Math.sin(tNow * 16); });
  sync('fx', fxs, mesh(L.waveG, () => L.add(0xffffff, 1)), (m, f) => { const t = f.t / f.life; m.position.set(f.x, 0.08, f.y); m.rotation.x = Math.PI / 2; m.scale.setScalar(f.s0 + (f.s1 - f.s0) * t); m.material.opacity = 1 - t; m.material.color.setHex(f.cv === 'ringR' ? 0xff5020 : 0xcfe8ff); });
  K0.burn(S, L.fp);
  sync('be', beams, mesh(L.beamG, () => L.add(0xc070ff, 0.85)), (m, b) => { const ex = b.e.x, ey = b.e.y; m.position.set((ex + px) / 2, 0.45, (ey + py) / 2); m.scale.set(1 + Math.random(), 1 + Math.random(), Math.hypot(px - ex, py - ey)); m.lookAt(px, 0.45, py); });
  try { const wm = t3MarksGet(); if (wm.g.parent !== S) S.add(wm.g); t3MarksStep(); } catch (err) {}   // fori e bruciature, come nei primi piani
  const R = T3.gl, old = [R.toneMapping, R.toneMappingExposure, R.outputEncoding, R.shadowMap.enabled];
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.render(S, cam);
  [R.toneMapping, R.toneMappingExposure, R.outputEncoding, R.shadowMap.enabled] = old;
}
const load0 = loadFloor, render0 = render3D; let last = 0;
loadFloor = function (p) { K0.release(L.scene); L.scene = null; load0(p); };
render3D = function () {
  if (curFloor !== 4 || !gameStarted || typeof THREE === 'undefined') return render0();
  try {
    if (!T3.on) t3Init(); T3.cv.style.display = '';
    const now = performance.now(), dt = Math.min(0.05, (now - (last || now)) / 1000) || 0.016; last = now; draw(dt);
    T3.vmOn = false; if (!T3.vmFailed) { try { t3VMRender(); T3.vmOn = true; } catch (err) { T3.gl.autoClear = true; } }
    ctx.clearRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT); renderGun(); renderMinimap();
    return true;
  } catch (err) { console.error('Livello 6:', err); return false; }
};
})();
