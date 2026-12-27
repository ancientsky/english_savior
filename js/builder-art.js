/* ===== 句子建築工地 — the 3D building site =====
   Presentation only: js/builder.js owns sentences, layers, rewards and the album. The picture fills the game box; the
   landmark stands where the page keeps a gap for it (.bd-house-panel, or .bd-start-gap / .bd-done-gap), so the layout
   decides and the camera follows.
     BuilderArt.land(id)      region of a landmark ('bd_park' …; table LAND)
     BuilderArt.open(read)    → scene; read() = { w, h, box, id, built, gold: Set, placed } (CSS px inside the game box)
   The crane brings a layer by itself whenever `built` grows. One-shots: right(gold), wrong(), show(), win(), snap(id) → canvas.
   The landmarks themselves are in js/builder-models.js. Everything moves slowly on purpose: thin girders shimmer when they sway.
*/
const BuilderArt = (() => {
  let openScene = null, M = null;
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && typeof BuilderModels !== 'undefined' && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, tube, mixHex, clamp, GOLD, SM, ME, GL } = K, { sin, cos, PI, max, min, hypot, atan2 } = Math, { land, plane, mesh, live } = T, YL = 0xf0b428, OR = 0xf07828;
    M = BuilderModels(K, T);

    // ---- what lies about on every site: cones, pipes, planks, bricks, a mixer, a striped fence at the back
    const site = (c, r, tone) => {
      const { A } = c;
      const cone = (x, z) => { A(G.rbox(.3, .04, .3, .015), [x, .02, z], { c: 0x2c2c34 }); A(G.cone(.12, .42, 14), [x, .25, z], { c: OR, k: SM }); A(G.cyl(.062, .082, .08, 14), [x, .27, z], { c: 0xffffff }); };
      cone(-3.7, 2.3); cone(3.8, 2.2); cone(-5.3, 1.4); cone(5.6, 1.5);
      for (let i = 0; i < 6; i++) { const y = i < 3 ? .14 : i < 5 ? .38 : .62, x = i < 3 ? i * .28 : i < 5 ? .14 + (i - 3) * .28 : .28; A(G.cyl(.13, .13, 1.5, 14, true), [-6.2 + x, y, -1.4], { r: [PI / 2, 0, 0], c: 0x9098a4, k: SM }); }
      for (let i = 0; i < 5; i++) A(G.rbox(1.7, .07, .24, .02), [5.6 + (i % 2) * .06, .06 + i * .08, -1.2 + (i % 3) * .05], { r: [0, .3, 0], c: i % 2 ? 0xc89050 : 0xb87c40 });
      for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) A(G.rbox(.3, .14, .15, .02), [6.6 + (i % 2) * .33, .09 + j * .16, .1 + (i >> 1) * .2], { c: [0xb85840, 0xc86848, 0xa84c38][(i + j) % 3] });
      { const x = -6.8, z = .5; A(G.sph(.42, 18, 14), [x, .78, z], { s: [1, 1.15, 1], r: [0, 0, .5], c: OR, k: SM }); A(G.cyl(.22, .33, .34, 18), [x + .26, 1.2, z], { r: [0, 0, -.55], c: 0xe8e8ec }); for (const q of [-1, 1]) { A(G.cyl(.03, .03, .8, 6), [x, .4, z + q * .36], { r: [q * .2, 0, 0], c: 0x505860 }); A(G.tor(.15, .05, 7, 18), [x - .25, .18, z + q * .42], { c: 0x2c2c34 }); } }
      for (let i = -5; i < 6; i++) { const x = i * 1.75; if (Math.abs(i) < 1) continue; for (const q of [-.7, .7]) A(G.box(.07, .72, .07), [x + q, .36, -3.4], { c: 0xe8e4dc }); for (let k = 0; k < 6; k++) A(G.box(.262, .2, .04), [x - .66 + k * .262, .56, -3.34], { c: k % 2 ? 0xf8f4ec : tone || 0xe85840 }); }
    };
    const LAND = {
      park: { m: 'day', f: ['grass', 0x7cb858], k: [0x5a9c48, 0x7a5a3a, 0xf0d060], far: [0x7898b0, 0xb0c8d0, 10], rows: [{ w: 'oak', z: -7, n: 11, s: 2.2, w2: 2.7 }, { w: 'oak', z: -11, n: 11, s: 3, w2: 3.6 }], air: 0 },
      city: { m: 'day', f: ['stone', 0xb8b0a4], k: [0xb88868, 0x6a7890, 0xe8d0a0], rows: [{ w: 'tower', z: -10, n: 12, s: 2.8, w2: 3.1 }, { w: 'oak', z: -6, n: 9, s: 1.7, w2: 3.4 }], mm: { glow: .15, top: 0x4a88c0, mid: 0xc4dce8 } },
      night: { m: 'dusk', f: ['stone', 0x6c7088], k: [0x5a6890, 0x384468, 0xffd890], rows: [{ w: 'tower', z: -12, n: 13, s: 3.4, w2: 3.2 }, { w: 'tower', z: -7.5, n: 10, s: 1.9, w2: 3.6 }], mm: { glow: .4, top: 0x1c2458, mid: 0x9468a8, fog: 0x7c5c98, exp: .84, sun: 0xffb0a0 }, sea: 0 },
      desert: { m: 'day', f: ['sand', 0xe4c48c], k: [0x5a9c58, 0x9a7048, 0xe8c888], far: [0xd0a470, 0xe8c898, 7], rows: [{ w: 'palm', z: -8, n: 7, s: 2.8, w2: 4.6 }], mm: { top: 0x3c88cc, mid: 0xf0dcb0, fog: 0xe8d0a4, key: 0xffe8b8, exp: .66 }, tone: 0x3888b0 },
      sea: { m: 'beach', f: ['stone', 0xc8c0b0], k: [0x58a068, 0x8a6848, 0xf0e0c0], sea: 1, depth: 23, far: [0x6c98b0, 0xa8c8d0, 6], rows: [], mm: { exp: .66 } },
      peak: { m: 'day', f: ['grass', 0x78a858], k: [0x3c7850, 0x6a5040, 0xd0d8e0], far: [0x6c84a0, 0xf4f8ff, 24], far2: [0x4c7858, 0x8cb078, 9], rows: [{ w: 'pine', z: -7.5, n: 12, s: 2.3, w2: 2.6 }], clouds: [0xffffff, 0xb0cce0, -6] },
      dusk: { m: 'dusk', f: ['stone', 0xc8a080], k: [0xc88860, 0x8a5040, 0xffe0a0], far: [0x9a6880, 0xd89880, 9], rows: [{ w: 'pine', z: -7.5, n: 10, s: 2, w2: 3 }], tone: 0x4878b0 },
      snow: { m: 'snow', f: ['snow', 0xdce8f4], k: [0x4c7c70, 0x6a5448, 0xffffff], far: [0x88a8c8, 0xffffff, 14], rows: [{ w: 'pine', z: -7.5, n: 12, s: 2.4, w2: 2.6 }], air: 'snow', mm: { exp: .62 } },
      jungle: { m: 'grove', f: ['grass', 0x6cac58], k: [0x3c8c50, 0x6a5038, 0xe0c878], far: [0x4c8070, 0x88b890, 8], rows: [{ w: 'palm', z: -6.5, n: 9, s: 2.4, w2: 3.2 }, { w: 'oak', z: -9.5, n: 12, s: 3.2, w2: 2.9 }], air: 'fly' },
      sakura: { m: 'day', f: ['grass', 0x88bc68], k: [0xf8a8c4, 0x6a4838, 0xffe0e8], far: [0x88a8c8, 0xe8f0fc, 12], rows: [{ w: 'oak', z: -7, n: 11, s: 2.1, w2: 2.7 }, { w: 'oak', z: -10.5, n: 11, s: 2.8, w2: 3.4 }], air: 'petal', mm: { top: 0x5090d0, mid: 0xe8d8ec, fog: 0xdcd0e4 } },
      grove: { m: 'grove', f: ['grass', 0x80b858], k: [0x6aa850, 0x7a5a3a, 0xf0e0a0], far: [0x78a088, 0xb0d0a8, 6], rows: [{ w: 'oak', z: -10, n: 10, s: 2.2, w2: 3.6 }], air: 'fly' },
    };
    for (const id in LAND) { const q = LAND[id]; land('bd_' + id, Object.assign({ front: 24, depth: 42, extra: (b, c, L, r) => site(c, r, q.tone) }, q, { mm: Object.assign({ rimI: .7, shaft: .2, keyDir: [-.45, .75, .65] }, q.mm) })); }

    openScene = read => live(Q => {
      const { root } = Q, R = [], pod = new THREE.Group(), body = new THREE.Group(), blue = new THREE.Group(); pod.add(body, blue); root.add(pod);
      const goldM = Q.own(T.base({ metal: .22, color: 0xffcf50, rough: .45, rim: .3, emis: .13, emisCol: 0xffd060 })), lineM = Q.own(new THREE.LineBasicMaterial({ color: 0x2f78c8, transparent: true, opacity: .34, depthWrite: false, fog: false })), nextM = Q.own(new THREE.LineBasicMaterial({ color: 0x1c60c0, transparent: true, opacity: .8, depthWrite: false, fog: false })), fillM = Q.own(new THREE.MeshBasicMaterial({ color: 0x78bcf4, transparent: true, opacity: .08, depthWrite: false, fog: false })), nextF = Q.own(new THREE.MeshBasicMaterial({ color: 0x68b4f8, transparent: true, opacity: .24, depthWrite: false, fog: false }));
      const boss = Q.doll('human hair=short:5a3a20 hat=helmet:f8f8f4 top=f07828 bot=3a4a6a badge hold=book'), hand = Q.doll('human sk=1 hair=pony:3a2418 hat=helmet:f0b428 top=fff8e8 overall=3a6ab0 hold=wrench');
      let m = null, id = null, P = null, key = '', built = 0, lay = [], ghost = [], todo = [], base = null, crane = null, lift = null, joy = 0, sad = 0, fest = 0, idle = 0, bricks = 0;
      const pal = new THREE.Group(); root.add(pal); const brickG = mesh(A => A(G.rbox(.3, .15, .16, .025), [0, 0, 0], { c: 0xc86048, k: SM })); const pb = [...Array(12)].map((_, i) => { const g = brickG.clone(); g.position.set((i % 2) * .32 - .16, .15 + (i >> 2) * .16, ((i >> 1) % 2) * .18 - .09); g.visible = false; pal.add(g); return g; }); pal.add(mesh(A => { for (const x of [-.26, 0, .26]) A(G.box(.1, .07, .42), [x, .035, 0], { c: 0xa87848 }); A(G.box(.72, .03, .44), [0, .08, 0], { c: 0xc89058 }); }));

      const solid = i => { const g = M.draw(id, i); g.userData.top = new THREE.Box3().setFromObject(g).max.y; body.add(g); lay[i] = g; return g; };
      const gild = i => { if (lay[i]) lay[i].traverse(o => { if (o.isMesh) o.material = goldM; }); };
      function outline(i) { const src = M.draw(id, i, true), g = new THREE.Group(); src.traverse(o => { if (!o.isMesh) return; const l = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 32), lineM), f = new THREE.Mesh(o.geometry, fillM); f.renderOrder = 3; l.renderOrder = 4; g.add(f, l); g.userData = { l, f }; }); blue.add(g); ghost[i] = g; }
      const wipe = g => { for (const o of [...g.children]) { g.remove(o); o.traverse(q => { if (q.geometry && !q.userData.keep) q.geometry.dispose(); }); } };

      // the crane is as tall as the job asks for
      function buildCrane() {
        if (crane) { root.remove(crane.g); wipe(crane.g); } const H = m.h + 1.25, x = -(m.w / 2 + .75), z = -1.5, reach = hypot(x, z), g = new THREE.Group(), jib = new THREE.Group(); g.position.set(x, 0, z);
        const beam = (A, a, b, s, n, w) => { const d = b - a; for (const p of [-1, 1]) for (const q of [-1, 1]) A(G.box(w ? d : .05, w ? .05 : d, .05), w ? [(a + b) / 2, p * s, q * s] : [p * s, (a + b) / 2, q * s], { c: YL, k: SM }); for (let i = 0; i < n; i++) { const t = a + d * (i + .5) / n, l = hypot(d / n, s * 2), an = atan2(d / n, s * 2) * (i % 2 ? 1 : -1); for (const q of [-1, 1]) if (w) A(G.box(l, .03, .03), [t, 0, q * s], { r: [0, 0, atan2(s * 2, d / n) * (i % 2 ? 1 : -1)], c: YL }); else { A(G.box(l, .03, .03), [0, t, q * s], { r: [0, 0, an], c: YL }); A(G.box(.03, .03, l), [q * s, t, 0], { r: [an, 0, 0], c: YL }); } } };
        g.add(mesh(A => { A(G.rbox(.95, .22, .95, .04), [0, .11, 0], { c: 0x8c9098 }); beam(A, .2, H, .16, Math.round(H / .42)); }));
        jib.position.y = H; jib.add(mesh(A => { A(G.cyl(.24, .24, .12, 18), [0, .03, 0], { c: 0x505860 }); A(G.rbox(.36, .42, .36, .05), [.32, .02, .26], { c: YL, k: SM }); A(G.box(.03, .24, .26), [.51, .06, .26], { c: 0x68a8d0, k: SM }); beam(A, -.2, reach + 1, .1, Math.round(reach / .36) + 3, 1); beam(A, -1.35, -.2, .09, 3, 1); A(G.rbox(.42, .46, .4, .04), [-1.25, -.1, 0], { c: 0x9ca0a8 }); A(G.box(.06, .75, .06), [0, .42, 0], { c: YL }); }));
        const wire = (a, b) => { const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), e = new THREE.Mesh(G.cyl(.012, .012, 1, 5), wireM); e.userData.keep = true; e.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0); e.scale.y = v.length(); e.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); jib.add(e); }; wire([0, .8, 0], [reach * .8, .1, 0]); wire([0, .8, 0], [-1.25, .1, 0]);
        const trol = mesh(A => A(G.rbox(.24, .1, .26, .02), [0, -.16, 0], { c: 0x505860 })); trol.position.x = reach; jib.add(trol); const cab = new THREE.Mesh(G.cyl(.014, .014, 1, 5), wireM); cab.userData.keep = true; const hook = mesh(A => { A(G.rbox(.16, .14, .1, .03), [0, .07, 0], { c: YL, k: SM }); A(G.tor(.07, .022, 6, 14, PI * 1.5), [0, -.05, 0], { r: [0, 0, PI], c: 0x505860, k: ME }); }); trol.add(cab, hook);
        g.add(jib); root.add(g); crane = { g, jib, H, reach, a0: atan2(z, -x), a: .9, cab, hook, len: 1, x, z };
      }
      const wireM = Q.own(new THREE.MeshBasicMaterial({ color: 0x30343c, fog: false }));

      function setModel(o) {
        id = o.id; m = M.MODEL[id]; wipe(body); wipe(blue); lay = []; ghost = []; lift = null; fest = 0; built = o.built; pod.position.y = .14; const n = M.count(id);
        for (let i = 0; i < built; i++) { solid(i); if (o.gold.has(i)) gild(i); } todo = []; for (let i = built; i < n; i++) todo.push(i);
        if (base) { pod.remove(base); Q.kill(base); } const r = m.w / 2 + .3; base = mesh(A => { A(G.cyl(r, r + .06, .1, 52), [0, -.07, 0], { s: [1, 1, .72], c: 0x8c8880, c2: 0xb0aca4 }); for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; A(G.box(TAU * r / 38, .05, .05), [cos(a) * (r + .045), -.065, sin(a) * (r + .045) * .72], { r: [0, atan2(-cos(a) * .72, -sin(a)) , 0], c: i % 2 ? YL : 0x2c2c34 }); } }); pod.add(base);
        buildCrane(); const d = r * .72 + .35, X = m.w / 2 + .35; boss.g.position.set(-X, 0, d); hand.g.position.set(X, 0, d); boss.g.scale.setScalar(.82); hand.g.scale.setScalar(.82); pal.position.set(X - .95, 0, d + .15); key = '';
      }
      function settle() { if (!lift) return; const L = lift; lift = null; L.g.position.set(0, 0, 0); L.g.rotation.set(0, 0, 0); L.g.scale.setScalar(1); if (L.gold) gild(L.i); if (ghost[L.i]) { blue.remove(ghost[L.i]); ghost[L.i].traverse(q => { if (q.geometry) q.geometry.dispose(); }); ghost[L.i] = null; } }
      function thud(L) {
        const w = m.w * .36, y = .2 + L.low; for (let i = 0; i < 7; i++) Q.cloud(Q.R(-w, w), y + Q.R(0, .15), .9, Q.R(-1, 1), Q.R(.1, .6), 0, Q.R(.5, .9), Q.R(.5, .9), 0xe8dcc8, .55); if (L.gold) Q.burst(0, y + .5, 1, 0xffd060, 50, { speed: 2.6, up: 1.2, grav: 2.2, life: 1.1, gain: 3 }); if (S.onLand) S.onLand(L.gold);
      }
      const S = {
        frame(dt, t) {
          const o = read(); if (o.id && (o.id !== id || o.built < built)) setModel(o); if (!m) return;
          const b = o.box; if (b && b.h > 20) { const k = [o.w, o.h, b.x, b.y, b.w, b.h, id].map(v => typeof v === 'number' ? Math.round(v) : v).join(); if (k !== key) { key = k; const s = min(b.h / (m.h + 2.15), b.w / (m.w + 2.6)), gy = b.y + b.h / 2 + (m.h + 1.55) * s / 2 - s * .1; P = plane({ W: o.w, H: o.h, S: s, gy: min(gy, b.y + b.h - s * .35), eye: m.h * .42 + 1.5, fov: 27 }); P.dx = (o.w / 2 - (b.x + b.w / 2 + s * .18)) / s; } } if (!P) return; P.apply();
          if (todo.length && !lift) outline(todo.shift());
          while (o.built > built) { settle(); const i = built++, g = solid(i), bx = new THREE.Box3().setFromObject(g); lift = { g, i, t: 0, gold: o.gold.has(i), low: bx.min.y, top: bx.max.y, need: max(.9, m.h + .55 - bx.max.y) }; todo = todo.filter(q => q !== i); }
          // the lift: swing in from the side, come down, touch
          idle += dt; let a = .55 + sin(t * .2) * .08, len = crane.H * .28;
          if (lift) { const L = lift; L.t += dt / (Q.rm ? .2 : 1.35); const u = clamp(L.t, 0, 1), sw = clamp(u / .45, 0, 1), dn = clamp((u - .4) / .6, 0, 1), es = 1 - (1 - sw) * (1 - sw), ed = dn * dn * (3 - 2 * dn); a = (1 - es) * .75; const y = L.need * (1 - ed), an = crane.a0 + a, an0 = crane.a0; L.g.position.set((cos(an) - cos(an0)) * crane.reach, y, -(sin(an) - sin(an0)) * crane.reach); L.g.scale.setScalar(.55 + .45 * min(1, u * 5)); L.g.rotation.y = (1 - es) * .5; len = max(.1, crane.H - .2 - (L.top + .14 + y)); if (u >= 1) { settle(); thud(L); } }
          crane.a += (a - crane.a) * min(1, dt * (lift ? 30 : 1.6)); crane.len += (len - crane.len) * min(1, dt * (lift ? 30 : 2)); crane.jib.rotation.y = crane.a0 + crane.a; crane.cab.scale.y = crane.len; crane.cab.position.y = -.2 - crane.len / 2; crane.hook.position.y = -.2 - crane.len - .1;
          for (let i = 0; i < ghost.length; i++) if (ghost[i] && ghost[i].userData.l) { const n = i === built; ghost[i].userData.l.material = n ? nextM : lineM; ghost[i].userData.f.material = n ? nextF : fillM; } nextM.opacity = .72 + sin(t * 1.4) * .12;
          fest = max(0, fest - dt); joy = max(0, joy - dt); sad = max(0, sad - dt); pod.rotation.y = Q.rm ? 0 : sin(t * .16) * (o.built >= M.count(id) ? .34 : .1);
          if (o.placed !== bricks) { if (o.placed > bricks) Q.puff(pal.position.x, .4, pal.position.z + .2, 2, 0xe8d8c0, .5); bricks = o.placed; pb.forEach((g, i) => { g.visible = i < bricks; }); }
          boss.g.rotation.y = .5 + sin(t * .5) * .1; hand.g.rotation.y = -.55 + sin(t * .6 + 2) * .1; for (const [d, p] of [[boss, 0], [hand, 1.3]]) { d.cheer = joy > 0 || fest > 0 ? 1 : 0; d.hurt = sad > .4 ? .45 : 0; d.g.position.y = joy > 0 || fest > 0 ? Math.abs(sin(t * 7 + p)) * .14 : 0; d.update(t, dt); }
        },
        right() { joy = 1.5; }, wrong() { sad = 1.3; Q.puff(boss.g.position.x, .9, boss.g.position.z, 4, 0x9088a0, .7); },
        win() { fest = 9; const X = m.w * .55 + .6; for (let i = 0; i < 9; i++) Q.later(500 + i * 420, () => { const x = Q.R(-X, X), y = m.h * Q.R(.6, 1.1) + .4, c = [0xff70a0, 0xffc850, 0x60c8f0, 0xb088f0, 0x70d890][i % 5]; Q.flash(x, y, -1.5, c, 1.2); Q.burst(x, y, -1.2, c, 60, { speed: 2.6, up: .4, grav: 1.6, life: 1.3, gain: 3 }); if (S.onPop) S.onPop(); }); },
        // a picture for the album: the finished landmark on blueprint blue, everything else hidden for one draw
        snap(q) {
          const rd = K.renderer(), cv = rd && K.canvas(), sc = RelicArt.kit.scene; if (!cv) return null; const px = min(256, cv.width, cv.height), pr = rd.getPixelRatio(), mm = M.MODEL[q], g = new THREE.Group(); for (let i = 0; i < M.count(q); i++) g.add(M.draw(q, i));
          const hid = sc.children.filter(o => o.visible && !o.isLight && !o.isCamera && !(o.children.length && o.children.every(c => c.isLight))); hid.forEach(o => { o.visible = false; }); const bg = sc.background; sc.background = new THREE.Color(0x4a86b8); sc.add(g); g.rotation.y = -.3;
          const w = max(mm.h * 1.12, mm.w * 1.08), cam = new THREE.PerspectiveCamera(22, 1, .1, 200), d = w / 2 / Math.tan(11 * PI / 180) + 1.2; cam.position.set(0, mm.h / 2 + d * .2, d); cam.lookAt(0, mm.h / 2, 0); cam.updateMatrixWorld();
          rd.setViewport(0, 0, px / pr, px / pr); rd.setScissor(0, 0, px / pr, px / pr); rd.setScissorTest(true); rd.render(sc, cam); const c = document.createElement('canvas'); c.width = c.height = px; c.getContext('2d', { willReadFrequently: true }).drawImage(cv, 0, cv.height - px, px, px, 0, 0, px, px);
          rd.setScissorTest(false); const sz = rd.getSize(new THREE.Vector2()); rd.setViewport(0, 0, sz.x, sz.y); sc.remove(g); sc.background = bg; hid.forEach(o => { o.visible = true; }); g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); return c;
        },
        info: () => ({ id, built, layers: lay.filter(Boolean).length, ghosts: ghost.filter(Boolean).length, lifting: !!lift, land: m && m.land }),
      };
      return S;
    });
  });
  return {
    ok: !!ok, open: read => openScene(read), land: id => 'bd_' + ((M && M.MODEL[id]) || { land: 'park' }).land,
    // every landmark must have a model with as many layers as sentences: returns the ones that do not
    check: list => list.filter(l => !M || !M.MODEL[l.id] || M.count(l.id) !== l.layers.length).map(l => l.id + ' ' + (M && M.MODEL[l.id] ? M.count(l.id) + '≠' + l.layers.length : 'missing')),
  };
})();
