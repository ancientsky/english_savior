/* ===== 文法跑酷大冒險 — the 3D obby =====
   Presentation only: questions, lives, timer and rewards stay in js/roblox.js. Ten brick platforms and a finish arch stand in
   a row; a right answer is a leap to the next one, a wrong one a fall and a new start.
     ParkourArt.region(world)  world = 0 meadow, 1 desert, 2 ice, 3 volcano, 4 space
     ParkourArt.open(read)     read() = { w, h, box, n, idx, leap, time (0..1), over, run }
     one-shots: fall(), finish(stars)                                                                                  */
const ParkourArt = (() => {
  let openScene = null;
  const GAP = 2.15, IDS = ['rb_meadow', 'rb_desert', 'rb_ice', 'rb_volcano', 'rb_space'];
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, mirror, mixHex } = K, { sin, cos, PI, abs, max, min, round, floor } = Math, { land, plane, mesh, live } = T;
    const row = (w, z, n, s, o) => Object.assign({ w, z, n, s }, o), base = { depth: 52, front: 14, shade: [-15, 15, -9, 5] };
    const along = (list, z0, zs) => { let s = ''; for (let i = 0; i < 16; i++) s += `${list[i % list.length]}@${(-16 + i * 2.15 + (i * 7 % 5) * .2).toFixed(2)},${(z0 - (i * 5 % 4) * zs).toFixed(2)},${(.9 + (i * 3 % 4) * .14).toFixed(2)} `; return s; };
    land('rb_meadow', Object.assign({}, base, { m: 'day', mm: { exp: .92, rimI: 1 }, f: ['grass', 0x70b850], far: [0x688a90, 0xd8ecf0, 13], rows: [row('oak', -8, 18, 2.2, { w2: 2.6 }), row('pine', -13, 22, 2.8)], k: [0x50a858, 0xf07858, 0xffd050], air: 'petal', props: along(['flower', 'shroom', 'flower', 'pot'], -1.7, .7) }));
    land('rb_desert', Object.assign({}, base, { m: 'beach', mm: { exp: .84, fogD: .0006, mist: .1, rimI: .7 }, f: ['sand', 0xe0b878], far: [0xc88850, 0xf0c890, 15], rows: [row('crag', -9, 16, 2, { w2: 3 }), row('palm', -6.4, 9, 1.5, { w2: 5.2 })], land: ['pyramid', 5, -17, 3], k: [0xd89858, 0x48a878, 0xffd860], air: 0, props: along(['pot', 'urn', 'starfish', 'pot'], -1.9, .7) }));
    if (!RpgArt.parts.LAND.pyramid) RpgArt.parts.LAND.pyramid = A => { A(G.cone(1.6, 1.5, 4), [0, .72, 0], { r: [0, PI / 4, 0], c: 0xe0b070, c2: 0xf4d090 }); A(G.cone(1, 1, 4), [2, .45, .5], { r: [0, PI / 4, 0], c: 0xd8a868, c2: 0xf0c888 }); };
    land('rb_ice', Object.assign({}, base, { m: 'snow', mm: { exp: .82, fogD: .0006, mist: .1, rimI: .7 }, f: ['snow', 0xd0e0ee], far: [0x7090b0, 0xf0f8ff, 19], rows: [row('pine', -8, 20, 2.1, { k: [0x7ab0b0, 0xffffff, 0x60a0d0] }), row('crag', -12, 14, 2.4, { w2: 3.4, k: [0x90b8d8, 0xe8f4ff, 0xffffff] })], k: [0x90b8d8, 0x60a8e8, 0xffffff], air: 'snow', props: along(['lantern', 'flag', 'lamp', 'balloon'], -2, .7) }));
    land('rb_volcano', Object.assign({}, base, { m: 'lava', mm: { exp: 1 }, f: ['stone', 0x6a4840], far: [0x4a2c30, 0x8a5048, 17], rows: [row('crag', -8, 18, 2.1, { w2: 2.7 })], land: ['volcano', 2, -18, 3], k: [0x6a4a48, 0xff8040, 0xffc060], air: 'spark', props: along(['camp', 'bones', 'lantern', 'urn'], -1.9, .7) }));
    land('rb_space', Object.assign({}, base, { m: 'space', mm: { exp: .98, rimI: 1 }, f: ['metal', 0x6a70a0], far: 0, rows: [row('barrier', -4.6, 14, 1.3, { w2: 2.6 })], land: [['planet', 6, -20, 3.4], ['planet', -9, -24, 2.4]], k: [0x6870b0, 0x60e0f0, 0xc080ff], air: 'star', props: along(['lamp', 'flag', 'lantern', 'cans'], -2, .6) }));
    const COLS = [[0xf07060, 0xf8c048, 0x58b868, 0x50a0e0], [0xe88848, 0x40a890, 0xf0c850, 0xc86858], [0x60a8e8, 0x8890f0, 0x58c8d0, 0xf088a8], [0xf09040, 0xe05850, 0xf0c050, 0x9870c0], [0x9878f0, 0x50c8e8, 0xf078c0, 0x68d898]];

    openScene = (read, W) => live(Q => {
      const { root } = Q, cols = COLS[W] || COLS[0], plats = [], stars = [], X = i => i * GAP, H = i => i <= 0 ? .5 : .5 + sin(i * 1.9) * .2 + (i % 3) * .12;
      const brick = (w, c, fin) => mesh(A => { A(G.rbox(w, .34, 1.1, .07, 3), [0, -.17, 0], { c, c2: mixHex(c, 0xffffff, .2) }); for (let i = 0; i < round(w / .36); i++) for (const z of [-.3, 0, .3]) A(G.cyl(.1, .1, .07, 14), [-w / 2 + .2 + i * .36, .03, z], { c: mixHex(c, 0xffffff, .16) }); if (fin) { mirror(q => { A(G.rbox(.2, 2.1, .2, .05, 2), [q * .78, 1, -.3], { c: 0xffffff }); for (let j = 0; j < 4; j++) A(G.rbox(.22, .24, .22, .04, 2), [q * .78, .2 + j * .5, -.3], { c: 0xf06060 }); }); A(G.rbox(1.9, .42, .24, .07, 2), [0, 2.16, -.3], { c: 0xffd048 }); for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) A(G.box(.2, .14, .02), [-.7 + i * .2, 2.09 + j * .14, -.17], { c: (i + j) % 2 ? 0x282838 : 0xffffff }); } });
      const post = (h, c) => mesh(A => { A(G.cyl(.16, .24, h, 14), [0, h / 2, 0], { c: mixHex(c, 0x302838, .45) }); A(G.cyl(.32, .36, .1, 16), [0, .05, 0], { c: mixHex(c, 0x302838, .55) }); });
      const N = read().n; for (let i = 0; i <= N; i++) { const g = new THREE.Group(), c = i === N ? 0xffffff : cols[i % 4], y = H(i), b = brick(i === N ? 1.9 : 1.32, c, i === N), po = post(max(.1, y - .3), c); b.position.y = y; g.add(b, po, Q.blob(1.7, 1.3)); g.position.x = X(i); root.add(g); plats.push({ g, b, y, k: 0, st: '' }); }
      const starM = () => mesh(A => { A(K.extrude(Array.from({ length: 10 }, (_, j) => { const a = PI / 2 + j * PI / 5, q = j % 2 ? .1 : .22; return [cos(a) * q, sin(a) * q]; }), .08, .03), [0, 0, -.04], { c: 0xffd048, k: [.2, .1, 0, .5] }); }); for (let i = 1; i <= N; i++) { const s = starM(); s.position.set(X(i), H(i) + 1.25, 0); root.add(s); stars.push(s); }
      const ring = new THREE.Mesh(new THREE.RingGeometry(.5, .58, 40), Q.own(new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, depthWrite: false }))); ring.rotation.x = -PI / 2; root.add(ring);
      const hero = Q.doll(typeof RpgCast.heroSpec === 'function' ? RpgCast.heroSpec(GameEngine.getEquippedSkin()) : 'human hair=short:5a3a20 top=4a88c8 bot=3a4a6a');
      let P = null, key = '', S = 100, cam = null, mode = 'stand', u = 0, joy = 0, run = -1, at = 0, from = 0;
      const drop = i => { mode = 'drop'; u = 0; at = from = i; };
      return {
        frame(dt, t) {
          const o = read(), b = o.box; if (b && b.h > 20) { const k = [o.w, o.h, b.x, b.y, b.w, b.h].map(round).join(); if (k !== key) { key = k; S = min(b.h / 3.15, b.w / 4.6); P = plane({ W: o.w, H: o.h, S, gy: b.y + b.h * .5 + S * 1.45, eye: 2, fov: 30 }); } } if (!P) return;
          if (o.run !== run) { run = o.run; drop(0); cam = null; stars.forEach(s => { s.visible = true; }); }
          const want = o.over ? at : o.leap ? o.idx + 1 : o.idx; if (mode === 'stand' && want !== at && !o.over) { if (want === at + 1 && o.leap) { from = at; at = want; mode = 'leap'; u = 0; } else drop(want); }
          joy = max(0, joy - dt); u += dt; let x = X(at), y = H(at), rz = 0, ry = .85, sc = 1, z = .1; hero.walk = 0;
          if (mode === 'leap') { const v = min(1, u / .62), e = v * v * (3 - 2 * v); x = X(from) + GAP * e; y = H(from) + (H(at) - H(from)) * e + sin(v * PI) * 1.05; rz = -sin(v * PI) * .16; ry = 1.2; if (v >= 1) { mode = 'stand'; joy = 1; plats[at].k = 1; Q.puff(x, y + .05, .3, 3, 0xe0dcd0, .4); const s = stars[at - 1]; if (s && s.visible) { s.visible = false; Q.flash(s.position.x, s.position.y, .2, 0xffe080, .9); if (!Q.rm) Q.burst(s.position.x, s.position.y, .2, 0xffe080, 18, { speed: 1.8, up: 1, grav: 2.6, life: .7, gain: 2.2 }); } } }
          else if (mode === 'fall') { const v = min(1, u / .5), w = max(0, u - .5); x = X(from) + GAP * .52 * v; y = H(from) + sin(min(1, v * 1.2) * PI * .9) * .55 - (v > .7 ? (v - .7) * 2 : 0) - w * w * 9; ry = 1; rz = -min(2.4, u * 2.6); if (y < .25) { mode = 'gone'; u = 0; Q.puff(x, .3, .4, 9, W === 3 ? 0xffb080 : 0xe0dcd8, .9); } }
          else if (mode === 'gone') { sc = .001; x = X(from) + GAP * .52; if (u > .55) { if (o.over) { x = X(from); mode = 'sit'; } else drop(o.idx); } }
          else if (mode === 'drop') { const v = min(1, u / .5); y += (1 - v * v) * 2.6; hero.cheer = .8; if (v >= 1) { mode = 'stand'; plats[at].k = 1; Q.puff(x, y + .05, .3, 3, 0xe0dcd0, .4); } }
          else if (mode === 'sit') { y = H(at); }
          if (joy > 0 && mode === 'stand') y += abs(sin(t * 9)) * .16;
          hero.g.position.set(x, y + .05, z); hero.g.rotation.set(0, joy > 1.2 ? 0 : ry, rz); hero.g.scale.setScalar(.95 * sc); hero.cheer = joy > 0 || mode === 'leap' ? 1 : mode === 'drop' ? .8 : 0; hero.hurt = mode === 'fall' || mode === 'sit' ? .8 : 0; hero.update(t, dt);
          const low = o.time < .34 && !o.leap && !o.over && mode === 'stand' ? (1 - o.time / .34) : 0;
          plats.forEach((q, i) => { q.k = max(0, q.k - dt * 2.6); q.b.position.set(i === at && low ? sin(t * 34) * .022 * low : 0, q.y - sin(q.k * PI) * .08, 0); });
          ring.position.set(X(at), H(at) + .075, .05); ring.visible = mode === 'stand' && !o.over; ring.material.opacity = .55 + sin(t * 3) * .2; ring.scale.setScalar(1 + sin(t * 3) * .03); ring.material.color.setHex(low ? 0xff9080 : 0xfff0a0);
          stars.forEach((s, i) => { s.rotation.y = sin(t * 1.4 + i) * .7; s.position.y = H(i + 1) + 1.25 + sin(t * 2 + i) * .05; });
          const cx = x + (o.over ? 0 : .75); if (cam === null) cam = cx; cam += (cx - cam) * min(1, dt * 3.4); P.dx = cam + (o.w / 2 - (b.x + b.w / 2)) / S; P.apply();
        },
        fall() { if (mode === 'leap' || mode === 'drop') { mode = 'stand'; } from = at; mode = 'fall'; u = 0; },
        finish(n) { if (n > 0) joy = 6; for (let i = 0; i < n * 3; i++) Q.later(200 + i * 260, () => { const x = cam + Q.R(-2.4, 2.4), y = Q.R(2, 3.2), c = cols[i % 4]; Q.flash(x, y, -1, c, 1.1); Q.burst(x, y, -1, c, 44, { speed: 2.6, up: .4, grav: 1.7, life: 1.2, gain: 2.6 }); }); },
      };
    });
  });
  return { ok: !!ok, open: (read, w) => openScene(read, w), region: i => IDS[i] || IDS[0] };
})();
