/* ===== 糖果消消樂 — the board in a candy country =====
   Presentation only: js/candy.js keeps the grid, the rules and the DOM cells a finger touches; this file draws them. One
   unit = one cell, and PlaneStage's plane() camera makes the plane z = 0 cover the page exactly, so every 3D candy sits
   under its (transparent) DOM cell whatever the layout.
     CandyArt.open(read, onIcons) → scene.  read() = { w, h, box: { x, y, w, h } | null, shape, foods, world, goals: { type: [x, y] } }
       in CSS px inside the game box; box null = no board on screen. onIcons(canvases) hands over a picture of each candy.
     scene.sync(board, fx)   after every change of the grid; candies are recognised by object identity, so what moved,
                             fell, is new or is gone follows from the grid alone. fx: { pop: Set, fall: Set, instant }
     one-shots: deal(), select(p|null), hint(a, b|null), refuse(a, b), blast(kind, p, cells), cheer(), sad()
   Foods are ArcadeItems models drawn instanced, each on a coloured dish of its own shape (dishes are matched to the foods
   so that both stay easy to tell apart). WORLD = the five countries behind the board.
*/
const CandyArt = (() => {
  let openScene = null;
  // sixty candies side by side: matt, and no white brighter than a sheet of paper in the shade
  const LOOK = { rough: .72, rim: .06 }, CAP_W = .42;
  const calm = g => g.traverse(o => { const c = o.isMesh && o.geometry.attributes.color; if (!c || o.geometry.userData.calm) return; o.geometry.userData.calm = true; for (let i = 0; i < c.count; i++) { const m = Math.max(c.getX(i), c.getY(i), c.getZ(i)); if (m > CAP_W) { const k = (CAP_W + (m - CAP_W) * .38) / m; c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } } c.needsUpdate = true; });
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && typeof ArcadeItems !== 'undefined' && ArcadeItems.ok && PlaneStage.kit((K, T) => {
    const { THREE, TAU, isTouch, G, lathe, extrude, tube, taper, mirror, mixHex, lin, clamp, lerp, TX, GOLD, SM, ME, renderer } = K, { sin, cos, PI, abs, max, min, floor, round } = Math, { land, plane, mesh, live, V3 } = T, HF = PI / 2, O = [0, 0, 0], W = 0xffffff;
    const rr = i => abs(sin(i * 12.9898) * 43758.5453) % 1;

    // ------------------------------------------------------------------------------------------------ five countries
    // big sweets that stand at the roadside
    const lolly = (A, x, z, h, r, c, c2) => { A(G.cyl(.09, .1, h, 10), [x, h / 2, z], { c: W, c2: 0xf4e8f0 }); A(G.cyl(r, r, .28, 40), [x, h + r * .8, z], { r: [HF, 0, 0], c, k: SM }); const P = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU * 2.6, q = r * (.08 + .86 * i / 60); P.push([x + cos(a) * q, h + r * .8 + sin(a) * q, z + .16]); } A(tube(P, .085 * r + .03, 110, 7), O, { c: c2, k: SM }); };
    const cane = (A, x, z, h, q, c) => A(taper([[x, 0, z], [x, h * .7, z], [x + q * .12 * h, h * .92, z], [x + q * .3 * h, h * .92, z], [x + q * .38 * h, h * .76, z]], () => .055 * h, 60, 12), O, { cf: (X, Y) => sin((X * q + Y) * 9 / Math.sqrt(h)) > 0 ? lin(W) : lin(c), k: SM });
    const gum = (A, x, y, z, r, c) => A(G.dome(r, 22, 10), [x, y, z], { s: [1, 1.15, 1], c, c2: mixHex(c, W, .4), k: SM });
    const cream = (A, x, y, z, s, c) => { for (let i = 0; i < 4; i++) A(G.tor(.34 * s * (1 - i * .24), .16 * s * (1 - i * .16), 9, 22), [x, y + i * .2 * s, z], { r: [HF, 0, 0], c, c2: mixHex(c, W, .5), k: SM }); A(G.cone(.12 * s, .26 * s, 12), [x, y + .88 * s, z], { c, c2: W, k: SM }); };
    const treeF = (A, x, z, s, c, f) => { A(G.cyl(.16 * s, .24 * s, 1.7 * s, 10), [x, .85 * s, z], { c: 0x8a5a34 }); [[0, 2.3, .95], [-.62, 1.9, .66], [.64, 1.95, .68], [0, 1.75, .8]].forEach(b => A(G.sph(b[2] * s, 16, 12), [x + b[0] * s, b[1] * s, z], { c, c2: mixHex(c, 0xf0ffa0, .4) })); for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 1.6 + rr(i) * 1.2; A(G.sph(.12 * s, 9, 7), [x + cos(a) * (.5 + rr(i + 3) * .5) * s, y * s, z + .55 * s + sin(a) * .2], { c: f, k: SM }); } };
    const loaf = (A, x, z, s, c) => { A(G.cap(.55 * s, 1.3 * s, 8, 18), [x, .5 * s, z], { r: [0, 0, HF], c, c2: mixHex(c, 0xffe0a0, .45), k: SM }); for (let i = 0; i < 4; i++) A(G.sph(.2 * s, 9, 6), [x + (i - 1.5) * .42 * s, 1 * s, z + .12], { r: [0, 0, .5], s: [.5, .35, 1.6], c: 0xf8e0b0 }); };
    const palmT = (A, x, z, h, q) => { A(taper([[x, 0, z], [x + q * .25, h * .5, z], [x + q * .8, h, z]], u => .17 - u * .06, 14, 9), O, { c: 0xb08850, c2: 0xd0a868 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, X = x + q * .8; A(taper([[X, h, z], [X + cos(a) * .8, h + .35, z + sin(a) * .8], [X + cos(a) * 1.7, h - .35, z + sin(a) * 1.5]], u => .02 + .16 * sin(min(1, u + .1) * PI), 9, 6), O, { c: 0x3ca050, c2: 0x90dc68 }); } A(G.sph(.17, 10, 8), [x + q * .7, h - .15, z + .18], { c: 0x7a4c28 }); };
    const lamp = (A, L, x, y, z, s, c) => { A(G.sph(.34 * s, 16, 12), [x, y, z], { s: [1.1, 1, 1.1], c, c2: mixHex(c, 0xffd070, .5), k: [0, .55, 0, 0] }); for (const q of [-1, 1]) A(G.cyl(.16 * s, .16 * s, .08 * s, 12), [x, y + q * .33 * s, z], { c: GOLD, k: ME }); A(G.cyl(.02 * s, .05 * s, .3 * s, 6), [x, y - .5 * s, z], { c: 0xf8c050 }); L.halos.push({ p: [x, y, z + .3], c: c, s: 1.4 * s, f: .1 }); };
    const WORLD = {
      // fruit trees over a meadow
      orchard: { board: [0x3c5a2c, 0x56783c, 0x4a6a34], cane: [0xfff4e0, 0x58b040], knob: 'fruit', stand: 0xa8703c, beam: 0xc8ff80, bears: [0xf04050, 0x58c048],
        land: { m: 'day', mm: { rimI: .3, keyDir: [-.35, .65, .9], exp: .72 }, f: ['grass', 0x9cd068], k: [0xf06050, 0xffd050, 0x60b0e0], far: [0x80b888, 0xe8f8e0, 9], air: 'petal', props: 'flower@-5.6,1 flower@5.8,.6 flower@-8,-1 flower@8.6,-.6 melon@7,1.4,1.2 melon@-7.2,1.6,1.1',
          extra(b, c) { const { A } = c; [[-6.6, -3, 1.25, 0x58a840, 0xf04038], [6.8, -3.2, 1.3, 0x68b048, 0xffa030], [-10.6, -5, 1.6, 0x4c9c48, 0xffd840], [10.8, -5, 1.6, 0x509c40, 0xf05868], [-2.6, -9, 1.5, 0x68b050, 0xffa030], [3, -9.4, 1.6, 0x58a448, 0xf04038]].forEach(t => treeF(A, ...t)); for (let i = 0; i < 13; i++) { const x = (i - 6) * 1.5; A(G.rbox(.16, 1.1, .1, .03), [x, .5, -2.2], { c: W }); if (i) A(G.rbox(1.5, .12, .06, .02), [x - .75, .72, -2.2], { c: W }); } } } },
      // a street of bread and cream
      bakery: { board: [0x5a3420, 0x7a4c30, 0x6c4028], cane: [0xffe8c0, 0xc87830], knob: 'cream', stand: 0xb87840, beam: 0xffd880, bears: [0xf09830, 0xc06040],
        land: { m: 'dusk', mm: { top: 0x6a8ad0, mid: 0xffd0a0, fog: 0xf0c098, rimI: .3, keyDir: [-.4, .6, .9], hemiS: 0xe0d0e0, lampI: 2, exp: .72 }, f: ['tile', 0xf0d8b0], k: [0xe89850, 0xfff0d0, 0xc85848], air: 'star', rows: [{ w: 'shop', z: -7, n: 7, s: 3.2, h: 1.5 }], props: 'pot@-6.4,.8,1.2 pot@6.6,.9,1.2',
          extra(b, c) { const { A } = c; loaf(A, -7, -2.2, 1.2, 0xc87c34); loaf(A, 7.4, -2.6, 1.3, 0xd08c40); cream(A, -9.6, .1, -2.4, 1.9, 0xfff0e8); cream(A, 10, .1, -2.6, 2, 0xffd8e0); [[-5.4, 1.2, 0xffb8c8], [5.6, 1.3, 0xa87848], [-10.8, 1, 0xa87848], [9.4, 1.1, 0xb8e0c8]].forEach((d, i) => { A(G.tor(.62, .32, 14, 30), [d[0], .94, d[1] - 2.2], { r: [0, (i % 2 - .5) * .5, 0], c: 0xe0a050, k: SM }); A(G.tor(.62, .325, 14, 30), [d[0], .94, d[1] - 2.12], { r: [0, (i % 2 - .5) * .5, 0], s: [.98, .98, .9], c: d[2], k: SM }); }); } } },
      // lollipops, canes and a cake palace
      candyland: { board: [0x6a2858, 0x8c4078, 0x7c346a], cane: [0xffffff, 0xf0487c], knob: 'gum', stand: 0xf0a0c0, beam: 0xffa0e0, bears: [0xf04878, 0x50b0f0],
        land: { m: 'candy', mm: { rimI: .3, keyDir: [-.35, .65, .9], exp: .72 }, f: ['grass', 0xf4b0d4], k: [0xff80b0, 0x80d0ff, 0xffe080], far: [0xc890d8, 0xfff0fc, 10], clouds: [0xffe8f4, 0xe0b0dc, -5], air: 'star', land: ['cake', 0, -15, 2.3],
          extra(b, c) { const { A } = c; [[-6.4, -1.4, 3, .95, 0xf04880, W], [6.6, -1.6, 3.4, 1, 0x48b0f0, W], [-9.4, -3, 4.4, 1.3, 0xffc030, W], [9.8, -3.2, 4.6, 1.3, 0x9060e0, 0xffd8f0], [-3.6, -8, 5, 1.4, 0x50c8a0, W], [4.4, -8, 5.2, 1.4, 0xff9040, W]].forEach(l => lolly(A, ...l)); cane(A, -7.9, -.4, 2.9, 1, 0xe83858); cane(A, 8.2, -.4, 3, -1, 0x38a868); [[-5.6, .8, .5, 0x60c858], [-5, 1.6, .38, 0xffa030], [5.6, .9, .52, 0xa060e8], [6.4, 1.7, .4, 0xffd840], [-8.6, 1, .6, 0x48b0f0], [8.9, 1.2, .6, 0xf05878]].forEach(g => gum(A, g[0], 0, g[1], g[2], g[3])); } } },
      // a pier with palms and parasols
      seaside: { board: [0x1c4c68, 0x2c6c8c, 0x245c7c], cane: [0xffffff, 0x2898d8], knob: 'shell', stand: 0xd8b888, beam: 0x80e8ff, bears: [0x30b0e8, 0xffb030],
        land: { m: 'beach', mm: { rimI: .3, keyDir: [-.35, .65, .9], exp: .72 }, f: ['sand', 0xf4dca8], sea: 1, depth: 47, k: [0xf06050, 0xffd850, 0x40b8d0], air: 'star', props: 'starfish@-5.6,1.3,1.4 starfish@6.2,1.6,1.2 table@-7.6,-.6,1.3 table@7.8,-.8,1.3 bubble@9.8,.6,1.2',
          extra(b, c) { const { A } = c; palmT(A, -6.4, -3, 5.4, -1); palmT(A, 6.8, -3.4, 5.8, 1); palmT(A, -10.6, -4, 6.4, 1); palmT(A, 11, -4.2, 6.6, -1); [[-9.2, .6, 0xf05858], [9.4, .4, 0x40a8e8]].forEach(p => { A(G.cyl(.05, .05, 2.6, 8), [p[0], 1.3, p[1]], { c: W }); for (let i = 0; i < 10; i++) { const g = new THREE.SphereGeometry(1.35, 5, 7, i / 10 * TAU, TAU / 10, 0, 1.15); A(g, [p[0], 1.5, p[1]], { c: i % 2 ? W : p[2] }); } }); [[-5.2, .5, 0xf05858], [5.4, .5, 0xffb830]].forEach(p => A(G.sph(p[1], 20, 14), [p[0], p[1], .6], { cf: (x, y, z) => lin(sin(Math.atan2(z - .6, x - p[0]) * 3) > 0 ? W : p[2]), k: SM })); } } },
      // lanterns over a night market
      market: { board: [0x3c2450, 0x5a3a74, 0x4c3062], cane: [0xffd860, 0xd83848], knob: 'lamp', stand: 0x9c3040, beam: 0xffb050, bears: [0xf0b030, 0xd84050],
        land: { m: 'night', mm: { rimI: .4, key: 0xfff0dc, keyI: 2.7, keyDir: [-.3, .6, .9], hemiS: 0xc8c0e8, hemiG: 0xa08890, hemiI: 1.35, lampI: 6, exp: .86 }, f: ['stone', 0x9080a0], k: [0xe85048, 0xffc850, 0x50a890], air: 'fly', rows: [{ w: 'stall', z: -5.4, n: 8, s: 2.7, h: 1.4, gap: [-2.4, 2.4] }], props: 'lantern@-5.8,.6,1.3 lantern@6,.6,1.3',
          extra(b, c, L) { const { A } = c; for (let j = 0; j < 2; j++) { const P = []; for (let i = 0; i <= 12; i++) P.push([(i - 6) * 2.3, 9.4 + j * 1.6 - sin((i % 3) / 3 * PI) * .5, -4 - j * 2.4]); A(tube(P, .025, 60, 5), O, { c: 0x403048 }); P.forEach((p, i) => lamp(A, L, p[0], p[1] - .65, p[2], 1.15, [0xf04838, 0xffb030, 0xf06888][(i + j) % 3])); } mirror(q => { A(G.cyl(.13, .16, 11, 10), [q * 8.2, 5.5, -3.8], { c: 0xb83040 }); lamp(A, L, q * 7.4, 5.6, -3.4, 1.3, 0xf04838); lamp(A, L, q * 7.4, 4, -3.4, 1.3, 0xffb030); }); } } },
    };
    for (const id in WORLD) land('cd_' + id, Object.assign({ front: 40, depth: 78, shade: [-12, 12, -9, 5] }, WORLD[id].land));

    // ------------------------------------------------------------------------------------------------ candies
    const HUES = [0xff4f8b, 0xffc428, 0x4cc85c, 0x38a4f4, 0x9a5cf0, 0xff8a2c], poly = (n, r, a0, f) => { const P = []; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, q = f ? f(a) : r; P.push([cos(a) * q, sin(a) * q]); } return P; };
    const DISH = [poly(40, .43, 0), (() => { const P = []; for (let k = 0; k < 4; k++) for (let i = 0; i <= 6; i++) { const a = (k + i / 6) * HF; P.push([(k === 0 || k === 3 ? 1 : -1) * .25 + cos(a) * .165, (k < 2 ? 1 : -1) * .25 + sin(a) * .165]); } return P; })(), poly(6, .46, HF), poly(56, 0, 0, a => .405 + .038 * cos(a * 8)), poly(5, .47, HF), poly(60, 0, HF, a => .4 + .055 * cos((a - HF) * 4))];
    const dish = i => mesh(A => { const c = HUES[i]; A(extrude(DISH[i], .1, .035), [0, 0, 0], { c: mixHex(c, 0x200818, .12), c2: mixHex(c, W, .12), k: SM }); A(extrude(DISH[i].map(p => [p[0] * .84, p[1] * .84]), .02, .015), [0, 0, .085], { c: mixHex(c, W, .42), c2: mixHex(c, W, .56), k: SM }); });
    const SPECIAL = {
      stripeCol: A => { A(G.sph(.4, 28, 20), O, { s: [1, 1, .6], cf: x => lin(sin(x * 27) > 0 ? W : 0xff3878), k: SM }); mirror(q => A(G.cone(.09, .13, 4), [0, q * .47, .06], { r: [q > 0 ? 0 : PI, 0, 0], c: 0xffe060, k: [0, .4, 0, 0] })); },
      stripeRow: A => { A(G.sph(.4, 28, 20), O, { s: [1, 1, .6], cf: (x, y) => lin(sin(y * 27) > 0 ? W : 0x2898f8), k: SM }); mirror(q => A(G.cone(.09, .13, 4), [q * .47, 0, .06], { r: [0, 0, -q * HF], c: 0xffe060, k: [0, .4, 0, 0] })); },
      wrap: A => { A(G.rbox(.62, .56, .4, .07), [0, -.08, 0], { c: 0xa040e0, c2: 0xc878ff, k: SM }); A(G.rbox(.7, .16, .46, .04), [0, .16, 0], { c: 0xb858f0, k: SM }); A(G.box(.14, .72, .47), [0, -.03, 0], { c: 0xffd848, k: SM }); A(G.box(.63, .13, .42), [0, -.12, 0], { c: 0xffd848, k: SM }); mirror(q => A(G.tor(.1, .04, 8, 18), [q * .11, .33, .06], { r: [0, 0, q * .5], s: [1.2, .8, 1], c: 0xffe068, k: SM })); },
      rainbow: A => { const C = [0xff4058, 0xff9428, 0xffe040, 0x48d068, 0x38a8ff, 0xa058f0]; A(G.sph(.36, 26, 18), O, { c: 0x4a2030, c2: 0x7a3c50, k: SM }); for (let i = 0; i < 74; i++) { const y = 1 - (i + .5) / 74 * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996; if (sin(a) * r < -.35) continue; A(G.sph(.062, 7, 5), [cos(a) * r * .36, y * .36, sin(a) * r * .36], { c: C[i % 6], k: [0, .25, 0, 0] }); } },
      fish: A => { A(G.sph(.33, 24, 16), [-.05, 0, 0], { s: [1.12, .84, .55], c: 0x18a8e8, c2: 0x88ecff, k: SM }); A(extrude([[0, 0], [.24, .24], [.2, 0], [.24, -.24]], .08, .03), [.25, 0, 0], { c: 0xff9838, k: SM }); A(extrude([[-.14, 0], [.14, 0], [.12, .18], [-.02, .12]], .06, .02), [0, .24, 0], { c: 0xff9838, k: SM }); A(G.sph(.085, 12, 9), [-.24, .07, .14], { c: W }); A(G.sph(.045, 9, 7), [-.265, .07, .215], { c: 0x182030 }); for (let i = 0; i < 3; i++) A(G.tor(.07, .014, 5, 12, PI), [.0 + i * .075, -.02 + (i % 2) * .09, .175 - i * .012], { r: [0, 0, HF], c: 0xb8f4ff }); },
      super: A => { const P = []; for (let i = 0; i < 10; i++) { const a = i * PI / 5 + HF, q = i % 2 ? .24 : .47; P.push([cos(a) * q, sin(a) * q]); } A(extrude(P, .16, .06), O, { c: 0xffc020, c2: 0xfff090, k: [.15, .35, 0, 0] }); mirror(q => A(G.sph(.045, 9, 7), [q * .1, .03, .15], { s: [.8, 1.4, .5], c: 0x4a2810 })); A(G.tor(.07, .016, 5, 12, PI), [0, -.06, .15], { r: [0, 0, PI], c: 0x4a2810 }); },
    };
    const KINDS = Object.keys(SPECIAL);
    // which dish suits which food: the assignment with the most contrast between a food's own colour and its dish
    const lab = c => { const [r, g, b] = c.map(x => Math.cbrt(clamp(x, 0, 1))); return [(r + g + b) / 3 * .7, r - g, (r + g) / 2 - b]; };
    function mix(foods) {
      const D = HUES.map(h => lab(lin(mixHex(h, W, .4)))), cost = foods.map(f => D.map(d => { const v = lab(f); return Math.hypot(v[0] - d[0], v[1] - d[1], v[2] - d[2]); }));
      let best = null, bs = -1; const go = (i, used, got, s, lo) => { if (i === cost.length) { const q = lo * 3 + s; if (q > bs) { bs = q; best = got.slice(); } return; } for (let k = 0; k < 6; k++) if (!(used >> k & 1)) go(i + 1, used | 1 << k, [...got, k], s + cost[i][k], min(lo, cost[i][k])); };
      go(0, 0, [], 0, 9); return best;
    }
    const tint = g => { let r = 0, G2 = 0, b = 0, n = 0; g.traverse(o => { const c = o.isMesh && o.geometry.attributes.color; if (!c) return; for (let i = 0; i < c.count; i += 7) { r += c.getX(i); G2 += c.getY(i); b += c.getZ(i); n++; } }); return n ? [r / n, G2 / n, b / n] : [.5, .5, .5]; };

    const bearG = c => mesh(A => { const o = { c, c2: mixHex(c, W, .45), k: [0, .12, 0, 0] }; A(G.sph(.5, 22, 16), [0, .62, 0], Object.assign({ s: [.9, 1.05, .75] }, o)); A(G.sph(.42, 22, 16), [0, 1.42, 0], Object.assign({ s: [1, .92, .85] }, o)); mirror(q => { A(G.sph(.17, 14, 10), [q * .3, 1.78, 0], Object.assign({ s: [1, 1, .6] }, o)); A(G.sph(.19, 14, 10), [q * .4, .84, .22], Object.assign({ r: [0, 0, q * .5], s: [1, .75, .9] }, o)); A(G.sph(.22, 14, 10), [q * .27, .2, .24], Object.assign({ s: [.9, .85, 1.1] }, o)); A(G.sph(.055, 9, 7), [q * .15, 1.5, .35], { c: 0x301018 }); }); A(G.sph(.16, 12, 9), [0, 1.33, .32], { s: [1.1, .8, .7], c: mixHex(c, W, .5) }); A(G.sph(.05, 8, 6), [0, 1.38, .43], { c: 0x301018 }); });

    // ------------------------------------------------------------------------------------------------ the scene
    openScene = (read, onIcons) => live(Q => {
      const { root, rm, R } = Q, CAP = 90, Y0 = .85, M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(), PS = V3(), SC = V3();
      const board = new THREE.Group(); root.add(board);
      let P = null, sig = '', key = '', B = null, cols = 8, rows = 8, wd = WORLD.candyland, sets = [], items = [], map = new Map(), dying = [], sel = null, tipA = null, tipB = null, from = null, shot = false, bears = [], view = null, vis = false;
      const cx = c => c - cols / 2 + .5, cy = r => Y0 + rows - r - .5;

      // soft shadow of each candy on the board
      const shM = Q.own(new THREE.MeshBasicMaterial({ map: TX.blob, transparent: true, depthWrite: false, fog: false, opacity: .75 })), sh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.12, 1.12), shM, CAP); sh.frustumCulled = false; sh.renderOrder = 1; board.add(sh);
      const ringM = Q.own(new THREE.MeshBasicMaterial({ color: 0xffe070, fog: false })), ring = new THREE.Mesh(new THREE.TorusGeometry(.5, .035, 8, 40), ringM); ring.visible = false; board.add(ring);
      const waves = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 48), Q.own(new THREE.MeshBasicMaterial({ color: W, transparent: true, depthWrite: false, fog: false, opacity: 0, blending: THREE.AdditiveBlending }))); m.visible = false; m.renderOrder = 7; board.add(m); return m; }); let wi = 0;
      const beams = [...Array(14)].map(() => { const s = Q.sprite(TX.soft, W, 1); s.renderOrder = 8; board.add(s); return s; }); let bi = 0;
      const wave = (x, y, c, s, ms) => { const m = waves[wi = (wi + 1) % 3]; m.material.color.set(c); m.position.set(x, y, .8); m.visible = true; Q.tween(ms || 420, u => { m.scale.setScalar(.3 + s * (1 - (1 - u) * (1 - u))); m.material.opacity = (1 - u) * .55; }, () => { m.visible = false; }); };
      const beam = (x0, y0, x1, y1, c, w, ms) => { const s = beams[bi = (bi + 1) % 14], l = Math.hypot(x1 - x0, y1 - y0); s.material.color.set(c); s.material.rotation = Math.atan2(y1 - y0, x1 - x0); s.position.set((x0 + x1) / 2, (y0 + y1) / 2, .9); s.visible = true; Q.tween(ms || 380, u => { s.scale.set(l * (.25 + .95 * min(1, u * 2.6)), w * (1 - u * .7), 1); s.material.opacity = 1 - u * u; }, () => { s.visible = false; }); };

      function clearSets() { for (const s of sets) if (s) s.forEach(m => { board.remove(m.i); m.i.dispose(); }); sets = []; items.forEach(q => q.dispose()); items = []; }
      // one instanced copy per mesh of a model, with the model's own offset
      // (without the grain the big scenes need: up close, sweets are smooth)
      const smooth = Q.own(K.uber(Object.assign({ vc: true, side: THREE.DoubleSide }, LOOK))), skin = o => o.geometry.attributes.aK && o.geometry.attributes.color && !o.material.transparent && !o.material.alphaTest && o.material.userData.u ? smooth : o.material;
      const inst = g => { g.updateMatrixWorld(true); const out = []; g.traverse(o => { if (!o.isMesh) return; const i = new THREE.InstancedMesh(o.geometry, skin(o), CAP); i.frustumCulled = false; i.count = 0; i.userData.keep = true; board.add(i); out.push({ i, m: o.matrixWorld.clone(), n: 0 }); }); return out; };
      const specials = KINDS.map(k => mesh(SPECIAL[k])); specials.forEach(calm); const spSets = specials.map(inst);

      function loadFoods(foods) {
        clearSets(); items = foods.map(f => ArcadeItems.build(f.emoji, f.word.toLowerCase())); const D = mix(items.map(q => tint(q.g)));
        foods.forEach((f, i) => {
          const g = new THREE.Group(), d = dish(D[i]), q = items[i], tilt = new THREE.Group(); calm(q.g); calm(d);
          // flat dishes are shown from above; then centred on the dish by what is really seen
          tilt.rotation.x = q.h < .5 ? .95 : q.h < .72 ? .55 : .28; tilt.add(q.g); tilt.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(tilt, true), m = b.getCenter(V3()), z = b.getSize(V3()), k = .74 / max(z.x, z.y); tilt.scale.setScalar(k); tilt.position.set(-m.x * k, -m.y * k, .13 - max(b.min.z * k, -.3)); g.add(d, tilt);
          const st = inst(g); st.hue = HUES[D[i]]; st.dish = d; sets.push(st);
        });
        shot = false;
      }
      // the board itself: a slab with a well per cell, framed by a candy cane
      function build(shape) {
        if (B) { board.remove(B); B.traverse(o => { if (o.isMesh && !o.userData.keep) o.geometry.dispose(); }); }
        rows = shape.rows.length; cols = shape.rows[0].length; const loops = candyOutline(shape.rows), X = x => x - cols / 2, Y = y => Y0 + rows - y, [c0, c1, c2] = wd.board;
        B = mesh(A => {
          const outer = loops.filter(l => !l.hole), holes = loops.filter(l => l.hole), inside = (p, l) => { let k = false; const q = l.pts; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) k = !k; return k; };
          for (const l of outer) {
            const s = new THREE.Shape(candyRound(l, .12, .3, 5).map(p => new THREE.Vector2(X(p[0]), Y(p[1])))); for (const h of holes) if (inside([h.pts[0][0] + .01, h.pts[0][1] + .01], l) || inside([h.pts[0][0] - .01, h.pts[0][1] - .01], l)) s.holes.push(new THREE.Path(candyRound(h, .12, .3, 5).map(p => new THREE.Vector2(X(p[0]), Y(p[1])))));
            A(new THREE.ExtrudeGeometry(s, { depth: .3, bevelEnabled: false, curveSegments: 4 }), [0, 0, -.5], { c: c0, k: SM });
          }
          shape.rows.forEach((t, r) => [...t].forEach((k, c) => { if (k === 'X') A(G.rbox(.93, .93, .06, .025), [cx(c), cy(r), -.2], { c: (r + c) % 2 ? c1 : c2, k: SM }); }));
          loops.forEach((l, li) => {
            const pts = candyRound(l, .2, .34, 5).map(p => [X(p[0]), Y(p[1]), -.14]), n = pts.length, [a, b2] = wd.cane; let len = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % n]; len += Math.hypot(p[0] - q[0], p[1] - q[1]); });
            A(tube(pts, l.hole ? .11 : .15, min(420, round(len * 9)), isTouch ? 8 : 10, true), O, { cf: (x, y, z) => lin(sin((x + y + z * 1.4) * 8.5) > 0 ? a : b2), k: SM });
            if (l.hole) return;
            // something sweet on every outward corner
            l.pts.forEach((p, i) => { const N = l.pts.length, u = l.pts[(i + N - 1) % N], v = l.pts[(i + 1) % N], dx = Math.sign(p[0] - u[0]), dy = Math.sign(p[1] - u[1]), ex = Math.sign(v[0] - p[0]), ey = Math.sign(v[1] - p[1]); if (dx * ey - dy * ex <= 0) return; const ox = dx - ex, oy = dy - ey, x = X(p[0] + ox * .1), y = Y(p[1] + oy * .1), C = [0xff5088, 0xffd040, 0x58c8f0, 0x70d068, 0xb070f0][(i + li) % 5];
              const W2 = wd.knob;
              if (W2 === 'gum') A(G.sph(.2, 16, 12), [x, y, .04], { c: C, c2: mixHex(C, W, .5), k: SM });
              else if (W2 === 'fruit') { A(G.sph(.19, 16, 12), [x, y, .04], { c: [0xf04038, 0xffa028, 0xffd838, 0x9058c8, 0xf06888][(i + li) % 5], c2: 0xfff0b0, k: SM }); A(G.sph(.12, 9, 6), [x + .1, y + .18, .06], { r: [0, 0, .5], s: [1.4, .5, .3], c: 0x58b048 }); }
              else if (W2 === 'cream') { for (let j = 0; j < 3; j++) A(G.tor(.13 * (1 - j * .3), .085 * (1 - j * .15), 8, 18), [x, y, .02 + j * .08], { c: 0xfff4e4, k: SM }); A(G.sph(.08, 10, 8), [x, y, .28], { c: 0xe83048, k: SM }); }
              else if (W2 === 'shell') { for (let j = 0; j < 5; j++) { const q = (j - 2) * .42 + HF; A(G.sph(.12, 10, 7), [x + cos(q) * .1, y + sin(q) * .1 - .04, .06], { r: [0, 0, q], s: [1.5, .5, .5], c: C, c2: W, k: SM }); } }
              else { A(G.sph(.17, 14, 10), [x, y, .06], { s: [1.1, 1, 1], c: 0xf04838, c2: 0xffb050, k: [0, .5, 0, 0] }); for (const q of [-1, 1]) A(G.cyl(.08, .08, .05, 10), [x, y + q * .17, .06], { c: GOLD, k: ME }); } });
          });
          // it stands on the ground on candy sticks
          const low = shape.rows[rows - 1], xs = [...low].map((k, c) => k === 'X' ? c : -1).filter(c => c >= 0), legs = xs.length > 4 ? [xs[0] + .2, xs[xs.length - 1] - .2] : [(xs[0] + xs[xs.length - 1]) / 2];
          for (const c of legs) { A(G.cyl(.16, .16, Y0, 14), [cx(c), Y0 / 2 - .05, -.3], { c: wd.stand, c2: mixHex(wd.stand, W, .4), k: SM }); A(G.dome(.62, 24, 8), [cx(c), 0, -.3], { s: [1, .42, .8], c: wd.stand, c2: mixHex(wd.stand, W, .5), k: SM }); }
        });
        board.add(B);
      }
      function place(v) {
        const s = v.box ? v.box.w / v.shape.rows[0].length : min(v.w, v.h) / 9.5, gy = v.box ? v.box.y + v.box.h + Y0 * s : v.h * .88; P = plane({ W: v.w, H: v.h, S: s, gy, eye: v.box ? min(4.6, v.h / s * .42) : 3.6, fov: 24 });
        board.position.x = v.box ? P.X(v.box.x + v.box.w / 2) : 0; vis = !!v.box;
        bears.forEach((b, i) => { const q = i ? 1 : -1, half = P.w / 2, edge = v.box ? cols / 2 : 2.6, x = min(half - .75, edge + 1.55); b.g.visible = half > edge + 1.35; b.g.position.x = q * x + (v.box ? board.position.x : 0); b.g.position.z = .5; });
      }
      const topOf = c => { for (let r = 0; r < rows; r++) if (view.shape.rows[r][c] === 'X') return r; return 0; };
      const kindOf = cell => cell.type === 'star' ? 6 + max(0, KINDS.indexOf(cell.kind || 'wrap')) : cell.type;
      const setOf = k => k < 6 ? sets[k] : spSets[k - 6], hue = k => k < 6 ? (sets[k] ? sets[k].hue : W) : [0xff6098, 0x50b0ff, 0xc070ff, 0xffe070, 0x50d8ff, 0xffd840][k - 6];

      // a picture of every candy for the goal chips and the intro card: drawn far off the board, inside one frame
      function icons() {
        const rd = renderer && renderer(), cv = K.canvas(); if (!rd || !onIcons || !sets.length) return; shot = true;
        const cam = new THREE.PerspectiveCamera(20, 1, .1, 40), out = [], px = min(192, cv.width, cv.height), pr = rd.getPixelRatio(), keep = sets.map(s => s.map(m => m.i.count));
        sets.forEach(s => s.forEach(m => { m.i.count = 0; }));
        sets.forEach((s, i) => { s.forEach(m => { M4.makeTranslation(300, 0, 0).multiply(m.m); m.i.setMatrixAt(0, M4); m.i.count = 1; m.i.instanceMatrix.needsUpdate = true; }); cam.position.set(300 + board.position.x, .12, 2.72); cam.lookAt(300 + board.position.x, 0, 0); cam.updateMatrixWorld();
          rd.setViewport(0, 0, px / pr, px / pr); rd.setScissor(0, 0, px / pr, px / pr); rd.setScissorTest(true); rd.render(RelicArt.kit.scene, cam); const c = document.createElement('canvas'); c.width = c.height = 128; c.getContext('2d', { willReadFrequently: true }).drawImage(cv, 0, cv.height - px, px, px, 0, 0, 128, 128); out.push(c); s.forEach(m => { m.i.count = 0; }); });
        rd.setScissorTest(false); const sz = rd.getSize(new THREE.Vector2()); rd.setViewport(0, 0, sz.x, sz.y); sets.forEach((s, i) => s.forEach((m, j) => { m.i.count = keep[i][j]; })); onIcons(out);
      }

      const S = {
        hue: i => sets[i] ? '#' + sets[i].hue.toString(16).padStart(6, '0') : null,
        sync(grid, fx) {
          fx = fx || {}; look(); const seen = new Set(), fresh = {};
          for (let r = rows - 1; r >= 0; r--) for (let c = 0; c < cols; c++) {
            const cell = grid[r] && grid[r][c]; if (!cell) continue; seen.add(cell); let p = map.get(cell); const x = cx(c), y = cy(r), k = r + ',' + c;
            if (!p) {
              p = { k: kindOf(cell), x, y, tx: x, ty: y, vy: 0, s: 1, sq: 0, ph: Math.random() * TAU, z: 0, st: '', t: 0, wait: 0, r, c }; map.set(cell, p);
              if (fx.deal || (fx.fall && fx.fall.has(k) && p.k < 6)) { const n = fresh[c] = (fresh[c] || 0) + 1; p.y = cy(topOf(c)) + n + .3 + (fx.deal ? c * .22 : 0); p.st = 'fall'; }
              else if (p.k >= 6 && !fx.instant) { p.s = 0; p.st = 'born'; const h = hue(p.k); wave(x, y, h, 1.7); Q.burst(x + board.position.x, y, .6, h, 26, { speed: 2.6, life: .7 }); if (p.k === 11) { wave(x, y, W, 4, 700); K.pop(0xffe080, V3(x, y, 2), 20); } }
            } else {
              p.r = r; p.c = c; if (p.st === 'pop' || p.st === 'fly') { p.st = ''; p.s = 1; p.z = 0; }
              if (abs(p.tx - x) > .01 || y > p.ty + .01) { p.fx = p.x; p.fy = p.y; p.tx = x; p.ty = y; p.st = 'slide'; p.t = 0; } else if (y < p.ty - .01) { p.tx = x; p.ty = y; p.st = 'fall'; }
            }
            if (fx.pop && fx.pop.has(k) && p.st !== 'pop' && p.st !== 'fly') {
              const g = view.goals && view.goals[p.k]; p.wait = from ? min(.3, Math.hypot(x - from.x, y - from.y) * .032) : 0; p.t = 0; p.st = g && !rm ? 'fly' : 'pop'; if (p.st === 'fly') { p.gx = P.X(g[0]) - board.position.x; p.gy = P.Y(g[1]); p.fx = x; p.fy = y; } p.shown = 0;
            }
          }
          for (const [cell, p] of map) if (!seen.has(cell)) { map.delete(cell); if (p.st !== 'pop' && p.st !== 'fly') { p.st = 'pop'; p.t = 0; p.wait = 0; } dying.push(p); }
          if (fx.pop) from = null;
        },
        clear() { map.clear(); dying = []; },
        select(p) { sel = p; if (p) tipA = tipB = null; }, hint(a, b) { tipA = a; tipB = b; },
        refuse(a, b) { for (const p of map.values()) if ((p.r === a.r && p.c === a.c) || (p.r === b.r && p.c === b.c)) p.no = .34; },
        blast(kind, p, cells) {
          const x = cx(p.c), y = cy(p.r), c = wd.beam, X0 = -cols / 2 - .6, X1 = cols / 2 + .6, Y1 = Y0 + rows + .4, h = hue(6 + max(0, KINDS.indexOf(kind))); from = { x, y };
          const row = r => beam(X0, cy(r), X1, cy(r), c, 1.5), col = q => beam(cx(q), Y0 - .3, cx(q), Y1, c, 1.5), lines = () => cells.slice(0, 13).forEach((q, i) => Q.later(i * 18, () => beam(x, y, cx(q.c), cy(q.r), i % 2 ? 0xffb0f0 : 0xa0f0ff, .5, 420)));
          if (kind === 'stripeRow' || kind === 'stripe+stripe' || kind === 'rainbow+stripe') row(p.r); if (kind === 'stripeCol' || kind === 'stripe+stripe' || kind === 'rainbow+stripe') col(p.c);
          if (kind === 'stripe+wrap') for (let d = -1; d <= 1; d++) { row(p.r + d); col(p.c + d); }
          if (/rainbow/.test(kind)) lines(); if (/fish/.test(kind)) { const sp = 4, n = min(6, cells.length); for (let i = 0; i < n; i++) { const q = cells[floor(i * cells.length / n)], m = specials[sp].clone(); m.traverse(o => { o.userData = { keep: true }; }); board.add(m); const a = R(-1.6, 1.6), tx = cx(q.c), ty = cy(q.r); Q.tween(430, u => { const e = u * u * (3 - 2 * u); m.position.set(lerp(x, tx, e), lerp(y, ty, e) + sin(u * PI) * a, 1 + sin(u * PI)); m.rotation.set(0, tx > x ? PI : 0, sin(u * 20) * .25); m.scale.setScalar(1.1); }, () => { board.remove(m); wave(tx, ty, 0x80e8ff, 1.2, 300); }); } from = null; }
          if (/wrap/.test(kind)) { wave(x, y, h, kind === 'wrap+wrap' ? 5 : 3.4); wave(x, y, W, kind === 'wrap+wrap' ? 6 : 4, 560); K.shake(rm ? 0 : .28); }
          if (kind === 'super' || kind === 'rainbow+rainbow') { wave(x, y, 0xffe880, 7, 700); wave(x, y, W, 9, 900); lines(); K.shake(rm ? 0 : .4); }
          Q.flash(x + board.position.x, y, 1, h, 2.6); K.pop(h, V3(x, y, 2.5), 14);
        },
        cheer(big) { bears.forEach((b, i) => Q.later(i * 90, () => { b.j = big ? 1.5 : .8; b.n = big ? 3 : 1; b.t = 0; })); if (big) for (let i = 0; i < 6; i++) Q.later(i * 160, () => Q.burst(R(-4, 4), R(5, 9), .5, HUES[i], 34, { speed: 3.6, life: 1.1 })); },
        sad() { bears.forEach(b => { b.low = 1.6; }); },
      };
      const look = () => {
        view = read(); const w2 = WORLD[view.world] || WORLD.candyland, k = view.shape.id + '|' + view.world, fk = view.foods.map(f => f.id).join();
        if (w2 !== wd || !bears.length) { wd = w2; bears.forEach(b => Q.kill(b.g)); bears = wd.bears.map((c, i) => { const g = new THREE.Group(), m = bearG(c); m.rotation.y = i ? -.4 : .4; g.add(m, Q.blob(1.3, .9)); root.add(g); return { g, m, j: 0, t: 0, n: 0, low: 0 }; }); sig = ''; }
        if (fk !== S.foods) { S.foods = fk; loadFoods(view.foods); map.clear(); dying = []; }
        if (k !== key) { key = k; build(view.shape); map.clear(); dying = []; sig = ''; }
        const b = view.box, s2 = [view.w, view.h, b && [b.x, b.y, b.w, b.h].map(round)].join(); if (s2 !== sig && view.w > 2) { sig = s2; place(view); }
      };
      const put = (p, dt, t) => {
        p.t += dt; let x = p.x, y = p.y, s = p.s, sx = 1, sy = 1, rz = 0, ry = 0, z = 0;
        if (p.st === 'fall') { p.vy += 74 * dt; p.y -= p.vy * dt; if (p.y <= p.ty) { p.y = p.ty; if (p.vy > 3) p.sq = min(1, p.vy / 13); if (p.vy > 7) { p.vy *= -.16; } else { p.vy = 0; p.st = ''; } } y = p.y; s *= min(1, max(.001, (cy(topOf(p.c)) + 1.05 - y) * 2.2)); }   // grows out from under the frame
        else if (p.st === 'slide') { const u = min(1, p.t / .13), e = u * (2 - u); x = p.x = lerp(p.fx, p.tx, e); y = p.y = lerp(p.fy, p.ty, e); z = sin(u * PI) * .3; if (u >= 1) p.st = ''; }
        else if (p.st === 'born') { const u = min(1, p.t / .42); s = p.s = u < .6 ? u / .6 * 1.35 : lerp(1.35, 1, (u - .6) / .4); rz = (1 - u) * 3; if (u >= 1) { p.s = 1; p.st = ''; } }
        else if (p.st === 'pop' || p.st === 'fly') {
          const u = (p.t - p.wait) / (p.st === 'fly' ? .55 : .24); if (u > 0 && !p.shown) { p.shown = 1; Q.burst(x + board.position.x, y, .5, hue(p.k), 9, { speed: 1.9, life: .55, size: .75 }); }
          if (u >= 1) return false; const v = max(0, u); if (p.st === 'fly') { const e = v * v * (3 - 2 * v); x = lerp(p.fx, p.gx, e); y = lerp(p.fy, p.gy, e) + sin(v * PI) * .8; z = 1.4 * sin(v * PI) + .3; s = v < .2 ? 1 + v * 1.2 : lerp(1.24, .35, (v - .2) / .8); rz = v * 3; } else s = v < .35 ? 1 + v * .7 : 1.25 * (1 - (v - .35) / .65);
        }
        if (p.sq > 0) { const q = p.sq * sin(p.sq * 9) * .5 + p.sq * .5; sy = 1 - q * .2; sx = 1 + q * .14; p.sq = max(0, p.sq - dt * 4.2); y -= q * .07; }
        if (p.no > 0) { p.no -= dt; x += sin(p.no * 50) * .07; }
        const on = sel && sel.r === p.r && sel.c === p.c, tip = !on && ((tipA && tipA.r === p.r && tipA.c === p.c) || (tipB && tipB.r === p.r && tipB.c === p.c));
        if (on) { s *= 1.1 + sin(t * 7) * .03; z += .25; ry = sin(t * 5) * .22; } else if (tip) { rz = sin(t * 5) * .13; s *= 1.05 + sin(t * 5) * .03; } else if (p.k >= 6 && !rm) ry = sin(t * 1.1 + p.ph) * .2;   // ordinary candies stand still: a whole board that sways glitters
        EU.set(0, ry, rz); QT.setFromEuler(EU); PS.set(x, y, z); SC.set(s * sx, s * sy, s); M4.compose(PS, QT, SC); const st = setOf(p.k); if (!st) return true;
        for (const m of st) { if (m.n >= CAP) continue; m.i.setMatrixAt(m.n++, S.tmp.multiplyMatrices(M4, m.m)); }
        if (p.st !== 'fly' && shN < CAP) { M4.makeScale(s, s, 1).setPosition(x + .03, y - .07, -.16); sh.setMatrixAt(shN++, M4); } return true;
      };
      let shN = 0; S.tmp = new THREE.Matrix4();
      S.frame = (dt, t) => {
        look(); P.apply();
         board.visible = vis; shN = 0; const all = [...sets, ...spSets]; for (const st of all) for (const m of st) m.n = 0;
        if (!shot && sets.length && RelicArt.ok()) icons();
        for (const p of map.values()) put(p, dt, t); dying = dying.filter(p => put(p, dt, t));
        for (const st of all) for (const m of st) { m.i.count = m.n; m.i.visible = m.n > 0; m.i.instanceMatrix.needsUpdate = true; } sh.count = shN; sh.instanceMatrix.needsUpdate = true;
        ring.visible = !!sel; if (sel) { ring.position.set(cx(sel.c), cy(sel.r), .1); ring.scale.setScalar(1 + sin(t * 6) * .04); }
        for (const b of bears) { b.t += dt; b.low = max(0, b.low - dt); let y = 0; if (b.n > 0) { const u = b.t / .42; if (u >= 1) { b.n--; b.t = 0; } else y = sin(u * PI) * b.j; } b.m.position.y = y; const q = b.low > 0 ? .85 : 1 + sin(t * 2.4 + b.g.position.x) * .025 + y * .05; b.m.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q)); b.m.rotation.x = b.low > 0 ? .35 : 0; }
      };
      S.end = () => { clearSets(); spSets.forEach(s => s.forEach(m => m.i.dispose())); specials.forEach(m => m.traverse(o => { if (o.isMesh) o.geometry.dispose(); })); };
      look(); return S;
    });
  });
  return { ok: !!ok, open: (...a) => openScene(...a), look: LOOK, calm };
})();
