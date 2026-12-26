/* ===== 英語打工大亂鬥 — the 3D counter =====
   Presentation only: js/order.js owns orders, tray, checking and rewards. The picture sits behind .od-counter: the shop,
   the counter, the customer who is talking (standing where the page keeps a gap, #od-customer), the next two in the
   queue, and whatever is on the child's tray as little models.
   ROOM[shopId] = one line per shop, in the language of js/detective-set.js (light m, floor f, walls w or outdoor
   backdrop b, furniture s), built by DetectiveArt.room(); c = [counter colour, counter top].
   OrderArt.open(shop, read) → scene; read() = { w, h, box, people: [{ e, key }], tray: [{ id, e, w, qty, size, colour, temp }] }.
   One-shots: talk(), item(), ing(e, w, on, id), happy(), sad(), close-up win().
*/
const OrderArt = (() => {
  const ROOM = {
    // ---- food
    breakfast: { m: 'room', f: ['tile', 0xe8d8b8], w: ['stripe', 0xffe0a0, 0xe88850], s: 'win@-4.2 win@4.2 clockw@-2.1 frame@2 plant@-5.8,-3.3 stool@-3.6,-2 stool@4.2,-2.2 bench@2.6,-3', c: [0xe88850, 0xfff0d0] },
    burger: { m: 'warm', f: ['tile', 0xd04838], w: ['tile', 0xf8ecd8, 0xd83828], s: 'dwin@-4.2 dwin@4.2 poster@-2 sign2@2.2 stool@-3.4,-2 stool@-2.2,-2.2 stool@3.4,-2 plant@5.8,-3.3', c: [0xd83828, 0xf8f0e0] },
    drinks: { m: 'candy2', f: ['plank', 0xe8c8a0], w: ['stripe', 0xffd8e4, 0xc8f0e0], s: 'win@-4.4 poster@-2 bunting@0 win@4.4 cooler@2.8,-3 plant@-5.8,-3.2 balloons@5.6,-2', c: [0x9a6ac8, 0xfff4f8] },
    hotpot: { m: 'warm', f: ['plank', 0x8a4a30], w: ['panel', 0x8a3428, 0xd8a040], s: 'lights@0 dwin@-4.4 art1@-2 art2@2.2 lantern2@-5.6,-2.6 lantern2@5.6,-2.6 stool@-3.4,-2 stool@3.6,-2.2 plant@4.6,-3.3', c: [0x702820, 0xd89850] },
    sushi: { m: 'room', f: ['plank', 0xd8b078], w: ['panel', 0xf4e8d0, 0x8a5a38], s: 'win@-4.4 art2@-2 fisht@4.2,-3 bin@5.8,-2.6 plant@-5.8,-3.3 lantern2@2.4,-3 stool@-3.4,-2.2', c: [0xb88050, 0xf0d8a8] },
    fried: { m: 'night', f: ['stone', 0x6a6070], b: 'stall', k: [0xe85038, 0xffd060, 0xf0f0e0], s: 'lights@0,-3.6 lantern2@-3.6,-2 lantern2@3.6,-2 crates@5.2,-2.4 stool@-5,-1.8 cooler@4.2,-2.8', c: [0xe04830, 0xffd878], air: 'fly' },
    waffle: { m: 'dusk', f: ['stone', 0x8a7468], b: 'stall', k: [0xf0a030, 0xfff0d0, 0xd06040], s: 'lights@0,-3.6 bunting@0,-3.5 cart@4.4,-2.4 balloons@-4.8,-2 bench@-3,-3', c: [0xf0a030, 0xfff0c8] },
    juice: { m: 'night', f: ['stone', 0x5a6a68], b: 'stall', k: [0x48b068, 0xf8f0a0, 0xf09038], s: 'lights@0,-3.6 fruit@-4,-2.4 fruit@4.2,-2.4 crates@5.8,-2.8 lantern2@-2.4,-3 parasol@2.4,-3.1', c: [0x48a860, 0xf8f4c0], air: 'fly' },
    grill: { m: 'night', f: ['stone', 0x5a4c50], b: 'stall', k: [0xa83828, 0x2a2430, 0xffb050], s: 'lights@0,-3.6 fire@-4.2,-2.4 lantern2@-2.6,-3 lantern2@2.8,-3 barrel@4.6,-2.6 stool@3.8,-1.9 log2@5.8,-2.6', c: [0x7a3020, 0xc88048] },
    shaved: { m: 'dusk', f: ['stone', 0x90a0b0], b: 'stall', k: [0x58b8e0, 0xffffff, 0xf080a8], s: 'lights@0,-3.6 bunting@0,-3.5 cooler@-4.2,-2.6 parasol@3.6,-2.8 deckch@5,-2 balloons@-5.4,-2', c: [0x58b0dc, 0xf4fcff] },
    cafe: { m: 'dim', f: ['plank', 0x8a5a3a], w: ['brick', 0xa86850, 0x5a3a28], s: 'dwin@-4.4 board@0,,,.8 shelf@4.4 lampf@5.8,-2.4 plant@-5.8,-3.2 sofa@-3.6,-2.6 stool@2.8,-2.4', c: [0x5a3828, 0xc89060] },
    pizza: { m: 'warm', f: ['tile', 0xc86848], w: ['brick', 0xc87858, 0x3a8a50], s: 'dwin@-4.4 fire@4.2,-3 board@0,,,.8 bunting@0 barrel@-5.6,-2.6 crates@5.8,-2.6 stool@-3,-2.2', c: [0x3a8a50, 0xf4e8d0] },
    bakery: { m: 'warm', f: ['plank', 0xd8a868], w: ['shop', 0xffe4bc, 0xb87840], s: 'shelf@-4.4 shelf@4.4 win@0 rackp@2.6,-3 fruit@-2.4,-2.8 plant@5.8,-2.6', c: [0xb87840, 0xffecc8] },
    pasta: { m: 'dim', f: ['tile', 0xb87858], w: ['arch', 0xe8c898, 0x8a4a30], s: 'dwin@-4.4 dwin@4.4 art3@0 barrel@-5.6,-2.4 barrel@5.6,-2.4 cand@-2.6,-2.8 cand@2.8,-2.8 roses@4,-2.6', c: [0x8a3830, 0xf0d8b0] },
    gelato: { m: 'candy', f: ['tile', 0xf8d8e4], w: ['stripe', 0xc8f0e4, 0xffc8d8], s: 'win@-4.4 win@4.4 bunting@0 cooler@-2.8,-3 parasol@5,-2.4 stool@3.2,-2.2 balloons@-5.6,-2', c: [0x68c8b0, 0xfff4f8] },
    ramen: { m: 'warm', f: ['plank', 0x9a5a38], w: ['panel', 0xc84030, 0x3a2420], s: 'lights@0 banner@-3.6 banner@3.6 art2@0 lantern2@-5.6,-2.6 lantern2@5.6,-2.6 stool@-3.2,-2.1 stool@3.4,-2.1', c: [0x3a2420, 0xd8a060] },
    curry: { m: 'warm', f: ['carpet', 0xb84830], w: ['arch', 0xf0a848, 0x7a3a80], s: 'chand@0 art1@-3.8 art3@3.8 vases@-5.4,-2.6 vases@5.4,-2.6 rug@0,-1.6 plant@-2.6,-3.2 drumb@3,-2.8', c: [0x7a3a80, 0xf0c060] },
    taco: { m: 'day', f: ['tile', 0xe0a060], w: ['plaster', 0xf8d060, 0xe05038], s: 'bunting@0 dwin@-4.4 dwin@4.4 poster@0 plant@-5.8,-2.8 barrel@5.6,-2.6 drumb@-3,-2.8 crates@3.4,-2.9', c: [0x30a0a0, 0xf8e8b0] },
    kchicken: { m: 'cyber2', f: ['metal', 0x4a4868], w: ['tile', 0x3a3458, 0xff5090], s: 'sign1@-3.8 poster@-1.6 banner@2.4 lights@0 cooler@4.6,-2.8 stool@-3.2,-2.1 stool@3.2,-2.1 plant@-5.8,-3', c: [0xe03868, 0x3a3450] },
    thai: { m: 'dusk', f: ['plank', 0xa86a40], b: 'palm', k: [0x38a060, 0x8a5a38, 0xf0c050], s: 'lights@0,-3.6 lantern2@-3.8,-2.4 lantern2@3.8,-2.4 vases@5.4,-2.4 fruit@-5.2,-2.4 stool@2.8,-2.6', c: [0x8a5a30, 0xe8c080] },
    steak: { m: 'dim', f: ['plank', 0x5a3428], w: ['panel', 0x3a2434, 0xb07840], s: 'nwin@-4.2 nwin@4.2 chand@0 art3@0 cand@-2.6,-2.6 cand@2.8,-2.6 barrel@5.8,-2.4 roses@-5.6,-2.4', c: [0x3a2028, 0xb87848] },
    brunch: { m: 'room', f: ['plank', 0xe0c090], w: ['plaster', 0xd8ecd0, 0xffffff], s: 'win@-4.4 win@0 win@4.4 plant@-5.8,-3 plant@5.8,-3 vases@2.6,-3 stool@-3,-2.2 topiary@4.4,-2.6', c: [0x78a870, 0xffffff] },
    buffet: { m: 'gallery', f: ['carpet', 0x3a5a98], w: ['curtain', 0xd8c090, 0x8a5a30], s: 'chand@0 globe@-4.8,-2.6 flags@4.6,-2.8 fruit@2.6,-3 vases@-2.6,-3 plant@5.9,-3 col@-5.9,-3.2', c: [0xc8a050, 0xffffff] },
    patisserie: { m: 'candy2', f: ['tile', 0xf4e8f0], w: ['panel', 0xf0d8e8, 0xd8b060], s: 'win@-4.4 mirr@0 win@4.4 chand@0 fruit@-2.6,-2.9 vases@2.8,-3 roses@5.4,-2.4 roses@-5.6,-2.4', c: [0xf0b8d0, 0xffffff] },
    omakase: { m: 'dim', f: ['stone', 0x4a4a50], w: ['panel', 0x5a4030, 0xc8a060], s: 'art2@-3.8 art2@3.8 lantern2@-5.4,-2.6 lantern2@5.4,-2.6 topiary@-2.6,-3 vases@2.8,-3', c: [0xc89858, 0xf0d8a8] },
    // ---- everyday life
    post: { m: 'room', f: ['tile', 0xd8d8c8], w: ['plaster', 0xe0ecd8, 0x2a8a50], s: 'cubby@-4.4,-3.4 clockw@-2 poster@0 win@4.4 crates@2.6,-2.8 register@5.6,-2.6 plant@-5.9,-2.6', c: [0x2a8a50, 0xf0f0e0] },
    copyshop: { m: 'clinic', f: ['tile', 0xd8e0e8], w: ['plaster', 0xe8f0f8, 0x3a70b0], s: 'cabinetf@-4.6,-3.2 cork@-2.2 win@4.4 shelf@2 cubby@5.6,-2.8 crates@-3,-2.6 plant@4,-2.8', c: [0x3a70b0, 0xf4f8fc] },
    florist: { m: 'garden', f: ['plank', 0xc8a078], w: ['shop', 0xe0f0d8, 0xd870a0], s: 'win@-4.4 win@4.4 roses@-3.2,-2.6 roses@3.2,-2.6 vases@-5.4,-2.4 vases@5.4,-2.4 topiary@0,-3.2 plant@2,-3.2 pail@-2,-3', c: [0xd870a0, 0xf0fff0] },
    photostudio: { m: 'gallery', f: ['plank', 0x8a7060], w: ['curtain', 0x5a6890, 0xe0d0b0], s: 'art1@-4.4 frame@-2.2 art3@4.4 spots@0 lampf@-5.6,-2.4 stool@2.6,-2.6 lampf@5.4,-2.4', c: [0x3a4460, 0xe0d8c8] },
    bank: { m: 'gallery2', f: ['stone', 0xc8c0b0], w: ['arch', 0xe0d8c4, 0x6a5a40], s: 'vault@4.2 clockw@0 col@-5.8,-3 col@5.9,-2.8 stanch@-3.2,-2.2 stanch@-1.9,-2.2 plant@2.2,-3.1', c: [0x5a4a38, 0xe8dcc0] },
    trainstation: { m: 'metro', f: ['tile', 0xc0c4cc], w: ['train', 0xe0e4ec, 0x2a5aa0], s: 'trainb@0 clockb@-4.4 poster@4.6 luggage@-3.4,-2.4 luggage@3.4,-2.6 bench@5.4,-2.4', c: [0x2a5aa0, 0xe8ecf4] },
    busstation: { m: 'day', f: ['stone', 0xb0b0a8], b: 'redwall', k: [0xd8d8d0, 0x3a90a0, 0x808890], s: 'sign2@-3.8,-2.8 bench@3.4,-2.8 bin@5.4,-2.4 luggage@-5.2,-2.2 tree@5.8,-3.2 tree@-5.9,-3.2 clockb@0,-3.4', c: [0x30909c, 0xf0f4f0] },
    cinema: { m: 'show', f: ['carpet', 0x8a2838], w: ['curtain', 0x7a1c30, 0xe8b040], s: 'lights@0 poster@-4.2 poster@4.2 popc@2.8,-2.8 stanch@-3,-2.2 stanch@-1.8,-2.2 seat@5.4,-2.6', c: [0xa82030, 0xf0c050] },
    taxi: { m: 'dusk', f: ['stone', 0x808088], b: 'shop', k: [0x6a7898, 0xffd890, 0xe07850], s: 'cone@-4.6,-2 cone@4.6,-2 sign2@-3.2,-3 bench@3.4,-2.8 lampf@5.6,-2.6 lampf@-5.6,-2.6', c: [0xf0b820, 0x2a2a34] },
    salon: { m: 'candy2', f: ['tile', 0xf0e8f0], w: ['mirror', 0xf4d8e8, 0xb070c0], s: 'mirr@-3.8 mirr@0 mirr@3.8 seat@-3.6,-2.4 seat@3.4,-2.4 vanity@5.6,-2.6 plant@-5.8,-3', c: [0xb070c0, 0xfff4fc] },
    clothes: { m: 'gallery', f: ['plank', 0xd0b898], w: ['shop', 0xf0f0f4, 0x3a3a50], s: 'rack@-4,-2.8 rackp@3.8,-2.8 mirr@0 spots@0 hatm@-2.2,-2.8 hangl@5.8 rug@0,-1.8', c: [0x3a3a50, 0xf0e8dc] },
    optician: { m: 'clinic', f: ['tile', 0xe0e8ec], w: ['panel', 0xe4f0f4, 0x3a8a9a], s: 'shelf@-4.4 mirr@-1.8 shelf@4.4 poster@1.8 easel2@5.8,-2.4 stool@-3,-2.4 plant@2.6,-3', c: [0x3a8a9a, 0xf8fcff] },
    phoneshop: { m: 'cyber2', f: ['metal', 0x5a6080], w: ['metal', 0x3a4a78, 0x40e0ff], s: 'tv@0,-3.2 sign1@-4 rackp@-4.2,-2.6 tv@4.2,-2.6 console@5.6,-2.8 plant@-5.9,-3', c: [0x3048a0, 0xd8e8ff] },
    stationery: { m: 'room', f: ['plank', 0xd8b888], w: ['stripe', 0xfff0c0, 0x5a90d0], s: 'shelf@-4.4 shelf@4.4 board@0,,,.8 globe@-2.6,-2.8 books@2.6,-2.8 easel2@5.8,-2.4 paints@-5.8,-2.4', c: [0x4a80c8, 0xfff4d8] },
    petshop: { m: 'garden', f: ['tile', 0xc8e0d0], w: ['stripe', 0xe0f4e8, 0x60b890], s: 'fisht@-4,-2.9 cages@4.2,-2.9 poster@0 cattree@2.4,-2.9 petbed@-2.4,-2.2 yarn@5.6,-1.9 plant@-5.9,-2.8', c: [0x48a880, 0xf8fff4] },
    guesthouse: { m: 'warm', f: ['plank', 0xa87048], w: ['panel', 0xe8d0a8, 0x7a5030], s: 'dwin@-4.4 frame@-2 cuckoo@2 dwin@4.4 lugrack@-5.4,-2.6 luggage@-3,-2.4 lampf@5.8,-2.6 sofa@3.8,-2.6 rug@0,-1.6', c: [0x7a5030, 0xe8c890] },
    bikerental: { m: 'grove', f: ['grass', 0x78a850], b: 'oak', k: [0x4a9a48, 0x7a5030, 0xf0d060], s: 'wheel@-4,-2.6 wheel@4,-2.6 fence@-5.6,-3.2 fence@5.6,-3.2 sign2@2.2,-3 flags@-2.2,-3 cone@5.4,-1.9', c: [0x3a8a48, 0xf4e8c8] },
    ktv: { m: 'show', f: ['carpet', 0x4a2870], w: ['curtain', 0x5a2890, 0xff70d0], s: 'tv@0,-3.2 lights@0 spots@0 sign1@-4.2 sofa@4,-2.6,-20 drumb@-4.6,-2.6 podium2@2.4,-3', c: [0x8a30a8, 0xffc0f0] },
    sportcenter: { m: 'gallery', f: ['plank', 0xd8a060], w: ['stripe', 0xe8ecf4, 0xe05040], s: 'banner@-4.2 banner@4.2 tcase@0,-3 hoop@-4.6,-2.8 rackp@4.6,-2.8 net@2.6,-3 bin@5.9,-2.4', c: [0xe05040, 0xf4f4f8] },
    parking: { m: 'metro', f: ['stone', 0x8a8e98], w: ['metal', 0x9aa4b4, 0xf0c030], s: 'sign1@-4 pipes@0 bpipes@4.2 cone@-3.6,-2.2 cone@3.6,-2.2 hurdle@-5.2,-2.8 firee@2.2 bin@5.8,-2.6', c: [0x3a4458, 0xf0c030] },
  };
  const COLOUR = { red: 0xe03838, blue: 0x3870e0, green: 0x38a850, yellow: 0xf8d030, black: 0x202028, white: 0xffffff, pink: 0xff88b8, purple: 0x9050d0, orange: 0xf88830, brown: 0x8a5a38, gray: 0x9098a0, grey: 0x9098a0, silver: 0xd0d8e4, gold: 0xf0c040 };
  let openScene = null; const has = new Set();
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && typeof ArcadeItems !== 'undefined' && ArcadeItems.ok && typeof DetectiveArt !== 'undefined' && !!DetectiveArt.room && PlaneStage.kit((K, T) => {
    const { THREE, G, clamp, mixHex, GOLD, SM, ME, GL } = K, { sin, cos, PI, abs, max, min } = Math, { plane, mesh, live } = T;
    Object.keys(ROOM).forEach((id, i) => { const R = ROOM[id], FU = DetectiveArt.furniture; R.s = R.s.split(/\s+/).filter(x => FU.has(x.split('@')[0])).join(' '); DetectiveArt.room('od_' + id, 100 + i, R); has.add(id); });

    openScene = (shop, read) => live(Q => {
      const { root } = Q, R = ROOM[shop.id], CY = .52, Z = .15; let P = null, key = '', sg = null;
      // counter: a front with panels, a top, a bell and the tray
      root.add(mesh(A => {
        const [c, t] = R.c, d = mixHex(c, 0x181018, .35), t2 = mixHex(t, c, .22); A(G.box(26, CY + 2.5, .9), [0, (CY - 2.6) / 2, Z], { c, k: SM }); A(G.box(26, .06, .96), [0, -.46, Z], { c: d }); A(G.rbox(26, .1, 1.16, .03), [0, CY - .02, Z], { c: t2, k: [0, 0, 0, .3] }); A(G.box(26, .1, .94), [0, .05, Z], { c: d });
        for (let i = -11; i <= 11; i++) { A(G.rbox(.92, .24, .04, .02), [i * 1.1, .26, Z + .46], { c: mixHex(c, 0xffffff, .16), k: SM }); }
      }, Q.own(T.base({ rim: .04, rough: .8 }))));
      const bell = mesh(A => { A(G.cyl(.17, .18, .04, 24), [0, .02, 0], { c: 0x4a3830 }); A(G.sph(.15, 20, 12), [0, .05, 0], { s: [1, .8, 1], c: GOLD, k: ME }); A(G.sph(.03, 10, 8), [0, .19, 0], { c: 0xfff0c0, k: SM }); }); root.add(bell);
      const tray = mesh(A => { A(G.rbox(1, .035, .72, .015), [0, .018, 0], { c: 0x9a6038, k: SM }); A(G.rbox(.94, .03, .66, .01), [0, .03, 0], { c: 0xd89c60 }); }); root.add(tray);
      // shop sign: what they sell, big, on a round board with bulbs
      const sign = new THREE.Group(), so = ArcadeItems.build(shop.e, shop.sign || ''); sign.add(mesh(A => { A(G.cyl(.72, .72, .08, 40), [0, 0, -.12], { r: [PI / 2, 0, 0], c: R.c[0], k: SM }); A(G.cyl(.62, .62, .09, 40), [0, 0, -.11], { r: [PI / 2, 0, 0], c: 0xfff8e8 }); for (let i = 0; i < 16; i++) A(G.sph(.035, 8, 6), [cos(i * PI / 8) * .67, sin(i * PI / 8) * .67, -.06], { c: 0xffe090, k: GL }); })); const flat = so.h < .55; so.g.position.set(0, flat ? -.08 : -so.h * .43, .1); so.g.scale.setScalar(.9); so.g.rotation.x = flat ? .85 : 0; sign.add(so.g); root.add(sign);
      // people
      const ppl = {}, spec = p => { const o = DetectiveArt.specOf(-1, p.e, p.key); return o; };
      const person = p => { const o = spec(p), d = Q.doll(o.spec.replace(/\s?hold=\S+/, '').replace(/sk=\d/, 'sk=' + (p.key.length * 7 + p.key.charCodeAt(0)) % 5 % 2), {}); d.mat.color.setScalar(1.45); d.size = 1.1 * (.55 + .45 * (o.size || 1)); d.g.scale.setScalar(d.size); d.g.position.set(-7, 0, -1.6); d.leave = 0; return ppl[p.key] = d; };
      // tray models
      const it = {}; let joy = 0, sad = 0, talkT = 0, lay = { x: 0, w: 3 };
      const bin = o => { root.remove(o.g); o.m.dispose(); o.tag && root.remove(o.tag); };
      function sync(list) {
        const want = {}; let n = 0; for (const l of list) for (let i = 0; i < l.qty && n < 9; i++, n++) want[l.id + '#' + i] = [l, n];
        for (const k in it) if (!want[k]) { const o = it[k]; delete it[k]; Q.tween(240, u => { o.g.scale.setScalar(max(.001, o.s * (1 - u))); o.g.position.y += .02; }, () => bin(o)); }
        for (const k in want) { const [l, i] = want[k]; let o = it[k]; if (!o) { const m = ArcadeItems.build(l.e, l.w); o = it[k] = { m, g: m.g, drop: 1, s: .5, x: null }; root.add(m.g); } o.l = l; o.i = i; }
        return n;
      }
      return {
        frame(dt, t) {
          const o = read(), b = o.box; if (!b || !b.h) return;
          const k = [o.w, o.h, b.x, b.y, b.w, b.h].map(Math.round).join(); if (k !== key) { key = k; P = plane({ W: o.w, H: o.h, S: b.h / 2.3, gy: b.y + b.h, eye: 1.55, fov: 26 }); const c = b.x + b.w / 2; const wide = c > 190; sg = wide ? [P.X(c * .4), 1.9, .8] : [P.X(c + (o.w - c) * .5), 1.72, .8]; lay = { x0: P.X(b.x + b.w) + .12, x1: P.w / 2 - .25 }; lay.x0 = min(lay.x0, lay.x1 - 1.5); }
          P.apply(); const cx = P.X(b.x + b.w / 2);
          sign.position.set(sg[0], sg[1] + sin(t * 1.1) * .02, -1.4); sign.scale.setScalar(sg[2]); so.g.rotation.y = sin(t * .8) * .35; so.update(t);
          joy = max(0, joy - dt); sad = max(0, sad - dt); talkT = max(0, talkT - dt);
          // queue: the first is being served, the next two wait further back
          o.people.forEach((p, i) => { const d = ppl[p.key] || person(p), tx = i ? cx - .55 - i * .75 : cx, tz = i ? -1.5 - i * .55 : -.72, g = d.g; d.goal = [tx, tz]; d.first = !i; if (!d.seen) { d.seen = 1; if (!i) g.position.x = tx - 2.4; else g.position.set(tx - 1.6, 0, tz); } });
          for (const key2 in ppl) {
            const d = ppl[key2], g = d.g; if (!o.people.some(p => p.key === key2)) { d.goal = [P.w / 2 + 2.5, -1.7]; d.first = false; if (g.position.x > P.w / 2 + 1.6) { root.remove(g); d.gone = 1; delete ppl[key2]; d.mat.dispose(); g.traverse(q => q.geometry && q.geometry.dispose()); continue; } }
            const dx = d.goal[0] - g.position.x, dz = d.goal[1] - g.position.z, r = Math.hypot(dx, dz), go = min(r, dt * 3.2); if (r > .01) { g.position.x += dx / r * go; g.position.z += dz / r * go; } d.walk = r > .06 ? 1 : 0; const face = r > .06 ? clamp(Math.atan2(dx, dz + .8), -1.3, 1.3) : d.first ? sin(t * .6) * .1 : .15; g.rotation.y += (face - g.rotation.y) * min(1, dt * 7);
            g.position.y = Q.rm ? 0 : r > .06 ? abs(sin(t * 11)) * .06 : d.first && joy ? abs(sin(t * 9)) * .16 : 0; d.talk = d.first && talkT > 0 ? 1 : 0; d.cheer = d.first && joy ? 1 : 0; d.hurt = d.first && sad ? .55 : 0; d.update(t, dt);
          }
          // tray
          const n = sync(o.tray), W = lay.x1 - lay.x0, step = min(.8, W / max(1, n)), s0 = min(.72, step * .98), mid = lay.x0 + min(W, max(1.5, step * max(n, 1.5) + .2)) / 2; tray.position.set(mid, CY + .03, Z + .12); tray.scale.x = max(1.5, step * n + .2); bell.position.set(cx - .82, CY + .03, Z + .25);
          for (const k2 in it) { const q = it[k2], s = s0 * (q.l.size === 'large' ? 1.18 : q.l.size === 'small' ? .86 : 1); q.s += (s - q.s) * min(1, dt * 8); const X = mid + (q.i - (n - 1) / 2) * step; q.x = q.x === null ? X : q.x + (X - q.x) * min(1, dt * 9); const was = q.drop; q.drop = max(0, q.drop - dt * 3.4); q.g.position.set(q.x, CY + .075 + q.drop * q.drop * 1.5, Z + .12); if (was && !q.drop) { q.sq = 1; Q.puff(q.x, CY + .1, Z + .3, 3, 0xfff4e0, .4); } q.sq = max(0, (q.sq || 0) - dt * 4); q.g.scale.set(q.s * (1 + q.sq * .16), q.s * (1 - q.sq * .2), q.s); q.g.rotation.y = sin(t * .9 + q.i) * .22; q.m.update(t);
            const c = COLOUR[q.l.colour]; if (c !== undefined && !q.tag) { q.tag = mesh(A => A(G.cyl(.5, .52, .03, 30), [0, 0, 0], { c: 0xffffff, k: SM }), Q.own(T.base({}))); root.add(q.tag); } if (q.tag) { q.tag.visible = c !== undefined; if (c !== undefined) q.tag.traverse(m => { if (m.material) m.material.color.set(c); }); q.tag.position.set(q.x, CY + .07, Z + .12); q.tag.scale.set(q.s, 1, q.s * .8); }
            if (!q.drop && Math.random() < dt * 2.2 && !Q.rm) { if (q.l.temp === 'hot') Q.puff(q.x + Q.R(-.08, .08), CY + q.s * .9, Z + .12, 1, 0xffffff, .28); else if (q.l.temp) K.emit(q.x + Q.R(-.2, .2), CY + q.s * Q.R(.3, 1), Z + .4, 0, -.1, 0, .8, .8, [.5, 1.4, 2], .2, 1); } }
        },
        talk() { talkT = 2.6; },
        ing(e, w, on, id) { const q = it[id + '#0']; if (!q) return; const m = ArcadeItems.build(e, w), g = m.g; root.add(g); const x = q.x === null ? 0 : q.x, y1 = CY + q.s * .8; g.scale.setScalar(.34); Q.tween(on ? 420 : 520, u => { if (on) g.position.set(x, y1 + (1 - u * u) * 1, Z + .35); else { g.position.set(x + u * .5, y1 + sin(u * PI) * .6, Z + .45); g.scale.setScalar(max(.001, .34 * (1 - u))); } g.rotation.y = u * 4; }, () => { root.remove(g); m.dispose(); if (on) { q.sq = .8; Q.puff(x, y1, Z + .4, 2, 0xfff0d0, .3); } }); },
        happy() { joy = 1.9; const x = P ? P.X(P.S * (P.w / 2) ) : 0; Q.flash(tray.position.x, CY + .4, .7, 0xffe080, 2.4); Q.burst(tray.position.x, CY + .3, .7, 0xffd860, 60, { speed: 3.2, up: 2, grav: 3, life: 1.1, gain: 5 }); bell.rotation.z = .2; Q.tween(500, u => { bell.rotation.z = sin(u * 20) * .16 * (1 - u); }); return x; },
        sad() { sad = 2.4; Q.tween(420, u => { tray.rotation.z = sin(u * 24) * .03 * (1 - u); }); },
        win() { joy = 6; for (let i = 0; i < 6; i++) Q.later(i * 240, () => { const w = P ? P.w / 2 : 3, x = Q.R(-w, w) * .8, c = [0xff70c0, 0xffd050, 0x70e0ff, 0xa0f080][i % 4]; Q.burst(x, Q.R(1.4, 2.2), .4, c, 50, { speed: 3, up: .5, grav: 2, life: 1.2, gain: 5 }); }); },
        end() { for (const k in it) it[k].m.dispose(); so.dispose(); },
      };
    });
  });
  return { ok: !!ok, has: id => has.has(id), open: (shop, read) => openScene(shop, read), ROOM };
})();
