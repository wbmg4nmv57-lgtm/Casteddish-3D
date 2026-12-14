/* ######################################################################
   CASTEDDISH - Statistiche per nerd
   Pannello che si attiva dal menu (interruttore "STATISTICHE PER NERD"), dal menu pausa o col tasto N.
   Mostra tutto cio che prima stava sull'HUD (versione, motore, FPS, chiamate di disegno, triangoli, risoluzione, HP, uccisioni)
   e in piu le risorse hardware: CPU, GPU e RAM. Nell'HUD resta solo la scritta FPS.

   Cosa si puo misurare davvero dentro una pagina web (e cosa no):
   - CPU: il browser non dice quanto e occupato il processore. Si misura quanto tempo il gioco lavora in ogni fotogramma (aggiornamento + disegno,
     in millisecondi) e quanta parte del fotogramma e: e il carico reale del thread principale. I core sono quelli logici dichiarati dal dispositivo.
   - GPU: il nome viene dal driver (Safari su iPhone mostra solo "Apple GPU"). Il tempo di lavoro della scheda grafica si legge solo dove il browser
     offre il cronometro della GPU (Chrome e simili); altrimenti compare "n/d" e resta l'attesa del fotogramma (tempo in cui il gioco aspetta la GPU/vsync).
   - RAM: la memoria JavaScript si legge solo in Chrome. Dove manca, si mostra la stima di cio che il gioco tiene in memoria: geometrie e texture 3D
     (contate una per una) e i suoni.
   ###################################################################### */

const NERD = {
  on: false, el: null, key: 'casteddish_nerd',
  s: { n: 0, dt: 0, dtMax: 0, js: 0, jsMax: 0, upd: 0, rnd: 0 },   // somme dell'ultimo intervallo
  last: null,       // risultato dell'ultimo intervallo (quello che si mostra)
  t0: 0, mem: null, memT: 0, gpu: null, gpuInfo: null, longTasks: [], ltObs: null, rowEl: null, btnEl: null,
};

const nerdEsc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function nerdSet(on, save) {
  NERD.on = !!on;
  if (NERD.el) NERD.el.style.display = NERD.on ? 'block' : 'none';
  if (NERD.rowEl) NERD.rowEl.classList.toggle('on', NERD.on);
  if (NERD.btnEl) NERD.btnEl.textContent = 'STATISTICHE PER NERD: ' + (NERD.on ? 'SÌ' : 'NO');
  if (save !== false) { try { localStorage.setItem(NERD.key, NERD.on ? '1' : '0'); } catch (e) { /* memoria non disponibile */ } }
  if (NERD.on) { NERD.s = { n: 0, dt: 0, dtMax: 0, js: 0, jsMax: 0, upd: 0, rnd: 0 }; NERD.t0 = performance.now(); NERD.memT = 0; nerdGpuHook(); nerdLongTasks(); nerdRender(); }
}
function nerdToggle() { nerdSet(!NERD.on); }

