/* ######################################################################
   CASTEDDISH - Mondo 3D del piano 1 e motore 3D condiviso
   Disegno 2D (raycaster), livelli, botole e trappole del piano 1, disegno 3D con Three.js.
   Il motore 3D (T3: luci, mostri, raccoglibili, casse, rottura, sangue, braccio e armi) e usato anche dal piano 2,
   il cui mondo, i ghoul e gli arredi stanno in level2-3d.js.
   Sezioni, in ordine: raycaster.js, world-floor1.js, three-floor1.js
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
   CASTEDDISH - Mondo del piano 1: stanze multipiano, botole e trappole
   Il gioco ragiona su una griglia piatta; le quote (W1.H) e i soffitti (W1.C) sono per cella e li usa solo la grafica 3D.
   Ogni stanza speciale e disegnata con quote di progetto (multipli di 0,25) e, dove serve, parapetti e colonne. Poi una
   regolarizzazione abbassa ogni salto piu alto di un gradino: scale e rampe nascono da sole, si sale e si scende sempre
   a piedi, e i parapetti restano solo dove il dislivello e voluto. Ogni stanza e controllata (i percorsi restano collegati)
   e, se un'idea non regge, viene scartata. Il piano e sempre uguale a ogni partita.
   TIPI DI STANZA (W1.plan li elenca, con le celle piu alte e piu basse, per aggiungere dettagli):
   FOSSA        ballatoio tutt'intorno, parapetto, scalinata larga che scende a -1; e la meta delle botole.
   ANFITEATRO   conca a gradoni concentrici: si entra dal bordo e si scende verso l'arena al centro.
   ZIGGURAT     piramide a gradoni: in cima si domina la sala.
   CATTEDRALE   navata bassa con uno o due ballatoi a quota 1, parapetto verso la navata, colonne e scala a un'estremita.
   TERRAZZA     mezza sala rialzata a quota 1 con parapetto e scalinata monumentale a un lato.
   CRIPTA       sala sprofondata a -0,5 (si scende dal corridoio) con un basamento a gradini al centro.
   TRAPPOLE nei corridoi: tratto di spuntoni sincronizzati (si passa a tempo) e feritoia in fondo che spara lungo il tratto.
   BOTOLE nelle stanze: cadi nella fossa.
   ====================================================================== */
const W1 = { map: null, ver: 0, H: new Float32Array(NMAX * NMAX), C: new Float32Array(NMAX * NMAX).fill(1), rail: new Uint8Array(NMAX * NMAX), rails: [], spikes: [], doors: [], shooters: [], darts: [], fall: 0, camH: 0, t: 0, cellar: null, cellars: [], plan: [], dead: false, dm: [] };
const world1H = (x, y) => (x >= 0 && y >= 0 && x < N && y < N) ? W1.H[(y | 0) * N + (x | 0)] : 0;          // altezza del pavimento
const world1C = (x, y) => (x >= 0 && y >= 0 && x < N && y < N) ? W1.C[(y | 0) * N + (x | 0)] : 1;          // altezza del soffitto
const world1Hn = (x, y) => { let m = world1H(x, y); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) m = Math.max(m, world1H(x + a, y + b)); return m; };

function world1Ensure() { if (W1.map !== map) world1Carve(); }   // di norma e gia stata chiamata da loadFloor()

function world1Carve(f) {
  W1.map = map; W1.ver++;
  const H = W1.H.fill(0), C = W1.C.fill(1); W1.rail.fill(0);
  W1.rails.length = W1.spikes.length = W1.doors.length = W1.shooters.length = W1.darts.length = 0; W1.fall = 0; W1.camH = 0; W1.cellar = null; W1.cellars = []; W1.plan.length = 0;
  if ((f !== undefined ? f : curFloor) !== 0 || rooms.length < 5) return;
  let sd = 20261112; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const idx = (x, y) => y * N + x, open = i => map[i] === 0, area = r => r.w * r.h;
  const inRect = (r, x, y) => !!r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  const start = rooms[0], sroom = stairs && rooms.find(r => inRect(r, stairs.x, stairs.y));
  const cand = rooms.filter(r => r !== start && r !== sroom).sort((a, b) => area(b) - area(a));
  // =================== STANZE MULTIPIANO ===================
  const S = 0.25, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const T = new Float32Array(N * N), CR = new Float32Array(N * N), R0 = new Uint8Array(N * N);   // T: quota di progetto (0 = piano terra); CR: soffitto di progetto (0 = normale)
  const map0 = map.slice(), blk0 = blk.slice();   // copia per tornare al piano piatto se qualcosa va storto
  let undo = [];
  const cellars = [];
  const feats = [];
  const flood = (seen) => { const q = [start.cy * N + start.cx]; seen[q[0]] = 1; for (let h = 0; h < q.length; h++) { const i = q[h]; for (const d of [1, -1, N, -N]) { const j = i + d; if (!seen[j] && map[j] === 0) { seen[j] = 1; q.push(j); } } } };
  flood(R0);   // le celle raggiungibili dalla partenza prima di qualsiasi modifica: devono restarlo tutte
  const connected = () => { const sn = new Uint8Array(N * N); flood(sn); for (let i = 0; i < N * N; i++) if (R0[i] && map[i] === 0 && !sn[i]) return false; return true; };
  const tset = (i, v) => { undo.push([0, i, T[i]]); T[i] = v; };
  const cset = (i, v) => { undo.push([1, i, CR[i]]); CR[i] = v; };
  const solid = (i, isRail) => { undo.push([2, i, map[i], blk[i], W1.rail[i]]); map[i] = 2; blk[i] = 2; W1.rail[i] = isRail ? 1 : 0; };   // parapetto (basso) o colonna (alta): per fisica, colpi e nemici sono muri
  const rollbackTo = (m) => { while (undo.length > m) { const e = undo.pop(); if (e[0] === 0) T[e[1]] = e[2]; else if (e[0] === 1) CR[e[1]] = e[2]; else { map[e[1]] = e[2]; blk[e[1]] = e[3]; W1.rail[e[1]] = e[4]; } } };
  const sub = (fn) => { const m = undo.length; let ok = false; try { ok = !!fn() && connected(); } catch (err) { ok = false; } if (!ok) rollbackTo(m); return ok; };
  const attempt = (fn) => { undo = []; const ok = sub(fn); undo = []; return ok; };
  const eachCell = (r, f) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) f(x, y, idx(x, y)); };
  const allOpen = (r) => { let ok = true; eachCell(r, (x, y, i) => { if (map[i] !== 0) ok = false; }); return ok; };
  const cheb = (r, x, y) => Math.min(x - r.x, r.x + r.w - 1 - x, y - r.y, r.y + r.h - 1 - y);   // distanza dal bordo della stanza (0 = giro piu esterno)

  // FOSSA: ballatoio di 1 cella tutt'intorno, parapetto, e dentro la fossa a -1; la scalinata larga scende da un lato corto
  const fossa = (r) => {
    const horiz = r.w >= r.h, A = horiz ? r.w : r.h, B = horiz ? r.h : r.w;
    if (A < 8 || B < 7 || !allOpen(r)) return false;
    const P = (a, b) => horiz ? idx(r.x + a, r.y + b) : idx(r.x + b, r.y + a), ob = (B >> 1) - 1;
    for (let a = 1; a <= A - 2; a++) for (let b = 1; b <= B - 2; b++) {
      const i = P(a, b), edge = a === 1 || a === A - 2 || b === 1 || b === B - 2;
      if (edge) { if (a === 1 && (b === ob || b === ob + 1)) tset(i, -S); else solid(i, true); continue; }   // l'apertura nel parapetto e il primo gradino
      tset(i, a === 2 ? -2 * S : a === 3 ? -3 * S : -1);   // scalinata larga quanto la fossa: -0,5, -0,75, poi il fondo
    }
    eachCell(r, (x, y, i) => cset(i, 3));
    return true;
  };
  // ANFITEATRO: conca a gradoni concentrici fino a -0,75
  const anfiteatro = (r) => {
    const m = Math.min(r.w, r.h); if (m < 7 || !allOpen(r)) return false;
    const km = Math.min(3, (m - 1) >> 1);
    eachCell(r, (x, y, i) => { tset(i, -S * Math.min(cheb(r, x, y), km)); cset(i, 2.8); });
    return true;
  };
  // ZIGGURAT: piramide a gradoni fino a +0,75
  const ziggurat = (r) => {
    const m = Math.min(r.w, r.h); if (m < 6 || !allOpen(r)) return false;
    const km = Math.min(3, (m - 1) >> 1);
    eachCell(r, (x, y, i) => { tset(i, S * Math.min(cheb(r, x, y), km)); cset(i, 3.2); });
    return true;
  };
  // CRIPTA: tutta la sala a -0,5 (il dislivello si scende nel corridoio), con un basamento a gradini al centro
  const cripta = (r) => {
    const m = Math.min(r.w, r.h); if (m < 6 || !allOpen(r)) return false;
    eachCell(r, (x, y, i) => { tset(i, -0.5); cset(i, 2.4); });
    if (m >= 7) for (let y = r.cy - 1; y <= r.cy + 1; y++) for (let x = r.cx - 1; x <= r.cx + 1; x++) tset(idx(x, y), 0);
    return true;
  };
  // Ballatoio lungo un lato: u corre lungo il lato, v va dal muro verso la sala (d righe: d-1 di pavimento e l'ultima di parapetto)
  const wp = (r, side, flip, L, u, v) => { const uu = flip ? L - 1 - u : u; return side === 'N' ? [r.x + uu, r.y + v] : side === 'S' ? [r.x + uu, r.y + r.h - 1 - v] : side === 'W' ? [r.x + v, r.y + uu] : [r.x + r.w - 1 - v, r.y + uu]; };
  const ballatoio = (r, side, flip, d, pil) => {
    const horiz = side === 'N' || side === 'S', L = horiz ? r.w : r.h, cross = horiz ? r.h : r.w, top = L >= 8 ? 1 : 0.75;
    if (cross < d + 2) return false;   // la navata deve restare larga almeno 2
    for (let u = 0; u < L; u++) for (let v = 0; v < d; v++) { const [x, y] = wp(r, side, flip, L, u, v); if (map[idx(x, y)] !== 0) return false; }
    for (let u = 0; u < L; u++) for (let v = 0; v < d - 1; v++) {   // nessun corridoio deve sbucare sul ballatoio: sarebbe un salto nel vuoto
      const [x, y] = wp(r, side, flip, L, u, v);
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (!inRect(r, nx, ny) && map[idx(nx, ny)] === 0) return false; }
    }
    for (let u = 0; u < L; u++) for (let v = 0; v < d - 1; v++) { const [x, y] = wp(r, side, flip, L, u, v); tset(idx(x, y), u === 0 ? 0 : Math.min(top, S * u)); }   // u=0: pianerottolo; poi 4 gradini lungo il lato
    for (let u = 1; u < L; u++) { const [x, y] = wp(r, side, flip, L, u, d - 1); solid(idx(x, y), !(pil && u >= 4 && u <= L - 2 && (u - 4) % 3 === 0)); }   // parapetto verso la sala, con colonne ogni 3 celle
    return true;
  };
  // CATTEDRALE: navata con un ballatoio per lato lungo (scale a estremita opposte) o, se non c'e posto, con uno solo
  const cattedrale = (r) => {
    const horiz = r.w >= r.h, L = horiz ? r.w : r.h, cross = horiz ? r.h : r.w;
    if (L < 8 || cross < 6 || !allOpen(r)) return false;
    const sA = horiz ? 'N' : 'W', sB = horiz ? 'S' : 'E';
    if (!(cross >= 9 && sub(() => ballatoio(r, sA, 0, 3, true) && ballatoio(r, sB, 1, 3, true)))) {
      let ok = false;
      for (const [sd, fl] of [[sA, 0], [sB, 1], [sA, 1], [sB, 0]]) if (!ok) ok = sub(() => ballatoio(r, sd, fl, 3, true));
      if (!ok) return false;
    }
    eachCell(r, (x, y, i) => cset(i, 3.4));
    return true;
  };
  // TERRAZZA: una larga fascia rialzata lungo un lato lungo, con parapetto e scalinata monumentale a un'estremita
  const terrazza = (r) => {
    const horiz = r.w >= r.h, L = horiz ? r.w : r.h, cross = horiz ? r.h : r.w;
    if (L < 7 || cross < 6 || !allOpen(r)) return false;
    const d = Math.min(6, Math.max(4, cross - 3));
    for (const [sd, fl] of (horiz ? [['N', 0], ['S', 1], ['N', 1], ['S', 0]] : [['W', 0], ['E', 1], ['W', 1], ['E', 0]]))
      if (sub(() => ballatoio(r, sd, fl, d, false))) { eachCell(r, (x, y, i) => cset(i, 3.2)); return true; }
    return false;
  };

  try {
    // 1) le fosse (4 su un piano grande, x4 come tutto il resto) nelle stanze adatte piu grandi: sono la meta delle botole
    for (const r of cand) {
      if (cellars.length >= L1X) break;
      if (!(Math.max(r.w, r.h) >= 8 && Math.min(r.w, r.h) >= 7 && !(r.w > 8 && r.h > 8))) continue;
      if (attempt(() => fossa(r))) { cellars.push(r); feats.push({ kind: 'fossa', room: r }); }
    }
    // 2) le altre stanze, dalla piu grande: i tipi si alternano e ognuno ha un tetto, cosi il livello varia; qualche sala resta piana per far respirare
    const fk = { cattedrale, anfiteatro, ziggurat, terrazza, cripta }, fo = ['cattedrale', 'anfiteatro', 'ziggurat', 'terrazza', 'cripta'], fcap = { cattedrale: 3 * L1X, anfiteatro: 2 * L1X, ziggurat: 3 * L1X, terrazza: 2 * L1X, cripta: 3 * L1X }, fused = {};
    let k0 = 0;
    for (const r of cand) {
      if (cellars.includes(r) || rnd() < 0.25) continue;
      for (let j = 0; j < fo.length; j++) {
        const kind = fo[(k0 + j) % fo.length]; if ((fused[kind] || 0) >= fcap[kind]) continue;
        if (attempt(() => fk[kind](r))) { fused[kind] = (fused[kind] || 0) + 1; feats.push({ kind, room: r }); k0 = (k0 + j + 1) % fo.length; break; }
      }
    }
    // 3) regolarizzazione: la quota di ogni cella non puo superare quella di una vicina di piu di un gradino (i parapetti separano e non contano)
    for (let i = 0; i < N * N; i++) H[i] = map[i] === 0 ? T[i] : 0;
    for (let it = 0, ch = true; ch && it < 400; it++) {
      ch = false;
      for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
        const i = y * N + x; if (map[i] !== 0) continue;
        let v = H[i];
        if (map[i - 1] === 0 && H[i - 1] + S < v) v = H[i - 1] + S;
        if (map[i + 1] === 0 && H[i + 1] + S < v) v = H[i + 1] + S;
        if (map[i - N] === 0 && H[i - N] + S < v) v = H[i - N] + S;
        if (map[i + N] === 0 && H[i + N] + S < v) v = H[i + N] + S;
        if (v < H[i]) { H[i] = v; ch = true; }
      }
    }
    // 4) i parapetti stanno sul lato alto; il soffitto segue il progetto e non scende mai sotto quota + 1,3
    for (let i = 0; i < N * N; i++) if (W1.rail[i]) {
      let m = -9; for (const d of [1, -1, N, -N]) if (map[i + d] === 0) m = Math.max(m, H[i + d]);
      H[i] = m > -9 ? m : 0; W1.rails.push({ x: i % N, y: (i / N) | 0, i });
    }
    for (let i = 0; i < N * N; i++) if (map[i] === 0 || W1.rail[i]) C[i] = Math.max(CR[i] > 0 ? CR[i] : 1, H[i] + 1.3);
    // 5) elenco dei luoghi (per le prossime richieste: dettagli, nemici, bottino...): celle piu alte e piu basse di ogni sala
    const FN = { fossa: 'FOSSA', anfiteatro: 'ANFITEATRO', ziggurat: 'ZIGGURAT', cattedrale: 'CATTEDRALE', terrazza: 'TERRAZZA', cripta: 'CRIPTA' };
    for (const f of feats) {
      let mn = 9, mx = -9; const hi = [], lo = [];
      eachCell(f.room, (x, y, i) => { if (map[i] === 0) { mn = Math.min(mn, H[i]); mx = Math.max(mx, H[i]); } });
      eachCell(f.room, (x, y, i) => { if (map[i] === 0) { if (H[i] === mx) hi.push(i); if (H[i] === mn) lo.push(i); } });
      W1.plan.push({ kind: f.kind, name: FN[f.kind], room: f.room, minH: mn, maxH: mx, hi, lo });
    }
    W1.cellars = cellars; W1.cellar = cellars[0] || null;
  } catch (err) {   // qualsiasi imprevisto: torna il piano piatto di prima, il gioco parte comunque
    console.error('Stanze multipiano disattivate:', err);
    map.set(map0); blk.set(blk0); W1.rail.fill(0); W1.rails.length = 0; W1.plan.length = 0; W1.cellar = null; W1.cellars = []; H.fill(0); C.fill(1);
  }

  // ---- TRAPPOLE NEI CORRIDOI (larghi 1): tratti dritti di almeno 5 celle
  const inRoom = new Uint8Array(N * N);
  for (const r of rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) inRoom[idx(x, y)] = 1;
  const corr = i => open(i) && !inRoom[i] && !blk[i] && !liq[i] && H[i] === 0;
  const segs = [];
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const straight = (x, y) => x > 0 && y > 0 && x < N - 1 && y < N - 1 && corr(idx(x, y)) && !open(idx(x + dy, y + dx)) && !open(idx(x - dy, y - dx));
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      if (!straight(x, y) || straight(x - dx, y - dy)) continue;
      let n = 0; while (straight(x + dx * n, y + dy * n)) n++;
      if (n >= 5 && Math.hypot(x - start.cx, y - start.cy) > 8) segs.push({ x, y, dx, dy, n });
    }
  }
  segs.sort((a, b) => b.n - a.n);
  const picked = [], wallOk = (x, y) => { const m = map[idx(x, y)]; return m === 1 || m === 2 || m === 4; };
  for (const s of segs) {
    if (picked.length >= 5 * L1X) break;
    const mx = s.x + s.dx * (s.n >> 1), my = s.y + s.dy * (s.n >> 1);
    if (picked.some(p => Math.hypot(p.mx - mx, p.my - my) < 8)) continue;
    picked.push({ mx, my });
    const ph = rnd() * 3.2, m = s.n >> 1;
    for (let k = m - 1; k <= m + 1; k++) { const x = s.x + s.dx * k, y = s.y + s.dy * k; W1.spikes.push({ x: x + 0.5, y: y + 0.5, c: idx(x, y), o: ph, up: 0, hit: false }); }   // 3 celle sincronizzate
    const ex = s.x + s.dx * s.n, ey = s.y + s.dy * s.n, bx = s.x - s.dx, by = s.y - s.dy;
    if (wallOk(ex, ey)) W1.shooters.push({ x: ex + 0.5, y: ey + 0.5, dx: -s.dx, dy: -s.dy, len: s.n, cd: 1 + rnd() * 2 });          // feritoia in fondo, spara lungo il tratto
    else if (wallOk(bx, by)) W1.shooters.push({ x: bx + 0.5, y: by + 0.5, dx: s.dx, dy: s.dy, len: s.n, cd: 1 + rnd() * 2 });
  }
  // ---- BOTOLE: una per stanza (non nelle sale speciali), accanto al centro
  if (W1.cellar) {
    const skip = new Set([start, sroom, ...W1.cellars]);
    for (const r of rooms.filter(q => !skip.has(q)).sort((a, b) => area(b) - area(a))) {
      if (W1.doors.length >= 5 * L1X) break;
      for (const [ox, oy] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [0, 2]]) {
        const x = r.cx + ox, y = r.cy + oy, i = idx(x, y);
        if (x > r.x && x < r.x + r.w - 1 && y > r.y && y < r.y + r.h - 1 && open(i) && !blk[i] && H[i] === 0) { W1.doors.push({ x: x + 0.5, y: y + 0.5, s: 0, t: 0, a: 0 }); break; }
      }
    }
  }
}

function w1Fall() {   // caduta nella fossa piu vicina
  const list = (W1.cellars.length ? W1.cellars : [W1.cellar]).filter(Boolean).sort((a, b) => Math.hypot(a.cx - player.x, a.cy - player.y) - Math.hypot(b.cx - player.x, b.cy - player.y));
  let best = null;
  for (const c of list) {
    for (let r = 0; r < 7 && !best; r++) for (let j = -r; j <= r && !best; j++) for (let i = -r; i <= r; i++) {
      const x = c.cx + i, y = c.cy + j, n = y * N + x;
      if (map[n] === 0 && !blk[n] && W1.H[n] < -0.9) { best = [x, y]; break; }
    }
    if (best) break;
  }
  if (!best) return;
  player.x = best[0] + 0.5; player.y = best[1] + 0.5; W1.camH = W1.H[best[1] * N + best[0]]; W1.fall = 0.8;
  hurt(10); say('SEI CADUTO IN UNA BOTOLA!');
  if (typeof shake === 'object' && shake) { shake.t = shake.max = 0.5; shake.a = 10; }
}

// Chiamata da update() a ogni fotogramma
function world1Update(dt) {
  if (W1.dead || curFloor !== 0) return;
  try {
    world1Ensure();
    if (!gameStarted || player.hp <= 0) return;
    W1.t += dt; const px = player.x, py = player.y, pc = (py | 0) * N + (px | 0);
    W1.camH += (W1.H[pc] - W1.camH) * Math.min(1, dt * 9); if (W1.fall > 0) W1.fall = Math.max(0, W1.fall - dt);
    for (const s of W1.spikes) {   // spuntoni: nascosti, avviso, fuori, rientrano (3,2 s)
      const p = (W1.t + s.o) % 3.2;
      s.up = p < 1.6 ? 0 : p < 2.1 ? (p - 1.6) / 0.5 * 0.3 : p < 2.8 ? 1 : 1 - (p - 2.8) / 0.4;
      if (p < 1.6) s.hit = false;
      if (s.up > 0.9 && !s.hit && pc === s.c) { s.hit = true; hurt(18); }
    }
    for (const d of W1.doors) {    // botole: scricchiolano, si aprono, cadi se sei sopra
      const on = Math.hypot(px - d.x, py - d.y) < 0.42;
      if (d.s === 0) { if (on) { d.s = 1; d.t = 0; } }
      else if (d.s === 1) { d.t += dt; if (d.t > 0.45) { d.s = 2; d.t = 0; } }
      else if (d.s === 2) { d.t += dt; d.a = Math.min(1, d.t / 0.2); if (on && d.t > 0.12 && W1.cellar) w1Fall(); if (d.t > 5) { d.s = 3; d.t = 0; } }
      else { d.t += dt; d.a = Math.max(0, 1 - d.t / 0.5); if (d.t > 0.5) d.s = 0; }
    }
    for (const s of W1.shooters) {   // dardi: partono quando sei nel corridoio davanti alla feritoia
      s.cd -= dt; if (s.cd > 0) continue;
      const rx = px - s.x, ry = py - s.y, along = rx * s.dx + ry * s.dy, side = Math.abs(rx * s.dy - ry * s.dx);
      if (along > 0.8 && along < s.len + 0.8 && side < 0.9 && los(s.x + s.dx, s.y + s.dy, px, py)) { W1.darts.push({ x: s.x + s.dx * 0.6, y: s.y + s.dy * 0.6, dx: s.dx, dy: s.dy }); s.cd = 3; } else s.cd = 0.25;
    }
    for (let i = W1.darts.length - 1; i >= 0; i--) {
      const a = W1.darts[i]; a.x += a.dx * dt * 7; a.y += a.dy * dt * 7;
      if (isWall(a.x, a.y)) W1.darts.splice(i, 1); else if (Math.hypot(a.x - px, a.y - py) < 0.3) { hurt(9); W1.darts.splice(i, 1); }
    }
  } catch (err) { console.error('Trappole disattivate:', err); W1.dead = true; }
}

// ---------- parte 3D (chiamata da three-floor1.js) ----------
function world1Build3D(root) {
  const g = W1.g = new THREE.Group(); root.add(g); W1.dm = [];
  const M = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
  const B = (w, h, d, m, x, y, z, p) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); (p || g).add(o); return o; };
  const stone = M(0x6e6760), cap = M(0x4a4540), rs = W1.rail;   // parapetti: muretto basso con cappello
  for (const r of W1.rails) {
    const h = W1.H[r.i], hx = rs[r.i - 1] || rs[r.i + 1], hy = rs[r.i - N] || rs[r.i + N], ax = hx || !hy;
    B(ax ? 1 : 0.3, 0.55, ax ? 0.3 : 1, stone, r.x + 0.5, h + 0.275, r.y + 0.5);
    B(ax ? 1.02 : 0.38, 0.07, ax ? 0.38 : 1.02, cap, r.x + 0.5, h + 0.585, r.y + 0.5);
    if (hx && hy) B(0.4, 0.8, 0.4, cap, r.x + 0.5, h + 0.4, r.y + 0.5);   // pilastro negli angoli
  }
  const coneG = new THREE.ConeGeometry(0.045, 0.32, 6), coneM = M(0xb8bcc4);   // condivisi da tutte le punte
  for (const s of W1.spikes) {   // piastra con 9 punte
    B(0.9, 0.03, 0.9, M(0x2a2a2e), s.x, 0.015, s.y); s.tips = [];
    for (let i = 0; i < 9; i++) { const t = new THREE.Mesh(coneG, coneM); t.position.set(s.x - 0.3 + (i % 3) * 0.3, 0.03, s.y - 0.3 + ((i / 3) | 0) * 0.3); g.add(t); s.tips.push(t); }
  }
  for (const d of W1.doors) {    // botola: buio sotto e due ante di legno che si aprono verso il basso
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ color: 0x000000 })); hole.rotation.x = -Math.PI / 2; hole.position.set(d.x, 0.012, d.y); g.add(hole);
    d.leaves = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(d.x, 0.03, d.y + s * 0.47); p.userData.s = s; g.add(p); B(0.94, 0.04, 0.47, M(0x5a3a1c), 0, 0, -s * 0.235, p); B(0.06, 0.05, 0.06, M(0x888888), 0, 0.03, -s * 0.235, p); return p; });
  }
  for (const s of W1.shooters) B(s.dx ? 0.06 : 0.34, 0.14, s.dx ? 0.34 : 0.06, M(0x111111), s.x + s.dx * 0.5, 0.5, s.y + s.dy * 0.5);   // feritoia nel muro
  W1.dg = new THREE.CylinderGeometry(0.012, 0.012, 0.4, 6); W1.dg.rotateX(Math.PI / 2); W1.dmat = new THREE.MeshBasicMaterial({ color: 0xd8d0b0 });
}

function world1Sync3D() {
  for (const s of W1.spikes) for (const t of s.tips) { const u = Math.max(0.001, s.up); t.scale.y = u; t.position.y = 0.03 + 0.16 * u; }
  for (const d of W1.doors) for (const p of d.leaves) p.rotation.x = -p.userData.s * (d.s === 1 ? 0.06 * Math.sin(W1.t * 60) : d.a * 1.45);
  while (W1.dm.length < W1.darts.length) { const m = new THREE.Mesh(W1.dg, W1.dmat); W1.g.add(m); W1.dm.push(m); }
  W1.dm.forEach((m, i) => { const a = W1.darts[i]; m.visible = !!a; if (a) { m.position.set(a.x, 0.5, a.y); m.rotation.y = Math.atan2(a.dx, a.dy); } });
}

/* ======================================================================
   CASTEDDISH - Piano 1 in 3D (Three.js)
   Muri, pavimento, soffitto, luci, mostri, oggetti di scena e raccoglibili
   sono veri oggetti 3D. I piani 2 e 3 usano questo stesso motore (level2-3d.js, level3-3d.js); gli altri piani usano ancora il motore 2D.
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

// =====================================================================================================================
// PARETI HORROR (piano 1)
// Pietra sporca, umida, marcia: ogni parete e una base di blocchi (a 512 punti) con sporco continuo e, sopra, un segno morbido
// (fumo, muffa, carne che spunta dalle fughe, crepe incandescenti, ombre di figure). Sopra la pietra stanno i SEGNI DI SANGUE,
// immagini trasparenti ad alta risoluzione disegnate in centimetri veri: artigliate di vecchi attacchi dei demoni (in stile Wolverine),
// e quello che hanno lasciato i giocatori precedenti, impazziti: mani insanguinate, scritte incomprensibili, simboli demoniaci,
// chiazze e strisciate di sangue rappreso. Ogni stanza ha un tema (sudario, macello, presenze, carne...) che decide la pietra,
// i segni e gli elementi 3D sui muri: corpi avvolti appesi, capelli che escono dalle fessure, ganci, catene, punte arrugginite, vene, costole.
// E solo estetica: la griglia di gioco non cambia. Se qualcosa va storto, t3Build torna ai muri di prima.
// =====================================================================================================================
const HW = { base: null, mats: new Map(), flame: null, soot: null, pulse: [], grp: null, key: '', lvl: null, winC: {}, ready: false };
const HW_FAMS = { ruin: 2, damp: 2, flesh: 2, cracks: 2, shadow: 2 };   // famiglie di pietra (muffa, crepe, carne...) e numero di varianti
const HW_PLAN = { cripta: 0, fossa: 4, cattedrale: 2, anfiteatro: 1, ziggurat: 6, terrazza: 7 };   // stanze speciali: tema fisso
// Temi di stanza: pietra, elementi 3D e segni di sangue (mark: artigliate, mani, scritte, simboli, chiazze). Pesi relativi.
const HW_THEME = [
  { fam: [['shadow', 14], ['ruin', 26], ['damp', 28], ['clean', 32]], deco: [['bundle', 30], ['hook', 10], ['chain', 20], ['hair', 25], ['ribs', 5]], mark: [['scrawl', 24], ['sigil', 22], ['stain', 20], ['print', 16], ['claws', 18]] },   // 0 sudario
  { fam: [['ruin', 30], ['damp', 14], ['clean', 40]], deco: [['hook', 32], ['chain', 26], ['bundle', 16], ['spikes', 8], ['vein', 10]], mark: [['stain', 40], ['print', 22], ['claws', 20], ['scrawl', 10], ['sigil', 8]] },   // 1 macello
  { fam: [['shadow', 28], ['ruin', 24], ['clean', 36], ['cracks', 12]], deco: [['hair', 32], ['chain', 14], ['bundle', 14], ['ribs', 6], ['vein', 6]], mark: [['scrawl', 30], ['sigil', 26], ['print', 22], ['claws', 12], ['stain', 10]] },   // 2 presenze
  { fam: [['flesh', 46], ['damp', 18], ['clean', 22], ['ruin', 14]], deco: [['vein', 42], ['ribs', 16], ['hair', 16], ['bundle', 8], ['hook', 6]], mark: [['stain', 36], ['claws', 24], ['print', 20], ['scrawl', 10], ['sigil', 10]] },   // 3 carne
  { fam: [['ruin', 30], ['damp', 14], ['clean', 40]], deco: [['chain', 20], ['hair', 12], ['hook', 10], ['spikes', 6], ['bundle', 6]], mark: [['claws', 34], ['print', 26], ['stain', 18], ['scrawl', 14], ['sigil', 8]] },   // 4 supplici
  { fam: [['damp', 48], ['flesh', 18], ['ruin', 16], ['clean', 18]], deco: [['vein', 34], ['hair', 30], ['ribs', 12], ['bundle', 12]], mark: [['stain', 34], ['claws', 26], ['print', 18], ['scrawl', 12], ['sigil', 10]] },   // 5 marcio
  { fam: [['cracks', 36], ['ruin', 30], ['shadow', 10], ['clean', 24]], deco: [['chain', 34], ['hook', 24], ['spikes', 24], ['bundle', 10]], mark: [['sigil', 34], ['scrawl', 24], ['claws', 16], ['stain', 14], ['print', 12]] },   // 6 fornace
  { fam: [['ruin', 30], ['damp', 10], ['clean', 50]], deco: [['chain', 28], ['hair', 20], ['hook', 10], ['bundle', 12]], mark: [['scrawl', 34], ['print', 28], ['claws', 20], ['stain', 10], ['sigil', 8]] }   // 7 isolamento
];
const HW_GEN = [['clean', 46], ['ruin', 26], ['damp', 16], ['flesh', 3], ['cracks', 3], ['shadow', 6]];
const HW_MARK_GEN = [['stain', 30], ['claws', 22], ['print', 18], ['scrawl', 18], ['sigil', 12]];   // segni nei corridoi e nelle stanze senza tema
const HW_MARK_NICHE = [['stain', 60], ['print', 25], ['claws', 15]];   // la vecchia nicchia dei teschi
const HW_GENDECO = [['hair', 22], ['chain', 22], ['hook', 14], ['vein', 10], ['bundle', 8], ['spikes', 6], ['ribs', 4]];

const hwRng = (s) => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hwHash = (x, y, k) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(k | 0, 2246822519)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const hwPickW = (tab, q) => { let s = 0; for (const e of tab) s += e[1]; let r = q * s; for (const e of tab) { r -= e[1]; if (r <= 0) return e[0]; } return tab[0][0]; };
const hwSs = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hwCv = (w, h) => { const c = document.createElement('canvas'); c.width = w || TS; c.height = h || w || TS; return [c, c.getContext('2d')]; };
const hwRgb = (b, v) => 'rgb(' + (Math.max(0, Math.min(255, b[0] + v)) | 0) + ',' + (Math.max(0, Math.min(255, b[1] + v)) | 0) + ',' + (Math.max(0, Math.min(255, b[2] + v)) | 0) + ')';
function hwTex(c) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }   // filtro lineare: niente pixel squadrati
function hwGrain(g, R, amt) { const im = g.getImageData(0, 0, TS, TS), d = im.data; for (let i = 0; i < d.length; i += 4) { const v = (R() - 0.5) * amt; d[i] += v; d[i + 1] += v; d[i + 2] += v; } g.putImageData(im, 0, 0); }
function hwStroke(g, ps, col, w) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; for (const p of ps) { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.stroke(); } }
function hwWin(m) {   // finestra: 0 sul bordo della cella, 1 dentro (i segni si dissolvono verso i bordi)
  let w = HW.winC[m];
  if (!w) { w = new Float32Array(TS * TS); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) w[y * TS + x] = hwSs(0, m, Math.min(x, y, TS - 1 - x, TS - 1 - y)); HW.winC[m] = w; }
  return w;
}
function hwNoise(R, cx, cy, S) {   // rumore a valori che si ripete senza stacchi, cx x cy celle
  S = S || TS; const g = new Float32Array(cx * cy), out = new Float32Array(S * S);
  for (let i = 0; i < g.length; i++) g[i] = R();
  for (let y = 0; y < S; y++) {
    const fy = y / S * cy, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = y0 % cy, yb = (y0 + 1) % cy;
    for (let x = 0; x < S; x++) {
      const fx = x / S * cx, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % cx, xb = (x0 + 1) % cx;
      const a = g[ya * cx + xa], b = g[ya * cx + xb], c = g[yb * cx + xa], d = g[yb * cx + xb];
      out[y * S + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }
  }
  return out;
}
function hwFbm(R, S, cells) {   // tre ottave: macchie grandi con dettaglio
  const o1 = hwNoise(R, cells, cells, S), o2 = hwNoise(R, cells * 2, cells * 2, S), o3 = hwNoise(R, cells * 4, cells * 4, S), out = new Float32Array(S * S);
  for (let i = 0; i < out.length; i++) out[i] = o1[i] * 0.55 + o2[i] * 0.3 + o3[i] * 0.15;
  return out;
}
function hwBox1(s, d, r, horiz) {   // sfumatura a scatola su una riga/colonna, bordi che si richiudono
  const w = 2 * r + 1;
  for (let l = 0; l < TS; l++) {
    const base = horiz ? l * TS : l, st = horiz ? 1 : TS; let acc = 0;
    for (let k = -r; k <= r; k++) acc += s[base + (((k % TS) + TS) % TS) * st];
    for (let k = 0; k < TS; k++) { d[base + k * st] = acc / w; acc += s[base + ((k + r + 1) % TS) * st] - s[base + ((((k - r) % TS) + TS) % TS) * st]; }
  }
}
function hwBlurLayer(g, rad, passes) {   // sfuma un livello (canali premoltiplicati) senza sporcare i bordi
  const im = g.getImageData(0, 0, TS, TS), d = im.data, n = TS * TS, ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)], tmp = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = d[i * 4 + 3] / 255; ch[0][i] = d[i * 4] * a; ch[1][i] = d[i * 4 + 1] * a; ch[2][i] = d[i * 4 + 2] * a; ch[3][i] = a; }
  for (const c of ch) for (let p = 0; p < (passes || 2); p++) { hwBox1(c, tmp, rad, true); hwBox1(tmp, c, rad, false); }
  for (let i = 0; i < n; i++) { const a = ch[3][i]; d[i * 4 + 3] = a * 255; if (a > 0.002) { d[i * 4] = ch[0][i] / a; d[i * 4 + 1] = ch[1][i] / a; d[i * 4 + 2] = ch[2][i] / a; } }
  g.putImageData(im, 0, 0);
}
function hwTint(g, M, col, amax) {   // stende un colore dove la maschera e alta, con passaggio graduale
  const im = g.getImageData(0, 0, TS, TS), d = im.data;
  for (let i = 0; i < TS * TS; i++) { const a = Math.max(0, Math.min(1, M[i])) * amax; if (a <= 0.003) continue; const k = i * 4; d[k] += (col[0] - d[k]) * a; d[k + 1] += (col[1] - d[k + 1]) * a; d[k + 2] += (col[2] - d[k + 2]) * a; }
  g.putImageData(im, 0, 0);
}
function hwFeature(g, o, fn) {   // disegna su un livello trasparente, lo sfuma, lo dissolve verso i bordi della cella e lo stende sulla parete
  const cv = hwCv(), L = cv[1]; fn(L);
  if (o.blur) hwBlurLayer(L, o.blur, 2);
  const im = L.getImageData(0, 0, TS, TS), d = im.data, W = hwWin(o.margin || 22);
  for (let i = 0; i < TS * TS; i++) d[i * 4 + 3] *= W[i];
  L.putImageData(im, 0, 0);
  g.save(); g.globalAlpha = o.alpha === undefined ? 1 : o.alpha; g.globalCompositeOperation = o.comp || 'source-over'; g.drawImage(cv[0], 0, 0); g.restore();
}

// Crepe (o vene): elenco di spezzate con qualche ramo, tutte dentro la tessera
function hwCracks(R, n, len, turn) {
  const out = [], tr = turn || 1.1;
  for (let i = 0; i < n; i++) {
    let x = 12 + R() * (TS - 24), y = 12 + R() * (TS - 24), a = R() * 6.28;
    const L = len * (0.6 + R() * 0.8), pts = [[x, y]];
    for (let s = 0; s < L; s += 4) {
      a += (R() - 0.5) * tr; x += Math.cos(a) * 4; y += Math.sin(a) * 4;
      if (x < 2 || y < 2 || x > TS - 2 || y > TS - 2) break;
      pts.push([x, y]);
      if (R() < 0.12 && s > 8) {
        let bx = x, by = y, ba = a + (R() < 0.5 ? 1 : -1) * (0.6 + R() * 0.6); const bp = [[bx, by]], bl = 5 + (R() * 6 | 0);
        for (let q = 0; q < bl; q++) { ba += (R() - 0.5) * tr * 0.8; bx += Math.cos(ba) * 3.5; by += Math.sin(ba) * 3.5; if (bx < 2 || by < 2 || bx > TS - 2 || by > TS - 2) break; bp.push([bx, by]); }
        if (bp.length > 1) out.push(bp);
      }
    }
    if (pts.length > 1) out.push(pts);
  }
  return out;
}
function hwStain(g, R, n, col) {   // aloni scuri che colano dall'alto
  for (let i = 0; i < n; i++) {
    const x = 20 + R() * (TS - 40), y0 = 14 + R() * 40, w = 5 + R() * 11, L = 30 + R() * 50;
    const gr = g.createLinearGradient(0, y0, 0, y0 + L); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - w / 2, y0, w, L);
  }
}
function hwBlocks(g, R, o) {   // blocchi di pietra irregolari che si richiudono sui bordi della tessera
  const rows = [22, 16, 24, 18, 26, 22], k0 = (R() * 6) | 0, rh = rows.slice(k0).concat(rows.slice(0, k0)), ins = o.ins || 1.5;
  let y = 0;
  for (const h of rh) {
    const n = 3 + (R() < 0.5 ? 1 : 0), cuts = [0];
    for (let i = 1; i < n; i++) cuts.push(Math.round((i + (R() - 0.5) * 0.36) * TS / n));
    cuts.push(TS);
    for (let i = 0; i < n; i++) {
      const x = cuts[i], w = cuts[i + 1] - x, v = (R() - 0.5) * (o.v || 34);
      g.fillStyle = hwRgb(o.base, v); g.fillRect(x + ins, y + ins, w - 2 * ins, h - 2 * ins);
      if (R() < 0.75) {   // spigolo scheggiato
        const left = R() < 0.5, top = R() < 0.5, cx = left ? x + ins : x + w - ins, cy = top ? y + ins : y + h - ins, s = 2 + R() * 4.5;
        g.fillStyle = o.mortar; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + (left ? s : -s), cy); g.lineTo(cx, cy + (top ? s : -s)); g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + ins, y + ins, w - 2 * ins, 2); g.fillRect(x + ins, y + ins, 2, h - 2 * ins);
      g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(x + ins, y + h - ins - 3, w - 2 * ins, 3); g.fillRect(x + w - ins - 3, y + ins, 3, h - 2 * ins);
      for (let q = 0; q < 5; q++) { g.fillStyle = 'rgba(0,0,0,' + (0.12 + R() * 0.2).toFixed(2) + ')'; g.fillRect(x + 3 + R() * (w - 9), y + 3 + R() * (h - 9), 1 + R() * 4, 1 + R() * 2); }
    }
    y += h;
  }
}
function hwBlurF(src, S, r) {   // sfumatura quadrata su un campo di numeri, bordi tenuti
  const tmp = new Float32Array(S * S), out = new Float32Array(S * S), w = 2 * r + 1;
  for (let y = 0; y < S; y++) {
    let acc = 0; for (let k = -r; k <= r; k++) acc += src[y * S + Math.min(S - 1, Math.max(0, k))];
    for (let x = 0; x < S; x++) { tmp[y * S + x] = acc / w; acc += src[y * S + Math.min(S - 1, x + r + 1)] - src[y * S + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < S; x++) {
    let acc = 0; for (let k = -r; k <= r; k++) acc += tmp[Math.min(S - 1, Math.max(0, k)) * S + x];
    for (let y = 0; y < S; y++) { out[y * S + x] = acc / w; acc += tmp[Math.min(S - 1, y + r + 1) * S + x] - tmp[Math.max(0, y - r) * S + x]; }
  }
  return out;
}

// ---------------- base di pietra: tre disposizioni di blocchi con sporco continuo ----------------
function hwBase(k) {
  const R = hwRng(4000 + k * 977), cv = hwCv(), c = cv[0], g = cv[1], MO = '#070504', n = TS * TS;
  g.fillStyle = MO; g.fillRect(0, 0, TS, TS);
  hwBlocks(g, R, { base: [62 + k * 5, 58 + k * 4, 54 + k * 3], mortar: MO, v: 30 });
  const d = g.getImageData(0, 0, TS, TS).data, jm = new Float32Array(n);
  for (let i = 0; i < n; i++) jm[i] = d[i * 4] < 22 ? 1 : 0;   // le fughe, per la carne che ci cresce dentro
  const jw = hwBlurF(jm, TS, 3); for (let i = 0; i < n; i++) jw[i] = Math.min(1, jw[i] * 3);
  hwBlurLayer(g, 1, 1);   // spigoli dei blocchi meno netti
  const n1 = hwFbm(R, TS, 3), n2 = hwNoise(R, 18, 3, TS), n3 = hwFbm(R, TS, 4), m1 = new Float32Array(n), m2 = new Float32Array(n), m3 = new Float32Array(n);
  for (let i = 0; i < n; i++) { m1[i] = hwSs(0.42, 0.85, n1[i]); m2[i] = hwSs(0.6, 0.9, n2[i]); m3[i] = hwSs(0.62, 0.95, n3[i]); }
  hwTint(g, m1, [4, 3, 3], 0.55); hwTint(g, m2, [8, 10, 9], 0.4); hwTint(g, m3, [70, 42, 30], 0.2);   // fumo, colature d'acqua, ruggine e sporco
  hwGrain(g, R, 14);
  return { c, jw };
}

// ---------------- i segni: ognuno morbido, sfumato e dissolto verso i bordi ----------------
function hwFeat(fam, v, kb) {   // ritorna { c: colore, e: emissiva o null }
  const R = hwRng(7000 + fam.charCodeAt(0) * 131 + fam.length * 17 + v * 389 + kb * 53), cv = hwCv(), c = cv[0], g = cv[1], rp = (a, b) => a + R() * (b - a), n = TS * TS;
  g.drawImage(HW.base[kb].c, 0, 0);
  let e = null;
  if (fam === 'ruin') {   // nube di fumo e crepe sottili
    hwFeature(g, { blur: 7, alpha: 0.7, margin: 18 }, L => { for (let i = 0; i < 3; i++) { const x = rp(30, 98), y = rp(30, 98), r = rp(16, 34), gr = L.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,.8)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); L.fillStyle = gr; L.fillRect(x - r, y - r, r * 2, r * 2); } });
    hwFeature(g, { blur: 1, alpha: 0.85, margin: 16 }, L => hwStroke(L, hwCracks(R, 2 + v * 2, 46, 0.9), 'rgba(0,0,0,.9)', 1.7));
    if (v === 1) hwFeature(g, { blur: 3, alpha: 0.5, margin: 20 }, L => hwStain(L, R, 3, 'rgba(0,0,0,.6)'));
  } else if (fam === 'damp') {   // muffa nera e verdastra, chiazze pallide, salnitro
    const nf = hwFbm(R, TS, 4), nh = hwNoise(R, 40, 40, TS), ns = hwFbm(R, TS, 5), W = hwWin(18), m = new Float32Array(n), sp = new Float32Array(n), sl = new Float32Array(n);
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const i = y * TS + x; m[i] = hwSs(0.42 + 0.1 * v, 0.7, nf[i] * (0.55 + 0.9 * (y / TS))) * W[i];
      sp[i] = hwSs(0.78, 0.9, nh[i]) * m[i]; sl[i] = hwSs(0.66, 0.85, ns[i]) * W[i] * (1 - m[i]);
    }
    hwTint(g, m, [10, 26, 14], 0.78); hwTint(g, sp, [150, 168, 118], 0.35); hwTint(g, sl, [150, 148, 132], 0.22);
    hwFeature(g, { blur: 2, alpha: 0.5, margin: 22 }, L => hwStain(L, R, 4, 'rgba(6,16,12,.7)'));
  } else if (fam === 'flesh') {   // carne viva che spunta dalle fughe, con vene
    const nf = hwFbm(R, TS, 5), nw = hwFbm(R, TS, 6), W = hwWin(24), jw = HW.base[kb].jw, m = new Float32Array(n), wet = new Float32Array(n);
    for (let i = 0; i < n; i++) { m[i] = Math.min(1, jw[i] * hwSs(0.3, 0.6, nf[i]) * 1.2) * W[i]; wet[i] = m[i] * hwSs(0.65, 0.8, nw[i]); }
    hwTint(g, m, [100, 16, 26], 0.85); hwTint(g, wet, [210, 110, 110], 0.18);
    hwFeature(g, { blur: 1.4, alpha: 0.7, margin: 18 }, L => { const vs = hwCracks(R, 3 + v, 50, 0.5); hwStroke(L, vs, 'rgba(112,14,24,.9)', 2.4); hwStroke(L, vs, 'rgba(220,110,110,.3)', 0.8); });
  } else if (fam === 'cracks') {   // crepe incandescenti che pulsano (emissiva animata)
    const cr = hwCracks(R, 3 + v, 70, 0.9), ec = hwCv(); e = ec[0]; ec[1].fillStyle = '#000'; ec[1].fillRect(0, 0, TS, TS);
    hwFeature(g, { blur: 1.2, alpha: 0.95, margin: 14 }, L => { hwStroke(L, cr, 'rgba(0,0,0,.9)', 3.2); hwStroke(L, cr, 'rgba(150,34,10,.9)', 1.5); });
    hwFeature(g, { blur: 4, alpha: 0.35, margin: 18 }, L => hwStroke(L, cr, 'rgba(120,20,6,.9)', 7));
    hwFeature(ec[1], { blur: 3, alpha: 0.9, margin: 14, comp: 'lighter' }, L => hwStroke(L, cr, 'rgba(255,70,20,.7)', 5));
    hwFeature(ec[1], { blur: 1, alpha: 1, margin: 14, comp: 'lighter' }, L => hwStroke(L, cr, 'rgb(255,110,40)', 1.8));
  } else {   // ombra: la sagoma di qualcuno impressa sul muro, sfocata
    hwFeature(g, { blur: 4, alpha: 0.78, margin: 14 }, L => {
      L.fillStyle = 'rgba(0,0,0,.95)'; const cx = rp(52, 76);
      if (v === 0) {   // in piedi, fino alle spalle, la testa un po' troppo lunga
        L.beginPath(); L.ellipse(cx, 44, 10, 14, 0, 0, 7); L.fill(); L.fillRect(cx - 4, 54, 8, 14);
        L.beginPath(); L.moveTo(cx - 8, 66); L.quadraticCurveTo(cx - 30, 70, cx - 34, 104); L.lineTo(cx + 34, 104); L.quadraticCurveTo(cx + 30, 70, cx + 8, 66); L.closePath(); L.fill();
      } else {   // alta e magra, con le braccia troppo lunghe
        L.beginPath(); L.ellipse(cx, 30, 7, 11, 0.1, 0, 7); L.fill();
        L.beginPath(); L.moveTo(cx - 5, 40); L.lineTo(cx - 10, 64); L.lineTo(cx - 16, 112); L.lineTo(cx + 16, 112); L.lineTo(cx + 10, 64); L.lineTo(cx + 5, 40); L.closePath(); L.fill();
        L.lineWidth = 4.5; L.lineCap = 'round'; L.strokeStyle = 'rgba(0,0,0,.95)'; L.beginPath(); L.moveTo(cx - 8, 48); L.lineTo(cx - 26, 82); L.lineTo(cx - 30, 120); L.moveTo(cx + 8, 48); L.lineTo(cx + 24, 84); L.lineTo(cx + 32, 122); L.stroke();
      }
    });
  }
  return { c, e };
}
function hwMat(fam, v, kb) {   // materiale creato solo quando serve
  const key = fam + ':' + v + ':' + kb; let m = HW.mats.get(key); if (m) return m;
  let c = HW.base[kb].c, e = null;
  if (fam !== 'clean') { const f = hwFeat(fam, v, kb); c = f.c; e = f.e; }
  c = hwHiRes(c, 31 * kb + 7 * v + fam.length);
  const ex = { emissive: e ? 0xffffff : 0x000000, emissiveMap: e ? hwTex(e) : null, emissiveIntensity: 0.7 };
  try {   // rilievo e lucidita ricavati dalla texture (come il piano 3): la pietra umida e la carne riflettono le luci, la pietra secca e sporca no
    const PB = { clean: { r0: 0.8, rk: 0.5, ns: 1.0 }, ruin: { r0: 0.88, rk: 0.45, ns: 1.35 }, damp: { r0: 0.5, rk: -0.55, ns: 1.1 }, flesh: { r0: 0.36, rk: 0.3, ns: 0.9 }, cracks: { r0: 0.82, rk: 0.4, ns: 1.6 }, shadow: { r0: 0.9, rk: 0.3, ns: 0.7 } };
    m = gfxMat(hwTex(c), c, PB[fam] || PB.clean, ex);
  } catch (err) { console.error('Rilievo delle pareti non disponibile:', err); m = null; }
  if (!m) m = new THREE.MeshStandardMaterial(Object.assign({ map: hwTex(c), roughness: fam === 'flesh' ? 0.5 : 0.95 }, ex));
  if (e) HW.pulse.push(m);
  HW.mats.set(key, m); return m;
}

// ---------------- segni di sangue e artigli: decalcomanie ad alta risoluzione, disegnate in centimetri veri ----------------
// Ogni segno e un'immagine trasparente appoggiata sulla parete (non fa parte della pietra): densita 1000-1500 punti per unita,
// quindi nitida anche a un passo dal muro. Si disegna in centimetri (1 unita = HWD_U cm), cosi una mano misura davvero 19 cm.
// I segni dei giocatori (mani, scritte, simboli) sono sangue steso con le dita; le artigliate sono vecchi colpi dei demoni.
const HWD_U = 280;   // centimetri per unita di mondo (un muro alto 1 e circa 2,8 m)

function hwdRGBA(k, age, a) {   // colore del sangue: k = spessore (0 sottile e rosso, 1 spesso e quasi nero), age = invecchiamento (0 fresco, 1 secco e bruno)
  const r = 146 - 96 * k - 36 * age * (1 - 0.3 * k), g = 24 - 18 * k + 9 * age, b = 20 - 12 * k + 4 * age;
  return 'rgba(' + (Math.max(0, r) | 0) + ',' + (Math.max(0, g) | 0) + ',' + (Math.max(0, b) | 0) + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')';
}
function hwdSpline(P, sub) {   // curva morbida che passa per i punti (Catmull-Rom)
  if (P.length < 3) return P.map(p => p.slice());
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub, t2 = t * t, t3 = t2 * t;
      out.push([0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
                0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3)]);
    }
  }
  out.push(P[P.length - 1].slice()); return out;
}
function hwdResample(P, step) {   // punti a distanza costante lungo la linea
  const out = [P[0].slice()]; let acc = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 1e-6) continue;
    let s = step - acc;
    while (s <= d) { const t = s / d; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); s += step; }
    acc = d - (s - step);
  }
  const l = P[P.length - 1], e = out[out.length - 1]; if (Math.hypot(l[0] - e[0], l[1] - e[1]) > step * 0.3) out.push(l.slice());
  return out;
}
function hwdOutline(P, wf, R, jit) {   // da una linea a un nastro con i bordi irregolari
  const n = P.length, l = [], r = [];
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const t = n > 1 ? i / (n - 1) : 0, w = Math.max(0.02, wf(t)) / 2, j1 = 1 + (R() - 0.5) * jit, j2 = 1 + (R() - 0.5) * jit;
    l.push([P[i][0] - dy * w * j1, P[i][1] + dx * w * j1]); r.push([P[i][0] + dy * w * j2, P[i][1] - dx * w * j2]);
  }
  return { c: P, l, r };
}
function hwdFill(L, O, k) {   // riempie il nastro, scalato di k rispetto alla linea centrale
  const n = O.c.length; L.beginPath();
  for (let i = 0; i < n; i++) { const x = O.c[i][0] + (O.l[i][0] - O.c[i][0]) * k, y = O.c[i][1] + (O.l[i][1] - O.c[i][1]) * k; if (i) L.lineTo(x, y); else L.moveTo(x, y); }
  for (let i = n - 1; i >= 0; i--) L.lineTo(O.c[i][0] + (O.r[i][0] - O.c[i][0]) * k, O.c[i][1] + (O.r[i][1] - O.c[i][1]) * k);
  L.closePath(); L.fill();
}
function hwdEdge(L, E, c) {   // contorno sottile di un bordo
  L.beginPath(); for (let i = 0; i < E.length; i++) { if (i) L.lineTo(E[i][0], E[i][1]); else L.moveTo(E[i][0], E[i][1]); } L.stroke();
}
// Un tratto di sangue: alone di siero, corpo, centro piu denso, bordi piu scuri dove il sangue si accumula, filo di riflesso umido
function hwdBlood(L, R, P, wf, o) {
  o = o || {}; const age = o.age === undefined ? 0.5 : o.age, al = o.a === undefined ? 1 : o.a, O = hwdOutline(P, wf, R, o.jit === undefined ? 0.14 : o.jit);
  L.fillStyle = hwdRGBA(0.2, age, 0.2 * al); hwdFill(L, O, 1.25);
  L.fillStyle = hwdRGBA(0.42, age, 0.95 * al); hwdFill(L, O, 1);
  L.fillStyle = hwdRGBA(0.85, age, 0.3 * al); hwdFill(L, O, 0.62);
  L.lineWidth = 0.09; L.lineJoin = 'round'; L.strokeStyle = hwdRGBA(0.95, age, 0.22 * al); hwdEdge(L, O.l); hwdEdge(L, O.r);
  const g = []; for (let i = 0; i < O.c.length; i++) g.push([O.c[i][0] + (O.l[i][0] - O.c[i][0]) * 0.45, O.c[i][1] + (O.l[i][1] - O.c[i][1]) * 0.45]);
  L.lineWidth = 0.08; L.strokeStyle = 'rgba(214,96,84,' + (0.3 * al).toFixed(2) + ')'; hwdEdge(L, g);
  return O;
}
function hwdDot(L, x, y, r, o) {
  o = o || {}; const age = o.age === undefined ? 0.5 : o.age, al = o.a === undefined ? 1 : o.a;
  L.fillStyle = hwdRGBA(0.2, age, 0.2 * al); L.beginPath(); L.arc(x, y, r * 1.25, 0, 6.2832); L.fill();
  L.fillStyle = hwdRGBA(0.6, age, 0.95 * al); L.beginPath(); L.arc(x, y, r, 0, 6.2832); L.fill();
  L.fillStyle = hwdRGBA(0.95, age, 0.5 * al); L.beginPath(); L.arc(x, y, r * 0.55, 0, 6.2832); L.fill();
}
// Tratto fatto con un dito: parte con una piccola goccia, cala di spessore, e se e lungo finisce a strisce quasi senza sangue
let HWD_WS = 1;   // spessore dei tratti, per categoria
function hwdStroke(L, R, pts, w, o) {
  o = o || {}; w *= HWD_WS;
  const P = hwdResample(o.sharp ? pts : hwdSpline(pts, 8), 0.35);
  if (P.length < 2) { hwdDot(L, pts[0][0], pts[0][1], w * 0.6, o); return P; }
  const ph = R() * 6.28, f1 = 3 + R() * 4, st = 1 + 0.3 * (R() < 0.6 ? 1 : 0), endk = o.end === undefined ? 0.45 : o.end;
  const wf = t => w * (1 + 0.14 * Math.sin(t * f1 + ph)) * (1 + (st - 1) * (1 - hwSs(0, 0.07, t))) * (endk + (1 - endk) * (1 - hwSs(0.8, 1, t)));
  hwdBlood(L, R, P, wf, o);
  if (!o.wet && P.length > 45) {   // a secco: le ultime righe del tratto si interrompono
    L.save(); L.globalCompositeOperation = 'destination-out'; L.lineCap = 'round';
    const ns = 2 + ((R() * 3) | 0);
    for (let k = 0; k < ns; k++) {
      const i0 = Math.floor(P.length * (0.62 + R() * 0.28)), off = (R() - 0.5) * w * 0.7; L.lineWidth = 0.07 + R() * 0.12; L.strokeStyle = 'rgba(0,0,0,' + (0.6 + R() * 0.4).toFixed(2) + ')'; L.beginPath();
      for (let i = i0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; const x = P[i][0] - dy / d * off, y = P[i][1] + dx / d * off; if (i === i0) L.moveTo(x, y); else L.lineTo(x, y); }
      L.stroke();
    }
    L.restore();
  }
  return P;
}
function hwdWob(R, a, b, amp, step) {   // linea a mano libera tra due punti: oscilla un poco, come una mano che trema
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = Math.max(2, Math.round(d / (step || 6))), nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d, P = [];
  for (let i = 0; i <= n; i++) { const t = i / n, o = (i === 0 || i === n) ? 0 : (R() - 0.5) * 2 * amp; P.push([a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + ny * o]); }
  return P;
}
function hwdArc(R, cx, cy, r, a0, a1, amp) {   // arco tracciato a mano
  const n = Math.max(6, Math.round(Math.abs(a1 - a0) * r / 5)), P = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, k = r + (R() - 0.5) * amp * 2; P.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k]); }
  return P;
}
// Colatura: scende dritta per gravita, si assottiglia e finisce in una goccia piu grossa
function hwdDrip(L, R, x, y, len, w, o) {
  o = o || {}; const wob = (R() - 0.5) * Math.min(2.4, len * 0.07), n = Math.max(8, Math.round(len / 0.45)), P = [], bead = 1.45 + R() * 0.5;
  for (let i = 0; i <= n; i++) { const t = i / n; P.push([x + wob * t * t + Math.sin(t * 7 + x) * 0.07, y + len * t]); }
  const wf = t => w * (t < 0.1 ? 1.05 : 0.66 - 0.1 * t) * (t > 0.9 ? 1 + (bead / 0.6 - 1) * hwSs(0.9, 0.965, t) : 1) * (t > 0.965 ? Math.sqrt(Math.max(0.001, 1 - (t - 0.965) / 0.035)) : 1);
  hwdBlood(L, R, P, wf, { age: o.age, a: o.a, jit: 0.06 });
}
function hwdBlob(R, cx, cy, rx, ry, rot, n) {   // contorno irregolare di una chiazza
  const ph = [R() * 6.28, R() * 6.28, R() * 6.28], am = [0.18 + R() * 0.14, 0.09 + R() * 0.08, 0.05 + R() * 0.05], c = Math.cos(rot || 0), s = Math.sin(rot || 0), pts = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.2832, k = 1 + am[0] * Math.sin(2 * a + ph[0]) + am[1] * Math.sin(3 * a + ph[1]) + am[2] * Math.sin(5 * a + ph[2]) + (R() - 0.5) * 0.08, x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
    pts.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return pts;
}
function hwdClosed(g, pts) {
  const n = pts.length; g.beginPath(); g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
  g.closePath();
}
// Pozza o grumo rappreso: alone, corpo denso scuro al centro, croste, crepe da essiccazione, riflessi lucidi
function hwdPool(L, R, cx, cy, rx, ry, o) {
  o = o || {}; const age = o.age === undefined ? 0.6 : o.age, rot = o.rot || 0;
  hwdClosed(L, hwdBlob(R, cx, cy, rx * 1.07, ry * 1.07, rot, 16)); L.fillStyle = hwdRGBA(0.2, age, 0.1); L.fill();
  const gr = L.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry) * 1.05);
  gr.addColorStop(0, hwdRGBA(0.97, age, 0.97)); gr.addColorStop(0.55, hwdRGBA(0.72, age, 0.95)); gr.addColorStop(1, hwdRGBA(0.38, age, 0.9));
  hwdClosed(L, hwdBlob(R, cx, cy, rx, ry, rot, 18)); L.fillStyle = gr; L.fill(); L.lineWidth = 0.18; L.strokeStyle = hwdRGBA(1, age, 0.55); L.stroke();
  const isl = 4 + Math.round(Math.min(rx, ry) * 0.6);
  for (let i = 0; i < isl; i++) {
    const a = R() * 6.2832, d = Math.sqrt(R()) * 0.8, r = 0.35 + R() * Math.min(rx, ry) * 0.22;
    hwdClosed(L, hwdBlob(R, cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, r, r * (0.6 + R() * 0.5), R() * 3, 8));
    L.fillStyle = R() < 0.55 ? hwdRGBA(1, age, 0.5) : hwdRGBA(0.1, age, 0.3); L.fill();
  }
  L.lineCap = 'round'; L.lineJoin = 'round';
  const nc = Math.round(4 + Math.min(rx, ry) * 1.4);   // crepe da essiccazione
  for (let i = 0; i < nc; i++) {
    let x = cx + (R() - 0.5) * rx * 1.1, y = cy + (R() - 0.5) * ry * 1.1, a = R() * 6.2832; const pts = [[x, y]], steps = 3 + ((R() * 6) | 0);
    for (let s = 0; s < steps; s++) { a += (R() - 0.5) * 1.5; x += Math.cos(a) * (0.5 + R() * 1); y += Math.sin(a) * (0.5 + R() * 1); const u = (x - cx) / rx, q = (y - cy) / ry; if (u * u + q * q > 0.8) break; pts.push([x, y]); }
    if (pts.length > 1) { L.beginPath(); pts.forEach((p, j) => j ? L.lineTo(p[0], p[1]) : L.moveTo(p[0], p[1])); L.strokeStyle = 'rgba(12,1,2,.85)'; L.lineWidth = 0.1; L.stroke(); L.save(); L.translate(0.09, 0.09); L.beginPath(); pts.forEach((p, j) => j ? L.lineTo(p[0], p[1]) : L.moveTo(p[0], p[1])); L.strokeStyle = 'rgba(190,70,58,.25)'; L.lineWidth = 0.07; L.stroke(); L.restore(); }
  }
  for (let i = 0; i < 3; i++) { const a = R() * 6.2832, d = Math.sqrt(R()) * 0.55; L.fillStyle = 'rgba(230,120,106,.2)'; L.beginPath(); L.ellipse(cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 0.5 + R() * 1, 0.2 + R() * 0.3, R() * 3, 0, 6.2832); L.fill(); }
}
// Schizzi: gocce allungate nella direzione del colpo, piu grosse vicino all'origine, con le piccole gocce satelliti
function hwdDrops(L, R, cx, cy, dir, spread, n, rmax, o) {
  o = o || {}; const age = o.age === undefined ? 0.6 : o.age, cone = o.cone === undefined ? 1.3 : o.cone;
  for (let i = 0; i < n; i++) {
    const a = dir + (R() - 0.5) * cone, d = Math.pow(R(), 0.65) * spread, r = Math.max(0.1, rmax * Math.pow(R(), 2.2) * (1 - 0.5 * d / spread)), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, el = 1 + 1.6 * d / spread;
    if (r > 0.3) { L.strokeStyle = hwdRGBA(0.6, age, 0.8); L.lineWidth = r * 0.5; L.lineCap = 'round'; L.beginPath(); L.moveTo(x, y); L.lineTo(x - Math.cos(a) * r * (1.5 + el * 1.6), y - Math.sin(a) * r * (1.5 + el * 1.6)); L.stroke(); }
    L.fillStyle = hwdRGBA(0.55 + 0.4 * R(), age, 0.9); L.beginPath(); L.ellipse(x, y, r * el, r, a, 0, 6.2832); L.fill();
    if (r > 0.38) { L.fillStyle = 'rgba(226,110,98,.26)'; L.beginPath(); L.arc(x - r * 0.25, y - r * 0.3, r * 0.26, 0, 6.2832); L.fill(); }
  }
}
// Strisciata di dita o di palmo: densa all'inizio, a strisce sempre piu rade, con un grumo dove e cominciata
function hwdSmear(L, R, x0, y0, x1, y1, w, n, o) {
  o = o || {}; const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, bend = o.bend === undefined ? (R() - 0.5) * len * 0.12 : o.bend;
  for (let k = 0; k < n; k++) {
    const off = n > 1 ? (k / (n - 1) - 0.5) * w : 0, wk = Math.max(0.5, w / n * (1.1 + R() * 0.5)), end = 0.55 + R() * 0.45, P = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14 * end, b = off + Math.sin(Math.PI * t) * bend + (R() - 0.5) * 0.25; P.push([x0 + dx * t + nx * b, y0 + dy * t + ny * b]); }
    hwdStroke(L, R, P, wk, { age: o.age, a: 0.9 + R() * 0.1, end: 0.3, wet: false });
  }
  if (!o.noClot) hwdPool(L, R, x0, y0, w * 0.5, w * 0.36, { age: o.age, rot: Math.atan2(dy, dx) });
}

// ---------------- la mano: dimensioni vere (palmo 8 x 9 cm, dita da 6 a 8 cm larghe 2) ----------------
function hwdCapsule(g, x1, y1, x2, y2, r1, r2) {
  const a = Math.atan2(y2 - y1, x2 - x1); g.beginPath(); g.arc(x1, y1, r1, a + Math.PI / 2, a + Math.PI * 1.5); g.arc(x2, y2, r2, a - Math.PI / 2, a + Math.PI / 2); g.closePath();
}
// Impronta di una mano premuta sul muro (dita verso l'alto, ruotata di rot). Non e piena: il palmo ha l'arco vuoto, le dita le pieghe, qualche vuoto.
function hwdHand(L, R, x, y, rot, sc, left, o) {
  o = o || {}; const pc = o.pc || 5, age = o.age === undefined ? 0.5 : o.age, al = o.a === undefined ? 1 : o.a, wt = o.wet === undefined ? 0.5 : o.wet;
  const tw = Math.ceil(19 * pc), th = Math.ceil(23 * pc), T = hwCv(tw, th), g = T[1];
  g.translate(9.5 * pc, 15.5 * pc); g.scale(left ? -pc : pc, pc); g.lineJoin = 'round';
  const j = () => (R() - 0.5) * 0.2, F = [[-3.05, -0.13 + j(), 6.9 + R() * 0.8, 1.9], [-1.0, -0.03 + j(), 7.8 + R() * 0.8, 2.0], [1.05, 0.05 + j(), 7.1 + R() * 0.8, 1.9], [3.0, 0.17 + j(), 5.5 + R() * 0.7, 1.6]];
  const shapes = [];
  const palm = () => { g.beginPath(); g.moveTo(-3.7, 5.0); g.bezierCurveTo(-5.0, 2.4, -4.7, -1.5, -4.2, -4.0); g.lineTo(4.1, -4.2); g.bezierCurveTo(4.7, -1.0, 4.6, 2.4, 3.5, 5.0); g.bezierCurveTo(1.8, 6.5, -1.8, 6.5, -3.7, 5.0); g.closePath(); };
  shapes.push(palm);
  for (const f of F) shapes.push(() => hwdCapsule(g, f[0], -3.6, f[0] + Math.sin(f[1]) * f[2], -3.6 - Math.cos(f[1]) * f[2], f[3] / 2, f[3] * 0.46));
  const tj = j();
  shapes.push(() => hwdCapsule(g, -3.0, 2.7, -6.1, -0.1, 1.45, 1.3)); shapes.push(() => hwdCapsule(g, -6.1, -0.1, -7.5 + tj, -3.0, 1.3, 1.12));
  g.fillStyle = hwdRGBA(0.35 + wt * 0.15, age, 0.9);
  for (const s of shapes) { s(); g.fill(); }
  g.lineWidth = 0.2; g.strokeStyle = hwdRGBA(0.95, age, 0.5);
  for (const s of shapes) { s(); g.stroke(); }
  g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round';
  for (const f of F) for (const s of [0.34, 0.66]) if (R() < 0.85) {   // pieghe delle falangi
    const px = f[0] + Math.sin(f[1]) * f[2] * s, py = -3.6 - Math.cos(f[1]) * f[2] * s; g.lineWidth = 0.12 + R() * 0.1; g.strokeStyle = 'rgba(0,0,0,' + (0.7 + R() * 0.3).toFixed(2) + ')';
    g.beginPath(); g.moveTo(px - 1.1 * Math.cos(f[1]), py - 1.1 * Math.sin(f[1])); g.lineTo(px + 1.1 * Math.cos(f[1]), py + 1.1 * Math.sin(f[1])); g.stroke();
  }
  const ag = g.createRadialGradient(-0.2, 2.0, 0, -0.2, 2.0, 2.8); ag.addColorStop(0, 'rgba(0,0,0,.7)'); ag.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ag; g.beginPath(); g.ellipse(-0.2, 2.0, 2.8, 1.9, 0.3, 0, 6.2832); g.fill();   // arco del palmo
  g.lineWidth = 0.14; g.strokeStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(-1.8, 0.2, 3.4, 0.1, 1.5); g.stroke();   // linea della vita
  for (let i = 0; i < 30; i++) {   // vuoti: il sangue non ha toccato tutto
    const px = (R() - 0.5) * 9.5, py = -3.6 + R() * 9, r = 0.1 + R() * 0.34; if (py < -3.6 - 5.6 && R() < 0.8) continue;
    g.fillStyle = 'rgba(0,0,0,' + (0.45 + R() * 0.5).toFixed(2) + ')'; g.beginPath(); g.ellipse(px, py, r * (1 + R()), r, R() * 3, 0, 6.2832); g.fill();
  }
  for (let i = 0; i < 40; i++) { const f = F[(R() * 4) | 0], s = 0.15 + R() * 0.55, px = f[0] + Math.sin(f[1]) * f[2] * s + (R() - 0.5) * 1.2, py = -3.6 - Math.cos(f[1]) * f[2] * s; g.fillStyle = 'rgba(0,0,0,' + (0.4 + R() * 0.5).toFixed(2) + ')'; g.beginPath(); g.ellipse(px, py, 0.08 + R() * 0.22, 0.08 + R() * 0.2, R() * 3, 0, 6.2832); g.fill(); }
  if (o.slip) { L.save(); L.translate(x + o.slip[0], y + o.slip[1]); L.rotate(rot + 0.04); L.scale(sc, sc); L.globalAlpha = al * 0.4; L.drawImage(T[0], -9.5, -15.5, 19, 23); L.restore(); }
  L.save(); L.translate(x, y); L.rotate(rot); L.scale(sc, sc); L.globalAlpha = al; L.drawImage(T[0], -9.5, -15.5, 19, 23); L.restore();
}
function hwdPad(L, R, x, y, ang, o) {   // polpastrello premuto: ovale pieno di piccoli vuoti
  o = o || {}; const age = o.age === undefined ? 0.5 : o.age;
  L.save(); L.translate(x, y); L.rotate(ang); L.fillStyle = hwdRGBA(0.42, age, 0.93); L.beginPath(); L.ellipse(0, 0, 1.0, 1.35, 0, 0, 6.2832); L.fill();
  L.lineWidth = 0.14; L.strokeStyle = hwdRGBA(0.95, age, 0.4); L.stroke(); L.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 6; i++) { L.fillStyle = 'rgba(0,0,0,.6)'; L.beginPath(); L.arc((R() - 0.5) * 1.5, (R() - 0.5) * 2.1, 0.08 + R() * 0.16, 0, 6.2832); L.fill(); }
  L.restore();
}
function hwdFingerTips(x, y, rot, sc, left) {   // dove cadono i polpastrelli di una mano disegnata con hwdHand, in centimetri della tela
  const X = [-3.05, -1.0, 1.05, 3.0], Ln = [7.3, 8.2, 7.5, 5.8], P = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < 4; i++) { const lx = (left ? -X[i] : X[i]) * sc, ly = (-3.6 - Ln[i]) * sc; P.push([x + lx * c - ly * s, y + lx * s + ly * c]); }
  return P;
}

// ---------------- artigli: solchi di vecchi colpi di demone, in stile Wolverine ----------------
// Un solco lungo e pulito: ingresso profondo e largo, poi si assottiglia fino a una punta; bordi di pietra scheggiata, lato illuminato piu chiaro,
// polvere e schegge sotto. Vecchio: il fondo e sporco, i bordi sono grigi e non bianchi.
function hwdGash(L, R, x0, y0, ang, len, wmax, curve, o) {
  o = o || {}; const N = Math.max(14, Math.round(len / 0.45)), ca = Math.cos(ang), sa = Math.sin(ang), nx = -sa, ny = ca, ph = R() * 6.28, C = [], Wd = [], K = [];
  for (let i = 0; i < 9; i++) K.push(0.75 + R() * 0.5);
  const skips = []; if (o.skip) for (let k = 0; k < o.skip; k++) { const a = 0.25 + R() * 0.55; skips.push([a, a + 0.03 + R() * 0.05]); }
  for (let i = 0; i <= N; i++) {
    const t = i / N, off = Math.sin(Math.PI * t) * curve + Math.sin(t * 6 + ph) * 0.35;
    C.push([x0 + ca * len * t + nx * off, y0 + sa * len * t + ny * off]);
    const kk = t * 8, ki = Math.min(7, Math.floor(kk)), kn = K[ki] + (K[ki + 1] - K[ki]) * (kk - ki);
    let w = wmax * (0.38 + 0.62 * hwSs(0, 0.1, t)) * Math.pow(1 - t, 0.7) * kn;
    for (const s of skips) if (t > s[0] && t < s[1]) w *= 0.12;
    Wd.push(Math.max(0.04, w));
  }
  const side = ((nx * 0.5 + ny * 0.85) >= 0) ? 1 : -1, Lf = [], Rg = [];
  for (let i = 0; i <= N; i++) { const j1 = 1 + (R() - 0.5) * 0.38, j2 = 1 + (R() - 0.5) * 0.38; Lf.push([C[i][0] + nx * Wd[i] / 2 * j1, C[i][1] + ny * Wd[i] / 2 * j1]); Rg.push([C[i][0] - nx * Wd[i] / 2 * j2, C[i][1] - ny * Wd[i] / 2 * j2]); }
  const poly = (k, A, B) => { L.beginPath(); for (let i = 0; i <= N; i++) { const x = C[i][0] + (A[i][0] - C[i][0]) * k, y = C[i][1] + (A[i][1] - C[i][1]) * k; if (i) L.lineTo(x, y); else L.moveTo(x, y); } for (let i = N; i >= 0; i--) L.lineTo(C[i][0] + (B[i][0] - C[i][0]) * k, C[i][1] + (B[i][1] - C[i][1]) * k); L.closePath(); L.fill(); };
  L.lineJoin = 'round'; L.lineCap = 'round';
  L.fillStyle = 'rgba(34,27,20,.2)'; poly(3.6, Lf, Rg);   // sporco e polvere attorno al solco
  L.fillStyle = 'rgba(70,62,52,.6)'; poly(1.7, Lf, Rg);   // bordo di pietra rotta
  L.fillStyle = 'rgba(14,11,9,.97)'; poly(1, Lf, Rg);
  L.fillStyle = 'rgba(2,1,1,.96)'; poly(0.5, Lf, Rg);   // il fondo, nerissimo
  const Lit = side > 0 ? Rg : Lf, Dk = side > 0 ? Lf : Rg;   // il lato rivolto alla luce (in alto a sinistra) e quello in basso a destra
  L.fillStyle = 'rgba(150,138,118,.5)'; L.beginPath();
  for (let i = 0; i <= N; i++) { const x = C[i][0] + (Lit[i][0] - C[i][0]) * 1.0, y = C[i][1] + (Lit[i][1] - C[i][1]) * 1.0; if (i) L.lineTo(x, y); else L.moveTo(x, y); }
  for (let i = N; i >= 0; i--) L.lineTo(C[i][0] + (Lit[i][0] - C[i][0]) * 0.42, C[i][1] + (Lit[i][1] - C[i][1]) * 0.42);
  L.closePath(); L.fill();
  L.lineWidth = 0.1; L.strokeStyle = 'rgba(206,194,170,.62)'; hwdEdge(L, Dk.map((p, i) => [C[i][0] + (p[0] - C[i][0]) * 1.04, C[i][1] + (p[1] - C[i][1]) * 1.04]));   // filo di luce sul labbro
  L.strokeStyle = 'rgba(6,5,4,.7)'; L.lineWidth = 0.08; hwdEdge(L, Lit.map((p, i) => [C[i][0] + (Lit[i][0] - C[i][0]) * 1.02, C[i][1] + (Lit[i][1] - C[i][1]) * 1.02]));
  const nch = Math.round(len / 4);   // schegge staccate dai bordi
  for (let k = 0; k < nch; k++) {
    const i = (R() * N) | 0, sd = R() < 0.5 ? Lf : Rg, p = sd[i], r = 0.4 + R() * 1.3 * Math.min(1, Wd[i] / 1.2 + 0.4), a0 = R() * 6.28, m = 3 + ((R() * 3) | 0);
    L.beginPath(); for (let q = 0; q < m; q++) { const a = a0 + q / m * 6.2832, rr = r * (0.6 + R() * 0.6); const x = p[0] + (sd === Lf ? nx : -nx) * r * 0.4 + Math.cos(a) * rr, y = p[1] + (sd === Lf ? ny : -ny) * r * 0.4 + Math.sin(a) * rr; if (q) L.lineTo(x, y); else L.moveTo(x, y); } L.closePath();
    L.fillStyle = R() < 0.55 ? 'rgba(138,127,108,.5)' : 'rgba(10,8,6,.7)'; L.fill();
  }
  L.lineCap = 'round'; L.lineWidth = 0.07;   // crepe sottili che partono dall'ingresso e da qualche punto lungo il solco
  for (let k = 0; k < 5; k++) { const i = k < 3 ? (R() * 6) | 0 : (R() * N) | 0, p = C[i], a = (k < 3 ? ang + (R() - 0.5) * 2.4 : ang + (R() < 0.5 ? 1.5708 : -1.5708) + (R() - 0.5) * 0.8), d = 1.2 + R() * 3.2; L.strokeStyle = 'rgba(8,6,5,.6)'; L.beginPath(); L.moveTo(p[0], p[1]); L.lineTo(p[0] + Math.cos(a) * d * 0.5 + (R() - 0.5) * 0.5, p[1] + Math.sin(a) * d * 0.5 + (R() - 0.5) * 0.5); L.lineTo(p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d); L.stroke(); }
  for (let k = 0; k < Math.round(len * 0.7); k++) {   // polvere e briciole di pietra, piu sotto che sopra
    const i = (R() * N) | 0, p = C[i]; L.fillStyle = R() < 0.7 ? 'rgba(158,146,126,' + (0.18 + R() * 0.3).toFixed(2) + ')' : 'rgba(10,8,6,.4)';
    L.beginPath(); L.arc(p[0] + (R() - 0.5) * (4 + wmax * 3), p[1] + R() * (3 + wmax * 2.4), 0.06 + R() * 0.16, 0, 6.2832); L.fill();
  }
  if (o.blood) {   // sangue del giocatore rappreso nel solco: bruno, secco, a macchie
    const t0 = R() * 0.35, t1 = 0.5 + R() * 0.5, i0 = Math.floor(t0 * N), i1 = Math.floor(t1 * N);
    L.fillStyle = hwdRGBA(0.85, 0.9, 0.82); L.beginPath();
    for (let i = i0; i <= i1; i++) { const x = C[i][0] + (Lf[i][0] - C[i][0]) * 0.55, y = C[i][1] + (Lf[i][1] - C[i][1]) * 0.55; if (i > i0) L.lineTo(x, y); else L.moveTo(x, y); }
    for (let i = i1; i >= i0; i--) L.lineTo(C[i][0] + (Rg[i][0] - C[i][0]) * 0.55, C[i][1] + (Rg[i][1] - C[i][1]) * 0.55);
    L.closePath(); L.fill();
    const low = C[N][1] > C[0][1] ? C[i1] : C[i0]; hwdDrip(L, R, low[0], low[1], 6 + R() * 24, Math.max(0.5, wmax * 0.3), { age: 0.9 });
  }
  return C;
}
function hwdRake(L, R, cx, cy, ang, len, n, sp, wmax, curve, o) {   // un colpo a mano aperta: 3 (o 4) solchi paralleli, quello al centro piu lungo
  o = o || {}; const ca = Math.cos(ang), sa = Math.sin(ang), nx = -sa, ny = ca;
  for (let k = 0; k < n; k++) {
    const mid = k - (n - 1) / 2, off = mid * sp * (1 + (R() - 0.5) * 0.12), st = (R() * 0.07 + (Math.abs(mid) > 0.6 ? 0.03 : 0)) * len, ln = len * (1 - 0.07 * Math.abs(mid)) * (0.93 + R() * 0.12) - st;
    hwdGash(L, R, cx + nx * off - ca * len / 2 + ca * st, cy + ny * off - sa * len / 2 + sa * st, ang + (R() - 0.5) * 0.016, ln, wmax * (0.82 + R() * 0.36) * (1 - 0.08 * Math.abs(mid)), curve, { skip: o.skip ? (R() < 0.35 ? 1 : 0) : 0, blood: o.blood && R() < 0.5 });
  }
}

// ---------------- scritte incomprensibili: lettere che nessuna lingua conosce ----------------
function hwdGlyph(R, style) {   // una lettera su un riquadro 0..1 (y verso il basso); style: 0 runica, 1 corsiva, 2 archi e cerchi
  const st = [];
  if (style === 0) {
    const gx = [0.1, 0.5, 0.9], gy = [0, 0.34, 0.66, 1], steps = 2 + ((R() * 3) | 0);
    let cx = (R() * 3) | 0, cy = (R() * 4) | 0; const pts = [[gx[cx], gy[cy]]];
    for (let i = 0; i < steps; i++) { let nx = cx, ny = cy, g = 0; while (nx === cx && ny === cy && g++ < 8) { nx = (R() * 3) | 0; ny = (R() * 4) | 0; } cx = nx; cy = ny; pts.push([gx[cx], gy[cy]]); }
    pts.sharp = true; st.push(pts);
    if (R() < 0.55) { const s = [[0.5, -0.06], [0.5, 1.06]]; s.sharp = true; st.push(s); }
    if (R() < 0.3) { const s = [[0.04, 0.3 + R() * 0.4], [0.96, 0.3 + R() * 0.4]]; s.sharp = true; st.push(s); }
    if (R() < 0.22) st.push([[0.1 + R() * 0.8, -0.3]]);
  } else if (style === 1) {
    const f1 = 1 + R() * 1.4, f2 = 1.4 + R() * 1.8, p1 = R() * 6.28, p2 = R() * 6.28, T = 2.4 + R() * 2.4, pts = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14 * T; pts.push([0.5 + 0.48 * Math.sin(f1 * t + p1), 0.5 + 0.5 * Math.sin(f2 * t + p2)]); }
    st.push(pts);
    if (R() < 0.4) st.push([[0.2 + R() * 0.6, -0.3]]);
  } else {
    const r = 0.22 + R() * 0.14, cx = 0.5, cy = 0.3 + R() * 0.3, arc = [], a0 = R() * 6.28, sw = 3.4 + R() * 2.8;
    for (let i = 0; i <= 12; i++) { const a = a0 + i / 12 * sw; arc.push([cx + Math.cos(a) * r * 1.2, cy + Math.sin(a) * r]); }
    st.push(arc);
    if (R() < 0.7) st.push([[cx + (R() - 0.5) * 0.3, cy + r], [cx + (R() - 0.5) * 0.3, 1.05]]);
    if (R() < 0.5) st.push([[0.5, -0.22]]);
    if (R() < 0.4) { const s = [[0.1, 0.9], [0.9, 0.9 + (R() - 0.5) * 0.2]]; s.sharp = true; st.push(s); }
  }
  return st;
}
function hwdGlyphDraw(L, R, st, ox, oy, gw, gh, rot, w, o) {   // una lettera centrata in (ox,oy), ruotata, con la colatura dal punto piu basso di ogni tratto
  o = o || {}; const c = Math.cos(rot), s = Math.sin(rot);
  for (const stroke of st) {
    const pts = stroke.map(p => { const lx = (p[0] - 0.5) * gw + (R() - 0.5) * gw * 0.04, ly = (p[1] - 0.5) * gh; return [ox + lx * c - ly * s, oy + lx * s + ly * c]; });
    hwdStroke(L, R, pts, w * (0.85 + R() * 0.3), { sharp: stroke.sharp, age: o.age, end: 0.5, wet: o.wet });
    if (o.drip && R() < o.drip) { let e = pts[0]; for (const p of pts) if (p[1] > e[1]) e = p; hwdDrip(L, R, e[0], e[1], 3 + R() * gh * 1.7, Math.max(0.4, w * 0.36), { age: o.age }); }
  }
}
function hwdRow(L, R, x, y, gh, n, style, w, o) {   // una riga di lettere: la mano scende un poco, qualche spazio tra le parole
  let cx = x, cy = y;
  for (let i = 0; i < n; i++) {
    const gw = gh * (0.5 + R() * 0.3);
    hwdGlyphDraw(L, R, hwdGlyph(R, style < 0 ? (R() * 3) | 0 : style), cx + gw / 2, cy + gh / 2 + (R() - 0.5) * gh * 0.1, gw, gh * (0.9 + R() * 0.2), (R() - 0.5) * 0.14, w, o);
    cx += gw + gh * (0.22 + R() * 0.3) + (R() < 0.15 ? gh * 0.5 : 0); cy += gh * 0.04 * (R() - 0.3);
  }
  return cx;
}

// ---------------- simboli: tracciati col dito, tremanti, ripassati ----------------
function hwdLine(L, R, a, b, w, o) {   // linea a mano libera: trema, e a volte viene ripassata
  const P = hwdStroke(L, R, hwdWob(R, a, b, 0.8, 5), w, o);
  if (R() < 0.3) hwdStroke(L, R, hwdWob(R, [a[0] + (R() - 0.5) * 1.6, a[1] + (R() - 0.5) * 1.6], [b[0] + (R() - 0.5) * 1.6, b[1] + (R() - 0.5) * 1.6], 0.8, 5), w * 0.8, Object.assign({}, o, { a: 0.8 }));
  return P;
}
function hwdRing(L, R, cx, cy, r, w, o) {   // cerchio a mano: non si chiude mai bene e si allarga un po'
  const a0 = R() * 6.28, P = []; const n = Math.max(12, Math.round(r * 1.4));
  for (let i = 0; i <= n; i++) { const a = a0 + i / n * (6.2832 + 0.2 + R() * 0.2), k = 1 + 0.03 * i / n + 0.008 * Math.sin(a * 3 + a0); P.push([cx + Math.cos(a) * r * k + (R() - 0.5) * 1.1, cy + Math.sin(a) * r * k + (R() - 0.5) * 1.1]); }
  return hwdStroke(L, R, P, w, o);
}
function hwdPenta(L, R, cx, cy, r, w, o) {   // pentagramma rovesciato: una punta verso il basso, cinque tratti
  const V = []; for (let k = 0; k < 5; k++) { const a = 1.5708 + k * 1.2566; V.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  for (let k = 0; k < 5; k++) {
    const A = V[(k * 2) % 5], B = V[((k + 1) * 2) % 5], dx = B[0] - A[0], dy = B[1] - A[1], o1 = 0.02 + R() * 0.05, o2 = 0.02 + R() * 0.05;
    hwdStroke(L, R, hwdWob(R, [A[0] - dx * o1, A[1] - dy * o1], [B[0] + dx * o2, B[1] + dy * o2], 0.85, 5), w, o);
  }
  return V;
}
function hwdGlyphRing(L, R, cx, cy, r, n, gh, w, o) {   // corona di lettere lungo un cerchio, con la testa verso l'esterno
  for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + (R() - 0.5) * 0.05; hwdGlyphDraw(L, R, hwdGlyph(R, (R() * 3) | 0), cx + Math.cos(a) * r, cy + Math.sin(a) * r, gh * 0.58, gh, a + 1.5708, w, o); }
}
function hwdLeviathan(L, R, cx, cy, r, w, o) {
  hwdLine(L, R, [cx, cy - r], [cx + 0.6, cy + r * 0.95], w, o); hwdLine(L, R, [cx - r * 0.42, cy - r * 0.68], [cx + r * 0.44, cy - r * 0.67], w, o); hwdLine(L, R, [cx - r * 0.28, cy - r * 0.34], [cx + r * 0.3, cy - r * 0.35], w, o);
  const P = []; for (let i = 0; i <= 30; i++) { const t = i / 30 * 6.2832, d = 1 + Math.sin(t) * Math.sin(t); P.push([cx + r * 0.55 * Math.cos(t) / d, cy + r * 0.34 + r * 0.55 * Math.sin(t) * Math.cos(t) / d]); }
  hwdStroke(L, R, P, w, o);
}
function hwdHorned(L, R, cx, cy, r, w, o) {   // triangolo rovesciato con le corna, un occhio e l'asta con la traversa
  hwdLine(L, R, [cx - r * 0.72, cy - r * 0.2], [cx + r * 0.72, cy - r * 0.2], w, o); hwdLine(L, R, [cx + r * 0.72, cy - r * 0.2], [cx, cy + r * 0.72], w, o); hwdLine(L, R, [cx, cy + r * 0.72], [cx - r * 0.72, cy - r * 0.2], w, o);
  for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 12; i++) { const t = i / 12; P.push([cx + s * (r * 0.72 + r * 0.3 * Math.sin(t * 2.6)), cy - r * 0.2 - r * 0.95 * t]); } hwdStroke(L, R, P, w, o); }
  hwdRing(L, R, cx, cy + r * 0.1, r * 0.2, w * 0.85, o); hwdLine(L, R, [cx, cy + r * 0.72], [cx, cy + r * 1.1], w, o); hwdLine(L, R, [cx - r * 0.2, cy + r * 0.92], [cx + r * 0.2, cy + r * 0.92], w, o);
}
function hwdSeal(L, R, cx, cy, r, w, o) {   // sigillo inventato: nodi uniti da linee dritte, ognuno chiuso da un piccolo segno
  const n = 5 + ((R() * 3) | 0), nodes = [], a0 = R() * 6.28;
  for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.2832 + (R() - 0.5) * 0.7, rr = r * (0.45 + R() * 0.55); nodes.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, a]); }
  const order = nodes.map((_, i) => i).sort(() => R() - 0.5);
  for (let i = 0; i < n - 1; i++) hwdLine(L, R, nodes[order[i]], nodes[order[i + 1]], w, o);
  for (let k = 0; k < 2; k++) { const A = nodes[(R() * n) | 0], B = nodes[(R() * n) | 0]; if (A !== B) hwdLine(L, R, A, B, w * 0.85, o); }
  for (const nd of nodes) {
    const t = (R() * 4) | 0, px = -Math.sin(nd[2]), py = Math.cos(nd[2]), q = r * 0.13;
    if (t === 0) hwdRing(L, R, nd[0], nd[1], q * 0.7, w * 0.75, o); else if (t === 1) hwdLine(L, R, [nd[0] - px * q, nd[1] - py * q], [nd[0] + px * q, nd[1] + py * q], w * 0.8, o);
    else if (t === 2) hwdStroke(L, R, [[nd[0] + px * q - Math.cos(nd[2]) * q, nd[1] + py * q - Math.sin(nd[2]) * q], [nd[0], nd[1]], [nd[0] - px * q - Math.cos(nd[2]) * q, nd[1] - py * q - Math.sin(nd[2]) * q]], w * 0.8, Object.assign({ sharp: true }, o));
    else hwdDot(L, nd[0], nd[1], w * 0.7, o);
  }
  hwdRing(L, R, cx, cy, r * 0.1, w * 0.7, o);
}
function hwdEye(L, R, cx, cy, r, w, o) {   // occhio a mandorla, pupilla a fessura, raggi sopra e una lacrima di sangue
  const top = [], bot = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12, x = cx + (t - 0.5) * 2 * r, k = Math.sin(t * Math.PI); top.push([x, cy - r * 0.42 * k]); bot.push([x, cy + r * 0.42 * k]); }
  hwdStroke(L, R, top.concat(bot.reverse()), w, o);
  L.fillStyle = hwdRGBA(0.95, (o && o.age) || 0.5, 0.95); L.beginPath(); L.ellipse(cx, cy, r * 0.085, r * 0.33, 0, 0, 6.2832); L.fill();
  for (let i = 0; i < 7; i++) { const a = -2.6 + i * 0.35; hwdLine(L, R, [cx + Math.cos(a) * r * 0.66, cy + Math.sin(a) * r * 0.66], [cx + Math.cos(a) * r * 0.98, cy + Math.sin(a) * r * 0.98], w * 0.8, o); }
  hwdDrip(L, R, cx + r * 0.1, cy + r * 0.4, 26 + R() * 22, Math.max(0.7, w * 0.55), o);
}
function hwdSix(L, R, x, y, h, w, o) {   // un 6 scritto di fretta
  const P = [[0.78, 0.0], [0.4, 0.3], [0.12, 0.8], [0.1, 1.25], [0.4, 1.6], [0.82, 1.45], [0.86, 1.05], [0.55, 0.8], [0.2, 0.95]];
  hwdStroke(L, R, P.map(p => [x + (p[0] - 0.5) * h * 0.62 + (R() - 0.5) * 0.4, y + (p[1] - 0.8) * h / 1.6 + (R() - 0.5) * 0.4]), w, o);
}
function hwdSpiral(L, R, cx, cy, r, turns, w, o) {
  const P = [], n = Math.round(turns * 28); for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * 6.2832; P.push([cx + Math.cos(a) * r * t + (R() - 0.5) * 0.4, cy + Math.sin(a) * r * t + (R() - 0.5) * 0.4]); }
  hwdStroke(L, R, P, w, o);
}
function hwdDrips(L, R, cx, cy, r, n, wmax, o) {   // colature che partono dalla parte bassa di un cerchio
  for (let i = 0; i < n; i++) { const a = 1.5708 + (R() - 0.5) * 2.2; hwdDrip(L, R, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 9 + R() * 46, 0.9 + R() * wmax * 1.5, o); }
}

// ---------------- le varianti ----------------
// w, h: ingombro in cm; pc: punti per cm; a: dove si aggancia sul muro (mid, top, bottom); b: rilievo (+1 solchi, -1 sangue in rilievo)
const HWD_V = {
  claws: [
    { w: 140, h: 175, pc: 4.2, a: 'mid', b: 1, draw: (L, R) => { hwdRake(L, R, 0, 0, 0.98, 150, 3, 13, 5, 9, { blood: true, skip: true }); } },
    { w: 100, h: 110, pc: 4.6, a: 'mid', b: 1, draw: (L, R) => { hwdRake(L, R, 0, 0, 1.16, 90, 3, 10, 3.9, -5, {}); } },
    { w: 215, h: 70, pc: 4, a: 'mid', b: 1, draw: (L, R) => { hwdRake(L, R, 0, 0, 0.22, 200, 3, 14, 5.2, 14, { skip: true }); } },
    { w: 160, h: 160, pc: 4.2, a: 'mid', b: 1, draw: (L, R) => { hwdRake(L, R, 0, 0, 0.8, 135, 3, 12, 4.4, 6, { blood: true }); hwdRake(L, R, 6, 4, 2.25, 120, 3, 11, 4.6, -6, { skip: true }); } },
    { w: 130, h: 160, pc: 4.2, a: 'mid', b: 1, draw: (L, R) => { hwdRake(L, R, 0, 0, 1.28, 130, 4, 16, 5.8, 8, { blood: true }); } },
    { w: 100, h: 90, pc: 4.6, a: 'mid', b: 1, draw: (L, R) => { hwdGash(L, R, -42, -30, 0.7, 98, 6.6, 6, { blood: true }); } },
    { w: 70, h: 100, pc: 5, a: 'mid', b: 1, draw: (L, R) => { hwdRake(L, R, 0, -8, 1.68, 70, 3, 11, 4, 3, { blood: true }); hwdPool(L, R, -3, 34, 7, 4, { age: 0.9 }); hwdDrops(L, R, 0, 28, 1.6, 22, 12, 0.9, { age: 0.9 }); } },
    { w: 150, h: 150, pc: 4.2, a: 'mid', b: 1, draw: (L, R) => { hwdRake(L, R, 0, 0, 0.5, 112, 3, 12, 4, 6, {}); hwdRake(L, R, 10, -6, 1.02, 105, 3, 12, 4.8, -5, { blood: true }); } },
    { w: 120, h: 140, pc: 4.4, a: 'mid', b: 1, draw: (L, R) => { hwdRake(L, R, 0, 0, 1.02, 98, 3, 13, 7, 4, { blood: true }); } },
    { w: 195, h: 135, pc: 4, a: 'mid', b: 1, draw: (L, R) => { hwdRake(L, R, 0, 0, 0.55, 175, 3, 13, 4.6, -12, { skip: true }); } },
  ],
  print: [
    { w: 38, h: 46, pc: 7, a: 'mid', b: -1, draw: (L, R) => { const x = 0, y = 2, r = (R() - 0.5) * 0.4; hwdHand(L, R, x, y, r, 1, false, { age: 0.5, pc: 7 }); const T = hwdFingerTips(x, y, r, 1, false); hwdDrip(L, R, T[1][0], T[1][1], 5 + R() * 9, 0.35, { age: 0.5 }); } },
    { w: 46, h: 40, pc: 7, a: 'mid', b: -1, draw: (L, R) => { hwdSmear(L, R, 2, -2, 14, 4, 6, 4, { noClot: true, age: 0.55, bend: 1 }); hwdHand(L, R, 0, 0, 1.25, 1.02, true, { age: 0.55, pc: 7, slip: [1.2, 0.5] }); } },
    { w: 60, h: 130, pc: 6, a: 'mid', b: -1, draw: (L, R) => { const x = 0, y = -42, rot = 0.08; hwdSmear(L, R, x, y + 3, x + 2 + R() * 3, y + 40 + R() * 36, 8.5, 5, { noClot: true, age: 0.5, bend: 2 }); hwdHand(L, R, x, y, rot, 1, false, { age: 0.5, pc: 6, slip: [0.5, 1.2] }); hwdDrip(L, R, x - 6, y + 44, 6 + R() * 10, 0.5, { age: 0.5 }); } },
    { w: 78, h: 44, pc: 6, a: 'mid', b: -1, draw: (L, R) => { hwdHand(L, R, -19, 1, -0.15, 1, true, { age: 0.5, pc: 6 }); hwdHand(L, R, 17, -1, 0.2, 0.98, false, { age: 0.5, pc: 6, a: 0.85 }); } },
    { w: 56, h: 92, pc: 6, a: 'mid', b: -1, draw: (L, R) => { for (let k = 0; k < 4; k++) { const x = -9 + k * 5.6 + (R() - 0.5) * 1.5, y = -30 + R() * 6, len = 24 + R() * 22; const P = []; for (let i = 0; i <= 8; i++) { const t = i / 8; P.push([x + Math.sin(t * 3 + k) * 1.8 + t * (k - 1.5) * 1.6, y + len * t]); } hwdPad(L, R, x, y, 0.1 * (k - 1.5), { age: 0.6 }); hwdStroke(L, R, P, 1.7, { age: 0.6, end: 0.25 }); } } },
    { w: 38, h: 46, pc: 7, a: 'mid', b: -1, draw: (L, R) => { hwdHand(L, R, 1, 1, 0.1, 1, false, { age: 0.55, pc: 7, a: 0.6, wet: 0.1 }); hwdHand(L, R, -0.8, 2.2, 0.06, 1, false, { age: 0.55, pc: 7, a: 0.35, wet: 0.1 }); } },
    { w: 50, h: 100, pc: 6, a: 'mid', b: -1, draw: (L, R) => { for (let k = 0; k < 3; k++) hwdHand(L, R, (R() - 0.5) * 5, -32 + k * 30, (R() - 0.5) * 0.5, 1, k === 1, { age: 0.5, pc: 6, a: 0.95 - k * 0.22 }); } },
    { w: 78, h: 124, pc: 6, a: 'mid', b: -1, draw: (L, R) => { for (const sx of [-17, 17]) { hwdSmear(L, R, sx, -38, sx + (R() - 0.5) * 4, -4 + R() * 40, 7.5, 4, { noClot: true, age: 0.55, bend: 2 }); hwdHand(L, R, sx, -42, sx < 0 ? 0.1 : -0.1, 1, sx > 0, { age: 0.55, pc: 6 }); } } },
  ],
  scrawl: [
    { w: 108, h: 62, pc: 5, a: 'mid', b: -1, draw: (L, R) => { for (let r = 0; r < 3; r++) hwdRow(L, R, -48 + (R() - 0.5) * 4, -27 + r * 19, 12, 7, 0, 1.5, { age: 0.5, drip: 0.18 }); } },
    { w: 150, h: 58, pc: 4.4, a: 'mid', b: -1, draw: (L, R) => { hwdRow(L, R, -66, -24, 40, 3, -1, 4.2, { age: 0.4, drip: 0.7, wet: true }); } },
    { w: 86, h: 62, pc: 6, a: 'mid', b: -1, draw: (L, R) => { for (let r = 0; r < 7; r++) hwdRow(L, R, -38 + R() * 3, -28 + r * 8, 6, 12, -1, 0.95, { age: 0.6, drip: 0.03 }); } },
    { w: 96, h: 66, pc: 5, a: 'mid', b: -1, draw: (L, R) => { for (let r = 0; r < 3; r++) for (let g = 0; g < 4; g++) { const x = -42 + g * 22 + (R() - 0.5) * 3, y = -24 + r * 22; for (let k = 0; k < 4; k++) hwdStroke(L, R, hwdWob(R, [x + k * 3.6, y + (R() - 0.5) * 1.2], [x + k * 3.6 + (R() - 0.5) * 1.2, y + 15 + (R() - 0.5) * 2], 0.25, 5), 1.15, { age: 0.65, sharp: true, end: 0.6 }); hwdStroke(L, R, hwdWob(R, [x - 2, y + 12], [x + 15, y + 2], 0.3, 5), 1.15, { age: 0.65, sharp: true, end: 0.6 }); } hwdRing(L, R, 22, 20, 15, 1.2, { age: 0.65 }); } },
    { w: 70, h: 70, pc: 6, a: 'mid', b: -1, draw: (L, R) => { const P = []; for (let i = 0; i < 70; i++) { const a = R() * 6.28, rr = Math.sqrt(R()) * 22; P.push([Math.cos(a) * rr, Math.sin(a) * rr - 6]); } hwdStroke(L, R, P, 1.1, { age: 0.5, end: 0.7, wet: true }); hwdRow(L, R, -26, 20, 9, 5, 0, 1.3, { age: 0.5, drip: 0.2 }); } },
    { w: 110, h: 66, pc: 5, a: 'mid', b: -1, draw: (L, R) => { hwdRow(L, R, -46, -26, 14, 6, 1, 1.7, { age: 0.5, drip: 0.1 }); hwdRow(L, R, -46, -4, 14, 6, 1, 1.7, { age: 0.5, drip: 0.1 }); for (let i = 0; i < 2; i++) { const P = []; for (let k = 0; k <= 9; k++) P.push([-48 + k * 10.4, -20 + i * 22 + (k % 2 ? 7 : -7) * (0.7 + R() * 0.6)]); hwdStroke(L, R, P, 3, { sharp: true, age: 0.4, end: 0.8 }); } } },
    { w: 190, h: 80, pc: 4, a: 'mid', b: -1, draw: (L, R) => { hwdRow(L, R, -82, -36, 52, 4, -1, 5, { age: 0.35, drip: 0.8, wet: true }); } },
    { w: 130, h: 84, pc: 4.6, a: 'mid', b: -1, draw: (L, R) => { const n = 11, a0 = 3.65; hwdPool(L, R, 0, 22, 9, 6, { age: 0.6 }); for (let i = 0; i < n; i++) { const a = a0 + i / (n - 1) * 2.4; hwdGlyphDraw(L, R, hwdGlyph(R, (R() * 3) | 0), Math.cos(a) * 54, 54 + Math.sin(a) * 54 - 10, 9, 15, a + 1.5708, 1.4, { age: 0.5, drip: 0.15 }); } } },
    { w: 86, h: 76, pc: 5.6, a: 'mid', b: -1, draw: (L, R) => { const st = [], seed = []; for (let i = 0; i < 6; i++) seed.push(hwdGlyph(R, (R() * 3) | 0)); for (let r = 0; r < 4; r++) { let x = -36 + (R() - 0.5) * 2; for (let i = 0; i < 6; i++) { hwdGlyphDraw(L, R, seed[i], x + 5, -30 + r * 18 + 7, 9, 13, (R() - 0.5) * 0.12, 1.4, { age: 0.55, drip: 0.06 }); x += 12 + (R() - 0.5) * 2; } } } },
    { w: 150, h: 100, pc: 4.6, a: 'mid', b: -1, draw: (L, R) => { for (let i = 0; i < 5; i++) hwdRow(L, R, -56 + R() * 70, -40 + i * 18 + R() * 4, 9 + R() * 6, 3 + ((R() * 3) | 0), -1, 1.4, { age: 0.5, drip: 0.15 }); } },
  ],
  sigil: [
    { w: 136, h: 136, pc: 4.4, a: 'mid', b: -1, draw: (L, R) => { const o = { age: 0.45 }; hwdRing(L, R, 0, 0, 62, 2.4, o); hwdRing(L, R, 0, 0, 46, 2, o); hwdGlyphRing(L, R, 0, 0, 54, 18, 8.5, 1.2, o); hwdPenta(L, R, 0, 0, 45, 2.4, o); hwdDrips(L, R, 0, 0, 62, 3, 1.4, o); } },
    { w: 120, h: 132, pc: 4.4, a: 'mid', b: -1, draw: (L, R) => { const o = { age: 0.45 }; hwdRing(L, R, 0, -2, 54, 2.4, o); hwdPenta(L, R, 0, -2, 54, 2.4, o); for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 12; i++) { const t = i / 12; P.push([s * (30 + 22 * Math.sin(t * 2.6)), -48 - 14 * t - 12 * Math.sin(t * 2.2)]); } hwdStroke(L, R, P, 2.2, o); } hwdDrips(L, R, 0, -2, 54, 3, 1.4, o); } },
    { w: 128, h: 150, pc: 4.4, a: 'mid', b: -1, draw: (L, R) => { const o = { age: 0.5 }; hwdRing(L, R, 0, -4, 52, 2.4, o); hwdLeviathan(L, R, 0, -4, 42, 2.4, o); hwdRow(L, R, -34, 52, 10, 8, -1, 1.3, o); hwdDrips(L, R, 0, -4, 52, 3, 1.3, o); } },
    { w: 130, h: 150, pc: 4.4, a: 'mid', b: -1, draw: (L, R) => { const o = { age: 0.5 }; hwdRing(L, R, 0, 0, 62, 2.2, o); hwdHorned(L, R, 0, 10, 44, 2.3, o); hwdDrips(L, R, 0, 0, 62, 3, 1.3, o); } },
    { w: 130, h: 130, pc: 4.4, a: 'mid', b: -1, draw: (L, R) => { const o = { age: 0.5 }; hwdRing(L, R, 0, 0, 54, 2.2, o); hwdSeal(L, R, 0, 0, 44, 2.2, o); for (let k = 0; k < 4; k++) { const a = 0.785 + k * 1.5708; hwdGlyphDraw(L, R, hwdGlyph(R, (R() * 3) | 0), Math.cos(a) * 59, Math.sin(a) * 59, 8, 13, a + 1.5708, 1.3, o); } hwdDrips(L, R, 0, 0, 54, 3, 1.2, o); } },
    { w: 100, h: 200, pc: 4.2, a: 'mid', b: -1, draw: (L, R) => { const o = { age: 0.5 }; hwdLine(L, R, [0, -90], [0.6, 90], 3.2, o); hwdLine(L, R, [-30, 36], [31, 38], 3.2, o); hwdSix(L, R, -22, 70, 16, 1.7, o); hwdSix(L, R, 0, 72, 16, 1.7, o); hwdSix(L, R, 22, 70, 16, 1.7, o); hwdDrips(L, R, 0, 38, 30, 3, 1.4, o); } },
    { w: 185, h: 90, pc: 4, a: 'mid', b: -1, draw: (L, R) => { const o = { age: 0.4, wet: true }; for (let k = 0; k < 3; k++) { hwdSix(L, R, -58 + k * 58, 0, 62, 5, o); } for (let k = 0; k < 4; k++) hwdDrip(L, R, -60 + R() * 120, 24, 8 + R() * 34, 1.2 + R() * 1.4, o); } },
    { w: 140, h: 100, pc: 4.4, a: 'mid', b: -1, draw: (L, R) => { hwdEye(L, R, 0, 4, 54, 2.2, { age: 0.45 }); } },
    { w: 110, h: 110, pc: 4.4, a: 'mid', b: -1, draw: (L, R) => { hwdSpiral(L, R, 0, 0, 48, 4.5, 2, { age: 0.5 }); hwdDrips(L, R, 0, 0, 44, 2, 1.2, { age: 0.5 }); } },
    { w: 96, h: 96, pc: 5, a: 'mid', b: -1, draw: (L, R) => { const o = { age: 0.5 }; hwdPenta(L, R, 0, 0, 38, 2.2, o); hwdHand(L, R, 0, 2, 0.2, 1, false, { age: 0.5, pc: 5 }); hwdDrips(L, R, 0, 0, 38, 3, 1.3, o); } },
    { w: 66, h: 170, pc: 4.6, a: 'mid', b: -1, draw: (L, R) => { const o = { age: 0.5 }; for (let k = 0; k < 3; k++) { hwdRing(L, R, 0, -56 + k * 56, 22, 1.8, o); hwdSeal(L, R, 0, -56 + k * 56, 17, 1.7, o); } hwdDrips(L, R, 0, 56, 22, 2, 1.1, o); } },
  ],
  stain: [
    { w: 150, h: 160, pc: 3.8, a: 'mid', b: -1, draw: (L, R) => { const cx = (R() - 0.5) * 10, cy = -34; for (let i = 0; i < 6; i++) hwdDrip(L, R, cx + (R() - 0.5) * 50, cy + 12, 14 + R() * 80, 1 + R() * 2.2, { age: 0.65 }); hwdPool(L, R, cx, cy, 31, 19, { age: 0.65, rot: (R() - 0.5) * 0.5 }); hwdDrops(L, R, cx, cy, (R() - 0.5) * 6, 70, 40, 1.4, { age: 0.65, cone: 6 }); } },
    { w: 200, h: 100, pc: 3.8, a: 'mid', b: -1, draw: (L, R) => { const ox = -80, oy = 30; hwdDrops(L, R, ox, oy, -0.35, 170, 120, 1.7, { age: 0.6, cone: 0.7 }); hwdDrops(L, R, ox + 20, oy - 8, -0.3, 120, 60, 1, { age: 0.6, cone: 0.5 }); hwdPool(L, R, ox, oy, 6, 4, { age: 0.6 }); for (let i = 0; i < 3; i++) hwdDrip(L, R, -20 + i * 40 + R() * 16, -26 + R() * 14, 10 + R() * 28, 0.9 + R(), { age: 0.6 }); } },
    { w: 150, h: 175, pc: 3.8, a: 'top', b: -1, draw: (L, R) => { hwdPool(L, R, 0, -80, 52, 7, { age: 0.65 }); const n = 6 + ((R() * 3) | 0); for (let i = 0; i < n; i++) hwdDrip(L, R, -60 + i * (120 / (n - 1)) + (R() - 0.5) * 8, -78, 30 + R() * 130, 1 + R() * 2.4, { age: 0.65 }); } },
    { w: 235, h: 100, pc: 3.6, a: 'bottom', b: -1, draw: (L, R) => { hwdPool(L, R, 0, 33, 88, 17, { age: 0.65, rot: (R() - 0.5) * 0.08 }); hwdDrops(L, R, 0, 28, -1.5708, 70, 80, 1.5, { age: 0.65, cone: 2.6 }); } },
    { w: 205, h: 130, pc: 3.8, a: 'mid', b: -1, draw: (L, R) => { hwdSmear(L, R, -88, -34, 88, 38, 15, 6, { age: 0.6, bend: 12 }); hwdDrops(L, R, -88, -34, 0.5, 30, 14, 0.9, { age: 0.6 }); } },
    { w: 150, h: 120, pc: 4, a: 'mid', b: -1, draw: (L, R) => { for (let k = 0; k < 3; k++) { const y = -36 + k * 34; hwdSmear(L, R, -56 + R() * 8, y, 50 + R() * 12, y + (R() - 0.5) * 24, 12, 4, { age: 0.6, noClot: k > 0, bend: (R() - 0.5) * 24 }); } } },
    { w: 100, h: 76, pc: 5, a: 'mid', b: -1, draw: (L, R) => { hwdDrops(L, R, 0, 0, R() * 6, 40, 60, 1.6, { age: 0.65, cone: 6.28 }); hwdPool(L, R, (R() - 0.5) * 20, (R() - 0.5) * 12, 6, 4, { age: 0.65 }); hwdDrip(L, R, (R() - 0.5) * 20, 4, 14 + R() * 14, 1, { age: 0.65 }); } },
  ],
};

function hwdFinish(cv, R, amt) {   // un ultimo passaggio sui punti: il sangue non e mai uniforme (spessori diversi, grana)
  const w = cv.width, h = cv.height, g = cv.getContext('2d'), im = g.getImageData(0, 0, w, h), d = im.data, gw = 40, gh = 40, G = new Float32Array((gw + 1) * (gh + 1));
  for (let i = 0; i < G.length; i++) G[i] = R();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4, a = d[k + 3]; if (!a) continue;
    const fx = x / w * gw, fy = y / h * gh, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, i0 = iy * (gw + 1) + ix;
    const v = (G[i0] * (1 - tx) + G[i0 + 1] * tx) * (1 - ty) + (G[i0 + gw + 1] * (1 - tx) + G[i0 + gw + 2] * tx) * ty, n = ((v - 0.5) * 0.55 + (R() - 0.5) * 0.2) * amt;
    d[k] = Math.max(0, Math.min(255, d[k] * (1 + n * 0.6))); d[k + 1] = Math.max(0, Math.min(255, d[k + 1] * (1 + n * 0.5))); d[k + 2] = Math.max(0, Math.min(255, d[k + 2] * (1 + n * 0.4))); d[k + 3] = Math.max(0, Math.min(255, a * (1 + n * 0.1)));
  }
  g.putImageData(im, 0, 0);
}
function hwdMake(cat, idx) {   // disegna un segno: ritorna la tela e la misura in unita di mondo
  const v = HWD_V[cat][idx], R = hwRng(7300 + idx * 977 + cat.length * 131 + cat.charCodeAt(0) * 17), cw = Math.ceil(v.w * v.pc), ch = Math.ceil(v.h * v.pc), cv = hwCv(cw, ch), L = cv[1];
  L.translate(cw / 2, ch / 2); L.scale(v.pc, v.pc); L.lineCap = 'round'; L.lineJoin = 'round'; HWD_WS = cat === 'sigil' ? 1.3 : 1;
  v.draw(L, R, cw / v.pc, ch / v.pc);
  hwdFinish(cv[0], R, cat === 'claws' ? 0.3 : 1);
  HWD_WS = 1;
  return { c: cv[0], wu: cw / v.pc / HWD_U, hu: ch / v.pc / HWD_U, v };
}

const HWD_CACHE = new Map();
function hwdGet(cat, idx) { const k = cat + ':' + idx; let m = HWD_CACHE.get(k); if (!m) { m = hwdMake(cat, idx); HWD_CACHE.set(k, m); } return m; }
function hwdMat(D) {   // il rilievo (bump) viene dal canale rosso dell'immagine stessa: solchi incavati, sangue in rilievo
  if (!D.mat) {
    const tx = new THREE.CanvasTexture(D.c); tx.anisotropy = 4;
    D.mat = new THREE.MeshStandardMaterial({ map: tx, bumpMap: tx, bumpScale: 0.9 * D.v.b, roughness: D.v.b > 0 ? 0.95 : 0.55, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  return D.mat;
}
// Pietra a 512 punti: la base di 128 viene ingrandita, riaffilata (i bordi dei blocchi tornano netti) e riempita di grana e porosita fini
function hwHiRes(src, seed) {
  const S = 512, cv = hwCv(S, S), g = cv[1], R = hwRng(seed * 7919 + 13); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, S, S);
  const im = g.getImageData(0, 0, S, S), d = im.data, n = S * S, ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) { ch[0][i] = d[i * 4]; ch[1][i] = d[i * 4 + 1]; ch[2][i] = d[i * 4 + 2]; }
  const bl = ch.map(a => hwBlurF(a, S, 3)), pore = hwBlurF(Float32Array.from({ length: n }, () => R()), S, 1);
  for (let i = 0; i < n; i++) {
    const k = i * 4, nz = (R() - 0.5) * 16 + (pore[i] - 0.5) * 70;
    for (let c = 0; c < 3; c++) d[k + c] = Math.max(0, Math.min(255, ch[c][i] + 0.9 * (ch[c][i] - bl[c][i]) + nz));
  }
  g.putImageData(im, 0, 0); return cv[0];
}

// ---------------- preparazione, scelta della variante per ogni blocco, costruzione delle pareti ----------------
function hwPrepare() {
  if (HW.ready) return HW;
  HW.base = [0, 1, 2].map(hwBase);
  const tex = [0, 1, 2, 3].map(f => { const cv = hwCv(64, 80); paintFlame(cv[1], 32, 68, 10, 50, f, { sparks: 1 }); return new THREE.CanvasTexture(cv[0]); });   // fiamma delle torce: 4 fotogrammi
  HW.flame = [0, 1, 2, 3].map(gp => ({ mat: new THREE.SpriteMaterial({ map: tex[gp], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), frames: [0, 1, 2, 3].map(i => tex[(i + gp) % 4]) }));   // 4 gruppi sfasati: le torce non battono tutte insieme
  const sc = hwCv(64, 64), gr = sc[1].createRadialGradient(32, 50, 2, 32, 50, 31); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sc[1].fillStyle = gr; sc[1].fillRect(0, 0, 64, 64);
  HW.soot = new THREE.CanvasTexture(sc[0]); HW.ready = true;
  return HW;
}
function hwLevel() {   // per ogni piano: a che stanza appartiene ogni cella e che tema ha ogni stanza
  const roomAt = new Int16Array(N * N).fill(-1);
  rooms.forEach((r, k) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) roomAt[y * N + x] = k; });
  const theme = rooms.map((r, k) => (hwHash(k, 17, 1) * 8) | 0);
  for (const p of W1.plan) { const k = rooms.indexOf(p.room), v = HW_PLAN[p.kind]; if (k >= 0 && v !== undefined) theme[k] = v; }
  HW.lvl = { roomAt, theme };
}
function hwRoomOf(x, y) {   // stanza che il muro (x,y) guarda: -1 per i corridoi
  const L = HW.lvl;
  for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + d[0], ny = y + d[1]; if (nx >= 0 && ny >= 0 && nx < N && ny < N && map[ny * N + nx] === 0) { const r = L.roomAt[ny * N + nx]; if (r >= 0) return r; } }
  return -1;
}
function hwWallMat(t, x, y) {
  let fam = 'clean';
  if (t === 4) fam = 'ruin';   // la vecchia nicchia dei teschi: pietra rovinata, il sangue ci pensano i segni
  else if (t !== 3) {
    const rid = hwRoomOf(x, y), th = rid >= 0 ? HW.lvl.theme[rid] : -1, tab = th >= 0 && hwHash(x >> 1, y >> 1, 5) < 0.62 ? HW_THEME[th].fam : HW_GEN;
    fam = hwPickW(tab, hwHash(x >> 1, y >> 1, 3));
    if (t === 2 && hwHash(x, y, 7) < 0.35) fam = 'damp';
  }
  const nv = fam === 'clean' ? 1 : HW_FAMS[fam];
  const vv = (hwHash(x, y, 9) * nv) | 0;
  return hwMat(fam, vv, fam === 'clean' ? (hwHash(x, y, 11) * 3) | 0 : (vv + fam.length) % 3);   // ogni variante ha la sua pietra: meno texture grandi in memoria
}
function hwWalls(root, by) {   // un InstancedMesh per ogni materiale usato; la porta delle scale (tipo 5) resta quella di prima
  const g = new THREE.Group(), grp = new Map();
  for (const t in by) {
    if (t === '5') continue;
    const arr = by[t];
    for (let i = 0; i < arr.length; i += 2) { const mat = hwWallMat(+t, arr[i], arr[i + 1]); let l = grp.get(mat); if (!l) grp.set(mat, l = []); l.push(arr[i], arr[i + 1]); }
  }
  for (const e of grp) {
    const mat = e[0], list = e[1], im = new THREE.InstancedMesh(T3.wbox, mat, list.length / 2), m4 = new THREE.Matrix4();
    for (let i = 0; i < list.length; i += 2) { m4.setPosition(list[i] + 0.5, 1, list[i + 1] + 0.5); im.setMatrixAt(i / 2, m4); }
    g.add(im);
  }
  root.add(g);
}

// ---------------- elementi 3D che escono dai muri ----------------
// Coordinate locali: a = lungo il muro (-0,5..0,5), b = altezza assoluta nel mondo, c = in fuori dalla faccia del muro.
// Ogni pezzo e una piccola mesh con colori di vertice (piu scuri vicino al muro); tutto e fuso in pochi blocchi per zona.
const HW_BONE = [0.62, 0.55, 0.42], HW_IRON = [0.17, 0.16, 0.17], HW_DARK = [0.03, 0.02, 0.02], HW_FLESH = [0.42, 0.07, 0.10], HW_VEIN = [0.34, 0.05, 0.11];
const hwTone = (c, R, k) => { const f = 1 - (k || 0.25) * R(); return [c[0] * f, c[1] * f, c[2] * f]; };
function hwPush(M, T, a, b, c, col) {
  const s = 0.5 + 0.5 * Math.min(1, Math.max(0, c) / 0.06);
  M.p.push(T.ox + T.tx * a + T.nx * c, T.oy + b, T.oz + T.tz * a + T.nz * c); M.c.push(col[0] * s, col[1] * s, col[2] * s);
  return M.p.length / 3 - 1;
}
function hwEll(M, T, a, b, c, rx, ry, rz, col, seg) {   // ellissoide
  seg = seg || 8; const ring = Math.max(3, seg >> 1), base = M.p.length / 3;
  for (let i = 0; i <= ring; i++) {
    const ph = Math.PI * i / ring, sy = Math.cos(ph), sr = Math.sin(ph);
    for (let j = 0; j <= seg; j++) { const th = 6.2831853 * j / seg; hwPush(M, T, a + rx * sr * Math.cos(th), b + ry * sy, c + rz * sr * Math.sin(th), col); }
  }
  for (let i = 0; i < ring; i++) for (let j = 0; j < seg; j++) { const p0 = base + i * (seg + 1) + j, p1 = p0 + 1, p2 = p0 + seg + 1, p3 = p2 + 1; M.i.push(p0, p2, p1, p1, p2, p3); }
}
function hwCyl(M, T, A, B, r0, r1, col, seg) {   // cilindro o cono tra due punti locali
  seg = seg || 6;
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(d[0], d[1], d[2]) || 1e-6, n = [d[0] / L, d[1] / L, d[2] / L], h = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let u = [n[1] * h[2] - n[2] * h[1], n[2] * h[0] - n[0] * h[2], n[0] * h[1] - n[1] * h[0]]; const ul = Math.hypot(u[0], u[1], u[2]) || 1; u = [u[0] / ul, u[1] / ul, u[2] / ul];
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], base = M.p.length / 3;
  for (let e = 0; e < 2; e++) {
    const P = e ? B : A, r = e ? r1 : r0;
    for (let j = 0; j <= seg; j++) { const th = 6.2831853 * j / seg, cs = Math.cos(th) * r, sn = Math.sin(th) * r; hwPush(M, T, P[0] + u[0] * cs + v[0] * sn, P[1] + u[1] * cs + v[1] * sn, P[2] + u[2] * cs + v[2] * sn, col); }
  }
  for (let j = 0; j < seg; j++) { const p0 = base + j, p1 = p0 + 1, p2 = p0 + seg + 1, p3 = p2 + 1; M.i.push(p0, p2, p1, p1, p2, p3); }
  for (let e = 0; e < 2; e++) { const P = e ? B : A, ci = hwPush(M, T, P[0], P[1], P[2], col), r0i = base + e * (seg + 1); for (let j = 0; j < seg; j++) M.i.push(ci, r0i + j, r0i + j + 1); }
}
function hwBox(M, T, a, b, c, hx, hy, hz, col) {   // parallelepipedo allineato al muro
  const F = [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]];
  for (const f of F) { const base = M.p.length / 3; for (const k of f) hwPush(M, T, a + ((k & 1) ? hx : -hx), b + ((k & 2) ? hy : -hy), c + ((k & 4) ? hz : -hz), col); M.i.push(base, base + 1, base + 2, base, base + 2, base + 3); }
}
function hwHair3(M, T, R, a, top, bot) {   // ciocca di capelli neri che pende da una fessura del muro
  const col = [0.05, 0.035, 0.03], n = 7 + ((R() * 6) | 0), fall = Math.min(1, (top - bot) / 0.5 + 0.2);
  hwEll(M, T, a, top, 0.006, 0.05, 0.016, 0.012, [0.01, 0.01, 0.01], 5);
  for (let i = 0; i < n; i++) {
    let x = a + (R() - 0.5) * 0.07, y = top - 0.01, z = 0.012 + R() * 0.012; const len = (0.22 + R() * 0.3) * fall, sw = (R() - 0.5) * 0.05;
    for (let s = 0; s < 6; s++) {
      const t = (s + 1) / 6, nx = x + sw * 0.07 + (R() - 0.5) * 0.008, ny = top - 0.01 - len * t, nz = 0.012 + 0.012 * t + 0.01 * Math.sin(t * 3 + i);
      if (ny < bot) break; hwCyl(M, T, [x, y, z], [nx, ny, nz], 0.0032, 0.0022, col, 3); x = nx; y = ny; z = nz;
    }
  }
}
function hwBundle3(M, T, R, a, top) {   // corpo avvolto in un sudario, appeso a due catene
  const cloth = hwTone([0.5, 0.45, 0.36], R, 0.3), stain = [0.3, 0.12, 0.09], mid = top - 0.42, ch = [0.2, 0.19, 0.2];
  for (const s of [-1, 1]) { hwBox(M, T, a + s * 0.045, top + 0.01, 0.012, 0.015, 0.012, 0.01, HW_IRON); let y = top - 0.005; for (let i = 0; i < 4; i++) { hwBox(M, T, a + s * (0.045 - i * 0.004), y, 0.02 + i * 0.01, i % 2 ? 0.0035 : 0.009, 0.012, i % 2 ? 0.009 : 0.0035, ch); y -= 0.024; } }
  hwEll(M, T, a, mid + 0.02, 0.095, 0.075, 0.27, 0.07, cloth, 8); hwEll(M, T, a, mid - 0.16, 0.097, 0.062, 0.14, 0.06, stain, 7); hwEll(M, T, a, mid + 0.25, 0.1, 0.05, 0.052, 0.05, cloth, 6);
  for (const y of [mid + 0.18, mid + 0.02, mid - 0.14]) hwCyl(M, T, [a, y - 0.008, 0.095], [a, y + 0.008, 0.095], 0.079, 0.079, [0.28, 0.24, 0.18], 8);
  hwCyl(M, T, [a + 0.01, mid - 0.31, 0.1], [a + 0.012, mid - 0.43, 0.1], 0.004, 0.003, [0.3, 0.03, 0.04], 3);
}
function hwSpikes3(M, T, R, a, b) {   // piastra con punte arrugginite, le cime sporche di sangue
  hwBox(M, T, a, b, 0.008, 0.07, 0.03, 0.008, HW_IRON);
  for (let i = 0; i < 5; i++) {
    const x = a - 0.056 + i * 0.028, up = (R() - 0.5) * 0.06, len = 0.1 + R() * 0.05, dx = (R() - 0.5) * 0.02, p0 = [x, b + (R() - 0.5) * 0.02, 0.012], p1 = [x + dx, b + up, 0.012 + len], pm = [p0[0] + (p1[0] - p0[0]) * 0.62, p0[1] + (p1[1] - p0[1]) * 0.62, p0[2] + (p1[2] - p0[2]) * 0.62];
    hwCyl(M, T, p0, pm, 0.012, 0.0065, [0.26, 0.15, 0.1], 5); hwCyl(M, T, pm, p1, 0.0065, 0.001, [0.28, 0.04, 0.05], 5);
  }
}
function hwChain3(M, T, R, a, top, n) {   // catena appesa a una staffa, con un polsino in fondo
  hwBox(M, T, a, top + 0.005, 0.012, 0.022, 0.016, 0.012, HW_IRON); hwEll(M, T, a, top - 0.012, 0.03, 0.012, 0.012, 0.012, HW_IRON, 5);
  let y = top - 0.026;
  for (let i = 0; i < n; i++) { const e = i % 2 === 0; hwBox(M, T, a + (R() - 0.5) * 0.004, y, 0.03 + i * 0.002, e ? 0.011 : 0.0035, 0.0165, e ? 0.0035 : 0.011, [0.2, 0.19, 0.2]); y -= 0.027; }
  hwCyl(M, T, [a - 0.03, y, 0.03 + n * 0.002], [a + 0.03, y, 0.03 + n * 0.002], 0.028, 0.028, HW_IRON, 8);
}
function hwHook3(M, T, R, a, b) {   // gancio da macellaio, a volte con un brandello appeso
  const rust = [0.30, 0.17, 0.10];
  hwBox(M, T, a, b, 0.008, 0.026, 0.045, 0.008, HW_IRON);
  hwCyl(M, T, [a, b + 0.01, 0.01], [a, b + 0.01, 0.1], 0.011, 0.009, HW_IRON, 5);
  hwCyl(M, T, [a, b + 0.01, 0.1], [a, b - 0.025, 0.125], 0.009, 0.008, rust, 5);
  hwCyl(M, T, [a, b - 0.025, 0.125], [a, b - 0.075, 0.11], 0.008, 0.0055, rust, 5);
  hwCyl(M, T, [a, b - 0.075, 0.11], [a, b - 0.095, 0.075], 0.0055, 0.0008, rust, 5);
  if (R() < 0.6) hwEll(M, T, a, b - 0.125, 0.1, 0.032, 0.052, 0.03, hwTone(HW_FLESH, R, 0.3), 6);
}
function hwRibs3(M, T, R, a, b) {   // costole annerite che sbucano dal muro come i cerchi di una gabbia
  const bone = hwTone(HW_BONE, R, 0.35), w = 0.26, n = 5;
  for (let i = 0; i < n; i++) {
    const y = b + (i - (n - 1) / 2) * 0.075, a0 = a - w / 2 + (R() - 0.5) * 0.02, dep = 0.12 - Math.abs(i - 2) * 0.015, pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push([a0 + w * t, y + Math.sin(t * Math.PI) * 0.012, Math.sin(t * Math.PI) * dep - 0.01]); }
    for (let k = 0; k < 6; k++) hwCyl(M, T, pts[k], pts[k + 1], 0.011, 0.011, bone, 5);
  }
}
function hwVein3(M, T, R, a, b, lo, hi) {   // vena o radice carnosa che striscia sul muro, con qualche pustola
  const col = hwTone(HW_VEIN, R, 0.3), n = 7 + ((R() * 5) | 0); let ang = R() * 6.28, P = [a, b, 0.02];
  for (let i = 0; i < n; i++) {
    ang += (R() - 0.5) * 1.3; const L = 0.055 + R() * 0.03, r = 0.016 * (1 - i / (n + 2)) + 0.004;
    const q = [Math.max(-0.45, Math.min(0.45, P[0] + Math.cos(ang) * L)), P[1] + Math.sin(ang) * L * 0.9, 0.012 + 0.018 * R()];
    if (q[1] < lo || q[1] > hi) { ang = -ang; q[1] = Math.max(lo, Math.min(hi, q[1])); }
    hwCyl(M, T, P, q, r, r * 0.9, col, 5); hwEll(M, T, q[0], q[1], q[2], r * 1.05, r * 1.05, r * 1.05, col, 4);
    if (R() < 0.3) hwEll(M, T, q[0], q[1], q[2] + 0.012, 0.022, 0.022, 0.018, [0.62, 0.36, 0.3], 6);
    P = q;
  }
}
function hwTorch(M, T, R, b0) {   // sostegno di ferro a braccio con torcia e brace (la fiamma e uno sprite a parte)
  const I = HW_IRON;
  hwBox(M, T, 0, b0, 0.008, 0.04, 0.078, 0.008, I);
  for (const p of [[-0.024, 0.052], [0.024, 0.052], [-0.024, -0.052], [0.024, -0.052]]) hwEll(M, T, p[0], b0 + p[1], 0.017, 0.008, 0.008, 0.006, [0.3, 0.29, 0.3], 4);
  hwCyl(M, T, [0, b0 + 0.078, 0.008], [0, b0 + 0.14, 0.008], 0.012, 0.001, I, 4);
  hwCyl(M, T, [0, b0 + 0.005, 0.015], [0, b0 + 0.035, 0.12], 0.012, 0.011, I, 4);
  hwCyl(M, T, [0, b0 - 0.065, 0.012], [0, b0 + 0.012, 0.085], 0.008, 0.008, I, 4);
  hwCyl(M, T, [0, b0 + 0.03, 0.12], [0, b0 + 0.058, 0.12], 0.03, 0.026, I, 7);
  hwCyl(M, T, [0, b0 + 0.02, 0.12], [0, b0 + 0.26, 0.142], 0.015, 0.016, [0.2, 0.12, 0.07], 5);
  hwCyl(M, T, [0, b0 + 0.2, 0.14], [0, b0 + 0.29, 0.15], 0.022, 0.038, [0.1, 0.07, 0.05], 6);
  hwEll(M, T, 0, b0 + 0.295, 0.15, 0.03, 0.02, 0.03, [0.95, 0.45, 0.1], 5);
}
// =====================================================================================================================
// CADAVERI SOTTO LE SCRITTE E I SIMBOLI (piano 1)
// Sotto ogni scritta incomprensibile e ogni simbolo demoniaco sul muro c'e quello che resta di chi l'ha tracciato: uno scheletro umano
// (il caso piu comune), un corpo in decomposizione oppure un cadavere mutilato, ancora fresco. Ogni cadavere si compone dal seme della
// cella (sempre lo stesso in ogni partita): una posa fra sei (seduto contro il muro con le ginocchia al petto, seduto a gambe stese con
// una mano che sale sul muro, disteso lungo il muro, accasciato di lato, inginocchiato con la fronte a terra, strisciato fino al muro),
// proporzioni, colori, vestiti a brandelli, arti mancanti, capelli, ossa sparse e sangue diversi. Ogni corpo ha oltre 10.000 triangoli
// (vedi "ALTA QUALITA" piu sotto). Sono mesh a colori di vertice; il sangue e la carne viva stanno in una mesh lucida (roughness bassa),
// cosi la luce delle torce ci scivola sopra. Misure in metri, sistema del corpo: x di lato, y in alto, z in fuori dal muro;
// CRP_S le porta in unita di gioco (un uomo e alto circa 0,9).
// =====================================================================================================================
const CRP_S = 0.52;
const crpAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], crpSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], crpMul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const crpDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crpLen = a => Math.hypot(a[0], a[1], a[2]);
const crpNorm = a => { const l = crpLen(a) || 1e-6; return [a[0] / l, a[1] / l, a[2] / l]; };
const crpCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const crpLerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const crpTint = (c, R, k) => { const f = 1 + (R() - 0.5) * 2 * k; return [c[0] * f, c[1] * f, c[2] * f]; };
const crpShade = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
function crpFrame(up, face) {   // assi di una parte del corpo: v = su, w = davanti, u = di lato
  const v = crpNorm(up); let w = face || [0, 0, 1]; w = crpNorm(crpSub(w, crpMul(v, crpDot(w, v)))); return [crpCross(v, w), v, w];
}
// Z = contesto: M blocco opaco, W blocco lucido, T sistema del muro, H0 pavimento, a0 posizione lungo il muro, fl = specchio, R generatore
function crpQ(Z, p) { return [Z.a0 + Z.fl * p[0] * CRP_S, Z.H0 + p[1] * CRP_S, p[2] * CRP_S]; }
function crpEll(Z, M, p, r, col, seg, ax) {   // ellissoide (anche inclinato: ax = [lato, su, davanti]); i segmenti si moltiplicano per la qualita Z.q
  seg = Math.max(3, Math.round((seg || 6) * (Z.q || 1))); const ring = Math.max(2, seg >> 1), base = M.p.length / 3, u = ax ? ax[0] : [1, 0, 0], v = ax ? ax[1] : [0, 1, 0], w = ax ? ax[2] : [0, 0, 1];
  for (let i = 0; i <= ring; i++) {
    const ph = Math.PI * i / ring, cy = Math.cos(ph) * r[1], sr = Math.sin(ph);
    for (let j = 0; j < seg; j++) {
      const th = 6.2831853 * j / seg, cx = sr * Math.cos(th) * r[0], cz = sr * Math.sin(th) * r[2];
      const q = crpQ(Z, [p[0] + u[0] * cx + v[0] * cy + w[0] * cz, p[1] + u[1] * cx + v[1] * cy + w[1] * cz, p[2] + u[2] * cx + v[2] * cy + w[2] * cz]);
      hwPush(M, Z.T, q[0], q[1], q[2], col);
    }
  }
  for (let i = 0; i < ring; i++) for (let j = 0; j < seg; j++) {   // vertici cuciti (nessuna giunzione visibile); ai poli niente triangoli degeneri
    const p0 = base + i * seg + j, p1 = base + i * seg + (j + 1) % seg, p2 = p0 + seg, p3 = p1 + seg;
    if (i > 0) M.i.push(p0, p2, p1); if (i < ring - 1) M.i.push(p1, p2, p3);
  }
}
function crpTube(Z, M, pts, r0, r1, col, seg, cap) {   // tubo che segue una spezzata, raggio da r0 a r1 (o vettore di raggi), con tappi facoltativi; con qualita alta i punti raddoppiano
  seg = Math.max(3, Math.round((seg || 5) * (Z.q || 1)));
  if (!Array.isArray(r0) && (Z.q || 1) > 1.3 && pts.length > 1) { const np = []; for (let i = 0; i < pts.length - 1; i++) { np.push(pts[i]); np.push(crpLerp(pts[i], pts[i + 1], 0.5)); } np.push(pts[pts.length - 1]); pts = np; }
  const n = pts.length, base = M.p.length / 3, rad = i => Array.isArray(r0) ? r0[i] : r0 + (r1 - r0) * (n > 1 ? i / (n - 1) : 0);
  for (let i = 0; i < n; i++) {
    const t = crpNorm(crpSub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), ref = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = crpNorm(crpCross(t, ref)), v = crpCross(t, u), r = rad(i);
    for (let j = 0; j < seg; j++) {
      const th = 6.2831853 * j / seg, c = Math.cos(th) * r, s = Math.sin(th) * r, q = crpQ(Z, [pts[i][0] + u[0] * c + v[0] * s, pts[i][1] + u[1] * c + v[1] * s, pts[i][2] + u[2] * c + v[2] * s]);
      hwPush(M, Z.T, q[0], q[1], q[2], col);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const p0 = base + i * seg + j, p1 = base + i * seg + (j + 1) % seg, p2 = p0 + seg, p3 = p1 + seg; M.i.push(p0, p2, p1, p1, p2, p3); }
  if (cap) for (const e of [0, n - 1]) { const q = crpQ(Z, pts[e]), ci = hwPush(M, Z.T, q[0], q[1], q[2], col), b0 = base + e * seg; for (let j = 0; j < seg; j++) M.i.push(ci, b0 + j, b0 + (j + 1) % seg); }
}
function crpFlat(Z, M, p, rx, rz, col, seg, ry) {   // pozza o macchia appoggiata a terra (ellisse schiacciata)
  crpEll(Z, M, [p[0], 0.004 + (ry || 0.003), p[1]], [rx, ry || 0.003, rz], col, seg || 10);
}

// ---------------------------------------------------------------------------------------------------------------------
// Parti del corpo
// ---------------------------------------------------------------------------------------------------------------------
function crpSkull(Z, c, up, face, o) {   // teschio (o testa): costruita con qualita Z.q * Z.hq (la testa e la parte che si guarda da vicino: almeno il triplo dei triangoli del resto)
  const q0 = Z.q; if (Z.hq && q0 > 1) Z.q = q0 * Z.hq;
  try { crpSkullBody(Z, c, up, face, o); } finally { Z.q = q0; }
}
function crpSkullBody(Z, c, up, face, o) {   // teschio (o testa): cranio, mascella, orbite, naso, denti, capelli
  const R = Z.R, [u, v, w] = crpFrame(up, face), ax = [u, v, w], at = (x, y, z) => crpAdd(c, crpAdd(crpAdd(crpMul(u, x), crpMul(v, y)), crpMul(w, z)));
  const bone = o.bone, skin = o.skin || bone, dark = [0.02, 0.015, 0.012], sk = o.fleshy ? skin : bone, sc = o.scale || 1;
  crpEll(Z, Z.M, c, [0.078 * sc, 0.094 * sc, 0.1 * sc], sk, 8, ax);
  crpEll(Z, Z.M, at(0, -0.062 * sc, 0.052 * sc), [0.054 * sc, 0.05 * sc, 0.058 * sc], sk, 6, ax);   // zigomi e mascella superiore
  if (!o.fleshy) {   // teschio: orbite e naso vuoti, denti
    for (const s of [-1, 1]) crpEll(Z, Z.M, at(s * 0.032 * sc, -0.014 * sc, 0.082 * sc), [0.021 * sc, 0.025 * sc, 0.022 * sc], dark, 5, ax);
    crpEll(Z, Z.M, at(0, -0.05 * sc, 0.104 * sc), [0.01 * sc, 0.02 * sc, 0.012 * sc], dark, 4, ax);
    if (!(Z.q > 1)) for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.022 * sc; crpTube(Z, Z.M, [at(x, -0.088 * sc, 0.105 * sc - Math.abs(x) * 0.5), at(x, -0.104 * sc, 0.108 * sc - Math.abs(x) * 0.5)], 0.0058, 0.0052, crpShade(bone, 1.12), 3); }
    if (Z.q > 1) crpSkullDetail(Z, at, ax, sc, bone, o);
  } else {   // testa: occhi, naso, bocca, capelli
    const eye = o.eyeCol || [0.8, 0.74, 0.62];
    for (const s of [-1, 1]) { crpEll(Z, Z.M, at(s * 0.033 * sc, -0.012 * sc, 0.084 * sc), [0.019 * sc, 0.014 * sc, 0.014 * sc], o.sunken ? dark : crpShade(skin, 0.55), 5, ax); if (!o.sunken && !o.shut) crpEll(Z, Z.M, at(s * 0.033 * sc, -0.011 * sc, 0.092 * sc), [0.011 * sc, 0.011 * sc, 0.007 * sc], eye, 4, ax); }
    crpEll(Z, Z.M, at(0, -0.045 * sc, 0.104 * sc), [0.012 * sc, 0.022 * sc, 0.014 * sc], crpShade(skin, 1.05), 4, ax);
    crpEll(Z, Z.M, at(0, -0.088 * sc, 0.092 * sc), [0.028 * sc, 0.007 * sc, 0.012 * sc], o.mouth || dark, 4, ax);
    if (Z.q > 1) crpFleshHeadHD(Z, at, ax, sc, o);
    if (o.hair) { crpEll(Z, Z.M, at(0, 0.03 * sc, -0.012 * sc), [0.082 * sc, 0.068 * sc, 0.1 * sc], o.hair, 7, ax); for (let k = 0; k < (o.long ? 5 : 0); k++) { const s = k % 2 ? 1 : -1; crpTube(Z, Z.M, [at(s * (0.06 + R() * 0.02) * sc, 0.0, -0.02 * sc), at(s * (0.07 + R() * 0.03) * sc, -0.09 * sc - R() * 0.06, -0.03 * sc), at(s * (0.08 + R() * 0.03) * sc, -0.17 * sc - R() * 0.08, 0.0)], 0.011, 0.004, o.hair, 4); } }
  }
  if (o.patch) {   // resti di pelle secca sul teschio e un ciuffo di capelli
    const pc = o.patch; for (let k = 0; k < 4; k++) { const th = R() * 6.28, ph = 0.25 + R() * 1.7, d = [Math.cos(th) * Math.sin(ph), Math.cos(ph) * 0.9, Math.sin(th) * Math.sin(ph)]; crpEll(Z, Z.M, at(d[0] * 0.077 * sc, d[1] * 0.094 * sc, d[2] * 0.1 * sc), [0.03 * sc, 0.026 * sc, 0.016 * sc], crpTint(pc, R, .18), 4, [u, v, crpNorm(d)]); }
    if (o.tuft) crpEll(Z, Z.M, at(0, 0.055 * sc, -0.03 * sc), [0.06 * sc, 0.04 * sc, 0.07 * sc], o.tuft, 5, ax);
  }
  // mandibola: si apre di o.jaw (0 chiusa .. 1 spalancata); puo mancare
  if (!o.noJaw) {
    const op = o.jaw || 0, jc = at(0, -0.118 * sc - op * 0.04 * sc, 0.04 * sc - op * 0.02 * sc);
    crpEll(Z, Z.M, jc, [0.05 * sc, 0.026 * sc, 0.06 * sc], o.fleshy ? crpShade(skin, 0.95) : crpShade(bone, 0.95), 6, ax);
    if (!o.fleshy && !(Z.q > 1)) for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.022 * sc; crpTube(Z, Z.M, [at(x, -0.104 * sc - op * 0.04 * sc, 0.092 * sc - Math.abs(x) * 0.7), at(x, -0.092 * sc - op * 0.04 * sc, 0.094 * sc - Math.abs(x) * 0.7)], 0.0052, 0.0046, crpShade(bone, 1.1), 3); }
    else if (op > 0.2) crpEll(Z, Z.M, at(0, -0.1 * sc - op * 0.02, 0.06 * sc), [0.034 * sc, 0.012 * sc, 0.03 * sc], [0.12, 0.02, 0.03], 4, ax);
  } else if (o.fleshy) crpEll(Z, Z.W, at(0, -0.11 * sc, 0.05 * sc), [0.036 * sc, 0.024 * sc, 0.03 * sc], o.wound || [0.4, 0.04, 0.05], 5, ax);   // mandibola strappata via
}
function crpRibcage(Z, c, u, f, col, n, o) {   // gabbia toracica: costole ad arco da un lato all'altro, sterno e colonna
  o = o || {}; const r = crpCross(u, f), rx = 0.125 * (o.w || 1), rz = 0.085 * (o.d || 1), dy = 0.042, side = o.side || [-1, 1];
  for (let i = 0; i < n; i++) {
    const k = i - (n - 1) / 2, s = 1 - 0.3 * (k / ((n - 1) / 2 || 1)) ** 2 + (i > n - 3 ? -0.12 : 0), rr = rx * s, y = k * -dy;
    for (const sg of side) {
      const pts = []; for (let t = 0; t < 4; t++) { const th = Math.PI * (0.06 + 0.82 * t / 3), x = sg * rr * Math.sin(th), z = -rz * s * Math.cos(th); pts.push(crpAdd(c, crpAdd(crpAdd(crpMul(u, y - 0.035 * t / 4 * 1), crpMul(r, x)), crpMul(f, z)))); }
      crpTube(Z, o.M || Z.M, pts, 0.0095, 0.0065, col, 3);
    }
  }
  if (!o.noSternum) crpTube(Z, o.M || Z.M, [crpAdd(c, crpAdd(crpMul(u, ((n - 1) / 2) * dy + 0.02), crpMul(f, rz * 0.92))), crpAdd(c, crpAdd(crpMul(u, -((n - 1) / 2) * dy - 0.02), crpMul(f, rz * 0.92)))], 0.013, 0.01, crpShade(col, 1.05), 3);
}
function crpSpine(Z, pts, col) {   // colonna vertebrale: vertebre a coppie di anelli di raggio alterno
  const n = 9, path = [], rad = []; for (let i = 0; i < n; i++) { const t = i / (n - 1), seg = pts.length - 1, k = Math.min(seg - 1, Math.floor(t * seg)), lt = t * seg - k; path.push(crpLerp(pts[k], pts[k + 1], lt)); rad.push(i % 2 ? 0.011 : 0.017); }
  crpTube(Z, Z.M, path, rad, 0, col, 4);
}
function crpPelvisBone(Z, c, u, f, col) {   // bacino: due ali iliache e sacro
  const r = crpCross(u, f), ax = [r, u, f];
  for (const s of [-1, 1]) crpEll(Z, Z.M, crpAdd(c, crpAdd(crpMul(r, s * 0.085), crpMul(u, 0.012))), [0.07, 0.05, 0.035], col, 5, [crpNorm(crpAdd(r, crpMul(f, s * 0.35))), u, f]);
  crpEll(Z, Z.M, crpAdd(c, crpMul(f, -0.035)), [0.04, 0.05, 0.02], crpShade(col, 0.9), 5, ax);
}
function crpHand(Z, p, dir, col, o, bone) {   // mano: palmo e dita (ossa o carne)
  if (Z.q > 1) return crpHandHD(Z, p, dir, col, o, bone);
  const d = crpNorm(dir), ref = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], l = crpNorm(crpCross(d, ref)), sp = o && o.fist ? 0.3 : 1;
  crpEll(Z, Z.M, crpAdd(p, crpMul(d, 0.045)), [0.036, 0.022, 0.05], col, 4, [l, crpCross(l, d), d]);
  const nf = bone ? 3 : 4; for (let i = 0; i < nf; i++) { const k = (i - (nf - 1) / 2) * 0.026 * sp, lc = 0.065 - Math.abs(i - (nf - 1) / 2) * 0.008; crpTube(Z, Z.M, [crpAdd(p, crpAdd(crpMul(d, 0.085), crpMul(l, k))), crpAdd(p, crpAdd(crpMul(d, 0.085 + lc), crpAdd(crpMul(l, k * (1.4 + 0.4 * (o && o.spread || 0))), [0, o && o.curl ? -0.025 : 0.0, 0])))], 0.0085, 0.0055, col, 3); }
}
function crpFoot(Z, p, dir, col, bone, shoe) {   // piede: tallone e dita; con la scarpa e piu largo
  if (Z.q > 1) return crpFootHD(Z, p, dir, col, bone, shoe);
  const d = crpNorm(dir), ref = [0, 1, 0], l = crpNorm(crpCross(d, ref)), v = crpCross(l, d);
  if (shoe) { crpEll(Z, Z.M, crpAdd(p, crpMul(d, 0.08)), [0.045, 0.04, 0.13], shoe, 5, [l, v, d]); return; }
  crpEll(Z, Z.M, crpAdd(p, crpMul(d, 0.06)), [0.036, 0.024, 0.085], col, 4, [l, v, d]);
  if (bone) for (let i = 0; i < 3; i++) crpTube(Z, Z.M, [crpAdd(p, crpAdd(crpMul(d, 0.12), crpMul(l, (i - 1) * 0.02))), crpAdd(p, crpAdd(crpMul(d, 0.19 - Math.abs(i - 1) * 0.02), crpMul(l, (i - 1) * 0.025)))], 0.008, 0.005, col, 3);
}
// arto a due segmenti A-B-C: ossa (sottili, con nodo al gomito/ginocchio) oppure carne (affusolata, con indumento fino a un certo punto)
function crpLimb(Z, A, B, C, o) {
  const R = Z.R;
  if (o.bone) {
    if (Z.q > 1) { crpBoneLimbHD(Z, A, B, C, o.col, o.r0, o.r1); return; }
    crpTube(Z, Z.M, [A, B], o.r0, o.r1, o.col, 4); crpTube(Z, Z.M, [B, C], o.r1 * 0.9, o.r1 * 0.7, crpShade(o.col, 0.95), 4);
    crpEll(Z, Z.M, B, [o.r1 * 1.9, o.r1 * 1.7, o.r1 * 1.9], crpShade(o.col, 1.04), 4);
    return;
  }
  const skin = o.skin, cl = o.cloth;
  crpTube(Z, Z.M, [A, B], o.r0, o.r1, cl && o.clUp ? cl : skin, 5, true); crpTube(Z, Z.M, [B, C], o.r1 * 0.98, o.r2, cl && o.clLo ? cl : skin, 5, true);
  crpEll(Z, Z.M, B, [o.r1 * 1.05, o.r1 * 1.05, o.r1 * 1.05], cl && o.clUp ? cl : skin, 5);
  if (o.bareBone) crpTube(Z, Z.M, [crpLerp(B, C, 0.4), crpLerp(B, C, 0.85)], o.r2 * 0.55, o.r2 * 0.4, o.boneCol || [0.6, 0.54, 0.42], 3);   // tibia/radio che affiora
}

// ---------------------------------------------------------------------------------------------------------------------
// Pose (metri; x di lato, y in alto, z in fuori dal muro; pavimento a y=0). hf = verso in cui guarda il viso, face = verso del petto
// ---------------------------------------------------------------------------------------------------------------------
const CRP_POSE = {
  sitA: () => ({ pelvis: [0, .10, .24], neck: [0, .74, .14], head: [.01, .88, .18], hf: [0, -.45, 1], face: [0, 0, 1], shL: [-.19, .66, .15], shR: [.19, .66, .15], elL: [-.25, .44, .22], elR: [.25, .42, .24], haL: [-.20, .21, .44], haR: [.30, .13, .50],
    hipL: [-.10, .10, .24], hipR: [.10, .10, .24], knL: [-.14, .37, .63], knR: [.16, .31, .67], anL: [-.17, .05, .92], anR: [.20, .05, .95], fd: [0, 0, 1] }),
  sitB: () => ({ pelvis: [0, .09, .20], neck: [0, .70, .10], head: [.01, .80, .20], hf: [0, -.85, .55], face: [0, 0, 1], shL: [-.19, .62, .11], shR: [.19, .62, .11], elL: [-.23, .40, .17], elR: [.27, .46, .10], haL: [-.18, .13, .38], haR: [.30, .74, .09],
    hipL: [-.10, .09, .20], hipR: [.10, .09, .20], knL: [-.13, .10, .64], knR: [.15, .13, .62], anL: [-.15, .05, 1.04], anR: [.20, .06, 1.0], fd: [.12, .5, 1] }),
  lie: () => ({ pelvis: [-.06, .09, .32], neck: [-.62, .09, .30], head: [-.78, .10, .31], hf: [0, 1, .1], face: [0, 1, 0], shL: [-.52, .09, .14], shR: [-.52, .09, .48], elL: [-.34, .06, .10], elR: [-.30, .07, .64], haL: [-.10, .05, .09], haR: [-.05, .05, .66],
    hipL: [-.04, .09, .22], hipR: [-.04, .09, .42], knL: [.36, .14, .20], knR: [.39, .09, .44], anL: [.76, .05, .22], anR: [.72, .07, .52], fd: [.3, 1, 0] }),
  slump: () => ({ pelvis: [.02, .10, .26], neck: [.24, .64, .16], head: [.34, .76, .18], hf: [.5, -.2, .85], face: [.25, 0, 1], shL: [.06, .71, .16], shR: [.42, .57, .16], elL: [0, .48, .30], elR: [.44, .36, .22], haL: [.06, .24, .50], haR: [.48, .13, .38],
    hipL: [-.08, .10, .26], hipR: [.12, .10, .26], knL: [-.14, .30, .66], knR: [.2, .10, .70], anL: [-.12, .05, .95], anR: [.30, .05, 1.12], fd: [0, 0, 1] }),
  kneel: () => ({ pelvis: [0, .26, .76], neck: [0, .40, .20], head: [0, .16, .13], hf: [0, -1, -.1], face: [0, -1, -.3], shL: [-.19, .38, .22], shR: [.19, .38, .22], elL: [-.21, .18, .15], elR: [.21, .18, .15], haL: [-.20, .06, .20], haR: [.20, .06, .21],
    hipL: [-.09, .26, .76], hipR: [.09, .26, .76], knL: [-.12, .07, .44], knR: [.12, .07, .44], anL: [-.12, .06, .88], anR: [.12, .06, .88], fd: [0, .3, 1] }),
  crawl: () => ({ pelvis: [0, .10, .86], neck: [0, .09, .30], head: [.02, .10, .16], hf: [.9, -.3, .1], face: [0, -1, 0], shL: [-.20, .09, .32], shR: [.20, .09, .32], elL: [-.25, .07, .20], elR: [.27, .07, .17], haL: [-.20, .05, .26], haR: [.24, .05, .24],
    hipL: [-.09, .09, .88], hipR: [.09, .09, .88], knL: [-.15, .09, 1.28], knR: [.18, .10, 1.22], anL: [-.12, .26, 1.44], anR: [.2, .08, 1.5], fd: [0, 1, .2] })
};
const CRP_POSE_W = [['sitA', 22], ['sitB', 18], ['lie', 16], ['slump', 16], ['kneel', 12], ['crawl', 16]];

// ---------------------------------------------------------------------------------------------------------------------
// Pezzi comuni: sangue, ossa sparse, indumenti, moncherini
// ---------------------------------------------------------------------------------------------------------------------
function crpDisc(Z, M, c, rx, rz, col, y, seg) {   // macchia piatta dal contorno irregolare (ventaglio dal centro)
  seg = Math.round((seg || 9) * (Z.q || 1)); const q0 = crpQ(Z, [c[0], y, c[1]]), ci = hwPush(M, Z.T, q0[0], q0[1], q0[2], col), fr = x => x - Math.floor(x);
  for (let j = 0; j < seg; j++) { const a = 6.2831853 * j / seg, k = 0.78 + 0.42 * fr(Math.sin(Math.floor(j * 9 / seg) * 12.9898 + c[0] * 78.233 + c[1] * 37.719 + rx * 91.3) * 43758.5453), q = crpQ(Z, [c[0] + Math.cos(a) * rx * k, y, c[1] + Math.sin(a) * rz * k]); hwPush(M, Z.T, q[0], q[1], q[2], col); }
  for (let j = 0; j < seg; j++) M.i.push(ci, ci + 1 + j, ci + 1 + (j + 1) % seg);
}
function crpPool(Z, c, rx, rz, col) {   // pozza lucida: tre macchie sovrapposte, mai un cerchio perfetto
  const R = Z.R;
  for (let i = 0; i < 3; i++) crpDisc(Z, Z.W, [c[0] + (R() - .5) * rx * .6, c[1] + (R() - .5) * rz * .6], rx * (0.6 + R() * .4), rz * (0.6 + R() * .4), crpTint(col, R, .18), 0.004 + i * 0.0009, 9);
}
function crpStump(Z, p, dir, r, bone, wet) {   // moncherino: carne viva e osso che sporge
  const d = crpNorm(dir);
  crpEll(Z, Z.W, p, [r * 1.12, r * 1.12, r * 1.12], wet, 6);
  crpTube(Z, Z.M, [crpAdd(p, crpMul(d, 0.0)), crpAdd(p, crpMul(d, 0.045))], r * 0.42, r * 0.34, bone, 4, true);
}
function crpScatter(Z, base, n, col, ex) {   // ossa sparse: pezzi di osso lunghi, vertebre, frammenti di costola, denti
  const R = Z.R;
  for (let i = 0; i < n; i++) {
    const x = base[0] + (R() - .5) * 0.9, z = Math.max(0.14, base[1] + (R() - .5) * 0.7), a = R() * 6.28, l = 0.07 + R() * 0.2, k = R();
    if (k < .55) { const A = [x, 0.016, z], B = [x + Math.cos(a) * l, 0.016, z + Math.sin(a) * l]; crpTube(Z, Z.M, [A, B], 0.011, 0.01, crpTint(col, R, .12), 4, true); }
    else if (k < .8) crpEll(Z, Z.M, [x, 0.014, z], [0.02, 0.014, 0.02], crpShade(col, .9), 4);
    else crpTube(Z, Z.M, [[x, 0.012, z], [x + Math.cos(a) * l * .6, 0.03, z + Math.sin(a) * l * .6], [x + Math.cos(a + .8) * l, 0.012, z + Math.sin(a + .8) * l]], 0.008, 0.005, col, 3);
  }
  if (ex) for (let i = 0; i < ex; i++) crpEll(Z, Z.M, [base[0] + (R() - .5) * .8, 0.01, Math.max(.12, base[1] + (R() - .5) * .6)], [0.007, 0.007, 0.011], [.7, .65, .5], 3);   // denti caduti
}
function crpCloth(Z, c, r, col, ax, seg) { crpEll(Z, Z.M, c, r, col, seg || 5, ax); }
function crpShackle(Z, p, dir, col) {   // anello di ferro al polso o alla caviglia
  const d = crpNorm(dir), ref = Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0], u = crpNorm(crpCross(d, ref)), v = crpCross(d, u), pts = [];
  for (let i = 0; i <= 8; i++) { const a = 6.2832 * i / 8; pts.push(crpAdd(p, crpAdd(crpMul(u, Math.cos(a) * 0.036), crpMul(v, Math.sin(a) * 0.036)))); }
  crpTube(Z, Z.M, pts, 0.0085, 0.0085, col, 4);
}

// ---------------------------------------------------------------------------------------------------------------------
// Il cadavere: tipo 'bone' (scheletro), 'rot' (decomposizione), 'fresh' (mutilato, recente)
// ---------------------------------------------------------------------------------------------------------------------
function crpBody(Z, kind, poseName) {
  Z.t0 = (Z.M.i.length + Z.W.i.length) / 3; if (!Z.R2) Z.R2 = hwRng(0x9E3779B9);
  const R = Z.R, P = CRP_POSE[poseName](), K = 0.94 + R() * 0.14, wd = 0.92 + R() * 0.18;   // proporzioni diverse da uomo a uomo
  const J = {}; for (const k in P) J[k] = (Array.isArray(P[k]) && k !== 'hf' && k !== 'face' && k !== 'fd') ? [P[k][0] * wd * K, P[k][1] * K, P[k][2] * K] : P[k];
  const u = crpNorm(crpSub(J.neck, J.pelvis)), f = crpNorm(crpSub(P.face, crpMul(u, crpDot(P.face, u)))), r = crpCross(u, f);
  const cc = crpLerp(J.neck, J.pelvis, 0.30), bc = crpLerp(J.neck, J.pelvis, 0.68), up = crpNorm(crpSub(J.head, J.neck));
  const ax = [r, u, f], isBone = kind === 'bone', isRot = kind === 'rot', fresh = kind === 'fresh';
  const lying = poseName === 'lie' || poseName === 'crawl', handDir = (a, b) => crpNorm(crpSub(b, a));
  // --- colori
  const boneC = crpTint(R() < .5 ? [.67, .61, .47] : R() < .6 ? [.58, .48, .32] : [.45, .38, .27], R, .1);
  const skinC = isRot ? (R() < .45 ? [.36, .41, .28] : R() < .6 ? [.31, .23, .16] : [.40, .35, .37]) : [.64, .49, .43], skin = crpTint(skinC, R, .1);
  const wet = [.30, .02, .03], wetD = [.16, .01, .02], muscle = [.46, .08, .09], gut = [.58, .24, .28], gutD = [.38, .13, .22];
  const clothP = [[.18, .20, .25], [.30, .22, .15], [.24, .11, .11], [.20, .25, .18], [.34, .31, .26], [.12, .13, .15]], cloth = crpTint(clothP[(R() * clothP.length) | 0], R, .15);
  const hairC = [[.05, .035, .03], [.2, .12, .06], [.36, .27, .14], [.45, .44, .42], [.1, .06, .04]][(R() * 5) | 0];
  const hasBoots = R() < (isBone ? .35 : .6), boot = [.1, .07, .05];
  // --- mutilazioni (cadavere fresco) e perdite (scheletro, decomposizione)
  const cut = { armL: false, armR: false, legL: false, legR: false, head: false, gut: false, claw: false, face: false, chest: false };
  if (fresh) { const k = 1 + ((R() * 2.4) | 0), opts = ['armL', 'armR', 'legL', 'legR', 'head', 'gut', 'gut', 'claw', 'face', 'chest']; for (let i = 0; i < k; i++) cut[opts[(R() * opts.length) | 0]] = true; if (cut.head && cut.face) cut.face = false; }
  else if (R() < .4) cut[['armL', 'armR', 'legL', 'legR'][(R() * 4) | 0]] = true;
  if (isBone && R() < .2) cut.head = true;
  // --- testa
  const skullO = { bone: boneC, scale: 0.96 + R() * 0.1, jaw: Math.min(1, R() * 1.1), noJaw: isBone && R() < .12 };
  if (isRot && R() < .55) Object.assign(skullO, { patch: crpShade(skin, .85), tuft: R() < .6 ? hairC : null, jaw: .6 + R() * .4 });
  else if (!isBone) Object.assign(skullO, { fleshy: true, skin: crpShade(skin, isRot ? .95 : 1.02), hair: R() < (isRot ? .55 : .9) ? hairC : null, long: R() < .35, sunken: isRot, shut: fresh && R() < .25, mouth: isRot ? [.05, .03, .02] : [.2, .03, .04], jaw: fresh ? .25 + R() * .6 : .5 + R() * .5, wound: wet });
  skullO.iris = [[.3, .2, .1], [.25, .35, .5], [.3, .38, .25], [.4, .4, .42]][(R() * 4) | 0]; skullO.fresh = fresh;
  const shirt = fresh ? R() < .8 : isRot ? R() < .35 : false;
  let headP = J.head, headFace = P.hf, headUp = up;
  if (cut.head) { headP = [J.head[0] + (R() < .5 ? -1 : 1) * (.3 + R() * .2), 0.1, Math.max(.2, J.head[2] + .25 + R() * .3)]; headFace = [R() - .5, .15 + R() * .6, R() - .5]; headUp = [R() - .5, .2, R() - .5]; }
  const X = { J, P, u, f, r, cc, bc, up, ax, cut, isBone, isRot, fresh, skin, cloth, boneC, wet, wetD, muscle, gut, gutD, hairC, shirt, clothLegs: !isBone, adv: false, w: wd };
  crpSkull(Z, headP, headUp, headFace, skullO);
  if (cut.head) {   // collo mozzato: moncherino con la vertebra, sangue
    if (!isBone) { crpStump(Z, J.neck, up, 0.05, boneC, wet); crpPool(Z, [J.neck[0], J.neck[2]], 0.3, 0.26, wet); crpPool(Z, [headP[0], headP[2]], 0.12, 0.1, wetD); }
  }
  // --- tronco e bacino
  if (isBone) {
    if (Z.q > 1) crpSkeletonTorso(Z, X); else {
    const spineMid = crpAdd(crpLerp(J.neck, J.pelvis, .5), crpMul(f, -0.02)); crpSpine(Z, [J.neck, spineMid, J.pelvis], boneC);
    const side = cut.chest ? [R() < .5 ? -1 : 1] : [-1, 1];
    crpRibcage(Z, cc, u, f, boneC, 5, { side });
    crpPelvisBone(Z, J.pelvis, u, f, boneC);
    crpTube(Z, Z.M, [crpLerp(J.neck, J.shL, 0), J.shL], 0.011, 0.01, boneC, 4); crpTube(Z, Z.M, [J.neck, J.shR], 0.011, 0.01, boneC, 4);   // clavicole
    }
    if (R() < .5) { crpTube(Z, Z.M, [crpAdd(J.neck, [0, -0.02, 0]), crpAdd(bc, crpMul(f, 0.02))], 0.006, 0.005, boneC, 3); }
    // (niente brandelli sul petto: restano solo le ossa)
  } else {
    const adv = isRot && R() < .6;   // decomposizione avanzata: sotto restano ossa e brandelli di pelle secca
    if (adv) {
      X.adv = true; if (Z.q > 1) crpSkeletonTorso(Z, X); else { crpSpine(Z, [J.neck, crpAdd(crpLerp(J.neck, J.pelvis, .5), crpMul(f, -0.02)), J.pelvis], boneC); crpRibcage(Z, cc, u, f, boneC, 5, {}); crpPelvisBone(Z, J.pelvis, u, f, boneC); }
      crpEll(Z, Z.W, crpAdd(bc, crpMul(f, .02)), [.09, .07, .05], [.1, .05, .04], 5, ax);   // cavita scura dove c'era il ventre
      for (let i = 0; i < 3; i++) crpEll(Z, Z.M, crpAdd(crpAdd(cc, crpMul(f, .085)), crpAdd(crpMul(r, (R() - .5) * .22), crpMul(u, (R() - .5) * .28))), [.045, .038, .014], crpTint([.30, .32, .22], R, .2), 4, ax);   // lembi di pelle
      crpEll(Z, Z.M, crpAdd(J.pelvis, crpMul(f, .03)), [.12, .07, .06], R() < .6 ? crpShade(cloth, .8) : crpShade(skin, .85), 5, ax);   // resti dei pantaloni o della pelle sul bacino
      crpTube(Z, Z.M, [J.neck, crpAdd(J.neck, crpMul(up, .06))], .014, .013, boneC, 4);
    } else {
    crpEll(Z, Z.M, cc, [.155, .2, .1], isRot ? skin : (shirt ? cloth : skin), 6, ax);          // petto
    crpEll(Z, Z.M, bc, [.135, .13, .095 * (isRot ? 1.4 : 1)], isRot ? crpShade(skin, .92) : (cut.gut ? crpShade(skin, 1) : cloth), 6, ax);   // pancia (gonfia nei corpi in decomposizione)
    crpEll(Z, Z.M, J.pelvis, [.15, .1, .1], fresh || R() < .7 ? crpShade(cloth, .9) : skin, 6, ax);   // bacino
    crpTube(Z, Z.M, [J.neck, crpAdd(J.neck, crpMul(up, .05))], .05, .045, skin, 5, true);
    for (const s of [-1, 1]) crpEll(Z, Z.M, crpAdd(cc, crpAdd(crpMul(r, s * .17), crpMul(u, .15))), [.06, .05, .06], isRot ? skin : cloth, 4);   // spalle
    if (isRot) {   // costole che affiorano da un lato, chiazze scure, un buco
      crpRibcage(Z, crpAdd(cc, crpMul(f, 0.0)), u, f, boneC, 4, { side: [R() < .5 ? -1 : 1], w: 1.12, d: 1.2, noSternum: true });
      crpEll(Z, Z.W, crpAdd(bc, crpAdd(crpMul(f, .1), crpMul(r, (R() - .5) * .1))), [.06, .05, .02], [.1, .07, .03], 7, ax);
      for (let i = 0; i < 4; i++) crpEll(Z, Z.M, crpAdd(cc, crpAdd(crpMul(f, .1), crpAdd(crpMul(r, (R() - .5) * .22), crpMul(u, (R() - .5) * .28)))), [.035, .025, .012], crpTint([.22, .28, .16], R, .3), 4, ax);
    }
    }
    if (cut.gut) {   // ventre aperto: cavita rossa e viscere che si riversano a terra
      const mouth = crpAdd(bc, crpMul(f, .088)); crpEll(Z, Z.W, mouth, [.085, .075, .02], wetD, 8, ax); crpEll(Z, Z.W, crpAdd(mouth, crpMul(f, .012)), [.07, .06, .02], muscle, 8, ax);
      const gx = mouth[0], base = lying ? [J.pelvis[0] + (R() - .5) * .3, J.pelvis[2] + .26] : [J.pelvis[0] + (R() - .5) * .3, J.pelvis[2] + .26];
      for (let i = 0; i < 4; i++) { const pts = [], bx = gx + (R() - .5) * .08, bz = base[1] + (R() - .5) * .1, a = R() * 6.28, ln = .24 + R() * .2; for (let k = 0; k < 7; k++) { const t = k / 6; pts.push([bx + Math.cos(a) * ln * t + Math.sin(t * 11 + i) * .045, .028 + .014 * Math.sin(t * 9 + i * 2) * (1 - t * .3), bz + Math.sin(a) * ln * t + Math.cos(t * 9 + i) * .045]); } crpTube(Z, Z.W, pts, .026, .02, i % 2 ? gut : gutD, 4); }
      crpPool(Z, [gx, base[1]], .34, .3, wet);
    }
    if (cut.chest && fresh) { const m = crpAdd(cc, crpMul(f, .09)); crpEll(Z, Z.W, m, [.09, .12, .022], wetD, 8, ax); crpRibcage(Z, cc, u, f, crpShade([.8, .74, .66], 1), 5, { side: [-1, 1], w: .95, d: 1.02, droop: 1, noSternum: true }); crpEll(Z, Z.W, crpAdd(m, crpMul(f, .014)), [.06, .08, .018], muscle, 8, ax); }
    if (cut.claw) for (let i = 0; i < 3; i++) { const o = (i - 1) * .034, a = crpAdd(crpAdd(cc, crpMul(f, .105)), crpAdd(crpMul(r, o - .06), crpMul(u, .1))), b = crpAdd(crpAdd(cc, crpMul(f, .1)), crpAdd(crpMul(r, o + .06), crpMul(u, -.13))); crpTube(Z, Z.W, [a, crpLerp(a, b, .5), b], .008, .005, wet, 3); }
    if (R() < (fresh ? .55 : .5)) {   // maglia strappata: lembi di stoffa su spalle e pancia (la pelle si vede attraverso)
      for (let i = 0; i < 2; i++) crpCloth(Z, crpAdd(bc, crpAdd(crpMul(r, (i ? 1 : -1) * .09), crpMul(u, -.07 + R() * .04))), [.05, .018, .06], crpShade(cloth, .9), ax, 4);
    }
  }
  // --- braccia
  const mkLimb = (name, A, B, C, side) => {
    const L = name.endsWith('L') ? 'L' : 'R', miss = cut['arm' + L];
    if (miss) {   // niente braccio: moncherino alla spalla e (se fresco) l'arto reciso poco piu in la
      if (isBone) { crpEll(Z, Z.M, A, [.02, .02, .02], boneC, 4); return; }
      crpStump(Z, A, crpSub(B, A), .036, boneC, wet); if (fresh) crpPool(Z, [A[0] + (R() - .5) * .1, A[2] + .08], .14, .12, wet);
      const ox = (R() - .5) * .8, oz = Math.max(.25, A[2] + .35 + R() * .3), a = R() * 6.28, A2 = [ox, .04, oz], B2 = [ox + Math.cos(a) * .27, .035, oz + Math.sin(a) * .27], C2 = [B2[0] + Math.cos(a + .5) * .25, .03, B2[2] + Math.sin(a + .5) * .25];
      if (fresh) { crpLimb(Z, A2, B2, C2, { skin, r0: .034, r1: .03, r2: .024, cloth: cloth, clUp: true }); crpStump(Z, A2, crpSub(A2, B2), .034, boneC, wet); crpHand(Z, C2, crpSub(C2, B2), skin, { curl: true }, false); crpPool(Z, [ox, oz], .13, .1, wet); }
      return;
    }
    const clothSleeve = !isBone && R() < (fresh ? .65 : .5);
    if (isBone) { crpLimb(Z, A, B, C, { bone: true, r0: .016, r1: .014, col: boneC }); crpHand(Z, C, handDir(B, C), boneC, { spread: R(), curl: R() < .5 }, true); }
    else {
      const o = { skin: isRot ? crpShade(skin, .92) : skin, r0: isRot ? .028 : .04, r1: isRot ? .022 : .033, r2: isRot ? .018 : .026, cloth, clUp: clothSleeve, clLo: false, bareBone: isRot && R() < .45, boneCol: boneC };
      crpLimb(Z, A, B, C, o); crpHand(Z, C, handDir(B, C), skin, { curl: true, fist: R() < .4 }, isRot && R() < .5);
      if (fresh && R() < .5) crpEll(Z, Z.W, crpLerp(B, C, .5), [.034, .022, .03], wet, 5);   // sangue sull'avambraccio
    }
    if (isBone && R() < .15) crpShackle(Z, C, handDir(B, C), [.2, .19, .2]);
  };
  mkLimb('armL', J.shL, J.elL, J.haL); mkLimb('armR', J.shR, J.elR, J.haR);
  // --- gambe
  const mkLeg = (L, H, Kn, An) => {
    const miss = cut['leg' + L];
    if (miss) {
      if (isBone) { crpLimb(Z, H, Kn, crpLerp(Kn, An, .55), { bone: true, r0: .02, r1: .017, col: boneC }); crpTube(Z, Z.M, [crpLerp(Kn, An, .45), crpLerp(Kn, An, .7)], .014, .012, boneC, 3); return; }
      const cutAt = R() < .5 ? Kn : crpLerp(H, Kn, .55);
      crpTube(Z, Z.M, [H, cutAt], isRot ? .05 : .07, isRot ? .042 : .055, fresh || R() < .6 ? cloth : skin, 5, true); crpStump(Z, cutAt, crpSub(cutAt, H), isRot ? .042 : .055, boneC, wet);
      if (fresh) { crpPool(Z, [cutAt[0], cutAt[2]], .26, .22, wet); const ox = (R() - .5) * .7, oz = Math.max(.3, An[2] + R() * .4); crpTube(Z, Z.M, [[ox, .06, oz], [ox + .3, .05, oz + .15 * (R() - .5)]], .055, .04, cloth, 5, true); crpStump(Z, [ox, .06, oz], [-1, 0, 0], .055, boneC, wet); crpFoot(Z, [ox + .55, .05, oz], [1, 0, 0], skin, false, hasBoots ? boot : null); }
      return;
    }
    if (isBone) { crpLimb(Z, H, Kn, An, { bone: true, r0: .021, r1: .017, col: boneC }); crpFoot(Z, An, P.fd, boneC, true, hasBoots ? boot : null); }
    else {
      const o = { skin: isRot ? crpShade(skin, .9) : skin, r0: isRot ? .05 : .072, r1: isRot ? .04 : .056, r2: isRot ? .028 : .04, cloth, clUp: true, clLo: R() < .5, bareBone: isRot && R() < .5, boneCol: boneC };
      crpLimb(Z, H, Kn, An, o); crpFoot(Z, An, P.fd, skin, false, hasBoots ? boot : null);
      if (fresh && R() < .45) crpEll(Z, Z.W, crpLerp(Kn, An, .4), [.045, .03, .04], wet, 5);
    }
  };
  mkLeg('L', J.hipL, J.knL, J.anL); mkLeg('R', J.hipR, J.knR, J.anR);
  // --- terreno: sangue, fluidi, ossa sparse, vermi
  if (fresh) {
    const bp = [J.pelvis[0] + (R() - .5) * .2, J.pelvis[2] + .06];
    crpPool(Z, bp, .3 + R() * .2, .26 + R() * .16, wet);
    if (poseName === 'crawl' || poseName === 'kneel') { const sm = []; for (let k = 0; k < 6; k++) sm.push([bp[0] + Math.sin(k) * .03, .005, 1.0 - k * .15]); crpTube(Z, Z.W, sm, .045, .06, wetD, 4); }   // striscia di sangue fino al muro
    crpPool(Z, [cc[0] + (R() - .5) * .2, cc[2] + .05], .22, .18, wetD);
  } else if (isRot) {
    crpPool(Z, [J.pelvis[0], J.pelvis[2] + .1], .3 + R() * .2, .25 + R() * .15, [.07, .09, .03]);
    for (let i = 0; i < 6; i++) { const a = R() * 6.28, d = .08 + R() * .26; crpEll(Z, Z.M, [bc[0] + Math.cos(a) * d, .008, bc[2] + Math.sin(a) * d * .8 + .12], [.012, .006, .006], [.82, .78, .6], 3); }   // vermi
    crpScatter(Z, [J.pelvis[0], J.pelvis[2] + .3], 2 + ((R() * 3) | 0), boneC, 0);
  } else {
    if (R() < .5) crpPool(Z, [J.pelvis[0], J.pelvis[2] + .08], .26, .2, [.09, .06, .04]);   // vecchia macchia secca
    crpScatter(Z, [J.pelvis[0], J.pelvis[2] + .35], 3 + ((R() * 4) | 0), boneC, (R() * 4) | 0);
    if (cut.head) crpEll(Z, Z.M, [headP[0] + .1, .02, headP[2] + .06], [.05 * .9, .026, .06], crpShade(boneC, .95), 5);   // la mandibola rotolata via
  }
  if (Z.q > 1) { crpDetail(Z, X); crpTopUp(Z, X, Z.minTris || 10800); }
}
function crpKindDummy() {}
function crpKind(R) { const v = R(); return v < .5 ? 'bone' : v < .76 ? 'rot' : 'fresh'; }
function crpPose(R) { let t = 0; for (const e of CRP_POSE_W) t += e[1]; let v = R() * t; for (const e of CRP_POSE_W) { v -= e[1]; if (v <= 0) return e[0]; } return 'sitA'; }

// =====================================================================================================================
// ALTA QUALITA (Z.q > 1): quello che si vede da vicino. Scheletro completo (24 vertebre, 12 paia di costole con cartilagini, sterno, scapole,
// clavicole, bacino, ossa lunghe con epifisi, ossa di mani e piedi, 32 denti), teste con orecchie, ciglia, labbra, occhi, capelli a ciocche,
// vestiti con colletto, bottoni, cintura, pieghe e lembi strappati, muscoli, vene, ferite con i bordi lacerati, viscere, vermi, mosche.
// Tutto con numeri casuali separati (Z.R2) cosi la posa e i colori restano quelli decisi dal seme.
// =====================================================================================================================
function crpSkullDetail(Z, at, ax, sc, bone, o) {   // teschio: arcate sopracciliari, archi zigomatici, fosse temporali, suture, rami della mandibola, 32 denti
  const dk = [0.05, 0.04, 0.03], bd = crpShade(bone, 0.94), ln = crpShade(bone, 0.55);
  for (const s of [-1, 1]) {
    crpEll(Z, Z.M, at(s * 0.032 * sc, 0.016 * sc, 0.088 * sc), [0.028 * sc, 0.009 * sc, 0.013 * sc], bd, 5, ax);   // arcata sopracciliare
    crpTube(Z, Z.M, [at(s * 0.05 * sc, -0.034 * sc, 0.075 * sc), at(s * 0.068 * sc, -0.03 * sc, 0.04 * sc), at(s * 0.076 * sc, -0.026 * sc, 0.0)], 0.0075, 0.006, bd, 3);   // arco zigomatico
    crpEll(Z, Z.M, at(s * 0.076 * sc, 0.002 * sc, 0.03 * sc), [0.005 * sc, 0.024 * sc, 0.03 * sc], crpShade(bone, 0.72), 4, ax);   // fossa temporale
    crpEll(Z, Z.M, at(s * 0.045 * sc, -0.005 * sc, -0.06 * sc), [0.016 * sc, 0.02 * sc, 0.02 * sc], bd, 4, ax);   // processo mastoideo
    crpTube(Z, Z.M, [at(s * 0.047 * sc, -0.1 * sc, 0.0), at(s * 0.05 * sc, -0.075 * sc, -0.012 * sc), at(s * 0.052 * sc, -0.045 * sc, -0.018 * sc)], 0.0075, 0.0065, bd, 3);   // ramo della mandibola
    crpTube(Z, Z.M, [at(s * 0.052 * sc, -0.048 * sc, 0.02 * sc), at(s * 0.045 * sc, -0.07 * sc, 0.068 * sc)], 0.0055, 0.005, bd, 3);   // arcata dentale
  }
  crpTube(Z, Z.M, [at(-0.04 * sc, -0.04 * sc, 0.1 * sc), at(0, -0.01 * sc, 0.108 * sc), at(0.04 * sc, -0.04 * sc, 0.1 * sc)], 0.0045, 0.0045, bd, 3);   // ponte del naso
  for (const [a0, a1] of [[[-0.072, 0.0, 0.02], [0.0, 0.09, 0.04]], [[0.072, 0.0, 0.02], [0.0, 0.09, 0.04]], [[-0.05, 0.03, -0.06], [0.0, 0.07, -0.085]]]) {   // suture del cranio
    const pts = []; for (let t = 0; t <= 6; t++) { const k = t / 6; pts.push(at((a0[0] + (a1[0] - a0[0]) * k) * sc, (a0[1] + (a1[1] - a0[1]) * k + Math.sin(k * 3.1) * 0.012) * sc, (a0[2] + (a1[2] - a0[2]) * k + (k > 0.5 ? 0.0 : 0.0)) * sc)); }
    crpTube(Z, Z.M, pts, 0.0017, 0.0017, ln, 3);
  }
  crpTeethHD(Z, at, ax, sc, bone, o.jaw || 0);
}
function crpTeethHD(Z, at, ax, sc, bone, op) {   // 16 denti sopra e 16 sotto, ciascuno col suo profilo: incisivi, canini, premolari, molari
  const tc = crpShade(bone, 1.14);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 16; i++) {
    const th = (i - 7.5) / 7.5 * 1.15, mol = Math.abs(i - 7.5) / 7.5, x = Math.sin(th) * 0.04 * sc, z = (0.1 - 0.052 * (1 - Math.cos(th))) * sc;
    const w = (0.0036 + 0.0035 * mol) * sc, h = (0.0068 - 0.0022 * mol) * sc;
    const y = row ? (-0.104 - op * 0.04) * sc : -0.088 * sc, zz = row ? z - op * 0.02 * sc : z;
    crpEll(Z, Z.M, at(x, y + (row ? h * 0.8 : -h * 0.8), zz), [w, h, 0.0032 * sc], tc, 2, ax);
  }
}
function crpSkeletonTorso(Z, X) {   // colonna (24 vertebre), 12 paia di costole con cartilagini, sterno, clavicole, scapole, bacino
  const { J, u, f, r, boneC: col } = X, R2 = Z.R2, ax = [r, u, f], bd = crpShade(col, 0.96), lt = crpShade(col, 1.06), wid = X.w || 1;
  const rx = j => (0.05 + 0.085 * Math.sin(Math.PI * (j - 0.4) / 12.6)) * wid, rz = j => 0.045 + 0.04 * Math.sin(Math.PI * (j - 0.4) / 12.6);
  const L = t => crpLerp(J.pelvis, J.neck, t), tj = j => 0.78 - (j - 1) / 11 * 0.56;
  const back = t => { if (t >= 0.2 && t <= 0.8) { const j = 1 + (0.78 - t) / 0.56 * 11; return -rz(Math.min(12, Math.max(1, j))) * 0.98; } return t < 0.2 ? -0.03 - 0.02 * (t / 0.2) : -0.045 + (1 - t) / 0.2 * 0.02; };
  const SP = t => crpAdd(L(t), crpMul(f, back(t)));
  for (let i = 0; i < 24; i++) {   // vertebre: 5 lombari, 12 toraciche, 7 cervicali
    const t = 0.04 + i / 23 * 0.94, p = SP(t), lum = i < 5, cer = i >= 17, rr = lum ? 0.025 : cer ? 0.0135 : 0.019 - (i - 5) * 0.0003;
    crpEll(Z, Z.M, p, [rr, lum ? 0.0125 : 0.0105, rr * 0.9], bd, 3, ax);
    crpTube(Z, Z.M, [crpAdd(p, crpMul(f, -rr * 0.8)), crpAdd(p, crpAdd(crpMul(f, -rr * 0.8 - (lum ? 0.038 : cer ? 0.025 : 0.045)), crpMul(u, lum ? 0 : -0.012)))], 0.0052, 0.0034, lt, 2);   // processo spinoso
    for (const s of [-1, 1]) crpTube(Z, Z.M, [crpAdd(p, crpMul(r, s * rr * 0.7)), crpAdd(p, crpAdd(crpMul(r, s * (rr + (cer ? 0.014 : 0.026))), crpMul(f, -0.012)))], 0.0048, 0.0034, bd, 2);   // processi trasversi
  }
  for (let j = 1; j <= 12; j++) for (const s of [-1, 1]) {   // costole
    const t = tj(j), axs = L(t), th1 = (j <= 7 ? 0.86 : j <= 10 ? 0.7 : 0.43) * Math.PI, pts = [];
    for (let k = 0; k <= 6; k++) { const th = th1 * k / 6; pts.push(crpAdd(axs, crpAdd(crpAdd(crpMul(r, s * rx(j) * Math.sin(th)), crpMul(f, -rz(j) * Math.cos(th))), crpMul(u, -0.045 * (th / Math.PI))))); }
    crpTube(Z, Z.M, pts, 0.0092 - j * 0.0003, 0.0062, k2(col, j), 3);
    if (j <= 7) { const e = pts[6]; crpTube(Z, Z.M, [e, crpAdd(L(t - 0.035 - (j - 1) * 0.004), crpAdd(crpMul(f, rz(j) * 0.95), crpMul(r, s * 0.016)))], 0.0058, 0.0048, crpShade(col, 1.14), 2); }   // cartilagine costale
  }
  function k2(c, j) { return crpShade(c, 0.94 + (j % 3) * 0.03); }
  const sa = crpAdd(L(0.78), crpMul(f, rz(1) * 0.95)), sb = crpAdd(L(0.40), crpMul(f, rz(7) * 0.95));   // sterno: manubrio, corpo, processo xifoideo
  crpEll(Z, Z.M, crpLerp(sa, sb, 0.04), [0.026, 0.026, 0.008], lt, 3, ax); crpTube(Z, Z.M, [crpLerp(sa, sb, 0.1), crpLerp(sa, sb, 0.84)], 0.012, 0.011, lt, 3); crpTube(Z, Z.M, [crpLerp(sa, sb, 0.84), crpAdd(sb, crpMul(u, -0.03))], 0.006, 0.002, lt, 2);
  for (const s of [-1, 1]) {   // clavicole (a S) e scapole
    const sh = s < 0 ? J.shL : J.shR, a0 = crpAdd(L(0.8), crpMul(f, rz(1) * 0.9)), a1 = crpAdd(crpLerp(a0, sh, 0.5), crpMul(f, 0.012)), a2 = crpAdd(crpLerp(a0, sh, 0.8), crpMul(f, -0.004));
    crpTube(Z, Z.M, [a0, a1, a2, sh], 0.0085, 0.0075, lt, 3);
    const sc0 = crpAdd(crpAdd(L(0.7), crpMul(f, -rz(3) - 0.012)), crpMul(r, s * 0.075));
    crpEll(Z, Z.M, sc0, [0.052, 0.058, 0.007], bd, 4, [crpNorm(crpAdd(r, crpMul(f, s * 0.35))), u, f]); crpTube(Z, Z.M, [crpAdd(sc0, crpMul(u, 0.012)), crpAdd(sc0, crpAdd(crpMul(r, s * 0.075), crpMul(u, 0.03)))], 0.006, 0.005, lt, 3);
  }
  crpPelvisHD(Z, X);
}
function crpPelvisHD(Z, X) {   // bacino: ali iliache, sacro, rami ischio-pubici, acetaboli, sinfisi
  const { J, u, f, r, boneC: col } = X, ax = [r, u, f], p = J.pelvis, bd = crpShade(col, 0.94);
  for (const s of [-1, 1]) {
    crpEll(Z, Z.M, crpAdd(p, crpAdd(crpMul(r, s * 0.088), crpMul(u, 0.018))), [0.072, 0.058, 0.03], col, 7, [crpNorm(crpAdd(r, crpMul(f, s * 0.38))), u, f]);
    crpEll(Z, Z.M, crpAdd(p, crpAdd(crpMul(r, s * 0.075), crpMul(u, -0.045))), [0.022, 0.03, 0.03], bd, 4, ax);   // cavita dell'anca
    crpTube(Z, Z.M, [crpAdd(p, crpAdd(crpMul(r, s * 0.075), crpAdd(crpMul(u, -0.058), crpMul(f, 0.01)))), crpAdd(p, crpAdd(crpMul(r, s * 0.04), crpAdd(crpMul(u, -0.085), crpMul(f, 0.035)))), crpAdd(p, crpAdd(crpMul(r, s * 0.012), crpAdd(crpMul(u, -0.07), crpMul(f, 0.045))))], 0.0085, 0.0065, bd, 3);   // ramo ischio-pubico
  }
  crpEll(Z, Z.M, crpAdd(p, crpMul(f, -0.04)), [0.04, 0.055, 0.02], bd, 5, ax); crpEll(Z, Z.M, crpAdd(p, crpAdd(crpMul(u, -0.07), crpMul(f, 0.048))), [0.016, 0.012, 0.012], bd, 3, ax);
}
function crpHandHD(Z, p, dir, col, o, bone) {   // mano: palmo (o carpo e metacarpi), cinque dita a tre falangi, unghie
  const d = crpNorm(dir), ref = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], l = crpNorm(crpCross(d, ref)), v = crpCross(l, d), ax = [l, v, d], R2 = Z.R2, curl = o && o.curl ? 0.55 : 0.12, sp = o && o.fist ? 0.3 : 1;
  if (bone) { for (let i = 0; i < 6; i++) crpEll(Z, Z.M, crpAdd(p, crpAdd(crpMul(d, 0.025 + (i > 2 ? 0.02 : 0)), crpMul(l, ((i % 3) - 1) * 0.016))), [0.0095, 0.007, 0.009], crpShade(col, 0.95), 3, ax); }
  else crpEll(Z, Z.M, crpAdd(p, crpMul(d, 0.05)), [0.037, 0.02, 0.054], col, 6, ax);
  for (let i = 0; i < 5; i++) {
    const k = (i - 2) * 0.0215 * sp, L = [0.045, 0.073, 0.082, 0.074, 0.058][i], th = i === 0 ? -0.8 : 0, base = crpAdd(p, crpAdd(crpMul(d, 0.085 - (i === 0 ? 0.03 : 0)), crpMul(l, k + (i === 0 ? -0.015 : 0))));
    const dd = crpNorm(crpAdd(d, crpMul(l, th * 0.5))), j1 = crpAdd(base, crpAdd(crpMul(dd, L * 0.42), crpMul(v, -curl * L * 0.12))), j2 = crpAdd(j1, crpAdd(crpMul(dd, L * 0.3), crpMul(v, -curl * L * 0.35))), tip = crpAdd(j2, crpAdd(crpMul(dd, L * 0.22), crpMul(v, -curl * L * 0.5)));
    if (bone) { crpTube(Z, Z.M, [crpAdd(p, crpMul(d, 0.045)), base], 0.0062, 0.0055, col, 2); crpTube(Z, Z.M, [base, j1, j2, tip], 0.0052, 0.0034, col, 2); crpEll(Z, Z.M, j1, [0.0063, 0.0063, 0.0063], crpShade(col, 1.05), 2); crpEll(Z, Z.M, j2, [0.0055, 0.0055, 0.0055], crpShade(col, 1.05), 2); }
    else { crpTube(Z, Z.M, [base, j1, j2, tip], 0.0092, 0.0058, col, 3); crpEll(Z, Z.M, tip, [0.0058, 0.0042, 0.0058], crpShade(col, 1.2), 2, ax); }
  }
}
function crpFootHD(Z, p, dir, col, bone, shoe) {   // piede: calcagno e astragalo, metatarsi, dita; con la scarpa: suola, tomaia, tacco, gambale e lacci
  const d = crpNorm(dir), l = crpNorm(crpCross(d, [0, 1, 0])), v = crpCross(l, d), ax = [l, v, d];
  if (shoe) {
    crpEll(Z, Z.M, crpAdd(p, crpMul(d, 0.08)), [0.046, 0.04, 0.125], shoe, 6, ax); crpEll(Z, Z.M, crpAdd(crpAdd(p, crpMul(d, 0.075)), crpMul(v, -0.036)), [0.049, 0.011, 0.133], crpShade(shoe, 0.55), 6, ax);   // tomaia e suola
    crpEll(Z, Z.M, crpAdd(crpAdd(p, crpMul(d, -0.018)), crpMul(v, -0.03)), [0.04, 0.016, 0.03], crpShade(shoe, 0.5), 4, ax); crpTube(Z, Z.M, [crpAdd(p, crpMul(v, 0.01)), crpAdd(p, crpMul(v, 0.1))], 0.036, 0.033, crpShade(shoe, 1.1), 4);   // tacco e gambale
    for (let i = 0; i < 4; i++) crpTube(Z, Z.M, [crpAdd(p, crpAdd(crpMul(d, 0.05 + i * 0.022), crpMul(l, -0.024))), crpAdd(p, crpAdd(crpMul(d, 0.05 + i * 0.022), crpMul(v, 0.034))), crpAdd(p, crpAdd(crpMul(d, 0.05 + i * 0.022), crpMul(l, 0.024)))], 0.0038, 0.0038, crpShade(shoe, 1.8), 2);   // lacci
    return;
  }
  crpEll(Z, Z.M, crpAdd(p, crpAdd(crpMul(d, -0.012), crpMul(v, -0.012))), [0.026, 0.024, 0.036], col, 4, ax); crpEll(Z, Z.M, crpAdd(p, crpMul(d, 0.04)), [0.028, 0.02, 0.036], crpShade(col, 0.96), 4, ax);
  for (let i = 0; i < 5; i++) {
    const k = (i - 2) * 0.0165, L = [0.045, 0.04, 0.036, 0.032, 0.028][i], b0 = crpAdd(p, crpAdd(crpMul(d, 0.06), crpMul(l, k))), b1 = crpAdd(b0, crpAdd(crpMul(d, 0.065), crpMul(l, k * 0.3))), b2 = crpAdd(b1, crpMul(d, L));
    crpTube(Z, Z.M, [b0, b1, b2], bone ? 0.0052 : 0.0075, bone ? 0.0036 : 0.0055, col, bone ? 2 : 3); if (!bone) crpEll(Z, Z.M, b2, [0.0052, 0.0036, 0.0052], crpShade(col, 1.2), 2, ax);
  }
}
function crpBoneLimbHD(Z, A, B, C, col, r0, r1) {   // osso lungo con epifisi; avambraccio e gamba hanno due ossa (radio/ulna, tibia/perone)
  const bd = crpShade(col, 0.97), lt = crpShade(col, 1.06), d1 = crpNorm(crpSub(B, A)), d2 = crpNorm(crpSub(C, B)), pr = crpNorm(crpCross(d2, [0, 1, 0.01])), up = crpNorm(crpCross(pr, d2));
  crpTube(Z, Z.M, [A, crpLerp(A, B, 0.5), B], r0, r1 * 0.9, col, 4);   // omero / femore
  crpEll(Z, Z.M, crpAdd(A, crpMul(d1, 0.008)), [r0 * 2.1, r0 * 1.9, r0 * 2.1], lt, 4); crpEll(Z, Z.M, crpAdd(B, crpMul(d1, -0.01)), [r1 * 1.7, r1 * 1.5, r1 * 1.9], lt, 4);   // epifisi
  crpEll(Z, Z.M, B, [r1 * 1.9, r1 * 1.7, r1 * 1.9], lt, 4);   // gomito / ginocchio
  const o1 = crpMul(pr, r1 * 1.1);
  crpTube(Z, Z.M, [crpAdd(B, o1), crpAdd(crpLerp(B, C, 0.5), crpMul(o1, 1.2)), crpAdd(C, o1)], r1 * 0.9, r1 * 0.7, col, 4);   // radio / tibia
  crpTube(Z, Z.M, [crpAdd(crpLerp(B, C, 0.08), crpMul(o1, -1.0)), crpAdd(crpLerp(B, C, 0.5), crpMul(o1, -1.3)), crpAdd(C, crpMul(o1, -0.9))], r1 * 0.6, r1 * 0.5, bd, 4);   // ulna / perone
  crpEll(Z, Z.M, crpAdd(C, o1), [r1 * 1.3, r1 * 1.2, r1 * 1.3], lt, 3); crpEll(Z, Z.M, crpAdd(C, crpMul(o1, -0.9)), [r1 * 1.1, r1 * 1.0, r1 * 1.1], lt, 3);   // polso / caviglia
  if (r0 > 0.019) crpEll(Z, Z.M, crpAdd(B, crpAdd(crpMul(d2, 0.012), crpMul(up, r1 * 1.8))), [0.016, 0.018, 0.009], lt, 4);   // rotula
}

function crpFleshHeadHD(Z, at, ax, sc, o) {   // testa viva o morta: orecchie, sopracciglia, labbra, palpebre, iride, narici, guance, mento, denti, lingua, ciocche di capelli
  const R2 = Z.R2, skin = o.skin, dk = [0.03, 0.02, 0.02], lipC = o.fresh ? [0.5, 0.26, 0.26] : [0.28, 0.2, 0.15];
  for (const s of [-1, 1]) {
    crpEll(Z, Z.M, at(s * 0.079 * sc, -0.012 * sc, -0.004 * sc), [0.011 * sc, 0.032 * sc, 0.021 * sc], crpShade(skin, 0.97), 6, ax);   // orecchio
    crpTube(Z, Z.M, [at(s * 0.083 * sc, 0.014 * sc, 0.008 * sc), at(s * 0.09 * sc, -0.004 * sc, -0.008 * sc), at(s * 0.085 * sc, -0.03 * sc, -0.002 * sc)], 0.005, 0.004, crpShade(skin, 0.9), 3);   // elice
    crpEll(Z, Z.M, at(s * 0.043 * sc, -0.054 * sc, 0.07 * sc), [0.03 * sc, 0.028 * sc, 0.022 * sc], crpShade(skin, 1.03), 5, ax);   // guancia
    crpEll(Z, Z.M, at(s * 0.014 * sc, -0.062 * sc, 0.108 * sc), [0.0075 * sc, 0.006 * sc, 0.006 * sc], dk, 3, ax);   // narice
    crpEll(Z, Z.M, at(s * 0.033 * sc, 0.0 * sc, 0.088 * sc), [0.021 * sc, 0.007 * sc, 0.011 * sc], crpShade(skin, 0.82), 5, ax);   // palpebra superiore
    crpEll(Z, Z.M, at(s * 0.033 * sc, -0.025 * sc, 0.086 * sc), [0.02 * sc, 0.006 * sc, 0.01 * sc], crpShade(skin, 0.88), 5, ax);   // palpebra inferiore
    if (!o.sunken && !o.shut) { crpEll(Z, Z.M, at(s * 0.033 * sc, -0.011 * sc, 0.097 * sc), [0.0078 * sc, 0.0078 * sc, 0.003 * sc], o.iris || [0.3, 0.2, 0.1], 4, ax); crpEll(Z, Z.M, at(s * 0.033 * sc, -0.011 * sc, 0.099 * sc), [0.0035 * sc, 0.0035 * sc, 0.0015 * sc], dk, 3, ax); }
    if (o.hair) crpTube(Z, Z.M, [at(s * 0.05 * sc, 0.014 * sc, 0.085 * sc), at(s * 0.03 * sc, 0.022 * sc, 0.1 * sc), at(s * 0.008 * sc, 0.016 * sc, 0.104 * sc)], 0.0052, 0.0034, o.hair, 3);   // sopracciglio
  }
  crpEll(Z, Z.M, at(0, -0.126 * sc, 0.066 * sc), [0.028 * sc, 0.02 * sc, 0.022 * sc], crpShade(skin, 1.0), 5, ax);   // mento
  crpEll(Z, Z.M, at(0, -0.082 * sc, 0.1 * sc), [0.027 * sc, 0.006 * sc, 0.011 * sc], lipC, 6, ax); crpEll(Z, Z.M, at(0, -0.097 * sc - (o.jaw || 0) * 0.04 * sc, 0.094 * sc), [0.024 * sc, 0.007 * sc, 0.011 * sc], lipC, 6, ax);   // labbra
  crpEll(Z, Z.M, at(0, -0.052 * sc, 0.112 * sc), [0.007 * sc, 0.01 * sc, 0.007 * sc], crpShade(skin, 1.1), 4, ax);   // punta del naso
  if ((o.jaw || 0) > 0.18) { crpTeethHD(Z, at, ax, sc, [0.8, 0.74, 0.58], o.jaw); if (o.jaw > 0.4) crpTube(Z, Z.M, [at(0, -0.098 * sc - o.jaw * 0.03 * sc, 0.03 * sc), at(0, -0.1 * sc - o.jaw * 0.034 * sc, 0.07 * sc), at(0, -0.104 * sc - o.jaw * 0.04 * sc, 0.1 * sc)], 0.014 * sc, 0.011 * sc, [0.45, 0.2, 0.22], 3); }   // denti e lingua
  if (o.hair) {   // capelli a ciocche sul cranio
    const N = Math.round((o.long ? 30 : 40) * (Z.hq || 1));   // piu ciocche quando la testa e in alta definizione
    for (let i = 0; i < N; i++) {
      const th = R2() * 6.283, ph = (0.12 + R2() * 0.5) * Math.PI, sn = Math.sin(ph), n = [sn * Math.cos(th), Math.cos(ph) * 0.9, sn * Math.sin(th)];
      if (n[2] > 0.25 && ph > 1.0) continue;
      const root = at(n[0] * 0.08 * sc, n[1] * 0.095 * sc, n[2] * 0.1 * sc), len = (o.long ? 0.13 : 0.045) * (0.7 + R2() * 0.6) * sc;
      crpTube(Z, Z.M, [root, crpAdd(root, [n[0] * 0.016 * sc, n[1] * 0.016 * sc - 0.004, n[2] * 0.016 * sc]), crpAdd(root, [n[0] * 0.024 * sc, -len * 0.7, n[2] * 0.024 * sc]), crpAdd(root, [n[0] * 0.02 * sc, -len, n[2] * 0.02 * sc])], 0.0062, 0.0014, crpTint(o.hair, R2, 0.12), 2);
    }
  }
}
function crpWound(Z, c, n, r, count, col) {   // ferita con i bordi lacerati: una corona di lembi di carne sollevati
  const R2 = Z.R2, nn = crpNorm(n), ref = Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], t1 = crpNorm(crpCross(nn, ref)), t2 = crpCross(nn, t1);
  for (let k = 0; k < count; k++) {
    const a = 6.2832 * k / count + R2() * 0.3, rr = r * (0.85 + R2() * 0.35), rad = crpAdd(crpMul(t1, Math.cos(a)), crpMul(t2, Math.sin(a))), b = crpAdd(c, crpMul(rad, rr));
    crpTube(Z, Z.W, [b, crpAdd(b, crpAdd(crpMul(nn, 0.011 + R2() * 0.01), crpMul(rad, 0.007)))], 0.0065, 0.0018, crpTint(col, R2, 0.2), 2, true);
  }
}
function crpDetail(Z, X) {
  const { J, P, u, f, r, cc, bc, up, ax, cut, isBone, isRot, fresh, skin, cloth, boneC, wet, wetD, muscle, gut, gutD } = X, R2 = Z.R2, tris = () => (Z.M.i.length + Z.W.i.length) / 3 - Z.t0;
  const lumps = (A, B, rad, n, col) => { for (let i = 0; i < n; i++) { const t = 0.22 + 0.5 * (i + 0.5) / n, pr = crpNorm(crpCross(crpSub(B, A), [0.3, 1, 0.2])), sd = (i % 2 ? 1 : -1) * rad * 0.5; crpEll(Z, Z.M, crpAdd(crpLerp(A, B, t), crpMul(pr, sd)), [rad, crpLen(crpSub(B, A)) * 0.2, rad * 0.9], col, 5, [crpNorm(crpCross(crpSub(B, A), pr)), crpNorm(crpSub(B, A)), pr]); } };
  if (!isBone) {
    // muscoli: ventri muscolari su braccia e gambe (dove ci sono ancora)
    const col = isRot ? crpShade(skin, 0.9) : crpShade(skin, 1.0), mus = isRot ? crpShade(skin, 0.8) : crpShade(muscle, 1.4);
    if (!cut.armL) lumps(J.shL, J.elL, 0.031, 2, col); if (!cut.armR) lumps(J.shR, J.elR, 0.031, 2, col);
    if (!cut.armL) lumps(J.elL, J.haL, 0.024, 2, col); if (!cut.armR) lumps(J.elR, J.haR, 0.024, 2, col);
    if (!cut.legL) { lumps(J.hipL, J.knL, 0.05, 2, X.clothLegs ? cloth : col); lumps(J.knL, J.anL, 0.036, 2, col); } if (!cut.legR) { lumps(J.hipR, J.knR, 0.05, 2, X.clothLegs ? cloth : col); lumps(J.knR, J.anR, 0.036, 2, col); }
    if (!X.shirt && !X.adv) for (const s of [-1, 1]) crpEll(Z, Z.M, crpAdd(cc, crpAdd(crpMul(r, s * 0.07), crpAdd(crpMul(f, 0.085), crpMul(u, 0.05)))), [0.058, 0.04, 0.026], col, 6, ax);   // pettorali (solo a petto nudo)
    // indumenti: colletto, bottoni, cintura, pieghe, lembi strappati sull'orlo
    if (X.shirt || X.clothLegs) {
      const cl = crpShade(cloth, 1.0), ring = (c0, rx, rz, n, rad, colr) => { const pts = []; for (let k = 0; k <= n; k++) { const a = 6.2832 * k / n * 0.92 + 0.25; pts.push(crpAdd(c0, crpAdd(crpMul(r, Math.cos(a) * rx), crpMul(f, Math.sin(a) * rz)))); } crpTube(Z, Z.M, pts, rad, rad, colr, 3); };
      ring(crpAdd(J.neck, crpMul(u, -0.02)), 0.052, 0.048, 9, 0.0085, crpShade(cl, 1.12));
      if (X.shirt) { for (let i = 0; i < 5; i++) crpEll(Z, Z.M, crpAdd(crpLerp(J.neck, J.pelvis, 0.12 + i * 0.12), crpMul(f, 0.108 - Math.abs(i - 2) * 0.004)), [0.0065, 0.0065, 0.0035], [0.75, 0.72, 0.62], 3, ax);
        for (let k = 0; k < 8; k++) { const a = (k / 7 - 0.5) * 2.2, p0 = crpAdd(crpLerp(J.neck, J.pelvis, 0.34), crpAdd(crpMul(r, Math.sin(a) * 0.13), crpMul(f, Math.cos(a) * 0.095))); crpTube(Z, Z.M, [crpAdd(p0, crpMul(u, 0.07)), p0, crpAdd(p0, crpMul(u, -0.08))], 0.0075, 0.0045, crpShade(cl, 0.85 + (k % 2) * 0.2), 2); }   // pieghe della stoffa
        for (let k = 0; k < 10; k++) { const a = k / 10 * 6.2832 + R2() * 0.4; crpEll(Z, Z.M, crpAdd(crpLerp(J.neck, J.pelvis, 0.8), crpAdd(crpMul(r, Math.cos(a) * 0.125), crpMul(f, Math.sin(a) * 0.1))), [0.03, 0.045, 0.01], crpShade(cl, 0.8 + R2() * 0.3), 5, [crpNorm(crpAdd(crpMul(r, -Math.sin(a)), crpMul(f, Math.cos(a)))), u, crpNorm(crpAdd(crpMul(r, Math.cos(a)), crpMul(f, Math.sin(a))))]); } }   // lembi dell'orlo
      if (X.clothLegs) { ring(crpAdd(J.pelvis, crpMul(u, 0.075)), 0.15, 0.1, 12, 0.009, crpShade(cl, 0.6)); crpEll(Z, Z.M, crpAdd(J.pelvis, crpAdd(crpMul(u, 0.075), crpMul(f, 0.1))), [0.02, 0.014, 0.006], [0.55, 0.5, 0.4], 4, ax);   // cintura con fibbia
        for (const [h, kn] of [[J.hipL, J.knL], [J.hipR, J.knR]]) crpTube(Z, Z.M, [crpAdd(h, [0, 0.05, 0.0]), crpLerp(h, kn, 0.5), kn], 0.0055, 0.0055, crpShade(cl, 0.7), 2); }   // cuciture
    }
  }
  if (isRot) {   // vene, vermi, mosche, lembi di pelle, muffa
    for (let i = 0; i < 12; i++) { const l = i % 4, A = [J.shL, J.shR, J.hipL, J.hipR][l], B = [J.elL, J.elR, J.knL, J.knR][l]; if (cut[['armL', 'armR', 'legL', 'legR'][l]]) continue; const o1 = crpMul(crpNorm(crpCross(crpSub(B, A), [0.2, 1, 0.3])), (R2() - 0.5) * 0.06); crpTube(Z, Z.M, [crpAdd(crpLerp(A, B, 0.15), o1), crpAdd(crpLerp(A, B, 0.4), crpMul(o1, 1.2)), crpAdd(crpLerp(A, B, 0.65), o1), crpAdd(crpLerp(A, B, 0.9), crpMul(o1, 0.8))], 0.0035, 0.0028, [0.2, 0.3, 0.34], 2); }
    for (let i = 0; i < 12; i++) { const a = R2() * 6.28, d = 0.05 + R2() * 0.3; crpEll(Z, Z.M, [bc[0] + Math.cos(a) * d, 0.012, bc[2] + 0.12 + Math.sin(a) * d * 0.8], [0.0125, 0.006, 0.0062], [0.85, 0.8, 0.62], 3); }
    for (let i = 0; i < 8; i++) { const p = [bc[0] + (R2() - 0.5) * 0.5, 0.05 + R2() * 0.3, bc[2] + 0.1 + R2() * 0.4]; crpEll(Z, Z.M, p, [0.0075, 0.0045, 0.0085], [0.03, 0.03, 0.03], 3); crpEll(Z, Z.M, crpAdd(p, [0.007, 0.004, 0]), [0.0085, 0.0008, 0.0055], [0.5, 0.5, 0.55], 3); crpEll(Z, Z.M, crpAdd(p, [-0.007, 0.004, 0]), [0.0085, 0.0008, 0.0055], [0.5, 0.5, 0.55], 3); }
    for (let i = 0; i < 6; i++) crpEll(Z, Z.M, crpAdd(crpLerp(J.neck, J.pelvis, R2()), crpAdd(crpMul(r, (R2() - 0.5) * 0.25), crpMul(f, 0.09))), [0.03, 0.022, 0.012], crpTint([0.3, 0.33, 0.22], R2, 0.2), 5, ax);
    for (let i = 0; i < 8; i++) crpEll(Z, Z.M, crpAdd(crpLerp(J.neck, J.pelvis, R2()), crpAdd(crpMul(r, (R2() - 0.5) * 0.28), crpMul(f, 0.1))), [0.014, 0.01, 0.007], [0.7, 0.75, 0.6], 4, ax);   // muffa
  }
  if (fresh) {   // ferite aperte, viscere, brandelli di carne, sangue che cola e schizzi
    if (cut.gut) crpWound(Z, crpAdd(bc, crpMul(f, 0.098)), f, 0.085, 16, muscle);
    if (cut.chest) crpWound(Z, crpAdd(cc, crpMul(f, 0.1)), f, 0.1, 14, muscle);
    if (cut.head) crpWound(Z, crpAdd(J.neck, crpMul(up, 0.01)), up, 0.045, 12, muscle);
    for (const [k, A, B] of [['armL', J.shL, J.elL], ['armR', J.shR, J.elR]]) if (cut[k]) crpWound(Z, A, crpSub(B, A), 0.036, 10, muscle);
    for (const [k, A, B] of [['legL', J.hipL, J.knL], ['legR', J.hipR, J.knR]]) if (cut[k]) crpWound(Z, crpLerp(A, B, 0.55), crpSub(B, A), 0.05, 12, muscle);
    for (let i = 0; i < 10; i++) { const p = [J.pelvis[0] + (R2() - 0.5) * 0.9, 0.02, Math.max(0.15, J.pelvis[2] + (R2() - 0.3) * 0.7)]; crpEll(Z, Z.W, p, [0.02 + R2() * 0.02, 0.014, 0.02 + R2() * 0.02], i % 2 ? gut : muscle, 4); }
    for (let i = 0; i < 8; i++) { const a = crpAdd(crpLerp(J.neck, J.pelvis, R2()), crpAdd(crpMul(r, (R2() - 0.5) * 0.3), crpMul(f, 0.1))); crpTube(Z, Z.W, [a, crpAdd(a, crpAdd(crpMul(u, -0.02), crpMul(f, 0.006))), crpAdd(a, crpAdd(crpMul(u, -0.05 - R2() * 0.05), crpMul(f, 0.008)))], 0.0045, 0.0022, wet, 2); }
    for (let i = 0; i < 24; i++) crpDisc(Z, Z.W, [J.pelvis[0] + (R2() - 0.5) * 1.1, Math.max(0.1, J.pelvis[2] + (R2() - 0.3) * 1.0)], 0.008 + R2() * 0.02, 0.008 + R2() * 0.02, wetD, 0.006, 6);
    for (let i = 0; i < 6; i++) { const a = [(R2() - 0.5) * 0.6, 0.02, Math.max(0.1, bc[2] + 0.2 + R2() * 0.4)]; crpEll(Z, Z.M, a, [0.011, 0.005, 0.012], [0.8, 0.78, 0.7], 3); }   // schegge d'osso e denti
  }
}
function crpTopUp(Z, X, target) {   // garantisce il dettaglio minimo: ragnatele e polvere (ossa), mosche, sangue e capelli sparsi (carne)
  const R2 = Z.R2, tris = () => (Z.M.i.length + Z.W.i.length) / 3 - Z.t0, { J, isBone, fresh } = X; let g = 0;
  while (tris() < target && g++ < 600) {
    const p = [J.pelvis[0] + (R2() - 0.5) * 1.0, 0.01 + R2() * 0.3, Math.max(0.14, J.pelvis[2] + (R2() - 0.4) * 0.8)];
    if (isBone) {
      if (g % 3 === 0) crpTube(Z, Z.M, [p, crpAdd(p, [(R2() - 0.5) * 0.2, 0.05 + R2() * 0.1, (R2() - 0.5) * 0.1]), crpAdd(p, [(R2() - 0.5) * 0.3, R2() * 0.1, (R2() - 0.5) * 0.2])], 0.0016, 0.0012, [0.72, 0.72, 0.7], 2);   // ragnatela
      else if (g % 3 === 1) crpDisc(Z, Z.M, [p[0], p[2]], 0.02 + R2() * 0.05, 0.02 + R2() * 0.05, [0.16, 0.14, 0.12], 0.003 + (g % 5) * 0.0004, 9);   // polvere
      else crpEll(Z, Z.M, [p[0], 0.011, p[2]], [0.008 + R2() * 0.01, 0.007, 0.008 + R2() * 0.01], crpShade(X.boneC, 0.9), 3);   // scheggia d'osso
    } else if (g % 3 === 0) { crpEll(Z, Z.M, p, [0.0075, 0.0045, 0.0085], [0.03, 0.03, 0.03], 3); crpEll(Z, Z.M, crpAdd(p, [0.007, 0.004, 0]), [0.0085, 0.0008, 0.0055], [0.5, 0.5, 0.55], 3); crpEll(Z, Z.M, crpAdd(p, [-0.007, 0.004, 0]), [0.0085, 0.0008, 0.0055], [0.5, 0.5, 0.55], 3); }
    else if (g % 3 === 1) crpDisc(Z, fresh ? Z.W : Z.M, [p[0], p[2]], 0.01 + R2() * 0.03, 0.01 + R2() * 0.03, fresh ? X.wetD : [0.08, 0.1, 0.04], 0.0045 + (g % 5) * 0.0004, 9);
    else crpTube(Z, Z.M, [p, crpAdd(p, [(R2() - 0.5) * 0.06, 0.004, (R2() - 0.5) * 0.06]), crpAdd(p, [(R2() - 0.5) * 0.1, 0.002, (R2() - 0.5) * 0.1])], 0.0022, 0.0012, X.hairC || [0.1, 0.07, 0.05], 2);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Gestore: i cadaveri sono tanti (uno sotto ogni scritta e simbolo) e ciascuno ha oltre 10.000 triangoli, quindi nascono solo quando ci si
// avvicina (entro 10 celle: oltre, la nebbia del piano li nasconde) e spariscono quando ci si allontana (oltre 13). Uno per fotogramma al massimo.
// ---------------------------------------------------------------------------------------------------------------------
const CRP_MAKE = 10 * 10, CRP_KEEP = 13 * 13, CRP_HEADQ = 1.9;   // CRP_HEADQ: la testa nasce con qualita x1,9 (= piu del triplo dei triangoli)
// Tre livelli di dettaglio in base alla distanza: 1 = LONTANO (oltre 8 celle) corpo semplice (~800 triangoli); 2 = MEDIO (da 8 a 5 celle) corpo completo come prima;
// 3 = VICINO (entro 5 celle) corpo completo con la testa ad altissima definizione (oltre il triplo dei triangoli). Un corpo gia nato passa da un livello all'altro
// quando ci si avvicina o ci si allontana (soglie di salita 8 e 5 celle, di discesa 9 e 6: niente scatti avanti e indietro).
function crpWant(dd, cur) {
  let l = cur || 1;
  if (l === 1 && dd < 64) l = 2; else if (l >= 2 && dd > 81) l = 1;
  if (l === 2 && dd < 25) l = 3; else if (l === 3 && dd > 36) l = 2;
  return l;
}
function crpDrop(d) { const g = HW.crpLive && HW.crpLive.get(d); if (!g) return; if (g.parent) g.parent.remove(g); for (const m of g.children) m.geometry.dispose(); HW.crpLive.delete(d); }
function crpClear() { if (HW.crpLive) { for (const g of HW.crpLive.values()) { if (g.parent) g.parent.remove(g); for (const m of g.children) m.geometry.dispose(); } HW.crpLive.clear(); } }
function crpSpawn(d, lod) {
  lod = lod || 3; crpDrop(d);
  if (!HW.cdm) {
    HW.cdm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide });
    HW.cwm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });   // sangue e carne viva: lucidi, e ben appoggiati al pavimento
  }
  const M = { p: [], c: [], i: [] }, W = { p: [], c: [], i: [] }, g = new THREE.Group();
  crpBody({ M, W, T: d.T, H0: d.H0, a0: d.a0, fl: d.fl, R: hwRng(d.seed), R2: hwRng(d.seed ^ 0x5bd1e995), q: lod > 1 ? 2 : 1, hq: lod > 2 ? CRP_HEADQ : 1, minTris: 10800 }, d.kind, d.pose);
  for (const [m, mat] of [[M, HW.cdm], [W, HW.cwm]]) {
    if (!m.i.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(m.c, 3)); geo.setIndex(m.i); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, mat));
  }
  g.userData.lod = lod;
  HW.cg.add(g); HW.crpLive.set(d, g);
}
function t3Corpses(px, py) {
  const defs = HW.crp; if (!defs || !HW.cg) return;
  const live = HW.crpLive || (HW.crpLive = new Map());
  let up = null, upD = 1e9, upL = 0, down = null, downL = 0;
  for (const [d, g] of live) {
    const dx = d.wx - px, dy = d.wy - py, dd = dx * dx + dy * dy;
    if (dd > CRP_KEEP) { crpDrop(d); continue; }
    const w = crpWant(dd, g.userData.lod);
    if (w > g.userData.lod && dd < upD) { upD = dd; up = d; upL = w; }   // da migliorare: il piu vicino
    else if (w < g.userData.lod) { down = d; downL = w; }                // da alleggerire: si e allontanato
  }
  let best = null, bd = CRP_MAKE;
  for (const d of defs) { if (live.has(d)) continue; const dx = d.wx - px, dy = d.wy - py, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = d; } }
  // una sola costruzione per fotogramma: prima quello piu vicino (nuovo o da migliorare), poi, se non c'e altro, un corpo da alleggerire
  if (best && (!up || bd < upD)) crpSpawn(best, crpWant(bd, 0));
  else if (up) crpSpawn(up, upL);
  else if (down) crpSpawn(down, downL);
}

// Metto tutto insieme per l'intero piano; il risultato resta in cache finche non si cambia piano (le ricostruzioni della porta lo riusano).
function hwDecor(root, hw) {
  for (const f of hw.flame) T3.torchMats.push(f);   // le fiamme animate (T3.torchMats si azzera a ogni t3Build)
  const key = W1.ver + '|' + N + '|' + torches.length + '|' + rooms.length;
  if (HW.grp && HW.key === key) { root.add(HW.grp); return; }
  const grp = new THREE.Group(), DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], occ = new Uint8Array(N * N * 4), chunks = new Map(), flames = [], soots = [];
  const isOpen = (x, y) => x >= 0 && y >= 0 && x < N && y < N && (map[y * N + x] === 0 || W1.rail[y * N + x] === 1);
  const chunk = (x, y) => { const k = (x >> 4) + ',' + (y >> 4); let m = chunks.get(k); if (!m) { m = { p: [], c: [], i: [] }; chunks.set(k, m); } return m; };
  const frame = (x, y, d) => ({ ox: x + 0.5 + DIRS[d][0] * 0.5, oy: 0, oz: y + 0.5 + DIRS[d][1] * 0.5, tx: DIRS[d][1], tz: -DIRS[d][0], nx: DIRS[d][0], nz: DIRS[d][1] });   // base locale sulla faccia del muro: a verso destra, c verso la stanza
  for (const s of W1.shooters) { const i = (s.y | 0) * N + (s.x | 0); for (let d = 0; d < 4; d++) occ[i * 4 + d] = 1; }   // le feritoie delle trappole restano libere
  const tIdx = new Map(); for (const q of torches) tIdx.set((q.y | 0) * N + (q.x | 0), q);
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x, t = map[i]; if (t === 0 || t === 5 || W1.rail[i]) continue;
    if (t === 3) {   // torcia: scelgo la faccia che guarda la zona piu aperta
      const q = tIdx.get(i); if (!q) continue;
      let bd = -1, bs = -1;
      for (let d = 0; d < 4; d++) { const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; if (!isOpen(nx, ny)) continue; let s = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (isOpen(nx + a, ny + b)) s++; if (s > bs) { bs = s; bd = d; } }
      if (bd < 0) continue;
      const nx = x + DIRS[bd][0], ny = y + DIRS[bd][1], H0 = W1.H[ny * N + nx], b0 = H0 + 0.4, T = frame(x, y, bd), R = hwRng((x * 73856093 ^ y * 19349663) >>> 0);
      hwTorch(chunk(x, y), T, R, b0); for (let d = 0; d < 4; d++) occ[i * 4 + d] = 1;
      const fx = T.ox + T.nx * 0.15, fz = T.oz + T.nz * 0.15;
      q.lx = fx; q.ly = b0 + 0.4; q.lz = fz;   // la luce della torcia ora sta davanti al muro, sulla fiamma
      flames.push([fx, b0 + 0.31 + 0.1406, fz, (hwHash(x, y, 77) * 4) | 0]);
      soots.push([T.ox + T.nx * 0.004, b0 + 0.36, T.oz + T.nz * 0.004, T.tx, T.tz, T.nx, T.nz]);
      continue;
    }
    const rid = hwRoomOf(x, y), th = rid >= 0 ? hw.lvl.theme[rid] : -1, tab = th >= 0 ? HW_THEME[th].deco : HW_GENDECO, rate = th >= 0 ? 0.12 : 0.06;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (!isOpen(nx, ny) || occ[i * 4 + d] || hwHash(x, y, 20 + d) > rate) continue;
      const ni = ny * N + nx, H0 = W1.H[ni], hgt = W1.C[ni] - H0; if (hgt < 0.9) continue;
      const R = hwRng((x * 73856093 ^ y * 19349663 ^ d * 83492791) >>> 0), kind = hwPickW(tab, hwHash(x, y, 30 + d)), T = frame(x, y, d), m = chunk(x, y), a = (R() - 0.5) * 0.5;
      switch (kind) {
        case 'bundle': hwBundle3(m, T, R, a * 0.5, H0 + Math.min(hgt - 0.1, 1.05)); break;
        case 'chain': hwChain3(m, T, R, a, H0 + Math.min(hgt - 0.08, 1.05), 5 + ((R() * 5) | 0)); break;
        case 'hook': hwHook3(m, T, R, a, H0 + 0.5 + R() * 0.3); break;
        case 'ribs': hwRibs3(m, T, R, a * 0.4, H0 + 0.5); break;
        case 'vein': hwVein3(m, T, R, a, H0 + 0.1 + R() * 0.5, H0 + 0.06, H0 + hgt - 0.1); break;
        case 'spikes': hwSpikes3(m, T, R, a * 0.5, H0 + 0.4 + R() * 0.3); break;
        default: hwHair3(m, T, R, a, H0 + Math.min(hgt - 0.06, 1.1), H0 + 0.08);
      }
    }
  }
  // segni dei giocatori impazziti e dei demoni: artigliate, mani, scritte, simboli e sangue. Piu fitti in certe zone e quasi assenti in altre.
  const marks = [];
  try {
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x, t = map[i]; if (t === 0 || t === 3 || t === 5 || W1.rail[i]) continue;
    const rid = hwRoomOf(x, y), th = rid >= 0 ? hw.lvl.theme[rid] : -1, tab = t === 4 ? HW_MARK_NICHE : th >= 0 ? HW_THEME[th].mark : HW_MARK_GEN;
    const rate = (t === 4 ? 0.55 : th >= 0 ? 0.2 : 0.1) * (0.35 + 1.3 * hwHash(x >> 2, y >> 2, 41));
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (!isOpen(nx, ny) || occ[i * 4 + d] || hwHash(x, y, 40 + d) > rate) continue;
      const ni = ny * N + nx, H0 = W1.H[ni], hgt = W1.C[ni] - H0; if (hgt < 0.9) continue;
      const R = hwRng((x * 19349663 ^ y * 83492791 ^ d * 73856093 ^ 0x5bd1e995) >>> 0), cat = hwPickW(tab, hwHash(x, y, 50 + d)), idx = (hwHash(x, y, 60 + d) * HWD_V[cat].length) | 0, D = hwdGet(cat, idx);
      if (D.wu > 0.96 || D.hu > hgt - 0.05) continue;
      const a = (R() - 0.5) * 2 * Math.max(0, 0.5 - D.wu / 2 - 0.02) * (cat === 'sigil' ? 0.5 : 0.85), lo = H0 + D.hu / 2 + 0.02, hi = H0 + hgt - D.hu / 2 - 0.02;
      let b = Math.max(lo, Math.min(hi, H0 + 0.5 + (R() - 0.5) * 0.3));
      if (D.v.a === 'top') b = H0 + hgt - D.hu / 2 - 0.004; else if (D.v.a === 'bottom') b = H0 + D.hu / 2 + 0.004;
      marks.push({ D, cat, idx, x, y, d, a, b, rot: cat === 'claws' ? 0 : (R() - 0.5) * (cat === 'print' ? 0.3 : 0.1) });
    }
  }
  } catch (err) { console.error('Segni di sangue non disponibili:', err); marks.length = 0; }
  // cadaveri: sotto ogni scritta e ogni simbolo demoniaco c'e quello che resta di chi l'ha tracciato (scheletro, corpo in decomposizione o cadavere mutilato).
  // Qui si decide solo dove e quali; il corpo (oltre 10.000 triangoli) si costruisce quando ci si avvicina (t3Corpses).
  const crp = [];
  try {
    const trap = new Set(); for (const sp of W1.spikes) trap.add(sp.c); for (const dr of W1.doors) trap.add((dr.y | 0) * N + (dr.x | 0));
    const used = new Set();
    for (const mk of marks) {
      if (mk.cat !== 'scrawl' && mk.cat !== 'sigil') continue;
      const nx = mk.x + DIRS[mk.d][0], ny = mk.y + DIRS[mk.d][1], ni = ny * N + nx;
      if (crp.length >= 150 || used.has(ni) || trap.has(ni) || W1.rail[ni] || !isOpen(nx, ny)) continue;
      const seed = (Math.imul(mk.x, 2654435761) ^ Math.imul(mk.y, 40503) ^ Math.imul(mk.d + 1, 9973) ^ 0xC0FFEE) >>> 0, R = hwRng(seed), pose = crpPose(R), kind = crpKind(R);
      const a0 = Math.max(-0.16, Math.min(0.16, mk.a * 0.4 + (R() - 0.5) * 0.2)) * (pose === 'lie' ? 0.25 : 1);
      used.add(ni);
      crp.push({ wx: nx + 0.5, wy: ny + 0.5, T: frame(mk.x, mk.y, mk.d), H0: W1.H[ni], a0, fl: R() < 0.5 ? 1 : -1, kind, pose, seed: (seed ^ 0x1234567) >>> 0 });
    }
  } catch (err) { console.error('Cadaveri non disponibili:', err); crp.length = 0; }
  crpClear();
  const dm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide });
  for (const m of chunks.values()) {
    if (!m.i.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(m.c, 3)); g.setIndex(m.i); g.computeVertexNormals();
    grp.add(new THREE.Mesh(g, dm));
  }
  const m4 = new THREE.Matrix4(), vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), plane = new THREE.PlaneGeometry(1, 1);
  try {
  const byM = new Map(); for (const mk of marks) { const k = mk.cat + ':' + mk.idx; let q = byM.get(k); if (!q) byM.set(k, q = []); q.push(mk); }
  for (const arr of byM.values()) {   // segni di sangue e artigli: un InstancedMesh per ogni disegno
    const D = arr[0].D, im = new THREE.InstancedMesh(plane, hwdMat(D), arr.length); im.frustumCulled = false; im.renderOrder = -5;
    arr.forEach((p, k) => {
      const T = frame(p.x, p.y, p.d), c = Math.cos(p.rot), sn = Math.sin(p.rot);
      vx.set(T.tx * c * D.wu, sn * D.wu, T.tz * c * D.wu); vy.set(-T.tx * sn * D.hu, c * D.hu, -T.tz * sn * D.hu); vz.set(T.nx, 0, T.nz);
      m4.makeBasis(vx, vy, vz); m4.setPosition(T.ox + T.tx * p.a + T.nx * 0.006, p.b, T.oz + T.tz * p.a + T.nz * 0.006); im.setMatrixAt(k, m4);
    });
    grp.add(im);
  }
  } catch (err) { console.error('Segni di sangue non disponibili:', err); }
  if (soots.length) {   // annerimento sopra ogni torcia
    const im = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: hw.soot, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), soots.length);
    soots.forEach((s, k) => { vx.set(s[3] * 0.7, 0, s[4] * 0.7); vy.set(0, 0.9, 0); vz.set(s[5], 0, s[6]); m4.makeBasis(vx, vy, vz); m4.setPosition(s[0], s[1], s[2]); im.setMatrixAt(k, m4); });
    grp.add(im);
  }
  for (const f of flames) { const sp = new THREE.Sprite(hw.flame[f[3]].mat); sp.scale.set(0.3, 0.375, 1); sp.position.set(f[0], f[1], f[2]); grp.add(sp); }
  HW.cg = new THREE.Group(); grp.add(HW.cg); HW.crp = crp;   // i cadaveri nascono qui dentro quando ci si avvicina
  HW.grp = grp; HW.key = key; root.add(grp);
}

// =====================================================================================================================
// SEGNI D'IMPATTO SUI MURI (piano 1, 3D)
// Il motore (mechanics.js, wallMark) registra gia ogni colpo che finisce su un muro con il suo tipo: 'hole' (proiettili di pistola, fucile
// e mitra), 'blast' (razzi, granate, barili che esplodono), 'scorch' (molotov, lanciafiamme) e 'plasma'. Nel 2D li disegna il raycaster;
// qui diventano immagini trasparenti ad alta risoluzione appoggiate sulla faccia del muro colpita, disegnate in centimetri veri:
// foro con crepe e schegge, cratere annerito con raggiera di fuliggine, lingua di fuliggine che sale dal fuoco, pietra fusa e
// incandescente per il plasma. Restano finche non si cambia piano, come nel 2D.
// =====================================================================================================================
const HWM = {   // w, h in cm; pc punti per cm; n varianti; b rilievo (+1 incavo, 0 nessuno); cap segni conservati per variante
  hole:    { w: 26,  h: 26,  pc: 8,   n: 4, b: 1, cap: 140 },
  blast:   { w: 250, h: 270, pc: 2.6, n: 3, b: 1, cap: 14 },
  scorch:  { w: 150, h: 200, pc: 3.6, n: 3, b: 0, cap: 30 },
  plasma:  { w: 96,  h: 112, pc: 5.6, n: 3, b: 1, cap: 36, emi: 1 },
};
function hwmGlow(L, x, y, r, rgb, a, ex, ey) {   // alone morbido (radiale), eventualmente schiacciato
  L.save(); L.translate(x, y); L.scale(ex || 1, ey || 1);
  const g = L.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')'); g.addColorStop(0.55, 'rgba(' + rgb + ',' + (a * 0.45).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
  L.fillStyle = g; L.beginPath(); L.arc(0, 0, r, 0, 6.2832); L.fill(); L.restore();
}
function hwmChip(L, R, x, y, r, col) {   // scheggia irregolare
  const n = 4 + ((R() * 3) | 0), a0 = R() * 6.28; L.beginPath();
  for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.2832, k = r * (0.55 + R() * 0.7); if (i) L.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); else L.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  L.closePath(); L.fillStyle = col; L.fill();
}
function hwmCrack(L, R, x, y, ang, len, w, depth) {   // crepa a zig-zag, con un filo chiaro accanto e a volte una diramazione
  const pts = [[x, y]]; let cx = x, cy = y, a = ang; const n = Math.max(3, Math.round(len / 1.1));
  for (let i = 0; i < n; i++) { a += (R() - 0.5) * 0.8; const st = len / n; cx += Math.cos(a) * st; cy += Math.sin(a) * st; pts.push([cx, cy]);
    if (depth > 0 && i > 1 && R() < 0.12) hwmCrack(L, R, cx, cy, a + (R() < 0.5 ? 0.8 : -0.8), len * (0.25 + R() * 0.3), w * 0.7, depth - 1); }
  L.lineCap = 'round'; L.lineJoin = 'round';
  L.strokeStyle = 'rgba(190,178,156,.3)'; L.lineWidth = w * 1.1; L.beginPath(); pts.forEach((p, i) => i ? L.lineTo(p[0] + 0.12, p[1] + 0.12) : L.moveTo(p[0] + 0.12, p[1] + 0.12)); L.stroke();
  L.strokeStyle = 'rgba(8,6,5,.85)'; L.lineWidth = w; L.beginPath(); pts.forEach((p, i) => i ? L.lineTo(p[0], p[1]) : L.moveTo(p[0], p[1])); L.stroke();
}

// Foro di proiettile: cratere nero, bordo di pietra rotta e piu chiara (pietra fresca), crepe radiali, schegge e polvere, una macchia di piombo
function hwmHole(L, R) {
  const r0 = 0.55 + R() * 0.35, a0 = R() * 6.28;
  const gs = L.createRadialGradient(0, 0, r0, 0, 0, 7.2); gs.addColorStop(0, 'rgba(210,200,180,.78)'); gs.addColorStop(0.5, 'rgba(178,168,150,.42)'); gs.addColorStop(1, 'rgba(150,140,124,0)'); L.fillStyle = gs; L.beginPath(); L.arc(0, 0, 7.2, 0, 6.2832); L.fill();
  for (let i = 0; i < 7; i++) { const a = R() * 6.28, d = 2 + R() * 3.4; hwmGlow(L, Math.cos(a) * d, Math.sin(a) * d, 1.6 + R() * 2.2, '196,186,166', 0.22); }   // la zona scheggiata non e un cerchio perfetto
  hwmGlow(L, 0, 0, 6.4, '30,26,22', 0.35);
  const nc = 5 + ((R() * 5) | 0); for (let i = 0; i < nc; i++) hwmCrack(L, R, Math.cos(a0 + i * 6.2832 / nc) * r0, Math.sin(a0 + i * 6.2832 / nc) * r0, a0 + i * 6.2832 / nc + (R() - 0.5) * 0.5, 2.2 + R() * 7, 0.09 + R() * 0.05, 1);
  for (let i = 0; i < 12; i++) { const a = R() * 6.28, d = 1.4 + R() * 4.2; hwmChip(L, R, Math.cos(a) * d, Math.sin(a) * d, 0.2 + R() * 0.55, R() < 0.62 ? 'rgba(214,204,184,.7)' : 'rgba(20,16,12,.6)'); }
  L.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = R() * 6.28, d = 2.4 + R() * 2.2; L.strokeStyle = 'rgba(200,190,170,.35)'; L.lineWidth = 0.1 + R() * 0.12; L.beginPath(); L.moveTo(Math.cos(a) * d, Math.sin(a) * d); L.lineTo(Math.cos(a) * (d + 1 + R() * 2.2), Math.sin(a) * (d + 1 + R() * 2.2)); L.stroke(); }
  const g = L.createRadialGradient(0, 0, 0, 0, 0, r0 * 2.2); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(4,3,2,.95)'); g.addColorStop(1, 'rgba(24,20,16,0)'); L.fillStyle = g; L.beginPath(); L.arc(0, 0, r0 * 2.2, 0, 6.2832); L.fill();
  L.strokeStyle = 'rgba(214,204,186,.5)'; L.lineWidth = 0.14; L.beginPath(); L.arc(0.05, 0.05, r0 * 1.12, a0, a0 + 3.2); L.stroke();   // labbro illuminato
  L.fillStyle = 'rgba(70,72,78,.5)'; L.beginPath(); L.ellipse(Math.cos(a0 + 2) * r0 * 1.9, Math.sin(a0 + 2) * r0 * 1.9, 0.5 + R() * 0.6, 0.18, a0 + 2, 0, 6.2832); L.fill();   // piombo strisciato
}

// Scoppio: nucleo nero, fuliggine soffice che si allarga e sale, getti scuri, cratere di pietra spaccata, mille crateri da schegge
function hwmBlast(L, R) {
  for (let i = 0; i < 90; i++) { const a = R() * 6.28, d = Math.pow(R(), 0.8) * 90, x = Math.cos(a) * d * 0.95, y = Math.sin(a) * d * 0.85 - 14 - R() * 16; hwmGlow(L, x, y, 16 + R() * 32, '9,7,5', 0.09 + R() * 0.1, 1, 1.1 + R() * 0.5); }
  hwmGlow(L, 0, -4, 84, '5,4,3', 0.92, 1, 1.0); hwmGlow(L, 0, 0, 46, '2,1,1', 0.95);
  for (let i = 0; i < 6; i++) { const x = (R() - 0.5) * 70, h = 50 + R() * 80, g = L.createLinearGradient(0, 0, 0, -h); g.addColorStop(0, 'rgba(10,8,6,.55)'); g.addColorStop(1, 'rgba(10,8,6,0)'); L.fillStyle = g; L.beginPath(); L.moveTo(x - 6 - R() * 9, -4); L.quadraticCurveTo(x + (R() - 0.5) * 22, -h * 0.6, x + (R() - 0.5) * 18, -h); L.quadraticCurveTo(x + (R() - 0.5) * 12, -h * 0.5, x + 6 + R() * 9, -4); L.closePath(); L.fill(); }
  const nj = 12 + ((R() * 6) | 0); for (let i = 0; i < nj; i++) {
    const a = i / nj * 6.2832 + (R() - 0.5) * 0.4, len = 40 + R() * 45, w = 2 + R() * 3.5, c = Math.cos(a), s = Math.sin(a), bend = (R() - 0.5) * 14;
    const g = L.createLinearGradient(0, 0, c * len, s * len); g.addColorStop(0, 'rgba(4,3,2,.62)'); g.addColorStop(0.6, 'rgba(8,6,4,.28)'); g.addColorStop(1, 'rgba(8,6,4,0)'); L.fillStyle = g;
    L.beginPath(); L.moveTo(-s * w, c * w); L.quadraticCurveTo(c * len * 0.5 - s * (w * 0.7 + bend), s * len * 0.5 + c * (w * 0.7 + bend), c * len, s * len); L.quadraticCurveTo(c * len * 0.5 + s * (w * 0.7 - bend), s * len * 0.5 - c * (w * 0.7 - bend), s * w, -c * w); L.closePath(); L.fill();
  }
  const nc = 9 + ((R() * 5) | 0); for (let i = 0; i < nc; i++) { const a = R() * 6.28; hwmCrack(L, R, Math.cos(a) * 12, Math.sin(a) * 12, a, 18 + R() * 46, 0.22 + R() * 0.16, 2); }
  L.beginPath(); for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, k = 13 + R() * 9; if (i) L.lineTo(Math.cos(a) * k, Math.sin(a) * k); else L.moveTo(Math.cos(a) * k, Math.sin(a) * k); } L.closePath();   // cratere: scuro, con il bordo di pietra rotta
  const gc = L.createRadialGradient(0, 0, 2, 0, 0, 23); gc.addColorStop(0, 'rgba(1,1,1,1)'); gc.addColorStop(0.7, 'rgba(30,26,22,.92)'); gc.addColorStop(1, 'rgba(70,64,54,.5)'); L.fillStyle = gc; L.fill();
  for (let i = 0; i < 34; i++) { const a = R() * 6.28, d = 12 + R() * 14; hwmChip(L, R, Math.cos(a) * d, Math.sin(a) * d, 0.5 + R() * 1.6, R() < 0.5 ? 'rgba(150,140,122,.6)' : 'rgba(6,5,4,.8)'); }
  for (let i = 0; i < 150; i++) {
    const a = R() * 6.28, d = 12 + Math.pow(R(), 1.5) * 110, x = Math.cos(a) * d, y = Math.sin(a) * d, r = 0.35 + R() * 1.1 * (1 - d / 150);
    L.fillStyle = 'rgba(4,3,2,.85)'; L.beginPath(); L.arc(x, y, r, 0, 6.2832); L.fill();
    hwmChip(L, R, x - Math.cos(a) * r * 1.4, y - Math.sin(a) * r * 1.4, r * 0.8, 'rgba(170,160,140,.45)');
  }
}

// Fuoco: lingua di fuliggine che sale dal punto colpito, larga in basso, con lingue di fiamma morbide; bruno attorno, croste di cenere, qualche brace
function hwmScorch(L, R) {
  hwmGlow(L, 0, 26, 66, '96,62,34', 0.2, 1, 1.2);
  for (let i = 0; i < 46; i++) { const t = R(), y = 52 - t * 130, w = (1 - t) * 36 + 6; hwmGlow(L, (R() - 0.5) * w, y, 12 + (1 - t) * 20, '8,6,4', 0.1 + (1 - t) * 0.14, 1 + R() * 0.2, 1.6); }
  hwmGlow(L, 0, 34, 40, '4,3,2', 0.85, 1.1, 0.85);
  const nf = 6 + ((R() * 3) | 0); for (let i = 0; i < nf; i++) {   // lingue di fiamma: sottili e ondulate, sfumate in basso e in cima
    const f = i / (nf - 1), x0 = (f - 0.5) * 54 + (R() - 0.5) * 6, h = 55 + R() * 70 * (1 - Math.abs(f - 0.5) * 0.9), w = 4 + R() * 6, sw = (R() - 0.5) * 18, g = L.createLinearGradient(0, 38, 0, 38 - h);
    g.addColorStop(0, 'rgba(6,4,3,0)'); g.addColorStop(0.18, 'rgba(6,4,3,.6)'); g.addColorStop(0.65, 'rgba(12,9,6,.32)'); g.addColorStop(1, 'rgba(12,9,6,0)'); L.fillStyle = g;
    L.beginPath(); L.moveTo(x0 - w, 38); L.bezierCurveTo(x0 - w * 0.5 + sw, 38 - h * 0.35, x0 + sw * 1.3, 38 - h * 0.7, x0 + sw * 0.4, 38 - h); L.bezierCurveTo(x0 + w * 0.5 + sw * 1.1, 38 - h * 0.7, x0 + w * 0.5 + sw, 38 - h * 0.35, x0 + w, 38); L.closePath(); L.fill();
  }
  L.fillStyle = 'rgba(26,18,12,.3)'; for (let i = 0; i < 12; i++) L.fillRect((R() - 0.5) * 74, -56 + R() * 70, 0.6 + R() * 1.4, 6 + R() * 18);   // colature di fuliggine
  for (let i = 0; i < 46; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * 44; hwmChip(L, R, Math.cos(a) * d * 0.8, 22 + Math.sin(a) * d * 0.8 - R() * 34, 0.4 + R() * 1.2, R() < 0.55 ? 'rgba(140,134,124,.35)' : 'rgba(10,8,6,.5)'); }   // croste di cenere
  for (let i = 0; i < 5; i++) { const x = (R() - 0.5) * 30, y = 30 + (R() - 0.5) * 14; hwmGlow(L, x, y, 1.4 + R() * 1.1, '255,110,30', 0.32); L.fillStyle = 'rgba(255,170,80,.75)'; L.beginPath(); L.arc(x, y, 0.22 + R() * 0.2, 0, 6.2832); L.fill(); }   // qualche brace
}

// Plasma: pietra vetrificata e fusa, cratere scuro e lucido, anello incandescente verde, bolle, schizzi, e una colatura di pietra fusa
function hwmPlasma(L, R) {
  hwmGlow(L, 0, 6, 46, '4,22,10', 0.82, 1, 1.1);
  hwmGlow(L, 0, 4, 30, '70,255,120', 0.5, 1, 1.05);
  const ns = 36 + ((R() * 14) | 0); for (let i = 0; i < ns; i++) { const a = R() * 6.28, d = 12 + R() * 24, l = 2 + R() * 6; L.strokeStyle = 'rgba(120,255,160,' + (0.35 + R() * 0.5).toFixed(2) + ')'; L.lineWidth = 0.25 + R() * 0.5; L.lineCap = 'round'; L.beginPath(); L.moveTo(Math.cos(a) * d, Math.sin(a) * d + 4); L.lineTo(Math.cos(a) * (d + l), Math.sin(a) * (d + l) + 4); L.stroke(); }
  L.beginPath(); for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832, k = 14.5 + R() * 3.5; if (i) L.lineTo(Math.cos(a) * k, 4 + Math.sin(a) * k); else L.moveTo(Math.cos(a) * k, 4 + Math.sin(a) * k); } L.closePath();
  const gr = L.createRadialGradient(0, 4, 3, 0, 4, 20); gr.addColorStop(0, 'rgba(2,10,6,1)'); gr.addColorStop(0.5, 'rgba(8,40,20,.95)'); gr.addColorStop(0.8, 'rgba(110,255,150,.95)'); gr.addColorStop(1, 'rgba(60,200,100,.6)'); L.fillStyle = gr; L.fill();
  for (let i = 0; i < 16; i++) { const a = R() * 6.28, d = 4 + R() * 13, r = 0.7 + R() * 1.7; L.strokeStyle = 'rgba(150,255,185,.85)'; L.lineWidth = 0.28; L.beginPath(); L.arc(Math.cos(a) * d, 4 + Math.sin(a) * d, r, 0, 6.2832); L.stroke(); L.fillStyle = 'rgba(2,12,6,.7)'; L.fill(); }
  L.strokeStyle = 'rgba(210,255,225,.55)'; L.lineWidth = 0.4; L.beginPath(); L.arc(-2, 2, 8, 3.6, 4.9); L.stroke();   // riflesso sul vetro
  for (let k = 0; k < 2 + ((R() * 3) | 0); k++) {   // colature di pietra fusa
    const x = (R() - 0.5) * 22, len = 10 + R() * 26, w = 1.2 + R() * 1.6, g = L.createLinearGradient(0, 16, 0, 16 + len); g.addColorStop(0, 'rgba(120,255,160,.9)'); g.addColorStop(0.7, 'rgba(40,150,70,.7)'); g.addColorStop(1, 'rgba(10,50,24,.8)');
    L.strokeStyle = g; L.lineCap = 'round'; L.lineWidth = w; L.beginPath(); L.moveTo(x, 16); L.lineTo(x + (R() - 0.5) * 3, 16 + len); L.stroke(); L.fillStyle = 'rgba(30,120,60,.9)'; L.beginPath(); L.arc(x, 16 + len + w * 0.5, w * 0.8, 0, 6.2832); L.fill();
  }
  for (let i = 0; i < 18; i++) { const a = R() * 6.28, d = 20 + R() * 28; hwmChip(L, R, Math.cos(a) * d, 4 + Math.sin(a) * d, 0.4 + R() * 1.1, R() < 0.5 ? 'rgba(140,200,150,.45)' : 'rgba(4,14,8,.7)'); }
}
const HWM_DRAW = { hole: hwmHole, blast: hwmBlast, scorch: hwmScorch, plasma: hwmPlasma };
function hwmMake(type, k) {   // una variante di segno: ritorna la tela e la misura in unita di mondo
  const sp = HWM[type], R = hwRng(4100 + k * 331 + type.charCodeAt(0) * 29 + type.length * 7), cw = Math.ceil(sp.w * sp.pc), ch = Math.ceil(sp.h * sp.pc), cv = hwCv(cw, ch), L = cv[1];
  L.translate(cw / 2, ch / 2); L.scale(sp.pc, sp.pc); L.lineCap = 'round'; L.lineJoin = 'round';
  HWM_DRAW[type](L, R);
  return { c: cv[0], wu: cw / sp.pc / HWD_U, hu: ch / sp.pc / HWD_U };
}

// ---- dal motore alla parete: ogni colpo registrato da wallMark (mechanics.js) diventa un segno 3D sulla faccia colpita ----
const HWM_FACE = [1, 0, 3, 2];   // faccia di wallMark -> direzione verso la stanza (indice di [[1,0],[-1,0],[0,1],[0,-1]])
const HWM_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const HWM_OFF = { scorch: 30, plasma: 4 };   // di quanti cm il punto colpito sta sotto il centro del disegno
function t3MarkBuild(B, type, k) {   // crea una variante: la tela, il materiale e l'InstancedMesh che la mostra
  const sp = HWM[type], D = hwmMake(type, k), tx = new THREE.CanvasTexture(D.c); tx.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, roughness: type === 'plasma' ? 0.35 : 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  if (sp.b) { mat.bumpMap = tx; mat.bumpScale = 0.7 * sp.b; }   // il rilievo viene dal canale rosso dell'immagine: crateri e fori incavati
  if (sp.emi) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = tx; mat.emissiveIntensity = 0.85; }   // il plasma fuso brilla anche al buio
  const im = new THREE.InstancedMesh(B.pg, mat, sp.cap); im.count = 0; im.frustumCulled = false; im.renderOrder = -4; B.g.add(im);
  return (B.v[type][k] = { im, D, n: 0, cap: sp.cap });
}
function t3MarksGet() {
  let B = T3.wm;
  if (!B) {
    B = T3.wm = { g: new THREE.Group(), pg: new THREE.PlaneGeometry(1, 1), ver: W1.ver, v: {}, cnt: 0, todo: [], m4: new THREE.Matrix4(), vx: new THREE.Vector3(), vy: new THREE.Vector3(), vz: new THREE.Vector3() };
    for (const type in HWM) { B.v[type] = []; for (let k = 0; k < HWM[type].n; k++) B.todo.push([type, k]); }
    T3.scene.add(B.g);
  }
  if (B.ver !== W1.ver) { B.ver = W1.ver; for (const t in B.v) for (const V of B.v[t]) if (V) { V.n = 0; V.im.count = 0; } }   // nuovo piano o nuova partita: muri puliti
  return B;
}
function t3MarksStep() {   // una variante per fotogramma, appena il 3D parte: niente scatti al primo colpo
  const B = t3MarksGet(); if (!B.todo.length) return;
  const q = B.todo.shift(); if (!B.v[q[0]][q[1]]) t3MarkBuild(B, q[0], q[1]);
}
// cx, cy: la cella del muro; face: la faccia colpita (0/1 = colpita muovendosi verso +x/-x, 2/3 = verso +y/-y); along: posizione lungo la faccia (0..1); z: quota del colpo sopra il pavimento
function t3WallMark(cx, cy, face, along, z, type, size) {
  try {
    if (!T3.on || T3.failed || !T3.scene || (curFloor > 1 && curFloor !== 3)) return;   // piani 1, 2 e 3 in 3D
    if (!HWM[type]) type = 'hole';
    const B = t3MarksGet(), d = HWM_FACE[face], dx = HWM_DIRS[d][0], dz = HWM_DIRS[d][1], nx = cx + dx, ny = cy + dz;
    if (nx < 0 || ny < 0 || nx >= N || ny >= N) return;
    let ready = B.v[type].filter(Boolean); if (!ready.length) ready = [t3MarkBuild(B, type, 0)];
    const V = ready[(Math.random() * ready.length) | 0], D = V.D, R = Math.random, ni = ny * N + nx, H0 = W1.H[ni], top = W1.C[ni];
    const k = type === 'hole' ? 0.75 + R() * 0.55 : type === 'blast' ? ((size || 0.9) / 0.9) * (0.85 + R() * 0.25) : type === 'scorch' ? ((size || 0.55) / 0.55) * (0.75 + R() * 0.35) : ((size || 0.32) / 0.32) * (0.8 + R() * 0.3);
    const w = D.wu * k, h = D.hu * k, rot = type === 'hole' ? R() * 6.2832 : (R() - 0.5) * (type === 'blast' ? 0.5 : 0.14);
    const a = w >= 1 ? 0.5 : Math.min(1 - w / 2, Math.max(w / 2, along));   // il segno resta dentro la faccia, non esce dallo spigolo
    let y = H0 + Math.min(0.95, Math.max(0.05, z)) + (HWM_OFF[type] || 0) * k / HWD_U;
    y = Math.min(top - h * 0.3, Math.max(H0 + h * 0.3, y));
    const eps = 0.004 + (B.cnt++ % 24) * 0.00025;   // quelli piu recenti stanno un filo piu avanti: niente sfarfallio tra segni sovrapposti
    let X, Z; if (face < 2) { X = face === 0 ? cx : cx + 1; Z = cy + a; } else { X = cx + a; Z = face === 2 ? cy : cy + 1; }
    const tx = dz, tz = -dx, c = Math.cos(rot), sn = Math.sin(rot);   // tx, tz: la direzione lungo il muro; la normale punta verso la stanza
    B.vx.set(tx * c * w, sn * w, tz * c * w); B.vy.set(-tx * sn * h, c * h, -tz * sn * h); B.vz.set(dx, 0, dz);
    B.m4.makeBasis(B.vx, B.vy, B.vz); B.m4.setPosition(X + dx * eps, y, Z + dz * eps);
    const i = V.n++ % V.cap; V.im.setMatrixAt(i, B.m4); V.im.count = Math.min(V.n, V.cap); V.im.instanceMatrix.needsUpdate = true;
  } catch (err) { if (!T3.wmErr) { T3.wmErr = 1; console.error('Segni d\'impatto 3D:', err); } }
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
function gfxVn3(x, y, z, s) {   // rumore di valore 3D liscio (continuo anche attorno agli angoli)
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const a = (i, j, k) => gfxH3(ix + i, iy + j, iz + k, s);
  const x00 = a(0, 0, 0) + (a(1, 0, 0) - a(0, 0, 0)) * sx, x10 = a(0, 1, 0) + (a(1, 1, 0) - a(0, 1, 0)) * sx, x01 = a(0, 0, 1) + (a(1, 0, 1) - a(0, 0, 1)) * sx, x11 = a(0, 1, 1) + (a(1, 1, 1) - a(0, 1, 1)) * sx;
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
      for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) {
        const t0 = i / nc, t1 = (i + 1) / nc, y0 = fy + (cy - fy) * j / nr, y1 = fy + (cy - fy) * (j + 1) / nr, q = [vt(t0, y0), vt(t1, y0), vt(t1, y1), vt(t0, y1)];
        gfxQuad(B, q.map(v => [v[0], v[1], v[2]]), n, q.map(v => [v[3], v[4]]), q.map(v => W.col(v[0], v[1], v[2], f, run))); st.quads++;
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

// ---------- mostri: veri modelli 3D con gambe e braccia che si muovono ----------
// =====================================================================================================================
// DEMONE-ARTIGLIO (piano 1): modellazione procedurale. Superfici lisce scolpite (loft e scultura), non piu pezzi di sfere e coni.
// Ogni parte e una sola mesh con "ombre ambientali" nei colori di vertice, rilievo (bump) e texture dettagliate della pelle.
// Lo scheletro resta quello di prima: bacino > torace > collo > testa, spalla > gomito, anca > ginocchio > caviglia, coda a 4 segmenti.
// =====================================================================================================================
const t3cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const t3nm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// BufferGeometry da array; se i triangoli sono rivolti verso l'interno (volume negativo) li rigira
function t3Geo(pos, uv, col, idx) {
  let vol = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) + pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// Loft: superficie liscia che segue una serie di anelli. Anello = [x, y, z, raggioX, raggioZ, ombra 0-1, spostX, spostZ, [r,g,b]]
function t3Loft(rings, seg, o) {
  o = o || {};
  const n = rings.length, pos = [], uv = [], col = [], idx = [], tint = o.tint || [1, 1, 1], ex = o.n || 2, W = seg + 1;
  const A = rings[0], B = rings[n - 1], dv = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  const ref = Math.abs(dv[1]) > 0.7 * Math.hypot(dv[0], dv[1], dv[2]) ? [0, 0, 1] : [0, 1, 0];
  let v = 0;
  for (let i = 0; i < n; i++) {
    const r = rings[i], a = rings[Math.max(0, i - 1)], b = rings[Math.min(n - 1, i + 1)];
    const T = t3nm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), S = t3nm(t3cr(T, ref)), U = t3cr(S, T);
    if (i) v += Math.hypot(r[0] - rings[i - 1][0], r[1] - rings[i - 1][1], r[2] - rings[i - 1][2]);
    const ao = r[5] === undefined ? 1 : r[5], c = r[8] || tint;
    for (let j = 0; j <= seg; j++) {
      const an = j / seg * 6.2831853, cx = Math.cos(an), sy = Math.sin(an);
      const qx = ex === 2 ? cx : Math.sign(cx) * Math.pow(Math.abs(cx), 2 / ex), qz = ex === 2 ? sy : Math.sign(sy) * Math.pow(Math.abs(sy), 2 / ex);
      const lx = (r[6] || 0) + r[3] * qx, lz = (r[7] || 0) + r[4] * qz;
      pos.push(r[0] + S[0] * lx + U[0] * lz, r[1] + S[1] * lx + U[1] * lz, r[2] + S[2] * lx + U[2] * lz);
      uv.push(j / seg * (o.uT || 2), v * (o.vT || 4)); col.push(ao * c[0], ao * c[1], ao * c[2]);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  if (o.cap !== false) for (const e of [0, n - 1]) {   // tappi alle due estremita
    const r = rings[e], ci = pos.length / 3, ao = r[5] === undefined ? 1 : r[5], c = r[8] || tint;
    pos.push(r[0], r[1], r[2]); uv.push(0.5, e ? v * (o.vT || 4) : 0); col.push(ao * c[0], ao * c[1], ao * c[2]);
    for (let j = 0; j < seg; j++) { const a = e * W + j; if (e) idx.push(ci, a + 1, a); else idx.push(ci, a, a + 1); }
  }
  return t3Geo(pos, uv, col, idx);
}

// Unisce piu geometrie in una sola (una mesh = una chiamata di disegno). item = { g, p: posizione, r: rotazione XYZ, s: scala, t: tinta }
function t3Merge(items) {
  const pos = [], uv = [], col = [], idx = []; let base = 0;
  for (const it of items) {
    const g = it.g, P = g.attributes.position.array, UV = g.attributes.uv.array, C = g.attributes.color.array, I = g.index.array;
    const p = it.p || [0, 0, 0], r = it.r || [0, 0, 0], s = it.s || [1, 1, 1], t = it.t || [1, 1, 1];
    const cx = Math.cos(r[0]), sx = Math.sin(r[0]), cy = Math.cos(r[1]), sy = Math.sin(r[1]), cz = Math.cos(r[2]), sz = Math.sin(r[2]);
    for (let i = 0; i < P.length; i += 3) {
      let x = P[i] * s[0], y = P[i + 1] * s[1], z = P[i + 2] * s[2], q;
      q = x * cz - y * sz; y = x * sz + y * cz; x = q;
      q = x * cy + z * sy; z = -x * sy + z * cy; x = q;
      q = y * cx - z * sx; z = y * sx + z * cx; y = q;
      pos.push(x + p[0], y + p[1], z + p[2]);
    }
    for (let i = 0; i < UV.length; i++) uv.push(UV[i]);
    for (let i = 0; i < C.length; i += 3) col.push(C[i] * t[0], C[i + 1] * t[1], C[i + 2] * t[2]);
    const fl = s[0] * s[1] * s[2] < 0;
    for (let i = 0; i < I.length; i += 3) { if (fl) idx.push(base + I[i], base + I[i + 2], base + I[i + 1]); else idx.push(base + I[i], base + I[i + 1], base + I[i + 2]); }
    base += P.length / 3;
  }
  return t3Geo(pos, uv, col, idx);
}

// Tabella a tratti con interpolazione morbida: [y, a, b, c...]
const t3Tab = (tb, y) => {
  for (let i = 0; i < tb.length - 1; i++) if (y <= tb[i + 1][0]) { const a = tb[i], b = tb[i + 1], t = Math.max(0, (y - a[0]) / (b[0] - a[0])), s = t * t * (3 - 2 * t); return a.map((v, k) => k ? v + (b[k] - v) * s : y); }
  return tb[tb.length - 1];
};
// Percorso a passi: direzione hf(t), raggio rf(t) -> [rx, rz], colore opzionale; restituisce gli anelli per t3Loft
function t3Path(p, n, L, hf, rf, col) {
  const rings = [], st = L / n; let q = p.slice();
  for (let i = 0; i <= n; i++) {
    const t = i / n, r = rf(t); rings.push([q[0], q[1], q[2], r[0], r[1], i === 0 ? 0.8 : 1, 0, 0, col ? col(t) : undefined]);
    const d = t3nm(hf(t)); q = [q[0] + d[0] * st, q[1] + d[1] * st, q[2] + d[2] * st];
  }
  return rings;
}
const t3Mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const t3Ball = () => t3Loft(Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8, r = Math.sin(a) + 0.002; return [0, -Math.cos(a), 0, r, r]; }), 12);
// Dente / spuntone / artiglio: parte da y=0 verso +y, si assottiglia, si piega all'indietro (-z) di "bend"
function t3Spike(L, w, o) {
  o = o || {}; const cb = o.cb || [0.6, 0.5, 0.42], ct = o.ct || [1, 0.96, 0.86], rings = [];
  for (let i = 0; i <= 5; i++) { const t = i / 5, rr = w * (1 - 0.92 * Math.pow(t, 1.25)) + 0.0006; rings.push([0, L * t, -(o.bend || 0) * L * t * t, rr, rr * (o.fl || 1), i ? 1 : 0.75, 0, 0, t3Mix(cb, ct, Math.min(1, t * 1.4))]); }
  return t3Loft(rings, o.seg || 6, { vT: 2, uT: 1 });
}
// Corno ricurvo e nervato: parte da y=0, sale, si piega all'indietro (-z) e verso l'esterno (+x)
function t3Horn(L, w, e0, curl, yaw) {
  const rf = (t) => { const r = w * Math.pow(1 - t, 0.85) * (1 + 0.5 * Math.max(0, 0.14 - t) / 0.14) * (1 + 0.07 * Math.sin(t * 30)) + 0.002; return [r, r * 0.9]; };
  const hf = (t) => { const e = e0 + curl * t, y = yaw * (1 - 0.5 * t); return [Math.sin(y), Math.cos(e), -Math.sin(e)]; };
  return t3Loft(t3Path([0, 0, 0], 16, L, hf, rf, (t) => t3Mix([0.5, 0.4, 0.34], [1, 0.95, 0.84], Math.pow(t, 0.7))), 10, { vT: 3, uT: 1 });
}

// ---------------- testa: superficie scolpita (cranio + muso a cuneo, orbite, arcate, zigomi, narici) ----------------
function t3HeadSurf() {
  const F = [], add = (x, y, z, s, a, d, mir) => { F.push([x, y, z, s, a, d || 0]); if (mir) F.push([-x, y, z, s, a, d || 0]); };
  add(0.078, 0.047, 0.14, 0.03, -0.046, 0.85, 1);    // orbite incavate
  add(0.086, 0.092, 0.115, 0.032, 0.04, 0, 1);       // arcata sopraccigliare esterna
  add(0.074, 0.076, 0.15, 0.02, 0.03, 0.2, 1);       // palpebra pesante che incombe sull'occhio
  add(0.08, 0.012, 0.15, 0.022, 0.016, 0.3, 1);      // borsa sotto l'occhio
  add(0.05, 0.095, 0.16, 0.03, 0.044, 0, 1);         // arcata interna
  add(0, 0.088, 0.17, 0.04, 0.013, 0, 0);            // ponte fra le arcate
  add(0.1, 0.0, 0.12, 0.035, 0.022, 0, 1);           // zigomo
  add(0.085, -0.05, 0.12, 0.035, -0.022, 0.4, 1);    // guancia scavata
  add(0.1, 0.04, 0.02, 0.04, -0.013, 0.3, 1);        // tempia
  add(0.105, -0.045, 0.0, 0.04, 0.02, 0, 1);         // massetere
  add(0, 0.125, -0.04, 0.035, 0.016, 0, 0); add(0, 0.12, -0.1, 0.03, 0.013, 0, 0);   // cresta sagittale
  add(0.024, 0.016, 0.372, 0.011, -0.016, 0.9, 1);   // narici
  add(0, 0.03, 0.35, 0.03, 0.01, 0, 0);              // naso
  add(0, 0.07, 0.24, 0.03, 0.013, 0, 0); add(0, 0.06, 0.3, 0.025, 0.01, 0, 0);       // dorso del muso
  add(0.055, 0.03, 0.26, 0.016, -0.008, 0.3, 1);     // pieghe sul muso
  add(0.04, 0.0, 0.31, 0.016, -0.008, 0.3, 1);
  return (dx, dy, dz) => {
    const fr = Math.max(0, dz), k = Math.pow(fr, 1.25), w = 0.112 * (1 - 0.54 * k), h = (0.1175 + 0.0125 * Math.tanh(dy * 5)) * (1 - 0.6 * k), L = 0.26 + 0.13 * Math.tanh(dz * 4);
    const p0 = [w * dx, h * dy, L * dz], n = t3nm([dx / w, dy / h, dz / L]); let ao = 1; const p = p0.slice();
    for (const f of F) {
      const d2 = (p0[0] - f[0]) * (p0[0] - f[0]) + (p0[1] - f[1]) * (p0[1] - f[1]) + (p0[2] - f[2]) * (p0[2] - f[2]), gs = Math.exp(-d2 / (2 * f[3] * f[3]));
      if (gs < 0.003) continue; p[0] += n[0] * f[4] * gs; p[1] += n[1] * f[4] * gs; p[2] += n[2] * f[4] * gs; ao *= 1 - f[5] * gs;
    }
    return [p[0], p[1], p[2], ao];
  };
}
function t3HeadGeo(surf) {
  const NU = 48, NV = 34, pos = [], uv = [], col = [], idx = [];
  for (let i = 0; i <= NV; i++) {
    const ph = i / NV * Math.PI, sp = Math.sin(ph), cp = Math.cos(ph);
    for (let j = 0; j <= NU; j++) {
      const th = j / NU * 6.2831853, q = surf(sp * Math.cos(th), sp * Math.sin(th), cp), sh = 0.55 + 0.45 * q[3];
      pos.push(q[0], q[1], q[2]); uv.push(j / NU * 2, i / NV * 2.4); col.push(sh, sh * 0.96, sh * 0.95);
    }
  }
  for (let i = 0; i < NV; i++) for (let j = 0; j < NU; j++) { const a = i * (NU + 1) + j, b = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  return t3Geo(pos, uv, col, idx);
}

// ---------------- tutte le geometrie del demone (costruite una volta sola e condivise) ----------------
// Braccio, gamba e artigli sono costruiti per il lato destro (+x); il sinistro e lo stesso modello specchiato (scale.x = -1).
function t3DemonGeos() {
  const D = {}, ball = t3Ball(), surf = t3HeadSurf();
  const B = (r, p, sx, sy, sz) => ({ g: ball, p: p || [0, 0, 0], s: [r * (sx || 1), r * (sy || 1), r * (sz || 1)] });
  const BONE_B = [0.7, 0.34, 0.28];   // radice dei denti: macchiata di sangue

  // --- bacino e torace
  D.pelvis = t3Loft([[0, -0.17, 0, 0.05, 0.06, 0.8], [0, -0.13, 0, 0.11, 0.095], [0, -0.07, -0.005, 0.145, 0.115], [0, 0, -0.005, 0.14, 0.11], [0, 0.05, 0, 0.115, 0.095], [0, 0.09, 0, 0.09, 0.08, 0.85]], 20, { n: 2.2 });
  const TT = [[-0.24, 0.105, 0.09, 0], [-0.16, 0.14, 0.11, 0], [-0.08, 0.16, 0.115, 0.01], [0, 0.22, 0.13, 0.02], [0.08, 0.27, 0.15, 0.035], [0.16, 0.29, 0.15, 0.03], [0.24, 0.28, 0.135, -0.005], [0.3, 0.2, 0.12, -0.02], [0.35, 0.1, 0.085, -0.01], [0.385, 0.02, 0.02, 0]];
  const tr = [];
  for (let i = 0; i < 56; i++) {   // costole in rilievo sotto la pelle tesa
    const y = -0.24 + i / 55 * 0.625, v = t3Tab(TT, y), rib = y > -0.1 && y < 0.13 ? Math.cos((y + 0.1) / 0.058 * 6.2832) : 0;
    tr.push([0, y, 0, v[1] * (1 + 0.03 * rib), v[2] * (1 + 0.03 * rib), i && i < 55 ? 0.92 + 0.08 * rib : 0.8, 0, v[3]]);
  }
  D.torso = t3Loft(tr, 30, { n: 2.3, vT: 3 });
  const tb = [];
  [0.31, 0.26, 0.21, 0.16, 0.11, 0.06, 0.01, -0.04, -0.09].forEach((y, i) => { const v = t3Tab(TT, y); tb.push({ g: t3Spike(0.15 - i * 0.008, 0.03 - i * 0.0012, { bend: 0.2 }), p: [0, y, v[3] - v[2] + 0.012], r: [-1.75 + i * 0.03, 0, 0] }); });   // vertebre che sporgono
  for (const s of [-1, 1]) [0.074, 0.016, -0.042, -0.1].forEach((y, k) => {   // costole scoperte
    const v = t3Tab(TT, y), rg = [];
    for (let i = 0; i <= 8; i++) { const ph = 0.45 + i / 8 * 1.25, r = 0.0115 * (1 - 0.5 * Math.pow(Math.abs(i - 4) / 4, 2)); rg.push([s * v[1] * 1.04 * Math.sin(ph), y - 0.015 * ph, v[3] + v[2] * 1.04 * Math.cos(ph), r, r * 0.8, 1, 0, 0, t3Mix([0.95, 0.9, 0.78], [0.6, 0.3, 0.25], 0.5 + 0.5 * Math.sin(k * 2 + i))]); }
    tb.push({ g: t3Loft(rg, 6, { vT: 2 }) });
  });
  D.torsoBone = t3Merge(tb);
  D.neck = t3Merge([{ g: t3Loft([[0, -0.06, -0.005, 0.1, 0.09, 0.8], [0, 0, 0.012, 0.083, 0.076], [0, 0.06, 0.03, 0.07, 0.068], [0, 0.105, 0.04, 0.072, 0.068, 0.85]], 18) }].concat([-1, 1].map(s => ({ g: t3Loft(t3Path([s * 0.045, 0.1, 0.05], 5, 0.17, t => [s * (0.3 + 0.2 * t), -1, -0.1], t => [0.012 - 0.003 * t, 0.011]), 6) }))));   // collo con tendini tesi

  // --- testa, corna, denti, gengive
  D.head = t3HeadGeo(surf);
  const horn = t3Horn(0.4, 0.036, 0.35, 1.55, 0.55), hornB = t3Horn(0.17, 0.022, 1.3, 0.9, 0.5), hb = [];
  for (const s of [-1, 1]) {
    hb.push({ g: horn, p: [s * 0.072, 0.1, -0.015], s: [s, 1, 1] }, { g: hornB, p: [s * 0.1, 0.03, -0.08], s: [s, 1, 1] });
    hb.push({ g: t3Spike(0.1, 0.022, { bend: 0.2 }), p: [s * 0.105, -0.05, 0.05], r: [0.2, 0, -s * 1.5] });          // spuntone sulla guancia
    hb.push({ g: t3Spike(0.055, 0.013), p: [s * 0.062, 0.106, 0.15], r: [-0.3, 0, -s * 0.5] }, { g: t3Spike(0.045, 0.012), p: [s * 0.092, 0.096, 0.1], r: [-0.2, 0, -s * 0.8] });   // spuntoni sulle arcate
  }
  for (let i = 0; i < 3; i++) hb.push({ g: t3Spike(0.13 - i * 0.02, 0.026 - i * 0.004, { bend: 0.2 }), p: [0, 0.128 - i * 0.012, -0.03 - i * 0.07], r: [-1.2 - 0.15 * i, 0, 0] });   // cresta sul cranio
  D.headBone = t3Merge(hb);
  const rim = (s, dz) => { const sp = Math.sqrt(1 - dz * dz), q = surf(sp * Math.cos(-0.82), sp * Math.sin(-0.82), dz); return [s * q[0], q[1], q[2]]; };
  const dzs = [0.95, 0.88, 0.78, 0.66, 0.54, 0.42, 0.3, 0.2], lens = [0.06, 0.095, 0.045, 0.052, 0.04, 0.04, 0.032, 0.03], tt = [], gg = [];
  for (const s of [-1, 1]) {
    const rg = [];
    dzs.forEach((dz, i) => {
      const q = rim(s, dz), j = Math.sin(i * 12.9 + s * 4.1);
      tt.push({ g: t3Spike(lens[i] * (1 + 0.15 * j), i === 1 ? 0.017 : 0.012, { cb: BONE_B, bend: -0.12 }), p: [q[0], q[1] + 0.007, q[2]], r: [Math.PI + 0.12 * j, 0, -s * (0.16 + 0.1 * j)] });
      rg.push([q[0], q[1] + 0.003, q[2], 0.0125, 0.011, 0.9, 0, 0, [0.8, 0.45, 0.45]]);
    });
    gg.push({ g: t3Loft(rg, 8, { vT: 2 }) });
  }
  tt.push({ g: t3Spike(0.05, 0.012, { cb: BONE_B }), p: [0.012, -0.006, 0.383], r: [Math.PI, 0, 0.1] }, { g: t3Spike(0.05, 0.012, { cb: BONE_B }), p: [-0.012, -0.006, 0.383], r: [Math.PI, 0, -0.1] });
  D.teeth = t3Merge(tt); D.gums = t3Merge(gg);

  // --- mandibola (origine = cerniera), denti inferiori, lingua, bava
  const xr = [[0, 0.074], [0.06, 0.072], [0.15, 0.058], [0.25, 0.036], [0.322, 0.017], [0.345, 0.008]];
  const ramus = (s) => t3Loft([[s * 0.074, 0, 0, 0.026, 0.024, 0.8], [s * 0.072, -0.002, 0.06, 0.027, 0.024], [s * 0.058, -0.006, 0.15, 0.022, 0.021], [s * 0.036, -0.008, 0.25, 0.018, 0.018], [s * 0.017, -0.004, 0.322, 0.014, 0.014], [s * 0.008, 0, 0.345, 0.01, 0.01, 0.8]], 10);
  D.jaw = t3Merge([{ g: ramus(1) }, { g: ramus(-1) }, { g: t3Loft([[0, -0.012, 0.03, 0.07, 0.005, 0.8], [0, -0.014, 0.15, 0.045, 0.006], [0, -0.012, 0.3, 0.016, 0.006, 0.8]], 10) }, B(0.02, [0, -0.005, 0.34])]);
  const jt = [], jz = [0.33, 0.3, 0.26, 0.21, 0.16, 0.11, 0.07], jl = [0.078, 0.05, 0.04, 0.045, 0.035, 0.03, 0.028];
  for (const s of [-1, 1]) jz.forEach((z, i) => { const x = s * t3Tab(xr, z)[1] * 0.93, j = Math.sin(i * 7.7 + s * 2.3); jt.push({ g: t3Spike(jl[i] * (1 + 0.12 * j), i === 0 ? 0.016 : 0.012, { cb: BONE_B, bend: -0.1 }), p: [x, 0.016, z], r: [0.1 * j, 0, s * (0.12 + 0.08 * j)] }); });
  jt.push({ g: t3Spike(0.09, 0.013, { cb: BONE_B }), p: [0.009, 0.004, 0.347], r: [-0.25, 0, -0.1] }, { g: t3Spike(0.075, 0.012, { cb: BONE_B }), p: [-0.009, 0.004, 0.347], r: [-0.3, 0, 0.1] });
  D.jawTeeth = t3Merge(jt);
  const tg = t3Path([0, 0, -0.07], 9, 0.25, () => [0, 0, 1], t => [0.027 * (1 - 0.45 * t * t), 0.008]).map(r => { r[1] = 0.006 * Math.sin(r[2] * 34); return r; });
  const fork = (s) => t3Loft(t3Path([0, 0.006 * Math.sin(0.18 * 34), 0.18], 3, 0.07, () => [s * 0.35, 0, 1], t => [0.011 * (1 - 0.8 * t), 0.006 * (1 - 0.6 * t)]), 6);
  D.tongue = t3Merge([{ g: t3Loft(tg, 10, { n: 2.5, vT: 2 }) }, { g: fork(1) }, { g: fork(-1) }]);
  const dr = [];
  [[-0.034, 0.3, 0.1], [0.03, 0.25, 0.07], [0.02, 0.2, 0.12], [-0.03, 0.15, 0.05]].forEach(([x, z, L]) => dr.push({ g: t3Loft(t3Path([x, 0.014, z], 4, L, () => [0, -1, 0], t => [0.0032 * (1 - 0.5 * t), 0.0032 * (1 - 0.5 * t)]), 4, { vT: 2 }) }));
  D.drool = t3Merge(dr);

  // --- braccio destro: spalla, avambraccio, mano con tre dita e pollice, artigli a falce
  D.upperArm = t3Merge([{ g: t3Loft([[0, 0.05, 0, 0.06, 0.06, 0.8], [0, 0.01, 0, 0.108, 0.1, 0.9], [0, -0.05, 0.005, 0.112, 0.1], [0, -0.11, 0.01, 0.098, 0.095], [0, -0.18, 0.01, 0.08, 0.078], [0, -0.24, 0, 0.066, 0.064], [0, -0.27, 0, 0.062, 0.06, 0.8]], 20) }, B(0.1)]);
  D.upperBone = t3Merge([{ g: t3Spike(0.17, 0.042, { bend: 0.3 }), p: [0.06, 0.07, -0.02], r: [-0.35, 0, -0.9] }, { g: t3Spike(0.1, 0.03, { bend: 0.2 }), p: [0.02, 0.09, -0.05], r: [-0.9, 0, -0.3] }]);
  const fr = [[0, 0.015, 0, 0.055, 0.055, 0.75], [0, -0.02, 0, 0.074, 0.072, 0.85], [0, -0.07, 0.005, 0.082, 0.078], [0, -0.13, 0.005, 0.07, 0.068], [0, -0.2, 0, 0.052, 0.05], [0, -0.26, 0, 0.04, 0.038], [0, -0.285, 0, 0.044, 0.03], [0, -0.31, 0.006, 0.056, 0.028], [0, -0.345, 0.012, 0.058, 0.026], [0, -0.36, 0.015, 0.05, 0.022, 0.8]];
  const fi = [{ g: t3Loft(fr, 18, { n: 2.2 }) }, B(0.068, [0, 0, -0.005])], cl = [];
  const finger = (x0, y0, z0, L, cu, sp, claw) => {
    const hf = (t) => [sp * t, -Math.cos(cu * t), Math.sin(cu * t)], rg = t3Path([x0, y0, z0], 4, L, hf, t => [0.0165 - 0.006 * t, 0.0152 - 0.0055 * t]);
    fi.push({ g: t3Loft(rg, 8, { vT: 2 }) }); const e = rg[rg.length - 1];
    const hc = (t) => [sp, -Math.cos(cu + 1.05 * t), Math.sin(cu + 1.05 * t)];
    cl.push({ g: t3Loft(t3Path([e[0], e[1], e[2]], 7, claw, hc, t => [0.0105 * (1 - 0.93 * t) + 0.0006, 0.0128 * (1 - 0.93 * t) + 0.0006], t => t3Mix([0.8, 0.72, 0.58], [1, 0.97, 0.88], t)), 7, { vT: 3, uT: 1 }) });
  };
  finger(-0.036, -0.35, 0.012, 0.105, 0.45, -0.12, 0.17); finger(0, -0.355, 0.014, 0.118, 0.5, 0, 0.2); finger(0.036, -0.35, 0.012, 0.105, 0.45, 0.12, 0.17);
  finger(-0.052, -0.33, 0.008, 0.07, 0.35, -0.5, 0.13);   // pollice
  D.fore = t3Merge(fi);
  D.foreBone = t3Merge(cl.concat([{ g: t3Spike(0.13, 0.03, { bend: 0.1 }), p: [0, -0.01, -0.06], r: [-2.3, 0, 0] }, { g: t3Spike(0.11, 0.026), p: [0, -0.1, -0.078], r: [-2.55, 0, 0] }, { g: t3Spike(0.08, 0.022), p: [0, -0.17, -0.062], r: [-2.6, 0, 0] }]));

  // --- gamba destra: coscia, stinco con polpaccio, piede con tre artigli
  D.thigh = t3Merge([{ g: t3Loft([[0, 0.03, -0.015, 0.1, 0.1, 0.8], [0, -0.04, 0.02, 0.115, 0.115], [0, -0.1, 0.06, 0.12, 0.115], [0, -0.16, 0.098, 0.095, 0.09], [0, -0.205, 0.122, 0.068, 0.066, 0.85]], 18) }, B(0.095, [0, 0, 0])]);
  D.shin = t3Merge([B(0.072), { g: t3Loft([[0, -0.03, -0.012, 0.072, 0.082, 0.9, 0, -0.01], [0, -0.07, -0.03, 0.07, 0.08, 1, 0, -0.012], [0, -0.12, -0.045, 0.052, 0.056], [0, -0.17, -0.058, 0.04, 0.04], [0, -0.215, -0.068, 0.032, 0.034, 0.85]], 14) }]);
  D.kneeBone = t3Merge([{ g: t3Spike(0.11, 0.034, { bend: -0.1 }), p: [0, 0.01, 0.062], r: [Math.PI / 2 - 0.15, 0, 0] }]);
  const ft = [{ g: t3Loft([[0, 0.02, -0.045, 0.03, 0.03, 0.8], [0, 0.005, -0.01, 0.034, 0.032], [0, -0.012, 0.06, 0.04, 0.028], [0, -0.02, 0.12, 0.046, 0.024, 0.9]], 12, { vT: 3 }) }, B(0.042, [0, 0.012, -0.022])], fc = [];
  for (const x of [-0.038, 0, 0.038]) {
    const hf = (t) => [x * 0.5, -0.2 * t - 0.1, 1], rg = t3Path([x, -0.02, 0.115], 3, 0.065, hf, t => [0.0165 - 0.005 * t, 0.014 - 0.004 * t]);
    ft.push({ g: t3Loft(rg, 8, { vT: 2 }) }); const e = rg[rg.length - 1];
    fc.push({ g: t3Loft(t3Path([e[0], e[1], e[2]], 6, 0.11, (t) => [0, -Math.sin(0.3 + 0.9 * t), Math.cos(0.3 + 0.9 * t)], t => [0.0105 * (1 - 0.93 * t) + 0.0006, 0.0125 * (1 - 0.93 * t) + 0.0006], t => t3Mix([0.8, 0.72, 0.58], [1, 0.97, 0.88], t)), 7, { vT: 3, uT: 1 }) });
  }
  fc.push({ g: t3Spike(0.12, 0.03, { bend: 0.2 }), p: [0, 0.03, -0.05], r: [-1.25, 0, 0] });   // sperone del tallone
  D.foot = t3Merge(ft); D.footBone = t3Merge(fc);

  // --- coda: 4 segmenti che si assottigliano, con spuntoni e una lama in punta
  D.tail = [0, 1, 2, 3].map(i => {
    const ra = 0.08 - 0.015 * i, rb = 0.062 - 0.015 * i + (i === 3 ? 0.005 : 0), rg = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6, r = ra + (rb - ra) * t; rg.push([0, 0, 0.03 - 0.22 * t, r * (1 + 0.04 * Math.sin(t * 9)), r * 0.9, k && k < 6 ? 1 : 0.85]); }
    const bone = [{ g: t3Spike(0.13 - 0.015 * i, 0.028 - 0.004 * i, { bend: 0.2 }), p: [0, 0.052 - 0.008 * i, -0.07], r: [-0.55, 0, 0] }];
    if (i === 3) bone.push({ g: t3Loft([[0, 0, -0.17, 0.012, 0.02, 0.8], [0, 0, -0.22, 0.012, 0.05], [0, 0, -0.3, 0.01, 0.052], [0, 0, -0.38, 0.006, 0.03], [0, 0, -0.45, 0.002, 0.002, 1]], 6, { vT: 2, tint: [0.95, 0.9, 0.78] }) });
    return { skin: t3Loft(rg, 14), bone: t3Merge(bone) };
  });
  return D;
}

// ---------------- texture: pelle (colore, rilievo, crepe incandescenti), osso, occhio ----------------
function t3TexL(cv, clamp) { const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; return t; }
function t3SkinTex() {
  if (T3.skinTex) return;
  let sd = 7; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), N = 256;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // disegna anche nelle copie traslate: la texture si ripete senza giunture
  const wrap = (gs, x, y, r, f) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (x + ox + r < 0 || x + ox - r > N || y + oy + r < 0 || y + oy - r > N) continue; for (const g of gs) { g.save(); g.translate(ox, oy); } f(); for (const g of gs) g.restore(); } };
  const ca = mk(N, N), cb = mk(N, N), g = ca.getContext('2d'), h = cb.getContext('2d');
  g.fillStyle = '#4a2019'; g.fillRect(0, 0, N, N); h.fillStyle = '#808080'; h.fillRect(0, 0, N, N);
  const PAL = ['#6a2f22', '#35120f', '#4d2030', '#7a4430', '#2a0e0c', '#5a2418'];
  for (let i = 0; i < 80; i++) {   // chiazze di colore: pelle scura, bruciata, con zone livide
    const x = R() * N, y = R() * N, r = 18 + R() * 40, c = PAL[R() * PAL.length | 0], al = 0.14 + R() * 0.22;
    wrap([g], x, y, r, () => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = al; g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; });
  }
  for (let row = 0; row < 16; row++) for (let col = 0; col < 16; col++) {   // scaglie
    const x = col * 16 + (row % 2) * 8 + 8, y = row * 16 + 8, k = 0.6 + R() * 0.8;
    wrap([g, h], x, y, 10, () => {
      g.strokeStyle = 'rgba(12,2,3,' + (0.45 * k) + ')'; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, 7.5, 0.1, Math.PI - 0.1); g.stroke();
      g.strokeStyle = 'rgba(200,100,70,' + (0.12 * k) + ')'; g.lineWidth = 1; g.beginPath(); g.arc(x, y - 1.5, 6.5, Math.PI + 0.3, 6.28 - 0.3); g.stroke();
      const gr = h.createRadialGradient(x, y - 1, 0, x, y - 1, 8); gr.addColorStop(0, 'rgba(255,255,255,0.34)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); h.fillStyle = gr; h.fillRect(x - 9, y - 9, 18, 18);
      h.strokeStyle = 'rgba(0,0,0,0.55)'; h.lineWidth = 1.4; h.beginPath(); h.arc(x, y, 7.5, 0.1, Math.PI - 0.1); h.stroke();
    });
  }
  g.lineCap = h.lineCap = 'round';
  for (let i = 0; i < 40; i++) {   // rughe e pieghe
    const x = R() * N, y = R() * N, L = 10 + R() * 26, a = (R() - 0.5) * 0.7;
    wrap([g, h], x, y, 40, () => { g.strokeStyle = 'rgba(18,4,4,0.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); h.strokeStyle = 'rgba(0,0,0,0.5)'; h.lineWidth = 1.6; h.beginPath(); h.moveTo(x, y); h.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); h.stroke(); });
  }
  for (let i = 0; i < 16; i++) {   // vene viola in rilievo
    const x = R() * N, y = R() * N, hd = R() * 6.28, pts = [[x, y]]; let px = x, py = y, a = hd;
    for (let k = 0; k < 7; k++) { a += (R() - 0.5) * 1.2; px += Math.cos(a) * (14 + R() * 12); py += Math.sin(a) * (14 + R() * 12); pts.push([px, py]); }
    const lw = 1.5 + R() * 1.2;
    wrap([g, h], x, y, 130, () => {
      g.strokeStyle = 'rgba(78,14,46,0.55)'; g.lineWidth = lw; g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
      h.strokeStyle = 'rgba(255,255,255,0.2)'; h.lineWidth = lw + 0.8; h.beginPath(); pts.forEach((p, k) => k ? h.lineTo(p[0], p[1]) : h.moveTo(p[0], p[1])); h.stroke();
    });
  }
  for (let i = 0; i < 1800; i++) {   // pori e sporco
    const x = R() * N, y = R() * N, d = R() < 0.55;
    g.fillStyle = d ? 'rgba(10,2,2,' + (0.1 + R() * 0.2) + ')' : 'rgba(170,80,55,' + (0.08 + R() * 0.12) + ')'; g.fillRect(x, y, 1 + R() * 1.5, 1 + R() * 1.5);
    h.fillStyle = d ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.14)'; h.fillRect(x, y, 1, 1);
  }
  for (let i = 0; i < 9; i++) {   // sangue colato
    const x = R() * N, y = R() * N * 0.7, L = 25 + R() * 45, w = 2 + R() * 4;
    wrap([g], x, y, 80, () => { g.strokeStyle = 'rgba(66,0,3,' + (0.35 + R() * 0.2) + ')'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 6, y + L); g.stroke(); g.fillStyle = 'rgba(66,0,3,0.5)'; g.beginPath(); g.arc(x, y + L, w * 0.8, 0, 7); g.fill(); });
  }
  for (let i = 0; i < 5; i++) {   // cicatrici cucite
    const x = R() * N, y = R() * N, L = 24 + R() * 28, a = R() * 6.28, ca2 = Math.cos(a), sa = Math.sin(a);
    wrap([g, h], x, y, 60, () => {
      g.strokeStyle = 'rgba(205,150,125,0.5)'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + ca2 * L, y + sa * L); g.stroke();
      h.strokeStyle = 'rgba(255,255,255,0.35)'; h.lineWidth = 2; h.beginPath(); h.moveTo(x, y); h.lineTo(x + ca2 * L, y + sa * L); h.stroke();
      for (let k = 1; k < 6; k++) { const px = x + ca2 * L * k / 6, py = y + sa * L * k / 6; g.strokeStyle = 'rgba(40,12,8,0.6)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(px - sa * 3.5, py + ca2 * 3.5); g.lineTo(px + sa * 3.5, py - ca2 * 3.5); g.stroke(); }
    });
  }
  for (let i = 0; i < 4; i++) {   // ferite aperte: carne viva e umida
    const x = R() * N, y = R() * N, rx = 10 + R() * 8, ry = 6 + R() * 6, a = R() * 3;
    wrap([g, h], x, y, 24, () => {
      g.save(); g.translate(x, y); g.rotate(a); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, 'rgba(92,6,12,0.9)'); gr.addColorStop(0.7, 'rgba(140,22,28,0.85)'); gr.addColorStop(1, 'rgba(190,90,80,0.35)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill(); g.restore();
      h.save(); h.translate(x, y); h.rotate(a); h.fillStyle = 'rgba(0,0,0,0.55)'; h.beginPath(); h.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, 7); h.fill(); h.restore();
    });
  }
  const cg = mk(N, N), q = cg.getContext('2d');   // crepe incandescenti (emissive)
  q.fillStyle = '#000'; q.fillRect(0, 0, N, N); q.strokeStyle = '#ff5a14'; q.shadowColor = '#ff2a00'; q.shadowBlur = 6; q.lineWidth = 2; q.lineCap = 'round';
  for (let i = 0; i < 12; i++) { const x = R() * N, y = R() * N, pts = [[x, y]]; let px = x, py = y; for (let k = 0; k < 5; k++) { px += (R() - 0.5) * 50; py += (R() - 0.5) * 50; pts.push([px, py]); } wrap([q], x, y, 140, () => { q.beginPath(); pts.forEach((p, k) => k ? q.lineTo(p[0], p[1]) : q.moveTo(p[0], p[1])); q.stroke(); }); }
  T3.skinTex = t3TexL(ca); T3.skinBump = t3TexL(cb); T3.glowTex = t3TexL(cg);

  // osso, corno, denti: avorio venato, macchiato e crepato
  const M2 = 128, da = mk(M2, M2), db = mk(M2, M2), o = da.getContext('2d'), p = db.getContext('2d');
  o.fillStyle = '#cdbf9e'; o.fillRect(0, 0, M2, M2); p.fillStyle = '#808080'; p.fillRect(0, 0, M2, M2);
  for (let i = 0; i < 46; i++) { const x = R() * M2, y = R() * M2, L = 20 + R() * 60; o.strokeStyle = 'rgba(110,90,60,' + (0.12 + R() * 0.16) + ')'; o.lineWidth = 1 + R() * 1.5; o.beginPath(); o.moveTo(x, y); o.lineTo(x + (R() - 0.5) * 4, y + L); o.stroke(); p.strokeStyle = 'rgba(0,0,0,0.3)'; p.lineWidth = 1; p.beginPath(); p.moveTo(x, y); p.lineTo(x + (R() - 0.5) * 4, y + L); p.stroke(); }
  for (let i = 0; i < 14; i++) { const x = R() * M2, y = R() * M2, r = 8 + R() * 16, gr = o.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(80,50,25,0.3)'); gr.addColorStop(1, 'rgba(80,50,25,0)'); o.fillStyle = gr; o.fillRect(x - r, y - r, r * 2, r * 2); }
  o.lineCap = p.lineCap = 'round';
  for (let i = 0; i < 6; i++) { const pts = [[R() * M2, R() * M2]]; for (let k = 0; k < 5; k++) pts.push([pts[k][0] + (R() - 0.5) * 22, pts[k][1] + (R() - 0.5) * 22]); o.strokeStyle = 'rgba(40,25,15,0.55)'; o.lineWidth = 1; o.beginPath(); pts.forEach((pt, k) => k ? o.lineTo(pt[0], pt[1]) : o.moveTo(pt[0], pt[1])); o.stroke(); p.strokeStyle = 'rgba(0,0,0,0.5)'; p.lineWidth = 1.3; p.beginPath(); pts.forEach((pt, k) => k ? p.lineTo(pt[0], pt[1]) : p.moveTo(pt[0], pt[1])); p.stroke(); }
  for (let i = 0; i < 500; i++) { const x = R() * M2, y = R() * M2; o.fillStyle = R() < 0.5 ? 'rgba(60,40,20,0.15)' : 'rgba(255,245,220,0.12)'; o.fillRect(x, y, 1, 1); p.fillStyle = R() < 0.5 ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.12)'; p.fillRect(x, y, 1, 1); }
  T3.boneTex = t3TexL(da); T3.boneBump = t3TexL(db);

  // occhio: iride gialla incandescente con pupilla verticale (centrata a u=.25: e il davanti di una SphereGeometry)
  const ce = mk(256, 128), e = ce.getContext('2d');
  e.fillStyle = '#3a0a06'; e.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 26; i++) { const a = R() * 6.28, r0 = 34 + R() * 4, r1 = r0 + 8 + R() * 22; e.strokeStyle = 'rgba(200,30,20,' + (0.3 + R() * 0.3) + ')'; e.lineWidth = 1; e.beginPath(); e.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0); e.lineTo(64 + Math.cos(a + (R() - 0.5) * 0.5) * r1, 64 + Math.sin(a + (R() - 0.5) * 0.5) * r1); e.stroke(); }
  const ig = e.createRadialGradient(64, 64, 2, 64, 64, 34); ig.addColorStop(0, '#fffbd0'); ig.addColorStop(0.3, '#ffe628'); ig.addColorStop(0.72, '#ffa000'); ig.addColorStop(1, '#8a3000');
  e.fillStyle = ig; e.beginPath(); e.arc(64, 64, 34, 0, 7); e.fill();
  e.strokeStyle = 'rgba(60,12,0,0.85)'; e.lineWidth = 3; e.beginPath(); e.arc(64, 64, 33, 0, 7); e.stroke();
  for (let i = 0; i < 22; i++) { const a = R() * 6.28; e.strokeStyle = 'rgba(190,70,0,0.35)'; e.lineWidth = 1; e.beginPath(); e.moveTo(64 + Math.cos(a) * 8, 64 + Math.sin(a) * 8); e.lineTo(64 + Math.cos(a) * 31, 64 + Math.sin(a) * 31); e.stroke(); }
  e.fillStyle = '#060000'; e.beginPath(); e.ellipse(64, 64, 4.4, 26, 0, 0, 7); e.fill();
  e.fillStyle = 'rgba(255,255,255,0.7)'; e.beginPath(); e.arc(55, 52, 3, 0, 7); e.fill();
  T3.eyeTex = t3TexL(ce, true);
}

// Demone-artiglio: assembla le parti sullo scheletro (le animazioni di t3Anim restano quelle di prima)
// =====================================================================================================================
// VARIANTI DEI DEMONI IN 3D: armi in mano (ascia, mazza, tridente, scimitarra, alabarda, fucile, martello, mannaia) e volumi di pelle
// =====================================================================================================================
function t3Blob(rx, ry, rz, sh) {   // massa di pelle (pancia, gobba): ellissoide con la stessa texture del corpo
  const r = [];
  for (let i = 0; i <= 8; i++) { const a = (i / 8 - 0.5) * Math.PI, k = Math.cos(a) * 0.98 + 0.02; r.push([0, Math.sin(a) * ry, 0, rx * k, rz * k, sh === undefined ? 0.95 : sh]); }
  return t3Loft(r, 16, { n: 2, vT: 3 });
}

// arma impugnata: origine nel pugno, asse lungo +y; colori dalla variante (o.blade, o.dark, o.handle, o.rust)
function t3Weapon(B, kind, o) {
  const M = o.blade || '#cfd6dd', D = o.dark || '#7e8791', H = o.handle || '#6b4423', ST = 1.7;
  const shaft = (top, bot, r) => B.seg('wood', [0, bot, 0], [0, top, 0], r, r * 0.9, H, 7);
  const half = (y, R, col, mir) => B.cyl('iron', [R, R, 0.014, 10, 0, 3.1416], [0, y, 0], col, { r: [1.5708, 0, 0], s: [(mir ? -1 : 1) * 1.25, 1, 1], b: ST });   // lama a mezzaluna
  const tip = (a, b, r, col) => B.seg('iron', a, b, r, 0.001, col, 5, { b: ST });   // punta conica
  if (kind === 'axe2') {   // ascia bipenne
    shaft(0.52, -0.12, 0.016); half(0.4, 0.115, M); half(0.4, 0.115, M, true); tip([0, 0.5, 0], [0, 0.65, 0], 0.016, D); B.box('iron', [0.045, 0.04, 0.045], [0, 0.4, 0], D); B.box('iron', [0.04, 0.03, 0.04], [0, 0.53, 0], D);
  } else if (kind === 'mace') {   // mazza chiodata
    shaft(0.4, -0.12, 0.017); B.sph('iron', 0.07, [0, 0.48, 0], D, { w: 10, h: 8, b: 1.4 });
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) dirs.push([sx * 0.577, sy * 0.577, sz * 0.577]);
    for (const d of dirs) tip([d[0] * 0.06, 0.48 + d[1] * 0.06, d[2] * 0.06], [d[0] * 0.125, 0.48 + d[1] * 0.125, d[2] * 0.125], 0.015, M);
  } else if (kind === 'trident') {   // tridente
    shaft(0.5, -0.14, 0.014); B.tor('iron', [0.07, 0.012, 5, 12, 3.1416], [0, 0.48, 0], M, { r: [0, 0, 3.1416], b: ST });
    for (const x of [-0.07, 0, 0.07]) { const y0 = x ? 0.48 : 0.44, top = x ? 0.66 : 0.72; B.seg('iron', [x, y0, 0], [x, top - 0.07, 0], 0.011, 0.011, D, 5, { b: 1.3 }); tip([x, top - 0.07, 0], [x, top, 0], 0.022, M); }
  } else if (kind === 'scimitar') {   // scimitarra: lama curva a segmenti che si assottigliano
    B.seg('wood', [0, -0.08, 0], [0, 0.04, 0], 0.016, 0.016, H, 6); B.box('iron', [0.1, 0.016, 0.03], [0, 0.045, 0], D); B.sph('iron', 0.02, [0, -0.09, 0], D, { w: 6, h: 5 });
    let x = 0, y = 0.05, a = 0; for (let i = 0; i < 6; i++) { const L = 0.09, w = 0.05 * (1 - i * 0.11); B.box('iron', [w, L, 0.012], [x + Math.sin(a) * L / 2, y + Math.cos(a) * L / 2, 0], M, { r: [0, 0, -a], b: ST }); x += Math.sin(a) * L; y += Math.cos(a) * L; a += 0.17; }
  } else if (kind === 'halberd') {   // alabarda: lama, punta e uncino
    shaft(0.62, -0.14, 0.016); half(0.5, 0.12, M); B.seg('iron', [0, 0.48, 0], [-0.075, 0.43, 0], 0.014, 0.001, D, 5, { b: 1.3 }); tip([0, 0.6, 0], [0, 0.78, 0], 0.02, M); B.box('iron', [0.04, 0.03, 0.04], [0, 0.6, 0], D);
  } else if (kind === 'shotgun') {   // fucile a pompa: calcio, castello, doppia canna e fusto di legno
    B.box('wood', [0.045, 0.2, 0.06], [0, -0.2, 0], '#5a3a1c'); B.box('iron', [0.06, 0.14, 0.06], [0, -0.04, 0], '#3a3a44', { b: 1.2 }); B.seg('iron', [0, 0.03, 0], [0, 0.52, 0], 0.02, 0.018, '#2a2a32', 8, { b: 1.4 });
    B.box('wood', [0.07, 0.16, 0.075], [0, 0.2, 0], '#6a4a2a'); B.tor('iron', [0.021, 0.004, 4, 8], [0, 0.52, 0], '#4a4a54', { r: [1.5708, 0, 0] }); B.tor('iron', [0.03, 0.004, 4, 8, 3.1416], [0, -0.07, 0.03], '#3a3a44', { r: [0, 1.5708, 0] });
  } else if (kind === 'hammer') {   // martello da guerra
    shaft(0.6, -0.14, 0.02); B.box('iron', [0.24, 0.13, 0.13], [0, 0.56, 0], D, { b: 1.3 }); for (const sx of [-1, 1]) B.box('iron', [0.03, 0.14, 0.14], [sx * 0.125, 0.56, 0], M, { b: ST }); B.box('iron', [0.2, 0.025, 0.14], [0, 0.63, 0], M, { b: ST });
  } else {   // mannaia: lama larga e bucata (con ruggine se la variante lo prevede)
    B.seg('wood', [0, -0.1, 0], [0, 0.04, 0], 0.017, 0.017, H, 6); B.box('iron', [0.08, 0.018, 0.03], [0, 0.048, 0], D); B.box('iron', [0.13, 0.3, 0.014], [0.03, 0.2, 0], M, { b: ST }); B.box('iron', [0.1, 0.05, 0.014], [0.045, 0.375, 0], M, { r: [0, 0, -0.35], b: ST });
    B.cyl('iron', [0.012, 0.012, 0.02, 6], [0.06, 0.3, 0], '#150404', { r: [1.5708, 0, 0], ao: false }); if (o.rust) B.box('flesh', [0.12, 0.07, 0.016], [0.03, 0.14, 0], '#8a5a3a');
  }
}

// =====================================================================================================================
// ASPETTO DISTINTIVO DEI DEMONI: ogni variante ha pelle, ossa e occhi di un altro colore e i suoi ornamenti
// (corna, spuntoni, placche d'osso, bolle, sacche di plasma). I numeri di forma (altezza, larghezza, arti) stanno in VARS.
// =====================================================================================================================
//  skin/keep: tinta della pelle e quanto del colore originale resta (0 = tutta nuova); bone: ossa e corna; glow: crepe incandescenti;
//  eye: colore degli occhi; halo: alone degli occhi
const T3LOOK = [
  { skin: '#e0583c', keep: 0.75, bone: '#e0c4a8', glow: '#ff3010', eye: '#ff5a38', halo: '#ff3a1a' },   // 0 bruto: rosso sangue
  { skin: '#8fb0ea', keep: 0.05, bone: '#e4ecf4', glow: '#40c0ff', eye: '#d8fff0', halo: '#7affd8' },   // 1 lama: grigio-azzurro cinereo
  { skin: '#b080e8', keep: 0.1, bone: '#ece4f4', glow: '#c060ff', eye: '#ffffff', halo: '#fff070' },    // 2 astuto: viola
  { skin: '#9a9288', keep: 0.0, bone: '#a8a090', glow: '#ff7a18', eye: '#ff9040', halo: '#ff7a20' },    // 3 colosso: grigio pietra
  { skin: '#b8d060', keep: 0.05, bone: '#e4ecb4', glow: '#a8e820', eye: '#c8ff40', halo: '#b8ff30' },   // 4 gonfio: giallo-verde malato
  { skin: '#d8d4c0', keep: 0.1, bone: '#f2ecda', glow: '#ffb040', eye: '#ff4040', halo: '#ff2828' },    // 5 cecchino: pallido, occhi rossi
  { skin: '#c08850', keep: 0.3, bone: '#dcc49c', glow: '#ff8040', eye: '#ffb060', halo: '#ffa040' },    // 6 lanciatore: bruno-arancio
  { skin: '#58c0b0', keep: 0.1, bone: '#dcf2e4', glow: '#a050ff', eye: '#ff7058', halo: '#b060ff' }     // 7 sputaplasma: verde acqua con luce viola
];
function t3Tint(m, hex, keep, id) {   // cambia il colore (non solo lo scurisce): tiene il chiaroscuro della texture e ci mette sopra la tinta
  const c = new THREE.Color(hex);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTint = { value: new THREE.Vector3(c.r, c.g, c.b) }; sh.uniforms.uKeep = { value: keep };
    sh.fragmentShader = 'uniform vec3 uTint;\nuniform float uKeep;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  float lum_ = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));\n  diffuseColor.rgb = mix(vec3(lum_) * uTint * 2.4, diffuseColor.rgb, uKeep);');
  };
  m.customProgramCacheKey = () => 'tint' + id;
}
function t3Extras(v) {   // ornamenti 3D di ogni variante: geometrie da attaccare a testa, torace, corpo e avambracci
  const sp = t3Spike, ho = t3Horn, S = [-1, 1], X = { head: [], chest: [], chestSkin: [], bodySkin: [], fore: [], foreBoth: false, sacs: [], eye3: false };
  if (v === 0) {   // BRUTO: corna d'ariete, spuntoni sulle spalle e lungo la schiena
    for (const s of S) { X.head.push({ g: ho(0.5, 0.06, 0.3, 2.3, 0.9), p: [s * 0.075, 0.09, -0.02], s: [s, 1, 1] }); X.chest.push({ g: sp(0.2, 0.045, { bend: 0.25 }), p: [s * 0.3, 0.3, -0.02], r: [0, 0, -s * 0.7] }, { g: sp(0.13, 0.035), p: [s * 0.34, 0.24, 0.03], r: [0.2, 0, -s * 1.3] }); }
    for (let i = 0; i < 4; i++) X.chest.push({ g: sp(0.17 - i * 0.015, 0.04 - i * 0.004, { bend: 0.3 }), p: [0, 0.3 - i * 0.1, -0.13], r: [-1.9 + i * 0.1, 0, 0] });
  } else if (v === 1) {   // LAMA: corna lunghe e sottili all'indietro, pinna dorsale e lame sugli avambracci
    for (const s of S) X.head.push({ g: ho(0.6, 0.026, 0.15, 1.1, 0.25), p: [s * 0.05, 0.1, -0.03], s: [s, 1, 1] });
    for (let i = 0; i < 6; i++) X.chest.push({ g: sp(0.2 - i * 0.015, 0.012, { bend: 0.1 }), p: [0, 0.34 - i * 0.075, -0.115], r: [-1.6, 0, 0] });
    X.fore.push({ g: sp(0.3, 0.02, { bend: 0.05 }), p: [0, -0.06, -0.05], r: [-1.9, 0, 0] }); X.foreBoth = true;
  } else if (v === 2) {   // ASTUTO: grandi orecchie a pipistrello, cornetti sulla fronte e un terzo occhio
    for (const s of S) { X.head.push({ g: sp(0.2, 0.07, { fl: 0.3 }), p: [s * 0.1, 0.07, -0.03], r: [0.1, 0, -s * 1.15] }, { g: ho(0.12, 0.018, 0.4, 0.8, 0.3), p: [s * 0.03, 0.115, 0.07], s: [s, 1, 1] }); }
    X.eye3 = true;
  } else if (v === 3) {   // COLOSSO: corona d'osso, spallacci a lama, dorso corazzato e borchie sugli avambracci
    for (let i = 0; i < 7; i++) { const a = i * 0.9; X.head.push({ g: sp(0.09, 0.02), p: [Math.cos(a) * 0.07, 0.115, Math.sin(a) * 0.07 - 0.03], r: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] }); }
    for (const s of S) X.chest.push({ g: sp(0.16, 0.12, { fl: 0.4 }), p: [s * 0.32, 0.3, 0], r: [0, 0, -s * 1.0] }, { g: sp(0.12, 0.05), p: [s * 0.36, 0.26, 0.02], r: [0, 0, -s * 1.4] });
    for (let i = 0; i < 5; i++) X.chest.push({ g: sp(0.2 - i * 0.02, 0.05 - i * 0.005, { bend: 0.2 }), p: [(i % 2 ? 1 : -1) * 0.05, 0.33 - i * 0.1, -0.14], r: [-1.8, 0, 0] });
    for (let i = 0; i < 3; i++) X.fore.push({ g: sp(0.07, 0.03), p: [0, -0.08 - i * 0.1, -0.07], r: [-2.2, 0, 0] }); X.foreBoth = true;
  } else if (v === 4) {   // GONFIO: bolle sul ventre e sulla schiena, corna basse e cadenti
    [[-0.1, 0.0, 0.19, 0.06], [0.12, -0.08, 0.18, 0.05], [0.02, 0.1, 0.2, 0.045], [-0.16, -0.09, 0.13, 0.05], [0.17, 0.04, 0.12, 0.04], [-0.04, -0.14, 0.2, 0.04]].forEach(([x, y, z, r]) => X.bodySkin.push({ g: t3Blob(r, r * 0.9, r), p: [x, y, z] }));
    [[0.1, 0.12, -0.1, 0.055], [-0.08, 0.04, -0.12, 0.05], [0.15, 0.2, -0.08, 0.04]].forEach(([x, y, z, r]) => X.chestSkin.push({ g: t3Blob(r, r, r), p: [x, y, z] }));
    for (const s of S) X.head.push({ g: ho(0.2, 0.03, 0.7, 2.0, 0.5), p: [s * 0.08, 0.1, 0.0], s: [s, 1, 1] });
  } else if (v === 5) {   // CECCHINO: cresta di spuntoni sulla testa e un corno spezzato
    for (let i = 0; i < 6; i++) X.head.push({ g: sp(0.12 - i * 0.01, 0.02), p: [0, 0.125 - i * 0.008, 0.02 - i * 0.045], r: [-1.0 - 0.12 * i, 0, 0] });
    X.head.push({ g: ho(0.12, 0.04, 0.3, 1, 0.4), p: [-0.075, 0.09, -0.02], s: [-1, 1, 1] });
  } else if (v === 6) {   // LANCIATORE: borchie sul braccio gigante e grosso spallaccio a spuntoni
    for (let i = 0; i < 4; i++) X.fore.push({ g: sp(0.08, 0.035, { bend: 0.2 }), p: [0, -0.1 - i * 0.07, -0.07], r: [-2.2, 0, 0] });
    X.chest.push({ g: sp(0.2, 0.06), p: [0.33, 0.28, 0], r: [0, 0, -0.8] }, { g: sp(0.14, 0.045), p: [0.36, 0.22, 0.03], r: [0.2, 0, -1.3] }, { g: sp(0.14, 0.045), p: [0.34, 0.24, -0.05], r: [-0.3, 0, -1.1] });
    X.head.push({ g: ho(0.3, 0.05, 0.2, 1.4, 0.0), p: [0, 0.12, 0.02] });
  } else if (v === 7) {   // SPUTAPLASMA: sacche di plasma luminose sulla gobba e spine dorsali
    X.sacs = [[0.08, 0.24, -0.13, 0.065], [-0.06, 0.18, -0.12, 0.05], [0.15, 0.14, -0.1, 0.045]];
    for (let i = 0; i < 4; i++) X.chest.push({ g: sp(0.11 - i * 0.01, 0.018), p: [-0.05, 0.1 + i * 0.07, -0.12], r: [-1.7, 0, 0] });
  }
  const mg = (a) => a.length ? t3Merge(a) : null;
  return { head: mg(X.head), chest: mg(X.chest), chestSkin: mg(X.chestSkin), bodySkin: mg(X.bodySkin), fore: mg(X.fore), foreBoth: X.foreBoth, sacs: X.sacs, eye3: X.eye3 };
}

function t3Mob(e) {
  t3SkinTex();
  const gc = T3.gc = T3.gc || {}, G = (k, f) => gc[k] || (gc[k] = f());
  const S = STY[e.type] || STY.demon, T = TYPES[e.type] || TYPES.demon, mo = (VARS[e.type] && VARS[e.type][e.v | 0] && VARS[e.type][e.v | 0][2]) || {};
  const sc = T.sc * (e.hs || 1), wsc = mo.ws || 1, mc = T3.mc = T3.mc || {};
  const isD = e.type === 'demon', vr = isD ? (VARS.demon[e.v | 0] || VARS.demon[0]) : null;   // forme e armi delle varianti (per ora solo i demoni)
  const mkey = isD ? 'demon#' + (e.v | 0) : e.type;   // ogni variante ha i suoi materiali (colori)
  const kwA = isD ? (mo.lw || 7) / 7 : 1, kwR = isD ? (mo.lwR || mo.lw || 7) / 7 : 1, kwL = isD ? ((mo.lw || 7) + 1) / 8 : 1, akL = isD ? mo.armL || 1 : 1, akR = isD ? mo.armR || 1 : 1;
  if (!mc[mkey]) {
    const ec = S.eye || '#ffe000';
    if (!T3.eyeGlow) {   // alone degli occhi: bianco al centro, sfuma a zero (il colore lo da il materiale)
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,0.8)'); r.addColorStop(0.5, 'rgba(255,255,255,0.22)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = r; x.fillRect(0, 0, 64, 64); T3.eyeGlow = new THREE.CanvasTexture(c);
    }
    mc[mkey] = {
      skin: new THREE.MeshStandardMaterial({ map: T3.skinTex, bumpMap: T3.skinBump, bumpScale: 1.6, vertexColors: true, emissive: 0xff4a10, emissiveMap: T3.glowTex, emissiveIntensity: 0.5, roughness: 0.58, metalness: 0.05 }),
      bone: new THREE.MeshStandardMaterial({ map: T3.boneTex, bumpMap: T3.boneBump, bumpScale: 1.2, vertexColors: true, roughness: 0.5 }),
      flesh: new THREE.MeshStandardMaterial({ color: 0x8a1822, vertexColors: true, roughness: 0.28, emissive: 0x2a0204, emissiveIntensity: 0.6 }),
      tongue: new THREE.MeshStandardMaterial({ color: 0x9a1e2c, vertexColors: true, roughness: 0.22 }),
      drool: new THREE.MeshStandardMaterial({ color: 0xdfe8e0, vertexColors: true, roughness: 0.05, transparent: true, opacity: 0.45 }),
      eye: new THREE.MeshBasicMaterial({ map: T3.eyeTex, fog: false }),
      glow: new THREE.SpriteMaterial({ map: T3.eyeGlow, color: ec, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    };
    if (S.alpha) for (const k in mc[mkey]) if (k !== 'eye' && k !== 'glow') { mc[mkey][k].transparent = true; mc[mkey][k].opacity = S.alpha; }
    if (isD) { const LK = T3LOOK[e.v | 0] || T3LOOK[0], q = mc[mkey]; t3Tint(q.skin, LK.skin, LK.keep, mkey + 's'); t3Tint(q.bone, LK.bone, 0.3, mkey + 'b'); q.skin.emissive.set(LK.glow); q.eye.color.set(LK.eye); q.glow.color.set(LK.halo); q.plasma = new THREE.MeshBasicMaterial({ color: LK.halo }); }   // colori della variante
  }
  const D = G('demon', t3DemonGeos), eyeGeo = G('eye', () => new THREE.SphereGeometry(0.5, 16, 12));
  const M = mc[mkey], g = new THREE.Group(), det = [], all = [], eyes = [];
  const mesh = (geo, mat, p, o) => { const m = new THREE.Mesh(geo, mat); (p || g).add(m); if (!(o && o.keep)) all.push(m); if (o && o.det) det.push(m); return m; };
  const grp = (p, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); p.add(o); return o; };
  const body = grp(g, 0, 0.45, 0); mesh(D.pelvis, M.skin, body);
  if (isD && mo.belly) { const bk = mo.belly / 10, bm = mesh(G('belly', () => t3Blob(0.2, 0.17, 0.16)), M.skin, body); bm.position.set(0, -0.02, 0.06); bm.scale.set(wsc * (0.8 + 0.2 * bk), 0.8 + 0.2 * bk, 0.8 + 0.2 * bk); }   // pancia gonfia
  const chest = grp(body, 0, 0.1, 0); mesh(D.torso, M.skin, chest).scale.x = wsc; mesh(D.torsoBone, M.bone, chest).scale.x = wsc;
  if (isD && mo.hump) { const hm = mesh(G('hump', () => t3Blob(0.1, 0.09, 0.1)), M.skin, chest); hm.position.set(0.08 * wsc, 0.2, -0.1); hm.scale.setScalar(mo.hump / 12); }   // gobba sulla schiena
  const hn = isD ? (mo.hunch || 0) : 0, neck = grp(chest, 0, 0.2 - hn * 0.006, 0.05 + hn * 0.005); mesh(D.neck, M.skin, neck);   // schiena curva: la testa scende in avanti
  const head = grp(neck, 0, 0.08, 0.03); head.scale.setScalar(1.22 * (isD ? mo.headS || 1 : 1)); mesh(D.head, M.skin, head); mesh(D.headBone, M.bone, head);
  mesh(D.teeth, M.bone, head, { det: true }); mesh(D.gums, M.flesh, head, { det: true });
  const jaw = grp(head, 0, -0.07, 0.03); mesh(D.jaw, M.skin, jaw); mesh(D.jawTeeth, M.bone, jaw, { det: true });
  const tongue = mesh(D.tongue, M.tongue, jaw, { det: true }); tongue.position.set(0, 0.004, 0.1); mesh(D.drool, M.drool, jaw, { det: true });
  for (const s of [-1, 1]) {   // occhi gialli con pupilla a fessura + alone che li rende visibili da lontano
    const eye = mesh(eyeGeo, M.eye, head, { keep: true }); eye.position.set(s * 0.073, 0.047, 0.142); eye.scale.set(0.058, 0.058, 0.05); eye.rotation.y = -s * 0.2; eye.userData.by = 0.058;
    const gl = new THREE.Sprite(M.glow); gl.position.set(s * 0.078, 0.047, 0.172); head.add(gl); eyes.push([eye, gl]);
  }
  const elbows = [], arms = [-1, 1].map(s => {
    const kw = s > 0 ? kwR : kwA, ak = s > 0 ? akR : akL;   // spessore e lunghezza del braccio (il destro puo essere gigante)
    const a = grp(chest, s * 0.28 * wsc, 0.17, 0); mesh(D.upperArm, M.skin, a).scale.set(s * kw, ak, kw); mesh(D.upperBone, M.bone, a).scale.set(s * kw, ak, kw);
    const el = grp(a, 0, -0.28 * ak, 0); el.rotation.x = -0.35; elbows.push(el); mesh(D.fore, M.skin, el).scale.set(s * kw, ak, kw); mesh(D.foreBone, M.bone, el).scale.set(s * kw, ak, kw);
    return a;
  });
  const gun = !!(vr && (vr[0] === 'shotgun' || vr[0] === 'rifle'));
  if (vr && vr[0]) {   // arma nel pugno destro: segue braccio e avambraccio; le armi da fuoco puntano lungo il braccio, le altre in avanti
    const wg = grp(elbows[1], 0, -0.32 * akR, 0.035 * kwR), wo = vr[1] || {};
    wg.rotation.x = gun ? 2.85 : 1.45; wg.scale.setScalar(0.85 * (wo.sc || 1) * (0.8 + 0.2 * akR));
    for (const p of t3PropGeo('wp_' + e.type + '_' + (e.v | 0), B => t3Weapon(B, vr[0], wo), 0.5)) mesh(p.g, p.m, wg);
  }
  if (isD) {   // ornamenti della variante: corna, spuntoni, placche, bolle, sacche di plasma, terzo occhio
    const XT = G('xt' + (e.v | 0), () => t3Extras(e.v | 0));
    if (XT.head) mesh(XT.head, M.bone, head);
    if (XT.chest) mesh(XT.chest, M.bone, chest).scale.x = wsc;
    if (XT.chestSkin) mesh(XT.chestSkin, M.skin, chest).scale.x = wsc;
    if (XT.bodySkin) mesh(XT.bodySkin, M.skin, body).scale.x = wsc;
    if (XT.fore) for (const el of XT.foreBoth ? elbows : [elbows[1]]) mesh(XT.fore, M.bone, el);
    for (const [x, y, z, r] of XT.sacs) { const sac = mesh(G('sac', () => new THREE.SphereGeometry(1, 10, 8)), M.plasma, chest); sac.position.set(x * wsc, y, z); sac.scale.setScalar(r); }
    if (XT.eye3) { const eye = mesh(eyeGeo, M.eye, head, { keep: true }); eye.position.set(0, 0.125, 0.15); eye.scale.set(0.045, 0.045, 0.04); eye.userData.by = 0.045; const gl = new THREE.Sprite(M.glow); gl.position.set(0, 0.125, 0.172); head.add(gl); eyes.push([eye, gl]); }
  }
  const knees = [], ankles = [], legs = [-1, 1].map(s => {
    const l = grp(g, s * 0.12, 0.44, 0); mesh(D.thigh, M.skin, l).scale.set(kwL, 1, kwL);
    const kn = grp(l, 0, -0.2, 0.12); mesh(D.shin, M.skin, kn).scale.set(kwL, 1, kwL); mesh(D.kneeBone, M.bone, kn).scale.set(kwL, 1, kwL);
    const an = grp(kn, 0, -0.22, -0.07); mesh(D.foot, M.skin, an).scale.set(kwL, 1, kwL); mesh(D.footBone, M.bone, an).scale.set(kwL, 1, kwL);
    knees.push(kn); ankles.push(an); return l;
  });
  const tail = []; let par = body;
  for (let i = 0; i < 4; i++) { const sg = grp(par, 0, i ? 0 : -0.14, i ? -0.16 : -0.14); mesh(D.tail[i].skin, M.skin, sg); mesh(D.tail[i].bone, M.bone, sg); tail.push(sg); par = sg; }
  g.rotation.order = 'YXZ'; g.scale.setScalar(sc);
  g.userData = { mo: isD ? mo : {}, gun, arms, elbows, legs, knees, ankles, body, chest, neck, head, jaw, tongue, tail, eyes, det, all, s: {}, px: e.x, py: e.y, ph: 0, hd: 0, yaw: null, yawRate: 0, spd: 0, spdPrev: 0, stepIdx: 0, atkT: 0, hp: e.hp, hurt: 0, sc, seed: (e.x * 7 + e.y * 13) % 6.28, lod: null, close: null, dead: false };
  return g;
}


// Movimento: molle e inerzia. Ogni arto e un sistema molla-smorzatore che insegue un obiettivo, quindi
// ha ritardo, rimbalzo e oscillazione residua. Passo guidato dalla distanza percorsa (i piedi non scivolano).
function t3Anim(m, e, mv, d2) {
  const u = m.userData, dt = Math.min(0.05, T3.dt || 0.016), t = tNow + u.seed, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  if (!e.alive && !u.deadEyes) { u.deadEyes = true; u.eyes.forEach(([a, b]) => { a.visible = false; b.visible = false; }); }
  const near = d2 < 169;
  const eyeFx = (squint) => {   // occhi gialli: sfarfallano, si stringono quando attacca, sbattono le palpebre; l'alone resta un puntino piccolo a qualunque distanza (il corpo emerge dal buio solo da vicino)
    const fl = 0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 5.3), sq = (squint ? 0.5 : 1) * ((t % 4.3) < 0.12 ? 0.1 : 1), gw = (0.04 + Math.sqrt(d2) * 0.0115) / (1.22 * u.sc);
    u.eyes.forEach(([a, b]) => { a.scale.y = (a.userData.by || 0.04) * sq; b.scale.set(gw * fl, gw * fl * (0.55 + 0.45 * sq), 1); });
  };
  if (u.lod !== near) { u.lod = near; u.close = null; u.all.forEach(o => { o.visible = near; }); }   // da lontano restano solo gli occhi
  if (!near) { u.yaw = u.hd; m.rotation.y = u.yaw; u.spd = 0; if (e.alive) eyeFx(false); return; }
  const close = d2 < 64; if (u.close !== close) { u.close = close; u.det.forEach(o => { o.visible = close; }); }
  const sp = (n, tg, k, c) => { const s = u.s[n] || (u.s[n] = { x: 0, v: 0 }); s.v += (k * (tg - s.x) - c * s.v) * dt; s.x += s.v * dt; return s.x; };
  const kick = (n, v) => { (u.s[n] || (u.s[n] = { x: 0, v: 0 })).v += v; };
  if (u.yaw === null) u.yaw = u.hd;
  // ---- MORTE: cade all'indietro con rimbalzo, ginocchia che cedono, braccia e mascella molli
  if (!e.alive) {
    if (!u.dead) { u.dead = true; kick('fall', -3); u.eyes.forEach(([a, b]) => { a.visible = false; b.visible = false; }); }
    m.rotation.y = u.yaw; m.rotation.x = -sp('fall', 1.45, 38, 5); m.position.y += 0.05 * Math.min(1, e.deathTimer / 0.5);
    const bn = !!e.burned;   // morto bruciato: i muscoli si contraggono, braccia alzate e gomiti piegati, gambe raccolte
    u.body.rotation.set(sp('dB', bn ? 0.35 : 0.1, 30, 5), 0, 0); u.chest.rotation.set(0.1, 0, 0);
    u.legs.forEach((l, i) => { l.rotation.x = sp('dl' + i, bn ? 1.25 + i * 0.2 : 0.9 + i * 0.35, 40, 5); u.knees[i].rotation.x = sp('dk' + i, bn ? 1.75 : 1.1, 40, 5); });
    u.arms.forEach((a, i) => { a.rotation.x = sp('arm' + i, bn ? -1.5 + i * 0.1 : (i ? -0.2 : 0.5), 18, 3); u.elbows[i].rotation.x = sp('elb' + i, bn ? -1.9 : -0.5, 18, 3); });
    u.jaw.rotation.x = sp('jaw', bn ? 1.15 : 0.9, 40, 5); u.neck.rotation.x = sp('head', -0.5, 30, 4) * 0.5; u.head.rotation.x = u.neck.rotation.x; return;
  }
  const atk = e.state === 'attack', sum = e.state === 'summon', cow = e.state === 'cower';
  // ---- girata progressiva: il mostro non scatta, ruota; la testa anticipa e il corpo si inclina in curva
  let dy = u.hd - u.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  const st = cl(dy, -(atk ? 9 : 6) * dt, (atk ? 9 : 6) * dt); u.yaw += st; u.yawRate += (st / dt - u.yawRate) * Math.min(1, dt * 10); m.rotation.y = u.yaw; m.rotation.x = 0;
  // ---- velocita liscia e accelerazione: guidano inclinazione, passo e rimbalzi
  u.spd += (mv / dt - u.spd) * Math.min(1, dt * 8); const acc = (u.spd - u.spdPrev) / dt; u.spdPrev = u.spd;
  const sf = cl(u.spd / 1.8, 0, 1); u.ph += mv * 5.2; const ph = u.ph, sw = Math.sin(ph);
  const stepIdx = Math.floor(ph / Math.PI);
  if (stepIdx !== u.stepIdx) { u.stepIdx = stepIdx; kick('bounce', -1.3 * sf); kick('jaw', 2.4 * sf); kick('head', (Math.random() - 0.5) * 3 * sf); kick('tX0', 1.5 * sf); }   // ogni passo: scossone
  // ---- attacco: carica, affondo, morso, recupero (1,1 s)
  u.atkT = atk ? u.atkT + dt : 0;
  const p = (u.atkT % 1.1) / 1.1, wind = atk && p < 0.38, strike = atk && p >= 0.38 && p < 0.52, lunge = strike ? Math.sin((p - 0.38) / 0.14 * Math.PI) : 0;
  t3Flinch(u, e, dt, kick);   // colpito: rinculo e urlo (un colpo secco), o sussulto leggero se il danno e continuo (rissa tra mostri)
  u.hp = e.hp; u.hurt = Math.max(0, u.hurt - dt);
  // ---- busto
  const pitch = sp('pitch', 0.3 + (u.mo.bend || 0) * 1.3 + sf * 0.18 + cl(acc * 0.05, -0.25, 0.3) + (wind ? -0.45 : 0) + (strike ? 0.55 : 0) + (sum ? -0.4 : 0) + (cow ? 0.5 : 0), 70, 9);
  const bounce = sp('bounce', 0, 80, 6), roll = sp('roll', -u.yawRate * 0.05 + sw * 0.07 * sf + (u.mo.limp ? (-0.08 + sw * 0.08) * sf : 0), 60, 8);
  const twist = sp('twist', Math.cos(ph) * 0.22 * sf + (wind ? 0.5 : 0) + (strike ? -0.7 : 0), 55, 7);          // il torace ruota contro il bacino
  const chestP = sp('chestP', 0.1 + (wind ? -0.25 : 0) + (strike ? 0.35 : 0) + Math.sin(t * 2.3) * 0.03 * (1 - sf), 60, 8), br = Math.sin(t * 2.6 + sf * 3) * 0.5 + 0.5;
  u.body.position.y = 0.45 - 0.04 * (1 - sf) - (cow ? 0.12 : 0) - (wind ? 0.05 : 0) + bounce * 0.035;
  if (u.mo.limp) u.body.position.y -= 0.04 * Math.max(0, sw) * sf;   // zoppia: il corpo affonda a ogni passo sulla gamba corta
  u.body.rotation.set(pitch, -twist * 0.4, roll); u.chest.rotation.set(chestP, twist, roll * 0.6); u.chest.scale.set(1 + br * 0.03, 1 + br * 0.05, 1 + br * 0.03);   // respira
  if (cow) m.rotation.z = Math.sin(t * 40) * 0.03; else m.rotation.z = 0;
  if (lunge) { m.position.x += Math.sin(u.yaw) * lunge * 0.14; m.position.z += Math.cos(u.yaw) * lunge * 0.14; }
  // ---- testa: resta stabile rispetto al mondo, anticipa le curve, annusa da ferma, scatta quando morde
  const hp = sp('head', -(pitch + chestP) * 0.7 + 0.12 + (wind ? -0.3 : 0) + (strike ? 0.5 : 0) + (u.hurt > 0 ? -0.5 : 0) + bounce * 0.12, 90, 9);
  const hy = sp('headY', cl(u.yawRate * 0.07, -0.5, 0.5) + Math.sin(t * 0.8) * 0.12 * (1 - sf), 80, 8), hr = sp('headR', Math.sin(t * 1.1) * 0.1 - roll * 0.8, 70, 8);
  u.neck.rotation.set(hp * 0.5, hy * 0.6, hr * 0.5); u.head.rotation.set(hp * 0.5, hy * 0.4, hr * 0.5);
  // ---- bocca: la mascella e una molla pigra che sbatte a ogni passo; urla se colpito, si spalanca e scatta nel morso
  const jt = u.hurt > 0 ? 0.8 : sum ? 0.85 : wind ? 0.35 + p * 1.2 : strike ? (p < 0.47 ? 0.95 : -0.05) : 0.1 + Math.sin(t * 3.1) * 0.04 + sf * 0.12, jw = sp('jaw', jt, 160, 9);
  u.jaw.rotation.x = Math.max(-0.1, jw); u.tongue.position.z = 0.1 + Math.max(0, jw) * 0.04; u.tongue.rotation.x = Math.sin(t * 9) * 0.12 * Math.max(0, jw);
  // ---- braccia: oscillano al contrario delle gambe con ritardo; si alzano per colpire, tremano quando evoca
  u.arms.forEach((a, i) => {
    const aim = u.gun && atk, tg = aim ? (i ? -1.5 : -1.2) : sum ? -2.6 + Math.sin(t * 22) * 0.12 : cow ? -2.7 : atk ? (wind ? (i ? -2.7 : -1.9) : strike ? (i ? 0.1 : -0.6) : -0.7) : (i ? sw : -sw) * 0.85 * sf - 0.15 - 0.1 * Math.sin(t * 1.4 + i);
    a.rotation.x = sp('arm' + i, tg, atk ? 220 : 55, atk ? 14 : 6); a.rotation.z = (i ? -1 : 1) * (0.08 + sf * 0.06 + 0.05 * Math.sin(t * 1.7 + i));
    u.elbows[i].rotation.x = sp('elb' + i, aim ? -0.15 : -0.35 - ((i ? sw : -sw) > 0 ? 0.6 * sf : 0.1 * sf) - (wind ? 1 : 0) + (strike ? 0.9 : 0), 90, 8);
  });
  // ---- gambe: anca, ginocchio che si piega quando il piede si solleva, caviglia che compensa
  u.legs.forEach((l, i) => {
    const o = i ? Math.PI : 0, a = Math.sin(ph + o), lift = Math.max(0, Math.cos(ph + o)), lk = u.mo.limp && i ? 0.4 : 1;   // zoppia: la gamba destra si trascina
    const hip = sp('hip' + i, a * 0.75 * sf * lk + (cow ? 0.6 : 0.1) + (wind ? -0.1 : 0) + (strike ? (i ? 0.5 : -0.2) : 0), 140, 14), knee = 0.25 + lift * 0.95 * sf * lk + (cow ? 0.7 : 0) + (wind ? 0.35 : 0);
    l.rotation.x = hip; u.knees[i].rotation.x = knee; u.ankles[i].rotation.x = -hip * 0.6 - (knee - 0.25) * 0.4 + lift * 0.4 * sf;
  });
  // ---- coda: ogni segmento segue il precedente con piu ritardo, frusta nelle curve e rimbalza con i passi
  u.tail.forEach((sg, i) => {
    sg.rotation.y = sp('tY' + i, -u.yawRate * 0.12 * (i + 1) + Math.sin(t * 2.2 - i * 0.8) * (0.18 + 0.25 * sf), 50 - i * 8, 4);
    sg.rotation.x = sp('tX' + i, -bounce * 0.15 * (i + 1) + 0.05 * i + (wind ? -0.3 : 0), 40 - i * 6, 3.5);
  });
  // ---- occhi
  eyeFx(atk || sum);
}

// =====================================================================================================================
// DEMONE DEL PIANO 1 DAL MODELLO 3D (Demone_livello_1.glb)
// Una sola mesh con scheletro (38 ossa, texture colore + rilievo) al posto del demone fatto a pezzi. I dati del modello sono in mobs.js
// (DEMON_MODEL_B64). Le pose si calcolano a codice: ogni osso ruota negli assi del mondo "a riposo" (X laterale, Y su, Z avanti),
// quindi le molle e gli angoli di t3Anim valgono anche qui. Se il modello non si carica, il gioco usa il vecchio demone procedurale.
// =====================================================================================================================
// Versioni semplificate del demone (livelli di dettaglio). Si raggruppano i vertici vicini (stessa cella 3D e stessa zona di texture) e se ne tiene uno per gruppo,
// il piu vicino al centro del gruppo: conserva i suoi pesi sulle ossa, la normale e le coordinate texture, quindi si anima e si illumina come l'originale.
function t3GlbDecimate(src, cell, uvc) {
  const A = src.attributes, P = A.position.array, NO = A.normal.array, UV = A.uv.array, SI = A.skinIndex.array, SW = A.skinWeight.array, I = src.index.array, nv = P.length / 3;
  const cl = new Map(), cid = new Int32Array(nv), sum = [];
  for (let i = 0; i < nv; i++) {
    const k = Math.floor(P[i * 3] / cell) + ',' + Math.floor(P[i * 3 + 1] / cell) + ',' + Math.floor(P[i * 3 + 2] / cell) + ',' + Math.floor(UV[i * 2] / uvc) + ',' + Math.floor(UV[i * 2 + 1] / uvc);
    let c = cl.get(k); if (c === undefined) { c = sum.length; cl.set(k, c); sum.push([0, 0, 0, 0]); }
    cid[i] = c; const q = sum[c]; q[0] += P[i * 3]; q[1] += P[i * 3 + 1]; q[2] += P[i * 3 + 2]; q[3]++;
  }
  const best = new Int32Array(sum.length).fill(-1), bd = new Float64Array(sum.length).fill(1e9);
  for (let i = 0; i < nv; i++) {
    const c = cid[i], q = sum[c], dx = P[i * 3] - q[0] / q[3], dy = P[i * 3 + 1] - q[1] / q[3], dz = P[i * 3 + 2] - q[2] / q[3], d = dx * dx + dy * dy + dz * dz;
    if (d < bd[c]) { bd[c] = d; best[c] = i; }
  }
  const idx = [];
  for (let t = 0; t < I.length; t += 3) { const a = cid[I[t]], b = cid[I[t + 1]], c = cid[I[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  const map = new Int32Array(sum.length).fill(-1), order = []; let cnt = 0;
  for (const c of idx) if (map[c] < 0) { map[c] = cnt++; order.push(c); }
  const pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3), uv = new Float32Array(cnt * 2), si = new Uint16Array(cnt * 4), sw = new Float32Array(cnt * 4);
  for (let j = 0; j < cnt; j++) {
    const v = best[order[j]];
    for (let k = 0; k < 3; k++) { pos[j * 3 + k] = P[v * 3 + k]; nor[j * 3 + k] = NO[v * 3 + k]; }
    uv[j * 2] = UV[v * 2]; uv[j * 2 + 1] = UV[v * 2 + 1];
    for (let k = 0; k < 4; k++) { si[j * 4 + k] = SI[v * 4 + k]; sw[j * 4 + k] = SW[v * 4 + k]; }
  }
  const ni = new Uint16Array(idx.length); for (let k = 0; k < idx.length; k++) ni[k] = map[idx[k]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(new THREE.BufferAttribute(ni, 1));
  return g;
}
function t3GlbLoad() {
  if (T3.glb) return T3.glb;
  const G = T3.glb = { ok: false };
  try {
    if (typeof DEMON_MODEL_B64 !== 'string' || typeof THREE.SkinnedMesh !== 'function') throw new Error('dati del modello o motore non disponibili');
    const bin = atob(DEMON_MODEL_B64), n = bin.length, u8 = new Uint8Array(n);
    for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'DMN1') throw new Error('formato dei dati non riconosciuto');
    const jl = new DataView(u8.buffer).getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + jl))), base = 8 + jl, B = meta.blobs, nv = meta.nv;
    const U16 = (k, c) => new Uint16Array(u8.buffer, base + B[k][0], c), I8 = (k, c) => new Int8Array(u8.buffer, base + B[k][0], c), U8 = (k, c) => new Uint8Array(u8.buffer, base + B[k][0], c);
    const pq = U16('pos', nv * 3), nq = I8('nor', nv * 3), uq = U16('uv', nv * 2), jq = U8('jnt', nv * 4), wq = U8('wgt', nv * 4);
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
    for (let i = 0; i < nv * 3; i++) { pos[i] = meta.pmin[i % 3] + pq[i] * meta.pr[i % 3]; nor[i] = nq[i] / 127; }
    for (let i = 0; i < nv * 2; i++) uv[i] = uq[i] / 65535;
    for (let i = 0; i < nv * 4; i++) { si[i] = jq[i]; sw[i] = wq[i] / 255; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.setIndex(new THREE.BufferAttribute(U16('idx', meta.ni).slice(), 1));
    const mkTex = (k) => {   // JPEG decodificato dal browser; la texture si carica da sola appena l'immagine e pronta
      const img = new Image(), t = new THREE.Texture(img); t.flipY = false; t.anisotropy = 4; img.onload = () => { t.needsUpdate = true; };
      img.src = URL.createObjectURL(new Blob([U8(k, B[k][1])], { type: 'image/jpeg' })); return t;
    };
    const qa = (a) => new THREE.Quaternion(a[0], a[1], a[2], a[3]), I = {};
    meta.bones.forEach((b, i) => { I[b.n] = i; });
    Object.assign(G, { meta, geo, I, alb: mkTex('alb'), nrm: mkTex('nrm'), bi: meta.bones.map(b => new THREE.Matrix4().fromArray(b.ibm)), A: meta.bones.map(b => qa(b.A)), W: meta.bones.map(b => qa(b.W)), hips: meta.bones[0].t });
    const wp = (nm) => meta.bones[I[nm]].wp, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    G.legs = { Left: { t1: sub(wp('LeftLeg'), wp('LeftUpLeg')), t2: sub(wp('LeftFoot'), wp('LeftLeg')) }, Right: { t1: sub(wp('RightLeg'), wp('RightUpLeg')), t2: sub(wp('RightFoot'), wp('RightLeg')) } };
    G.ay0 = G.legs.Left.t1[1] + G.legs.Left.t2[1];   // quota della caviglia sotto l'anca a riposo: serve a tenere i piedi per terra quando le gambe si piegano
    G.lat = {};   // asse locale dell'osso della coscia che corrisponde alla larghezza del corpo (per ingrossare o assottigliare le gambe)
    for (const nm of ['LeftUpLeg', 'RightUpLeg']) { let best = 0, bv = 0; for (let a = 0; a < 3; a++) { const v = new THREE.Vector3(+(a === 0), +(a === 1), +(a === 2)).applyQuaternion(G.W[I[nm]]); if (Math.abs(v.x) > bv) { bv = Math.abs(v.x); best = a; } } G.lat[nm] = best; }
    const qhc = G.W[I.Head].clone().conjugate(); G.qh = qhc; G.hfw = new THREE.Vector3(0, 0, 1).applyQuaternion(qhc); G.hup = new THREE.Vector3(0, 1, 0).applyQuaternion(qhc);
    const basis = (xv, yv) => { const Y = new THREE.Vector3().fromArray(yv).normalize(), X = new THREE.Vector3().fromArray(xv); X.addScaledVector(Y, -X.dot(Y)).normalize(); const Z = new THREE.Vector3().crossVectors(X, Y); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); };
    G.wq = { melee: basis([0.94, 0, 0.35], [-0.35, 0, 0.94]), gun: basis([0, 1, 0], [1, 0, 0]) };   // orientazione dell'arma nel pugno (assi del mondo a riposo)
    try { G.lod = [geo, t3GlbDecimate(geo, 0.03, 0.05), t3GlbDecimate(geo, 0.06, 0.09)]; } catch (e2) { G.lod = [geo]; console.error('Livelli di dettaglio del demone non disponibili:', e2); }   // 0 = completo (12.626 triangoli), 1 = circa la meta, 2 = circa un quinto
    G.ok = true;
  } catch (err) { G.ok = false; G.err = err; console.error('Modello 3D del demone non caricato:', err); }
  return G;
}

function t3WMats(v) {   // materiali del demone 3D: uno per variante (stessa texture del modello, tinta e colore delle crepe/occhi diversi)
  const mw = T3.mw = T3.mw || {}, key = 'demon#' + v; if (mw[key]) return mw[key];
  const G = T3.glb; t3SkinTex();
  const LK = T3LOOK[v] || T3LOOK[0];
  if (!T3.eyeGlow) {   // alone degli occhi (identico a quello del demone procedurale)
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,0.8)'); r.addColorStop(0.5, 'rgba(255,255,255,0.22)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = r; x.fillRect(0, 0, 64, 64); T3.eyeGlow = new THREE.CanvasTexture(c);
  }
  const mk = (skinned) => {
    const m = new THREE.MeshStandardMaterial({ map: G.alb, normalMap: G.nrm, roughness: 0.78, metalness: 0.02, emissive: new THREE.Color(LK.glow), emissiveMap: T3.glowTex, emissiveIntensity: 0.3 });
    m.color.setScalar(1.35); m.normalScale.set(1.1, 1.1); if (skinned) m.skinning = true; return m;   // (skinning: serve alle versioni di three dove il flag e sul materiale)
  };
  const q = { skin: mk(true), blob: mk(false), eye: new THREE.MeshBasicMaterial({ map: T3.eyeTex, fog: false, color: new THREE.Color(LK.eye) }),
    glow: new THREE.SpriteMaterial({ map: T3.eyeGlow, color: LK.halo, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), plasma: new THREE.MeshBasicMaterial({ color: LK.halo }) };
  const kp = 0.3 + 0.5 * LK.keep;   // quanto resta dei colori originali del modello sotto la tinta della variante
  t3Tint(q.skin, LK.skin, kp, key + 'ws'); t3Tint(q.blob, LK.skin, kp, key + 'wb');
  return (mw[key] = q);
}

const T3W = { q: new THREE.Quaternion(), e: new THREE.Euler() };
function t3WR(u, i, rx, ry, rz) {   // ruota l'osso i di (rx, ry, rz) negli assi del mondo a riposo (X laterale, Y su, Z avanti), relativi alla posa del genitore
  const G = T3.glb; T3W.e.set(rx, ry, rz, 'XYZ'); T3W.q.setFromEuler(T3W.e);
  u.sk[i].quaternion.copy(G.A[i]).multiply(T3W.q).multiply(G.W[i]);
}
function t3WDefPose() { return { pitch: 0.3, chestP: 0.1, twist: 0, roll: 0, hunch: 0, hp: 0.12, hy: 0, hr: 0, jaw: 0.1, arm0: -0.15, arm1: -0.15, elb0: -0.35, elb1: -0.35, abd0: 0, abd1: 0, hip0: 0, hip1: 0, knee0: 0.05, knee1: 0.05, ank0: 0, ank1: 0, toe0: 0, toe1: 0, hy0: 0, br: 0, cloth: 0.1, noDy: false }; }
function t3WPose(u, p) {   // applica la posa p a tutto lo scheletro (indice 0 = lato destro del mostro, 1 = sinistro, come le braccia/gambe del demone procedurale)
  const G = T3.glb, I = G.I, sk = u.sk;
  t3WR(u, 0, p.pelP || 0, p.pelY || 0, p.pelR || 0);   // bacino: gira e s'inclina a ogni passo
  t3WR(u, I.Spine, p.pitch * 0.55, -p.twist * 0.2, p.roll * 0.5 + (p.w0 || 0));   // w0, w1, w2: onda laterale della colonna (ogni tratto in ritardo sul precedente)
  t3WR(u, I.Spine1, p.pitch * 0.25 + p.chestP * 0.5, p.twist * 0.5, p.roll * 0.3 + (p.w1 || 0));
  t3WR(u, I.Spine2, p.pitch * 0.2 + p.chestP * 0.5 + p.hunch, p.twist * 0.5, p.roll * 0.3 + (p.w2 || 0));
  sk[I.Spine2].scale.set(1 + p.br * 0.02, 1 + p.br * 0.03, 1 + p.br * 0.02);   // respiro
  t3WR(u, I.Neck, p.hp * 0.5, p.hy * 0.6, p.hr * 0.5); t3WR(u, I.Head, p.hp * 0.5, p.hy * 0.4, p.hr * 0.5);
  t3WR(u, I.Jaw, Math.max(-0.1, p.jaw), 0, 0);
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, sd = i ? 'Left' : 'Right', h = p['hip' + i], k = p['knee' + i];
    t3WR(u, I[sd + 'Shoulder'], 0, -s * (p['shy' + i] || 0), s * (p['shz' + i] || 0));   // spalla: avanza con il braccio che va avanti
    t3WR(u, I[sd + 'Arm'], p['arm' + i], 0, -s * (1.309 - p['abd' + i]));   // braccio: prima si abbassa dalla posa a T (75 gradi), poi oscilla avanti/indietro
    t3WR(u, I[sd + 'ForeArm'], 0, s * p['elb' + i], 0);   // gomito: cerniera che si piega in avanti
    t3WR(u, I[sd + 'UpLeg'], h, 0, 0); t3WR(u, I[sd + 'Leg'], k, 0, 0); t3WR(u, I[sd + 'Foot'], -(h + k) + p['ank' + i], 0, 0); t3WR(u, I[sd + 'ToeBase'], p['toe' + i], 0, 0);   // il piede resta piatto
  }
  for (let c = 1; c <= 4; c++) { const w = p.cloth * (1 + (c - 1) * 0.3); t3WR(u, I['FrontCloth' + c], w, 0, 0); t3WR(u, I['BackCloth' + c], w * 0.8, 0, 0); }   // perizoma che dondola
  const rc = (lg, h, k) => lg.t1[1] * Math.cos(h) - lg.t1[2] * Math.sin(h) + lg.t2[1] * Math.cos(h + k) - lg.t2[2] * Math.sin(h + k);
  const dy = p.noDy ? 0 : G.ay0 - Math.min(rc(G.legs.Left, p.hip1, p.knee1), rc(G.legs.Right, p.hip0, p.knee0));   // il bacino scende quanto serve perche il piede d'appoggio resti per terra
  sk[0].position.set(G.hips[0] + (p.hx0 || 0), G.hips[1] + dy + p.hy0, G.hips[2]);
}

// occhi: sfera con pupilla a fessura + alone additivo (si vedono nel buio da lontano); restano accesi anche quando il corpo e nascosto dalla distanza
function t3WAddEyes(G, M, hb, v, eyes, eyeGeo) {
  const yAx = new THREE.Vector3(0, 1, 0);
  const addEye = (pos, d, by, s) => {
    const eye = new THREE.Mesh(eyeGeo, M.eye); eye.position.copy(pos); eye.scale.set(by, by, by * 0.85); eye.userData.by = by; eye.quaternion.copy(G.qh).multiply(new THREE.Quaternion().setFromAxisAngle(yAx, -s * 0.2)); hb.add(eye);
    const gl = new THREE.Sprite(M.glow); gl.position.copy(pos).addScaledVector(G.hfw, d); hb.add(gl); eyes.push([eye, gl]);
  };
  addEye(new THREE.Vector3().fromArray(G.meta.eyes[0]), 0.014, 0.03, 1); addEye(new THREE.Vector3().fromArray(G.meta.eyes[1]), 0.014, 0.03, -1);
  if (v === 2) addEye(new THREE.Vector3().fromArray(G.meta.eyes[0]).add(new THREE.Vector3().fromArray(G.meta.eyes[1])).multiplyScalar(0.5).addScaledVector(G.hup, 0.055), 0.014, 0.034, 0);   // terzo occhio dell'astuto
}
// Demone lontano (oltre 15 celle): solo gli occhi, senza ossa ne mesh. Si vede soltanto il suo sguardo nel buio, come prima, ma non pesa sul processore (un demone
// intero sono 38 ossa, uno scheletro, una mesh e l'arma). Quando ci si avvicina t3Sync lo sostituisce con il modello vero e lo stato passa al nuovo.
const T3W_FULL = 15 * 15, T3W_UP = [7.5 * 7.5, 10.5 * 10.5], T3W_DN = [6.5 * 6.5, 9.5 * 9.5];   // T3W_UP/DN: soglie (al quadrato) per passare al livello piu semplice / piu ricco, con isteresi
function t3WHeadRef(G) {   // dove sta la testa nella posa iniziale (uguale per tutte le varianti): si ricava una volta sola da un demone di prova
  if (G.hr) return G.hr;
  const proto = t3MobW({ x: 0, y: 0, type: 'demon', v: 0, hp: 1, hs: 1 }, true), rg = proto.children[0], hb = proto.userData.sk[G.I.Head];
  proto.updateMatrixWorld(true);
  const mm = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(rg.matrixWorld).invert(), hb.matrixWorld), pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc3 = new THREE.Vector3();
  mm.decompose(pos, q, sc3);
  return (G.hr = { pos, q });
}
function t3MobWLite(e) {
  const G = t3GlbLoad(); if (!G.ok) throw (G.err || new Error('modello del demone non disponibile'));
  const gc = T3.gc = T3.gc || {}, GG = (k, f) => gc[k] || (gc[k] = f());
  const T = TYPES[e.type] || TYPES.demon, vr = VARS.demon[e.v | 0] || VARS.demon[0], mo = vr[2] || {}, v = e.v | 0, sc = T.sc * (e.hs || 1), headS = mo.headS || 1, M = t3WMats(v);
  const hr = t3WHeadRef(G), g = new THREE.Group(), rg = new THREE.Group(), hb = new THREE.Object3D(), eyes = [];
  g.add(rg); rg.scale.x = mo.ws || 1; rg.add(hb); hb.position.copy(hr.pos); hb.quaternion.copy(hr.q); hb.scale.setScalar(headS);
  t3WAddEyes(G, M, hb, v, eyes, GG('eye', () => new THREE.SphereGeometry(0.5, 16, 12)));
  g.rotation.order = 'YXZ'; g.scale.setScalar(sc);
  g.userData = { glb: true, proxy: true, mo, gun: false, sk: null, skel: null, pp: t3WDefPose(), eyes, det: [], all: [], s: {}, px: e.x, py: e.y, ph: 0, hd: 0, yaw: null, yawRate: 0, spd: 0, spdPrev: 0, stepIdx: 0, atkT: 0, hp: e.hp, hurt: 0, sc, hsc: headS, seed: (e.x * 7 + e.y * 13) % 6.28, lod: null, close: null, dead: false };
  return g;
}
function t3MobW(e) {
  const G = t3GlbLoad(); if (!G.ok) throw (G.err || new Error('modello del demone non disponibile'));
  const gc = T3.gc = T3.gc || {}, GG = (k, f) => gc[k] || (gc[k] = f());
  const T = TYPES[e.type] || TYPES.demon, vr = VARS.demon[e.v | 0] || VARS.demon[0], mo = vr[2] || {}, v = e.v | 0;
  const sc = T.sc * (e.hs || 1), wsc = mo.ws || 1, I = G.I, M = t3WMats(v);
  const kwA = (mo.lw || 7) / 7, kwR = (mo.lwR || mo.lw || 7) / 7, kwL = ((mo.lw || 7) + 1) / 8, akL = mo.armL || 1, akR = mo.armR || 1, headS = mo.headS || 1;
  const g = new THREE.Group(), rg = new THREE.Group(), all = [], eyes = [];
  g.add(rg); rg.scale.x = wsc;   // larghezza del corpo
  const sk = G.meta.bones.map(b => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(b.t); o.quaternion.fromArray(b.q); return o; });
  G.meta.bones.forEach((b, i) => { if (b.p >= 0) sk[b.p].add(sk[i]); else rg.add(sk[i]); });
  const mesh = new THREE.SkinnedMesh(G.geo, M.skin); rg.add(mesh);
  const skel = new THREE.Skeleton(sk, G.bi); mesh.bind(skel, new THREE.Matrix4()); all.push(mesh);
  // proporzioni della variante: spessore/lunghezza delle braccia (il sinistro puo essere gigante), gambe, testa
  sk[I.RightArm].scale.setScalar(Math.min(1.2, Math.pow(akL, 0.7) * Math.pow(kwA, 0.3))); sk[I.LeftArm].scale.setScalar(Math.min(1.2, Math.pow(akR, 0.7) * Math.pow(kwR, 0.3)));   // (massimo 1,2: oltre la mano arriva sotto il pavimento)
  const lat = 1 + (kwL - 1) * 0.6; for (const nm of ['LeftUpLeg', 'RightUpLeg']) { const s3 = [1, 1, 1]; s3[G.lat[nm]] = lat; sk[I[nm]].scale.set(s3[0], s3[1], s3[2]); }
  sk[I.Head].scale.setScalar(headS);
  const eyeGeo = GG('eye', () => new THREE.SphereGeometry(0.5, 16, 12));
  t3WAddEyes(G, M, sk[I.Head], v, eyes, eyeGeo);
  // arma nel pugno sinistro (lato +x, come nel demone procedurale): segue braccio e avambraccio; le armi da fuoco puntano lungo il braccio
  const gun = !!(vr && (vr[0] === 'shotgun' || vr[0] === 'rifle'));
  if (vr && vr[0]) {
    const wo = vr[1] || {}, wg = new THREE.Group(); sk[I.LeftHand].add(wg);
    wg.position.fromArray(G.meta.grip.Left); wg.quaternion.copy(G.W[I.LeftHand]).conjugate().multiply(gun ? G.wq.gun : G.wq.melee);
    wg.scale.setScalar(1.15 * (wo.sc || 1) * (0.8 + 0.2 * akR) / sk[I.LeftArm].scale.x);
    for (const p of t3PropGeo('wp_' + e.type + '_' + v, B => t3Weapon(B, vr[0], wo), 0.5)) { const wm = new THREE.Mesh(p.g, p.m); wg.add(wm); all.push(wm); }
  }
  // pancia gonfia, gobba e sacche di plasma: masse di pelle con la stessa texture, attaccate alla colonna
  const blobGeo = GG('wblob', () => { const bg = t3Blob(1, 1, 1), ps = bg.attributes.position, uvs = new Float32Array(ps.count * 2); for (let i = 0; i < ps.count; i++) { const l = Math.hypot(ps.getX(i), ps.getY(i), ps.getZ(i)) || 1; uvs[i * 2] = 0.4 + 0.05 * ps.getX(i) / l; uvs[i * 2 + 1] = 0.35 + 0.04 * ps.getY(i) / l; } bg.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); return bg; });
  const place = (bone, o, x, y, z) => { const b = G.meta.bones[I[bone]], w = G.W[I[bone]].clone().conjugate(); o.position.set(x - b.wp[0], y - b.wp[1], z - b.wp[2]).applyQuaternion(w); o.quaternion.copy(w); sk[I[bone]].add(o); all.push(o); return o; };   // posizione data nel mondo a riposo
  if (mo.belly) { const bk = mo.belly / 10, bm = new THREE.Mesh(blobGeo, M.blob); place('Spine', bm, 0, 0.54, 0.15); bm.scale.set(0.17 * (0.8 + 0.2 * bk), 0.15 * (0.8 + 0.2 * bk), 0.13 * (0.8 + 0.2 * bk)); }
  if (mo.hump) { const hk = mo.hump / 12, hm = new THREE.Mesh(blobGeo, M.blob); place('Spine2', hm, 0.01, 0.86, -0.15); hm.scale.setScalar(0.11 * hk); }
  if (v === 7) for (const [x, y, z, r] of [[0.04, 0.91, -0.235, 0.045], [-0.045, 0.85, -0.24, 0.035], [0.075, 0.82, -0.225, 0.03]]) { const sc2 = new THREE.Mesh(GG('sac', () => new THREE.SphereGeometry(1, 10, 8)), M.plasma); place('Spine2', sc2, x, y, z); sc2.scale.setScalar(r); }
  g.rotation.order = 'YXZ'; g.scale.setScalar(sc);
  const pp = t3WDefPose(); g.userData = { glb: true, mo, gun, sk, skel, pp, eyes, det: [], all, s: {}, px: e.x, py: e.y, ph: 0, hd: 0, yaw: null, yawRate: 0, spd: 0, spdPrev: 0, stepIdx: 0, atkT: 0, hp: e.hp, hurt: 0, sc, hsc: headS, seed: (e.x * 7 + e.y * 13) % 6.28, lod: null, close: null, dead: false };
  t3WPose(g.userData, pp);   // posa iniziale (anche da lontano il mostro non resta con le braccia aperte a T)
  return g;
}

// Reazione al colpo, uguale per tutti i modelli 3D. Un colpo secco (piu di 1,5 punti vita in un fotogramma) fa il rinculo pieno. Il danno continuo (due mostri che si
// azzannano tolgono vita a ogni fotogramma) non scatena il rinculo 60 volte al secondo - era quello che contorceva i corpi - ma un sussulto leggero ogni mezzo secondo.
function t3Flinch(u, e, dt, kick) {
  const lost = Math.max(0, u.hp - e.hp); u.fAcc = (u.fAcc || 0) + lost; u.fT = Math.max(0, (u.fT || 0) - dt);
  const hit = lost > 1.5; if (!hit && !(u.fAcc >= 4 && u.fT <= 0)) return;
  const k = hit ? 1 : 0.4; u.fAcc = 0; u.fT = 0.5;
  kick('pitch', -5 * k); kick('head', -9 * k); kick('jaw', 7 * k); kick('twist', 3 * k * (Math.random() < 0.5 ? 1 : -1)); u.hurt = hit ? 0.5 : 0.25;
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
const RD_RAD = [0.17, 0.17, 0.17, 0.08, 0.12, 0.05, 0.1, 0.1, 0.075, 0.075, 0.065, 0.065, 0.11, 0.11, 0.09, 0.09, 0.07, 0.07, 0.045, 0.045];   // raggio dei punti (in frazione della scala del mostro)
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
function t3MChest(B) {
  const R = B.R, W = 0.46, D = 0.3, H = 0.2, T = ['#d4bea0', '#b8a084', '#c8b092'];
  B.box('wood', [W, 0.03, D], [0, 0.015, 0], '#6a5440');
  B.box('wood', [W, H, 0.03], [0, H / 2, D / 2 - 0.015], T[0]); B.box('wood', [W, H, 0.03], [0, H / 2, -D / 2 + 0.015], T[1]);
  for (const sx of [-1, 1]) B.box('wood', [0.03, H, D - 0.06], [sx * (W / 2 - 0.015), H / 2, 0], T[2]);
  B.box('wood', [W - 0.06, 0.01, D - 0.06], [0, 0.035, 0], '#0e0806', { ao: false });
  for (let i = 0; i < 7; i++) B.cyl('glow', [0.022, 0.022, 0.006, 8], [(R() - 0.5) * 0.28, 0.045 + R() * 0.02, (R() - 0.5) * 0.14], '#b88a30', { r: [(R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4], ao: false });   // monete
  B.skull([-0.1, 0.085, 0.03], 0.9, [0.1, 0.7, 0.2], { jaw: 0.3 }); B.bone([0.02, 0.05, -0.05], [0.16, 0.06, 0.06]);
  for (const sx of [-1, 1]) { B.box('iron', [0.04, H + 0.004, D + 0.012], [sx * 0.15, H / 2, 0], '#bca494'); for (const sz of [-1, 1]) B.box('iron', [0.04, H + 0.006, 0.04], [sx * (W / 2 - 0.01), H / 2, sz * (D / 2 - 0.01)], '#a8907e'); }
  for (const x of [-0.15, 0.15]) for (const y of [0.05, 0.1, 0.15]) B.sph('iron', 0.007, [x, y, D / 2 + 0.008], '#d0b8a0', { w: 5, h: 4 });   // borchie
  B.box('iron', [0.07, 0.075, 0.012], [0, 0.145, D / 2 + 0.008], '#b09c8c'); B.skull([0, 0.15, D / 2 + 0.02], 0.33, [0, 0, 0]);   // serratura a teschio
  B.dec(2, 0.11, 0.17, [-0.07, 0.1, D / 2 + 0.0016]); B.dec(0, 0.1, 0.1, [0.085, 0.09, D / 2 + 0.0016]); B.dec(5, 0.5, 0.5, [0, 0.003, 0.2], [-1.5708, 0, 0]);
}
function t3MChestLid(B) {
  const W = 0.46, D = 0.3, r = 0.15;
  B.box('wood', [W - 0.01, 0.025, D - 0.01], [0, 0.0125, D / 2], '#5a4632');
  B.cyl('wood', [r, r, W, 14, 0, 3.1416], [0, 0.025, D / 2], '#c8b08e', { r: [0, 0, 1.5708], s: [0.55, 1, 1] });   // cupola
  for (const sx of [-1, 1]) { B.cyl('iron', [r + 0.004, r + 0.004, 0.04, 14, 0, 3.1416], [sx * 0.15, 0.025, D / 2], '#b09888', { r: [0, 0, 1.5708], s: [0.555, 1, 1] }); B.box('iron', [0.05, 0.04, 0.014], [sx * 0.15, 0.02, 0.004], '#9a8678'); }
  B.box('wood', [W, 0.032, 0.02], [0, 0.016, D - 0.01], '#a89078');
  B.dec(4, 0.3, 0.2, [0.04, -0.0025, D / 2 + 0.02], [1.5708, 0, 0]); B.dec(0, 0.1, 0.1, [-0.12, -0.0025, D / 2 - 0.05], [1.5708, 0, 0]); B.dec(2, 0.12, 0.2, [0.15, -0.0025, D / 2], [1.5708, 0, 0]);   // dentro il coperchio: graffi e sangue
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
  else if (n === 'chest') t3MChest(B);
  else t3MCrate(B, v);
}

function t3Props(q) {   // oggetti di scena horror: armature, rastrelliere, casse, barili, bauli, ossa, urne
  const g = new THREE.Group(), n = q.type === 'deco' ? DECOR[0][q.k].n : q.type, hs = Math.abs(Math.floor(q.x * 7.3 + q.y * 11.1));
  if (n === 'xbarrel') {
    for (const [geo, c, y] of [[new THREE.CylinderGeometry(0.17, 0.17, 0.5, 10), '#8a2418', 0.25], [new THREE.CylinderGeometry(0.175, 0.175, 0.05, 10), '#e0b020', 0.3]]) { const o = new THREE.Mesh(geo, t3Mat(c)); o.position.y = y; g.add(o); }
  } else {
    const vr = n === 'crate' ? hs % 4 : n === 'bones' ? hs % 3 : 0;   // variante stabile per ogni oggetto
    for (const p of t3PropGeo(n + '#' + vr, B => t3PropBuild(B, n, vr))) g.add(new THREE.Mesh(p.g, p.m));
    g.userData.brk = n + '#' + vr; g.userData.nm = n;   // serve a spezzarlo quando viene distrutto
    if (n === 'chest') {   // il coperchio ruota sulla cerniera sul retro (t3Sync lo apre)
      const lid = new THREE.Group(); lid.position.set(0, 0.2, -0.15);
      for (const p of t3PropGeo('chestLid', t3MChestLid, 0.2)) lid.add(new THREE.Mesh(p.g, p.m));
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
  const nm = u.nm || '', cat = (curFloor === 1 && typeof l2RubbleCat === 'function') ? l2RubbleCat(q) : (curFloor === 3 && typeof l3RubbleCat === 'function') ? l3RubbleCat(q) : /^armor/.test(nm) ? 'armor' : /^rack|^weaponRack/.test(nm) ? 'rack' : (nm === 'barrel' || nm === 'bones' || nm === 'urn') ? nm : 'wood';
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
  try { t3BloodHit(e, x, y, z, dx, dy); } catch (err) { if (!T3.blErr) { T3.blErr = 1; console.error('Sangue 3D:', err); } }
}
function t3BloodHit(e, x, y, z, dx, dy) {
  if (!e || !T3.on || T3.failed || !T3.scene || (curFloor > 1 && curFloor !== 3)) return;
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
  const cam = T3.cam, px = player.x, py = player.y, P = PAL[curFloor] || PAL[0], st = ++T3.stamp, C = (curFloor === 1 && typeof L2CFG !== 'undefined') ? L2CFG : (curFloor === 3 && typeof L3CFG !== 'undefined') ? L3CFG : T3CFG;   // C: luminosita del piano in corso
  const nowMs = performance.now(); T3.dt = Math.min(0.05, (nowMs - (T3.lastMs || nowMs)) / 1000) || 0.016; T3.lastMs = nowMs;
  const k = shake && shake.t > 0 ? shake.a * shake.t / shake.max * 0.004 : 0, r = () => (Math.random() - 0.5) * k;
  const ey = 0.5 + W1.camH + (W1.fall > 0 ? (W1.fall / 0.8) ** 2 * 1.4 : 0);   // la camera segue il pavimento (e la caduta)
  cam.position.set(px + r(), ey + r(), py + r()); cam.lookAt(px + player.dirX, ey, py + player.dirY);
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
    (u.anim || (u.glb ? t3AnimW : t3Anim))(m, e, mv, d2);   // u.anim: animazione propria del modello (il ghoul 3D del piano 2 usa t3AnimG)
    if (!e.alive && e.burned && d2 < 400 && !u.proxy) { try { t3Burn(m, e, u, d2); } catch (err) { if (!T3.blErr) { T3.blErr = 1; console.error('Carbonizzazione 3D:', err); } } }   // morto bruciato: corpo carbonizzato, brace e fumo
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
    const m = t3Get(T3.prop, q, () => { const o = (curFloor === 1 && typeof t3Props2 === 'function') ? t3Props2(q) : (curFloor === 3 && typeof t3Props3 === 'function') ? t3Props3(q) : t3Props(q); o.position.set(q.x, world1H(q.x, q.y), q.y); return o; });
    if (m.userData.lid) m.userData.lid.rotation.x = q.open ? -1.2 : 0;
    const u = m.userData;   // colpito: il modello trema per un attimo
    if (u.hp === undefined) u.hp = q.hp; if (q.hp < u.hp) u.shake = 0.3; u.hp = q.hp;
    if (u.shake > 0) { u.shake -= T3.dt; const k = Math.max(0, u.shake) / 0.3; m.rotation.x = Math.sin(tNow * 70) * 0.06 * k; m.rotation.z = Math.cos(tNow * 63) * 0.06 * k; }
    else if (m.rotation.x || m.rotation.z) m.rotation.x = m.rotation.z = 0;
  }
  // lampadari appesi al soffitto
  for (const c of chands) {
    if ((c.x - px) ** 2 + (c.y - py) ** 2 > (T3.prop.has(c) ? T3R.keep : T3R.make)) continue;
    const m = t3Get(T3.prop, c, () => { if (curFloor === 1 && typeof t3Chand2 === 'function') return t3Chand2(c); if (curFloor === 3 && typeof t3Chand3 === 'function') return t3Chand3(c); const g = new THREE.Group(); for (const p of t3PropGeo('chand', t3MChand)) g.add(new THREE.Mesh(p.g, p.m)); g.position.set(c.x, world1C(c.x, c.y) - 1, c.y); return g; });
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
  if (curFloor === 3 && typeof t3Sync3 === 'function') { try { t3Sync3(); } catch (err) { if (!T3.l3Err) { T3.l3Err = 1; console.error('Piano 3 in 3D (aggiornamento):', err); } } }   // fiamme, lucciole, acqua, nebbia e luci degli orbi delle streghe
  world1Sync3D();
}

// il modello del mostro: il ghoul ha il suo (level2-3d.js); se non si riesce a costruirlo si usa quello del demone
function t3NewMob(e, far) {
  if (e.type === 'witch' && typeof t3Witch === 'function') { try { return t3Witch(e); } catch (err) { if (!T3.wiErr) { T3.wiErr = 1; console.error('Strega 3D non disponibile, uso il demone:', err); } } }
  if (e.type === 'ghoul' && typeof t3Ghoul === 'function') { try { return t3Ghoul(e); } catch (err) { if (!T3.ghErr) { T3.ghErr = 1; console.error('Ghoul 3D non disponibile, uso il demone:', err); } } }
  if (e.type === 'demon') { try { return far ? t3MobWLite(e) : t3MobW(e); } catch (err) { if (!T3.wErr) { T3.wErr = 1; console.error('Demone 3D (modello GLB) non disponibile, uso quello procedurale:', err); } } }
  return t3Mob(e);
}

function t3Tag(s) {   // scritta in alto: versione e motore usato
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

function vmhPoly(pts, step) {   // punti equidistanti lungo una spezzata [[x, y]...], con la direzione del tratto
  const out = []; let acc = 0, next = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    while (next <= acc + L) { const u = (next - acc) / L; out.push({ p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], t }); next += step; }
    acc += L;
  }
  return out;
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
function t3PerfText() { return T3.on && T3.cv && T3.cv.style.display !== 'none' ? T3P.txt : ''; }

function render3D() {
  const ok3 = curFloor === 0 || (curFloor === 1 && typeof t3Build2 === 'function' && !T3.failed2) || (curFloor === 3 && typeof t3Build3 === 'function' && !T3.failed3);   // piano 1, piano 2 (level2-3d.js) e piano 3 (level3-3d.js) sono in 3D
  if (T3.failed || typeof THREE === 'undefined' || !ok3 || !gameStarted) {
    T3.vmOn = false; if (T3.cv) T3.cv.style.display = 'none';
    t3Tag(gameStarted && (curFloor <= 1 || curFloor === 3) ? (T3.failed ? '2D, errore 3D: ' + T3.err : curFloor === 1 && T3.failed2 ? '2D, errore 3D: ' + T3.err2 : curFloor === 3 && T3.failed3 ? '2D, errore 3D: ' + T3.err3 : curFloor === 3 && typeof t3Build3 !== 'function' ? '2D: manca level3-3d.js (controlla index.html e che il file sia caricato)' : typeof THREE === 'undefined' ? 'Three.js non caricato' : '') : '');
    return false;
  }
  try {
    if (!T3.on) t3Init();
    world1Ensure();
    T3.cv.style.display = ''; t3Tag(W1.dead ? '3D, trappole ferme' : '3D');
    const sig = curFloor + '|' + torches.length + '|' + (torches[0] ? torches[0].x + ',' + torches[0].y : '') + '|' + map[doorCell] + '|' + (doorAnim ? doorAnim.s : '') + '|' + W1.ver;
    if (T3.l3col && curFloor !== 3 && typeof l3Restore === 'function') l3Restore();   // si e lasciato il piano 3: via la luce verdina e le luci delle streghe
    if (sig !== T3.sig) { T3.sig = sig; if (curFloor === 1) t3Build2(); else if (curFloor === 3) t3Build3(); else t3Build(); }
    flick = (0.9 + 0.1 * Math.sin(tNow * 17) * Math.sin(tNow * 5.3) + (Math.random() - 0.5) * 0.06) * powerK;
    const pa = performance.now(); t3Sync(); const pb = performance.now(); T3.gl.render(T3.scene, T3.cam); t3PerfFrame(pa, pb, performance.now());
    T3.vmOn = false;   // braccio e arma in 3D sopra il mondo; se qualcosa va storto resta l'arma 2D
    if (!T3.vmFailed) { try { t3VMRender(); T3.vmOn = true; } catch (err) { console.error('Arma 3D disattivata, uso quella 2D:', err); T3.vmFailed = true; T3.gl.autoClear = true; } }
    ctx.clearRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT);   // il canvas 2D resta sopra: mirino e scritte (e l'arma 2D solo se quella 3D non c'e)
    renderGun();
    if (mm.t > 0 || mm.goal || (frameCount & 3) === 0) renderMinimap();
    return true;
  } catch (err) {
    console.error('3D disattivato, torno al 2D:', err); const msg = String((err && err.message) || err).slice(0, 60);
    if (curFloor === 1) { T3.failed2 = true; T3.err2 = msg; } else if (curFloor === 3) { T3.failed3 = true; T3.err3 = msg; } else { T3.failed = true; T3.err = msg; }   // un errore nel piano 2 o 3 spegne il 3D solo li
    if (T3.cv) T3.cv.style.display = 'none'; return false;
  }
}
