/* ######################################################################
   CASTEDDISH - Livello 1 (DUNGEON DEI DEMONI)
   Mondo del piano 1 (stanze multipiano, botole, trappole), pareti horror, cadaveri, segni d'impatto sui muri, demone-artiglio procedurale
   e demone dal modello 3D con scheletro (livelli di dettaglio e demone "solo occhi" da lontano).
   Usa il motore 3D condiviso di engine-3d.js, che va caricato PRIMA di questo file.
   ###################################################################### */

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
const W1 = { map: null, ver: 0, H: new Float32Array(NMAX * NMAX), C: new Float32Array(NMAX * NMAX).fill(1), rail: new Uint8Array(NMAX * NMAX), rails: [], spikes: [], doors: [], shooters: [], darts: [], crush: [], lances: [], stal: [], plates: [], fall: 0, camH: 0, t: 0, cellar: null, cellars: [], plan: [], dead: false, dm: [] };
const world1H = (x, y) => (x >= 0 && y >= 0 && x < N && y < N) ? W1.H[(y | 0) * N + (x | 0)] : 0;          // altezza del pavimento
const world1C = (x, y) => (x >= 0 && y >= 0 && x < N && y < N) ? W1.C[(y | 0) * N + (x | 0)] : 1;          // altezza del soffitto
const world1Hn = (x, y) => { let m = world1H(x, y); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) m = Math.max(m, world1H(x + a, y + b)); return m; };

function world1Ensure() { if (W1.map !== map) world1Carve(); }   // di norma e gia stata chiamata da loadFloor()

