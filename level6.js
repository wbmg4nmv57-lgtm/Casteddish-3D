/* CASTEDDISH - 6º livello: FABBRICA TOSSICA (curFloor === 4) in Three.js. Solo grafica: le regole del gioco non cambiano.
   Usa gli attrezzi di level5.js (KIT3). */
(() => {
const { tex, panel, std, glow, part, joint, cyl, ball, box, cone, blotch, veins, chest, materials } = window.KIT3, TAU = Math.PI * 2, L = { mesh: new Map(), pools: {} };
// forma, colore, bagliore, scala, dettagli
const SPEC = { bk: ['biped', 0xcfc3a0, 0x60ff60, 1, { crown: 1, club: 1 }], golem: ['biped', 0x77716a, 0xffaa30, 1.05, { bulk: 1.9 }], lich: ['float', 0x2a1840, 0x40ff90, 1, { staff: 1 }], knight: ['biped', 0x8a93a3, 0xff3020, 1, { bulk: 1.35, sword: 1, shield: 1 }],
  spider: ['spider', 0x1c1512, 0xff2010, 1.2], inferno: ['biped', 0x3a1208, 0xff5a10, 1.05, { horns: 1, bulk: 1.4 }], cyclops: ['biped', 0x8a6a4a, 0xffd020, 1.08, { one: 1, club: 1, bulk: 1.6 }], vamp: ['biped', 0xb8b0c0, 0xff0030, 0.98, { cape: 1, sword: 1 }],
  wyrm: ['wyrm', 0x2f5a34, 0xffd030, 1.1], storm: ['float', 0x24405f, 0x50c8ff, 1.05, { rings: 1 }], skel: ['biped', 0xd8cfb8, 0xff7020, 0.8, { bulk: 0.6, ribs: 1 }] };
function model(e) {
  const [form, col, gl, sc, o = {}] = SPEC[e.type] || SPEC.skel, g = new THREE.Group(), u = g.userData = { form, legs: [], arms: [], seg: [], ph: 0, a: 0, hp: e.hp, fl: 0 };
  const skin = u.skin = std({ color: col, roughness: e.type === 'knight' ? 0.28 : 0.55, metalness: e.type === 'knight' ? 0.85 : 0.25, normalMap: L.bump }), eye = glow(gl, 2.5), bone = L.bone, iron = L.iron;
  const head = (p, y, z) => { const h = joint(p, 0, y, z); part(h, ball(0.085), skin, 0, 0, 0); if (o.one) part(h, ball(0.03), eye, 0, 0.015, 0.078, false); else for (const s of [-1, 1]) part(h, ball(0.016), eye, s * 0.032, 0.012, 0.076, false);
    for (let i = -2; i <= 2; i++) part(h, cone(0.008, 0.03), bone, i * 0.018, -0.045, 0.072).rotation.x = Math.PI;
    if (o.horns) for (const s of [-1, 1]) part(h, cone(0.025, 0.16), bone, s * 0.085, 0.09, 0).rotation.z = -s * 0.7;
    if (o.crown) for (let i = 0; i < 7; i++) part(h, cone(0.014, 0.08), L.gold, Math.cos(i / 7 * TAU) * 0.065, 0.1, Math.sin(i / 7 * TAU) * 0.065); u.head = h; };
  const limb = (p, len, r) => { part(p, ball(r * 1.25), skin, 0, 0, 0); part(p, cyl(r, r * 0.75, len), skin, 0, -len / 2, 0); return joint(p, 0, -len, 0); };
  const arms = (p, x, y, r) => { for (const s of [-1, 1]) { const a = joint(p, s * x, y, 0); a.rotation.z = s * 0.2; const f = limb(a, 0.2, r); f.rotation.x = -0.5; const h = limb(f, 0.19, r * 0.85); part(h, ball(r * 1.4), skin, 0, 0, 0); u.arms.push(a);
    if (s > 0 && o.sword) { part(h, box(0.02, 0.05, 0.48), iron, 0, 0, 0.26); part(h, box(0.11, 0.025, 0.025), L.gold, 0, 0, 0.05); } if (s > 0 && o.club) part(h, cyl(0.07, 0.025, 0.42), bone, 0, 0, 0.2).rotation.x = Math.PI / 2;
    if (s > 0 && o.staff) { part(h, cyl(0.014, 0.014, 0.8), iron, 0, 0.1, 0.02); part(h, ball(0.05), eye, 0, 0.52, 0.02); } if (s < 0 && o.shield) part(h, box(0.22, 0.3, 0.03), iron, 0, 0.05, 0.06); } };
  if (form === 'biped') { const b = o.bulk || 1, hips = joint(g, 0, 0.42);
    part(hips, ball(0.07 * b), skin, 0, 0, 0); part(hips, cyl(0.03 * b, 0.03 * b, 0.3), skin, 0, 0.14, -0.02);
    if (o.ribs) for (let i = 0; i < 4; i++) part(hips, L.rib, bone, 0, 0.12 + i * 0.05, 0).rotation.x = Math.PI / 2; else { part(hips, ball(0.13 * b), skin, 0, 0.21, 0).scale.set(1, 1.15, 0.7); for (const s of [-1, 1]) part(hips, ball(0.07 * b), e.type === 'knight' ? iron : skin, s * 0.14 * b, 0.29, 0); }
    head(hips, 0.41, 0.03); arms(hips, 0.15 * b + 0.02, 0.29, 0.032 * b);
    for (const s of [-1, 1]) { const t = joint(hips, s * 0.065 * b, 0, 0), k = limb(t, 0.21, 0.04 * b), f = limb(k, 0.2, 0.03 * b); part(f, box(0.07 * b, 0.035, 0.14), skin, 0, 0, 0.035); u.legs.push(t); }
    if (o.cape) part(hips, geo.cape, L.cape, 0, 0.02, -0.08);
  } else if (form === 'float') { const body = joint(g, 0, 0.4); part(body, geo.robe, skin, 0, 0, 0); head(body, 0.38, 0.02); arms(body, 0.14, 0.25, 0.028); u.rings = [];
    if (o.rings) for (let i = 0; i < 3; i++) u.rings.push(part(body, new THREE.TorusGeometry(0.28 + i * 0.05, 0.008, 8, 64), eye, 0, 0.1, 0, false));
  } else if (form === 'spider') { const body = joint(g, 0, 0.3); part(body, ball(0.15), skin, 0, 0, 0.06); part(body, ball(0.23), skin, 0, 0.05, -0.24).scale.z = 1.25; head(body, 0.02, 0.2);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const hip = joint(body, s * 0.1, 0, 0.12 - i * 0.09); hip.userData.y = hip.rotation.y = s * (-0.7 + i * 0.45); const th = joint(hip); th.rotation.z = s * 2.1; const kn = limb(th, 0.28, 0.026); kn.rotation.z = -s * 1.9; const tip = limb(kn, 0.45, 0.018); part(tip, cone(0.014, 0.08), bone, 0, 0, 0).rotation.x = Math.PI; u.legs.push(hip); }
  } else { for (let i = 0; i < 14; i++) { const s = joint(g, 0, 0.14 + Math.max(0, 5 - i) * 0.1, 0.3 - i * 0.11); part(s, ball(0.13 - i * 0.007), skin, 0, 0, 0); part(s, cone(0.022, 0.1), bone, 0, 0.13 - i * 0.006, 0); u.seg.push(s); }
    o.horns = 1; head(u.seg[0], 0.07, 0.08); u.head.scale.setScalar(1.4); }
  g.scale.setScalar(sc); L.scene.add(g); return g;
}
const geo = {};
function anim(m, e, dt) {
  const u = m.userData, k = 1 - Math.exp(-dt * 12), moved = Math.hypot(e.x - (u.x ?? e.x), e.y - (u.y ?? e.y)); u.x = e.x; u.y = e.y; u.ph += moved * 9;
  if (e.hp < u.hp) u.fl = 0.1; u.hp = e.hp; u.fl -= dt; u.skin.emissive.setHex(u.fl > 0 ? 0x661500 : 0);
  if (!e.alive) { const d = Math.min(1, e.deathTimer / 0.9); m.rotation.x = -d * d * 1.45; m.position.y = -d * 0.05; return; }
  u.a += ((e.state === 'attack' ? 1 : 0) - u.a) * k;
  m.position.set(e.x, u.form === 'float' ? 0.07 + 0.05 * Math.sin(tNow * 2.2 + e.x) : 0, e.y); m.rotation.y = Math.atan2(player.x - e.x, player.y - e.y); m.rotation.x = u.form === 'spider' ? -u.a * 0.35 : 0;
  u.legs.forEach((l, i) => { if (u.form === 'spider') { l.rotation.y = l.userData.y + Math.sin(u.ph * 1.4 + i * 1.7) * 0.3; l.position.y = Math.max(0, Math.cos(u.ph * 1.4 + i * 1.7)) * 0.04; } else l.rotation.x = Math.sin(u.ph + i * Math.PI) * 0.65; });
  u.arms.forEach((a, i) => { a.rotation.x = -u.a * (2.3 + 0.4 * Math.sin(tNow * 9 + i)) + (1 - u.a) * (Math.sin(u.ph + (1 - i) * Math.PI) * 0.45 + 0.06 * Math.sin(tNow * 2 + i)); });
  u.seg.forEach((s, i) => { s.position.x = Math.sin(tNow * 3 - i * 0.6) * 0.09 * Math.min(1, i / 3); });
  if (u.head) u.head.rotation.x = -u.a * 0.35 + 0.06 * Math.sin(tNow * 1.7); if (u.rings) u.rings.forEach((r, i) => r.rotation.set(tNow * (1.3 + i), tNow * (0.9 - i * 0.4), 0));
}
function build() {
  const S = L.scene = new THREE.Scene(); S.background = new THREE.Color(0x061007); S.fog = new THREE.FogExp2(0x0b1a0d, 0.085); materials(); L.mesh.clear(); L.pools = {};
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
  const item = (o, fn, x, y, z) => { let m = L.mesh.get(o); if (!m) { try { m = fn(); } catch (err) { m = new THREE.Mesh(box(0.2, 0.2, 0.2), L.gold); } m.traverse((c) => { c.castShadow = true; }); S.add(m); L.mesh.set(o, m); } m.position.set(x, y, z); return m; };
  for (const q of pickups) { if (q.taken) { const m = L.mesh.get(q); if (m) m.visible = false; continue; } item(q, () => t3Pickup(q.kind === 'arm' ? 'arm' + q.t : q.kind === 'ammo' ? 'ammo' + q.w : q.kind), q.x, 0.22 + Math.sin(tNow * 2.5 + q.x) * 0.03, q.y).rotation.y = tNow * 1.5; }
  for (const q of props) { const m = item(q, () => chest(q), q.x, 0, q.y), lid = m.userData.lid; if (lid) lid.rotation.x += ((q.open ? -1.7 : 0) - lid.rotation.x) * Math.min(1, dt * 6); }
  sync('es', eShots, mesh(ball(0.07), () => L.sm.fire), (m, s) => { m.material = L.sm[s.kind] || L.sm.fire; m.position.set(s.x, 0.45, s.y); m.scale.setScalar(s.kind === 'boulder' ? 2.6 : s.kind === 'bullet' ? 0.35 : s.big || 1); m.rotation.set(tNow * 9, tNow * 7, 0); });
  sync('pr', projectiles, mesh(ball(0.03), () => L.sm.bullet), (m, p) => { m.position.set(p.x, p.z === undefined ? 0.45 : p.z, p.y); m.scale.setScalar(p.splash ? 2.2 : 1); });
  sync('ex', explosions, mesh(ball(0.5), () => L.add(0xff8020, 0.8)), (m, x) => { const t = x.timer / x.maxTime; m.position.set(x.x, 0.45, x.y); m.scale.setScalar(0.3 + t * 1.8); m.material.opacity = 0.85 * (1 - t); });
  sync('st', strikes, mesh(L.ringG, () => L.add(0xff2010, 0.8)), (m, s) => { m.position.set(s.x, 0.03, s.y); m.rotation.x = -Math.PI / 2; m.scale.setScalar(s.r); m.material.opacity = 0.45 + 0.4 * Math.sin(tNow * 16); });
  sync('fx', fxs, mesh(L.waveG, () => L.add(0xffffff, 1)), (m, f) => { const t = f.t / f.life; m.position.set(f.x, 0.08, f.y); m.rotation.x = Math.PI / 2; m.scale.setScalar(f.s0 + (f.s1 - f.s0) * t); m.material.opacity = 1 - t; m.material.color.setHex(f.cv === 'ringR' ? 0xff5020 : 0xcfe8ff); });
  sync('fi', fires, mesh(cone(0.5, 1), () => L.add(0xff6a10, 0.5)), (m, f, i) => { const h = 0.4 * Math.min(1, f.life) * (0.8 + 0.2 * Math.sin(tNow * 14 + i)); m.position.set(f.x, h / 2, f.y); m.scale.set(f.r, h, f.r); m.rotation.y = tNow * 3 + i; });
  sync('be', beams, mesh(L.beamG, () => L.add(0xc070ff, 0.85)), (m, b) => { const ex = b.e.x, ey = b.e.y; m.position.set((ex + px) / 2, 0.45, (ey + py) / 2); m.scale.set(1 + Math.random(), 1 + Math.random(), Math.hypot(px - ex, py - ey)); m.lookAt(px, 0.45, py); });
  const R = T3.gl, old = [R.toneMapping, R.toneMappingExposure, R.outputEncoding, R.shadowMap.enabled];
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.render(S, cam);
  [R.toneMapping, R.toneMappingExposure, R.outputEncoding, R.shadowMap.enabled] = old;
}
const load0 = loadFloor, render0 = render3D; let last = 0;
loadFloor = function (p) { L.scene = null; load0(p); };
render3D = function () {
  if (curFloor !== 4 || !gameStarted || typeof THREE === 'undefined') return render0();
  try {
    if (!T3.on) t3Init(); T3.cv.style.display = '';
    const now = performance.now(), dt = Math.min(0.05, (now - (last || now)) / 1000) || 0.016; last = now; draw(dt);
    T3.vmOn = false; if (!T3.vmFailed) { try { t3VMRender(); T3.vmOn = true; } catch (err) { T3.gl.autoClear = true; } }
    ctx.clearRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT); renderGun(); renderMinimap();
    let n = 0; ctx.font = 'bold 10px monospace';
    for (const e of enemies) if (e.alive && TYPES[e.type].boss) { const x = RENDER_WIDTH / 2 - 70, y = 8 + n++ * 18; ctx.fillStyle = '#000b'; ctx.fillRect(x, y + 9, 140, 6); ctx.fillStyle = '#d02818'; ctx.fillRect(x + 1, y + 10, 138 * Math.max(0, e.hp / e.mhp), 4); ctx.fillStyle = '#eee'; ctx.fillText(e.type.toUpperCase(), x, y + 7); }
    return true;
  } catch (err) { console.error('Livello 6:', err); return false; }
};
})();
