/* ######################################################################
   CASTEDDISH - Piano 3 in 3D (Three.js)
   PALUDE MALEDETTA (e il terzo livello del menu): muri di pietra coperta di muschio e di tronchi, fango, pozze d'acqua che
   rallentano, soffitto di chiome e nuvole, lanterne, funghi che brillano, streghe in 3D con cappello, ciocche di capelli e bastone,
   oggetti di scena veri (ceppi, rocce, canne, barca, calderone, alberi morti, lapidi, spaventapasseri, totem...), lucciole e nebbia.
   Tutto quello che e in comune con i piani 1 e 2 (motore 3D T3, raccoglibili, casse e bauli, braccio e armi in prima persona,
   segni d'impatto sui muri, sangue, rottura degli oggetti) arriva da world-3d.js.
   Se qualcosa va storto, il piano 3 torna da solo al motore 2D (gli altri piani non cambiano).
   Sezioni, in ordine: texture (A), attrezzi per le forme (B), livello (C), strega (D), arredi (E), aggiornamento a ogni fotogramma (F)
   ###################################################################### */

/* ======================================================================
   CASTEDDISH - Piano 3: configurazione e texture
   Ogni texture e una cella (un muro alto 2,8 m): il colore si calcola su una griglia di 256 punti, poi si ingrandisce a 512 e
   sopra si disegnano i dettagli fini. Nascono solo quando servono e restano in cache.
   ====================================================================== */
const L3 = { mats: {}, tex: {}, ready: false, lan: [], wisps: [], sway: [], pulse: [] };
const L3CFG = { ambient: 0.19, hand: 1.0, torch: 1.75, fog: 0.165, wisps: 46, witchLight: 1.5 };   // luminosita del piano 3: alza o abbassa questi numeri. witchLight: la luce che il bastone della strega butta intorno
const L3S = 512, L3P = 256;
const L3D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const l3Cv = () => hwCv(L3S, L3S);
const l3Fld = (R, cells) => hwFbm(R, L3P, cells);              // campo morbido a 256 punti (indice y * 256 + x)
const l3Mx = (c, r, g, b, t) => { c[0] += (r - c[0]) * t; c[1] += (g - c[1]) * t; c[2] += (b - c[2]) * t; };   // mescola il colore c verso (r,g,b), senza creare oggetti
const l3K = (r, g, b) => [r / 255, g / 255, b / 255];
const l3Hex = (h) => { const n = parseInt(String(h).replace('#', ''), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const l3Mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const l3Lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// griglia di calcolo a 256 punti: fn(x, y, c) scrive in c il colore; poi tutto si ingrandisce a 512 (ritorna il canvas)
function l3Pass(fn) {
  const cs = document.createElement('canvas'); cs.width = cs.height = L3P;
  const gs = cs.getContext('2d'), im = gs.createImageData(L3P, L3P), d = im.data, c = [0, 0, 0];
  for (let y = 0, k = 0; y < L3P; y++) for (let x = 0; x < L3P; x++, k += 4) { fn(x, y, c); d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; }   // il Uint8ClampedArray limita da solo a 0..255
  gs.putImageData(im, 0, 0);
  const cv = l3Cv(), g = cv[1]; g.imageSmoothingEnabled = true; g.drawImage(cs, 0, 0, L3S, L3S);
  return cv[0];
}
const l3Ctx = (cv) => cv.getContext('2d');

// ---------------- pietra coperta di muschio: blocchi irregolari, malta scura, muschio che sale dal basso, colate ----------------
function l3StoneTex(v) {
  const R = hwRng(7001 + v * 131), wx = l3Fld(R, 6), wy = l3Fld(R, 6), mo = l3Fld(R, 5), fi = l3Fld(R, 16), st = l3Fld(R, 22), cr = l3Fld(R, 9);
  const bw = 64, bh = 42, c0 = [[96, 104, 92], [106, 102, 90], [88, 100, 98]][v % 3];
  const cv = l3Pass((x, y, c) => {
    const i = y * L3P + x, xx = x + (wx[i] - 0.5) * 16, yy = y + (wy[i] - 0.5) * 12;
    const ri = Math.floor(yy / bh), gx = xx + (ri & 1) * bw / 2, bi = Math.floor(gx / bw), lx = gx - bi * bw, ly = yy - ri * bh;
    const e = Math.min(lx, bw - lx, ly, bh - ly), hb = hwHash(((bi % 4) + 4) % 4, ((ri % 6) + 6) % 6, v + 11), low = y / L3P;
    let t = 0.78 + (hb - 0.5) * 0.42 + (fi[i] - 0.5) * 0.3;
    if (e < 3) t *= 0.3 + 0.2 * e; else if (e < 7) t *= 0.9 + 0.02 * (e - 3) + (ly < 9 || lx < 9 ? 0.07 : 0);
    c[0] = c0[0] * t; c[1] = c0[1] * t; c[2] = c0[2] * t;
    if (cr[i] > 0.47 && cr[i] < 0.485) l3Mx(c, 12, 14, 10, 0.7);   // crepe sottili
    const mm = hwSs(0.5, 0.68, mo[i] * 0.78 + low * low * 0.55 + (fi[i] - 0.5) * 0.3 + (e < 5 ? 0.09 : 0));   // muschio: piu fitto in basso e nelle fughe
    l3Mx(c, 52 + fi[i] * 44, 92 + fi[i] * 44, 34 + fi[i] * 12, mm * 0.9);
    const sk = hwSs(0.6, 0.8, st[(y >> 3) * L3P + x]) * (0.3 + 0.7 * (1 - low));   // colate scure verticali
    l3Mx(c, 18, 28, 16, sk * 0.4);
    l3Mx(c, 20, 30, 22, hwSs(0.72, 1, low) * 0.35);   // umido: la base e piu scura
  });
  const g = l3Ctx(cv), R2 = hwRng(7002 + v);
  for (let i = 0; i < 16; i++) { const x = 20 + R2() * 470, y = 20 + R2() * 470; g.fillStyle = 'rgba(120,150,70,0.35)'; g.beginPath(); g.ellipse(x, y, 3 + R2() * 7, 2 + R2() * 4, R2() * 3, 0, 7); g.fill(); }   // ciuffetti di lichene
  return { cv, bump: 1.7 };
}

// ---------------- corteccia: solchi verticali, licheni, muschio in basso ----------------
function l3BarkTex(v) {
  const R = hwRng(7301 + v * 97), wx = l3Fld(R, 8), mo = l3Fld(R, 4), fi = l3Fld(R, 30), lc = l3Fld(R, 6);
  const cv = l3Pass((x, y, c) => {
    const ys = (y >> 2) * L3P + x, i = y * L3P + x, low = y / L3P;
    const ridge = Math.abs(Math.sin(Math.PI * (x / L3P * (10 + v * 2) + (wx[ys] - 0.5) * 1.8)));
    let t = 0.5 + 0.55 * ridge + (fi[ys] - 0.5) * 0.3;
    if (ridge < 0.16) t *= 0.25 + 2 * ridge;   // fessure
    c[0] = 76 * t; c[1] = 57 * t; c[2] = 38 * t;
    l3Mx(c, 112, 128, 92, hwSs(0.62, 0.78, lc[ys] + fi[i] * 0.08) * 0.5);   // lichene
    l3Mx(c, 50, 88, 32, hwSs(0.55, 0.75, mo[ys] * 0.7 + low * low * 0.6) * 0.85);   // muschio verso il basso
  });
  return { cv, bump: 2.2 };
}

// ---------------- fango del pavimento (si ripete ogni 4 celle): erba, pozze scure, sassi, foglie, radici ----------------
function l3MudTex() {
  const R = hwRng(7501), a = l3Fld(R, 4), b = l3Fld(R, 9), g = l3Fld(R, 6), w = l3Fld(R, 5), fi = l3Fld(R, 40);
  const cv = l3Pass((x, y, c) => {
    const i = y * L3P + x, t = 0.72 + a[i] * 0.55 + (fi[i] - 0.5) * 0.35;
    c[0] = 52 * t; c[1] = 42 * t; c[2] = 28 * t;
    l3Mx(c, 24, 22, 16, hwSs(0.6, 0.72, w[i]) * 0.8);   // pozze scure
    l3Mx(c, 60 + fi[i] * 34, 88 + fi[i] * 34, 30, hwSs(0.55, 0.7, g[i] * 0.8 + b[i] * 0.2) * 0.8);   // chiazze d'erba
    if (b[i] > 0.58 && fi[i] > 0.62) l3Mx(c, 90, 78, 50, 0.4);   // fango secco a grumi
  });
  const g2 = l3Ctx(cv), R2 = hwRng(7502);
  for (let i = 0; i < 46; i++) { const x = 16 + R2() * 480, y = 16 + R2() * 480, r = 2 + R2() * 6; g2.fillStyle = R2() < 0.5 ? 'rgba(104,104,92,0.9)' : 'rgba(70,72,62,0.9)'; g2.beginPath(); g2.ellipse(x, y, r, r * 0.7, R2() * 3, 0, 7); g2.fill(); g2.fillStyle = 'rgba(255,255,255,0.12)'; g2.beginPath(); g2.ellipse(x - 1, y - 1, r * 0.5, r * 0.3, 0, 0, 7); g2.fill(); }
  for (let i = 0; i < 30; i++) { const x = 16 + R2() * 480, y = 16 + R2() * 480; g2.fillStyle = ['rgba(120,78,30,0.8)', 'rgba(86,62,26,0.8)', 'rgba(70,90,30,0.8)'][i % 3]; g2.beginPath(); g2.ellipse(x, y, 5 + R2() * 5, 2 + R2() * 2, R2() * 6, 0, 7); g2.fill(); }
  g2.lineCap = 'round'; for (let i = 0; i < 7; i++) { let x = 30 + R2() * 440, y = 30 + R2() * 440, an = R2() * 6.28; g2.strokeStyle = 'rgba(46,34,22,0.9)'; g2.lineWidth = 2 + R2() * 3; g2.beginPath(); g2.moveTo(x, y); for (let s = 0; s < 5; s++) { an += (R2() - 0.5) * 1.2; x += Math.cos(an) * 16; y += Math.sin(an) * 16; g2.lineTo(x, y); } g2.stroke(); }
  return { cv, bump: 1.4 };
}

// ---------------- acqua stagnante: verde scuro, tappeti d'alghe, lenticchia d'acqua, riflessi ----------------
function l3WaterTex() {
  const R = hwRng(7701), a = l3Fld(R, 4), b = l3Fld(R, 8), g = l3Fld(R, 6), fi = l3Fld(R, 30);
  const cv = l3Pass((x, y, c) => {
    const i = y * L3P + x, t = 0.75 + a[i] * 0.6;
    c[0] = 16 * t; c[1] = 40 * t; c[2] = 28 * t;
    l3Mx(c, 72 + fi[i] * 30, 108 + fi[i] * 30, 40, hwSs(0.58, 0.72, g[i]) * 0.7);   // tappeti d'alghe
    const rp = Math.abs(b[i] - 0.5); if (rp < 0.035) l3Mx(c, 90, 130, 110, (1 - rp / 0.035) * 0.35);   // increspature chiare
  });
  const g2 = l3Ctx(cv), R2 = hwRng(7702);
  for (let i = 0; i < 70; i++) { const x = 14 + R2() * 484, y = 14 + R2() * 484; g2.fillStyle = 'rgba(112,158,64,0.8)'; g2.beginPath(); g2.ellipse(x, y, 2 + R2() * 3, 1.5 + R2() * 2, R2() * 3, 0, 7); g2.fill(); }
  g2.lineWidth = 1.5; for (let i = 0; i < 14; i++) { const x = 40 + R2() * 430, y = 40 + R2() * 430, r = 8 + R2() * 18; g2.strokeStyle = 'rgba(170,210,180,0.35)'; g2.beginPath(); g2.ellipse(x, y, r, r * 0.45, 0, 0, 7); g2.stroke(); }
  return { cv, bump: 0.5 };
}

// ---------------- chiome e nuvole: sagome scure di fogliame con spiragli di cielo chiaro di luna ----------------
function l3CanopyTex() {
  const R = hwRng(7901), cl = l3Fld(R, 5), lf = l3Fld(R, 10), lf2 = l3Fld(R, 26), th = l3Fld(R, 3);
  return l3Pass((x, y, c) => {
    const i = y * L3P + x, k = hwSs(0.38, 0.72, cl[i]);
    c[0] = 16 + 78 * k; c[1] = 30 + 92 * k; c[2] = 32 + 86 * k;   // cielo e nuvole
    const m = lf[i] * 0.55 + lf2[i] * 0.45 + (th[i] - 0.5) * 0.18, d = hwSs(0.455, 0.53, m);   // fogliame
    const rim = d * (1 - hwSs(0.53, 0.6, m));
    l3Mx(c, 9 + rim * 30, 17 + rim * 46, 10 + rim * 22, d * 0.97);
  });
}

// ---------------- carte con trasparenza: muschio che pende, ciuffi d'erba, aloni, nebbia ----------------
function l3MossTex() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const g = cv.getContext('2d'), R = hwRng(8101);
  g.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const x0 = 4 + R() * 120, L = 70 + R() * 170, w = 2.5 + R() * 3.5, sw = (R() - 0.5) * 18, col = [[74, 108, 44], [58, 92, 36], [92, 122, 58], [46, 74, 32]][i % 4];
    g.strokeStyle = 'rgb(' + col.join(',') + ')'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, 0);
    for (let s = 1; s <= 8; s++) { const t = s / 8; g.lineTo(x0 + Math.sin(t * 3.1 + i) * sw * t, L * t); }
    g.stroke();
    g.fillStyle = 'rgb(' + col.join(',') + ')'; g.beginPath(); g.arc(x0 + Math.sin(3.1 + i) * sw, L, w * 0.8, 0, 7); g.fill();
  }
  g.fillStyle = 'rgb(54,84,34)'; g.fillRect(0, 0, 128, 12);
  return cv;
}
function l3GrassTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), R = hwRng(8201);
  for (let i = 0; i < 16; i++) {
    const x = 8 + R() * 48, h = 20 + R() * 40, bend = (R() - 0.5) * 22, gr = g.createLinearGradient(0, 64, 0, 64 - h);
    gr.addColorStop(0, 'rgb(34,56,24)'); gr.addColorStop(1, i % 3 ? 'rgb(96,132,54)' : 'rgb(128,150,70)');
    g.strokeStyle = gr; g.lineWidth = 1.6 + R() * 1.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + bend * 0.4, 64 - h * 0.6, x + bend, 64 - h); g.stroke();
  }
  return cv;
}
function l3HaloTex() {
  if (L3.tex.halo) return L3.tex.halo;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.55)'); r.addColorStop(0.6, 'rgba(255,255,255,0.14)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return L3.tex.halo = new THREE.CanvasTexture(cv);
}
function l3MistTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), im = g.createImageData(128, 128), R = hwRng(8301), f = hwFbm(R, 128, 4), f2 = hwNoise(R, 9, 9, 128);
  for (let i = 0; i < 128 * 128; i++) { const a = hwSs(0.42, 0.78, f[i] * 0.7 + f2[i] * 0.3); im.data[i * 4] = 170; im.data[i * 4 + 1] = 200; im.data[i * 4 + 2] = 180; im.data[i * 4 + 3] = a * 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// tessera di rumore a toni di grigio: da' un po' di grana a pelle e stoffe
function l3GrainTex() {
  if (L3.tex.grain) return L3.tex.grain;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), im = g.createImageData(128, 128), R = hwRng(8401), f = hwNoise(R, 16, 16, 128);
  for (let i = 0; i < 128 * 128; i++) { const v = 96 + f[i] * 120 + (R() - 0.5) * 30; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return L3.tex.grain = t;
}

// materiali del livello (si creano una volta sola)
function l3Mat(key, make, o) {
  let m = L3.mats[key];
  if (!m) {
    const t = make(), tx = hwTex(t.cv); o = o || {};
    m = new THREE.MeshStandardMaterial({ map: tx, bumpMap: tx, bumpScale: t.bump * (o.bump || 1), roughness: o.rough || 0.95, metalness: o.metal || 0 });
    L3.mats[key] = m;
  }
  return m;
}
const l3StoneMat = (v) => l3Mat('st' + v, () => l3StoneTex(v));
const l3BarkMat = (v) => l3Mat('bk' + v, () => l3BarkTex(v));
function l3Plain(key, make) { return L3.mats[key] || (L3.mats[key] = make()); }

/* ======================================================================
   CASTEDDISH - Piano 3: attrezzi per costruire le forme
   Una "mesh" M raccoglie triangoli con colore per vertice (si unisce tutto in una sola chiamata di disegno).
   ====================================================================== */
const l3M = () => ({ p: [], n: [], c: [], i: [] });
const l3Frame = (x, y, d) => ({ ox: x + 0.5 + L3D[d][0] * 0.5, oz: y + 0.5 + L3D[d][1] * 0.5, tx: L3D[d][1], tz: -L3D[d][0], nx: L3D[d][0], nz: L3D[d][1] });   // a: lungo il muro, b: altezza, c: in fuori
const l3P = (F, a, b, c) => [F.ox + F.tx * a + F.nx * c, b, F.oz + F.tz * a + F.nz * c];
const l3AX = [1, 0, 0], l3AY = [0, 1, 0], l3AZ = [0, 0, 1];

// parallelepipedo orientato: centro, mezze misure, tre assi (destrorsi), colore
function l3OBox(M, c, h, ax, ay, az, col, flat) {
  const A = [ax, ay, az];
  for (let u = 0; u < 3; u++) for (const s of [1, -1]) {
    const n = [A[u][0] * s, A[u][1] * s, A[u][2] * s], v = A[(u + 1) % 3], w = A[(u + 2) % 3], hv = h[(u + 1) % 3], hw = h[(u + 2) % 3];
    const ce = [c[0] + n[0] * h[u], c[1] + n[1] * h[u], c[2] + n[2] * h[u]];
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(e => [ce[0] + v[0] * hv * e[0] + w[0] * hw * e[1], ce[1] + v[1] * hv * e[0] + w[1] * hw * e[1], ce[2] + v[2] * hv * e[0] + w[2] * hw * e[1]]);
    if (s < 0) q.reverse();
    const k = flat ? 1 : n[1] > 0.5 ? 1 : n[1] < -0.5 ? 0.55 : 0.86, o = M.p.length / 3;
    for (const p of q) { M.p.push(p[0], p[1], p[2]); M.n.push(n[0], n[1], n[2]); M.c.push(col[0] * k, col[1] * k, col[2] * k); }
    M.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
}
function l3Box(M, c, h, col, flat) { l3OBox(M, c, h, l3AX, l3AY, l3AZ, col, flat); }
// assi ruotati: prima attorno a z (rz), poi attorno a y (ry)
function l3Axes(rz, ry) {
  const cz = Math.cos(rz), sz = Math.sin(rz), cy = Math.cos(ry), sy = Math.sin(ry);
  const rot = (v) => [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy];
  return [rot([cz, sz, 0]), rot([-sz, cz, 0]), rot([0, 0, 1])];
}
// cilindro (o cono) tra due punti
function l3Cyl(M, a, b, r0, r1, seg, col, caps) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]) || 1e-4, ax = [d[0] / L, d[1] / L, d[2] / L];
  const ref = Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u = [ax[1] * ref[2] - ax[2] * ref[1], ax[2] * ref[0] - ax[0] * ref[2], ax[0] * ref[1] - ax[1] * ref[0]]; const ul = Math.hypot(u[0], u[1], u[2]) || 1; u = [u[0] / ul, u[1] / ul, u[2] / ul];
  const v = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]], o = M.p.length / 3;
  for (let ring = 0; ring < 2; ring++) {
    const ce = ring ? b : a, r = ring ? r1 : r0;
    for (let j = 0; j <= seg; j++) {
      const an = j / seg * 6.2832, cs = Math.cos(an), sn = Math.sin(an), n = [u[0] * cs + v[0] * sn, u[1] * cs + v[1] * sn, u[2] * cs + v[2] * sn];
      M.p.push(ce[0] + n[0] * r, ce[1] + n[1] * r, ce[2] + n[2] * r); M.n.push(n[0], n[1], n[2]); M.c.push(col[0], col[1], col[2]);
    }
  }
  for (let j = 0; j < seg; j++) { const a0 = o + j, b0 = a0 + 1, c0 = a0 + seg + 1, d0 = c0 + 1; M.i.push(a0, b0, d0, a0, d0, c0); }
  if (caps !== false) for (let ring = 0; ring < 2; ring++) {
    const ce = ring ? b : a, r = ring ? r1 : r0, o2 = M.p.length / 3, s = ring ? 1 : -1;
    M.p.push(ce[0], ce[1], ce[2]); M.n.push(ax[0] * s, ax[1] * s, ax[2] * s); M.c.push(col[0], col[1], col[2]);
    for (let j = 0; j <= seg; j++) { const an = j / seg * 6.2832, cs = Math.cos(an), sn = Math.sin(an); M.p.push(ce[0] + (u[0] * cs + v[0] * sn) * r, ce[1] + (u[1] * cs + v[1] * sn) * r, ce[2] + (u[2] * cs + v[2] * sn) * r); M.n.push(ax[0] * s, ax[1] * s, ax[2] * s); M.c.push(col[0], col[1], col[2]); }
    for (let j = 0; j < seg; j++) { if (ring) M.i.push(o2, o2 + 1 + j, o2 + 2 + j); else M.i.push(o2, o2 + 2 + j, o2 + 1 + j); }
  }
}
function l3Ell(M, c, r, col, seg) {   // ellissoide (teste, sacche, cappelli di fungo)
  seg = seg || 8; const o = M.p.length / 3, rows = seg >> 1;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
    const ph = i / rows * Math.PI, th = j / seg * 6.2832, x = Math.sin(ph) * Math.cos(th), y = Math.cos(ph), z = Math.sin(ph) * Math.sin(th);
    const n = [x / r[0], y / r[1], z / r[2]], nl = Math.hypot(n[0], n[1], n[2]) || 1;
    M.p.push(c[0] + x * r[0], c[1] + y * r[1], c[2] + z * r[2]); M.n.push(n[0] / nl, n[1] / nl, n[2] / nl); M.c.push(col[0], col[1], col[2]);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = o + i * (seg + 1) + j, b = a + 1, c2 = a + seg + 1, d = c2 + 1; M.i.push(a, b, c2, b, d, c2); }
}
// solido di rotazione attorno all'asse y: pts = [[raggio, y], ...] dall'alto in basso o dal basso in alto; jit(j) sposta in giu il bordo ultimo (orlo sfrangiato)
function l3Lathe(M, pts, seg, col, rx, rz, jit) {
  const o = M.p.length / 3, np = pts.length;
  for (let i = 0; i < np; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(np - 1, i + 1)], dr = b[0] - a[0], dy = b[1] - a[1], nl = Math.hypot(dr, dy) || 1, nr = -dy / nl, ny = dr / nl;
    for (let j = 0; j <= seg; j++) {
      const an = j / seg * 6.2832, cs = Math.cos(an), sn = Math.sin(an), dj = (jit && i === np - 1) ? jit(j % seg) : 0;
      M.p.push(pts[i][0] * cs * (rx || 1), pts[i][1] + dj, pts[i][0] * sn * (rz || 1)); M.n.push(nr * cs, ny, nr * sn); M.c.push(col[0], col[1], col[2]);
    }
  }
  for (let i = 0; i < np - 1; i++) for (let j = 0; j < seg; j++) { const a = o + i * (seg + 1) + j, b = a + 1, c2 = a + seg + 1, d = c2 + 1; M.i.push(a, c2, b, b, c2, d); }
}
// tubo che segue una spezzata (radii: raggio all'inizio e alla fine)
function l3Tube(M, pts, r0, r1, seg, col, caps) {
  for (let i = 0; i < pts.length - 1; i++) { const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1); l3Cyl(M, pts[i], pts[i + 1], r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1, seg || 5, col, caps !== false && (i === 0 || i === pts.length - 2)); }
}
// pezzi nel riferimento di una faccia di muro
function l3FBox(M, F, a, b, c, ha, hb, hc, col, flat) { l3OBox(M, l3P(F, a, b, c), [ha, hb, hc], [F.tx, 0, F.tz], l3AY, [F.nx, 0, F.nz], col, flat); }
function l3FCyl(M, F, A, B, r0, r1, col, seg, caps) { l3Cyl(M, l3P(F, A[0], A[1], A[2]), l3P(F, B[0], B[1], B[2]), r0, r1, seg || 8, col, caps); }
function l3FEll(M, F, a, b, c, r, col, seg) { l3Ell(M, l3P(F, a, b, c), r, col, seg); }
function l3Mesh(M, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(M.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(M.c, 3)); g.setIndex(M.i);
  return new THREE.Mesh(g, mat);
}
// i due materiali "a colori di vertice": uno che reagisce alle luci e uno che brilla da solo (funghi, vetri delle lanterne, brace)
function l3Lit() { return L3.mats.lit || (L3.mats.lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.08 })); }
function l3Glow() { return L3.mats.glow || (L3.mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true })); }
function l3Halo(col, sc, op) {   // alone luminoso (lanterne, orbi, lucciole)
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: l3HaloTex(), color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: op }));
  sp.scale.set(sc, sc, 1); return sp;
}

