/* ======================================================================
   CASTEDDISH - Effetti del danno subito (damage-fx.js)
   - Colpo subito: la visuale ha uno scossone nella direzione OPPOSTA al colpo (si gira via dall'attaccante, con un piccolo contraccolpo in su/in giu
     e un'inclinazione nella 3D) e dal lato dello schermo piu vicino al colpo nasce un bagliore che si irradia e svanisce in circa mezzo secondo.
   - Vita che cala: la visuale si colora sempre di piu di rosso (con un battito quando e quasi finita), compaiono gocce di sangue che scivolano
     sullo schermo (piu gocce e piu durature a vita bassa), i suoni diventano ovattati (filtro in audio-controls-weapons.js: audioMuffle)
     e la vista si offusca (sfocatura che cresce).
   Chiamate dal gioco: hurt() -> dmgFxHit(danno, xAttaccante, yAttaccante); update() -> dmgFxUpdate(dt); startGame() -> dmgFxReset().
   I danni continui (fuoco, pozze, contatto) sotto la soglia DMGFX.minHit non fanno scuotere la visuale, ma fanno comunque scendere la vita e quindi
   tingere lo schermo. I numeri qui sotto si possono regolare.
   ====================================================================== */
const DMGFX = { minHit: 3, kick: 0.05, kickMax: 0.14, glowTime: 0.45, maxDrops: 44, blurMax: 3.2, blurFrom: 0.3 };
const dmgFx = { yaw: 0, yv: 0, yawA: 0, pit: 0, pv: 0, roll: 0, rv: 0, glows: [], drops: [], tint: 0, t: 0, spawnT: 0, aT: 0, blurNow: -1, clean: true, cv: null, ctx: null, bl: null, W: 0, H: 0 };

function dmgFxResize() {
  const F = dmgFx; if (!F.cv) return;
  const r = F.cv.getBoundingClientRect(), s = 0.75;   // risoluzione ridotta: bagliori e vignetta sono morbidi, le gocce restano nitide abbastanza
  F.cv.width = Math.max(64, Math.round(r.width * s)); F.cv.height = Math.max(64, Math.round(r.height * s)); F.W = F.cv.width; F.H = F.cv.height;
}
function dmgFxInit() {
  const F = dmgFx; if (F.cv) return true;
  const host = document.getElementById('damageOverlay'); if (!host) return false;   // si inserisce subito sopra la scena e sotto i comandi
  const bl = document.createElement('div'); bl.id = 'dmgBlur'; bl.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
  const cv = document.createElement('canvas'); cv.id = 'dmgFxCanvas'; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  host.insertAdjacentElement('afterend', cv); host.insertAdjacentElement('afterend', bl);
  F.cv = cv; F.ctx = cv.getContext('2d'); F.bl = bl; dmgFxResize(); window.addEventListener('resize', dmgFxResize);
  return true;
}
function dmgFxReset() {
  const F = dmgFx; F.yaw = F.yv = F.pit = F.pv = F.roll = F.rv = 0; F.yawA = 0; F.glows.length = 0; F.drops.length = 0; F.tint = 0; F.blurNow = -1;
  if (F.ctx) { F.ctx.clearRect(0, 0, F.W, F.H); F.clean = true; }
  if (F.bl) { F.bl.style.backdropFilter = F.bl.style.webkitBackdropFilter = 'none'; }
  if (typeof audioMuffle === 'function') audioMuffle(0);
}

