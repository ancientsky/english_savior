/* ===== 英語節奏星 — the 3D concert =====
   Presentation only: js/rhythm.js owns the chart, the clock and the notes (they stay on the 2D canvas, on top).
   One region `rh`: a stage with a light wall, a crowd and a band — the child's own hero sings, a bear drums, a robot plays
   the guitar and an owl the keys. Everything moves on read().beat, which comes from the same clock the game judges by.
   RhythmArt.open(read) → scene; read() = { beat, playing, combo, gauge, song, mood, word, count }.
   One-shots: hit(verdict, stressed, y), section(), fail(), win(full).
*/
const RhythmArt = (() => {
  let openScene = null;
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && typeof ArcadeItems !== 'undefined' && ArcadeItems.ok && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, tube, taper, mirror, mixHex, rngOf, clamp, GOLD, SM, ME, GL, isTouch } = K, { sin, cos, PI, abs, max, min, floor } = Math, { land, plane, mesh, live, base } = T, O = [0, 0, 0], DK = 0x2a2440;
    const W = 900, H = 320, S = 60, GY = 292;
    land('rh', {
      m: 'show', inside: 1, front: 1.2, depth: 14, mm: { top: 0x0c0628, mid: 0x2c1660, fog: 0x24124c, key: 0xffe0f0, keyI: 1.5, hemiS: 0x9070e0, hemiG: 0x503070, hemiI: 1.05, rim: 0xff80d0, rimI: 1.2, exp: .98, fogD: .002 }, f: ['metal', 0x584a88], k: [0x503890, 0xff70c0, 0x7050b0], air: 'star',
      extra(b, c, L) {
        const A = c.A; A(G.box(30, 9, .3), [0, 4, -6.6], { c: 0x1c1238 }); A(G.box(17, .5, 3), [0, .25, -4.6], { c: 0x3c2c68, k: SM }); A(G.box(17, .07, .05), [0, .45, -3.08], { c: 0xff70d0, k: GL });
        // truss with lamps
        for (const y of [4.75, 5.05]) A(G.cyl(.04, .04, 17, 7), [0, y, -3], { r: [0, 0, PI / 2], c: 0x9a94b0, k: ME }); for (let i = 0; i < 34; i++) A(G.cyl(.02, .02, .42, 5), [-8.2 + i * .5, 4.9, -3], { r: [0, 0, i % 2 ? .9 : -.9], c: 0x8a84a0, k: ME });
        // speaker towers
        for (const q of [-1, 1]) for (let j = 0; j < 3; j++) { const x = q * 7, y = .55 + j * 1.12; A(G.rbox(1.35, 1.06, 1, .06), [x, y, -1.9], { r: [0, -q * .22, 0], c: 0x221a34 }); for (const [dy, r] of [[-.12, .34], [.34, .12]]) { A(G.cyl(r, r, .06, 26), [x - q * .11, y + dy, -1.4], { r: [PI / 2, 0, q * .22], c: 0x3c3454 }); A(G.sph(r * .45, 14, 9), [x - q * .11, y + dy, -1.38], { s: [1, 1, .4], c: 0x8078a0, k: SM }); A(G.tor(r, .025, 7, 28), [x - q * .11, y + dy, -1.36], { r: [0, -q * .22, 0], c: 0xc0b8e0, k: ME }); } }
        L.blobs.push({ x: 0, z: -1.6, rx: 1 });
      },
    });
    const HUE = i => ((i * .137) + .86) % 1;

    openScene = read => live(Q => {
      const { root } = Q, P = plane({ W, H, S, gy: GY, eye: 2.1, fov: 28 }), { X, Y } = P, col = new THREE.Color(), col2 = new THREE.Color(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), e3 = new THREE.Euler();
      // light wall: one instanced quad per tile
      const NX = isTouch ? 20 : 28, NY = 8, wall = new THREE.InstancedMesh(new THREE.PlaneGeometry(.42, .34), Q.own(new THREE.MeshBasicMaterial({ fog: false, toneMapped: true })), NX * NY); wall.frustumCulled = false; root.add(wall);
      for (let i = 0; i < NX * NY; i++) { m4.makeTranslation((i % NX - (NX - 1) / 2) * 14.4 / NX, 1 + floor(i / NX) * .44, -6.35); wall.setMatrixAt(i, m4); wall.setColorAt(i, col.set(0x201040)); }
      // spotlights: soft cones from the truss
      const beamM = [0, 1, 2].map(() => Q.own(K.shader({ add: true, side: THREE.DoubleSide, u: { uC: { value: new THREE.Color(0xff80d0) }, uI: { value: .5 } }, v: 'varying vec2 vU; varying vec3 vN, vE; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vE = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', f: 'varying vec2 vU; varying vec3 vN, vE; uniform vec3 uC; uniform float uI; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vE))), 1.6); gl_FragColor = vec4(uC * e * pow(vU.y, 1.4) * uI, 1.); }' })));
      const bg = new THREE.CylinderGeometry(.06, .95, 6, 24, 1, true); bg.translate(0, -3, 0); const beams = [...Array(isTouch ? 5 : 7)].map((_, i, a) => { const m = new THREE.Mesh(bg, beamM[i % 3]); m.userData.keep = 0; m.position.set((i - (a.length - 1) / 2) * 13 / a.length, 4.8, -2.9); m.renderOrder = 3; root.add(m); return m; });
      const lamps = mesh(A => beams.forEach(b => { A(G.cyl(.16, .1, .3, 14), [b.position.x, 4.72, -2.95], { c: 0x2a2440, k: ME }); A(G.sph(.11, 10, 8), [b.position.x, 4.56, -2.92], { c: 0xffffff, k: GL }); })); root.add(lamps);
      // crowd in front: heads and raised arms, dark against the stage
      const NC = isTouch ? 26 : 40, cg = mesh(A => { A(G.sph(.2, 12, 9), [0, .1, 0], { c: 0xffffff }); A(G.cap(.2, .3, 5, 10), [0, -.32, 0], { c: 0xffffff }); mirror(q => A(taper([[q * .2, -.2, 0], [q * .3, .1, 0], [q * .24, .42, 0]], () => .055, 7, 6), O, { c: 0xffffff })); }).children[0].geometry, crowd = new THREE.InstancedMesh(cg, Q.own(new THREE.MeshBasicMaterial({ fog: false })), NC); crowd.frustumCulled = false; root.add(crowd);
      const stick = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.032, .3, 4, 8), Q.own(new THREE.MeshBasicMaterial({ fog: false })), NC); stick.frustumCulled = false; root.add(stick); const r = rngOf(8), C = [...Array(NC)].map((_, i) => ({ x: (i - (NC - 1) / 2) * 15.6 / NC + (r() - .5) * .3, z: 1.6 + (i % 2) * .8, p: r() * .5, s: .85 + r() * .3, c: r() })); C.forEach((o, i) => { crowd.setColorAt(i, col.setHSL(.72 + o.c * .08, .5, .035 + o.c * .03)); stick.setColorAt(i, col.setHSL(o.c, .95, .6)); });
      // the band
      const D = [], add = (spec, x, z, turn, s, o) => { const d = Q.doll(spec, o); d.g.position.set(x, z < -3.1 ? .5 : 0, z); d.g.rotation.y = turn; d.g.scale.setScalar(s); d.y0 = d.g.position.y; D.push(d); return d; };
      const skin = typeof GameEngine !== 'undefined' && GameEngine.getEquippedSkin ? GameEngine.getEquippedSkin() : null;
      const star = add(String(RpgCast.heroSpec(skin)).replace(/\s?hold=\S+/, ''), 0, -1.7, 0, 1.3, { hero: true }), drum = add('bear a=c08850 top=e04870', -2.5, -4.9, .12, 1.25), gtr = add('robot a=90b8e0 top=3c70c0', 3.1, -3.7, -.25, 1.25), keys = add('owl a=6c4890 top=4a3088', -5, -3.6, .35, 1.2);
      root.add(mesh(A => { const x = -2.5, z = -3.9, y = .5; A(G.cyl(.52, .52, .5, 28), [x, y + .52, z], { r: [PI / 2, 0, 0], c: 0xe03868, k: SM }); A(G.cyl(.47, .47, .52, 28), [x, y + .52, z], { r: [PI / 2, 0, 0], c: 0xfff4f8 }); for (const [dx, dy, s] of [[-.62, .72, .26], [.62, .72, .26], [-.28, 1.12, .2], [.28, 1.12, .2]]) { A(G.cyl(s, s * .94, .26, 22), [x + dx, y + dy, z - .1], { r: [.25, 0, 0], c: 0xe03868, k: SM }); A(G.cyl(s * .94, s * .94, .27, 22), [x + dx, y + dy + .01, z - .1], { r: [.25, 0, 0], c: 0xfff4f8 }); } mirror(q => { A(G.cyl(.42, .42, .02, 26), [x + q * .98, y + 1.36, z - .2], { r: [.25, 0, q * -.2], c: GOLD, k: ME }); A(G.cyl(.018, .018, 1.36, 6), [x + q * .98, y + .68, z - .2], { c: 0xc0c0d0, k: ME }); }); }));
      root.add(mesh(A => { A(G.rbox(1.5, .14, .5, .04), [-4.85, 1.24, -3.0], { r: [.18, .3, 0], c: 0x282040, k: SM }); for (let i = 0; i < 12; i++) A(G.box(.1, .03, .28), [-5.45 + i * .11 * .96, 1.33, -2.75 - i * .034], { r: [.18, .3, 0], c: 0xffffff }); mirror(q => A(G.cyl(.025, .025, 1.3, 6), [-4.85 + q * .1, .85, -3], { r: [0, 0, q * .5], c: 0xb0b0c0, k: ME })); }));
      const guitar = mesh(A => { A(G.sph(.27, 18, 12), [-.1, 0, 0], { s: [1.1, 1, .3], c: 0xff5030, k: SM }); A(G.sph(.2, 16, 10), [.16, .03, 0], { s: [1, 1, .36], c: 0xff5030, k: SM }); A(G.sph(.09, 12, 8), [-.04, 0, .07], { s: [1, 1, .4], c: 0xfff0e0 }); A(G.rbox(.72, .07, .05, .01), [.56, .05, .03], { c: 0x6a3c20 }); A(G.rbox(.17, .12, .05, .02), [.96, .06, .03], { c: 0x2a1c18 }); }); guitar.position.set(-.04, .52, .32); guitar.rotation.set(0, 0, .35); gtr.g.add(guitar);
      const mic = mesh(A => { A(G.cyl(.022, .022, 1.02, 7), [0, .5, 0], { c: 0xd0d0e0, k: ME }); A(G.cyl(.2, .22, .04, 20), [0, .02, 0], { c: 0x3a3450, k: ME }); A(G.sph(.075, 12, 9), [0, 1.06, .02], { c: 0xf0f0ff, k: ME }); }); mic.position.set(.5, 0, -1.25); root.add(mic);
      const spot = Q.sprite(K.TX.soft, 0xff90e0, 1); spot.visible = true; spot.position.set(0, 1, -2.4); spot.scale.setScalar(4.6);
      // the word on show turns above the stage, where its little picture used to be
      let pic = null, picE = ''; const glow = Q.sprite(K.TX.soft, 0xffd0f0, 1); glow.position.set(X(62), Y(42), -.3); glow.scale.setScalar(1.7); glow.material.opacity = .35;
      let last = -1, kick = 0, bad = 0, hue = .86, joy = 0, cheer = 0;
      return {
        frame(dt, t) {
          P.apply(); const s = read(), b = s.playing ? s.beat : t * 1.6, n = floor(b), ph = b - n, heat = clamp(s.combo / 20, 0, 1); if (n !== last) { last = n; kick = 1; } kick = max(0, kick - dt * 4.2); bad = max(0, bad - dt * 1.6); joy = max(0, joy - dt * 2); cheer = max(0, cheer - dt);
          const hop = abs(sin(ph * PI)); hue += (HUE(s.song) - hue) * min(1, dt * 2);
          // wall: an equaliser that jumps on the beat; hot colours once the combo climbs, grey-blue on a miss
          for (let x = 0; x < NX; x++) { const u = abs(x - (NX - 1) / 2) / NX * 2, lvl = (.28 + kick * .42 + heat * .22 + cheer * .3) * (.55 + .45 * sin(x * 1.9 + n * 2.3) + .3 * sin(x * .7 + b * 1.7)) * (1.15 - u * .3) * NY; for (let y = 0; y < NY; y++) { const on = y < lvl; col.setHSL((hue + y * .028 + u * .1 + (heat > .9 ? t * .12 : 0)) % 1, bad ? .3 : .85, on ? .3 + y * .025 : .055 + kick * .015); wall.setColorAt(y * NX + x, col); } } wall.instanceColor.needsUpdate = true;
          beamM.forEach((m, i) => { m.uniforms.uC.value.setHSL((hue + i * .22) % 1, .85, .6); m.uniforms.uI.value = (.2 + kick * .2 + heat * .28 + cheer * .3) * (bad ? .3 : 1); }); beams.forEach((m, i) => { m.rotation.z = sin(b * .4 + i * 1.3) * .42; m.rotation.x = -.12 + sin(b * .3 + i) * .14; });
          // crowd: bobs with the beat, arms go up with the gauge
          const e = clamp(s.gauge / 100, 0, 1); C.forEach((o, i) => { const j = abs(sin((ph + o.p * .3) * PI)) * (.05 + e * .16 + cheer * .12), y = -.42 + e * .16 + j; q4.setFromEuler(e3.set(0, 0, sin(b * PI * .5 + o.p * 4) * .1)); crowd.setMatrixAt(i, m4.compose(v3.set(o.x, y, o.z), q4, s3.setScalar(o.s * 1.05))); q4.setFromEuler(e3.set(0, 0, sin(b * PI * .5 + o.p * 4) * .5)); const q = i % 2 ? 1 : -1; stick.setMatrixAt(i, m4.compose(v3.set(o.x + q * .24, y + .5 * o.s, o.z + .02), q4, s3.setScalar(e > .3 || cheer ? 1 : .001))); }); crowd.instanceMatrix.needsUpdate = stick.instanceMatrix.needsUpdate = true;
          // band
          D.forEach((d, i) => { d.cheer = i ? (cheer ? 1 : .25 + hop * .25) : joy > 0 || cheer ? 1 : bad ? 0 : .3 + hop * .3; d.hurt = i === 0 && bad > .1 ? .6 : 0; d.g.position.y = d.y0 + (Q.rm ? 0 : hop * (i ? .07 : .12 + joy * .16)); d.g.rotation.z = Q.rm ? 0 : (n % 2 ? 1 : -1) * sin(ph * PI) * .06; d.update(t, dt); }); star.g.rotation.y = Q.rm ? 0 : cheer > 1 ? t * 7 : sin(b * PI * .5) * .35; star.talk = s.playing && !bad ? 1 : 0; guitar.rotation.z = .35 + (n % 2 ? .06 : -.06) * hop;
          spot.material.opacity = .28 + kick * .18 + heat * .2; spot.material.color.setHSL((hue + .08) % 1, .8, .6);
          if (heat >= .5 && !Q.rm && Math.random() < dt * 14 * heat) { const q = Math.random() < .5 ? -1 : 1; K.emit(q * 5.6 + Q.R(-.2, .2), .5, -2.6, Q.R(-.4, .4), Q.R(3, 5.4), 0, .8, 1.1, [2, .9, .3], 5, 1); }
          const w = s.word; if ((w ? w.e : '') !== picE) { picE = w ? w.e : ''; if (pic) { pic.dispose(); pic = null; } if (w) { pic = ArcadeItems.build(w.e, w.w); pic.g.scale.setScalar(.82); pic.in = 0; root.add(pic.g); } } glow.visible = !!pic; if (pic) { pic.in = min(1, pic.in + dt * 4); pic.g.scale.setScalar(.82 * (1 + sin(pic.in * PI) * .3)); pic.g.position.set(X(62), Y(42) - pic.h * .41 + sin(t * 2) * .02, 0); pic.g.rotation.y = sin(t * 1.3) * .5; pic.update(t); }
        },
        hit(v, stressed, y) { const x = X(150), Y0 = Y(y); if (v === 'perfect') { joy = 1; Q.flash(x, Y0, .3, stressed ? 0xff80a0 : 0xffd860, stressed ? 1.9 : 1.4); Q.burst(x, Y0, .4, 0xffd860, stressed ? 36 : 22, { speed: 3.2, up: 1, grav: 2.4, life: .7, gain: 4 }); } else if (v === 'good') { Q.flash(x, Y0, .3, 0x70d0ff, 1.1); Q.burst(x, Y0, .4, 0x70d0ff, 14, { speed: 2.4, up: .8, grav: 2.4, life: .6, gain: 3 }); } else { bad = 1; Q.puff(x, Y0, .3, 3, 0xb0a0c8, .6); } },
        section() { cheer = .9; for (const q of [-1, 1]) { Q.flash(q * 5, 1.2, -2, 0xffd060, 3); Q.burst(q * 5, .6, -2.4, 0xffd060, 60, { speed: 2, up: 6, grav: 5, life: 1.2, gain: 5 }); } },
        fail() { bad = 2.4; K.moodTo({ keyI: .5, exp: .7 }, 700); Q.later(3200, () => K.moodTo('base', 1200)); },
        win(full) { cheer = full ? 7 : 5; for (let i = 0; i < (full ? 10 : 6); i++) Q.later(i * 260, () => { const x = Q.R(-6, 6), y = Q.R(2.4, 4.4), c = [0xff70c0, 0xffd050, 0x70e0ff, 0xb090ff][i % 4]; Q.flash(x, y, -2, c, 2.4); Q.burst(x, y, -2, c, 60, { speed: 3.6, up: .5, grav: 1.8, life: 1.4, gain: 5 }); }); },
        end() { if (pic) pic.dispose(); wall.dispose(); crowd.dispose(); stick.dispose(); },
      };
    });
  });
  return { ok: !!ok, open: read => openScene(read) };
})();
