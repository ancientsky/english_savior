/* ===== 冒險基地 — the living picture on the home page =====
   Heroes of the games around a giant spell book in front of the castle. art/hub-wide.webp and art/hub-tall.webp are
   stills of this very scene in its two layouts; the framing below follows CSS object-fit: cover, so the picture comes
   alive in place. After changing anything here take the stills again: node tools/hub_poster.js
     HubArt.open(read)   read() = { w, h, tall, hot: zone under the finger }                                          */
const HubArt = (() => {
  let openScene = null;
  // still size, pixels per unit, where x 0 / y 0 sit in the still
  const WIDE = { W: 1920, H: 760, S: 122, x: 1300, y: 610 }, TALL = { W: 800, H: 1040, S: 128, x: 400, y: 850 }, FY = .7, EYE = 2.1;
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && typeof ArcadeItems !== 'undefined' && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, extrude, mixHex, GOLD } = K, { sin, cos, PI, abs, max, min } = Math, { land, plane, mesh, live } = T;
    land('hub_base', {
      m: 'day', mm: { exp: .82, rimI: .6, fogD: .0006, mist: .1, keyI: 2.5, key: 0xfff0d0 }, f: ['grass', 0x78b050], far: [0x7088b0, 0xf4f4ff, 15], depth: 60, front: 20, shade: [-14, 14, -10, 5],
      rows: [{ w: 'season', z: -11, n: 17, s: 2.3, gap: [-6, 6] }, { w: 'oak', z: -19, n: 17, s: 3.2 }], land: ['spires', 0, -11.5, 1.75], k: [0xc8a8b8, 0x5870c0, 0xffd070], air: 'petal',
      props: 'lamp@-6.2,-3.4,1.4 lamp@6.2,-3.4,1.4 flower@-5.2,-2.4 flower@5.3,-2.2 flower@-8.4,-2.6 flower@8.6,-2.6 shroom@-7.4,-1.4,1.2 books2@7.4,-1.6,1.3 flower@-10,-1.6 flower@-12,-2.4 lamp@-10.8,-3.6,1.4 shroom@-13.6,-1.6 flower@10.6,-1.8',
      extra: (b, c) => {
        const { A } = c;
        for (let r = 0; r < 4; r++) for (let i = 0, n = [1, 9, 16, 23][r]; i < n; i++) { const a = i / n * TAU + r * .4, R = r * 1.05, w = r ? 1.05 / n * R / 1.05 * TAU * .9 : 1; A(G.rbox(r ? .96 : 1, .06, r ? w : 1, .03, 1), [sin(a) * R, .02, cos(a) * R * .8 - .3], { r: [0, a - PI / 2, 0], c: mixHex(0xd8c4a8, i % 3 ? 0xffffff : 0x806850, .06 + i * 7 % 5 * .025) }); }
        for (let i = 0; i < 9; i++) A(G.rbox(2.1 - i * .03, .05, .8, .03, 1), [sin(i * .5) * .15, .015, -4.4 - i * .92], { c: i % 2 ? 0xd0bca0 : 0xc4ae92 });
        A(G.cyl(1.35, 1.5, .26, 40), [0, .13, -1.5], { c: 0xb8a8c0 }); A(G.cyl(1.1, 1.2, .2, 40), [0, .34, -1.5], { c: 0xd0c0d8 }); A(G.tor(1.12, .035, 8, 48), [0, .44, -1.5], { r: [PI / 2, 0, 0], c: GOLD });
      },
    });
    const letters = new Map(), letterTex = ch => { if (!letters.has(ch)) { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d', { willReadFrequently: true }); x.font = '900 74px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 13; x.strokeStyle = '#5a3a90'; x.strokeText(ch, 48, 51); x.fillStyle = '#ffe9a0'; x.fillText(ch, 48, 51); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; letters.set(ch, t); } return letters.get(ch); };

    // who stands where: [zones that make them wave, doll, x, z, turn] for the wide and the tall layout
    const HERO = 'human hair=spike:7a4424 top=3a78d0 bot=5a4632 scarf=e8483a cape=e8483a hold=sword';
    const CAST = [
      ['rpg sky roblox tower empire', null, [0, .95, 0], [0, 1.05, 0]],
      ['speak listening wizard alchemy', 'human hair=short:7a4424 hat=witch:5a48b8 top=5a48b8 dress cape=8a3a90 scarf=ffd050 hold=wand', [-1.45, .5, .3], [-1.3, .35, .3]],
      ['detective youtube', 'human hair=bob:6a3420 hat=beret:a87840 top=b08850 dress coat scarf=c04030 hold=scope', [1.45, .5, -.3], [1.3, .35, -.3]],
      ['minecraft builder', 'human hair=short:4a3020 hat=helmet:f0b030 top=30a8a0 bot=3a50a0 bag=8a5a34 hold=pick', [-2.75, .05, .4], [-2.35, -.35, .4]],
      ['order', 'human hair=bun:8a4a2a hat=chef:fff top=fff dress apron=f0a0b0 hold=cake', [2.75, .05, -.4], [2.35, -.35, -.4]],
      ['relic', 'human hair=pony:7a4a28 hat=ranger:b89a60 top=c8a870 bot=6a5a3a pack=8a5a30 hold=compass', [-3.95, .55, .5], null],
      ['rhythm', 'human hair=pony:e03a7a top=2a2a34 bot=5a2a6a hold=guitar', [3.95, .5, -.5], null],
    ];
    const PETS = [['sling', '🐥', [-.75, 1.75, .5], [-.95, 1.7, .5], .5], ['pets', '🐱', [.85, 1.75, .5], [1, 1.7, .5], .72], ['spelling', '🦖', [4.7, -1.2, 1.05], [2.7, -1.9, .9], 1], ['fishing', '🐧', [-3.3, 1.5, .62], null, .62]];

    openScene = read => live(Q => {
      const { root } = Q, first = read(), L = first.tall ? TALL : WIDE, at = q => (first.tall ? q[1] : q[0]);
      const skin = typeof GameEngine !== 'undefined' && RpgCast.heroSpec ? RpgCast.heroSpec(GameEngine.getEquippedSkin()) : HERO;
      const cast = CAST.map(([z, spec, a, b], i) => { const p = at([a, b]); if (!p) return null; const D = Q.doll(spec || skin); D.g.position.set(p[0], 0, p[1]); D.g.rotation.y = p[2]; D.smile = .8; return { D, z: z.split(' '), ph: i * 1.7, y: p[2], hi: 0, next: 2 + i * 2.3 }; }).filter(Boolean);
      const pets = PETS.map(([z, e, a, b], i) => { const p = at([a, b]); if (!p) return null; const it = ArcadeItems.build(e, ''), g = new THREE.Group(); g.add(it.g, Q.blob(.9, .6)); g.scale.setScalar(p[2]); g.position.set(p[0], 0, p[1]); root.add(g); return { it, g, z, ph: i * 2.1, hi: 0 }; }).filter(Boolean);

      // the spell book: two halves of pages, open toward us, with letters rising out of it
      const book = new THREE.Group(); book.position.set(0, 1.3, -1.5); book.rotation.x = .75; book.scale.setScalar(1.35); root.add(book);
      book.add(mesh(A => { for (const q of [-1, 1]) { A(G.rbox(1.12, .07, 1.3, .03, 1), [q * .57, -.02, 0], { r: [0, 0, q * .2], c: 0x7a3a8a }); for (let i = 0; i < 4; i++) A(G.rbox(1.04 - i * .03, .045, 1.2 - i * .02, .02, 1), [q * (.54 - i * .01), .05 + i * .042, 0], { r: [0, 0, q * (.19 - i * .025)], c: i % 2 ? 0xf0e4c8 : 0xfff6e0 }); for (let i = 0; i < 5; i++) A(G.box(.72, .008, .035), [q * .54, .235, -.38 + i * .18], { r: [0, 0, q * .115], c: 0xa890b8 }); } A(G.cyl(.07, .07, 1.3, 12), [0, -.05, 0], { r: [PI / 2, 0, 0], c: GOLD }); }));
      root.add(mesh(A => { A(G.cyl(.14, .26, .8, 16), [0, .8, -1.5], { c: 0xb8a0c8 }); A(G.tor(.17, .03, 8, 20), [0, 1.1, -1.5], { r: [PI / 2, 0, 0], c: GOLD }); }));
      const glow = Q.sprite(K.TX.soft, 0xffe0a0, 1); glow.visible = true; glow.position.set(0, 1.9, -1.2); glow.scale.set(3.2, 2.6, 1);
      const word = 'ENGLISH', fly = [...word].map((ch, i) => { const s = new THREE.Sprite(Q.own(new THREE.SpriteMaterial({ map: letterTex(ch), transparent: true, depthWrite: false, fog: false }))); s.renderOrder = 4; root.add(s); return { s, i }; });

      // a small island in the sky, and a dragon that circles the towers
      const isle = new THREE.Group(); isle.position.set(first.tall ? 2.2 : 5.2, first.tall ? 5.3 : 3.75, -5); root.add(isle);
      isle.add(mesh(A => { A(G.cyl(1.05, .95, .22, 24), [0, 0, 0], { c: 0x78b850 }); A(G.cone(.95, 1.25, 12), [0, -.72, 0], { r: [PI, 0, 0], c: 0x8a6a50, c2: 0x5a4438 }); A(G.cyl(.07, .1, .5, 8), [-.45, .34, 0], { c: 0x7a5434 }); A(G.sph(.36, 16, 12), [-.45, .78, 0], { c: 0xf0a0c0 }); A(G.box(.42, .36, .36), [.35, .28, 0], { c: 0xfff0d8 }); A(G.cone(.38, .32, 4), [.35, .62, 0], { r: [0, PI / 4, 0], c: 0xe06858 }); A(G.box(.1, .2, .02), [.35, .22, .19], { c: 0x7a4a30 }); }));
      const drg = ArcadeItems.build('🐉', ''), dg = new THREE.Group(); dg.add(drg.g); dg.scale.setScalar(1.25); root.add(dg);

      let P = null, key = '';
      return {
        frame(dt, t) {
          const o = read(); if (!o.w || !o.h) return;
          const k = [o.w, o.h].join(); if (k !== key) {
            key = k; const s = max(o.w / L.W, o.h / L.H), S = L.S * s, d = L.H / L.S / 2 / Math.tan(15 * PI / 180), left = (o.w - L.W * s) / 2, top = (o.h - L.H * s) * FY;
            P = plane({ W: o.w, H: o.h, S, gy: top + L.y * s, eye: EYE, fov: Math.atan(o.h / S / 2 / d) * 360 / PI }); P.dx = (o.w / 2 - (left + L.x * s)) / S;
          }
          P.apply();
          for (const q of cast) { const hot = o.hot && q.z.includes(o.hot); q.next -= dt; if (q.next < 0) { q.next = 9 + Math.random() * 9; q.hi = 1.6; } q.hi = max(0, q.hi - dt); const up = hot || q.hi > 0; q.D.cheer += ((up ? 1 : 0) - q.D.cheer) * min(1, dt * 5) || 0; q.D.g.position.y = hot ? abs(sin(t * 6)) * .14 : 0; q.D.g.rotation.y = q.y + sin(t * .5 + q.ph) * .09; q.D.update(t + q.ph, dt); }
          for (const q of pets) { const hot = o.hot === q.z; q.g.position.y = hot ? abs(sin(t * 7)) * .22 : max(0, sin(t * 1.3 + q.ph) - .9) * 1.2; q.it.update(t + q.ph, dt); }
          for (const { s, i } of fly) { const u = (t * .055 + i / word.length) % 1, a = u * TAU * 1.1 + i * .9; s.position.set(sin(a) * (.35 + u * .95), 1.75 + u * 2.1, -1.2 + cos(a) * .35); s.scale.setScalar(.3 + u * .22); s.material.opacity = min(1, u * 7) * min(1, (1 - u) * 4); }
          glow.material.opacity = .26 + sin(t * .9) * .03; book.position.y = 1.3 + sin(t * .8) * .02;
          isle.position.y = (first.tall ? 5.3 : 3.75) + sin(t * .4) * .1; isle.rotation.y = .3 + sin(t * .15) * .3;
          const a = t * .16 + 2.3; dg.position.set(cos(a) * (first.tall ? 2.4 : 4.6) - (first.tall ? 0 : .6), (first.tall ? 4.7 : 3.55) + sin(t * .5) * .16, -4.5 + sin(a) * 1.6); dg.rotation.y = -a - PI / 2 + PI / 2; drg.update(t, dt);
        },
        end() { pets.forEach(q => q.it.dispose()); drg.dispose(); },
      };
    });
  });
  return { ok: !!ok, open: read => openScene(read), WIDE, TALL };
})();