// Un colpo: d = danno, (sx, sy) = da dove arriva (se non si sa, es. trappole dal soffitto, il bagliore e su tutti i bordi)
function dmgFxHit(d, sx, sy) {
  if (d < DMGFX.minHit || !dmgFxInit()) return;
  const F = dmgFx, I = Math.min(1, d / 40);
  let phi = null;   // angolo del colpo rispetto a dove guardi: 0 = davanti, positivo = a destra, +-pi = dietro
  if (sx !== undefined && sy !== undefined && isFinite(sx) && isFinite(sy)) {
    let vx = sx - player.x, vy = sy - player.y; const l = Math.hypot(vx, vy);
    if (l > 0.05) { vx /= l; vy /= l; const pl = Math.hypot(player.planeX, player.planeY) || 1; phi = Math.atan2((vx * player.planeX + vy * player.planeY) / pl, vx * player.dirX + vy * player.dirY); }
  }
  const peak = DMGFX.kick + (DMGFX.kickMax - DMGFX.kick) * I, w = 16 * Math.E;   // la molla riporta la visuale al punto di partenza in circa 0,4 s
  if (phi !== null) {
    F.yv += -Math.sin(phi) * peak * w + (Math.random() - 0.5) * 0.02 * w;   // colpo da destra -> la visuale gira a sinistra, e viceversa
    F.pv += Math.cos(phi) * peak * 0.5 * w; F.rv += Math.sin(phi) * peak * 0.6 * w;   // da davanti la testa scatta all'indietro (in su), da dietro in avanti; di lato si inclina
  } else { F.yv += (Math.random() - 0.5) * peak * 0.8 * w; F.pv += -peak * 0.7 * w; }   // colpo senza direzione: la testa si abbassa di colpo
  F.glows.push({ t: 0, dur: DMGFX.glowTime, I, cx: phi === null ? null : 0.5 + 0.56 * Math.sin(phi), cy: phi === null ? null : 0.5 - 0.56 * Math.cos(phi) });
  const n = Math.min(10, 2 + Math.round(d / 7)); for (let i = 0; i < n; i++) dmgFxDrop(phi);
}
function dmgFxDrop(phi) {
  const F = dmgFx; if (F.drops.length >= DMGFX.maxDrops || !F.H) return;
  const S = F.H / 540, g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const x = phi === null ? Math.random() : Math.max(0.02, Math.min(0.98, 0.5 + 0.5 * Math.sin(phi) + g() * 0.3)), y = phi === null ? 0.05 + Math.random() * 0.7 : Math.max(0.03, Math.min(0.85, 0.5 - 0.5 * Math.cos(phi) + g() * 0.3));
  F.drops.push({ x: x * F.W, y: y * F.H, y0: y * F.H, r: (3 + Math.random() * 8) * S, life: 0, max: 6 + Math.random() * 8 + F.tint * 8, slide: 0.8 + Math.random() * 3, v: 0, k: 0.5 + Math.random() });
}

function dmgFxUpdate(dt) {
  if (!dmgFxInit()) return;
  const F = dmgFx; dt = Math.min(dt, 0.05); F.t += dt;
  const hp = Math.max(0, Math.min(100, player.hp)), target = 1 - hp / 100;   // 0 = vita piena, 1 = morto
  F.tint += (target - F.tint) * Math.min(1, dt * (target > F.tint ? 6 : 1.2));
  for (let s = 0; s < 2; s++) {   // molle: la visuale torna a posto con un leggero rimbalzo
    const h = dt / 2;
    F.yv += (-256 * F.yaw - 26 * F.yv) * h; F.yaw += F.yv * h; F.pv += (-256 * F.pit - 26 * F.pv) * h; F.pit += F.pv * h; F.rv += (-256 * F.roll - 26 * F.rv) * h; F.roll += F.rv * h;
  }
  if (Math.abs(F.yaw) < 1e-4 && Math.abs(F.yv) < 1e-3) F.yaw = F.yv = 0;
  if (Math.abs(F.pit) < 1e-4 && Math.abs(F.pv) < 1e-3) F.pit = F.pv = 0;
  if (Math.abs(F.roll) < 1e-4 && Math.abs(F.rv) < 1e-3) F.roll = F.rv = 0;
  const dy = F.yaw - F.yawA; if (dy !== 0) { rotatePlayer(dy); F.yawA = F.yaw; }   // la rotazione e a somma zero: quando la molla si ferma, la mira e tornata dov'era
  for (const g of F.glows) g.t += dt; F.glows = F.glows.filter(g => g.t < g.dur);
  // gocce: se ne aggiungono man mano che la vita cala; scivolano e lasciano una scia
  const want = Math.round(Math.pow(F.tint, 1.25) * 30); F.spawnT -= dt;
  if (F.spawnT <= 0 && F.drops.length < want) { dmgFxDrop(null); F.spawnT = 0.5 / (0.3 + F.tint * 2.5); }
  const S = (F.H || 540) / 540;
  for (const d of F.drops) {
    d.life += dt; if (F.tint < 0.15) d.life += dt * 1.5;   // con la vita quasi piena si asciugano in fretta
    if (d.life > d.slide) { d.v = Math.min(60 * S, d.v + (8 + 18 * d.k) * S * dt * (0.4 + F.tint)); d.y += d.v * dt; d.r = Math.max(1.5 * S, d.r * (1 - 0.012 * dt)); }
  }
  F.drops = F.drops.filter(d => d.life < d.max && d.y < F.H + 20);
  // vista offuscata: sfocatura sopra lo schermo (sotto i comandi), da meta vita in giu
  const b = Math.pow(Math.max(0, (F.tint - DMGFX.blurFrom) / (1 - DMGFX.blurFrom)), 1.3) * DMGFX.blurMax;
  const bv = b < 0.12 ? 0 : b; if ((Math.abs(bv - F.blurNow) > 0.12 || (bv === 0 && F.blurNow !== 0)) && F.bl) { F.blurNow = bv; const v = bv === 0 ? 'none' : 'blur(' + bv.toFixed(1) + 'px)'; F.bl.style.backdropFilter = v; F.bl.style.webkitBackdropFilter = v; }
  F.aT -= dt; if (F.aT <= 0) { F.aT = 0.25; if (typeof audioMuffle === 'function') audioMuffle(F.tint); }   // suoni ovattati: piu bassa la vita, meno alti si sentono
  dmgFxDraw();
}

