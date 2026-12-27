/* ===== 拼字跑酷 — the 3D stage =====
   Presentation only: js/spelling.js moves everything, this file shows it. One region `sp`; the country runs past in
   four recycled strips (STRIP[biome] draws one), so grassland, desert, snow and volcano follow each other without a cut,
   and the sky is a mood for biome × time of day. The letters on the blocks stay on the 2D canvas, on the plane z 0.
   SpellingArt.open(read) → scene; read() = { state, scroll, biome, phase, obstacles, flyers, gems, powerups, dino, shake }.
   One-shots: jump(second), land(), collect(o), hurt(o), shield(), word(), power(kind), gem(g), dodge(), over(), win().
*/
const SpellingArt = (() => {
  let openScene = null;
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && typeof ArcadeItems !== 'undefined' && ArcadeItems.ok && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, lathe, extrude, tube, taper, mirror, mixHex, rngOf, clamp, GOLD, SM, ME, GL } = K, { sin, cos, PI, abs, max, min, floor } = Math, { land, plane, mesh, live, base, WALL, PROP } = T, O = [0, 0, 0];
    const W = 800, H = 340, GY = 295, S = 40, LEN = 16, N = 5;
    land('sp', { m: 'day', nofloor: 1, inside: 1, mm: { exp: .72, fogD: .0012, fogH: .008, rimI: .2 }, f: ['dirt', 0xffffff], k: [0x5cb050, 0xffd050, 0x88c868], s: { stars: 1, disc: [.035, 1.4, 90], dir: [.32, .24, -1] }, far: [0x587898, 0xe0f0ff, 13], air: 0 });

    // biome: [ground, blotches, soil, deep soil, edge]
    const LANDS = [[0x74b84c, 0x8cd060, 0x8a6238, 0x54381e, 0x58a03c], [0xe0b060, 0xf0cc84, 0xc08848, 0x7c5028, 0xd8a050], [0xd4e4f4, 0xf4faff, 0x98b4d0, 0x54708c, 0xeef6ff], [0x54404a, 0x6c4c50, 0x4a2c2c, 0x241214, 0x7a4038]];
    const cell = (b, r, k, x, z, s, h, i) => { const A = (g, p, q) => b.add('m', g, Object.assign({ p, uv: 1.2, ao: 0 }, q)); return { b, L: { halos: [], flames: [], blobs: [] }, r, k, A, W: A, R: A, x, z, h, i, at: 'back', glow() {} }; };
    const PLAN = [   // [piece table, name, colours, z near, z far, count, size, height]
      [['w', 'oak', [0x4c9c44, 0xffc850, 0x84c454], -4.4, -7, 5, 1.7, 1.5], ['w', 'oak', [0x3c8444, 0xffc850, 0x64a84c], -8.5, -12, 5, 2.6, 1.7], ['p', 'flower', [0xff80a0, 0xffd860, 0xffffff], -1.3, -3.4, 5, .9, .7]],
      [['c', 0, 0, -2, -7, 5, 1, 1], ['m', 0, 0, -8, -12, 4, 1, 1], ['b', 0, 0, -1.4, -4, 5, 1, 1]],
      [['w', 'pine', [0x3c7870, 0xffffff, 0xe4f2fc], -4, -7, 6, 1.7, 1.5], ['w', 'pine', [0x346a70, 0xffffff, 0xc8e0f4], -8.5, -12, 6, 2.5, 1.7], ['s', 0, 0, -1.8, -3, 1, 1, 1]],
      [['d', 0, 0, -2.6, -7, 5, 1, 1], ['v', 0, 0, -9, -13, 2, 2.6, 1], ['l', 0, 0, -1.5, -4.5, 4, 1, 1]],
    ];
    const OWN = {
      m(A, b, x, z, r) { b.at([x, -.1, z], [0, r() * 3, 0], 1.5 + r() * .9, () => { let y = 0, w = .9 + r() * .4; const n = 5 + floor(r() * 3); for (let i = 0; i < n; i++) { const h = .22 + r() * .24; A(G.cyl(w * .94, w, h, 9), [(r() - .5) * .08, y + h / 2, 0], { r: [0, r(), 0], s: [1.15, 1, .8], c: [0xd88850, 0xb86038, 0xeaa868, 0xc87040][i % 4] }); y += h; w *= i === n - 3 ? 1.12 : .88; } }); },
      d(A, b, x, z, r) { b.at([x, 0, z], [0, r() * 6, 0], 1 + r() * .7, () => { if (r() < .45) { const c = 0x3a2a2c; A(taper([[0, -.1, 0], [.05, .6, 0], [-.05, 1.2, .05], [.12, 1.7, 0]], u => .15 - u * .1, 16, 9), O, { c }); [[.6, .5, .4], [.9, -.55, .5], [1.2, .35, .4]].forEach(([y, dx, dy]) => A(taper([[0, y, 0], [dx * .6, y + dy * .4, 0], [dx, y + dy, .1]], u => .07 - u * .05, 10, 7), O, { c })); } else for (let i = 0; i < 6; i++) { const h = .4 + r() * 1.1; A(G.cyl(.17, .19, h, 6), [(i % 3 - 1) * .32, h / 2, (i > 2 ? .15 : -.15)], { c: mixHex(0x3c3034, 0x6c5458, r()) }); if (r() < .4) A(G.cyl(.1, .1, .02, 6), [(i % 3 - 1) * .32, h + .01, i > 2 ? .15 : -.15], { c: 0xff6418, k: GL }); } }); },
      c(A, b, x, z, r) { b.at([x, 0, z], [0, r() * 3, 0], .8 + r() * .7, () => { const c = mixHex(0x4c9450, 0x7cb850, r()), F = (X, Y, Z) => .84 + .16 * abs(sin(Math.atan2(Z, X) * 5)); A(G.cap(.2, 1.3, 8, 16), [0, .8, 0], { c, c2: mixHex(c, 0xffffff, .2), fn: F }); mirror(q => { const y = .6 + (q > 0 ? .25 : 0); A(tube([[q * .1, y, 0], [q * .46, y, 0], [q * .5, y + .2, 0], [q * .5, y + .55, 0]], .12, 14, 10), O, { c }); }); A(G.sph(.1, 8, 6), [0, 1.66, 0], { c: 0xff70a0 }); }); },
      b(A, b, x, z, r) { b.at([x, 0, z], [0, r() * 6, 0], .5 + r() * .9, () => { A(G.ico(.3, 1), [0, .12, 0], { s: [1.3, .8, 1], c: mixHex(0xb87848, 0xe8b878, r()) }); if (r() < .4) for (let i = 0; i < 5; i++) A(G.cone(.03, .5, 5), [.35 + i * .04, .2, 0], { r: [(i - 2) * .2, 0, (2 - i) * .2], c: 0xc8b050 }); }); },
      s(A, b, x, z) { b.at([x, 0, z], [0, .2, 0], 1, () => { A(G.sph(.42, 20, 14), [0, .36, 0], { c: 0xf4faff }); A(G.sph(.3, 18, 13), [0, .92, 0], { c: 0xf8fcff }); A(G.sph(.22, 16, 12), [0, 1.34, 0], { c: 0xffffff }); A(G.cone(.045, .24, 8), [0, 1.34, .28], { r: [PI / 2, 0, 0], c: 0xff8030 }); mirror(q => { A(G.sph(.03, 7, 5), [q * .08, 1.42, .19], { c: 0x18181c }); A(tube([[q * .26, .98, 0], [q * .6, 1.2, .05]], .025, 5, 5), O, { c: 0x6a4428 }); }); A(G.tor(.21, .06, 8, 20), [0, 1.14, 0], { r: [PI / 2, 0, 0], c: 0xe04050 }); A(G.cyl(.16, .17, .22, 16), [0, 1.62, 0], { c: 0x2a2a34 }); A(G.cyl(.27, .27, .04, 18), [0, 1.52, 0], { c: 0x2a2a34 }); }); },
      v(A, b, x, z, r) { b.at([x, -.1, z], [0, r() * 6, 0], 2.4 + r(), () => { A(lathe([[0, 0], [1, 0], [.7, .45], [.4, 1.1], [.26, 1.5], [.2, 1.46], [0, 1.36]], 26), O, { c: 0x3c262c, c2: 0x6c4848, fn: (X, Y, Z) => .8 + .2 * abs(sin(Math.atan2(Z, X) * 6 + Y * 3)) }); A(G.sph(.21, 14, 8), [0, 1.44, 0], { s: [1, .4, 1], c: 0xff7020, k: GL }); for (let i = 0; i < 4; i++) { const a = i * 1.7; A(taper([[cos(a) * .2, 1.48, sin(a) * .2], [cos(a + .1) * .42, 1.06, sin(a + .1) * .42], [cos(a) * .72, .46, sin(a) * .72]], u => .05 + u * .03, 12, 7), O, { c: 0xff5418, k: GL }); } }); },
      l(A, b, x, z, r) { A(G.cyl(.5, .5, .03, 18), [x, .02, z], { s: [1.2 + r(), 1, .5], c: 0x2c1614 }); A(G.cyl(.42, .42, .035, 18), [x, .025, z], { s: [1.2 + r() * .6, 1, .5], c: 0xff6418, k: GL }); for (let i = 0; i < 3; i++) A(G.ico(.14 + r() * .1, 0), [x - .8 + i * .7, .06, z + (r() - .5)], { c: 0x5c4044 }); },
    };
    function strip(n, v) {
      const D = LANDS[n], r = rngOf(n * 97 + v * 13 + 5);
      const g = mesh((A, b) => {
        A(G.box(LEN + .4, .3, 30), [0, -.15, -14.2], { c: D[0] });
        for (let i = 0; i < 26; i++) { const z = .4 - Math.pow(r(), 1.4) * 11; A(G.cyl(.5, .5, .012, 14), [(r() - .5) * LEN, .003, z], { s: [.5 + r() * 1.4, 1, .25 + r() * .3], c: mixHex(D[0], D[1], .4 + r() * .6) }); }
        for (let i = 0; i < 26; i++) A(G.sph(.12 + r() * .1, 8, 6), [(r() - .5) * LEN, -.05, .82], { s: [1.5, .6 + r() * .7, .4], c: mixHex(D[4], D[1], r() * .4) });
        for (let i = 0; i < 14; i++) A(G.ico(.05 + r() * .08, 0), [(r() - .5) * LEN, -.35 - r() * .6, .84], { s: [1.4, .9, .5], c: n === 3 && i % 3 === 0 ? 0xff6820 : mixHex(D[2], 0xffffff, .25), k: n === 3 && i % 3 === 0 ? GL : undefined });
        if (n === 0) for (let i = 0; i < 110; i++) { const x = (r() - .5) * LEN, z = .5 - r() * 6; for (let j = 0; j < 3; j++) A(G.cone(.022, .16 + r() * .12, 4), [x + j * .05, .07, z], { r: [0, 0, (j - 1) * .35], c: mixHex(D[0], 0xe8ff90, .3) }); }
        for (const [t, name, k, z0, z1, cnt, size, h] of PLAN[n]) for (let i = 0; i < cnt; i++) {
          const x = (i + .5 + (r() - .5) * .8) / cnt * LEN - LEN / 2, z = z0 + (z1 - z0) * r(), s = size * (.8 + r() * .4);
          if (OWN[t]) OWN[t](A, b, x, z, r, v); else { const c = cell(b, r, k, x, z, s, h * (.85 + r() * .3), i); b.at([x, 0, z], [0, (r() - .5) * .6, 0], s, () => (t === 'w' ? WALL : PROP)[name](c.A, c.W, c)); }
        }
      });
      g.traverse(o => { if (o.isMesh) o.userData.keep = 1; }); return g;
    }
    const cache = {}; const stripOf = (n, v) => cache[n + '/' + v] || (cache[n + '/' + v] = strip(n, v));

    // sky: time of day, then what each country does to it
    const DAY = [{ top: 0x2c80dc, mid: 0xa8d8fc, fog: 0xa8d4f4, sun: 0xfff0c0, key: 0xfff0d0, keyI: 2.3, hemiS: 0xb8dcff, hemiG: 0x86a060, hemiI: 1.05, rim: 0xffffff, exp: .74, sat: 1.2 }, { top: 0x5c4c9c, mid: 0xffa870, fog: 0xe8a080, sun: 0xffc070, key: 0xffc088, keyI: 2.3, hemiS: 0xc89cc8, hemiG: 0x946858, hemiI: 1, rim: 0xffc890, exp: .8, sat: 1.2 }, { top: 0x080c30, mid: 0x2c3c80, fog: 0x283870, sun: 0xa8c0ff, key: 0xa8c0ff, keyI: 1.7, hemiS: 0x6c80d0, hemiG: 0x40486c, hemiI: 1.15, rim: 0x90b0ff, exp: 1.02, sat: 1.15 }, { top: 0x4058a4, mid: 0xf8b4b4, fog: 0xd0a4bc, sun: 0xffd0a0, key: 0xffd4b8, keyI: 2, hemiS: 0xb0a0d8, hemiG: 0x806c70, hemiI: 1.05, rim: 0xffd0c0, exp: .82, sat: 1.15 }];
    const TINT = [null, [0xffd8a0, .22, 0], [0xd0e4ff, .25, -.12], [0xb04030, .34, .1]];
    const skyOf = (n, p) => { const a = DAY[floor(p)], c = DAY[min(3, Math.ceil(p))], u = p % 1, m = {}; for (const k in a) m[k] = /I$|exp|sat/.test(k) ? a[k] + (c[k] - a[k]) * u : mixHex(a[k], c[k], u); const t = TINT[n]; if (t) { for (const k of ['top', 'mid', 'fog', 'hemiS']) m[k] = mixHex(m[k], t[0], t[1]); m.exp += t[2]; } if (n === 2) { m.keyI *= .8; m.hemiI *= .85; } return m; };

    openScene = read => live(Q => {
      const { root } = Q, P = plane({ W, H, S, gy: GY, eye: 2.7, fov: 28 }), { X, Y } = P, strips = []; let run = 0, last = null, moodKey = '', next = 0, legT = 0;
      const far = new THREE.Mesh(new THREE.PlaneGeometry(200, 60), Q.own(base({ rough: .9 }))); far.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3)); far.rotation.x = -PI / 2; far.position.set(0, -.2, -50); root.add(far); const farC = new THREE.Color(LANDS[0][0]), farW = new THREE.Color(LANDS[0][0]);
      const soilC = [0, 1, 2, 3].map(n => LANDS[n].slice(2, 4).map(c => new THREE.Color(c))), soil = [0, 1].map(i => { const g = new THREE.BoxGeometry(60, .7, .1), m = new THREE.Mesh(g, Q.own(base({ rough: .95 }))); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(72).fill(1), 3)); m.position.set(0, -.35 - i * .7, .8 - i * .01); m.material.color.copy(soilC[0][i]); root.add(m); return m; });
      const lay = (n, x) => { const v = next++ % 3, g = stripOf(n, v).clone(); g.traverse(o => { if (o.isMesh) o.userData.keep = 1; }); g.position.set(x, 0, next % 2 * -.004); g.biome = n; root.add(g); strips.push(g); };
      const st0 = read(); for (let i = 0; i < N; i++) lay(st0.biome, (i - 1.5) * LEN);
      for (let n = 0; n < 4; n++) for (let v = 0; v < 3; v++) Q.later(900 + n * 1500 + v * 450, () => stripOf(n, v));
      // the sky dome's stars
      let dome = null; RelicArt.kit.scene.traverse(o => { if (!dome && o.userData && o.userData.u && o.userData.u.uDisc) dome = o.userData.u; });

      // the dinosaur, facing +x
      const D = new THREE.Group(), part = (p, fn, host) => { const g = mesh(fn); g.position.set(...p); (host || D).add(g); return g; }, GR = 0x4ecca3, G2 = 0xb8f4d8, GD = 0x2c9c78, SKN = [0, .04, 0, .15];
      const body = part([0, .62, 0], A => { A(taper([[-.3, -.08, 0], [-.1, 0, 0], [.1, .12, 0], [.2, .34, 0]], u => .26 - u * .06, 22, 18), O, { c: GR, c2: mixHex(GR, 0xffffff, .2), k: SKN }); A(G.sph(.2, 16, 12), [.06, .02, 0], { s: [1.05, 1.2, .9], c: G2, k: SKN }); for (let i = 0; i < 5; i++) A(G.cone(.07 - abs(i - 2) * .008, .17, 5), [-.36 + i * .1, .2 + i * .075, 0], { r: [0, 0, .7 - i * .06], s: [1, 1, .5], c: 0xffc040 }); });
      const head = part([.24, .4, 0], A => { A(G.sph(.27, 22, 16), [.06, .14, 0], { s: [1, .95, .92], c: GR, c2: mixHex(GR, 0xffffff, .25), k: SKN }); A(G.sph(.21, 20, 14), [.26, .07, 0], { s: [1.15, .75, .95], c: GR, k: SKN }); A(G.sph(.17, 16, 10), [.25, -.02, 0], { s: [1.15, .5, .9], c: G2, k: SKN }); mirror(q => { A(G.sph(.085, 14, 10), [.12, .24, q * .17], { c: 0xffffff, k: SM }); A(G.sph(.05, 10, 8), [.16, .245, q * .222], { c: 0x18181c, k: SM }); A(G.sph(.017, 6, 5), [.18, .27, q * .255], { c: 0xffffff, k: GL }); A(G.sph(.016, 6, 5), [.48, .12, q * .06], { c: GD }); A(G.sph(.045, 8, 6), [.2, .1, q * .2], { s: [1, .7, .5], c: 0xff90a0 }); }); for (let i = 0; i < 3; i++) A(G.cone(.06, .16, 5), [-.05 - i * .1, .39 - i * .09, 0], { r: [0, 0, .5 + i * .35], s: [1, 1, .5], c: 0xffc040 }); }, body);
      const tail = part([-.28, -.05, 0], A => { A(taper([[.06, 0, 0], [-.22, .02, 0], [-.44, .16, 0], [-.6, .34, 0]], u => .2 - u * .175, 20, 14), O, { c: GR, k: SKN }); for (let i = 0; i < 3; i++) A(G.cone(.05, .13, 5), [-.14 - i * .14, .19 + i * .07, 0], { r: [0, 0, .5], s: [1, 1, .5], c: 0xffc040 }); }, body);
      const legs = [-1, 1].map(q => part([-.04, .42, q * .15], A => { A(G.sph(.16, 14, 10), [0, -.02, 0], { s: [1, 1.25, .8], c: GR, k: SKN }); A(G.cap(.075, .16, 5, 10), [-.01, -.22, 0], { c: GR, k: SKN }); A(G.sph(.1, 12, 8), [.05, -.36, 0], { s: [1.5, .6, 1], c: GD, k: SKN }); }));
      const arms = [-1, 1].map(q => part([.2, .12, q * .18], A => { A(G.cap(.045, .12, 5, 8), [.05, -.07, 0], { r: [0, 0, .8], c: GD, k: SKN }); }, body));
      const spot = Q.blob(1.1, .7); root.add(spot); root.add(D); D.scale.setScalar(1.06); const aura = Q.sprite(K.TX.soft, 0xffd040, 1); aura.visible = true; aura.renderOrder = -1;
      const bub = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), Q.own(K.shader({ transparent: true, add: true, v: 'varying vec3 vN, vE; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vE = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', f: 'varying vec3 vN, vE; void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(vE))), 2.); gl_FragColor = vec4(vec3(.25, .7, 1.) * (f * 1.2 + .06), 1.); }' }))); bub.visible = false; root.add(bub);

      // blocks, birds, gems, power-ups: one model per game object, made when it appears
      const pool = new Map();
      const crate = o => mesh(A => {
        const w = o.w / S, h = o.h / S, c = parseInt(o.color.slice(1), 16), c2 = mixHex(c, 0xffffff, .28), d = mixHex(c, 0x180820, .35);
        if (o.shapeType === 'diamond') { A(G.oct(.5, 0), [0, h / 2, -w * .3], { s: [w, h, w * .6], c, c2, k: [.1, .18, 0, 0] }); A(G.rbox(w * .56, h * .46, .06, .03), [0, h / 2, -.03], { c: d }); }
        else if (o.shapeType === 'round') { A(G.sph(w / 2, 24, 18), [0, h / 2, -w / 2], { c, c2, k: SM }); A(G.cyl(w * .36, w * .36, .05, 26), [0, h / 2, -.05], { r: [PI / 2, 0, 0], c: d }); }
        else if (o.shapeType === 'cactus') { A(G.rbox(w * .72, h, w * .6, .16), [0, h / 2, -w * .3], { c, c2 }); mirror(q => A(tube([[q * w * .3, h * (q > 0 ? .42 : .6), -w * .3], [q * w * .56, h * (q > 0 ? .42 : .6), -w * .3], [q * w * .58, h * (q > 0 ? .7 : .84), -w * .3]], .09, 12, 9), O, { c })); for (let i = 0; i < 12; i++) A(G.cone(.012, .09, 4), [((i * .37) % 1 - .5) * w * .7, h * ((i * .23) % 1), .02], { r: [PI / 2, 0, 0], c: 0xffffff }); A(G.sph(.09, 8, 6), [w * .1, h + .03, -w * .3], { c: 0xff70a0 }); A(G.rbox(w * .6, .5, .04, .06), [0, h / 2, -.01], { c: d }); }
        else { A(G.rbox(w, h, w * .8, .08), [0, h / 2, -w * .4], { c, c2, k: SM }); A(G.rbox(w * .78, min(h * .8, h - .16), .03, .05), [0, h / 2, -.004], { c: d }); for (const x of [-1, 1]) for (const y of [.07, h - .07]) A(G.sph(.026, 7, 5), [x * (w / 2 - .06), y, 0], { c: 0xffe8a0, k: ME }); }
      });
      const bird = () => { const g = new THREE.Group(); g.add(mesh(A => { A(taper([[-.4, 0, 0], [-.1, .03, 0], [.3, 0, 0], [.52, .02, 0]], u => .05 + .15 * sin(min(1, u * 1.25) * PI), 20, 12), O, { c: 0x7a4a2c, c2: 0xa87048 }); A(G.sph(.15, 14, 10), [-.38, .08, 0], { c: 0xfff4e4 }); A(G.cone(.06, .2, 8), [-.55, .05, 0], { r: [0, 0, PI / 2 + .25], c: 0xffb020 }); mirror(q => { A(G.sph(.03, 7, 5), [-.46, .13, q * .1], { c: 0x18181c }); A(G.rbox(.12, .025, .03, .01), [-.45, .18, q * .1], { r: [0, 0, -.4], c: 0x5a3018 }); }); A(extrude([[.3, -.02], [.66, -.14], [.7, 0], [.66, .14], [.3, .02]], .03), [0, .0, 0], { r: [PI / 2, 0, 0], c: 0xfff4e4 }); })); g.wings = [-1, 1].map(q => { const w = mesh(A => A(extrude([[-.22, 0], [.2, 0], [.3, .34], [.22, .66], [.1, .84], [.04, .7], [-.08, .5]].map(p => [p[0], p[1] * q]), .035, .01), [0, .05, q * .08], { r: [PI / 2, 0, 0], c: 0x5c3420, c2: 0x9a6038 })); g.add(w); return w; }); return g; };
      const orb = kind => { const g = new THREE.Group(), it = kind === 'magnet' ? ArcadeItems.build('🧲') : null; if (it) { it.g.scale.setScalar(.6); it.g.position.y = -.3; g.add(it.g); g.it = it; } else g.add(mesh(A => kind === 'shield' ? (A(extrude([[-.26, .24], [0, .32], [.26, .24], [.24, -.06], [0, -.34], [-.24, -.06]], .1, .03), [0, 0, -.05], { c: 0x3c90f0, c2: 0x90d0ff, k: SM }), A(extrude([[-.05, .2], [.05, .2], [.05, -.2], [-.05, -.2]], .04), [0, 0, .07], { c: 0xffffff }), A(extrude([[-.16, .08], [.16, .08], [.16, -.02], [-.16, -.02]], .04), [0, 0, .07], { c: 0xffffff })) : (A(lathe([[.0, -.26], [.2, -.24], [.18, -.12], [.03, 0], [.18, .12], [.2, .24], [0, .26]], 20), O, { c: 0xffe0a0, c2: 0xfff4d0, k: [.1, .2, 0, 0] }), [-.28, .28].forEach(y => A(G.cyl(.24, .24, .06, 20), [0, y, 0], { c: 0xb06828 }))))); const h = Q.sprite(K.TX.soft, { shield: 0x4090ff, magnet: 0xff5080, slow: 0xffd050 }[kind], 1); h.visible = true; h.material.opacity = .7; h.scale.setScalar(1.7); root.remove(h); g.add(h); return g; };
      const gem = () => mesh(A => { A(G.cone(.24, .32, 6), [0, -.13, 0], { r: [PI, 0, 0], c: 0x40a8ff, c2: 0xa0e8ff, k: [.2, .35, 0, 0] }); A(G.cyl(.15, .24, .12, 6), [0, .09, 0], { c: 0x80d0ff, c2: 0xe0f8ff, k: [.2, .4, 0, 0] }); });
      const drop = g => { if (g.it) g.it.dispose(); Q.kill(g); };
      const sync = (list, make, place) => { for (const o of list) { if (o.hit) continue; let g = pool.get(o); if (!g) { g = make(o); root.add(g); pool.set(o, g); g.age = 0; } g.seen = 1; place(o, g); } };

      let flipAt = 0, duck = 0, lx = X(106), stretch = 0, sadT = 0, joy = 0;
      return {
        frame(dt, t) {
          const s = read(), idle = s.state !== 'running'; P.dx = s.shake ? Q.R(-1, 1) * s.shake * .012 : 0; P.dy = s.shake ? Q.R(-1, 1) * s.shake * .012 : 0; P.apply();
          let mv = last === null ? 0 : max(0, s.scroll - last) / S; last = s.scroll; if (s.state === 'idle') mv = Q.rm ? 0 : dt * 1.6; run += mv; if (mv > 3) mv = 3;
          for (const g of strips) g.position.x -= mv;
          for (let i = strips.length - 1; i >= 0; i--) if (strips[i].position.x < -2.25 * LEN) { const x = strips[i].position.x + N * LEN; root.remove(strips[i]); strips.splice(i, 1); lay(s.biome, x); }
          // a new country: whatever is still out of sight is laid again at once
          for (let i = strips.length - 1; i >= 0; i--) if (strips[i].biome !== s.biome && strips[i].position.x > LEN / 2 + 13) { const x = strips[i].position.x; root.remove(strips[i]); strips.splice(i, 1); lay(s.biome, x); }
          const mk = s.biome + '/' + Math.round(s.phase * 8); if (mk !== moodKey) { K.moodTo(skyOf(s.biome, clamp(s.phase, 0, 3)), moodKey ? 2600 : 10); moodKey = mk; farW.set(LANDS[s.biome][0]); }
          farC.lerp(farW, min(1, dt * .8)); far.material.color.copy(farC); soil.forEach((m, i) => m.material.color.lerp(soilC[s.biome][i], min(1, dt * 1.2)));
          if (dome) { const n = clamp(1 - abs(s.phase - 2) * 1.2, 0, 1); dome.uDisc.value.w = n; }
          // the runner
          const d = s.dino, y = Y(d.y), air = d.jumping; duck += ((d.duck ? 1 : 0) - duck) * min(1, dt * 16); legT += mv * 3.2; if (stretch > 0) stretch = max(0, stretch - dt * 5); joy = max(0, joy - dt); sadT = max(0, sadT - dt);
          const sq = d.squash > 0 ? 1 : 0; D.position.set(lx, max(0, y), 0); const a = sin(legT);
          D.scale.set(1.06 * (1 + sq * .12 + duck * .12 - stretch * .05), 1.06 * (1 - sq * .16 - duck * .36 + stretch * .09), 1.06); D.rotation.z = air ? clamp(d.vy * -.03, -.25, .25) : -duck * .06; if (d.jumps > 1 && air) D.rotation.z -= clamp((t - flipAt) / .45, 0, 1) * TAU * (Q.rm ? 0 : 1);
          const over = s.state === 'gameover'; legs[0].rotation.z = air ? .7 : over ? 0 : a * .85; legs[1].rotation.z = air ? -.4 : over ? 0 : -a * .85; body.position.y = .62 + (air || over ? 0 : abs(cos(legT)) * .06); tail.rotation.z = sin(t * 6) * .08 + (air ? -.25 : 0); tail.rotation.y = sin(legT * .5) * .22; head.rotation.z = over ? -.5 : sin(legT * 2) * .05 + duck * .2 + (sadT ? -.25 : 0); arms.forEach((q, i) => { q.rotation.z = joy > 0 ? 2.2 + sin(t * 18 + i) * .3 : sin(legT * 2 + i * 2) * .4; });
          spot.position.set(lx, .02, 0); const k = clamp(1 - y / 4, .3, 1); spot.scale.set(1.2 * k, 1, .7 * k);
          if (!Q.rm && !idle && !air && Math.random() < mv * 1.3) Q.cloud(lx - .3, .08, .1, -1.2, .5, 0, .5, .35, [0xd8c8a0, 0xf0d8a8, 0xffffff, 0x807078][s.biome], .5);
          const tc = [0, 0xffc828, 0xff6420, 0][d.tier]; aura.position.set(lx, max(0, y) + .7, -.5); aura.scale.setScalar(d.tier ? 2.4 + d.tier * .5 + sin(t * 8) * .15 : .01); if (d.tier === 3) aura.material.color.setHSL((t * .7) % 1, .9, .55); else if (tc) aura.material.color.set(tc); aura.material.opacity = d.tier ? .7 : 0;
          if (d.tier && !Q.rm && Math.random() < dt * 12 * d.tier) K.emit(lx - .2 + Q.R(-.3, .3), max(0, y) + Q.R(.1, 1), .1, -2, Q.R(.2, 1.4), 0, .7, .8, d.tier === 2 ? [2, .7, .15] : d.tier === 1 ? [1.8, 1.4, .3] : [Q.R(.4, 2), Q.R(.4, 2), Q.R(.4, 2)], -.5, 1);
          bub.visible = d.shield; if (d.shield) { bub.position.set(lx + .05, max(0, y) + .68, 0); bub.scale.setScalar(.95 + sin(t * 4) * .03); }
          // everything that comes towards it
          for (const g of pool.values()) g.seen = 0;
          sync(s.obstacles, crate, (o, g) => { g.age += dt; g.position.set(X(o.x + o.w / 2), 0, 0); });
          sync(s.flyers, bird, (o, g) => { g.position.set(X(o.x + o.w / 2), Y(o.y + o.h / 2) + sin(t * 5 + o.w) * .05, 0); const f = sin(t * 13); g.wings[0].rotation.x = -f * .75; g.wings[1].rotation.x = f * .75; });
          sync(s.gems, gem, (o, g) => { g.position.set(X(o.x), Y(o.y + sin(o.bob) * 5), 0); g.rotation.y = t * 2.4; });
          sync(s.powerups, o => orb(o.kind), (o, g) => { g.position.set(X(o.x), Y(o.y + sin(o.bob) * 5), 0); g.rotation.y = sin(t * 2) * .5; });
          for (const [o, g] of pool) if (!g.seen) { pool.delete(o); drop(g); }
          if (!Q.rm && s.biome === 2 && Math.random() < dt * 22) K.emit(Q.R(-10, 12), 6.5, Q.R(-5, 1), -1.6, -1.2, 0, 5, .55, [.9, 1, 1.2], .1, 1);
          if (!Q.rm && s.biome === 3 && Math.random() < dt * 12) K.emit(Q.R(-10, 12), .1, Q.R(-6, 1), -1, Q.R(.8, 2), 0, 2.4, .7, [2, .7, .15], -.2, 1);
        },
        jump(two) { stretch = 1; if (two) flipAt = Q.t; Q.puff(lx, max(0, D.position.y) + .1, .1, two ? 5 : 4, two ? 0xb0e8ff : 0xe8dcc0, .6); },
        land() { Q.puff(lx, .05, .2, 4, 0xe8dcc0, .6); },
        collect(o) { const x = X(o.x + o.w / 2), y = o.h / S / 2; joy = .4; Q.flash(x, y, .2, 0xffd040, 1.6); Q.burst(x, y, .3, 0xffd040, 36, { speed: 3, up: 1.6, grav: 4, life: .8, gain: 4 }); Q.burst(x, y, .3, parseInt((o.color || '#ffffff').slice(1), 16), 20, { speed: 3.4, up: 1.4, grav: 5, life: .7, gain: 3 }); },
        hurt(o) { const x = o && o.x !== undefined ? X(o.x + o.w / 2) : lx; sadT = .5; Q.flash(x, .7, .2, 0xff4030, 1.6); Q.puff(x, .6, .2, 6, 0xffb0a0, .9); Q.burst(x, .7, .3, 0xff5030, 30, { speed: 3, up: 1.6, grav: 5, life: .8, gain: 3 }); },
        shield() { Q.flash(lx, D.position.y + .7, .3, 0x50b0ff, 2.6); Q.burst(lx, D.position.y + .7, .3, 0x70c8ff, 40, { speed: 4, up: .5, grav: 1, life: .8, gain: 4 }); },
        power(k) { Q.flash(lx, D.position.y + .8, .3, { shield: 0x4090ff, magnet: 0xff5080, slow: 0xffd050 }[k], 2.2); },
        gem(g) { Q.flash(X(g.x), Y(g.y), .2, 0x60b8ff, 1.1); Q.burst(X(g.x), Y(g.y), .2, 0x80d0ff, 18, { speed: 2, up: 1, grav: 2, life: .6, gain: 4 }); },
        dodge() { for (let i = 0; i < 3; i++) Q.cloud(lx + Q.R(-.3, .5), 1.2, .2, -3, .1, 0, .4, .4, 0xffffff, .5); },
        word() { joy = 1.2; for (let i = 0; i < 3; i++) Q.later(i * 160, () => { const x = Q.R(-3, 6), y = Q.R(3, 5), c = [0xffd040, 0x60e0a0, 0xff80b0][i]; Q.flash(x, y, -2, c, 2); Q.burst(x, y, -2, c, 50, { speed: 3.4, up: .5, grav: 2, life: 1.2, gain: 5 }); }); },
        over() { Q.puff(lx, .4, .2, 8, 0xc8c0d0, 1.4); },
        win() { for (let i = 0; i < 8; i++) Q.later(i * 220, () => { const x = Q.R(-8, 8), y = Q.R(2.6, 5.6), c = [0xff6080, 0xffd050, 0x70e0ff, 0xb090ff][i % 4]; Q.flash(x, y, -2, c, 2.4); Q.burst(x, y, -2, c, 70, { speed: 3.8, up: .5, grav: 1.8, life: 1.4, gain: 5 }); }); joy = 6; },
        end() { for (const g of pool.values()) if (g.it) g.it.dispose(); },
      };
    });
  });
  return { ok: !!ok, open: read => openScene(read) };
})();
