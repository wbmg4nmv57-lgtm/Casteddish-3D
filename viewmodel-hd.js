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
