/* ===== 遊戲影片教室 — the 3D film sets =====
   Presentation only: lessons, narration, script and quiz stay in js/youtube.js. Each lesson is a small show: a host on a set
   that suits the topic, and the three things of its thumbnail on stands that take turns; every spoken line is a new shot.
     VideoArt.region(lessonIndex)   one of the twelve sets below
     VideoArt.open(read, lesson)    read() = { w, h, box, lesson, emojis, line, lines, playing }
     one-shots: right(), wrong(), cheer()                                                                              */
const VideoArt = (() => {
  // which set a lesson is filmed on, in the order of VIDEO_LESSONS (new lessons go to the arcade)
  const SET = ['night', 'arcade', 'mine', 'arcade', 'village', 'mine', 'library', 'fire', 'sea', 'village', 'farm', 'fire', 'sea', 'studio', 'village', 'race', 'studio', 'library', 'arcade', 'village', 'night', 'farm', 'race', 'space', 'castle', 'arcade', 'race', 'meadow', 'arcade', 'race', 'mine', 'sea', 'castle', 'arcade', 'castle', 'race', 'night', 'farm', 'meadow', 'castle', 'meadow', 'space'];
  let openScene = null;
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, mirror, mixHex, GOLD } = K, { sin, cos, PI, abs, max, min, round, floor } = Math, { land, plane, mesh, live } = T;
    const W = (w, z, n, s, o) => Object.assign({ w, z, n, s }, o), base = { depth: 46, front: 14 }, IN = { inside: 1, far: 0 };
    const S = (id, o) => land('yv_' + id, Object.assign({}, base, o));
    S('night', { m: 'dusk', mm: { exp: .9 }, f: ['grass', 0x7a9850], far: [0x685878, 0xe8c8c8, 14], rows: [W('pine', -9, 14, 2.2)], land: ['house', 3.6, -7, 1.5], k: [0x48785a, 0xe08850, 0xffd070], air: 'fly', props: 'lantern@-3.6,-2.4 lantern@3.9,-2.6 shroom@-5,-2 flower@5.6,-1.8' });
    S('arcade', Object.assign({ m: 'metro', mm: { exp: .74, rimI: .5, glow: .4, hemiI: .9, fogD: .0004, mist: 0 }, f: ['tile', 0x585a80], land: [['arcade', -4.6, -4.6, 1.5], ['arcade', 4.6, -4.6, 1.5], ['screen', 0, -6.4, 1.7]], rows: [W('panel', -8, 12, 2)], k: [0x6a5ab8, 0xf070a0, 0x60d0f0], air: 0, props: 'cans@-3.2,-2.8 popcorn@3.2,-2.8' }, IN));
    S('mine', Object.assign({ m: 'mystic', mm: { hemiI: 1.05, exp: .95, fogD: .001, mist: 0 }, f: ['stone', 0x7a7c98], rows: [W('crag', -5.4, 9, 1.9, { gap: [-1.2, 1.2] }), W('crag', -8.4, 11, 2.6), W('coral', -4, 6, 1.1, { w2: 2.4, gap: [-1.6, 1.6] })], k: [0x707098, 0x60d8f0, 0xb080f0], air: 'star', props: 'lantern@-3,-2.2 lantern@3.1,-2.4' }, IN));
    S('village', { m: 'day', mm: { exp: .92, rimI: 1 }, f: ['grass', 0x70b050], far: [0x688a90, 0xd8ecf0, 13], rows: [W('oak', -10, 12, 2.4)], land: [['house', -4.2, -6.6, 1.5], ['house', 4.3, -7, 1.5], ['clock', 0, -10, 1.5]], k: [0xe07858, 0xf0c050, 0x58a8c8], air: 'petal', props: 'flower@-3.4,-2 flower@3.5,-1.8 pot@-5.4,-2.2 mailbox@5.2,-2.2' });
    S('library', Object.assign({ m: 'clinic', mm: { key: 0xffe0b0, hemiS: 0xe0c0d8, hemiG: 0x70504a, hemiI: .95, rim: 0xc090ff, rimI: .5, exp: .9, fogD: .0005, mist: 0 }, f: ['plank', 0x9c6c50], rows: [W('books', -6, 8, 2.1), W('books', -8, 10, 2.6)], k: [0x8a5a48, 0xe0a850, 0x7a68c0], air: 'star', props: 'books2@-3.3,-2.4 candles@3.4,-2.6 lamp@-4.8,-3 books2@4.8,-3' }, IN));
    S('fire', { m: 'lava', mm: { exp: 1 }, f: ['stone', 0x6a4a44], far: [0x4a2c30, 0x8a5048, 17], rows: [W('crag', -7, 10, 2, { gap: [-2, 2] })], land: ['volcano', 0, -16, 3], k: [0x6a4a48, 0xff8040, 0xffc060], air: 'spark', props: 'camp@-3.4,-2.4 bones@3.5,-2.2' });
    S('sea', { m: 'beach', mm: { exp: .86, fogD: .0007, mist: .1, rimI: .8 }, sea: 1, depth: 21, f: ['sand', 0xdcc890], far: [0x5a90a0, 0xd8f0f0, 10], rows: [W('palm', -5, 6, 1.7, { gap: [-2.8, 2.8], w2: 3 })], k: [0x48a868, 0x48b0e0, 0xffd860], air: 0, props: 'starfish@-3.2,-1.8 starfish@3.6,-1.6 wave@0,-7.4 wave@4.6,-7.6 wave@-5,-7.8' });
    S('farm', { m: 'day', mm: { exp: .92, rimI: 1 }, f: ['dirt', 0xb08850], far: [0x789870, 0xd8e8c0, 9], rows: [W('wheat', -5.2, 14, 1.2), W('wheat', -6.6, 16, 1.3), W('oak', -12, 10, 2.4)], land: ['barn', 3.8, -8.6, 1.6], k: [0xe0b048, 0xd85848, 0x68a850], air: 'leaf', props: 'pot@-3.4,-2 melon@3.5,-2 melon@-5,-2.2 flower@5.2,-2' });
    S('castle', { m: 'day', mm: { exp: .92, rimI: 1 }, f: ['grass', 0x78b058], far: [0x7088a0, 0xe8f4ff, 18], rows: [W('pine', -9, 12, 2.1, { gap: [-3.4, 3.4] })], land: ['castle', 0, -11, 2.2], k: [0xa8a8b8, 0x5080c8, 0xf0c050], air: 'petal', props: 'flag@-3.4,-2.6 flag@3.5,-2.6 flower@-5.2,-2 flower@5.3,-2' });
    S('race', { m: 'show', mm: { exp: .9 }, f: ['track', 0xc87858], far: 0, land: ['stadium', 0, -12, 2.2], rows: [W('barrier', -4.6, 9, 1.2)], k: [0xe86050, 0x50a0e0, 0xf8d050], air: 'petal', props: 'flag@-3.5,-2.6 flag@3.6,-2.6 balloon@-5,-3 balloon@5,-3' });
    S('studio', Object.assign({ m: 'show', mm: { exp: .92, fogD: .0005, mist: 0 }, f: ['plank', 0x9a7058], rows: [W('curtain', -5.4, 9, 2.1)], land: ['screen', 0, -4.6, 1.4], k: [0xc04858, 0xf0c050, 0x6080d0], air: 0, props: 'lamp@-3.6,-2.4 lamp@3.7,-2.4 popcorn@-4.9,-2.6 cans@5,-2.6' }, IN));
    S('space', Object.assign({ m: 'space', mm: { exp: .98, rimI: 1 }, f: ['metal', 0x6a70a0], rows: [W('server', -5, 7, 1.6, { gap: [-1.6, 1.6] })], land: [['planet', -4, -16, 2.6], ['planet', 6, -20, 3]], k: [0x6870b0, 0x60e0f0, 0xc080ff], air: 'star', props: 'lamp@-3.4,-2.4 cans@3.4,-2.2' }, { far: 0 }));
    S('meadow', { m: 'grove', mm: { exp: .95 }, f: ['grass', 0x68b058], far: [0x608890, 0xd0e8e0, 12], rows: [W('oak', -7.5, 11, 2.2), W('pine', -11, 14, 2.8)], k: [0x50a868, 0xf0a060, 0xffd860], air: 'fly', props: 'shroom@-3.4,-2 shroom@3.6,-2 flower@-5,-1.8 flower@5.2,-1.8 flower@.8,-3.4' });
    const HOST = ['human hair=short:3a2a20 headset=e84860 top=e85868 bot=3a4a7a', 'human sk=1 hair=bob:7a3a20 headset=50a0e0 top=50b0c8 bot=5a4a8a', 'human hair=spike:c88830 headset=f0b030 top=58a868 bot=4a5068', 'human sk=1 hair=long:2a2430 headset=b070e0 top=b078d8 bot=3a4068'];

    openScene = (read, lesson) => live(Q => {
      const { root } = Q, host = Q.doll(HOST[lesson % HOST.length]), its = read().emojis.map((e, i) => { const g = new THREE.Group(), it = ArcadeItems.build(e, ''), s = mesh(A => { A(G.cyl(.46, .52, .1, 28), [0, .05, 0], { c: 0x4a4460 }); A(G.cyl(.4, .4, .2, 28), [0, .18, 0], { c: [0xf07060, 0x50a8e0, 0x60b870][i % 3] }); A(G.tor(.4, .03, 7, 32), [0, .28, 0], { r: [PI / 2, 0, 0], c: 0xffe0a0 }); }); it.g.position.y = .3; g.add(s, it.g, Q.blob(1.2)); root.add(g); return { g, it, k: 0 }; });
      // a camera on a tripod and a lamp at the edge of the set
      const rig = mesh(A => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3; A(G.cyl(.025, .03, 1, 6), [cos(a) * .17, .46, sin(a) * .17], { r: [sin(a) * -.35, 0, cos(a) * .35], c: 0x50505e }); } A(G.rbox(.3, .3, .46, .05, 3), [0, 1.06, 0], { c: 0x3c4054 }); A(G.cyl(.11, .13, .2, 18), [0, 1.06, -.3], { r: [PI / 2, 0, 0], c: 0x262a38 }); A(G.cyl(.09, .09, .02, 18), [0, 1.06, -.41], { r: [PI / 2, 0, 0], c: 0x70a0d0 }); mirror(q => A(G.cyl(.12, .12, .06, 16), [0, 1.3, q * .13 + .04], { r: [0, 0, PI / 2], c: 0x4c5068 })); A(G.sph(.03, 8, 6), [.1, 1.18, .24], { c: 0xff5050, k: [0, .3, 0, 0] }); }); rig.position.set(2.75, 0, .9); rig.rotation.y = 1.05; rig.add(Q.blob(.9)); root.add(rig);
      const spot = Q.sprite(K.TX.soft, 0xfff0c0, 1); spot.visible = true;
      let P = null, joy = 0, sad = 0, shot = null, last = -2, clap = 0;
      const PX = its.length === 3 ? [-.05, 1.05, 2.05] : its.map((_, i) => -.05 + i * 1.05);
      return {
        frame(dt, t) {
          const o = read(), b = o.box; if (!b || b.h < 20) return; joy = max(0, joy - dt); sad = max(0, sad - dt); clap = max(0, clap - dt);
          const n = its.length, on = o.line >= 0 && o.lines ? o.line % n : -1; if (o.line !== last) { last = o.line; if (o.playing) clap = .5; }
          const U0 = 4.7, U1 = 2.75, wide = [.42, 1, 1.05], q = o.line < 0 || joy > 0 || Q.rm ? 0 : o.line % 4; // whole set, host, the thing being shown, both
          const aim = q === 1 ? [-.95, 1.28, .98] : q === 2 ? [PX[on] - .15, 1.22, .9] : q === 3 ? [(PX[on] - 1.3) / 2, 1.12, 1] : wide; if (!shot) shot = wide.slice(); for (let i = 0; i < 3; i++) shot[i] += (aim[i] - shot[i]) * min(1, dt * 1.7);
          const S = min(b.h / U1, b.w / U0) * shot[1]; P = plane({ W: o.w, H: o.h, S, gy: b.y + b.h * .5 + S * shot[2], eye: 1.45, fov: 30 }); P.dx = shot[0] + (o.w / 2 - (b.x + b.w / 2)) / S; P.apply();
          host.g.position.set(-1.38, joy > 0 ? abs(sin(t * 8)) * .13 : 0, .35); host.g.rotation.y = o.playing && on >= 0 ? .28 + on * .12 : .2; host.talk = o.playing ? 1 : 0; host.cheer = joy > 0 ? 1 : o.line < 0 && !o.playing ? max(0, sin(t * .8)) * .8 : 0; host.hurt = sad > 0 ? .4 : 0; host.g.scale.setScalar(1.12); host.update(t, dt);
          its.forEach((p, i) => { p.k += ((i === on ? 1 : 0) - p.k) * min(1, dt * 4); const h = joy > 0 ? abs(sin(t * 7 + i)) * .16 : 0; p.g.position.set(PX[i], 0, -.55 + p.k * .85); p.it.g.position.y = .3 + p.k * .1 + h + sin(t * 1.8 + i) * .02 * p.k; p.it.g.scale.setScalar(.92 + p.k * .22); p.it.g.rotation.y = (i === on ? sin(t * 1.1) * .4 : sin(t * .6 + i) * .12); p.it.update(t, dt); });
          spot.visible = on >= 0; if (on >= 0) { spot.position.set(its[on].g.position.x, .95, its[on].g.position.z - .5); spot.scale.setScalar(2.1); spot.material.opacity = .2 * its[on].k; }
        },
        right() { joy = 1.4; Q.flash(-1.38, 1.6, .7, 0x90f0b0, .9); if (!Q.rm) Q.burst(-1.38, 1.5, .7, 0x90f0b0, 20, { speed: 1.8, up: 1, grav: 2.4, life: .7, gain: 2 }); },
        wrong() { sad = 1.4; },
        cheer() { joy = 6; for (let i = 0; i < 9; i++) Q.later(i * 260, () => { const x = Q.R(-2.4, 2.6), y = Q.R(1.7, 2.7), c = [0xff7090, 0xffd050, 0x70d0ff, 0x90e080][i % 4]; Q.flash(x, y, -1, c, 1); Q.burst(x, y, -1, c, 42, { speed: 2.5, up: .4, grav: 1.7, life: 1.2, gain: 2.6 }); }); },
        end() { its.forEach(p => p.it.dispose()); },
      };
    });
  });
  return { ok: !!ok, open: (read, i) => openScene(read, i), region: i => 'yv_' + (SET[i] || 'arcade'), scene: i => { const s = SET[i] || 'arcade'; return s === 'night' || s === 'mine' || s === 'library' || s === 'space' ? 'yt_calm' : 'yt_show'; } };
})();
