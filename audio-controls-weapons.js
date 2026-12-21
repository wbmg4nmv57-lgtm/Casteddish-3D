/* ######################################################################
   CASTEDDISH - Audio, comandi e armi
   Sintesi audio, motore audio, comandi touch/tastiera, armi e magia, versi e passi.
   Sezioni, in ordine: dsp-library.js, audio-engine.js, controls.js, weapons.js, voices-steps.js
   ###################################################################### */

/* ======================================================================
   CASTEDDISH - Libreria di sintesi audio
   ATTENZIONE: dspLib viene copiata in un Worker, quindi deve restare
   autonoma (non usare variabili di altri file).
   ====================================================================== */

/* ---------- Audio ---------- */
// All sounds are synthesized sample by sample in 32-bit float (in a worker thread when the browser allows it),
// then played through a mixer with a compressor and a convolution reverb.
function dspLib(SR) {
  const RND = Math.random, TAU = 6.2832, N = (s) => Math.floor(s * SR);
  const buf = (s) => new Float32Array(N(s));
  const lerp = (a, b, u) => a + (b - a) * (u < 0 ? 0 : u > 1 ? 1 : u);
  const adsr = (att, hold, rel) => (t) => t < att ? t / att : t < att + hold ? 1 : Math.exp(-(t - att - hold) / rel);
  const noise = (s) => { const x = buf(s); for (let i = 0; i < x.length; i++) x[i] = RND() * 2 - 1; return x; };
  function mix(d, s2, off, g) { for (let i = 0; i < s2.length; i++) { const j = off + i; if (j >= d.length) break; if (j >= 0) d[j] += s2[i] * g; } }
  function norm(x) {
    let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; }
    const k = 0.85 / (m || 1); for (let i = 0; i < x.length; i++) x[i] *= k;
    return x;
  }
  // State-variable filter, cutoff may move over time (fc number or function of seconds). q is the damping.
  function filt(x, type, fc, q) {
    const y = new Float32Array(x.length), qq = q || 0.7, cap = SR / 6;
    let low = 0, band = 0;
    for (let i = 0; i < x.length; i++) {
      const c = typeof fc === 'function' ? fc(i / SR) : fc, f = 2 * Math.sin(Math.PI * (c > cap ? cap : c) / SR);
      low += f * band; const high = x[i] - low - qq * band; band += f * high;
      y[i] = type === 'lp' ? low : type === 'hp' ? high : band * qq;
    }
    return y;
  }
  function burst(sec, type, fc, q, dec, att) {
    const y = filt(noise(sec), type, fc, q);
    for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] *= Math.min(1, t / (att || 0.001)) * Math.exp(-t / dec); }
    return y;
  }
  function thump(sec, f0, f1, dec) {
    const x = buf(sec); let ph = 0;
    for (let i = 0; i < x.length; i++) { const t = i / SR; ph += TAU * lerp(f0, f1, t / (sec * 0.7)) / SR; x[i] = Math.sin(ph) * Math.exp(-t / dec); }
    return x;
  }
  function click(d, i0, f, dec, amp) {
    const L = Math.floor(dec * 6 * SR), ph = RND() * 6.28;
    for (let k = 0; k < L && i0 + k < d.length; k++) d[i0 + k] += amp * Math.exp(-k / (dec * SR)) * (Math.sin(ph + TAU * f * k / SR) * 0.8 + (RND() * 2 - 1) * 0.4);
  }
  function reverb(x, wet, fb, tail) {
    const n = x.length + Math.floor(tail * SR), y = new Float32Array(n);
    const dl = [1116, 1188, 1277, 1356, 1422].map(v => Math.floor(v * SR / 44100)), bufs = dl.map(m => new Float32Array(m)), idx = dl.map(() => 0), dmp = dl.map(() => 0);
    for (let i = 0; i < n; i++) {
      const inp = i < x.length ? x[i] : 0; let acc = 0;
      for (let k = 0; k < 5; k++) {
        const bk = bufs[k], j = idx[k], v = bk[j];
        dmp[k] += (v - dmp[k]) * 0.4; bk[j] = inp * 0.3 + dmp[k] * fb; acc += v; idx[k] = (j + 1) % bk.length;
      }
      y[i] = inp + wet * acc * 0.4;
    }
    return y;
  }
  const rv = (x, wet, fb, tail) => norm(reverb(x, wet, fb, tail));
  function loopify(x, L) { const F = x.length - L, y = x.slice(0, L); for (let i = 0; i < F; i++) { const u = i / F; y[i] = x[i] * u + x[L + i] * (1 - u); } return y; }

  // Glottal-style source (jitter, vibrato, sub-octave) -> three moving formant filters -> saturation
  function voiceCore(sec, o) {
    const n = N(sec), out = new Float32Array(n);
    let ph = 0, ph2 = 0, jit = 0, l1 = 0, b1 = 0, l2 = 0, b2 = 0, l3 = 0, b3 = 0;
    const q = o.fq || 0.12, g = o.fg || [1, 0.7, 0.4], fadeN = N(0.05), cap = SR / 7;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      jit += ((RND() * 2 - 1) - jit) * 0.02;
      const f = o.f0(t) * (1 + (o.jit || 0) * jit + (o.vib ? o.vibD * Math.sin(TAU * o.vib * t) : 0));
      ph += f / SR; ph -= Math.floor(ph); ph2 += f * 0.5 / SR; ph2 -= Math.floor(ph2);
      let x = (2 * ph - 1) * 0.7 + (o.sub || 0) * (2 * ph2 - 1) + (RND() * 2 - 1) * (o.noise || 0);
      if (o.am) x *= 1 - o.amD * (0.5 + 0.5 * Math.sin(TAU * o.am * t));
      const F = o.form(t);
      const c1 = 2 * Math.sin(Math.PI * Math.min(F[0], cap) / SR), c2 = 2 * Math.sin(Math.PI * Math.min(F[1], cap) / SR), c3 = 2 * Math.sin(Math.PI * Math.min(F[2], cap) / SR);
      l1 += c1 * b1; b1 += c1 * (x - l1 - q * b1);
      l2 += c2 * b2; b2 += c2 * (x - l2 - q * b2);
      l3 += c3 * b3; b3 += c3 * (x - l3 - q * b3);
      let y = (b1 * g[0] + b2 * g[1] + b3 * g[2]) * q + (o.low || 0) * Math.sin(TAU * ph);
      y = Math.tanh(y * (o.drive || 1) * 3) * o.env(t);
      if (i > n - fadeN) y *= (n - i) / fadeN;
      out[i] = y;
    }
    return out;
  }
  function cackle(sec, n, f0, dur) {
    const d = buf(sec);
    for (let k = 0; k < n; k++) {
      const b = voiceCore(dur, { f0: t => lerp(f0 + k * 22, f0 * 0.78, t / dur), jit: 0.15, noise: 0.3, form: t => [850, 1700, 2700], fq: 0.1, drive: 2.5, env: adsr(0.01, dur * 0.3, dur * 0.35) });
      mix(d, b, N(k * (dur + 0.025) + RND() * 0.02), 0.9 - k * 0.04);
    }
    return d;
  }
  function choir(sec, notes) {
    const n = N(sec), d = new Float32Array(n);
    for (const f of notes) {
      const vf = 4 + RND() * 2.5, det = (RND() - 0.5) * 5; let ph = RND() * 6.28;
      for (let i = 0; i < n; i++) {
        const t = i / SR; ph += TAU * (f + det) * (1 + 0.007 * Math.sin(TAU * vf * t)) / SR;
        const e = Math.min(1, t / 0.35) * Math.exp(-Math.max(0, t - 0.5) / 0.9) * Math.min(1, (sec - t) / 0.05);
        d[i] += (Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.15 * Math.sin(3 * ph)) * e * 0.25;
      }
    }
    return d;
  }
  function rattle(sec, times, f0, f1, amp) {
    const d = buf(sec);
    times.forEach((t, k) => click(d, N(t), lerp(f0, f1, k / Math.max(1, times.length - 1)) * (0.9 + RND() * 0.2), 0.006 + RND() * 0.006, amp * (0.6 + RND() * 0.4)));
    for (let i = 0; i < d.length; i++) d[i] += (RND() * 2 - 1) * 0.015 * Math.exp(-i / (0.25 * SR));
    return d;
  }

  const G = {};
  // ---- Weapons and impacts
  G.shot_pistol = () => { const d = buf(0.35); mix(d, burst(0.3, 'hp', 1800, 0.8, 0.012, 0.0005), 0, 1); mix(d, burst(0.3, 'lp', 1400, 0.9, 0.05, 0.001), 0, 0.8); mix(d, thump(0.3, 160, 55, 0.07), 0, 0.9); return rv(d, 0.28, 0.8, 0.5); };
  G.shot_shotgun = () => { const d = buf(0.7); mix(d, burst(0.6, 'hp', 900, 0.8, 0.04, 0.0005), 0, 1); mix(d, burst(0.6, 'lp', 900, 0.9, 0.12, 0.001), 0, 0.9); mix(d, thump(0.6, 110, 38, 0.16), 0, 1); mix(d, burst(0.5, 'bp', 2500, 0.4, 0.02, 0.0005), 0, 0.5); return rv(d, 0.35, 0.82, 0.8); };
  G.shot_rifle = () => { const d = buf(0.2); mix(d, burst(0.2, 'hp', 2500, 0.8, 0.008, 0.0004), 0, 1); mix(d, burst(0.2, 'lp', 2000, 0.9, 0.03, 0.0005), 0, 0.8); mix(d, thump(0.15, 180, 70, 0.04), 0, 0.8); return rv(d, 0.2, 0.75, 0.4); };
  G.rocket = () => { const d = buf(1.1); mix(d, burst(1, 'bp', t => lerp(400, 2600, t / 0.8), 0.5, 0.45, 0.08), 0, 0.9); mix(d, thump(0.7, 90, 40, 0.25), 0, 1); mix(d, burst(0.6, 'hp', 1500, 0.8, 0.08, 0.001), 0, 0.4); return rv(d, 0.3, 0.85, 0.8); };
  G.explosion = () => { const d = buf(2.6); mix(d, thump(1.8, 75, 28, 0.6), 0, 1.1); mix(d, burst(2.2, 'lp', t => lerp(3500, 180, t / 1.6), 0.8, 0.55, 0.002), 0, 0.9); mix(d, burst(1.2, 'bp', 600, 0.5, 0.3, 0.01), 0, 0.5); for (let k = 0; k < 14; k++) click(d, N(0.1 + RND() * 1.2), 600 + RND() * 2400, 0.01, 0.25); return rv(d, 0.5, 0.88, 1.6); };
  G.throw = () => { const d = buf(0.45); mix(d, burst(0.4, 'bp', t => lerp(500, 1400, t / 0.3), 0.6, 0.12, 0.05), 0, 0.7); return rv(d, 0.15, 0.7, 0.3); };
  G.glass = () => { const d = buf(1.4); mix(d, burst(0.5, 'hp', 3500, 0.8, 0.07, 0.0005), 0, 0.8); for (let k = 0; k < 14; k++) click(d, N(RND() * 0.45), 3000 + RND() * 6000, 0.004, 0.35); mix(d, thump(0.2, 220, 120, 0.04), 0, 0.5); mix(d, burst(1.2, 'lp', 700, 1, 0.35, 0.12), N(0.05), 0.6); return rv(d, 0.3, 0.7, 0.6); };
  G.plasma = () => {
    const n = N(0.9), d = new Float32Array(n); let p1 = 0, p2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR, f = lerp(2200, 380, t / 0.35) * (1 + 0.02 * Math.sin(TAU * 38 * t)); p1 += TAU * f / SR; p2 += TAU * f * 1.012 / SR;
      d[i] = Math.tanh((Math.sin(p1) + 0.4 * Math.sin(2 * p1) + 0.6 * Math.sin(p2)) * 1.4) * Math.exp(-t / 0.18) * Math.min(1, t / 0.002);
    }
    mix(d, burst(0.5, 'hp', 5000, 0.8, 0.15, 0.001), 0, 0.25); mix(d, thump(0.2, 90, 50, 0.1), 0, 0.5);
    return rv(d, 0.45, 0.85, 0.7);
  };
  G.sizzle = () => { const d = buf(0.7); mix(d, burst(0.6, 'bp', 4200, 0.4, 0.22, 0.002), 0, 0.7); for (let k = 0; k < 12; k++) click(d, N(RND() * 0.4), 3000 + RND() * 4000, 0.004, 0.3); mix(d, thump(0.2, 300, 120, 0.05), 0, 0.4); return rv(d, 0.2, 0.7, 0.3); };
  G.impact = () => {
    const d = buf(0.3); mix(d, burst(0.25, 'bp', 3200, 0.35, 0.025, 0.0005), 0, 0.9); mix(d, burst(0.2, 'lp', 700, 0.8, 0.04, 0.001), 0, 0.7); mix(d, thump(0.12, 200, 90, 0.03), 0, 0.4);
    if (RND() < 0.5) { const n = N(0.14); for (let i = 0; i < n && i < d.length; i++) { const t = i / SR; d[i] += 0.12 * Math.sin(TAU * lerp(3200, 1500, t / 0.14) * t) * Math.exp(-t / 0.05); } }
    return rv(d, 0.15, 0.6, 0.3);
  };
  G.hit_flesh = () => { const d = buf(0.3); mix(d, burst(0.25, 'lp', 900, 0.8, 0.07, 0.002), 0, 0.9); mix(d, thump(0.2, 150, 60, 0.06), 0, 0.8); mix(d, burst(0.15, 'bp', 350, 0.3, 0.05, 0.005), 0, 0.5); return rv(d, 0.15, 0.6, 0.3); };
  G.hurt_player = () => { const d = voiceCore(0.3, { f0: t => lerp(180, 110, t / 0.3), jit: 0.1, noise: 0.4, form: t => [600, 1000, 2400], drive: 2, env: adsr(0.01, 0.05, 0.12) }); mix(d, thump(0.25, 120, 50, 0.08), 0, 0.7); mix(d, burst(0.1, 'lp', 900, 0.8, 0.03, 0.001), 0, 0.6); return rv(d, 0.15, 0.7, 0.3); };
  G.switch = () => { const d = buf(0.2); click(d, 0, 2200, 0.004, 0.6); mix(d, thump(0.08, 200, 120, 0.02), 0, 0.5); click(d, N(0.06), 1400, 0.006, 0.5); return rv(d, 0.1, 0.6, 0.2); };
  G.wraith_charge = () => { const n = N(1.1), d = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR, k = t / 1.1; d[i] = (Math.sin(TAU * (50 + 90 * k * k) * t) * 0.45 + Math.sin(TAU * (101 + 140 * k * k) * t + 2 * Math.sin(TAU * 3 * t)) * 0.25) * Math.min(1, t / 0.2) * (0.4 + 0.6 * k); } mix(d, burst(1.0, 'bp', 1800, 2.5, 0.5, 0.5), 0, 0.35); return rv(d, 0.35, 0.8, 0.6); };   // risucchio che sale: il braccio si alza
  G.wraith_beam = () => { const n = N(1.5), d = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; d[i] = (Math.sin(TAU * 43 * t) * 0.5 + Math.sin(TAU * 86 * t + Math.sin(TAU * 7 * t)) * 0.3) * Math.min(1, t / 0.05) * Math.exp(-Math.max(0, t - 1.0) / 0.15); } mix(d, burst(1.4, 'hp', 3200, 0.7, 0.9, 0.02), 0, 0.3); mix(d, thump(0.3, 220, 60, 0.08), 0, 0.6); return rv(d, 0.3, 0.8, 0.5); };   // ronzio basso e sibilo del raggio nero
  G.witch_cast = () => { const n = N(0.9), d = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; d[i] = Math.sin(TAU * lerp(400, 1400, t / 0.7) * t + 3 * Math.sin(TAU * 6 * t)) * Math.min(1, t / 0.1) * Math.exp(-t / 0.4) * 0.5; } mix(d, burst(0.7, 'hp', 3000, 0.6, 0.25, 0.05), 0, 0.3); return rv(d, 0.4, 0.85, 0.7); };
  G.witch_zap = () => { const d = buf(0.4); mix(d, burst(0.3, 'bp', 3000, 0.4, 0.08, 0.001), 0, 0.8); for (let i = 0; i < d.length; i++) { const t = i / SR; d[i] += 0.5 * Math.sin(TAU * lerp(900, 200, t / 0.25) * t) * Math.exp(-t / 0.1); } return rv(d, 0.2, 0.7, 0.4); };
  G.summon = () => { const d = buf(2.4); mix(d, thump(2.2, 48, 30, 1.2), 0, 1); const w = burst(2.2, 'bp', t => lerp(1800, 2600, t / 2.2), 0.2, 1.2, 0.8); for (let i = 0; i < w.length; i++) w[i] *= 0.6 + 0.4 * Math.sin(TAU * 5 * i / SR); mix(d, w, 0, 0.7); return rv(d, 0.6, 0.9, 1.2); };

  // ---- Scenery and pickups
  G.crate_hit = () => { const d = buf(0.3); mix(d, thump(0.2, 260, 170, 0.05), 0, 0.7); mix(d, burst(0.15, 'bp', 900, 0.4, 0.03, 0.0005), 0, 0.7); return rv(d, 0.15, 0.6, 0.25); };
  G.crate_break = () => { const d = buf(0.9); for (let k = 0; k < 6; k++) { const t = N(RND() * 0.35); mix(d, thump(0.15, 200 + RND() * 120, 120, 0.04), t, 0.5); mix(d, burst(0.12, 'bp', 700 + RND() * 600, 0.4, 0.03, 0.0005), t, 0.5); } for (let k = 0; k < 5; k++) mix(d, burst(0.2, 'hp', 2500, 0.6, 0.05, 0.001), N(RND() * 0.3), 0.3); mix(d, thump(0.4, 90, 45, 0.12), 0, 0.7); return rv(d, 0.25, 0.75, 0.5); };
  G.chest_open = () => {
    const n = N(1.0), d = new Float32Array(n), c = filt(noise(1.0), 'bp', t => lerp(260, 640, t / 0.8), 0.12);
    for (let i = 0; i < n; i++) { const t = i / SR; d[i] = c[i] * (0.55 + 0.45 * Math.sin(TAU * 14 * t)) * Math.min(1, t / 0.05) * Math.max(0, Math.min(1, (0.78 - t) / 0.03)) * 0.9; }
    mix(d, thump(0.25, 120, 60, 0.1), N(0.75), 0.9); click(d, N(0.78), 1400, 0.02, 0.4); click(d, N(0.3), 2200, 0.003, 0.3);
    return rv(d, 0.2, 0.75, 0.5);
  };
  G.key = () => {
    const n = N(1.6), d = new Float32Array(n);
    for (const [f, a, dec] of [[1318.5, 0.5, 0.5], [1760, 0.4, 0.4], [2637, 0.3, 0.3], [3520, 0.15, 0.2]])
      for (let i = 0; i < n; i++) { const t = i / SR; d[i] += a * Math.sin(TAU * f * t + 1.2 * Math.sin(TAU * f * 1.41 * t) * Math.exp(-t / 0.2)) * Math.exp(-t / dec) * Math.min(1, t / 0.002); }
    return rv(d, 0.5, 0.86, 1.2);
  };
  G.pickup_med = () => { const n = N(1.4), d = new Float32Array(n); for (const f of [523.25, 659.25, 783.99, 1046.5]) for (let i = 0; i < n; i++) { const t = i / SR; d[i] += 0.3 * Math.sin(TAU * f * t) * Math.min(1, t / 0.1) * Math.exp(-t / 0.5); } return rv(d, 0.5, 0.85, 1.0); };
  G.pickup_ammo = () => { const d = buf(0.4); click(d, 0, 2400, 0.005, 0.8); click(d, N(0.06), 1800, 0.008, 0.7); mix(d, burst(0.15, 'bp', 3500, 0.3, 0.03, 0.001), N(0.02), 0.3); mix(d, thump(0.12, 200, 120, 0.03), 0, 0.3); return rv(d, 0.15, 0.7, 0.3); };
  G.pickup_weapon = () => { const d = buf(0.6); click(d, 0, 1800, 0.06, 0.6); click(d, N(0.09), 2600, 0.012, 0.6); click(d, N(0.16), 1500, 0.015, 0.5); mix(d, burst(0.2, 'bp', 2500, 0.4, 0.05, 0.001), 0, 0.3); mix(d, thump(0.2, 140, 70, 0.06), 0, 0.5); return rv(d, 0.25, 0.75, 0.5); };
  G.bomb_tick = () => { const d = buf(0.12); click(d, 0, 1500, 0.006, 0.9); click(d, N(0.02), 900, 0.01, 0.5); mix(d, thump(0.05, 220, 140, 0.02), 0, 0.3); return d; };
  G.bomb_tick2 = () => { const d = buf(0.1); click(d, 0, 3400, 0.004, 1); click(d, N(0.015), 2200, 0.006, 0.6); return d; };
  G.pickup_armor = () => { const d = buf(0.6); mix(d, burst(0.4, 'bp', 1800, 0.5, 0.12, 0.03), 0, 0.5); click(d, N(0.12), 2800, 0.03, 0.5); click(d, N(0.2), 3600, 0.02, 0.3); mix(d, thump(0.2, 130, 70, 0.08), 0, 0.4); return rv(d, 0.2, 0.75, 0.4); };
  G.armor_break = () => { const d = buf(0.9); mix(d, burst(0.5, 'hp', 2000, 0.7, 0.1, 0.001), 0, 0.7); for (let k = 0; k < 7; k++) click(d, N(RND() * 0.4), 1500 + RND() * 2500, 0.03, 0.4); mix(d, thump(0.3, 150, 60, 0.1), 0, 0.7); return rv(d, 0.3, 0.8, 0.6); };

  // ---- Scenery materials
  G.hit_metal = () => { const d = buf(0.5); click(d, 0, 1700 + RND() * 500, 0.05, 0.7); click(d, 0, 3400, 0.03, 0.4); mix(d, thump(0.1, 200, 120, 0.03), 0, 0.4); return rv(d, 0.2, 0.75, 0.4); };
  G.hit_stone = () => { const d = buf(0.3); mix(d, burst(0.2, 'bp', 1800, 0.35, 0.03, 0.0005), 0, 0.8); mix(d, thump(0.15, 160, 90, 0.04), 0, 0.6); return rv(d, 0.2, 0.7, 0.3); };
  G.hit_glass = () => { const d = buf(0.5); click(d, 0, 4200 + RND() * 800, 0.03, 0.5); click(d, N(0.01), 6200, 0.02, 0.3); mix(d, burst(0.2, 'hp', 4000, 0.6, 0.04, 0.0005), 0, 0.4); return rv(d, 0.25, 0.8, 0.5); };
  G.hit_bone = () => { const d = buf(0.3); for (let k = 0; k < 3; k++) click(d, N(k * 0.03), 2200 + RND() * 1500, 0.006, 0.5); mix(d, thump(0.1, 220, 150, 0.03), 0, 0.3); return rv(d, 0.15, 0.7, 0.25); };
  G.break_metal = () => { const d = buf(1.2); mix(d, thump(0.4, 120, 50, 0.1), 0, 0.8); mix(d, burst(0.6, 'hp', 1800, 0.7, 0.12, 0.001), 0, 0.6); for (let k = 0; k < 9; k++) click(d, N(RND() * 0.6), 1200 + RND() * 2600, 0.04, 0.35); return rv(d, 0.3, 0.8, 0.6); };
  G.break_stone = () => { const d = buf(1.0); mix(d, thump(0.5, 100, 40, 0.15), 0, 0.9); mix(d, burst(0.7, 'lp', t => lerp(2500, 400, t / 0.6), 0.7, 0.2, 0.002), 0, 0.8); for (let k = 0; k < 10; k++) click(d, N(0.05 + RND() * 0.6), 500 + RND() * 1500, 0.01, 0.3); return rv(d, 0.3, 0.8, 0.7); };
  G.break_glass = () => { const d = buf(1.2); mix(d, burst(0.5, 'hp', 3500, 0.7, 0.1, 0.0005), 0, 0.8); for (let k = 0; k < 24; k++) click(d, N(RND() * 0.8), 3000 + RND() * 6500, 0.005, 0.3); return rv(d, 0.35, 0.8, 0.8); };
  G.break_bone = () => { const d = buf(1.0); for (let k = 0; k < 14; k++) click(d, N(RND() * 0.7), 1800 + RND() * 2400, 0.007, 0.5); mix(d, thump(0.2, 200, 100, 0.06), 0, 0.4); return rv(d, 0.25, 0.75, 0.5); };

  // ---- Door
  G.key_whoosh = () => rv(burst(0.45, 'bp', t => lerp(500, 1800, t / 0.35), 0.5, 0.14, 0.06), 0.2, 0.7, 0.3);
  G.key_insert = () => { const d = buf(0.25); click(d, 0, 2800, 0.004, 0.8); click(d, N(0.02), 1500, 0.01, 0.5); mix(d, thump(0.1, 220, 120, 0.03), 0, 0.4); return rv(d, 0.15, 0.7, 0.3); };
  G.key_turn = () => { const d = buf(0.4); mix(d, thump(0.15, 180, 90, 0.04), 0, 0.6); click(d, N(0.08), 1200, 0.015, 0.7); click(d, N(0.12), 2600, 0.006, 0.4); const n = N(0.15), o = N(0.1); for (let i = 0; i < n; i++) { const t = i / SR; d[o + i] += 0.2 * Math.sin(TAU * lerp(1800, 900, t / 0.15) * t) * Math.exp(-t / 0.05); } return rv(d, 0.15, 0.7, 0.3); };
  G.lock_open = () => { const d = buf(0.9); click(d, 0, 1500, 0.02, 0.8); click(d, N(0.03), 2200, 0.015, 0.6); const o = N(0.02); for (const [f, a] of [[2400, 0.4], [3300, 0.25], [4700, 0.12]]) for (let i = 0; i < N(0.6); i++) { const t = i / SR; d[o + i] += a * Math.sin(TAU * f * t) * Math.exp(-t / 0.2); } return rv(d, 0.25, 0.8, 0.6); };
  G.lock_fall = () => { const d = buf(1.0); [[0, 0.7], [0.18, 0.5], [0.3, 0.35], [0.38, 0.2]].forEach(([t, a], k) => { click(d, N(t), 1800 + k * 300, 0.03, a); mix(d, thump(0.1, 200, 100, 0.03), N(t), a * 0.4); }); return rv(d, 0.25, 0.8, 0.5); };
  G.door_rumble = () => { const d = buf(2.2); mix(d, burst(2, 'lp', t => lerp(220, 90, t / 2), 0.9, 1.2, 0.3), 0, 1); mix(d, thump(1.8, 55, 30, 0.9), 0, 0.8); const sc = burst(1.6, 'bp', t => lerp(700, 350, t / 1.6), 0.4, 0.8, 0.2); for (let i = 0; i < sc.length; i++) sc[i] *= 0.6 + 0.4 * Math.sin(TAU * 9 * i / SR); mix(d, sc, 0, 0.5); return rv(d, 0.4, 0.88, 1.0); };

  // ---- Liquids
  G.splash = () => { const d = buf(0.7); mix(d, burst(0.5, 'bp', t => lerp(900, 400, t / 0.4), 0.3, 0.14, 0.01), 0, 0.9); for (let k = 0; k < 6; k++) click(d, N(0.05 + RND() * 0.3), 2000 + RND() * 2000, 0.01, 0.2); return rv(d, 0.2, 0.7, 0.4); };
  G.sludge = () => { const d = buf(0.6); mix(d, burst(0.4, 'lp', 500, 0.5, 0.12, 0.01), 0, 0.9); for (let k = 0; k < 3; k++) { const n = N(0.06), o = N(0.04 + k * 0.1); for (let i = 0; i < n; i++) { const t = i / SR; d[o + i] += 0.3 * Math.sin(TAU * lerp(200, 600, t / 0.06) * t) * Math.exp(-t / 0.03); } } return rv(d, 0.2, 0.75, 0.4); };

  // ---- Player footsteps by surface
  G.step_p_stone = () => { const d = buf(0.3); mix(d, thump(0.18, 120, 70, 0.04), 0, 0.5); mix(d, burst(0.2, 'bp', 1600 + RND() * 400, 0.4, 0.025, 0.001), 0, 0.6); mix(d, burst(0.15, 'lp', 500, 0.8, 0.05, 0.001), 0, 0.4); return rv(d, 0.25, 0.8, 0.35); };
  G.step_p_concrete = () => { const d = buf(0.25); mix(d, thump(0.15, 110, 65, 0.035), 0, 0.5); mix(d, burst(0.15, 'hp', 3000, 0.7, 0.02, 0.001), 0, 0.3); mix(d, burst(0.18, 'bp', 1200, 0.4, 0.03, 0.001), 0, 0.5); for (let k = 0; k < 4; k++) click(d, N(RND() * 0.1), 2500 + RND() * 3000, 0.004, 0.15); return rv(d, 0.12, 0.7, 0.25); };
  G.step_p_marble = () => { const d = buf(0.3); mix(d, burst(0.15, 'bp', 2400 + RND() * 300, 0.3, 0.015, 0.0005), 0, 0.9); mix(d, thump(0.15, 140, 90, 0.03), 0, 0.4); return rv(d, 0.35, 0.85, 0.6); };
  G.step_p_mud = () => { const d = buf(0.4); mix(d, burst(0.3, 'lp', t => lerp(600, 250, t / 0.25), 0.6, 0.08, 0.01), 0, 0.9); mix(d, thump(0.15, 90, 50, 0.05), 0, 0.5); const n = N(0.05), o = N(0.1); for (let i = 0; i < n; i++) { const t = i / SR; d[o + i] += 0.3 * Math.sin(TAU * lerp(300, 700, t / 0.05) * t) * Math.exp(-t / 0.02); } return rv(d, 0.15, 0.7, 0.25); };
  G.step_p_metal = () => { const d = buf(0.35); click(d, 0, 1100, 0.04, 0.6); click(d, 0, 2400, 0.03, 0.4); mix(d, thump(0.12, 160, 90, 0.03), 0, 0.5); mix(d, burst(0.2, 'bp', 3000, 0.3, 0.05, 0.001), 0, 0.2); return rv(d, 0.3, 0.8, 0.5); };
  G.step_p_water = () => G.splash();
  G.step_p_toxic = () => G.sludge();

  // ---- Monster footsteps
  G.step_demon = () => { const d = buf(0.45); mix(d, thump(0.35, 85, 38, 0.12), 0, 1); mix(d, burst(0.3, 'lp', 400, 0.8, 0.08, 0.002), 0, 0.6); mix(d, burst(0.2, 'hp', 2500, 0.7, 0.02, 0.001), N(0.02), 0.25); return rv(d, 0.3, 0.85, 0.5); };
  G.step_ghoul = () => { const d = buf(0.55); mix(d, burst(0.5, 'bp', t => lerp(1400, 700, t / 0.4), 0.3, 0.25, 0.02), 0, 0.7); mix(d, thump(0.15, 100, 60, 0.05), N(0.12), 0.35); mix(d, burst(0.3, 'hp', 3500, 0.7, 0.08, 0.01), 0, 0.15); return rv(d, 0.15, 0.7, 0.3); };
  G.step_witch = () => { const d = buf(0.3); click(d, 0, 3200, 0.006, 0.9); click(d, N(0.01), 1800, 0.01, 0.5); click(d, N(0.09), 2600, 0.004, 0.5); mix(d, thump(0.06, 300, 150, 0.015), 0, 0.3); return rv(d, 0.3, 0.8, 0.5); };
  G.step_skel = () => { const d = buf(0.3); for (let k = 0; k < 4; k++) click(d, N(k * 0.025 + RND() * 0.01), 2200 + RND() * 2000, 0.005, 0.5 - k * 0.08); mix(d, thump(0.1, 220, 160, 0.03), 0, 0.3); return rv(d, 0.2, 0.7, 0.3); };
  G.step_boss = () => {
    const d = buf(0.7); mix(d, burst(0.4, 'lp', t => lerp(700, 200, t / 0.3), 0.5, 0.1, 0.004), 0, 0.9); mix(d, thump(0.4, 60, 32, 0.14), 0, 0.9);
    const n = N(0.08); for (let i = 0; i < n; i++) { const t = i / SR; d[N(0.05) + i] += 0.3 * Math.sin(TAU * lerp(150, 350, t / 0.08) * t) * Math.exp(-t / 0.04); }
    const j = burst(0.3, 'lp', 300, 0.6, 0.15, 0.02); for (let i = 0; i < j.length; i++) j[i] *= 0.5 + 0.5 * Math.sin(TAU * 7 * i / SR); mix(d, j, N(0.1), 0.4);
    return rv(d, 0.35, 0.85, 0.6);
  };

  // ---- Light sources (seamless loops, 2 s)
  function crackleLoop(sec, rate, big, rumble, hiss) {
    const L = N(sec), n = L + N(0.15), len = sec + 0.15;
    const x = filt(noise(len), 'lp', 260, 1); for (let i = 0; i < n; i++) x[i] *= rumble * (0.7 + 0.3 * Math.sin(TAU * 0.5 * i / SR));
    const h = filt(noise(len), 'bp', 4500, 0.25); for (let i = 0; i < n; i++) x[i] += h[i] * hiss * (0.4 + 0.6 * Math.abs(Math.sin(TAU * 1.5 * i / SR + 1)) * (RND() < 0.5 ? 1 : 0.6));
    for (let k = 0; k < rate * len; k++) click(x, Math.floor(RND() * n), 1500 + RND() * 4500, 0.002 + RND() * 0.006, 0.12 + RND() * 0.25);
    for (let k = 0; k < big * len; k++) click(x, Math.floor(RND() * n), 600 + RND() * 1200, 0.012 + RND() * 0.01, 0.5 + RND() * 0.3);
    return loopify(x, L);
  }
  function humLoop(sec, f0, harm, buzz, bz, dips) {
    const L = N(sec), n = L + N(0.15), x = new Float32Array(n);
    for (let k = 0; k < harm.length; k++) for (let i = 0; i < n; i++) x[i] += harm[k] * Math.sin(TAU * f0 * (k + 1) * i / SR);
    const b = filt(noise(sec + 0.15), 'bp', bz, 0.3); for (let i = 0; i < n; i++) x[i] += b[i] * buzz;
    for (const [t0, dd] of dips || []) for (let i = N(t0); i < Math.min(n, N(t0 + dd)); i++) x[i] *= 0.12;
    const y = loopify(x, L); for (const [t0, dd] of dips || []) { click(y, N(t0), 2500, 0.004, 0.35); click(y, N(t0 + dd), 3200, 0.003, 0.3); }
    return y;
  }
  G.loop_torch = () => norm(crackleLoop(2, 22, 3, 0.5, 0.5));
  G.loop_brazier = () => norm(crackleLoop(2, 34, 5, 0.9, 0.7));
  G.loop_candle = () => norm(crackleLoop(2, 6, 0.5, 0.12, 0.12));
  G.loop_tube = () => norm(humLoop(2, 100, [0.5, 0.25, 0.3, 0.12, 0.1], 0.06, 1800, [[0.7, 0.05], [0.78, 0.04], [1.55, 0.08]]));
  G.loop_bulb = () => { const y = humLoop(2, 100, [0.45, 0.3, 0.35, 0.2, 0.2, 0.12], 0.1, 2500, [[1.1, 0.03], [1.2, 0.03]]); for (let k = 0; k < 5; k++) click(y, N(RND() * 1.9), 2800 + RND() * 2000, 0.003, 0.25); return norm(y); };
  G.loop_lantern = () => { const y = humLoop(2, 85, [0.12, 0.05], 0.02, 3000, []); mix(y, crackleLoop(2, 5, 0.3, 0.1, 0.1), 0, 1); return norm(y); };
  G.loop_moss = () => {
    const L = N(2), x = new Float32Array(L);
    for (const [f, a] of [[520, 0.3], [524.5, 0.3], [780, 0.2]]) for (let i = 0; i < L; i++) x[i] += a * Math.sin(TAU * f * i / SR) * (0.6 + 0.4 * Math.sin(TAU * 0.5 * i / SR + f));
    for (let k = 0; k < 6; k++) click(x, N(RND() * 1.9), 2500 + RND() * 3000, 0.04, 0.15);
    return norm(x);
  };
  G.loop_sodium = () => norm(humLoop(2, 120, [0.4, 0.3, 0.2, 0.1], 0.05, 2500, []));
  G.loop_warn = () => { const y = humLoop(2, 50, [0.35, 0.25, 0.2, 0.12, 0.1], 0.05, 1500, []); for (let i = 0; i < y.length; i++) y[i] *= 0.55 + 0.45 * (Math.sin(TAU * 2 * i / SR) > 0 ? 1 : 0.2); for (let k = 0; k < 4; k++) click(y, N(k * 0.5), 1800, 0.004, 0.6); return norm(y); };
  G.loop_fire = () => { const L = N(2), n = L + N(0.15), x = filt(noise(2.15), 'lp', 1100, 0.8); for (let i = 0; i < n; i++) x[i] *= 0.5 + 0.5 * Math.abs(Math.sin(TAU * 1.5 * i / SR) * Math.sin(TAU * 0.5 * i / SR + 1)); const y = loopify(x, L); mix(y, crackleLoop(2, 40, 6, 0.5, 0.8), 0, 0.8); return norm(y); };

  // ---- Monster cries: idle = base cry at full health, hurt = aggressive cry when wounded, death = desperate cry
  const VOX = {
    demon: {
      idle: () => rv(voiceCore(1.5, { f0: t => 64 + 6 * Math.sin(5 * t) - 5 * t, jit: 0.08, sub: 0.7, low: 0.5, noise: 0.1, form: t => [lerp(300, 620, t / 1.2), lerp(850, 1100, t / 1.2), 2300], am: 26, amD: 0.55, drive: 2.4, env: adsr(0.07, 0.5, 0.5) }), 0.35, 0.84, 1.2),
      hurt: () => rv(voiceCore(0.85, { f0: t => lerp(240, 100, t / 0.85) + 12 * Math.sin(40 * t), jit: 0.14, sub: 0.5, low: 0.3, noise: 0.35, form: t => [720, 1150, 2500], am: 60, amD: 0.6, drive: 4, env: adsr(0.01, 0.25, 0.25) }), 0.3, 0.8, 0.8),
      death: () => rv(voiceCore(2.4, { f0: t => t < 0.35 ? lerp(140, 400, t / 0.35) : lerp(400, 34, Math.pow((t - 0.35) / 2.05, 0.6)), vib: 6, vibD: 0.04, jit: 0.1, sub: 0.6, low: 0.4, noise: 0.3, form: t => [lerp(850, 300, t / 2.4), lerp(1200, 700, t / 2.4), 2400], am: 16, amD: 0.5, drive: 3, env: adsr(0.02, 0.5, 0.9) }), 0.45, 0.88, 1.4)
    },
    ghoul: {
      idle: () => { const d = voiceCore(1.6, { f0: t => 95 - 12 * t / 1.6, jit: 0.2, sub: 0.3, low: 0.2, noise: 0.9, form: t => [lerp(500, 380, t / 1.6), 1500, 2600], fq: 0.09, fg: [1, 0.6, 0.4], am: 11, amD: 0.7, drive: 1.6, env: adsr(0.1, 0.5, 0.6) });
        for (let k = 0; k < 7; k++) click(d, N(RND() * 1.4), 900 + RND() * 700, 0.004, 0.25);
        return rv(d, 0.35, 0.82, 1.0); },
      hurt: () => rv(voiceCore(0.7, { f0: t => lerp(520, 300, t / 0.7), jit: 0.25, sub: 0.2, noise: 0.55, form: t => [1100, 2300, 3400], fq: 0.08, fg: [1, 0.8, 0.6], drive: 5, am: 38, amD: 0.5, env: adsr(0.01, 0.2, 0.2) }), 0.3, 0.8, 0.7),
      death: () => { const d = voiceCore(2.6, { f0: t => lerp(210, 42, Math.pow(t / 2.6, 0.7)), jit: 0.3, sub: 0.5, low: 0.3, noise: 0.7, form: t => [lerp(700, 350, t / 2.6), 1300, 2400], am: 17, amD: 0.85, drive: 3, env: adsr(0.03, 0.7, 0.9) });
        for (let k = 0; k < 10; k++) click(d, N(RND() * 2.2), 300 + RND() * 200, 0.02, 0.35);
        return rv(d, 0.45, 0.86, 1.2); }
    },
    wraith: {
      idle: () => rv(choir(2.4, [330, 349, 415, 494]), 0.6, 0.9, 1.8),
      hurt: () => rv(voiceCore(0.8, { f0: t => lerp(1000, 1900, t / 0.5), vib: 13, vibD: 0.05, jit: 0.1, noise: 0.3, form: t => [1300, 2700, 3600], drive: 2.2, env: adsr(0.02, 0.3, 0.3) }), 0.5, 0.88, 1.2),
      death: () => { const f0 = t => lerp(1700, 110, Math.pow(t / 3.0, 0.55)), form = t => [lerp(1400, 500, t / 3), 2800, 3700];
        const a = voiceCore(3.0, { f0, vib: 7, vibD: 0.06, jit: 0.15, noise: 0.25, form, drive: 2, env: adsr(0.03, 0.8, 1.0) });
        const b = voiceCore(3.0, { f0: t => f0(t) * 1.012, vib: 6, vibD: 0.05, jit: 0.15, noise: 0.2, form, drive: 2, env: adsr(0.15, 0.8, 1.0) });
        mix(a, b, 0, 0.7); return rv(a, 0.7, 0.9, 2.0); }
    },
    witch: {
      idle: () => rv(cackle(1.5, 7, 560, 0.12), 0.3, 0.8, 0.9),
      hurt: () => rv(voiceCore(0.9, { f0: t => lerp(850, 1500, t / 0.6), vib: 11, vibD: 0.07, jit: 0.25, noise: 0.75, form: t => [1300, 2900, 3800], fq: 0.08, drive: 3.5, env: adsr(0.02, 0.35, 0.3) }), 0.35, 0.82, 0.8),
      death: () => { const d = voiceCore(2.8, { f0: t => lerp(1150, 95, Math.pow(t / 2.8, 0.6)), vib: 8, vibD: 0.06, jit: 0.2, noise: 0.4, form: t => [lerp(1300, 600, t / 2.8), 2500, 3500], drive: 3, env: adsr(0.03, 0.9, 0.9) });
        mix(d, cackle(0.9, 4, 480, 0.14), N(1.9), 0.8); return rv(d, 0.5, 0.88, 1.6); }
    },
    boss: {
      idle: () => { const d = voiceCore(2.0, { f0: t => 50 - 3 * t, jit: 0.12, sub: 0.8, low: 0.8, noise: 0.4, form: t => [lerp(220, 320, t / 2), 640, 1400], fq: 0.15, am: 3.5, amD: 0.6, drive: 2.5, env: adsr(0.1, 0.6, 0.7) });
        for (let k = 0; k < 6; k++) click(d, N(RND() * 1.8), 140 + RND() * 120, 0.03, 0.3);
        return rv(d, 0.4, 0.85, 1.5); },
      hurt: () => rv(voiceCore(1.1, { f0: t => lerp(135, 66, t / 1.1), jit: 0.16, sub: 0.6, low: 0.5, noise: 0.5, form: t => [500, 950, 2100], am: 9, amD: 0.5, drive: 5, env: adsr(0.02, 0.35, 0.45) }), 0.4, 0.84, 1.0),
      death: () => rv(voiceCore(3.6, { f0: t => lerp(160, 24, Math.pow(t / 3.6, 0.5)), vib: 4, vibD: 0.05, jit: 0.15, sub: 0.9, low: 0.7, noise: 0.5, form: t => [lerp(600, 200, t / 3.6), 900, 1800], am: 5.5, amD: 0.6, drive: 3.5, env: adsr(0.04, 1.2, 1.3) }), 0.55, 0.9, 2.0)
    },
    skel: {
      idle: () => rv(rattle(0.7, [0, 0.07 + RND() * 0.03, 0.14 + RND() * 0.04, 0.26, 0.31], 2800, 3800, 0.8), 0.3, 0.7, 0.6),
      hurt: () => { const d = rattle(0.7, Array.from({ length: 10 }, (_, k) => k * 0.035 + RND() * 0.01), 3300, 2400, 0.9);
        mix(d, voiceCore(0.25, { f0: t => lerp(1500, 850, t / 0.25), vib: 20, vibD: 0.04, noise: 0.2, form: t => [1600, 3000, 4000], drive: 2, env: adsr(0.01, 0.08, 0.1) }), 0, 0.5);
        return rv(d, 0.25, 0.7, 0.5); },
      death: () => { const d = buf(1.4);
        for (let k = 0; k < 16; k++) click(d, N(Math.pow(k / 15, 1.3) * 0.9), lerp(4200, 1800, k / 15), 0.008, 0.7);
        for (let i = 0; i < N(0.35); i++) { const t = i / SR; d[N(0.45) + i] += 0.7 * Math.sin(TAU * lerp(110, 45, t / 0.35) * t) * Math.exp(-t / 0.12); }
        return rv(d, 0.4, 0.85, 1.0); }
    }
  };
  for (const t in VOX) for (const k in VOX[t]) G[t + '_' + k] = VOX[t][k];

  return {
    render(name) {
      const g = G[name]; if (!g) return new Float32Array(1);
      const x = g();
      if (name.indexOf('loop_') !== 0) { const f = N(0.02); for (let i = 0; i < f && i < x.length; i++) x[x.length - 1 - i] *= i / f; }
      return x;
    }
  };
}