function dmgFxDraw() {
  const F = dmgFx, c = F.ctx, W = F.W, H = F.H, T = F.tint; if (!c || !W) return;
  if (T < 0.01 && !F.glows.length && !F.drops.length) { if (!F.clean) { c.clearRect(0, 0, W, H); F.clean = true; } return; }
  F.clean = false; c.clearRect(0, 0, W, H);
  if (T > 0.01) {   // rosso: velo su tutto lo schermo e bordi che si scuriscono di sangue; con la vita quasi finita pulsa come un battito
    const beat = T > 0.55 ? 1 + 0.2 * Math.pow(Math.max(0, Math.sin(F.t * 6.8)), 6) : 1;
    c.fillStyle = 'rgba(150,8,8,' + (T * 0.14 * beat).toFixed(3) + ')'; c.fillRect(0, 0, W, H);
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.22, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, 'rgba(110,0,0,0)'); g.addColorStop(0.55, 'rgba(130,4,4,' + (T * 0.22 * beat).toFixed(3) + ')'); g.addColorStop(1, 'rgba(60,0,0,' + Math.min(0.85, (0.12 + 0.7 * T) * beat).toFixed(3) + ')');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  for (const o of F.glows) {   // bagliore dal lato del colpo: nasce piccolo e acceso, si allarga e svanisce
    const u = o.t / o.dur, e = 1 - Math.pow(1 - u, 2), a = Math.pow(1 - u, 1.5) * (0.45 + 0.5 * o.I);
    if (o.cx === null) {
      const g = c.createRadialGradient(W / 2, H / 2, H * (0.95 - 0.55 * e), W / 2, H / 2, H * 1.15);
      g.addColorStop(0, 'rgba(255,60,40,0)'); g.addColorStop(1, 'rgba(255,90,50,' + (a * 0.85).toFixed(3) + ')'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    } else {
      const x = Math.max(-0.06, Math.min(1.06, o.cx)) * W, y = Math.max(-0.06, Math.min(1.06, o.cy)) * H, R = H * (0.12 + 0.95 * e), g = c.createRadialGradient(x, y, R * 0.08, x, y, R);
      g.addColorStop(0, 'rgba(255,240,210,' + a.toFixed(3) + ')'); g.addColorStop(0.35, 'rgba(255,90,50,' + (a * 0.75).toFixed(3) + ')'); g.addColorStop(1, 'rgba(160,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
  }
  for (const d of F.drops) {   // gocce di sangue: scia dietro, corpo con riflesso
    const al = Math.max(0, Math.min(1, (d.max - d.life) / 1.5, d.life / 0.12 + 0.2));
    if (d.y - d.y0 > 3) { c.strokeStyle = 'rgba(110,5,8,' + (0.5 * al).toFixed(3) + ')'; c.lineWidth = d.r * 0.7; c.lineCap = 'round'; c.beginPath(); c.moveTo(d.x, d.y0); c.lineTo(d.x, d.y); c.stroke(); }
    c.save(); c.translate(d.x, d.y); c.scale(1, 1.25); c.globalAlpha = al;
    const g = c.createRadialGradient(-d.r * 0.3, -d.r * 0.3, d.r * 0.1, 0, 0, d.r); g.addColorStop(0, 'rgba(255,150,150,0.85)'); g.addColorStop(0.3, 'rgba(170,12,18,0.95)'); g.addColorStop(1, 'rgba(70,0,5,0.95)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, d.r, 0, 6.2832); c.fill(); c.restore();
  }
}
