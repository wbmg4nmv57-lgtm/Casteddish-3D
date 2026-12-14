/* ######################################################################
   CASTEDDISH - Suoni del livello 1 (DUNGEON DEI DEMONI), rifatti da zero
   Ogni suono e sintetizzato a codice (nessun campione registrato), campione per campione a 44,1 kHz in 32 bit float, ma con i modelli
   fisici che stanno dietro ai suoni veri invece di semplici "bip":
   - armi: lo scoppio e la somma di quattro fenomeni (schiocco supersonico, corpo della vampata, onda di pressione, rimbombo) piu le
     riflessioni delle pareti di pietra e la coda; fucile a pompa e casing hanno anche i rumori meccanici (pompa, bossolo che cade);
   - oggetti (metallo, vetro, pietra, legno, ossa): sintesi modale, cioe somma di risonanze smorzate con rapporti inarmonici veri del
     materiale, eccitate da un colpo di rumore;
   - passi: tacco (tonfo del peso), suola (schiaffo), pietra (risonanza del pavimento) e polvere/ghiaia;
   - voci dei demoni: sorgente glottale con vocal fry (sub-armonica) e rotture, quattro formanti che si muovono con la mascella,
     respiro, ruggito saturato; voce del giocatore con formanti umani;
   - fuoco: rombo (rumore rosa filtrato che respira), sfrigolio e schiocchi casuali (processo di Poisson), loop senza stacchi.
   ATTENZIONE: dspLib1 viene copiata in un Worker (come dspLib), quindi deve restare autonoma: non usare variabili di altri file.
   ###################################################################### */

// [nome, numero di varianti]: lo stesso nome del suono originale. Nel livello 1 pickBuf() usa questi al posto di quelli vecchi.
const L1_ASSETS = [
  ['shot_pistol', 2], ['shot_shotgun', 2], ['shot_rifle', 3], ['rocket', 1], ['explosion', 2], ['plasma', 2], ['throw', 2], ['switch', 1], ['glass', 1], ['sizzle', 2],
  ['impact', 3], ['hit_flesh', 3], ['hit_metal', 2], ['hit_stone', 2], ['hit_glass', 2], ['hit_bone', 2], ['break_metal', 1], ['break_stone', 1], ['break_glass', 1], ['break_bone', 1],
  ['crate_hit', 2], ['crate_break', 1], ['step_p_stone', 3], ['step_demon', 3], ['demon_idle', 2], ['demon_hurt', 2], ['demon_death', 1], ['summon', 1], ['hurt_player', 2],
  ['pickup_med', 1], ['pickup_ammo', 1], ['pickup_weapon', 1], ['pickup_armor', 1], ['armor_break', 1], ['chest_open', 1], ['key', 1], ['key_whoosh', 1], ['key_insert', 1],
  ['key_turn', 1], ['lock_open', 1], ['lock_fall', 1], ['door_rumble', 1], ['loop_torch', 1], ['loop_brazier', 1], ['loop_candle', 1], ['loop_fire', 1],
];