/* ======================================================================
   CASTEDDISH - Piano 3: il livello in 3D
   Pavimento di fango con pozze, muri di pietra e corteccia, tronchi veri al posto dei pilastri, soffitto di chiome, e tutto quello che
   sporge dai muri: muschio che pende, radici, rocce, funghi a mensola, teschi, lanterne. Poi erba, ossa, lucciole e nebbia.
   E solo estetica: la griglia di gioco non cambia.
   ====================================================================== */
const l3Open = (x, y) => x >= 0 && y >= 0 && x < N && y < N && map[y * N + x] === 0;
const l3Cell = (x, y) => (x >= 0 && y >= 0 && x < N && y < N) ? map[y * N + x] : 1;
function l3Corner(vx, vz) { let n = 0; for (let a = -1; a <= 0; a++) for (let b = -1; b <= 0; b++) if (l3Cell(vx + a, vz + b) !== 0) n++; return n; }   // quanti dei 4 quadretti attorno al vertice sono muri (ombra negli angoli)
const l3Geo = () => ({ p: [], n: [], u: [], c: [], i: [] });
// un quadrilatero: pts in ordine ciclico, n la normale voluta (il verso dei vertici si corregge da solo)
function l3Quad(G, pts, n, uv, cols) {
  const a = pts[0], b = pts[1], c = pts[2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const flip = ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]) < 0, o = G.p.length / 3;
  for (let k = 0; k < 4; k++) { const j = flip ? 3 - k : k; G.p.push(pts[j][0], pts[j][1], pts[j][2]); G.n.push(n[0], n[1], n[2]); G.u.push(uv[j][0], uv[j][1]); G.c.push(cols[j][0], cols[j][1], cols[j][2]); }
  G.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
function l3GeoOf(G) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(G.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(G.c, 3)); g.setIndex(G.i);
  return g;
}
// superficie orizzontale: un quadrato per cella, UV in coordinate del mondo (niente griglia visibile), colore morbido per vertice
function l3Surf(cells, y, up, us, base, ao) {
  const G = l3Geo();
  for (const ci of cells) {
    const x = ci % N, z = (ci / N) | 0, vs = [[x, z], [x, z + 1], [x + 1, z + 1], [x + 1, z]];
    l3Quad(G, vs.map(v => [v[0], y, v[1]]), [0, up ? 1 : -1, 0], vs.map(v => [v[0] * us, v[1] * us]), vs.map(v => { const k = (0.8 + 0.4 * hwHash(v[0], v[1], up ? 5 : 6)) * (1 - (ao || 0.14) * l3Corner(v[0], v[1])); return [k * base[0], k * base[1], k * base[2]]; }));
  }
  return l3GeoOf(G);
}
// terreno: fango, e il fondo delle pozze piu in basso con le sponde
function l3Terrain(floorCells, liqCells) {
  const G = l3Geo(), us = 0.25, DEP = 0.08;
  const col = (vx, vz, base) => { const k = (0.8 + 0.42 * hwHash(vx, vz, 5)) * (1 - 0.15 * l3Corner(vx, vz)); return [k * base[0], k * base[1], k * base[2]]; };
  const cellQ = (ci, y, base) => { const x = ci % N, z = (ci / N) | 0, vs = [[x, z], [x, z + 1], [x + 1, z + 1], [x + 1, z]]; l3Quad(G, vs.map(v => [v[0], y, v[1]]), [0, 1, 0], vs.map(v => [v[0] * us, v[1] * us]), vs.map(v => col(v[0], v[1], base))); };
  for (const ci of floorCells) cellQ(ci, 0, [1, 1, 0.95]);
  for (const ci of liqCells) {
    cellQ(ci, -DEP, [0.55, 0.6, 0.5]);
    const x = ci % N, z = (ci / N) | 0;
    for (const d of L3D) {   // sponda: se il vicino e terra asciutta, un muretto di fango verso l'acqua
      const nx = x + d[0], nz = z + d[1]; if (!l3Open(nx, nz) || liq[nz * N + nx]) continue;
      const e = d[0] === 1 ? [[x + 1, z], [x + 1, z + 1]] : d[0] === -1 ? [[x, z], [x, z + 1]] : d[1] === 1 ? [[x, z + 1], [x + 1, z + 1]] : [[x, z], [x + 1, z]];
      const dc = [0.42, 0.46, 0.36];
      l3Quad(G, [[e[0][0], -DEP, e[0][1]], [e[1][0], -DEP, e[1][1]], [e[1][0], 0, e[1][1]], [e[0][0], 0, e[0][1]]], [-d[0], 0, -d[1]], [[0, 0], [1 * us * 4, 0], [1 * us * 4, DEP * us * 4], [0, DEP * us * 4]], [dc, dc, [dc[0] * 1.4, dc[1] * 1.4, dc[2] * 1.4], [dc[0] * 1.4, dc[1] * 1.4, dc[2] * 1.4]]);
    }
  }
  return l3GeoOf(G);
}