// ---- Cronometro della GPU (dove il browser lo permette): si avvolge la chiamata di disegno di three
function nerdGpuHook() {
  if (NERD.gpu || typeof T3 === 'undefined' || !T3.gl) return;
  const g = NERD.gpu = { ok: false, q: [], acc: 0, cur: null };
  try {
    const r = T3.gl, gl = r.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!ext || !gl.createQuery) return;
    g.gl = gl; g.ext = ext; g.ok = true;
    const orig = r.render.bind(r);
    r.render = function (s, c) {
      if (!NERD.on || !g.ok || g.cur) return orig(s, c);   // spenta, rotta o gia dentro un'altra misura: niente
      const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); g.cur = q;
      try { return orig(s, c); } finally { gl.endQuery(ext.TIME_ELAPSED_EXT); g.cur = null; g.q.push(q); }
    };
  } catch (e) { g.ok = false; }
}
function nerdGpuPoll() {
  const g = NERD.gpu; if (!g || !g.ok) return;
  try {
    const gl = g.gl, disjoint = gl.getParameter(g.ext.GPU_DISJOINT_EXT);
    while (g.q.length) {
      const q = g.q[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      g.q.shift();
      if (!disjoint) g.acc += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
    }
    if (g.q.length > 16) for (const q of g.q.splice(0, g.q.length - 16)) gl.deleteQuery(q);
  } catch (e) { g.ok = false; }
}
function nerdGpuName() {
  if (NERD.gpuInfo) return NERD.gpuInfo;
  const info = { name: 'sconosciuta', gl: '', maxTex: 0 };
  try {
    const gl = (typeof T3 !== 'undefined' && T3.gl) ? T3.gl.getContext() : null;
    if (gl) {
      const d = gl.getExtension('WEBGL_debug_renderer_info');
      info.name = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      info.gl = (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) ? 'WebGL 2' : 'WebGL 1';
      info.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      NERD.gpuInfo = info;
    }
  } catch (e) { /* resta "sconosciuta" */ }
  return info;
}

// ---- Lavori lunghi del processore (solo dove il browser li segnala)
function nerdLongTasks() {
  if (NERD.ltObs || typeof PerformanceObserver === 'undefined') return;
  try {
    NERD.ltObs = new PerformanceObserver((l) => { const t = performance.now(); for (const e of l.getEntries()) NERD.longTasks.push([t, e.duration]); });
    NERD.ltObs.observe({ entryTypes: ['longtask'] });
  } catch (e) { NERD.ltObs = null; NERD.ltNo = true; }
}

// ---- Memoria: si contano geometrie e texture della scena 3D e i suoni caricati
function nerdScanMem() {
  const m = { geoB: 0, texB: 0, geos: 0, texs: 0, objs: 0, audioB: 0 };
  try {
    const sc = typeof T3 !== 'undefined' && T3.scene;
    if (sc) {
      const geos = new Set(), texs = new Set();
      sc.traverse((o) => {
        m.objs++;
        if (o.geometry) geos.add(o.geometry);
        if (o.instanceMatrix && o.instanceMatrix.array) m.geoB += o.instanceMatrix.array.byteLength;
        const mt = o.material;
        if (mt) for (const x of (Array.isArray(mt) ? mt : [mt])) for (const k of ['map', 'normalMap', 'emissiveMap', 'roughnessMap', 'alphaMap', 'bumpMap']) if (x[k]) texs.add(x[k]);
      });
      for (const g of geos) {
        for (const k in g.attributes) { const a = g.attributes[k]; if (a && a.array) m.geoB += a.array.byteLength; }
        if (g.index && g.index.array) m.geoB += g.index.array.byteLength;
      }
      for (const t of texs) { const im = t.image; if (im && im.width) m.texB += im.width * im.height * 4 * (t.generateMipmaps === false ? 1 : 1.33); }
      m.geos = geos.size; m.texs = texs.size;
    }
  } catch (e) { /* stima parziale */ }
  try {
    if (typeof raw !== 'undefined') for (const k in raw) for (const x of raw[k]) if (x) m.audioB += x.byteLength * 2;   // i campioni + la copia che usa il mixer
  } catch (e) { /* ignora */ }
  NERD.mem = m;
}

// ---- Chiamato a ogni fotogramma da gameLoop quando le statistiche sono accese
function nerdFrame(interval, tUpd, tRnd) {
  const s = NERD.s, ms = interval * 1000;
  s.n++; s.dt += ms; if (ms > s.dtMax) s.dtMax = ms;
  const js = tUpd + tRnd; s.js += js; if (js > s.jsMax) s.jsMax = js; s.upd += tUpd; s.rnd += tRnd;
  nerdGpuPoll();
  const now = performance.now();
  if (now - NERD.t0 >= 500 && s.n > 0) {
    NERD.last = { n: s.n, dt: s.dt / s.n, dtMax: s.dtMax, js: s.js / s.n, jsMax: s.jsMax, upd: s.upd / s.n, rnd: s.rnd / s.n, gpuMs: NERD.gpu && NERD.gpu.ok ? NERD.gpu.acc / s.n : null };
    NERD.s = { n: 0, dt: 0, dtMax: 0, js: 0, jsMax: 0, upd: 0, rnd: 0 }; if (NERD.gpu) NERD.gpu.acc = 0;
    NERD.t0 = now;
    if (now - NERD.memT > 2000) { NERD.memT = now; nerdScanMem(); }
    nerdRender();
  }
}

const nerdMB = (b) => (b / 1048576).toFixed(b < 10485760 ? 1 : 0);
function nerdRender() {
  if (!NERD.el) return;
  const L = NERD.last, T = typeof T3 !== 'undefined' ? T3 : null, P = typeof T3P !== 'undefined' ? T3P : null, H = (t) => '<b style="color:#fbbf24">' + t + '</b>';
  const ver = document.querySelector('#hudInfo span'), vt = ver ? ver.textContent : 'CASTEDDISH';
  const out = [];
  out.push(H('STATISTICHE PER NERD') + ' <span style="opacity:.6">(N: chiudi)</span>');
  out.push(nerdEsc(vt));
  out.push('Piano ' + (typeof progress !== 'undefined' ? progress + 1 : '?') + ' · ' + nerdEsc(typeof FLOOR_NAMES !== 'undefined' && typeof curFloor !== 'undefined' ? FLOOR_NAMES[curFloor] : ''));
  const alive = typeof enemies !== 'undefined' ? enemies.reduce((a, e) => a + (e.alive ? 1 : 0), 0) : 0;
  out.push('HP ' + Math.max(0, Math.round(typeof player !== 'undefined' ? player.hp : 0)) + '% · KILLS ' + (typeof player !== 'undefined' ? player.kills : 0) + ' · nemici vivi ' + alive);
  if (!L) { out.push('<span style="opacity:.6">sto misurando…</span>'); NERD.el.innerHTML = out.join('\n'); return; }
  const fps = 1000 / L.dt;
  out.push('FPS ' + fps.toFixed(0) + ' · fotogramma ' + L.dt.toFixed(1) + ' ms (peggiore ' + L.dtMax.toFixed(0) + ')');
  // CPU
  const budget = L.dt, load = Math.min(999, L.js / budget * 100);
  out.push(H('— CPU —'));
  out.push('core logici ' + (navigator.hardwareConcurrency || 'n/d') + ' · lavoro del gioco ' + L.js.toFixed(1) + ' ms = ' + load.toFixed(0) + '% del fotogramma');
  out.push('  aggiornamento ' + L.upd.toFixed(1) + ' ms · disegno (invio comandi) ' + L.rnd.toFixed(1) + ' ms');
  out.push('  attesa GPU/vsync ' + Math.max(0, L.dt - L.js).toFixed(1) + ' ms');
  const now = performance.now(); NERD.longTasks = NERD.longTasks.filter((x) => now - x[0] < 10000);
  out.push('  lavori lunghi (>50 ms, ultimi 10 s): ' + (NERD.ltNo || !NERD.ltObs ? 'n/d' : NERD.longTasks.length));
  // GPU
  const gi = nerdGpuName();
  out.push(H('— GPU —'));
  out.push(nerdEsc(gi.name) + (gi.gl ? ' · ' + gi.gl : '') + (gi.maxTex ? ' · texture max ' + gi.maxTex : ''));
  if (P && T && T.on && T.cv && T.cv.style.display !== 'none') {
    const w = Math.round((typeof RENDER_WIDTH !== 'undefined' ? RENDER_WIDTH : 0) * 2 * P.res), h = Math.round((typeof RENDER_HEIGHT !== 'undefined' ? RENDER_HEIGHT : 0) * 2 * P.res);
    out.push('3D ' + w + '×' + h + ' (' + Math.round(P.res * 100) + '%) · draw ' + P.calls + ' · ' + (P.tris / 1000).toFixed(0) + 'k triangoli');
  } else out.push('3D spento: sto disegnando in 2D');
  out.push('tempo di lavoro GPU: ' + (L.gpuMs !== null && NERD.gpu && NERD.gpu.ok ? L.gpuMs.toFixed(1) + ' ms (' + Math.min(999, L.gpuMs / budget * 100).toFixed(0) + '% del fotogramma)' : 'n/d (il browser non lo espone)'));
  // RAM
  out.push(H('— RAM —'));
  const pm = performance.memory;
  out.push(pm ? 'heap JS ' + nerdMB(pm.usedJSHeapSize) + ' MB su ' + nerdMB(pm.jsHeapSizeLimit) + ' MB massimi' : 'heap JS: n/d (questo browser non lo espone)');
  const M = NERD.mem;
  if (M) {
    out.push('stima del gioco ~' + nerdMB(M.geoB + M.texB + M.audioB) + ' MB: geometrie ' + nerdMB(M.geoB) + ' · texture ' + nerdMB(M.texB) + ' · suoni ' + nerdMB(M.audioB));
    const mi = T && T.gl ? T.gl.info : null;
    out.push('oggetti 3D ' + M.objs + ' · geometrie ' + M.geos + ' · texture ' + M.texs + (mi ? ' · programmi ' + (mi.programs ? mi.programs.length : '?') : ''));
  }
  const crp = typeof HW !== 'undefined' && HW.crpLive ? HW.crpLive.size : 0;
  out.push('mostri 3D ' + (T ? T.mobs.size : 0) + ' · cadaveri 3D ' + crp);
  out.push('memoria del dispositivo: ' + (navigator.deviceMemory ? '≥ ' + navigator.deviceMemory + ' GB' : 'n/d'));
  NERD.el.innerHTML = out.join('\n');
}

function nerdInit() {
  const st = document.getElementById('stage'); if (!st) return;
  const css = document.createElement('style');
  css.textContent = '#nerdRow{display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:bold;letter-spacing:.1em;font-size:clamp(11px,3vh,15px);color:#9ee7c0;margin-bottom:10px;touch-action:manipulation}'
    + '#nerdRow.on .sw{background:#0a7a4a;border-color:#6ee7b7}#nerdRow.on .sw::after{transform:translateX(20px);background:#fff}'
    + '#pNerd{background:linear-gradient(180deg,#14532d,#052e16)!important;box-shadow:0 5px 0 #021a0d!important}';
  document.head.appendChild(css);
  const el = NERD.el = document.createElement('div'); el.id = 'nerdStats';
  el.style.cssText = 'position:absolute;top:2px;right:max(6px,env(safe-area-inset-right));z-index:30;pointer-events:none;display:none;max-width:60vw;padding:4px 7px;border-radius:6px;background:rgba(0,0,0,.66);color:#d1fae5;font:10px/1.3 ui-monospace,Menlo,Consolas,monospace;white-space:pre;text-shadow:0 1px 1px #000;overflow:hidden';
  st.appendChild(el);
  // interruttore nel menu principale (sopra INIZIA)
  const sr = document.querySelector('#menu .startRow');
  if (sr) {
    const row = NERD.rowEl = document.createElement('div'); row.id = 'nerdRow'; row.innerHTML = '<div class="sw"></div><span>STATISTICHE PER NERD</span>';
    row.addEventListener('click', () => nerdToggle()); sr.parentNode.insertBefore(row, sr);
  }
  // pulsante nel menu pausa
  const eb = document.querySelector('#pauseMenu .endBtns');
  if (eb) {
    const b = NERD.btnEl = document.createElement('button'); b.id = 'pNerd'; b.type = 'button'; b.textContent = 'STATISTICHE PER NERD: NO';
    b.addEventListener('click', () => nerdToggle()); eb.appendChild(b);
  }
  let saved = false; try { saved = localStorage.getItem(NERD.key) === '1'; } catch (e) { /* ignora */ }
  nerdSet(saved, false);
}
nerdInit();
