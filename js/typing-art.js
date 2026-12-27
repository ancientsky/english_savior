/* ===== 打字防衛戰 — the 3D battlefield =====
   Presentation only: js/typing.js keeps the words, the hearts and the rewards. The picture fills the game box; the three
   lanes lie on the ground at the heights the page uses for its word labels (FOOT / BODY, fractions of #tp-field), so a
   label always floats just over its monster's head.
     TypingArt.open(read)  read() = { w, h, field: { x, y, w, h }, hearts, running, monsters: [{ id, emoji, lane, x, boss, target }] }
     one-shots: key(id), kill(id), hit(id, boss), wave(), over()
   A new monster emoji needs a drawing in js/arcade-items*.js; a flying one goes into FLY.                              */
const TypingArt = (() => {
  const FOOT = [.52, .72, .945], BODY = [.165, .195, .23], HORIZON = .13, FLY = '🦇👻👾';
  let openScene = null;
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && typeof ArcadeItems !== 'undefined' && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, mirror, mixHex, GOLD, SM, GL } = K, { sin, cos, PI, abs, max, min } = Math, { land, plane, mesh, live } = T, O = [0, 0, 0];
    const path = c => (b, cc) => { const { A } = cc; for (const [z, s] of [[-7.6, 1.5], [-2.8, 1.25], [.05, 1]]) A(G.box(60, .012, 1.0 * s), [0, .008 + s * .002, z], { c }); };
    const base = { depth: 60, front: 9, shade: [-16, 16, -14, 5] };
    land('tp_easy', Object.assign({}, base, { m: 'dusk', mm: { exp: .92 }, f: ['grass', 0x7a9a48], far: [0x8a6a78, 0xf0c8a0, 13], rows: [{ w: 'oak', z: -15, n: 13, s: 2.6 }, { w: 'season', z: -20, n: 13, s: 3.4 }], land: ['castle', -15, -20, 2.2], k: [0x7a9a48, 0xe87848, 0xffd070], air: 'leaf', props: 'flower@-3,-5.4 flower@4,-5 shroom@7,-5.6,1.4 flower@1,-1.4 shroom@5.4,-1.3 lamp@10,-10,2 lamp@0,-10.6,2', extra: path(0xc09a68) }));
    land('tp_medium', Object.assign({}, base, { m: 'night', mm: { exp: 1.02 }, f: ['grass', 0x3e6058], far: [0x283860, 0x7890c8, 15], rows: [{ w: 'pine', z: -14, n: 15, s: 2.6 }, { w: 'pine', z: -19, n: 15, s: 3.6 }], land: ['castle', -15, -20, 2.2], k: [0x486890, 0x90a8f0, 0xffe090], air: 'fly', props: 'urn@6.4,-5.4 lantern@-2,-5.4,1.4 lantern@5,-5.6,1.4 shroom@2,-1.4 bones@4.6,-1.4 lantern@11,-10.4,2 lantern@1,-10.6,2', extra: path(0x66708a) }));
    land('tp_hard', Object.assign({}, base, { m: 'lava', mm: { exp: .95 }, f: ['stone', 0x5a4444], far: [0x3a2028, 0xc04830, 19], rows: [{ w: 'crag', z: -15, n: 11, s: 2.8 }], land: [['volcano', 8, -22, 2.4], ['castle', -15, -20, 2.2]], k: [0x5a3a38, 0xff6030, 0xffb040], air: 'spark', props: 'bones@-1.6,-5.4,1.4 camp@5,-5.6,1.4 bones@2,-1.4 camp@9,-10,2 bones@0,-10.4,2', extra: path(0x7c5c54) }));

    const turret = () => mesh(A => { A(G.cyl(.3, .36, 1.1, 20), [0, .55, 0], { c: 0x9aa0b4, c2: 0xc4c8d8 }); for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) { const a = (i + (j % 2) / 2) * TAU / 9, r = .335 - j * .014; A(G.rbox(.19, .2, .05, .02), [cos(a) * r, .16 + j * .25, sin(a) * r], { r: [0, -a + PI / 2, 0], c: [0xa8aec0, 0x8e94aa, 0xb8bccc][(i + j) % 3] }); } A(G.cyl(.42, .36, .14, 22), [0, 1.16, 0], { c: 0x7c8298 }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; A(G.rbox(.14, .15, .1, .02), [cos(a) * .37, 1.3, sin(a) * .37], { r: [0, -a + PI / 2, 0], c: 0xa8aec0 }); } A(G.rbox(.2, .3, .05, .02), [.0, .5, .35], { c: 0x5a3a28 }); });
    const cannon = () => mesh(A => { A(G.cyl(.13, .17, .16, 16), [0, .06, 0], { c: 0x6a4a30 }); A(G.oct(.17), [0, .38, 0], { s: [.85, 1.35, .85], c: 0x38a8e8, c2: 0x90dcff, k: [.1, .1, 0, .4] }); mirror(q => A(G.tor(.2, .028, 7, 18, PI * .8), [0, .34, 0], { r: [0, q * PI / 2, PI * .1], c: GOLD })); });
    const wall = () => mesh(A => { A(G.rbox(1, .62, .3, .02), [0, .31, 0], { c: 0x8e94aa }); for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) A(G.rbox(.235, .185, .33, .015), [-.375 + i * .25 + (j % 2 ? .06 : -.02) * .5, .1 + j * .205, 0], { c: [0xa8aec0, 0x969cb2, 0xb4b8c8][(i + j * 2) % 3] }); for (let i = 0; i < 3; i++) A(G.rbox(.18, .16, .3, .02), [-.33 + i * .33, .7, 0], { c: 0xa8aec0 }); });
    const boss = e => e === '👑👹' ? '👹' : e;

    openScene = read => live(Q => {
      const { root } = Q, mons = new Map(), T3 = [0, 1, 2].map(() => { const g = new THREE.Group(), b = turret(), c = cannon(); c.position.y = 1.24; g.add(b, c, Q.blob(1.3)); root.add(g); return { g, c, k: 0, sh: 0 }; }), W2 = [0, 1].map(() => { const w = wall(); root.add(w); return w; }), tg = new THREE.Mesh(new THREE.RingGeometry(.44, .52, 40), Q.own(new THREE.MeshBasicMaterial({ color: 0xffe070, transparent: true, opacity: .8, depthWrite: false, fog: false, side: THREE.DoubleSide }))); tg.rotation.x = -PI / 2; tg.visible = false; root.add(tg);
      let P = null, key = '', S = 100, e = 3, F = null, seen = 5, smoke = 0, demo = null, dead = 0;
      // field pixel on the ground → world (x, z) and how much a unit shrinks there
      const at = (px, fy) => { const Y = P.Y(F.y + F.h * fy), t = e / (e - Y), X = P.X(F.x + px); return { x: X * t, z: P.d * (1 - t), t }; };
      const spot = (m, off) => { const L = m.lane, p = at(m.x / 100 * F.w + (off || 0), FOOT[L]); p.s = BODY[L] * F.h * (m.boss ? 1.6 : 1) * p.t / S; return p; };
      const add = m => { const it = ArcadeItems.build(boss(m.emoji), ''), g = new THREE.Group(), side = it.g.children[0] && abs(it.g.children[0].rotation.y + .45) < .01; it.g.rotation.y = side ? -2.35 : -.75; const bl = Q.blob(1.05, .7); g.add(it.g, bl); if (m.emoji === '👑👹') { const c = mesh(A => { A(G.cyl(.15, .12, .1, 10), [0, it.h + .02, 0], { c: 0xffc838 }); for (let i = 0; i < 5; i++) A(G.cone(.04, .12, 6), [cos(i * TAU / 5) * .13, it.h + .12, sin(i * TAU / 5) * .13], { c: 0xffc838 }); }); it.g.add(c); } root.add(g); const o = { m, it, g, ph: Math.random() * 6, fl: 0, in: 0, fly: FLY.includes(m.emoji) }; mons.set(m.id, o); return o; };
      const drop = id => { const o = mons.get(id); if (!o) return; mons.delete(id); Q.kill(o.g); o.it.dispose(); };
      const DEMO = [['👻', 0, 62], ['🐺', 1, 74], ['🧟', 2, 86]].map(([emoji, lane, x], i) => ({ id: -1 - i, emoji, lane, x }));
      return {
        frame(dt, t) {
          const o = read(); F = o.field; if (!F || F.h < 40) return; const k = [o.w, o.h, F.x, F.y, F.w, F.h].map(Math.round).join();
          if (k !== key) { key = k; S = F.h / 3.7; e = (FOOT[2] - HORIZON) * F.h / S; P = plane({ W: o.w, H: o.h, S, gy: F.y + F.h * FOOT[2], eye: e, fov: 34 }); const L = [0, 1, 2].map(l => { const p = at(F.w * .035, FOOT[l]); T3[l].g.position.set(p.x, 0, p.z); T3[l].s = BODY[l] * F.h * 1.22 * p.t / S; return p; }); W2.forEach((w, i) => { const a = L[i], b = L[i + 1]; w.position.set((a.x + b.x) / 2 - .1, 0, (a.z + b.z) / 2); w.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); w.scale.set(Math.hypot(b.x - a.x, b.z - a.z), T3[i].s * 1.15, T3[i].s); }); }
          P.apply();
          T3.forEach((q, i) => { q.sh = max(0, q.sh - dt * 2.5); q.k = max(0, q.k - dt * 4); q.g.scale.setScalar(q.s); q.g.rotation.z = sin(t * 40) * .05 * q.sh; q.c.rotation.y = t * .7 + i; q.c.scale.setScalar(1 + q.k * .35 + sin(t * 2.4 + i) * .03); });
          // the walls smoke when hearts are gone
          const lost = 5 - o.hearts; if (o.running && lost > 0 && !Q.rm) { smoke -= dt; if (smoke < 0) { smoke = 1.1 - lost * .17; const q = T3[Math.floor(Math.random() * min(3, lost))]; Q.cloud(q.g.position.x + Q.R(-.2, .2), q.s * 1.2, q.g.position.z, Q.R(-.05, .15), .55, 0, 1.6, .7 * q.s, 0x3a3440, .5); } }
          const list = o.running ? o.monsters : DEMO, ids = new Set(list.map(m => m.id)); for (const [id, u] of mons) if (!ids.has(id) && !u.fl) drop(id);
          tg.visible = false;
          for (const m of list) {
            let u = mons.get(m.id); if (u && u.fl) continue; if (!u) u = add(m); u.m = m; if (!o.running) m.x = 60 + m.lane * 12 + sin(t * .4 + m.lane * 2) * 6;
            const p = spot(m); u.in = min(1, u.in + dt * 3); u.jab = max(0, (u.jab || 0) - dt * 5); const w = t * (m.boss ? 3.2 : 5) + u.ph, s = p.s * u.in; u.g.scale.setScalar(s); u.g.position.set(p.x + u.jab * .12 * s, 0, p.z); u.it.g.position.y = u.fly ? .16 + sin(t * 2.4 + u.ph) * .07 : abs(sin(w)) * .055; u.it.g.rotation.z = u.fly ? sin(t * 1.7 + u.ph) * .06 : sin(w) * .06 - u.jab * .16; u.it.update(t + u.ph, dt);
            if (m.target) { tg.visible = true; tg.position.set(p.x, .035, p.z); tg.scale.setScalar(p.s * (1.05 + sin(t * 6) * .04)); }
          }
        },
        key(id) { const u = mons.get(id); if (!u || !P) return; u.jab = 1; const p = spot(u.m); Q.flash(p.x - .2 * p.s, p.s * .5, p.z + .4, 0x9fe8ff, .5 * p.s); },
        kill(id) {
          const u = mons.get(id); if (!u || !P) return; u.fl = 1; const p = spot(u.m), q = T3[u.m.lane], a = q.g.position, y0 = q.s * 1.62, y1 = p.s * .5; q.k = 1;
          const s = Q.sprite(K.TX.soft, 0x80e0ff, 1), c = Q.sprite(K.TX.soft, 0xffffff, 1); s.visible = c.visible = true; s.material.opacity = .9; c.material.opacity = .9; Q.flash(a.x, y0, a.z, 0x80e0ff, 1.1 * q.s);
          Q.tween(130, v => { for (const [n, z] of [[s, 1.1], [c, .45]]) { n.position.set(a.x + (p.x - a.x) * v, y0 + (y1 - y0) * v, a.z + (p.z - a.z) * v + .4); n.scale.setScalar(z * p.s); } }, () => { root.remove(s); root.remove(c); if (Q.dead) return; Q.flash(p.x, y1, p.z + .3, 0xffe8a0, 1.7 * p.s); Q.burst(p.x, y1, p.z + .4, u.m.boss ? 0xffc050 : 0x9fe8ff, u.m.boss ? 90 : 44, { speed: 2.8 * p.s, up: 1.2, grav: 3, life: .7, gain: 2.6 }); Q.puff(p.x, y1, p.z, u.m.boss ? 8 : 5, 0xb8b0c8, 1.1 * p.s); Q.tween(260, v => { u.g.scale.setScalar(max(.001, p.s * (1 - v))); u.g.rotation.y = v * 5; u.g.position.y = v * .5 * p.s; }, () => drop(id)); });
        },
        hit(id, big) { const u = mons.get(id); if (!u || !P) return; u.fl = 1; const p = spot(u.m), q = T3[u.m.lane]; q.sh = 1; Q.tween(170, v => { u.g.position.x = p.x + (q.g.position.x + .3 * q.s - p.x) * v; u.g.position.y = sin(v * PI) * .4 * p.s; }, () => { Q.flash(q.g.position.x, q.s * .7, q.g.position.z + .5, 0xff7050, 1.7 * q.s); Q.puff(q.g.position.x, .3 * q.s, q.g.position.z + .3, 8, 0xa8a0a8, 1.3 * q.s); Q.burst(q.g.position.x, q.s * .7, q.g.position.z + .4, 0xffa060, big ? 60 : 30, { speed: 2.6 * q.s, up: 1.4, grav: 4, life: .7, gain: 2 }); drop(id); }); },
        wave() { T3.forEach((q, i) => Q.later(i * 140, () => { q.k = 1; Q.burst(q.g.position.x, q.s * 1.7, q.g.position.z, 0x90e8ff, 26, { speed: 2.2 * q.s, up: 1.6, grav: 2, life: .9, gain: 2.4 }); })); },
        over() { T3.forEach((q, i) => Q.later(i * 220, () => { q.sh = 1; Q.puff(q.g.position.x, .5 * q.s, q.g.position.z + .3, 8, 0x5a5058, 1.6 * q.s); })); },
      };
    });
  });
  return { ok: !!ok, FOOT, BODY, open: read => openScene(read) };
})();