// tronco d'albero al posto del pilastro: base che si allarga in radici, fusto leggermente nodoso, chioma che si perde nel soffitto
function l3TrunkGeo() {
  const pts = [[0.52, -0.2], [0.49, 0.0], [0.42, 0.07], [0.35, 0.2], [0.33, 0.45], [0.35, 0.7], [0.32, 0.95], [0.37, 1.2], [0.5, 1.34]].map(p => new THREE.Vector2(p[0] * 0.92, p[1]));
  const g = new THREE.LatheGeometry(pts, 16), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 1.5);   // la corteccia si ripete due volte attorno e non si allunga
  return g;
}

// stanza per stanza non serve: tutto il livello e una palude. I muri prendono pietra o corteccia in base alla cella
function l3WallMatFor(t, x, y) {
  if (t === 2) return l3BarkMat((hwHash(x, y, 7) * 2) | 0);
  return l3StoneMat((hwHash(x, y, 9) * 3) | 0);
}

// ---------------- parti che sporgono dai muri ----------------
const L3_BARK = l3K(58, 42, 30), L3_BARKD = l3K(34, 24, 17), L3_IRON = l3K(52, 50, 48), L3_STONE = [l3K(98, 108, 94), l3K(86, 96, 88), l3K(110, 108, 96)], L3_MOSS = [l3K(62, 98, 40), l3K(48, 82, 34), l3K(80, 112, 52)];
function l3Lantern(ML, MG, F, b, root, torch) {   // lanterna a gabbia appesa a un braccio di ferro
  l3FBox(ML, F, 0, b, 0.012, 0.03, 0.1, 0.012, L3_IRON); l3FBox(ML, F, 0, b + 0.1, 0.07, 0.013, 0.013, 0.07, L3_IRON);
  l3FCyl(ML, F, [0, b + 0.1, 0.14], [0, b + 0.05, 0.14], 0.006, 0.006, L3_IRON, 4, false);
  const cy = b - 0.02, cz = 0.14;
  for (const [da, dc] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) l3FCyl(ML, F, [da * 0.032, cy - 0.05, cz + dc * 0.032], [da * 0.032, cy + 0.05, cz + dc * 0.032], 0.004, 0.004, L3_IRON, 4, false);
  l3FCyl(ML, F, [0, cy + 0.05, cz], [0, cy + 0.085, cz], 0.045, 0.012, L3_IRON, 6); l3FBox(ML, F, 0, cy - 0.055, cz, 0.04, 0.006, 0.04, L3_IRON);
  l3FEll(MG, F, 0, cy, cz, [0.026, 0.04, 0.026], l3K(255, 214, 120), 6); l3FEll(MG, F, 0, cy - 0.01, cz, [0.012, 0.022, 0.012], l3K(255, 250, 220), 5);
  const sp = l3Halo(0xbfe86a, 0.62, 0.55), p = l3P(F, 0, cy, cz); sp.position.set(p[0], p[1], p[2]); root.add(sp);
  L3.lan.push({ sp, op: 0.55, sd: hwHash(p[0] * 7 | 0, p[2] * 7 | 0, 3) * 50 });
  if (torch) { torch.lx = p[0]; torch.ly = p[1] + 0.02; torch.lz = p[2]; torch.lc = new THREE.Color(0.8, 1, 0.55); }
}
function l3WallFungi(ML, MG, F, b, root, R) {   // funghi a mensola che brillano (muri di tipo 4)
  const caps = [[-0.16, b + 0.2, 0.1], [0.08, b, 0.13], [0.2, b + 0.34, 0.085], [-0.04, b - 0.2, 0.09]];
  for (const [a, h, r] of caps) {
    l3FCyl(ML, F, [a, h, 0.0], [a, h, r * 0.6], 0.012, 0.018, l3K(190, 180, 150), 5, false);
    l3FEll(MG, F, a, h + 0.004, r * 0.9, [r, r * 0.3, r * 0.82], l3K(70 + R() * 60, 230, 150 + R() * 50), 8);
    l3FEll(ML, F, a, h - 0.012, r * 0.9, [r * 0.85, r * 0.12, r * 0.7], l3K(160, 170, 130), 6);
  }
  for (let k = 0; k < 2; k++) { const p = l3P(F, k ? 0.14 : -0.1, b + 0.12, 0.18), sp = l3Halo(0x66ffaa, 0.8, 0.34); sp.position.set(p[0], p[1], p[2]); root.add(sp); L3.pulse.push({ sp, op: 0.34, sd: R() * 6, sp0: 0.8 }); }
}
function l3WallDecor(root, ML, MG, cards) {
  const torchAt = new Map(); for (const q of torches) if (q.k === undefined) torchAt.set((q.y | 0) * N + (q.x | 0), q);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = map[y * N + x]; if (t === 0 || t === 5) continue;
    for (let d = 0; d < 4; d++) {
      if (!l3Open(x + L3D[d][0], y + L3D[d][1])) continue;
      const F = l3Frame(x, y, d), R = hwRng((x * 7919 + y * 104729 + d * 31) | 0), h = R(), yaw = Math.atan2(F.nx, F.nz);
      if (t === 3) { l3Lantern(ML, MG, F, 0.62, root, torchAt.get(y * N + x)); }
      else if (t === 4) l3WallFungi(ML, MG, F, 0.5, root, R);
      if (t === 3 || t === 4) { if (R() < 0.5) cards.moss.push({ p: l3P(F, (R() - 0.5) * 0.5, 1.12, 0.014), yaw, w: 0.5 + R() * 0.3, h: 0.3 + R() * 0.3 }); continue; }
      if (h < 0.17) cards.moss.push({ p: l3P(F, (R() - 0.5) * 0.4, 1.12, 0.014), yaw, w: 0.55 + R() * 0.45, h: 0.35 + R() * 0.5 });   // tenda di muschio appesa al soffitto
      else if (h < 0.25) {   // radice che scende dal soffitto lungo il muro e si perde sul pavimento
        const a0 = (R() - 0.5) * 0.6, s = R() < 0.5 ? 1 : -1, P = [[a0, 1.12, 0.012], [a0 + 0.07 * s, 0.82, 0.035], [a0 - 0.05 * s, 0.5, 0.04], [a0 + 0.06 * s, 0.2, 0.05], [a0 + 0.16 * s, 0.03, 0.12], [a0 + 0.3 * s, 0.015, 0.26]];
        l3Tube(ML, P.map(p => l3P(F, p[0], p[1], p[2])), 0.032, 0.01, 5, R() < 0.5 ? L3_BARK : L3_BARKD);
        if (R() < 0.6) l3Tube(ML, [[a0 + 0.05 * s, 0.7, 0.04], [a0 + 0.2 * s, 0.6, 0.07], [a0 + 0.32 * s, 0.42, 0.06]].map(p => l3P(F, p[0], p[1], p[2])), 0.014, 0.004, 4, L3_BARKD);
      } else if (h < 0.33) {   // sassi coperti di muschio ai piedi del muro
        const a = (R() - 0.5) * 0.6;
        for (let k = 0; k < 2 + (R() * 2 | 0); k++) { const aa = a + (R() - 0.5) * 0.3, rr = 0.05 + R() * 0.07; l3FEll(ML, F, aa, rr * 0.5, 0.04 + R() * 0.1, [rr * 1.3, rr * 0.8, rr * 1.1], L3_STONE[(R() * 3) | 0], 6); l3FEll(ML, F, aa, rr * 1.1, 0.04, [rr * 1.1, rr * 0.35, rr * 0.9], L3_MOSS[(R() * 3) | 0], 6); }
      } else if (h < 0.385) {   // funghi a mensola, senza luce
        const a = (R() - 0.5) * 0.5, b = 0.12 + R() * 0.5;
        for (let k = 0; k < 3; k++) { const r = 0.05 + R() * 0.04; l3FEll(ML, F, a + (k - 1) * 0.09, b + k * 0.09, r * 0.6, [r, r * 0.28, r * 0.8], [l3K(200, 190, 160), l3K(176, 140, 100), l3K(150, 120, 110)][k % 3], 7); }
      } else if (h < 0.4) {   // un teschio infilzato in una radice
        const a = (R() - 0.5) * 0.4, b = 0.3 + R() * 0.3;
        l3FCyl(ML, F, [a, b - 0.12, 0.03], [a, b + 0.06, 0.06], 0.01, 0.007, L3_BARKD, 4, false);
        l3FEll(ML, F, a, b, 0.07, [0.045, 0.055, 0.05], l3K(214, 204, 176), 7); l3FEll(ML, F, a, b - 0.05, 0.075, [0.03, 0.025, 0.03], l3K(200, 190, 162), 6);
        l3FEll(ML, F, a - 0.02, b + 0.01, 0.112, [0.012, 0.014, 0.01], l3K(8, 8, 6), 4); l3FEll(ML, F, a + 0.02, b + 0.01, 0.112, [0.012, 0.014, 0.01], l3K(8, 8, 6), 4);
      }
    }
  }
}

// ---------------- il terreno: erba, ossa, rocce e funghetti ----------------
function l3Scatter(root, floorCells, ML, MG, cards) {
  for (const ci of floorCells) {
    const x = ci % N, z = (ci / N) | 0, R = hwRng((x * 5821 + z * 90017 + 5) | 0), h = R();
    if (l3Corner(x, z) + l3Corner(x + 1, z) + l3Corner(x, z + 1) + l3Corner(x + 1, z + 1) > 9) continue;
    const px = x + 0.2 + R() * 0.6, pz = z + 0.2 + R() * 0.6;
    if (h < 0.05) {   // un po' d'ossa
      for (let k = 0; k < 3; k++) { const a = R() * 6.28, L = 0.05 + R() * 0.05, qx = px + (R() - 0.5) * 0.2, qz = pz + (R() - 0.5) * 0.2; l3Cyl(ML, [qx, 0.012, qz], [qx + Math.cos(a) * L, 0.014, qz + Math.sin(a) * L], 0.006, 0.006, 5, l3K(214, 204, 176)); }
      if (R() < 0.4) l3Ell(ML, [px, 0.03, pz], [0.035, 0.03, 0.04], l3K(210, 200, 172), 6);
    } else if (h < 0.11) {   // funghetti luminosi
      for (let k = 0; k < 3; k++) { const qx = px + (R() - 0.5) * 0.2, qz = pz + (R() - 0.5) * 0.2, r = 0.02 + R() * 0.02, hh = 0.03 + R() * 0.05; l3Cyl(ML, [qx, 0, qz], [qx, hh, qz], 0.006, 0.005, 4, l3K(200, 196, 170), false); l3Ell(MG, [qx, hh, qz], [r, r * 0.55, r], l3K(80 + R() * 40, 230, 160 + R() * 60), 6); }
      const sp = l3Halo(0x66ffaa, 0.36, 0.3); sp.position.set(px, 0.06, pz); root.add(sp); L3.pulse.push({ sp, op: 0.3, sd: R() * 6, sp0: 0.36 });
    } else if (h < 0.19) { const r = 0.04 + R() * 0.07; l3Ell(ML, [px, r * 0.4, pz], [r * 1.3, r * 0.7, r], L3_STONE[(R() * 3) | 0], 6); if (R() < 0.6) l3Ell(ML, [px, r * 0.85, pz], [r, r * 0.3, r * 0.8], L3_MOSS[(R() * 3) | 0], 6); }
    if (h > 0.45 && h < 0.78 && !liq[ci]) {   // ciuffi d'erba: due carte incrociate
      const n = 1 + (R() * 2 | 0);
      for (let k = 0; k < n; k++) { const gx = x + 0.1 + R() * 0.8, gz = z + 0.1 + R() * 0.8, w = 0.14 + R() * 0.18, hh = 0.1 + R() * 0.16, ry = R() * 3.14, tint = 0.7 + R() * 0.5; cards.grass.push({ x: gx, z: gz, ry, w, h: hh, t: tint }, { x: gx, z: gz, ry: ry + 1.5708, w, h: hh, t: tint }); }
    }
  }
}

// ---------------- l'acqua e la nebbia ----------------
function l3Water(root, liqCells, floorCells) {
  if (!liqCells.length) return;
  const wm = new THREE.MeshStandardMaterial({ map: L3.tex.water || (L3.tex.water = hwTex(l3WaterTex().cv)), color: 0xd0f0d8, transparent: true, opacity: 0.84, roughness: 0.12, metalness: 0.3, depthWrite: false });
  const w = new THREE.Mesh(l3Surf(liqCells, -0.02, true, 0.25, [1, 1, 1], 0.04), wm); w.renderOrder = 2; root.add(w); L3.water = wm;
  const mt = L3.tex.mist || (L3.tex.mist = l3MistTex()), mt2 = L3.tex.mist2 || (L3.tex.mist2 = mt.clone());
  mt2.needsUpdate = true; const mm = new THREE.MeshBasicMaterial({ map: mt, color: 0xb8e0c8, transparent: true, opacity: 0.3, depthWrite: false }), mm2 = new THREE.MeshBasicMaterial({ map: mt2, color: 0xb8e0c8, transparent: true, opacity: 0.18, depthWrite: false });
  const near = new Set(liqCells); for (const c of liqCells) for (const d of L3D) { const x = (c % N) + d[0], z = ((c / N) | 0) + d[1]; if (l3Open(x, z)) near.add(z * N + x); }
  const m1 = new THREE.Mesh(l3Surf([...near], 0.05, true, 0.16, [1, 1, 1], 0), mm), m2 = new THREE.Mesh(l3Surf([...near], 0.2, true, 0.11, [1, 1, 1], 0), mm2); m1.renderOrder = m2.renderOrder = 3; root.add(m1, m2); L3.mist = [mm, mm2];
}
function l3Wisps(root, liqCells, floorCells) {
  const R = hwRng(9001), N0 = L3CFG.wisps, pool = liqCells.length ? liqCells.concat(floorCells.filter((c, i) => i % 6 === 0)) : floorCells;
  for (let k = 0; k < N0 && pool.length; k++) {
    const c = pool[(R() * pool.length) | 0], cold = R() < 0.65, sp = l3Halo(cold ? 0x7affb4 : 0xffe27a, 0.16 + R() * 0.1, 0.8);
    const w = { sp, hx: (c % N) + 0.5 + (R() - 0.5) * 0.7, hz: ((c / N) | 0) + 0.5 + (R() - 0.5) * 0.7, hy: 0.22 + R() * 0.55, a: 0.6 + R() * 1.4, b: 0.5 + R() * 1.2, ph: R() * 6.28, r: 0.15 + R() * 0.3 };
    sp.position.set(w.hx, w.hy, w.hz); root.add(sp); L3.wisps.push(w);
  }
}