/* ######################################################################
   CASTEDDISH - Suoni nuovi dei livelli 1, 2 e 3 (e armi e passi del giocatore per tutti i piani), sintetizzati a codice
   Ogni suono e costruito campione per campione a 44,1 kHz con modelli fisici/acustici, nessun campione registrato. Si e partiti da una ricerca
   (strati dei colpi: meccanica, corpo, pugno basso e coda; passi: tacco, punta, stoffa, superficie; ruggiti: strati grave/medio/acuto come nel T-Rex di Jurassic Park;
   voci rovinate: soffio, vocal fry, gargarismo; parlato inventato: sintesi a formanti con vocali e consonanti reali).
   Prefissi: n_ = comuni, l1_ = livello 1, l2_ = livello 2, l3_ = livello 3.
   ATTENZIONE: dspLibNew viene copiata in un Worker (come dspLib), quindi deve restare autonoma: non usare variabili di altri file.
   ###################################################################### */

const NEW_ASSETS = [
  // comuni (armi e passi del giocatore: tutti i piani; il resto: livelli 1, 2 e 3)
  ['n_shot_pistol', 2], ['n_shot_shotgun', 2], ['n_shot_rifle', 3], ['n_rocket', 2], ['n_magic_fire', 1], ['n_throw_grenade', 1], ['n_throw_molotov', 1], ['n_explosion', 2], ['n_plasma', 2], ['n_switch', 1], ['n_loop_flamer', 1],
  ['n_step_p_stone', 4], ['n_step_p_concrete', 4], ['n_step_p_mud', 4], ['n_step_p_water', 3], ['n_hurt_player', 2],
  ['n_glass', 1], ['n_sizzle', 2], ['n_impact', 3], ['n_hit_flesh', 3], ['n_hit_metal', 2], ['n_hit_stone', 2], ['n_hit_glass', 2], ['n_hit_bone', 2], ['n_break_metal', 1], ['n_break_stone', 1], ['n_break_glass', 1], ['n_break_bone', 1],
  ['n_crate_hit', 2], ['n_crate_break', 1], ['n_pickup_med', 1], ['n_pickup_ammo', 1], ['n_pickup_weapon', 1], ['n_pickup_armor', 1], ['n_armor_break', 1], ['n_chest_open', 1],
  ['n_key', 1], ['n_key_whoosh', 1], ['n_key_insert', 1], ['n_key_turn', 1], ['n_lock_open', 1], ['n_lock_fall', 1], ['n_door_rumble', 1],
  // livello 1 (dungeon dei demoni)
  ['l1_demon_idle', 3], ['l1_demon_hurt', 3], ['l1_demon_death', 1], ['l1_step_demon', 3], ['l1_summon', 1], ['l1_loop_torch', 1], ['l1_loop_brazier', 1], ['l1_loop_candle', 1], ['l1_loop_fire', 1],
  // livello 2 (edificio abbandonato: ghoul)
  ['l2_ghoul_idle', 3], ['l2_ghoul_hurt', 3], ['l2_ghoul_death', 1], ['l2_step_ghoul', 3],
  // livello 3 (palude: streghe)
  ['l3_witch_idle', 3], ['l3_witch_cast', 3], ['l3_witch_zap', 2], ['l3_witch_hurt', 2], ['l3_witch_death', 1], ['l3_summon', 1], ['l3_step_witch', 3],
];
// introduzione (secondi) di un loop: il motore audio ripete soltanto la parte dopo l'introduzione
const LOOP_INTRO = { n_loop_flamer: 0.45 };

