/* ===== 單字鍊金術 — the 3D laboratory =====
   Presentation only: parts, recipes, shelf and cards stay in js/alchemy.js and its DOM. A chosen part becomes a flask in the
   colour of its kind (字首 orange / 字根 blue / 字尾 violet) over the cauldron; a word that exists rises out of it as a model.
     AlchemyArt.region(chapterIndex)  'al_1' … 'al_4' (apothecary, tower library, greenhouse, observatory)
     AlchemyArt.open(read)            read() = { w, h, box, slots: [{ id, text, type } | null ×2], found: [{ e, w }], busy }
     one-shots: brew({ e, w }, isNew, bonus), fail(), cheer()                                                             */
const AlchemyArt = (() => {
  let openScene = null;
  const COL = { prefix: 0xff9050, root: 0x50b8f8, suffix: 0xa878ff };
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, lathe, mirror, mixHex } = K, { sin, cos, PI, abs, max, min, round } = Math, { land, plane, mesh, live } = T;
    const IRON = [.3, .07, 0, .4], SMO = [0, 0, 0, .3];
    // the wall behind: planks or stone, one window with its light, and two shelves that slowly fill with what was made
    const room = (o) => (b, c, L, r) => { const { A, W } = c;
      W(G.box(26, 9, .4), [0, 4.4, -4.4], { c: o.wall, uv: 3 }); A(G.box(26, .22, .5), [0, .12, -4.12], { c: o.trim }); for (const x of [-6.6, -3.9, 3.9, 6.6]) A(G.rbox(.3, 8.6, .34, .06, 2), [x, 4.2, -4.1], { c: o.trim });
      const wx = 0, wy = 3.75; A(G.tor(1.12, .13, 8, 36), [wx, wy, -4.12], { c: o.trim }); A(G.cyl(1.08, 1.08, .06, 36), [wx, wy, -4.18], { r: [PI / 2, 0, 0], c: o.glass, k: [0, .16, 0, 0] }); A(G.box(.08, 2.2, .1), [wx, wy, -4.1], { c: o.trim }); A(G.box(2.2, .08, .1), [wx, wy, -4.1], { c: o.trim }); L.halos.push({ p: [wx, wy, -3.7], c: o.glass, s: 4.4, i: .16, f: .06 });
      mirror(q => { for (const y of [1.55, 2.75]) { A(G.rbox(2.5, .1, .5, .03, 2), [q * 2.62, y, -3.86], { c: o.trim }); A(G.box(.08, .3, .3), [q * 1.6, y - .18, -3.96], { c: o.trim }); A(G.box(.08, .3, .3), [q * 3.6, y - .18, -3.96], { c: o.trim }); } }); 
      // side tables: books, bottles, scales or pots
      mirror(q => { const X = q * 4.5; A(G.rbox(1.9, .12, 1, .04, 2), [X, .92, -2.1], { c: o.wood }); for (const [x, z] of [[-.8, -.38], [.8, -.38], [-.8, .38], [.8, .38]]) A(G.rbox(.12, .88, .12, .03, 2), [X + x, .44, -2.1 + z], { c: mixHex(o.wood, 0, .2) }); L.blobs.push({ x: X, z: -2.1, rx: 1.3 }); });
      for (let i = 0; i < 5; i++) A(G.rbox(.7, .13, .48, .03, 2), [-4.9 + r() * .1, 1.05 + i * .135, -2.1], { r: [0, r() * .4 - .2, 0], c: [0xa8483c, 0x3c6a9a, 0x4a8a58, 0xc09040, 0x7a4a8a][i] });
      const bottle = (x, y, z, col, s) => { A(lathe([[0, 0], [.17, .02], [.2, .16], [.1, .32], [.06, .36], [.06, .5]].map(p => p.map(v => v * s)), 14), [x, y, z], { c: col, k: [0, .1, 0, .7] }); A(G.cyl(.075 * s, .06 * s, .1 * s, 10), [x, y + .54 * s, z], { c: 0xb08858 }); };
      bottle(-4, .98, -2, 0x58c890, 1); bottle(4.1, .98, -1.95, 0xe86878, 1.1); bottle(4.6, .98, -2.2, 0x68a8f0, .9); bottle(5.05, .98, -1.95, 0xf0c050, 1);
      o.more && o.more(A, W, c, L, r); };
    const base = { inside: 1, front: 26, depth: 34, far: 0 };
    land('al_1', Object.assign({}, base, { m: 'clinic', mm: { key: 0xffe4b8, keyI: 1.9, keyDir: [-.4, .8, .75], hemiS: 0xffd8b0, hemiG: 0x7a5438, hemiI: .95, rim: 0xffb070, rimI: .6, lampI: 6, exp: .9, fogD: .0005, mist: 0, fog: 0x6a4a38 }, f: ['plank', 0xa07048], wall: 'brick', k: [0x8a5a3a, 0xe0a050, 0x60b080], air: 0, extra: room({ wall: 0xc8a888, trim: 0x7a4c30, wood: 0x9a6440, glass: 0xffe0a0, more: (A) => { for (let i = 0; i < 9; i++) A(G.sph(.13, 8, 6), [-3.2 + i * .8, 4.95 - abs(i - 4) * .05, -3.4], { s: [1, 1.5, 1], c: [0x5a8a48, 0x8aa050, 0xc07848][i % 3] }); A(G.cyl(.03, .03, 7.4, 6), [0, 5.2, -3.4], { r: [0, 0, PI / 2], c: 0x6a4428 }); } }) }));
    land('al_2', Object.assign({}, base, { m: 'mystic', mm: { key: 0xffe4d0, keyI: 1.9, keyDir: [-.4, .8, .75], hemiS: 0xb0a0f0, hemiG: 0x705060, hemiI: 1, rim: 0xb090ff, rimI: .7, lampI: 6, exp: .92, fogD: .0005, mist: 0 }, f: ['tile', 0x7a6488], wall: 'stone', k: [0x6a4a90, 0xffc860, 0x9070c0], air: 'star', extra: room({ wall: 0x9080a8, trim: 0x5a3c58, wood: 0x7a4c50, glass: 0xc0a8ff, more: (A, W, c, L, r) => { for (const q of [-1, 1]) for (let y = 0; y < 7; y++) for (let i = 0; i < 9; i++) A(G.box(.13, .42 + r() * .12, .3), [q * (5 + i * .15), .55 + y * .68, -3.86], { c: [0xa8483c, 0x3c6a9a, 0x4a8a58, 0xc09040, 0x7a4a8a, 0xd0c0a0][(r() * 6) | 0] }); } }) }));
    land('al_3', Object.assign({}, base, { m: 'day', mm: { keyI: 1.9, keyDir: [-.4, .8, .75], hemiI: 1, rimI: .5, exp: .86, fogD: .0004, mist: 0 }, f: ['tile', 0xb8a888], wall: 'plank', k: [0x58a060, 0xf0b050, 0x70c0e0], air: 'leaf', props: 'pot@-5.6,-3 pot@5.7,-3 pot@-2.2,-3.2,.8 pot@2.3,-3.2,.8', extra: room({ wall: 0xb8d0b0, trim: 0x5a7a50, wood: 0xa8805a, glass: 0xd8f8ff, more: (A, W, c, L, r) => { for (let i = 0; i < 46; i++) { const x = -6 + r() * 12, y = 5.4 - r() * r() * 2.4; if (abs(x) < 1.6 && y < 5) continue; A(G.sph(.15, 7, 5), [x, y, -3.9 + r() * .3], { s: [1, .5, .8], r: [r(), r() * 3, r()], c: [0x58a050, 0x78b858, 0x409050][i % 3] }); } } }) }));
    land('al_4', Object.assign({}, base, { m: 'night', mm: { key: 0xf0e0ff, keyI: 1.8, keyDir: [-.4, .8, .75], hemiS: 0x90a8f0, hemiG: 0x504868, hemiI: 1.05, rim: 0x80a8ff, rimI: .7, lampI: 6, exp: .95, fogD: .0005, mist: 0 }, f: ['tile', 0x4c5478], wall: 'stone', k: [0x4a5a98, 0xf0d080, 0x70a0e8], air: 'star', extra: room({ wall: 0x5a6490, trim: 0x8a7448, wood: 0x5a4a70, glass: 0xa8d0ff, more: (A) => { const C = [0xe0b050, 0x70b0e0, 0xe07858, 0x90d0a0]; for (let i = 0; i < 4; i++) { const a = i * 1.7 + .4, R = .95 + i * .42; A(G.tor(R, .018, 5, 40), [0, 3.75, -3.95], { c: 0xc0a060 }); A(G.sph(.12 + i * .02, 12, 9), [cos(a) * R, 3.75 + sin(a) * R, -3.85], { c: C[i] }); } } }) }));

    // the word part painted on a flask
    const tex = new Map(), label = s => { let t = tex.get(s); if (t) return t; const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff6e0'; x.beginPath(); x.roundRect(4, 4, 248, 88, 22); x.fill(); let f = 64; x.textAlign = 'center'; x.textBaseline = 'middle'; do { x.font = `800 ${f}px system-ui, sans-serif`; f -= 4; } while (f > 18 && x.measureText(s).width > 226); x.fillStyle = '#3a2438'; x.fillText(s, 128, 48); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; tex.set(s, t); return t; };

    openScene = read => live(Q => {
      const { root } = Q, pot = new THREE.Group(); root.add(pot);
      pot.add(mesh(A => {
        for (let i = 0; i < 11; i++) { const a = i * TAU / 11; A(G.ico(.2, 1), [cos(a) * .82, .1, sin(a) * .82], { c: i % 2 ? 0x807c88 : 0x96929c }); }
        for (let i = 0; i < 5; i++) { const a = i * TAU / 5; A(G.cyl(.07, .08, .9, 8), [cos(a) * .2, .2, sin(a) * .2], { r: [sin(a) * .9, 0, cos(a) * .9], c: 0x7a4e30 }); }
        A(lathe([[0, .3], [.45, .33], [.82, .62], [.9, .95], [.76, 1.24], [.74, 1.3], [.86, 1.36], [.84, 1.44], [.72, 1.42], [.68, 1.28], [.66, 1.2]], 36), [0, 0, 0], { c: 0x4a4a5c, c2: 0x5e5e74, k: IRON });
        A(G.tor(.8, .05, 8, 32), [0, 1.4, 0], { r: [PI / 2, 0, 0], c: 0xd0a050, k: IRON }); mirror(q => A(G.tor(.15, .04, 7, 18), [q * .96, 1, 0], { r: [0, PI / 2, 0], c: 0xd0a050, k: IRON }));
        for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; A(G.cyl(.06, .09, .5, 8), [cos(a) * .62, .24, sin(a) * .62], { c: 0x3c3c4c, k: IRON }); }
      })); pot.add(Q.blob(2.6, 1.7));
      const lm = Q.own(new THREE.MeshStandardMaterial({ color: 0x58c890, roughness: .35, emissive: 0x58c890, emissiveIntensity: .22 })), liq = new THREE.Mesh(Q.own(new THREE.CircleGeometry(.7, 36)), lm); liq.rotation.x = -PI / 2; liq.position.y = 1.31; pot.add(liq);
      const bub = [0, 1, 2, 3, 4].map(i => { const m = new THREE.Mesh(Q.own(new THREE.SphereGeometry(.09, 12, 8)), lm); m.userData = { p: i * .37, a: i * 1.9, r: .18 + (i % 3) * .14 }; pot.add(m); return m; });
      const glow = Q.sprite(K.TX.soft, 0x80ffb8, 1), fl = [0, 1].map(i => { const s = Q.sprite(K.TX.soft, [0xff7020, 0xffb040][i], 1); root.remove(s); pot.add(s); s.visible = true; return s; }); root.remove(glow); pot.add(glow); glow.visible = true;
      const wiz = Q.doll('human sk=1 hair=long:e8e4f0 beard=e8e4f0 hat=wizard:5a48a0 dress top=5a48a0 bot=4a3a88 belt=e0b050'); wiz.g.position.set(-1.72, 0, .15); wiz.g.rotation.y = .7;
      // two flasks
      const F = [-1, 1].map(q => { const g = new THREE.Group(), own = {}; g.visible = false; root.add(g); return { q, g, id: null, s: 0, own }; });
      const glassM = {}, flask = p => { const c = COL[p.type] || COL.root; const g = new THREE.Group(); g.add(mesh(A => { A(G.sph(.34, 22, 16), [0, .34, 0], { c, c2: mixHex(c, 0xffffff, .3), k: [0, .1, 0, .7] }); A(G.cyl(.1, .13, .34, 16), [0, .76, 0], { c: mixHex(c, 0xffffff, .55), k: [0, .04, 0, .6] }); A(G.tor(.11, .03, 7, 18), [0, .93, 0], { r: [PI / 2, 0, 0], c: 0xf0e4d0 }); A(G.cyl(.1, .08, .14, 12), [0, 1.01, 0], { c: 0xb08050 }); A(G.sph(.07, 8, 6), [-.15, .5, .23], { c: 0xffffff }); })); const m = new THREE.Mesh(new THREE.PlaneGeometry(.74, .28), Q.own(new THREE.MeshBasicMaterial({ map: label(p.text), transparent: true, fog: false }))); m.position.set(0, .32, .355); g.add(m); return g; };
      const shelf = []; let shelfKey = '', P = null, key = '', joy = 0, sad = 0, boil = 0, prod = null, col = new THREE.Color(0x58c890), goal = new THREE.Color(0x58c890), tr = 0; const C = new THREE.Color();
      const spots = []; for (const y of [1.6, 2.8]) for (const q of [-1, 1]) for (let i = 0; i < 3; i++) spots.push([q * (1.85 + i * .78), y]);
      return {
        frame(dt, t) {
          const o = read(), b = o.box; if (b && b.h > 20) { const k = [o.w, o.h, b.x, b.y, b.w, b.h].map(round).join(); if (k !== key) { key = k; const S = min(b.h / 3.7, b.w / 4.1); P = plane({ W: o.w, H: o.h, S, gy: b.y + b.h * .5 + S * 1.72, eye: 2.2, fov: 30 }); P.dx = (o.w / 2 - (b.x + b.w / 2)) / S; } } if (!P) return; P.apply();
          joy = max(0, joy - dt); sad = max(0, sad - dt); boil = max(0, boil - dt * .7);
          for (let i = 0; i < 2; i++) { const f = F[i], p = o.slots[i]; if ((p ? p.id : null) !== f.id && !f.go) { if (f.g.children.length) { const old = f.g.children[0]; f.g.remove(old); old.children[1] && old.children[1].material.dispose(); Q.kill(old); } f.id = p ? p.id : null; f.s = 0; f.g.visible = !!p; if (p) { f.g.add(flask(p)); Q.flash(f.q * .98, 2.1, .5, COL[p.type], .8); } } if (!f.g.visible || f.go) continue; f.s = min(1, f.s + dt * 5); const e = 1 - (1 - f.s) ** 3; f.g.scale.setScalar(.92 * e); f.g.position.set(f.q * .98, 1.62 + (1 - e) * .9 + sin(t * 2 + i * 2) * .04, .5); f.g.rotation.set(0, sin(t * .9 + i) * .16, -f.q * .06); }
          const two = o.slots[0] && o.slots[1]; if (o.slots[0] || o.slots[1]) { goal.set(COL[(o.slots[0] || o.slots[1]).type]); if (two) goal.lerp(C.set(COL[o.slots[1].type]), .5); } col.lerp(goal, min(1, dt * 1.6)); lm.color.copy(col); lm.emissive.copy(col); glow.material.color.copy(col);
          liq.position.y = 1.31 + sin(t * 1.7) * .012; for (const m of bub) { const u = (t * (.45 + boil * .8) + m.userData.p) % 1, a = m.userData.a + Math.floor(t * (.45 + boil * .8) + m.userData.p) * 2.4; m.position.set(cos(a) * m.userData.r, 1.27 + u * .09, sin(a) * m.userData.r); m.scale.setScalar(max(.01, sin(u * PI)) * (1 + boil * .6)); }
          glow.position.set(0, 1.6, .3); glow.scale.set(2.5, 1.7, 1); glow.material.opacity = .16 + boil * .22; fl.forEach((s, i) => { s.position.set(sin(t * 3 + i) * .04, .28, .62); s.scale.set(1.5 - i * .6, .75 - i * .25 + sin(t * 7 + i * 2) * .05, 1); s.material.opacity = .4; });
          if (!Q.rm) { tr -= dt; if (tr < 0) { tr = .5; Q.cloud(Q.R(-.3, .3), 1.6, .1, Q.R(-.06, .06), .4, 0, 2, .7, mixNum(col), .22); } }
          if (prod) { prod.t += dt; const u = prod.t, e = min(1, u / .7), s = (e < 1 ? 1 - (1 - e) ** 3 : 1) * (u > 3.4 ? max(0, 1 - (u - 3.4) / .4) : 1); prod.g.position.set(0, 1.5 + (1 - (1 - e) ** 2) * .22 + sin(t * 1.8) * .03, .55); prod.g.scale.setScalar(max(.001, s * 1.35)); prod.g.rotation.y = e < 1 ? (1 - e) * -5 : sin(t * .8) * .35; prod.it.update(t, dt); if (u > 3.8) { root.remove(prod.g); prod.it.dispose(); prod = null; } }
          const list = o.found.slice(0, 12), fk = list.map(x => x.w).join(); if (fk !== shelfKey) { shelfKey = fk; const keep = new Set(list.map(x => x.w)); for (let i = shelf.length; i--;) if (!keep.has(shelf[i].w)) { root.remove(shelf[i].it.g); shelf[i].it.dispose(); shelf.splice(i, 1); } list.forEach((x, i) => { let s = shelf.find(v => v.w === x.w); if (!s) { shelf.push(s = { w: x.w, it: ArcadeItems.build(x.e, x.w), k: 0 }); root.add(s.it.g); s.it.update(0, .016); } const [X, Y] = spots[i]; s.it.g.position.set(X, Y, -3.72); s.it.g.rotation.y = -X * .06; }); } for (const s of shelf) if (s.k < 1) { s.k = min(1, s.k + dt * 2); s.it.g.scale.setScalar(.78 * (1 - (1 - s.k) ** 3)); }
          wiz.cheer = joy > 0 ? 1 : 0; wiz.hurt = sad > 0 ? .5 : 0; wiz.talk = 0; wiz.g.position.y = joy > 0 ? abs(sin(t * 8)) * .1 : 0; wiz.update(t, dt);
        },
        brew(r, isNew, bonus) {
          joy = 2.6; boil = 1; if (prod) { root.remove(prod.g); prod.it.dispose(); prod = null; }
          F.forEach(f => { if (!f.g.visible) return; f.go = 1; const x0 = f.g.position.x, y0 = f.g.position.y; Q.tween(230, v => { f.g.position.set(x0 * (1 - v * .8), y0 + sin(v * PI) * .25 - v * .35, .5 - v * .3); f.g.rotation.z = f.q * v * 1.6; f.g.scale.setScalar(.92 * (1 - v * .7)); }, () => { f.go = 0; f.g.visible = false; f.s = 0; }); });
          Q.later(240, () => { const c = bonus ? 0xffd860 : 0x90ffc0; Q.flash(0, 1.6, .5, c, 1.3); Q.burst(0, 1.6, .4, c, isNew ? 70 : 26, { speed: 2.6, up: 2.4, grav: 3.4, life: 1.1, gain: 2.4 }); Q.puff(0, 1.5, .3, 4, 0xd8d0e8, .8); const it = ArcadeItems.build(r.e, r.w), g = new THREE.Group(); g.add(it.g); root.add(g); g.scale.setScalar(.001); prod = { it, g, t: 0 }; });
        },
        fail() { sad = 1.4; boil = 1; F.forEach(f => { if (!f.g.visible) return; f.go = 1; const x0 = f.g.position.x; Q.tween(260, v => { f.g.position.x = x0 * (1 + v * .3); f.g.position.y = 1.62 + sin(v * PI) * .4 - v * .7; f.g.scale.setScalar(.92 * (1 - v)); f.g.rotation.z = -f.q * v * 2; }, () => { f.go = 0; f.g.visible = false; }); }); for (let i = 0; i < 3; i++) Q.later(i * 90, () => Q.puff(Q.R(-.3, .3), 1.6, .4, 6, 0x787080, 1.5)); },
        cheer() { joy = 6; for (let i = 0; i < 8; i++) Q.later(i * 260, () => { const x = Q.R(-2.4, 2.4), y = Q.R(2, 3.4), c = [0xff9050, 0x50b8f8, 0xa878ff, 0xffd860][i % 4]; Q.flash(x, y, -1, c, 1); Q.burst(x, y, -1, c, 40, { speed: 2.4, up: .4, grav: 1.6, life: 1.2, gain: 2.6 }); }); },
        end() { if (prod) prod.it.dispose(); for (const s of shelf) s.it.dispose(); },
      };
      function mixNum(c) { return C.copy(c).lerp(WHITE, .6).getHex(); }
    });
    const WHITE = new THREE.Color(0xffffff);
  });
  return { ok: !!ok, open: read => openScene(read), region: i => 'al_' + (1 + Math.min(3, Math.floor(Math.max(0, i) / 4))) };
})();