// ---------------- il livello ----------------
function t3Build3() {
  const sc = T3.scene;
  if (T3.root) sc.remove(T3.root);
  const root = T3.root = new THREE.Group(); sc.add(root);
  for (const m of [T3.mobs, T3.prj, T3.eprj, T3.pick, T3.prop, T3.bars, T3.deb]) m.clear();
  T3.shards.length = T3.puffs.length = T3.rubs.length = 0; T3.chd = []; T3.torchMats = [];
  L3.lan = []; L3.wisps = []; L3.pulse = []; L3.water = null; L3.mist = []; L3.grassIM = null;
  const fog = new THREE.Color(0.045, 0.1, 0.075);
  sc.fog = new THREE.FogExp2(fog, L3CFG.fog); T3.gl.setClearColor(fog);
  if (!T3.l3col) T3.l3orig = [T3.amb.color.getHex(), T3.hand.color.getHex()];   // i colori di prima, per rimetterli quando si lascia il piano
  T3.amb.color.setHex(0xa6d6bc); T3.hand.color.setHex(0xdcf0cc); T3.l3col = true;   // luce ambiente verdina; viene rimessa com'era se si lascia il piano (l3Restore)
  l3WitchLights();
  const floorCells = [], liqCells = [];
  for (let i = 0; i < N * N; i++) if (map[i] === 0) (liq[i] ? liqCells : floorCells).push(i);
  const all = floorCells.concat(liqCells), m4 = new THREE.Matrix4();
  // pavimento di fango, soffitto di chiome
  const mud = l3Plain('mud', () => { const t = l3MudTex(), tx = hwTex(t.cv); return new THREE.MeshStandardMaterial({ map: tx, bumpMap: tx, bumpScale: t.bump, roughness: 0.93, vertexColors: true }); });
  root.add(new THREE.Mesh(l3Terrain(floorCells, liqCells), mud));
  const can = l3Plain('canopy', () => new THREE.MeshBasicMaterial({ map: hwTex(l3CanopyTex()), color: 0xcadccf, vertexColors: true }));
  root.add(new THREE.Mesh(l3Surf(all, 1.12, false, 0.2, [1, 1, 1], 0.28), can));
  // muri: solo quelli che toccano uno spazio libero; i pilastri isolati diventano tronchi
  const touch = (x, y) => l3Open(x + 1, y) || l3Open(x - 1, y) || l3Open(x, y + 1) || l3Open(x, y - 1);
  T3.wbox = T3.wbox || (() => { const g = t3Box(1, 6, 1), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 6); return g; })();   // muro alto 6, texture ripetuta ogni unita
  const grp = new Map(), doors = [], trunks = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = map[y * N + x]; if (t === 0 || !touch(x, y)) continue;
    if (t === 5) { doors.push(x, y); continue; }
    if (t === 2 && l3Open(x + 1, y) && l3Open(x - 1, y) && l3Open(x, y + 1) && l3Open(x, y - 1)) { trunks.push(x, y); continue; }
    const mat = l3WallMatFor(t, x, y); let l = grp.get(mat); if (!l) grp.set(mat, l = []); l.push(x, y);
  }
  for (const [mat, list] of grp) { const im = new THREE.InstancedMesh(T3.wbox, mat, list.length / 2); for (let i = 0; i < list.length; i += 2) { m4.setPosition(list[i] + 0.5, 1, list[i + 1] + 0.5); im.setMatrixAt(i / 2, m4); } root.add(im); }
  if (doors.length && wallTex[5]) {   // la porta delle scale: la stessa del motore 2D (si apre con le tre chiavi)
    const dm = new THREE.MeshStandardMaterial({ map: t3Tex(wallTex[5]), roughness: 1 }); T3.doorTex = dm.map;
    const im = new THREE.InstancedMesh(T3.wbox, dm, doors.length / 2); for (let i = 0; i < doors.length; i += 2) { m4.setPosition(doors[i] + 0.5, 1, doors[i + 1] + 0.5); im.setMatrixAt(i / 2, m4); } root.add(im);
  }
  if (trunks.length) {
    const tg = l3TrunkGeo(), im = new THREE.InstancedMesh(tg, l3BarkMat(0), trunks.length / 2), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    for (let i = 0; i < trunks.length; i += 2) { const h = hwHash(trunks[i], trunks[i + 1], 13), k = 0.92 + hwHash(trunks[i], trunks[i + 1], 14) * 0.16; e.set(0, h * 6.28, 0); q.setFromEuler(e); m4.compose(v.set(trunks[i] + 0.5, 0, trunks[i + 1] + 0.5), q, s.set(k, 1, k)); im.setMatrixAt(i / 2, m4); }
    root.add(im);
  }
  // dettagli: tutto quello che e a colori di vertice finisce in due sole mesh (una che reagisce alle luci, una che brilla da sola)
  const ML = l3M(), MG = l3M(), cards = { moss: [], grass: [] };
  try { l3WallDecor(root, ML, MG, cards); } catch (err) { console.error('Decorazioni murali del piano 3 non disponibili:', err); }
  try { l3Scatter(root, floorCells, ML, MG, cards); } catch (err) { console.error('Dettagli del terreno del piano 3 non disponibili:', err); }
  if (ML.p.length) root.add(l3Mesh(ML, l3Lit())); if (MG.p.length) root.add(l3Mesh(MG, l3Glow()));
  l3Cards(root, cards, all);
  try { l3Water(root, liqCells, floorCells); } catch (err) { console.error('Acqua del piano 3 non disponibile:', err); }
  try { l3Wisps(root, liqCells, floorCells); } catch (err) { console.error('Lucciole del piano 3 non disponibili:', err); }
  // lampade appese: la luce sta sotto la lanterna
  const cI = new Map(); for (const q of torches) if (q.k === 1.3) cI.set((q.y | 0) * N + (q.x | 0), q);
  for (const c of chands) {
    const q = cI.get((c.y | 0) * N + (c.x | 0)); if (!q) continue;
    q.lx = c.x; q.ly = c.v === 0 ? 0.72 : 0.78; q.lz = c.y; q.lc = c.v === 0 ? new THREE.Color(1, 0.9, 0.55) : new THREE.Color(0.55, 1, 0.72);
  }
  // scale: otto gradini veri che salgono verso il portale
  if (stairs) {
    const g = new THREE.Group(), y0 = stairs.y - 0.5;
    for (let i = 0; i < STAIR_STEPS; i++) { const h = 0.05 * (STAIR_STEPS - i) + 0.04, s = new THREE.Mesh(t3Box(0.8, h, 0.1), t3Mat(i % 2 ? '#586a58' : '#6c7e6a')); s.position.set(stairs.x, h / 2, y0 + 0.8 - i * 0.085); g.add(s); }
    const pt = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.9), new THREE.MeshBasicMaterial({ map: t3Tex(stairPortal), transparent: true, fog: false }));
    pt.position.set(stairs.x, 0.5, y0 + 0.1); g.add(pt); root.add(g);
  }
}

// carte con trasparenza (muschio che pende, ciuffi d'erba), una chiamata di disegno ciascuna
function l3Cards(root, cards, all) {
  const col = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), m4 = new THREE.Matrix4();
  if (cards.moss.length) {   // più tende staccate dai muri, appese anche in mezzo alle stanze
    const R = hwRng(9101), cnt = Math.min(60, all.length >> 2);
    for (let k = 0; k < cnt; k++) { const c = all[(R() * all.length) | 0], x = (c % N) + 0.2 + R() * 0.6, z = ((c / N) | 0) + 0.2 + R() * 0.6, w = 0.4 + R() * 0.4, h = 0.25 + R() * 0.45, ry = R() * 3.14; cards.moss.push({ p: [x, 1.12, z], yaw: ry, w, h }, { p: [x, 1.12, z], yaw: ry + 1.5708, w, h }); }
  }
  const mm = new THREE.MeshStandardMaterial({ map: L3.tex.moss || (L3.tex.moss = new THREE.CanvasTexture(l3MossTex())), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 });
  if (cards.moss.length) {
    const g = new THREE.PlaneGeometry(1, 1); g.translate(0, -0.5, 0);   // il bordo alto sta sul punto di aggancio
    const im = new THREE.InstancedMesh(g, mm, cards.moss.length);
    cards.moss.forEach((c, i) => { e.set(0, c.yaw, 0); q.setFromEuler(e); m4.compose(v.set(c.p[0], c.p[1], c.p[2]), q, s.set(c.w, c.h, 1)); im.setMatrixAt(i, m4); col.setRGB(0.75 + 0.5 * hwHash(i, 3, 1), 0.85 + 0.35 * hwHash(i, 4, 1), 0.7 + 0.3 * hwHash(i, 5, 1)); im.setColorAt(i, col); });
    root.add(im);
  }
  if (cards.grass.length) {
    const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
    const gm = new THREE.MeshStandardMaterial({ map: L3.tex.grass || (L3.tex.grass = new THREE.CanvasTexture(l3GrassTex())), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 });
    const im = new THREE.InstancedMesh(g, gm, cards.grass.length);
    cards.grass.forEach((c, i) => { e.set(0, c.ry, 0); q.setFromEuler(e); m4.compose(v.set(c.x, 0, c.z), q, s.set(c.w, c.h, 1)); im.setMatrixAt(i, m4); col.setRGB(c.t, c.t * 1.05, c.t * 0.85); im.setColorAt(i, col); });
    root.add(im); L3.grassIM = im;
  }
}

/* ======================================================================
   CASTEDDISH - Piano 3: la strega in 3D
   Gobba, naso adunco, cappello a punta storto, capelli stopposi, veste a brandelli, bastone con l'orbo luminoso (5 forme di bastone,
   8 varianti coi colori dell'orbo di ogni strega). Ogni pezzo e un gruppo che si muove con molle e inerzia, come il demone del piano 1:
   gobba che respira, gonna che ondeggia, capelli e cappello che inseguono il corpo, bastone che si alza e punta quando lancia.
   Le geometrie si costruiscono una volta per variante e si condividono tra tutte le streghe della stessa variante.
   ====================================================================== */