function dspLibNew(SR) {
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

  // ======================================================== STRUMENTI NUOVI (urti, voce da predatore, fuoco)
  const rmsNorm = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; const k = 1 / (Math.sqrt(s / x.length) || 1); for (let i = 0; i < x.length; i++) x[i] *= k; return x; };
  function gust(n, hz, depth) {   // inviluppo irregolare a media 1: raffiche con valli profonde (esponenziale di un rumore lento)
    const w = rmsNorm(lp1(white(n), hz)), g = new Float32Array(n); let m = 0;
    for (let i = 0; i < n; i++) { g[i] = Math.exp(depth * w[i]); m += g[i]; } m /= n; for (let i = 0; i < n; i++) g[i] /= m; return g;
  }
  function flutter(n, rate, depth) {   // sfarfallio: impulsi di pressione a intervalli irregolari (non una sinusoide: niente effetto "motorino")
    const e = new Float32Array(n).fill(1 - depth); let t = 0;
    while (t < n / SR) { const w = N(R(0.35, 0.8) / rate), a = depth * R(0.4, 1), s0 = N(t); for (let i = 0; i < w && s0 + i < n; i++) e[s0 + i] += a * 0.5 * (1 - Math.cos(TAU * i / w)); t += R(0.6, 1.5) / rate; }
    return e;
  }
  // Colpo su lamiera / armatura: i modi di una piastra (rapporti (m^2+n^2)/2: 1, 2.5, 4, 5, 6.5, 8.5, 9...), ciascuno doppio e leggermente scordato (battimenti),
  // che si spengono tanto piu in fretta quanto piu sono acuti; piu uno scatto di contatto e un tonfo del corpo. Il risultato e "clang", non una campana:
  // una campana ha parziali quasi armoniche e lunghissimi, qui sono tanti, inarmonici e brevi.
  function clang(d, off, o) {
    const f0 = o.f0, tau0 = o.tau, g = o.g === undefined ? 1 : o.g, rs = [];
    for (let m = 1; m <= 6; m++) for (let n = m; n <= 6; n++) { const r = (m * m + n * n) / 2; if (rs.indexOf(r) < 0) rs.push(r); }
    rs.sort((a, b) => a - b);
    for (const r of rs) {
      const f = f0 * r * R(0.97, 1.03); if (f > 10500) continue;
      const a = Math.pow(r, -0.5) * R(0.4, 1), tau = Math.max(0.01, tau0 * Math.pow(r, -0.55)), df = f * R(0.003, 0.008);
      ring(d, off, [[f, a * 0.55, tau], [f + df, a * 0.45, tau * 0.9]], g * 0.5);
    }
    add(d, burst(0.012, 'hp', 2500, 0.7, 0.0014, 0.0001), off, 0.55 * g * (o.tick === undefined ? 1 : o.tick));
    add(d, burst(0.06, 'bp', f0 * 0.8, 0.9, 0.012, 0.0004), off, 0.5 * g * (o.body === undefined ? 1 : o.body));
  }
  // Colpo secco su legno: "tok" (rumore a banda media breve) + corpo cavo che risponde e smorzato (non si sente una nota) + scheggia
  function wood(d, off, o) {
    const j = o.j || R(0.9, 1.15), g = o.g === undefined ? 1 : o.g;
    add(d, burst(0.12, 'bp', 650 * j, 0.7, 0.012, 0.0004), off, 0.95 * g);
    add(d, thump(0.1, 200 * j, 105, 0.014), off, 0.75 * g);
    add(d, burst(0.04, 'hp', 2300, 0.7, 0.003, 0.0002), off, 0.45 * g);
    add(d, burst(0.15, 'bp', 360 * j, 1.0, 0.026, 0.002), off + N(0.003), 0.3 * g);
  }
  function crack(d, off, f, tau, g) { add(d, burst(Math.max(0.01, tau * 7), 'bp', f, 1.1, tau, 0.00015), off, g); }   // schiocco di fibra che si spezza

  // Voce da grande predatore rettile (stile dinosauro horror): impulsi glottali instabili con sub-armoniche irregolari (la frequenza si dimezza a tratti),
  // rumore soffiato che pulsa a tempo con la sorgente, tratto vocale lungo (formanti basse e larghe), asprezza irregolare (non una modulazione regolare)
  function beast(sec, o) {
    const n = N(sec), out = new Float32Array(n), grav = rmsNorm(lp1(white(n), o.gravelHz || 50));
    const bpf = [0, 1, 2, 3].map(() => BQ('bp', 500, 4)), chest = BQ('bp', o.chest || 170, 1.1), lo = [BQ('lp', o.lp || 4200, 0.75), BQ('lp', o.lp || 4200, 0.75)];
    const bw = o.bw || [150, 210, 300, 420], gF = o.gains || [1, 0.85, 0.5, 0.25], Tp = 0.5, Tn = o.sharp || 0.12;
    let ph = 0, jit = 0, amp = 1, rate = 1, prev = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR, f0 = o.f0(t) * (1 + (o.jit === undefined ? 0.04 : o.jit) * jit) * (1 + 0.012 * Math.sin(TAU * (o.vib || 5.2) * t));
      ph += f0 * rate / SR;
      if (ph >= 1) {   // nuovo ciclo: jitter casuale, ampiezza che cambia, a volte ciclo doppio (biofonia tipica dei ruggiti)
        ph -= 1; jit += ((RND() * 2 - 1) - jit) * 0.4; amp = 0.75 + 0.5 * RND();
        const ch = o.chaos ? o.chaos(t) : 0; rate = RND() < ch ? 0.5 : (RND() < ch * 0.25 ? 0.75 : 1);
      }
      let g; if (ph < Tp) g = 0.5 * (1 - Math.cos(Math.PI * ph / Tp)); else if (ph < Tp + Tn) g = Math.cos(Math.PI * (ph - Tp) / (2 * Tn)); else g = 0;
      const dg = (g - prev) * 30; prev = g;
      let src = dg * amp * (o.vol ? o.vol(t) : 1) + (RND() * 2 - 1) * (o.noise ? o.noise(t) : 0.1) * (0.3 + 0.7 * g);   // il soffio e piu forte quando la glottide e aperta
      src *= 1 - (o.gravel === undefined ? 0.35 : o.gravel) * (0.5 + 0.5 * grav[i] * 0.5);
      if ((i & 31) === 0) { const F = o.form(t); for (let k = 0; k < 4; k++) bpf[k].set(F[k], F[k] / bw[k]); }
      let y = chest.run(src) * (o.chestG === undefined ? 0.5 : o.chestG); for (let k = 0; k < 4; k++) y += bpf[k].run(src) * gF[k] * Math.sqrt(bw[k] / 150);
      out[i] = lo[1].run(lo[0].run(Math.tanh(y * (o.drive || 1.6) * 0.6) * o.env(t)));
    }
    return out;
  }
  // Urlo acuto (stile raptor): fondamentale che scivola con vibrato rapido e armoniche rinforzate da due picchi spettrali, piu rumore ruvido
  function screech(sec, o) {
    const n = N(sec), out = new Float32Array(n), K = 9; let ph = 0;
    const peak = (f) => o.peaks.reduce((s, [c, bw, g]) => s + g * Math.exp(-(((f - c) / bw) ** 2)), 0.12);
    const nz = filt(filt(white(n), 'bp', o.noiseF || 2600, 1.6), 'lp', 6500, 0.7);
    for (let i = 0; i < n; i++) {
      const t = i / SR, f = o.f(t) * (1 + o.vd * Math.sin(TAU * o.vf * t) + 0.01 * (RND() * 2 - 1));
      ph += TAU * f / SR; let y = 0;
      for (let h = 1; h <= K; h++) { const fh = f * h; if (fh > 9000) break; y += Math.sin(h * ph + 0.35 * h * Math.sin(TAU * o.vf * 0.5 * t)) * peak(fh) / Math.pow(h, 0.7); }
      out[i] = (y * 0.45 + nz[i] * (o.noise ? o.noise(t) : 0.2) * 2.2) * o.env(t);
    }
    return out;
  }
  function breath(sec, o) {   // soffio/sibilo: rumore su una banda che si sposta, con sfarfallio di respiro
    const n = N(sec), x = white(n), q = o.q || 1.2, y = filt(filt(filt(x, 'bp', o.f, q), 'bp', o.f, q), 'lp', o.lp || 4500, 0.7), fl = o.flutter ? flutter(n, o.flutter, o.flutD || 0.5) : null;
    for (let i = 0; i < n; i++) y[i] *= o.env(i / SR) * (fl ? fl[i] : 1) * 3.2; return y;
  }
  const tail = (x, taps, sec, tau, lp, a) => room(x, taps, sec, tau, lp, a);

  const jaw = (k) => [lerp(330, 760, k), lerp(760, 1500, k), lerp(1900, 2500, k), lerp(3000, 3600, k)];   // formanti di un grande predatore (k = apertura della bocca)

  // ======================================================== PARLATO A FORMANTI (Klatt semplificato) PER LE PAROLE INVENTATE DELLE STREGHE
  // Basi acustiche (ricerca): le vocali si distinguono per le prime tre formanti (tabelle di Peterson e Barney); le occlusive hanno uno scoppio
  // il cui picco spettrale dipende dal luogo (labiale basso e diffuso, alveolare alto oltre 3-4 kHz, velare compatto a meta spettro vicino a F2),
  // un tempo di attacco della voce (VOT) e transizioni delle formanti verso la vocale; le fricative sono rumore filtrato (/s/ oltre 5 kHz, /sh/ ~2,5-4 kHz,
  // /f/ piatta e debole); le nasali hanno un mormorio grave con zeri spettrali; le liquide sono scivolamenti di formanti (la /r/ ha F3 bassa).
  const VOWS = { a: [730, 1090, 2440], e: [530, 1840, 2480], i: [270, 2290, 3010], o: [570, 840, 2410], u: [300, 870, 2240], y: [500, 1450, 2450] };
  const CONS = {
    p: { k: 'stop', bf: 1000, bq: 0.7, loc: [350, 800, 2200], v: 0 }, b: { k: 'stop', bf: 800, bq: 0.7, loc: [300, 800, 2100], v: 1 },
    t: { k: 'stop', bf: 4300, bq: 0.9, loc: [350, 1700, 2700], v: 0 }, d: { k: 'stop', bf: 3700, bq: 0.9, loc: [300, 1700, 2600], v: 1 },
    k: { k: 'stop', bf: 2100, bq: 1.8, loc: [300, 1600, 2200], v: 0 }, g: { k: 'stop', bf: 1700, bq: 1.8, loc: [300, 1500, 2100], v: 1 },
    s: { k: 'fric', nf: 6200, nq: 1.1, na: 1.0, v: 0, dur: 0.1 }, z: { k: 'fric', nf: 5600, nq: 1.1, na: 0.7, v: 1, dur: 0.09 },
    sh: { k: 'fric', nf: 3000, nq: 1.0, na: 1.1, v: 0, dur: 0.11 }, zh: { k: 'fric', nf: 2800, nq: 1.0, na: 0.8, v: 1, dur: 0.1 },
    f: { k: 'fric', nf: 3500, nq: 0.4, na: 0.35, v: 0, dur: 0.08 }, v: { k: 'fric', nf: 3200, nq: 0.4, na: 0.3, v: 1, dur: 0.07 },
    th: { k: 'fric', nf: 5000, nq: 0.5, na: 0.3, v: 0, dur: 0.08 }, kh: { k: 'fric', nf: 2000, nq: 1.4, na: 1.0, v: 0, dur: 0.1 },
    h: { k: 'asp', dur: 0.07 },
    m: { k: 'nas', F: [260, 1100, 2100], dur: 0.075 }, n: { k: 'nas', F: [260, 1500, 2400], dur: 0.07 }, ng: { k: 'nas', F: [260, 1900, 2500], dur: 0.075 },
    l: { k: 'liq', F: [360, 1300, 2700], dur: 0.065 }, r: { k: 'liq', F: [350, 1250, 1700], dur: 0.07 }, w: { k: 'liq', F: [310, 700, 2200], dur: 0.06 }, j: { k: 'liq', F: [280, 2200, 2900], dur: 0.06 },
  };
  // Testo (ortografia della lingua inventata) -> segmenti con durata e bersagli acustici. Apostrofo = colpo di glottide, spazio = pausa breve, virgola = pausa lunga.
  function phon(text, o) {
    const sc = o.fs || 1, rate = o.rate || 1, segs = [], toks = []; text = text.toLowerCase();
    for (let i = 0; i < text.length;) { const two = text.substr(i, 2); if (two.length === 2 && CONS[two]) { toks.push(two); i += 2; } else { toks.push(text[i]); i++; } }
    let stress = true;
    const SF = (F) => F.map((f) => f * sc);
    for (const t of toks) {
      if (t === ' ') { segs.push({ k: 'sil', dur: 0.07 * rate }); stress = true; continue; }
      if (t === ',') { segs.push({ k: 'sil', dur: 0.22 * rate }); stress = true; continue; }
      if (t === "'") { segs.push({ k: 'sil', dur: 0.04 * rate, creak: 1 }); continue; }
      if (VOWS[t]) { segs.push({ k: 'vow', F: SF(VOWS[t]), dur: (stress ? 0.17 : 0.115) * rate * R(0.92, 1.08), va: 1, asp: o.breath || 0.05, st: stress }); stress = false; continue; }
      const c = CONS[t]; if (!c) continue;
      if (c.k === 'stop') {
        segs.push({ k: 'clo', F: SF(c.loc), dur: 0.045 * rate, va: c.v ? 0.22 : 0 });
        segs.push({ k: 'rel', F: SF(c.loc), dur: (c.v ? 0.014 : 0.038) * rate, va: c.v ? 0.75 : 0, asp: c.v ? 0.12 : 0.75, bu: { f: c.bf * (sc > 1 ? 1.05 : 1), q: c.bq, a: c.v ? 0.5 : 0.9 } });
      } else if (c.k === 'fric') segs.push({ k: 'fri', dur: c.dur * rate, va: c.v ? 0.5 : 0, fr: { f: c.nf * (sc > 1 ? 1.06 : 1), q: c.nq, a: c.na } });
      else if (c.k === 'asp') segs.push({ k: 'asp', dur: c.dur * rate, asp: 0.9, va: 0.12 });
      else if (c.k === 'nas') segs.push({ k: 'nas', F: SF(c.F), dur: c.dur * rate, va: 0.55 });
      else segs.push({ k: 'liq', F: SF(c.F), dur: c.dur * rate, va: 0.85 });
    }
    let tt = o.lead === undefined ? 0.05 : o.lead; for (const g of segs) { g.t0 = tt; tt += g.dur; g.t1 = tt; }
    segs.total = tt + 0.1; return segs;
  }
  // Sintesi: sorgente glottale (derivata dell'impulso di Rosenberg) con jitter, rotture e ruvidezza, oppure solo rumore (sussurro); tre formanti in parallelo piu una fissa;
  // rumore di frizione su una banda propria; scoppi delle occlusive; mormorio nasale passa-basso.
  function speak(segs, o) {
    const n = N(segs.total + (o.tail || 0)), out = new Float32Array(n), FR = 48, nf = Math.ceil(n / FR) + 2;
    const A = { f1: new Float32Array(nf), f2: new Float32Array(nf), f3: new Float32Array(nf), va: new Float32Array(nf), asp: new Float32Array(nf), nas: new Float32Array(nf), fa: new Float32Array(nf), ff: new Float32Array(nf), fq: new Float32Array(nf), st: new Float32Array(nf) };
    const anch = []; for (const g of segs) if (g.F) anch.push([(g.t0 + g.t1) / 2, g.F]);
    let ai = 0, last = [500, 1450, 2450];
    for (let fi = 0, gi = 0; fi < nf; fi++) {
      const t = fi * FR / SR; while (gi < segs.length - 1 && t >= segs[gi].t1) gi++;
      const g = segs[gi] && t >= segs[gi].t0 && t < segs[gi].t1 ? segs[gi] : null;
      while (ai < anch.length - 1 && t >= anch[ai + 1][0]) ai++;
      let F;
      if (!anch.length) F = last; else if (t <= anch[0][0]) F = anch[0][1]; else if (ai >= anch.length - 1) F = anch[anch.length - 1][1]; else { const u = (t - anch[ai][0]) / (anch[ai + 1][0] - anch[ai][0]); F = anch[ai][1].map((f, q) => f + (anch[ai + 1][1][q] - f) * u); }
      A.f1[fi] = F[0]; A.f2[fi] = F[1]; A.f3[fi] = F[2];
      A.va[fi] = g ? (g.va || 0) : 0; A.asp[fi] = g ? (g.asp || 0) : 0; A.nas[fi] = g && g.k === 'nas' ? 1 : 0; A.st[fi] = g && g.st ? 1 : 0;
      A.fa[fi] = g && g.fr ? g.fr.a : 0; A.ff[fi] = g && g.fr ? g.fr.f : 4000; A.fq[fi] = g && g.fr ? g.fr.q : 1;
    }
    const bpf = [0, 1, 2, 3].map(() => BQ('bp', 500, 5)), nasF = BQ('lp', 800, 0.8), frF = BQ('bp', 4000, 1), frF2 = BQ('bp', 4000, 1), bw = [85, 105, 140, 220], gF = [1, 0.75, 0.42, 0.18];
    let ph = 0, jit = 0, amp = 1, rate = 1, prev = 0, va = 0, asp = 0, nas = 0, fa = 0, f1 = 500, f2 = 1450, f3 = 2450, fv = 4000, fqv = 1, bro = 0;
    const Tp = 0.5, Tn = o.whisper ? 0.2 : 0.1, rasp = o.rasp || 0, breathy = o.breathy === undefined ? 0.04 : o.breathy;
    const gr = rasp ? rmsNorm(lp1(white(n), 48)) : null;
    for (let i = 0; i < n; i++) {
      const fi = (i / FR) | 0, t = i / SR, k = 0.012;
      va += (A.va[fi] - va) * 0.02; asp += (A.asp[fi] - asp) * 0.03; nas += (A.nas[fi] - nas) * 0.01; fa += (A.fa[fi] - fa) * 0.02;
      f1 += (A.f1[fi] - f1) * k; f2 += (A.f2[fi] - f2) * k; f3 += (A.f3[fi] - f3) * k; fv += (A.ff[fi] - fv) * 0.05; fqv += (A.fq[fi] - fqv) * 0.05;
      const f0 = o.f0(t, A.st[fi]) * (1 + 0.018 * jit) * (1 + 0.012 * Math.sin(TAU * 5.4 * t));
      ph += f0 * rate / SR;
      if (ph >= 1) { ph -= 1; jit += ((RND() * 2 - 1) - jit) * 0.4; amp = 0.8 + 0.4 * RND(); rate = rasp && RND() < rasp * 0.12 ? 0.5 : 1; }
      let g; if (ph < Tp) g = 0.5 * (1 - Math.cos(Math.PI * ph / Tp)); else if (ph < Tp + Tn) g = Math.cos(Math.PI * (ph - Tp) / (2 * Tn)); else g = 0;
      const dg = (g - prev) * 30; prev = g;
      let src = o.whisper ? 0 : dg * amp * va * (gr ? 1 - rasp * 0.5 * (0.5 + 0.5 * gr[i] * 0.6) : 1);
      const nz = (RND() * 2 - 1);
      src += nz * (asp + (o.whisper ? va * 1.1 : va * breathy)) * (o.whisper ? 1.0 : 0.5 + 0.5 * g) * 0.9;
      if ((i & 31) === 0) { bpf[0].set(f1, f1 / bw[0]); bpf[1].set(f2, f2 / bw[1]); bpf[2].set(f3, f3 / bw[2]); bpf[3].set(3400, 3400 / bw[3]); frF.set(fv, fqv); frF2.set(fv, fqv); }
      let y = 0; for (let q = 0; q < 4; q++) y += bpf[q].run(src) * gF[q] * Math.sqrt(bw[q] / 100);
      const ny = nasF.run(src) * 1.6;
      y = (y * (1 - nas) + ny * nas) * 3.2;   // le vocali sono la parte piu forte del parlato
      const fr = fa > 0.002 ? frF2.run(frF.run(nz)) * fa * 0.75 : (frF.run(0), frF2.run(0), 0);
      out[i] = y + fr;
    }
    for (const g of segs) if (g.bu) { const b = burst(0.04, 'bp', g.bu.f, g.bu.q, 0.0055, 0.0002); add(out, b, N(g.t0), g.bu.a * 0.45); }
    return out;
  }
  // Frase incantata a strati: voce parlata un po' rauca + sussurro + strato profondo (un'ottava sotto), il tutto su un respiro di riverbero; opz. swell invertito prima della frase
  function chant(text, o) {
    const segs = phon(text, { fs: o.fs || 1.12, rate: o.rate || 1, breath: 0.1 }), base = o.f0 || 178, tot = segs.total;
    const f0 = (t, st) => base * (1 - 0.2 * Math.pow(Math.min(1, t / tot), 1.3)) * (1 + 0.07 * st) * (o.up ? 1 + 0.18 * Math.min(1, t / tot) : 1);
    const dry = speak(segs, { f0, rasp: o.rasp === undefined ? 0.45 : o.rasp, breathy: 0.07, tail: 0.3 });
    const whi = speak(segs, { f0, whisper: true, tail: 0.3 });
    const dp = phon(text, { fs: 0.86, rate: o.rate || 1, breath: 0.1 }); for (let i = 0; i < segs.length; i++) { if (dp[i]) { dp[i].t0 = segs[i].t0; dp[i].t1 = segs[i].t1; dp[i].dur = segs[i].dur; } } dp.total = tot;
    const dpv = speak(dp, { f0: (t, st) => f0(t, st) * 0.5, rasp: 0.6, breathy: 0.05, tail: 0.3 });
    const x = new Float32Array(dry.length); add(x, rmsNorm(dry), 0, 0.2); add(x, rmsNorm(whi), N(0.012), o.wh === undefined ? 0.13 : o.wh); add(x, rmsNorm(dpv), N(0.006), o.deep === undefined ? 0.1 : o.deep);
    return x;
  }

  const G = {};

  G.n_explosion = () => {
    const d = buf(3.2), j = R(0.9, 1.1);
    add(d, burst(0.12, 'hp', 500, 0.7, 0.012, 0.0004), 0, 1.0);
    add(d, thump(2.0, 68 * j, 24, 0.5), 0, 1.25); add(d, thump(1.0, 130 * j, 50, 0.2), 0, 0.5);
    const roar = burst(2.6, 'lp', (t) => lerp(3200, 140, t / 1.7), 0.8, 0.6, 0.004), turb = wander(roar.length, 18, 0.35, 1);
    for (let i = 0; i < roar.length; i++) roar[i] *= turb[i];
    add(d, roar, 0, 0.95); add(d, burst(2.8, 'lp', 110, 0.7, 1.1, 0.02), 0, 0.5);
    poisson(34, 2.4, (t) => { const a = R(0.08, 0.5) * Math.exp(-t / 0.9), f = R(260, 2200) * Math.exp(-t / 3); crack(d, N(0.12 + t), f, R(0.004, 0.012), a * 0.6); add(d, thump(0.08, f * 0.25, f * 0.12, 0.015), N(0.12 + t), a * 0.3); });
    return sat(room(d, [[0.06, 0.2, 1500], [0.19, 0.14, 900], [0.41, 0.1, 600]], 0.4, 0.5, 500, 0.06), 1.5);
  };

  G.n_glass = () => {
    const d = buf(1.6);
    add(d, burst(0.03, 'hp', 2500, 0.7, 0.004, 0.0002), 0, 0.9); add(d, thump(0.1, 330, 190, 0.02), 0, 0.5); add(d, burst(0.2, 'bp', 2200, 0.6, 0.045, 0.004), N(0.012), 0.35);
    poisson(80, 1.2, (t) => clang(d, N(0.01 + t), { f0: R(1500, 3600), tau: R(0.02, 0.05), g: R(0.1, 0.4) * Math.exp(-t / 0.45), tick: 0.3, body: 0 }));
    return room(d, [[0.03, 0.2, 5000], [0.08, 0.12, 3500]], 0.4, 0.15, 3000, 0.04);
  };

  G.n_sizzle = () => {
    const d = buf(0.55);
    add(d, burst(0.5, 'hp', 3200, 0.7, 0.14, 0.003), 0, 0.5);
    poisson(260, 0.45, (t) => click(d, N(t), R(2500, 8000), R(0.0006, 0.002), R(0.15, 0.7) * Math.exp(-t / 0.2)));
    return d;
  };

  G.n_impact = () => {   // proiettile contro il muro di pietra: scheggia, polvere, "tak" secco
    const d = buf(0.25);
    add(d, burst(0.03, 'bp', R(2200, 3200), 0.8, 0.003, 0.0001), 0, 1.0);
    add(d, burst(0.12, 'bp', R(900, 1400), 0.7, 0.012, 0.0004), 0, 0.7);
    add(d, thump(0.05, R(160, 220), 110, 0.007), 0, 0.4);
    add(d, burst(0.15, 'hp', 2500, 0.7, 0.025, 0.002), N(0.004), 0.22);
    return d;
  };

  G.n_hit_flesh = () => {   // colpo in un corpo: tonfo di massa, schiaffo, schizzo umido (rumore filtrato che sfrigola a bassa frequenza)
    const d = buf(0.4), j = R(0.9, 1.15);
    add(d, thump(0.12, 85 * j, 48, 0.016), 0, 0.7);
    add(d, burst(0.2, 'lp', 900 * j, 0.7, 0.05, 0.001), 0, 1.0);
    add(d, burst(0.05, 'bp', 1400 * j, 0.7, 0.008, 0.0004), 0, 0.5);
    const sq = burst(0.28, 'lp', (t) => lerp(1800, 380, t / 0.25), 0.7, 0.09, 0.006), bub = lp1(white(sq.length), 70);
    let m = 0; for (let i = 0; i < bub.length; i++) m = Math.max(m, Math.abs(bub[i])); for (let i = 0; i < sq.length; i++) sq[i] *= 0.55 + 0.45 * (bub[i] / (m || 1));
    add(d, sq, N(0.012), 0.45);
    add(d, burst(0.02, 'hp', 2200, 0.7, 0.004, 0.0002), 0, 0.15);
    return d;
  };

  G.n_hit_metal = () => { const d = buf(0.9); clang(d, 0, { f0: R(270, 460), tau: R(0.045, 0.075), g: 1 }); return room(d, [[0.02, 0.12, 5000]], 0.25, 0.15, 3000, 0.015); };

  G.n_hit_stone = () => {
    const d = buf(0.4);
    add(d, thump(0.1, R(120, 150), 80, 0.012), 0, 0.7); add(d, burst(0.15, 'lp', 700, 0.7, 0.03, 0.001), 0, 0.95);
    add(d, burst(0.08, 'bp', R(900, 1500), 0.7, 0.01, 0.0004), 0, 0.5); add(d, burst(0.12, 'hp', 3000, 0.7, 0.02, 0.001), N(0.003), 0.2);
    return room(d, [[0.02, 0.1, 1800]], 0.15, 0.08, 900, 0.01);
  };

  G.n_hit_glass = () => { const d = buf(0.6); clang(d, 0, { f0: R(1300, 1800), tau: R(0.022, 0.034), g: 1, tick: 0.5, body: 0 }); return d; };

  G.n_hit_bone = () => {
    const d = buf(0.3);
    crack(d, 0, R(1400, 2000), 0.004, 0.9); crack(d, N(R(0.006, 0.012)), R(900, 1500), 0.005, 0.6);
    add(d, thump(0.06, R(150, 190), 100, 0.009), 0, 0.5); add(d, burst(0.1, 'lp', 600, 0.7, 0.018, 0.001), 0, 0.6);
    return d;
  };

  G.n_break_metal = () => {   // lamiera che cede: colpo, poi pezzi che sbattono e rotolano
    const d = buf(1.4); clang(d, 0, { f0: R(220, 320), tau: 0.075, g: 1 });
    for (let k = 0; k < 5; k++) { const t0 = R(0.04, 0.55); clang(d, N(t0), { f0: R(260, 900), tau: R(0.03, 0.06), g: R(0.25, 0.55) * Math.exp(-t0 / 0.45) }); }
    poisson(45, 0.7, (t) => click(d, N(0.03 + t), R(1800, 5200), R(0.0012, 0.004), R(0.08, 0.3) * Math.exp(-t / 0.3)));
    return room(d, [[0.03, 0.18, 4000], [0.09, 0.1, 2500]], 0.4, 0.2, 2000, 0.03);
  };

  G.n_break_stone = () => {
    const d = buf(1.3); add(d, thump(0.4, 110, 42, 0.1), 0, 1.0); add(d, burst(0.15, 'bp', 700, 0.6, 0.03, 0.0008), 0, 0.7);
    add(d, burst(0.9, 'lp', (t) => lerp(2500, 500, t / 0.6), 0.7, 0.25, 0.01), 0, 0.5);
    poisson(55, 0.9, (t) => { crack(d, N(0.02 + t), R(300, 2200), R(0.004, 0.012), R(0.1, 0.5) * Math.exp(-t / 0.4)); });
    return room(d, [[0.04, 0.2, 1800]], 0.35, 0.2, 900, 0.04);
  };

  G.n_break_glass = () => {
    const d = buf(1.8); add(d, burst(0.04, 'hp', 2200, 0.7, 0.005, 0.0002), 0, 1.0); add(d, thump(0.15, 260, 150, 0.025), 0, 0.5);
    poisson(90, 1.4, (t) => clang(d, N(0.005 + t), { f0: R(1400, 3800), tau: R(0.02, 0.06), g: R(0.15, 0.6) * Math.exp(-t / 0.5), tick: 0.3, body: 0 }));
    add(d, burst(0.3, 'hp', 3500, 0.7, 0.06, 0.003), 0, 0.3);
    return room(d, [[0.03, 0.2, 5000], [0.09, 0.12, 3500]], 0.4, 0.15, 3000, 0.04);
  };

  G.n_break_bone = () => {
    const d = buf(0.7); crack(d, 0, 1700, 0.004, 1.0);
    for (let k = 0; k < 8; k++) { const t0 = k === 0 ? 0.006 : R(0.01, 0.22); crack(d, N(t0), R(700, 2600), R(0.003, 0.008), R(0.3, 0.8)); add(d, thump(0.06, R(160, 240), 100, 0.012), N(t0), R(0.15, 0.4)); }
    add(d, burst(0.3, 'bp', 900, 1.0, 0.06, 0.004), N(0.02), 0.3);
    return room(d, [[0.03, 0.15, 2500]], 0.25, 0.12, 1200, 0.02);
  };

  G.n_crate_hit = () => { const d = buf(0.35); wood(d, 0, {}); return room(d, [[0.018, 0.12, 2200]], 0.15, 0.08, 900, 0.015); };

  G.n_crate_break = () => {   // cassa di legno che si spacca: schianto, schegge che schioccano, assi che cadono e rimbalzano
    const d = buf(1.4);
    add(d, burst(0.05, 'hp', 700, 0.7, 0.012, 0.0002), 0, 1.0); add(d, burst(0.12, 'bp', 500, 0.6, 0.03, 0.0005), 0, 0.9); add(d, thump(0.25, 130, 58, 0.045), 0, 0.9);
    for (let k = 0; k < 4; k++) { const t0 = R(0, 0.05); crack(d, N(t0), R(1200, 3500), R(0.002, 0.005), R(0.5, 0.9)); }
    poisson(95, 0.28, (t) => crack(d, N(0.01 + t), R(1000, 4800), R(0.0015, 0.005), R(0.15, 0.7) * Math.exp(-t / 0.14)));   // schegge: fitto all'inizio, poi radi
    for (let k = 0; k < 7; k++) { const t0 = R(0.12, 0.85); wood(d, N(t0), { g: R(0.18, 0.5) * Math.exp(-t0 / 0.55), j: R(0.7, 1.5) }); }   // assi che cadono e rimbalzano
    return room(d, [[0.035, 0.18, 2400], [0.09, 0.1, 1500]], 0.3, 0.16, 1100, 0.03);
  };

  G.n_switch = () => {
    const d = buf(0.3);
    add(d, burst(0.14, 'bp', 1800, 0.6, 0.04, 0.012), 0, 0.3);
    clang(d, N(0.035), { f0: 600, tau: 0.02, g: 0.5, tick: 0.8, body: 0.6 }); clang(d, N(0.125), { f0: 680, tau: 0.02, g: 0.55, tick: 0.8, body: 0.6 });
    return room(d, [[0.02, 0.2, 2500]], 0.15, 0.1, 1400, 0.02);
  };

  G.n_hurt_player = () => {   // il giocatore incassa un colpo: "uh!" con la voce di un uomo + il tonfo sul busto
    const sec = R(0.26, 0.34), f0 = R(104, 130);
    const x = voice(sec, { f0: (t) => f0 * (1 - 0.22 * t / sec), jit: 0.025, form: (t) => [lerp(620, 520, t / sec), lerp(1100, 950, t / sec), 2500, 3500], noise: (t) => 0.4 * Math.exp(-t / 0.04) + 0.15, drive: 2, env: adsr(0.012, 0.06, 0.1), bw: [90, 110, 170, 230] });
    add(x, thump(0.2, 100, 60, 0.04), 0, 0.5); add(x, burst(0.08, 'bp', 700, 0.8, 0.02, 0.001), 0, 0.3);
    return room(x, [[0.02, 0.12, 2500]], 0.2, 0.1, 1200, 0.02);
  };

  G.n_pickup_med = () => {   // medikit: stoffa/garza, fialetta di vetro che tintinna
    const d = buf(1.0);
    add(d, burst(0.25, 'bp', 2400, 0.5, 0.07, 0.04), 0, 0.3); add(d, burst(0.05, 'bp', 900, 0.8, 0.01, 0.0005), N(0.02), 0.3);
    clang(d, N(0.19), { f0: 1500, tau: 0.03, g: 0.5, tick: 0.4, body: 0 }); clang(d, N(0.33), { f0: 1900, tau: 0.035, g: 0.55, tick: 0.4, body: 0 });
    return room(d, [[0.03, 0.15, 4000]], 0.4, 0.2, 2500, 0.03);
  };

  G.n_pickup_ammo = () => {   // caricatore e proiettili d'ottone che tintinnano
    const d = buf(0.7); clang(d, 0, { f0: 420, tau: 0.03, g: 0.8, tick: 1, body: 0.9 });
    for (let k = 0; k < 9; k++) clang(d, N(R(0.04, 0.32)), { f0: R(1500, 2800), tau: R(0.015, 0.035), g: R(0.12, 0.35), tick: 0.5, body: 0 });
    return room(d, [[0.02, 0.15, 4000]], 0.3, 0.15, 2500, 0.02);
  };

  G.n_pickup_weapon = () => {   // arma raccolta: peso di acciaio, cinghia, sicura che scatta due volte
    const d = buf(0.9); add(d, thump(0.2, 130, 70, 0.04), 0, 0.5); clang(d, 0, { f0: 300, tau: 0.045, g: 0.7 });
    add(d, burst(0.25, 'bp', 2000, 0.6, 0.06, 0.02), N(0.04), 0.22);
    clang(d, N(0.3), { f0: 700, tau: 0.02, g: 0.55, tick: 1, body: 0.7 }); clang(d, N(0.4), { f0: 800, tau: 0.02, g: 0.6, tick: 1, body: 0.7 });
    return room(d, [[0.03, 0.15, 3000]], 0.4, 0.2, 1800, 0.03);
  };

  G.n_pickup_armor = () => {   // armatura: placche che sbattono, fibbie, cuoio
    const d = buf(1.0); clang(d, 0, { f0: R(240, 320), tau: 0.06, g: 0.9 });
    add(d, burst(0.3, 'bp', 1400, 0.5, 0.1, 0.03), N(0.02), 0.3);
    for (let k = 0; k < 4; k++) clang(d, N(R(0.08, 0.38)), { f0: R(900, 1700), tau: R(0.02, 0.05), g: R(0.1, 0.3), tick: 0.6, body: 0 });
    return room(d, [[0.03, 0.18, 3000]], 0.4, 0.2, 1800, 0.03);
  };

  G.n_armor_break = () => {   // l'armatura cede: crepa del metallo e frammenti che schizzano e rimbalzano sulla pietra
    const d = buf(1.5);
    add(d, burst(0.05, 'hp', 1800, 0.7, 0.006, 0.0003), 0, 1.0); add(d, thump(0.3, 150, 60, 0.07), 0, 0.8); clang(d, 0, { f0: 210, tau: 0.09, g: 1 }); clang(d, N(0.03), { f0: 340, tau: 0.06, g: 0.7 });
    poisson(40, 1.0, (t) => clang(d, N(0.05 + t), { f0: R(700, 2600), tau: R(0.02, 0.07), g: R(0.12, 0.45) * Math.exp(-t / 0.35), tick: 0.5, body: 0.2 }));
    return room(d, [[0.03, 0.2, 3500], [0.09, 0.12, 2500]], 0.5, 0.25, 2000, 0.04);
  };

  G.n_chest_open = () => {   // forziere: scatto del chiavistello, cardini di legno che cigolano, coperchio che batte
    const d = buf(1.3);
    clang(d, 0, { f0: 520, tau: 0.02, g: 0.55, tick: 1, body: 0.8 });
    const cr = burst(0.8, 'bp', (t) => lerp(240, 520, Math.sin(Math.PI * t / 0.8)) * (1 + 0.04 * Math.sin(TAU * 7 * t)), 22, 0.5, 0.06);
    for (let i = 0; i < cr.length; i++) { const t = i / SR; cr[i] *= 0.6 + 0.4 * Math.sin(TAU * 31 * t + 4 * Math.sin(TAU * 3 * t)); } norm(cr, 0.55); add(d, cr, N(0.06), 1.0);
    add(d, burst(0.8, 'bp', 1200, 1.2, 0.3, 0.05), N(0.06), 0.1);
    wood(d, N(0.88), { g: 0.8, j: 0.75 }); add(d, thump(0.3, 95, 52, 0.06), N(0.88), 0.5);
    return room(d, [[0.03, 0.15, 2500]], 0.3, 0.15, 1300, 0.025);
  };

  G.n_key = () => {   // mazzo di chiavi che tintinna
    const d = buf(0.9); for (let k = 0; k < 7; k++) clang(d, N(k === 0 ? 0 : R(0.02, 0.3)), { f0: R(1300, 2300), tau: R(0.02, 0.04), g: R(0.25, 0.6), tick: 0.6, body: 0 });
    return room(d, [[0.03, 0.15, 4000]], 0.4, 0.2, 2500, 0.03);
  };

  G.n_key_whoosh = () => { const d = buf(0.5); add(d, burst(0.45, 'bp', (t) => (t < 0.15 ? lerp(500, 2200, t / 0.15) : lerp(2200, 900, (t - 0.15) / 0.3)), 0.8, 0.08, 0.1), 0, 0.7); clang(d, N(0.02), { f0: 1900, tau: 0.02, g: 0.2, tick: 0.5, body: 0 }); return d; };

  G.n_key_insert = () => { const d = buf(0.3); add(d, burst(0.1, 'bp', 2500, 1.5, 0.035, 0.02), 0, 0.3); clang(d, N(0.09), { f0: 900, tau: 0.025, g: 0.7, tick: 1, body: 0.7 }); return room(d, [[0.02, 0.1, 3000]], 0.15, 0.08, 1800, 0.01); };

  G.n_key_turn = () => {   // chiave nella serratura: cricchetto a scatti e poi il chiavistello
    const d = buf(0.5); for (let k = 0; k < 4; k++) clang(d, N(0.05 * k), { f0: R(700, 950), tau: 0.012, g: 0.5, tick: 1, body: 0.5 });
    clang(d, N(0.24), { f0: 190, tau: 0.045, g: 0.9, tick: 0.8, body: 1 }); add(d, thump(0.12, 200, 90, 0.03), N(0.24), 0.4);
    return room(d, [[0.02, 0.12, 2500]], 0.2, 0.1, 1500, 0.015);
  };

  G.n_lock_open = () => {   // serratura pesante che si sblocca: colpo sordo di ferro, chiavistello che scorre
    const d = buf(1.0); add(d, thump(0.3, 150, 70, 0.06), 0, 0.9); clang(d, 0, { f0: 150, tau: 0.07, g: 0.9 });
    add(d, burst(0.35, 'bp', (t) => lerp(700, 1800, t / 0.35), 2, 0.12, 0.02), N(0.07), 0.3);
    return room(d, [[0.03, 0.18, 2500], [0.08, 0.1, 1600]], 0.4, 0.2, 1200, 0.03);
  };

  G.n_lock_fall = () => {   // il lucchetto cade: rimbalza sulla pietra sempre piu vicino
    const d = buf(1.0); let t0 = 0, g = 0.9, dt = 0.22;
    for (let k = 0; k < 5; k++) { clang(d, N(t0), { f0: R(520, 640), tau: 0.03, g: g * 0.8, tick: 1, body: 0.9 }); add(d, thump(0.08, 160, 80, 0.015), N(t0), g * 0.3); t0 += dt; dt *= 0.62; g *= 0.55; }
    return room(d, [[0.02, 0.14, 3000]], 0.3, 0.14, 1500, 0.02);
  };

  G.n_door_rumble = () => {   // porta di pietra che scorre sul pavimento: rimbombo profondo, sfregamento a scatti, sassolini che cadono
    const sec = 3.2, d = buf(sec), n = d.length;
    const rm = lp1(brown(n), 130), gr = filt(pink(n), 'bp', (t) => lerp(220, 480, t / sec) * (1 + 0.1 * Math.sin(TAU * 2 * t)), 1.1), mod = wander(n, 3.2, 0.25, 1), mod2 = wander(n, 9, 0.5, 1);
    for (let i = 0; i < n; i++) { const t = i / SR, e = clamp(t / 0.35, 0, 1) * clamp((sec - t) / 0.7, 0, 1); d[i] = (rm[i] * 5.5 + gr[i] * 2.2 * mod[i] * mod2[i]) * e; }
    add(d, filt(white(n), 'hp', 2500, 0.7).map((v, i) => v * 0.05 * mod[i] * clamp(i / SR / 0.4, 0, 1) * clamp((sec - i / SR) / 0.7, 0, 1)), 0, 1);
    poisson(5, sec - 0.5, (t) => { crack(d, N(t), R(250, 1500), R(0.006, 0.015), R(0.12, 0.45)); add(d, thump(0.1, R(100, 200), 70, 0.02), N(t), R(0.1, 0.3)); });
    return room(d, [[0.06, 0.1, 900]], 0.3, 0.2, 500, 0.02);
  };

  G.l1_step_demon = () => {
    const d = buf(0.6), j = R(0.88, 1.12);
    add(d, thump(0.3, 78 * j, 40, 0.06), 0, 0.95); add(d, burst(0.25, 'lp', 650, 0.7, 0.06, 0.002), 0, 0.85);
    for (let k = 0; k < 3; k++) { const t0 = R(0.004, 0.07); crack(d, N(t0), R(2200, 4500), R(0.002, 0.005), R(0.25, 0.55)); add(d, burst(0.06, 'bp', 1800, 1.0, 0.012, 0.002), N(t0), 0.12); }
    add(d, burst(0.15, 'bp', (t) => lerp(900, 300, t / 0.12), 1.2, 0.035, 0.004), N(0.012), 0.3);
    return room(d, [[0.03, 0.15, 1500], [0.08, 0.09, 900]], 0.3, 0.15, 700, 0.025);
  };

  G.l1_demon_idle = (vi) => {
    const v = (vi | 0) % 3;
    if (v === 0) {
      const sec = R(1.6, 2.1), mid = R(0.4, 0.6);
      const x = beast(sec, { f0: (t) => lerp(92, 58, t / sec) + (t < 0.25 ? 14 * (1 - t / 0.25) : 0), chaos: (t) => 0.25 + 0.35 * clamp(t / sec, 0, 1), jit: 0.07, gravel: 0.45, gravelHz: R(35, 60), noise: (t) => 0.22 + 0.3 * Math.exp(-Math.abs(t - mid) / 0.25),
        form: (t) => jaw(0.18 + 0.35 * Math.sin(Math.PI * clamp((t - 0.15) / (sec - 0.3), 0, 1))), drive: 1.8, bw: [140, 190, 280, 380],
        env: (t) => Math.min(1, t / 0.18) * Math.exp(-Math.max(0, t - 0.7) / 0.7) * clamp((sec - t) / 0.2, 0, 1) });
      add(x, breath(1.0, { f: (t) => lerp(900, 2600, t / 1.0), env: (t) => Math.sin(Math.PI * clamp(t / 1.0, 0, 1)) * 0.28 }), N(0.5), 1);
      crack(x, N(R(0.05, 0.3)), 2400, 0.004, 0.12);
      return room(x, [[0.05, 0.22, 1500], [0.13, 0.14, 900]], 0.7, 0.32, 800, 0.06);
    }
    if (v === 1) {
      const x = buf(1.9), nch = 4 + Math.floor(RND() * 3); let t0 = R(0.05, 0.15), f = R(1250, 1700);
      for (let k = 0; k < nch; k++) {
        const L = R(0.07, 0.115), f1 = f, f2 = f * R(0.5, 0.62), a = Math.exp(-k * 0.18) * R(0.85, 1);
        const c = screech(L, { f: (t) => lerp(f1, f2, Math.pow(t / L, 0.8)), vd: 0.05, vf: R(35, 55), peaks: [[1500, 700, 1], [3200, 900, 0.7]], noise: () => 0.18, noiseF: 2500, env: (t) => Math.sin(Math.PI * clamp(t / L, 0, 1)) ** 0.6 });
        add(x, c, N(t0), a); t0 += L + R(0.05, 0.11); f *= R(0.93, 1.02);
      }
      add(x, beast(1.2, { f0: () => 80, chaos: () => 0.5, jit: 0.1, gravel: 0.5, noise: () => 0.3, form: () => jaw(0.35), drive: 1.6, env: (t) => 0.4 * Math.sin(Math.PI * clamp((t - 0.1) / 0.9, 0, 1)) }), N(0.1), 0.35);
      add(x, breath(0.5, { f: () => 2400, env: (t) => Math.exp(-t / 0.2) * 0.2 }), N(t0), 1);
      return room(x, [[0.04, 0.2, 2400], [0.11, 0.13, 1500]], 0.6, 0.28, 1200, 0.05);
    }
    const sec = R(1.5, 1.9);
    const x = breath(sec, { f: (t) => lerp(2000, 3600, Math.sin(Math.PI * t / sec)), q: 0.9, lp: 4800, env: (t) => Math.min(1, t / 0.2) * clamp((sec - t) / 0.45, 0, 1) * 0.8, flutter: 9, flutD: 0.35 });
    add(x, beast(sec, { f0: (t) => lerp(70, 55, t / sec), chaos: () => 0.5, jit: 0.1, gravel: 0.5, noise: () => 0.25, form: () => jaw(0.12), drive: 1.6, env: (t) => 0.5 * Math.min(1, t / 0.4) * clamp((sec - t) / 0.4, 0, 1) }), 0, 0.7);
    return room(x, [[0.05, 0.2, 2000], [0.12, 0.12, 1200]], 0.5, 0.25, 1000, 0.04);
  };

  G.l1_demon_hurt = (vi) => {
    const v = (vi | 0) % 3;
    if (v === 0) {
      const sec = R(0.95, 1.2), top = R(150, 190);
      const x = beast(sec, { f0: (t) => (t < 0.12 ? lerp(top, top * 0.62, t / 0.12) : lerp(top * 0.62, 66, Math.pow((t - 0.12) / (sec - 0.12), 0.7))), chaos: (t) => 0.2 + 0.4 * clamp(t / sec, 0, 1), jit: 0.06, gravel: 0.5, gravelHz: R(40, 70), noise: (t) => 0.35, vib: 6,
        form: (t) => jaw(0.95 - 0.5 * clamp((t - 0.2) / (sec - 0.2), 0, 1)), drive: 2.2, bw: [170, 230, 330, 450], env: (t) => Math.min(1, t / 0.012) * Math.exp(-Math.max(0, t - 0.25) / 0.45) * clamp((sec - t) / 0.15, 0, 1) });
      add(x, screech(sec * 0.8, { f: (t) => lerp(950, 1500, Math.sin(Math.PI * t / (sec * 0.8))) * (1 - 0.3 * t / sec), vd: 0.04, vf: 48, peaks: [[1700, 800, 1], [3300, 1000, 0.6]], noise: () => 0.3, env: (t) => 0.28 * Math.sin(Math.PI * clamp(t / (sec * 0.8), 0, 1)) }), N(0.03), 1);
      add(x, burst(0.12, 'lp', 1600, 0.8, 0.02, 0.002), 0, 0.2);
      add(x, beast(sec, { f0: (t) => lerp(64, 46, t / sec), chaos: () => 0.6, jit: 0.1, gravel: 0.6, noise: () => 0.15, form: () => jaw(0.1), chest: 120, drive: 1.5, env: (t) => Math.min(1, t / 0.05) * Math.exp(-t / 0.55) * clamp((sec - t) / 0.2, 0, 1) }), 0, 0.5);   // strato grave: rombo da rettile gigante
      return room(x, [[0.04, 0.22, 1900], [0.1, 0.14, 1200]], 0.6, 0.28, 900, 0.05);
    }
    if (v === 1) {
      const sec = R(0.75, 0.95), pk = R(2200, 2700);
      const x = screech(sec, { f: (t) => (t < 0.1 ? lerp(850, pk, t / 0.1) : lerp(pk, 950, Math.pow((t - 0.1) / (sec - 0.1), 0.85))), vd: 0.06, vf: R(34, 46), peaks: [[1900, 800, 1], [3500, 1100, 0.8]], noise: (t) => 0.3, noiseF: 3000, env: (t) => Math.min(1, t / 0.012) * Math.exp(-Math.max(0, t - 0.3) / 0.3) * clamp((sec - t) / 0.1, 0, 1) });
      add(x, beast(sec, { f0: (t) => lerp(120, 78, t / sec), chaos: () => 0.4, jit: 0.07, gravel: 0.5, noise: () => 0.4, form: () => jaw(0.8), drive: 2, env: (t) => 0.5 * Math.min(1, t / 0.01) * Math.exp(-Math.max(0, t - 0.15) / 0.3) }), 0, 0.55);
      return room(x, [[0.04, 0.22, 2400], [0.1, 0.14, 1500]], 0.55, 0.26, 1100, 0.05);
    }
    const sec = R(0.6, 0.78);
    const x = beast(sec, { f0: (t) => lerp(72, 96, Math.sin(Math.PI * t / sec)), chaos: () => 0.55, jit: 0.1, gravel: 0.6, gravelHz: R(26, 40), noise: (t) => 0.5, form: (t) => jaw(0.25 + 0.6 * Math.sin(Math.PI * t / sec)), drive: 2.4, bw: [160, 220, 320, 440], env: (t) => Math.min(1, t / 0.02) * clamp((sec - t) / 0.1, 0, 1) });
    add(x, breath(0.3, { f: (t) => lerp(1700, 700, t / 0.25), env: (t) => Math.exp(-t / 0.08) * 0.6, lp: 3200 }), N(sec - 0.16), 1);   // sbuffo finale
    return room(x, [[0.04, 0.22, 1700], [0.1, 0.14, 1100]], 0.5, 0.24, 900, 0.05);
  };

  G.l1_demon_death = () => {
    const sec = 2.7;
    const x = beast(sec, { f0: (t) => (t < 0.7 ? lerp(150, 88, t / 0.7) : lerp(88, 38, Math.pow((t - 0.7) / 1.6, 0.8))), chaos: (t) => 0.2 + 0.6 * clamp(t / 1.8, 0, 1), jit: 0.08, gravel: 0.5, noise: (t) => 0.3 + 0.35 * clamp((t - 0.8) / 1.2, 0, 1), vib: 4.5,
      form: (t) => jaw(clamp(0.9 - 0.8 * (t / 2.0), 0.08, 1)), drive: 2.0, bw: [160, 220, 320, 440], env: (t) => Math.min(1, t / 0.015) * Math.exp(-Math.max(0, t - 0.4) / 0.85) * clamp((sec - t) / 0.3, 0, 1) });
    add(x, screech(0.6, { f: (t) => lerp(1250, 720, t / 0.6), vd: 0.05, vf: 40, peaks: [[1500, 700, 1], [3000, 900, 0.5]], noise: () => 0.3, env: (t) => 0.3 * Math.sin(Math.PI * clamp(t / 0.6, 0, 1)) }), 0, 1);
    const gu = burst(1.3, 'bp', (t) => lerp(600, 280, t / 1.3), 2.2, 0.55, 0.2); norm(gu, 0.7);   // gorgoglio: banda stretta modulata a 9-14 Hz (liquido nel petto)
    for (let i = 0; i < gu.length; i++) { const t = i / SR; gu[i] *= 0.45 + 0.55 * Math.sin(TAU * lerp(9, 14, t / 1.3) * t + 2.5 * Math.sin(TAU * 1.1 * t)); }
    add(x, gu, N(0.9), 0.38);
    add(x, breath(1.1, { f: (t) => lerp(1500, 550, t / 1.1), lp: 2600, env: (t) => Math.sin(Math.PI * clamp(t / 1.1, 0, 1)) * 0.34, flutter: 5, flutD: 0.6 }), N(1.15), 1);
    add(x, breath(0.6, { f: (t) => lerp(1200, 250, t / 0.6), lp: 2000, env: (t) => Math.exp(-t / 0.25) * 0.28 }), N(2.05), 1);
    add(x, beast(1.8, { f0: (t) => lerp(60, 34, t / 1.8), chaos: () => 0.6, jit: 0.1, gravel: 0.6, noise: () => 0.15, form: () => jaw(0.1), chest: 110, drive: 1.5, env: (t) => Math.min(1, t / 0.1) * Math.exp(-t / 0.8) * clamp((1.8 - t) / 0.25, 0, 1) }), 0, 0.45);   // strato grave
    add(x, thump(0.4, 66, 30, 0.1), N(0.6), 0.7); add(x, burst(0.2, 'lp', 450, 0.7, 0.06, 0.002), N(0.6), 0.45);
    add(x, thump(0.3, 58, 30, 0.07), N(1.65), 0.35);
    return room(x, [[0.05, 0.22, 1500], [0.13, 0.14, 950]], 0.9, 0.38, 750, 0.06);
  };

  G.l1_summon = () => {
    const sec = 2.3;
    const x = beast(sec, { f0: (t) => (t < 1.1 ? lerp(48, 98, Math.pow(t / 1.1, 0.8)) : lerp(98, 52, (t - 1.1) / (sec - 1.1))), chaos: () => 0.4, jit: 0.05, gravel: 0.45, noise: () => 0.25, vib: 4.2,
      form: (t) => jaw(0.2 + 0.7 * Math.sin(Math.PI * clamp(t / sec, 0, 1))), drive: 1.9, bw: [150, 210, 300, 420], env: (t) => Math.pow(Math.min(1, t / 0.9), 1.4) * clamp((sec - t) / 0.5, 0, 1) });
    add(x, screech(0.7, { f: (t) => lerp(900, 1700, Math.sin(Math.PI * t / 0.7)), vd: 0.05, vf: 38, peaks: [[1700, 800, 1], [3300, 1000, 0.6]], noise: () => 0.25, env: (t) => 0.32 * Math.sin(Math.PI * clamp(t / 0.7, 0, 1)) }), N(1.0), 1);
    add(x, thump(0.8, 58, 26, 0.25), N(1.2), 0.5);
    return room(x, [[0.06, 0.24, 1700], [0.15, 0.16, 1100], [0.3, 0.1, 800]], 1.0, 0.45, 800, 0.08);
  };

  function flame(sec, o) {
    const L = N(sec), n = L + N(0.7), x = new Float32Array(n);
    const g1 = gust(n, o.gustHz, o.gustD), g2 = gust(n, o.gustHz * 2.4, o.gustD * 0.85), fl = flutter(n, o.flutR, o.flutD);
    const low = rmsNorm(lp1(brown(n), o.lowFc)), body = rmsNorm(filt(pink(n), 'bp', o.bodyF, 0.45));
    for (let i = 0; i < n; i++) x[i] = (low[i] * o.low * g1[i] + body[i] * o.body * g2[i]) * fl[i];
    poisson(o.tick, sec + 0.7, (t) => click(x, N(t), R(1500, 5200), R(0.0007, 0.0022), Math.pow(RND(), 2.2) * o.tickA + 0.02));   // tick secchi
    poisson(o.snap, sec + 0.7, (t) => crack(x, N(t), R(900, 2600), R(0.003, 0.008), (0.3 + RND() * 0.7) * o.snapA));      // schiocchi di legno
    poisson(o.pop, sec + 0.7, (t) => { const a = (0.4 + RND() * 0.6) * o.popA; add(x, thump(0.09, R(140, 320), R(70, 120), R(0.012, 0.03)), N(t), a); add(x, burst(0.05, 'lp', 900, 0.7, 0.01, 0.0006), N(t), a * 0.6); });   // pop di resina
    if (o.spit) poisson(o.spit, sec + 0.7, (t) => add(x, burst(0.05, 'bp', R(3000, 6000), 0.8, 0.012, 0.002), N(t), R(0.05, 0.2) * o.spitA));
    return loopify(x, L);
  }


  G.l1_loop_torch = () => flame(4.0, { gustHz: 1.4, gustD: 1.0, flutR: 9, flutD: 0.45, lowFc: 260, low: 0.9, body: 0.6, bodyF: 560, tick: 7, tickA: 1.2, snap: 1.2, snapA: 1.6, pop: 0.45, popA: 1.7, spit: 1.5, spitA: 0.6 });

  G.l1_loop_brazier = () => flame(4.0, { gustHz: 1.0, gustD: 0.95, flutR: 6, flutD: 0.4, lowFc: 150, low: 1.2, body: 0.38, bodyF: 380, tick: 10, tickA: 1.3, snap: 1.8, snapA: 1.9, pop: 0.8, popA: 2.0, spit: 2, spitA: 0.6 });

  G.l1_loop_candle = () => flame(4.0, { gustHz: 0.9, gustD: 1.1, flutR: 5, flutD: 0.5, lowFc: 220, low: 0.12, body: 0.22, bodyF: 1400, tick: 1.1, tickA: 0.8, snap: 0.15, snapA: 0.8, pop: 0.0001, popA: 0, spit: 0.5, spitA: 0.4 });

  G.l1_loop_fire = () => flame(3.6, { gustHz: 2.2, gustD: 0.8, flutR: 12, flutD: 0.5, lowFc: 260, low: 1.1, body: 0.6, bodyF: 850, tick: 14, tickA: 1.2, snap: 3, snapA: 1.7, pop: 1.2, popA: 1.8, spit: 3, spitA: 0.7 });

  // ======================================================== ARMI: ogni arma ha la sua firma sonora
  // Dalla ricerca: un colpo e fatto di meccanica, corpo, "pugno" basso e CODA; il carattere sta soprattutto nella coda e nel bilanciamento tra le bande.
  // Qui: PISTOLA = schiocco secco e brillante, poco basso, coda corta e sottile; MITRA = corpo medio-grave a "TAK" con pugno basso, otturatore a ciclo rapido,
  // coda minima (si sovrappone nelle raffiche); FUCILE A POMPA = vampata larga e scura, boato lunghissimo, pallini che crepitano, rumore della pompa;
  // RAZZI = "thoomp" di lancio + motore che ruggisce; PLASMA = carica elettrica e scarica ad arco.
  G.n_shot_pistol = () => {
    const d = buf(0.5), j = R(0.94, 1.06);
    add(d, burst(0.05, 'hp', 2300 * j, 0.7, 0.003, 0.00012), 0, 1.0);
    add(d, burst(0.12, 'bp', 1800 * j, 0.7, 0.008, 0.0003), 0, 0.85);
    add(d, burst(0.15, 'lp', (t) => lerp(2200, 600, t / 0.04), 0.7, 0.012, 0.0004), 0, 0.5);
    add(d, thump(0.1, 240 * j, 130, 0.018), 0, 0.22);
    clang(d, N(0.011), { f0: 820, tau: 0.012, g: 0.2, tick: 0.9, body: 0.4 }); clang(d, N(0.07), { f0: 700, tau: 0.012, g: 0.15, tick: 0.9, body: 0.3 });   // carrello che scatta
    return room(sat(d, 1.9), [[0.010, 0.28, 4500], [0.024, 0.19, 3500], [0.05, 0.12, 2600]], 0.3, 0.06, 2600, 0.04);
  };
  G.n_shot_shotgun = () => {
    const d = buf(0.9), j = R(0.93, 1.07);
    add(d, burst(0.1, 'lp', 1400, 0.7, 0.016, 0.0006), 0, 1.0);
    add(d, burst(0.3, 'lp', (t) => lerp(1000, 160, t / 0.25), 0.7, 0.12, 0.001), 0, 1.0);
    add(d, burst(0.6, 'lp', 650, 0.7, 0.16, 0.002), 0, 0.9); add(d, thump(0.8, 92 * j, 32, 0.15), 0, 0.8); add(d, thump(0.3, 160 * j, 70, 0.04), 0, 0.35);
    for (let k = 0; k < 8; k++) crack(d, N(R(0.004, 0.03)), R(1500, 4500), R(0.002, 0.005), R(0.1, 0.3));   // i pallini
    const x = sat(d, 2.4), m = buf(1.4);
    for (const [t0, g] of [[0.52, 1.0], [0.7, 0.9]]) { clang(m, N(t0), { f0: 240 * R(0.95, 1.05), tau: 0.04, g: 0.6 * g, tick: 0.7, body: 1.0 }); add(m, burst(0.1, 'bp', 1500, 0.7, 0.03, 0.002), N(t0 - 0.03), 0.18 * g); }   // pompa: indietro e avanti
    crack(m, N(R(0.86, 0.95)), 1800, 0.006, 0.08);   // bossolo di plastica
    const y = room(x, [[0.02, 0.5, 2200], [0.045, 0.38, 1600], [0.09, 0.28, 1100], [0.16, 0.2, 800], [0.26, 0.14, 600], [0.38, 0.09, 500]], 1.2, 0.42, 800, 0.2);
    const out = new Float32Array(Math.max(y.length, m.length)); out.set(y); add(out, m, 0, 0.5); return out;
  };
  G.n_shot_rifle = () => {
    const d = buf(0.3), j = R(0.94, 1.06);
    add(d, burst(0.04, 'hp', 1900 * j, 0.7, 0.0028, 0.0001), 0, 0.9);
    add(d, burst(0.14, 'bp', 1100 * j, 0.6, 0.014, 0.0004), 0, 1.0);
    add(d, burst(0.2, 'lp', (t) => lerp(1100, 280, t / 0.07), 0.7, 0.03, 0.0006), 0, 0.9);
    add(d, thump(0.12, 170 * j, 85, 0.02), 0, 0.4); add(d, burst(0.1, 'lp', 700, 0.7, 0.02, 0.0008), 0, 0.7);
    clang(d, N(0.018), { f0: 560, tau: 0.014, g: 0.34, tick: 0.8, body: 0.7 }); clang(d, N(0.052), { f0: 460, tau: 0.014, g: 0.28, tick: 0.8, body: 0.7 });   // otturatore a ciclo rapido
    return room(sat(d, 2.1), [[0.013, 0.28, 2800], [0.03, 0.2, 2000], [0.06, 0.12, 1500]], 0.22, 0.07, 1700, 0.05);
  };
  G.n_rocket = () => {
    const d = buf(2.4);
    add(d, thump(0.5, 72, 36, 0.09), 0, 1.0); add(d, burst(0.2, 'lp', 700, 0.7, 0.04, 0.001), 0, 0.8); add(d, burst(0.03, 'hp', 1500, 0.7, 0.004, 0.0002), 0, 0.4);   // "thoomp" di lancio
    const w = filt(burst(2.2, 'bp', (t) => (t < 0.3 ? lerp(350, 2200, t / 0.3) : lerp(2200, 650, (t - 0.3) / 1.8)), 0.5, 0.7, 0.12), 'lp', 4800, 0.7), tb = wander(w.length, 14, 0.45, 1);
    for (let i = 0; i < w.length; i++) w[i] *= tb[i];
    add(d, w, N(0.02), 0.9); add(d, burst(2.0, 'lp', 380, 0.7, 0.8, 0.1), N(0.02), 0.6);   // motore che ruggisce e si allontana
    poisson(60, 1.3, (t) => click(d, N(0.03 + t), R(2500, 7000), R(0.0008, 0.003), R(0.08, 0.35) * Math.exp(-t / 0.6)));
    return room(sat(d, 1.3), [[0.03, 0.22, 2000], [0.09, 0.14, 1200], [0.2, 0.09, 800]], 0.6, 0.3, 900, 0.05);
  };
  G.n_magic_fire = () => {   // magia di fuoco: aria calda che sale, scintillio magico (armoniche con vibrato), crepitio e tonfo grave
    const d = buf(1.5);
    add(d, burst(1.3, 'bp', (t) => lerp(500, 2600, Math.min(1, t / 0.5)) * (1 - 0.3 * Math.max(0, (t - 0.8) / 0.5)), 0.8, 0.45, 0.2), 0, 0.8);
    let ph = 0; for (let i = 0; i < d.length; i++) { const t = i / SR, f = lerp(420, 1500, t / 0.6) * (1 + 0.012 * Math.sin(TAU * 6.5 * t)), e = Math.pow(Math.sin(Math.PI * clamp(t / 1.25, 0, 1)), 1.5); ph += TAU * f / SR; d[i] += (Math.sin(ph) + 0.4 * Math.sin(2 * ph + 0.5) + 0.2 * Math.sin(3 * ph + 1.1)) * e * 0.15; }
    add(d, thump(0.6, 90, 40, 0.15), 0, 0.7);
    poisson(55, 1.1, (t) => click(d, N(0.02 + t), R(2000, 6500), R(0.0008, 0.0025), R(0.1, 0.4) * Math.exp(-t / 0.55)));
    return room(sat(d, 1.2), [[0.03, 0.2, 2500], [0.08, 0.12, 1500]], 0.6, 0.3, 1100, 0.05);
  };
  G.n_throw_grenade = () => {   // granata: si sfila la spoletta (ping metallico), la leva schizza via, il braccio taglia l'aria
    const d = buf(0.7);
    clang(d, N(0.015), { f0: 1100, tau: 0.018, g: 0.5, tick: 0.9, body: 0 }); clang(d, N(0.2), { f0: 1500, tau: 0.015, g: 0.38, tick: 0.9, body: 0 });
    add(d, burst(0.1, 'bp', 1200, 0.7, 0.03, 0.01), N(0.03), 0.15);
    add(d, burst(0.4, 'bp', (t) => (t < 0.12 ? lerp(350, 1300, t / 0.12) : lerp(1300, 500, (t - 0.12) / 0.3)), 0.7, 0.09, 0.08), N(0.26), 0.7); add(d, thump(0.1, 90, 55, 0.02), N(0.25), 0.25);
    return room(d, [[0.03, 0.15, 2200]], 0.2, 0.1, 1200, 0.03);
  };
  G.n_throw_molotov = () => {   // molotov: il liquido sciabordio nella bottiglia, l'accendino che scatta, lo straccio che prende fuoco ("fuum"), il lancio
    const d = buf(0.9);
    const sl = burst(0.25, 'bp', 600, 0.6, 0.08, 0.03); for (let i = 0; i < sl.length; i++) sl[i] *= 0.6 + 0.4 * Math.sin(TAU * 9 * i / SR); add(d, sl, 0, 0.3);
    clang(d, N(0.1), { f0: 2800, tau: 0.01, g: 0.4, tick: 1, body: 0 });
    add(d, thump(0.3, 70, 38, 0.08), N(0.15), 0.7); add(d, burst(0.4, 'lp', (t) => lerp(1400, 500, t / 0.3), 0.7, 0.13, 0.01), N(0.15), 0.8);
    add(d, burst(0.4, 'bp', (t) => (t < 0.12 ? lerp(400, 1300, t / 0.12) : lerp(1300, 600, (t - 0.12) / 0.3)), 0.7, 0.09, 0.08), N(0.32), 0.6);
    poisson(30, 0.4, (t) => click(d, N(0.17 + t), R(2000, 5500), R(0.001, 0.003), R(0.08, 0.3) * Math.exp(-t / 0.2)));
    return room(d, [[0.03, 0.15, 2000]], 0.25, 0.12, 1100, 0.03);
  };
  G.n_plasma = () => {   // plasma: breve carica che sale, scarica ad arco con crepitio, tonfo di pressione
    const d = buf(0.9), f0 = R(2600, 3200); let ph = 0;
    for (let i = 0; i < N(0.07); i++) { const t = i / SR; ph += TAU * lerp(500, 3500, t / 0.07) / SR; d[i] += Math.sin(ph) * 0.35 * (t / 0.07); }   // carica
    const o = N(0.07); let p2 = 0, p3 = 0;
    for (let i = 0; o + i < d.length; i++) {
      const t = i / SR, f = 380 + (f0 - 380) * Math.exp(-t / 0.07), e = Math.exp(-t / 0.2) * Math.min(1, t / 0.001);
      p2 += TAU * f / SR; p3 += TAU * f * 1.51 / SR; d[o + i] += (Math.sin(p2 + 2.4 * Math.sin(p2 * 0.5)) * 0.5 + Math.sin(p3) * 0.22 + (RND() * 2 - 1) * 0.3) * e;
    }
    add(d, burst(0.5, 'hp', 3500, 0.7, 0.1, 0.001), o, 0.45); poisson(130, 0.4, (t) => click(d, o + N(t), R(3000, 8500), 0.0014, R(0.1, 0.5) * Math.exp(-t / 0.18))); add(d, thump(0.2, 130, 55, 0.05), o, 0.5);
    return room(sat(d, 1.3), [[0.025, 0.3, 4000], [0.06, 0.18, 2500]], 0.4, 0.18, 2000, 0.05);
  };
  // Lanciafiamme: introduzione di accensione ("fuum" + getto) seguita da un ruggito continuo di gas in pressione: rombo, soffio dei getti, pulsazioni e schiocchi.
  // I primi 0,45 s sono l'introduzione: il motore audio fa ripetere solo la parte dopo (vedi LOOP_INTRO).
  G.n_loop_flamer = () => {
    const INTRO = 0.45, L = N(1.8), n = L + N(0.5), x = new Float32Array(n);
    const g1 = gust(n, 3.2, 0.5), fl = flutter(n, 21, 0.35), low = rmsNorm(lp1(brown(n), 320)), body = rmsNorm(filt(pink(n), 'bp', 900, 0.5)), jet = rmsNorm(filt(pink(n), 'bp', 2400, 0.6));
    for (let i = 0; i < n; i++) x[i] = (low[i] * 1.2 + body[i] * 0.95 + jet[i] * 0.45) * g1[i] * fl[i];
    poisson(18, 2.3, (t) => click(x, N(t), R(1500, 5000), R(0.001, 0.003), Math.pow(RND(), 2) * 1.2 + 0.05));
    poisson(2.5, 2.3, (t) => crack(x, N(t), R(900, 2400), R(0.004, 0.009), R(0.4, 1.0)));
    const body2 = loopify(x, L), out = new Float32Array(N(INTRO) + L);
    const ig = new Float32Array(N(INTRO)); add(ig, thump(0.4, 75, 40, 0.09), 0, 0.9); add(ig, burst(0.4, 'lp', (t) => lerp(1800, 600, t / 0.3), 0.7, 0.12, 0.01), 0, 0.9); add(ig, burst(0.03, 'hp', 1500, 0.7, 0.004, 0.0002), 0, 0.4);
    rmsNorm(body2); for (let i = 0; i < body2.length; i++) body2[i] *= 0.35; for (let i = 0; i < ig.length; i++) { out[i] += ig[i] * 0.55; }
    for (let i = 0; i < body2.length; i++) { const t = i / SR; out[N(INTRO) + i] = body2[i]; if (i < N(0.08)) out[N(INTRO) + i] *= 0.5 + 0.5 * i / N(0.08); }
    for (let i = 0; i < N(INTRO); i++) { const t = i / SR, rise = clamp(t / 0.18, 0, 1); out[i] += body2[i % body2.length] * rise; }   // il ruggito sale durante l'accensione
    return out;
  };

  // ======================================================== PASSI DEL GIOCATORE: leggeri, come passi veri
  // Un passo vero = tacco che batte (peso + scatto del cuoio), punta che si appoggia poco dopo, un fruscio di stoffa e la risposta della superficie.
  // Dalla ricerca: il carattere viene dalla superficie e da piccole irregolarita; qui ogni passo e diverso (varianti + variazioni casuali) e a livello basso.
  function footfall(d, off, p) {
    const g = p.g || 1, h = p.hf * R(0.93, 1.08);
    add(d, burst(0.1, 'lp', p.hl * R(0.9, 1.1), 0.7, p.ht, 0.0008), off, p.ha * g);   // tacco: colpo sordo a banda larga (non una nota)
    add(d, thump(0.06, h, h * 0.7, 0.008), off, p.ha * 0.3 * g);
    add(d, burst(0.03, 'bp', p.tkF * R(0.9, 1.1), 0.9, 0.003, 0.0002), off, p.tkA * g);
    add(d, burst(0.1, 'bp', p.fF * R(0.9, 1.1), 0.8, p.fT, 0.002), off, p.fA * g);
    const dly = off + N(R(0.055, 0.085));
    add(d, burst(0.1, 'lp', p.toeF, 0.7, 0.018, 0.001), dly, p.toeA * g); add(d, thump(0.05, h, h * 0.7, 0.008), dly, p.toeA * 0.25 * g);
    add(d, burst(0.14, 'bp', 2000, 0.5, 0.05, 0.02), off + N(0.004), p.clA * g);
    if (p.grit && RND() < p.grit) add(d, burst(0.05, 'hp', 3500, 0.7, 0.01, 0.0003), off + N(R(0.005, 0.1)), R(0.03, 0.09));
  }
  G.n_step_p_stone = () => { const d = buf(0.36); footfall(d, 0, { hf: 130, hl: 480, ht: 0.016, ha: 0.95, tkF: 1900, tkA: 0.2, fF: 650, fT: 0.018, fA: 0.2, toeF: 1000, toeA: 0.28, clA: 0.045, grit: 0.5 }); return room(d, [[0.015, 0.07, 2000]], 0.14, 0.07, 800, 0.008); };
  G.n_step_p_concrete = () => { const d = buf(0.3); footfall(d, 0, { hf: 150, hl: 650, ht: 0.012, ha: 0.85, tkF: 2400, tkA: 0.25, fF: 900, fT: 0.012, fA: 0.2, toeF: 1300, toeA: 0.28, clA: 0.04, grit: 0.7 }); return room(d, [[0.012, 0.05, 2500]], 0.1, 0.05, 900, 0.005); };
  G.n_step_p_mud = () => {   // fango: il piede affonda con un "plop" e si stacca con un risucchio
    const d = buf(0.5), j = R(0.9, 1.1);
    add(d, thump(0.1, 100 * j, 60, 0.015), 0, 0.25); add(d, burst(0.25, 'lp', 450 * j, 0.7, 0.05, 0.004), 0, 0.85);
    const sq = burst(0.2, 'bp', (t) => lerp(280, 820, t / 0.16), 1.5, 0.06, 0.01); for (let i = 0; i < sq.length; i++) sq[i] *= 0.55 + 0.45 * Math.sin(TAU * R(26, 40) * i / SR); add(d, sq, N(0.02), 0.32);
    add(d, burst(0.1, 'lp', 700, 0.7, 0.02, 0.001), N(0.07), 0.22);
    const rl = burst(0.2, 'bp', (t) => lerp(760, 280, t / 0.15), 1.6, 0.05, 0.01); for (let i = 0; i < rl.length; i++) rl[i] *= 0.5 + 0.5 * Math.sin(TAU * R(30, 46) * i / SR); add(d, rl, N(R(0.14, 0.2)), 0.3);   // risucchio mentre si solleva il piede
    return room(d, [[0.02, 0.06, 1200]], 0.12, 0.07, 700, 0.006);
  };
  G.n_step_p_water = () => {   // acqua bassa: schizzo morbido e qualche goccia
    const d = buf(0.6);
    add(d, burst(0.3, 'bp', (t) => lerp(2200, 900, t / 0.2), 0.7, 0.07, 0.012), 0, 0.6); add(d, thump(0.12, 95, 55, 0.02), 0, 0.4); add(d, burst(0.1, 'lp', 700, 0.7, 0.025, 0.002), 0, 0.5);
    poisson(16, 0.4, (t) => click(d, N(0.04 + t), R(1800, 4200), R(0.001, 0.003), R(0.08, 0.3) * Math.exp(-t / 0.2)));
    add(d, burst(0.18, 'bp', (t) => lerp(1500, 600, t / 0.15), 0.8, 0.045, 0.01), N(R(0.12, 0.17)), 0.3);
    return room(d, [[0.02, 0.07, 1800]], 0.15, 0.08, 900, 0.008);
  };

  // ======================================================== LIVELLO 2 - GHOUL: voce umana ridotta a un'ombra, disperata e viscerale
  // Dalla ricerca sulle voci non-morte: tono basso e respirato, sibilo d'aria dai polmoni rovinati, vocal fry (gracchio), gargarismo (modulazione lenta), rotture di tono,
  // saliva e rantolo. Base: voce a formanti umani (vocali /a/ /o/ /u/), non una voce da bestia come i demoni.
  const hum = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u), 3400];
  const VA = [730, 1090, 2440], VO = [520, 840, 2400], VU = [330, 870, 2240], VI = [300, 2200, 2900];
  function wet(d, t0, n) { for (let k = 0; k < n; k++) add(d, burst(0.03, 'bp', R(900, 2400), 2, R(0.004, 0.009), 0.0004), N(t0 + R(0, 0.5)), R(0.04, 0.11)); }   // schiocchi di saliva
  G.l2_ghoul_idle = (vi) => {
    const v = (vi | 0) % 3;
    if (v === 0) {   // lamento lungo, esausto: la voce trema e a un certo punto si spezza
      const sec = R(1.9, 2.3), br = R(0.9, 1.3);
      const x = voice(sec, { f0: (t) => 132 * (1 - 0.2 * t / sec) * (1 + 0.04 * Math.sin(TAU * 6 * t)) * (t > br && t < br + 0.05 ? 1.28 : 1), jit: 0.05, fry: 0.3, form: (t) => hum(VO, VA, Math.sin(Math.PI * clamp(t / sec, 0, 1))),
        noise: (t) => 0.3 + 0.25 * Math.sin(TAU * 0.9 * t), drive: 1.7, env: (t) => Math.min(1, t / 0.3) * Math.exp(-Math.max(0, t - 0.9) / 0.7) * clamp((sec - t) / 0.3, 0, 1), bw: [110, 130, 190, 260] });
      add(x, breath(0.5, { f: (t) => lerp(700, 1700, t / 0.5), lp: 2600, env: (t) => Math.sin(Math.PI * clamp(t / 0.5, 0, 1)) * 0.22 }), 0, 1); wet(x, 0.2, 3);
      return room(x, [[0.04, 0.18, 1800], [0.1, 0.11, 1100]], 0.6, 0.28, 900, 0.05);
    }
    if (v === 1) {   // respiro affannoso e piccoli guaiti
      const x = buf(2.0);
      add(x, breath(0.5, { f: (t) => lerp(600, 2000, t / 0.5), lp: 3000, env: (t) => Math.sin(Math.PI * clamp(t / 0.5, 0, 1)) * 0.32, flutter: 11, flutD: 0.3 }), 0, 1);
      let t0 = 0.6; for (let k = 0; k < 3; k++) { const L = R(0.17, 0.26), f = R(200, 250); add(x, voice(L, { f0: (t) => f * (1 - 0.25 * t / L), jit: 0.06, form: (t) => hum(VI, VO, t / L), noise: () => 0.35, drive: 1.5, env: adsr(0.02, 0.05, 0.1), bw: [100, 120, 180, 250] }), N(t0), 0.8 * Math.exp(-k * 0.2)); t0 += L + R(0.14, 0.26); add(x, breath(0.2, { f: () => 1500, lp: 2400, env: (u) => Math.exp(-u / 0.08) * 0.18 }), N(t0 - 0.12), 1); }
      wet(x, 0.5, 4); return room(x, [[0.04, 0.18, 1800], [0.1, 0.11, 1100]], 0.6, 0.28, 900, 0.05);
    }
    const sec = R(1.4, 1.8);   // gemito gutturale con gargarismo
    const x = voice(sec, { f0: (t) => lerp(92, 74, t / sec) * (1 + 0.03 * Math.sin(TAU * 4 * t)), jit: 0.09, fry: 0.6, form: (t) => hum(VU, VO, clamp(t / sec * 1.2, 0, 1)), noise: () => 0.28, am: R(22, 30), amD: 0.45, drive: 1.9, env: (t) => Math.min(1, t / 0.2) * clamp((sec - t) / 0.35, 0, 1), bw: [110, 130, 190, 260] });
    wet(x, 0.1, 4); return room(x, [[0.04, 0.18, 1600], [0.1, 0.11, 1000]], 0.5, 0.25, 900, 0.04);
  };
  G.l2_ghoul_hurt = (vi) => {
    const v = (vi | 0) % 3;
    if (v === 0) {   // urlo disperato: attacco con rottura, sale e ricade
      const sec = R(0.9, 1.1), pk = R(300, 360);
      const x = voice(sec, { f0: (t) => (t < 0.1 ? lerp(170, pk, t / 0.1) : lerp(pk, 190, Math.pow((t - 0.1) / (sec - 0.1), 0.8))) * (1 + 0.05 * Math.sin(TAU * 7.5 * t)), jit: 0.07, fry: 0.15, form: (t) => hum(VA, VO, clamp(t / sec * 1.1, 0, 1)),
        noise: (t) => 0.45, drive: 2.5, env: (t) => Math.min(1, t / 0.01) * Math.exp(-Math.max(0, t - 0.3) / 0.35) * clamp((sec - t) / 0.12, 0, 1), bw: [120, 150, 210, 280] });
      add(x, breath(0.3, { f: () => 1400, lp: 3000, env: (u) => Math.exp(-u / 0.09) * 0.4 }), 0, 1); add(x, breath(0.4, { f: (u) => lerp(1600, 500, u / 0.35), lp: 2400, env: (u) => Math.exp(-u / 0.14) * 0.25 }), N(sec - 0.1), 1);
      return room(x, [[0.04, 0.2, 2000], [0.1, 0.12, 1200]], 0.5, 0.25, 1000, 0.05);
    }
    if (v === 1) {   // strido soffocato, acuto
      const sec = R(0.55, 0.7);
      const x = voice(sec, { f0: (t) => lerp(430, 600, Math.sin(Math.PI * clamp(t / sec, 0, 1))) * (1 + 0.06 * Math.sin(TAU * 11 * t)), jit: 0.08, form: (t) => hum(VI, VA, 0.6 + 0.4 * Math.sin(Math.PI * clamp(t / sec, 0, 1))), noise: () => 0.5, drive: 2.8, env: (t) => Math.min(1, t / 0.008) * Math.exp(-Math.max(0, t - 0.2) / 0.22) * clamp((sec - t) / 0.08, 0, 1), bw: [130, 170, 230, 300], lp: 5200 });
      add(x, burst(0.1, 'lp', 1800, 0.7, 0.02, 0.002), N(sec - 0.08), 0.3); return room(x, [[0.035, 0.18, 2400], [0.09, 0.1, 1500]], 0.4, 0.2, 1100, 0.04);
    }
    const x = buf(0.7);   // conato di vomito / tosse catarrosa
    add(x, voice(0.35, { f0: (t) => lerp(110, 80, t / 0.35), jit: 0.1, fry: 0.7, form: (t) => hum(VA, VU, t / 0.35), noise: () => 0.55, drive: 2.2, env: (t) => Math.min(1, t / 0.01) * Math.exp(-t / 0.13), bw: [130, 160, 220, 300] }), 0, 1);
    add(x, burst(0.3, 'bp', (t) => lerp(700, 300, t / 0.25), 1.8, 0.08, 0.01), N(0.18), 0.4); wet(x, 0.05, 5); return room(x, [[0.04, 0.18, 1600], [0.1, 0.1, 1000]], 0.4, 0.2, 900, 0.04);
  };
  G.l2_ghoul_death = () => {   // agonia: lamento che scende e si strozza, gorgoglio, respiro finale, il corpo che cede
    const sec = 2.6;
    const x = voice(sec, { f0: (t) => lerp(230, 96, Math.pow(t / 2.0, 0.8)) * (1 + 0.05 * Math.sin(TAU * 5.5 * t)) * (t > 0.55 && t < 0.6 ? 1.25 : 1) * (t > 1.2 && t < 1.25 ? 0.8 : 1), jit: 0.08, fry: 0.4, form: (t) => hum(VA, VU, clamp(t / 2.0, 0, 1)),
      noise: (t) => 0.3 + 0.4 * clamp((t - 0.8) / 1.2, 0, 1), drive: 2.1, env: (t) => Math.min(1, t / 0.02) * Math.exp(-Math.max(0, t - 0.5) / 0.75) * clamp((sec - t) / 0.3, 0, 1), bw: [120, 150, 210, 280] });
    const gu = burst(1.2, 'bp', (t) => lerp(560, 260, t / 1.2), 2.2, 0.5, 0.15); norm(gu, 0.7); for (let i = 0; i < gu.length; i++) { const t = i / SR; gu[i] *= 0.45 + 0.55 * Math.sin(TAU * lerp(9, 13, t / 1.2) * t + 2 * Math.sin(TAU * 1.2 * t)); } add(x, gu, N(0.9), 0.38);
    add(x, breath(0.9, { f: (t) => lerp(1500, 550, t / 0.9), lp: 2500, env: (t) => Math.sin(Math.PI * clamp(t / 0.9, 0, 1)) * 0.3, flutter: 5, flutD: 0.6 }), N(1.3), 1);
    add(x, breath(0.5, { f: (t) => lerp(1100, 250, t / 0.5), lp: 1900, env: (t) => Math.exp(-t / 0.2) * 0.26 }), N(2.1), 1);
    add(x, thump(0.3, 70, 38, 0.07), N(0.7), 0.4); wet(x, 0.3, 6);
    return room(x, [[0.04, 0.2, 1500], [0.11, 0.13, 950]], 0.8, 0.35, 800, 0.05);
  };
  G.l2_step_ghoul = () => {   // passo strascicato: la pianta bagnata che schiaccia, la gamba che si trascina sul cemento
    const d = buf(0.55), j = R(0.9, 1.1);
    add(d, thump(0.2, 90 * j, 50, 0.03), 0, 0.6); add(d, burst(0.15, 'lp', 800 * j, 0.7, 0.04, 0.002), 0, 0.7); add(d, burst(0.04, 'bp', 1600, 0.8, 0.006, 0.0003), 0, 0.3);
    const dr = burst(0.35, 'bp', (t) => lerp(900, 2400, t / 0.3), 0.9, 0.12, 0.03); for (let i = 0; i < dr.length; i++) dr[i] *= 0.45 + 0.55 * Math.abs(Math.sin(TAU * R(14, 24) * i / SR)); add(d, dr, N(0.05), 0.3);
    return room(d, [[0.02, 0.1, 1800]], 0.15, 0.08, 900, 0.01);
  };

  // ======================================================== LIVELLO 3 - STREGHE: parole magiche in una lingua inesistente
  // Lessico inventato (ortografia: sh zh th kh ng = una consonante; ' = colpo di glottide; y = vocale neutra):
  const WITCH_PHRASES = ["zhar'ul keth'ai morun, vel ashti nor", "ishkavan thul, orrem sa'kuun", 'njeth malakor vi\'sharu', "ul'thar be'zeen kolatu, sorrim vash", "khaan ren ushtamel, drovik ana", "vosh'taru mel ekhanai"];
  const WITCH_CAST = ["zhar'ul keth'ai morun", 'njeth malakor vi\'sharu', 'khaan ren ushtamel'];   // formule brevi di lancio
  const WITCH_WORDS = ["khaz'ur", "vesh ta'korr", "zhul'ek"];
  function shimmer(sec, o) {   // tappeto magico: parziali scordati che salgono con vibrato + aria che si apre
    const n = N(sec), x = new Float32Array(n), fs = o.fs || [520, 780, 1180, 1760, 2350];
    for (const f of fs) { let ph = RND() * TAU, vp = RND() * TAU; for (let i = 0; i < n; i++) { const t = i / SR, u = t / sec; ph += TAU * f * (1 + 0.35 * u * (o.up || 0)) * (1 + 0.006 * Math.sin(TAU * 5.2 * t + vp)) / SR; x[i] += Math.sin(ph) * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), o.pow || 1.4) * 0.1; } }
    add(x, burst(sec, 'bp', (t) => lerp(800, 3800, t / sec), 0.8, sec * 0.5, sec * 0.45), 0, 0.25); return x;
  }
  function revswell(x, sec) {   // coda di riverbero invertita: un risucchio che precede la voce (trattamento tipico degli incantesimi)
    const y = room(x, [], sec, sec * 0.5, 1800, 0.35), t = y.subarray(x.length - N(0.1)), r = new Float32Array(N(sec)); for (let i = 0; i < r.length && i < t.length; i++) r[i] = t[t.length - 1 - i] * Math.pow(i / r.length, 2); return r;
  }
  const WT = (i) => WITCH_PHRASES[i % WITCH_PHRASES.length];
  G.l3_witch_cast = (vi) => {
    const v = (vi | 0) % 3;
    const c = chant(WITCH_CAST[v], { f0: R(172, 190), rate: R(0.85, 0.95), up: true, wh: 0.16, deep: 0.12 }), rs = revswell(c, 0.5);
    const x = new Float32Array(c.length + rs.length); add(x, rs, 0, 0.4); add(x, c, rs.length, 1.0); add(x, shimmer(c.length / SR + 0.2, { up: 0.5 }), rs.length - N(0.1), 0.9);
    return room(x, [[0.05, 0.22, 2000], [0.13, 0.15, 1300], [0.27, 0.1, 900]], 1.0, 0.45, 1100, 0.09);
  };
  G.l3_witch_idle = (vi) => {
    const v = (vi | 0) % 3;
    if (v === 1) {   // risata da strega: serie di "he" con tono che cala e trema
      const segs = phon('he he he he he he', { fs: 1.18, rate: 0.62, breath: 0.2 }), tot = segs.total;
      const x = speak(segs, { f0: (t, st) => 300 * (1 - 0.33 * t / tot) * (1 + 0.28 * Math.sin(TAU * 7.4 * t + 1)) * (1 + 0.04 * st), rasp: 0.5, breathy: 0.15, tail: 0.3 });
      return room(x, [[0.04, 0.2, 2200], [0.1, 0.14, 1400]], 0.8, 0.4, 1000, 0.07);
    }
    const c = chant(WT(v === 0 ? 1 : 5), { f0: R(165, 180), rate: R(1.05, 1.25), wh: 0.4, deep: 0.1, rasp: 0.55 });   // bisbiglio: molto sussurro
    for (let i = 0; i < c.length; i++) c[i] *= 0.7; return room(c, [[0.05, 0.2, 1800], [0.12, 0.13, 1200]], 0.9, 0.42, 1000, 0.08);
  };
  G.l3_witch_zap = (vi) => {
    const v = (vi | 0) % 2, w = v === 0 ? WITCH_WORDS[0] : WITCH_WORDS[1];
    const segs = phon(w, { fs: 1.15, rate: 0.82, breath: 0.12 }), tot = segs.total;
    const x = speak(segs, { f0: (t, st) => 240 * (1 - 0.15 * t / tot) * (1 + 0.1 * st), rasp: 0.45, breathy: 0.1, tail: 0.5 });
    const z = buf(0.5); add(z, burst(0.04, 'hp', 2500, 0.7, 0.004, 0.0002), 0, 0.8); poisson(120, 0.4, (t) => click(z, N(t), R(2500, 8000), 0.0013, R(0.15, 0.6) * Math.exp(-t / 0.15))); add(z, thump(0.2, 140, 60, 0.04), 0, 0.5);
    add(z, burst(0.3, 'bp', (t) => lerp(3500, 900, t / 0.3), 1.2, 0.1, 0.002), 0, 0.5);
    const out = new Float32Array(Math.max(x.length, z.length + N(tot * 0.55))); add(out, rmsNorm(x), 0, 0.22); add(out, rmsNorm(z), N(tot * 0.55), 0.25);
    return room(out, [[0.04, 0.22, 2400], [0.1, 0.14, 1500]], 0.6, 0.3, 1200, 0.06);
  };
  G.l3_witch_hurt = (vi) => {
    const v = (vi | 0) % 2, sec = R(0.55, 0.75), top = R(620, 760);
    const x = voice(sec, { f0: (t) => (t < 0.08 ? lerp(300, top, t / 0.08) : lerp(top, 360, Math.pow((t - 0.08) / (sec - 0.08), 0.8))) * (1 + 0.05 * Math.sin(TAU * 8.5 * t)), jit: 0.07, fry: 0.2, form: (t) => hum([800, 1250, 2700], [650, 1700, 2600], t / sec), noise: () => 0.4, drive: 2.4, lp: 5800, env: (t) => Math.min(1, t / 0.008) * Math.exp(-Math.max(0, t - 0.2) / 0.22) * clamp((sec - t) / 0.08, 0, 1), bw: [130, 170, 240, 320] });
    if (v === 1) { const w = chant("kha'zur", { f0: 230, rate: 0.7, wh: 0.5, deep: 0 }); add(x, w, N(sec * 0.7), 0.45); }
    return room(x, [[0.04, 0.22, 2600], [0.1, 0.14, 1600]], 0.6, 0.28, 1200, 0.05);
  };
  G.l3_witch_death = () => {   // agonia: risata che si spezza in lamento, maledizione sussurrata, svanisce nell'eco
    const segs = phon('he he he he he', { fs: 1.18, rate: 0.85, breath: 0.25 }), tot = segs.total;
    const lau = speak(segs, { f0: (t, st) => 280 * (1 - 0.45 * t / tot) * (1 + 0.2 * Math.sin(TAU * 6 * t)), rasp: 0.6, breathy: 0.2, tail: 0.2 });
    const x = new Float32Array(N(tot + 2.2)); add(x, lau, 0, 0.8);
    add(x, voice(1.2, { f0: (t) => lerp(420, 190, Math.pow(t / 1.2, 0.8)) * (1 + 0.05 * Math.sin(TAU * 6 * t)), jit: 0.07, fry: 0.4, form: (t) => hum([800, 1250, 2700], [500, 900, 2400], t / 1.2), noise: (t) => 0.3 + 0.3 * t, drive: 2, env: (t) => Math.min(1, t / 0.03) * Math.exp(-t / 0.55) * clamp((1.2 - t) / 0.3, 0, 1), bw: [120, 150, 220, 300] }), N(tot * 0.55), 0.7);
    add(x, chant("ul'thar be'zeen", { f0: 160, rate: 1.4, wh: 0.7, deep: 0.2, rasp: 0.6 }), N(tot + 0.1), 0.5);
    return room(x, [[0.05, 0.22, 1800], [0.14, 0.15, 1200], [0.3, 0.1, 800]], 1.3, 0.55, 900, 0.09);
  };
  G.l3_summon = () => {   // evocazione: lungo canto che sale su uno strato profondo, risucchio invertito e colpo grave
    const c = chant(WT(2), { f0: 168, rate: 1.35, up: true, wh: 0.2, deep: 0.22 }), rs = revswell(c, 0.7);
    const x = new Float32Array(c.length + rs.length); add(x, rs, 0, 0.5); add(x, c, rs.length, 1.0); add(x, shimmer(c.length / SR, { fs: [260, 390, 590, 880, 1300], up: 0.3, pow: 2 }), rs.length, 1.1); add(x, thump(0.9, 58, 26, 0.3), x.length - N(1.0), 0.6);
    return room(x, [[0.06, 0.24, 1800], [0.15, 0.16, 1200], [0.3, 0.1, 900]], 1.2, 0.5, 900, 0.1);
  };
  G.l3_step_witch = () => {   // passo leggero nel fango: stoffa della veste che frusciando, piede che affonda appena
    const d = buf(0.4), j = R(0.9, 1.1);
    add(d, thump(0.12, 80 * j, 48, 0.02), 0, 0.4); add(d, burst(0.15, 'lp', 600 * j, 0.7, 0.03, 0.003), 0, 0.5);
    add(d, burst(0.3, 'bp', (t) => lerp(1200, 2600, t / 0.25), 0.5, 0.1, 0.04), N(0.01), 0.3);
    const sq = burst(0.12, 'bp', (t) => lerp(260, 520, t / 0.1), 1.6, 0.04, 0.005); add(d, sq, N(0.03), 0.18);
    return room(d, [[0.02, 0.06, 1500]], 0.12, 0.06, 800, 0.006);
  };

  const PEAK = { n_step_p_stone: 0.5, n_step_p_concrete: 0.5, n_step_p_mud: 0.5, n_step_p_water: 0.5, l3_step_witch: 0.5, l2_step_ghoul: 0.55, l1_step_demon: 0.8, n_door_rumble: 0.8 };
  const RMS = { l1_loop_torch: 0.06, l1_loop_brazier: 0.07, l1_loop_candle: 0.04, l1_loop_fire: 0.1, n_loop_flamer: 0.115 };
  return {
    G,
    render(name, variant) {
      const g = G[name]; if (!g) return new Float32Array(1);
      const x = g(variant | 0);
      if (name.indexOf('loop_') >= 0) {   // i loop si livellano sul volume MEDIO (non sul picco); i picchi dei crepitii vengono arrotondati
        const rt = RMS[name] || 0.08; let ss = 0; for (let i = 0; i < x.length; i++) ss += x[i] * x[i];
        const k = rt / Math.sqrt(ss / x.length || 1); for (let i = 0; i < x.length; i++) x[i] = 0.92 * Math.tanh(x[i] * k / 0.92);
        return x;
      }
      FADE(x, 18); norm(x, PEAK[name] || 0.85);
      if (/(demon|ghoul|witch|hurt_player)/.test(name)) { let ss = 0; for (let i = 0; i < x.length; i++) ss += x[i] * x[i]; const r = Math.sqrt(ss / x.length); if (r > 0.15) { const k = 0.15 / r; for (let i = 0; i < x.length; i++) x[i] *= k; } }   // le urla continue non devono schiacciare il resto del mix
      return x;
    },
  };
}

