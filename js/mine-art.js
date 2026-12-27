/* ===== 單字合成工坊 — the 3D block mine =====
   Presentation only: letters, slots and rewards stay in js/minecraft.js and its DOM. The thing the word names lies in a niche
   behind one ore block per letter; every right letter knocks one away, the finished word sets it free and into the mine cart.
     MineArt.region(diff)   'mc_easy' (hillside quarry) | 'mc_medium' (torch-lit gallery) | 'mc_hard' (deep crystal cave)
     MineArt.open(read)     read() = { w, h, box, word, hint, n, idx, serial }
     one-shots: clang()                                                                                                  */
const MineArt = (() => {
  let openScene = null;
  const ok = typeof PlaneStage !== 'undefined' && PlaneStage.ok && PlaneStage.kit((K, T) => {
    const { THREE, TAU, G, mirror, mixHex, clamp, rngOf } = K, { sin, cos, PI, abs, max, min, round, floor, ceil } = Math, { land, plane, mesh, live } = T;
    const base = { front: 14, depth: 40 }, WHITE = 0xffffff;
    land('mc_easy', Object.assign({}, base, { m: 'day', mm: { keyDir: [-.45, .8, .7], exp: .9, rimI: .8 }, f: ['dirt', 0xa07a50], far: [0x688a90, 0xd8ecf0, 15], nofloor: 1, k: [0x58a050, 0xd08050, 0xffd050], air: 'leaf' }));
    land('mc_medium', Object.assign({}, base, { m: 'clinic', inside: 1, far: 0, nofloor: 1, mm: { key: 0xffe0b0, keyI: 1.7, keyDir: [-.35, .7, .85], hemiS: 0xc8b0a8, hemiG: 0x5c4438, hemiI: .95, rim: 0xffb060, rimI: .5, exp: .95, fogD: .0006, fog: 0x2c2430, mid: 0x2c2430, mist: 0 }, f: ['stone', 0x808088], k: [0x707080, 0xf0a040, 0xffd050], air: 0 }));
    land('mc_hard', Object.assign({}, base, { m: 'mystic', inside: 1, far: 0, nofloor: 1, mm: { key: 0xe8f0ff, keyI: 1.6, keyDir: [-.35, .7, .85], hemiS: 0x90a8f8, hemiG: 0x40507a, hemiI: 1.05, rim: 0x70e0ff, rimI: .7, exp: .95, fogD: .0006, fog: 0x1c2040, mid: 0x1c2040, mist: 0 }, f: ['stone', 0x606880], k: [0x5060a0, 0x60d8f0, 0xb080ff], air: 'star' }));

    // block faces: 12 × 12 pixels, drawn once, kept hard-edged up close
    const texs = {}, FACE = {
      grass: [0x6cae48, .16], dirt: [0x9a7048, .2, 0x7a5434, 9], stone: [0x8c8c96, .13, 0x74747e, 10], dark: [0x585a6c, .14, 0x464858, 10], deep: [0x4c5880, .14, 0x3c4668, 10], plank: [0xb08450, .1, 'p'],
      coal: [0x8c8c96, .1, 0x2c2c38, 7, 1], gold: [0x8c8c96, .1, 0xffd040, 7, 1], diamond: [0x5a6488, .1, 0x70f0f0, 7, 1], emerald: [0x5a6488, .1, 0x60f090, 7, 1], ruby: [0x5a6488, .1, 0xff7088, 7, 1], copper: [0x9a7048, .12, 0xf09050, 7, 1], clay: [0x9a7048, .12, 0xd8dce8, 7, 1],
    };
    const face = id => { if (texs[id]) return texs[id]; const [base, v, c2, n, ore] = FACE[id], N = 12, c = document.createElement('canvas'), M = 8; c.width = c.height = N * M; const x = c.getContext('2d', { willReadFrequently: true }), r = rngOf(id.length * 97 + id.charCodeAt(0) * 13), px = (i, j, col) => { x.fillStyle = mixHex(col, r() > .5 ? WHITE : 0, r() * v); x.fillRect(i * M, j * M, M, M); };
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) px(i, j, base);
      if (c2 === 'p') for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { if (j % 4 === 3 || (i === (j >> 2) * 5 % 11)) px(i, j, 0x7c5830); }
      else if (c2 !== undefined) for (let k = 0; k < n; k++) { const i = 1 + (r() * (N - 3) | 0), j = 1 + (r() * (N - 3) | 0); px(i, j, c2); px(i + 1, j, c2); if (r() > .4) px(i, j + 1, c2); if (ore) px(i + 1, j + 1, mixHexN(c2, WHITE, .4)); }
      x.strokeStyle = 'rgba(20,16,30,.32)'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, N * M - 3, N * M - 3); // edges, so blocks read one by one
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return texs[id] = t; };
    const mixHexN = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
    const LOOK = { mc_easy: { wall: ['dirt', 'dirt', 'stone', 'clay'], top: 'grass', floor: 'grass', ore: ['copper', 'coal', 'clay', 'gold'], back: 'dirt', cry: 0 }, mc_medium: { wall: ['stone', 'stone', 'dark', 'coal'], top: 'stone', floor: 'dirt', ore: ['coal', 'gold', 'copper', 'gold'], back: 'dark', cry: 0 }, mc_hard: { wall: ['dark', 'deep', 'deep', 'diamond'], top: 'dark', floor: 'dark', ore: ['diamond', 'emerald', 'ruby', 'diamond'], back: 'deep', cry: 1 } };
    const BITS = { copper: 0xc88850, coal: 0x60606c, clay: 0xc8b8a8, gold: 0xe8c050, diamond: 0x70d8e0, emerald: 0x60d088, ruby: 0xe87088 };

    openScene = (read, region) => live(Q => {
      const { root } = Q, L = LOOK[region] || LOOK.mc_easy, r = rngOf(region.length * 31 + 5), U = .6, box = Q.own(new THREE.BoxGeometry(1, 1, 1)), mats = {}, D = new THREE.Object3D();
      const mat = id => mats[id] || (mats[id] = Q.own(new THREE.MeshStandardMaterial({ map: face(id), roughness: .92, metalness: 0 })));
      // the wall with its niche, the floor, and pillars of timber
      const sets = {}, put = (id, x, y, z, s) => (sets[id] || (sets[id] = [])).push([x, y, z, s || U]);
      for (let i = -12; i <= 12; i++) { const top = region === 'mc_easy' ? 6 + round(sin(i * .7) * 1.2 + r()) : 11; for (let j = 0; j < top; j++) { if (abs(i) <= 2 && j < 3) continue; const z = -.32 - floor(r() * 2) * .12 - (abs(i) > 5 && r() > .6 ? .3 : 0) - (j > 5 ? .3 : 0) + (abs(i) > 6 ? (abs(i) - 6) * .3 : 0); put(j === top - 1 ? L.top : L.wall[(r() * r() * 4) | 0], i * U, (j + .5) * U, z); } }
      for (let i = -2; i <= 2; i++) { for (let j = 0; j < 3; j++) put(L.back, i * U, (j + .5) * U, -1.72); for (let k = 0; k < 2; k++) put(L.back, i * U, -.5 * U + .01, -.6 - k * U); }
      for (let k = 0; k < 3; k++) { for (const i of [-3, 3]) for (let j = 0; j < 3; j++) put(L.back, i * U, (j + .5) * U, -.93 - k * U); for (let i = -3; i <= 3; i++) put(L.back, i * U, 3.5 * U, -.93 - k * U); }
      for (let i = -14; i <= 14; i++) for (let k = 0; k < 14; k++) put(r() > .86 ? L.wall[2] : L.floor, i * U, -.5 * U - floor(r() * 1.12) * .04, .2 + k * U);
      for (const id in sets) { const m = new THREE.InstancedMesh(box, mat(id), sets[id].length); sets[id].forEach(([x, y, z, s], i) => { D.position.set(x, y, z); D.scale.setScalar(s); D.rotation.set(0, 0, 0); D.updateMatrix(); m.setMatrixAt(i, D.matrix); }); m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; root.add(m); }
      const frame = mesh(A => { mirror(q => { A(G.box(.3, 2.2, .34), [q * 1.72, 1.1, .12], { c: 0xa87848 }); A(G.box(.36, .12, .4), [q * 1.72, .06, .12], { c: 0x805830 }); A(G.box(.1, .42, .1), [q * 1.72, 1.45, .36], { r: [.4, 0, 0], c: 0x7a5030 }); A(G.box(.13, .14, .13), [q * 1.72, 1.68, .45], { r: [.4, 0, 0], c: 0xffb850, k: [0, .3, 0, 0] }); }); A(G.box(4, .3, .38), [0, 2.32, .12], { c: 0x9a6c40 }); if (L.cry) for (const [x, y, z, s, c] of [[-2.75, 0, .5, 1, 0x70e0f0], [-3, 0, .8, .6, 0xb090ff], [3.2, 0, .4, .9, 0xb090ff], [3.5, 0, .7, .6, 0x70e0f0], [-2.4, 3.2, .1, .5, 0x70e0f0]]) for (let i = 0; i < 4; i++) A(G.cone(.1 * s, .7 * s * (1 - i * .15), 6), [x + sin(i * 2) * .13 * s, y + .3 * s, z + cos(i * 2) * .1], { r: [cos(i * 2) * .4, 0, -sin(i * 2) * .5], c, k: [0, .14, 0, .5] }); }); root.add(frame);
      const torch = [-1, 1].map(q => { const s = Q.sprite(K.TX.soft, 0xffa040, 1), c = Q.sprite(K.TX.soft, 0xffe0a0, 1); s.position.set(q * 1.72, 1.84, .6); c.position.set(q * 1.72, 1.8, .62); s.visible = c.visible = true; return [s, c]; });
      // the way out: rails and a cart that keeps the last three finds
      const cart = new THREE.Group(); root.add(mesh(A => { for (const z of [1.02, 1.62]) A(G.box(8, .05, .07), [4.2, .04, z], { c: 0x9aa0b0 }); for (let i = 0; i < 16; i++) A(G.box(.14, .04, .86), [.5 + i * .5, .01, 1.32], { c: 0x805830 }); })); cart.add(mesh(A => { A(G.box(1.06, .1, .72), [0, .26, 0], { c: 0x5c6070 }); mirror(q => { A(G.box(1.1, .44, .07), [0, .46, q * .37], { c: 0x788098 }); A(G.box(.07, .44, .74), [q * .53, .46, 0], { c: 0x6a7288 }); A(G.box(1.18, .07, .1), [0, .7, q * .38], { c: 0xa0a8bc }); for (const x of [-.32, .32]) A(G.cyl(.14, .14, .07, 16), [x, .16, q * .32], { r: [PI / 2, 0, 0], c: 0x40434f }); }); })); cart.add(Q.blob(1.3, .9)); cart.position.set(2.28, 0, 1.32); root.add(cart); const kept = [];
      const hero = Q.doll('human hair=short:4a3020 hat=helmet:f0b030 top=30a8a0 bot=3a50a0'), pick = new THREE.Group(); pick.add(mesh(A => { A(G.box(.07, .86, .07), [0, .34, 0], { c: 0x9a6a3c }); A(G.box(.62, .1, .1), [0, .76, 0], { c: 0x78d8e0 }); mirror(q => A(G.box(.14, .1, .09), [q * .36, .7, 0], { r: [0, 0, -q * .6], c: 0x58b8c8 })); })); hero.g.add(pick);
      // letter blocks, debris
      const blocks = [], dm = new THREE.InstancedMesh(box, Q.own(new THREE.MeshStandardMaterial({ roughness: .9 })), 90), bits = []; dm.frustumCulled = false; dm.count = 0; root.add(dm); const cc = new THREE.Color();
      let P = null, key = '', S = 100, serial = -1, idx = 0, hit = 0, joy = 0, bad = 0, hx = -1.5, prod = null, out = 0, cartK = 0;
      const glow = Q.sprite(K.TX.soft, 0xffe8b0, 1); glow.position.set(0, .85, -1.2); glow.visible = true;
      const shatter = (b, n) => { const c = BITS[b.id] || 0x909090; for (let i = 0; i < n; i++) { if (bits.length >= 90) bits.shift(); bits.push({ x: b.x + Q.R(-.3, .3) * b.s, y: b.y + Q.R(-.3, .3) * b.s, z: .3, vx: Q.R(-1.5, 1.5), vy: Q.R(.6, 2.6), vz: Q.R(.4, 2), s: Q.R(.05, .13), a: Q.R(0, 6), l: 1.1, c: r() > .5 ? c : mixHexN(c, 0x50423c, .5) }); } };
      const layBlocks = n => { blocks.forEach(b => { root.remove(b.m); }); blocks.length = 0; const rows = n <= 3 ? 1 : n <= 8 ? 2 : 3, cols = ceil(n / rows), s = min(2.9 / cols, 1.76 / rows, .84); for (let i = 0; i < n; i++) { const row = floor(i / cols), inRow = min(cols, n - row * cols), m = new THREE.Mesh(box, mat(L.ore[(i * 7 + n) % 4])), x = (i % cols - (inRow - 1) / 2) * s, y = (rows - 1 - row + .5) * s; m.position.set(x, y, -.32); root.add(m); blocks.push({ m, x, y, s: s * .985, k: -i * .06, id: L.ore[(i * 7 + n) % 4], sh: 0 }); } };
      const dropProd = () => { if (prod) { root.remove(prod.g); prod.it.dispose(); prod = null; } };
      return {
        frame(dt, t) {
          const o = read(), b = o.box; if (b && b.h > 20) { const k = [o.w, o.h, b.x, b.y, b.w, b.h].map(round).join(); if (k !== key) { key = k; S = min(b.h / 3.1, b.w / 4.3); P = plane({ W: o.w, H: o.h, S, gy: b.y + b.h * .5 + S * 1.12, eye: 1.7, fov: 30 }); P.dx = (o.w / 2 - (b.x + b.w / 2)) / S; } } if (!P) return; P.apply();
          if (o.serial !== serial) { // a new word: the last find goes into the cart, new blocks grow
            if (prod && out) { const old = prod; prod = null; const p0 = old.g.position.clone(); kept.push(old); Q.tween(520, v => { const slot = kept.indexOf(old); if (slot < 0) return; old.g.position.set(p0.x + (cart.position.x + (slot - 1) * .3 - p0.x) * v, p0.y + (.42 - p0.y) * v + sin(v * PI) * .9, p0.z + (1.32 - p0.z) * v); old.g.scale.setScalar(1.55 + (.5 - 1.55) * v); old.g.rotation.y = v * TAU; }, () => { old.in = 1; cartK = 1; }); while (kept.length > 3) { const x = kept.shift(); root.remove(x.g); x.it.dispose(); } } else dropProd();
            serial = o.serial; idx = 0; out = 0; layBlocks(o.n); const it = ArcadeItems.build(o.hint, o.word.toLowerCase()), g = new THREE.Group(); g.add(it.g); g.position.set(0, .12, -1.15); g.scale.setScalar(1.45); root.add(g); prod = { it, g }; }
          while (idx < o.idx && idx < blocks.length) { const q = blocks[idx]; q.go = 1; hit = 1; Q.later(110, () => { root.remove(q.m); shatter(q, Q.rm ? 6 : 14); Q.flash(q.x, q.y, .2, BITS[q.id], .6); }); idx++; if (idx >= blocks.length) { joy = 3.2; Q.later(300, () => { out = .001; Q.flash(0, .9, .3, 0xffe8a0, 1.3); Q.burst(0, .9, .4, 0xffe080, 44, { speed: 2.3, up: 1.4, grav: 2.4, life: 1, gain: 2.2 }); }); } }
          hit = max(0, hit - dt * 3.6); joy = max(0, joy - dt); bad = max(0, bad - dt); cartK = max(0, cartK - dt * 2);
          for (const q of blocks) { if (q.k < 1) { q.k = min(1, q.k + dt * 3.4); const e = max(.001, q.k); q.m.scale.setScalar(q.s * (1 - (1 - e) ** 3)); q.m.visible = q.k > 0; } q.sh = max(0, q.sh - dt * 3); if (!q.go) q.m.position.x = q.x + sin(t * 46) * .025 * q.sh; }
          const nx = blocks[min(idx, blocks.length - 1)], want = !nx || idx >= blocks.length ? -1.75 : nx.x - .82; hx += (want - hx) * min(1, dt * 6); const mv = abs(want - hx) > .06;
          hero.g.position.set(hx, joy > 0 ? abs(sin(t * 8)) * .13 : 0, 1); hero.g.rotation.y = joy > 0 ? .3 : 2.35; if (joy > 0 || idx === 0 && !hit) hero.g.rotation.y = joy > 0 ? .3 : .95; hero.walk = mv ? .6 : 0; hero.cheer = joy > 0 ? 1 : hit > .5 ? .5 : 0; hero.hurt = bad > .2 ? .5 : 0; hero.g.scale.setScalar(.95); hero.update(t, dt);
          const sw = hit > 0 ? sin(min(1, (1 - hit) * 1.7) * PI) : 0; pick.position.set(-.36, .42 + sw * .1, .2); pick.rotation.set(.35 + sw * 1.15, .5, .12);
          if (prod) { prod.it.update(t, dt); if (out) { out = min(1, out + dt * 1.7); const e = 1 - (1 - out) ** 3; prod.g.position.set(0, .12 + e * .2 + sin(t * 2) * .03 * e, -1.15 + e * 1.75); prod.g.scale.setScalar(1.45 + e * .1); prod.g.rotation.y = (1 - e) * -TAU + sin(t * .8) * .3 * e; } }
          kept.forEach((q, i) => { q.it.update(t, dt); if (q.in) { q.g.position.set(cart.position.x + (i - (kept.length - 1) / 2) * .32, .42 + sin(cartK * 9) * .05 * cartK, 1.32); q.g.scale.setScalar(.5); q.g.rotation.y = -.2; } }); cart.rotation.z = sin(cartK * 14) * .04 * cartK;
          glow.scale.setScalar(2.4); glow.material.opacity = .24 + sin(t * 1.4) * .03; torch.forEach(([s, c], i) => { const f = sin(t * 5 + i * 2) * .04 + sin(t * 8.3 + i) * .03; s.scale.setScalar(1.05 + f); s.material.opacity = .42; c.scale.set(.32, .46 + f, 1); c.material.opacity = .8; });
          let n = 0; for (let i = bits.length; i--;) { const q = bits[i]; q.l -= dt; if (q.l <= 0) { bits.splice(i, 1); continue; } q.vy -= 8 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < q.s / 2) { q.y = q.s / 2; q.vy *= -.35; q.vx *= .7; q.vz *= .7; } q.a += dt * 6; }
          for (const q of bits) { D.position.set(q.x, q.y, q.z); D.rotation.set(q.a, q.a * .7, 0); D.scale.setScalar(q.s * min(1, q.l * 4)); D.updateMatrix(); dm.setMatrixAt(n, D.matrix); dm.setColorAt(n++, cc.setHex(q.c)); } dm.count = n; dm.instanceMatrix.needsUpdate = true; if (dm.instanceColor) dm.instanceColor.needsUpdate = true;
        },
        clang() { bad = .7; hit = 1; const q = blocks[idx]; if (q) { q.sh = 1; Q.later(110, () => { Q.flash(q.x, q.y, .3, 0xffffff, .4); if (!Q.rm) Q.burst(q.x, q.y, .3, 0xffd890, 10, { speed: 2, up: .6, grav: 4, life: .4, gain: 2 }); }); } },
        end() { dropProd(); kept.forEach(q => q.it.dispose()); },
      };
    });
  });
  return { ok: !!ok, open: (read, region) => openScene(read, region), region: d => 'mc_' + d };
})();
