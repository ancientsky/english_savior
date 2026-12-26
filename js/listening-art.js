/* ===== 魔法聽力教室 — the 3D classroom =====
   Presentation only: js/listening.js keeps the cards, the timer and the hearts as DOM. The picture fills the game box; the
   wizard stands exactly where the page keeps a gap for him (the .ls-wizard button, or .ls-start-wizard on the title), so
   the layout decides and the camera follows.
   ListeningArt.open(read) → scene; read() = { w, h, box: { x, y, w, h } } in CSS px inside the game box.
   One-shots: speak(), deal(), right({x,y}), wrong({x,y}|null), over(), win().
*/
const ListeningArt = (() => {
  let openScene = null;
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, lathe, extrude, tube, taper, mirror, mixHex, clamp, GOLD, SM, ME, GL } = K, { sin, cos, PI, abs, max, min } = Math, { land, plane, mesh, live } = T, O = [0, 0, 0], WD = 0x7a4a30, WL = 0xa86c44;
    const books = (A, x, y, z, w, r) => { let u = x - w / 2; while (u < x + w / 2 - .08) { const t = .07 + r() * .08, h = .36 + r() * .2; A(G.rbox(t, h, .3, .015), [u + t / 2, y + h / 2, z], { r: [0, 0, r() < .12 ? .14 : 0], c: [0xc04858, 0x4878c0, 0x58a068, 0xd8a040, 0x8858b0, 0x3c8898][Math.floor(r() * 6)], k: SM }); u += t + .008; } };
    land('ls', {
      m: 'mystic', inside: 1, front: 34, depth: 40, mm: { top: 0x181040, mid: 0x4c3c98, fog: 0x3c2c74, key: 0xffe4c0, keyI: 2, keyDir: [-.3, .8, .7], hemiS: 0xa090e8, hemiG: 0x80604c, hemiI: 1.1, rim: 0xb090ff, rimI: 1, lampI: 8, exp: .95, fogD: .0016 }, f: ['plank', 0x9c6c50], k: [0x6a4a90, 0xffc860, 0x9070c0], air: 'star', wall: 'plank',
      extra(b, c, L, r) {
        const { A, W } = c, Z = -4.2;
        // back wall with a round window, night sky behind the glass
        for (const q of [-1, 1]) W(G.box(9, 9, .3), [q * 6.2, 3.2, Z], { c: 0x6c5498 }); W(G.box(3.4, 1.4, .3), [0, .5, Z], { c: 0x6c5498 }); W(G.box(3.4, 5, .3), [0, 6.6, Z], { c: 0x6c5498 });
        { const s = new THREE.Shape(); s.moveTo(-1.75, -1.75); s.lineTo(1.75, -1.75); s.lineTo(1.75, 1.75); s.lineTo(-1.75, 1.75); s.closePath(); const h = new THREE.Path(); h.absarc(0, 0, 1.52, 0, TAU, true); s.holes.push(h); A(new THREE.ExtrudeGeometry(s, { depth: .3, bevelEnabled: false }), [0, 2.75, Z - .15], { c: 0x6c5498 }); }
        A(G.cyl(1.55, 1.55, .04, 40), [0, 2.75, Z - .4], { r: [PI / 2, 0, 0], c: 0x182458, c2: 0x5058b0, k: [0, .25, 0, 0] }); A(G.sph(.42, 20, 14), [.6, 3.3, Z - .34], { s: [1, 1, .1], c: 0xfff4c8, k: GL }); for (let i = 0; i < 22; i++) { const a = i * 2.4, q = Math.sqrt(r()) * 1.4; A(G.sph(.016 + r() * .016, 6, 5), [cos(a) * q, 2.75 + sin(a) * q, Z - .36], { c: 0xffffff, k: GL }); }
        A(G.tor(1.55, .11, 10, 48), [0, 2.75, Z + .16], { c: WL, k: SM }); A(G.tor(.7, .035, 7, 36), [0, 2.75, Z + .1], { c: WL }); for (let i = 0; i < 8; i++) { const a = i * PI / 4; A(G.cyl(.032, .032, .85, 7), [cos(a) * 1.12, 2.75 + sin(a) * 1.12, Z + .1], { r: [0, 0, a + PI / 2], c: WL }); } L.halos.push({ p: [.6, 3.3, Z + .3], c: 0xb0b8ff, s: 4, i: .4, f: .1 });
        A(G.box(16, .3, .2), [0, .15, Z + .22], { c: WD }); A(G.box(16, .16, .24), [0, 5.2, Z + .22], { c: WD }); for (const x of [-5.6, -1.95, 1.95, 5.6]) A(G.rbox(.2, 5.4, .24, .04), [x, 2.6, Z + .22], { c: WD });
        // shelves
        for (const q of [-1, 1]) { const x = q * 3.75; A(G.box(3.1, 3.6, .12), [x, 1.9, Z + .24], { c: 0x4c2c20 }); for (let j = 0; j < 5; j++) { A(G.rbox(3.2, .08, .46, .02), [x, .3 + j * .78, Z + .44], { c: WL }); if (j < 4) { books(A, x - q * .5, .34 + j * .78, Z + .42, 1.9, r); const bx = x + q * .95, by = .34 + j * .78; if (j % 2) { A(lathe([[0, 0], [.16, 0], [.2, .12], [.17, .24], [.06, .32], [.06, .42], [.09, .44], [0, .44]], 18), [bx, by, Z + .44], { c: [0x60e0a0, 0xff70b0, 0x60b0ff][(j + (q > 0)) % 3], k: [.1, .5, 0, 0] }); L.halos.push({ p: [bx, by + .2, Z + .7], c: [0x60e0a0, 0xff70b0, 0x60b0ff][(j + (q > 0)) % 3], s: 1, i: .5, f: .4 }); } else { A(G.sph(.17, 14, 10), [bx, by + .17, Z + .44], { c: [0x70a8e0, 0xf0e8d8][j ? 1 : 0], k: SM }); if (j) mirror(e => A(G.sph(.045, 8, 6), [bx + e * .06, by + .18, Z + .6], { c: 0x201820 })); else A(G.tor(.2, .015, 5, 22), [bx, by + .17, Z + .44], { r: [.4, 0, 0], c: GOLD, k: ME }); } } } mirror(e => A(G.rbox(.1, 3.7, .5, .02), [x + e * 1.58, 1.9, Z + .42], { c: WL })); }
        // rug, cauldron, desk
        A(G.cyl(2.3, 2.3, .02, 44), [0, .012, -.4], { s: [1, 1, .62], c: 0x5c2c80 }); A(G.tor(2.15, .05, 6, 48), [0, .03, -.4], { r: [PI / 2, 0, 0], s: [1, .62, 1], c: GOLD }); for (let i = 0; i < 5; i++) A(G.rbox(1.95, .015, .05, .01), [cos(i * TAU / 5 + .31) * .0, .03, -.4], { r: [0, i * PI / 5, 0], s: [1, 1, 1], c: 0xffd878, k: [0, .2, 0, 0] });
        { const x = -3.5, z = -1.4; A(lathe([[0, .12], [.5, .16], [.66, .5], [.56, .86], [.64, .92], [.54, .94], [.46, .8], [0, .76]], 30), [x, 0, z], { c: 0x3a3448, k: SM }); A(G.cyl(.5, .5, .03, 26), [x, .84, z], { c: 0x60f0a0, k: GL }); for (let i = 0; i < 6; i++) A(G.sph(.05 + (i % 3) * .035, 10, 7), [x + cos(i * 2.2) * .3, .88, z + sin(i * 2.2) * .28], { c: 0xb0ffd0, k: GL }); for (let i = 0; i < 3; i++) A(G.cyl(.05, .06, .22, 8), [x + cos(i * 2.1) * .42, .08, z + sin(i * 2.1) * .42], { c: 0x2a2434 }); L.halos.push({ p: [x, 1.1, z + .2], c: 0x60ffa0, s: 2.6, i: .8, f: .6 }); L.blobs.push({ x, z, rx: .8 }); }
        { const x = 3.4, z = -1.5; A(G.rbox(1.9, .1, .9, .03), [x, .86, z], { c: WL }); for (const dx of [-.8, .8]) for (const dz of [-.34, .34]) A(G.cyl(.06, .05, .84, 9), [x + dx, .42, z + dz], { c: WD }); A(G.cyl(.2, .26, .12, 20), [x + .3, .97, z + .05], { c: GOLD, k: ME }); A(G.sph(.27, 22, 16), [x + .3, 1.27, z + .05], { c: 0xa070ff, c2: 0xe0c8ff, k: [.1, .45, 0, 0] }); L.halos.push({ p: [x + .3, 1.27, z + .4], c: 0xb080ff, s: 2, i: .8, f: .4 }); A(G.rbox(.62, .06, .44, .02), [x - .45, .94, z + .05], { r: [0, .2, 0], c: 0xfff4dc }); A(G.rbox(.68, .03, .5, .01), [x - .45, .92, z + .05], { r: [0, .2, 0], c: 0xa03848 }); A(G.cyl(.05, .06, .3, 12), [x + .78, 1.05, z - .1], { c: 0xfff4e0 }); L.flames.push({ p: [x + .78, 1.2, z - .1], s: [.16, .3] }); L.halos.push({ p: [x + .78, 1.35, z], c: 0xffb050, s: 1.6, i: .8, f: .8 }); L.blobs.push({ x, z, rx: 1.1 }); }
        for (const [x, y, c2] of [[-2.1, 4.6, 0xffc860], [2.1, 4.75, 0xff90c0], [-5.4, 4.3, 0x80d0ff], [5.4, 4.4, 0xa0f0a0]]) { A(G.cyl(.012, .012, 1.6, 5), [x, y + 1, -2.4], { c: 0x4a3a50 }); A(extrude([...Array(10)].map((_, i) => { const a = i * PI / 5 + PI / 2, q = i % 2 ? .12 : .27; return [cos(a) * q, sin(a) * q]; }), .1, .02), [x, y, -2.45], { c: c2, k: [.1, .6, 0, 0] }); L.halos.push({ p: [x, y, -2.2], c: c2, s: 1.8, i: .6, f: .3 }); }
      },
    });

    openScene = read => live(Q => {
      const { root } = Q, wiz = Q.doll('human hair=long:f0f0f4 beard=f0f0f4 hat=witch:5a3ad8 top=5a3ad8 dress hold=staff cape=2a2080'); let P = null, key = '', S = 100, cx = 0, cast = 0, joy = 0, sad = 0; wiz.g.position.set(0, 0, 0);
      // candles and open books that float about the room
      const fl = []; for (let i = 0; i < 6; i++) { const g = mesh(A => { A(G.cyl(.055, .06, .34, 14), [0, 0, 0], { c: 0xfff4e0, k: SM }); A(G.sph(.045, 10, 8), [0, .23, 0], { s: [1, 1.9, 1], c: 0xffc850, k: GL }); }); const h = Q.sprite(K.TX.soft, 0xffb050, 1); h.visible = true; h.material.opacity = .5; h.scale.setScalar(.9); root.remove(h); h.position.y = .24; g.add(h); root.add(g); fl.push({ g, x: [-4.6, -3, -1.55, 1.6, 3.1, 4.7][i], y: [3.1, 3.9, 3.6, 3.75, 4.0, 3.0][i], z: -1.8 + (i % 2) * .8, p: i * 1.3 }); }
      const bk = [-1, 1].map(q => { const g = new THREE.Group(); g.lids = [-1, 1].map(e => { const p = mesh(A => { A(G.rbox(.42, .04, .56, .01), [e * .21, 0, 0], { c: q < 0 ? 0xc04058 : 0x3c68c0 }); A(G.rbox(.38, .05, .5, .01), [e * .2, .035, 0], { c: 0xfff8e8 }); for (let i = 0; i < 4; i++) A(G.box(.26, .006, .025), [e * .2, .063, -.16 + i * .1], { c: 0x9088a0 }); }); g.add(p); return p; }); g.rotation.x = .75; root.add(g); return { g, q }; });
      // the circle of runes that opens when he speaks, and the sound rings
      const ringM = Q.own(K.shader({ add: true, side: THREE.DoubleSide, u: { uA: { value: 0 } }, v: 'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', f: 'varying vec2 vU; uniform float uA; void main(){ float r = length(vU), a = atan(vU.y, vU.x) + uTime * .6; float l = smoothstep(.03, 0., abs(r - .93)) + smoothstep(.02, 0., abs(r - .7)) + smoothstep(.09, .06, abs(r - .815)) * step(.45, fract(a * 3.8197)) * step(.3, fract(a * 9.549 + sin(a * 5.) * .4)); float s = smoothstep(.02, 0., abs(cos(floor(.5 + a * .9549) * 1.0472 - a) * r - .35)) * step(r, .7); gl_FragColor = vec4(mix(vec3(.7, .4, 1.), vec3(1., .8, .4), r) * (l + s) * uA * 1.6, 1.); }' }));
      const rune = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), ringM); rune.position.set(0, 1.35, -.75); root.add(rune); const floor = new THREE.Mesh(rune.geometry, ringM); floor.rotation.x = -PI / 2; floor.position.y = .05; floor.scale.setScalar(.8); root.add(floor);
      const waves = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, .018, 6, 60), Q.own(new THREE.MeshBasicMaterial({ color: 0xd0a8ff, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))); m.position.set(0, 1.2, .3); m.visible = false; root.add(m); return m; });
      const at = p => [(p.x - cx) / S, P.Y(p.y)];
      return {
        frame(dt, t) {
          const o = read(), b = o.box; if (b && b.h) { const k = [o.w, o.h, b.x, b.y, b.w, b.h].map(Math.round).join(); if (k !== key) { key = k; S = b.h / 2.25; cx = b.x + b.w / 2; P = plane({ W: o.w, H: o.h, S, gy: b.y + b.h, eye: 1.7, fov: 30 }); P.dx = (o.w / 2 - cx) / S; } } if (!P) return; P.apply();
          cast = max(0, cast - dt); joy = max(0, joy - dt); sad = max(0, sad - dt); wiz.talk = cast > 0 ? 1 : 0; wiz.cheer = joy > 0 ? 1 : cast > .4 ? .7 : 0; wiz.hurt = sad > .5 ? .5 : 0; wiz.g.rotation.y = sin(t * .7) * .16; wiz.g.position.y = joy > 0 ? abs(sin(t * 9)) * .12 : 0; wiz.update(t, dt);
          ringM.uniforms.uA.value = min(1, cast * 1.6) * .8 + .05; rune.scale.setScalar(.75 + min(1, cast * 1.6) * .25);
          for (const f of fl) { f.g.position.set(f.x + sin(t * .5 + f.p) * .1, f.y + sin(t * .9 + f.p) * .14, f.z); f.g.children[f.g.children.length - 1].material.opacity = .42 + sin(t * 9 + f.p * 5) * .08; }
          for (const { g, q } of bk) { g.position.set(q * (1.75 + sin(t * .4 + q) * .12), 1.75 + sin(t * 1.1 + q * 2) * .16, -1.1); g.rotation.z = q * -.15 + sin(t * .8 + q) * .08; const a = .35 + abs(sin(t * 1.6 + q)) * .3; g.lids[0].rotation.z = -a; g.lids[1].rotation.z = a; }
          if (!Q.rm && Math.random() < dt * 5) K.emit(-3.5 + Q.R(-.3, .3), 1, -1.4, 0, Q.R(.5, 1.1), 0, 1.6, 1, [.3, 1.6, .7], -.2, 1);
        },
        speak() { cast = 1.5; waves.forEach((m, i) => Q.later(i * 200, () => { m.visible = true; Q.tween(1000, u => { m.scale.setScalar(.3 + u * 2.6); m.material.opacity = (1 - u) * .8; }, () => { m.visible = false; }); })); if (!Q.rm) Q.burst(.35, 1.7, .4, 0xc090ff, 40, { speed: 2.4, up: 1, grav: .6, life: 1.2, gain: 4 }); },
        deal() { cast = max(cast, .5); Q.burst(0, .6, .5, 0xffd060, 24, { speed: 3, up: .4, grav: 3, life: .7, gain: 3 }); },
        right(p) { joy = 1.1; const [x, y] = p ? at(p) : [0, 1]; Q.flash(x, y, .6, 0xffd860, 3); Q.burst(x, y, .8, 0xffd860, 70, { speed: 4, up: 1.6, grav: 2.4, life: 1.1, gain: 5 }); Q.burst(x, y, .8, 0x80f0b0, 40, { speed: 3.4, up: 1.6, grav: 2.4, life: 1, gain: 4 }); },
        wrong(p) { sad = 1.4; if (p) { const [x, y] = at(p); Q.puff(x, y, .8, 6, 0x9080b0, 1.1); } },
        over() { sad = 3; },
        win() { joy = 7; for (let i = 0; i < 8; i++) Q.later(i * 240, () => { const x = Q.R(-4, 4), y = Q.R(1.8, 4.2), c = [0xff70c0, 0xffd050, 0x70e0ff, 0xb090ff][i % 4]; Q.flash(x, y, -1, c, 2); Q.burst(x, y, -1, c, 60, { speed: 3.2, up: .5, grav: 1.8, life: 1.3, gain: 5 }); }); },
      };
    });
  });
  return { ok: !!ok, open: read => openScene(read) };
})();
