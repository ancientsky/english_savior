/* ===== Word Slingshot — the 3D range =====
   Presentation only. Regions sg0…sg3 follow SCENES in js/sling.js (meadow, desert, snow, sunset). The camera is a
   PlaneStage plane: the bodies stand exactly where js/sling.js computes them, and the 2D canvas in front keeps the
   words, the aiming dots, the numbers and the sparks. SlingArt.open(i, read) → scene; read() returns the live state
   { crates, obstacles, platforms, balloons, birds, bird, queue } every frame. scene.boom/hit/pop/launch are one-shots.
*/
const SlingArt = (() => {
  let openScene = null;
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, extrude, tube, taper, mirror, mixHex, lin, lerp, clamp, GOLD, SM, ME, GL } = K, { sin, cos, PI, abs } = Math, { land, plane, mesh, live, base, solid } = T;
    const LANDS = [
      { m: 'day', mm: { exp: .66 }, f: ['grass', 0x84c058], k: [0x5cac48, 0xffd050, 0x8cc850], far: [0x6a9a70, 0xe8f4f0, 13], far2: [0x7cba5c, 0x98cc68, 5], air: 'leaf',
        rows: [{ w: 'oak', n: 11, s: 2, z: -9, h: 1.4 }, { w: 'oak', n: 13, s: 2.6, z: -14, h: 1.6, k: [0x3c8c48, 0xffd050, 0x68a848] }], land: ['barn', 8.4, -10.5, .8], props: 'flower@-3.6,-2.6 flower@-1.2,-3.6 flower@1.8,-2.8 flower@4.6,-3.2 flower@7.4,-2.4 shroom@-7.6,-2.2 flower@-6,-4 flower@0.4,1.8,.8 flower@6.2,1.9,.8 flower@-4.6,1.8,.8' },
      { m: 'day', mm: { top: 0x3a90c8, mid: 0xf8dca0, fog: 0xf0cc90, hemiG: 0xb08858, key: 0xffe8b8, exp: .64 }, f: ['sand', 0xf0c878], k: [0xe0b070, 0xd86838, 0xc09050], far: [0xc88850, 0xf0c080, 15], far2: [0xe0a860, 0xf4cc88, 5],
        rows: [{ w: 'crag', n: 7, s: 2, z: -11, h: 1.5, k: [0xc07848, 0xffb060, 0xd89858] }], land: ['temple', 5.8, -12, .75], props: 'bones@-3.4,-2.8 leaves@2.4,-3 bones@6.6,-2.6 urn@-6.8,-3,1.1 urn@4.4,-3.4',
        extra(b, c) { const cactus = (x, z, s) => b.at([x, 0, z], [0, x, 0], s, () => { const g = 0x4a9a58, f = (X, y, Z) => .84 + .16 * cos(Math.atan2(Z - z, X - x) * 9); c.A(G.cap(.24, 1.5, 8, 18), [0, .95, 0], { c: g, fn: f }); mirror(q => c.A(tube([[q * .2, .7 + q * .2, 0], [q * .6, .75 + q * .2, 0], [q * .62, 1.5 + q * .15, 0]], .13, 14, 10), [0, 0, 0], { c: mixHex(g, 0xc0f080, .12) })); c.A(G.sph(.13, 9, 7), [0, 1.95, 0], { c: 0xff70a0 }); }); cactus(-5.4, -3.6, 1.1); cactus(1, -5, 1.4); cactus(7.6, -4.4, 1); cactus(-8.4, -5, 1.5); } },
      { m: 'snow', mm: { exp: .6, keyI: 1.9, rimI: .25, hemiI: .8 }, f: ['snow', 0xc4d4e6], k: [0x3c8068, 0xe8f4ff, 0x58987c], far: [0x7898b8, 0xffffff, 17], far2: [0xb8d0e4, 0xffffff, 6], air: 'snow',
        rows: [{ w: 'pine', n: 12, s: 2, z: -8, h: 1.5, k: [0x8cc0b8, 0xe8f4ff, 0x58987c] }, { w: 'pine', n: 13, s: 2.8, z: -13, h: 1.6, k: [0x5c9c94, 0xe8f4ff, 0x58987c] }], land: ['peaks', 6.6, -13, .8], props: 'lamp@-7.4,-3,1.1 lamp@4.4,-4,1.1',
        extra(b, c) { const man = (x, z, s) => b.at([x, 0, z], [0, -x * .05, 0], s, () => { c.A(G.sph(.5, 20, 14), [0, .42, 0], { c: 0xffffff }); c.A(G.sph(.36, 18, 13), [0, 1.05, 0], { c: 0xffffff }); c.A(G.cone(.06, .3, 8), [0, 1.08, .45], { r: [PI / 2, 0, 0], c: 0xff8830 }); mirror(q => { c.A(G.sph(.045, 8, 6), [q * .12, 1.18, .33], { c: 0x202028 }); c.A(tube([[q * .4, .6, 0], [q * .8, .85, .1]], .03, 4, 5), [0, 0, 0], { c: 0x6a4428 }); }); c.A(G.tor(.3, .08, 7, 20), [0, .8, 0], { r: [PI / 2, 0, 0], c: 0xe04050 }); c.A(G.cyl(.26, .26, .34, 18), [0, 1.5, 0], { c: 0x2c2c40 }); c.A(G.cyl(.42, .42, .05, 20), [0, 1.35, 0], { c: 0x2c2c40 }); }); man(-3.4, -3.4, 1); man(8, -4, 1.2); } },
      { m: 'dusk', mm: { exp: .72 }, s: { disc: [.07, 5, 5], dir: [.28, .1, -1] }, f: ['grass', 0x9aa050], k: [0xe08848, 0xffd070, 0xc8a048], far: [0x7a5a90, 0xffb088, 13], far2: [0x8a6878, 0xe0a070, 5], sea: 1, depth: 26, air: 'fly',
        rows: [{ w: 'palm', n: 6, s: 2.2, z: -8, h: 1.7, w2: 4.4, k: [0x4a7a48, 0xffb060, 0x8a9a48] }], land: ['light', -7.4, -11, 1], props: 'lantern@-6.2,-3 lantern@7.2,-3.4 leaves@-2.6,-3 leaves@3.4,-3.4 flower@0.6,-2.8 flower@5.4,1.8,.8 leaves@-4,1.8,.8' },
    ];
    LANDS.forEach((Q, i) => land('sg' + i, Q));

    // ---- birds: round, looking right (+x)
    const BIRD = {
      chick: { c: 0xffd838, w: 0xf0b020, b: 0xff8020 }, dash: { c: 0x3c90e8, w: 0x2468b8, b: 0xffb030, crest: 1 }, split: { c: 0x2c3850, w: 0x1c2438, b: 0xffa030, belly: 1 },
      bomb: { c: 0xf4f0ea, w: 0xe0d4c8, b: 0xffb030, comb: 1, brow: 1 }, falcon: { c: 0x9a6c40, w: 0x74502c, b: 0xffc040, ears: 1, big: 1 },
    };
    const makeBird = type => { const Q = BIRD[type] || BIRD.chick, g = new THREE.Group(), body = mesh(A => {
      A(G.sph(.34, 24, 18), [0, 0, 0], { s: [1.04, 1, .96], c: mixHex(Q.c, 0x302020, .12), c2: Q.c, k: [0, .04, 0, .3] });
      if (Q.belly || Q.ears) A(G.sph(.29, 18, 14), [.08, -.06, 0], { s: [1, .9, .98], c: Q.belly ? 0xffffff : 0xf0d8b0 }); else A(G.sph(.27, 18, 14), [.09, -.1, 0], { s: [1, .8, .98], c: mixHex(Q.c, 0xffffff, .5) });
      A(G.cone(.1, .24, 9), [.42, -.02, .06], { r: [0, 0, -PI / 2], s: [1, 1, .9], c: Q.b, k: SM });
      for (const z of [-.13, .21]) { const e = Q.big ? .115 : .09; A(G.sph(e, 14, 10), [.24, .1, z], { s: [.7, 1, 1], c: 0xffffff, k: SM }); A(G.sph(e * .55, 10, 8), [.3, .1, z + .015], { c: 0x201418, k: SM }); A(G.sph(e * .2, 6, 5), [.345, .135, z + .03], { c: 0xffffff, k: GL }); }
      if (Q.brow) for (const z of [-.13, .21]) A(G.rbox(.05, .045, .2, .015), [.3, .21, z], { r: [z > 0 ? .5 : -.5, 0, 0], c: 0x3a2020 });
      if (Q.comb) for (let i = 0; i < 3; i++) A(G.sph(.085 - abs(i - 1) * .015, 9, 7), [.1 - i * .1, .36 + (i === 1 ? .03 : 0), 0], { c: 0xe83038 });
      if (Q.comb) A(G.sph(.06, 8, 6), [.34, -.17, .06], { s: [.8, 1.4, .8], c: 0xe83038 });
      if (Q.crest) for (let i = 0; i < 3; i++) A(G.cone(.05, .26, 6), [-.08 - i * .07, .36 - i * .04, 0], { r: [0, 0, .5 + i * .3], c: Q.w });
      if (Q.ears) for (const z of [-.18, .2]) A(G.cone(.07, .2, 6), [0, .38, z], { r: [z * 1.4, 0, .2], c: Q.w });
      if (type === 'chick') for (let i = 0; i < 3; i++) A(tube([[0, .3, 0], [(i - 1) * .05, .4, 0], [(i - 1) * .1 - .03, .44, 0]], .016, 5, 5), [0, 0, 0], { c: Q.w });
      for (const d of [-.25, 0, .25]) A(G.sph(.13, 9, 6), [-.38, .06 + d * .2, d * .3], { s: [1.4, .35, .7], r: [0, 0, -.4 + d], c: Q.w });
      for (const z of [-.1, .12]) A(G.sph(.055, 8, 6), [.03, -.35, z], { s: [1.5, .5, 1], c: Q.b });
    }); g.add(body); const wing = mesh(A => A(G.sph(.2, 14, 9), [-.08, 0, 0], { s: [1.25, .8, .3], r: [0, 0, .25], c: Q.w }), null, [0, .0, .33]); g.add(wing); g.userData.wing = wing; return g; };

    // ---- crates: front face = the logical rectangle at z 0
    const D = .84, GIFT = 0xfff8ec;
    const CRATE = {
      wood(A, w, h) { A(G.rbox(w, h, D, .03), [0, 0, -D / 2], { c: 0xb87c40 }); for (let i = 0; i < 4; i++) A(G.box(w * .98, h / 4 - .035, .03), [0, (i - 1.5) * h / 4, .0], { c: i % 2 ? 0xd09650 : 0xc48844 }); mirror(q => { A(G.rbox(.12, h + .02, .1, .02), [q * (w / 2 - .05), 0, 0], { c: 0x96602c }); A(G.rbox(w + .02, .12, .1, .02), [0, q * (h / 2 - .05), .005], { c: 0x96602c }); mirror(p => A(G.sph(.03, 7, 5), [q * (w / 2 - .05), p * (h / 2 - .05), .06], { c: 0xd8dce4, k: ME })); A(G.box(.06, h, D), [q * w / 2, 0, -D / 2], { c: 0xa06a34 }); }); },
      cardboard(A, w, h) { A(G.rbox(w, h, D, .02), [0, 0, -D / 2], { c: 0xd8b078 }); A(G.box(w + .01, .26, D + .02), [0, 0, -D / 2], { c: 0xb87840 }); A(G.box(w + .02, .03, D + .03), [0, .04, -D / 2], { c: 0xe8c090 }); A(G.box(w, .02, D * .48), [0, h / 2 + .06, -.1], { r: [.35, 0, 0], c: 0xe4c08c }); A(G.box(w, .02, D * .48), [0, h / 2 + .06, -D + .1], { r: [-.35, 0, 0], c: 0xcca068 }); },
      gift(A, w, h, c) { const t = c || 0xe05a6d; A(G.rbox(w, h, D, .05), [0, 0, -D / 2], { c: t, k: SM }); A(G.box(.2, h + .02, D + .03), [0, 0, -D / 2], { c: GIFT, k: SM }); A(G.box(w + .02, .2, D + .03), [0, 0, -D / 2], { c: GIFT, k: SM }); mirror(q => A(G.tor(.13, .045, 7, 18), [q * .15, h / 2 + .1, -D / 2 + .1], { r: [0, .3 * q, q * .5], s: [1.2, .8, 1], c: GIFT, k: SM })); A(G.sph(.075, 9, 7), [0, h / 2 + .07, -D / 2 + .12], { c: GIFT }); },
      barrel(A, w, h) { const r = Math.min(D, h) / 2; A(K.lathe([[0, -w / 2], [r * .84, -w / 2], [r * .97, -w / 4], [r, 0], [r * .97, w / 4], [r * .84, w / 2], [0, w / 2]], 26), [0, 0, -r * .92], { r: [0, 0, PI / 2], s: [h / r / 2, 1, 1], c: 0xb87a38, fn: (x, y, z) => .84 + .16 * cos(Math.atan2(y, z + r) * 16) }); for (const x of [-.3, .3]) A(G.tor(r * .98, .045, 6, 28), [x * w, 0, -r * .92], { r: [0, PI / 2, 0], s: [1, h / r / 2, 1], c: 0x5c6470, k: ME }); },
      used(A, w, h) { A(G.rbox(w, h, D, .03), [0, 0, -D / 2], { c: 0x6a5440 }); for (let i = 0; i < 4; i++) A(G.box(w * .9, h / 4 - .05, .04), [(i % 2 - .5) * .1, (i - 1.5) * h / 4, .02], { r: [0, 0, (i % 2 - .5) * .12], c: i % 2 ? 0x7c6450 : 0x584432 }); },
    };
    const OBST = {
      ice(A, w, h) { A(G.rbox(w, h, D, .08), [0, 0, -D / 2], { c: 0x90d0f0, c2: 0xe8faff, k: [.15, .22, 0, 0] }); for (const [x, y, s] of [[-.25, .15, .5], [.1, -.12, .7], [.3, .25, .35]]) A(G.box(.05, s, .012), [x * w, y * h, .01], { r: [0, 0, -.6], c: 0xffffff, k: [0, .4, 0, 0] }); for (let i = 0; i < 4; i++) A(G.cone(.05, .16 + (i % 2) * .1, 6), [(i - 1.5) * w / 4.4, -h / 2 - .02, .02], { r: [PI, 0, 0], c: 0xd8f4ff, k: SM }); },
      stone(A, w, h) { A(G.rbox(w, h, D, .1), [0, 0, -D / 2], { c: 0x7c7c88, c2: 0xa8a8b4 }); for (const [x, y, q, p] of [[-.24, .22, .46, .4], [.25, .2, .42, .46], [-.18, -.24, .56, .4], [.3, -.26, .32, .36]]) A(G.rbox(w * q, h * p, .08, .04), [x * w, y * h, .0], { c: mixHex(0x8c8c98, 0xc0c0cc, abs(x)) }); A(G.sph(.2, 9, 6), [-.3 * w, h / 2, -.2], { s: [1.6, .35, 1.4], c: 0x6aa050, k: [0, 0, 0, .8] }); },
      tnt(A, w, h) { const n = 4; for (let i = 0; i < n; i++) A(G.cyl(w / n / 2 - .01, w / n / 2 - .01, h, 14), [(i - (n - 1) / 2) * w / n, 0, -w / n / 2], { c: 0xe04830, k: SM }); for (let i = 0; i < n; i++) A(G.cyl(w / n / 2 - .01, w / n / 2 - .01, h, 14), [(i - (n - 1) / 2) * w / n, 0, -w / n * 1.4], { c: 0xb83420 }); A(G.box(w + .04, .3, .72), [0, 0, -.3], { c: 0xffe8b0 }); for (const y of [-.36, .36]) A(G.box(w + .03, .07, .7), [0, y * h, -.3], { c: 0x3a2a24 }); A(tube([[0, h / 2, -.2], [.05, h / 2 + .16, -.15], [.2, h / 2 + .2, -.1]], .022, 8, 6), [0, 0, 0], { c: 0xf0e0c0 }); A(G.ico(.06, 1), [.2, h / 2 + .2, -.1], { c: 0xffc040, k: GL }); mirror(q => A(G.box(.05, .16, .01), [q * .14, 0, .07], { c: 0xd03020 })); A(G.box(.16, .05, .01), [0, .06, .07], { c: 0xd03020 }); },
    };

    openScene = (idx, read) => live(L => {
      const { root } = L, P = plane({ W: 880, H: 420, S: 50, gy: 375, eye: 3.5, fov: 28 }), { X, Y } = P, sc = 1 / 50, gone = new Map(), birds = new Map();
      const GX = X(115), SY = Y(305);
      // the slingshot: fork, wrapped handle, rubber bands
      const wood = 0x8a5630, sling = mesh(A => { A(taper([[0, -.05, 0], [0, .7, 0], [0, SY - .12, 0]], u => .15 - u * .03, 10, 12), [0, 0, 0], { c: wood }); A(taper([[0, SY - .16, 0], [-.2, SY + .1, 0], [-.3, SY + .62, .02]], u => .115 - u * .025, 12, 11), [0, 0, 0], { c: wood }); A(taper([[0, SY - .16, 0], [.2, SY + .1, 0], [.3, SY + .62, .02]], u => .115 - u * .025, 12, 11), [0, 0, 0], { c: mixHex(wood, 0xffe0a0, .1) }); for (let i = 0; i < 5; i++) A(G.tor(.145, .032, 6, 18), [0, .5 + i * .06, 0], { r: [PI / 2, 0, 0], c: i % 2 ? 0xd84838 : 0xf0c868 }); mirror(q => A(G.tor(.1, .028, 6, 16), [q * .285, SY + .5, 0], { r: [PI / 2, 0, 0], c: 0x3c2418 })); for (const [x, z, s] of [[-.3, .2, .26], [.28, .25, .2], [.05, .34, .16], [-.1, -.3, .3]]) A(G.ico(s, 1), [x, .05, z], { s: [1.2, .7, 1], c: 0x98948c }); }, null, [GX, 0, -.02]); root.add(sling);
      const bandM = L.own(new THREE.MeshLambertMaterial({ color: 0x6a3018 })), bandG = new THREE.CylinderGeometry(1, 1, 1, 7), bands = [-1, 1].map(q => { const m = new THREE.Mesh(bandG, bandM); root.add(m); return { m, a: T.V3(GX + q * .285, SY + .5, q * .05) }; }), pouch = mesh(A => A(G.sph(.17, 12, 8), [0, 0, 0], { s: [.55, 1, 1.2], c: 0x4a2a1c })); root.add(pouch); const v = T.V3(), up = T.V3(0, 1, 0); let snap = 0;
      const waiting = {}; const wait = [0, 1, 2].map(i => { const g = new THREE.Group(); g.position.set(X(34 + i * 22), .27, .1 - i * .35); g.scale.setScalar(.62); const s = L.blob(.8, .5); s.position.y = -.4; g.add(s); root.add(g); return { g, type: null, b: null }; });
      // two friends of the birds watch from the side
      const post = mesh(A => { A(G.cyl(.09, .11, 1.1, 9), [0, .55, 0], { c: 0x9a6438 }); A(G.rbox(1.0, .5, .1, .04), [.05, .95, .08], { r: [0, 0, .06], c: 0xc88c4c }); A(extrude([[-.2, -.06], [.1, -.06], [.1, -.15], [.3, 0], [.1, .15], [.1, .06], [-.2, .06]], .03), [.05, .95, .15], { r: [0, 0, .06], c: 0xfff0d0 }); }, null, [X(230), 0, -1.6]); post.rotation.y = .1; root.add(post);
      const glow = L.sprite(K.TX.soft, 0xffd060, 1); glow.renderOrder = 1;

      const mk = { crate(c) { const g = new THREE.Group(), w = c.w * sc, h = c.h * sc, a = mesh(A => (CRATE[c.style] || CRATE.wood)(A, w, h, c.giftColor), L.own(base({ transparent: true }))); a.userData.m = a.children[0] && a.children[0].material; g.add(a); g.userData = { a, w, h }; const s = L.blob(w * 1.15, 1.2); g.userData.s = s; root.add(s); return g; },
        obst(o) { const g = new THREE.Group(), w = o.w * sc, h = o.h * sc, a = mesh(A => (OBST[o.type] || OBST.stone)(A, w, h), L.own(base({ transparent: true, rough: o.type === 'ice' ? .15 : .7 }))); g.add(a); g.userData = { a, w, h }; const s = L.blob(w * 1.15, 1.2); g.userData.s = s; root.add(s); return g; },
        plat(p) { const w = p.w * sc, g = mesh(A => { A(G.rbox(w, .2, 1.1, .03), [0, -.1, -.45], { c: 0xa0703c }); for (let i = 0; i < 3; i++) A(G.box(w * .98, .02, .32), [0, .0, -.82 + i * .37], { c: i % 2 ? 0xc09050 : 0xb08444 }); const H = Y(p.y); mirror(q => { for (const z of [-.8, -.1]) A(G.rbox(.13, H, .13, .02), [q * (w / 2 - .22), -H / 2 - .1, z], { c: 0x84582c }); if (H > .8) A(taper([[q * (w / 2 - .22), -H + .1, -.1], [q * -(w / 2 - .22), -.25, -.1]], () => .035, 3, 6), [0, 0, 0], { c: 0x74501f }); }); }); g.position.set(X(p.x + p.w / 2), Y(p.y), 0); return g; },
        ball(b) { const c = [0xf04858, 0x40a0f0, 0xffc030, 0x9060e0][Math.random() * 4 | 0], g = mesh(A => { A(G.sph(.4, 24, 18), [0, .02, 0], { s: [1, 1.18, 1], c: mixHex(c, 0x201020, .15), c2: mixHex(c, 0xffffff, .25), k: [.12, .1, 0, 0] }); A(G.sph(.09, 9, 7), [-.15, .2, .3], { s: [1, 1.5, .5], r: [0, 0, -.5], c: 0xffffff, k: [0, .5, 0, 0] }); A(G.cone(.07, .1, 8), [0, -.48, 0], { c }); A(tube([[0, -.5, 0], [.05, -.75, 0], [-.04, -.95, 0]], .012, 8, 4), [0, 0, 0], { c: 0xffffff }); A(G.oct(.2, 0), [0, -1.06, 0], { s: [1, 1.1, .7], c: 0x60e8ff, k: [.3, .4, 0, 0] }); }); return g; } };
      const sync = (list, kind, put) => { const seen = new Set(list); for (const o of list) { let g = gone.get(o); if (!g) { g = mk[kind](o); g.userData.kind = kind; g.userData.born = L.t; root.add(g); gone.set(o, g); } put(o, g); } for (const [o, g] of gone) if (g.userData.kind === kind && !seen.has(o)) { gone.delete(o); if (g.userData.s) L.kill(g.userData.s); L.kill(g); } };
      const body = (o, g) => { const u = g.userData, age = L.t - u.born, k = o.state === 'alive' && !L.rm && age < .45 ? 1 + sin(age / .45 * PI) * .12 * (1 - age / .45) : 1; g.position.set(X(o.x + o.w / 2), Y(o.y + o.h / 2), 0); g.rotation.z = -(o.rot || 0); g.scale.set(1, k, 1); u.a.traverse(m => { if (m.isMesh) m.material.opacity = o.fade === undefined ? 1 : o.fade; }); const s = u.s; s.position.set(X(o.x + o.w / 2), .03, -.3); s.visible = o.state !== 'flying' && Y(o.y + o.h) < .2; };
      const S = {
        frame(dt, t) {
          P.apply(); const st = read(); let lit = null;
          sync(st.platforms, 'plat', () => {});
          sync(st.crates, 'crate', (c, g) => { if (c.state === 'used' && !g.userData.used) { g.userData.used = 1; const w = g.userData.w, h = g.userData.h, m = L.own(base({ transparent: true })); L.kill(g.userData.a); g.userData.a = mesh(A => CRATE.used(A, w, h), m); g.add(g.userData.a); } body(c, g); if (c.reveal && c.state === 'alive') lit = c; });
          sync(st.obstacles, 'obst', (o, g) => { if (o.cracked && !g.userData.cr) { g.userData.cr = 1; g.add(mesh(A => { A(tube([[-.3, .45, .06], [-.08, .12, .07], [.06, -.08, .07], [.3, -.46, .06]], .025, 12, 5), [0, 0, 0], { c: 0x26262e }); A(tube([[-.08, .12, .07], [-.34, -.1, .06]], .02, 5, 5), [0, 0, 0], { c: 0x26262e }); A(tube([[.06, -.08, .07], [.36, .1, .06]], .02, 5, 5), [0, 0, 0], { c: 0x26262e }); })); } body(o, g); });
          sync(st.balloons, 'ball', (b, g) => { g.position.set(X(b.x), Y(b.y), .1); g.rotation.z = sin(t * 1.4 + b.x) * .1; g.scale.setScalar(b.r / 20); });
          if (lit) { glow.visible = true; glow.position.set(X(lit.x + lit.w / 2), Y(lit.y + lit.h / 2), .2); glow.scale.set(lit.w * sc * 2.4, lit.h * sc * 2.6, 1); glow.material.opacity = .5 + sin(t * 6) * .22; } else glow.visible = false;
          // birds in the air and on the band
          const all = st.bird ? [st.bird, ...st.birds] : st.birds, seen = new Set(all);
          for (const b of all) { let g = birds.get(b); if (!g) { g = makeBird(b.type); g.userData.s = L.blob(.7, .5); root.add(g, g.userData.s); birds.set(b, g); } const fly = b.mode === 'flying', y = Y(b.y); g.position.set(X(b.x), y, .12); g.rotation.z = fly ? -Math.atan2(b.vy, b.vx) * .55 : b.mode === 'aiming' ? Math.atan2(SY - y, GX - g.position.x) * .6 : sin(t * 3) * .05; g.scale.setScalar(b.mode === 'spent' ? 1 + sin(t * 40) * .06 : 1); g.userData.wing.rotation.x = fly ? sin(t * 26) * .9 : sin(t * 3) * .08; const s = g.userData.s; s.position.set(X(b.x), .03, -.1); s.scale.setScalar(clamp(.9 - y * .09, .3, .9)); if (fly && !L.rm) { const k = b.type === 'dash' ? 2 : 1; for (let i = 0; i < k; i++) K.emit(X(b.x) - .2, y, 0, 0, .05, 0, .45, .8, b.type === 'dash' ? [.4, .8, 1.6] : [1, .85, .5], 0, 1); } }
          for (const [b, g] of birds) if (!seen.has(b)) { birds.delete(b); L.puff(g.position.x, g.position.y, .1, 5, 0xfff4e0, .8); L.kill(g.userData.s); L.kill(g); }
          // rubber bands
          const held = st.bird; let hx = GX, hy = SY + .42; if (held) { hx = X(held.x) - (held.mode === 'aiming' ? .22 : .1); hy = Y(held.y); } if (snap > 0) { snap = Math.max(0, snap - dt * 3); hx = GX + sin(snap * 30) * snap * .4; hy = SY + .42; } pouch.position.set(hx, hy, .1); for (const b of bands) { v.set(hx, hy, b.a.z + .1).sub(b.a); const l = v.length() || .001; b.m.position.copy(b.a).addScaledVector(v, .5); b.m.quaternion.setFromUnitVectors(up, v.multiplyScalar(1 / l)); const r = clamp(.055 - l * .012, .024, .055); b.m.scale.set(r, l, r); }
          wait.forEach((w, i) => { const q = st.queue[i] || null; if (q !== w.type) { if (w.b) L.kill(w.b); w.type = q; w.b = q ? makeBird(q) : null; if (w.b) w.g.add(w.b); } w.g.visible = !!q; if (w.b) { w.b.position.y = abs(sin(t * 3.2 + i * 1.1)) * .14; w.b.userData.wing.rotation.x = sin(t * 9 + i) * .25; } });
        },
        launch() { snap = 1; L.puff(GX, .1, .2, 4, 0xe8dcc0, .8); },
        hit(x, y, good) { x = X(x); y = Y(y); K.shake(good ? .22 : .1); L.puff(x, y, .3, good ? 8 : 5, good ? 0xffe8b0 : 0xc0a080, 1.1); L.flash(x, y, .2, good ? 0xffe080 : 0xff8050, good ? 2.6 : 1.4); if (good) { L.burst(x, y, .3, 0xffd050, 70, { speed: 4.4, up: 1.6, grav: 3, life: 1.1, gain: 3 }); L.burst(x, y, .3, 0x80e8ff, 30, { speed: 3.2, up: 1.4, life: .9, gain: 3 }); } },
        boom(x, y, s) { x = X(x); y = Y(y); s = s || 1; K.shake(.42 * s); K.pop(0xffa040, T.V3(x, y, 1.5), 40 * s); L.flash(x, y, .3, 0xffa040, 4.2 * s); L.flash(x, y, .4, 0xfff0c0, 2.2 * s); L.puff(x, y, .3, 8, 0x4a4048, 1.9 * s); L.burst(x, y, .4, 0xff7020, 80, { speed: 5.4 * s, up: 1.4, grav: 2, life: .9, gain: 4 }); },
        shard(x, y, type) { x = X(x); y = Y(y); L.puff(x, y, .3, 5, type === 'ice' ? 0xd8f4ff : 0xa8a8b0, 1.1); L.burst(x, y, .3, type === 'ice' ? 0xa0e8ff : 0xc8c0b8, 34, { speed: 3.4, up: 1, grav: 4, life: .8, gain: 2 }); },
        pop(x, y) { x = X(x); y = Y(y); L.flash(x, y, .2, 0xff90b0, 1.8); L.burst(x, y, .2, 0x70e8ff, 44, { speed: 3, life: .9, gain: 3 }); },
        win() { for (let i = 0; i < 7; i++) L.later(150 + i * 260, () => { const x = L.R(-7, 7), y = L.R(4, 6.6), c = [0xff6080, 0xffd050, 0x70e0ff, 0xa0f080][i % 4]; L.flash(x, y, -1, c, 2.6); L.burst(x, y, -1, c, 64, { speed: 4, up: .5, grav: 1.8, life: 1.4, gain: 5 }); }); },
      };
      return S;
    });
  });
  return { ok: !!ok, open: (...a) => openScene(...a) };
})();