function dspLib1(SR) {
  const RND = Math.random, TAU = Math.PI * 2;
  const N = (s) => Math.max(1, Math.floor(s * SR));
  const buf = (s) => new Float32Array(N(s));
  const R = (a, b) => a + (b - a) * RND();
  const pick = (a) => a[Math.floor(RND() * a.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * clamp(u, 0, 1);
  const add = (d, s, off, g) => { const o = off | 0; for (let i = 0; i < s.length; i++) { const j = o + i; if (j >= d.length) break; if (j >= 0) d[j] += s[i] * (g === undefined ? 1 : g); } };
  const peak = (x) => { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } return m; };
  const norm = (x, pk) => { const k = (pk || 0.85) / (peak(x) || 1); for (let i = 0; i < x.length; i++) x[i] *= k; return x; };
  const sat = (x, k) => { const t = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / t; return x; };

  // ---- Filtro biquad (RBJ). Il taglio puo variare nel tempo: f numero oppure funzione dei secondi.
  function BQ(type, f, q) {
    const b = { x1: 0, x2: 0, y1: 0, y2: 0, b0: 1, b1: 0, b2: 0, a1: 0, a2: 0 };
    b.set = (ff, qq) => {
      const w = TAU * clamp(ff, 8, SR * 0.46) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * (qq || 0.707)), a0 = 1 + al;
      let b0, b1, b2;
      if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
      b.b0 = b0 / a0; b.b1 = b1 / a0; b.b2 = b2 / a0; b.a1 = -2 * c / a0; b.a2 = (1 - al) / a0;
    };
    b.run = (x) => { const y = b.b0 * x + b.b1 * b.x1 + b.b2 * b.x2 - b.a1 * b.y1 - b.a2 * b.y2; b.x2 = b.x1; b.x1 = x; b.y2 = b.y1; b.y1 = y; return y; };
    b.set(f, q); return b;
  }
  function filt(x, type, f, q) {
    const y = new Float32Array(x.length), dyn = typeof f === 'function', fb = BQ(type, dyn ? f(0) : f, q);
    for (let i = 0; i < x.length; i++) { if (dyn && (i & 15) === 0) fb.set(f(i / SR), q); y[i] = fb.run(x[i]); }
    return y;
  }
  const lp1 = (x, fc) => { const a = 1 - Math.exp(-TAU * fc / SR), y = new Float32Array(x.length); let s = 0; for (let i = 0; i < x.length; i++) { s += a * (x[i] - s); y[i] = s; } return y; };

  // ---- Sorgenti di rumore
  const white = (n) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = RND() * 2 - 1; return x; };
  function pink(n) {
    const x = new Float32Array(n); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = RND() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      x[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
    return x;
  }
  function brown(n) { const x = new Float32Array(n); let s = 0; for (let i = 0; i < n; i++) { s = (s + 0.02 * (RND() * 2 - 1)) / 1.02; x[i] = s * 3.5; } return x; }
  function wander(n, hz, lo, hi) {   // valore che vaga a caso tra lo e hi (modulazione lenta e naturale)
    const w = lp1(white(n), hz); let m = 0; for (let i = 0; i < n; i++) { const a = Math.abs(w[i]); if (a > m) m = a; }
    const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = lo + (hi - lo) * (0.5 + 0.5 * w[i] / (m || 1)); return o;
  }

  // ---- Mattoncini
  function burst(sec, type, f, q, tau, att) {   // rumore filtrato con inviluppo: attacco lineare e decadimento esponenziale
    const n = N(sec), x = new Float32Array(n), a = att || 0.0004;
    const fd = Math.max(8, Math.floor(n * 0.08));
    for (let i = 0; i < n; i++) { const t = i / SR; x[i] = (RND() * 2 - 1) * (t < a ? t / a : Math.exp(-(t - a) / tau)) * (i > n - fd ? (n - i) / fd : 1); }
    return type ? filt(x, type, f, q) : x;
  }
  function thump(sec, f0, f1, tau) {   // tonfo: seno la cui frequenza cala da f0 a f1 mentre si spegne
    const n = N(sec), x = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, f = f1 + (f0 - f1) * Math.exp(-t / (tau * 0.5)); ph += TAU * f / SR; x[i] = Math.sin(ph) * Math.exp(-t / tau) * Math.min(1, t / 0.0012); }
    return x;
  }
  function ring(d, off, parts, g, hit) {   // sintesi modale: somma di risonanze smorzate [freq, ampiezza, costante di tempo]; hit = piccolo colpo di rumore iniziale
    const o = off | 0, gg = g === undefined ? 1 : g;
    for (const [f, a, tau] of parts) {
      const ff = f * R(0.995, 1.005), w = TAU * ff / SR, c2 = 2 * Math.cos(w), dec = Math.exp(-1 / (tau * SR)), len = Math.min(d.length - o, Math.floor(tau * 5 * SR));
      const ph = RND() * TAU; let y1 = Math.sin(ph - w) / dec, y0 = Math.sin(ph);   // y[n] = dec^n * sin(w n + ph), con la ricorrenza y[n] = 2 dec cos(w) y[n-1] - dec^2 y[n-2]
      const amp = a * gg, d2 = dec * dec, k = c2 * dec, trunc = o + len >= d.length && dec ** len > 0.01;
      for (let i = 0; i < len; i++) {
        d[o + i] += y0 * amp * (i < 18 ? i / 18 : 1) * (trunc && i > len - 600 ? (len - i) / 600 : 1);
        const y2 = k * y0 - d2 * y1; y1 = y0; y0 = y2;
      }
    }
    if (hit) { const h = burst(0.01, 'hp', 1500, 0.7, 0.0018, 0.0002); add(d, h, o, hit); }
  }
  function click(d, off, f, tau, g) { const h = burst(Math.max(0.01, tau * 6), 'bp', f, 1.4, tau, 0.0002); add(d, h, off, g); }
  function room(x, taps, tailSec, tailTau, tailLp, tailAmp) {   // riflessioni delle pareti (tap con filtro che toglie gli acuti) + coda diffusa
    const y = new Float32Array(x.length + N(tailSec)); y.set(x);
    for (const [dly, g, lp] of taps) { const xl = lp ? lp1(x, lp) : x, o = N(dly); for (let i = 0; i < xl.length && i + o < y.length; i++) y[i + o] += xl[i] * g; }
    if (tailAmp) {
      const nz = lp1(pink(y.length), tailLp), s0 = N(0.012);
      for (let i = s0; i < y.length; i++) { const t = (i - s0) / SR; y[i] += nz[i] * 7 * tailAmp * Math.exp(-t / tailTau) * Math.min(1, t / 0.02); }
    }
    return y;
  }
  function loopify(x, L) { const F = x.length - L, y = x.slice(0, L); for (let i = 0; i < F; i++) { const u = i / F; y[i] = x[i] * u + x[L + i] * (1 - u); } return y; }
  const poisson = (rate, sec, fn) => { let t = -Math.log(1 - RND()) / rate; while (t < sec) { fn(t); t += -Math.log(1 - RND()) / rate; } };

  // ---- Voce: sorgente glottale (impulso di Rosenberg derivato) con jitter, vocal fry (sub-armonica), rottura; quattro formanti in parallelo; saturazione
  function voice(sec, o) {
    const n = N(sec), out = new Float32Array(n), bpf = [0, 1, 2, 3].map(() => BQ('bp', 500, 6)), lpo = BQ('lp', o.lp || 4600, 0.75), lpo2 = BQ('lp', o.lp || 4600, 0.75);
    const gF = o.gains || [1, 0.8, 0.45, 0.2], Tp = 0.55, Tn = 0.18;
    let ph = 0, jit = 0, cyc = 0, prev = 0, amp = 1, shimmer = 0, ampK = 1;
    for (let i = 0; i < n; i++) {
      const t = i / SR, f0 = o.f0(t) * (1 + (o.jit || 0.02) * jit);
      ph += f0 / SR;
      if (ph >= 1) {   // nuovo ciclo glottale: jitter, shimmer, sub-armonica (ogni secondo ciclo piu debole e leggermente ritardato)
        ph -= 1; cyc++; jit += ((RND() * 2 - 1) - jit) * 0.5; shimmer = 0.85 + 0.3 * RND();
        ampK = (o.fry && (cyc & 1)) ? 1 - o.fry * (0.5 + 0.5 * RND()) : 1; amp = shimmer * ampK;
      }
      const p = ph; let g;
      if (p < Tp) g = 0.5 * (1 - Math.cos(Math.PI * p / Tp)); else if (p < Tp + Tn) g = Math.cos(Math.PI * (p - Tp) / (2 * Tn)); else g = 0;
      const dg = (g - prev) * 38; prev = g;   // derivata: la radiazione dalla bocca alza gli acuti di 6 dB/ottava
      let src = dg * amp * (o.vol ? o.vol(t) : 1) + (RND() * 2 - 1) * (o.noise ? o.noise(t) : 0);
      if (o.am) src *= 1 - o.amD * (0.5 + 0.5 * Math.sin(TAU * o.am * t));   // ruggito: modulazione d'ampiezza irregolare
      if ((i & 31) === 0) { const F = o.form(t), bw = o.bw || [90, 110, 160, 220]; for (let k = 0; k < 4; k++) bpf[k].set(F[k], F[k] / bw[k]); }
      let y = 0; for (let k = 0; k < 4; k++) y += bpf[k].run(src) * gF[k] * Math.sqrt(bw0(o, k));
      out[i] = lpo2.run(lpo.run(Math.tanh(y * (o.drive || 1) * 0.7) * o.env(t)));
    }
    return out;
  }
  const bw0 = (o, k) => ((o.bw || [90, 110, 160, 220])[k]) / 100;

  const FADE = (x, ms) => { const f = N(ms / 1000); for (let i = 0; i < f && i < x.length; i++) x[x.length - 1 - i] *= i / f; return x; };
  const adsr = (att, hold, rel) => (t) => (t < att ? t / att : t < att + hold ? 1 : Math.exp(-(t - att - hold) / rel));

  const G = {};

  // ================================================================ ARMI
  // Pistola 9 mm in un ambiente di pietra: schiocco, vampata, onda di pressione, rimbombo, bossolo che cade sul pavimento
  G.shot_pistol = () => {
    const d = buf(0.5), j = R(0.9, 1.1);
    add(d, burst(0.05, 'hp', 1500 * j, 0.7, 0.0045, 0.0002), 0, 1.0);
    add(d, burst(0.2, 'bp', 1900 * j, 0.55, 0.014, 0.0005), 0, 0.85);
    add(d, burst(0.4, 'lp', (t) => lerp(1300, 260, t / 0.12), 0.7, 0.04, 0.0008), 0, 0.9);
    add(d, thump(0.4, 150 * j, 52, 0.05), 0, 0.8);
    let x = sat(d, 2.2);
    const c = buf(0.7); ring(c, N(R(0.33, 0.4)), [[4300 * j, 0.5, 0.035], [6100 * j, 0.3, 0.025], [2700, 0.2, 0.05]], 0.35, 0.3); ring(c, N(R(0.47, 0.55)), [[4600 * j, 0.4, 0.03], [6500, 0.2, 0.02]], 0.18);   // bossolo: rimbalza due volte
    const y = room(x, [[0.017, 0.38, 3000], [0.041, 0.27, 2200], [0.079, 0.19, 1700], [0.14, 0.12, 1200]], 0.6, 0.2, 1400, 0.1);
    const out = new Float32Array(Math.max(y.length, c.length)); out.set(y); add(out, c, 0, 0.5);
    return out;
  };
  // Fucile a pompa calibro 12: vampata enorme, pressione bassa, poi il rumore della pompa (indietro, avanti) e del bossolo di plastica
  G.shot_shotgun = () => {
    const d = buf(0.7), j = R(0.92, 1.08);
    add(d, burst(0.08, 'hp', 900 * j, 0.7, 0.01, 0.0003), 0, 1.0);
    add(d, burst(0.3, 'bp', 1100 * j, 0.5, 0.04, 0.0006), 0, 0.95);
    add(d, burst(0.6, 'lp', (t) => lerp(900, 170, t / 0.2), 0.7, 0.11, 0.001), 0, 1.0);
    add(d, thump(0.6, 105 * j, 34, 0.13), 0, 1.1);
    let x = sat(d, 2.6);
    const m = buf(1.5);
    for (const [t0, g] of [[0.46, 1.0], [0.63, 0.85]]) {   // pompa: scatto del carrello, rumore metallico, sbattimento
      ring(m, N(t0), [[640, 0.5, 0.03], [1750, 0.35, 0.02], [3300, 0.18, 0.012], [260, 0.45, 0.05]], g * 0.5, 0.5);
      add(m, burst(0.12, 'bp', 2200, 0.6, 0.03, 0.001), N(t0 - 0.05), 0.12 * g);
    }
    ring(m, N(R(0.92, 1.0)), [[1900, 0.3, 0.06], [2600, 0.2, 0.05]], 0.22, 0.1);   // bossolo di plastica sul pavimento
    const y = room(x, [[0.021, 0.45, 2600], [0.05, 0.33, 1800], [0.092, 0.24, 1300], [0.16, 0.16, 900], [0.25, 0.1, 700]], 1.0, 0.33, 1000, 0.17);
    const out = new Float32Array(Math.max(y.length, m.length)); out.set(y); add(out, m, 0, 0.55);
    return out;
  };
  // Fucile d'assalto (colpo singolo/raffica): schiocco sottile, otturatore che scatta, coda corta per non impastare le raffiche
  G.shot_rifle = () => {
    const d = buf(0.35), j = R(0.92, 1.08);
    add(d, burst(0.04, 'hp', 2600 * j, 0.7, 0.003, 0.0002), 0, 1.0);
    add(d, burst(0.15, 'bp', 2300 * j, 0.6, 0.011, 0.0004), 0, 0.8);
    add(d, burst(0.3, 'lp', (t) => lerp(1700, 400, t / 0.08), 0.7, 0.028, 0.0006), 0, 0.85);
    add(d, thump(0.25, 185 * j, 68, 0.032), 0, 0.75);
    ring(d, N(0.022), [[2400, 0.18, 0.012], [900, 0.2, 0.02]], 0.35, 0.25);   // otturatore
    let x = sat(d, 2.0);
    return room(x, [[0.014, 0.32, 3400], [0.036, 0.22, 2400], [0.07, 0.14, 1700]], 0.35, 0.12, 1700, 0.07);
  };
  // Palle di fuoco / lanciarazzi: accensione "fuuum": spinta di aria calda, sfrigolio di scintille, tonfo basso
  G.rocket = () => {
    const d = buf(1.5);
    add(d, thump(0.7, 80, 34, 0.18), 0, 0.9);
    const w = burst(1.45, 'bp', (t) => (t < 0.35 ? lerp(300, 2400, t / 0.35) : lerp(2400, 700, (t - 0.35) / 1.0)), 0.55, 0.3, 0.09); add(d, w, 0, 1.0);
    add(d, burst(1.2, 'lp', 400, 0.7, 0.45, 0.05), 0, 0.7);
    poisson(70, 1.1, (t) => click(d, N(t), R(2500, 7000), R(0.0008, 0.003), R(0.1, 0.45) * Math.exp(-t / 0.5)));
    return room(sat(d, 1.4), [[0.03, 0.2, 2000], [0.08, 0.12, 1200]], 0.5, 0.25, 900, 0.05);
  };
  // Esplosione: schiocco, sub-boato che scende, ruggito di turbolenza, detriti che cadono, rimbombo lungo
  G.explosion = () => {
    const d = buf(3.2), j = R(0.9, 1.1);
    add(d, burst(0.12, 'hp', 500, 0.7, 0.012, 0.0004), 0, 1.0);
    add(d, thump(2.0, 68 * j, 24, 0.5), 0, 1.25); add(d, thump(1.0, 130 * j, 50, 0.2), 0, 0.5);
    const roar = burst(2.6, 'lp', (t) => lerp(3200, 140, t / 1.7), 0.8, 0.6, 0.004), turb = wander(roar.length, 18, 0.35, 1);
    for (let i = 0; i < roar.length; i++) roar[i] *= turb[i];
    add(d, roar, 0, 0.95);
    add(d, burst(2.8, 'lp', 110, 0.7, 1.1, 0.02), 0, 0.5);   // rimbombo
    poisson(34, 2.4, (t) => {   // detriti: sassi e schegge che ricadono (piu radi e piu bassi col tempo)
      const a = R(0.08, 0.5) * Math.exp(-t / 0.9), f = R(260, 2200) * Math.exp(-t / 3);
      ring(d, N(0.12 + t), [[f, 0.5, 0.03], [f * 2.1, 0.3, 0.018]], a * 0.5, a * 0.08);
    });
    return sat(room(d, [[0.06, 0.2, 1500], [0.19, 0.14, 900], [0.41, 0.1, 600]], 0.4, 0.5, 500, 0.06), 1.5);
  };
  // Plasma: scarica ad arco (impulso, risonanza in discesa, sfrigolio elettrico)
  G.plasma = () => {
    const d = buf(0.8), f0 = R(2300, 2700);
    let ph = 0, ph2 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / SR, f = 260 + (f0 - 260) * Math.exp(-t / 0.09), e = Math.exp(-t / 0.2) * Math.min(1, t / 0.002);
      ph += TAU * f / SR; ph2 += TAU * f * 1.51 / SR;
      d[i] = (Math.sin(ph + 2.2 * Math.sin(ph * 0.5)) * 0.55 + Math.sin(ph2) * 0.25 + (RND() * 2 - 1) * 0.25) * e;
    }
    add(d, burst(0.5, 'hp', 3500, 0.7, 0.12, 0.001), 0, 0.5);
    poisson(120, 0.45, (t) => click(d, N(t), R(3000, 8000), 0.0015, R(0.1, 0.5) * Math.exp(-t / 0.2)));
    add(d, thump(0.2, 120, 55, 0.05), 0, 0.5);
    return room(sat(d, 1.3), [[0.025, 0.3, 4000], [0.06, 0.18, 2500]], 0.4, 0.18, 2000, 0.05);
  };
  // Lancio (granata/bottiglia incendiaria): linguetta/spoletta che scatta, fruscio di tessuto e del braccio che taglia l'aria
  G.throw = () => {
    const d = buf(0.55);
    ring(d, N(0.015), [[3300, 0.4, 0.05], [5200, 0.2, 0.03]], 0.28, 0.2);
    add(d, burst(0.2, 'bp', 1500, 0.7, 0.05, 0.02), N(0.03), 0.22);
    add(d, burst(0.45, 'bp', (t) => (t < 0.14 ? lerp(450, 1500, t / 0.14) : lerp(1500, 600, (t - 0.14) / 0.3)), 0.7, 0.1, 0.1), N(0.06), 0.8);
    return room(d, [[0.03, 0.15, 2000]], 0.2, 0.1, 1200, 0.03);
  };
  // Cambio arma: stoffa/cinghia e due scatti metallici
  G.switch = () => {
    const d = buf(0.3);
    add(d, burst(0.14, 'bp', 1800, 0.6, 0.04, 0.012), 0, 0.3);
    ring(d, N(0.035), [[1300, 0.4, 0.012], [2900, 0.3, 0.008], [560, 0.35, 0.02]], 0.6, 0.35);
    ring(d, N(0.125), [[1650, 0.4, 0.014], [3300, 0.25, 0.008], [700, 0.3, 0.02]], 0.7, 0.4);
    return room(d, [[0.02, 0.2, 2500]], 0.15, 0.1, 1400, 0.02);
  };
  // Bottiglia di vetro che si rompe: urto, crepa, schegge che tintinnano sulla pietra, liquido che schizza
  G.glass = () => {
    const d = buf(1.6);
    add(d, burst(0.03, 'hp', 2500, 0.7, 0.004, 0.0002), 0, 0.9); add(d, thump(0.1, 330, 190, 0.02), 0, 0.5);
    add(d, burst(0.2, 'bp', 2200, 0.6, 0.045, 0.004), N(0.012), 0.35);
    poisson(70, 1.2, (t) => { const f = R(2200, 9500), a = R(0.15, 0.6) * Math.exp(-t / 0.45); ring(d, N(0.01 + t), [[f, 0.5, R(0.01, 0.07)], [f * 1.6, 0.25, R(0.01, 0.04)]], a * 0.55); });
    return room(d, [[0.03, 0.2, 5000], [0.08, 0.12, 3500]], 0.4, 0.15, 3000, 0.04);
  };
  // Sfrigolio (scarica/scintille)
  G.sizzle = () => {
    const d = buf(0.55);
    add(d, burst(0.5, 'hp', 3200, 0.7, 0.14, 0.003), 0, 0.5);
    poisson(260, 0.45, (t) => click(d, N(t), R(2500, 8000), R(0.0006, 0.002), R(0.15, 0.7) * Math.exp(-t / 0.2)));
    return d;
  };

  // ================================================================ IMPATTI
  G.impact = () => {   // proiettile contro il muro di pietra: scheggia, polvere, "toc" secco, a volte un rimbalzo che fischia
    const d = buf(0.3), f = R(520, 760);
    add(d, burst(0.03, 'bp', 3000, 0.9, 0.003, 0.0002), 0, 0.9);
    ring(d, 0, [[f, 0.5, 0.03], [f * 2.1, 0.35, 0.018], [f * 3.7, 0.2, 0.01]], 0.5, 0.6);
    add(d, burst(0.2, 'hp', 2500, 0.7, 0.03, 0.002), N(0.004), 0.25);
    if (RND() < 0.45) { let ph = 0; const o = N(0.01), L = N(0.09); for (let i = 0; i < L; i++) { const t = i / SR; ph += TAU * (4200 - 2300 * t / 0.09) / SR; d[o + i] += Math.sin(ph) * 0.1 * Math.exp(-t / 0.04); } }
    return d;
  };
  G.hit_flesh = () => {   // colpo in un corpo: tonfo di massa, schiaffo umido, schizzo
    const d = buf(0.4), j = R(0.9, 1.15);
    add(d, thump(0.2, 95 * j, 46, 0.028), 0, 0.8);
    add(d, burst(0.2, 'bp', 600 * j, 0.6, 0.05, 0.0015), 0, 0.9);
    add(d, burst(0.25, 'bp', (t) => lerp(900, 350, t / 0.2), 2.5, 0.07, 0.01), N(0.012), 0.4 * (0.5 + 0.5 * Math.sin(1)));
    const sq = burst(0.25, 'bp', 700, 3, 0.08, 0.005); for (let i = 0; i < sq.length; i++) sq[i] *= 0.5 + 0.5 * Math.sin(TAU * R(24, 40) * i / SR); add(d, sq, N(0.01), 0.3);
    add(d, burst(0.02, 'hp', 2200, 0.7, 0.004, 0.0002), 0, 0.2);
    return d;
  };
  G.hit_metal = () => { const d = buf(1.5), f = R(380, 640); ring(d, 0, [[f, 0.7, 0.28], [f * 2.32, 0.5, 0.17], [f * 4.25, 0.35, 0.1], [f * 6.63, 0.25, 0.06], [f * 9.38, 0.15, 0.04]], 0.5, 0.5); return room(d, [[0.02, 0.15, 5000]], 0.3, 0.2, 3000, 0.02); };
  G.hit_stone = () => { const d = buf(0.5), f = R(170, 260); ring(d, 0, [[f, 0.7, 0.09], [f * 2.02, 0.5, 0.06], [f * 3.4, 0.35, 0.035], [f * 5.9, 0.2, 0.02]], 0.55, 0.9); add(d, burst(0.1, 'bp', 1800, 0.6, 0.02, 0.0008), 0, 0.25); return d; };
  G.hit_glass = () => { const d = buf(0.8), f = R(2000, 2500); ring(d, 0, [[f, 0.6, 0.2], [f * 1.51, 0.5, 0.15], [f * 2.3, 0.4, 0.1], [f * 3.4, 0.3, 0.06]], 0.4, 0.35); return d; };
  G.hit_bone = () => { const d = buf(0.35), f = R(280, 400); ring(d, 0, [[f, 0.6, 0.05], [f * 2.4, 0.5, 0.03], [f * 4.6, 0.3, 0.018]], 0.6, 0.8); add(d, burst(0.03, 'hp', 2000, 0.7, 0.005, 0.0002), 0, 0.4); return d; };
  G.break_metal = () => {
    const d = buf(1.6); add(d, thump(0.3, 140, 60, 0.07), 0, 0.7);
    for (let k = 0; k < 6; k++) { const f = R(300, 1300), t0 = k === 0 ? 0 : R(0.02, 0.5); ring(d, N(t0), [[f, 0.6, 0.2], [f * 2.32, 0.45, 0.12], [f * 4.25, 0.3, 0.07], [f * 6.6, 0.2, 0.04]], R(0.25, 0.55) * Math.exp(-t0 / 0.5), 0.3); }
    add(d, burst(0.5, 'bp', 3000, 0.7, 0.12, 0.005), 0, 0.3);
    return room(d, [[0.03, 0.2, 4000], [0.09, 0.12, 2500]], 0.5, 0.25, 2200, 0.03);
  };
  G.break_stone = () => {
    const d = buf(1.3); add(d, thump(0.4, 110, 42, 0.1), 0, 1.0); add(d, burst(0.15, 'bp', 700, 0.6, 0.03, 0.0008), 0, 0.7);
    add(d, burst(0.9, 'lp', (t) => lerp(2500, 500, t / 0.6), 0.7, 0.25, 0.01), 0, 0.5);
    poisson(55, 0.9, (t) => { const f = R(200, 1200); ring(d, N(0.02 + t), [[f, 0.5, 0.025], [f * 2.1, 0.3, 0.015]], R(0.1, 0.5) * Math.exp(-t / 0.4) * 0.5, 0.3); });
    return room(d, [[0.04, 0.2, 1800]], 0.35, 0.2, 900, 0.04);
  };
  G.break_glass = () => {
    const d = buf(1.8); add(d, burst(0.04, 'hp', 2200, 0.7, 0.005, 0.0002), 0, 1.0); add(d, thump(0.15, 260, 150, 0.025), 0, 0.5);
    poisson(110, 1.4, (t) => { const f = R(1800, 10000), a = R(0.15, 0.7) * Math.exp(-t / 0.5); ring(d, N(0.005 + t), [[f, 0.5, R(0.01, 0.08)], [f * 1.55, 0.25, R(0.01, 0.05)]], a * 0.5); });
    add(d, burst(0.3, 'hp', 3500, 0.7, 0.06, 0.003), 0, 0.3);
    return room(d, [[0.03, 0.2, 5000], [0.09, 0.12, 3500]], 0.4, 0.15, 3000, 0.04);
  };
  G.break_bone = () => {
    const d = buf(0.8); add(d, burst(0.03, 'hp', 1800, 0.7, 0.004, 0.0002), 0, 0.9);
    for (let k = 0; k < 7; k++) { const t0 = k === 0 ? 0 : R(0.01, 0.2), f = R(250, 520); ring(d, N(t0), [[f, 0.5, 0.04], [f * 2.5, 0.4, 0.02], [f * 4.7, 0.25, 0.012]], R(0.3, 0.7), 0.5); }
    add(d, burst(0.3, 'bp', 900, 1.5, 0.07, 0.004), N(0.02), 0.35);
    return room(d, [[0.03, 0.15, 2500]], 0.25, 0.12, 1200, 0.02);
  };
  G.crate_hit = () => { const d = buf(0.4), f = R(150, 200); ring(d, 0, [[f, 0.7, 0.06], [f * 2.1, 0.5, 0.045], [f * 4.3, 0.3, 0.025]], 0.6, 0.7); add(d, burst(0.06, 'bp', 1400, 0.7, 0.012, 0.0006), 0, 0.4); return d; };
  G.crate_break = () => {
    const d = buf(1.3); add(d, thump(0.3, 120, 50, 0.07), 0, 0.9);
    poisson(70, 0.8, (t) => { const f = R(900, 4500); click(d, N(0.005 + t), f, R(0.002, 0.007), R(0.15, 0.7) * Math.exp(-t / 0.35)); });
    for (let k = 0; k < 6; k++) { const t0 = R(0.05, 0.7), f = R(140, 400); ring(d, N(t0), [[f, 0.6, 0.05], [f * 2.2, 0.4, 0.03]], R(0.15, 0.4) * Math.exp(-t0 / 0.5), 0.3); }
    return room(d, [[0.04, 0.2, 2200]], 0.3, 0.18, 1100, 0.03);
  };

  // ================================================================ PASSI
  // Scarpa su pietra: il tacco batte (tonfo del peso + scatto del cuoio), poco dopo la suola si appoggia (schiaffo), granelli di polvere
  G.step_p_stone = () => {
    const d = buf(0.4), j = R(0.9, 1.12), dly = R(0.05, 0.075);
    add(d, thump(0.2, 118 * j, 62, 0.034), 0, 0.85);
    add(d, burst(0.03, 'bp', 2400 * j, 0.9, 0.0035, 0.0002), 0, 0.55);
    ring(d, 0, [[430 * j, 0.5, 0.045], [980 * j, 0.3, 0.03], [1750, 0.15, 0.02]], 0.22, 0.2);
    add(d, burst(0.1, 'lp', 1300 * j, 0.7, 0.022, 0.001), N(dly), 0.5); add(d, thump(0.12, 95, 60, 0.02), N(dly), 0.35);
    if (RND() < 0.6) add(d, burst(0.06, 'hp', 3500, 0.7, 0.012, 0.0003), N(R(0.01, 0.1)), R(0.06, 0.16));
    return room(d, [[0.02, 0.1, 2500], [0.05, 0.06, 1600]], 0.2, 0.1, 900, 0.015);
  };
  // Passo del demone: zampa enorme, artigli che grattano, carne e cuoio che cedono, il pavimento che risponde
  G.step_demon = () => {
    const d = buf(0.6), j = R(0.88, 1.12);
    add(d, thump(0.3, 82 * j, 42, 0.055), 0, 0.9);
    add(d, burst(0.25, 'lp', 700, 0.7, 0.06, 0.002), 0, 0.85);
    for (let k = 0; k < 3; k++) click(d, N(R(0.005, 0.06)), R(2500, 5000), R(0.0015, 0.004), R(0.2, 0.5));
    ring(d, 0, [[210 * j, 0.5, 0.08], [460 * j, 0.3, 0.05]], 0.25, 0.2);
    add(d, burst(0.15, 'bp', (t) => lerp(900, 300, t / 0.12), 1.2, 0.035, 0.004), N(0.012), 0.35);
    return room(d, [[0.03, 0.15, 1500], [0.08, 0.09, 900]], 0.3, 0.15, 700, 0.025);
  };

  // ================================================================ VOCI
  const formA = (t, k) => [lerp(380, 720, k), lerp(820, 1180, k), lerp(1900, 2250, k), 3100];
  // Demone, a riposo: respiro profondo e ruggito basso che vibra (vocal fry), con la gola che rimbomba
  G.demon_idle = () => {
    const sec = R(1.4, 1.9), mid = R(0.36, 0.5), k = RND(), f0b = R(50, 66);
    const x = voice(sec, {
      f0: (t) => f0b * (1 + 0.07 * Math.sin(TAU * 2.2 * t) + (t > mid ? 0.1 * Math.exp(-(t - mid) / 0.4) : 0)) * (1 - 0.12 * (t / sec)), fry: 0.65, jit: 0.1,
      form: (t) => { const m = clamp((t - mid) / 0.5, 0, 1) * (1 - clamp((t - mid - 0.7) / 0.5, 0, 1)); return formA(t, 0.25 + 0.55 * m * (0.6 + 0.4 * k)); },
      noise: (t) => 0.22 * Math.exp(-Math.abs(t - mid * 0.5) / 0.15) + 0.04, am: R(24, 34), amD: 0.5, drive: 3.2, bw: [80, 100, 150, 200],
      env: (t) => clamp(t / 0.12, 0, 1) * clamp((mid * 0.5 > t ? 0.35 : 1) , 0, 1) * Math.exp(-Math.max(0, t - mid - 0.45) / 0.45) * clamp((sec - t) / 0.12, 0, 1),
    });
    const inh = burst(0.55, 'bp', (t) => lerp(500, 1400, t / 0.5), 0.9, 0.2, 0.18); add(x, inh, 0, 0.16);   // inspirazione
    add(x, lp1(brown(x.length), 160), 0, 0.45 * 0);   // (rimbombo della gola gia incluso nelle formanti basse)
    return room(x, [[0.04, 0.2, 1400], [0.11, 0.12, 900]], 0.6, 0.3, 700, 0.05);
  };
  // Demone ferito: ruggito di dolore che sale e scende, scatto di saliva, bocca spalancata
  G.demon_hurt = () => {
    const sec = R(0.6, 0.8), peakT = R(0.12, 0.2), top = R(150, 200);
    const x = voice(sec, {
      f0: (t) => (t < peakT ? lerp(72, top, t / peakT) : lerp(top, 90, (t - peakT) / (sec - peakT))), fry: 0.3, jit: 0.07,
      form: (t) => formA(t, 0.9 - 0.4 * clamp((t - peakT) / (sec - peakT), 0, 1)), noise: (t) => 0.3 * Math.exp(-t / 0.05) + 0.1, am: R(55, 75), amD: 0.4, drive: 4.2,
      env: (t) => clamp(t / 0.015, 0, 1) * Math.exp(-Math.max(0, t - peakT - 0.1) / 0.28) * clamp((sec - t) / 0.08, 0, 1), bw: [100, 120, 170, 230],
    });
    add(x, burst(0.1, 'bp', 1500, 0.7, 0.025, 0.002), 0, 0.15);
    return room(x, [[0.035, 0.22, 1800], [0.09, 0.14, 1100]], 0.45, 0.22, 900, 0.05);
  };
  // Morte del demone: ruggito che precipita di tono, gorgoglio nel petto, ultimo respiro, corpo che crolla
  G.demon_death = () => {
    const sec = 2.4, x = voice(sec, {
      f0: (t) => lerp(105, 34, Math.pow(t / 1.7, 0.8)), fry: 0.5, jit: 0.1,
      form: (t) => formA(t, 0.85 - 0.75 * clamp(t / 1.7, 0, 1)), noise: (t) => 0.12 + 0.3 * clamp((t - 1.0) / 0.8, 0, 1), am: 30, amD: 0.5 + 0.2 * 0, drive: 3.6,
      env: (t) => clamp(t / 0.05, 0, 1) * Math.exp(-Math.max(0, t - 0.5) / 0.7) * clamp((sec - t) / 0.2, 0, 1), bw: [90, 110, 160, 220],
    });
    const gu = burst(1.2, 'bp', (t) => lerp(520, 260, t / 1.2), 3, 0.5, 0.2);   // gorgoglio: rumore stretto modulato a 12-18 Hz
    for (let i = 0; i < gu.length; i++) { const t = i / SR; gu[i] *= (0.5 + 0.5 * Math.sin(TAU * lerp(11, 19, t / 1.2) * t + 3 * Math.sin(TAU * 1.3 * t))) * (0.4 + 0.6 * clamp((t - 0.1) / 0.5, 0, 1)); }
    norm(gu, 0.6); add(x, gu, N(0.9), 0.5);
    add(x, burst(0.7, 'lp', (t) => lerp(1800, 220, t / 0.6), 0.7, 0.3, 0.15), N(1.55), 0.22);   // ultimo respiro
    add(x, thump(0.4, 74, 32, 0.1), N(0.62), 0.55); add(x, burst(0.2, 'lp', 400, 0.7, 0.05, 0.002), N(0.62), 0.35);   // il corpo cade
    return room(x, [[0.04, 0.2, 1400], [0.12, 0.13, 900]], 0.8, 0.35, 700, 0.05);
  };
  // Evocazione: coro cupo che sale, respiro invertito, colpo grave
  G.summon = () => {
    const sec = 2.0, d = voice(sec, { f0: (t) => lerp(60, 78, t / sec), fry: 0.4, jit: 0.06, form: (t) => formA(t, 0.1 + 0.8 * Math.sin(Math.PI * t / sec)), noise: () => 0.1, am: 6, amD: 0.3, drive: 2.4, env: (t) => Math.pow(clamp(t / 1.3, 0, 1), 1.5) * clamp((sec - t) / 0.4, 0, 1) });
    for (const [f, a] of [[120, 0.5], [180, 0.4], [240, 0.3], [300, 0.2]]) { let ph = RND() * TAU; for (let i = 0; i < d.length; i++) { const t = i / SR; ph += TAU * f * (1 + 0.006 * Math.sin(TAU * 4.5 * t)) / SR; d[i] += Math.sin(ph) * a * 0.12 * Math.pow(clamp(t / 1.2, 0, 1), 2) * clamp((sec - t) / 0.4, 0, 1); } }
    add(d, burst(1.8, 'bp', (t) => lerp(300, 2800, t / 1.4), 0.8, 0.5, 0.9), 0, 0.2);
    add(d, thump(0.7, 62, 28, 0.25), N(1.45), 0.6);
    return room(d, [[0.05, 0.2, 1600], [0.13, 0.14, 1000]], 0.8, 0.4, 900, 0.06);
  };
  // Il giocatore incassa un colpo: "uh!" con la voce di un uomo + il tonfo del colpo sul busto
  G.hurt_player = () => {
    const sec = R(0.26, 0.34), f0 = R(104, 130);
    const x = voice(sec, { f0: (t) => f0 * (1 - 0.22 * t / sec), jit: 0.025, form: (t) => [lerp(620, 520, t / sec), lerp(1100, 950, t / sec), 2500, 3500], noise: (t) => 0.4 * Math.exp(-t / 0.04) + 0.15, drive: 2, env: adsr(0.012, 0.06, 0.1), bw: [90, 110, 170, 230] });
    add(x, thump(0.2, 100, 60, 0.04), 0, 0.5); add(x, burst(0.08, 'bp', 700, 0.8, 0.02, 0.001), 0, 0.3);
    return room(x, [[0.02, 0.12, 2500]], 0.2, 0.1, 1200, 0.02);
  };

  // ================================================================ OGGETTI
  G.pickup_med = () => {   // medikit: stoffa/garza, fialetta di vetro che tintinna due volte
    const d = buf(1.1);
    add(d, burst(0.25, 'bp', 2400, 0.5, 0.07, 0.04), 0, 0.3); ring(d, N(0.02), [[900, 0.3, 0.02]], 0.3, 0.3);
    ring(d, N(0.19), [[2600, 0.5, 0.14], [3900, 0.3, 0.09], [5900, 0.15, 0.05]], 0.45, 0.2); ring(d, N(0.34), [[3500, 0.5, 0.2], [5300, 0.3, 0.1], [7600, 0.15, 0.06]], 0.5, 0.2);
    return room(d, [[0.03, 0.15, 4000]], 0.4, 0.2, 2500, 0.03);
  };
  G.pickup_ammo = () => {   // caricatore e proiettili d'ottone: scatto d'acciaio e tintinnio
    const d = buf(0.7);
    ring(d, 0, [[820, 0.5, 0.02], [1900, 0.4, 0.015], [3600, 0.25, 0.01]], 0.7, 0.5);
    for (let k = 0; k < 8; k++) ring(d, N(R(0.04, 0.3)), [[R(3000, 5200), 0.5, R(0.04, 0.09)], [R(6200, 8200), 0.2, 0.03]], R(0.08, 0.3), 0.1);
    return room(d, [[0.02, 0.15, 4000]], 0.3, 0.15, 2500, 0.02);
  };
  G.pickup_weapon = () => {   // arma raccolta: peso di metallo, cinghia, sicura che scatta
    const d = buf(0.9);
    add(d, thump(0.2, 130, 70, 0.04), 0, 0.5); ring(d, 0, [[230, 0.5, 0.12], [560, 0.5, 0.09], [1150, 0.35, 0.06], [2300, 0.2, 0.03]], 0.5, 0.5);
    add(d, burst(0.25, 'bp', 2000, 0.6, 0.06, 0.02), N(0.04), 0.22);
    ring(d, N(0.3), [[1500, 0.5, 0.012], [3300, 0.3, 0.008], [600, 0.3, 0.02]], 0.65, 0.4); ring(d, N(0.4), [[1800, 0.5, 0.012], [3700, 0.3, 0.008], [700, 0.3, 0.02]], 0.7, 0.45);
    return room(d, [[0.03, 0.15, 3000]], 0.4, 0.2, 1800, 0.03);
  };
  G.pickup_armor = () => {   // armatura: placche che sbattono, fibbie, cuoio
    const d = buf(1.0);
    ring(d, 0, [[320, 0.6, 0.2], [840, 0.5, 0.14], [1700, 0.4, 0.1], [3000, 0.25, 0.05]], 0.5, 0.5);
    add(d, burst(0.3, 'bp', 1400, 0.5, 0.1, 0.03), N(0.02), 0.3);
    for (let k = 0; k < 4; k++) ring(d, N(R(0.08, 0.38)), [[R(1800, 3200), 0.4, R(0.03, 0.07)], [R(4200, 6000), 0.2, 0.03]], R(0.1, 0.3), 0.1);
    return room(d, [[0.03, 0.18, 3000]], 0.4, 0.2, 1800, 0.03);
  };
  G.armor_break = () => {   // l'armatura cede: crepa del metallo, frammenti che schizzano e rimbalzano
    const d = buf(1.5);
    add(d, burst(0.05, 'hp', 1800, 0.7, 0.006, 0.0003), 0, 1.0); add(d, thump(0.3, 150, 60, 0.07), 0, 0.8);
    ring(d, 0, [[420, 0.6, 0.25], [1010, 0.5, 0.16], [1900, 0.4, 0.1], [3300, 0.25, 0.06]], 0.5, 0.4);
    poisson(40, 1.0, (t) => { const f = R(900, 4200); ring(d, N(0.05 + t), [[f, 0.5, R(0.03, 0.12)], [f * 2.4, 0.3, 0.05]], R(0.1, 0.5) * Math.exp(-t / 0.35) * 0.5, 0.2); });
    return room(d, [[0.03, 0.2, 3500], [0.09, 0.12, 2500]], 0.5, 0.25, 2000, 0.04);
  };
  G.chest_open = () => {   // forziere: scatto del chiavistello, cardini di legno che cigolano (rumore stretto che cambia nota), coperchio che batte
    const d = buf(1.3);
    ring(d, 0, [[1700, 0.5, 0.012], [3200, 0.3, 0.008], [700, 0.4, 0.02]], 0.35, 0.25);
    const cr = burst(0.8, 'bp', (t) => lerp(240, 520, Math.sin(Math.PI * t / 0.8)) * (1 + 0.04 * Math.sin(TAU * 7 * t)), 22, 0.5, 0.06);
    for (let i = 0; i < cr.length; i++) { const t = i / SR; cr[i] *= 0.6 + 0.4 * Math.sin(TAU * 31 * t + 4 * Math.sin(TAU * 3 * t)); } norm(cr, 0.55); add(d, cr, N(0.06), 1.0);
    add(d, burst(0.8, 'bp', 1200, 1.2, 0.3, 0.05), N(0.06), 0.1);
    add(d, thump(0.3, 95, 52, 0.06), N(0.88), 0.6); ring(d, N(0.88), [[170, 0.5, 0.06], [360, 0.3, 0.04]], 0.35, 0.5);
    return room(d, [[0.03, 0.15, 2500]], 0.3, 0.15, 1300, 0.025);
  };
  G.key = () => {   // mazzo di chiavi che tintinna
    const d = buf(0.9);
    for (let k = 0; k < 6; k++) ring(d, N(k === 0 ? 0 : R(0.02, 0.28)), [[R(2600, 3600), 0.5, R(0.08, 0.2)], [R(4800, 6200), 0.3, 0.06], [R(1400, 1900), 0.25, 0.1]], R(0.2, 0.5), 0.2);
    return room(d, [[0.03, 0.15, 4000]], 0.4, 0.2, 2500, 0.03);
  };
  G.key_whoosh = () => { const d = buf(0.5); add(d, burst(0.45, 'bp', (t) => (t < 0.15 ? lerp(500, 2200, t / 0.15) : lerp(2200, 900, (t - 0.15) / 0.3)), 0.8, 0.08, 0.1), 0, 0.7); ring(d, N(0.02), [[3400, 0.3, 0.05]], 0.15); return d; };
  G.key_insert = () => { const d = buf(0.3); add(d, burst(0.1, 'bp', 2500, 1.5, 0.035, 0.02), 0, 0.3); ring(d, N(0.09), [[2100, 0.5, 0.02], [4300, 0.3, 0.012], [900, 0.4, 0.03]], 0.7, 0.4); return room(d, [[0.02, 0.1, 3000]], 0.15, 0.08, 1800, 0.01); };
  G.key_turn = () => {   // chiave nella serratura: cricchetto a scatti e poi il chiavistello
    const d = buf(0.5);
    for (let k = 0; k < 4; k++) ring(d, N(0.05 * k), [[R(1400, 1900), 0.5, 0.008], [R(3000, 3800), 0.3, 0.006]], 0.55, 0.4);
    ring(d, N(0.24), [[310, 0.6, 0.06], [780, 0.4, 0.04], [1700, 0.3, 0.02]], 0.7, 0.5); add(d, thump(0.12, 200, 90, 0.03), N(0.24), 0.4);
    return room(d, [[0.02, 0.12, 2500]], 0.2, 0.1, 1500, 0.015);
  };
  G.lock_open = () => {   // serratura pesante che si sblocca: colpo sordo, risonanza del ferro, chiavistello che scorre
    const d = buf(1.0);
    add(d, thump(0.3, 150, 70, 0.06), 0, 0.9); ring(d, 0, [[210, 0.6, 0.14], [520, 0.5, 0.1], [1100, 0.4, 0.07], [2400, 0.2, 0.04]], 0.55, 0.5);
    add(d, burst(0.35, 'bp', (t) => lerp(700, 1800, t / 0.35), 2, 0.12, 0.02), N(0.07), 0.3);
    return room(d, [[0.03, 0.18, 2500], [0.08, 0.1, 1600]], 0.4, 0.2, 1200, 0.03);
  };
  G.lock_fall = () => {   // il lucchetto cade: rimbalza sulla pietra tre volte, sempre piu vicino
    const d = buf(1.0); let t0 = 0, g = 0.9, dt = 0.22;
    for (let k = 0; k < 5; k++) { ring(d, N(t0), [[R(900, 1100), 0.5, 0.05], [R(2100, 2600), 0.4, 0.04], [R(3600, 4300), 0.25, 0.02]], g * 0.6, 0.4); add(d, thump(0.08, 160, 80, 0.015), N(t0), g * 0.3); t0 += dt; dt *= 0.62; g *= 0.55; }
    return room(d, [[0.02, 0.14, 3000]], 0.3, 0.14, 1500, 0.02);
  };
  G.door_rumble = () => {   // porta di pietra che scorre sul pavimento: rimbombo profondo e sfregamento a scatti, sassolini che cadono
    const sec = 3.2, d = buf(sec), n = d.length;
    const rm = lp1(brown(n), 130), gr = filt(pink(n), 'bp', (t) => lerp(220, 480, t / sec) * (1 + 0.1 * Math.sin(TAU * 2 * t)), 1.1), mod = wander(n, 3.2, 0.25, 1), mod2 = wander(n, 9, 0.5, 1);
    for (let i = 0; i < n; i++) { const t = i / SR, e = clamp(t / 0.35, 0, 1) * clamp((sec - t) / 0.7, 0, 1); d[i] = (rm[i] * 5.5 + gr[i] * 2.2 * mod[i] * mod2[i]) * e; }
    add(d, filt(white(n), 'hp', 2500, 0.7).map((v, i) => v * 0.05 * mod[i] * clamp(i / SR / 0.4, 0, 1) * clamp((sec - i / SR) / 0.7, 0, 1)), 0, 1);
    poisson(5, sec - 0.5, (t) => { const f = R(180, 700); ring(d, N(t), [[f, 0.5, 0.04], [f * 2.3, 0.3, 0.02]], R(0.1, 0.4), 0.2); });
    return room(d, [[0.06, 0.1, 900]], 0.3, 0.2, 500, 0.02);
  };

  // ================================================================ FUOCO (loop senza stacchi)
  function flame(sec, o) {
    const L = N(sec), n = L + N(0.5), x = new Float32Array(n);
    const rz = lp1(pink(n), o.roar), slow = wander(n, o.slowHz, o.slowLo, 1), fast = wander(n, o.fastHz, 0.8, 1.15);
    for (let i = 0; i < n; i++) x[i] = rz[i] * 5 * o.roarA * slow[i] * fast[i];
    if (o.hiss) { const h = filt(white(n), 'hp', 3200, 0.7); for (let i = 0; i < n; i++) x[i] += h[i] * o.hiss * slow[i]; }
    if (o.mid) { const m = filt(pink(n), 'bp', o.midF, 0.6); for (let i = 0; i < n; i++) x[i] += m[i] * 4 * o.mid * slow[i] * fast[i]; }
    if (o.rumble) { const b = lp1(brown(n), 140); for (let i = 0; i < n; i++) x[i] += b[i] * o.rumble * 5; }
    poisson(o.crackle, sec + 0.5, (t) => {   // schiocchi: legno che si spacca, resina che scoppia (molti piccoli, pochi grandi)
      const big = RND() < o.bigP, a = Math.pow(RND(), 2.2) * (big ? 1 : 0.45) * o.crackA + 0.02;
      if (big) { const f = R(160, 420); ring(x, N(t), [[f, 0.6, 0.012], [f * 2.4, 0.3, 0.006]], a * 0.8, 0.2); click(x, N(t), R(900, 2500), R(0.002, 0.006), a * 0.8); } else click(x, N(t), R(1800, 6500), R(0.0006, 0.002), a);
    });
    return loopify(x, L);
  }
  G.loop_torch = () => flame(4.0, { roar: 650, roarA: 0.5, slowHz: 1.8, slowLo: 0.45, fastHz: 11, hiss: 0.015, mid: 0.1, midF: 1100, rumble: 0.04, crackle: 11, bigP: 0.12, crackA: 0.55 });
  G.loop_brazier = () => flame(4.0, { roar: 420, roarA: 0.62, slowHz: 1.3, slowLo: 0.55, fastHz: 7, hiss: 0.01, mid: 0.07, midF: 700, rumble: 0.1, crackle: 15, bigP: 0.2, crackA: 0.7 });
  G.loop_candle = () => flame(4.0, { roar: 1800, roarA: 0.1, slowHz: 0.9, slowLo: 0.2, fastHz: 6, hiss: 0.05, mid: 0.0, midF: 1500, rumble: 0, crackle: 1.6, bigP: 0.05, crackA: 0.25 });
  G.loop_fire = () => flame(3.6, { roar: 1000, roarA: 0.6, slowHz: 3.5, slowLo: 0.5, fastHz: 14, hiss: 0.06, mid: 0.2, midF: 1700, rumble: 0.08, crackle: 28, bigP: 0.18, crackA: 0.65 });

  return {
    G,
    render(name) {
      const g = G[name]; if (!g) return new Float32Array(1);
      let x = g();
      if (name.indexOf('loop_') === 0) return norm(x, 0.8);
      FADE(x, 18);
      return norm(x, name === 'door_rumble' ? 0.8 : 0.85);
    },
  };
}