/* ======================================================================
   CASTEDDISH - Motore audio
   Caricamento dei suoni, mixer, effetti sonori posizionali e suoni
   delle luci (torce, neon, candele).
   ====================================================================== */

// ---- Loading: worker thread when possible, otherwise small steps on the main thread
const SND_SR = 44100;
const ASSETS = (() => {
  const a = [['demon_idle', 2], ['demon_hurt', 2], ['demon_death', 1], ['step_demon', 3], ['shot_pistol', 2], ['hit_flesh', 3], ['impact', 3], ['switch', 1], ['step_p_stone', 3], ['loop_torch', 1],
    ['pickup_med', 1], ['pickup_ammo', 1], ['pickup_weapon', 1], ['pickup_armor', 1], ['hurt_player', 2], ['shot_shotgun', 2], ['shot_rifle', 3], ['rocket', 1], ['explosion', 2], ['throw', 2], ['glass', 1],
    ['plasma', 2], ['sizzle', 2], ['loop_fire', 1], ['crate_hit', 2], ['crate_break', 1], ['chest_open', 1], ['key', 1], ['armor_break', 1],
    ['hit_metal', 2], ['hit_stone', 2], ['hit_glass', 2], ['hit_bone', 2], ['break_metal', 1], ['break_stone', 1], ['break_glass', 1], ['break_bone', 1], ['key_whoosh', 1], ['key_insert', 1], ['key_turn', 1], ['lock_open', 1], ['lock_fall', 1], ['door_rumble', 1], ['witch_cast', 1], ['witch_zap', 1], ['summon', 1], ['splash', 2], ['sludge', 2],
    ['step_p_concrete', 3], ['step_p_marble', 3], ['step_p_mud', 3], ['step_p_metal', 3], ['step_p_water', 2], ['step_p_toxic', 2],
    ['step_ghoul', 3], ['step_witch', 3], ['step_skel', 3], ['step_boss', 3]];
  for (const t of ['ghoul', 'wraith', 'witch', 'skel', 'boss']) for (const k of ['idle', 'hurt', 'death']) a.push([t + '_' + k, k === 'death' ? 1 : 2]);
  for (const l of ['brazier', 'candle', 'tube', 'bulb', 'lantern', 'moss', 'sodium', 'warn']) a.push(['loop_' + l, 1]);
  return a;
})();
const raw = {}, bufs = {};
function startAudioLoad() {
  const jobs = [], lvl = ({ 0: 'l1_', 1: 'l2_', 3: 'l3_' })[typeof FLOOR_ORDER !== 'undefined' && typeof progress !== 'undefined' ? FLOOR_ORDER[progress] : 0] || 'l1_';
  const nj = []; for (const [name, n] of NEW_ASSETS) for (let v = 0; v < n; v++) nj.push({ name, v });
  const take = (f) => nj.filter((j) => f(j.name));
  jobs.push(...take((n) => n.indexOf('n_') === 0), ...take((n) => n.indexOf(lvl) === 0));   // prima: armi, passi e oggetti comuni; poi le voci del livello che si sta per giocare
  for (const [name, n] of ASSETS) for (let v = 0; v < n; v++) jobs.push({ name, v });             // i suoni originali (piani 4 e 5, ripiego)
  jobs.push(...take((n) => n.indexOf('n_') !== 0 && n.indexOf(lvl) !== 0));                      // le voci degli altri livelli
  const store = (name, v, x) => { (raw[name] = raw[name] || [])[v] = x; };
  const fallback = (rest) => {
    const lib = dspLib(SND_SR), libN = dspLibNew(SND_SR); let i = 0;
    const step = () => { if (i >= rest.length) return; const j = rest[i++]; if (!(raw[j.name] && raw[j.name][j.v])) store(j.name, j.v, /^(n|l1|l2|l3)_/.test(j.name) ? libN.render(j.name, j.v) : lib.render(j.name)); setTimeout(step, 30); };
    step();
  };
  try {
    const src = 'const lib = (' + dspLib.toString() + ')(' + SND_SR + '), libN = (' + dspLibNew.toString() + ')(' + SND_SR + '); const NEWRX = /^(n|l1|l2|l3)_/; onmessage = (e) => { const n = e.data.name, x = NEWRX.test(n) ? libN.render(n, e.data.v) : lib.render(n); postMessage({ name: n, v: e.data.v, x }, [x.buffer]); };';
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = (e) => store(e.data.name, e.data.v, e.data.x);
    w.onerror = () => fallback(jobs);
    jobs.forEach(j => w.postMessage(j));
  } catch (err) { fallback(jobs); }
}

