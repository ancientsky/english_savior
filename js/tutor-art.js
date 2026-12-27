/* ===== 打字訓練營 — the 3D summer camp =====
   Presentation only: js/tutor.js keeps the lessons, the keyboard and the stars as DOM. A camper hops along a path of
   giant key caps that carry the coming letters in the colour of the finger that types them: one right key, one hop.
     TutorArt.region(lessonId)  'tu_wood' | 'tu_lake' | 'tu_peak'
     TutorArt.open(read)        read() = { w, h, box, mode: 'select'|'lesson'|'end', caps: [{ ch, col, gap }], idx, pct }
     one-shots: hop(), trip(), cheer(stars)                                                                          */
const TutorArt = (() => {
  let openScene = null;
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, extrude, mirror, mixHex, clamp } = K, { sin, cos, PI, abs, max, min, round } = Math, { land, plane, mesh, live } = T, O = [0, 0, 0];
    const camp = (x, z, s) => (b, c, L) => { const { A } = c; // a ridge tent and a fire ring
      for (const [X, Z, S, col] of [[x, z, s, 0xe87848], [x + 3.4 * s, z - 1.6, s * .9, 0x48a0c8], [-x * .9, z - .6, s, 0xf0c048]]) { A(extrude([[-1.1, 0], [0, 1.5], [1.1, 0]].map(p => p.map(v => v * S)), 1.9 * S, .02), [X, 0, Z - 1.9 * S], { c: col, c2: mixHex(col, 0xffffff, .25) }); A(extrude([[-.34, 0], [0, 1.05], [.34, 0]].map(p => p.map(v => v * S)), .03), [X, .01, Z + .02], { c: 0x3a2c38 }); mirror(q => A(G.cyl(.03 * S, .03 * S, 1.75 * S, 6), [X + q * .5 * S, .8 * S, Z + .06], { r: [0, 0, q * .64], c: 0x7a5434 })); L.blobs.push({ x: X, z: Z - .8 * S, rx: 1.4 * S }); }
    };
    const base = { depth: 54, front: 16 };
    land('tu_wood', Object.assign({}, base, { m: 'day', mm: { exp: .93, rimI: 1 }, f: ['grass', 0x70b050], far: [0x688a90, 0xd8ecf0, 13], rows: [{ w: 'pine', z: -8, n: 13, s: 2, gap: [-1.8, 1.8] }, { w: 'oak', z: -13, n: 12, s: 2.6 }], k: [0x4c9058, 0xe86848, 0xffd050], air: 'leaf', props: 'flower@-3.4,-1.8 flower@3.6,-1.6 shroom@-5.4,-2.4 shroom@5.6,-2 flower@7.4,-1.8 flower@-7.6,-1.6 flag@1.6,-6 lamp@-2,-5.4', extra: camp(-5.2, -4.6, 1) }));
    land('tu_lake', Object.assign({}, base, { m: 'beach', mm: { exp: .86, fogD: .0007, mist: .1, rimI: .8 }, f: ['sand', 0xdcc890], sea: 1, depth: 23, far: [0x5a90a0, 0xd8f0f0, 10], rows: [{ w: 'palm', z: -6, n: 7, s: 1.7, gap: [-3, 3], w2: 2.8 }], k: [0x48a868, 0x48b0e0, 0xffd860], air: 0, props: 'starfish@-3.2,-1.6 starfish@4.4,-1.4 wave@0,-7.4 wave@4.6,-7.6 wave@-5,-7.8 flag@2.4,-5 lantern@-2.6,-4.6', extra: camp(-5.4, -4.2, .95) }));
    land('tu_peak', Object.assign({}, base, { m: 'dusk', mm: { exp: .92 }, f: ['grass', 0x8a9a50], far: [0x7a6888, 0xf8e0d0, 21], rows: [{ w: 'pine', z: -9, n: 13, s: 2.1, gap: [-3, 3] }], land: ['peaks', 0, -20, 2], k: [0x5a7850, 0xe07848, 0xffd070], air: 'fly', props: 'lantern@-3.2,-3 lantern@3.4,-3.2 shroom@-5.4,-2 flower@5.4,-1.8 flower@-7,-2 leaves@7.4,-1.8', extra: camp(-5.2, -4.8, 1) }));

    // letters painted once and kept
    const tex = new Map(), cv = () => { const c = document.createElement('canvas'); c.width = c.height = 128; return c; };
    const letter = ch => { let t = tex.get(ch); if (t) return t; const c = cv(), x = c.getContext('2d', { willReadFrequently: true }), s = ch === ' ' ? '␣' : ch; let f = 96; x.textAlign = 'center'; x.textBaseline = 'middle'; do { x.font = `900 ${f}px "Noto Sans TC", system-ui, sans-serif`; f -= 6; } while (f > 16 && x.measureText(s).width > 116); x.fillStyle = '#33241a'; x.fillText(s, 64, 70); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; tex.set(ch, t); return t; };

    openScene = read => live(Q => {
      const { root } = Q, stage = new THREE.Group(), fire = new THREE.Group(), caps = new Map(), SP = 1.28; root.add(stage, fire);
      const hero = Q.doll(typeof RpgCast.heroSpec === 'function' ? RpgCast.heroSpec(GameEngine.getEquippedSkin()) : 'human hair=short:5a3a20 top=4a88c8 bot=3a4a6a');
      const pals = [['bear a=c08850 top=5a9a50 bot=4a5a3a scarf=f0c040', 1.25, .05, -.7], ['rabbit a=fff4f8 top=f0a0c0 dress bow=ff80a8', -1.95, -.7, .5]].map(([s, x, z, r]) => { const d = Q.doll(s); d.g.position.set(x, 0, z); d.g.rotation.y = r; d.g.scale.setScalar(.9); return d; });
      // campfire: logs, stones and a soft flame
      fire.add(mesh(A => { for (let i = 0; i < 9; i++) { const a = i * TAU / 9; A(G.ico(.12, 1), [cos(a) * .42, .06, sin(a) * .42], { c: i % 2 ? 0x8a8a94 : 0xa0a0a8 }); } for (let i = 0; i < 5; i++) { const a = i * TAU / 5; A(G.cyl(.055, .065, .62, 8), [cos(a) * .13, .22, sin(a) * .13], { r: [sin(a) * .7, 0, -cos(a) * -.7], c: 0x7a4e30 }); } })); fire.position.set(-.45, 0, .55);
      const fl = [0, 1, 2].map(i => { const s = Q.sprite(K.TX.soft, [0xff7020, 0xffa030, 0xffe080][i], 1); root.remove(s); fire.add(s); s.visible = true; return s; });
      let P = null, key = '', S = 100, cx = 0, p = -1, at = -1, hop = 0, trip = 0, joy = 0, from = -1, md = '', pct = 0;
      const capX = (L, i) => { let x = i * SP; for (let j = 0; j <= i && j < L.length; j++) if (L[j].gap) x += .45; return x; }, capY = i => i < 0 ? 0 : .1 + sin(i * 1.7) * .07, capZ = i => i < 0 ? 0 : sin(i * 2.3) * .16;
      const make = (c, i) => { const col = parseInt(c.col.slice(1), 16), g = new THREE.Group(), m = mesh(A => { A(G.rbox(1.06, .3, 1.02, .09, 3), [0, .15, 0], { c: mixHex(col, 0x2a1c18, .32) }); A(G.rbox(.9, .2, .84, .09, 3), [0, .37, -.03], { r: [.42, 0, 0], c: col, c2: mixHex(col, 0xffffff, .3) }); }), q = new THREE.Mesh(new THREE.PlaneGeometry(.7, .7), Q.own(new THREE.MeshBasicMaterial({ map: letter(c.ch), transparent: true, depthWrite: false, fog: false }))); q.rotation.x = -HF + .42; q.position.set(0, .483, .022); g.add(m, q, Q.blob(1.35, 1.2)); g.userData.q = q; stage.add(g); return { g, i, s: 0, dn: 0, ch: c.ch }; };
      const HF = PI / 2, clear = () => { for (const c of caps.values()) { Q.kill(c.g); c.g.userData.q.material.dispose(); } caps.clear(); };
      return {
        frame(dt, t) {
          const o = read(), b = o.box, L = o.caps || []; if (b && b.h > 20) { const U = o.mode === 'lesson' ? [4.4, 2.45] : [4.2, 2.6], k = [o.w, o.h, b.x, b.y, b.w, b.h].map(round).join() + o.mode; if (k !== key) { key = k; S = min(b.h / U[1], b.w / U[0]); cx = b.x + b.w * (o.mode === 'lesson' ? .36 : .5); P = plane({ W: o.w, H: o.h, S, gy: o.mode === 'lesson' ? b.y + b.h - S * .42 : b.y + b.h * .5 + S * U[1] * .36, eye: o.mode === 'lesson' ? 3.1 : 1.7, fov: 30 }); } } if (!P) return;
          pct += ((o.pct || 0) - pct) * min(1, dt * 2); const drift = o.mode === 'lesson' ? (pct - .5) * 5 : 0; P.dx = (o.w / 2 - cx) / S + drift; P.apply(); stage.position.x = drift;
          if (o.mode !== md || o.fresh !== P.fresh) { md = o.mode; P.fresh = o.fresh; clear(); p = at = from = o.idx - 1; hop = 0; fire.visible = md !== 'lesson'; pals.forEach(d => { d.g.visible = md !== 'lesson'; }); }
          joy = max(0, joy - dt); trip = max(0, trip - dt);
          if (md === 'lesson') {
            if (o.idx - 1 !== at) { from = at; at = o.idx - 1; hop = 1; } hop = max(0, hop - dt * 4.6); p += (at - p) * min(1, dt * 7);
            for (let i = max(0, at - 3); i < min(L.length, at + 8); i++) { let c = caps.get(i); if (c && c.ch !== L[i].ch) { Q.kill(c.g); caps.delete(i); c = null; } if (!c) caps.set(i, c = make(L[i], i)); }
            const f0 = Math.floor(p), pX = i => i < 0 ? -1.15 : capX(L, i), px = pX(f0) + (pX(f0 + 1) - pX(f0)) * (p - f0);
            for (const [i, c] of caps) { if (i < at - 4 || i > at + 9) { Q.kill(c.g); caps.delete(i); continue; } c.s = min(1, c.s + dt * 4); const now = i === at + 1; c.dn += ((i <= at ? 1 : 0) - c.dn) * min(1, dt * 9); c.g.position.set(capX(L, i) - px, capY(i) - c.dn * .16 + (now ? .07 + sin(t * 4) * .035 : 0), capZ(i)); c.g.scale.setScalar(c.s * (now ? 1.08 : 1)); c.g.userData.q.material.opacity = i <= at ? .35 : 1; }
            const u = 1 - hop, e = u * u * (3 - 2 * u), hx = (pX(from) + (pX(at) - pX(from)) * e) - px, top = i => i < 0 ? 0 : capY(i) + .3; hero.g.position.set(drift + hx + (trip > 0 ? sin(t * 38) * .05 * trip : 0), top(from) + (top(at) - top(from)) * e + sin(u * PI) * (hop > 0 ? .5 : 0), capZ(from) + (capZ(at) - capZ(from)) * e); hero.g.rotation.y = .62; hero.g.rotation.z = trip > 0 ? sin(t * 20) * .16 * trip : 0; hero.g.scale.setScalar(.92);
          } else { hero.g.position.set(-1.35 + (md === 'end' ? 1.2 : 0), joy > 0 ? abs(sin(t * 8)) * .16 : 0, md === 'end' ? .9 : .3); hero.g.rotation.set(0, md === 'end' ? 0 : .45, 0); hero.g.scale.setScalar(1); fire.position.x = md === 'end' ? .95 : -.35; fl.forEach((s, i) => { s.position.y = .34 + i * .1 + sin(t * (7 + i * 2) + i) * .03; s.scale.set(.85 - i * .22 + sin(t * 9 + i * 2) * .05, 1.1 - i * .22 + sin(t * 8 + i) * .08, 1); s.material.opacity = .5; }); if (!Q.rm && Math.random() < dt * 3) K.emit(fire.position.x + Q.R(-.15, .15), .6, .5, Q.R(-.1, .1), Q.R(.5, 1), 0, 1.6, .7, [1.6, .7, .2], -.1, 1); }
          hero.cheer = joy > 0 ? 1 : hop > .2 ? .7 : 0; hero.hurt = trip > .2 ? .5 : 0; hero.update(t, dt); pals.forEach((d, i) => { if (!d.g.visible) return; d.cheer = joy > 0 ? 1 : 0; d.talk = joy > 0 ? 0 : sin(t * .5 + i * 3) > .5 ? .6 : 0; d.g.position.y = joy > 0 ? abs(sin(t * 7 + i)) * .14 : 0; d.update(t + i * 2, dt); });
        },
        hop() { const x = hero.g.position.x, y = hero.g.position.y; Q.puff(x, y + .1, .4, 3, 0xffffff, .5); if (!Q.rm) Q.burst(x + .5, y + .3, .5, 0xffe080, 12, { speed: 1.6, up: 1, grav: 3, life: .5, gain: 2 }); },
        trip() { trip = .6; Q.puff(hero.g.position.x, hero.g.position.y + .3, .4, 4, 0xd8c8b8, .6); },
        cheer(n) { joy = 7; for (let i = 0; i < 3 + n * 2; i++) Q.later(200 + i * 300, () => { const x = Q.R(-3, 3), y = Q.R(1.9, 3.1), c = [0xff7090, 0xffd050, 0x70d0ff, 0x90e080][i % 4]; Q.flash(x, y, -2, c, 1.1); Q.burst(x, y, -2, c, 46, { speed: 2.6, up: .4, grav: 1.7, life: 1.2, gain: 2.8 }); }); },
        end() { clear(); },
      };
    });
  });
  return { ok: !!ok, open: read => openScene(read), region: id => id >= 13 ? 'tu_peak' : id >= 8 ? 'tu_lake' : 'tu_wood' };
})();
