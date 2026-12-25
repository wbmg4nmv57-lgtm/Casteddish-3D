/* ============ parte: engine-3d ============ */
/* ######################################################################
   CASTEDDISH - Motore 3D condiviso (usato da tutti i piani)
   Disegno 2D (raycaster) e motore 3D con Three.js (T3: luci, mostri, raccoglibili, casse, rottura, sangue, braccio e armi, prestazioni adattive).
   Il livello 1 sta in level1.js, il livello 2 in level2.js, il livello 3 in level3.js, il livello 4 in level4.js: vanno caricati DOPO questo file.
   ###################################################################### */

/* ======================================================================
   CASTEDDISH - Disegno del mondo 3D
   Luci, pavimento, soffitto, muri (raycasting) e funzione render().
   ====================================================================== */

/* ---------- Rendering ---------- */
const zBuffer = new Float32Array(RENDER_WIDTH);
const fb = ctx.createImageData(RENDER_WIDTH, RENDER_HEIGHT);
const fb32 = new Uint32Array(fb.data.buffer);
let flick = 1;

function lightAt(x, y) {
  let l = 0;
  for (const t of torches) { const d2 = (x - t.x) * (x - t.x) + (y - t.y) * (y - t.y); l += (t.k || 1) * 1.4 / (1 + d2 * (t.f || 0.9)); }
  for (const f of fires) { const d2 = (x - f.x) * (x - f.x) + (y - f.y) * (y - f.y); l += 1.6 * Math.min(1, f.life / 1.5) * f.r / (1 + d2 * 0.8); }
  for (const b of blasts) { if (b.t > 1.1) continue; const d2 = (x - b.x) * (x - b.x) + (y - b.y) * (y - b.y); l += 3.2 * (1 - b.t / 1.1) / (1 + d2 * 0.25); }
  for (const p of projectiles) {   // glowing shots light the walls they fly past
    const w = p.kind === 'plasma' ? 1.7 : p.kind === 'fireball' ? 1.8 : p.kind === 'flame' ? 0.9 : p.big ? 2 : 0;
    if (w) l += w / (1 + ((x - p.x) * (x - p.x) + (y - p.y) * (y - p.y)) * 1.1);
  }
  for (const s of eShots) {
    const w = s.kind === 'plasma' ? 1.5 : s.kind === 'fire' ? 1.4 : (s.kind === 'venom' || s.kind === 'bolt') ? 1 : 0;
    if (w) l += w / (1 + ((x - s.x) * (x - s.x) + (y - s.y) * (y - s.y)) * 1.1);
  }
  for (const ex of explosions) l += 2.2 * (1 - ex.timer / ex.maxTime) / (1 + ((x - ex.x) * (x - ex.x) + (y - ex.y) * (y - ex.y)) * 0.6);
  if (isFiring && cur !== 4 && cur !== 5) {   // the flash of your own gun
    const m = cur === 6 ? 0.8 : [0, 1, 0.45, 0.15][fireAnimFrame] || 0;
    if (m) { const mx = player.x + player.dirX * 0.7, my = player.y + player.dirY * 0.7; l += 2.6 * m / (1 + ((x - mx) * (x - mx) + (y - my) * (y - my)) * 0.5); }
  }
  return l * flick;
}

let horizon = RENDER_HEIGHT / 2;
function drawFloorCeil() {
  const W = RENDER_WIDTH, H = RENDER_HEIGHT, half = H / 2, P = PAL[curFloor];
  const x0 = player.dirX - player.planeX, y0 = player.dirY - player.planeY;
  const x1 = player.dirX + player.planeX, y1 = player.dirY + player.planeY;
  const fR = fogC[0], fG = fogC[1], fB = fogC[2], lo = tNow * 14;
  for (let y = 0; y < H; y++) {
    const d = y + 0.5 - horizon, fl = d > 0;
    const rd = Math.min(40, half / Math.abs(d));
    const k = Math.max(0.08, Math.min(1, 1 - rd / 9)) * flick, sh = k * (fl ? P.amb * 1.3 : P.amb * 0.95), shL = Math.max(sh, liqEmit);
    const buf = fl ? floorBuf : ceilBuf;
    let fx = player.x + rd * x0, fy = player.y + rd * y0;
    const sx = rd * (x1 - x0) / W, sy = rd * (y1 - y0) / W, row = y * W;
    for (let x = 0; x < W; x++) {
      let c, s = sh;
      if (fl) {
        const fi = fy | 0, fj = fx | 0;
        if (fi >= 0 && fi < N && fj >= 0 && fj < N && liq[fi * N + fj]) {
          c = liqBuf[(fy * TS + lo & TS - 1) * TS + (fx * TS - lo * 0.6 & TS - 1)]; s = shL;
        } else c = buf[(fy * TS & TS - 1) * TS + (fx * TS & TS - 1)];
      } else c = buf[(fy * TS & TS - 1) * TS + (fx * TS & TS - 1)];
      const a = 1 - s;
      fb32[row + x] = 0xff000000 | (((c >> 16 & 255) * s + fB * a) << 16) | (((c >> 8 & 255) * s + fG * a) << 8) | ((c & 255) * s + fR * a | 0);
      fx += sx; fy += sy;
    }
  }
}

function render() {
  if (typeof render3D === 'function' && render3D()) return;   // piano 1: mondo 3D con Three.js (js/rendering/three-floor1.js)
  flick = (0.9 + 0.1 * Math.sin(tNow * 17) * Math.sin(tNow * 5.3) + (Math.random() - 0.5) * 0.06) * powerK;
  horizon = RENDER_HEIGHT / 2;
  drawFloorCeil();
  ctx.putImageData(fb, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const torchFrame = Math.floor(tNow * 9) % 4;

  for (let x = 0; x < RENDER_WIDTH; x++) {
    const cameraX = 2 * x / RENDER_WIDTH - 1;
    const rayDirX = player.dirX + player.planeX * cameraX;
    const rayDirY = player.dirY + player.planeY * cameraX;
    let mapX = Math.floor(player.x), mapY = Math.floor(player.y);
    const deltaDistX = Math.abs(1 / rayDirX), deltaDistY = Math.abs(1 / rayDirY);
    let stepX, stepY, sideDistX, sideDistY, hit = 0, side = 0;

    if (rayDirX < 0) { stepX = -1; sideDistX = (player.x - mapX) * deltaDistX; }
    else { stepX = 1; sideDistX = (mapX + 1.0 - player.x) * deltaDistX; }
    if (rayDirY < 0) { stepY = -1; sideDistY = (player.y - mapY) * deltaDistY; }
    else { stepY = 1; sideDistY = (mapY + 1.0 - player.y) * deltaDistY; }

    while (hit === 0) {
      if (sideDistX < sideDistY) { sideDistX += deltaDistX; mapX += stepX; side = 0; }
      else { sideDistY += deltaDistY; mapY += stepY; side = 1; }
      if (map[mapY * MAP_WIDTH + mapX] > 0) hit = 1;
    }

    const perp = side === 0
      ? (mapX - player.x + (1 - stepX) / 2) / rayDirX
      : (mapY - player.y + (1 - stepY) / 2) / rayDirY;
    zBuffer[x] = perp;

    const wallType = map[mapY * MAP_WIDTH + mapX];
    let wx = side === 0 ? player.y + perp * rayDirY : player.x + perp * rayDirX;
    wx -= Math.floor(wx);
    let tx = Math.floor(wx * TS);
    if ((side === 0 && rayDirX > 0) || (side === 1 && rayDirY < 0)) tx = TS - 1 - tx;
    const tex = wallType === 3 ? wallTex[3][torchFrame] : wallTex[wallType];
    const lh = Math.floor(RENDER_HEIGHT / perp), top = Math.floor(horizon - lh / 2);
    ctx.drawImage(tex, tx, 0, 1, TS, x, top, 1, lh);
    const dl = decals.size ? decals.get((mapY * N + mapX) * 4 + side * 2 + ((side === 0 ? stepX : stepY) > 0 ? 0 : 1)) : null;
    if (dl) for (const dc of dl) {
      const du = (wx - dc.u) / dc.s;
      if (du < -0.5 || du >= 0.5) continue;
      const dh = dc.s * lh;
      ctx.drawImage(decalArt[dc.t], ((du + 0.5) * 64) | 0, 0, 1, 64, x, top + dc.v * lh - dh / 2, 1, dh);
    }

    const hx = player.x + perp * rayDirX, hy = player.y + perp * rayDirY;
    let shade = Math.min(1, Math.max(0.1, 1 - perp / 10) * PAL[curFloor].amb * flick + lightAt(hx, hy) * 0.5);
    if (side === 1) shade *= 0.82;
    ctx.fillStyle = `rgba(${fogS},${(1 - shade).toFixed(3)})`;
    ctx.fillRect(x, top, 1, lh);
  }

  renderSprites();
  renderGun();
  if (mm.t > 0 || mm.goal || (frameCount & 3) === 0) renderMinimap();
}

/* ======================================================================
   CASTEDDISH - Piano 1 in 3D (Three.js)
   Muri, pavimento, soffitto, luci, mostri, oggetti di scena e raccoglibili
   sono veri oggetti 3D. I piani 2 e 3 usano questo stesso motore (level2.js, level3.js); gli altri piani usano ancora il motore 2D.
   Se Three.js non si carica o qualcosa va storto, torna da solo al 2D.
   ====================================================================== */
const T3 = { on: false, failed: false, sig: '', stamp: 0, mobs: new Map(), prj: new Map(), eprj: new Map(), pick: new Map(), prop: new Map(), icons: new Map(), bars: new Map(), chd: [], deb: new Map(), shards: [], puffs: [], rubs: [] };

const T3CFG = { ambient: 0.135, hand: 1.3, handDist: 6.5, torch: 1.25, torchDist: 8, fog: 0.22 };   // luminosita: alza o abbassa questi numeri
function t3Tex(cv) { const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function t3Mat(c, r) { return new THREE.MeshStandardMaterial({ color: c, roughness: r || 0.85 }); }
const t3Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function t3Init() {
  const gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  gl.setSize(RENDER_WIDTH * 2, RENDER_HEIGHT * 2, false);
  gl.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;';
  document.getElementById('stage').insertBefore(gl.domElement, canvas);   // sotto il canvas 2D (arma e scritte)
  T3.gl = gl; T3.cv = gl.domElement; T3.scene = new THREE.Scene();
  T3.cam = new THREE.PerspectiveCamera(50, 2, 0.05, 40);
  T3.amb = new THREE.AmbientLight(0xfff0e0, T3CFG.ambient); T3.scene.add(T3.amb);
  T3.hand = new THREE.PointLight(0xffd7a0, T3CFG.hand, T3CFG.handDist, 1.6); T3.scene.add(T3.hand);
  T3.lights = []; for (let i = 0; i < 7; i++) { const l = new THREE.PointLight(0xffaa44, 1, T3CFG.torchDist, 1.6); T3.scene.add(l); T3.lights.push(l); }
  T3.fxLights = []; for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffaa44, 0, 9, 1.6); T3.scene.add(l); T3.fxLights.push(l); }   // lampi dei colpi, delle fiamme e delle esplosioni
  T3.on = true;
}

// ---------- il livello: muri, pavimento, soffitto, scale ----------
/* ======================================================================
   GRAFICA COMUNE AI PIANI 1 E 2 (gli stessi trucchi del piano 3)
   Il piano 3 ha texture "vere" (colore + rilievo + lucidita) e ombre di contatto negli angoli. Qui lo stesso effetto per i piani 1 e 2,
   senza cambiare le texture gia disegnate: da ogni texture a colori si ricavano
   (1) la mappa delle normali: fughe, crepe, mattonelle e venature prendono rilievo e la luce delle torce e della mano li colpisce di striscio;
   (2) la mappa della lucidita: le parti scure e sporche restano opache, le parti pulite e umide riflettono le luci (riflessi puntiformi);
   (3) ombre di contatto: una sfumatura scura sul pavimento, sul soffitto e sui muri dove si incontrano, e negli angoli (occlusione ambientale);
   (4) tono leggermente diverso da una cella all'altra del pavimento e del soffitto (niente piu griglia uguale ovunque).
   Le mappe si calcolano a poco a poco, un pezzetto per volta, quindi il livello parte subito (le superfici sono piatte per un istante, poi prendono il rilievo).
   ====================================================================== */
const GFXCFG = {   // metti 0 per spegnere un effetto, valori piu alti per forzarlo
  normal: 1.0,   // rilievo delle superfici (mappe delle normali): 0 = piatto, 2 = molto marcato
  gloss: 1.0,    // lucidita: 0.5 = quasi tutto opaco, 1.5 = molto lucido (riflessi piu grandi e vivi)
  ao: 1.0,       // ombre di contatto negli angoli e alla base dei muri: 0 = niente, 1.5 = molto scure
  tint: 1.0,     // variazione di tono da una cella all'altra di pavimento e soffitto: 0 = tutte uguali
  size: (typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '')) ? 256 : 512,   // risoluzione delle mappe: sul telefono si dimezza (calcolo piu veloce, meno memoria)
  atl: (typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '')) ? 384 : 512   // punti per unita di muro nelle texture continue: sul telefono 384 (un quarto di memoria in meno)
};
const GFX_JOBS = []; let GFX_RUN = false;

function gfxFlat(r, g, b) { const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')'; x.fillRect(0, 0, 4, 4); return c; }
function gfxTex(cv) { const t = new THREE.Texture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; }
// Lavoro a pezzetti: ogni giro dura pochi millisecondi, il gioco non si ferma.
function* gfxJob(J) {
  const o = J.o, n = Math.min(GFXCFG.size, o.max || 512), cv = document.createElement('canvas'); cv.width = cv.height = n;
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = true; g.drawImage(J.src, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data, M = n * n; let h = new Float32Array(M), b = new Float32Array(M);
  for (let i = 0; i < M; i++) h[i] = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255;   // altezza = luminosita (le fughe e le crepe sono scure = sono incavi)
  yield;
  for (let pass = 0; pass < (o.blur === undefined ? 1 : o.blur); pass++) {   // sfocatura 3x3 con giro attorno ai bordi: toglie il granello fine e lascia le forme grandi
    for (let y = 0; y < n; y++) { const r = y * n; for (let x = 0; x < n; x++) b[r + x] = (h[r + (x + n - 1) % n] + h[r + x] + h[r + (x + 1) % n]) / 3; if ((y & 127) === 127) yield; }
    for (let y = 0; y < n; y++) { const r = y * n, r0 = ((y + n - 1) % n) * n, r1 = ((y + 1) % n) * n; for (let x = 0; x < n; x++) h[r + x] = (b[r0 + x] + b[r + x] + b[r1 + x]) / 3; if ((y & 127) === 127) yield; }
  }
  const hn = n >> 1, nc = document.createElement('canvas'), rc = document.createElement('canvas'); nc.width = nc.height = n; rc.width = rc.height = hn;   // la lucidita varia piano: mezza risoluzione, un quarto della memoria
  const ng = nc.getContext('2d'), rg = rc.getContext('2d'), nm = ng.createImageData(n, n), rm = rg.createImageData(hn, hn), no = nm.data, ro = rm.data;
  const k = (o.ns === undefined ? 1 : o.ns) * GFXCFG.normal * 3.2 * n / 512, gl = Math.max(0.3, GFXCFG.gloss), r0 = o.r0 === undefined ? 0.85 : o.r0, rk = o.rk === undefined ? 0.35 : o.rk;
  for (let y = 0; y < n; y++) {
    const yc = y * n, y0 = ((y + n - 1) % n) * n, y1 = ((y + 1) % n) * n;
    for (let x = 0; x < n; x++) {
      const x0 = (x + n - 1) % n, x1 = (x + 1) % n, gx = (h[yc + x1] - h[yc + x0]) * k, gy = (h[y1 + x] - h[y0 + x]) * k, il = 1 / Math.sqrt(gx * gx + gy * gy + 1), i = (yc + x) * 4;
      no[i] = (-gx * il * 0.5 + 0.5) * 255; no[i + 1] = (gy * il * 0.5 + 0.5) * 255; no[i + 2] = (il * 0.5 + 0.5) * 255; no[i + 3] = 255;   // stesse formule del piano 3
      if (!((x | y) & 1)) { const j = ((y >> 1) * hn + (x >> 1)) * 4, rr = Math.max(0.15, Math.min(1, (r0 + (0.5 - h[yc + x]) * rk) / gl)) * 255;   // rk > 0: il sporco e opaco; rk < 0: lo scuro e bagnato e lucido
        ro[j] = ro[j + 1] = ro[j + 2] = rr; ro[j + 3] = 255; }
    }
    if ((y & 63) === 63) yield;
  }
  ng.putImageData(nm, 0, 0); rg.putImageData(rm, 0, 0);
  if (J.sink) J.sink(nc, rc); else { J.T.normal.image = nc; J.T.normal.needsUpdate = true; J.T.rough.image = rc; J.T.rough.needsUpdate = true; }
}
function gfxPump() {
  const t0 = performance.now();
  try { while (GFX_JOBS.length && performance.now() - t0 < 7) { const J = GFX_JOBS[0]; if (!J.it) J.it = gfxJob(J); if (J.it.next().done) GFX_JOBS.shift(); } }
  catch (err) { console.error('Mappe delle superfici non disponibili:', err); GFX_JOBS.shift(); }
  if (GFX_JOBS.length) setTimeout(gfxPump, 12); else GFX_RUN = false;
}
// Mappe normale + lucidita ricavate dalla texture a colori src (canvas). o: { r0: lucidita di base (0 = specchio, 1 = opaco), rk: quanto il chiaro/scuro cambia la lucidita (negativo = lo scuro e bagnato), ns: forza del rilievo, blur: passate di sfocatura }
function gfxMaps(src, o) {
  o = o || {};
  const gl = Math.max(0.3, GFXCFG.gloss), g8 = Math.round(Math.max(0.15, Math.min(1, (o.r0 === undefined ? 0.85 : o.r0) / gl)) * 255);
  const T = { normal: gfxTex(gfxFlat(128, 128, 255)), rough: gfxTex(gfxFlat(g8, g8, g8)) };   // finche non sono pronte: superficie piatta e di lucidita media
  GFX_JOBS.push({ src, o, T }); if (!GFX_RUN) { GFX_RUN = true; setTimeout(gfxPump, 0); }
  return T;
}
// Materiale con colore + normali + lucidita. map: la texture a colori gia pronta; src: il canvas da cui ricavare le mappe; extra: altre proprieta del materiale
function gfxMat(map, src, o, extra) {
  o = o || {}; const T = gfxMaps(src, o);
  return new THREE.MeshStandardMaterial(Object.assign({ map, normalMap: T.normal, normalScale: new THREE.Vector2(1, 1), roughnessMap: T.rough, roughness: 1, metalness: o.metal || 0 }, extra || {}));
}
// ---- ombre di contatto: strisce nere sfumate (trasparenti) dove pavimento, soffitto e muri si incontrano e negli angoli ----
function gfxAOTex() {
  if (T3.aoTex) return T3.aoTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d'), peak = [0.3, 0.45, 0.6, 0.75];   // quattro righe di forza diversa (il quadrato sceglie la riga con la V)
  for (let r = 0; r < 4; r++) for (let x = 0; x < 64; x++) { const u = x / 63, a = peak[r] * Math.pow(1 - u, 2.2); g.fillStyle = 'rgba(0,0,0,' + a.toFixed(4) + ')'; g.fillRect(x, r * 4, 1, 4); }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return (T3.aoTex = t);
}
// W: { N, wall(x, y), open(x, y), fy(cella), cy(cella), rows: { f, c, b, t, k } } rows: forza (0..3) di pavimento, soffitto, base del muro, cima del muro, angoli
function gfxAO(root, W) {
  if (!(GFXCFG.ao > 0)) return;
  const N = W.N, P = [], U = [], I = [], R = W.rows, D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const quad = (a, b, c, d, row) => {   // a-b: bordo scuro, c-d: bordo chiaro
    const o = P.length / 3, v = (row + 0.5) / 4;
    P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]); U.push(0, v, 0, v, 1, v, 1, v); I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!W.open(x, y)) continue;
    const c = y * N + x, fy = W.fy(c) + 0.004, cy = W.cy(c) - 0.004;
    for (const [dx, dy] of D) {
      if (!W.wall(x + dx, y + dy)) continue;
      const horiz = dx !== 0, plane = horiz ? x + (dx > 0 ? 1 : 0) : y + (dy > 0 ? 1 : 0), inw = horiz ? -dx : -dy;
      const pt = (t, s, yy) => horiz ? [plane + inw * s, yy, y + t] : [x + t, yy, plane + inw * s];   // t lungo il muro (0..1), s verso l'interno della stanza
      quad(pt(0, 0, fy), pt(1, 0, fy), pt(1, 0.55, fy), pt(0, 0.55, fy), R.f);                        // pavimento
      quad(pt(0, 0, cy), pt(1, 0, cy), pt(1, 0.55, cy), pt(0, 0.55, cy), R.c);                        // soffitto
      quad(pt(0, 0.004, fy), pt(1, 0.004, fy), pt(1, 0.004, fy + 0.6), pt(0, 0.004, fy + 0.6), R.b);   // base del muro
      quad(pt(0, 0.004, cy), pt(1, 0.004, cy), pt(1, 0.004, cy - 0.42), pt(0, 0.004, cy - 0.42), R.t); // cima del muro
      for (const [ex, ey] of D) {   // angolo interno: dall'altra parte c'e un secondo muro
        if (horiz ? ey === 0 : ex === 0) continue;
        if (!W.wall(x + ex, y + ey)) continue;
        const t0 = (horiz ? ey : ex) > 0 ? 1 : 0, t1 = t0 ? 0.62 : 0.38;
        quad(pt(t0, 0.004, fy), pt(t0, 0.004, cy), pt(t1, 0.004, cy), pt(t1, 0.004, fy), R.k);
      }
    }
  }
  if (!P.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000, map: gfxAOTex(), transparent: true, opacity: Math.min(1, GFXCFG.ao), depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const m = new THREE.Mesh(g, mat); m.renderOrder = 3; m.frustumCulled = false; root.add(m);
}
// tono diverso per ogni cella (pavimento e soffitto sono blocchi istanziati: un colore per istanza moltiplica la texture)
function gfxTint(im, cells, N, seed) {
  if (!(GFXCFG.tint > 0) || !im.setColorAt) return;
  const col = new THREE.Color();
  cells.forEach((c, k) => { const v = 1 + (hwHash(c % N, (c / N) | 0, seed) - 0.5) * 0.3 * GFXCFG.tint, w = 1 + (hwHash(c % N, (c / N) | 0, seed + 1) - 0.5) * 0.08 * GFXCFG.tint; col.setRGB(v * w, v, v / w); im.setColorAt(k, col); });
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
}

// ======================================================================
//  SUPERFICI CONTINUE (piani 1 e 2): muri, pavimenti e soffitti come mesh uniche in coordinate del MONDO.
//  Prima ogni cella era un blocco a se: la texture ripartiva da capo a ogni cella, la famiglia di texture cambiava da una cella all'altra
//  (a caso) e il riflesso si spezzava nelle giunzioni. Adesso:
//  - ogni tratto di muro dritto (un "tratto" = celle di muro vicine, stessa parete, stessa stanza) e UNA superficie: la texture scorre da una cella
//    all'altra, i mattoni e le fughe continuano, le normali (rilievo) e la lucidita anche;
//  - il materiale si sceglie per stanza (tema) e per tratto, non per cella: dentro una stanza c'e un solo "carattere" di pietra; cambia agli angoli e
//    alle porte, dove e naturale che cambi;
//  - ogni materiale e un ATLANTE di tessere (stessa pietra, macchie diverse): lo shader sceglie a caso una tessera per ogni unita di parete e le sfuma
//    ai bordi (14% di dissolvenza), quindi non c'e piu una sequenza che si ripete ogni cella; se lo shader non parte, si vede la prima tessera e basta;
//  - sopra, un colore per vertice (rumore 3D continuo: macchie grandi di chiaro e scuro, sporco in basso, fuliggine in alto, muffa o carne secondo il tema)
//    che scorre attorno agli angoli senza interruzioni;
//  - pavimento e soffitto: una mesh unica con le texture in coordinate del mondo (continue da una cella all'altra) e variazione di tono liscia.
// ======================================================================
const GFXS = { atlases: [], mats: [], geos: [], err: false, fail: false, reverted: false };
(function () {   // se lo shader non compila (GPU vecchia, ecc.) lo si sente qui e si torna alla versione senza shader
  const e = console.error;
  console.error = function () { try { if (/WebGLProgram|WebGLShader|shader error|couldn't compile/i.test(String(arguments[0]))) GFXS.err = true; } catch (x) { } return e.apply(console, arguments); };
})();
function gfxH3(x, y, z, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177) ^ Math.imul((s | 0) + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
function gfxVn3(x, y, z, s) {   // rumore di valore 3D liscio (continuo anche attorno agli angoli); stessi numeri di prima, ma senza creare una funzione a ogni chiamata
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const a000 = gfxH3(ix, iy, iz, s), a100 = gfxH3(ix + 1, iy, iz, s), a010 = gfxH3(ix, iy + 1, iz, s), a110 = gfxH3(ix + 1, iy + 1, iz, s), a001 = gfxH3(ix, iy, iz + 1, s), a101 = gfxH3(ix + 1, iy, iz + 1, s), a011 = gfxH3(ix, iy + 1, iz + 1, s), a111 = gfxH3(ix + 1, iy + 1, iz + 1, s);
  const x00 = a000 + (a100 - a000) * sx, x10 = a010 + (a110 - a010) * sx, x01 = a001 + (a101 - a001) * sx, x11 = a011 + (a111 - a011) * sx;
  const y0 = x00 + (x10 - x00) * sy, y1 = x01 + (x11 - x01) * sy; return y0 + (y1 - y0) * sz;
}
function gfxFbm3(x, y, z, s) { return 0.56 * gfxVn3(x, y, z, s) + 0.29 * gfxVn3(x * 2.03, y * 2.03, z * 2.03, s + 7) + 0.15 * gfxVn3(x * 4.1, y * 4.1, z * 4.1, s + 13); }
const gfxSm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- atlante: N tessere affiancate (ognuna S x S), con mappe delle normali e della lucidita sullo stesso schema ----
function gfxAtlas(N, S, emi) {
  const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; if (f) { const g = c.getContext('2d'); g.fillStyle = f; g.fillRect(0, 0, w, h); } return c; };
  const A = { N, S, src: new Array(N).fill(-1), map: mk(N * S, S, '#222'), nrm: mk(N * S, S, 'rgb(128,128,255)'), rgh: mk(N * (S >> 1), S >> 1, 'rgb(205,205,205)'), emi: emi ? mk(N * S, S, '#000') : null, dead: false };
  A.tMap = gfxTex(A.map); A.tNrm = gfxTex(A.nrm); A.tRgh = gfxTex(A.rgh); A.tEmi = emi ? gfxTex(A.emi) : null;
  GFXS.atlases.push(A); return A;
}
function gfxPut(A, i, color, pbr, emis) {   // la prima tessera riempie tutte le caselle (niente buchi mentre le altre si preparano); le altre sostituiscono la loro
  if (A.dead) return;
  const S = A.S, g = A.map.getContext('2d'), first = A.src.every(v => v < 0), slots = first ? A.src.map((_, k) => k) : [i];
  for (const k of slots) {
    g.drawImage(color, k * S, 0, S, S); A.src[k] = i;
    if (A.emi) { const ge = A.emi.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(k * S, 0, S, S); if (emis) ge.drawImage(emis, k * S, 0, S, S); }
  }
  A.tMap.needsUpdate = true; if (A.tEmi) A.tEmi.needsUpdate = true;
  GFX_JOBS.push({ src: color, o: pbr || {}, sink: (nc, rc) => {
    if (A.dead) return;
    for (let k = 0; k < A.N; k++) if (A.src[k] === i) { A.nrm.getContext('2d').drawImage(nc, k * S, 0, S, S); A.rgh.getContext('2d').drawImage(rc, k * (S >> 1), 0, S >> 1, S >> 1); }
    A.tNrm.needsUpdate = true; A.tRgh.needsUpdate = true;
  } });
  if (!GFX_RUN) { GFX_RUN = true; setTimeout(gfxPump, 0); }
}
function gfxLater(fn, ms) { setTimeout(() => { try { fn(); } catch (err) { console.error('Superfici: passo rimandato non riuscito:', err); } }, ms); }

// ---- shader: sceglie una tessera dell'atlante per ogni unita di parete (u intero) e sfuma la fine di ogni unita nella tessera dopo ----
const GFX_GLSL = [
  'uniform float gfxN;', 'uniform vec4 gfxCum;', 'uniform float gfxSeed;',
  'float gfxPick( float c ) {',
  '	float r = fract( sin( c * 12.9898 + gfxSeed * 78.233 ) * 43758.5453 );',
  '	float i = ( r < gfxCum.x ) ? 0.0 : ( ( r < gfxCum.y ) ? 1.0 : ( ( r < gfxCum.z ) ? 2.0 : 3.0 ) );',
  '	return min( i, gfxN - 1.0 );', '}',
  'vec4 gfxTex( sampler2D s, vec2 uv ) {',
  '	vec2 dx = dFdx( uv ), dy = dFdy( uv );',
  '	float c = floor( uv.x ), f = clamp( uv.x - c, 0.003, 0.997 ), v = fract( uv.y );',
  '	vec2 gx = vec2( dx.x / gfxN, dx.y ), gy = vec2( dy.x / gfxN, dy.y );',
  '	vec4 a = textureGrad( s, vec2( ( gfxPick( c ) + f ) / gfxN, v ), gx, gy );',
  '	float k = smoothstep( 0.86, 1.0, f );',
  '	if ( k > 0.0 ) a = mix( a, textureGrad( s, vec2( ( gfxPick( c + 1.0 ) + f ) / gfxN, v ), gx, gy ), k );',
  '	return a;', '}'
].join('\n');
function gfxPatch(mat, A, cum, seed) {
  try {
    const C = THREE.ShaderChunk; if (!C || !C.map_fragment || !C.normal_fragment_maps || !C.roughnessmap_fragment) return false;
    const re = (n) => new RegExp('texture2D\\(\\s*' + n + '\\s*,\\s*vUv\\s*\\)', 'g');
    const m2 = C.map_fragment.replace(re('map'), 'gfxTex( map, vUv )'), n2 = C.normal_fragment_maps.replace(re('normalMap'), 'gfxTex( normalMap, vUv )'), r2 = C.roughnessmap_fragment.replace(re('roughnessMap'), 'gfxTex( roughnessMap, vUv )');
    if (m2 === C.map_fragment || n2 === C.normal_fragment_maps || r2 === C.roughnessmap_fragment) return false;   // le chunk di questa versione non sono quelle previste: niente shader
    const e2 = C.emissivemap_fragment ? C.emissivemap_fragment.replace(re('emissiveMap'), 'gfxTex( emissiveMap, vUv )') : null;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.gfxN = { value: A.N }; sh.uniforms.gfxCum = { value: new THREE.Vector4(cum[0], cum[1], cum[2], 1) }; sh.uniforms.gfxSeed = { value: seed };
      let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GFX_GLSL).replace('#include <map_fragment>', m2).replace('#include <normal_fragment_maps>', n2).replace('#include <roughnessmap_fragment>', r2);
      if (e2) f = f.replace('#include <emissivemap_fragment>', e2);
      sh.fragmentShader = f;
    };
    return true;
  } catch (err) { return false; }
}
function gfxFallback(mat, A) {   // senza shader: le tessere si vedono in sequenza fissa (una per unita di parete, poi si ricomincia); la texture continua comunque da una cella all'altra
  mat.onBeforeCompile = function () { };
  for (const t of [A.tMap, A.tNrm, A.tRgh, A.tEmi]) if (t) t.repeat.set(1 / A.N, 1);
}
function gfxAtlasMat(A, cum, seed, extra) {
  const mat = new THREE.MeshStandardMaterial(Object.assign({ map: A.tMap, normalMap: A.tNrm, normalScale: new THREE.Vector2(1, 1), roughnessMap: A.tRgh, roughness: 1, metalness: 0, vertexColors: true },
    A.tEmi ? { emissive: 0xffffff, emissiveMap: A.tEmi, emissiveIntensity: 0.7 } : {}, extra || {}));
  mat.userData.gfx = { A, on: false };
  if (!GFXS.fail && gfxPatch(mat, A, cum, seed)) mat.userData.gfx.on = true; else gfxFallback(mat, A);
  GFXS.mats.push(mat); return mat;
}
function gfxGuard() {   // chiamata a ogni fotogramma: se lo shader non e partito si torna alla versione semplice
  if (!GFXS.err || GFXS.reverted) return;
  GFXS.reverted = true; GFXS.fail = true; console.warn('Superfici: lo shader delle texture continue non parte su questo dispositivo, uso la versione semplice.');
  for (const m of GFXS.mats) if (m.userData.gfx && m.userData.gfx.on) { gfxFallback(m, m.userData.gfx.A); m.userData.gfx.on = false; m.needsUpdate = true; }
}
function gfxDispose() {   // al cambio piano: libera atlanti, materiali e geometrie del piano appena lasciato
  for (const A of GFXS.atlases) { A.dead = true; for (const t of [A.tMap, A.tNrm, A.tRgh, A.tEmi]) if (t) t.dispose(); A.map = A.nrm = A.rgh = A.emi = null; }
  for (const m of GFXS.mats) m.dispose();
  for (const g of GFXS.geos) g.dispose();
  GFXS.atlases.length = GFXS.mats.length = GFXS.geos.length = 0; GFX_JOBS.length = 0;
}

// ---- geometria unita ----
function gfxBuf(mat) { return { mat, P: [], N: [], U: [], C: [], I: [] }; }
function gfxQuad(B, p, n, uv, col) {
  const o = B.P.length / 3;
  for (let k = 0; k < 4; k++) { B.P.push(p[k][0], p[k][1], p[k][2]); B.N.push(n[0], n[1], n[2]); B.U.push(uv[k][0], uv[k][1]); B.C.push(col[k][0], col[k][1], col[k][2]); }
  const ax = p[1][0] - p[0][0], ay = p[1][1] - p[0][1], az = p[1][2] - p[0][2], bx = p[2][0] - p[0][0], by = p[2][1] - p[0][1], bz = p[2][2] - p[0][2];
  if ((ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2] >= 0) B.I.push(o, o + 1, o + 2, o, o + 2, o + 3); else B.I.push(o, o + 2, o + 1, o, o + 3, o + 2);
}
function gfxMesh(root, B) {
  if (!B.I.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 3)); g.setIndex(B.I);
  const m = new THREE.Mesh(g, B.mat); root.add(m); GFXS.geos.push(g); return m;
}
const GFX_DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]], GFX_NRM = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
// W: { N, seed, wall(x,y), open(x,y), fy(c), cy(c), group(f), mat(run) -> { id, mat }, col(X,Y,Z,f,run) -> [r,g,b] }
function gfxWalls(root, W) {
  const N = W.N, faces = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!W.wall(x, y)) continue;
    for (let d = 0; d < 4; d++) { const nx = x + GFX_DIR[d][0], ny = y + GFX_DIR[d][1]; if (W.open(nx, ny)) faces.push({ x, y, d, nx, ny, c: ny * N + nx, a: d < 2 ? y : x }); }
  }
  const lines = new Map();
  for (const f of faces) { const k = f.d * 65536 + (f.d < 2 ? f.x : f.y); let l = lines.get(k); if (!l) lines.set(k, l = []); l.push(f); }
  const bufs = new Map(), st = { faces: faces.length, runs: 0, quads: 0 };
  for (const arr of lines.values()) {
    arr.sort((p, q) => p.a - q.a);
    let run = null;
    for (const f of arr) {
      const g = W.group(f);
      if (!run || f.a !== run.last + 1 || g !== run.g) {   // un tratto nuovo: qui cambia il materiale e la fase della texture
        run = { g, last: f.a, d: f.d, x0: f.x, y0: f.y, first: f, n: st.runs++ }; run.m = W.mat(run); run.off = gfxH3(f.x, f.y, f.d, W.seed) * 64;
      }
      run.last = f.a;
      let B = bufs.get(run.m.id); if (!B) bufs.set(run.m.id, B = gfxBuf(run.m.mat));
      const fy = W.fy(f.c), cy = W.cy(f.c), nr = Math.max(3, Math.round((cy - fy) * 3)), nc = 2, n = GFX_NRM[f.d];
      const vt = (t, yy) => {
        const X = f.d === 0 ? f.x + 1 : f.d === 1 ? f.x : f.x + t, Z = f.d === 2 ? f.y + 1 : f.d === 3 ? f.y : f.y + t;
        return [X, yy, Z, (f.d < 2 ? f.y : f.x) + t + run.off, yy];   // u: lungo il muro, in unita del mondo (continua da una cella all'altra); v: altezza assoluta
      };
      const cc = new Array((nc + 1) * (nr + 1)), colAt = (i, j, v) => cc[i * (nr + 1) + j] || (cc[i * (nr + 1) + j] = W.col(v[0], v[1], v[2], f, run));   // il colore di un vertice condiviso tra due quadrati si calcola una volta sola (stesso risultato, meta del lavoro)
      for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) {
        const t0 = i / nc, t1 = (i + 1) / nc, y0 = fy + (cy - fy) * j / nr, y1 = fy + (cy - fy) * (j + 1) / nr, q = [vt(t0, y0), vt(t1, y0), vt(t1, y1), vt(t0, y1)];
        gfxQuad(B, q.map(v => [v[0], v[1], v[2]]), n, q.map(v => [v[3], v[4]]), [colAt(i, j, q[0]), colAt(i + 1, j, q[1]), colAt(i + 1, j + 1, q[2]), colAt(i, j + 1, q[3])]); st.quads++;
      }
    }
  }
  for (const B of bufs.values()) gfxMesh(root, B);
  return st;
}
// W: { N, cells[], fy(c), cy(c), fmat(c) -> { id, mat }, cmat(c), fcol(X,Y,Z), ccol(X,Y,Z) }; i gradini (altezze diverse tra celle vicine) hanno la loro alzata
function gfxFloors(root, W) {
  const N = W.N, has = new Uint8Array(N * N), bufs = new Map(), st = { quads: 0, risers: 0 };
  for (const c of W.cells) has[c] = 1;
  const get = (m) => { let B = bufs.get(m.id); if (!B) bufs.set(m.id, B = gfxBuf(m.mat)); return B; };
  for (const c of W.cells) {
    const x = c % N, z = (c / N) | 0, fy = W.fy(c), cy = W.cy(c), fm = W.fmat(c), cm = W.cmat(c), Bf = get(fm), Bc = get(cm);
    const cr = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]];
    gfxQuad(Bf, cr.map(p => [p[0], fy, p[1]]), [0, 1, 0], cr.map(p => [p[0], p[1]]), cr.map(p => W.fcol(p[0], fy, p[1]))); st.quads++;
    gfxQuad(Bc, cr.map(p => [p[0], cy, p[1]]), [0, -1, 0], cr.map(p => [p[0], p[1]]), cr.map(p => W.ccol(p[0], cy, p[1]))); st.quads++;
    for (let d = 0; d < 4; d++) {
      const nx = x + GFX_DIR[d][0], nz = z + GFX_DIR[d][1]; if (nx < 0 || nz < 0 || nx >= N || nz >= N || !has[nz * N + nx]) continue;
      const nc2 = nz * N + nx, e0 = d === 0 ? [x + 1, z] : d === 1 ? [x, z] : d === 2 ? [x, z + 1] : [x, z], ax = d < 2 ? [0, 1] : [1, 0], n = GFX_NRM[d];
      const rise = (B, ya, yb, col) => {   // alzata sul bordo tra le due celle, da ya a yb, rivolta verso la cella vicina
        const p = [[e0[0], ya, e0[1]], [e0[0] + ax[0], ya, e0[1] + ax[1]], [e0[0] + ax[0], yb, e0[1] + ax[1]], [e0[0], yb, e0[1]]];
        gfxQuad(B, p, n, p.map(q => [q[0] * ax[0] + q[2] * ax[1], q[1]]), p.map(q => col(q[0], q[1], q[2]))); st.risers++;
      };
      if (fy - W.fy(nc2) > 0.02) rise(Bf, W.fy(nc2), fy, W.fcol);
      if (W.cy(nc2) - cy > 0.02) rise(Bc, cy, W.cy(nc2), W.ccol);
    }
  }
  for (const B of bufs.values()) gfxMesh(root, B);
  return st;
}

// ---------------- piano 1: superfici continue (muri, pavimento, soffitto) ----------------
// Il materiale si sceglie per STANZA (tema) e per TRATTO di muro, non per cella: dentro una stanza c'e un solo carattere di pietra. Ogni materiale e un atlante:
// la pietra pulita + le sue macchie (muffa, crepe, carne...) sullo stesso disegno dei mattoni, cosi le tessere si sfumano senza spezzare le fughe.
const HW_PB = { clean: { r0: 0.8, rk: 0.5, ns: 1.0 }, ruin: { r0: 0.88, rk: 0.45, ns: 1.35 }, damp: { r0: 0.5, rk: -0.55, ns: 1.1 }, flesh: { r0: 0.36, rk: 0.3, ns: 0.9 }, cracks: { r0: 0.82, rk: 0.4, ns: 1.6 }, shadow: { r0: 0.9, rk: 0.3, ns: 0.7 } };
function hwTile(fam, v, kb) {   // una tessera di pietra (512 punti, una unita di muro): la stessa che prima si incollava a ogni cella
  HW.tiles = HW.tiles || new Map();
  const key = fam + ':' + v + ':' + kb; let t = HW.tiles.get(key); if (t) return t;
  let c = HW.base[kb].c, e = null;
  if (fam !== 'clean') { const f = hwFeat(fam, v, kb); c = f.c; e = f.e; }
  t = { c: hwHiRes(c, 31 * kb + 7 * v + fam.length), e }; HW.tiles.set(key, t); return t;
}
function hwThemeW(key) {   // pesi delle famiglie di pietra: del tema della stanza (72%) e del generico dei corridoi (28%)
  if (key === 'skull') return { ruin: 1 };
  if (key === 'col') return { clean: 0.65, damp: 0.35 };
  const w = {}, add = (tab, k) => { let s = 0; for (const e of tab) s += e[1]; for (const e of tab) w[e[0]] = (w[e[0]] || 0) + k * e[1] / s; };
  if (key === 'G') add(HW_GEN, 1); else { add(HW_THEME[+key.slice(1)].fam, 0.72); add(HW_GEN, 0.28); }
  return w;
}
function hwAtlasFor(key) {
  HW.atl = HW.atl || new Map(); let r = HW.atl.get(key); if (r) return r;
  const w = hwThemeW(key), fs = Object.keys(w).filter(f => f !== 'clean' && w[f] > 0.02).sort((a, b) => w[b] - w[a]);
  const F1 = fs[0] || 'ruin', F2 = fs[1] || null, pc = Math.max(0.3, Math.min(0.78, w.clean || 0)), rest = 1 - pc, w1 = w[F1] || 0.1, w2 = F2 ? w[F2] : 0, r1 = F2 ? w1 / (w1 + w2) : 1, p1 = rest * r1 / 2;
  const cum = [pc, pc + p1, F2 ? pc + 2 * p1 : 1], kb = key === 'G' ? 0 : key === 'skull' ? 1 : key === 'col' ? 2 : (+key.slice(1) * 5 + 1) % 3;
  const tiles = [['clean', 0], [F1, 0], [F1, 1]]; if (F2) tiles.push([F2, 0]);
  const ak = F1 + ':' + (F2 || '-') + ':' + kb; HW.atlK = HW.atlK || new Map(); let A = HW.atlK.get(ak);
  if (!A) {
    const ts = tiles.map(([fam, v]) => hwTile(fam, v, kb));
    A = gfxAtlas(tiles.length, GFXCFG.atl, ts.some(t => t.e)); HW.atlK.set(ak, A);
    ts.forEach((t, i) => gfxPut(A, i, t.c, HW_PB[tiles[i][0]], t.e));
  }
  const mat = gfxAtlasMat(A, cum, 3 + (kb + 1) * 5 + key.length);
  if (A.tEmi) HW.pulse.push(mat);   // le crepe incandescenti battono come un cuore
  r = { id: key, mat, w }; HW.atl.set(key, r); return r;
}
function hwWallCol(X, Y, Z, f, run) {   // colore per vertice: chiaro e scuro a grandi macchie (continuo attorno agli angoli), sporco in basso, fuliggine in alto, muffa e carne secondo il tema
  const w = run.m.w, h = Y - W1.H[f.c], base = gfxSm(0.5, 0, h);
  let b = 0.76 + 0.46 * gfxFbm3(X * 0.21, Y * 0.5, Z * 0.21, 11); b *= 1 - 0.32 * base * base; b *= 1 - 0.2 * gfxSm(0.55, 1, h);
  let r = b, g = b, bl = b;
  const dm = w.damp || 0, fl = w.flesh || 0, dk = (w.shadow || 0) + (w.ruin || 0) * 0.5;
  if (dm > 0.04) { const m = Math.max(0, Math.min(1, (gfxFbm3(X * 0.32, Y * 0.9, Z * 0.32, 23) - 0.42) * 3.2)) * (0.35 + 0.65 * base) * Math.min(1, dm * 2.2); r *= 1 - 0.3 * m; g *= 1 - 0.07 * m; bl *= 1 - 0.34 * m; }
  if (fl > 0.04) { const m = Math.max(0, Math.min(1, (gfxFbm3(X * 0.26, Y * 0.7, Z * 0.26, 29) - 0.45) * 3)) * Math.min(1, fl * 2); r *= 1 + 0.2 * m; g *= 1 - 0.3 * m; bl *= 1 - 0.28 * m; }
  if (dk > 0.05) { const m = gfxFbm3(X * 0.18, Y * 0.4, Z * 0.18, 37) * Math.min(1, dk * 1.4); const k = 1 - 0.3 * m; r *= k; g *= k; bl *= k; }
  return [r, g, bl];
}
function hwSurfaces(root, cells) {
  const L = HW.lvl, inN = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  HW.atl = new Map(); HW.atlK = new Map(); HW.pulse = HW.pulse.filter(m => !(m.userData && m.userData.gfx));
  const W = {
    N, seed: 5,
    wall: (x, y) => { const t = map[y * N + x]; return t > 0 && t !== 5 && !W1.rail[y * N + x]; },   // la porta delle scale (5) resta il blocco di prima
    open: (x, y) => inN(x, y) && (map[y * N + x] === 0 || W1.rail[y * N + x] === 1),
    fy: c => W1.H[c], cy: c => W1.C[c],
    group: f => L.roomAt[f.c],   // cambia stanza: cambia tratto (i tipi di muro 2, 3 e 4 sono solo varianti casuali: non spezzano il tratto, ci pensano il tema e il colore per vertice)
    mat: run => { const rid = L.roomAt[run.first.c]; return hwAtlasFor(rid >= 0 ? 'T' + L.theme[rid] : 'G'); },
    col: hwWallCol
  };
  const sw = gfxWalls(root, W);
  const fcol = (X, Y, Z) => { const b = 0.8 + 0.36 * gfxFbm3(X * 0.18, 0, Z * 0.18, 41) + (gfxH3(X * 2, 5, Z * 2, 43) - 0.5) * 0.08; return [b, b, b * 0.97]; };
  const ccol = (X, Y, Z) => { const b = 0.78 + 0.34 * gfxFbm3(X * 0.16, 0, Z * 0.16, 47) + (gfxH3(X * 2, 6, Z * 2, 49) - 0.5) * 0.08; return [b, b, b * 0.98]; };
  const tileMat = (buf, isCeil) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = TS; cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.length * 4).slice(), TS, TS), 0, 0);
    const hi = hwHiRes(cv, isCeil ? 97 : 83), m = gfxMat(hwTex(hi), hi, isCeil ? { r0: 0.92, rk: 0.3, ns: 0.9 } : { r0: 0.66, rk: 0.6, ns: 1.1 }, { vertexColors: true });
    GFXS.mats.push(m); return { id: isCeil ? 'c' : 'f', mat: m };
  };
  const fm = floorBuf ? tileMat(floorBuf, false) : { id: 'f', mat: new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 1, vertexColors: true }) };
  const cm = ceilBuf ? tileMat(ceilBuf, true) : { id: 'c', mat: new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 1, vertexColors: true }) };
  const sf = gfxFloors(root, { N, cells, fy: c => W1.H[c], cy: c => W1.C[c], fmat: () => fm, cmat: () => cm, fcol, ccol });
  return { walls: sw, floors: sf };
}

function t3Build() {
  const sc = T3.scene, P = PAL[0];
  if (T3.root) sc.remove(T3.root);
  gfxDispose();   // libera le superfici continue del piano lasciato
  const root = T3.root = new THREE.Group(); sc.add(root);
  for (const m of [T3.mobs, T3.prj, T3.eprj, T3.pick, T3.prop, T3.bars, T3.deb]) m.clear();
  T3.shards.length = T3.puffs.length = T3.rubs.length = 0;
  T3.chd = [];
  const fog = new THREE.Color(fogC[0] / 255, fogC[1] / 255, fogC[2] / 255).multiplyScalar(0.4);
  sc.fog = new THREE.FogExp2(fog, T3CFG.fog); T3.gl.setClearColor(fog);
  const tile = (buf, rep) => {
    const c = document.createElement('canvas'); c.width = c.height = TS;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.length * 4).slice(), TS, TS), 0, 0);
    const t = t3Tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); return t;
  };
  // pavimento e soffitto: un blocco per cella, cosi ogni cella ha la sua altezza (gradini, cantina, sala alta)
  const cellsOpen = []; for (let i = 0; i < N * N; i++) if (map[i] === 0 || W1.rail[i]) cellsOpen.push(i);
  const slab = (buf, hOf, off, isCeil) => {
    let mat = null;
    if (buf) {   // texture a 512 con rilievo e lucidita (come il piano 3) invece dei 128 punti a scalini di prima
      try {
        const cv = document.createElement('canvas'); cv.width = cv.height = TS; cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.length * 4).slice(), TS, TS), 0, 0);
        const hi = hwHiRes(cv, isCeil ? 97 : 83); mat = gfxMat(hwTex(hi), hi, isCeil ? { r0: 0.92, rk: 0.3, ns: 0.9 } : { r0: 0.66, rk: 0.6, ns: 1.1 });
      } catch (err) { console.error('Rilievo del pavimento non disponibile:', err); mat = null; }
    }
    if (!mat) mat = new THREE.MeshStandardMaterial({ map: buf ? tile(buf, 1) : null, color: buf ? 0xffffff : 0x333333, roughness: 1 });
    const im = new THREE.InstancedMesh(t3Box(1, 3, 1), mat, cellsOpen.length), m4 = new THREE.Matrix4();
    cellsOpen.forEach((c, k) => { m4.setPosition((c % N) + 0.5, hOf(c) + off, ((c / N) | 0) + 0.5); im.setMatrixAt(k, m4); }); gfxTint(im, cellsOpen, N, isCeil ? 21 : 22); root.add(im);
  };
  // muri: solo quelli che toccano uno spazio libero, un InstancedMesh per tipo di texture
  const open = (x, y) => x >= 0 && y >= 0 && x < N && y < N && (map[y * N + x] === 0 || W1.rail[y * N + x] === 1);
  const by = {};
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = map[y * N + x];
    if (t > 0 && !W1.rail[y * N + x] && (open(x + 1, y) || open(x - 1, y) || open(x, y + 1) || open(x, y - 1))) (by[t] = by[t] || []).push(x, y);
  }
  T3.torchMats = [];
  let hw = null, hwDone = false;
  try { hw = hwPrepare(); hwLevel(); } catch (err) { hw = null; console.error('Pareti horror non disponibili, uso i muri di prima:', err); }
  T3.wbox = T3.wbox || (() => { const g = t3Box(1, 6, 1), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 6); return g; })();   // muro alto 6, texture ripetuta ogni unita
  let surfDone = false;
  if (hw) {   // muri, pavimento e soffitto come superfici continue (texture in coordinate del mondo, materiale per stanza e per tratto di muro)
    try { const sg = new THREE.Group(); hwSurfaces(sg, cellsOpen); root.add(sg); surfDone = hwDone = true; }
    catch (err) { console.error('Superfici continue non disponibili, uso i blocchi di prima:', err); gfxDispose(); }
  }
  if (!surfDone) {   // ripiego: un blocco per cella, come prima
    slab(floorBuf, c => W1.H[c], -1.5, false); slab(ceilBuf, c => W1.C[c], 1.5, true);
    if (hw) { try { hwWalls(root, by); hwDone = true; } catch (err) { console.error('Pareti horror non disponibili, uso i muri di prima:', err); } }
  }
  for (const t in by) {
    if (hwDone && t !== '5') continue;   // le pareti horror hanno gia preso tutti i tipi di muro tranne la porta delle scale
    const tx = wallTex[t]; if (!tx) continue;
    const arr = Array.isArray(tx), mat = new THREE.MeshStandardMaterial({ map: t3Tex(arr ? tx[0] : tx), roughness: 1 });
    if (arr) T3.torchMats.push({ mat, frames: tx.map(t3Tex) });
    else if (t == 5) T3.doorTex = mat.map;
    const im = new THREE.InstancedMesh(T3.wbox, mat, by[t].length / 2), m4 = new THREE.Matrix4();
    for (let i = 0; i < by[t].length; i += 2) { m4.setPosition(by[t][i] + 0.5, 1, by[t][i + 1] + 0.5); im.setMatrixAt(i / 2, m4); }
    root.add(im);
  }
  if (hwDone) { try { hwDecor(root, hw); } catch (err) { console.error('Decorazioni murali non disponibili:', err); } }   // torce a braccio, segni di sangue, catene, ganci...
  try {   // ombre di contatto: angoli, base e cima dei muri, bordi di pavimento e soffitto (nel piano 1 le stanze sono scure: ombre piu forti)
    const inN = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
    gfxAO(root, { N, rows: { f: 2, c: 2, b: 2, t: 1, k: 1 }, fy: c => W1.H[c], cy: c => W1.C[c],
      wall: (x, y) => !inN(x, y) || (map[y * N + x] > 0 && !W1.rail[y * N + x]), open: (x, y) => map[y * N + x] === 0 && !W1.rail[y * N + x] });
  } catch (err) { console.error('Ombre di contatto non disponibili:', err); }
  // scale: otto gradini veri che salgono verso il portale
  if (stairs) {
    const g = new THREE.Group(), y0 = stairs.y - 0.5;
    for (let i = 0; i < STAIR_STEPS; i++) { const h = 0.05 * (STAIR_STEPS - i) + 0.04, s = new THREE.Mesh(t3Box(0.8, h, 0.1), t3Mat(i % 2 ? '#6a6a70' : '#85858c')); s.position.set(stairs.x, h / 2, y0 + 0.8 - i * 0.085); g.add(s); }
    const pt = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.9), new THREE.MeshBasicMaterial({ map: t3Tex(stairPortal), transparent: true, fog: false }));
    pt.position.set(stairs.x, 0.5, y0 + 0.1); g.add(pt); root.add(g);
  }
  world1Build3D(root);   // trappole, botole
}
/* ======================================================================
   ANDATURA E ATTACCHI COMUNI (demone del piano 1, ghoul del piano 2, strega del piano 3)
   t3Gait: la corsa. Ogni mostro cammina e corre con lo stesso schema, che cambia col crescere della velocita: passo piu lungo, ginocchia piu alte,
   fase di volo, busto piu inclinato, bacino che gira e si abbassa da un lato, colonna che ondeggia a onda (ogni tratto in ritardo sul precedente),
   braccia che pompano (o si agitano, nel ghoul), testa che rimbalza. Le oscillazioni dipendono direttamente dalla fase del passo (nessuna molla:
   restano sincronizzate coi piedi). Va anche all'indietro e di lato (retrocede, schiva) senza muovere le gambe come se camminasse avanti.
   t3Atk: gli attacchi. Un fotogramma chiave per ogni tipo di colpo: fendente (lame), mazzata dall'alto (mazze, martelli, asce), affondo (lance, tridenti),
   colpo al suolo del colosso, sputo di plasma, lancio, scarica elettrica, arma da fuoco con rinculo, dardo magico della strega. I colpi a distanza
   partono dal momento del rilascio vero (la carica si vede nell'ultimo mezzo secondo prima dello sparo).
   ====================================================================== */
const T3GC = {   // carattere dell'andatura per tipo di mostro
  demon: { k0: 6.2, sc0: 1, hip: 0.8, hipR: 0.3, kl: 0.95, klR: 0.7, k00: 0.05, arm: 0.85, armR: 0.5, lean: 0.18, leanR: 0.32, flail: 0.2, tw: 0.22, twR: 0.3, wave: 0.05, waveR: 0.14, jawR: 0.35 },
  ghoul: { k0: 5.2, sc0: 0.95, hip: 0.7, hipR: 0.3, kl: 0.95, klR: 0.75, k00: 0.12, arm: 0.85, armR: 0.6, lean: 0.18, leanR: 0.38, flail: 0.42, tw: 0.22, twR: 0.35, wave: 0.07, waveR: 0.18, jawR: 0.5 },
  witch: { k0: 5.6, sc0: 1, ref: 1.5, rLo: 1.25, rSp: 1.75, hip: 0.5, hipR: 0.28, kl: 0.7, klR: 0.6, k00: 0.04, arm: 0.45, armR: 0.3, lean: 0.08, leanR: 0.22, flail: 0.05, tw: 0.1, twR: 0.22, wave: 0.035, waveR: 0.1, jawR: 0 }
};
function t3Gait(u, e, mv, dt, C, t, legLen) {
  const cl = (v, a, b) => v < a ? a : v > b ? b : v, mo = u.mo || {};
  const L = u.L || (u.L = { hip: [0, 0], knee: [0, 0], ank: [0, 0], arm: [0, 0], elb: [0, 0], abd: [0, 0], shy: [0, 0] });
  u.spd += (mv / dt - u.spd) * Math.min(1, dt * 8); const acc = (u.spd - u.spdPrev) / dt; u.spdPrev = u.spd;
  if (u.gf === undefined) { u.gf = 1; u.gs = 0; }
  if (mv > 0.002 && u.gx !== undefined && Math.hypot(e.x - u.gx, e.y - u.gy) < 0.6) {   // verso del movimento rispetto a dove guarda il corpo (avanti, indietro o di lato)
    const th = Math.atan2(e.x - u.gx, e.y - u.gy) - u.yaw, k = Math.min(1, dt * 12);
    u.gf += (Math.cos(th) - u.gf) * k; u.gs += (Math.sin(th) - u.gs) * k;
  }
  u.gx = e.x; u.gy = e.y;
  const sf = cl(u.spd / (C.ref || 1.8), 0, 1), rn = cl((u.spd - (C.rLo || 1.5)) / (C.rSp || 2.0), 0, 1);   // sf: da fermo a passo veloce; rn: da passo veloce a scatto
  const back = u.gf < -0.3, side = back ? 0 : cl((Math.abs(u.gs) - 0.45) / 0.45, 0, 1), am = sf * (back ? 0.8 : 1) * (1 - 0.4 * side);
  const kS = Math.pow(Math.max(0.3, u.sc / (C.sc0 || 1)), 0.6);   // i grossi fanno passi piu lunghi (meno passi per metro)
  u.ph += (back ? -1 : 1) * mv * C.k0 / kS / (1 + 0.5 * rn);   // il passo si allunga con la velocita
  const ph = u.ph, sw = Math.sin(ph), cw = Math.cos(ph), si = Math.floor(ph / Math.PI);
  L.step = si !== u.stepIdx; u.stepIdx = si; L.sf = sf; L.rn = rn; L.acc = acc; L.sw = sw; L.cw = cw; L.am = am;
  // gambe: anca, ginocchio (si piega nella fase di oscillazione in avanti), caviglia (spinta della punta)
  const hA = C.hip + C.hipR * rn, kA = C.kl + C.klR * rn;
  for (let i = 0; i < 2; i++) {
    const o = i ? Math.PI : 0, a = Math.sin(ph + o), cs = Math.cos(ph + o), lift = Math.max(0, -cs), lk = mo.limp && i ? 0.4 : 1;   // zoppia: la gamba sinistra si trascina
    L.hip[i] = (a * hA - 0.14 * rn) * am * lk;
    L.knee[i] = C.k00 + Math.pow(lift, 0.85) * kA * am * lk + (mo.limp && i ? 0.3 * Math.max(0, sw) * sf : 0);
    L.ank[i] = -lift * 0.2 * am + 0.45 * rn * am * Math.max(0, cs) * Math.max(0, a);
  }
  // braccia: contrarie alle gambe; correndo si piegano a gomito e pompano (nel ghoul si aprono e si agitano), le spalle seguono
  const sa = (C.arm + C.armR * rn) * am;
  for (let i = 0; i < 2; i++) {
    const sg = i ? sw : -sw, o = i ? Math.PI : 0, fw = Math.max(0, -sg);
    L.arm[i] = sg * sa - 0.15 - 0.1 * Math.sin(t * 1.4 + i) * (1 - 0.7 * sf) - 0.35 * rn * am;
    L.elb[i] = -(0.35 + 0.1 * am + 0.5 * am * fw + 0.8 * rn * am);
    L.abd[i] = 0.04 + 0.05 * sf + 0.04 * Math.sin(t * 1.7 + i) + C.flail * rn * am * (0.6 + 0.4 * Math.cos(ph + o));
    L.shy[i] = -sg * 0.16 * am * (1 + rn);
  }
  // busto: inclinazione, torsione contro il bacino, bacino che gira e si abbassa dal lato della gamba in volo, colonna a onda
  const kT = C.tw / 0.22, At = (C.tw + C.twR * rn) * am, Ar = (0.04 + 0.08 * rn) * am * kT, Aw = (C.wave + C.waveR * rn) * am;
  L.lean = (C.lean * sf + C.leanR * rn) * (back ? -0.5 : 1) + 0.04 * rn * Math.sin(2 * ph + 0.8);
  L.twist = At * sw; L.pelY = -At * 0.45 * sw; L.pelR = -Ar * cw;
  L.w0 = Aw * 0.6 * Math.cos(ph - 0.45); L.w1 = Aw * 0.85 * Math.cos(ph - 0.9); L.w2 = Aw * 1.1 * Math.cos(ph - 1.35);
  L.rollS = -u.gs * 0.1 * sf * (back ? 0 : 1);   // di lato si inclina nel verso in cui va
  // fase di volo: alla massima apertura delle gambe il bacino non scende (i piedi si staccano da terra)
  const ll = legLen || 0.45;
  L.hy0 = rn * 0.32 * ll * (1 - Math.cos(Math.min(1.25, hA * am + 0.14))) * sw * sw;
  L.hx0 = -0.012 * (sf + rn) * am * cw;
  L.hr = -(L.pelR + L.w0 + L.w1 + L.w2) * 0.8; L.hy = -0.22 * sw * am; L.hp = -0.12 * rn;
  L.jaw = 0.1 + Math.sin(t * 3.1) * 0.04 + sf * 0.12 + C.jawR * rn * (0.5 + 0.5 * Math.sin(2 * ph));
  L.fc = 0.3 + 0.12 * sf - 0.1 * rn;
  L.cloth = 0.1 + 0.18 * sf + Math.sin(ph * 2 - 0.7) * 0.1 * sf + 0.25 * rn;
  return L;
}

// ---- attacchi: fotogrammi chiave [tempo 0..1, valori]. Chiavi: A/E/B = braccio (avanti-indietro), gomito, apertura laterale (0 destro, 1 sinistro: quello con l'arma);
// P/Q/T/R = inclinazione del busto, del petto, torsione, inclinazione laterale; J mascella; H testa; L/K anca e ginocchio (in piu rispetto alla camminata);
// Z affondo in avanti; F dita; S/SZ inclinazione del bastone (strega); X tremito. I valori mancanti prendono quelli a riposo (T3KD).
const T3KS = ['A0', 'A1', 'E0', 'E1', 'B0', 'B1', 'P', 'Q', 'T', 'R', 'J', 'H', 'L0', 'L1', 'K0', 'K1', 'Z', 'F0', 'F1', 'S', 'SZ', 'X'];
const T3KD = { A0: -0.3, A1: -0.3, E0: -0.4, E1: -0.4, B0: 0.05, B1: 0.05, P: 0, Q: 0, T: 0, R: 0, J: 0.1, H: 0, L0: 0, L1: 0, K0: 0, K1: 0, Z: 0, F0: 0.3, F1: 0.3, S: 0.02, SZ: 0.03, X: 0 };
const T3KF = {
  rest: [[0, {}]],
  // mazzata dall'alto (mazze, martelli, asce, flagelli): le braccia salgono sopra la testa, il busto si inarca, poi cade tutto in avanti e le ginocchia cedono
  smash: [
    [0.00, { A0: -0.5, A1: -0.55, E0: -0.8, E1: -0.8, J: 0.2 }],
    [0.34, { A0: -2.5, A1: -2.6, E0: -0.5, E1: -0.4, B0: 0.25, B1: 0.2, P: -0.5, Q: -0.3, T: 0.45, J: 1.0, H: -0.35, L0: 0.2, K0: 0.3, K1: 0.3, F0: 0.1 }],
    [0.46, { A0: -2.55, A1: -2.65, E0: -0.5, E1: -0.4, B0: 0.25, B1: 0.2, P: -0.55, Q: -0.3, T: 0.5, J: 1.0, H: -0.35, L0: 0.2, K0: 0.3, K1: 0.3, F0: 0.1 }],
    [0.54, { A0: -0.6, A1: -0.15, E0: -0.4, E1: -0.3, P: 0.55, Q: 0.45, T: -0.6, J: -0.05, H: 0.5, L0: -0.55, L1: 0.35, K0: 0.65, K1: 0.5, Z: 1 }],
    [0.66, { A0: -0.6, A1: -0.2, E0: -0.4, E1: -0.3, P: 0.6, Q: 0.5, T: -0.55, J: 0.1, H: 0.5, L0: -0.5, L1: 0.3, K0: 0.6, K1: 0.45, Z: 0.8 }],
    [0.88, { A0: -1.0, A1: -1.0, E0: -0.7, E1: -0.7, P: 0.2, Q: 0.1, T: -0.2, J: 0.3, K0: 0.3, K1: 0.3 }],
    [1.00, { A0: -0.5, A1: -0.55, E0: -0.8, E1: -0.8, J: 0.2 }]
  ],
  // fendente (lame): il braccio si apre di lato come per caricare il colpo, poi attraversa il corpo in diagonale mentre il busto ruota
  slash: [
    [0.00, { A0: -0.5, A1: -0.4, E0: -0.9, E1: -0.8, B1: 0.1 }],
    [0.30, { A0: -0.9, A1: 0.6, E0: -1.0, E1: -0.5, B0: 0.5, B1: 1.2, T: 0.75, R: -0.12, P: -0.1, Q: -0.15, J: 0.9, H: -0.2, L0: 0.2, K0: 0.2, K1: 0.25 }],
    [0.46, { A0: -0.7, A1: -1.5, E0: -0.8, E1: -0.15, B0: 0.2, B1: 0.2, T: -0.85, R: 0.12, P: 0.45, Q: 0.3, J: -0.05, H: 0.35, L0: -0.55, L1: 0.3, K0: 0.4, K1: 0.3, Z: 0.8 }],
    [0.62, { A0: -0.6, A1: -0.9, E0: -0.8, E1: -0.4, B1: 0.05, T: -0.55, P: 0.3, Q: 0.2, L0: -0.4, L1: 0.2, K0: 0.3, Z: 0.4 }],
    [1.00, { A0: -0.5, A1: -0.4, E0: -0.9, E1: -0.8, B1: 0.1 }]
  ],
  // affondo (lance, tridenti): il gomito si piega indietro, un passo avanti e il braccio parte dritto
  thrust: [
    [0.00, { A0: -0.5, A1: -0.9, E0: -1.0, E1: -1.2 }],
    [0.32, { A0: -1.0, A1: 0.15, E0: -1.2, E1: -1.95, B1: 0.2, T: 0.5, P: -0.15, Q: -0.1, J: 0.8, H: -0.1, L0: 0.15, L1: -0.1, K0: 0.25, K1: 0.3, Z: -0.5 }],
    [0.46, { A0: -0.6, A1: -1.45, E0: -0.9, E1: -0.05, B1: 0.1, T: -0.5, P: 0.5, Q: 0.25, J: 0.9, H: 0.3, L0: -0.85, L1: 0.5, K0: 0.35, K1: 0.15, Z: 1 }],
    [0.62, { A0: -0.6, A1: -1.45, E0: -0.9, E1: -0.05, B1: 0.1, T: -0.5, P: 0.5, Q: 0.25, J: 0.9, H: 0.3, L0: -0.85, L1: 0.5, K0: 0.35, K1: 0.15, Z: 0.9 }],
    [0.86, { A0: -0.5, A1: -1.0, E0: -1.0, E1: -1.0, T: -0.1, P: 0.15, L0: -0.3, L1: 0.2, K0: 0.2, Z: 0.2 }],
    [1.00, { A0: -0.5, A1: -0.9, E0: -1.0, E1: -1.2 }]
  ],
  // colosso: braccia in alto e poi pugno sul pavimento (la carica dura quanto la carica vera, e = 0..0,5; l'impatto e slamHit)
  slam: [
    [0.00, {}],
    [0.38, { A0: -2.6, A1: -2.65, E0: -0.4, E1: -0.4, B0: 0.3, B1: 0.3, P: -0.55, Q: -0.4, H: -0.4, J: 1.0, K0: 0.35, K1: 0.35, F0: 0.1, X: 0.6 }],
    [0.50, { A0: -2.6, A1: -2.65, E0: -0.4, E1: -0.4, B0: 0.3, B1: 0.3, P: -0.6, Q: -0.45, H: -0.4, J: 1.0, K0: 0.4, K1: 0.4, F0: 0.1, X: 1 }]
  ],
  slamHit: [
    [0.00, { A0: -0.15, A1: -0.1, E0: -0.3, E1: -0.3, P: 1.0, Q: 0.6, H: 0.6, J: 0.3, K0: 0.95, K1: 0.9, L0: 0.45, L1: 0.4, Z: 0.6 }],
    [0.45, { A0: -0.2, A1: -0.15, E0: -0.35, E1: -0.35, P: 0.85, Q: 0.5, H: 0.5, J: 0.25, K0: 0.8, K1: 0.75, L0: 0.4, L1: 0.35, Z: 0.4 }],
    [1.00, {}]
  ],
  // sputo di plasma (mostri): la testa si getta indietro e la mascella si apre piano, poi scatta in avanti con la bocca spalancata
  spit: [
    [0.00, {}],
    [0.40, { A0: -0.4, A1: -0.5, E0: -0.5, E1: -0.5, B0: 0.45, B1: 0.45, P: -0.55, Q: -0.4, T: 0.15, H: -0.65, J: 0.35, K0: 0.2, K1: 0.2, F0: 0.15 }],
    [0.50, { A0: -0.9, A1: -0.9, E0: -0.4, E1: -0.4, B0: 0.3, B1: 0.3, P: 0.55, Q: 0.4, H: 0.6, J: 1.1, K0: 0.3, K1: 0.2, L0: -0.25, Z: 0.5, F0: 0.1 }],
    [0.70, { A0: -0.7, A1: -0.7, E0: -0.5, E1: -0.5, B0: 0.2, B1: 0.2, P: 0.4, Q: 0.3, H: 0.4, J: 0.9, K0: 0.2, Z: 0.3 }],
    [1.00, { J: 0.15 }]
  ],
  // lancio dall'alto con il braccio con l'arma (il sinistro): braccio indietro, torsione, passo, scatto in avanti
  throw: [
    [0.00, {}],
    [0.40, { A0: -1.0, A1: 1.1, E0: -0.6, E1: -0.9, B0: 0.4, B1: 0.7, P: -0.25, Q: -0.2, T: 0.85, R: -0.1, H: -0.15, J: 0.6, L0: -0.35, L1: 0.35, K0: 0.2, K1: 0.45, Z: -0.3 }],
    [0.50, { A0: -0.4, A1: -2.3, E0: -0.5, E1: -0.15, B0: 0.1, B1: 0.15, P: 0.5, Q: 0.35, T: -0.8, R: 0.1, H: 0.3, J: 0.4, L0: -0.6, L1: 0.4, K0: 0.45, K1: 0.3, Z: 0.7 }],
    [0.72, { A0: -0.4, A1: -1.2, E0: -0.5, E1: -0.4, P: 0.3, Q: 0.2, T: -0.5, H: 0.2, L0: -0.4, L1: 0.3, K0: 0.3, K1: 0.2, Z: 0.3 }],
    [1.00, {}]
  ],
  // scarica elettrica: gambe larghe, braccia tese in avanti con le dita aperte, tutto il corpo trema finche dura il raggio
  zap: [
    [0.00, {}],
    [0.40, { A0: -1.2, A1: -1.1, E0: -0.5, E1: -0.5, B0: 0.2, B1: 0.2, P: -0.2, H: -0.2, J: 0.5, T: 0.2, K0: 0.25, K1: 0.25, F0: 0, S: 0.6, X: 0.4 }],
    [0.50, { A0: -1.6, A1: -1.55, E0: -0.08, E1: -0.08, B0: 0.1, B1: 0.1, P: 0.15, Q: 0.15, H: 0.15, J: 0.85, L0: -0.35, L1: 0.3, K0: 0.3, K1: 0.3, F0: 0, Z: 0.2, S: 1.15, X: 1 }],
    [0.88, { A0: -1.6, A1: -1.55, E0: -0.08, E1: -0.08, B0: 0.1, B1: 0.1, P: 0.15, Q: 0.15, H: 0.15, J: 0.85, L0: -0.35, L1: 0.3, K0: 0.3, K1: 0.3, F0: 0, Z: 0.2, S: 1.15, X: 1 }],
    [1.00, { A0: -0.9, A1: -0.9, E0: -0.4, E1: -0.4, J: 0.3 }]
  ],
  // arma da fuoco: si porta su, gambe a compasso, rinculo a ogni colpo (lo da l'animazione con la molla rec)
  gun: [
    [0.00, {}],
    [0.35, { A0: -1.0, A1: -1.35, E0: -0.4, E1: -0.2, B0: 0.1, T: -0.15, H: -0.1, F0: 0.5, J: 0.2 }],
    [0.50, { A0: -1.2, A1: -1.5, E0: -0.15, E1: -0.15, P: 0.1, T: -0.25, H: -0.05, L0: -0.35, L1: 0.3, K0: 0.2, K1: 0.2, J: 0.3, F0: 0.5 }],
    [1.00, { A0: -0.7, A1: -0.9, E0: -0.4, E1: -0.4 }]
  ],
  // strega: dardo (bastone alzato e poi puntato, l'altra mano spinge), raffica a due mani, mazzata col bastone
  bolt: [
    [0.00, { A0: -0.3, A1: -0.45, E0: -0.4, E1: -1.0 }],
    [0.38, { A0: -0.6, A1: -1.7, E0: -1.0, E1: -0.7, B0: 0.55, B1: 0.15, P: -0.2, Q: -0.2, T: 0.3, H: -0.15, S: -0.6, K0: 0.15, K1: 0.15, F0: 0.15, L0: 0.1 }],
    [0.50, { A0: -1.45, A1: -1.6, E0: -0.15, E1: -0.3, B0: 0.1, B1: 0.1, P: 0.3, Q: 0.2, T: -0.4, H: 0.2, S: 1.15, L0: -0.3, L1: 0.25, K0: 0.2, K1: 0.2, F0: 0, Z: 0.4 }],
    [0.75, { A0: -1.0, A1: -1.3, E0: -0.4, E1: -0.5, P: 0.2, T: -0.2, S: 0.8, K0: 0.1, K1: 0.1, F0: 0.2 }],
    [1.00, { A0: -0.3, A1: -0.45, E0: -0.4, E1: -1.0 }]
  ],
  blast: [
    [0.00, { A0: -0.3, A1: -0.45, E0: -0.4, E1: -1.0 }],
    [0.40, { A0: -0.9, A1: -1.4, E0: -0.9, E1: -0.8, B0: 0.4, B1: 0.2, P: -0.2, Q: -0.2, T: 0.15, H: -0.2, S: -0.4, K0: 0.15, K1: 0.15, F0: 0.1, X: 0.5 }],
    [0.50, { A0: -1.55, A1: -1.5, E0: -0.1, E1: -0.2, B0: 0.1, B1: 0.1, P: 0.25, Q: 0.2, H: 0.15, S: 1.2, L0: -0.3, L1: 0.25, K0: 0.2, K1: 0.2, F0: 0, Z: 0.4, X: 0.6 }],
    [0.80, { A0: -1.55, A1: -1.5, E0: -0.1, E1: -0.2, B0: 0.1, B1: 0.1, P: 0.2, Q: 0.15, H: 0.1, S: 1.1, L0: -0.3, L1: 0.25, K0: 0.2, K1: 0.2, F0: 0, Z: 0.2, X: 0.4 }],
    [1.00, { A0: -0.3, A1: -0.45, E0: -0.4, E1: -1.0 }]
  ],
  bash: [
    [0.00, { A0: -0.4, A1: -0.8, E0: -0.8, E1: -1.1 }],
    [0.34, { A0: -1.0, A1: -2.1, E0: -0.9, E1: -0.8, B0: 0.3, B1: 0.15, P: -0.3, Q: -0.2, T: 0.5, H: -0.2, S: -0.9, K0: 0.2, K1: 0.2 }],
    [0.50, { A0: -0.6, A1: -0.6, E0: -0.5, E1: -0.4, P: 0.5, Q: 0.35, T: -0.6, H: 0.3, S: 1.25, L0: -0.45, L1: 0.3, K0: 0.4, K1: 0.3, Z: 0.8 }],
    [0.66, { A0: -0.6, A1: -0.7, E0: -0.5, E1: -0.5, P: 0.4, Q: 0.3, T: -0.5, H: 0.3, S: 1.0, L0: -0.4, L1: 0.25, K0: 0.35, K1: 0.25, Z: 0.6 }],
    [0.88, { A0: -0.4, A1: -1.0, E0: -0.8, E1: -1.0, P: 0.15, S: 0.4, Z: 0.2 }],
    [1.00, { A0: -0.4, A1: -0.8, E0: -0.8, E1: -1.1 }]
  ],
  cower: [[0, { A0: -2.6, A1: -2.5, E0: -0.4, E1: -0.4, B0: 0.3, B1: 0.3, P: 0.5, Q: 0.2, H: 0.4, K0: 0.7, K1: 0.7, L0: 0.5, L1: 0.5, J: 0.3, X: 1 }]]
};
function t3KMirror(kf) {   // scambia destra e sinistra (la strega lancia con la mano libera, quella destra)
  return kf.map(([tm, o]) => { const n = {}; for (const k in o) { const m = k.length === 2 && /^[AEBLKF][01]$/.test(k) ? k[0] + (1 - +k[1]) : k; n[m] = (k === 'T' || k === 'R' || k === 'SZ') ? -o[k] : o[k]; } return [tm, n]; });
}
T3KF.throwR = t3KMirror(T3KF.throw);
const T3DUR = { spit: 0.6, throw: 0.55, throwR: 0.55, zap: 0.9, gun: 0.55, bolt: 0.5, blast: 0.5 };   // durata dopo il rilascio (s)
const T3PER = { smash: 1.25, slash: 0.8, thrust: 1.0, bash: 1.05 };   // durata di un colpo ripetuto (s)
const T3MEL = { club: 'smash', hammer: 'smash', mace: 'smash', flail: 'smash', axe2: 'smash', rifle: 'smash', shotgun: 'smash', cleaver: 'slash', scimitar: 'slash', sword: 'slash', trident: 'thrust', halberd: 'thrust', spear: 'thrust' };
function t3Key(kf, tm, out) {
  let i = 0; while (i < kf.length - 1 && tm >= kf[i + 1][0]) i++;
  const a = kf[i], b = kf[Math.min(i + 1, kf.length - 1)], span = b[0] - a[0], f = span > 1e-6 ? Math.max(0, Math.min(1, (tm - a[0]) / span)) : 1, s = f * f * (3 - 2 * f);
  for (const k of T3KS) { const va = a[1][k] !== undefined ? a[1][k] : T3KD[k], vb = b[1][k] !== undefined ? b[1][k] : T3KD[k]; out[k] = va + (vb - va) * s; }
}
// Quale colpo sta dando il mostro e a che punto e. Ritorna A (riusato): on, kind, t, shot (colpo partito in questo fotogramma) e tutte le chiavi di T3KS.
function t3Atk(u, e, dt, dist) {
  const A = u.A || (u.A = { on: false, kind: null, t: 0, shot: false }), cl = (v, a, b) => v < a ? a : v > b ? b : v;
  if (u.wk === undefined) { const vr = VARS[e.type] && VARS[e.type][e.v | 0]; u.wk = (vr && vr[0]) || ''; }
  const ab = e.abil, wit = e.type === 'witch', sl = e.sl > 0;
  if (u.pSl && !sl) u.slamT = 0.7;   // il colpo al suolo e appena partito: impatto e recupero
  u.pSl = sl; if (u.slamT > 0) u.slamT -= dt;
  const rk = ab === 'plasma' ? (wit ? 'blast' : 'spit') : ab === 'throw' ? (wit ? 'throwR' : 'throw') : ab === 'elec' ? 'zap' : ab === 'gun' ? 'gun' : wit ? 'bolt' : null;
  let kind = null, mode = 0, tm = 0;   // mode: 1 ciclo continuo, 2 tempo dal rilascio, 3 fotogramma deciso da fuori
  if (e.state === 'cower') { kind = 'cower'; mode = 3; }
  else if (e.type === 'demon' && e.tc === 'slam' && sl) { kind = 'slam'; mode = 3; tm = 0.5 * (1 - cl(e.sl / 0.75, 0, 1)); }
  else if (u.slamT > 0) { kind = 'slamHit'; mode = 3; tm = 1 - u.slamT / 0.7; }
  else if (e.type === 'demon' && e.tc === 'skirm' && e.ts === 'hit') { kind = 'slash'; mode = 3; tm = 0.92 * (1 - cl(e.tt / 0.4, 0, 1)); }   // fendente rapido del demone lama
  else if (ab && e.burst > 0) { kind = 'gun'; mode = 3; tm = 0.5; }
  else if (ab && e.zap > 0) { kind = 'zap'; mode = 2; }
  else if (rk && e.cast > 0) { kind = rk; mode = 2; }
  else if (e.state === 'attack') { kind = wit ? 'bash' : (T3MEL[u.wk] || 'smash'); mode = 1; }
  else if (rk && e.shotT > 0 && e.shotT < 0.45 && dist > 1.6 && dist < (ab ? ABIL[ab][1] : 12)) { kind = rk; mode = 3; tm = 0.5 * (1 - e.shotT / 0.45); }   // sta per sparare: la carica si vede prima
  A.shot = false;
  const bst = ab && e.burst > 0 ? e.burst : 0; u.bT = bst > 0 ? 0.7 : Math.max(0, (u.bT || 0) - dt);   // raffica del fucile: un colpo a ogni cartuccia
  const key = kind + ':' + mode;
  if (key !== u.aKey) { u.aKey = key; u.aT = 0; if (kind === 'gun' && mode === 2 && !(u.bT > 0)) A.shot = true; } else u.aT += dt;   // (il fucile a canne mozze spara all'inizio del tempo di rilascio)
  if (bst < (u.pB || 0)) A.shot = true; u.pB = bst;
  if (kind) {
    if (mode === 1) { const per = T3PER[kind] / (cl(0.8 + 0.2 * (e.sp || 1), 0.85, 1.35) * (e.rage ? 1.25 : 1)); tm = (u.aT % per) / per; }
    else if (mode === 2) tm = 0.5 + 0.5 * Math.min(1, u.aT / (T3DUR[kind] || 0.5));
    t3Key(T3KF[kind], tm, A);
  } else t3Key(T3KF.rest, 0, A);
  A.on = !!kind; A.kind = kind; A.t = tm;
  return A;
}

/* ======================================================================
   RAGDOLL (demone del piano 1, ghoul del piano 2, strega del piano 3)
   Quando un mostro muore smette di essere animato: lo scheletro passa a una simulazione fisica.
   - 20 punti (bacino, colonna, collo, testa, spalle, gomiti, polsi, anche, ginocchia, caviglie, punte dei piedi), uniti da vincoli di distanza
     (le ossa non si allungano). La simulazione e di tipo Verlet: gravita, attrito, rimbalzo piccolo, collisione con il pavimento (anche sui gradini),
     con i muri e con gli oggetti solidi, e con il soffitto.
   - Limiti articolari: ginocchia e gomiti piegano solo nel verso giusto (mai all'indietro), angoli minimi di collo, testa, spalle, anche, ginocchia e caviglie,
     torsione e piegamento della schiena limitati, gambe e braccia che non si attraversano ne attraversano il busto.
   - Dai punti si ricavano le rotazioni di ogni osso (orientamento del bacino e del petto dai quattro punti, poi ogni arto punta verso il suo punto e conserva
     la torsione del genitore): il modello 3D segue la fisica, con le sue proporzioni (braccia lunghe, gambe corte...).
   - L'urto iniziale dipende da dove viene il colpo (dal giocatore verso il mostro, piu forte da vicino) e dalla corsa del mostro; testa e busto prendono piu spinta
     di gambe e piedi, cosi il corpo ruota nel cadere. Dopo qualche secondo il corpo si ferma e la simulazione si spegne (nessun costo).
   ====================================================================== */
const RD = { act: [], max: 12, g: 6.5, step: 1 / 60 };
const RD_NAMES = ['Hips', 'Spine1', 'Spine2', 'Neck', 'Head', null, 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'];
const RD_MASS = [3, 2.2, 2.5, 1, 2.2, 0.5, 1.2, 1.2, 0.8, 0.8, 0.6, 0.6, 2, 2, 1.4, 1.4, 0.9, 0.9, 0.4, 0.4];
const RD_KICK = [1, 1, 1.05, 1.1, 1.2, 1.2, 1, 1, 0.9, 0.9, 0.85, 0.85, 0.85, 0.85, 0.7, 0.7, 0.6, 0.6, 0.6, 0.6];   // quanta della spinta iniziale prende ogni punto (colpo di arma)
const RD_KICKB = [1, 1, 1, 1.05, 1.1, 1.1, 1, 1, 1, 1, 1, 1, 0.95, 0.95, 0.9, 0.9, 0.85, 0.85, 0.85, 0.85];   // scoppio: l'onda d'urto investe tutto il corpo, quasi uguale per tutti i punti
const RD_SEG = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [6, 8], [8, 10], [7, 9], [9, 11], [12, 14], [14, 16], [16, 18], [13, 15], [15, 17], [17, 19]];   // segmenti del corpo (busto, collo, testa, braccia, gambe): servono alle collisioni tra le parti
const RDT = { v: null };
function rdTmp() { return RDT.v || (RDT.v = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), m: new THREE.Matrix4(), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }); }
function rdBasis(xv, yv, out) {   // quadro (x laterale, y su, z avanti) da un asse laterale e un asse verso l'alto approssimativo
  const T = rdTmp(), x = T.a.copy(xv).normalize(), z = T.b.crossVectors(x, yv);
  if (z.lengthSq() < 1e-12) return out.set(0, 0, 0, 1);
  z.normalize(); const y = T.c.crossVectors(z, x); T.m.makeBasis(x, y, z); return out.setFromRotationMatrix(T.m).normalize();
}
// descrizione dello scheletro (una volta per modello): posizioni a riposo, quadri a riposo, ossa da muovere con il loro genitore e la direzione da puntare
function rdRig(G) {
  if (G.rdr) return G.rdr;
  const B = G.meta.bones, I = G.I, V = THREE.Vector3, rest = RD_NAMES.map(n => n ? new V().fromArray(B[I[n]].wp) : null);
  rest[5] = I.HeadTop_End !== undefined ? new V().fromArray(B[I.HeadTop_End].wp) : rest[4].clone().add(rest[4].clone().sub(rest[3]).multiplyScalar(1.5));   // cima della testa (se il modello non ha l'osso, si estrapola)
  const qPel = rdBasis(rest[12].clone().sub(rest[13]), rest[1].clone().sub(rest[0]), new THREE.Quaternion()), qCh = rdBasis(rest[6].clone().sub(rest[7]), rest[3].clone().sub(rest[2]), new THREE.Quaternion());
  const dir = (a, b) => rest[b].clone().sub(rest[a]).normalize();
  const L = [['Hips', '', 'pel'], ['Spine', 'Hips', 'sp', 1 / 3], ['Spine1', 'Spine', 'sp', 2 / 3], ['Spine2', 'Spine1', 'ch'], ['Neck', 'Spine2', 'sw', 3, 4], ['Head', 'Neck', 'sw', 4, 5],
    ['LeftShoulder', 'Spine2', 'in'], ['RightShoulder', 'Spine2', 'in'], ['LeftArm', 'LeftShoulder', 'sw', 6, 8], ['RightArm', 'RightShoulder', 'sw', 7, 9], ['LeftForeArm', 'LeftArm', 'sw', 8, 10], ['RightForeArm', 'RightArm', 'sw', 9, 11],
    ['LeftHand', 'LeftForeArm', 'in'], ['RightHand', 'RightForeArm', 'in'], ['LeftUpLeg', 'Hips', 'sw', 12, 14], ['RightUpLeg', 'Hips', 'sw', 13, 15], ['LeftLeg', 'LeftUpLeg', 'sw', 14, 16], ['RightLeg', 'RightUpLeg', 'sw', 15, 17],
    ['LeftFoot', 'LeftLeg', 'sw', 16, 18], ['RightFoot', 'RightLeg', 'sw', 17, 19], ['LeftToeBase', 'LeftFoot', 'in'], ['RightToeBase', 'RightFoot', 'in']];
  const bones = L.map(([n, p, k, a, b], i) => ({ n, idx: I[n], pi: p ? L.findIndex(q => q[0] === p) : -1, k, f: k === 'sp' ? a : 0, a: k === 'sw' ? a : -1, b: k === 'sw' ? b : -1, rd: k === 'sw' ? dir(a, b) : null, W: G.W[I[n]].clone() }));
  return (G.rdr = { rest, qPel, qCh, bones, hips: I.Hips, jaw: I.Jaw !== undefined ? I.Jaw : -1 });
}
// avvia il ragdoll dalla posa che il mostro ha in questo momento. G: dati del modello (T3.glb, T3.gl2, T3.gl3); rad: grossezza relativa del corpo (strega piu esile)
function rdStart(G, m, u, e, rad) {
  const rig = rdRig(G), sk = u.sk, rg = sk[G.I.Hips].parent, V = THREE.Vector3, N = 20, s = u.sc || 1, k = rad || 1;
  RD.act = RD.act.filter(r => !r.sleep && tNow - r.last < 2); while (RD.act.length >= RD.max) { const o = RD.act.shift(); o.sleep = true; }   // pochi ragdoll attivi insieme: i piu vecchi si fermano
  m.rotation.y = u.yaw; m.rotation.x = 0; m.rotation.z = 0; m.updateMatrixWorld(true);
  const x = new Float32Array(N * 3), p = new Float32Array(N * 3), w = new V();
  RD_NAMES.forEach((nm, i) => { if (nm) { sk[G.I[nm]].getWorldPosition(w); x[i * 3] = w.x; x[i * 3 + 1] = w.y; x[i * 3 + 2] = w.z; } });
  const top = new V(x[12], x[13], x[14]).sub(new V(x[9], x[10], x[11])).multiplyScalar(1.5).add(new V(x[12], x[13], x[14]));   // cima della testa: 1,5 volte il collo oltre l'origine della testa
  if (G.I.HeadTop_End !== undefined) sk[G.I.HeadTop_End].getWorldPosition(top);
  x[15] = top.x; x[16] = top.y; x[17] = top.z;
  const d = (a, b) => Math.hypot(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2]);
  const C = [], fix = (a, b) => { const l = d(a, b); C.push({ a, b, lo: l, hi: l, k: 1 }); };
  const ang = (A, Bj, Cc, d0, d1) => { const a = d(A, Bj), b = d(Bj, Cc), f = (g) => Math.sqrt(Math.max(0, a * a + b * b - 2 * a * b * Math.cos(g * Math.PI / 180))); C.push({ a: A, b: Cc, lo: d0 > 0 ? f(d0) : 0, hi: d1 < 180 ? f(d1) : 1e9, k: 0.8 }); };   // angolo minimo/massimo in B come distanza tra A e C
  const rng = (a, b, lo, hi) => { const l = d(a, b); C.push({ a, b, lo: l * lo, hi: l * hi, k: 0.7 }); };
  const sep = (a, b, mn) => C.push({ a, b, lo: mn * s * k, hi: 1e9, k: 0.9 });   // distanza minima (niente compenetrazioni)
  for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [2, 7], [6, 8], [7, 9], [8, 10], [9, 11], [0, 12], [0, 13], [12, 14], [13, 15], [14, 16], [15, 17], [16, 18], [17, 19], [12, 13], [6, 7], [3, 6], [3, 7], [1, 12], [1, 13]]) fix(a, b);
  ang(0, 1, 2, 160, 180); ang(1, 2, 3, 160, 180); rng(12, 7, 0.9, 1.1); rng(13, 6, 0.9, 1.1);   // schiena: piega pochissimo (20 gradi per tratto), si torce poco
  ang(2, 3, 4, 122, 180); ang(3, 4, 5, 118, 180);   // collo e testa
  ang(2, 6, 8, 52, 180); ang(2, 7, 9, 52, 180); ang(6, 8, 10, 38, 180); ang(7, 9, 11, 38, 180);   // spalle e gomiti (il braccio non si piega fino a toccarsi)
  ang(1, 12, 14, 78, 180); ang(1, 13, 15, 78, 180); ang(12, 14, 16, 38, 180); ang(13, 15, 17, 38, 180); ang(14, 16, 18, 82, 172); ang(15, 17, 19, 82, 172);   // anche, ginocchia, caviglie
  C.push({ a: 14, b: 15, lo: 0, hi: d(12, 13) + 1.5 * d(12, 14), k: 0.7 });   // le gambe non si aprono troppo (che non si attraversino lo fa la collisione tra le parti)
  // vicinanza lungo lo scheletro (in passi): un punto non urta i segmenti a cui e collegato da vicino
  const hop = []; for (let i = 0; i < N; i++) { hop.push(new Array(N).fill(99)); hop[i][i] = 0; }
  for (const c of C) if (c.lo === c.hi) { hop[c.a][c.b] = hop[c.b][c.a] = 1; }
  for (let kk = 0; kk < N; kk++) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (hop[i][kk] + hop[kk][j] < hop[i][j]) hop[i][j] = hop[i][kk] + hop[kk][j];
  const skip = new Uint8Array(RD_SEG.length * N); RD_SEG.forEach(([a, b], si) => { for (let i = 0; i < N; i++) if (hop[i][a] <= 1 || hop[i][b] <= 1) skip[si * N + i] = 1; });
  const R = { G, rig, u, x, p, C, N, s, k, skip, step: RD.step, qy: new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), u.yaw), rg, sk, acc: 0, calm: 0, sleep: false, last: tNow, age: 0, slideK: 0.35, radK: 0.55, hit: new Uint8Array(N), fa: [new V(0, 0, 1), new V(0, 0, 1)], fl: [new V(0, 0, 1), new V(0, 0, 1)],
    inv: RD_MASS.map(v => 1 / v), rad: null, dq: rig.bones.map(() => new THREE.Quaternion()), qw: rig.bones.map(() => new THREE.Quaternion()), restPel: null, restCh: null };
  {   // raggi dei punti ricavati dalle misure di QUESTO scheletro (larghezza delle spalle, lunghezza delle ossa): ogni mostro ha le sue proporzioni
    const sh = d(6, 7), lA = (d(6, 8) + d(7, 9)) / 2, lF = (d(8, 10) + d(9, 11)) / 2, lT = (d(12, 14) + d(13, 15)) / 2, lS = (d(14, 16) + d(15, 17)) / 2, lP = (d(16, 18) + d(17, 19)) / 2, lH = d(3, 4) + d(4, 5), mx = (a2, b2) => Math.max(a2, b2);
    const r = [0.34 * sh, 0.32 * sh, 0.32 * sh, 0.12 * sh, mx(0.38 * lH, 0.05), 0.3 * mx(0.38 * lH, 0.05), 0.2 * sh, 0.2 * sh, 0.26 * lA, 0.26 * lA, 0.2 * lF, 0.2 * lF, 0.3 * lT, 0.3 * lT, 0.22 * lT, 0.22 * lT, 0.2 * lS, 0.2 * lS, mx(0.3 * lP, 0.03), mx(0.3 * lP, 0.03)];
    R.rad = r.map(v => mx(v, 0.03));
  }
  R.restPel = R.qy.clone().multiply(rig.qPel).invert(); R.restCh = R.qy.clone().multiply(rig.qCh).invert(); R.rw = rig.bones.map(b => R.qy.clone().multiply(b.W));
  rdFrames(R); rdSolve(R, 12); p.set(x);   // le parti che nella posa di morte si toccano gia si staccano subito, senza dare velocita al corpo
  // spinta iniziale: dal giocatore verso il mostro (piu forte da vicino) piu la corsa del mostro; piu su testa e busto che sui piedi
  const bl = e.blast, sd = (e.x * 12.9 + e.y * 78.2) % 1, dtv = R.step;   // e.blast: l'esplosione (granata, razzo, barile, demone gonfio) che l'ha ucciso: dove e quanto vicino
  let dx = e.x - (bl ? bl.x : player.x), dz = e.y - (bl ? bl.y : player.y), dl = Math.hypot(dx, dz), vx, vz, vy, kick = RD_KICK, spin = 0.9;
  if (dl < 0.08) { dx = Math.cos(sd * 6.283); dz = Math.sin(sd * 6.283); dl = 1; }   // proprio sul centro: direzione a caso
  if (bl) {   // l'onda d'urto lo sbalza via dal centro dello scoppio (piu vicino = piu forte), in volo e poi a terra
    const vh = 3.0 + 4.2 * bl.p; vx = dx / dl * vh; vz = dz / dl * vh; vy = 1.8 + 1.6 * bl.p; kick = RD_KICKB; spin = 1.6; R.slideK = 1;
  } else {   // colpo di arma: dal giocatore verso il mostro (piu forte da vicino) piu la corsa del mostro
    const kb = Math.max(0.7, Math.min(3.4, 3.6 / (0.7 + dl * 0.6))), run = Math.min(3.5, u.spd || 0) * 0.6;
    vx = dx / dl * kb + Math.sin(u.yaw) * run; vz = dz / dl * kb + Math.cos(u.yaw) * run; vy = 1.1 + kb * 0.35;
  }
  for (let i = 0; i < N; i++) {
    const g2 = kick[i], side = (i % 2 ? 1 : -1) * (sd - 0.5) * spin;
    p[i * 3] = x[i * 3] - (vx + side * dz / dl) * g2 * dtv; p[i * 3 + 1] = x[i * 3 + 1] - vy * g2 * dtv * (i > 11 ? 0.8 : 1); p[i * 3 + 2] = x[i * 3 + 2] - (vz - side * dx / dl) * g2 * dtv;
  }
  for (const o of u.all) o.frustumCulled = false;   // il corpo puo finire lontano dall'origine del modello
  rdFrames(R);
  const warm = Math.min(3, e.deathTimer || 0) / R.step | 0;   // morto prima che ci si avvicinasse: si simula subito il tempo trascorso
  for (let i = 0; i < warm && !R.sleep; i++) rdStep(R, 4);
  rdPose(R); RD.act.push(R); return R;
}
// quadri del bacino e del petto, rotazioni di ogni osso e direzioni di piegamento di ginocchia e gomiti (usate dai vincoli al passo dopo)
function rdFrames(R) {
  const T = rdTmp(), x = R.x, rig = R.rig, P = (i, o) => o.set(x[i * 3], x[i * 3 + 1], x[i * 3 + 2]);
  const dPel = R.dq[0], dCh = R.dq[3], a = T.a, b = T.b;
  rdBasis(P(12, a).sub(P(13, b)), P(1, T.c).sub(P(0, b)), dPel).multiply(R.restPel);
  rdBasis(P(6, a).sub(P(7, b)), P(3, T.c).sub(P(2, b)), dCh).multiply(R.restCh);
  const out = rig.bones;
  for (let i = 0; i < out.length; i++) {
    const bo = out[i], d = R.dq[i];
    if (bo.k === 'pel') d.copy(dPel); else if (bo.k === 'ch') d.copy(dCh); else if (bo.k === 'sp') d.copy(dPel).slerp(dCh, bo.f);
    else if (bo.k === 'in') d.copy(R.dq[bo.pi]);
    else {   // 'sw': eredita la rotazione del genitore (e la sua torsione), poi gira il minimo per puntare verso il punto
      const pd = R.dq[bo.pi], pr = T.d.copy(bo.rd).applyQuaternion(R.qy).applyQuaternion(pd);
      P(bo.b, a).sub(P(bo.a, b)); if (a.lengthSq() < 1e-14) { d.copy(pd); continue; }
      d.setFromUnitVectors(pr, a.normalize()).multiply(pd);
    }
    d.normalize();
  }
  // verso in cui piegano gli arti: la direzione "avanti" del braccio/della gamba (ginocchio: davanti alla linea anca-caviglia; gomito: dietro la linea spalla-polso)
  R.fa[0].copy(T.z).applyQuaternion(R.qy).applyQuaternion(R.dq[8]); R.fa[1].copy(T.z).applyQuaternion(R.qy).applyQuaternion(R.dq[9]);
  R.fl[0].copy(T.z).applyQuaternion(R.qy).applyQuaternion(R.dq[14]); R.fl[1].copy(T.z).applyQuaternion(R.qy).applyQuaternion(R.dq[15]);
}
function rdPose(R) {   // scrive le rotazioni (e la posizione del bacino) sullo scheletro
  const rig = R.rig, sk = R.sk, T = rdTmp(), out = rig.bones;
  for (let i = 0; i < out.length; i++) {
    const bo = out[i], qw = R.qw[i]; qw.copy(R.dq[i]).multiply(R.rw[i]).normalize();   // rotazione assoluta dell'osso
    const par = bo.pi >= 0 ? R.qw[bo.pi] : R.qy; sk[bo.idx].quaternion.copy(T.q.copy(par).invert().multiply(qw)).normalize();   // relativa al genitore
  }
  sk[rig.hips].position.copy(R.rg.worldToLocal(T.a.set(R.x[0], R.x[1], R.x[2])));   // (la matrice del gruppo non cambia: il corpo morto non si sposta)
}
function rdSolve(R, it) {
  const x = R.x, inv = R.inv, C = R.C, rad = R.rad, s = R.s;
  for (let n = 0; n < it; n++) {
    for (let j = 0; j < C.length; j++) {
      const c = C[j], a = c.a * 3, b = c.b * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.hypot(dx, dy, dz) || 1e-9;
      const t = d < c.lo ? c.lo : d > c.hi ? c.hi : d; if (t === d) continue;
      const wa = inv[c.a], wb = inv[c.b], k = c.k * (d - t) / (d * (wa + wb));
      x[a] += dx * k * wa; x[a + 1] += dy * k * wa; x[a + 2] += dz * k * wa; x[b] -= dx * k * wb; x[b + 1] -= dy * k * wb; x[b + 2] -= dz * k * wb;
    }
    // cerniere a senso unico: il ginocchio resta davanti alla linea anca-caviglia, il gomito dietro la linea spalla-polso
    for (const [A, K, Cc, f, sg] of [[12, 14, 16, R.fl[0], 1], [13, 15, 17, R.fl[1], 1], [6, 8, 10, R.fa[0], -1], [7, 9, 11, R.fa[1], -1]]) {
      const a = A * 3, kk = K * 3, c = Cc * 3, lx = x[c] - x[a], ly = x[c + 1] - x[a + 1], lz = x[c + 2] - x[a + 2], l2 = lx * lx + ly * ly + lz * lz || 1e-9;
      let t = ((x[kk] - x[a]) * lx + (x[kk + 1] - x[a + 1]) * ly + (x[kk + 2] - x[a + 2]) * lz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ox = x[kk] - (x[a] + lx * t), oy = x[kk + 1] - (x[a + 1] + ly * t), oz = x[kk + 2] - (x[a + 2] + lz * t), sv = (ox * f.x + oy * f.y + oz * f.z) * sg;
      if (sv < 0) { const q = 0.85 * sv * sg; x[kk] -= f.x * q; x[kk + 1] -= f.y * q; x[kk + 2] -= f.z * q; }
    }
    // le parti del corpo non si attraversano: ogni punto contro i segmenti che non gli sono vicini (braccia dentro il busto, gambe una dentro l'altra...)
    for (let si = 0; si < RD_SEG.length; si++) {
      const sa = RD_SEG[si][0] * 3, sb = RD_SEG[si][1] * 3, ex = x[sb] - x[sa], ey = x[sb + 1] - x[sa + 1], ez = x[sb + 2] - x[sa + 2], e2 = ex * ex + ey * ey + ez * ez || 1e-9, rs = (rad[RD_SEG[si][0]] + rad[RD_SEG[si][1]]) * 0.45 * R.radK;
      for (let i = 0; i < R.N; i++) {
        if (R.skip[si * R.N + i]) continue;
        const o = i * 3; let t = ((x[o] - x[sa]) * ex + (x[o + 1] - x[sa + 1]) * ey + (x[o + 2] - x[sa + 2]) * ez) / e2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = x[sa] + ex * t, cy = x[sa + 1] + ey * t, cz = x[sa + 2] + ez * t, dx = x[o] - cx, dy = x[o + 1] - cy, dz = x[o + 2] - cz, md = rad[i] * 0.9 * R.radK + rs, dd = dx * dx + dy * dy + dz * dz;
        if (dd >= md * md) continue;
        const d = Math.sqrt(dd) || 1e-6, pen = (md - d) * 0.6, nx = dx / d, ny = dy / d, nz = dz / d, wa = 1 - t, wb = t, ia = R.inv[RD_SEG[si][0]], ib = R.inv[RD_SEG[si][1]], ip = R.inv[i], lam = pen / (ip + wa * wa * ia + wb * wb * ib);   // spinta ripartita per massa: il polso leggero si sposta, il busto pesante quasi no
        x[o] += nx * lam * ip; x[o + 1] += ny * lam * ip; x[o + 2] += nz * lam * ip; x[sa] -= nx * lam * wa * ia; x[sa + 1] -= ny * lam * wa * ia; x[sa + 2] -= nz * lam * wa * ia; x[sb] -= nx * lam * wb * ib; x[sb + 1] -= ny * lam * wb * ib; x[sb + 2] -= nz * lam * wb * ib;
        const kj = R.age < 0.9 ? 0.03 : 0.6, den = ip + wa * wa * ia + wb * wb * ib, P = R.p;   // al contatto si toglie una parte della velocita RELATIVA tra punto e segmento (non quella comune: il corpo cade e vola normalmente, ma non vibra)
        const jx = ((x[o] - P[o]) - (wa * (x[sa] - P[sa]) + wb * (x[sb] - P[sb]))) * kj / den, jy = ((x[o + 1] - P[o + 1]) - (wa * (x[sa + 1] - P[sa + 1]) + wb * (x[sb + 1] - P[sb + 1]))) * kj / den, jz = ((x[o + 2] - P[o + 2]) - (wa * (x[sa + 2] - P[sa + 2]) + wb * (x[sb + 2] - P[sb + 2]))) * kj / den;
        P[o] += jx * ip; P[o + 1] += jy * ip; P[o + 2] += jz * ip; P[sa] -= jx * wa * ia; P[sa + 1] -= jy * wa * ia; P[sa + 2] -= jz * wa * ia; P[sb] -= jx * wb * ib; P[sb + 1] -= jy * wb * ib; P[sb + 2] -= jz * wb * ib;
      }
    }
    // pavimento (anche sui gradini), soffitto, muri e oggetti solidi
    for (let i = 0; i < R.N; i++) {
      const o = i * 3, r = rad[i], px = x[o], pz = x[o + 2], cx = Math.floor(px), cz = Math.floor(pz), fl = world1H(px, pz) + r, ce = ((typeof W1 !== 'undefined' && W1.C && W1.C[cz * N + cx] > 0.5) ? W1.C[cz * N + cx] : 1.05) - r * 0.5;
      if (x[o + 1] < fl) { x[o + 1] = fl; R.hit[i] = 1; } else if (x[o + 1] > ce && ce > fl) x[o + 1] = ce;
      const rr = r * 0.8;
      if (isWall(x[o] + rr, x[o + 2])) x[o] = Math.floor(x[o] + rr) - rr - 0.001; else if (isWall(x[o] - rr, x[o + 2])) x[o] = Math.floor(x[o] - rr) + 1 + rr + 0.001;
      if (isWall(x[o], x[o + 2] + rr)) x[o + 2] = Math.floor(x[o + 2] + rr) - rr - 0.001; else if (isWall(x[o], x[o + 2] - rr)) x[o + 2] = Math.floor(x[o + 2] - rr) + 1 + rr + 0.001;
    }
  }
}
function rdStep(R, it) {
  const x = R.x, p = R.p, N = R.N, g = RD.g * R.step * R.step; if (!R.hit) R.hit = new Uint8Array(N);
  let mv = 0;
  for (let i = 0; i < N; i++) {   // integrazione di Verlet con un po' di smorzamento
    const o = i * 3, damp = R.hit[i] ? 0.72 + 0.2 * R.slideK * Math.max(0, 1 - R.age / 1.5) : 0.994;   // a terra: attrito forte, ma dopo uno scoppio il corpo scivola ancora per un po'   // a terra: attrito forte
    const vx = (x[o] - p[o]) * damp, vy = (x[o + 1] - p[o + 1]) * (R.hit[i] ? 0.8 : 0.998), vz = (x[o + 2] - p[o + 2]) * damp;
    p[o] = x[o]; p[o + 1] = x[o + 1]; p[o + 2] = x[o + 2]; x[o] += vx; x[o + 1] += vy - g; x[o + 2] += vz;
  }
  R.hit.fill(0); rdSolve(R, it);
  for (let i = 0; i < N; i++) {   // rimbalzo piccolo a terra: la velocita verticale si inverte e si dimezza due volte
    const o = i * 3; if (R.hit[i]) { const vy = x[o + 1] - p[o + 1]; p[o + 1] = vy < -0.012 ? x[o + 1] + vy * 0.22 : x[o + 1]; }
    mv += Math.abs(x[o] - p[o]) + Math.abs(x[o + 1] - p[o + 1]) + Math.abs(x[o + 2] - p[o + 2]);
  }
  R.age += R.step; R.radK = Math.min(1, 0.55 + 0.45 * R.age / 0.4); R.calm = mv / N < 0.0013 ? R.calm + 1 : 0;
  if (R.calm > 36 || R.age > 5.5) { R.sleep = true; for (let i = 0; i < x.length; i++) p[i] = x[i]; rdSolve(R, 30); }   // a riposo: ultima rilassata dei vincoli (le ossa tornano lunghe come devono e i piedi non affondano)
  rdFrames(R);
}
function rdUpdate(R, dt) {   // un fotogramma di ragdoll (a passi fissi di 1/60 s)
  R.last = tNow; if (R.sleep) return;
  R.acc = Math.min(R.acc + dt, 0.1); const it = RD.act.length > 6 ? 5 : 8; let n = 0;
  while (R.acc >= R.step && n < 4) { R.acc -= R.step; rdStep(R, it); n++; if (R.sleep) break; }
  if (n) rdPose(R);
}

function t3AnimW(m, e, mv, d2) {   // stesse molle e stessi tempi di t3Anim, ma applicati allo scheletro del modello
  const u = m.userData, dt = Math.min(0.05, T3.dt || 0.016), t = tNow + u.seed, cl = (v, a, b) => Math.max(a, Math.min(b, v)), pp = u.pp;
  if (!e.alive && !u.deadEyes) { u.deadEyes = true; u.eyes.forEach(([a, b]) => { a.visible = false; b.visible = false; }); }
  const near = d2 < 169;
  const eyeFx = (squint) => {   // occhi: sfarfallano, si stringono quando attacca, sbattono le palpebre; l'alone resta un puntino piccolo a qualunque distanza
    const fl = 0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 5.3), sq = (squint ? 0.5 : 1) * ((t % 4.3) < 0.12 ? 0.1 : 1), gw = (0.04 + Math.sqrt(d2) * 0.0115) / (u.hsc * u.sc);
    u.eyes.forEach(([a, b]) => { a.scale.y = (a.userData.by || 0.04) * sq; b.scale.set(gw * fl, gw * fl * (0.55 + 0.45 * sq), 1); });
  };
  if (u.lod !== near) { u.lod = near; u.all.forEach(o => { o.visible = near; }); }   // da lontano restano solo gli occhi
  if (!near) { u.yaw = u.hd; m.rotation.y = u.yaw; u.spd = 0; if (e.alive) eyeFx(false); return; }
  const LG = T3.glb && T3.glb.lod;   // livelli di dettaglio: completo entro ~7 celle, mezzo fino a ~10, un quinto fino a 13 (oltre restano solo gli occhi)
  if (LG && LG.length > 1) { let tr = u.tier || 0; while (tr < LG.length - 1 && d2 > T3W_UP[tr]) tr++; while (tr > 0 && d2 < T3W_DN[tr - 1]) tr--; if (tr !== u.tier) { u.tier = tr; for (const o of u.all) if (o.isSkinnedMesh) o.geometry = LG[tr]; } }
  const sp = (n, tg, k, c) => { const s = u.s[n] || (u.s[n] = { x: 0, v: 0 }); s.v += (k * (tg - s.x) - c * s.v) * dt; s.x += s.v * dt; return s.x; };
  const kick = (n, v) => { (u.s[n] || (u.s[n] = { x: 0, v: 0 })).v += v; };
  if (u.yaw === null) u.yaw = u.hd;
  // ---- MORTE: cade all'indietro con rimbalzo, ginocchia che cedono, braccia e mascella molli
  if (!e.alive) {
    if (!u.dead) { u.dead = true; kick('fall', -3); u.eyes.forEach(([a, b]) => { a.visible = false; b.visible = false; }); }
    if (u.rd === undefined) { try { u.rd = rdStart(T3.glb, m, u, e, 1); } catch (err) { u.rd = null; console.error('Ragdoll non disponibile, uso la caduta di prima:', err); } }
    if (u.rd) { m.rotation.y = u.yaw; m.rotation.x = 0; rdUpdate(u.rd, dt); return; }   // ragdoll: ogni arto, il busto e la testa seguono la propria fisica coi limiti articolari
    m.rotation.y = u.yaw; m.rotation.x = -sp('fall', 1.45, 38, 5); m.position.y += 0.2 * Math.min(1, e.deathTimer / 0.5);   // il corpo del modello e piu spesso: sollevato di 20 cm resta appoggiato a terra invece di affondare
    const bn = !!e.burned;   // morto bruciato: i muscoli si contraggono, braccia alzate e gomiti piegati, gambe raccolte
    pp.noDy = true; pp.hy0 = 0; pp.hx0 = 0; pp.w0 = 0; pp.w1 = 0; pp.w2 = 0; pp.pelY = 0; pp.pelR = 0; pp.shy0 = 0; pp.shy1 = 0; pp.pitch = sp('dB', bn ? 0.35 : 0.1, 30, 5); pp.chestP = 0.1; pp.twist = 0; pp.roll = 0; pp.hunch = 0; pp.br = 0; pp.cloth = 0.1;
    for (let i = 0; i < 2; i++) {
      pp['hip' + i] = sp('dl' + i, bn ? 1.25 + i * 0.2 : 0.9 + i * 0.35, 40, 5); pp['knee' + i] = sp('dk' + i, bn ? 1.75 : 1.1, 40, 5); pp['ank' + i] = 0; pp['toe' + i] = 0;
      pp['arm' + i] = sp('arm' + i, bn ? -1.5 + i * 0.1 : (i ? -0.2 : 0.5), 18, 3); pp['elb' + i] = sp('elb' + i, bn ? -1.9 : -0.5, 18, 3); pp['abd' + i] = 0;
    }
    pp.jaw = sp('jaw', bn ? 1.15 : 0.9, 40, 5); pp.hp = sp('head', -0.5, 30, 4); pp.hy = 0; pp.hr = 0;
    t3WPose(u, pp); return;
  }
  pp.noDy = false;
  const dist = Math.sqrt(d2), A = t3Atk(u, e, dt, dist), aw = sp('aw', A.on ? 1 : 0, 110, 14), cow = A.kind === 'cower';
  // ---- girata progressiva: il mostro non scatta, ruota; la testa anticipa e il corpo si inclina in curva
  let dy = u.hd - u.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  const st = cl(dy, -(A.on ? 9 : 6) * dt, (A.on ? 9 : 6) * dt); u.yaw += st; u.yawRate += (st / dt - u.yawRate) * Math.min(1, dt * 10); m.rotation.y = u.yaw; m.rotation.x = 0;
  // ---- andatura (modulo comune): velocita, fase del passo, gambe, braccia, onda della colonna, bacino
  const L = t3Gait(u, e, mv, dt, T3GC.demon, t, -T3.glb.ay0), sf = L.sf, rn = L.rn;
  if (L.step) { kick('bounce', -1.3 * sf * (0.7 + 0.5 * rn)); kick('jaw', 2.4 * sf); kick('head', (Math.random() - 0.5) * 3 * sf * (0.7 + 0.6 * rn)); }   // ogni passo: scossone
  if (A.shot && A.kind === 'gun') kick('rec', 9);   // rinculo dell'arma da fuoco
  t3Flinch(u, e, dt, kick);   // colpito: rinculo e urlo (un colpo secco), o sussulto leggero se il danno e continuo (rissa tra mostri)
  u.hp = e.hp; u.hurt = Math.max(0, u.hurt - dt);
  // ---- attacco (modulo comune): ogni tipo di colpo ha i suoi fotogrammi chiave; le molle li ammorbidiscono e danno il seguito del movimento
  const aP = sp('a_P', A.P, 70, 9), aQ = sp('a_Q', A.Q, 60, 8), aT = sp('twist', A.T, 55, 7), aR = sp('a_R', A.R, 60, 8), aH = sp('a_H', A.H, 90, 9), aZ = sp('a_Z', A.Z, 90, 11), rec = sp('rec', 0, 120, 9);
  const legK = aw * (1 - 0.6 * sf), tre = A.X * aw * Math.sin(t * 38);
  // ---- busto
  const pitch = sp('pitch', 0.3 + (u.mo.bend || 0) * 1.3 + L.lean + cl(L.acc * 0.05, -0.25, 0.3), 70, 9) + aw * (aP - rec * 0.15);
  const bounce = sp('bounce', 0, 80, 6), roll = sp('roll', -u.yawRate * 0.05 + L.rollS + (u.mo.limp ? (-0.08 + L.sw * 0.08) * sf : 0), 60, 8) + aw * aR + tre * 0.02;
  const twist = L.twist + aw * aT;   // il torace ruota contro il bacino
  const chestP = sp('chestP', 0.1 + Math.sin(t * 2.3) * 0.03 * (1 - sf), 60, 8) + aw * aQ, br = Math.sin(t * 2.6 + sf * 3) * 0.5 + 0.5;
  pp.pitch = pitch; pp.roll = roll; pp.twist = twist; pp.chestP = chestP; pp.br = br; pp.hunch = (u.mo.hunch || 0) * 0.02;   // schiena curva: la testa scende in avanti
  pp.w0 = L.w0; pp.w1 = L.w1; pp.w2 = L.w2; pp.pelY = L.pelY - 0.3 * aw * aT; pp.pelR = L.pelR; pp.hx0 = L.hx0; pp.hy0 = L.hy0;
  const dip = Math.max(0, -bounce) * 0.3;   // rimbalzo del passo: le ginocchia cedono e il bacino scende da solo (i piedi restano per terra)
  m.rotation.z = (A.X > 0.01 && aw > 0.2) ? Math.sin(t * 40) * 0.03 * A.X : 0;
  if (Math.abs(aZ) > 0.002) { const zz = aZ * 0.16 * u.sc; m.position.x += Math.sin(u.yaw) * zz; m.position.z += Math.cos(u.yaw) * zz; }   // affondo
  // ---- testa: resta stabile rispetto al mondo, anticipa le curve, annusa da ferma, scatta quando morde
  pp.hp = sp('head', -(pitch + chestP) * 0.7 + 0.12 + L.hp + aw * aH + (u.hurt > 0 ? -0.5 : 0) + bounce * 0.12, 90, 9);
  pp.hy = sp('headY', cl(u.yawRate * 0.07, -0.5, 0.5) + Math.sin(t * 0.8) * 0.12 * (1 - sf) + L.hy, 80, 8); pp.hr = sp('headR', Math.sin(t * 1.1) * 0.1 * (1 - sf) - roll * 0.8 + L.hr, 70, 9);
  // ---- bocca: la mascella e una molla pigra che sbatte a ogni passo (e a ogni respiro di corsa); urla se colpito, si spalanca e scatta nel morso
  pp.jaw = sp('jaw', u.hurt > 0 ? 0.8 : L.jaw * (1 - aw) + A.J * aw, 160, 9);
  // ---- braccia: contrarie alle gambe (correndo pompano), in attacco seguono i fotogrammi chiave
  for (let i = 0; i < 2; i++) {
    const aa = sp('a_A' + i, A['A' + i], 200, 14) + tre * 0.05 - (i && A.kind === 'gun' ? rec * 0.28 : 0), ae = sp('a_E' + i, A['E' + i], 120, 10), ab = sp('a_B' + i, A['B' + i], 120, 10);
    pp['arm' + i] = L.arm[i] * (1 - aw) + aa * aw; pp['elb' + i] = sp('elbL' + i, L.elb[i], 90, 8) * (1 - aw) + ae * aw; pp['abd' + i] = L.abd[i] * (1 - aw) + ab * aw;
    pp['shy' + i] = L.shy[i] * (1 - aw) + cl(-aa * 0.12, -0.15, 0.3) * aw;
  }
  // ---- gambe: anca, ginocchio che si piega quando il piede si solleva, punta che segue; in attacco si aggiungono passo e ginocchia piegate
  for (let i = 0; i < 2; i++) {
    pp['hip' + i] = L.hip[i] + legK * sp('a_L' + i, A['L' + i], 140, 14);
    pp['knee' + i] = L.knee[i] + dip + legK * sp('a_K' + i, A['K' + i], 120, 12) + (cow ? 0.2 : 0); pp['ank' + i] = L.ank[i]; pp['toe' + i] = 0;
  }
  // ---- perizoma: ritardo e ondeggio col passo
  pp.cloth = L.cloth + bounce * 0.15 + aw * 0.15;
  t3WPose(u, pp);
  eyeFx(A.on);
}

window.addEventListener('load', () => { try { t3GlbLoad(); } catch (err) { } });   // avvia subito la lettura del modello: le texture sono pronte prima del primo demone

// =====================================================================================================================
// OGGETTI DI SCENA HORROR (piano 1)
// Bauli, casse, armature, rastrelliere, barili, ossa, urne e lampadari sono modelli veri: tanti piccoli pezzi (assi, borchie,
// teschi, costole, catene...) uniti in poche mesh, con colori di vertice per lo sporco, texture procedurali con rilievo
// (legno marcio, ferro arrugginito, osso, carne, pietra) e decalcomanie di sangue, mani, graffi, rune e ragnatele.
// Ogni modello si costruisce una sola volta ed e condiviso da tutti gli esemplari presenti nel livello.
// =====================================================================================================================

// texture di colore + rilievo, senza giunture (si ripetono): una per materiale
function t3PaintTex(kind) {
  const N = 256, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  let sd = 5003 + kind.charCodeAt(0) * 131 + kind.length * 17; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const cm = mk(), cb = mk(), g = cm.getContext('2d'), h = cb.getContext('2d');
  const S = {
    wood: ['#a07a52', ['#5a3c24', '#3a2414', '#7a5a38', '#4a3a20', '#2a1a10'], 7],
    iron: ['#8a8680', ['#4a3a30', '#8a4e2a', '#2e2a28', '#9a6034', '#3a2a24'], 6],
    bone: ['#d6c8a4', ['#a48a64', '#8a7250', '#e6dcc0', '#6a5238', '#b09a76'], 3],
    flesh: ['#9a5a50', ['#5a2a28', '#7a3a34', '#3a1a1a', '#b07a68', '#4a2020'], 4],
    stone: ['#8a847c', ['#5a554e', '#6a6a60', '#3a3632', '#9a958a', '#4e5a4a'], 5],
    skin: ['#d4ae9a', ['#8a4a40', '#a06a5a', '#6a3a40', '#e0c0ae', '#5a3038'], 4]
  }[kind];
  g.fillStyle = S[0]; g.fillRect(0, 0, N, N); h.fillStyle = '#808080'; h.fillRect(0, 0, N, N);
  const wr = (f) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.save(); h.save(); g.translate(ox, oy); h.translate(ox, oy); f(); h.restore(); g.restore(); } };
  const line = (c, x, y, L, a, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke(); };
  const crack = (n, col, w) => {
    for (let i = 0; i < n; i++) {
      const pts = [[R() * N, R() * N]]; for (let k = 0; k < 6; k++) pts.push([pts[k][0] + (R() - 0.5) * 26, pts[k][1] + (R() - 0.2) * 22]);
      wr(() => { for (const [c, cc, ww] of [[g, col, w], [h, 'rgba(0,0,0,.6)', w + 1]]) { c.strokeStyle = cc; c.lineWidth = ww; c.beginPath(); pts.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); } });
    }
  };
  g.lineCap = h.lineCap = 'round';
  for (let i = 0; i < 64; i++) {   // chiazze di colore e di sporco
    const x = R() * N, y = R() * N, r = 14 + R() * 38, c = S[1][(R() * 5) | 0], al = 0.14 + R() * 0.22;
    wr(() => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = al; g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; });
  }
  if (kind === 'wood') {
    for (let i = 0; i < 110; i++) {   // venature
      const x = R() * N, y = R() * N, L = 50 + R() * 150, a = (R() - 0.5) * 0.06, dk = R() < 0.6, w = 0.8 + R() * 1.6;
      wr(() => { line(g, x, y, L, a, w, dk ? 'rgba(30,16,8,.28)' : 'rgba(230,200,160,.12)'); line(h, x, y, L, a, w + 0.4, dk ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.18)'); });
    }
    for (let i = 0; i < 4; i++) {   // nodi
      const x = R() * N, y = R() * N, r = 4 + R() * 6;
      wr(() => { for (let k = 3; k > 0; k--) { for (const [c, col] of [[g, 'rgba(30,16,8,' + (0.18 + k * 0.1) + ')'], [h, 'rgba(0,0,0,.5)']]) { c.strokeStyle = col; c.lineWidth = 1.4; c.beginPath(); c.ellipse(x, y, r * k * 0.5 + 2, r * k * 0.3 + 1, 0, 0, 7); c.stroke(); } } g.fillStyle = 'rgba(20,10,4,.6)'; g.beginPath(); g.ellipse(x, y, r * 0.4, r * 0.25, 0, 0, 7); g.fill(); });
    }
    crack(9, 'rgba(14,8,4,.75)', 1.1);
    for (let i = 0; i < 7; i++) { const x = R() * N, y = R() * N, r = 5 + R() * 11; wr(() => { g.fillStyle = 'rgba(70,92,60,.16)'; g.beginPath(); g.ellipse(x, y, r, r * 0.6, 0, 0, 7); g.fill(); }); }   // muffa
  } else if (kind === 'iron') {
    for (let i = 0; i < 26; i++) { const x = R() * N, y = R() * N, L = 12 + R() * 40, a = R() * 6.28; wr(() => { line(g, x, y, L, a, 0.8, 'rgba(210,200,190,.2)'); line(h, x, y, L, a, 1, 'rgba(255,255,255,.2)'); }); }   // graffi
    for (let i = 0; i < 16; i++) { const x = R() * N, y = R() * N * 0.8, L = 18 + R() * 50; wr(() => line(g, x, y, L, 1.57, 2 + R() * 0, 'rgba(140,66,26,.3)')); }
    for (let i = 0; i < 900; i++) { const x = R() * N, y = R() * N, d = R() < 0.6; g.fillStyle = d ? 'rgba(10,6,4,' + (0.2 + R() * 0.3) + ')' : 'rgba(170,84,34,' + (0.2 + R() * 0.3) + ')'; g.fillRect(x, y, 1 + R() * 2, 1 + R() * 2); h.fillStyle = 'rgba(0,0,0,.4)'; h.fillRect(x, y, 1 + R() * 1.5, 1 + R() * 1.5); }   // vaiolature
    crack(3, 'rgba(10,6,4,.7)', 1);
  } else if (kind === 'bone') {
    for (let i = 0; i < 36; i++) { const x = R() * N, y = R() * N, L = 14 + R() * 40, a = 1.4 + (R() - 0.5) * 0.5; wr(() => { line(g, x, y, L, a, 1.2, 'rgba(110,90,60,.25)'); line(h, x, y, L, a, 1.4, 'rgba(0,0,0,.3)'); }); }
    crack(8, 'rgba(40,25,15,.6)', 1);
  } else if (kind === 'flesh' || kind === 'skin') {
    for (let i = 0; i < 16; i++) {   // vene
      const pts = [[R() * N, R() * N]]; for (let k = 0; k < 6; k++) pts.push([pts[k][0] + (R() - 0.5) * 36, pts[k][1] + (R() - 0.5) * 36]); const lw = 1.2 + R() * 1.4;
      wr(() => { for (const [c, col] of [[g, 'rgba(70,16,44,.5)'], [h, 'rgba(255,255,255,.2)']]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); pts.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); } });
    }
    if (kind === 'flesh') { for (let y = 0; y < N; y += 3) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(0, y, N, 1); }   // trama di stoffa / cuoio
      for (let x = 0; x < N; x += 3) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(x, 0, 1, N); } }
    for (let i = 0; i < 260; i++) { const x = R() * N, y = R() * N, r = 1 + R() * 3; h.fillStyle = 'rgba(255,255,255,.14)'; h.beginPath(); h.arc(x, y, r, 0, 7); h.fill(); }
    crack(4, 'rgba(30,8,8,.6)', 1);
  } else {
    for (let i = 0; i < 10; i++) { const x = R() * N, y = R() * N, r = 6 + R() * 14; wr(() => { g.fillStyle = 'rgba(60,96,50,.2)'; g.beginPath(); g.ellipse(x, y, r, r * 0.7, 0, 0, 7); g.fill(); }); }   // muschio
    crack(7, 'rgba(14,12,10,.7)', 1.2);
  }
  for (let i = 0, DR = S[2]; i < DR; i++) {   // sangue colato
    const x = R() * N, y = R() * N * 0.6, L = 24 + R() * 60, w = 1.6 + R() * 3.2;
    wr(() => {
      g.strokeStyle = 'rgba(70,4,6,.5)'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1, y + L); g.stroke(); g.fillStyle = 'rgba(70,4,6,.6)'; g.beginPath(); g.arc(x + 1, y + L, w * 0.8, 0, 7); g.fill();
      h.strokeStyle = 'rgba(0,0,0,.3)'; h.lineWidth = w; h.beginPath(); h.moveTo(x, y); h.lineTo(x + 1, y + L); h.stroke();
    });
  }
  for (let i = 0; i < 1500; i++) {   // grana e polvere
    const x = R() * N, y = R() * N, d = R() < 0.55;
    g.fillStyle = d ? 'rgba(10,6,4,' + (0.08 + R() * 0.16) + ')' : 'rgba(255,240,215,' + (0.05 + R() * 0.1) + ')'; g.fillRect(x, y, 1 + R() * 1.5, 1 + R() * 1.5);
    h.fillStyle = d ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.12)'; h.fillRect(x, y, 1, 1);
  }
  return { c: cm, b: cb };
}

// atlante delle decalcomanie (8 caselle da 128): mano, schizzo, colature, runa, graffi, pozza, ragnatela
function t3PaintDecals() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  let sd = 9157; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const cell = (i, f) => { g.save(); g.translate((i & 1) * 128, (i >> 1) * 128); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); g.lineCap = 'round'; f(); g.restore(); };
  const RED = 'rgba(92,5,8,.88)', DRK = 'rgba(58,3,5,.9)';
  cell(0, () => {   // mano insanguinata
    g.fillStyle = RED; g.beginPath(); g.ellipse(64, 86, 21, 24, 0, 0, 7); g.fill();
    for (const [x, y, a, L] of [[41, 66, -0.38, 28], [54, 56, -0.12, 33], [68, 54, 0.06, 35], [81, 59, 0.3, 29]]) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, -L / 2 + 8, 6.4, L / 2, 0, 0, 7); g.fill(); g.restore(); }
    g.save(); g.translate(87, 94); g.rotate(1.15); g.beginPath(); g.ellipse(0, -11, 6.6, 17, 0, 0, 7); g.fill(); g.restore();
    g.strokeStyle = DRK; for (const x of [54, 66, 77]) { g.lineWidth = 3 + (x % 3); g.beginPath(); g.moveTo(x, 104); g.lineTo(x + 1, 112 + (x % 4) * 4); g.stroke(); }
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 46; i++) { g.fillStyle = 'rgba(0,0,0,' + (0.2 + R() * 0.4) + ')'; g.fillRect(28 + R() * 76, 36 + R() * 80, 1 + R() * 3, 1 + R() * 3); } g.globalCompositeOperation = 'source-over';
  });
  cell(1, () => {   // schizzo
    g.fillStyle = RED; g.strokeStyle = RED; g.beginPath(); g.ellipse(64, 62, 15, 12, 0, 0, 7); g.fill();
    for (let i = 0; i < 30; i++) { const a = R() * 6.28, d = 14 + R() * 44, r = Math.max(0.9, (1 + R() * 5) * (1 - d / 62)), x = 64 + Math.cos(a) * d, y = 62 + Math.sin(a) * d * 0.92; g.lineWidth = r * 0.7; g.beginPath(); g.moveTo(64 + Math.cos(a) * 10, 62 + Math.sin(a) * 9); g.lineTo(x, y); g.stroke(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  });
  cell(2, () => {   // colature
    g.strokeStyle = RED; g.fillStyle = RED; g.lineWidth = 9; g.beginPath(); g.moveTo(6, 7); g.lineTo(122, 5); g.stroke();
    for (let i = 0; i < 7; i++) { const x = 12 + i * 16 + R() * 6, L = 20 + R() * 82, w = 2.4 + R() * 3.6; g.lineWidth = w; g.beginPath(); g.moveTo(x, 6); g.lineTo(x + (R() - 0.5) * 3, 6 + L); g.stroke(); g.beginPath(); g.arc(x, 6 + L, w * 0.85, 0, 7); g.fill(); }
  });
  cell(3, () => {   // runa evocativa
    g.strokeStyle = 'rgba(110,8,10,.92)'; g.lineWidth = 3; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke(); g.lineWidth = 1.6; g.beginPath(); g.arc(64, 64, 42, 0, 7); g.stroke();
    g.lineWidth = 2.6; g.beginPath(); for (let i = 0; i < 5; i++) { const a = -1.5708 + i * 2.513, x = 64 + Math.cos(a) * 42, y = 64 + Math.sin(a) * 42; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.stroke();
    g.lineWidth = 2; for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.beginPath(); g.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); g.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); g.stroke(); }
  });
  cell(4, () => {   // graffi di artigli
    for (let k = 0; k < 3; k++) { const x0 = 22 + k * 34 + R() * 8; for (let j = 0; j < 4; j++) { for (const [col, off] of [['rgba(22,10,6,.92)', 0], ['rgba(92,5,8,.5)', 1.6]]) { g.strokeStyle = col; g.lineWidth = 2.4 - j * 0.3; g.beginPath(); g.moveTo(x0 + j * 7 + off, 8 + (j * 5) % 7); g.bezierCurveTo(x0 + j * 7 + 4 + off, 40, x0 + j * 7 - 3 + off, 70, x0 + j * 7 + 2 + off, 100 + (j * 7) % 16); g.stroke(); } } }
  });
  cell(5, () => {   // pozza di sangue
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 58); gr.addColorStop(0, 'rgba(70,2,5,.95)'); gr.addColorStop(0.75, 'rgba(96,6,9,.9)'); gr.addColorStop(1, 'rgba(96,6,9,0)'); g.fillStyle = gr;
    g.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * 6.2832, r = 34 + R() * 22 * (i % 2 ? 1 : 0.6), x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r * 0.9; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,200,190,.18)'; g.beginPath(); g.ellipse(52, 52, 12, 5, -0.5, 0, 7); g.fill();
  });
  cell(6, () => {   // ragnatela d'angolo
    g.strokeStyle = 'rgba(235,235,225,.55)'; g.lineWidth = 0.9;
    for (let i = 0; i <= 8; i++) { const a = i * 0.196; g.beginPath(); g.moveTo(8, 8); g.lineTo(8 + Math.cos(a) * 140, 8 + Math.sin(a) * 140); g.stroke(); }
    for (let r = 20; r < 130; r += 17) { g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i * 0.196, rr = r * (1 - 0.1 * Math.sin(i * 2.1 + r)), x = 8 + Math.cos(a) * rr, y = 8 + Math.sin(a) * rr; i ? g.quadraticCurveTo(8 + Math.cos(a - 0.098) * rr * 0.93, 8 + Math.sin(a - 0.098) * rr * 0.93, x, y) : g.moveTo(x, y); } g.stroke(); }
  });
  return c;
}

// materiali condivisi da tutti i modelli (si creano una volta sola)
function t3PropKit() {
  if (T3.pk) return T3.pk;
  const K = T3.pk = { mat: {} }, def = { wood: [0.92, 0, 1.4], iron: [0.6, 0.2, 1.2], bone: [0.78, 0, 1.0], flesh: [0.42, 0, 1.2], stone: [0.95, 0, 1.0], skin: [0.55, 0, 1.0] };
  for (const k in def) { const t = t3PaintTex(k); K.mat[k] = new THREE.MeshStandardMaterial({ map: t3TexL(t.c), bumpMap: t3TexL(t.b), bumpScale: def[k][2], roughness: def[k][0], metalness: def[k][1], vertexColors: true }); }
  K.mat.decal = new THREE.MeshStandardMaterial({ map: t3TexL(t3PaintDecals(), true), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.4 });
  {   // pelle pulita della mano e dell'avambraccio: colore dai vertici e una grana finissima (niente macchie ne sangue della texture 'skin')
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N); let sd = 4242;
    for (let i = 0; i < N * N; i++) { sd = (sd * 16807) % 2147483647; const v = 120 + (sd % 17); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    K.mat.hand = new THREE.MeshStandardMaterial({ bumpMap: t3TexL(c), bumpScale: 0.3, roughness: 0.6, metalness: 0, vertexColors: true });
  }
  K.mat.glow = new THREE.MeshBasicMaterial({ vertexColors: true });                  // monete e bagliori: non dipendono dalle luci
  K.mat.flame = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });     // fiammelle delle candele: si vedono anche da lontano, come le torce
  return K;
}

// costruttore: raccoglie pezzi (scatole, cilindri, sfere, anelli...) con una pila di trasformazioni, divisi per materiale
function t3PB(R) {
  const e = new THREE.Euler(), qa = new THREE.Quaternion(), va = new THREE.Vector3(), sa = new THREE.Vector3(), st = [new THREE.Matrix4()];
  const B = { R, L: { wood: [], iron: [], bone: [], flesh: [], stone: [], skin: [], hand: [], glow: [], flame: [], decal: [] } };
  const loc = (p, r, s) => { e.set(r[0], r[1], r[2]); qa.setFromEuler(e); return new THREE.Matrix4().compose(va.set(p[0], p[1], p[2]), qa, sa.set(s[0], s[1], s[2])); };
  B.add = (k, g, p, c, o) => { o = o || {}; B.L[k].push({ g, m: st[st.length - 1].clone().multiply(loc(p || [0, 0, 0], o.r || [0, 0, 0], o.s || [1, 1, 1])), c: c || '#ffffff', dc: o.dc, sw: o.sw, ao: o.ao, st: o.st, b: o.b, nz: o.nz, uk: o.uk }); };
  B.in = (p, r, s, f) => { st.push(st[st.length - 1].clone().multiply(loc(p || [0, 0, 0], r || [0, 0, 0], s || [1, 1, 1]))); f(); st.pop(); };   // sotto-gruppo con la sua posizione/rotazione/scala
  B.box = (k, d, p, c, o) => B.add(k, new THREE.BoxGeometry(d[0], d[1], d[2]), p, c, o);
  B.cyl = (k, d, p, c, o) => B.add(k, new THREE.CylinderGeometry(d[0], d[1], d[2], d[3] || 8, 1, false, d[4] || 0, d[5] || 6.2832), p, c, o);
  B.cone = (k, d, p, c, o) => B.add(k, new THREE.ConeGeometry(d[0], d[1], d[2] || 6), p, c, o);
  B.sph = (k, d, p, c, o) => B.add(k, new THREE.SphereGeometry(1, (o && o.w) || 8, (o && o.h) || 6), p, c, Object.assign({}, o, { s: d.length ? d : [d, d, d] }));
  B.tor = (k, d, p, c, o) => B.add(k, new THREE.TorusGeometry(d[0], d[1], d[2] || 5, d[3] || 12, d[4] || 6.2832), p, c, o);
  B.lat = (k, pts, p, c, o) => B.add(k, new THREE.LatheGeometry(pts.map(a => new THREE.Vector2(a[0], a[1])), (o && o.w) || 12), p, c, o);
  B.dec = (cell, w, h, p, r, c) => B.add('decal', new THREE.PlaneGeometry(w, h), p, c || '#ffffff', { dc: cell, ao: false, r: r || [0, 0, 0] });
  B.seg = (k, a, b, ra, rb, c, n, o) => {   // cilindro che unisce due punti (ra al punto a, rb al punto b)
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length() || 0.001;
    qa.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L)); e.setFromQuaternion(qa);
    B.add(k, new THREE.CylinderGeometry(rb, ra, L, n || 6), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], c, Object.assign({}, o, { r: [e.x, e.y, e.z] }));
  };
  return B;
}

// unisce i pezzi di ogni materiale in una sola geometria: UV a proiezione per asse, sporco in basso e piccole variazioni di tinta nei vertici
function t3PBake(B, R, y0, ctr) {
  const K = t3PropKit(), out = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color(), D = 2.2;
  for (const k in B.L) {
    const L = B.L[k]; if (!L.length) continue;
    const pos = [], nor = [], uv = [], col = [], idx = []; let base = 0;
    for (const it of L) {
      const g = it.g, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, I = g.index, GC = g.attributes.color;   // GC: tinta per vertice (solo i modelli che la hanno, come la mano)
      nm.getNormalMatrix(it.m); c.set(it.c);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(it.m); n.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize();
        pos.push(v.x - (ctr ? ctr[0] : 0), v.y - (ctr ? ctr[1] : 0), v.z - (ctr ? ctr[2] : 0)); nor.push(n.x, n.y, n.z);
        if (it.dc !== undefined) uv.push((it.dc & 1) * 0.5 + U.getX(i) * 0.5, 1 - ((it.dc >> 1) + 1) * 0.25 + U.getY(i) * 0.25);
        else {
          const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z); let a, b;
          if (ay >= ax && ay >= az) { a = v.x; b = v.z; } else if (ax >= az) { a = v.z; b = v.y; } else { a = v.x; b = v.y; }
          uv.push((it.sw ? b : a) * D * (it.uk || 1), (it.sw ? a : b) * D * (it.uk || 1));
        }
        let f = it.ao === false ? 1 : 0.55 + 0.45 * Math.min(1, Math.max(0, (v.y + (y0 || 0)) / 0.28));
        if (it.st) f *= 1 - 0.2 * (Math.round(U.getX(i) * it.st) & 1);
        f *= (1 + (R() * 0.16 - 0.08) * (it.nz === undefined ? 1 : it.nz)) * (it.b || 1);
        if (GC) col.push(c.r * f * GC.getX(i), c.g * f * GC.getY(i), c.b * f * GC.getZ(i)); else col.push(c.r * f, c.g * f, c.b * f);
      }
      const fl = it.m.determinant() < 0;
      for (let j = 0; j < I.count; j += 3) { const a = I.getX(j), b = I.getX(j + 1), d = I.getX(j + 2); if (fl) idx.push(base + a, base + d, base + b); else idx.push(base + a, base + b, base + d); }
      base += P.count; g.dispose();
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); bg.setIndex(idx);
    out.push({ g: bg, m: K.mat[k] });
  }
  return out;
}

// cache dei modelli: ogni chiave si costruisce una volta sola
function t3PropGeo(key, fn, y0) {
  const C = T3.pg || (T3.pg = {});
  if (!C[key]) {
    let sd = 1013; for (let i = 0; i < key.length; i++) sd = (sd * 31 + key.charCodeAt(i)) % 2147483647; sd = sd || 7;
    const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), B = t3PB(R); t3Parts(B); fn(B); const out = t3PBake(B, R, y0); out.B = B; out.R = R; out.y0 = y0; C[key] = out;
  }
  return C[key];
}

// pezzi ricorrenti: teschio, mano, osso, costole, intestino, catena, candela, armi
function t3Parts(B) {
  const BONE = '#e2d6b6';
  B.chain = (a, b, n, c) => {
    const hz = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; B.tor('iron', [0.011, 0.0035, 5, 8], [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], c || '#8a7e76', { r: hz ? [(i % 2) * 1.5708, 0, 1.5708] : [0, (i % 2) * 1.5708, 0], s: [1, 1.5, 1] }); }
  };
  B.skull = (p, s, r, o) => {   // teschio con orbite scure, naso, denti e mandibola che puo pendere aperta
    o = o || {}; const bc = o.c || BONE, jw = o.jaw || 0;
    B.in(p, r, [s, s, s], () => {
      B.sph('bone', [0.054, 0.058, 0.062], [0, 0.02, 0], bc, { w: 10, h: 8 });
      B.box('bone', [0.07, 0.034, 0.05], [0, -0.034, 0.018], bc);
      for (const sx of [-1, 1]) B.sph('bone', [0.017, 0.02, 0.013], [sx * 0.025, 0.003, 0.05], '#0c0806');
      B.box('bone', [0.009, 0.015, 0.008], [0, -0.022, 0.046], '#0c0806');
      B.box('bone', [0.003, 0.032, 0.003], [0.022, 0.05, 0.045], '#2a1c10', { r: [0, 0, 0.5] });
      for (let i = -2; i <= 2; i++) B.box('bone', [0.0075, 0.012, 0.006], [i * 0.0095, -0.05, 0.043], '#f0e8d0');
      B.in([0, -0.052, 0], [jw, 0, 0], null, () => {
        B.box('bone', [0.05, 0.016, 0.04], [0, -0.01, 0.016], bc);
        for (let i = -2; i <= 2; i++) B.box('bone', [0.0075, 0.011, 0.006], [i * 0.0095, -0.001, 0.04], '#e6dcc0');
      });
    });
  };
  B.hand = (p, r, k, c) => B.in(p, r, null, () => {   // mano con le dita piegate (punta verso +z)
    B.box(k, [0.05, 0.014, 0.05], [0, 0, 0], c);
    for (let i = 0; i < 4; i++) { const x = -0.018 + i * 0.012, L = 0.03 + (i === 1 || i === 2 ? 0.006 : 0); B.box(k, [0.009, 0.009, L], [x, 0, 0.025 + L / 2], c); B.in([x, 0, 0.025 + L], [0.9, 0, 0], null, () => B.box(k, [0.008, 0.008, 0.022], [0, 0, 0.011], c)); }
    B.box(k, [0.012, 0.01, 0.03], [-0.033, 0, 0.012], c, { r: [0, -0.6, 0] });
  });
  B.bone = (a, b, c, th) => {   // osso lungo con le due articolazioni
    th = th || 0.008; c = c || BONE; B.seg('bone', a, b, th, th, c, 6);
    for (const p of [a, b]) { B.sph('bone', [th * 1.6, th * 1.6, th * 1.6], p, c, { w: 5, h: 4 }); B.sph('bone', [th * 1.2, th * 1.2, th * 1.2], [p[0], p[1] + th * 1.1, p[2]], c, { w: 5, h: 4 }); }
  };
  B.ribs = (p, r, n, W, c) => B.in(p, r, null, () => {   // gabbia toracica aperta sul davanti, con la colonna dietro
    c = c || BONE;
    B.in([0, 0, 0], [0, 4.17, 0], null, () => { for (let i = 0; i < n; i++) B.tor('bone', [W * (1 - 0.07 * Math.abs(i - (n - 1) / 2)), 0.0065, 4, 14, 5.2], [0, i * 0.036, 0], c, { r: [1.67, 0, 0], s: [1, 0.74, 1] }); });
    for (let i = 0; i <= n; i++) B.box('bone', [0.018, 0.016, 0.02], [0, i * 0.036 - 0.018, -W * 0.74], c);
  });
  B.guts = (a, b, n, r) => {   // budella che penzolano
    for (let i = 0; i < n; i++) { const t = i / (n - 1); B.sph('flesh', [r, r * 0.85, r], [a[0] + (b[0] - a[0]) * t + Math.sin(t * 9) * 0.012, a[1] + (b[1] - a[1]) * t - Math.sin(t * 3.1416) * 0.05, a[2] + (b[2] - a[2]) * t], i % 2 ? '#b8545c' : '#8a343c', { w: 6, h: 5 }); }
  };
  B.candle = (p, h, nf) => {   // moncone di candela con fiammella
    B.cyl('bone', [0.011, 0.013, h, 7], [p[0], p[1] + h / 2, p[2]], '#e8dcbc');
    B.cone('flame', [0.008, 0.026, 6], [p[0], p[1] + h + 0.012, p[2]], '#ffb040', { ao: false }); B.cone('flame', [0.004, 0.016, 5], [p[0], p[1] + h + 0.01, p[2]], '#fff0b0', { ao: false });
    if (!nf) B.cyl('bone', [0.003, 0.003, 0.03, 4], [p[0] + 0.011, p[1] + h - 0.014, p[2]], '#e8dcbc');
  };
  B.sword = (x, y, z, L, rz, bl) => B.in([x, y, z], [0, 0, rz], null, () => {   // spada: origine all'elsa, lama verso l'alto
    B.box('iron', [0.024, L, 0.006], [0, L / 2, 0], '#b8aca0'); B.box('iron', [0.006, L * 0.8, 0.0075], [0, L * 0.45, 0], '#8a7e74');
    B.cone('iron', [0.0125, 0.04, 4], [0, L + 0.02, 0], '#b8aca0', { s: [1, 1, 0.25] });
    if (bl) B.box('flesh', [0.0245, L * 0.5, 0.0066], [0, L * 0.3, 0], '#5a0a0c');
    B.box('iron', [0.09, 0.012, 0.016], [0, -0.004, 0], '#6a5a50'); B.cyl('wood', [0.009, 0.009, 0.075, 6], [0, -0.045, 0], '#4a3226'); B.sph('iron', 0.014, [0, -0.088, 0], '#6a5a50', { w: 6, h: 5 });
  });
  B.axe = (x, y, z, L, rz) => B.in([x, y, z], [0, 0, rz], null, () => {   // ascia (o alabarda se il manico e lungo): lama a mezzaluna con il filo insanguinato
    B.cyl('wood', [0.009, 0.01, L, 6], [0, L / 2, 0], '#9a8068');
    B.cyl('iron', [0.055, 0.055, 0.012, 8, 0, 3.1416], [0.004, L - 0.05, 0], '#a8988a', { r: [1.5708, 0, 0] });
    B.cyl('flesh', [0.056, 0.056, 0.0125, 8, 0, 1.2], [0.004, L - 0.05, 0], '#58080c', { r: [1.5708, 0, 0] });
    B.cone('iron', [0.012, 0.045, 5], [-0.03, L - 0.045, 0], '#8a7a6e', { r: [0, 0, 1.5708] }); B.box('iron', [0.026, 0.02, 0.014], [0, L - 0.05, 0], '#7a6a60');
    if (L > 0.6) B.cone('iron', [0.012, 0.06, 4], [0, L + 0.03, 0], '#a8988a');
  });
  B.spear = (x, y, z, L, rz, sk) => B.in([x, y, z], [0, 0, rz], null, () => {   // lancia, con o senza testa infilzata
    B.cyl('wood', [0.009, 0.01, L, 6], [0, L / 2, 0], '#9a8068'); B.cone('iron', [0.016, 0.07, 4], [0, L + 0.03, 0], '#b0a094'); B.box('flesh', [0.03, 0.012, 0.012], [0, L - 0.01, 0], '#3a2418');
    if (sk) B.skull([0, L - 0.02, 0], 0.62, [0, 0.4, 0], { jaw: 0.4, c: '#cbbd9c' });
  });
  B.mace = (x, y, z, L, rz) => B.in([x, y, z], [0, 0, rz], null, () => {   // mazza chiodata
    B.cyl('wood', [0.01, 0.011, L, 6], [0, L / 2, 0], '#8a7058'); B.sph('iron', 0.035, [0, L + 0.02, 0], '#9a8a7e', { w: 8, h: 6 });
    for (const r of [[0, 0, -1.5708], [0, 0, 1.5708], [1.5708, 0, 0], [-1.5708, 0, 0]]) B.cone('iron', [0.009, 0.034, 4], [-Math.sin(r[2]) * 0.04, L + 0.02, Math.sin(r[0]) * 0.04], '#8a7a6e', { r });
    B.cone('iron', [0.009, 0.034, 4], [0, L + 0.06, 0], '#8a7a6e');
  });
  B.shield = (x, y, z, R, rz, k) => B.in([x, y, z], [0, 0, rz], null, () => {   // scudo rotondo: k 0 colature+teschio, 1 graffi di artigli, 2 runa
    B.cyl('wood', [R, R, 0.02, 14], [0, 0, 0], k ? '#b89a78' : '#a88a6a', { r: [1.5708, 0, 0] }); B.tor('iron', [R, 0.008, 5, 16], [0, 0, 0.01], '#9a8a7e');
    B.sph('iron', [0.03, 0.03, 0.02], [0, 0, 0.014], '#a89888', { w: 8, h: 5 });
    for (let i = 0; i < 6; i++) { const a = i * 1.047; B.cone('iron', [0.007, 0.024, 5], [Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66, 0.02], '#8a7a6e', { r: [1.5708, 0, 0] }); }
    B.dec(k === 1 ? 4 : k === 2 ? 3 : 2, R * 1.7, R * 1.7, [0, 0, 0.0115]);
    if (k === 0) B.skull([0, -R * 0.35, 0.03], 0.36, [0, 0, 0]);
  });
}

// cassa marcia: v 0 mano insanguinata e runa, 1 mano che esce da un varco, 2 teschio con candela, 3 catene e lucchetto
function t3MCrate(B, v) {
  const R = B.R, T = ['#d8c4a4', '#bca486', '#cdb494', '#a88e72'];
  B.box('wood', [0.38, 0.36, 0.38], [0, 0.2, 0], '#120a05', { ao: false });   // il buio dentro si vede tra le assi
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('wood', [0.046, 0.4, 0.046], [sx * 0.195, 0.2, sz * 0.195], '#a08468', { sw: true });
  for (let f = 0; f < 4; f++) B.in([0, 0, 0], [0, f * 1.5708, 0], null, () => {
    for (let i = 0; i < 4; i++) {
      if (f === 1 && i === 2) continue;                 // un'asse strappata sul retro
      if (v === 1 && f === 0 && i === 1) continue;      // varco sul fronte
      B.box('wood', [0.36 + R() * 0.012, 0.086, 0.016], [(R() - 0.5) * 0.01, 0.052 + i * 0.1, 0.2], T[(R() * 4) | 0], { r: [(R() - 0.5) * 0.03, 0, (R() - 0.5) * 0.05] });
    }
  });
  for (let i = 0; i < 4; i++) B.box('wood', [0.4, 0.02, 0.088], [0, 0.402, -0.153 + i * 0.102], T[(R() * 4) | 0], { r: [0, (R() - 0.5) * 0.04, 0] });
  B.box('wood', [0.46, 0.04, 0.012], [0, 0.2, 0.212], '#8e7458', { r: [0, 0, 0.78] });   // asse diagonale
  for (const x of [-0.17, 0.17]) for (const y of [0.052, 0.152, 0.252, 0.352]) B.cyl('iron', [0.007, 0.007, 0.006, 5], [x, y, 0.206], '#6a5a50', { r: [1.5708, 0, 0] });   // chiodi
  if (v === 0) { B.dec(0, 0.12, 0.12, [0.06, 0.24, 0.2195]); B.dec(2, 0.1, 0.2, [-0.1, 0.25, 0.2195]); B.dec(3, 0.2, 0.2, [0, 0.4125, 0], [-1.5708, 0, 0]); }
  else if (v === 1) {
    B.seg('flesh', [0.03, 0.15, 0.12], [0.04, 0.15, 0.24], 0.02, 0.018, '#b4a592', 6); B.hand([0.04, 0.15, 0.245], [0.8, 0, 0.05], 'flesh', '#b4a592');
    B.dec(2, 0.14, 0.14, [0.04, 0.1, 0.2195]); B.dec(5, 0.42, 0.42, [0.05, 0.003, 0.3], [-1.5708, 0, 0]);
  } else if (v === 2) {
    B.skull([0.04, 0.47, 0.02], 0.95, [0, 0.5, 0.05], { jaw: 0.2 }); B.cyl('bone', [0.03, 0.03, 0.006, 8], [-0.12, 0.416, -0.08], '#e0d4b4'); B.candle([-0.12, 0.419, -0.08], 0.055);
    B.dec(3, 0.2, 0.2, [0, 0.2, 0.2195]);
  } else {
    B.chain([-0.21, 0.26, 0.224], [0.21, 0.26, 0.224], 9); B.box('iron', [0.05, 0.06, 0.025], [0, 0.22, 0.235], '#a89080'); B.tor('iron', [0.018, 0.005, 4, 8, 3.1416], [0, 0.25, 0.235], '#b0a090');
    B.dec(2, 0.1, 0.14, [0, 0.14, 0.2195]);
  }
}

// baule: corpo aperto (dentro: ossa e un po' di oro), coperchio a parte che ruota sulla cerniera
// baule-mimo: assi, fasce, coperchio a botte CAVO con fodera, zanne sui bordi. Un tema per ogni piano.
const T3CHEST = [   // materiale, legno, scuro, fasce (materiale, colore), fodera, zanne
  ['wood', '#c8aa88', '#9c8066', 'iron', '#a89080', '#6a0c10', '#e8dcc0'],   // segrete: ossa e ferro
  ['iron', '#7c8a7c', '#56625a', 'iron', '#8a4a30', '#4a0808', '#cfc8b0'],   // edificio: cassa d'obitorio arrugginita
  ['wood', '#5a3038', '#3a1c22', 'iron', '#e0b850', '#8a0818', '#f0ead8'],   // castello: gotico con oro
  ['wood', '#6c7c48', '#48562e', 'wood', '#384222', '#2c3c0c', '#c8c890'],   // palude: legno marcio e radici
  ['iron', '#d0aa18', '#2c2a1e', 'iron', '#282418', '#2c8010', '#b8e070'],   // fabbrica: fusto tossico
  ['iron', '#8892a2', '#4c5462', 'iron', '#2c3038', '#40080c', '#dce1e8']];  // stazione: contenitore stagno violato
function t3MChest(B, f) {
  const [k, c1, c2, bk, bc, lin, th] = T3CHEST[f] || T3CHEST[0], R = B.R, W = 0.46, D = 0.3, H = 0.2;
  B.box(k, [W, 0.03, D], [0, 0.015, 0], c2);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) { B.box(k, [W, H / 3 - 0.004, 0.028], [0, H / 6 + i * H / 3, s * (D / 2 - 0.014)], i % 2 ? c2 : c1); B.box(k, [0.028, H / 3 - 0.004, D - 0.056], [s * (W / 2 - 0.014), H / 6 + i * H / 3, 0], i % 2 ? c1 : c2); }
    B.box('flesh', [W - 0.06, H - 0.03, 0.006], [0, H / 2 + 0.012, s * (D / 2 - 0.032)], lin, { ao: false });
    B.box(bk, [0.038, H + 0.006, D + 0.014], [s * 0.15, H / 2, 0], bc);
    for (const z of [-1, 1]) { B.box(bk, [0.042, H + 0.012, 0.042], [s * (W / 2 - 0.012), H / 2, z * (D / 2 - 0.012)], bc); B.sph(bk, 0.016, [s * (W / 2 - 0.012), H + 0.008, z * (D / 2 - 0.012)], bc, { w: 8, h: 6 }); }
  }
  B.box('flesh', [W - 0.06, 0.012, D - 0.06], [0, 0.036, 0], lin, { ao: false });
  for (let i = 0; i < 11; i++) { const x = -0.19 + i * 0.038, l = 0.028 + R() * 0.028; if (Math.abs(x) > 0.04) B.cone('bone', [0.009, l, 6], [x, H + l / 2 - 0.004, D / 2 - 0.02], th, { r: [-0.12, 0, (R() - 0.5) * 0.35] }); B.cone('bone', [0.007, l * 0.7, 5], [x, H + l * 0.35, -D / 2 + 0.045], th); }
  B.skull([-0.09, 0.085, 0.02], 0.9, [0.2, 0.7, 0.25], { jaw: 0.6 }); B.bone([0.02, 0.05, -0.05], [0.17, 0.09, 0.07]); B.bone([0.12, 0.05, 0.06], [0.0, 0.07, -0.07]);
  B.box(bk, [0.075, 0.085, 0.012], [0, 0.135, D / 2 + 0.01], bc); B.skull([0, 0.14, D / 2 + 0.022], 0.4, [0, 0, 0], { jaw: 0.5 });
  B.dec(2, 0.1, 0.16, [-0.08, 0.1, D / 2 + 0.0018]); B.dec(0, 0.1, 0.1, [0.09, 0.09, D / 2 + 0.0018]); B.dec(5, 0.5, 0.5, [0, 0.003, 0.2], [-1.5708, 0, 0]);
  if (f === 1) { B.box('flesh', [0.022, 0.075, 0.004], [-0.085, 0.11, D / 2 + 0.004], '#a01010'); B.box('flesh', [0.07, 0.022, 0.004], [-0.085, 0.11, D / 2 + 0.005], '#a01010'); }
  if (f === 3) { for (let i = 0; i < 6; i++) { const x = -0.2 + i * 0.08; B.bone([x, 0, D / 2 + 0.03 + R() * 0.03], [x + (R() - 0.5) * 0.12, 0.07 + R() * 0.12, D / 2 + 0.005]); B.sph('glow', 0.008 + R() * 0.008, [x + 0.03, 0.02 + R() * 0.08, D / 2 + 0.012], '#70c040', { w: 7, h: 5 }); } }
  if (f === 4) { for (let i = 0; i < 6; i++) B.box('iron', [0.022, H * 1.05, 0.003], [-0.2 + i * 0.08, H / 2, D / 2 + 0.003], '#181610', { r: [0, 0, -0.6] }); B.box('glow', [W - 0.08, 0.012, D - 0.08], [0, 0.048, 0], '#60d820', { ao: false }); }
  if (f === 5) { for (let i = 0; i < 4; i++) B.sph('glow', 0.008, [-0.2 + i * 0.022, 0.17, D / 2 + 0.008], i < 3 ? '#ff2818' : '#30ff70', { w: 6, h: 5 }); for (const s of [-1, 1]) B.tor('iron', [0.035, 0.007, 6, 12], [s * (W / 2 + 0.012), 0.11, 0], '#9098a8', { r: [0, 1.5708, 0] }); }
}
function t3MChestLid(B, f) {
  const [k, c1, c2, bk, bc, lin, th] = T3CHEST[f] || T3CHEST[0], R = B.R, W = 0.46, D = 0.3;
  const arc = (key, x, w, t, rz, ry, c, c0) => { for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * Math.PI, ang = Math.atan2(Math.cos(a) * ry, Math.sin(a) * rz); B.box(key, [w, t, Math.PI * (rz + ry) / 18 * 1.1], [x, Math.sin(a) * ry + 0.006, D / 2 - Math.cos(a) * rz], i % 2 && c0 ? c0 : c, { r: [-ang, 0, 0], ao: false }); } };
  arc(k, 0, W - 0.02, 0.018, 0.143, 0.1, c1, c2); arc('flesh', 0, W - 0.06, 0.005, 0.126, 0.083, lin);
  for (const s of [-1, 1]) {
    arc(bk, s * 0.15, 0.04, 0.012, 0.152, 0.11, bc);
    for (let i = 0; i < 5; i++) { const y = (i + 0.5) * 0.02, z = 0.143 * Math.sqrt(1 - (y / 0.103) ** 2); B.box(k, [0.02, 0.021, z * 2], [s * (W / 2 - 0.018), y + 0.004, D / 2], c2); }
    B.box(k, [W, 0.022, 0.026], [0, 0.011, D / 2 + s * (D / 2 - 0.013)], c2);
  }
  for (let i = 0; i < 12; i++) { const x = -0.2 + i * 0.036, l = 0.03 + R() * 0.035; B.cone('bone', [0.009, l, 6], [x, -l / 2 + 0.004, D - 0.022], th, { r: [Math.PI + 0.1, 0, (R() - 0.5) * 0.35] }); }
  for (let i = 0; i < 3; i++) B.bone([-0.12 + i * 0.12, 0.075, D / 2 + 0.02], [-0.1 + i * 0.12 + (R() - 0.5) * 0.06, -0.01, D / 2 + 0.07]);
  B.sph('bone', 0.028, [0, 0.11, D / 2 + 0.04], '#e8e0d0', { w: 10, h: 8 }); B.sph('glow', 0.013, [0, 0.118, D / 2 + 0.064], f === 3 ? '#c8e020' : f === 5 ? '#ff2010' : f === 4 ? '#60ff20' : '#e06010', { w: 8, h: 6 }); B.tor(bk, [0.03, 0.007, 6, 14], [0, 0.114, D / 2 + 0.052], bc, { r: [-0.5, 0, 0] });
  if (f === 2) for (const s of [-1, 1]) { B.cone('iron', [0.022, 0.09, 7], [s * 0.21, 0.12, D / 2], '#e0b850', { r: [0, 0, -s * 0.6] }); B.cone('iron', [0.012, 0.06, 6], [s * 0.15, 0.13, D / 2 + 0.07], '#e0b850', { r: [0.7, 0, 0] }); }
  B.dec(0, 0.1, 0.1, [-0.12, -0.003, D / 2 - 0.05], [1.5708, 0, 0]);
}

// barile con sangue e un morto che si aggrappa al bordo
function t3MBarrel(B) {
  const P = [[0.125, 0], [0.15, 0.07], [0.172, 0.2], [0.157, 0.33], [0.136, 0.4]];
  B.lat('wood', P, [0, 0, 0], '#d0b896', { w: 12, st: 12 }); B.lat('wood', P.map(a => [a[0] - 0.012, a[1]]).reverse(), [0, 0, 0], '#6a5440', { w: 12, ao: false });
  for (const [y, r] of [[0.075, 0.152], [0.2, 0.176], [0.33, 0.16]]) B.tor('iron', [r, 0.011, 4, 14], [0, y, 0], '#b09888', { r: [1.5708, 0, 0] });
  B.tor('wood', [0.136, 0.012, 4, 12], [0, 0.4, 0], '#bca486', { r: [1.5708, 0, 0] });
  B.cyl('flesh', [0.13, 0.13, 0.006, 12], [0, 0.352, 0], '#5e0a10', { ao: false });   // liquido rosso
  B.skull([0.02, 0.375, 0.01], 0.8, [0.3, 0.9, 0.1]);
  B.seg('flesh', [-0.06, 0.35, 0], [-0.135, 0.41, 0], 0.02, 0.017, '#a09484', 6); B.hand([-0.146, 0.412, 0], [0, -1.5708, 0], 'flesh', '#a89c8a');
  B.cyl('iron', [0.01, 0.012, 0.04, 6], [0, 0.1, 0.17], '#8a7a70', { r: [1.5708, 0, 0] });
  B.dec(2, 0.1, 0.22, [0.02, 0.23, 0.176]); B.dec(5, 0.55, 0.55, [0.03, 0.003, 0.04], [-1.5708, 0, 0]);
}

// mucchio d'ossa: teschi, femori, costole, vertebre e denti sparsi su una pozza di sangue
function t3MBones(B, v) {
  const R = B.R, P = () => [(R() - 0.5) * 0.46, (R() - 0.5) * 0.46];
  B.dec(5, 0.56, 0.56, [0, 0.002, 0], [-1.5708, 0, 0]);
  for (let i = 0; i < 6; i++) { const [x, z] = P(), a = R() * 6.28, L = 0.09 + R() * 0.08; B.bone([x, 0.012, z], [x + Math.cos(a) * L, 0.012 + R() * 0.02, z + Math.sin(a) * L]); }
  for (let i = 0; i < 3 + (v === 0 ? 1 : 0); i++) { const [x, z] = P(); B.skull([x, 0.055, z], 0.8 + R() * 0.3, [(R() - 0.5) * 1.2, R() * 6.28, (R() - 0.5) * 1.4], { jaw: R() * 0.5, c: i % 2 ? '#d8cbb0' : '#e6dbbd' }); }
  { const [x, z] = P(); B.ribs([x * 0.5, 0.06, z * 0.5], [1.2 + v * 0.3, v, 0.3], 4, 0.06); }
  { const [x, z] = P(); for (let k = 0; k < 7; k++) B.box('bone', [0.016, 0.012, 0.018], [x + k * 0.02, 0.01, z + Math.sin(k) * 0.01], '#e2d6b6', { r: [0, k * 0.2, 0] }); }
  for (let i = 0; i < 10; i++) { const [x, z] = P(); B.box('bone', [0.006, 0.01, 0.005], [x, 0.006, z], '#efe6cc', { r: [0, R() * 6, 0] }); }
  { const [x, z] = P(); B.hand([x, 0.012, z], [0, R() * 6, 0], 'bone', '#d8ccb0'); }
}

// urna funeraria con teschio in rilievo, coperchio scostato, candele e cenere
function t3MUrn(B) {
  const ST = '#b0a090';
  B.dec(5, 0.4, 0.4, [0, 0.002, 0.02], [-1.5708, 0, 0]);
  B.lat('stone', [[0.06, 0], [0.095, 0.05], [0.112, 0.14], [0.1, 0.24], [0.065, 0.3], [0.068, 0.335], [0.082, 0.358]], [0, 0, 0], ST, { w: 12 });
  B.tor('stone', [0.075, 0.008, 4, 12], [0, 0.358, 0], ST, { r: [1.5708, 0, 0] }); B.cyl('stone', [0.063, 0.063, 0.004, 12], [0, 0.352, 0], '#040201', { ao: false });
  for (const sx of [-1, 1]) B.tor('stone', [0.045, 0.011, 5, 10, 3.1416], [sx * 0.1, 0.2, 0], '#a09080', { r: [0, 0, sx * -1.5708] });
  B.skull([0, 0.17, 0.103], 0.55, [0, 0, 0]); B.box('stone', [0.003, 0.09, 0.003], [0.04, 0.17, 0.104], '#1a1410', { r: [0.1, 0, 0.4] });
  B.sph('stone', [0.08, 0.032, 0.08], [0.075, 0.372, 0.045], '#a89888', { w: 10, h: 5, r: [0, 0, 0.3] });
  B.cyl('bone', [0.025, 0.025, 0.005, 8], [-0.04, 0.36, -0.02], '#e0d4b4'); B.candle([-0.04, 0.362, -0.02], 0.05); B.candle([-0.065, 0.36, 0.03], 0.035, true);
  B.sph('stone', [0.1, 0.012, 0.1], [0.1, 0.006, 0.08], '#6a645c', { w: 8, h: 3 }); B.bone([0.12, 0.012, 0.1], [0.2, 0.012, 0.15]);
  for (let i = 0; i < 5; i++) B.box('bone', [0.007, 0.011, 0.006], [0.05 + i * 0.03, 0.007, 0.16 - (i % 2) * 0.05], '#efe6cc', { r: [0, i * 1.3, 0] });
}

// rastrelliera: telaio con teschi sui montanti, catene e manette, sangue; poi le armi di ogni modello
function t3MRack(B, n) {
  const W = '#8a7058', Wd = '#6a5240';
  for (const sx of [-1, 1]) { B.box('wood', [0.06, 0.04, 0.24], [sx * 0.24, 0.02, 0], Wd); B.box('wood', [0.046, 0.64, 0.046], [sx * 0.24, 0.35, 0], W, { sw: true }); B.skull([sx * 0.24, 0.72, 0], 0.55, [0, sx * -0.5, 0]); }
  B.box('wood', [0.56, 0.04, 0.05], [0, 0.62, 0], W); B.box('wood', [0.5, 0.03, 0.04], [0, 0.4, 0.035], Wd); B.box('wood', [0.5, 0.03, 0.04], [0, 0.16, 0.035], Wd);
  for (const sx of [-1, 1]) for (const y of [0.4, 0.16]) B.box('flesh', [0.052, 0.02, 0.052], [sx * 0.24, y, 0.02], '#3a2418');
  B.chain([0.17, 0.6, 0.03], [0.17, 0.46, 0.03], 5); B.tor('iron', [0.022, 0.006, 4, 8], [0.17, 0.43, 0.03], '#9a8a7e', { r: [0, 1.5708, 0] });
  B.dec(2, 0.2, 0.2, [-0.12, 0.54, 0.0285]);
  if (n === 'weaponRack') { B.sword(-0.17, 0.3, 0.012, 0.4, 0.05, true); B.sword(-0.09, 0.27, 0.012, 0.36, -0.03); B.mace(0, 0.1, 0.012, 0.42, 0.02); B.axe(0.08, 0.1, 0.012, 0.42, -0.04); B.spear(0.17, 0.1, 0.012, 0.6, 0.06, false); }
  else if (n === 'rackAxes') { for (const [x, L, rz] of [[-0.18, 0.42, 0.05], [-0.09, 0.4, -0.04], [0, 0.44, 0.03], [0.09, 0.38, -0.05]]) B.axe(x, 0.1, 0.012, L, rz); B.skull([0.19, 0.2, 0.07], 0.8, [0.2, 0.4, 0.2], { jaw: 0.3 }); B.axe(0.19, 0.2, 0.07, 0.26, 0.45); }
  else if (n === 'rackPolearms') { B.spear(-0.18, 0.08, 0.012, 0.72, 0.04, true); B.spear(-0.09, 0.08, 0.012, 0.68, -0.03, false); B.axe(0, 0.08, 0.012, 0.7, 0.02); B.spear(0.09, 0.08, 0.012, 0.66, -0.04, true); B.spear(0.18, 0.08, 0.012, 0.6, 0.05, false); }
  else if (n === 'rackSwords') { for (const [x, y, L, rz, bl] of [[-0.18, 0.3, 0.42, 0.04, 1], [-0.09, 0.28, 0.4, -0.03, 0], [0, 0.3, 0.2, 0.02, 1], [0.09, 0.27, 0.36, 0.05, 0], [0.18, 0.3, 0.42, -0.04, 1]]) B.sword(x, y, 0.012, L, rz, bl); }
  else { B.shield(-0.12, 0.28, 0.032, 0.115, 0.1, 0); B.shield(0.12, 0.28, 0.032, 0.115, -0.1, 1); B.shield(0, 0.5, 0.04, 0.095, 0.05, 2); }
}

// armature sullo stand: pezzi di ferro arrugginito su cadaveri, scheletri e ragnatele
function t3Armor(B, n) {
  const R = B.R, IR = '#c89a78', IR2 = '#b08a6c', IR3 = '#94785f', WD = '#8e7258', BONE = '#e2d6b6';
  const stand = () => {
    B.cyl('wood', [0.17, 0.19, 0.035, 10], [0, 0.0175, 0], '#8a7058'); B.box('wood', [0.04, 0.64, 0.04], [0, 0.35, -0.012], WD, { sw: true });
    B.box('wood', [0.36, 0.03, 0.035], [0, 0.61, -0.012], WD); B.box('wood', [0.2, 0.026, 0.03], [0, 0.33, -0.012], WD);
  };
  const helm = (y) => {   // elmo chiuso con la feritoia nera; sotto si vede la mandibola
    B.cyl('iron', [0.07, 0.076, 0.15, 12], [0, y, 0], IR2); B.sph('iron', [0.07, 0.045, 0.07], [0, y + 0.072, 0], IR, { w: 12, h: 6 }); B.tor('iron', [0.074, 0.006, 4, 12], [0, y - 0.074, 0], IR3, { r: [1.5708, 0, 0] });
    B.box('iron', [0.088, 0.013, 0.012], [0, y + 0.012, 0.068], '#0a0604'); B.box('iron', [0.012, 0.08, 0.012], [0, y - 0.016, 0.071], '#0a0604');
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) B.box('iron', [0.007, 0.007, 0.01], [sx * 0.03, y - 0.035 - i * 0.017, 0.073], '#0a0604');
    B.box('bone', [0.05, 0.02, 0.04], [0, y - 0.095, 0.03], BONE); for (let i = -2; i <= 2; i++) B.box('bone', [0.0075, 0.011, 0.006], [i * 0.0095, y - 0.086, 0.052], '#efe6cc');
  };
  const gorget = () => B.cyl('iron', [0.05, 0.058, 0.05, 10], [0, 0.69, 0], IR3);
  const belt = () => {
    for (const [y, w] of [[0.385, 0.25], [0.36, 0.265], [0.335, 0.27]]) B.box('iron', [w, 0.03, 0.17], [0, y, 0], IR2);
    B.box('flesh', [0.27, 0.022, 0.175], [0, 0.405, 0], '#3a2418'); B.box('iron', [0.04, 0.03, 0.01], [0, 0.405, 0.09], '#a89868');
  };
  const torso = (k) => {
    if (k === 'plate') { B.sph('iron', [0.135, 0.17, 0.085], [0, 0.5, 0.012], IR, { w: 12, h: 8 }); B.sph('iron', [0.125, 0.165, 0.075], [0, 0.5, -0.045], IR3, { w: 12, h: 8 }); B.box('iron', [0.012, 0.28, 0.02], [0, 0.5, 0.092], IR); belt(); }
    else if (k === 'half') {   // mezza corazza: dall'altra parte si vedono costole e cuore
      B.sph('iron', [0.125, 0.165, 0.075], [0, 0.5, -0.045], IR3, { w: 12, h: 8 }); B.sph('iron', [0.07, 0.17, 0.085], [-0.07, 0.5, 0.012], IR, { w: 10, h: 8 });
      B.ribs([0, 0.4, 0], [0, 0, 0], 5, 0.1); B.sph('flesh', [0.032, 0.04, 0.03], [0.025, 0.5, 0.02], '#8a2a32', { w: 7, h: 6 }); belt();
    } else { B.ribs([0, 0.39, 0], [0, 0, 0], 6, 0.105); B.sph('flesh', [0.05, 0.06, 0.035], [0, 0.5, -0.02], '#5a1a22', { w: 7, h: 6 }); B.box('bone', [0.12, 0.03, 0.06], [0, 0.34, 0], BONE); }
  };
  const pauld = (spk, only) => {
    for (const sx of [-1, 1]) {
      if (only && sx !== only) continue;
      B.sph('iron', [0.078, 0.056, 0.078], [sx * 0.165, 0.63, 0], IR, { w: 10, h: 6 });
      for (let i = 0; i < 3; i++) B.box('iron', [0.15 - i * 0.012, 0.016, 0.1 - i * 0.008], [sx * (0.17 + i * 0.004), 0.605 - i * 0.02, 0], i % 2 ? IR3 : IR2, { r: [0, 0, sx * -0.3] });
      if (spk) B.cone('iron', [0.016, 0.07, 6], [sx * 0.175, 0.69, 0], IR3, { r: [0, 0, sx * -0.25] });
    }
  };
  const arm = (sx, k) => {
    const s = [sx * 0.17, 0.62, 0], e = [sx * 0.2, 0.5, 0.02], w = [sx * 0.19, 0.38, 0.05];
    if (k === 'plate') { B.seg('iron', s, e, 0.032, 0.028, IR2, 8); B.sph('iron', 0.03, e, IR, { w: 7, h: 5 }); B.seg('iron', e, w, 0.028, 0.025, IR3, 8); B.box('iron', [0.042, 0.04, 0.046], [w[0], w[1] - 0.02, w[2]], IR2); }
    else { B.bone(s, e, BONE, 0.009); B.bone(e, w, BONE, 0.008); B.hand([w[0], w[1] - 0.01, w[2] + 0.005], [1.4, 0, 0], 'bone', BONE); }
  };
  const legs = (k) => {
    for (const sx of [-1, 1]) {
      const h = [sx * 0.06, 0.34, 0], kn = [sx * 0.06, 0.2, 0.01], an = [sx * 0.06, 0.06, 0.012];
      if (k === 'greave') { B.seg('iron', h, kn, 0.046, 0.04, IR2, 8); B.sph('iron', [0.045, 0.04, 0.045], kn, IR, { w: 7, h: 5 }); B.seg('iron', kn, an, 0.04, 0.034, IR3, 8); B.box('iron', [0.064, 0.035, 0.11], [sx * 0.06, 0.05, 0.035], IR2); }
      else { B.bone(h, kn, BONE, 0.013); B.bone(kn, an, BONE, 0.011); B.box('bone', [0.045, 0.014, 0.085], [sx * 0.06, 0.042, 0.03], BONE); }
    }
  };
  stand();
  if (n === 'armorRusty') { legs('greave'); torso('plate'); pauld(false); gorget(); arm(-1, 'plate'); arm(1, 'plate'); helm(0.76); B.dec(2, 0.11, 0.17, [0, 0.46, 0.0995]); B.dec(0, 0.09, 0.09, [-0.06, 0.53, 0.0985]); }
  else if (n === 'armorShield') {
    legs('greave'); torso('plate'); pauld(false); gorget(); arm(1, 'plate'); arm(-1, 'plate'); helm(0.76);
    for (const sx of [-1, 1]) B.cone('bone', [0.018, 0.1, 6], [sx * 0.08, 0.83, 0], '#d8ccb0', { r: [0, 0, sx * -0.9] });
    B.shield(-0.21, 0.46, 0.07, 0.12, 0.15, 0); B.sword(0.19, 0.33, 0.06, 0.28, 3.0916, true);
  } else if (n === 'armorHalberd') {
    legs('greave'); torso('plate'); pauld(false); gorget(); arm(-1, 'plate'); arm(1, 'plate'); helm(0.76);
    B.axe(0.215, 0.02, 0.05, 0.78, 0); B.skull([0.215, 0.85, 0.05], 0.65, [0.2, 0.5, 0.1], { jaw: 0.5, c: '#cbbd9c' }); B.dec(2, 0.11, 0.17, [0.03, 0.46, 0.0995]);
  } else if (n === 'armorTabard') {
    legs('greave'); torso('plate'); pauld(false); gorget(); arm(-1, 'plate'); arm(1, 'plate');
    B.sph('flesh', [0.085, 0.09, 0.085], [0, 0.775, -0.012], '#34241e', { w: 10, h: 8 }); B.skull([0, 0.77, 0.02], 1.05, [0, 0, 0], { jaw: 0.25 });
    B.box('flesh', [0.17, 0.3, 0.012], [0, 0.47, 0.104], '#5e2a26');
    for (let i = -2; i <= 2; i++) { const L = 0.06 + R() * 0.1; B.box('flesh', [0.032, L, 0.01], [i * 0.034, 0.32 - L / 2, 0.104], '#5e2a26', { r: [0, 0, (R() - 0.5) * 0.15] }); }
    B.dec(3, 0.11, 0.11, [0, 0.5, 0.1105]); B.dec(2, 0.12, 0.16, [0.02, 0.4, 0.1108]);
  } else if (n === 'armorPartial') {
    legs('bone'); torso('half'); pauld(false, -1); arm(-1, 'plate'); arm(1, 'bone'); B.skull([0, 0.76, 0], 1, [0.1, 0, 0.1], { jaw: 0.5 });
    B.guts([0.03, 0.44, 0.07], [-0.04, 0.3, 0.075], 9, 0.018); B.dec(5, 0.6, 0.6, [0, 0.003, 0.1], [-1.5708, 0, 0]);
  } else if (n === 'armorLegs') {
    legs('greave'); B.box('iron', [0.25, 0.03, 0.17], [0, 0.335, 0], IR2); B.box('flesh', [0.24, 0.03, 0.1], [0, 0.358, 0], '#3a2418');
    B.cone('wood', [0.02, 0.08, 5], [0, 0.7, -0.012], WD); B.skull([0, 0.77, -0.012], 0.9, [0, 0.3, 0], { c: '#cbbd9c', jaw: 0.15 });
    arm(1, 'plate'); B.chain([-0.17, 0.6, -0.012], [-0.17, 0.4, -0.012], 8); B.tor('iron', [0.022, 0.006, 4, 8], [-0.17, 0.375, -0.012], '#9a8a7e', { r: [0, 1.5708, 0] });
    B.dec(5, 0.6, 0.6, [0, 0.003, 0.05], [-1.5708, 0, 0]);
  } else if (n === 'armorShoulders') {
    pauld(true); B.skull([0, 0.77, 0], 1.05, [0, 0, 0], { jaw: 0.1 });
    for (let i = 0; i < 5; i++) { const L = 0.16 + R() * 0.14; B.box('flesh', [0.05, L, 0.012], [(i - 2) * 0.06, 0.6 - L / 2, 0.06], '#4a2a24', { r: [0, 0, (R() - 0.5) * 0.12] }); }
    B.chain([-0.17, 0.58, 0.09], [0.17, 0.58, 0.09], 10); B.skull([0, 0.5, 0.1], 0.45, [0, 0, 0]);
  } else if (n === 'armorBreast') {
    torso('half'); B.skull([0, 0.76, 0], 1, [0, 0, 0], { jaw: 0.7 }); arm(-1, 'plate'); B.dec(2, 0.11, 0.17, [-0.07, 0.46, 0.0995]); B.dec(5, 0.5, 0.5, [0, 0.003, 0.08], [-1.5708, 0, 0]);
  } else if (n === 'armorEmpty') {
    B.seg('wood', [0.08, 0.6, -0.012], [0.08, 0.46, 0], 0.005, 0.005, '#a8946a', 5); B.tor('wood', [0.03, 0.005, 4, 10], [0.08, 0.43, 0], '#a8946a'); B.sph('wood', 0.012, [0.08, 0.46, 0], '#a8946a', { w: 6, h: 5 });
    B.dec(0, 0.07, 0.07, [0, 0.45, 0.0085]); B.dec(0, 0.06, 0.06, [0.005, 0.3, 0.0085]); B.dec(5, 0.6, 0.6, [0.04, 0.003, 0.1], [-1.5708, 0, 0]);
    for (let i = 0; i < 9; i++) B.box('bone', [0.007, 0.011, 0.006], [(R() - 0.5) * 0.4, 0.007, (R() - 0.5) * 0.4 + 0.1], '#efe6cc', { r: [0, R() * 6, 0] });
  } else if (n === 'armorWeb') {
    B.sph('bone', [0.1, 0.19, 0.09], [0, 0.47, 0], '#d8d4c8', { w: 10, h: 8 });
    for (let i = 0; i < 6; i++) { const y = 0.34 + i * 0.05, r = 0.1 * Math.sqrt(Math.max(0.05, 1 - Math.pow((y - 0.47) / 0.19, 2))) + 0.004; B.tor('bone', [r, 0.004, 4, 12], [0, y, 0], '#c8c4b6', { r: [1.5708 + 0.15 * (i % 2 ? 1 : -1), 0, 0], s: [1, 0.9, 1] }); }
    B.skull([0, 0.7, 0.015], 0.95, [0.2, 0, 0.1], { jaw: 0.2 });
    for (const [a, b] of [[[-0.17, 0.6, -0.01], [-0.07, 0.5, 0.04]], [[0.17, 0.6, -0.01], [0.07, 0.5, 0.04]], [[-0.15, 0.04, 0.1], [-0.07, 0.38, 0.05]], [[0.15, 0.04, 0.1], [0.07, 0.38, 0.05]]]) B.seg('bone', a, b, 0.002, 0.002, '#e8e8e0', 4);
    B.dec(6, 0.3, 0.3, [-0.03, 0.46, 0.0955]); B.add('decal', new THREE.PlaneGeometry(0.3, 0.3), [0.03, 0.46, 0.0965], '#ffffff', { dc: 6, ao: false, s: [-1, 1, 1] });
  } else {   // armorBroken: stand spezzato e rovesciato, pezzi sparsi sul pavimento
    B.dec(5, 0.6, 0.6, [0, 0.003, 0.05], [-1.5708, 0, 0]);
    B.seg('wood', [-0.2, 0.04, 0.15], [0.18, 0.06, 0.28], 0.02, 0.02, WD, 6); B.box('wood', [0.3, 0.03, 0.035], [-0.05, 0.025, -0.18], WD, { r: [0, 0.5, 0.1] });
    B.cyl('iron', [0.07, 0.076, 0.15, 12], [0.2, 0.08, -0.1], IR2, { r: [1.5708, 0.5, 0] }); B.skull([0.06, 0.05, -0.12], 0.9, [1.2, 0.8, 0.3], { jaw: 0.4 });
    B.sph('iron', [0.135, 0.17, 0.085], [-0.14, 0.07, -0.08], IR, { w: 10, h: 8, r: [1.3, 0.2, 0.3] }); B.bone([0.0, 0.012, 0.0], [0.14, 0.012, 0.12]); B.hand([-0.1, 0.01, 0.1], [0, 0.9, 0], 'bone', BONE);
  }
}

// lampadario: anello di ferro con candele, teschio appeso e catene (si appende al soffitto, y = 1)
function t3MChand(B) {
  B.chain([0, 0.88, 0], [0, 1, 0], 4, '#6a625c'); B.chain([0, 0.88, 0], [0, 0.72, 0], 7, '#6a625c');
  B.tor('iron', [0.18, 0.012, 5, 18], [0, 0.78, 0], '#8a7a70', { r: [1.5708, 0, 0] });
  for (let i = 0; i < 6; i++) { const a = i * 1.0472, x = Math.cos(a) * 0.18, z = Math.sin(a) * 0.18; B.seg('iron', [x, 0.78, z], [0, 0.88, 0], 0.004, 0.004, '#7a6a60', 4); B.candle([x, 0.79, z], 0.055); }
  B.skull([0, 0.66, 0], 0.7, [0, 0.4, 0], { jaw: 0.3 });
}

function t3PropBuild(B, n, v) {
  if (/^armor/.test(n)) t3Armor(B, n);
  else if (/^rack|^weaponRack/.test(n)) t3MRack(B, n);
  else if (n === 'barrel') t3MBarrel(B);
  else if (n === 'urn') t3MUrn(B);
  else if (n === 'bones') t3MBones(B, v);
  else if (n === 'chest') t3MChest(B, vr);
  else t3MCrate(B, v);
}

function t3Props(q) {   // oggetti di scena horror: armature, rastrelliere, casse, barili, bauli, ossa, urne
  const g = new THREE.Group(), n = q.type === 'deco' ? DECOR[0][q.k].n : q.type, hs = Math.abs(Math.floor(q.x * 7.3 + q.y * 11.1));
  if (n === 'xbarrel') {
    for (const [geo, c, y] of [[new THREE.CylinderGeometry(0.17, 0.17, 0.5, 10), '#8a2418', 0.25], [new THREE.CylinderGeometry(0.175, 0.175, 0.05, 10), '#e0b020', 0.3]]) { const o = new THREE.Mesh(geo, t3Mat(c)); o.position.y = y; g.add(o); }
  } else {
    const vr = n === 'crate' ? hs % 4 : n === 'bones' ? hs % 3 : n === 'chest' ? curFloor : 0;   // variante stabile per ogni oggetto
    for (const p of t3PropGeo(n + '#' + vr, B => t3PropBuild(B, n, vr))) g.add(new THREE.Mesh(p.g, p.m));
    g.userData.brk = n + '#' + vr; g.userData.nm = n;   // serve a spezzarlo quando viene distrutto
    if (n === 'chest') {   // il coperchio ruota sulla cerniera sul retro (t3Sync lo apre)
      const lid = new THREE.Group(); lid.position.set(0, 0.2, -0.15);
      for (const p of t3PropGeo('chestLid' + curFloor, (B) => t3MChestLid(B, curFloor), 0.2)) lid.add(new THREE.Mesh(p.g, p.m));
      g.add(lid); g.userData.lid = lid;
    }
  }
  if (q.flip) g.rotation.y = Math.PI; g.rotation.y += (q.x * 7.3 + q.y * 3.1) % 1.2;
  return g;
}

// =====================================================================================================================
// RACCOGLIBILI 3D: medikit, munizioni (una cassetta per ogni arma), armi e armature (cuoio, ferro, oro, rubino)
// =====================================================================================================================
function t3PickModel(B, key) {
  const bottle = (x, y, z, s, r, fl, lb) => B.in([x, y, z], r, [s, s, s], () => {   // bottiglia molotov: straccio nel collo, fiamma, etichetta col teschio
    B.lat('stone', [[0.001, -0.09], [0.04, -0.09], [0.048, -0.075], [0.05, 0], [0.045, 0.03], [0.022, 0.06], [0.016, 0.075], [0.017, 0.1], [0.001, 0.1]], [0, 0, 0], '#4a9a50', { w: 10 });
    B.cyl('flesh', [0.017, 0.015, 0.045, 6], [0, 0.11, 0], '#eadfc0');
    if (lb) B.skull([0, -0.02, 0.05], 0.3, [0, 0, 0]);
    if (fl) { B.cone('flame', [0.014, 0.05, 6], [0, 0.16, 0], '#ff9a20', { ao: false }); B.cone('flame', [0.007, 0.03, 5], [0, 0.155, 0], '#fff0b0', { ao: false }); }
  });
  const gren = (x, y, z, s) => B.in([x, y, z], null, [s, s, s], () => {   // granata a ananas con spoletta, leva e anello
    B.sph('iron', [0.05, 0.058, 0.05], [0, 0, 0], '#7a8a5a', { w: 10, h: 8 });
    for (const yy of [-0.03, 0, 0.03]) B.tor('iron', [0.05 * Math.sqrt(1 - Math.pow(yy / 0.058, 2)) + 0.002, 0.004, 4, 12], [0, yy, 0], '#5a6a40', { r: [1.5708, 0, 0] });
    B.cyl('iron', [0.014, 0.016, 0.03, 8], [0, 0.065, 0], '#8a8a82'); B.box('iron', [0.012, 0.05, 0.004], [0.02, 0.055, 0], '#9a9a92', { r: [0, 0, -0.15] }); B.tor('iron', [0.014, 0.003, 4, 8], [0.032, 0.07, 0], '#c8c8c0');
  });
  const ammoBox = (w) => {   // cassetta di legno con fasce di ferro e, sopra, le munizioni dell'arma
    B.box('wood', [0.17, 0.09, 0.11], [0, -0.03, 0], '#c8b090'); B.box('wood', [0.15, 0.004, 0.09], [0, 0.0155, 0], '#120a05', { ao: false });
    for (const sx of [-1, 1]) B.box('iron', [0.012, 0.094, 0.114], [sx * 0.06, -0.03, 0], '#a08a7a');
    B.dec(2, 0.05, 0.08, [0.03, -0.03, 0.0556]);
    if (w === 1) { for (const x of [-0.05, 0, 0.05]) for (const z of [-0.025, 0.025]) { B.cyl('flesh', [0.011, 0.011, 0.045, 7], [x, 0.036, z], '#b8402a'); B.cyl('iron', [0.0115, 0.0115, 0.012, 7], [x, 0.016, z], '#e0b040'); } }
    else if (w === 2) { for (const z of [-0.03, 0, 0.03]) { B.box('iron', [0.032, 0.075, 0.014], [0, 0.045, z], '#4a4a50', { r: [0, 0, 0.1] }); B.box('iron', [0.02, 0.012, 0.01], [0.007, 0.088, z], '#e0b040'); } }
    else if (w === 3) { for (const z of [-0.026, 0.026]) { B.cyl('iron', [0.018, 0.018, 0.2, 8], [0, 0.04, z], '#7a8a62', { r: [0, 0, 1.5708] }); B.cone('iron', [0.018, 0.045, 8], [0.12, 0.04, z], '#b8402a', { r: [0, 0, -1.5708] }); B.box('iron', [0.025, 0.036, 0.003], [-0.09, 0.04, z], '#5a6a48'); B.box('iron', [0.025, 0.003, 0.036], [-0.09, 0.04, z], '#5a6a48'); } }
    else if (w === 4) { bottle(-0.04, 0.06, 0, 0.7, null, true, true); bottle(0.04, 0.06, 0.01, 0.7, [0, 0.5, 0], false, false); }
    else if (w === 5) { gren(-0.05, 0.045, 0, 0.7); gren(0.01, 0.045, -0.02, 0.7); gren(0.05, 0.045, 0.03, 0.7); }
    else if (w === 6) { B.box('iron', [0.07, 0.09, 0.035], [-0.03, 0.06, 0], '#b8402a'); B.tor('iron', [0.02, 0.004, 4, 8, 3.1416], [-0.03, 0.105, 0], '#6a6a64'); B.seg('iron', [0, 0.09, 0], [0.035, 0.115, 0], 0.008, 0.006, '#8a8a82', 6); B.box('iron', [0.05, 0.07, 0.03], [0.05, 0.05, 0.015], '#a03828'); }
    else { for (const x of [-0.05, 0, 0.05]) { B.cyl('iron', [0.018, 0.018, 0.012, 8], [x, 0.02, 0], '#3a3a44'); B.cyl('glow', [0.013, 0.013, 0.05, 8], [x, 0.05, 0], '#4dff6a', { ao: false }); B.cyl('iron', [0.018, 0.018, 0.012, 8], [x, 0.08, 0], '#3a3a44'); } }
  };
  const armorModel = (t) => {   // corazza con spallacci: cuoio borchiato, ferro, oro, rubino
    const C = [['flesh', '#b07a45', '#8a5a30'], ['iron', '#d0d8e0', '#98a0a8'], ['iron', '#f4d040', '#c8a020'], ['iron', '#d04058', '#8a0f28']][t], k = C[0], c1 = C[1], c2 = C[2];
    B.sph(k, [0.1, 0.12, 0.06], [0, 0, 0.02], c1, { w: 12, h: 8 }); B.sph(k, [0.095, 0.115, 0.05], [0, 0, -0.04], c2, { w: 12, h: 8 });
    B.box(t >= 2 ? 'glow' : 'iron', [0.01, 0.2, 0.012], [0, 0, 0.078], t === 2 ? '#d8a820' : t === 3 ? '#a01830' : '#a8a8a0', { ao: false });
    B.cyl(k, [0.05, 0.06, 0.04, 10], [0, 0.13, 0], c2);
    for (const sx of [-1, 1]) {
      B.sph(k, [0.06, 0.045, 0.06], [sx * 0.125, 0.095, 0], c1, { w: 10, h: 6 }); B.box(k, [0.1, 0.014, 0.07], [sx * 0.13, 0.065, 0], c2, { r: [0, 0, sx * -0.35] });
      if (t === 3) B.cone('iron', [0.014, 0.06, 6], [sx * 0.14, 0.14, 0], c2, { r: [0, 0, sx * -0.3] });
    }
    for (const [y, w, i] of [[-0.11, 0.2, 0], [-0.14, 0.21, 1], [-0.17, 0.2, 0]]) B.box(k, [w, 0.03, 0.12], [0, y, 0], i ? c2 : c1);
    if (t === 3) B.sph('glow', [0.02, 0.03, 0.01], [0, 0.03, 0.085], '#ff4a68', { ao: false }); else B.skull([0, 0.04, 0.088], 0.42, [0, 0, 0]);
    if (t === 0) for (let i = 0; i < 6; i++) B.sph('iron', 0.006, [(i % 2 ? 1 : -1) * 0.05, 0.08 - Math.floor(i / 2) * 0.05, 0.078], '#a8a8a0', { w: 5, h: 4 });
  };
  const k = String(key);
  if (k === 'med') {   // medikit col crocione rosso e una macchia di sangue
    B.in([0, 0, 0], null, [1.3, 1.3, 1.3], () => {
      B.box('bone', [0.2, 0.13, 0.1], [0, 0, 0], '#f2f2ee'); B.box('iron', [0.05, 0.012, 0.03], [0, 0.071, 0], '#8a8a82'); B.box('iron', [0.012, 0.03, 0.104], [-0.07, 0, 0], '#a8a8a0'); B.box('iron', [0.012, 0.03, 0.104], [0.07, 0, 0], '#a8a8a0');
      for (const z of [-0.0512, 0.0512]) { B.box('glow', [0.1, 0.03, 0.004], [0, 0.005, z], '#d01818', { ao: false }); B.box('glow', [0.03, 0.1, 0.004], [0, 0.005, z], '#d01818', { ao: false }); }
      B.dec(1, 0.08, 0.08, [0.05, -0.03, 0.0525]);
    });
  } else if (k.startsWith('ammo')) B.in([0, -0.02, 0], null, [1.4, 1.4, 1.4], () => ammoBox(+k.slice(4)));
  else if (k.startsWith('arm')) B.in([0, 0, 0], null, [0.85, 0.85, 0.85], () => armorModel(+k.slice(3)));
  else {
    const w = +k, W = (s, dx, dy, f) => B.in([dx * s, dy * s, 0], null, [s, s, s], f);
    if (w === 1) W(0.75, 0.05, 0, () => {   // fucile a canne mozze affiancate
      for (const z of [-0.012, 0.012]) B.cyl('iron', [0.011, 0.011, 0.26, 8], [0.04, 0.01, z], '#8a8880', { r: [0, 0, 1.5708] });
      B.box('iron', [0.26, 0.004, 0.01], [0.04, 0.01, 0], '#6a6a64'); B.box('iron', [0.07, 0.046, 0.04], [-0.1, 0, 0], '#6a6a64');
      B.seg('wood', [-0.13, 0.01, 0], [-0.26, -0.03, 0], 0.018, 0.028, '#b08a60', 6); B.box('iron', [0.012, 0.07, 0.04], [-0.265, -0.03, 0], '#6a6a64', { r: [0, 0, 0.3] });
      B.box('wood', [0.09, 0.03, 0.04], [0.02, -0.022, 0], '#b08a60'); B.tor('iron', [0.016, 0.003, 4, 8, 3.1416], [-0.085, -0.024, 0], '#6a6a64', { r: [0, 0, 3.1416] });
      B.dec(1, 0.07, 0.07, [0.06, 0.0, 0.0262], [0, 0, 0]);
    });
    else if (w === 2) W(0.9, 0.015, 0, () => {   // mitra con caricatore, calcio a filo e impugnatura
      B.box('iron', [0.16, 0.045, 0.036], [0, 0, 0], '#55555a'); B.cyl('iron', [0.008, 0.008, 0.1, 6], [0.13, 0.008, 0], '#6a6a70', { r: [0, 0, 1.5708] }); B.cyl('iron', [0.014, 0.014, 0.07, 8], [0.07, 0.008, 0], '#4a4a50', { r: [0, 0, 1.5708] });
      B.box('iron', [0.008, 0.016, 0.006], [0.17, 0.022, 0], '#8a8a82'); B.box('iron', [0.12, 0.01, 0.02], [0, 0.026, 0], '#6a6a70');
      for (const z of [-0.012, 0.012]) B.seg('iron', [-0.08, 0.01, z], [-0.2, -0.02, z], 0.004, 0.004, '#8a8a82', 5);
      B.box('iron', [0.01, 0.05, 0.036], [-0.2, -0.02, 0], '#6a6a70'); B.box('iron', [0.03, 0.09, 0.024], [0.0, -0.065, 0], '#3a3a40', { r: [0, 0, 0.12] });
      B.seg('wood', [-0.05, -0.02, 0], [-0.07, -0.08, 0], 0.014, 0.012, '#4a3226', 6); B.tor('iron', [0.016, 0.003, 4, 8, 3.1416], [-0.02, -0.024, 0], '#6a6a70', { r: [0, 0, 3.1416] });
    });
    else if (w === 3) W(0.72, 0.02, 0, () => {   // lanciarazzi: tubo, razzo con la punta rossa, svasatura posteriore
      B.cyl('iron', [0.036, 0.036, 0.32, 10], [0, 0, 0], '#7a8a62', { r: [0, 0, 1.5708] }); B.cone('iron', [0.03, 0.08, 8], [0.2, 0, 0], '#b8402a', { r: [0, 0, -1.5708] });
      B.cyl('iron', [0.046, 0.036, 0.05, 10], [-0.18, 0, 0], '#5a6a48', { r: [0, 0, 1.5708] }); B.box('iron', [0.03, 0.08, 0.03], [-0.02, -0.06, 0], '#4a4a50', { r: [0, 0, 0.2] });
      B.box('iron', [0.05, 0.03, 0.02], [0.03, 0.05, 0], '#6a6a64'); B.tor('iron', [0.038, 0.004, 4, 12], [-0.06, 0, 0], '#4a5a3a', { r: [0, 1.5708, 0] }); B.tor('iron', [0.038, 0.004, 4, 12], [0.08, 0, 0], '#4a5a3a', { r: [0, 1.5708, 0] });
    });
    else if (w === 4) W(1.2, 0, -0.05, () => bottle(0, 0, 0, 1, null, true, true));
    else if (w === 5) W(1.6, 0, -0.01, () => gren(0, 0, 0, 1));
    else if (w === 6) W(0.8, -0.04, 0, () => {   // lanciafiamme: serbatoio rosso, ugello con fiamma pilota
      B.cyl('iron', [0.045, 0.045, 0.2, 10], [-0.06, 0.02, 0], '#b8402a', { r: [0, 0, 1.5708] }); B.box('iron', [0.1, 0.04, 0.036], [0.06, -0.02, 0], '#4a4a50');
      B.seg('iron', [0.11, -0.02, 0], [0.2, -0.02, 0], 0.012, 0.01, '#6a6a70', 6); B.cone('flame', [0.012, 0.04, 6], [0.225, -0.02, 0], '#ff9a20', { r: [0, 0, -1.5708], ao: false }); B.cone('flame', [0.006, 0.025, 5], [0.222, -0.02, 0], '#fff0b0', { r: [0, 0, -1.5708], ao: false });
      for (const x of [-0.1, -0.02]) B.tor('iron', [0.046, 0.004, 4, 12], [x, 0.02, 0], '#8a8a82', { r: [0, 1.5708, 0] });
      B.tor('iron', [0.04, 0.006, 4, 10, 3.1416], [0.0, 0.0, 0], '#2a2a2e', { r: [0, 0, 3.1416] }); B.seg('wood', [0.04, -0.04, 0], [0.03, -0.1, 0], 0.014, 0.012, '#4a3226', 6); B.cyl('iron', [0.012, 0.012, 0.02, 6], [-0.16, 0.02, 0], '#8a8a82', { r: [0, 0, 1.5708] });
    });
    else W(1.15, -0.05, 0, () => {   // pistola al plasma: cella verde luminosa, bobine sulla canna
      B.box('iron', [0.15, 0.05, 0.04], [0, 0, 0], '#3a3a44'); B.cyl('iron', [0.014, 0.018, 0.1, 8], [0.12, 0, 0], '#2a2a32', { r: [0, 0, 1.5708] });
      for (const x of [0.09, 0.12, 0.15]) B.tor('glow', [0.02, 0.004, 4, 10], [x, 0, 0], '#4dff6a', { r: [0, 1.5708, 0], ao: false });
      B.sph('glow', 0.012, [0.178, 0, 0], '#9dffb0', { w: 6, h: 5, ao: false }); B.cyl('glow', [0.022, 0.022, 0.08, 8], [-0.01, 0.04, 0], '#4dff6a', { r: [0, 0, 1.5708], ao: false });
      for (const x of [-0.05, 0.03]) B.cyl('iron', [0.026, 0.026, 0.01, 8], [x, 0.04, 0], '#2a2a32', { r: [0, 0, 1.5708] });
      B.box('iron', [0.035, 0.08, 0.03], [-0.04, -0.06, 0], '#2a2a32', { r: [0, 0, 0.2] }); for (let i = 0; i < 3; i++) B.box('iron', [0.012, 0.01, 0.042], [-0.02 + i * 0.02, -0.02, 0], '#6a6a70');
    });
  }
}
function t3Pickup(key) {
  const g = new THREE.Group();
  for (const p of t3PropGeo('pk_' + key, B => t3PickModel(B, key), 0.5)) g.add(new THREE.Mesh(p.g, p.m));
  if (typeof SH !== 'undefined' && SH.haloW) {   // alone luminoso (verde per il medikit, oro per il resto): resta visibile anche da lontano
    const tx = T3.haloTex || (T3.haloTex = new THREE.CanvasTexture(SH.haloW)), hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: key === 'med' ? 0x50ff78 : 0xffc83c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0.45 }));
    hl.scale.set(0.6, 0.6, 1); g.add(hl); g.userData.halo = hl;
  }
  return g;
}

// =====================================================================================================================
// ROTTURA DEGLI OGGETTI DI SCENA: i pezzi del modello volano via, nuvole di polvere, macerie sul pavimento, schegge del gioco
// =====================================================================================================================
function t3MRubble(B, c) {   // macerie per categoria (legno, botte, armatura, rastrelliera, ossa, urna)
  const R = B.R, P = (r) => { const a = R() * 6.28, d = Math.sqrt(R()) * r; return [Math.cos(a) * d, Math.sin(a) * d]; };
  const pl = (k, d, col, r) => { const [x, z] = P(r); B.box(k, d, [x, d[1] / 2 + R() * 0.006, z], col, { r: [0, R() * 6.28, (R() - 0.5) * 0.5] }); };
  const WD = ['#d8c4a4', '#bca486', '#a88e72'], IR = ['#c89a78', '#94785f', '#b08a6c'], bn = (r) => { const [x, z] = P(r), a = R() * 6.28; B.bone([x, 0.01, z], [x + Math.cos(a) * 0.09, 0.012, z + Math.sin(a) * 0.09]); };
  const teeth = (n) => { for (let i = 0; i < n; i++) { const [x, z] = P(0.22); B.box('bone', [0.007, 0.011, 0.006], [x, 0.006, z], '#efe6cc', { r: [0, R() * 6, 0] }); } };
  if (c === 'armor') {
    for (let i = 0; i < 5; i++) pl('iron', [0.05 + R() * 0.05, 0.012, 0.04 + R() * 0.04], IR[i % 3], 0.22);
    { const [x, z] = P(0.18); B.sph('iron', [0.06, 0.035, 0.06], [x, 0.02, z], '#b08a6c', { w: 8, h: 4, r: [0.5, R() * 6, 0.3] }); }
    bn(0.2); bn(0.2); { const [x, z] = P(0.15); B.skull([x, 0.035, z], 0.7, [R() - 0.5, R() * 6, R() - 0.5], { jaw: 0.4 }); }
    pl('wood', [0.2, 0.02, 0.03], WD[0], 0.2); B.dec(5, 0.45, 0.45, [0, 0.002, 0], [-1.5708, 0, 0]);
  } else if (c === 'barrel') {
    for (let i = 0; i < 6; i++) pl('wood', [0.02 + R() * 0.01, 0.014, 0.15 + R() * 0.08], WD[i % 3], 0.2);
    for (const x of [-0.06, 0.07]) B.tor('iron', [0.15, 0.011, 4, 14], [x, 0.014, (R() - 0.5) * 0.1], '#b09888', { r: [1.5708 + (R() - 0.5) * 0.2, 0, (R() - 0.5) * 0.2] });
    B.dec(5, 0.5, 0.5, [0, 0.002, 0], [-1.5708, 0, 0]);
  } else if (c === 'rack') {
    for (let i = 0; i < 4; i++) pl('wood', [0.14 + R() * 0.1, 0.016, 0.035], WD[i % 3], 0.2);
    pl('wood', [0.04, 0.04, 0.2], '#8a7058', 0.15); pl('iron', [0.14, 0.006, 0.024], '#b8aca0', 0.2); pl('iron', [0.09, 0.006, 0.024], '#b8aca0', 0.2);
    { const [x, z] = P(0.15); B.skull([x, 0.035, z], 0.55, [R() - 0.5, R() * 6, R() - 0.5]); } B.dec(2, 0.2, 0.2, [0, 0.002, 0], [-1.5708, 0, 0]);
  } else if (c === 'bones') {
    for (let i = 0; i < 5; i++) bn(0.2); { const [x, z] = P(0.16); B.box('bone', [0.05, 0.016, 0.04], [x, 0.01, z], '#e2d6b6', { r: [0, R() * 6, 0] }); }
    for (let i = 0; i < 2; i++) { const [x, z] = P(0.15); B.sph('bone', [0.04, 0.03, 0.04], [x, 0.016, z], '#d8cbb0', { w: 7, h: 4, r: [R(), R() * 6, 0] }); }
    teeth(8); B.cyl('stone', [0.12, 0.12, 0.004, 10], [0, 0.002, 0], '#8a847c', { ao: false });
  } else if (c === 'urn') {
    for (let i = 0; i < 8; i++) pl('stone', [0.04 + R() * 0.03, 0.008, 0.03 + R() * 0.03], '#b0a090', 0.2);
    B.sph('stone', [0.1, 0.014, 0.1], [0.02, 0.007, 0.02], '#6a645c', { w: 8, h: 3 }); bn(0.18); teeth(5);
    { const [x, z] = P(0.14); B.cyl('bone', [0.011, 0.012, 0.04, 6], [x, 0.012, z], '#e8dcbc', { r: [1.5708, R() * 6, 0] }); }
  } else {
    for (let i = 0; i < 6; i++) pl('wood', [0.12 + R() * 0.1, 0.014, 0.03 + R() * 0.02], WD[i % 3], 0.22);
    for (let i = 0; i < 5; i++) pl('wood', [0.02, 0.01, 0.035], WD[(i + 1) % 3], 0.2);
    for (let i = 0; i < 3; i++) { const [x, z] = P(0.2); B.cyl('iron', [0.004, 0.004, 0.03, 4], [x, 0.004, z], '#6a5a50', { r: [1.5708, R() * 3, 0] }); }
  }
}

function t3PropShards(key) {   // spezza il modello in blocchi di pezzi vicini (si calcola una volta sola, alla prima rottura)
  const src = T3.pg && T3.pg[key]; if (!src || !src.B) return [];
  const C = T3.ps || (T3.ps = {}); if (C[key]) return C[key];
  const cells = new Map();
  for (const k in src.B.L) {
    if (k === 'decal' || k === 'decal2' || k === 'decal3') continue;   // le decalcomanie non volano via con i pezzi
    for (const it of src.B.L[k]) {
      const e = it.m.elements, id = Math.floor((e[12] + 0.4) / 0.27) + ',' + Math.floor(e[13] / 0.3) + ',' + Math.floor((e[14] + 0.4) / 0.27);
      let c = cells.get(id); if (!c) { c = { n: 0, p: [0, 0, 0], L: {} }; cells.set(id, c); }
      (c.L[k] = c.L[k] || []).push(it); c.n++; c.p[0] += e[12]; c.p[1] += e[13]; c.p[2] += e[14];
    }
  }
  const out = [];
  for (const c of cells.values()) {
    const ctr = [c.p[0] / c.n, c.p[1] / c.n, c.p[2] / c.n], B2 = { L: { wood: [], iron: [], bone: [], flesh: [], stone: [], glow: [], flame: [], decal: [] } };
    for (const k in c.L) B2.L[k] = c.L[k];
    const parts = t3PBake(B2, src.R, src.y0, ctr); let ext = 0;
    for (const p of parts) { const A = p.g.attributes.position.array; for (let i = 0; i < A.length; i++) ext = Math.max(ext, Math.abs(A[i])); }
    out.push({ ctr, parts, h: Math.min(0.08, ext * 0.5) });
  }
  return C[key] = out;
}

function t3Puff(x, y, z, col, sc) {   // nuvola di polvere (sprite che si allarga e svanisce)
  if (typeof SH === 'undefined' || !SH.smoke) return;
  const tx = T3.smokeTex || (T3.smokeTex = new THREE.CanvasTexture(SH.smoke)), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: col, transparent: true, depthWrite: false, opacity: 0.5 }));
  sp.position.set(x, y, z); sp.scale.set(0.15, 0.15, 1); T3.root.add(sp);
  T3.puffs.push({ sp, t: 0, sc, vx: (Math.random() - 0.5) * 0.5, vy: 0.2 + Math.random() * 0.3, vz: (Math.random() - 0.5) * 0.5 });
}

function t3Shatter(m, q) {   // l'oggetto e stato distrutto: i suoi pezzi esplodono, resta un mucchio di macerie
  const u = m.userData, P = m.position, ry = m.rotation.y, cs = Math.cos(ry), sn = Math.sin(ry), mat = q.mat || 'wood';
  const far = Math.hypot(q.x - player.x, q.y - player.y) > 22;
  const dust = { wood: 0x8a7a68, rust: 0x8a6a58, stone: 0x9a9488, bone: 0xcfc8b4, metal: 0x909090 }[mat] || 0x8a8070;
  if (!far) {
    for (const s of t3PropShards(u.brk)) {
      const o = s.ctr, wx = o[0] * cs + o[2] * sn, wz = -o[0] * sn + o[2] * cs, g = new THREE.Group();
      for (const p of s.parts) g.add(new THREE.Mesh(p.g, p.m));
      g.position.set(P.x + wx, P.y + o[1], P.z + wz); g.rotation.y = ry; T3.root.add(g);
      const d = Math.hypot(wx, wz) || 1, sp = 0.4 + Math.random() * 1.2;
      T3.shards.push({ g, vx: wx / d * sp + (Math.random() - 0.5) * 0.7, vz: wz / d * sp + (Math.random() - 0.5) * 0.7, vy: 1 + Math.random() * 1.8 + o[1] * 1.5, wx: (Math.random() - 0.5) * 12, wy: (Math.random() - 0.5) * 8, wz: (Math.random() - 0.5) * 12, t: 0, fl: P.y + Math.max(0.015, s.h) });
    }
    for (let i = 0; i < 6; i++) t3Puff(P.x + (Math.random() - 0.5) * 0.3, P.y + 0.08 + Math.random() * 0.25, P.z + (Math.random() - 0.5) * 0.3, dust, 0.35 + Math.random() * 0.25);
  }
  const nm = u.nm || '', cat = (curFloor === 1 && typeof l2RubbleCat === 'function') ? l2RubbleCat(q) : (curFloor === 3 && typeof l3RubbleCat === 'function') ? l3RubbleCat(q) : (curFloor === 2 && typeof l4RubbleCat === 'function') ? l4RubbleCat(q) : /^armor/.test(nm) ? 'armor' : /^rack|^weaponRack/.test(nm) ? 'rack' : (nm === 'barrel' || nm === 'bones' || nm === 'urn') ? nm : 'wood';
  const rg = new THREE.Group(), vr = Math.abs(Math.floor(q.x * 3.7 + q.y * 5.9)) % 3;
  for (const p of t3PropGeo('rubble_' + cat + '#' + vr, B => (/^l2/.test(cat) ? t3MRubble2(B, cat) : /^l3/.test(cat) ? t3MRubble3(B, cat) : t3MRubble(B, cat)), 0.15)) rg.add(new THREE.Mesh(p.g, p.m));
  rg.position.set(P.x, P.y, P.z); rg.rotation.y = (q.x * 5.1 + q.y * 2.3) % 6.28; rg.scale.setScalar(0.2); T3.root.add(rg);
  T3.rubs.push({ g: rg, t: 0 }); if (T3.rubs.length > 60) T3.root.remove(T3.rubs.shift().g);
}

function t3Chip(d) {   // scheggia lanciata dal gioco quando un oggetto si rompe (legno, ferro, pietra, osso)
  const CH = { wood: ['wood', [0.07, 0.012, 0.02], '#c8b08e'], rust: ['iron', [0.04, 0.01, 0.045], '#b08a6c'], metal: ['iron', [0.04, 0.01, 0.045], '#a8a8a0'], stone: ['stone', [0.035, 0.03, 0.03], '#b0a090'], bone: ['bone', [0.012, 0.012, 0.065], '#e2d6b6'], glass: ['bone', [0.03, 0.006, 0.03], '#cfe0e0'] };
  const mt = CH[d.mat] ? d.mat : 'wood', c = CH[mt], p = t3PropGeo('chip_' + mt, B => B.box(c[0], c[1], [0, 0, 0], c[2], { ao: false }), 0)[0], m = new THREE.Mesh(p.g, p.m);
  m.userData.sc = 0.8 + Math.random() * 0.8; m.userData.sd = Math.random() * 6.28; return m;
}

function t3BreakStep(dt) {   // fa avanzare pezzi, polvere e crescita delle macerie
  const S = T3.shards;
  for (let i = S.length - 1; i >= 0; i--) {
    const s = S[i], g = s.g; s.t += dt; s.vy -= 9 * dt;
    const nx = g.position.x + s.vx * dt, nz = g.position.z + s.vz * dt;
    if (!isWall(nx, nz)) { g.position.x = nx; g.position.z = nz; } else { s.vx *= -0.3; s.vz *= -0.3; }
    g.position.y += s.vy * dt;
    if (g.position.y < s.fl) { g.position.y = s.fl; if (Math.abs(s.vy) > 0.5) s.vy *= -0.32; else s.vy = 0; s.vx *= 0.55; s.vz *= 0.55; s.wx *= 0.5; s.wy *= 0.5; s.wz *= 0.5; }
    g.rotation.x += s.wx * dt; g.rotation.y += s.wy * dt; g.rotation.z += s.wz * dt;
    g.scale.setScalar(s.t > 1.2 ? Math.max(0.001, 1 - (s.t - 1.2) / 0.4) : 1);
    if (s.t > 1.6) { T3.root.remove(g); S.splice(i, 1); }
  }
  for (let i = T3.puffs.length - 1; i >= 0; i--) {
    const p = T3.puffs[i]; p.t += dt; const k = p.t / 0.9;
    if (k >= 1) { T3.root.remove(p.sp); p.sp.material.dispose(); T3.puffs.splice(i, 1); continue; }
    p.sp.position.x += p.vx * dt; p.sp.position.y += p.vy * dt * (1 - k); p.sp.position.z += p.vz * dt;
    const s = p.sc * (0.5 + k); p.sp.scale.set(s, s, 1); p.sp.material.opacity = 0.5 * (1 - k) * (1 - k);
  }
  for (const r of T3.rubs) if (r.t < 1) { r.t = Math.min(1, r.t + dt / 0.45); r.g.scale.setScalar(0.2 + 0.8 * (1 - Math.pow(1 - r.t, 3))); }
}

// =====================================================================================================================
// SANGUE DEI DEMONI (piano 1)
// - ogni proiettile (pistola, fucile, mitra, e i colpi dei demoni armati) che colpisce un demone vivo gli fa schizzare dal corpo
//   uno spruzzo: gocce 3D che volano, cadono e sporcano pavimento e muri, piu una nebbiolina rossa all'impatto. Uno spruzzo per
//   ogni proiettile, finche il demone non muore (il colpo che lo uccide schizza di piu). Razzi, granate, fuoco e plasma non ne fanno.
// - ogni demone ucciso lascia sotto di se una pozza di sangue che si allarga piano e resta sul pavimento.
// Tutto vive in un gruppo proprio (T3.bl), che si svuota da solo quando si carica un nuovo piano o si ricomincia.
// =====================================================================================================================
const T3BL = { drops: 480, splats: 300, pools: 80, mist: 24, parts: 100 };

function t3BloodTex(kind, seed, bile) {   // 'pool': pozza irregolare (centro denso, bordo sottile, colature e goccioline); 'splat': macchia piccola con qualche goccia attorno
  const pool = kind === 'pool', S = pool ? 256 : 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); let sd = seed; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const C = S / 2, base = S * (pool ? 0.3 : 0.2), ph = [rnd() * 6.283, rnd() * 6.283, rnd() * 6.283, rnd() * 6.283], am = pool ? [0.13, 0.09, 0.06, 0.04] : [0.16, 0.12, 0.09, 0.06];
  const rad = (a, k) => base * k * (1 + am[0] * Math.sin(2 * a + ph[0]) + am[1] * Math.sin(3 * a + ph[1]) + am[2] * Math.sin(5 * a + ph[2]) + am[3] * Math.sin(9 * a + ph[3]));
  const blob = (k, col, blur) => {
    g.shadowColor = col; g.shadowBlur = blur; g.fillStyle = col; g.beginPath();
    for (let i = 0; i <= 72; i++) { const a = i / 72 * 6.2832, r = rad(a, k), x = C + Math.cos(a) * r, y = C + Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.closePath(); g.fill();
  };
  blob(1, 'rgba(118,8,12,0.8)', S * 0.03); blob(0.8, 'rgba(94,6,10,0.92)', S * 0.02); blob(0.5, 'rgba(60,3,7,0.97)', S * 0.015);   // bordo sottile, corpo, centro denso e scuro
  g.shadowBlur = 0; g.fillStyle = 'rgba(98,6,10,0.92)';
  for (let f = 0, nf = pool ? 5 : 2; f < nf; f++) {   // colature: catene di cerchi che si assottigliano
    const a = rnd() * 6.283, len = base * (0.2 + rnd() * 0.25), w0 = base * (0.09 + rnd() * 0.06);
    for (let k = 0; k <= 10; k++) { const t = k / 10, r = rad(a, 0.85) + len * t, rr = Math.max(0.7, w0 * Math.pow(1 - t, 0.8)); g.beginPath(); g.arc(C + Math.cos(a) * r, C + Math.sin(a) * r, rr, 0, 6.2832); g.fill(); }
  }
  for (let i = 0, n = pool ? 9 : 5; i < n; i++) {   // goccioline attorno
    const a = rnd() * 6.283, r = base * (1.15 + rnd() * 0.3), s = Math.max(0.8, base * (0.03 + rnd() * 0.07));
    g.beginPath(); g.arc(C + Math.cos(a) * r, C + Math.sin(a) * r, s, 0, 6.2832); g.fill();
  }
  return bile && typeof l2Bilify === 'function' ? l2Bilify(cv) : cv;   // la bile dei ghoul e lo stesso disegno in giallo-verde
}

function t3SootTex(seed) {   // alone di fuliggine: nucleo nero, bordo a lobi irregolari che sfuma, raggi di cenere e macchioline
  const S = 256, C = S / 2, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); let sd = seed; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const rg = (x, y, r, stops) => { const q = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, c] of stops) q.addColorStop(o, c); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); };
  rg(C, C, S * 0.46, [[0, 'rgba(6,5,4,0.95)'], [0.5, 'rgba(10,8,6,0.8)'], [0.85, 'rgba(14,11,9,0.25)'], [1, 'rgba(14,11,9,0)']]);   // velo di fondo
  for (let i = 0; i < 16; i++) { const a = rnd() * 6.283, d = S * (0.1 + rnd() * 0.16), r = S * (0.12 + rnd() * 0.1); rg(C + Math.cos(a) * d, C + Math.sin(a) * d, r, [[0, 'rgba(6,5,4,0.85)'], [0.6, 'rgba(8,6,5,0.55)'], [1, 'rgba(8,6,5,0)']]); }   // lobi: il bordo non e un cerchio
  rg(C, C, S * 0.3, [[0, 'rgba(2,2,2,1)'], [0.7, 'rgba(4,3,3,0.92)'], [1, 'rgba(4,3,3,0)']]);   // nucleo nero
  g.lineCap = 'round';
  for (let i = 0; i < 22; i++) {   // raggi di cenere
    const a = rnd() * 6.283, r0 = S * (0.15 + rnd() * 0.1), r1 = S * (0.3 + rnd() * 0.15);
    g.strokeStyle = 'rgba(8,6,5,' + (0.2 + rnd() * 0.2) + ')'; g.lineWidth = 1 + rnd() * 3; g.beginPath(); g.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0); g.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1); g.stroke();
  }
  g.fillStyle = 'rgba(8,6,5,0.5)';
  for (let i = 0; i < 36; i++) { const a = rnd() * 6.283, r = S * (0.28 + rnd() * 0.18), q = 0.8 + rnd() * 2; g.beginPath(); g.arc(C + Math.cos(a) * r, C + Math.sin(a) * r, q, 0, 6.2832); g.fill(); }   // macchioline
  return cv;
}

function t3BloodMistTex() {   // alone morbido: il colore lo da il materiale
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.4, 'rgba(255,255,255,0.4)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
}

function t3BloodGet(bile) {   // crea (una volta) il gruppo del sangue (o della bile dei ghoul); se e cambiato il piano lo svuota
  let B = bile ? T3.bile : T3.bl;
  if (!B) {
    const g = new THREE.Group(), pg = new THREE.PlaneGeometry(1, 1);
    const wet = (cv) => new THREE.MeshStandardMaterial({ map: t3TexL(cv, true), transparent: true, depthWrite: false, roughness: 0.2, metalness: 0, emissive: bile ? 0x1a2204 : 0x1c0203, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const soot = (cv) => new THREE.MeshStandardMaterial({ map: t3TexL(cv, true), transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    B = {
      g, pg, bile: !!bile, ver: W1.ver, drops: [], pools: [], mist: [], part: [], ns: 0,
      dm: new THREE.Object3D(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), v: new THREE.Vector3(), n: new THREE.Vector3(),
      zv: new THREE.Vector3(0, 0, 1), uy: new THREE.Vector3(0, 1, 0), qf: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2),   // qf: il piano (che guarda +z) si sdraia sul pavimento
      pm: [11, 23, 37].map(s => wet(t3BloodTex('pool', s, bile))),   // tre forme diverse di pozza
      sm: [5, 17].map(s => soot(t3SootTex(s)))   // due forme di alone annerito (demoni morti bruciati)
    };
    B.di = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshStandardMaterial({ color: bile ? 0x8aa820 : 0x8a0a0e, roughness: 0.16, metalness: 0.1, emissive: bile ? 0x2a3604 : 0x2a0204 }), T3BL.drops);   // tutte le gocce in una sola chiamata di disegno
    B.sp = new THREE.InstancedMesh(pg, wet(t3BloodTex('splat', 7, bile)), T3BL.splats);   // tutte le macchie (pavimento e muri) in una sola chiamata
    for (const o of [B.di, B.sp]) { o.count = 0; o.frustumCulled = false; g.add(o); }
    T3.scene.add(g); if (bile) T3.bile = B; else T3.bl = B;   // due gruppi separati: sangue e bile
  }
  if (B.ver !== W1.ver) t3BloodReset(B);
  return B;
}

function t3BloodReset(B) {   // nuovo piano o nuova partita: via tutto il sangue
  B.ver = W1.ver; B.drops.length = 0; B.ns = 0; B.di.count = 0; B.sp.count = 0;
  for (const p of B.pools) { B.g.remove(p.m); if (p.mt) p.mt.dispose(); }
  B.pools.length = 0;
  for (const s of B.mist) s.sp.visible = false;
  for (const q of B.part) q.sp.visible = false;
}

function t3BloodPut(B, x, y, z, q, w, len) {   // una macchia in piu (anello: le piu vecchie vengono sovrascritte)
  const i = B.ns++ % T3BL.splats, dm = B.dm;
  dm.position.set(x, y, z); dm.quaternion.copy(q); dm.scale.set(w, w * len, 1); dm.updateMatrix(); B.sp.setMatrixAt(i, dm.matrix);
  B.sp.count = Math.min(B.ns, T3BL.splats); B.sp.instanceMatrix.needsUpdate = true;
}

function t3BloodFloor(B, d, x, fl, z) {   // goccia caduta a terra: macchia allungata nel verso in cui volava
  const R = Math.random, sp = Math.hypot(d.vx, d.vz), ph = sp > 0.3 ? Math.atan2(-d.vx, -d.vz) + (R() - 0.5) * 0.3 : R() * 6.283;
  B.q2.setFromAxisAngle(B.uy, ph); B.q.copy(B.qf).premultiply(B.q2);
  t3BloodPut(B, x, fl + 0.006, z, B.q, (0.2 + d.r * 7) * (0.8 + R() * 0.5), 1 + Math.min(1.6, sp * 0.3));
}

function t3BloodWall(B, d, nx, ny, nz) {   // goccia contro un muro: macchia sulla faccia colpita
  const hx = isWallMap(nx, d.z), hz = isWallMap(d.x, nz);
  if (!hx && !hz) return;   // spigolo: niente macchia (finirebbe a mezz'aria)
  if (W1.rail[Math.floor(nz) * N + Math.floor(nx)]) return;   // i parapetti sono bassi: niente macchie in alto
  const R = Math.random;
  let fx, fz, sx = 0, sz = 0, k;
  if (hx) { sx = d.vx > 0 ? -1 : 1; fx = d.vx > 0 ? Math.floor(nx) : Math.floor(nx) + 1; k = nx === d.x ? 1 : Math.min(1, Math.max(0, (fx - d.x) / (nx - d.x))); fz = d.z + (nz - d.z) * k; fx += sx * 0.004; }
  else { sz = d.vz > 0 ? -1 : 1; fz = d.vz > 0 ? Math.floor(nz) : Math.floor(nz) + 1; k = nz === d.z ? 1 : Math.min(1, Math.max(0, (fz - d.z) / (nz - d.z))); fx = d.x + (nx - d.x) * k; fz += sz * 0.004; }
  B.n.set(sx, 0, sz); B.q.setFromUnitVectors(B.zv, B.n); B.q2.setFromAxisAngle(B.n, R() * 6.283); B.q.premultiply(B.q2);
  t3BloodPut(B, fx, d.y + (ny - d.y) * k, fz, B.q, (0.2 + d.r * 7) * (0.8 + R() * 0.5), 1);
}

function t3BloodMist(B, x, y, z, big, dx, dz) {   // nebbiolina rossa all'impatto
  let s = B.mist.find(o => !o.sp.visible);
  if (!s) {
    if (B.mist.length >= T3BL.mist) return;
    B.mt = B.mt || t3BloodMistTex();
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: B.mt, color: B.bile ? 0x6a8a10 : 0x6a0408, transparent: true, depthWrite: false, opacity: 0 }));
    sp.renderOrder = 4; B.g.add(sp); s = { sp, t: 0, s: 0.5, vx: 0, vz: 0 }; B.mist.push(s);
  }
  s.t = 0; s.s = big ? 0.85 : 0.55; s.vx = -dx * 0.5; s.vz = -dz * 0.5; s.sp.visible = true; s.sp.position.set(x, y, z); s.sp.scale.set(0.1, 0.1, 1);
}

// Chiamata dal motore (ai-and-update.js) quando un proiettile colpisce il demone e: (x, y, z) e il punto d'impatto, (dx, dy) la direzione del colpo
function t3Blood(e, x, y, z, dx, dy) {
  if (e.type === 'wraith') return;   // gli spettri non sanguinano
  try { t3BloodHit(e, x, y, z, dx, dy); } catch (err) { if (!T3.blErr) { T3.blErr = 1; console.error('Sangue 3D:', err); } }
}
function t3BloodHit(e, x, y, z, dx, dy) {
  if (!e || !T3.on || T3.failed || !T3.scene || curFloor > 3) return;
  const B = t3BloodGet(e.type === 'ghoul'), R = Math.random, l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  const T = TYPES[e.type] || TYPES.demon, top = T.sc * (e.hs || 1), kill = !e.alive;
  // il proiettile si ferma un poco prima del corpo: lo spruzzo parte dal punto in cui la sua traiettoria entra nel busto (cilindro di raggio rho attorno al demone)
  const rho = 0.17 * top, t = (e.x - x) * dx + (e.y - y) * dy, qx = x + dx * t, qz = y + dy * t, ex = e.x - qx, ez = e.y - qz, dist = Math.hypot(ex, ez), back = Math.sqrt(Math.max(0, rho * rho - dist * dist));
  let ox = qx - dx * back, oz = qz - dy * back;
  if (dist > rho) { const k = (dist - rho) / dist; ox += ex * k; oz += ez * k; }   // colpo di striscio: parte dalla pelle, sul lato piu vicino
  const h = Math.min(top * 0.95, Math.max(0.15, z + (R() - 0.5) * 0.25)), oy = world1H(ox, oz) + h;
  const n = kill ? 26 + (R() * 10 | 0) : 14 + (R() * 8 | 0), px = -dy, pz = dx;
  for (let i = 0; i < n && B.drops.length < T3BL.drops; i++) {
    const fw = R() < 0.28 ? 1 : -0.55, sp = (0.7 + R() * 2.9) * (kill ? 1.25 : 1), sd = (R() - 0.5) * 2.2;   // poche gocce escono dall'altra parte, le altre tornano verso chi spara
    B.drops.push({
      x: ox + (R() - 0.5) * 0.07, y: oy + (R() - 0.5) * 0.07, z: oz + (R() - 0.5) * 0.07,
      vx: dx * fw * sp + px * sd, vy: (R() - 0.35) * 2.4 + 0.5, vz: dy * fw * sp + pz * sd,
      r: 0.011 + R() * R() * 0.02 + (kill ? 0.004 : 0), life: 2.2
    });
  }
  t3BloodMist(B, ox, oy, oz, kill, dx, dy);
}

function t3BloodPool(e, u) {   // il demone e morto: pozza di sangue (di bile, se e un ghoul) sotto il corpo; se e morto bruciato, al suo posto un alone nero di fuliggine
  const B = t3BloodGet(e.type === 'ghoul'), R = Math.random, burn = !!e.burned, sc = u.sc || 1, yaw = (u.yaw === null || u.yaw === undefined) ? (u.hd || 0) : u.yaw;
  const cx = e.x - Math.sin(yaw) * 0.35 * sc, cz = e.y - Math.cos(yaw) * 0.35 * sc, fl = world1H(cx, cz);   // il corpo cade all'indietro: la pozza sta sotto il busto
  let r = (burn ? 0.8 + R() * 0.2 : 0.5 + R() * 0.2) * Math.min(1.5, Math.max(0.75, sc));
  const flat = (q) => { for (let i = 0; i < 8; i++) { const a = i * 0.7854; if (Math.abs(world1H(cx + Math.cos(a) * q, cz + Math.sin(a) * q) - fl) > 0.02) return false; } return true; };
  while (r > 0.22 && !flat(r)) r *= 0.8;   // niente pozza sospesa sul bordo di un gradino o del pozzo
  const bm = B.bile && !burn ? B.pm[(R() * B.pm.length) | 0].clone() : null;   // la bile ha un materiale tutto suo: col tempo si scurisce (t3BileAge)
  const m = new THREE.Mesh(B.pg, bm || (burn ? B.sm[(R() * B.sm.length) | 0] : B.pm[(R() * B.pm.length) | 0]));
  m.rotation.x = -Math.PI / 2; m.rotation.z = R() * 6.283; m.position.set(cx, fl + 0.012, cz); m.visible = false; m.scale.set(0.001, 0.001, 1);
  if (B.pools.length >= T3BL.pools) { const old = B.pools.shift(); B.g.remove(old.m); if (old.mt) old.mt.dispose(); }
  B.g.add(m); B.pools.push({ m, mt: bm, age: 0, ac: !!B.bile && !burn, t: burn ? -0.1 : -0.3, k: 0, d: burn ? 1.4 : 2.6, s: r / (burn ? 0.38 : 0.3), sx: 0.9 + R() * 0.2, sy: 0.8 + R() * 0.3 });   // s: lato del quadrato (il raggio visibile e 0,3 del lato per il sangue, 0,38 per la fuliggine); d: secondi per allargarsi
}

function t3BurnPart(B, smoke, x, y, z, vx, vy, vz, s0, s1, life, op) {   // una particella: fumo grigio (smoke) o brace arancione additiva
  let p = B.part.find(o => !o.sp.visible);
  if (!p) {
    if (B.part.length >= T3BL.parts) return;
    B.mt = B.mt || t3BloodMistTex();
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: B.mt, transparent: true, depthWrite: false, opacity: 0 }));
    B.g.add(sp); p = { sp, t: 0 }; B.part.push(p);
  }
  const m = p.sp.material;
  m.color.setHex(smoke ? 0x5a554f : 0xff7a28); m.blending = smoke ? THREE.NormalBlending : THREE.AdditiveBlending; p.sp.renderOrder = smoke ? 4 : 5; m.opacity = 0;
  p.smoke = smoke; p.t = 0; p.vx = vx; p.vy = vy; p.vz = vz; p.s0 = s0; p.s1 = s1; p.life = life; p.op = op;
  p.sp.position.set(x, y, z); p.sp.scale.set(s0, s0, 1); p.sp.visible = true;
}

function t3Burn(m, e, u, d2) {   // demone morto per ustione: il corpo annerisce, le crepe restano brace che si spegne piano, sale fumo con qualche scintilla
  const B = t3BloodGet(), R = Math.random, dt = T3.dt || 0.016, ti = e.deathTimer, k = Math.min(1, ti / 1.4), ks = k * k * (3 - 2 * k);
  if (!u.chr) {   // materiali propri del cadavere: quelli del modello sono condivisi con tutti gli altri demoni della stessa variante
    u.chr = [];
    const M = u.mats || (u.glb ? (T3.mw || {})['demon#' + (e.v | 0)] : (T3.mc || {})[e.type === 'demon' || e.type === 'ghoul' ? e.type + '#' + (e.v | 0) : e.type]), tg = { skin: 0x17120f, blob: 0x17120f, bone: 0x2b2723, flesh: 0x0d0807, tongue: 0x120a08, drool: 0x000000 }, cm = new Map();
    if (M) {
      for (const n in tg) if (M[n] && M[n].emissive) { const c = M[n].clone(); if (M[n].skinning) c.skinning = true; cm.set(M[n], c); u.chr.push({ n, m: c, ct: new THREE.Color(tg[n]), c0: c.color.clone(), e0: c.emissive.clone(), ei0: c.emissiveIntensity, r0: c.roughness, b0: c.bumpScale || 0, o0: c.opacity }); }
      m.traverse(o => { if (o.isMesh && cm.has(o.material)) o.material = cm.get(o.material); });
    }
  }
  const emb = T3.embCol || (T3.embCol = new THREE.Color(0xff5a14)), fade = Math.exp(-Math.max(0, ti - 1.4) / 6);
  for (const a of u.chr) {
    const c = a.m; c.color.copy(a.c0).lerp(a.ct, ks); c.roughness = a.r0 + (0.95 - a.r0) * ks;
    if (a.n === 'skin') { c.emissive.copy(a.e0).lerp(emb, ks); c.emissiveIntensity = (0.12 + 0.88 * fade) * (0.55 + 0.45 * ks) * (0.85 + 0.15 * Math.sin(tNow * 6 + u.seed)); c.bumpScale = a.b0 + ks; }   // pelle: nera e screpolata, le crepe brillano come brace
    else if (a.n === 'drool') c.opacity = a.o0 * (1 - ks);
    else { c.emissiveIntensity = a.ei0 * (1 - ks); if (a.n === 'bone') c.bumpScale = a.b0 + 0.8 * ks; }
  }
  const sc = u.sc || 1, yaw = (u.yaw === null || u.yaw === undefined) ? (u.hd || 0) : u.yaw, cx = e.x - Math.sin(yaw) * 0.3 * sc, cz = e.y - Math.cos(yaw) * 0.3 * sc, fl = world1H(cx, cz);
  const smoke = () => t3BurnPart(B, true, cx + (R() - 0.5) * 0.5 * sc, fl + 0.12 + R() * 0.2, cz + (R() - 0.5) * 0.5 * sc, (R() - 0.5) * 0.15, 0.35 + R() * 0.25, (R() - 0.5) * 0.15, 0.25 * sc, (0.8 + R() * 0.4) * sc, 2.4 + R() * 0.9, 0.3);
  const spark = () => t3BurnPart(B, false, cx + (R() - 0.5) * 0.5 * sc, fl + 0.15 + R() * 0.2, cz + (R() - 0.5) * 0.5 * sc, (R() - 0.5) * 0.4, 0.5 + R() * 0.9, (R() - 0.5) * 0.4, 0.07, 0.02, 0.9 + R() * 0.8, 1);
  if (!u.bb) { u.bb = true; for (let i = 0; i < 4; i++) smoke(); for (let i = 0; i < 14; i++) spark(); }   // sbuffo di fumo e scintille nel momento in cui crolla
  if (ti < 6.5) {
    const iv = 0.28 + 0.06 * ti; u.sm = Math.min(iv * 2, (u.sm || 0) + dt);
    for (let n = 0; u.sm > iv && n < 2; n++) { u.sm -= iv; smoke(); }
    if (ti < 5) { const ie = 0.3 + 0.15 * ti; u.em = Math.min(ie * 2, (u.em || 0) + dt); for (let n = 0; u.em > ie && n < 2; n++) { u.em -= ie; spark(); } }
  }
}

function t3BloodStep(dt) { if (T3.bl) t3BloodStepB(T3.bl, dt); if (T3.bile) t3BloodStepB(T3.bile, dt); }   // sangue e bile
function t3BileAge(p, dt) {   // la bile dei ghoul morti si scurisce e si rapprende: dopo L2CFG.bileLife secondi (20) e scura, opaca e inerte (non fa piu danno)
  const life = (typeof L2CFG !== 'undefined' && L2CFG.bileLife) || 20; p.age += dt;
  const f = Math.min(1, p.age / life), m = p.mt;
  m.color.setRGB(1 - 0.62 * f, 1 - 0.66 * f, 1 - 0.78 * f); m.emissive.setRGB(0.102 * (1 - f), 0.133 * (1 - f), 0.016 * (1 - f)); m.roughness = 0.2 + 0.7 * f;   // dal giallo-verde lucido a un fango scuro e opaco
  if (f >= 1) { p.ac = false; p.dn = true; }
}
function t3BloodStepB(B, dt) {   // gocce, nebbiolina e crescita delle pozze, a ogni fotogramma
  if (B.ver !== W1.ver) t3BloodReset(B);
  const D = B.drops, dm = B.dm, R = Math.random;
  for (let i = D.length - 1; i >= 0; i--) {
    const d = D[i]; d.life -= dt; d.vy -= 9.5 * dt; d.vx *= 1 - 0.6 * dt; d.vz *= 1 - 0.6 * dt;
    const nx = d.x + d.vx * dt, nz = d.z + d.vz * dt, ny = d.y + d.vy * dt;
    let dead = d.life <= 0;
    if (!dead && isWallMap(nx, nz)) { dead = true; if (R() < 0.55) t3BloodWall(B, d, nx, ny, nz); }
    else if (!dead) {
      const fl = world1H(nx, nz);
      if (ny <= fl + 0.01) { dead = true; if (R() < 0.6) t3BloodFloor(B, d, nx, fl, nz); }
      else { d.x = nx; d.y = ny; d.z = nz; }
    }
    if (dead) { D[i] = D[D.length - 1]; D.pop(); }
  }
  B.di.count = D.length;
  for (let i = 0; i < D.length; i++) {   // ogni goccia e un ovale allungato nel verso del moto
    const d = D[i], sp = Math.hypot(d.vx, d.vy, d.vz);
    dm.position.set(d.x, d.y, d.z); B.v.set(d.vx, d.vy, d.vz).normalize(); dm.quaternion.setFromUnitVectors(B.zv, B.v);
    dm.scale.set(d.r, d.r, d.r * (1 + Math.min(2.2, sp * 0.3))); dm.updateMatrix(); B.di.setMatrixAt(i, dm.matrix);
  }
  if (D.length) B.di.instanceMatrix.needsUpdate = true;
  for (const s of B.mist) {
    if (!s.sp.visible) continue;
    s.t += dt; const k = s.t / 0.45;
    if (k >= 1) { s.sp.visible = false; continue; }
    const sc = s.s * (0.35 + 0.65 * Math.sqrt(k)); s.sp.scale.set(sc, sc, 1); s.sp.material.opacity = 0.6 * (1 - k) * (1 - k);
    s.sp.position.x += s.vx * dt; s.sp.position.z += s.vz * dt; s.sp.position.y += 0.25 * dt;
  }
  for (const p of B.pools) {
    if (p.mt && !p.dn) t3BileAge(p, dt);   // bile: si scurisce col passare dei secondi
    if (p.k >= 1) continue;
    p.t += dt; const k = Math.min(1, Math.max(0, p.t / (p.d || 2.6))); p.k = k;
    const s = p.s * (0.06 + 0.94 * (1 - Math.pow(1 - k, 3)));   // sgorga in fretta, poi rallenta
    p.m.scale.set(s * p.sx, s * p.sy, 1); p.m.visible = p.t > 0;
  }
  for (const p of B.part) {   // fumo e scintille dei corpi bruciati
    if (!p.sp.visible) continue;
    p.t += dt; const k = p.t / p.life;
    if (k >= 1) { p.sp.visible = false; continue; }
    const q = p.sp, s = p.s0 + (p.s1 - p.s0) * k;
    q.position.x += p.vx * dt; q.position.y += p.vy * dt; q.position.z += p.vz * dt;
    if (p.smoke) { p.vx *= 1 - 0.5 * dt; p.vz *= 1 - 0.5 * dt; q.material.opacity = p.op * Math.min(1, k * 5) * (1 - k); }
    else { p.vy -= 0.4 * dt; q.material.opacity = p.op * (1 - k) * (0.75 + 0.25 * Math.sin(p.t * 40)); }
    q.scale.set(s, s, 1);
  }
}

// ---------- aggiorna la scena a ogni fotogramma ----------
function t3Stale(map) { for (const [k, m] of map) if (m.userData.f !== T3.stamp) { if (m.userData.skel && m.userData.skel.dispose) m.userData.skel.dispose(); T3.root.remove(m); map.delete(k); if (m.userData.brk && k.hp <= 0) t3Shatter(m, k); } }
function t3Get(map, key, make) { let m = map.get(key); if (!m) { m = make(); map.set(key, m); T3.root.add(m); } m.userData.f = T3.stamp; return m; }

// ---------- effetti: gli stessi sprite del motore 2D (pushFxSprites), qui come sprite additivi in 3D, piu vere luci ----------
// Quota dei colpi del giocatore in 3D. Il gioco ragiona su una griglia piatta: un colpo ha solo un'altezza relativa al pavimento (z), e il 3D la sommava al pavimento
// della cella in cui il colpo si trova. In un avvallamento (o su una piattaforma) la cella davanti e piu alta (o piu bassa) di quella del giocatore, quindi il colpo
// compariva sopra (o sotto) la canna, spesso fuori dall'inquadratura. Ora nasce alla quota del pavimento del giocatore (zb) e in 5 celle torna a seguire il terreno.
function t3ProjDz(p) {
  if (p.zb === undefined || !T3.on) return 0;
  const k = 1 - Math.min(1, (p.distTraveled || 0) / 5);
  return k > 0 ? (p.zb - world1H(p.x, p.y)) * k : 0;
}
function t3Fx() {
  const L = []; pushFxSprites(L);
  const pool = T3.fxPool || (T3.fxPool = []), texs = T3.fxTex || (T3.fxTex = new Map());
  let n = 0;
  for (const d of L) {
    if (n >= 420) break;
    let tx = texs.get(d.canvas); if (!tx) { tx = new THREE.CanvasTexture(d.canvas); texs.set(d.canvas, tx); }
    let sp = pool[n];
    if (!sp) { sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, fog: false })); sp.renderOrder = 5; pool.push(sp); T3.root.add(sp); }
    n++;
    const m = sp.material;
    if (m.map !== tx) m.map = tx;
    const bl = d.add ? THREE.AdditiveBlending : THREE.NormalBlending;
    if (m.blending !== bl) m.blending = bl;
    m.opacity = d.alpha === undefined ? 1 : d.alpha;
    const cy = d.floor !== undefined ? (d.lift || 0) + d.scale * (0.5 - d.floor) : (d.z === undefined ? 0.5 : d.z);
    sp.position.set(d.x, cy + world1H(d.x, d.y) + (d.dz || 0), d.y); sp.scale.set(d.scale, d.scale, 1); sp.visible = true;
  }
  for (let i = n; i < pool.length; i++) pool[i].visible = false;
}

function t3FxLights() {
  if (!T3.fxLights) return;
  const src = [], px = player.x, py = player.y;
  const add = (x, y, z, rgb, k) => { if (k <= 0) return; const d2 = (x - px) * (x - px) + (y - py) * (y - py); src.push({ x, y, z, rgb, k, s: k / (1 + d2 * 0.08) }); };
  for (const b of blasts) if (b.t < 1.1) add(b.x, b.y, 0.5, [1, 0.55, 0.2], 7 * (1 - b.t / 1.1));
  for (const ex of explosions) add(ex.x, ex.y, 0.5, ex.kind === 'plasma' ? [0.3, 1, 0.5] : [1, 0.6, 0.2], 4 * (1 - ex.timer / ex.maxTime));
  for (const p of projectiles) {
    const pz = p.z + t3ProjDz(p);
    if (p.kind === 'plasma') add(p.x, p.y, pz, [0.3, 1, 0.45], 2.6);
    else if (p.kind === 'fireball') add(p.x, p.y, pz, [1, 0.5, 0.15], 3);
    else if (p.kind === 'flame') add(p.x, p.y, pz, [1, 0.5, 0.15], 1.6);
    else if (p.big) add(p.x, p.y, pz, [1, 0.55, 0.2], 3);
  }
  for (const e of eShots) {
    if (e.kind === 'plasma') add(e.x, e.y, 0.45, [0.7, 0.3, 1], 2.4);
    else if (e.kind === 'fire') add(e.x, e.y, 0.45, [1, 0.5, 0.15], 2.4);
    else if (e.kind === 'venom') add(e.x, e.y, 0.45, [0.5, 1, 0.2], 1.8);
  }
  for (const f of fires) if ((f.x - px) ** 2 + (f.y - py) ** 2 < 100) add(f.x, f.y, 0.3, [1, 0.5, 0.15], 1.4 * Math.min(1, f.life / 1.5) * (0.85 + 0.15 * Math.sin(tNow * 13 + f.x)));
  if (isFiring && cur !== 4 && cur !== 5) {   // il lampo della tua arma
    const m = cur === 6 ? 0.8 : [0, 1, 0.45, 0.15][fireAnimFrame] || 0;
    if (m) add(px + player.dirX * 0.6, py + player.dirY * 0.6, 0.55, cur === 7 ? [0.3, 1, 0.5] : [1, 0.7, 0.3], 4.5 * m);
  }
  src.sort((a, b) => b.s - a.s);
  T3.fxLights.forEach((l, i) => {
    const q = src[i];
    if (!q) { l.intensity = 0; return; }
    l.position.set(q.x, q.z + world1H(q.x, q.y), q.y); l.color.setRGB(q.rgb[0], q.rgb[1], q.rgb[2]); l.intensity = q.k * powerK;
  });
}

function t3Sync() {
  gfxGuard();   // se lo shader delle texture continue non parte, si torna alla versione semplice
  const cam = T3.cam, px = player.x, py = player.y, P = PAL[curFloor] || PAL[0], st = ++T3.stamp, C = (curFloor === 1 && typeof L2CFG !== 'undefined') ? L2CFG : (curFloor === 3 && typeof L3CFG !== 'undefined') ? L3CFG : (curFloor === 2 && typeof L4CFG !== 'undefined') ? L4CFG : T3CFG;   // C: luminosita del piano in corso
  const nowMs = performance.now(); T3.dt = Math.min(0.05, (nowMs - (T3.lastMs || nowMs)) / 1000) || 0.016; T3.lastMs = nowMs;
  const k = shake && shake.t > 0 ? shake.a * shake.t / shake.max * 0.004 : 0, r = () => (Math.random() - 0.5) * k;
  const ey = 0.5 + W1.camH + (W1.fall > 0 ? (W1.fall / 0.8) ** 2 * 1.4 : 0);   // la camera segue il pavimento (e la caduta)
  cam.position.set(px + r(), ey + r(), py + r()); cam.lookAt(px + player.dirX, ey, py + player.dirY);
  if (typeof dmgFx !== 'undefined' && (dmgFx.pit || dmgFx.roll)) { cam.rotateX(dmgFx.pit); cam.rotateZ(dmgFx.roll); }   // contraccolpo dei colpi subiti (damage-fx.js)
  // luci: le 6 torce piu vicine illuminano davvero i muri
  // Le luci sono sempre le stesse 7: quella che non serve ha intensita 0 invece di essere spenta con visible=false. Cambiare il numero di luci
  // costringe Three.js a ricompilare gli shader di tutti i materiali (scatto a ogni passo vicino a una torcia). Niente liste ne ordinamenti
  // a ogni fotogramma: le piu vicine (entro 10 celle) si scelgono in un solo giro, tenendo le 7 migliori in due vettori riusati.
  const col = T3.glowCol || (T3.glowCol = new THREE.Color());
  if (T3.glowKey !== P.glow) { T3.glowKey = P.glow; const gc = P.glow.split(',').map(Number); col.setRGB(gc[0] / 255, gc[1] / 255, gc[2] / 255); }
  if (curFloor === 0) t3Corpses(px, py);   // cadaveri: nascono e spariscono in base alla distanza
  const NL = T3.lights.length, bq = T3.nearQ || (T3.nearQ = new Array(NL)), bd = T3.nearD || (T3.nearD = new Float64Array(NL)); let nn = 0;
  for (let ti = 0; ti < torches.length; ti++) {
    const q = torches[ti], d = (q.x - px) ** 2 + (q.y - py) ** 2;
    if (d >= 100 || (nn === NL && d >= bd[NL - 1])) continue;
    let j = nn < NL ? nn++ : NL - 1;
    while (j > 0 && bd[j - 1] > d) { bd[j] = bd[j - 1]; bq[j] = bq[j - 1]; j--; }
    bd[j] = d; bq[j] = q;
  }
  for (let i = 0; i < NL; i++) {
    const l = T3.lights[i], q = i < nn ? bq[i] : null;
    if (!q) { l.intensity = 0; continue; }
    if (q.lx !== undefined) l.position.set(q.lx, q.ly, q.lz); else l.position.set(q.x, 0.75 + world1Hn(q.x, q.y), q.y);
    l.color.copy(q.lc || col); l.intensity = (q.k || 1) * C.torch * flick * (q.fz !== undefined && typeof l2Flick === 'function' ? l2Flick(q.fz) : 1);
  }
  T3.amb.intensity = C.ambient * powerK; T3.hand.position.copy(cam.position); T3.hand.intensity = C.hand * powerK;
  const fr = Math.floor(tNow * 9) % 4; for (const k in (T3.mc || {})) T3.mc[k].skin.emissiveIntensity = 0.45 + 0.2 * Math.sin(tNow * 3); for (const k in (T3.mw || {})) T3.mw[k].skin.emissiveIntensity = T3.mw[k].blob.emissiveIntensity = 0.28 + 0.12 * Math.sin(tNow * 3); for (const t of T3.torchMats) t.mat.map = t.frames[fr];
  { const hb = 0.35 + 0.6 * Math.pow(Math.max(0, Math.sin(tNow * 3.1)), 3); for (const m of HW.pulse) m.emissiveIntensity = hb; }   // le crepe incandescenti battono come un cuore   // fiamme delle torce animate; le crepe dei demoni pulsano
  if (doorAnim && T3.doorTex) T3.doorTex.needsUpdate = true;
  // mostri
  for (const e of enemies) {
    if ((e.x - px) ** 2 + (e.y - py) ** 2 > (T3.mobs.has(e) ? T3R.keep : T3R.make)) continue;   // piano grande: il modello nasce solo quando ci si avvicina (32 celle) e sparisce quando ci si allontana (40)
    const dd0 = (e.x - px) ** 2 + (e.y - py) ** 2;
    let m = t3Get(T3.mobs, e, () => t3NewMob(e, dd0 > T3W_FULL)), u = m.userData; const T = TYPES[e.type] || TYPES.demon;
    if (u.proxy && dd0 < T3W_FULL) {   // ci si e avvicinati: il demone che era solo occhi diventa il modello vero (stesso punto, stessa direzione)
      const nm = t3NewMob(e, false), nu = nm.userData;
      nu.px = u.px; nu.py = u.py; nu.hd = u.hd; nu.yaw = u.yaw; nu.deadEyes = u.deadEyes; nm.position.copy(m.position); nm.rotation.y = m.rotation.y;
      T3.root.remove(m); T3.mobs.set(e, nm); T3.root.add(nm); nm.userData.f = T3.stamp; m = nm; u = nu;
    }
    if (!e.alive && !e.bp) { e.bp = true; try { t3BloodPool(e, u); } catch (err) { if (!T3.blErr) { T3.blErr = 1; console.error('Sangue 3D:', err); } } }   // demone ucciso: pozza di sangue sotto di lui
    const d2 = (e.x - px) ** 2 + (e.y - py) ** 2, dx = e.x - u.px, dy = e.y - u.py, mv = Math.hypot(dx, dy);
    m.visible = d2 < 2025; u.px = e.x; u.py = e.y; if (!m.visible) continue;   // da lontano si vedono solo gli occhi
    m.position.set(e.x, world1H(e.x, e.y) + (T.lift ? T.lift + Math.sin(tNow * 3 + e.x) * 0.04 : 0), e.y);
    if (mv > 0.002) u.hd = Math.atan2(dx, dy);
    if (e.alive && e.foe && e.foe.alive) u.hd = Math.atan2(e.foe.x - e.x, e.foe.y - e.y);   // rissa tra mostri: guarda il rivale (prima si girava verso il giocatore e il corpo si contorceva)
    else if (e.alive && (e.state === 'attack' || e.state === 'summon' || T.boss || e.fc)) u.hd = Math.atan2(px - e.x, py - e.y);
    (u.anim || (u.glb ? t3AnimW : t3Anim))(m, e, mv, d2); if (u.bomb) t3BombFx(u, e);   // u.anim: animazione propria del modello (il ghoul 3D del piano 2 usa t3AnimG)
    if (!e.alive && e.burned && d2 < 400 && !u.proxy && !u.ghost) { try { t3Burn(m, e, u, d2); } catch (err) { if (!T3.blErr) { T3.blErr = 1; console.error('Carbonizzazione 3D:', err); } } }   // morto bruciato: corpo carbonizzato, brace e fumo
    // barra vita: compare solo dopo il primo colpo
    const show = e.alive && e.hp < e.mhp && d2 < 144, b = t3Get(T3.bars, e, () => { const g = new THREE.Group(), mk = (c, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.04), new THREE.MeshBasicMaterial({ color: c, fog: false })); o.position.z = z; g.add(o); return o; }; mk(0x000000, 0); g.userData.fg = mk(0xdd2222, 0.001); return g; });
    b.visible = show; if (show) { const q = Math.max(0, e.hp / e.mhp); b.position.set(e.x, world1H(e.x, e.y) + u.sc * 0.98 + 0.12, e.y); b.quaternion.copy(cam.quaternion); b.userData.fg.scale.x = Math.max(0.001, q); b.userData.fg.position.x = -0.2 * (1 - q); }
  }
  t3Stale(T3.mobs); t3Stale(T3.bars);
  // colpi, fiamme, esplosioni e bagliori (sprite additivi + luci dinamiche)
  t3Fx(); t3FxLights();
  // raccoglibili: modelli 3D (medikit, munizioni, armi, armature) che ruotano e fluttuano, con un alone luminoso
  for (const q of pickups) {
    if (q.taken || (q.x - px) ** 2 + (q.y - py) ** 2 > (T3.pick.has(q) ? T3R.keep : T3R.make)) continue;
    const key = q.kind === 'arm' ? 'arm' + q.t : q.kind === 'ammo' ? 'ammo' + q.w : q.kind;
    const m = t3Get(T3.pick, q, () => t3Pickup(key));
    m.position.set(q.x, 0.22 + world1H(q.x, q.y) + Math.sin(tNow * 2.5 + q.x) * 0.03, q.y); m.rotation.y = tNow * 1.5;
    if (m.userData.halo) m.userData.halo.material.opacity = 0.4 + 0.12 * Math.sin(tNow * 4 + q.x * 2);
  }
  t3Stale(T3.pick);
  // oggetti di scena
  for (const q of props) {
    if ((q.x - px) ** 2 + (q.y - py) ** 2 > (T3.prop.has(q) ? T3R.keep : T3R.make)) continue;
    const m = t3Get(T3.prop, q, () => { const o = (curFloor === 1 && typeof t3Props2 === 'function') ? t3Props2(q) : (curFloor === 3 && typeof t3Props3 === 'function') ? t3Props3(q) : (curFloor === 2 && typeof t3Props4 === 'function') ? t3Props4(q) : t3Props(q); o.position.set(q.x, world1H(q.x, q.y), q.y); return o; });
    if (m.userData.lid) m.userData.lid.rotation.x = q.open ? -1.2 : 0;
    const u = m.userData;   // colpito: il modello trema per un attimo
    if (u.hp === undefined) u.hp = q.hp; if (q.hp < u.hp) u.shake = 0.3; u.hp = q.hp;
    if (u.shake > 0) { u.shake -= T3.dt; const k = Math.max(0, u.shake) / 0.3; m.rotation.x = Math.sin(tNow * 70) * 0.06 * k; m.rotation.z = Math.cos(tNow * 63) * 0.06 * k; }
    else if (m.rotation.x || m.rotation.z) m.rotation.x = m.rotation.z = 0;
  }
  // lampadari appesi al soffitto
  for (const c of chands) {
    if ((c.x - px) ** 2 + (c.y - py) ** 2 > (T3.prop.has(c) ? T3R.keep : T3R.make)) continue;
    const m = t3Get(T3.prop, c, () => { if (curFloor === 1 && typeof t3Chand2 === 'function') return t3Chand2(c); if (curFloor === 3 && typeof t3Chand3 === 'function') return t3Chand3(c); if (curFloor === 2 && typeof t3Chand4 === 'function') return t3Chand4(c); const g = new THREE.Group(); for (const p of t3PropGeo('chand', t3MChand)) g.add(new THREE.Mesh(p.g, p.m)); g.position.set(c.x, world1C(c.x, c.y) - 1, c.y); return g; });
  }
  t3Stale(T3.prop);
  for (const d of debris) {   // schegge lanciate dalla rottura
    const m = t3Get(T3.deb, d, () => t3Chip(d));
    m.position.set(d.x, world1H(d.x, d.y) + d.z, d.y); m.rotation.set(tNow * 9 + m.userData.sd, tNow * 7, m.userData.sd * 3); m.scale.setScalar(m.userData.sc * Math.min(1, d.life / 0.25));
  }
  t3Stale(T3.deb);
  t3BreakStep(T3.dt);
  try { t3MarksStep(); } catch (err) { if (!T3.wmErr) { T3.wmErr = 1; console.error('Segni d\'impatto 3D:', err); } }   // prepara i segni d'impatto sui muri, uno per fotogramma
  try { if (!T3.bl) t3BloodGet(); t3BloodStep(T3.dt); } catch (err) { if (!T3.blErr) { T3.blErr = 1; console.error('Sangue 3D:', err); } }   // sangue: spruzzi e pozze
  if (curFloor === 1 && typeof t3Sync2 === 'function') { try { t3Sync2(); } catch (err) { if (!T3.l2Err) { T3.l2Err = 1; console.error('Piano 2 in 3D (aggiornamento):', err); } } }   // sfarfallio delle lampade e bolle dei ghoul
  if (curFloor === 2 && typeof t3Sync4 === 'function') { try { t3Sync4(); } catch (err) { if (!T3.l4Err) { T3.l4Err = 1; console.error('Piano 4 in 3D (aggiornamento):', err); } } }
  if (curFloor === 3 && typeof t3Sync3 === 'function') { try { t3Sync3(); } catch (err) { if (!T3.l3Err) { T3.l3Err = 1; console.error('Piano 3 in 3D (aggiornamento):', err); } } }   // fiamme, lucciole, acqua, nebbia e luci degli orbi delle streghe
  world1Sync3D();
}

// ghoul bombarolo: fascio di candelotti di dinamite legati al torace (carta rossa con etichetta TNT, tappi e anelli di metallo, nastro nero, cinghie di cuoio,
// micce collegate a un detonatore con un LED che lampeggia a ogni ticchettio: e.bfl, vedi bombAI). Tutto unito in pochi pezzi per non pesare sulla scheda video.
function t3DynTex() {   // carta del candelotto: rosso scuro con fibre, bordi arrotolati, etichetta crema con la scritta TNT, nastro nero, macchie di fuliggine
  if (T3.dynTex) return T3.dynTex;
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#9c1414'); gr.addColorStop(0.5, '#c42222'); gr.addColorStop(1, '#8a1010'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,200,180,0.06)' : 'rgba(40,0,0,0.14)'; g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 3, 4 + Math.random() * 30); }
  g.fillStyle = 'rgba(30,0,0,0.55)'; g.fillRect(0, 0, W, 20); g.fillRect(0, H - 20, W, 20);
  g.fillStyle = '#e6dac0'; g.fillRect(64, 34, 196, H - 68); g.strokeStyle = '#1a0a0a'; g.lineWidth = 3; g.strokeRect(70, 40, 184, H - 80);
  g.save(); g.translate(162, H / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#141010'; g.textAlign = 'center'; g.font = 'bold 58px Impact, sans-serif'; g.fillText('TNT', 0, -22); g.font = 'bold 25px sans-serif'; g.fillText('DYNAMITE', 0, 16); g.font = 'bold 15px sans-serif'; g.fillText('DANGER - EXPLOSIVE', 0, 42); g.restore();
  g.fillStyle = 'rgba(14,12,12,0.92)'; g.fillRect(0, 56, W, 12); g.fillRect(0, H - 70, W, 12);   // nastro nero
  for (let i = 0; i < 26; i++) { const x = Math.random() * W, y = Math.random() * H, r = 8 + Math.random() * 30, s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, 'rgba(10,6,4,0.35)'); s.addColorStop(1, 'rgba(10,6,4,0)'); g.fillStyle = s; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  const tx = new THREE.CanvasTexture(c); try { tx.anisotropy = T3.gl.capabilities.getMaxAnisotropy(); } catch (err) { }
  return (T3.dynTex = tx);
}
function t3Merge(list) {   // unisce piu geometrie (matrici gia applicate) in una sola
  const P = [], Nn = [], U = [], I = []; let o = 0;
  for (const g of list) { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); Nn.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); } if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o); else for (let i = 0; i < p.count; i++) I.push(i + o); o += p.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); m.setIndex(I); return m;
}
function t3BombRig(m, e) {
  const u = m.userData, G = typeof l2GLoad === 'function' ? l2GLoad() : null;
  if (!G || !G.ok || !u.sk || !G.I || G.I.Spine2 === undefined) return;
  const i = G.I.Spine2, b = G.meta.bones[i], w = G.W[i].clone().conjugate(), V = THREE.Vector3, Qt = THREE.Quaternion;
  const mx = (x, y, z, rot, sc) => { const q = w.clone(); if (rot) q.multiply(rot); return new THREE.Matrix4().compose(new V(x - b.wp[0], y - b.wp[1], z - b.wp[2]).applyQuaternion(w), q, sc || new V(1, 1, 1)); };
  const Rq = (ax, ay, az) => new Qt().setFromEuler(new THREE.Euler(ax, ay, az)), L = { stick: [], metal: [], leather: [], fuse: [], wire: [] };
  const add = (k, geo, x, y, z, rot, sc) => { try { L[k].push(geo.clone().applyMatrix4(mx(x, y, z, rot, sc))); } catch (err) { T3.rigErr = T3.rigErr || ('add: ' + (err && err.message)); } };
  const body = new THREE.CylinderGeometry(0.02, 0.02, 0.2, 18, 1, true), cap = new THREE.CircleGeometry(0.0195, 18), ring = new THREE.TorusGeometry(0.0205, 0.0032, 6, 18), strap = new THREE.BoxGeometry(0.2, 0.012, 0.012);
  const sticks = [[-0.063, 0.76, 0.106, 0, 0], [-0.021, 0.76, 0.114, 0, 0], [0.021, 0.76, 0.114, 0, 0], [0.063, 0.76, 0.106, 0, 0], [-0.112, 0.74, 0.04, 0, 0.3], [0.112, 0.74, 0.04, 0, -0.3], [-0.04, 0.79, -0.108, 0, 0], [0.04, 0.79, -0.108, 0, 0]];
  for (const [x, y, z, rx, rz] of sticks) {
    const q = Rq(rx, 0, rz); add('stick', body, x, y, z, q);
    for (const s of [-1, 1]) { const dy = s * 0.1, p = new V(Math.sin(-rz) * dy * -1, Math.cos(rz) * dy, 0); add('metal', ring, x + p.x, y + p.y, z, Rq(Math.PI / 2 + rx, 0, rz)); add('metal', cap, x + p.x * 1.02, y + p.y * 1.02, z, Rq(s > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0).premultiply(q.clone())); }
  }
  for (const y of [0.71, 0.81]) { add('leather', strap, 0, y, 0.138, null, null); add('metal', new THREE.BoxGeometry(0.022, 0.02, 0.016), 0.07, y, 0.142, null); }   // cinghie con fibbia
  for (const y of [0.7, 0.8]) add('leather', new THREE.TorusGeometry(0.118, 0.007, 6, 28), 0, y, 0.0, Rq(Math.PI / 2, 0, 0), new V(1, 0.82, 1));   // cinghia che gira intorno al torace
  const det = new V(0, 0.935, 0.13);   // detonatore a scatola con i fili delle micce
  add('metal', new THREE.BoxGeometry(0.075, 0.036, 0.026), det.x, det.y, det.z, null); add('metal', new THREE.CylinderGeometry(0.008, 0.008, 0.03, 8), det.x - 0.03, det.y + 0.03, det.z, null);
  for (const [x, , z] of sticks.slice(0, 4)) {
    add('fuse', new THREE.CylinderGeometry(0.0032, 0.0032, 0.05, 6), x, 0.87, z, Rq(0.2, 0, x > 0 ? -0.3 : 0.3));
    const pts = [new V(x, 0.89, z + 0.01), new V(x * 0.7, 0.92, z + 0.035), new V(x * 0.3, 0.925, det.z + 0.01), new V(0, 0.935, det.z)].map(p => new V(p.x - b.wp[0], p.y - b.wp[1], p.z - b.wp[2]).applyQuaternion(w));
    try { L.wire.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0028, 5, false)); } catch (err) { T3.rigErr = T3.rigErr || ('fili: ' + (err && err.message)); }
  }
  let tex = null; try { tex = t3DynTex(); } catch (err) { T3.rigErr = T3.rigErr || ('texture: ' + (err && err.message)); }
  const mat = new THREE.MeshStandardMaterial(tex ? { map: tex, bumpMap: tex, bumpScale: 0.7, roughness: 0.7, emissive: 0xff2a00, emissiveIntensity: 0, side: THREE.DoubleSide } : { color: 0xb01818, roughness: 0.7, emissive: 0xff2a00, emissiveIntensity: 0 });
  const mats = { stick: mat, metal: new THREE.MeshStandardMaterial({ color: 0x4a4a50, roughness: 0.4, metalness: 0.8 }), leather: new THREE.MeshStandardMaterial({ color: 0x4a3018, roughness: 0.9 }), fuse: new THREE.MeshStandardMaterial({ color: 0xd8cfa8, roughness: 0.9 }), wire: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }) };
  const parent = u.sk[i];
  for (const k in L) { if (!L[k].length) continue; try { const mesh = new THREE.Mesh(t3Merge(L[k]), mats[k]); parent.add(mesh); if (u.all) u.all.push(mesh); } catch (err) { T3.rigErr = T3.rigErr || (k + ': ' + (err && err.message)); } }
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), new THREE.MeshBasicMaterial({ color: 0x3a0a04, fog: false })), spark = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0 }));
  const tx = T3.haloTex || (typeof SH !== 'undefined' && SH.haloW ? (T3.haloTex = new THREE.CanvasTexture(SH.haloW)) : null), glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: 0xff3010, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));   // senza la texture dell'alone sarebbe un quadrato: in quel caso resta invisibile
  const put = (o, x, y, z) => { o.position.set(x - b.wp[0], y - b.wp[1], z - b.wp[2]).applyQuaternion(w); parent.add(o); if (u.all) u.all.push(o); };
  put(led, 0.022, 0.943, 0.146); put(spark, -0.03, 0.9, 0.13); if (tx) { put(glow, 0, 0.8, 0.17); glow.scale.set(0.55, 0.55, 1); } else glow.visible = false;
  u.bomb = { mat, led, spark, glow, ph: Math.random() * 6.28 };
}
function t3BombFx(u, e) {   // lucina del detonatore e bagliore: prima di scattare lampeggia piano (un lampo ogni ~0,9 s) per farlo riconoscere da lontano; poi a ritmo del ticchettio
  const z = u.bomb; let f = 0;
  if (e.alive) f = e.act && e.bfi ? Math.max(0, Math.min(1, e.bfl / e.bfi)) : (Math.sin(tNow * 7 + z.ph) > 0.45 ? 1 : 0);
  z.mat.emissiveIntensity = 1.6 * f; z.glow.material.opacity = 0.95 * f; z.led.material.color.setHex(f > 0.15 ? 0xff3a18 : 0x3a0a04); z.spark.material.opacity = e.alive ? 0.35 + 0.65 * f : 0;
}
// il modello del mostro: il ghoul ha il suo (level2.js); se non si riesce a costruirlo si usa quello del demone
function t3NewMob(e, far) {
  if (e.type === 'wraith' && typeof t3Wraith === 'function') { try { return t3Wraith(e); } catch (err) { if (!T3.wrErr) { T3.wrErr = 1; console.error('Spettro 3D non disponibile, uso il demone:', err); } } }
  if (e.type === 'witch' && typeof t3Witch === 'function') { try { return t3Witch(e); } catch (err) { if (!T3.wiErr) { T3.wiErr = 1; console.error('Strega 3D non disponibile, uso il demone:', err); } } }
  if (e.type === 'ghoul' && typeof t3Ghoul === 'function') {
    let gm = null; try { gm = t3Ghoul(e); } catch (err) { if (!T3.ghErr) { T3.ghErr = 1; console.error('Ghoul 3D non disponibile, uso il demone:', err); } }
    if (gm) { if (e.bomb) { try { t3BombRig(gm, e); } catch (err) { T3.rigErr = T3.rigErr || ('' + (err && err.message)); console.error('Dinamite 3D non disponibile (il ghoul resta un ghoul):', err); } } return gm; }   // un errore nella dinamite non deve mai sostituire il ghoul con un demone
  }
  if (e.type === 'demon') { try { return far ? t3MobWLite(e) : t3MobW(e); } catch (err) { if (!T3.wErr) { T3.wErr = 1; console.error('Demone 3D (modello GLB) non disponibile, uso quello procedurale:', err); } } }
  return t3Mob(e);
}

function t3Tag(s) {
  if (T3.rigErr && s) s += ' | dinamite: ' + T3.rigErr;   // scritta in alto: versione e motore usato
  const el = document.querySelector('#hudInfo span'); if (!el) return;
  const t = 'CASTEDDISH v6' + (s ? ' [' + s + ']' : ''); if (el.textContent !== t) el.textContent = t;
}

// Chiamata da render(): restituisce true se il fotogramma e stato disegnato in 3D
// =====================================================================================================================
// BRACCIO E ARMI IN PRIMA PERSONA (3D)
// Una scena separata, disegnata sopra il mondo con la profondita azzerata (l'arma non entra mai nei muri): braccio martoriato
// (pelle con vene, manica di cuoio a brandelli, bende, muscolo scoperto, suture, manetta con catena) e le 8 armi in versione horror.
// Rinculo, ondeggio del passo, ritardo nelle rotazioni, cambio arma, carica del lancio e lampi di bocca sono animati.
// =====================================================================================================================
const VMW = [   // s: scala; zg: distanza dell'impugnatura dalla camera; gx: posizione orizzontale sullo schermo (-1..1); top: altezza massima sopra l'impugnatura; gy: altezza sullo schermo (se manca, si ricava da top);
                // muz: bocca; fr: raggio del lampo; lc: colore della luce; rec: rinculo (m); rise: impennata (rad). L'arma punta sempre verso il mirino.
  { s: 1.15, zg: 0.40, gx: 0.24, top: 0.09, muz: [0, 0.055, -0.205], fr: 0.075, lc: 0xffb050, rec: 0.045, rise: 0.12 },   // 0 pistola
  { s: 0.85, zg: 0.38, gx: 0.26, top: 0.07, muz: [0, 0.03, -0.53], fr: 0.12, lc: 0xffb050, rec: 0.08, rise: 0.2 },      // 1 fucile
  { s: 0.8, zg: 0.42, gx: 0.24, top: 0.13, muz: [0, 0.03, -0.47], fr: 0.08, lc: 0xffb050, rec: 0.02, rise: 0.04 },      // 2 mitra
  { s: 0.7, zg: 0.42, gx: 0.24, top: 0.11, muz: [0, 0.03, -0.66], fr: 0.13, lc: 0xff7a20, rec: 0.075, rise: 0.12 },     // 3 razzi
  { s: 0.8, zg: 0.44, gx: 0.3, top: 0.27, gy: -0.62, muz: null, fr: 0, lc: 0xff9a30, rec: -0.07, rise: -0.25 },          // 4 molotov
  { s: 1.0, zg: 0.4, gx: 0.28, top: 0.1, gy: -0.6, muz: null, fr: 0, lc: 0xffffff, rec: -0.07, rise: -0.25 },            // 5 granata
  { s: 0.85, zg: 0.4, gx: 0.24, top: 0.06, muz: [0, 0.03, -0.44], fr: 0.11, lc: 0xff7a20, rec: 0.012, rise: 0.02 },     // 6 lanciafiamme
  { s: 1.1, zg: 0.42, gx: 0.24, top: 0.11, muz: [0, 0.035, -0.34], fr: 0.1, lc: 0x4dff6a, rec: 0.03, rise: 0.08 }      // 7 plasma
];
for (const W of VMW) {   // posizione e orientamento: impugnatura in basso a destra, canna verso il mirino a 2 m
  const tf = 0.4663, X = W.gx * W.zg * tf * 2, Y = W.gy !== undefined ? W.gy * W.zg * tf : -0.2 * W.zg * tf - W.s * W.top;
  W.pos = [X, Y, -W.zg]; W.ry = Math.atan2(X, 2 - W.zg); W.rx = Math.atan2(-Y, 2 - W.zg);
}

const t3Eul = (f, d) => { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(f[0], f[1], f[2]), new THREE.Vector3(d[0], d[1], d[2]).normalize()), e = new THREE.Euler().setFromQuaternion(q); return [e.x, e.y, e.z]; };

// ---------------------------------------------------------------------------------------------------------------------------------
// MANO 3D IN PRIMA PERSONA
// Costruita per la mano destra attorno a un manico verticale (asse y, raggio R): palmo e dorso dietro (z+), quattro dita con tre falangi
// che partono dalle nocche sul lato destro (x+) e avvolgono il manico, pollice a sinistra; la mano sinistra e la stessa, specchiata.
// Tutto e fatto di tubi lisci (vmhTube): dorso a cuneo con tendini, nocche, giunture con pieghe, polpastrelli e unghie.
// Pelle pulita e normale (materiale 'hand'). Lunghezze e larghezze delle dita sono in VMH.F, il pollice in VMH.TH, il colore in VMH.SK.
// ---------------------------------------------------------------------------------------------------------------------------------
const VMH = {
  SK: '#e3baa3', XK: 0.036, YC: -0.003,   // colore pelle; x delle nocche; y del centro del dorso
  TURN: 0.785,   // rotazione della mano attorno al manico: 0 = palmo dritto dietro, 0.785 = palmo sul lato destro del manico (impugnatura vera); la mano sinistra e speculare
  P: [[-0.056, 0.004, 0.016], [-0.05, 0.011, 0.027], [-0.044, 0.017, 0.032], [-0.034, 0.025, 0.036], [-0.022, 0.032, 0.039], [-0.01, 0.037, 0.0405], [0, 0.039, 0.0415],
    [0.01, 0.037, 0.0425], [0.02, 0.032, 0.0435], [0.03, 0.026, 0.0435], [0.037, 0.021, 0.043], [0.043, 0.015, 0.0405], [0.048, 0.007, 0.032]],   // dorso: x, spessore, semilarghezza
  F: [   // dita (indice, medio, anulare, mignolo): L = lunghezza delle tre falangi, w = semilarghezza alla base
    { L: [0.04, 0.024, 0.02], w: 0.0097 }, { L: [0.044, 0.027, 0.021], w: 0.01 }, { L: [0.041, 0.025, 0.02], w: 0.0094 }, { L: [0.033, 0.019, 0.018], w: 0.0084 }],
  TH: [[0, 0.022, 0.023], [0.12, 0.018, 0.0205], [0.28, 0.0138, 0.0155], [0.4, 0.0119, 0.0135], [0.52, 0.0114, 0.013], [0.62, 0.0123, 0.0134], [0.72, 0.0112, 0.0123], [0.9, 0.0101, 0.0117], [1, 0.0095, 0.011]]   // pollice: u, raggio radiale, semilarghezza
};

const vmhInt = (tb, x) => {   // interpolazione lineare su una tabella [[x, v1, v2...]...]
  if (x <= tb[0][0]) return tb[0].slice(1);
  for (let i = 0; i < tb.length - 1; i++) if (x <= tb[i + 1][0]) { const a = tb[i], b = tb[i + 1], t = (x - a[0]) / (b[0] - a[0]); return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t); }
  return tb[tb.length - 1].slice(1);
};
const vmhG = (s, j, k) => Math.exp(-Math.pow((s - j) / k, 2));   // gobba morbida attorno a j
const vmhSm = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const vmhZin = (x, R) => { const rr = R + 0.004, t = Math.max(-1, Math.min(1, x / (rr * 1.9))); return rr * (0.5 + 0.5 * Math.cos(Math.PI * t)); };   // dove il palmo poggia sul manico
const vmhPr = (x, R) => { const p = vmhInt(VMH.P, x); return [p[0] + 0.35 * (vmhZin(0, R) - vmhZin(x, R)), p[1]]; };   // spessore e semilarghezza del dorso: piu spesso dove il palmo si allontana dal manico, cosi il dorso resta piatto
const vmhSurf = (x, y, R) => { const p = vmhPr(x, R), q = Math.min(1, Math.abs((y - VMH.YC) / p[1])), a = p[0] / 2; return vmhZin(x, R) + a + a * Math.pow(1 - Math.pow(q, 2.6), 1 / 2.6); };   // quota del dorso in (x, y)

function vmhTube(rs, seg, n) {   // tubo liscio lungo una spezzata. Anello: { c: centro, d: verso del "dorso", a: raggio lungo d, b: raggio laterale, sh: ombra, t: tinta [r,g,b], o: [spostamento lungo d, laterale] }
  seg = seg || 12; n = n || 2.2;
  const N = rs.length, pos = [], uv = [], col = [], idx = [];
  for (let i = 0; i < N; i++) {
    const r = rs[i], p0 = rs[Math.max(0, i - 1)].c, p1 = rs[Math.min(N - 1, i + 1)].c;
    const T = t3nm([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]), k = r.d[0] * T[0] + r.d[1] * T[1] + r.d[2] * T[2];
    const D = t3nm([r.d[0] - T[0] * k, r.d[1] - T[1] * k, r.d[2] - T[2] * k]), W = t3cr(D, T);
    const sh = r.sh === undefined ? 1 : r.sh, t = r.t || [1, 1, 1], o = r.o || [0, 0];
    for (let j = 0; j < seg; j++) {
      const an = j / seg * 6.2831853, cx = Math.cos(an), sy = Math.sin(an);
      const lx = o[0] + r.a * Math.sign(cx) * Math.pow(Math.abs(cx), 2 / n), ly = o[1] + r.b * Math.sign(sy) * Math.pow(Math.abs(sy), 2 / n);
      pos.push(r.c[0] + D[0] * lx + W[0] * ly, r.c[1] + D[1] * lx + W[1] * ly, r.c[2] + D[2] * lx + W[2] * ly);
      uv.push(j / seg, i / Math.max(1, N - 1)); col.push(sh * t[0], sh * t[1], sh * t[2]);
    }
  }
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; idx.push(a, c, b, b, c, d); }
  for (const e of [0, N - 1]) {   // tappi alle due estremita
    const ci = pos.length / 3, r = rs[e], sh = r.sh === undefined ? 1 : r.sh, t = r.t || [1, 1, 1]; let sx = 0, sy = 0, sz = 0;
    for (let j = 0; j < seg; j++) { const q = (e * seg + j) * 3; sx += pos[q]; sy += pos[q + 1]; sz += pos[q + 2]; }
    pos.push(sx / seg, sy / seg, sz / seg); uv.push(0.5, e ? 1 : 0); col.push(sh * t[0], sh * t[1], sh * t[2]);
    for (let j = 0; j < seg; j++) { const a = e * seg + j, b = e * seg + (j + 1) % seg; if (e) idx.push(ci, b, a); else idx.push(ci, a, b); }
  }
  return t3Geo(pos, uv, col, idx);
}

function vmhPath(K, rc) {   // dal punto K (x, z): un tratto dritto tangente al manico (raggio rc), poi l'arco attorno al manico; s = strada percorsa da K (negativa: prima di K)
  const d = Math.hypot(K[0], K[1]), r = Math.min(rc, d * 0.92), aT = Math.atan2(K[0], K[1]) + Math.acos(r / d), Lt = Math.sqrt(d * d - r * r);
  const tx = Math.cos(aT), tz = -Math.sin(aT), nx = Math.sin(aT), nz = Math.cos(aT);
  return (s) => {
    if (s <= Lt) return { p: [r * nx + tx * (s - Lt), r * nz + tz * (s - Lt)], n: [nx, nz] };
    const a = aT + (s - Lt) / r; return { p: [r * Math.sin(a), r * Math.cos(a)], n: [Math.sin(a), Math.cos(a)] };
  };
}


function vmhOnBack(B, R, pts, o) {   // tubo sottile che segue la superficie del dorso: pts [[x, y]...]; o: { k: materiale, c: colore, a, b: raggi, lift: altezza }
  const rs = pts.map(q => ({ c: [q[0], q[1], vmhSurf(q[0], q[1], R) + o.lift], d: [0, 0, 1], a: o.a, b: o.b || o.a }));
  B.add('hand', vmhTube(rs, o.seg || 6, 2), [0, 0, 0], o.c, { ao: false, nz: 0.12, uk: 10 });
}

function vmhFinger(B, R, i) {   // un dito: tre falangi che avvolgono il manico, giunture con pieghe, polpastrello, unghia
  const F = VMH.F[i], y = 0.0275 - 0.0205 * i, SK = VMH.SK, XK = VMH.XK;
  const zk = vmhZin(XK, R) + vmhPr(XK, R)[0] / 2, path = vmhPath([XK, zk], R + 0.0072 * F.w / 0.0097);
  const j1 = F.L[0], j2 = j1 + F.L[1], Lt = j2 + F.L[2], w1 = F.w * 0.78, cap = 0.0065;
  const prof = (s) => {   // forma del dito alla distanza s dalla nocca: raggi, gobbe alle giunture, pieghe e colore
    const w = F.w + (w1 - F.w) * Math.max(0, Math.min(1, s / Lt)), bump = 1 + 0.11 * vmhG(s, j1, 0.005) + 0.075 * vmhG(s, j2, 0.0042);
    const gr = Math.max(Math.exp(-Math.pow((Math.abs(s - j1) - 0.0042) / 0.0013, 2)), Math.exp(-Math.pow((Math.abs(s - j2) - 0.0038) / 0.0012, 2)));
    const jt = Math.max(vmhG(s, j1, 0.006), vmhG(s, j2, 0.005)), pad = vmhSm((s - j2 - 0.002) / 0.012);
    return { a: 0.86 * w * bump * (1 - 0.04 * gr), b: w * bump * (1 - 0.04 * gr), sh: 1 - 0.1 * gr, a0: 0.86 * w * bump, t: [1, 1 - 0.03 * jt - 0.02 * pad, 1 - 0.04 * jt - 0.03 * pad] };
  };
  const rs = [], ring = (s, k) => { const q = path(s), p = prof(Math.max(0, s)); rs.push({ c: [q.p[0], y, q.p[1]], d: [q.n[0], 0, q.n[1]], a: p.a * k, b: p.b * k, sh: p.sh, t: p.t }); };
  for (let s = -0.007; s < Lt - 0.001; s += 0.0032) ring(s, 1);
  ring(Lt, 1);
  for (const f of [0.35, 0.7, 1.0, 1.25, 1.42, 1.53]) ring(Lt + cap * Math.sin(f), Math.cos(f));   // punta arrotondata
  B.add('hand', vmhTube(rs, 12, 2.2), [0, 0, 0], SK, { ao: false, nz: 0.12, uk: 10 });
  B.sph('hand', [0.0108, 0.0102, 0.0108], [XK + 0.004, y, zk + 0.004], SK, { w: 12, h: 8, ao: false, nz: 0.12, uk: 10 });   // nocca
  const bw = 0.0052 * F.w / 0.0097, nr = [];   // unghia pulita: guscio sottile sopra la punta del dito, rosata alla base e piu chiara al bordo
  const s0 = Lt - 0.0125, s1 = Lt - 0.0005, n = Math.round((s1 - s0) / 0.0022);
  for (let k = 0; k <= n; k++) { const u = k / n, s = s0 + (s1 - s0) * u, q = path(s), p = prof(s); nr.push({ c: [q.p[0], y, q.p[1]], d: [q.n[0], 0, q.n[1]], a: 0.0012, b: bw * (0.8 + 0.2 * vmhSm(u * 3)) * (k === n ? 0.82 : 1), o: [p.a0 + 0.0001, 0], t: [1.02 + 0.03 * u, 0.98 + 0.03 * u, 0.97 + 0.03 * u] }); }
  B.add('hand', vmhTube(nr, 10, 2.6), [0, 0, 0], '#f3d3c6', { ao: false, nz: 0.05 });
}

function vmhThumb(B, R) {   // pollice: parte dal rilievo del palmo (tenar) e sale lungo il lato sinistro del manico
  const SK = VMH.SK, rt = R + 0.0105, dA = 0.06 / (R + 0.016), a0 = -0.55;
  const P = (u) => { const a = a0 - dA * Math.pow(u, 0.85), r = rt + 0.011 * Math.pow(1 - u, 1.6); return { c: [r * Math.sin(a), 0.016 + 0.05 * u, r * Math.cos(a)], d: [Math.sin(a), 0, Math.cos(a)] }; };
  const prof = (u) => {
    const q = vmhInt(VMH.TH, Math.min(1, u)), bump = 1 + 0.1 * vmhG(u, 0.62, 0.05) + 0.06 * vmhG(u, 0.34, 0.05), gr = Math.exp(-Math.pow((Math.abs(u - 0.62) - 0.05) / 0.016, 2)), jt = vmhG(u, 0.62, 0.07);
    return { a: q[0] * bump * (1 - 0.04 * gr), b: q[1] * bump * (1 - 0.04 * gr), a0: q[0] * bump, sh: 1 - 0.1 * gr, t: [1, 1 - 0.03 * jt, 1 - 0.04 * jt] };
  };
  const rs = [], n = 24;
  for (let k = 0; k <= n; k++) { const u = k / n, q = P(u), p = prof(u); rs.push({ c: q.c, d: q.d, a: p.a, b: p.b, sh: p.sh, t: p.t }); }
  const e = P(1), e0 = P(0.96), T = t3nm([e.c[0] - e0.c[0], e.c[1] - e0.c[1], e.c[2] - e0.c[2]]), pe = prof(1);
  for (const f of [0.35, 0.7, 1.0, 1.25, 1.42, 1.53]) { const L = 0.0075 * Math.sin(f), k = Math.cos(f); rs.push({ c: [e.c[0] + T[0] * L, e.c[1] + T[1] * L, e.c[2] + T[2] * L], d: e.d, a: pe.a * k, b: pe.b * k, sh: 1, t: [1, 0.98, 0.97] }); }
  B.add('hand', vmhTube(rs, 12, 2.2), [0, 0, 0], SK, { ao: false, nz: 0.12, uk: 10 });
  const nr = [];   // unghia del pollice
  for (let k = 0; k <= 7; k++) { const u = 0.8 + 0.185 * k / 7, q = P(u), p = prof(u); nr.push({ c: q.c, d: q.d, a: 0.0013, b: 0.0072 * (0.8 + 0.2 * vmhSm(k / 7 * 3)) * (k === 7 ? 0.85 : 1), o: [p.a0 + 0.0001, 0], t: [1.02 + 0.03 * k / 7, 0.98 + 0.03 * k / 7, 0.97 + 0.03 * k / 7] }); }
  B.add('hand', vmhTube(nr, 10, 2.6), [0, 0, 0], '#f3d3c6', { ao: false, nz: 0.05 });
}

function vmhBack(B, R) {   // dettagli sul dorso: tendini estensori, dal polso a ogni nocca (appena accennati)
  for (let i = 0; i < 4; i++) {
    const yk = 0.0275 - 0.0205 * i, pts = []; for (let k = 0; k <= 5; k++) { const x = -0.012 + k * 0.0092; pts.push([x, VMH.YC + (yk - VMH.YC) * (0.55 + 0.45 * k / 5)]); }
    vmhOnBack(B, R, pts, { c: VMH.SK, a: 0.0021, b: 0.0024, lift: 0.0003 });
  }
}

function t3VMHand(B, p, r, left, R) {   // mano che stringe un'impugnatura (asse y, raggio R); palmo dietro, dita che girano davanti, pollice sul lato; left = speculare
  R = R || 0.02;
  B.in(p, r, left ? [-1, 1, 1] : null, () => B.in([0, 0, 0], [0, VMH.TURN, 0], null, () => {
    const rs = VMH.P.map(q => { const T = vmhPr(q[0], R)[0]; return { c: [q[0], VMH.YC, vmhZin(q[0], R) + T / 2], d: [0, 0, 1], a: T / 2, b: q[2], sh: (q[0] < -0.044 || q[0] > 0.043) ? 0.96 : 1 }; });
    B.add('hand', vmhTube(rs, 18, 2.6), [0, 0, 0], VMH.SK, { ao: false, nz: 0.12, uk: 10 });   // palmo e dorso
    for (let i = 0; i < 4; i++) vmhFinger(B, R, i);
    vmhThumb(B, R); vmhBack(B, R);
  }));
}

function t3VMForearm(B, a, b) {   // avambraccio martoriato: pelle e vene, manica di cuoio a brandelli, bende, muscolo scoperto con tendini, osso che spunta, suture, manetta con catena
  const SK = '#d9b3a0', CL = '#5e4232', d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]), n = d.map(v => v / L);
  const at = (t, o) => [a[0] + d[0] * t + (o ? o[0] : 0), a[1] + d[1] * t + (o ? o[1] : 0), a[2] + d[2] * t + (o ? o[2] : 0)];
  const u = t3nm(t3cr(n, [0, 1, 0])), up = t3nm(t3cr(u, n)), mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k], add = (v, w) => [v[0] + w[0], v[1] + w[1], v[2] + w[2]];
  const ey = t3Eul([0, 1, 0], n), ez = t3Eul([0, 0, 1], n);
  const FT = [[-0.1, 0.0255, 0.0225], [-0.06, 0.0255, 0.0225], [0, 0.0275, 0.0235], [0.06, 0.0268, 0.0232], [0.12, 0.0275, 0.0245], [0.2, 0.03, 0.0275], [0.3, 0.0335, 0.032], [0.42, 0.0365, 0.0355], [0.55, 0.039, 0.039], [0.7, 0.041, 0.041], [0.85, 0.0425, 0.0425], [1, 0.043, 0.043]];
  B.add('hand', vmhTube(FT.map(q => ({ c: at(q[0]), d: [0, 1, 0], a: q[1], b: q[2], sh: 1 - 0.06 * vmhG(q[0], 0.02, 0.025) })), 16, 2.2), [0, 0, 0], VMH.SK, { ao: false, nz: 0.12, uk: 10 });   // pelle: tubo ovale al polso che si allarga verso il gomito; parte dentro la mano
  B.seg('wood', at(0.42), at(1), 0.047, 0.058, CL, 14);   // manica di cuoio
  for (let i = 0; i < 8; i++) { const ang = i * 0.8, o = add(mul(u, Math.cos(ang) * 0.049), mul(up, Math.sin(ang) * 0.049)); B.box('wood', [0.016, 0.05, 0.004], at(0.4 - 0.025 * (i % 2), o), CL, { r: ey }); }   // brandelli
  for (let i = 0; i < 3; i++) B.tor('bone', [0.033 + i * 0.0015, 0.0075, 4, 12], at(0.08 + i * 0.075), i === 1 ? '#8a5a48' : '#b8a888', { r: ez });   // bende sporche
  B.sph('flesh', [0.03, 0.018, 0.055], at(0.26, mul(up, 0.027)), '#8a2a32', { w: 9, h: 6, r: ez });   // muscolo scoperto
  for (let i = 0; i < 4; i++) { const o = add(mul(up, 0.04), mul(u, -0.012 + 0.008 * i)); B.seg('flesh', at(0.2, o), at(0.34, o), 0.0035, 0.0035, '#e0a8a0', 4); }   // tendini
  B.cone('bone', [0.011, 0.05, 6], at(0.52, add(mul(up, 0.04), mul(u, 0.012))), '#e6dcc0', { r: t3Eul([0, 1, 0], add(up, mul(n, -0.3))) });   // osso che spunta
  B.box('flesh', [0.05, 0.003, 0.004], at(0.72, mul(up, 0.048)), '#2a1410', { r: t3Eul([1, 0, 0], u) });   // cicatrice cucita
  for (let i = 0; i < 6; i++) B.box('flesh', [0.003, 0.004, 0.016], at(0.72, add(mul(up, 0.048), mul(u, -0.02 + i * 0.008))), '#1a0c0a', { r: ez });
  B.seg('skin', at(0.04, mul(up, 0.027)), at(0.38, mul(up, 0.033)), 0.0025, 0.0025, '#6a4670', 4); B.seg('skin', at(0.06, add(mul(up, 0.024), mul(u, 0.014))), at(0.3, add(mul(up, 0.03), mul(u, 0.016))), 0.002, 0.002, '#5a3a60', 4);   // vene
  B.tor('iron', [0.036, 0.008, 5, 12], at(0.02), '#7a746c', { r: ez }); B.chain(at(0.02, mul(u, 0.04)), add(at(0.02, mul(u, 0.04)), [0.0, -0.075, 0.01]), 4);   // manetta con catena spezzata
  B.dec(1, 0.06, 0.06, add(at(0.45, mul(up, 0.058)), [0, 0, 0]), [-1.5708, 0, 0]);
}

function t3VMArms(B, hands, arms) {   // hands: [[p, r, left, R]...]; arms: [[a, b]...]
  for (const h of hands) t3VMHand(B, h[0], h[1], h[2], h[3]);
  arms.forEach((a, i) => t3VMForearm(B, [a[0][0] + (i ? -0.03 : 0.03), a[0][1], a[0][2]], a[1]));   // il polso, con la mano ruotata sul manico, sta 3 cm piu verso il lato del braccio (destro il primo, sinistro il secondo)
}

const VMB = [   // corpi delle armi: origine nell'impugnatura, canna verso -z
  (B) => {   // 0 PISTOLA: carrello di ferro corroso, volata nera, impugnatura di legno con un teschio
    B.box('iron', [0.034, 0.034, 0.21], [0, 0.055, -0.075], '#a8a29a', { b: 1.15 });
    for (let i = 0; i < 6; i++) B.box('iron', [0.0348, 0.03, 0.003], [0, 0.056, 0.012 + i * 0.0065], '#26262a');
    B.box('iron', [0.026, 0.024, 0.18], [0, 0.034, -0.09], '#6e6a62'); B.cyl('iron', [0.0105, 0.0105, 0.03, 10], [0, 0.056, -0.19], '#1a1a1e', { r: [1.5708, 0, 0] });
    B.box('iron', [0.004, 0.011, 0.005], [0, 0.079, -0.18], '#d8d2c8'); B.box('iron', [0.016, 0.01, 0.006], [0, 0.077, 0.02], '#2a2a2e');
    B.box('iron', [0.006, 0.03, 0.006], [0, 0.005, -0.07], '#5a564e'); B.box('iron', [0.006, 0.006, 0.05], [0, -0.01, -0.045], '#5a564e'); B.box('iron', [0.005, 0.016, 0.005], [0, 0.02, -0.03], '#3a3630');
    B.seg('wood', [0, 0.025, 0.012], [0, -0.09, 0.034], 0.022, 0.02, '#5a3a22', 8); B.skull([0, -0.1, 0.034], 0.38, [0.5, 0, 0]);
    B.dec(1, 0.05, 0.08, [0, 0.0725, -0.06], [-1.5708, 0, 0]);
  },
  (B) => {   // 1 FUCILE: doppietta con filo spinato attorno alle canne, castello annerito, calcio di legno
    for (const s of [-1, 1]) { B.cyl('iron', [0.0175, 0.0175, 0.48, 12], [s * 0.0185, 0.03, -0.28], '#74706a', { r: [1.5708, 0, 0], b: 1.1 }); B.cyl('iron', [0.0185, 0.0185, 0.012, 12], [s * 0.0185, 0.03, -0.52], '#1a1a1e', { r: [1.5708, 0, 0] }); B.cyl('iron', [0.0125, 0.0125, 0.004, 10], [s * 0.0185, 0.03, -0.527], '#030303', { r: [1.5708, 0, 0], ao: false }); B.box('iron', [0.012, 0.03, 0.012], [s * 0.018, 0.055, 0.0], '#3a3630', { r: [0.5, 0, 0] }); }
    B.box('iron', [0.012, 0.007, 0.46], [0, 0.0535, -0.28], '#5a564e'); B.sph('iron', 0.006, [0, 0.0585, -0.51], '#d8d2c8', { w: 5, h: 4 });
    B.box('iron', [0.074, 0.06, 0.13], [0, 0.012, -0.06], '#4c4842'); B.dec(1, 0.06, 0.1, [0, 0.0425, -0.06], [-1.5708, 0, 0]);
    B.seg('wood', [0, 0.0, 0.03], [0, -0.025, 0.11], 0.034, 0.042, '#5e4026', 8);
    for (const z of [-0.38, -0.45]) { B.tor('iron', [0.042, 0.0028, 4, 18], [0, 0.03, z], '#8a8a82', { s: [1, 0.62, 1] }); for (let i = 0; i < 8; i++) { const a = i * 0.785; B.cone('iron', [0.004, 0.014, 4], [Math.cos(a) * 0.044, 0.03 + Math.sin(a) * 0.028, z], '#9a9a92', { r: [0, 0, a - 1.5708] }); } }
  },
  (B) => {   // 2 MITRA: cassa con nastro di proiettili, teschio sul castello, maniglia, impugnature; le canne ruotanti sono a parte
    B.box('iron', [0.088, 0.082, 0.17], [0, 0.02, -0.07], '#3c3c42'); B.box('iron', [0.092, 0.012, 0.172], [0, 0.065, -0.07], '#2a2a30');
    B.box('iron', [0.075, 0.09, 0.105], [-0.088, -0.004, -0.04], '#4a4a38'); B.box('iron', [0.077, 0.01, 0.107], [-0.088, 0.044, -0.04], '#3a3a2c');
    for (let i = 0; i < 9; i++) { const t = i / 8; B.cyl('iron', [0.0058, 0.0058, 0.034, 6], [-0.055 + t * 0.03, 0.048 + Math.sin(t * 3.14) * 0.03, -0.04 - t * 0.04], '#e6c458', { r: [1.5708, 0.2, 0.3], b: 1.5 }); }
    for (const z of [-0.01, -0.12]) B.box('iron', [0.012, 0.05, 0.012], [0, 0.1, z], '#5a564e'); B.box('iron', [0.012, 0.012, 0.13], [0, 0.126, -0.065], '#5a564e');
    B.skull([0, 0.075, -0.135], 0.32, [0.2, 0, 0]); B.chain([0.044, 0.06, -0.08], [0.06, -0.05, -0.04], 6); B.dec(1, 0.07, 0.1, [0, 0.0715, -0.07], [-1.5708, 0, 0]);
    B.seg('wood', [0, -0.025, 0.0], [0, -0.095, 0.03], 0.021, 0.02, '#4a3020', 8); B.seg('wood', [0, -0.02, -0.3], [0, -0.09, -0.3], 0.019, 0.019, '#4a3020', 8); B.box('iron', [0.05, 0.03, 0.05], [0, -0.01, -0.3], '#3c3c42');
  },
  (B) => {   // 3 RAZZI: tubo verde arrugginito con cinghie di cuoio e catene, ogiva rossa, mirino, teschio dipinto
    const r = { r: [1.5708, 0, 0] };
    B.cyl('iron', [0.048, 0.048, 0.62, 16], [0, 0.03, -0.22], '#7a8a62', r); B.cyl('iron', [0.064, 0.05, 0.07, 16], [0, 0.03, 0.115], '#5a6a48', r); B.cyl('iron', [0.05, 0.05, 0.022, 16], [0, 0.03, -0.54], '#363c2c', r);
    B.cyl('iron', [0.036, 0.036, 0.08, 14], [0, 0.03, -0.565], '#d8d0b0', r); B.cone('iron', [0.038, 0.1, 14], [0, 0.03, -0.655], '#b8402a', { r: [-1.5708, 0, 0] });
    for (const z of [-0.05, -0.3, -0.44]) B.tor('flesh', [0.05, 0.008, 4, 16], [0, 0.03, z], '#3a2418'); for (const z of [-0.12, -0.38]) B.tor('iron', [0.051, 0.005, 4, 16], [0, 0.03, z], '#8a8a82');
    B.cyl('iron', [0.014, 0.014, 0.09, 10], [0, 0.098, -0.2], '#2a2a30', r); B.box('iron', [0.02, 0.025, 0.012], [0, 0.088, -0.17], '#3a3a40');
    B.seg('wood', [0, 0.0, 0.0], [0, -0.085, 0.02], 0.02, 0.019, '#4a3020', 8); B.seg('wood', [0, -0.01, -0.22], [0, -0.09, -0.22], 0.019, 0.019, '#4a3020', 8);
    B.skull([0, 0.085, -0.34], 0.5, [0, 0, 0]); B.dec(1, 0.09, 0.12, [0, 0.0785, -0.12], [-1.5708, 0, 0]); B.chain([-0.05, 0.0, -0.1], [-0.06, -0.06, -0.2], 5);
  },
  null, null,   // 4 molotov e 5 granata: solo oggetto in mano (vedi VMI)
  (B) => {   // 6 LANCIAFIAMME: tubo con alette, ugello, serbatoio rosso con teschio e tubo flessibile
    const r = { r: [1.5708, 0, 0] };
    B.cyl('iron', [0.026, 0.026, 0.4, 14], [0, 0.03, -0.2], '#6a665e', r); B.cyl('iron', [0.034, 0.028, 0.06, 14], [0, 0.03, -0.41], '#3a3630', r);
    for (let i = 0; i < 5; i++) B.tor('iron', [0.029, 0.004, 4, 14], [0, 0.03, -0.08 - i * 0.06], '#4a4640');
    B.cyl('iron', [0.052, 0.052, 0.3, 16], [-0.08, -0.045, -0.08], '#b8402a', r); for (const z of [-0.18, -0.02]) B.tor('iron', [0.054, 0.006, 4, 16], [-0.08, -0.045, z], '#7a746c');
    B.cyl('iron', [0.054, 0.054, 0.02, 16], [-0.08, -0.045, 0.075], '#8a2a1c', r); B.skull([-0.08, -0.045, 0.092], 0.55, [0, 0, 0]);
    B.seg('iron', [-0.08, -0.02, -0.235], [-0.015, 0.02, -0.06], 0.008, 0.008, '#1a1c20', 6); B.seg('wood', [0, 0.0, 0.0], [0, -0.085, 0.02], 0.02, 0.019, '#4a3020', 8);
    B.box('iron', [0.03, 0.03, 0.07], [0, 0.025, -0.02], '#3a3630'); B.dec(1, 0.05, 0.1, [-0.08, 0.0075, -0.08], [-1.5708, 0, 0]);
  },
  (B) => {   // 7 PLASMA: corpo biomeccanico con vertebre, costole aperte, teschio dagli occhi verdi, anelli di energia
    const r = { r: [1.5708, 0, 0] };
    B.box('iron', [0.07, 0.075, 0.2], [0, 0.035, -0.09], '#4a6a5a'); B.box('iron', [0.074, 0.02, 0.204], [0, 0.07, -0.09], '#2a3a32'); B.cyl('iron', [0.026, 0.034, 0.13, 12], [0, 0.035, -0.255], '#2a3a32', r);
    for (const z of [-0.2, -0.235, -0.27, -0.305]) B.tor('glow', [0.034, 0.0045, 4, 14], [0, 0.035, z], '#4dff6a', { ao: false });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) B.cone('bone', [0.005, 0.07, 5], [s * 0.04, 0.045, -0.05 - i * 0.04], '#e0d4b4', { r: [0, 0, -s * 1.1] });
    B.skull([0, 0.085, -0.2], 0.42, [0, 0, 0]); for (const s of [-1, 1]) B.sph('glow', 0.006, [s * 0.0105, 0.0862, -0.1795], '#7dffa0', { w: 5, h: 4, ao: false });
    B.seg('bone', [0, 0.0, 0.0], [0, -0.085, 0.02], 0.02, 0.019, '#5a6a5a', 8); B.dec(1, 0.06, 0.1, [0, 0.0805, -0.09], [-1.5708, 0, 0]);
  }
];

const VMA = [   // mani e avambracci di ogni arma
  (B) => t3VMArms(B, [[[0, -0.005, 0.0177], [-0.189, 0, 0], false, 0.0215]], [[[0, -0.012, 0.086], [0.13, -0.15, 0.34]]]),
  (B) => t3VMArms(B, [[[0, -0.005, 0]], [[0, -0.01, -0.3], [1.5708, 0, 0], true, 0.03]], [[[0, -0.002, 0.075], [0.13, -0.15, 0.34]], [[0, -0.12, -0.3], [-0.13, -0.2, -0.05]]]),
  (B) => t3VMArms(B, [[[0, -0.03, 0]], [[0, -0.04, -0.3], null, true]], [[[0, -0.032, 0.075], [0.13, -0.17, 0.34]], [[0, -0.042, -0.225], [-0.15, -0.2, 0.02]]]),
  (B) => t3VMArms(B, [[[0, -0.035, 0]], [[0, -0.045, -0.22], null, true]], [[[0, -0.037, 0.075], [0.13, -0.16, 0.34]], [[0, -0.047, -0.145], [-0.14, -0.2, 0.08]]]),
  (B) => t3VMArms(B, [[[0, -0.015, 0], null, false, 0.06]], [[[0, -0.012, 0.125], [0.12, -0.16, 0.38]]]),
  (B) => t3VMArms(B, [[[0, -0.01, 0], null, false, 0.05]], [[[0, -0.007, 0.115], [0.12, -0.16, 0.38]]]),
  (B) => t3VMArms(B, [[[0, -0.03, 0]]], [[[0, -0.032, 0.075], [0.13, -0.17, 0.34]]]),
  (B) => t3VMArms(B, [[[0, -0.03, 0]]], [[[0, -0.032, 0.075], [0.13, -0.17, 0.34]]])
];

const VMI = {   // oggetti da lanciare (nascosti dopo il lancio) e parti mobili
  4: (B) => {   // straccio nel collo e teschio sull'etichetta (il vetro e il liquido sono a parte)
    B.cyl('flesh', [0.02, 0.016, 0.07, 8], [0, 0.145, 0], '#e8dcc0'); B.cyl('flesh', [0.021, 0.021, 0.012, 8], [0, 0.115, 0], '#6a4a38');
    B.skull([0, 0.045, 0.05], 0.42, [-0.3, 0, 0]);
    B.tor('iron', [0.063, 0.0025, 4, 18], [0, -0.05, 0], '#8a8a82', { r: [1.5708, 0, 0] });
    for (let i = 0; i < 10; i++) { const a = i * 0.628; B.cone('iron', [0.003, 0.012, 4], [Math.cos(a) * 0.064, -0.05, Math.sin(a) * 0.064], '#9a9a92', { r: [Math.sin(a) * 1.5708, 0, -Math.cos(a) * 1.5708] }); }
  },
  5: (B) => {   // granata: bomba rugosa con teschio inciso, spoletta, leva e anello
    B.sph('iron', [0.058, 0.068, 0.058], [0, 0, 0], '#7a8a5a', { w: 12, h: 9 });
    for (const yy of [-0.04, -0.013, 0.013, 0.04]) B.tor('iron', [0.058 * Math.sqrt(1 - Math.pow(yy / 0.068, 2)) + 0.002, 0.004, 4, 14], [0, yy, 0], '#5a6a40', { r: [1.5708, 0, 0] });
    B.cyl('iron', [0.016, 0.018, 0.034, 8], [0, 0.078, 0], '#8a8a82'); B.box('iron', [0.012, 0.075, 0.005], [0.024, 0.062, 0], '#9a9a92', { r: [0, 0, -0.15] }); B.tor('iron', [0.016, 0.003, 4, 8], [0.038, 0.088, 0], '#c8c8c0');
    B.skull([0, 0.035, 0.05], 0.45, [-0.3, 0, 0]); B.dec(1, 0.07, 0.07, [0, 0.0, 0.0585]);
  },
  2: (B) => {   // canne ruotanti della mitra (asse z, origine al centro)
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.57, x = Math.cos(a) * 0.027, y = Math.sin(a) * 0.027; B.cyl('iron', [0.0135, 0.0135, 0.4, 10], [x, y, 0], '#706c66', { r: [1.5708, 0, 0], b: 1.1 }); B.cyl('iron', [0.0145, 0.0145, 0.012, 10], [x, y, -0.2], '#1a1a1e', { r: [1.5708, 0, 0] }); B.cyl('iron', [0.009, 0.009, 0.004, 8], [x, y, -0.206], '#030303', { r: [1.5708, 0, 0], ao: false }); }
    B.cyl('iron', [0.018, 0.018, 0.4, 8], [0, 0, 0], '#4a4640', { r: [1.5708, 0, 0] }); for (const z of [-0.14, 0.0, 0.14]) B.cyl('iron', [0.05, 0.05, 0.012, 14], [0, 0, z], '#58544e', { r: [1.5708, 0, 0] });
  },
  1: (B) => {   // fusto di legno del fucile (scorre all'indietro quando si ricarica)
    B.box('wood', [0.066, 0.05, 0.19], [0, 0, 0], '#6e4c2c'); for (const z of [-0.055, 0.0, 0.055]) B.box('bone', [0.068, 0.004, 0.022], [0, 0.0255, z], '#d6c8a4');
    B.box('flesh', [0.07, 0.054, 0.012], [0, 0, 0.045], '#3a2418'); for (const x of [-0.025, 0, 0.025]) B.sph('iron', 0.004, [x, 0.0, 0.0525], '#a8a8a0', { w: 5, h: 4 }); B.dec(1, 0.06, 0.15, [0, 0.0255, 0], [-1.5708, 0, 0]);
  },
  7: (B) => B.cyl('glow', [0.015, 0.015, 0.12, 10], [0, 0, 0], '#4dff6a', { r: [1.5708, 0, 0], ao: false })   // cella di energia che pulsa
};

function t3VMTex(kind) {   // 'star' lampo di bocca, 'flame' fiammella, 'halo' alone morbido
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  if (kind === 'flame') {
    const gr = g.createRadialGradient(64, 84, 2, 64, 78, 58); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.3, 'rgba(255,200,70,.95)'); gr.addColorStop(0.7, 'rgba(255,100,20,.55)'); gr.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(64, 4); g.quadraticCurveTo(110, 70, 90, 100); g.quadraticCurveTo(64, 126, 38, 100); g.quadraticCurveTo(18, 70, 64, 4); g.fill();
  } else {
    const gl = g.createRadialGradient(64, 64, 0, 64, 64, 64); gl.addColorStop(0, 'rgba(255,255,255,1)'); gl.addColorStop(0.18, 'rgba(255,240,180,.95)'); gl.addColorStop(0.5, 'rgba(255,160,60,.32)'); gl.addColorStop(1, 'rgba(255,100,20,0)');
    g.fillStyle = gl; g.fillRect(0, 0, 128, 128);
    if (kind === 'star') for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.2, L = 34 + (i % 3) * 12; g.fillStyle = 'rgba(255,248,210,.9)'; g.beginPath(); g.moveTo(64 + Math.cos(a + 1.5708) * 3, 64 + Math.sin(a + 1.5708) * 3); g.lineTo(64 + Math.cos(a) * L, 64 + Math.sin(a) * L); g.lineTo(64 + Math.cos(a - 1.5708) * 3, 64 + Math.sin(a - 1.5708) * 3); g.closePath(); g.fill(); }
  }
  return new THREE.CanvasTexture(c);
}
function t3VMInit() {
  const V = T3.vm = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(T3.cam.fov, T3.cam.aspect, 0.02, 5), w: [], cur: -1, rec: 0, shots: 0, tShot: 9, sw: 1, it: 1, yaw: 0, lx: 0, ly: 0, spin: 0, spinV: 0, ch: 0, tex: { star: t3VMTex('star'), flame: t3VMTex('flame') } };
  V.scene.add(new THREE.AmbientLight(0xb8a090, 0.62));
  const key = new THREE.DirectionalLight(0xffe0c0, 0.95); key.position.set(-0.5, 0.8, 0.6); V.scene.add(key);
  const rim = new THREE.DirectionalLight(0x6a80ff, 0.28); rim.position.set(0.8, 0.2, -0.8); V.scene.add(rim);
  V.light = new THREE.PointLight(0xffb050, 0, 1.4, 1.6); V.scene.add(V.light);
  V.mat = { glass: new THREE.MeshStandardMaterial({ color: 0x4a9a50, transparent: true, opacity: 0.5, roughness: 0.12, metalness: 0.1, depthWrite: false }), liquid: new THREE.MeshBasicMaterial({ color: 0xc8701c }) };
  return V;
}
function t3VMWeapon(k) {   // costruisce braccio + arma k
  const V = T3.vm, W = VMW[k], g = new THREE.Group(), o = { g, k };
  const part = (key, fn, parent) => { const p = new THREE.Group(); for (const q of t3PropGeo('vm_' + key, fn, 0.5)) p.add(new THREE.Mesh(q.g, q.m)); (parent || g).add(p); return p; };
  const spr = (tex, col, sc) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: col, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); s.scale.set(sc, sc, 1); return s; };
  if (VMB[k]) o.body = part('w' + k, VMB[k]);
  o.arm = part('a' + k, VMA[k]);
  if (k === 1) { o.pump = part('w1p', VMI[1]); o.pump.position.set(0, -0.005, -0.3); }
  if (k === 2) { o.spin = part('w2s', VMI[2]); o.spin.position.set(0, 0.03, -0.26); }
  if (k === 7) { o.core = part('w7c', VMI[7]); o.core.position.set(0, 0.088, -0.12); }
  if (k === 4 || k === 5) {
    o.item = part('i' + k, VMI[k]);
    if (k === 4) {
      const prof = (a, s) => a.map(p => new THREE.Vector2(p[0] * s, p[1] * s));
      const outer = new THREE.Mesh(new THREE.LatheGeometry(prof([[0.001, -0.1], [0.05, -0.1], [0.06, -0.085], [0.062, 0], [0.056, 0.04], [0.028, 0.075], [0.02, 0.095], [0.021, 0.125], [0.001, 0.125]], 1), 14), V.mat.glass), liq = new THREE.Mesh(new THREE.LatheGeometry(prof([[0.001, -0.092], [0.044, -0.092], [0.053, -0.078], [0.055, 0], [0.049, 0.034], [0.001, 0.045]], 1), 12), V.mat.liquid);
      o.item.add(liq); o.item.add(outer);
      o.flame = spr(V.tex.flame, 0xffa030, 0.16); o.flame.position.set(0, 0.2, 0); o.item.add(o.flame);
    }
  }
  if (W.muz) {
    o.muz = new THREE.Group(); o.muz.position.set(W.muz[0], W.muz[1], W.muz[2]); g.add(o.muz);
    o.flash = spr(V.tex.star, k === 7 ? 0x70ff90 : k === 3 || k === 6 ? 0xff8a30 : 0xffc860, W.fr); o.flash.renderOrder = 10; o.muz.add(o.flash);
    if (k === 6) { o.pilot = spr(V.tex.flame, 0xffa030, 0.05); o.pilot.position.set(0, 0.012, -0.012); o.muz.add(o.pilot); o.jet = []; for (let i = 0; i < 5; i++) { const s = spr(V.tex.flame, 0xff9a30, 0.1); s.renderOrder = 10; o.muz.add(s); o.jet.push(s); } }
  }
  V.scene.add(g); g.visible = false; return o;
}
function t3VMUpdate(dt) {   // posizione, rinculo, ondeggio, cambio arma, lampi: ogni fotogramma
  const V = T3.vm, W = VMW[cur] || VMW[0];
  if (V.cur !== cur) { if (V.w[V.cur]) V.w[V.cur].g.visible = false; V.cur = cur; V.sw = 0; if (!V.w[cur]) V.w[cur] = t3VMWeapon(cur); V.w[cur].g.visible = true; V.it = 1; }
  const o = V.w[cur], g = o.g, k = cur;
  V.sw = Math.min(1, V.sw + dt / 0.28); const swE = 1 - Math.pow(1 - V.sw, 3);
  if (stats.shots !== V.shots) { V.shots = stats.shots; V.rec = Math.min(1.5, V.rec + 1); V.tShot = 0; } V.tShot += dt; V.rec *= Math.exp(-dt * (k === 6 || k === 2 ? 16 : 9));
  const mv = Math.min(1, Math.hypot(joy.x, joy.y) + (input.fwd || input.back ? 1 : 0));
  const yaw = Math.atan2(player.dirY, player.dirX); let dy = yaw - V.yaw; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI; V.yaw = yaw;
  const av = Math.max(-4, Math.min(4, dy / Math.max(dt, 0.001))); V.lx += (-av * 0.009 - V.lx) * Math.min(1, dt * 9);   // l'arma resta un po' indietro quando giri
  const ch = (thr && thr.shown) ? Math.min(1, Math.max(0, thr.p)) : 0; V.ch += (ch - V.ch) * Math.min(1, dt * 12);
  const ax = W.pos[0] + V.lx + Math.sin(tNow * 9) * 0.006 * mv + Math.sin(tNow * 1.1) * 0.0015;
  const ay = W.pos[1] - Math.abs(Math.cos(tNow * 9)) * 0.005 * mv + Math.sin(tNow * 1.7) * 0.002 - (1 - swE) * 0.28 + V.ch * 0.035;
  const az = W.pos[2] + V.rec * W.rec + V.ch * 0.09 + (1 - swE) * 0.06;
  g.position.set(ax, ay, az); g.rotation.set(W.rx + V.rec * W.rise + (1 - swE) * -0.5 - V.ch * 0.35, W.ry - V.lx * 1.5, V.lx * 2);
  const lay = (typeof LAYOUT !== 'undefined' && LAYOUT.gun) || null, vk = typeof viewK === 'function' ? viewK() : 1;
  if (lay) { const wh = 2 * 0.45 * Math.tan(V.cam.fov * Math.PI / 360); g.position.x += ((lay.dx || 0) / vk) / RENDER_WIDTH * wh * V.cam.aspect; g.position.y -= ((lay.dy || 0) / vk) / RENDER_HEIGHT * wh; g.scale.setScalar(W.s * (lay.s || 1)); } else g.scale.setScalar(W.s);
  const mzK = isFiring && W.fr ? (k === 6 ? 1 : k === 7 ? [0, 1, 0.75, 0.4][fireAnimFrame] || 0 : [0, 1, 0.45, 0][fireAnimFrame] || 0) : 0, fl = 0.85 + 0.15 * Math.sin(tNow * 31) * Math.sin(tNow * 13);
  if (o.flash) { o.flash.material.opacity = mzK * (k === 6 ? 0.55 : 1); const s = W.fr * (0.5 + 1.1 * mzK); o.flash.scale.set(s, s, 1); o.flash.material.rotation = (V.shots * 2.399) % 6.283; }
  let lit = mzK * 2.6;
  if (o.spin) { V.spinV += (((isFiring || V.rec > 0.15) ? 30 : 0) - V.spinV) * Math.min(1, dt * 5); o.spin.rotation.z += V.spinV * dt; }
  if (o.pump) o.pump.position.z = -0.3 + 0.05 * Math.sin(Math.PI * Math.min(1, Math.max(0, (V.tShot - 0.25) / 0.3)));
  if (o.core) { const s = 1 + 0.1 * Math.sin(tNow * 7) + mzK * 0.35; o.core.scale.set(s, s, 1); lit += 0.4 + 0.15 * Math.sin(tNow * 7); }
  if (o.item) { const want = fireCooldown > 0.5 ? 0 : 1; V.it += (want - V.it) * Math.min(1, dt * 7); o.item.visible = V.it > 0.05; o.item.position.y = -0.2 * (1 - V.it); }
  if (o.flame) { const s = 0.15 + 0.03 * Math.sin(tNow * 23) + 0.02 * Math.sin(tNow * 41); o.flame.scale.set(s * 0.8, s, 1); o.flame.material.opacity = o.item.visible ? 0.95 : 0; lit += o.item.visible ? 0.5 * fl : 0; }
  if (o.pilot) { o.pilot.material.opacity = 0.85; o.pilot.scale.set(0.034 + 0.008 * fl, 0.05 + 0.012 * fl, 1); }
  if (o.jet) o.jet.forEach((s, i) => { const on = mzK > 0 ? 1 : 0, t = (tNow * 14 + i * 0.7) % 1; s.material.opacity = on * 0.8 * (1 - t * 0.6); const z = -0.03 - t * 0.28 - i * 0.02, sc = 0.07 + t * 0.12; s.position.set((i - 2) * 0.006 * t, 0.012 + t * 0.02, z); s.scale.set(sc * 0.8, sc * 1.2, 1); });
  V.light.color.setHex(W.lc); V.light.intensity = lit * fl;
  if (o.muz) V.light.position.set(g.position.x + o.muz.position.x, g.position.y + o.muz.position.y, g.position.z + o.muz.position.z); else V.light.position.set(g.position.x, g.position.y + 0.15, g.position.z);
}
function t3VMRender() {   // disegna la scena dell'arma sopra il mondo (profondita azzerata)
  const V = T3.vm || t3VMInit(); const c = V.cam, m = T3.cam;
  if (c.fov !== m.fov || c.aspect !== m.aspect) { c.fov = m.fov; c.aspect = m.aspect; c.updateProjectionMatrix(); }
  t3VMUpdate(T3.dt || 0.016);
  const gl = T3.gl; gl.autoClear = false; gl.clearDepth(); gl.render(V.scene, c); gl.autoClear = true;
}

// =====================================================================================================================
// VERIFICA DELLE PRESTAZIONI E RISOLUZIONE ADATTIVA (piani 1 e 2)
// Ogni secondo si misura la velocita reale. La scritta FPS in alto mostra anche: chiamate di disegno (draw), migliaia di triangoli (tri)
// e la risoluzione del 3D in percentuale. Se la velocita scende sotto i 40 fps, il 3D scende di risoluzione a gradini (fino al 55%),
// il carico dei pixel e quasi sempre il collo di bottiglia, e risale da solo quando c'e margine. Se abbassare la risoluzione non
// serve (il limite e il processore, non la scheda grafica) torna com'era e non ci riprova per un minuto e mezzo.
// Per bloccare la risoluzione basta aggiungere ?nores all'indirizzo della pagina.
// =====================================================================================================================
// Piani grandi (96x96): mostri, oggetti, casse e lampade diventano oggetti 3D solo entro 32 celle dal giocatore e restano finche non si superano 40
// (la nebbia nasconde tutto molto prima). Prima nascevano entro 50 celle e non sparivano piu: su una mappa grande si accumulavano a migliaia.
const T3R = { make: 32 * 32, keep: 40 * 40 };
const T3P = { n: 0, t0: 0, calls: 0, tris: 0, res: 1, low: 0, hi: 0, wait: 0, base: 0, prev: 1, chk: false, lock: 0, txt: '', off: typeof location !== 'undefined' && /[?&]nores/.test(location.search) };
function t3SetRes(s) {
  T3P.res = Math.round(Math.min(1, Math.max(0.55, s)) * 100) / 100;
  T3.gl.setSize(Math.round(RENDER_WIDTH * 2 * T3P.res), Math.round(RENDER_HEIGHT * 2 * T3P.res), false);
}
function t3PerfFrame(a, b, c) {
  const P = T3P; P.n++;
  if (!P.t0) { P.t0 = c; P.n = 0; return; }
  const inf = T3.gl.info.render; P.calls = inf.calls; P.tris = inf.triangles;   // il conto del solo mondo (l'arma in mano e un altro passaggio)
  const dt = c - P.t0; if (dt < 1000) return;
  const fps = P.n * 1000 / dt; P.n = 0; P.t0 = c;
  P.txt = ' \u00b7 ' + P.calls + ' draw \u00b7 ' + Math.round(P.tris / 1000) + 'k tri \u00b7 ' + Math.round(P.res * 100) + '%';
  if (P.off || dt > 2500 || document.hidden) { P.low = P.hi = 0; return; }   // scheda in secondo piano o gioco fermo: misura inutile
  if (P.wait > 0) { P.wait--; return; }
  if (P.chk) {   // dopo un abbassamento: se non e migliorato di almeno il 10% il limite non sono i pixel
    P.chk = false;
    if (fps < P.base * 1.1) { t3SetRes(P.prev); P.fails = (P.fails || 0) + 1; P.lock = c + 90000 * Math.pow(3, P.fails - 1); P.wait = 2; P.low = P.hi = 0; return; }
  }
  if (fps < 40 && P.res > 0.55 && c > P.lock) { P.low++; P.hi = 0; } else if (fps >= 57 && P.res < 1) { P.hi++; P.low = 0; } else P.low = P.hi = 0;
  if (P.low >= 2) { P.prev = P.res; P.base = fps; P.chk = true; t3SetRes(P.res - 0.15); P.low = 0; P.wait = 2; }
  else if (P.hi >= 8) { t3SetRes(P.res + 0.15); P.hi = 0; P.wait = 2; }
}

// ---------------- schermata di caricamento e preparazione a pezzetti ----------------
// La prima costruzione di un piano e un lavoro lungo (soprattutto il piano 1: tutte le pietre in alta risoluzione). Prima si mostra una schermata con un cerchio che gira
// (animazione CSS: continua anche quando la pagina e impegnata) e il gioco resta fermo; nel piano 1 le pietre si preparano una tessera per fotogramma.
function t3LoadShow() {
  let el = document.getElementById('t3Loading');
  if (!el) {
    el = document.createElement('div'); el.id = 't3Loading';
    el.style.cssText = 'position:absolute;inset:0;z-index:60;background:radial-gradient(ellipse at center,#1d0b0b 0%,#000 75%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;color:#d9c9b0;font-family:monospace;letter-spacing:.18em;font-size:clamp(12px,2.6vh,18px);';
    el.innerHTML = '<div class="t3Sp"></div><div id="t3LoadTxt">CARICAMENTO DEL LIVELLO</div><div style="width:min(260px,60vw);height:6px;background:#2a1a1a;border-radius:3px;overflow:hidden"><div id="t3LoadBar" style="height:100%;width:2%;background:#a02020"></div></div>';
    const st = document.createElement('style'); st.textContent = '@keyframes t3spin{to{transform:rotate(360deg)}}.t3Sp{width:46px;height:46px;border:4px solid #3a2222;border-top-color:#c33;border-radius:50%;animation:t3spin 1s linear infinite}'; document.head.appendChild(st);
    (document.getElementById('stage') || document.body).appendChild(el);
  }
  el.style.display = 'flex'; t3LoadSet(0.02);
}
function t3LoadSet(p) { const b = document.getElementById('t3LoadBar'); if (b) b.style.width = Math.max(2, Math.min(100, Math.round((p || 0) * 100))) + '%'; }
function t3LoadHide() { const el = document.getElementById('t3Loading'); if (el) el.style.display = 'none'; }
function* t3Warm() {   // piano 1: prepara le tessere di pietra (la parte piu pesante) una per volta; poi t3Build le trova gia pronte
  hwPrepare(); yield 0.05; hwLevel(); yield 0.08;
  const keys = new Set(['G', 'skull', 'col']), list = [], seen = new Set();
  for (const th of HW.lvl.theme) keys.add('T' + th);
  for (const key of keys) {
    try {
      const w = hwThemeW(key), fs = Object.keys(w).filter(f => f !== 'clean' && w[f] > 0.02).sort((a, b) => w[b] - w[a]), F1 = fs[0] || 'ruin', F2 = fs[1] || null;
      const kb = key === 'G' ? 0 : key === 'skull' ? 1 : key === 'col' ? 2 : (+key.slice(1) * 5 + 1) % 3, tiles = [['clean', 0], [F1, 0], [F1, 1]]; if (F2) tiles.push([F2, 0]);
      for (const [fam, v] of tiles) { const k = fam + ':' + v + ':' + kb; if (!seen.has(k)) { seen.add(k); list.push([fam, v, kb]); } }
    } catch (err) { /* tema non previsto: ci pensa t3Build */ }
  }
  let i = 0; for (const [fam, v, kb] of list) { hwTile(fam, v, kb); yield 0.1 + 0.88 * (++i / list.length); }
}

function render3D() {
  const ok3 = curFloor === 0 || (curFloor === 1 && typeof t3Build2 === 'function' && !T3.failed2) || (curFloor === 3 && typeof t3Build3 === 'function' && !T3.failed3) || (curFloor === 2 && typeof t3Build4 === 'function' && !T3.failed4);   // piano 1, piano 2 (level2.js) e piano 3 (level3.js) sono in 3D
  if (T3.failed || typeof THREE === 'undefined' || !ok3 || !gameStarted) {
    T3.vmOn = false; if (T3.cv) T3.cv.style.display = 'none';
    t3Tag(gameStarted && curFloor <= 3 ? (T3.failed ? '2D, errore 3D: ' + T3.err : curFloor === 1 && T3.failed2 ? '2D, errore 3D: ' + T3.err2 : curFloor === 2 && T3.failed4 ? '2D, errore 3D: ' + T3.err4 : curFloor === 3 && T3.failed3 ? '2D, errore 3D: ' + T3.err3 : curFloor === 3 && typeof t3Build3 !== 'function' ? '2D: manca level3.js (controlla index.html e che il file sia caricato)' : typeof THREE === 'undefined' ? 'Three.js non caricato' : '') : '');
    return false;
  }
  try {
    if (!T3.on) t3Init();
    world1Ensure();
    T3.cv.style.display = ''; t3Tag(W1.dead ? '3D, trappole ferme' : '3D');
    const sig = curFloor + '|' + torches.length + '|' + (torches[0] ? torches[0].x + ',' + torches[0].y : '') + '|' + map[doorCell] + '|' + (doorAnim ? doorAnim.s : '') + '|' + W1.ver;
    if (T3.l3col && curFloor !== 3 && typeof l3Restore === 'function') l3Restore();
    if (T3.l4col && curFloor !== 2 && typeof l4Restore === 'function') l4Restore();   // si e lasciato il piano 4: luci di prima   // si e lasciato il piano 3: via la luce verdina e le luci delle streghe
    if (sig !== T3.sig) {
      if (!T3.loading) { T3.loading = true; T3.loadN = 0; T3.warm = curFloor === 0 && typeof hwPrepare === 'function' ? t3Warm() : null; t3LoadShow(); }
      if (T3.warm) {   // piano 1: le pietre si preparano a pezzetti, un fotogramma alla volta
        let r; try { r = T3.warm.next(); } catch (err) { console.error('Preparazione a pezzetti non riuscita, costruisco tutto insieme:', err); r = { done: true }; }
        if (!r.done) { t3LoadSet(r.value); return true; }
        T3.warm = null;
      } else if (T3.loadN++ < 2) return true;   // un paio di fotogrammi per far comparire la schermata di caricamento prima del lavoro pesante
      T3.sig = sig; if (curFloor === 1) t3Build2(); else if (curFloor === 3) t3Build3(); else if (curFloor === 2) t3Build4(); else t3Build();
      T3.loading = false; t3LoadHide();
    }
    flick = (0.9 + 0.1 * Math.sin(tNow * 17) * Math.sin(tNow * 5.3) + (Math.random() - 0.5) * 0.06) * powerK;
    const pa = performance.now(); t3Sync(); const pb = performance.now(); T3.gl.render(T3.scene, T3.cam); t3PerfFrame(pa, pb, performance.now());
    T3.vmOn = false;   // braccio e arma in 3D sopra il mondo; se qualcosa va storto resta l'arma 2D
    if (!T3.vmFailed) { try { t3VMRender(); T3.vmOn = true; } catch (err) { console.error('Arma 3D disattivata, uso quella 2D:', err); T3.vmFailed = true; T3.gl.autoClear = true; } }
    ctx.clearRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT);   // il canvas 2D resta sopra: mirino e scritte (e l'arma 2D solo se quella 3D non c'e)
    renderGun();
    if (mm.t > 0 || mm.goal || (frameCount & 3) === 0) renderMinimap();
    return true;
  } catch (err) {
    T3.loading = false; T3.warm = null; t3LoadHide();
    console.error('3D disattivato, torno al 2D:', err); const msg = String((err && err.message) || err).slice(0, 60);
    if (curFloor === 1) { T3.failed2 = true; T3.err2 = msg; } else if (curFloor === 2) { T3.failed4 = true; T3.err4 = msg; } else if (curFloor === 3) { T3.failed3 = true; T3.err3 = msg; } else { T3.failed = true; T3.err = msg; }   // un errore nel piano 2 o 3 spegne il 3D solo li
    if (T3.cv) T3.cv.style.display = 'none'; return false;
  }
}
;
/* ============ parte: viewmodel-hd ============ */
// Resa "stile Unity" di mano, avambraccio e armi in prima persona: materiali PBR in spazio lineare, riflessi d'ambiente, tonemapping ACES,
// pelle con pori, pieghe, vene e luce sottopelle, spigoli smussati e geometrie molto piu fitte. Si carica dopo engine-3d.js e level1.js.
const VMHD = { m: {}, env: null };
const VMHD_GLSL = `varying vec3 vObj;
float vh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(vh(i),vh(i+vec3(1,0,0)),f.x),mix(vh(i+vec3(0,1,0)),vh(i+vec3(1,1,0)),f.x),f.y),mix(mix(vh(i+vec3(0,0,1)),vh(i+vec3(1,0,1)),f.x),mix(vh(i+vec3(0,1,1)),vh(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
// per materiale: p = [ruvidita, metallo, riflessi]; a = colore; r = lucidita; h = rilievo in metri
const VMHD_K = {
  hand: { p: [0.5, 0, 0.45], a: `diffuseColor.rgb*=mix(vec3(.9,.86,.85),vec3(1.08,1.05,1.02),vn(vObj*75.));
    diffuseColor.rgb*=mix(vec3(1),vec3(1.08,.74,.7),smoothstep(.52,.85,vn(vObj*42.+7.)));
    float vein=(1.-smoothstep(0.,.06,abs(vn(vObj*48.+3.)-.5)))*smoothstep(.45,.75,vn(vObj*17.));
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.66,.8,.98),vein*.6);diffuseColor.rgb*=.88+.24*vn(vObj*420.);`,
    r: 'roughnessFactor=.4+.26*vn(vObj*130.);', h: 'vn(vObj*620.)*.00012+vn(vObj*1400.)*.00004-pow(1.-abs(2.*vn(vObj*vec3(140.,320.,140.))-1.),6.)*.00018+vein*.00025' },
  iron: { p: [0.3, 0.85, 1.3], a: `float scr=smoothstep(.72,.9,vn(vObj*vec3(900.,900.,45.)+vn(vObj*60.)*3.));
    float grime=smoothstep(.5,.82,vn(vObj*38.)*.7+vn(vObj*160.)*.3);
    diffuseColor.rgb=mix(diffuseColor.rgb*(.85+.3*vn(vObj*300.)),diffuseColor.rgb*vec3(.5,.32,.2),grime*.75);diffuseColor.rgb+=scr*.2;`,
    r: 'roughnessFactor=clamp(.24+grime*.45-scr*.14+.1*vn(vObj*500.),.08,1.);metalnessFactor*=1.-grime*.6;', h: 'vn(vObj*520.)*.00007-scr*.00006-grime*vn(vObj*900.)*.00012' },
  wood: { p: [0.45, 0, 0.7], a: `float ring=smoothstep(.2,.8,abs(fract(vn(vObj*vec3(90.,22.,14.))*9.)-.5)*2.);
    diffuseColor.rgb*=mix(.6,1.25,ring)*(.82+.36*vn(vObj*vec3(700.,90.,60.)));`, r: 'roughnessFactor=.32+.26*(1.-ring);', h: 'ring*.00012+vn(vObj*vec3(800.,100.,70.))*.00009' },
  skin: { p: [0.55, 0, 0.6], a: 'diffuseColor.rgb*=.7+.6*vn(vObj*55.)*vn(vObj*230.)+.15;', r: 'roughnessFactor=.42+.3*vn(vObj*90.);', h: 'abs(vn(vObj*330.)-.5)*.0004+vn(vObj*90.)*.0005' },   // cuoio
  bone: { p: [0.45, 0, 0.6], a: `float crack=1.-smoothstep(0.,.025,abs(vn(vObj*70.)-.5));diffuseColor.rgb*=mix(vec3(.66,.52,.36),vec3(1.06),vn(vObj*45.))*(1.-crack*.5);`, r: 'roughnessFactor=.38+.24*vn(vObj*200.);', h: 'vn(vObj*600.)*.00008-crack*.0003' },
  flesh: { p: [0.28, 0, 0.8], a: 'diffuseColor.rgb*=.7+.6*vn(vObj*110.);', r: 'roughnessFactor=.16+.3*vn(vObj*180.);', h: 'vn(vObj*220.)*.0004+vn(vObj*700.)*.00012' }
};
const VMHD_SSS = `
#if NUM_DIR_LIGHTS > 0
for(int i=0;i<NUM_DIR_LIGHTS;i++){float nl=dot(geometry.normal,directionalLights[i].direction);reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[i].color*max(0.,clamp((nl+.55)/1.55,0.,1.)-clamp(nl,0.,1.))*vec3(.9,.22,.12);}
#endif
totalEmissiveRadiance+=diffuseColor.rgb*vec3(.18,.04,.018)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5);`;

function vmhdMat(key) {
  if (VMHD.m[key]) return VMHD.m[key];
  const k = VMHD_K[key] || VMHD_K.bone, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: k.p[0], metalness: k.p[1], envMap: VMHD.env, envMapIntensity: k.p[2] });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vObj;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj=position;');
    s.fragmentShader = VMHD_GLSL + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=pow(diffuseColor.rgb,vec3(2.2));\n' + k.a)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + k.r)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{float h=' + k.h + ';vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),bumpA=cross(sy,normal),bumpB=cross(normal,sx);float det=dot(sx,bumpA);normal=normalize(abs(det)*normal-sign(det)*(dFdx(h)*bumpA+dFdy(h)*bumpB));}')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + (key === 'hand' ? VMHD_SSS : ''));
  };
  m.extensions = { derivatives: true }; m.customProgramCacheKey = () => 'vmhd_' + key;
  return (VMHD.m[key] = m);
}
function vmhdEnv(gl) {   // ambiente riflesso dal metallo e dalla pelle: soffitto freddo, pavimento caldo, tre pannelli di luce
  const sc = new THREE.Scene(), g = new THREE.SphereGeometry(10, 32, 16), P = g.attributes.position, C = [];
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 10, t = Math.max(0, y), b = Math.max(0, -y); C.push(0.14 + 0.2 * t + 0.12 * b, 0.12 + 0.22 * t + 0.05 * b, 0.13 + 0.34 * t + 0.02 * b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w, h, r, gg, b] of [[-4, 5, 4, 5, 3, 5, 3.8, 2.6], [7, 1, -3, 1.5, 6, 0.9, 1.4, 3.2], [-7, -1, -2, 2, 2, 3, 1.2, 0.3]]) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); q.material.color.setRGB(r, gg, b); q.position.set(x, y, z); q.lookAt(0, 0, 0); sc.add(q);
  }
  const pm = new THREE.PMREMGenerator(gl), tex = pm.fromScene(sc, 0.03).texture; pm.dispose(); return tex;
}
function vmhdBox(w, h, d) {   // scatola con spigoli smussati
  const g = new THREE.BoxGeometry(w, h, d, 5, 5, 5), P = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2], r = Math.min(Math.min(w, h, d) * 0.3, 0.0045), n = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    const v = [P.getX(i), P.getY(i), P.getZ(i)], c = [];
    for (let k = 0; k < 3; k++) { const u = v[k] / (2 * H[k]), a = Math.abs(u); v[k] = Math.sign(u) * (a > 0.4 ? H[k] : a > 0.2 ? H[k] - 0.4 * r : H[k] - r); c[k] = Math.max(r - H[k], Math.min(H[k] - r, v[k])); }
    n.set(v[0] - c[0], v[1] - c[1], v[2] - c[2]).normalize(); P.setXYZ(i, c[0] + n.x * r, c[1] + n.y * r, c[2] + n.z * r); N.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}
function vmhdCyl(ra, rb, L, folds) {   // cilindro smussato (ra in basso, rb in alto); folds = manica con pieghe
  const e = Math.min(0.004, Math.min(ra, rb) * 0.3, L * 0.2), h = L / 2, V = (x, y) => new THREE.Vector2(x, y), n = folds ? 90 : 4;
  const pts = [V(0, -h), V(ra - e, -h), V(ra - 0.3 * e, -h + 0.3 * e), V(ra, -h + e)];
  for (let i = 1; i < n; i++) { const t = i / n; pts.push(V(ra + (rb - ra) * t + (folds ? 0.003 * Math.sin(t * 46 + 2 * Math.sin(t * 13)) * Math.sin(t * 3.14) : 0), -h + e + (L - 2 * e) * t)); }
  pts.push(V(rb, h - e), V(rb - 0.3 * e, h - 0.3 * e), V(rb - e, h), V(0, h));
  const g = new THREE.LatheGeometry(pts, folds ? 64 : 32);
  if (folds) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), k = 1 + 0.05 * Math.sin(5 * Math.atan2(x, z) + P.getY(i) * 90); P.setX(i, x * k); P.setZ(i, z * k); } g.computeVertexNormals(); }
  return g;
}
function vmhdPatch(B) {   // stesso costruttore, pezzi piu fitti e smussati
  const add = B.add, sph = B.sph, tor = B.tor, V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  B.add = (k, g, p, c, o) => add(k, g, p, c, Object.assign({}, o, { nz: Math.min(0.1, o && o.nz !== undefined ? o.nz : 0.1) }));
  B.box = (k, d, p, c, o) => B.add(k, vmhdBox(d[0], d[1], d[2]), p, c, o);
  B.cyl = (k, d, p, c, o) => B.add(k, vmhdCyl(d[1], d[0], d[2]), p, c, o);
  B.cone = (k, d, p, c, o) => B.add(k, new THREE.ConeGeometry(d[0], d[1], 24), p, c, o);
  B.sph = (k, d, p, c, o) => sph(k, d, p, c, Object.assign({}, o, { w: 32, h: 24 }));
  B.tor = (k, d, p, c, o) => tor(k, [d[0], d[1], 14, 48, d[4]], p, c, o);
  B.seg = (k, a, b, ra, rb, c, n, o) => {
    const d = V(b).sub(V(a)), L = d.length() || 0.001, e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())), leather = k === 'wood' && ra > 0.04;
    B.add(leather ? 'skin' : k, vmhdCyl(ra, rb, L, leather), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], c, Object.assign({}, o, { r: [e.x, e.y, e.z] }));
  };
}
function vmhdSmooth(rs) {   // triplica gli anelli dei tubi di mano e avambraccio con una curva morbida
  const out = [], N = rs.length, cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < N - 1; i++) for (let s = 0; s < 3; s++) {
    const P = [rs[Math.max(0, i - 1)], rs[i], rs[i + 1], rs[Math.min(N - 1, i + 2)]], m = (f) => cr(f(P[0]), f(P[1]), f(P[2]), f(P[3]), s / 3);
    out.push({ c: [0, 1, 2].map(k => m(r => r.c[k])), d: [0, 1, 2].map(k => m(r => r.d[k])), a: m(r => r.a), b: m(r => r.b), sh: m(r => r.sh === undefined ? 1 : r.sh), t: [0, 1, 2].map(k => m(r => r.t ? r.t[k] : 1)), o: [0, 1].map(k => m(r => r.o ? r.o[k] : 0)) });
  }
  out.push(rs[N - 1]); return out;
}
{
  const init = t3VMInit, weapon = t3VMWeapon, render = t3VMRender;
  t3VMInit = function () {
    VMHD.env = vmhdEnv(T3.gl); const V = init(), L = V.scene.children.filter(o => o.isLight);
    L[0].intensity = 0.22; L[1].intensity = 1.5; L[2].intensity = 0.95;   // ambiente, luce principale, controluce
    for (const k in V.tex) V.tex[k].encoding = THREE.sRGBEncoding;
    V.mat.glass.envMap = VMHD.env; return V;
  };
  t3VMWeapon = function (k) {
    const pb = t3PB, tube = vmhTube; let o;
    t3PB = (R) => { const B = pb(R); vmhdPatch(B); return B; };
    vmhTube = (rs, seg, n) => tube(vmhdSmooth(rs), Math.max(24, (seg || 12) * 4), n);
    try { o = weapon(k); } finally { t3PB = pb; vmhTube = tube; }
    if (VMHD.off) return o;
    o.g.traverse((q) => {
      if (!q.isMesh) return; q.userData.base = q.material; const K = T3.pk.mat, key = Object.keys(K).find(n => K[n] === q.material); if (!key) return;
      if (key !== 'decal' && key !== 'glow' && key !== 'flame') q.material = vmhdMat(key);
      else { if (!VMHD.m[key]) { const c = q.material.clone(); if (c.map) { c.map = c.map.clone(); c.map.encoding = THREE.sRGBEncoding; c.map.needsUpdate = true; } VMHD.m[key] = c; } q.material = VMHD.m[key]; }
    });
    return o;
  };
  t3VMRender = function () {   // solo l'arma viene disegnata con colori lineari e tonemapping filmico: il mondo resta com'era
    if (!T3.vm) t3VMInit();
    if (VMHD.off) return render();
    const gl = T3.gl, tm = gl.toneMapping, ex = gl.toneMappingExposure, enc = gl.outputEncoding;
    gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15; gl.outputEncoding = THREE.sRGBEncoding;
    try { render(); } finally { gl.toneMapping = tm; gl.toneMappingExposure = ex; gl.outputEncoding = enc; }
    // protezione: se la scheda grafica rifiuta uno dei materiali nuovi, si torna alla grafica di prima (braccio e arma non spariscono mai)
    if ((gl.info.programs || []).some(p => p.diagnostics && !p.diagnostics.runnable && String(p.cacheKey).indexOf('vmhd_') >= 0)) {
      VMHD.off = true; console.error('Resa HD disattivata: torno ai materiali di prima');
      T3.vm.w.forEach(o => o && o.g.traverse(q => { if (q.userData.base) q.material = q.userData.base; }));
      T3.vm.scene.children.filter(o => o.isLight).forEach((l, i) => { if (i < 3) l.intensity = [0.62, 0.95, 0.28][i]; });
    }
  };
}