// ---- Mixer
function audioMuffle(t) {   // t da 0 (suoni normali) a 1 (molto ovattati): tutti i suoni passano da un filtro che taglia gli alti
  if (typeof audioCtx === 'undefined' || !audioCtx || !lowp) return;
  const f = t < 0.08 ? 22000 : 22000 * Math.pow(0.02, Math.pow(t, 0.9));
  lowp.frequency.setTargetAtTime(Math.max(380, f), audioCtx.currentTime, 0.2);
}
let master, comp, lowp, conv, wetBus, sfxN = 0, hsT = 0, ambT = 0, flameSrc = null, flameG = null;
function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    master = audioCtx.createGain(); master.gain.value = 0.9;
    comp = audioCtx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    master.connect(comp); lowp = audioCtx.createBiquadFilter(); lowp.type = 'lowpass'; lowp.frequency.value = 22000; lowp.Q.value = 0.6; comp.connect(lowp); lowp.connect(audioCtx.destination);   // filtro passa-basso: serve a ovattare i suoni quando la vita cala
    const sr = audioCtx.sampleRate, L = Math.floor(1.8 * sr), ir = audioCtx.createBuffer(2, L, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < L; i++) { const t = i / sr; lp += ((Math.random() * 2 - 1) - lp) * (0.35 - 0.3 * t / 1.8); d[i] = lp * Math.exp(-t / 0.45) * (i < 0.01 * sr ? i / (0.01 * sr) : 1) * 0.6; }
    }
    conv = audioCtx.createConvolver(); conv.buffer = ir;
    wetBus = audioCtx.createGain(); wetBus.gain.value = 0.5; wetBus.connect(conv); conv.connect(master);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}