const L3_WROBE = [[64, 28, 86], [30, 64, 36], [30, 50, 92], [96, 28, 30], [96, 76, 28], [88, 52, 24], [26, 80, 72], [90, 30, 76]];   // veste di ogni variante
const L3_WHAT = [[34, 18, 48], [22, 42, 26], [20, 32, 60], [60, 16, 20], [60, 46, 18], [50, 30, 14], [16, 50, 46], [56, 18, 48]];     // cappello
const L3_WSKIN = [[112, 150, 94], [100, 146, 96], [118, 150, 104], [124, 146, 90], [130, 150, 96], [110, 140, 82], [96, 148, 120], [126, 144, 110]];   // pelle verdastra
function l3WitchLights() {   // due luci per gli orbi delle streghe piu vicine: si creano una volta sola e restano nella scena
  if (T3.wl || !T3.scene) return;
  T3.wl = [0, 1].map(() => { const l = new THREE.PointLight(0xe060ff, 0, 5.5, 1.7); T3.scene.add(l); return l; });
}
function l3SkinMat() { return L3.mats.skin || (L3.mats.skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 })); }
function l3LitD() { return L3.mats.litD || (L3.mats.litD = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide })); }
function l3GeoM(M) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(M.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(M.c, 3)); g.setIndex(M.i);
  return g;
}
function l3WCol(v) {
  const vr = VARS.witch[v] || VARS.witch[0], op = vr[1] || {}, k = (a) => [a[0] / 255, a[1] / 255, a[2] / 255], hn = (h) => l3Hex(h);
  return { robe: k(L3_WROBE[v % 8]), hat: k(L3_WHAT[v % 8]), skin: k(L3_WSKIN[v % 8]), skinD: l3Mul(k(L3_WSKIN[v % 8]), 0.7), hair: [0.2, 0.2, 0.19], shawl: l3Mul(k(L3_WROBE[v % 8]), 1.5), boot: [0.1, 0.07, 0.05], bone: [0.82, 0.78, 0.66], dark: [0.03, 0.02, 0.02], orb: hn(op.orb || '#e060ff'), orbHex: op.orb || '#e060ff', wood: hn(op.handle || '#4a3422'), gold: [0.78, 0.6, 0.18] };
}
function l3WGeo(v) {
  L3.wg = L3.wg || {}; if (L3.wg[v]) return L3.wg[v];
  const vr = VARS.witch[v] || VARS.witch[0], mo = vr[2] || {}, op = vr[1] || {}, C = l3WCol(v), ws = mo.ws || 1, hump = mo.hump || 0, G = {}, rj = hwRng(500 + v);
  // gonna: campana che si allarga, orlo sfrangiato; piu scura verso il fondo
  { const M = l3M(), jit = []; for (let j = 0; j < 16; j++) jit.push((rj() - 0.5) * 0.07 + (j % 2 ? 0.02 : 0));
    l3Lathe(M, [[0.085, 0.02], [0.1, -0.05], [0.13, -0.15], [0.175, -0.27], [0.235, -0.36], [0.27, -0.4]], 16, C.robe, ws, ws, j => jit[j]);
    for (let k = 0; k < M.c.length; k += 3) { const y = M.p[k + 1], f = 0.62 + 0.38 * Math.max(0, Math.min(1, (y + 0.4) / 0.35)); M.c[k] *= f; M.c[k + 1] *= f; M.c[k + 2] *= f; }
    G.skirt = l3GeoM(M); }
  { const M = l3M();   // brandelli appesi all'orlo
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832 + rj() * 0.3, r = 0.255 * ws, L = 0.05 + rj() * 0.05, cs = Math.cos(a), sn = Math.sin(a); l3OBox(M, [cs * r, -0.4 - L * 0.5 + 0.02, sn * r], [0.028, L, 0.004], [-sn, 0, cs], [0, 1, 0], [cs, 0, sn], l3Mul(C.robe, 0.55 + rj() * 0.2)); }
    G.rags = l3GeoM(M); }
  // busto: veste, spalle, scialle, cintura, borsa, gobba
  { const M = l3M();
    l3Ell(M, [0, 0.08, 0], [0.115 * ws, 0.15, 0.095], C.robe, 10); l3Ell(M, [0, 0.19, -0.005], [0.15 * ws, 0.05, 0.08], l3Mul(C.robe, 0.9), 8);
    l3Ell(M, [0, 0.215, 0.015], [0.085, 0.04, 0.08], C.shawl, 8);
    l3Cyl(M, [0, 0.0, 0], [0, 0.032, 0], 0.109 * ws, 0.109 * ws, 12, [0.2, 0.13, 0.07], false);
    l3Box(M, [0.1 * ws, -0.03, 0.075], [0.03, 0.035, 0.015], [0.24, 0.16, 0.09]);
    if (hump) l3Ell(M, [0.04, 0.2, -0.1], [0.085 * hump / 9, 0.09 * hump / 9, 0.08 * hump / 9], l3Mul(C.robe, 0.85), 8);
    G.torso = l3GeoM(M); }
  // testa: faccia, naso adunco con verruche, mento aguzzo, sopracciglio, occhiaie, bocca coi denti, orecchie
  { const M = l3M(), sg = C.skin, sd = C.skinD;
    l3Ell(M, [0, 0.06, 0.02], [0.07, 0.09, 0.078], sg, 10);
    l3Cyl(M, [0, 0.055, 0.085], [0, 0.012, 0.158], 0.021, 0.006, 6, sg); l3Cyl(M, [0, 0.012, 0.158], [0, -0.03, 0.15], 0.007, 0.003, 5, sd);
    l3Ell(M, [0.012, 0.03, 0.122], [0.007, 0.007, 0.007], l3Mul(sd, 0.7), 4); l3Ell(M, [-0.04, 0.02, 0.08], [0.006, 0.006, 0.006], l3Mul(sd, 0.7), 4);
    l3Ell(M, [0, -0.025, 0.06], [0.032, 0.04, 0.034], sg, 7); l3Cyl(M, [0, -0.035, 0.075], [0, -0.075, 0.105], 0.018, 0.005, 5, sg);
    l3Box(M, [0, 0.1, 0.066], [0.062, 0.011, 0.02], sd);
    for (const s of [-1, 1]) { l3Ell(M, [s * 0.033, 0.078, 0.07], [0.02, 0.016, 0.012], C.dark, 5); l3Cyl(M, [s * 0.068, 0.06, 0.0], [s * 0.115, 0.075, -0.03], 0.015, 0.004, 5, sg); }
    l3Box(M, [0, -0.002, 0.083], [0.03, 0.004, 0.01], [0.12, 0.03, 0.03]);
    for (const x of [-0.012, 0, 0.012]) l3Box(M, [x, -0.011, 0.089], [0.004, 0.007, 0.003], C.bone);
    G.head = l3GeoM(M); }
  // cappello: tesa, cono, punta piegata, fascia con fibbia
  { const M = l3M(), h = C.hat;
    l3Cyl(M, [0, 0, 0], [0, 0.012, 0], 0.18, 0.18, 16, h); l3Cyl(M, [0, 0.012, 0], [0, 0.13, 0], 0.1, 0.056, 12, h, false);
    l3Cyl(M, [0, 0.13, 0], [0.03, 0.23, -0.02], 0.056, 0.032, 10, h, false); l3Cyl(M, [0.03, 0.23, -0.02], [0.1, 0.27, -0.07], 0.032, 0.005, 8, h);
    l3Cyl(M, [0, 0.02, 0], [0, 0.048, 0], 0.103, 0.099, 12, l3Mul(C.robe, 0.9), false); l3Box(M, [0, 0.034, 0.1], [0.022, 0.016, 0.006], C.gold);
    G.hat = l3GeoM(M); }
  { const M = l3M();   // ciocche di capelli (una sola da specchiare per l'altro lato)
    for (const dx of [-0.02, 0, 0.02]) l3Tube(M, [[dx, 0, 0], [dx + 0.01, -0.1, -0.03], [dx + 0.02, -0.22, -0.05], [dx + 0.012, -0.31, -0.06]], 0.012, 0.003, 4, C.hair);
    G.hair = l3GeoM(M); }
  // braccia: spalla + manica, avambraccio con manica a campana, mano con artigli
  { const M = l3M(); l3Ell(M, [0, 0, 0], [0.045, 0.045, 0.045], C.robe, 6); l3Cyl(M, [0, 0, 0], [0, -0.22, 0], 0.036, 0.032, 7, C.robe, false); G.upper = l3GeoM(M); }
  { const M = l3M(); l3Cyl(M, [0, 0, 0], [0, -0.17, 0], 0.034, 0.058, 8, l3Mul(C.robe, 0.95), false); l3Cyl(M, [0, -0.15, 0], [0, -0.21, 0], 0.02, 0.014, 5, C.skin); G.fore = l3GeoM(M); }
  { const M = l3M(); l3Ell(M, [0, -0.02, 0], [0.026, 0.032, 0.014], C.skin, 6);
    for (let i = 0; i < 4; i++) { const x = -0.018 + i * 0.012; l3Cyl(M, [x, -0.04, 0], [x + 0.002, -0.095, 0.012], 0.005, 0.003, 4, C.skin); l3Cyl(M, [x + 0.002, -0.095, 0.012], [x + 0.003, -0.126, 0.021], 0.003, 0.0008, 4, [0.18, 0.16, 0.1]); }
    l3Cyl(M, [-0.026, -0.02, 0], [-0.04, -0.06, 0.015], 0.006, 0.004, 4, C.skin); G.hand = l3GeoM(M); }
  // bastone: fusto nodoso, nastro di cuoio, testa a seconda dello stile (come nel 2D: 0 rebbi, 1 uncino, 2 mezzaluna, 3 teschio, 4 rami gemelli)
  { const M = l3M(), st = op.style | 0, oy = st === 3 ? 0.88 : 0.8, wd = C.wood;
    l3Tube(M, [[0, -0.32, 0], [0.006, 0, 0.004], [-0.004, 0.35, -0.004], [0.002, 0.72, 0]], 0.017, 0.011, 6, wd);
    l3Ell(M, [0.012, 0.2, 0.008], [0.02, 0.03, 0.018], l3Mul(wd, 0.85), 6); l3Ell(M, [-0.01, 0.46, -0.006], [0.018, 0.025, 0.016], l3Mul(wd, 0.9), 6);
    l3Cyl(M, [0, -0.03, 0], [0, 0.05, 0], 0.02, 0.02, 6, [0.2, 0.13, 0.08], false);
    if (st === 1) l3Tube(M, [[0, 0.72, 0], [0.03, 0.77, 0], [0.055, 0.84, 0], [0.04, 0.91, 0], [0, 0.94, 0], [-0.03, 0.91, 0]], 0.012, 0.006, 5, wd);   // 1: uncino storto
    else if (st === 2) { const P = []; for (let k = 0; k <= 9; k++) { const a = 0.7 + k / 9 * 4.9; P.push([Math.cos(a) * 0.062, oy + Math.sin(a) * 0.062, 0]); } l3Tube(M, P, 0.011, 0.006, 5, [0.88, 0.93, 1]); l3Cyl(M, [0, 0.72, 0], [0, oy - 0.06, 0], 0.01, 0.008, 5, wd); }   // 2: mezzaluna chiara
    else if (st === 3) { l3Ell(M, [0, 0.8, 0], [0.04, 0.045, 0.045], C.bone, 8); l3Ell(M, [0, 0.765, 0.01], [0.026, 0.02, 0.028], C.bone, 6); l3Ell(M, [-0.015, 0.805, 0.04], [0.011, 0.013, 0.008], C.dark, 4); l3Ell(M, [0.015, 0.805, 0.04], [0.011, 0.013, 0.008], C.dark, 4); }   // 3: teschio
    else if (st === 4) for (const s of [-1, 1]) l3Tube(M, [[0, 0.72, 0], [s * 0.04, 0.77, 0], [s * 0.065, 0.83, 0], [s * 0.04, 0.89, 0]], 0.012, 0.004, 5, wd);   // 4: due rami gemelli
    else for (const s of [-1, 1]) l3Tube(M, [[s * 0.004, 0.72, 0], [s * 0.035, 0.76, 0], [s * 0.05, 0.82, 0], [s * 0.025, 0.88, 0]], 0.008, 0.002, 4, [0.16, 0.1, 0.06]);   // 0: rebbi classici
    G.staff = l3GeoM(M); G.orbY = oy; }
  { const M = l3M(); l3Ell(M, [0, 0.03, 0.02], [0.04, 0.03, 0.07], C.boot, 6); l3Cyl(M, [0, 0.04, 0.08], [0, 0.075, 0.15], 0.022, 0.004, 5, C.boot); G.boot = l3GeoM(M); }
  return L3.wg[v] = G;
}
function l3OrbMats(hex) {
  L3.om = L3.om || {};
  return L3.om[hex] || (L3.om[hex] = { orb: new THREE.MeshBasicMaterial({ color: new THREE.Color(hex) }), eye: new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), fog: false }), glow: new THREE.SpriteMaterial({ map: l3HaloTex(), color: new THREE.Color(hex), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }) });
}

function t3Witch(e) {
  const v = (e.v | 0) % VARS.witch.length, vr = VARS.witch[v], mo = vr[2] || {}, G = l3WGeo(v), C = l3WCol(v), T = TYPES.witch, sc = T.sc * (e.hs || 1), ws = mo.ws || 1;
  const lit = l3Lit(), litD = l3LitD(), skinM = l3SkinMat(), OM = l3OrbMats(C.orbHex), g = new THREE.Group(), all = [], det = [], eyes = [];
  if (!L3.eyeGeo) L3.eyeGeo = new THREE.SphereGeometry(1, 8, 6);
  if (!L3.orbGeo) L3.orbGeo = new THREE.SphereGeometry(0.036, 12, 10);
  const grp = (p, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); p.add(o); return o; };
  const mesh = (geo, mat, p, o) => { const m = new THREE.Mesh(geo, mat); p.add(m); all.push(m); if (o && o.det) det.push(m); return m; };
  const body = grp(g, 0, 0.44, 0), skirt = grp(body, 0, 0, 0); mesh(G.skirt, litD, skirt); mesh(G.rags, litD, skirt, { det: true });
  const chest = grp(body, 0, 0.12, 0); mesh(G.torso, lit, chest);
  const hn = mo.hunch || 0, neck = grp(chest, 0, 0.2 - hn * 0.005, 0.05 + hn * 0.004), head = grp(neck, 0, 0.07, 0.04); head.scale.setScalar(mo.headS || 1);
  mesh(G.head, skinM, head);
  const hat = grp(head, 0, 0.14, 0); mesh(G.hat, lit, hat); hat.rotation.set(0.1, 0, 0.06);
  const hair = [-1, 1].map(s => { const h = grp(head, s * 0.04, 0.12, -0.05), m = mesh(G.hair, lit, h, { det: true }); m.scale.x = s; return h; });
  for (const s of [-1, 1]) {   // occhi: due sfere accese e un alone che li fa vedere anche da lontano
    const eye = new THREE.Mesh(L3.eyeGeo, OM.eye); eye.position.set(s * 0.033, 0.078, 0.077); eye.scale.set(0.015, 0.014, 0.01); head.add(eye);
    const gl = new THREE.Sprite(OM.glow); gl.position.set(s * 0.036, 0.078, 0.09); gl.scale.set(0.07, 0.07, 1); head.add(gl); eyes.push([eye, gl]);
  }
  const arms = [], elbows = [], hands = [];
  [-1, 1].forEach((s, i) => {
    const ak = i ? (mo.armR || 1) : (mo.armL || 1), a = grp(chest, s * 0.14 * ws, 0.19, 0); a.scale.setScalar(ak); mesh(G.upper, lit, a);
    const el = grp(a, 0, -0.22, 0); mesh(G.fore, lit, el); const hd = grp(el, 0, -0.21, 0); mesh(G.hand, skinM, hd, { det: true }); arms.push(a); elbows.push(el); hands.push(hd);
  });
  const staff = grp(hands[1], 0, -0.03, 0.02); staff.rotation.x = 0.05; mesh(G.staff, lit, staff);
  const orb = new THREE.Mesh(L3.orbGeo, OM.orb); orb.position.set(0, G.orbY, 0); staff.add(orb);
  const halo = new THREE.Sprite(OM.glow.clone()); halo.position.copy(orb.position); halo.scale.set(0.3, 0.3, 1); halo.material.opacity = 0.75; staff.add(halo);
  const feet = [-1, 1].map(s => { const f = grp(g, s * 0.09 * ws, 0, 0.02); mesh(G.boot, lit, f); return f; });
  g.rotation.order = 'YXZ'; g.scale.setScalar(sc);
  g.userData = { mo, wit: true, anim: t3AnimWitch, mats: { skin: skinM, blob: lit, bone: litD }, orbCol: new THREE.Color(C.orbHex), body, skirt, chest, neck, head, hat, hair, arms, elbows, hands, staff, orb, halo, eyes, feet, all, det, s: {}, px: e.x, py: e.y, hd: 0, yaw: null, yawRate: 0, spd: 0, spdPrev: 0, ph: 0, stepIdx: 0, atkT: 0, hp: e.hp, hurt: 0, sc, seed: (e.x * 7 + e.y * 13) % 6.28, lod: null, close: null, dead: false, flare: 0 };
  return g;
}

