/* ===== Plane Stage — one 3D stage for the arcade games =====
   Six games (單字彈弓, 拼字跑酷, 單字魔法師, 英語節奏星, 魔法聽力, 打工大亂鬥) borrow the canvas that js/relic-art.js owns.
   This file is what they share:
     mount(key, o)      puts the picture behind a game's own 2D canvas or DOM and looks after it: claiming the canvas,
                        building the region, leaving the zone, a lost WebGL context. The game keeps running on its flat
                        look until the 3D one is up, so nothing ever waits.
     kit(fn)            RelicArt.extend plus helpers; the *-art.js files register their regions and scenes through it.
     kit helper plane() a camera that looks straight along −z, set so that the plane z = 0 covers the game's logical
                        canvas exactly: X(px) / Y(px) give the world position of a logical pixel, and labels drawn on
                        the 2D canvas land on the 3D bodies. The eye may sit higher than the middle (lens shift), so
                        the ground is seen from above without bending anything.
   A scene is { frame(dt), close() } plus whatever its game wants to tell it. Load after js/rpg-art.js.
*/
const PlaneStage = (() => {
  const ok = typeof RelicArt !== 'undefined' && !!RelicArt.extend && typeof RpgArt !== 'undefined' && RpgArt.ok && typeof RpgCast !== 'undefined' && RpgCast.ok;

  /* o: { box: element that carries the state classes, host: element the picture goes into (first child, behind),
          zone: the zone's <main>, onChange(scene|null) }                                                        */
  function mount(key, o) {
    const none = { scene: null, set() { return Promise.resolve(null); }, show() {}, hide() {}, drop() {}, ok: false };
    if (!ok || !o.host || !o.box) return none;
    const lease = RelicArt.lease(key), el = document.createElement('div');
    el.className = 'ps-art'; el.setAttribute('aria-hidden', 'true'); o.host.insertBefore(el, o.host.firstChild);
    let shown = false, lost = false, tok = 0, want = null, now = null, job = null;
    const S = { scene: null, ok: true, get shown() { return shown; } };
    const tell = () => { o.box.classList.toggle('has-art', !!S.scene); if (o.onChange) o.onChange(S.scene); };
    S.drop = () => { tok++; job = null; now = null; if (S.scene) { const s = S.scene; S.scene = null; s.close(); } o.box.classList.remove('art-loading'); tell(); };
    // the picture for `id`; make() opens the live scene once that region is up
    S.set = (id, make) => {
      want = { id, make };
      if (!shown || lost) return Promise.resolve(null); // a lost picture is asked for again when the browser gives it back
      if (now === id && S.scene) return Promise.resolve(S.scene);
      if (job && job.id === id) return job.p;
      const j = { id }; j.p = build(j, id, make); job = j; return j.p;
    };
    async function build(j, id, make) {
      const mine = ++tok, up = lease.claim(el); o.box.classList.toggle('can-art', !!up);
      if (!up) { S.drop(); return null; }
      o.box.classList.add('art-loading'); lease.show(true); RelicArt.resize();
      try {
        await lease.setRegion(id);
        if (mine !== tok) return null;
        if (!RelicArt.ok()) throw new Error('no picture');
        if (S.scene) { const s = S.scene; S.scene = null; s.close(); }
        lease.setMode('battle', { cut: true });
        S.scene = make(); now = id; job = null; o.box.classList.remove('art-loading'); RelicArt.resize(); tell(); return S.scene;
      } catch (e) { console.warn('[' + key + ' art]', e); if (mine === tok) S.drop(); return null; }
    }
    S.show = () => { if (shown) return; shown = true; if (want) S.set(want.id, want.make); };
    S.hide = () => { if (!shown) return; shown = false; S.drop(); lease.show(false); if (o.onHide) o.onHide(); };
    if (o.zone) new MutationObserver(() => { if (!o.zone.classList.contains('active')) S.hide(); }).observe(o.zone, { attributes: true, attributeFilter: ['class'] });
    // the graphics card dropped the picture: back to the flat look at once, and 3D again when the browser restores it
    document.addEventListener('webglcontextlost', e => { if (e.target.classList && e.target.classList.contains('rl-canvas')) lost = true; if (!shown || !el.querySelector('canvas')) return; S.drop(); o.box.classList.remove('can-art'); }, true);
    document.addEventListener('webglcontextrestored', () => { setTimeout(() => { lost = false; if (shown && want && !S.scene && RelicArt.ok()) S.set(want.id, want.make); }, 600); }, true);
    RelicArt.onLost(() => { if (shown) { S.drop(); o.box.classList.remove('can-art'); } });
    return S;
  }

  // ------------------------------------------------------------------------------------------------ building kit
  function kit(fn) {
    if (!ok) return false;
    return RelicArt.extend(K => {
      const { THREE, TAU, isTouch, G, Bag, uber, surface, mixHex, rngOf, lerp, clamp, smooth, skyDome, mist, motes, petals, ranges, cloudSea, newLists, finishGroup, plainTex, TX, GOLD, SM, ME, GL, cam } = K, { sin, cos, PI, abs } = Math;
      const { MOOD_KIT, SURF, WALL, PROP, LAND, SZ } = RpgArt.parts, V3 = (...a) => new THREE.Vector3(...a);
      const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

      /* land(id, Q) — a stretch of country seen from the side, ground top at y 0, played on at z 0.
         Q: { m: MOOD_KIT name, mm: mood overrides, s: sky overrides, f: [surface, colour], sea: 1 water behind,
              far: [rock, snow, height], rows: [{ w: WALL piece, k, z, n, s, h, gap: [x0, x1] }], props: 'name@x,z,scale …' from PROP,
              land: [LAND piece, x, z, scale], k: colours, air, inside: 1 (no far hills), front: where the floor ends (z), extra(b, c, L) }                       */
      function land(id, Q) {
        const MD = MOOD_KIT[Q.m], mood = Object.assign({ keyDir: [-.35, .75, .6], hemiI: 1.15, rimI: 1.5, fogD: .0026, fogH: .012, sat: 1.12, tint: 0xffffff, glow: .8, env: .8, skyI: 1, lampI: 0, shaft: .4, mist: .5, back: 0, flame: 1 }, MD.m, Q.mm);
        const mk = (o, sd) => () => surface(Object.assign({ size: SZ, seed: sd, base: '#ffffff' }, o)), seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 900;
        K.PAL[id] = { stone: Q.f[1], stoneDark: mixHex(Q.f[1], 0x201820, .4), accent: Q.k[0], accent2: Q.k[1], gold: GOLD, glow: 0xffc060, fog: mood.fog, ink: 0x101018 };
        K.MOOD[id] = { base: mood }; K.VEIL[id] = mood.mid; K.TEXTURES[id] = { wall: mk(SURF[Q.wall || 'brick'], 40), relief: mk({ rough: .12, mottle: .1, strength: .45, grainScale: 3 }, 50), floor: mk(SURF[Q.f[0]], 60 + seed % 30), ground: mk(SURF.dirt, 44) };
        K.SHOTS[id] = { battle: { pos: [0, 2.6, 17], look: [0, 2.6, 0], fov: 28, fit: 0, lift: 0 } };
        K.BUILD[id] = (E, M) => {
          const r = rngOf(seed + 5);
          const cell = (b, L, x, z, s, o) => { const A = (g, p, q) => b.add('plain', g, Object.assign({ p, uv: 1.2, ao: 0 }, q)), W = (g, p, q) => b.add('wall', g, Object.assign({ p, uv: 2, ao: 0 }, q)); return Object.assign({ b, L, r, k: Q.k, A, W, R: A, x, z, h: 1.6, i: 0, at: 'back', glow: (X, Y, Z, c, q, i) => { const v = b.base ? V3(X, Y, Z).applyMatrix4(b.base) : V3(X, Y, Z); L.halos.push({ p: [v.x, v.y, v.z + .06], c, s: q * s, i, f: .2 }); }, at2: (X, Z, S) => (g, p, q) => b.at([x + X * s, 0, z + (Z || 0) * s], null, (S || 1) * s, () => A(g, p, q)) }, o); };
          return [
            () => {
              const g = E.vista = new THREE.Group(), b = new Bag(), L = newLists(); E.chamber = new THREE.Group(); E.root.add(E.chamber); E.chamber.visible = false;
              const S = Object.assign({}, MD.s, Q.s); E.sky = skyDome(S); g.add(E.sky); E.sunDir = V3(...S.dir).normalize();
              if (Q.far) ranges(b, { a0: -.9, a1: .9, r0: 58, r1: 92, y: Q.fy === undefined ? -3 : Q.fy, key: 'plain', h: Q.far[2] || 14, seed: 3 + seed * .13, rock: mixHex(Q.far[0], mood.mid, .5), snow: mixHex(Q.far[1], mood.mid, .5), nx: 90, ny: 18, line: Q.far[3] || 0 });
              if (Q.far2) ranges(b, { a0: -1, a1: 1, r0: 34, r1: 50, y: -2.4, key: 'plain', h: Q.far2[2] || 6, seed: 9 + seed * .07, freq: 2.2, rock: mixHex(Q.far2[0], mood.mid, .28), snow: mixHex(Q.far2[1], mood.mid, .28), nx: 90, ny: 14 });
              finishGroup(g, b, L, M, E);
              if (Q.sea) { const w = K.water(240, 160, [0, -.4, -92], { deep: mixHex(mood.top, 0x105878, .5), sky: mood.mid, glint: mixHex(mood.sun, 0x181818, .7), ripple: 1.1 }); g.add(w); E.refs.water = w; }
              if (Q.clouds) g.add(cloudSea([0, Q.clouds[2] || -5, -70], 300, 200, { lit: Q.clouds[0], shade: Q.clouds[1], h: 6, sc: 2.2 }));
              if (!Q.inside) { const ms = mist([{ p: [-15, 1.2, -22], s: [36, 5], o: .4 }, { p: [15, 1.4, -25], s: [40, 6], o: .4 }], null); g.add(ms); E.refs.mist.push(ms); }
            },
            () => {
              const g = E.court = new THREE.Group(), b = new Bag(), L = newLists();
              const front = Q.front === undefined ? 7 : Q.front, deep = Q.depth || 44; if (!Q.nofloor) b.add('floor', G.box(64, .5, deep), { p: [0, -.25, front - deep / 2], c: Q.f[1], uv: 4, ao: 0 });
              if (Q.f[0] === 'grass') for (let i = 0; i < 260; i++) { const x = (r() - .5) * 26, z = Math.min(3, front) - r() * 7; for (let j = 0; j < 4; j++) b.add('plain', G.cone(.018, .13 + r() * .1, 4), { p: [x + (r() - .5) * .16, .06, z + (r() - .5) * .16], r: [(r() - .5) * .5, 0, (r() - .5) * .5], c: mixHex(Q.f[1], 0xe8ff90, .22), k: [0, 0, .3, .9], ao: 0 }); }
              for (const R of Q.rows || []) for (let i = 0; i < R.n; i++) { const s = R.s * (.85 + r() * .3), x = (i - (R.n - 1) / 2) * (R.w2 || R.s * 1.05) + (r() - .5) * R.s * .35, z = R.z - r() * R.s * .6; if (R.gap && x > R.gap[0] && x < R.gap[1]) continue; const c = cell(b, L, x, z, s, { h: (R.h || 1.5) * (.85 + r() * .3), i, k: R.k || Q.k, at: R.at || 'back' }); b.at([x, R.y || 0, z], [0, (r() - .5) * .3, 0], s, () => WALL[R.w](c.A, c.W, c)); }
              let i = 0; for (const t of (Q.props || '').split(/\s+/)) { if (!t) continue; const [nm, a] = t.split('@'), p = a.split(',').map(Number), s = p[2] || 1, c = cell(b, L, p[0], p[1], s, { h: .7, at: 'in', i: i++ }); b.at([p[0], 0, p[1]], [0, (r() - .5) * .5, 0], s, () => (PROP[nm] || WALL[nm])(c.A, c.W, c)); L.blobs.push({ x: p[0], z: p[1], rx: .5 * s }); }
              for (const l of Q.land ? (Array.isArray(Q.land[0]) ? Q.land : [Q.land]) : []) { const [nm, x, z, s] = l, c = cell(b, L, x, z, s, { h: 1.6 }); b.at([x, 0, z], null, s, () => LAND[nm](c.A, c.W, c)); }
              if (Q.extra) Q.extra(b, cell(b, L, 0, 0, 1, {}), L, r);
              finishGroup(g, b, L, M, E, { dir: mood.keyDir, b: Q.shade || [-12, 12, -9, Math.min(5, front)], o: .4, c: mixHex(Q.f[1], 0x0a0820, .8), maxX: 11, maxY: 4 });
              const add = o => g.add(o), n = isTouch ? 50 : 110, box = [22, 9, 16], air = Q.air;
              if (air === 'snow') add(motes(n * 2, { c: 0xffffff, v: [-.3, -.6, .1], s: 1.1, box })); else if (air === 'petal') add(petals(isTouch ? 24 : 46, { c: 0xffb0c8, c2: 0xffffff, box })); else if (air === 'leaf') add(petals(isTouch ? 18 : 34, { c: 0x90c850, c2: 0xf0d060, box })); else if (air === 'spark') add(motes(n, { c: 0xff9040, v: [.1, .7, 0], s: 1, box })); else if (air === 'fly') add(motes(n, { c: 0xe8ff90, fly: 1, s: 1.4, box })); else if (air === 'star') add(motes(n, { c: 0xc8d8ff, v: [.05, .12, 0], s: 1.2, box })); else if (air !== 0) add(motes(n, { c: 0xfff0c8, v: [.15, .05, 0], s: .7, box }));
            },
          ];
        };
      }

      /* plane({ W, H, S, gy, eye, fov }) — logical canvas W × H, S logical px per unit, y 0 at logical gy, eye height in units */
      function plane(o) {
        const hh = o.H / o.S, d = hh / 2 / Math.tan(o.fov * PI / 360), cy = (o.gy - o.H / 2) / o.S;
        const P = { d, S: o.S, X: x => (x - o.W / 2) / o.S, Y: y => (o.gy - y) / o.S, w: o.W / o.S, h: hh, dx: 0, dy: 0 };
        // when the picture is larger than the game's canvas (maximised), show more world around it: same eye, wider lens
        const F = { hh, cy, f: o.fov, k: '' }, fill = () => {
          const rd = K.renderer(), el = rd && rd.domElement, host = el && el.closest('.ps-art'), cv = host && host.parentElement.querySelector(':scope > canvas'); if (!cv || !cv.clientWidth || !host.clientHeight) return;
          const k = [host.clientWidth, host.clientHeight, cv.offsetLeft, cv.offsetTop, cv.clientWidth].join(); if (k === F.k) return; F.k = k;
          const s = cv.clientWidth / o.W; F.hh = host.clientHeight / s / o.S; F.cy = (o.gy - (host.clientHeight / 2 - (cv.offsetTop + cv.clientTop - host.offsetTop)) / s) / o.S; F.f = Math.atan(F.hh / 2 / d) * 360 / PI;
        };
        P.apply = () => { fill(); cam.tw = null; cam.fit = 0; cam.still = 1; cam.exact = true; cam.f = F.f; cam.p.set(P.dx, o.eye + P.dy, d); cam.l.set(P.dx, o.eye + P.dy, 0); cam.lift = (o.eye - F.cy) / F.hh; };
        return P;
      }

      // one material for a scene's solid parts; own() ones can fade or flash by themselves
      let _m = null; const base = o => { const p = plainTex(); return uber(Object.assign({ vc: true, map: p.map, normalMap: p.normalMap, rough: .6, side: THREE.DoubleSide, rim: .5 }, o)); }, solid = () => _m || (_m = base());
      // mesh from a drawing function: fn(A) with A(geo, pos, opts)
      const mesh = (fn, m, pos) => { const g = new THREE.Group(), b = new Bag(); fn((geo, p, q) => b.add('m', geo, Object.assign({ p, uv: 1.2, ao: 0 }, q)), b); b.build({ m: m || solid() }, g); if (pos) g.position.set(...pos); return g; };
      let _sm = null; const smoke = () => { if (_sm) return _sm; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }); for (const [X, Y, R] of [[32, 32, 30], [22, 26, 18], [42, 28, 18], [30, 42, 18]]) { const g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); } return _sm = new THREE.CanvasTexture(c); };

      /* live(fn) — everything a running scene needs: a root group, puffs of smoke, flashes, tweens, blob shadows, clean-up.
         fn(L) returns the scene's own methods; L.frame is called every frame until close().                              */
      function live(fn) {
        const root = new THREE.Group(), mats = [], tw = [], rm = RM(); RelicArt.kit.scene.add(root); let dead = false, t = 0;
        const own = m => (mats.push(m), m), sprite = (map, color, add) => { const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, fog: false, opacity: 0, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }))); root.add(s); s.visible = false; return s; };
        const cl = [...Array(isTouch ? 14 : 26)].map(() => { const s = sprite(smoke(), 0xffffff); s.renderOrder = 5; return { s, a: 1, v: V3() }; }), fl = [0, 1, 2, 3].map(() => { const s = sprite(TX.soft, 0xffffff, 1); s.renderOrder = 6; return s; }); let fi = 0;
        const L = {
          root, own, sprite, rm, get t() { return t; }, get dead() { return dead; }, R: (a, b) => a + Math.random() * (b - a),
          tween(ms, f, done) { tw.push({ a: 0, ms: rm ? Math.min(ms, 80) : ms, f, done }); },
          later(ms, f) { tw.push({ a: 0, ms, f() {}, done: f }); },
          cloud(x, y, z, vx, vy, vz, life, size, col, op) { const k = cl.find(q => q.a >= 1); if (!k) return; Object.assign(k, { a: 0, life, size, op: op || .8 }); k.s.position.set(x, y, z); k.v.set(vx, vy, vz); k.s.material.color.set(col); k.s.material.rotation = Math.random() * 6; k.s.visible = true; },
          puff(x, y, z, n, col, s) { s = s || 1; n = Math.min(rm ? 2 : 8, n); for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random(), q = L.R(.5, 1.5) * s; L.cloud(x + cos(a) * .25 * s, y + abs(sin(a)) * .2 * s, z + .2, cos(a) * q, abs(sin(a)) * q * .8 + .2, 0, L.R(.4, .8) * Math.sqrt(s), L.R(.6, 1.1) * s, col); } },
          flash(x, y, z, col, s) { const q = fl[fi = (fi + 1) % 4]; q.material.color.set(col); q.position.set(x, y, z + .3); q.visible = true; L.tween(280, u => { q.scale.setScalar(s * (1 + u * 1.3)); q.material.opacity = 1 - u; }, () => { q.visible = false; }); },
          burst(x, y, z, col, n, o) { K.burst(V3(x, y, z), col, rm ? n >> 2 : isTouch ? n >> 1 : n, o); },
          blob(s, d) { const m = new THREE.Mesh(blobG, L.blobM || (L.blobM = own(new THREE.MeshBasicMaterial({ map: TX.blob, transparent: true, depthWrite: false, fog: false, opacity: .6 })))); m.scale.set(s, 1, d || s); m.renderOrder = 2; m.position.y = .03; return m; },
          doll(spec, o) { const D = RpgCast.make(spec, o); mats.push(D.mat); D.g.add(L.blob(1.05, .8)); root.add(D.g); return D; },
          kill(o) { if (o.parent) o.parent.remove(o); o.traverse(q => { if (q.isMesh && q.geometry && q.geometry !== blobG && !q.userData.keep) q.geometry.dispose(); }); },
        };
        const S = fn(L) || {}, f = S.frame;
        const tick = dt => {
          if (dead) return; t += dt; dt = Math.min(dt, .1);
          for (let i = tw.length - 1; i >= 0; i--) { const w = tw[i]; if (!w) continue; w.a += dt * 1000; const u = clamp(w.a / w.ms, 0, 1); w.f(u); if (u >= 1) { const j = tw.indexOf(w); if (j >= 0) tw.splice(j, 1); if (w.done) w.done(); } }
          for (const k of cl) { if (k.a >= 1) { k.s.visible = false; continue; } k.a += dt / k.life; k.v.multiplyScalar(1 - dt * .9); k.s.position.addScaledVector(k.v, dt); k.s.scale.setScalar(k.size * (.6 + k.a * 1.5)); k.s.material.opacity = Math.min(1, k.a * 7) * Math.max(0, 1 - k.a * k.a) * k.op; }
          if (f) f(dt, t);
        };
        S.close = () => { if (dead) return; dead = true; cam.exact = false; tw.length = 0; RelicArt.offFrame(tick); if (S.end) S.end(); RelicArt.kit.scene.remove(root); root.traverse(o => { if (o.isMesh && o.geometry && o.geometry !== blobG && !o.userData.keep) o.geometry.dispose(); }); mats.forEach(m => m.dispose()); cam.lift = 0; cam.still = 0; };
        RelicArt.onFrame(tick); return S;
      }
      const blobG = new THREE.PlaneGeometry(1, 1); blobG.rotateX(-PI / 2);
      fn(K, { land, plane, mesh, solid, base, live, smoke, V3, RM, WALL, PROP, LAND, MOOD_KIT, SURF });
    });
  }
  return { ok, mount, kit };
})();