const LVL_PFX = { 0: 'l1_', 1: 'l2_', 3: 'l3_' };   // prefisso dei suoni del livello (piano interno 0, 1 e 3 = livelli 1, 2 e 3)
const ALL_NEW = new Set(['shot_pistol', 'shot_shotgun', 'shot_rifle', 'rocket', 'magic_fire', 'throw_molotov', 'throw_grenade', 'explosion', 'glass', 'plasma', 'switch', 'loop_flamer', 'step_p_stone', 'step_p_concrete', 'step_p_mud', 'step_p_water', 'hurt_player']);   // nuovi in OGNI piano
function pickBuf(name) {
  const pf = LVL_PFX[curFloor];
  if (pf) { if (raw[pf + name]) name = pf + name; else if (raw['n_' + name]) name = 'n_' + name; }   // livelli 1-3: voci del livello, poi suoni comuni nuovi, poi gli originali
  else if (ALL_NEW.has(name) && raw['n_' + name]) name = 'n_' + name;                                  // altri piani: solo armi, passi e hurt nuovi
  const r = raw[name]; if (!r || !audioCtx) return null;
  const b = bufs[name] || (bufs[name] = []), ready = [];
  for (let i = 0; i < r.length; i++) if (r[i]) ready.push(i);
  if (!ready.length) return null;
  const k = ready[Math.floor(Math.random() * ready.length)];
  if (!b[k]) { b[k] = audioCtx.createBuffer(1, r[k].length, SND_SR); b[k].getChannelData(0).set(r[k]); if (LOOP_INTRO[name]) b[k]._intro = LOOP_INTRO[name]; }
  return b[k];
}
function playBuf(name, o) {
  if (!audioCtx || (sfxN >= 28 && !o.hi)) return null;
  const b = pickBuf(name); if (!b) return null;
  const src = audioCtx.createBufferSource(); src.buffer = b; src.playbackRate.value = o.rate || 1;
  let node = src;
  if (o.lp) { const f = audioCtx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; node.connect(f); node = f; }
  const g = audioCtx.createGain(); g.gain.value = o.vol === undefined ? 1 : o.vol; node.connect(g);
  let out = g;
  if (audioCtx.createStereoPanner) { const pn = audioCtx.createStereoPanner(); pn.pan.value = o.pan || 0; g.connect(pn); out = pn; }
  out.connect(master);
  if (o.wet !== 0) { const w = audioCtx.createGain(); w.gain.value = o.wet === undefined ? 0.12 : o.wet; out.connect(w); w.connect(wetBus); }
  sfxN++; src.addEventListener('ended', () => { sfxN--; }); src.start();
  return src;
}
const relPan = (dx, dy) => Math.max(-1, Math.min(1, Math.sin(Math.atan2(dy, dx) - Math.atan2(player.dirY, player.dirX))));
const sfx = (name, vol, pan, hi) => playBuf(name, { vol: vol === undefined ? 1 : vol, pan: pan || 0, hi: hi !== false });
function sfxAt(name, x, y, R, vol, hi) {
  const dx = x - player.x, dy = y - player.y, d = Math.hypot(dx, dy);
  if (d > R) return;
  const v = Math.pow(1 - Math.max(0, d - 1) / (R - 1), 2) * (vol === undefined ? 1 : vol);
  const seen = d < 2.5 || los(x, y, player.x, player.y);
  playBuf(name, { vol: v, pan: relPan(dx, dy), lp: (seen ? 5000 : 700) + 9000 * v, rate: 0.97 + Math.random() * 0.06, hi: hi !== false });
}
const playGunshotSound = () => sfx('shot_pistol');
const playWallImpactSound = () => sfx('impact', 0.6, 0, false);
const playHitSound = () => sfx('hit_flesh', 0.7);
const playDemonDeathSound = () => {};
const tone = () => {};