// Movimento: ogni parte e una molla che insegue un obiettivo (ritardo, rimbalzo, oscillazione residua); il passo segue la distanza percorsa
function t3AnimWitch(m, e, mv, d2) {
  const u = m.userData, dt = Math.min(0.05, T3.dt || 0.016), t = tNow + u.seed, cl = (x, a, b) => Math.max(a, Math.min(b, x)), mo = u.mo;
  const sp = (n, tg, k, c) => { const s = u.s[n] || (u.s[n] = { x: 0, v: 0 }); s.v += (k * (tg - s.x) - c * s.v) * dt; s.x += s.v * dt; return s.x; };
  const kick = (n, vv) => { (u.s[n] || (u.s[n] = { x: 0, v: 0 })).v += vv; };
  const near = d2 < 225;
  const eyeFx = (squint) => {   // occhi: sfarfallano, si stringono quando lancia, sbattono le palpebre; l'alone resta piccolo da lontano
    const fl = 0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 5.3), sq = (squint ? 0.5 : 1) * ((t % 4.1) < 0.12 ? 0.1 : 1), gw = (0.05 + Math.sqrt(d2) * 0.0105) / (1.2 * u.sc);
    u.eyes.forEach(([a, b]) => { a.scale.y = 0.014 * sq; b.scale.set(gw * fl, gw * fl * (0.55 + 0.45 * sq), 1); });
  };
  if (u.lod !== near) { u.lod = near; u.all.forEach(o => { o.visible = near; }); }   // da lontano restano solo occhi e orbo luminosi
  if (u.yaw === null) u.yaw = u.hd;
  const glowOff = () => { if (u.glowOff) return; u.glowOff = true; u.eyes.forEach(([a, b]) => { a.visible = false; b.visible = false; }); u.orb.visible = false; u.halo.visible = false; };
  if (!near) { u.yaw = u.hd; m.rotation.y = u.yaw; u.spd = 0; if (e.alive) { eyeFx(false); u.halo.scale.setScalar(0.3 + Math.sqrt(d2) * 0.012); } else glowOff(); return; }
  const close = d2 < 64; if (u.close !== close) { u.close = close; u.det.forEach(o => { o.visible = close; }); }
  // ---- morte: cade all'indietro con rimbalzo, braccia molli, il cappello rotola in avanti; occhi e orbo si spengono
  if (!e.alive) {
    if (!u.dead) { u.dead = true; kick('fall', -3); } glowOff();
    m.rotation.y = u.yaw; m.rotation.x = -sp('fall', 1.45, 38, 5); m.position.y += 0.05 * Math.min(1, e.deathTimer / 0.5);
    const bn = !!e.burned;
    u.body.rotation.set(sp('dB', bn ? 0.35 : 0.1, 30, 5), 0, 0); u.chest.rotation.set(0.1, 0, 0); u.skirt.rotation.set(sp('dS', 0.5, 20, 3), 0, 0);
    u.arms.forEach((a, i) => { a.rotation.x = sp('arm' + i, bn ? -1.5 + i * 0.1 : (i ? -0.2 : 0.5), 18, 3); u.elbows[i].rotation.x = sp('elb' + i, bn ? -1.9 : -0.5, 18, 3); });
    u.hat.rotation.set(sp('hatD', 0.7, 20, 3), 0, 0.2); u.neck.rotation.x = sp('head', -0.5, 30, 4) * 0.5; u.head.rotation.x = u.neck.rotation.x;
    u.staff.rotation.x = sp('stD', 1.2, 14, 3);
    return;
  }
  const atk = e.state === 'attack' || e.cast > 0, cow = e.state === 'cower', sum = e.state === 'summon';
  // ---- girata progressiva: ruota, non scatta; la testa anticipa e il corpo si inclina in curva
  let dy = u.hd - u.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  const st = cl(dy, -(atk ? 8 : 5) * dt, (atk ? 8 : 5) * dt); u.yaw += st; u.yawRate += (st / dt - u.yawRate) * Math.min(1, dt * 10); m.rotation.y = u.yaw; m.rotation.x = 0;
  // ---- velocita liscia e accelerazione
  u.spd += (mv / dt - u.spd) * Math.min(1, dt * 8); const acc = (u.spd - u.spdPrev) / dt; u.spdPrev = u.spd;
  const sf = cl(u.spd / 1.5, 0, 1); u.ph += mv * 6; const ph = u.ph, sw = Math.sin(ph), stepIdx = Math.floor(ph / Math.PI);
  if (stepIdx !== u.stepIdx) { u.stepIdx = stepIdx; kick('bounce', -1.1 * sf); kick('head', (Math.random() - 0.5) * 3 * sf); kick('skX', -1.2 * sf); }
  // ---- lancio: carica (il bastone si alza e l'orbo si gonfia), colpo (il bastone punta il bersaglio), recupero
  u.atkT = atk ? u.atkT + dt : 0;
  const p = (u.atkT % 0.9) / 0.9, wind = atk && p < 0.5, strike = atk && p >= 0.5 && p < 0.68;
  t3Flinch(u, e, dt, kick); u.hp = e.hp; u.hurt = Math.max(0, u.hurt - dt);
  // ---- busto: curvo in avanti, respira; la gobba affonda a ogni passo
  const pitch = sp('pitch', 0.18 + (mo.bend || 0) * 1.3 + sf * 0.1 + cl(acc * 0.04, -0.2, 0.25) + (wind ? -0.25 : 0) + (strike ? 0.35 : 0) + (cow ? 0.5 : 0), 70, 9);
  const bounce = sp('bounce', 0, 80, 6), roll = sp('roll', -u.yawRate * 0.04 + sw * 0.05 * sf + (mo.limp ? (-0.07 + sw * 0.07) * sf : 0), 60, 8);
  const twist = sp('twist', Math.cos(ph) * 0.12 * sf + (wind ? 0.3 : 0) + (strike ? -0.4 : 0), 55, 7);
  const chestP = sp('chestP', 0.28 + (mo.hunch || 0) * 0.025 + (wind ? -0.2 : 0) + (strike ? 0.25 : 0) + Math.sin(t * 1.9) * 0.02 * (1 - sf), 60, 8), br = Math.sin(t * 2.4 + sf * 3) * 0.5 + 0.5;
  u.body.position.y = 0.44 - 0.02 * (1 - sf) - (cow ? 0.1 : 0) + bounce * 0.03 - (mo.limp ? 0.03 * Math.max(0, sw) * sf : 0);
  u.body.rotation.set(pitch, -twist * 0.4, roll); u.chest.rotation.set(chestP, twist, roll * 0.5); u.chest.scale.set(1 + br * 0.025, 1 + br * 0.04, 1 + br * 0.025);
  if (cow) m.rotation.z = Math.sin(t * 40) * 0.03; else m.rotation.z = 0;
  // ---- gonna: resta quasi verticale e ondeggia con le accelerazioni e le curve
  const skX = sp('skX', cl(-acc * 0.02, -0.25, 0.25) - sf * 0.08 + Math.sin(t * 1.7) * 0.02, 40, 6), skZ = sp('skZ', -u.yawRate * 0.03 + Math.sin(ph) * 0.06 * sf, 40, 6);
  u.skirt.rotation.set(-pitch * 0.75 + skX, 0, skZ - roll * 0.5);
  // ---- testa, cappello e capelli: la testa resta stabile, anticipa le curve; il cappello e i capelli inseguono con ritardo
  const hp = sp('head', -(pitch + chestP) * 0.7 + 0.14 + (strike ? 0.2 : 0) + (u.hurt > 0 ? -0.4 : 0) + bounce * 0.1, 90, 9);
  const hy = sp('headY', cl(u.yawRate * 0.06, -0.5, 0.5) + Math.sin(t * 0.7) * 0.15 * (1 - sf), 80, 8), hr = sp('headR', Math.sin(t * 1.1) * 0.08 - roll * 0.8, 70, 8);
  u.neck.rotation.set(hp * 0.5, hy * 0.6, hr * 0.5); u.head.rotation.set(hp * 0.5, hy * 0.4, hr * 0.5);
  u.hat.rotation.set(0.1 + sp('hatX', -pitch * 0.3 + bounce * 0.08, 50, 5), 0, 0.06 + sp('hatZ', roll * 0.6 + u.yawRate * 0.02, 50, 5));
  const hrx = sp('hrX', 0.15 - pitch * 0.5 + sf * 0.2 + bounce * 0.2, 30, 3.5), hrz = sp('hrZ', 0.08 + roll - u.yawRate * 0.04, 30, 3.5);
  u.hair[0].rotation.set(hrx, 0, hrz); u.hair[1].rotation.set(hrx, 0, -hrz);
  // ---- braccia: la sinistra oscilla al contrario della gamba e gesticola quando lancia; la destra regge il bastone
  const a0 = sp('arm0', cow ? -2.5 : atk ? (wind ? -1.1 : strike ? -1.9 : -0.6) : -sw * 0.5 * sf - 0.15 - 0.1 * Math.sin(t * 1.4), atk ? 200 : 55, atk ? 14 : 6);
  const e0 = sp('elb0', cow ? -0.4 : atk ? (wind ? -0.9 : -0.3) : -0.35 - (-sw > 0 ? 0.4 * sf : 0.1 * sf), 90, 8);
  const a1 = sp('arm1', cow ? -2.4 : atk ? (wind ? -1.5 : strike ? -2.0 : -0.9) : sw * 0.15 * sf - 0.15 - 0.05 * Math.sin(t * 1.2), atk ? 200 : 55, atk ? 14 : 6);
  const e1 = sp('elb1', cow ? -0.4 : atk ? (wind ? -0.8 : -0.3) : -0.35, 90, 8);
  u.arms[0].rotation.set(a0, 0, 0.1 + sf * 0.05 + 0.04 * Math.sin(t * 1.7)); u.elbows[0].rotation.x = e0;
  u.arms[1].rotation.set(a1, 0, -(0.1 + sf * 0.05 + 0.04 * Math.sin(t * 1.9))); u.elbows[1].rotation.x = e1;
  // il bastone tiene l'orientazione voluta nel mondo (dritto, inclinato indietro per caricare, in avanti per colpire) qualunque sia la posa del braccio
  const stT = cow ? 0.3 : wind ? -0.45 : strike ? 1.1 : atk ? 0.5 : 0.02 + sw * 0.04 * sf;
  u.staff.rotation.x = sp('stX', stT - (pitch + chestP + a1 + e1), 90, 10); u.staff.rotation.z = sp('stZ', 0.04 + roll * 0.6, 60, 7);
  // ---- stivali: spuntano sotto la gonna a passo alternato
  u.feet.forEach((f, i) => { const o = i ? Math.PI : 0, lk = mo.limp && i ? 0.4 : 1; f.position.z = 0.02 + Math.sin(ph + o) * 0.11 * sf * lk; f.position.y = Math.max(0, Math.cos(ph + o)) * 0.07 * sf * lk; f.rotation.x = -Math.sin(ph + o) * 0.3 * sf; });
  // ---- orbo: si gonfia e s'accende mentre carica, lampeggia al colpo
  const fl = atk ? (wind ? p * 2 : strike ? 1.6 : 0.5) : 0; u.flare += (fl - u.flare) * Math.min(1, dt * 12);
  const pul = 1 + 0.08 * Math.sin(t * 5.3) + u.flare * 0.9; u.orb.scale.setScalar(pul); u.halo.scale.setScalar((0.28 + u.flare * 0.22) * (1 + 0.06 * Math.sin(t * 7)));
  u.halo.material.opacity = 0.6 + 0.25 * Math.min(1, u.flare);
  eyeFx(atk || sum);
}

/* ======================================================================
   CASTEDDISH - Piano 3: oggetti di scena e lampade appese
   Gli arredi della palude (ceppo, rocce, canne, funghi giganti, barca, calderone, costole, albero morto, tronco caduto, lapide,
   spaventapasseri, reti, botola, totem, carretto, botte marcia, gabbia, felci) sono modelli veri fatti con gli stessi pezzi del piano 1
   (t3PropGeo / t3PB): ognuno si costruisce una volta sola e si rompe in pezzi come tutti gli altri. Casse e bauli sono quelli del piano 1.
   ====================================================================== */