function world1Carve(f) {
  W1.map = map; W1.ver++;
  const H = W1.H.fill(0), C = W1.C.fill(1); W1.rail.fill(0);
  W1.rails.length = W1.spikes.length = W1.doors.length = W1.shooters.length = W1.darts.length = W1.crush.length = W1.lances.length = W1.stal.length = W1.plates.length = 0; W1.fall = 0; W1.camH = 0; W1.cellar = null; W1.cellars = []; W1.plan.length = 0;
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
  // ---- NUOVE TRAPPOLE (ispirate a Dungeon Master, Grimrock e Doom): soffitti schiaccianti, lance dai muri, piastre con dardi incrociati, stalattiti, imboscate dal pavimento
  {
    const used = picked.map(p => [p.mx, p.my]), far = (x, y, d) => used.every(u => Math.hypot(u[0] - x, u[1] - y) > d), kinds = ['crush', 'cross', 'lance', 'stal'], cnt = { crush: 0, cross: 0, lance: 0, stal: 0 }, lim = 3 * L1X; let ki = 0;
    for (const s of segs) {
      const m = s.n >> 1, mx = s.x + s.dx * m, my = s.y + s.dy * m; if (!far(mx, my, 6.5)) continue;
      let k = kinds[ki % 4], g = 0; while (cnt[k] >= lim && g++ < 4) k = kinds[++ki % 4]; if (cnt[k] >= lim) break;
      ki++; cnt[k]++; used.push([mx, my]);
      const sv = [s.dy, s.dx], cell = j => { const x = s.x + s.dx * j, y = s.y + s.dy * j; return { x: x + 0.5, y: y + 0.5, c: idx(x, y) }; };
      if (k === 'crush') for (let j = m - 1; j <= m; j++) W1.crush.push({ ...cell(j), o: (j - m) * 0.5 + Math.random() * 0.3, hit: false, sz: 0.98 });
      else if (k === 'lance') for (let j = m; j <= m + 1; j++) W1.lances.push({ ...cell(j), sv, o: (j - m) * 0.6 + Math.random() * 0.5, ext: 0, hit: false });
      else if (k === 'cross') W1.plates.push({ ...cell(m), kind: 'cross', sv, cells: [cell(m - 1), cell(m), cell(m + 1)], cd: 0, n: 0, vt: 0 });
      else W1.stal.push({ ...cell(m + (Math.random() < 0.5 ? 0 : 1)), st: 0, t: 0, v: 0, h: 0.55, hit: false });
    }
    const nsk = new Set([start, sroom, ...W1.cellars]); let na = 0;   // imboscate: piastra al centro di alcune stanze
    for (const r of rooms) {
      if (nsk.has(r) || na >= 3 * L1X || Math.random() < 0.45) continue;
      const x = r.x + (r.w >> 1), y = r.y + (r.h >> 1), i = idx(x, y);
      if (open(i) && !blk[i] && !liq[i] && H[i] === 0 && far(x, y, 3.5)) { W1.plates.push({ x: x + 0.5, y: y + 0.5, c: i, kind: 'amb', cd: 0, n: 0 }); used.push([x, y]); na++; }
    }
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

function w1Ambush() {   // imboscata: dal pavimento intorno a te nascono dei demoni
  let k = 0; const h0 = world1H(player.x, player.y);
  for (let t = 0; t < 60 && k < 3; t++) {
    const a = Math.random() * 6.283, d = 3 + Math.random() * 3, x = player.x + Math.cos(a) * d, y = player.y + Math.sin(a) * d;
    if (isWall(x, y) || Math.abs(world1H(x, y) - h0) > 0.05) continue;
    const e = mkEnemy(x, y, 'demon'); e.act = true; enemies.push(e); k++;
    if (typeof fxs !== 'undefined') fxs.push({ x, y, cv: 'ringW', life: 0.6, t: 0, s0: 0.3, s1: 2.2 });
  }
  if (typeof shake === 'object' && shake) { shake.t = shake.max = 0.6; shake.a = 9; }
  sfxAt('step_boss', player.x, player.y, 20, 1.0);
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
      if (isWall(a.x, a.y)) W1.darts.splice(i, 1); else if (Math.hypot(a.x - px, a.y - py) < 0.3) { hurt(9, a.x - a.dx * 2, a.y - a.dy * 2); W1.darts.splice(i, 1); }
    }
    for (const c of W1.crush) {   // soffitto schiacciante: tremore e polvere di avvertimento, poi cade di colpo
      const p = (W1.t + c.o) % 4.6, z0 = c.sz;
      c.sz = p < 2.4 ? 0.98 : p < 3.0 ? 0.98 - 0.025 * Math.abs(Math.sin(p * 70)) : p < 3.2 ? 0.98 - (p - 3.0) / 0.2 * 0.88 : p < 3.9 ? 0.1 : 0.1 + (p - 3.9) / 0.7 * 0.88;
      if (p < 2.4) c.hit = false;
      if (z0 > 0.5 && c.sz <= 0.5) { sfxAt('step_boss', c.x, c.y, 16, 1.0); if (Math.hypot(px - c.x, py - c.y) < 8 && typeof shake === 'object' && shake) { shake.t = shake.max = 0.3; shake.a = 5; } }
      if (c.sz < 0.6 && !c.hit && pc === c.c) { c.hit = true; hurt(45); }
    }
    for (const l of W1.lances) {   // lance dai muri: si affacciano appena (avviso), poi scattano
      const p = (W1.t + l.o) % 3.0;
      l.ext = p < 1.6 ? 0 : p < 2.0 ? (p - 1.6) / 0.4 * 0.18 : p < 2.15 ? 0.18 + (p - 2.0) / 0.15 * 0.82 : p < 2.6 ? 1 : 1 - (p - 2.6) / 0.4;
      if (p < 1.6) l.hit = false;
      if (l.ext > 0.7 && !l.hit && pc === l.c) { l.hit = true; hurt(16); }
    }
    for (const s of W1.stal) {   // stalattiti: tremano quando ti avvicini, poi cadono
      if (s.st === 0) { if (Math.hypot(px - s.x, py - s.y) < 2.2) { s.st = 1; s.t = 0; } }
      else if (s.st === 1) { s.t += dt; if (s.t > 0.5) { s.st = 2; s.v = 0; } }
      else if (s.st === 2) {
        s.v += 14 * dt; s.h = Math.max(0.02, s.h - s.v * dt);
        if (!s.hit && Math.hypot(px - s.x, py - s.y) < 0.34) { s.hit = true; hurt(24); }
        if (s.h <= 0.02) { s.st = 3; sfxAt('step_boss', s.x, s.y, 14, 0.9); }
      }
    }
    for (const pl of W1.plates) {   // piastre a pressione nascoste nel pavimento
      pl.cd = Math.max(0, pl.cd - dt);
      if (pl.kind === 'amb') { if (pc === pl.c && pl.cd <= 0) { pl.cd = 1e9; w1Ambush(); } continue; }
      if (pl.n === 0 && pl.cd <= 0 && pc === pl.c) { pl.n = 7; pl.vt = 0.35; sfxAt('step_skel', pl.x, pl.y, 12, 1.0); }   // clic, poi raffica incrociata dai due muri
      if (pl.n > 0) { pl.vt -= dt; if (pl.vt <= 0) { pl.vt = 0.22; pl.n--; const sd = pl.n & 1 ? 1 : -1; for (const q of pl.cells) W1.darts.push({ x: q.x + pl.sv[0] * sd * 0.44, y: q.y + pl.sv[1] * sd * 0.44, dx: -pl.sv[0] * sd, dy: -pl.sv[1] * sd }); if (pl.n === 0) pl.cd = 6; } }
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
  const slabM = M(0x5b554e), darkM = M(0x111111), spM = M(0xaaa8a0), stM = M(0x6b655d);
  for (const c of W1.crush) c.mesh = B(0.97, 0.5, 0.97, slabM, c.x, 1.23, c.y);   // blocco di pietra nel soffitto
  for (const l of W1.lances) { l.sp = []; for (const s of [-1, 1]) for (const hh of [0.34, 0.68]) { l.sp.push([B(l.sv[0] ? 0.5 : 0.05, 0.05, l.sv[1] ? 0.5 : 0.05, spM, l.x + s * l.sv[0] * 0.73, hh, l.y + s * l.sv[1] * 0.73), s, hh]); B(l.sv[0] ? 0.02 : 0.12, 0.08, l.sv[1] ? 0.02 : 0.12, darkM, l.x + s * l.sv[0] * 0.5, hh, l.y + s * l.sv[1] * 0.5); } }
  const coneS = new THREE.ConeGeometry(0.13, 0.45, 7);
  for (const s of W1.stal) { s.mesh = new THREE.Mesh(coneS, stM); s.mesh.rotation.x = Math.PI; g.add(s.mesh); }
  for (const p of W1.plates) {   // piastre: poco piu scure del pavimento, con un bordo incassato (e un segno rosso scuro quella dell'imboscata)
    if (p.kind === 'cross') for (const q of p.cells) for (const s of [-1, 1]) B(p.sv[0] ? 0.02 : 0.1, 0.08, p.sv[1] ? 0.02 : 0.1, darkM, q.x + s * p.sv[0] * 0.5, 0.5, q.y + s * p.sv[1] * 0.5);
    B(0.82, 0.02, 0.82, M(p.kind === 'amb' ? 0x4a3d38 : 0x4d4943), p.x, 0.011, p.y); B(0.7, 0.024, 0.7, M(p.kind === 'amb' ? 0x3f3430 : 0x434039), p.x, 0.012, p.y);
    if (p.kind === 'amb') { B(0.5, 0.026, 0.03, M(0x5a1e1a), p.x, 0.013, p.y); B(0.03, 0.026, 0.5, M(0x5a1e1a), p.x, 0.013, p.y); }
  }
  W1.dg = new THREE.CylinderGeometry(0.012, 0.012, 0.4, 6); W1.dg.rotateX(Math.PI / 2); W1.dmat = new THREE.MeshBasicMaterial({ color: 0xd8d0b0 });
}

function world1Sync3D() {
  for (const c of W1.crush) if (c.mesh) c.mesh.position.y = c.sz + 0.25;
  for (const l of W1.lances) if (l.sp) for (const [m, s, hh] of l.sp) { const o = 0.73 - 0.43 * l.ext; m.position.set(l.x + s * l.sv[0] * o, hh, l.y + s * l.sv[1] * o); }
  for (const s of W1.stal) if (s.mesh) s.mesh.position.set(s.x + (s.st === 1 ? (Math.random() - 0.5) * 0.03 : 0), s.h + 0.225, s.y);
  for (const s of W1.spikes) for (const t of s.tips) { const u = Math.max(0.001, s.up); t.scale.y = u; t.position.y = 0.03 + 0.16 * u; }
  for (const d of W1.doors) for (const p of d.leaves) p.rotation.x = -p.userData.s * (d.s === 1 ? 0.06 * Math.sin(W1.t * 60) : d.a * 1.45);
  while (W1.dm.length < W1.darts.length) { const m = new THREE.Mesh(W1.dg, W1.dmat); W1.g.add(m); W1.dm.push(m); }
  W1.dm.forEach((m, i) => { const a = W1.darts[i]; m.visible = !!a; if (a) { m.position.set(a.x, 0.5, a.y); m.rotation.y = Math.atan2(a.dx, a.dy); } });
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
// --- Anatomia scolpita: un'unica superficie continua (niente palline sovrapposte) ---
const crpG = (x, y, x0, y0, a, b) => Math.exp(-(((x - x0) / a) ** 2) - (((y - y0) / b) ** 2));
const crpNz = (x, y, z) => Math.sin(x * 91 + Math.sin(z * 67)) * Math.sin(y * 83 + Math.sin(x * 59)) * Math.sin(z * 77 + Math.sin(y * 71));
const crpMix = (a, b, t) => { t = Math.max(0, Math.min(1, t)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
function crpGrid(Z, nu, nv, fn) {
  const M = Z.M, base = M.p.length / 3, n0 = M.i.length;
  for (let i = 0; i <= nv; i++) for (let j = 0; j < nu; j++) { const t = 6.2831853 * j / nu - 3.14159265, v = fn(t - 0.45 * Math.sin(t), i / nv), q = crpQ(Z, v[0]); hwPush(M, Z.T, q[0], q[1], q[2], v[1]); }   // piu fitta davanti
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = base + i * nu + j, b = base + i * nu + (j + 1) % nu; M.i.push(a, a + nu, b, b, a + nu, b + nu); }
  Z.t0 += (M.i.length - n0) / 3;   // non toglie spazio a mosche, sangue e polvere
}
function crpSculptHead(Z, at, ax, sc, o) {
  const hi = (Z.hq || 1) > 1, skull = !o.fleshy, col0 = skull ? o.bone : o.skin, op = o.jaw || 0, G = crpG, dk = [0.03, 0.012, 0.01], rot = !skull && !o.fresh;
  const zb = (x, y) => { const low = Math.max(0, -y / 0.118), dx = x / (0.076 * (1 - 0.3 * low * low)), dy = y / (y > 0 ? 0.098 : 0.118); return (0.09 + 0.008 * low) * Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)); };   // z della superficie del volto in (x, y)
  crpGrid(Z, hi ? 208 : 104, hi ? 160 : 80, (th, k) => {
    const ph = Math.PI * (1 - k), sn = Math.sin(ph), dx = sn * Math.sin(th), dy = Math.cos(ph), dz = sn * Math.cos(th), low = Math.max(0, -dy);
    let x = dx * 0.076 * (1 - 0.3 * low * low), y = dy * (dy > 0 ? 0.098 : 0.118), z = dz * (dz > 0 ? 0.09 + 0.008 * low : 0.1 - 0.035 * low);
    const fr = Math.max(0, Math.min(1, dz * 2.2)), X = Math.abs(x), eye = G(X, y, 0.031, -0.008, skull ? 0.018 : 0.014, skull ? 0.016 : 0.01), mouth = G(x, y, 0, -0.08, 0.021, 0.003 + op * 0.014);
    let d = 0.008 * G(X, y, 0.028, 0.015, 0.024, 0.008) - (skull ? 0.034 : o.sunken ? 0.022 : 0.015) * eye + 0.008 * G(X, y, 0.05, -0.03, 0.017, 0.012) - (skull ? 0.017 : rot ? 0.01 : 0.004) * G(X, y, 0.043, -0.063, 0.016, 0.018)
      + 0.009 * G(x, y, 0, -0.108, 0.02, 0.012) - (0.008 + op * 0.03) * mouth;
    const nose = skull ? 0 : G(x, 0, 0, 0, 0.0075, 1) * (y < 0.006 && y > -0.052 ? (0.006 - y) / 0.058 : G(0, y, 0, -0.052, 1, 0.006)) * (y > 0.006 ? 0 : 1);
    if (skull) d -= 0.018 * G(x, y, 0, -0.048, 0.009, 0.014);
    else {
      d += 0.026 * nose + 0.008 * G(X, y, 0.012, -0.049, 0.006, 0.006) - 0.006 * G(X, y, 0.007, -0.056, 0.0035, 0.003) + 0.007 * G(x, y, 0, -0.072, 0.019, 0.0042) + 0.006 * G(x, y, 0, -0.089 - op * 0.02, 0.017, 0.0045)
        + 0.0045 * (G(X, y, 0.031, 0.002, 0.012, 0.0032) + G(X, y, 0.031, -0.018, 0.012, 0.003)) - 0.0025 * G(X, y, 0.022, -0.066, 0.004, 0.012);
      if (o.shut || o.sunken) d += 0.007 * G(X, y, 0.031, -0.008, 0.009, 0.006) - 0.003 * G(X, y, 0.031, -0.01, 0.011, 0.0012);
    }
    const n = crpNz(x * 2, y * 2, z * 2), m = crpNz(x * 9, y * 9, z * 9);
    z += fr * d; if (y < -0.08) y -= op * 0.03 * Math.min(1, (-0.08 - y) / 0.01) * fr; x *= 1 - 0.07 * G(0, y, 0, 0.005, 1, 0.025) * (dz > 0 ? 1 : 0);
    z += 0.0007 * m * (rot || skull ? 1.6 : 0.6);
    let c = crpShade(col0, 1 + 0.07 * n + 0.05 * m);
    c = crpMix(c, dk, fr * eye * (skull ? 1.5 : o.sunken ? 0.8 : 0.4));
    if (skull) {
      c = crpMix(c, dk, fr * 1.6 * G(x, y, 0, -0.048, 0.008, 0.012)); c = crpMix(c, dk, fr * G(x, y, 0, -0.081, 0.03, 0.0025));
      c = crpMix(c, [0.2, 0.13, 0.07], n * 0.9); if (o.patch) c = crpMix(c, crpMix(o.patch, dk, m * 0.5), Math.max(0, Math.min(1, (crpNz(x + 1, y, z) - 0.2) * 3.5)) * 0.85);   // resti di pelle secca con il bordo sfumato (prima erano macchie nette come palline)
    } else {
      c = crpMix(c, o.fresh ? [0.42, 0.18, 0.18] : [0.2, 0.11, 0.12], fr * (G(x, y, 0, -0.072, 0.019, 0.005) + G(x, y, 0, -0.089 - op * 0.02, 0.017, 0.005)));
      c = crpMix(c, dk, fr * (mouth * 1.3 + G(X, y, 0.007, -0.056, 0.003, 0.0028)));
      if (rot) { c = crpMix(c, [0.2, 0.25, 0.13], Math.max(0, crpNz(x, y + 2, z) - 0.05) * 1.2); c = crpMix(c, [0.22, 0.12, 0.2], Math.max(0, crpNz(x + 3, y, z) - 0.05) * 1.1); }
      else c = crpMix(c, [0.3, 0.01, 0.01], fr * (G(x, y, 0.012, -0.095, 0.006, 0.03) + G(x, y, -0.03, 0.045, 0.012, 0.02)) * (1 + m));
      if (o.wound && y < -0.085) c = crpMix(c, o.wound, 0.6 + m);
    }
    if (o.hair && !skull) { const hl = dz > 0.25 ? 0.05 : dz > -0.1 ? 0.03 : -0.03; if (y > hl + 0.008 * m) c = crpShade(o.hair, 0.8 + 0.3 * m + 0.2 * n); }   // capelli sul cranio
    return [at(x * sc, y * sc, z * sc), c];
  });
  for (const s of [-1, 1]) {
    if (!skull && !o.shut && !o.sunken) {
      crpEll(Z, Z.W, at(s * 0.031 * sc, -0.008 * sc, 0.068 * sc), [0.0115 * sc, 0.009 * sc, 0.01 * sc], o.eyeCol || [0.6, 0.56, 0.48], 7, ax);
      crpEll(Z, Z.W, at(s * 0.031 * sc, -0.008 * sc, 0.0775 * sc), [0.0048 * sc, 0.0048 * sc, 0.002 * sc], o.iris || [0.18, 0.12, 0.08], 5, ax);
    }
    if (!skull) { const e = [[0.075, 0.012, 0], [0.085, 0.018, -0.012], [0.087, -0.008, -0.018], [0.082, -0.032, -0.006], [0.074, -0.034, 0.004]].map(p => at(s * p[0] * sc, p[1] * sc, p[2] * sc)); crpTube(Z, Z.M, e, 0.006, 0.005, crpShade(col0, 0.92), 5, true); }
  }
  if (skull || op > 0.18) crpTeethHD(Z, at, ax, sc, [0.72, 0.65, 0.48], op, zb);
  if (o.hair) for (let i = 0, R = Z.R2; i < (hi ? 420 : 110); i++) {
    const th = R() * 6.283, ph = (0.08 + R() * 0.52) * Math.PI, n = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
    if (n[2] > 0.1) continue;   // niente ciocche che cadono davanti alla faccia
    const p = at(n[0] * 0.075 * sc, n[1] * 0.097 * sc, n[2] * 0.092 * sc), len = (o.long ? 0.14 : 0.04) * (0.6 + R()) * sc;
    crpTube(Z, Z.M, [p, crpAdd(p, [n[0] * 0.014, -len * 0.2, n[2] * 0.014]), crpAdd(p, [n[0] * 0.018, -len, n[2] * 0.018])], 0.0022, 0.0004, crpTint(o.hair, R, 0.2), 2);
  }
}
function crpSculptTorso(Z, a) {
  const hi = (Z.hq || 1) > 1, { J, u, r, f, skin, cloth, G = crpG } = a;
  const P = [[-0.07, 0.005, 0.005], [0, 0.11, 0.075], [0.13, 0.145, 0.095], [0.32, 0.112, 0.075], [0.47, 0.124, 0.085], [0.62, 0.142, 0.102], [0.76, 0.165, 0.1], [0.86, 0.176, 0.078], [0.93, 0.115, 0.058], [1.02, 0.045, 0.044]];
  crpGrid(Z, hi ? 144 : 72, hi ? 128 : 64, (th, k) => {
    const t = -0.07 + 1.09 * k; let i = 0; while (i < P.length - 2 && t > P[i + 1][0]) i++;
    const A = P[i], B = P[i + 1], q = (t - A[0]) / (B[0] - A[0]), e = q * q * (3 - 2 * q), sx = Math.sin(th), cz = Math.cos(th);
    const x = Math.sign(sx) * Math.abs(sx) ** 0.85 * (A[1] + (B[1] - A[1]) * (q + e) / 2), X = Math.abs(x), front = Math.max(0, cz), back = Math.max(0, -cz), n = crpNz(x, t * 0.6, cz * 0.1), m = crpNz(x * 7, t * 4, cz);
    let z = cz * (A[2] + (B[2] - A[2]) * (q + e) / 2);
    const ribs = G(X, t, 0.09, 0.54, 0.05, 0.09) * Math.max(0, Math.sin((t + X * 0.5) * 125));
    z += front * (0.022 * G(X, t, 0.068, 0.735, 0.048, 0.055) - 0.006 * G(X, t, 0.065, 0.66, 0.06, 0.012) - 0.008 * G(x, t, 0, 0.66, 0.008, 0.13) + 0.011 * G(t, X, 0.865 + X * 0.12, 0.072, 0.014, 0.06) - 0.012 * G(x, t, 0, 0.9, 0.016, 0.022)
      - 0.004 * G(x, t, 0, 0.42, 0.005, 0.13) - 0.003 * G(X, t, 0.035, 0.47, 0.03, 0.006) - 0.003 * G(X, t, 0.035, 0.38, 0.03, 0.006) - 0.016 * G(x, t, 0, 0.29, 0.009, 0.012)
      + (a.isRot ? 0.04 * G(x, t, 0, 0.36, 0.09, 0.12) : 0) + (a.isRot ? 0.01 : 0.004) * ribs - (a.gut ? 0.035 * G(x, t, 0, 0.36, 0.05, 0.075) : 0));
    z -= back * (0.012 * G(X, t, 0.075, 0.71, 0.04, 0.08) - 0.01 * G(x, t, 0, 0.55, 0.01, 0.3)) * (1 - 0.35 * G(x, 0, 0, 0, 0.006, 1) * Math.sin(t * 90));
    z += 0.0012 * m;
    let c = crpShade(skin, 1 + 0.08 * n + 0.05 * m - 0.12 * ribs - 0.1 * front * G(X, t, 0.06, 0.655, 0.06, 0.012));
    c = crpMix(c, crpShade(skin, 0.5), front * (G(X, t, 0.07, 0.725, 0.009, 0.01) + G(x, t, 0, 0.29, 0.007, 0.01)));   // capezzoli e ombelico
    if (a.isRot) { c = crpMix(c, [0.18, 0.24, 0.11], front * G(x, t, 0.03, 0.33, 0.12, 0.17) * 0.6 + Math.max(0, n) * 0.5); c = crpMix(c, [0.24, 0.12, 0.2], Math.max(0, crpNz(x + 2, t, cz) - 0.05) * 1.1); c = crpMix(c, [0.07, 0.03, 0.02], (crpNz(x * 3, t * 2, 5) - 0.55) * 5); }
    if (a.gut) c = crpMix(c, [0.28, 0.015, 0.015], front * 1.5 * G(x, t + m * 0.02, 0, 0.36, 0.062, 0.095));
    else if (a.fresh) c = crpMix(c, [0.3, 0.01, 0.01], front * (G(x, t, 0.05, 0.66, 0.012, 0.11) + G(x, t, -0.07, 0.5, 0.03, 0.02)) * (1 + m));
    let w = 1;
    if (t < 0.17 + 0.02 * m) { c = crpShade(cloth, 0.75 + 0.15 * m); w = 1.05; }
    else if (a.shirt && !(front && X < 0.07 + 0.04 * n + (t - 0.5) * 0.1 + 0.02 * m) && t < 0.92) { c = crpShade(cloth, 1 + 0.12 * m - 0.2 * Math.max(0, Math.sin(t * 60 + x * 40))); w = 1.06; }   // camicia aperta e strappata
    return [crpAdd(crpLerp(J.pelvis, J.neck, t), crpAdd(crpMul(r, x * w), crpMul(f, z * w))), c];
  });
}
function crpSkeletonTorso(Z, X) { const q0 = Z.q; if (Z.hq > 1) Z.q = q0 * 2.3; try { crpSkeletonTorsoBody(Z, X); } finally { Z.q = q0; } }
function crpSkull(Z, c, up, face, o) {   // teschio (o testa): costruita con qualita Z.q * Z.hq (la testa e la parte che si guarda da vicino: almeno il triplo dei triangoli del resto)
  const q0 = Z.q; if (Z.hq && q0 > 1) Z.q = q0 * Z.hq;
  try { crpSkullBody(Z, c, up, face, o); } finally { Z.q = q0; }
}
function crpSkullBody(Z, c, up, face, o) {   // teschio (o testa): cranio, mascella, orbite, naso, denti, capelli
  const R = Z.R, [u, v, w] = crpFrame(up, face), ax = [u, v, w], at = (x, y, z) => crpAdd(c, crpAdd(crpAdd(crpMul(u, x), crpMul(v, y)), crpMul(w, z)));
  const bone = o.bone, skin = o.skin || bone, dark = [0.02, 0.015, 0.012], sk = o.fleshy ? skin : bone, sc = o.scale || 1;
  if (Z.q > 1) return crpSculptHead(Z, at, ax, sc, o);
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
      if (!(Z.q > 1)) {   // (modello lontano) cavita scura e lembi di pelle; da vicino restano solo le ossa, senza palle sospese davanti alle costole
        crpEll(Z, Z.W, crpAdd(bc, crpMul(f, .02)), [.09, .07, .05], [.1, .05, .04], 5, ax);   // cavita scura dove c'era il ventre
        for (let i = 0; i < 3; i++) crpEll(Z, Z.M, crpAdd(crpAdd(cc, crpMul(f, .085)), crpAdd(crpMul(r, (R() - .5) * .22), crpMul(u, (R() - .5) * .28))), [.045, .038, .014], crpTint([.30, .32, .22], R, .2), 4, ax);   // lembi di pelle
      }
      if (Z.q > 1) {   // resti di stoffa o pelle secca attorno al bacino: una cintura e qualche straccio che pende (prima era un ovale arancione sospeso)
        const rc = R() < .6 ? crpShade(cloth, .8) : crpShade(skin, .85), wb = [];
        for (let k = 0; k <= 16; k++) { const an = 6.2832 * k / 16; wb.push(crpAdd(crpAdd(J.pelvis, crpMul(u, .035)), crpAdd(crpMul(r, Math.cos(an) * .15), crpMul(f, Math.sin(an) * .105)))); }
        crpTube(Z, Z.M, wb, .012, .012, rc, 3);
        for (let k = 0; k < 7; k++) { const an = k / 6 * 3.1416, p0 = crpAdd(crpAdd(J.pelvis, crpMul(u, .03)), crpAdd(crpMul(r, Math.cos(an) * .15), crpMul(f, Math.sin(an) * .105))); crpTube(Z, Z.M, [p0, crpAdd(p0, crpAdd(crpMul(u, -.05 - R() * .05), crpMul(f, .01))), crpAdd(p0, crpAdd(crpMul(u, -.1 - R() * .08), crpMul(f, .015)))], .01, .003, rc, 2); }
      } else crpEll(Z, Z.M, crpAdd(J.pelvis, crpMul(f, .03)), [.12, .07, .06], R() < .6 ? crpShade(cloth, .8) : crpShade(skin, .85), 5, ax);   // resti dei pantaloni o della pelle sul bacino
      crpTube(Z, Z.M, [J.neck, crpAdd(J.neck, crpMul(up, .06))], .014, .013, boneC, 4);
    } else {
    if (Z.q > 1) crpSculptTorso(Z, { J, u, r, f, skin, cloth, shirt, isRot, fresh, gut: cut.gut });
    else {
    crpEll(Z, Z.M, cc, [.155, .2, .1], isRot ? skin : (shirt ? cloth : skin), 6, ax);          // petto
    crpEll(Z, Z.M, bc, [.135, .13, .095 * (isRot ? 1.4 : 1)], isRot ? crpShade(skin, .92) : (cut.gut ? crpShade(skin, 1) : cloth), 6, ax);   // pancia (gonfia nei corpi in decomposizione)
    crpEll(Z, Z.M, J.pelvis, [.15, .1, .1], fresh || R() < .7 ? crpShade(cloth, .9) : skin, 6, ax);   // bacino
    }
    crpTube(Z, Z.M, [J.neck, crpAdd(J.neck, crpMul(up, .05))], .05, .045, skin, 5, true);
    for (const s of [-1, 1]) crpEll(Z, Z.M, crpAdd(cc, crpAdd(crpMul(r, s * .17), crpMul(u, .15))), [.06, .05, .06], isRot ? skin : cloth, 4);   // spalle
    if (isRot) {   // costole che affiorano da un lato, chiazze scure, un buco
      crpRibcage(Z, crpAdd(cc, crpMul(f, 0.0)), u, f, boneC, 4, { side: [R() < .5 ? -1 : 1], w: 1.12, d: 1.2, noSternum: true });
      if (!(Z.q > 1)) crpEll(Z, Z.W, crpAdd(bc, crpAdd(crpMul(f, .1), crpMul(r, (R() - .5) * .1))), [.06, .05, .02], [.1, .07, .03], 7, ax);
      if (!(Z.q > 1)) for (let i = 0; i < 4; i++) crpEll(Z, Z.M, crpAdd(cc, crpAdd(crpMul(f, .1), crpAdd(crpMul(r, (R() - .5) * .22), crpMul(u, (R() - .5) * .28)))), [.035, .025, .012], crpTint([.22, .28, .16], R, .3), 4, ax);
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
function crpTeethHD(Z, at, ax, sc, bone, op, zb) {   // 16 denti sopra e 16 sotto, appoggiati sulla superficie vera del volto (zb) e un poco dietro le labbra
  const tc = crpShade(bone, 1.1), sh = op * 0.03;
  for (let row = 0; row < 2; row++) for (let i = 0; i < 16; i++) {
    const th = (i - 7.5) / 7.5 * 1.15, mol = Math.abs(i - 7.5) / 7.5, x = Math.sin(th) * (row ? 0.03 : 0.034), w = 0.0042 + 0.004 * mol, h = 0.0078 - 0.0024 * mol;
    const y = row ? -0.0805 - sh - h : -0.0795 + h, z = zb(x, row ? y + sh : y) - 0.004 - (row ? op * 0.004 : 0);
    crpEll(Z, Z.M, at(x * sc, y * sc, z * sc), [w * sc, h * sc, 0.0048 * sc], tc, 3, ax);
  }
}
function crpSkeletonTorsoBody(Z, X) {   // colonna (24 vertebre), 12 paia di costole con cartilagini, sterno, clavicole, scapole, bacino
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
    if (!X.adv && !(Z.q > 1)) for (let i = 0; i < 6; i++) crpEll(Z, Z.M, crpAdd(crpLerp(J.neck, J.pelvis, R2()), crpAdd(crpMul(r, (R2() - 0.5) * 0.25), crpMul(f, 0.09))), [0.03, 0.022, 0.012], crpTint([0.3, 0.33, 0.22], R2, 0.2), 5, ax);
    if (!X.adv && !(Z.q > 1)) for (let i = 0; i < 8; i++) crpEll(Z, Z.M, crpAdd(crpLerp(J.neck, J.pelvis, R2()), crpAdd(crpMul(r, (R2() - 0.5) * 0.28), crpMul(f, 0.1))), [0.014, 0.01, 0.007], [0.7, 0.75, 0.6], 4, ax);   // muffa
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
    if (!T3.on || T3.failed || !T3.scene || curFloor > 3) return;   // piani 1, 2, 3 e 4 in 3D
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