// ---- Light sources: the nearest ones crackle, hum or buzz, with volume and stereo position from where they are
const STRIDE = { demon: 0.95, ghoul: 0.8, witch: 0.65, skel: 0.45, boss: 1.3 };      // distance per step (wraiths float: no steps)
const CHSND = [['candle', 'brazier'], ['tube', 'bulb'], ['candle', 'candle'], ['lantern', 'moss'], ['sodium', 'warn']];
const LOUD = { torch: 0.55, brazier: 0.65, candle: 0.25, tube: 0.5, bulb: 0.45, lantern: 0.32, moss: 0.3, sodium: 0.45, warn: 0.45, fire: 0.9 };
const EM = Array.from({ length: 6 }, () => ({ kind: null, src: null, g: null, lp: null, pn: null }));
function setEmitter(em, c) {
  const now = audioCtx.currentTime;
  if (!c) { if (em.g) em.g.gain.setTargetAtTime(0, now, 0.12); return; }
  if (em.kind !== c.snd || em.fl !== curFloor) {
    const b = pickBuf('loop_' + c.snd); if (!b) return;
    if (em.src) { try { em.src.stop(now + 0.3); } catch (e) { } }
    const src = audioCtx.createBufferSource(); src.buffer = b; src.loop = true;
    const lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000;
    const g = audioCtx.createGain(); g.gain.value = 0;
    const pn = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : null;
    src.connect(lp); lp.connect(g); if (pn) { g.connect(pn); pn.connect(master); } else g.connect(master);
    src.start(0, Math.random() * b.duration);
    em.src = src; em.g = g; em.lp = lp; em.pn = pn; em.kind = c.snd; em.fl = curFloor;
  }
  const d = Math.sqrt(c.d2), lamp = curFloor === 0 && c.snd !== 'fire', R = lamp ? 3.4 : 7.5, seen = d < 2.5 || los(c.x, c.y, player.x, player.y);   // livello 1: le fiamme delle torce si sentono solo da vicino (3,4 celle) e piano
  const vol = (LOUD[c.snd] || 0.4) * (lamp ? 0.4 : 1) * Math.pow(Math.max(0, 1 - Math.max(0, d - 0.8) / (R - 0.8)), 2) * (c.v || 1);
  em.g.gain.setTargetAtTime(seen ? vol : vol * 0.5, now, 0.1);
  em.lp.frequency.setTargetAtTime(seen ? 9000 : 900, now, 0.1);
  if (em.pn) em.pn.pan.setTargetAtTime(relPan(c.x - player.x, c.y - player.y), now, 0.1);
}
function updateAudio(dt) {
  hsT -= dt;
  if (!audioCtx) return;
  const want = input.fire && cur === 6 && ammo[6] > 0 && !doorAnim && player.hp > 0 && !won;
  if (want && !flameSrc) {
    const b = pickBuf('loop_flamer') || pickBuf('loop_fire');
    if (b) { flameSrc = audioCtx.createBufferSource(); flameSrc.buffer = b; flameSrc.loop = true; if (b._intro) { flameSrc.loopStart = b._intro; flameSrc.loopEnd = b.duration; } flameG = audioCtx.createGain(); flameG.gain.value = 0; flameSrc.connect(flameG); flameG.connect(master); flameSrc.start(); flameG.gain.setTargetAtTime(0.7, audioCtx.currentTime, 0.04); }
  } else if (!want && flameSrc) {
    flameG.gain.setTargetAtTime(0, audioCtx.currentTime, 0.06); const old = flameSrc; flameSrc = null;
    setTimeout(() => { try { old.stop(); } catch (e) { } }, 400);
  }
  ambT -= dt; if (ambT > 0) return; ambT = 0.15;
  const cand = [];
  for (const t of torches) { if (!t.snd) continue; const dx = t.x - player.x, dy = t.y - player.y, d2 = dx * dx + dy * dy; if (d2 < (curFloor === 0 ? 14 : 56)) cand.push({ x: t.x, y: t.y, snd: t.snd, d2, v: 1 }); }
  for (const f of fires) { const dx = f.x - player.x, dy = f.y - player.y, d2 = dx * dx + dy * dy; if (d2 < 64) cand.push({ x: f.x, y: f.y, snd: 'fire', d2, v: (f.r > 1 ? 1.2 : 0.7) * Math.min(1, f.life / 1.5) }); }
  cand.sort((a, b) => a.d2 - b.d2);
  for (let i = 0; i < EM.length; i++) setEmitter(EM[i], curFloor === 0 && i >= 3 ? null : cand[i]);   // livello 1: al massimo 3 fiamme contemporanee
}

/* ======================================================================
   CASTEDDISH - Comandi
   Joystick a schermo, rotazione, tastiera, mouse, scorciatoie del
   menu.
   ====================================================================== */

/* ---------- Input ---------- */
const look = { x: 0, y: 0, id: null, dx: 0 };
const pads = [];