const L3_GR = ['#6a8a48', '#7a9a50', '#5a7a3c', '#8aa860'], L3_MS = '#4a6c34', L3_BK = '#5a4632', L3_BKD = '#3e2e20', L3_ST = ['#7a8278', '#6a7268', '#8a9088'];
function l3PropBuild(B, n, v) {
  const R = B.R, G = () => L3_GR[(R() * 4) | 0], S = () => L3_ST[(R() * 3) | 0];
  const moss = (x, y, z, rx, ry, rz) => B.sph('stone', [rx, ry, rz], [x, y, z], L3_MS, { w: 6, h: 4 });
  if (n === 'stump') {
    B.cyl('wood', [0.2, 0.26, 0.3, 10], [0, 0.15, 0], L3_BK);
    for (let i = 0; i < 5; i++) { const a = i * 1.256 + R(); B.seg('wood', [Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2], [Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34], 0.06, 0.025, L3_BKD, 5); }
    B.cyl('wood', [0.19, 0.19, 0.01, 10], [0, 0.305, 0], '#a08458', { ao: false }); moss(0.06, 0.31, -0.05, 0.12, 0.03, 0.1);
    for (let i = 0; i < 3; i++) { const a = R() * 6.28; B.sph('bone', [0.045, 0.018, 0.04], [Math.cos(a) * 0.22, 0.1 + R() * 0.15, Math.sin(a) * 0.22], '#d8c8a0', { w: 6, h: 4 }); }
  } else if (n === 'rocks') {
    for (const [x, y, z, rx, ry, rz] of [[0, 0.15, 0, 0.24, 0.17, 0.2], [0.25, 0.1, 0.12, 0.15, 0.11, 0.13], [-0.2, 0.09, 0.15, 0.13, 0.1, 0.12], [0.05, 0.07, -0.25, 0.12, 0.08, 0.1]]) { B.sph('stone', [rx, ry, rz], [x, y, z], S(), { w: 7, h: 5, r: [R(), R() * 6, R()] }); moss(x, y + ry * 0.85, z, rx * 0.8, ry * 0.3, rz * 0.8); }
  } else if (n === 'reeds') {
    for (let i = 0; i < 24; i++) { const a = R() * 6.28, d = 0.04 + R() * 0.28, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.35 + R() * 0.32, t = (R() - 0.5) * 0.25; B.seg('wood', [x, 0, z], [x + t * h, h, z + t * h * 0.6], 0.008, 0.003, G(), 4); if (i % 6 === 0) B.cyl('wood', [0.011, 0.011, 0.07, 6], [x + t * h, h - 0.03, z + t * h * 0.6], '#5a3a22'); }
  } else if (n === 'mushrooms') {
    for (const [x, z, r, h, cap] of [[-0.12, 0.03, 0.1, 0.18, '#8a3a6a'], [0.08, 0.1, 0.13, 0.22, '#a04a3a'], [0.14, -0.1, 0.085, 0.14, '#6a4a8a']]) {
      B.cyl('bone', [0.014, 0.02, h, 7], [x, h / 2, z], '#d8d0b0'); B.cyl('bone', [r * 0.9, r * 0.9, 0.012, 10], [x, h - 0.004, z], '#c8b890', { ao: false });
      B.sph('flesh', [r, r * 0.55, r], [x, h, z], cap, { w: 9, h: 5 }); for (let k = 0; k < 4; k++) { const a = R() * 6.28, d = R() * r * 0.6; B.sph('bone', [0.014, 0.006, 0.014], [x + Math.cos(a) * d, h + r * 0.5 * (1 - d / r * 0.5), z + Math.sin(a) * d], '#e8e0c0', { w: 4, h: 3 }); }
    }
  } else if (n === 'boat') {
    B.box('wood', [0.7, 0.03, 0.26], [0, 0.05, 0], L3_BKD);
    for (const s of [-1, 1]) { B.box('wood', [0.7, 0.16, 0.025], [0, 0.13, s * 0.14], L3_BK, { r: [-s * 0.25, 0, 0] }); B.box('wood', [0.2, 0.15, 0.025], [0.38, 0.13, s * 0.06], L3_BK, { r: [0, -s * 0.5, 0] }); }
    B.box('wood', [0.03, 0.16, 0.26], [-0.36, 0.13, 0], L3_BK); B.box('wood', [0.04, 0.03, 0.28], [0.02, 0.19, 0], L3_BKD);
    B.seg('wood', [-0.15, 0.2, -0.08], [0.3, 0.07, 0.32], 0.012, 0.012, '#7a6244', 5); B.box('wood', [0.1, 0.01, 0.045], [0.33, 0.05, 0.34], '#7a6244', { r: [0, -0.6, 0] });
    moss(0.1, 0.07, 0.04, 0.2, 0.015, 0.09); moss(-0.2, 0.22, 0.13, 0.12, 0.02, 0.02);
  } else if (n === 'cauldron') {
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, c = Math.cos(a), s = Math.sin(a); B.seg('iron', [c * 0.1, 0.12, s * 0.1], [c * 0.17, 0, s * 0.17], 0.018, 0.014, '#2a2a2a', 5); }
    B.lat('iron', [[0.0, 0.0], [0.13, 0.0], [0.2, 0.07], [0.22, 0.18], [0.2, 0.26], [0.19, 0.28]], [0, 0.1, 0], '#2e2e30', { w: 14 });
    B.tor('iron', [0.19, 0.014, 5, 16], [0, 0.38, 0], '#3a3a3c', { r: [1.5708, 0, 0] }); B.cyl('glow', [0.185, 0.185, 0.01, 14], [0, 0.36, 0], '#3acc60', { ao: false });
    for (let i = 0; i < 4; i++) B.sph('glow', [0.02, 0.02, 0.02], [(R() - 0.5) * 0.24, 0.37, (R() - 0.5) * 0.24], '#a8ffc0', { w: 5, h: 4 });
    B.cone('flame', [0.08, 0.14, 6], [0, 0.07, 0], '#ff7a20', { ao: false }); B.cone('flame', [0.04, 0.1, 5], [0, 0.07, 0], '#ffd070', { ao: false });
    for (const a of [0.6, 2.2]) B.cyl('wood', [0.02, 0.02, 0.22, 5], [0, 0.03, 0], L3_BKD, { r: [0, a, 1.5708] });
  } else if (n === 'ribs') {
    B.seg('bone', [-0.3, 0.03, 0], [0.3, 0.03, 0], 0.02, 0.02, '#d8cdb0', 6);
    for (let i = 0; i < 7; i++) if (i !== 4 || v !== 1) B.tor('bone', [0.14 - Math.abs(i - 3) * 0.012, 0.014, 5, 14, 3.14], [-0.25 + i * 0.09, 0.03, 0], '#e0d6b8', { r: [0, 1.5708, 0] });
    B.skull([0.4, 0.05, 0.06], 1.3, [0, -0.8, 0]); B.bone([-0.35, 0.02, 0.2], [-0.2, 0.02, 0.28], '#d8cdb0', 0.012);
  } else if (n === 'deadTree') {
    B.cyl('wood', [0.045, 0.09, 0.55, 8], [0, 0.275, 0], '#4a3c2e'); B.cyl('wood', [0.025, 0.045, 0.4, 7], [0.01, 0.74, 0], '#4a3c2e');
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; B.seg('wood', [Math.cos(a) * 0.06, 0.15, Math.sin(a) * 0.06], [Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22], 0.045, 0.015, '#3e3226', 5); }
    for (const [a, b, r0, r1] of [[[0, 0.55, 0], [-0.2, 0.72, 0.05], 0.03, 0.014], [[0.01, 0.62, 0], [0.22, 0.82, -0.04], 0.028, 0.012], [[0, 0.88, 0], [-0.12, 1.02, 0], 0.02, 0.008], [[0.01, 0.82, 0], [0.14, 0.98, 0.05], 0.018, 0.007], [[-0.2, 0.72, 0.05], [-0.3, 0.8, 0.1], 0.012, 0.004], [[0.22, 0.82, -0.04], [0.32, 0.86, -0.1], 0.011, 0.004]]) B.seg('wood', a, b, r0, r1, '#3e3226', 5);
    for (const [x, y, z] of [[-0.2, 0.7, 0.05], [0.22, 0.8, -0.04], [0.14, 0.96, 0.05]]) B.cone('wood', [0.025, 0.13, 5], [x, y - 0.06, z], '#6a8a52', { r: [3.14, 0, 0] });
    B.sph('iron', [0.025, 0.04, 0.015], [0, 0.32, 0.085], '#0a0806', { w: 6, h: 4 }); moss(0.03, 0.3, 0.05, 0.05, 0.1, 0.04);
  } else if (n === 'log') {
    B.cyl('wood', [0.09, 0.09, 0.8, 9], [0, 0.09, 0], L3_BK, { r: [0, 0, 1.5708] }); B.cyl('wood', [0.075, 0.075, 0.01, 9], [0.4, 0.09, 0], '#a08458', { r: [0, 0, 1.5708], ao: false });
    B.box('stone', [0.5, 0.02, 0.07], [-0.05, 0.178, 0], L3_MS); B.seg('wood', [-0.1, 0.15, 0], [-0.12, 0.3, 0.05], 0.02, 0.012, L3_BK, 5);
    for (const [x, z] of [[0.1, 0.09], [-0.2, -0.08]]) B.sph('bone', [0.05, 0.02, 0.04], [x, 0.12, z], '#d8c8a0', { w: 6, h: 4 });
  } else if (n === 'tombstone') {
    B.sph('stone', [0.3, 0.06, 0.25], [0, 0.02, 0], '#4a4a3a', { w: 7, h: 4 });
    B.box('stone', [0.26, 0.36, 0.07], [-0.1, 0.2, 0], S(), { r: [0, 0, -0.07] }); B.cyl('stone', [0.13, 0.13, 0.07, 10], [-0.095, 0.38, 0], S(), { r: [1.5708, 0, -0.07] });
    B.box('iron', [0.025, 0.1, 0.01], [-0.1, 0.26, 0.04], '#3a4038', { ao: false }); B.box('iron', [0.07, 0.022, 0.01], [-0.1, 0.29, 0.04], '#3a4038', { ao: false });
    B.box('stone', [0.05, 0.38, 0.05], [0.22, 0.2, 0.02], S(), { r: [0, 0, 0.1] }); B.box('stone', [0.2, 0.05, 0.05], [0.22, 0.3, 0.02], S(), { r: [0, 0, 0.1] });
    moss(-0.15, 0.36, 0.03, 0.08, 0.03, 0.04); moss(0.2, 0.05, 0.05, 0.09, 0.03, 0.06);
  } else if (n === 'scarecrow') {
    B.cyl('wood', [0.02, 0.025, 0.7, 6], [0, 0.35, 0], L3_BK); B.cyl('wood', [0.016, 0.016, 0.5, 6], [0, 0.5, 0], L3_BK, { r: [0, 0, 1.5708] });
    B.box('wood', [0.16, 0.24, 0.07], [0, 0.42, 0], '#4e4638'); B.box('wood', [0.42, 0.07, 0.06], [0, 0.5, 0], '#4e4638');
    for (let i = 0; i < 4; i++) B.box('wood', [0.03, 0.06 + R() * 0.04, 0.01], [-0.06 + i * 0.04, 0.26, 0.03], '#4e4638');
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B.seg('wood', [s * 0.24, 0.5, 0], [s * (0.28 + R() * 0.05), 0.45 + R() * 0.03, (R() - 0.5) * 0.06], 0.004, 0.003, '#c8b060', 3);
    B.sph('wood', [0.07, 0.08, 0.07], [0, 0.67, 0], '#8a7a50', { w: 8, h: 6 });
    for (const s of [-1, 1]) B.sph('iron', [0.012, 0.012, 0.01], [s * 0.025, 0.68, 0.062], '#14100a', { w: 4, h: 3 });
    B.box('iron', [0.05, 0.008, 0.006], [0, 0.63, 0.066], '#14100a'); B.cyl('wood', [0.12, 0.12, 0.012, 10], [0, 0.72, 0], '#3a2e20'); B.cyl('wood', [0.03, 0.065, 0.08, 9], [0, 0.76, 0], '#3a2e20');
    B.sph('iron', [0.035, 0.03, 0.05], [0.27, 0.55, 0], '#16161c', { w: 6, h: 4 }); B.sph('iron', [0.02, 0.02, 0.02], [0.27, 0.59, 0.045], '#16161c', { w: 5, h: 4 }); B.cone('wood', [0.007, 0.03, 4], [0.27, 0.59, 0.08], '#8a7a40', { r: [1.5708, 0, 0] });
  } else if (n === 'nets') {
    for (const s of [-1, 1]) B.cyl('wood', [0.02, 0.025, 0.6, 6], [s * 0.32, 0.3, 0], L3_BK);
    B.cyl('wood', [0.015, 0.015, 0.68, 6], [0, 0.58, 0], L3_BK, { r: [0, 0, 1.5708] });
    for (let i = 0; i <= 10; i++) { const x = -0.3 + i * 0.06; B.seg('bone', [x, 0.57, 0], [x + (i % 3 - 1) * 0.02, 0.3 + (i % 4) * 0.05, 0.01], 0.003, 0.003, '#b8a878', 3); }
    for (let j = 0; j < 6; j++) { const y = 0.52 - j * 0.045; B.seg('bone', [-0.3, y, 0], [0, y - 0.07, 0.012], 0.003, 0.003, '#b8a878', 3); B.seg('bone', [0, y - 0.07, 0.012], [0.3, y, 0], 0.003, 0.003, '#b8a878', 3); }
    for (const x of [-0.2, 0.05, 0.25]) B.sph('bone', [0.014, 0.014, 0.014], [x, 0.54, 0.01], '#cfc7ae', { w: 5, h: 4 });
    B.skull([0.14, 0.34, 0.02], 0.5, [0, 0.3, 0.2]); moss(-0.32, 0.05, 0.03, 0.08, 0.03, 0.06);
  } else if (n === 'trap') {
    B.box('wood', [0.5, 0.04, 0.5], [0, 0.02, 0], '#7a5e32');
    for (const s of [-1, 1]) { B.box('wood', [0.6, 0.05, 0.04], [0, 0.025, s * 0.27], '#5a4426'); B.box('wood', [0.04, 0.05, 0.5], [s * 0.27, 0.025, 0], '#5a4426'); }
    for (let i = -2; i <= 2; i++) B.box('iron', [0.5, 0.005, 0.01], [0, 0.043, i * 0.1], '#2a1c0c', { ao: false });
    B.tor('iron', [0.04, 0.008, 4, 10], [0, 0.06, 0.02], '#5a5a5a', { r: [1.2, 0, 0] }); for (const s of [-1, 1]) B.box('iron', [0.06, 0.01, 0.03], [s * 0.15, 0.044, -0.22], '#3a3a3a');
    B.seg('wood', [0, 0.06, 0.04], [0.2, 0.02, 0.3], 0.008, 0.008, '#9a8a60', 4); moss(0.1, 0.047, 0.1, 0.12, 0.01, 0.08); moss(-0.15, 0.047, -0.1, 0.09, 0.01, 0.07);
  } else if (n === 'totem') {
    B.box('wood', [0.22, 0.82, 0.2], [0, 0.41, 0], '#4a3420'); const cols = ['#8a3a2a', '#2a5a4a', '#8a6a2a'];
    for (let k = 0; k < 3; k++) {
      const y = 0.17 + k * 0.26; B.box('wood', [0.24, 0.2, 0.04], [0, y, 0.11], '#5a4028');
      for (const s of [-1, 1]) { B.sph('bone', [0.022, 0.022, 0.012], [s * 0.05, y + 0.04, 0.135], '#f0e8c8', { w: 6, h: 4 }); B.sph('iron', [0.01, 0.01, 0.01], [s * 0.05, y + 0.04, 0.145], '#14100a', { w: 4, h: 3 }); }
      B.box('wood', [0.1, 0.03, 0.01], [0, y - 0.04, 0.135], cols[k]); B.box('wood', [0.2, 0.025, 0.01], [0, y + 0.08, 0.135], cols[k]);
    }
    for (const s of [-1, 1]) B.box('wood', [0.14, 0.05, 0.03], [s * 0.18, 0.43, 0], '#2a5a4a', { r: [0, 0, s * 0.4] });
    B.cone('wood', [0.1, 0.12, 4], [0, 0.88, 0], '#5a4028', { r: [0, 0.78, 0] }); moss(0.05, 0.05, 0.08, 0.1, 0.04, 0.08);
  } else if (n === 'cart') {
    B.box('wood', [0.6, 0.05, 0.34], [0, 0.2, 0], '#4a3622');
    for (const s of [-1, 1]) { B.box('wood', [0.6, 0.12, 0.02], [0, 0.28, s * 0.16], '#5a4228'); B.box('wood', [0.02, 0.12, 0.34], [s * 0.29, 0.28, 0], '#5a4228'); }
    B.tor('wood', [0.17, 0.02, 4, 14], [0.1, 0.17, 0.2], '#3a2a1a'); for (let i = 0; i < 8; i++) B.seg('wood', [0.1, 0.17, 0.2], [0.1 + Math.cos(i * 0.785) * 0.17, 0.17 + Math.sin(i * 0.785) * 0.17, 0.2], 0.01, 0.01, '#4a3622', 4);
    B.sph('wood', [0.03, 0.03, 0.03], [0.1, 0.17, 0.2], '#2a1c10', { w: 5, h: 4 });
    B.tor('wood', [0.14, 0.018, 4, 12], [-0.22, 0.07, -0.3], '#3a2a1a', { r: [1.4, 0.3, 0] }); B.seg('wood', [0.3, 0.2, 0], [0.7, 0.1, 0.05], 0.02, 0.02, '#3a2a18', 5);
    B.sph('wood', [0.15, 0.05, 0.12], [-0.1, 0.28, 0], '#a89050', { w: 6, h: 4 }); moss(0.15, 0.31, 0.12, 0.1, 0.015, 0.05);
  } else if (n === 'rotbarrel') {
    B.lat('wood', [[0.14, 0.0], [0.17, 0.06], [0.19, 0.17], [0.17, 0.28], [0.14, 0.34]], [0, 0, 0], '#4a3a28', { w: 12 });
    for (const y of [0.08, 0.27]) B.tor('iron', [y < 0.1 ? 0.172 : 0.176, 0.01, 4, 14], [0, y, 0], '#2a2a2c', { r: [1.5708, 0, 0] });
    B.box('wood', [0.03, 0.14, 0.02], [0.17, 0.4, 0.02], '#4a3a28', { r: [0, 0, -0.2] }); B.cyl('glow', [0.21, 0.21, 0.006, 12], [0, 0.004, 0], '#2f6a30', { ao: false });
    B.seg('glow', [0.18, 0.2, 0], [0.19, 0.02, 0.02], 0.01, 0.008, '#3a8a38', 4); moss(0, 0.34, 0.02, 0.1, 0.02, 0.09);
  } else if (n === 'cage') {
    B.cyl('wood', [0.025, 0.03, 0.7, 6], [-0.2, 0.35, 0], L3_BK); B.cyl('wood', [0.02, 0.02, 0.4, 6], [0, 0.7, 0], L3_BK, { r: [0, 0, 1.5708] });
    B.chain([0.18, 0.7, 0], [0.18, 0.58, 0], 3, '#6a6a62');
    for (const y of [0.52, 0.42, 0.32]) B.tor('iron', [0.09, 0.006, 4, 12], [0.18, y, 0], '#6a5a48', { r: [1.5708, 0, 0] });
    for (let i = 0; i < 8; i++) { const a = i * 0.785, c = Math.cos(a), s = Math.sin(a); B.seg('iron', [0.18 + c * 0.075, 0.54, s * 0.075], [0.18 + c * 0.09, 0.3, s * 0.09], 0.004, 0.004, '#6a5a48', 4); }
    B.cyl('iron', [0.09, 0.09, 0.01, 10], [0.18, 0.3, 0], '#4a3a28'); B.skull([0.18, 0.345, 0], 0.8, [0, 0.5, 0]); B.bone([0.12, 0.315, 0.02], [0.24, 0.32, 0.04], '#d8cdb0', 0.008);
  } else if (n === 'fern') {
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + R(), L = 0.25 + R() * 0.12, c = Math.cos(a), s = Math.sin(a), p1 = [c * L * 0.4, 0.2 + R() * 0.06, s * L * 0.4], p2 = [c * L * 0.85, 0.2, s * L * 0.85], p3 = [c * L * 1.15, 0.04, s * L * 1.15], col = G();
      B.seg('wood', [0, 0, 0], p1, 0.008, 0.006, col, 4); B.seg('wood', p1, p2, 0.006, 0.004, col, 4); B.seg('wood', p2, p3, 0.004, 0.002, col, 4);
      B.box('wood', [L * 0.55, 0.004, 0.07], [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2 + 0.005, (p1[2] + p2[2]) / 2], col, { r: [0, -a, 0] });
      B.box('wood', [L * 0.4, 0.004, 0.05], [(p2[0] + p3[0]) / 2, (p2[1] + p3[1]) / 2 + 0.005, (p2[2] + p3[2]) / 2], col, { r: [0, -a, 0.3] });
    }
  } else { B.box('wood', [0.2, 0.2, 0.2], [0, 0.1, 0], L3_BK); }   // un arredo non previsto: una cassetta di legno, cosi non manca mai
}
const L3_HALO = { cauldron: [0x66ff99, 0.9, 0.42, 0.4] };   // arredi che brillano: [colore, grandezza, opacita, altezza]
function t3Props3(q) {
  if (q.type === 'crate' || q.type === 'chest' || q.type === 'xbarrel') return t3Props(q);
  const n = q.type === 'deco' ? ((DECOR[3][q.k] && DECOR[3][q.k].n) || 'stump') : q.type, hs = Math.abs(Math.floor(q.x * 7.3 + q.y * 11.1)), g = new THREE.Group(), v = hs % 3, key = 'l3_' + n + '#' + v;
  for (const p of t3PropGeo(key, B => l3PropBuild(B, n, v))) g.add(new THREE.Mesh(p.g, p.m));
  g.userData.brk = key; g.userData.nm = key;
  const hl = L3_HALO[n]; if (hl) { const sp = l3Halo(hl[0], hl[1], hl[2]); sp.position.set(0, hl[3], 0); g.add(sp); L3.pulse.push({ sp, op: hl[2], sd: hs, sp0: hl[1] }); }
  if (q.flip) g.rotation.y = Math.PI; g.rotation.y += (q.x * 7.3 + q.y * 3.1) % 1.2;
  return g;
}
// macerie: la categoria dipende dal materiale dell'arredo
function l3RubbleCat(q) {
  const m = q.mat || 'wood', d = q.type === 'deco' && DECOR[3][q.k] ? DECOR[3][q.k].n : '';
  if (d === 'reeds' || d === 'mushrooms' || d === 'fern') return 'l3plant';
  return m === 'stone' ? 'l3stone' : m === 'bone' ? 'l3bone' : (m === 'metal' || m === 'rust') ? 'l3iron' : 'l3wood';
}
function t3MRubble3(B, c) {
  const R = B.R, P = (r) => { const a = R() * 6.28, d = Math.sqrt(R()) * r; return [Math.cos(a) * d, Math.sin(a) * d]; };
  const pl = (k, d, col, r) => { const [x, z] = P(r); B.box(k, d, [x, d[1] / 2 + R() * 0.006, z], col, { r: [0, R() * 6.28, (R() - 0.5) * 0.5] }); };
  if (c === 'l3stone') {
    for (let i = 0; i < 7; i++) pl('stone', [0.04 + R() * 0.06, 0.03 + R() * 0.03, 0.04 + R() * 0.05], L3_ST[i % 3], 0.2);
    for (let i = 0; i < 3; i++) { const [x, z] = P(0.18); B.sph('stone', [0.05, 0.012, 0.05], [x, 0.01, z], L3_MS, { w: 5, h: 3 }); }
    B.cyl('stone', [0.12, 0.12, 0.004, 10], [0, 0.002, 0], '#4a4a3a', { ao: false });
  } else if (c === 'l3plant') {
    for (let i = 0; i < 9; i++) pl('wood', [0.1 + R() * 0.08, 0.006, 0.03 + R() * 0.02], L3_GR[i % 4], 0.22);
    for (let i = 0; i < 3; i++) { const [x, z] = P(0.16); B.sph('bone', [0.03, 0.012, 0.03], [x, 0.008, z], i % 2 ? '#a04a3a' : '#8a3a6a', { w: 5, h: 3 }); }
  } else if (c === 'l3bone') t3MRubble(B, 'bones');
  else if (c === 'l3iron') {
    for (let i = 0; i < 6; i++) pl('iron', [0.05 + R() * 0.07, 0.01, 0.03 + R() * 0.05], i % 2 ? '#6a6a66' : '#4a4a48', 0.2);
    for (let i = 0; i < 3; i++) { const [x, z] = P(0.18); B.cyl('iron', [0.004, 0.004, 0.05, 4], [x, 0.004, z], '#5a5a58', { r: [1.5708, R() * 3, 0] }); }
    B.cyl('glow', [0.1, 0.1, 0.003, 10], [0.02, 0.002, 0.02], '#2f6a30', { ao: false });
  } else {
    t3MRubble(B, 'wood');
    for (let i = 0; i < 2; i++) { const [x, z] = P(0.18); B.sph('stone', [0.05, 0.01, 0.04], [x, 0.008, z], L3_MS, { w: 5, h: 3 }); }
  }
}