function makePad(baseId, knobId, st, DEADZONE, xOnly) {
  const base = document.getElementById(baseId), knob = document.getElementById(knobId);

  function moveKnob(e) {
    const r = base.getBoundingClientRect();
    const travel = r.width * (xOnly ? 0.32 : 0.3);
    let nx = (e.clientX - (r.left + r.width / 2)) / travel;
    let ny = xOnly ? 0 : (e.clientY - (r.top + r.height / 2)) / travel;
    let mag = Math.hypot(nx, ny);
    if (mag > 1) { nx /= mag; ny /= mag; mag = 1; }
    knob.style.transform = `translate(${nx * travel}px, ${ny * travel}px)`;
    if (mag < DEADZONE) { st.x = 0; st.y = 0; return; }
    const k = ((mag - DEADZONE) / (1 - DEADZONE)) / mag;
    st.x = nx * k; st.y = ny * k;
  }

  function release(e) {
    if (e.pointerId !== st.id) return;
    st.id = null; st.x = 0; st.y = 0;
    base.classList.remove('active');
    knob.style.transition = 'transform 0.12s ease-out';
    knob.style.transform = 'translate(0px, 0px)';
  }

  base.addEventListener('pointerdown', (e) => {
    e.preventDefault(); initAudio();
    st.id = e.pointerId;
    try { base.setPointerCapture(e.pointerId); } catch (err) { st.id = null; return; }
    base.classList.add('active');
    knob.style.transition = 'none';
    moveKnob(e);
  });
  base.addEventListener('pointermove', (e) => {
    if (e.pointerId !== st.id) return;
    e.preventDefault(); moveKnob(e);
  });
  base.addEventListener('pointerup', release);
  base.addEventListener('pointercancel', release);
  base.addEventListener('lostpointercapture', release);
  base.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  pads.push(() => release({ pointerId: st.id }));
}

// Invisible controls: a touch on the left half of the screen drops the stick under the finger (gone when released); a drag on the right half turns the view
function makeTouchZones() {
  const layer = document.getElementById('touchLayer'), stage = document.getElementById('stage'), base = document.getElementById('joyBase'), knob = document.getElementById('joyKnob');
  let jid = null, lid = null, jx = 0, jy = 0, lx = 0;
  const TR = () => 40 * ((LAYOUT.joy && LAYOUT.joy.s) || 1), dead = 0.12;
  const moveJoy = (e) => {
    const travel = TR();
    let nx = (e.clientX - jx) / travel, ny = (e.clientY - jy) / travel, mag = Math.hypot(nx, ny);
    if (mag > 1) { nx /= mag; ny /= mag; mag = 1; }
    knob.style.transform = `translate(${nx * 40}px, ${ny * 40}px)`;
    if (mag < dead) { joy.x = joy.y = 0; return; }
    const k = ((mag - dead) / (1 - dead)) / mag; joy.x = nx * k; joy.y = ny * k;
  };
  const endJoy = () => { jid = null; joy.id = null; joy.x = joy.y = 0; base.style.display = 'none'; base.classList.remove('active'); knob.style.transform = 'translate(0px, 0px)'; };
  layer.addEventListener('pointerdown', (e) => {
    e.preventDefault(); initAudio();
    if (player.hp <= 0 || won || !gameStarted) return;
    if (e.pointerType === 'mouse' && stage.requestPointerLock) { kb.mouse = true; requestMouseLock(); return; }
    if (e.clientX < innerWidth / 2) {
      if (jid !== null) return;
      jid = e.pointerId; joy.id = jid; jx = e.clientX; jy = e.clientY;
      const r = stage.getBoundingClientRect();
      base.style.left = (jx - r.left - 64) + 'px'; base.style.top = (jy - r.top - 64) + 'px'; base.style.bottom = 'auto'; base.style.display = 'block'; base.classList.add('active');
      knob.style.transition = 'none'; knob.style.transform = 'translate(0px, 0px)';
    } else {
      if (lid !== null) return;
      lid = e.pointerId; lx = e.clientX;
    }
    try { layer.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  layer.addEventListener('pointermove', (e) => {
    if (e.pointerId === jid) { e.preventDefault(); moveJoy(e); }
    else if (e.pointerId === lid) { e.preventDefault(); look.dx += e.clientX - lx; lx = e.clientX; }
  });
  const up = (e) => { if (e.pointerId === jid) endJoy(); if (e.pointerId === lid) lid = null; };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => layer.addEventListener(t, up));
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  layer.addEventListener('contextmenu', (e) => e.preventDefault());
  pads.push(() => { endJoy(); lid = null; });
}

function setupJoystick() {
  makeTouchZones();
  document.getElementById('btnUse').addEventListener('pointerdown', (e) => { e.preventDefault(); initAudio(); tryUse(); });
  const fb = document.getElementById('btnFire');
  let fid = null;
  const slider = document.getElementById('throwSlider'), tknob = document.getElementById('throwKnob'), tlabel = document.getElementById('throwLabel');
  const isThrowable = () => { const k = WEAPONS[cur].kind; return k === 'molotov' || k === 'grenade'; };
  const drawSlider = () => { tknob.style.bottom = (8 + thr.p * 138) + 'px'; tlabel.textContent = 'GITTATA ' + ((4.5 + thr.p * 8.5) * 0.7424).toFixed(0) + ' m'; };
  const showSlider = () => { if (!thr) return; thr.shown = true; slider.style.display = 'block'; fb.style.opacity = '0'; toggleWeaponMenu(false); document.getElementById('btnWeapon').style.visibility = 'hidden'; drawSlider(); };
  const endThrow = (doThrow) => {
    if (!thr) return;
    clearTimeout(thr.timer); const pw = thr.p; thr = null; aim = null;
    slider.style.display = 'none'; fb.style.opacity = '1'; document.getElementById('btnWeapon').style.visibility = 'visible';
    if (doThrow) { initAudio(); fireWeapon(pw); }
  };
  const cancelThrow = () => endThrow(false);
  // Tap = standard throw on release; hold = slider replaces the button, drag up for a longer throw
  const on = (e) => {
    e.preventDefault(); fid = e.pointerId;
    if (isThrowable()) thr = { id: e.pointerId, y0: e.clientY, p: THROW_STD, shown: false, timer: setTimeout(showSlider, 220) };
    else input.fire = true;
  }, off = (e) => { if (e && e.pointerId !== fid) return; input.fire = false; };
  window.addEventListener('pointermove', (e) => {
    if (!thr || e.pointerId !== thr.id || !thr.shown) return;
    thr.p = Math.max(0, Math.min(1, THROW_STD + (thr.y0 - e.clientY) / 130)); drawSlider();
  });
  window.addEventListener('pointerup', (e) => { if (thr && e.pointerId === thr.id) endThrow(true); });
  window.addEventListener('pointercancel', (e) => { if (thr && e.pointerId === thr.id) endThrow(false); });
  fb.addEventListener('pointerdown', on);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => fb.addEventListener(t, off));
  window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off);
  // Safety net: when the app loses focus or every finger is lifted, release all controls
  const resetAll = () => { pads.forEach(f => f()); cancelThrow(); input.fire = false; input.fwd = input.back = input.strafeL = input.strafeR = input.rotL = input.rotR = false; };
  window.addEventListener('blur', resetAll); window.addEventListener('pagehide', resetAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetAll(); });
  const lifted = (e) => { if (e.touches && e.touches.length === 0) resetAll(); };
  window.addEventListener('touchend', lifted, { passive: true }); window.addEventListener('touchcancel', lifted, { passive: true });
}

function requestMouseLock() {
  const st = document.getElementById('stage');
  if (!st.requestPointerLock || document.pointerLockElement === st) return;
  try { const r = st.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) { /* not allowed right now */ }
}
function toggleKbHelp(force) {
  const h = document.getElementById('kbHelp'), show = force === undefined ? h.style.display !== 'block' : force;
  h.style.display = show ? 'block' : 'none';
}
function menuKey(e, k) {   // start menu: arrows / 1-3 choose the difficulty, T toggles timed mode, Enter starts
  if (!menuApi) return;
  if (k === 'arrowleft' || k === 'a') menuApi.move(-1);
  else if (k === 'arrowright' || k === 'd') menuApi.move(1);
  else if (k === '1' || k === '2' || k === '3') menuApi.pick(+k - 1);
  else if (k === 'arrowup') menuApi.level(-1);
  else if (k === 'arrowdown') menuApi.level(1);
  else if (k === 't') menuApi.timed();
  else if (k === 'enter' || k === ' ') menuApi.start();
  else if (k === 'escape') { if (!menuApi.close()) return; }
  else return;
  e.preventDefault();
}
function endKey(e, k) {   // end screen: Enter retries (or goes back to the menu after a win), Esc / M go to the main menu
  if (k === 'enter' || k === ' ') { const r = document.getElementById('btnRetry'); (r.style.display === 'none' ? document.getElementById('btnMenu') : r).click(); }
  else if (k === 'escape' || k === 'm') document.getElementById('btnMenu').click();
  else return;
  e.preventDefault();
}

function setupInput() {
  const throwable = () => WEAPONS[cur].kind === 'molotov' || WEAPONS[cur].kind === 'grenade';
  const enableKb = () => {
    if (kb.on) return;
    kb.on = true; document.getElementById('kbHint').style.display = 'block';
    if (gameStarted) { say('TASTIERA ATTIVA - PREMI H PER I COMANDI'); }
  };
  try { if (matchMedia('(pointer: fine) and (hover: hover)').matches) enableKb(); } catch (err) { /* no matchMedia */ }
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;   // leave browser shortcuts alone
    if (!kb.on) { if (!e.isTrusted) return; enableKb(); }
    const k = e.key.toLowerCase();
    initAudio();
    if (ed.on) { if (k === 'escape') closeEditor(false); return; }
    if (paused) { if (k === 'escape' || k === 'p') { setPaused(false); e.preventDefault(); } return; }
    if (!gameStarted) { menuKey(e, k); return; }
    if (endShown && !document.getElementById('endScreen').classList.contains('hide')) { endKey(e, k); return; }
    let used = true;
    switch (k) {
      case 'w': case 'arrowup': input.fwd = true; break;
      case 's': case 'arrowdown': input.back = true; break;
      case 'a': input.strafeL = true; break;
      case 'd': input.strafeR = true; break;
      case 'q': case 'arrowleft': input.rotL = true; break;
      case 'e': case 'arrowright': input.rotR = true; break;
      case ' ': if (!e.repeat) { if (throwable()) fireWeapon(THROW_STD); else input.fire = true; } break;
      case '1': case '2': case '3': case '4': case '5': case '6': case '7': case '8': switchWeapon(+k - 1); toggleWeaponMenu(false); break;
      case 'f': tryUse(); break;
      case 'r': cycleWeapon(); break;
      case 'g': castMagic(); break;
      case 'm': toggleMinimap(); break;
      case 'h': case '?': toggleKbHelp(); break;
      case 'n': if (typeof nerdToggle === 'function') nerdToggle(); break;   // statistiche per nerd
      case 'escape':
        if (mm.goal || wmOpen || document.getElementById('kbHelp').style.display === 'block') { toggleMinimap(false); toggleWeaponMenu(false); toggleKbHelp(false); } else setPaused(true);
        break;
      case 'p': setPaused(true); break;
      default: used = false;
    }
    if (used) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    switch (e.key.toLowerCase()) {
      case 'w': case 'arrowup': input.fwd = false; break;
      case 's': case 'arrowdown': input.back = false; break;
      case 'a': input.strafeL = false; break;
      case 'd': input.strafeR = false; break;
      case 'q': case 'arrowleft': input.rotL = false; break;
      case 'e': case 'arrowright': input.rotR = false; break;
      case ' ': input.fire = false; break;
    }
  });

  // ---- Mouse (PC): click the screen to capture the pointer. Move = turn, left click = fire, right click = fire magic, wheel = change weapon ----
  const stage = document.getElementById('stage'), locked = () => document.pointerLockElement === stage, live = () => gameStarted && !endShown && player.hp > 0 && !won;
  try { if (matchMedia('(pointer: fine) and (hover: hover)').matches) kb.mouse = true; } catch (err) { /* no matchMedia */ }
  window.addEventListener('mousemove', (e) => { if (locked() && live()) look.dx += e.movementX * 0.45; });
  window.addEventListener('mousedown', (e) => {
    if (!locked() || !live()) return;
    e.preventDefault(); initAudio();
    if (e.button === 0) { if (throwable()) fireWeapon(THROW_STD); else input.fire = true; }
    else if (e.button === 2) castMagic();
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) input.fire = false; });
  let wheelAcc = 0, wheelT = 0;
  window.addEventListener('wheel', (e) => {
    if (!locked() || !live()) return;
    e.preventDefault();
    wheelAcc += e.deltaY; const now = performance.now();
    if (Math.abs(wheelAcc) >= 40 && now - wheelT > 140) { stepWeapon(wheelAcc > 0 ? 1 : -1); wheelAcc = 0; wheelT = now; }
  }, { passive: false });
  window.addEventListener('contextmenu', (e) => { if (locked() || kb.mouse) e.preventDefault(); });
  document.addEventListener('pointerlockchange', () => { if (!locked()) input.fire = false; });

  function attachControl(btnId, key) {
    const btn = document.getElementById(btnId);
    const on = (e) => { e.preventDefault(); initAudio(); input[key] = true; };
    const off = (e) => { e.preventDefault(); input[key] = false; };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointerleave', off);
    btn.addEventListener('pointercancel', off);
  }
  document.getElementById('btnWeapon').addEventListener('pointerdown', (e) => { e.preventDefault(); initAudio(); toggleWeaponMenu(); });
  document.getElementById('btnMagic').addEventListener('pointerdown', (e) => { e.preventDefault(); initAudio(); castMagic(); });
  mm.box.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); toggleMinimap(); });

  document.getElementById('btnFire').addEventListener('pointerdown', (e) => {
    e.preventDefault(); initAudio();
    const k = WEAPONS[cur].kind;
    if (k !== 'molotov' && k !== 'grenade') fireWeapon();   // thrown weapons fire on release, see the range slider
  });

  setupJoystick();
}

/* ======================================================================
   CASTEDDISH - Armi, magia e menu armi
   Elenco armi e munizioni, cambio arma, magia di fuoco con barra di
   ricarica, menu di selezione delle armi.
   ====================================================================== */

const WEAPONS = [
  { name: 'PISTOLA', cd: 0.3, dmg: 50, n: 1, spread: 0, speed: 18, give: 0 },
  { name: 'FUCILE', cd: 0.8, dmg: 26, n: 6, spread: 0.14, speed: 18, give: 8 },
  { name: 'MITRA', cd: 0.1, dmg: 20, n: 1, spread: 0.05, speed: 20, give: 40 },
  { name: 'RAZZI', cd: 1.0, dmg: 120, n: 1, spread: 0, speed: 9, give: 5, splash: 1.7, mark: 'blast' },
  { name: 'MOLOTOV', cd: 1.0, dmg: 0, n: 1, spread: 0, speed: 8.2, give: 3, kind: 'molotov' },
  { name: 'GRANATA', cd: 1.0, dmg: 140, n: 1, spread: 0, speed: 8.2, give: 4, splash: 2.0, kind: 'grenade' },
  { name: 'LANCIAFIAMME', cd: 0.06, dmg: 5, n: 1, spread: 0.06, speed: 9, give: 80, kind: 'flame' },
  { name: 'PLASMA', cd: 0.28, dmg: 38, n: 1, spread: 0, speed: 13, give: 30, kind: 'plasma' }
];
const NW = WEAPONS.length;
const owned = [true, false, false, false, false, false, false, false], ammo = [Infinity, 0, 0, 0, 0, 0, 0, 0];
let cur = 0, toast = '', toastT = 0;
const say = (t) => { toast = t; toastT = 2; };

function switchWeapon(i) { if (owned[i] && ammo[i] > 0 && cur !== i) { cur = i; fireCooldown = 0.15; sfx('switch', 0.6); } }
function stepWeapon(dir) {
  for (let k = 1; k <= NW; k++) {
    const i = (cur + dir * k + NW * 2) % NW;
    if (owned[i] && ammo[i] > 0) { cur = i; fireCooldown = 0.15; sfx('switch', 0.6); return; }
  }
}
function cycleWeapon() {
  for (let k = 1; k <= NW; k++) {
    const i = (cur + k) % NW;
    if (owned[i] && ammo[i] > 0) { cur = i; fireCooldown = 0.15; sfx('switch', 0.6); return; }
  }
}

// ---- Fire magic: the ring fills in 60 s of play, then one tap sends fireballs in every direction (their fire does double damage) ----
const MAGIC_TIME = 60, MG_C = 2 * Math.PI * 28.5, magic = { t: 0, ready: false, burst: null, shown: -1 };
function refreshMagicUI() {
  const prog = magic.ready ? 1 : magic.t / MAGIC_TIME, q = Math.round(prog * 600) + (magic.ready ? 1000 : 0);
  if (q === magic.shown) return;
  magic.shown = q;
  document.getElementById('mgRing').style.strokeDashoffset = (MG_C * (1 - prog)).toFixed(2);
  document.getElementById('btnMagic').classList.toggle('ready', magic.ready);
}
function castMagic() {
  if (player.hp <= 0 || won || doorAnim) return;
  if (!magic.ready) { say('MAGIA DI FUOCO: ANCORA ' + Math.ceil(MAGIC_TIME - magic.t) + ' S'); return; }
  magic.ready = false; magic.t = 0; magic.burst = { w: 0, t: 0 };
  sfx('magic_fire', 0.9); say('PALLE INCENDIARIE!');
  refreshMagicUI();
}
function updateMagic(dt, raw) {
  if (!magic.ready) { magic.t += raw; if (magic.t >= MAGIC_TIME) { magic.t = MAGIC_TIME; magic.ready = true; } }
  const b = magic.burst;
  if (b && (b.t -= dt) <= 0) {   // three waves of 10 fireballs, each turned a little so the gaps get filled
    b.t = 0.22;
    for (let i = 0; i < 10; i++) {
      const a = b.w * 0.21 + i * (Math.PI * 2 / 10), cs = Math.cos(a), sn = Math.sin(a);
      projectiles.push({ x: player.x + cs * 0.4, y: player.y + sn * 0.4, dirX: cs, dirY: sn, z: 0.5, zb: (typeof W1 !== 'undefined' ? W1.camH : 0), vz: 0, speed: 7, distTraveled: 0, dmg: 0, splash: 0, big: false, kind: 'fireball', mark: 'scorch', nf: 1.0, nb: 0 });
    }
    if (++b.w >= 3) magic.burst = null;
  }
  refreshMagicUI();
}

// ---- Weapon menu: tap ARMA, pick from the grid, it closes by itself. Movement pads stay live (no backdrop). ----
const WMENU = [['🔫', '#cbd5e1'], ['💥', '#fb923c'], ['⚙️', '#facc15'], ['🚀', '#f87171'], ['🍾', '#a3e635'], ['💣', '#94a3b8'], ['🔥', '#f97316'], ['✨', '#34d399']];
let wmOpen = false, wmCards = null;
function buildWeaponMenu() {
  const m = document.getElementById('weaponMenu'); wmCards = [];
  for (let r = NW - (NW % 2 ? 1 : 2); r >= 0; r -= 2) {
    const row = document.createElement('div'); row.className = 'wrow';
    for (let i = r; i < r + 2 && i < NW; i++) {
      const el = document.createElement('button'); el.type = 'button'; el.style.setProperty('--c', WMENU[i][1]);
      el.innerHTML = '<span class="wi">' + WMENU[i][0] + '</span><span class="wt"><b>' + WEAPONS[i].name + '</b><i></i></span>';
      const pick = () => {
        initAudio();
        if (!(owned[i] && ammo[i] > 0)) { say(owned[i] ? 'MUNIZIONI FINITE' : 'ARMA NON ANCORA RACCOLTA'); return; }
        switchWeapon(i); toggleWeaponMenu(false);
      };
      // Pointer events, not click: while a finger is already on the movement stick, mobile browsers do not synthesise a click for the second touch.
      // A tap (finger barely moves) picks the weapon on release; a vertical drag still scrolls the menu (the browser then cancels the pointer).
      let tap = null;
      el.addEventListener('pointerdown', (e) => { tap = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
      el.addEventListener('pointermove', (e) => { if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) tap = null; });
      el.addEventListener('pointerup', (e) => { if (!tap || e.pointerId !== tap.id) return; tap = null; e.preventDefault(); pick(); });
      ['pointercancel', 'pointerleave'].forEach(t => el.addEventListener(t, () => { tap = null; }));
      el.addEventListener('click', (e) => { e.preventDefault(); if (e.detail === 0) pick(); });   // keyboard activation only
      row.appendChild(el); wmCards[i] = { el, am: el.querySelector('i') };
    }
    m.appendChild(row);
  }
}
function refreshWeaponMenu() {
  if (!wmCards) return;
  wmCards.forEach((c, i) => {
    const ok = owned[i] && ammo[i] > 0, cls = (i === cur ? 'cur' : '') + (ok ? '' : ' off'), t = !owned[i] ? '🔒' : ammo[i] === Infinity ? '∞' : String(ammo[i]);
    if (c.el.className !== cls) c.el.className = cls;
    if (c.am.textContent !== t) c.am.textContent = t;
  });
}
function toggleWeaponMenu(force) {
  wmOpen = force === undefined ? !wmOpen : force;
  if (wmOpen && !wmCards) buildWeaponMenu();
  document.getElementById('weaponMenu').style.display = wmOpen ? 'flex' : 'none';
  document.getElementById('btnWeapon').classList.toggle('on', wmOpen);
  document.getElementById('btnMagic').style.visibility = wmOpen ? 'hidden' : 'visible';
  if (wmOpen) {
    refreshWeaponMenu();
    const m = document.getElementById('weaponMenu'); m.scrollTop = m.scrollHeight;   // open on the bottom row, then bring the current weapon into view
    const row = wmCards[cur].el.parentNode;
    if (row.offsetTop - 8 < m.scrollTop) m.scrollTop = Math.max(0, row.offsetTop - 8);
  }
}

/* ======================================================================
   CASTEDDISH - Versi e passi
   Versi dei mostri e passi del giocatore e dei nemici.
   ====================================================================== */

// ---- Monster cries and footsteps (the sounds themselves come from the audio engine) ----
let voices = 0;
function enemyVoice(e, kind) {
  if (!audioCtx || voices >= 8) return;
  const R = { idle: 7, hurt: 9, death: 11 }[kind] * (TYPES[e.type].boss ? 1.6 : 1);
  const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy);
  if (d > R) return;
  const vol = Math.pow(1 - Math.max(0, d - 1.5) / (R - 1.5), 2);
  const seen = d < 2.5 || los(e.x, e.y, player.x, player.y);
  const sn = playBuf((TYPES[e.type].boss ? 'boss' : e.type) + '_' + kind, { vol: 0.95 * vol, pan: relPan(dx, dy), lp: (seen ? 3000 : 600) + 9000 * vol, wet: 0.2, hi: true });
  if (sn) { voices++; sn.addEventListener('ended', () => { voices--; }); }
}
function enemyStep(e) { sfxAt('step_' + (TYPES[e.type].boss ? 'boss' : e.type), e.x, e.y, TYPES[e.type].boss ? 9 : 6.5, TYPES[e.type].boss ? 1.1 : 0.7, false); }
function playerStepTick(moved, liquid) {
  player.sd = (player.sd || 0) + moved;
  if (player.sd < 1.05) return;
  player.sd -= 1.05; player.foot = !player.foot;
  const surf = liquid ? (curFloor === 4 ? 'toxic' : 'water') : ['stone', 'concrete', 'marble', 'mud', 'metal'][curFloor];
  const nw = !!raw['n_step_p_' + surf];   // passi nuovi (campione a livello basso) oppure originali: volume scelto in modo che siano flebili in entrambi i casi
  sfx('step_p_' + surf, nw ? (liquid ? 0.34 : 0.3) : (liquid ? 0.3 : 0.2), player.foot ? 0.15 : -0.15, false);
}