// ---------------- lampade appese ai rami: lanterna a olio di ferro (v 0) e vaso di vetro con un fuoco fatuo dentro (v 1) ----------------
function t3Chand3(c) {
  const g = new THREE.Group(), M = l3M(), MG = l3M(), R = hwRng((c.x * 7919 + c.y * 104729) | 0), iron = L3_IRON;
  g.position.set(c.x, 1.12, c.y);   // il perno e in alto: la lampada oscilla come un pendolo
  let halo;
  if (c.v === 0) {
    for (let i = 0; i < 6; i++) l3Cyl(M, [0, -i * 0.035, 0], [0, -i * 0.035 - 0.03, 0], 0.005, 0.005, 4, iron, false);
    l3Cyl(M, [0, -0.215, 0], [0, -0.26, 0], 0.045, 0.012, 6, iron);
    for (const [da, dc] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) l3Cyl(M, [da * 0.045, -0.4, dc * 0.045], [da * 0.045, -0.26, dc * 0.045], 0.005, 0.005, 4, iron, false);
    l3Box(M, [0, -0.405, 0], [0.055, 0.007, 0.055], iron); l3Ell(MG, [0, -0.335, 0], [0.034, 0.055, 0.034], l3K(255, 214, 120), 6); l3Ell(MG, [0, -0.34, 0], [0.015, 0.03, 0.015], l3K(255, 250, 220), 5);
    halo = l3Halo(0xffd070, 0.9, 0.5); halo.position.y = -0.34;
  } else {
    for (const s of [-1, 0, 1]) l3Tube(M, [[s * 0.03, 0, 0.0], [s * 0.04, -0.1, 0.02 * s], [s * 0.014, -0.2, 0], [0, -0.26, 0]], 0.014, 0.006, 5, l3Mul(L3_BARK, 0.9), false);
    l3Cyl(M, [0, -0.255, 0], [0, -0.285, 0], 0.03, 0.03, 8, [0.4, 0.3, 0.2]);
    l3Ell(MG, [0, -0.35, 0], [0.058, 0.075, 0.058], l3K(120, 220, 170), 8); l3Ell(MG, [0, -0.35, 0], [0.03, 0.045, 0.03], l3K(220, 255, 235), 6);
    for (let i = 0; i < 4; i++) l3Ell(MG, [(R() - 0.5) * 0.07, -0.32 - R() * 0.07, (R() - 0.5) * 0.07], [0.007, 0.007, 0.007], [1, 1, 0.8], 4);
    l3Ell(M, [0, -0.425, 0], [0.03, 0.012, 0.03], iron, 6);
    halo = l3Halo(0x80ffc0, 1.0, 0.5); halo.position.y = -0.35;
  }
  g.add(l3Mesh(M, l3Lit())); g.add(l3Mesh(MG, l3Glow())); g.add(halo);
  g.userData.halo = halo; g.userData.hop = halo.material.opacity; g.userData.sd = R() * 6.28; g.userData.chand3 = true;
  return g;
}

/* ======================================================================
   CASTEDDISH - Piano 3: aggiornamento a ogni fotogramma
   Fiamme delle lanterne, funghi che pulsano, lucciole, acqua e nebbia che scorrono, lampade che oscillano, luci degli orbi delle streghe.
   ====================================================================== */
function l3Restore() {   // si lascia il piano 3: le luci tornano com'erano e quelle delle streghe si spengono
  if (T3.l3orig) { T3.amb.color.setHex(T3.l3orig[0]); T3.hand.color.setHex(T3.l3orig[1]); }
  if (T3.wl) for (const l of T3.wl) l.intensity = 0;
  T3.l3col = false;
}
function t3Sync3() {
  const t = tNow, px = player.x, py = player.y, pk = powerK, vec = T3.l3v || (T3.l3v = new THREE.Vector3());
  for (const l of L3.lan) { const d2 = (l.sp.position.x - px) ** 2 + (l.sp.position.z - py) ** 2; l.sp.visible = d2 < 400; if (!l.sp.visible) continue; l.sp.material.opacity = l.op * (0.78 + 0.22 * Math.sin(t * 13 + l.sd) * Math.sin(t * 7.1 + l.sd * 1.7)) * (0.3 + 0.7 * pk); }
  for (const l of L3.pulse) { const f = 0.7 + 0.3 * Math.sin(t * 1.6 + l.sd); l.sp.material.opacity = l.op * f; l.sp.scale.setScalar(l.sp0 * (0.92 + 0.12 * f)); }
  for (const w of L3.wisps) {
    const dx = w.hx - px, dz = w.hz - py; if (dx * dx + dz * dz > 380) { w.sp.visible = false; continue; } w.sp.visible = true;
    w.sp.position.set(w.hx + Math.sin(t * w.a + w.ph) * w.r, w.hy + Math.sin(t * w.b + w.ph * 1.7) * 0.12, w.hz + Math.cos(t * w.a * 0.8 + w.ph) * w.r);
    w.sp.material.opacity = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.2 + w.ph * 3));
  }
  if (L3.water && L3.water.map) L3.water.map.offset.set(t * 0.012, t * 0.007);
  if (L3.mist[0]) { L3.mist[0].map.offset.set(t * 0.01, t * 0.004); L3.mist[1].map.offset.set(-t * 0.007, t * 0.005); }
  for (const c of chands) {   // lanterne appese: oscillano piano e la fiamma sfarfalla
    const m = T3.prop.get(c); if (!m || !m.userData.chand3) continue; const u = m.userData, f = 0.8 + 0.2 * Math.sin(t * 11 + u.sd) * Math.sin(t * 6.3 + u.sd * 2);
    m.rotation.z = Math.sin(t * 0.9 + u.sd) * 0.05; m.rotation.x = Math.cos(t * 0.7 + u.sd) * 0.04; u.halo.material.opacity = u.hop * f;
  }
  // gli orbi delle due streghe piu vicine (vive, entro 12 celle) illuminano davvero i dintorni
  if (T3.wl) {
    let a = null, b = null, da = 1e9, db = 1e9;
    for (const e of enemies) {
      if (e.type !== 'witch' || !e.alive) continue; const d2 = (e.x - px) ** 2 + (e.y - py) ** 2; if (d2 > 144) continue;
      const m = T3.mobs.get(e); if (!m || !m.visible || !m.userData.orb) continue;
      if (d2 < da) { b = a; db = da; a = m; da = d2; } else if (d2 < db) { b = m; db = d2; }
    }
    [a, b].forEach((m, i) => {
      const l = T3.wl[i]; if (!m) { l.intensity = 0; return; }
      const u = m.userData; u.orb.getWorldPosition(vec); l.position.copy(vec); l.color.copy(u.orbCol); l.intensity = L3CFG.witchLight * (0.7 + 0.5 * u.flare) * pk;
    });
  }
}
