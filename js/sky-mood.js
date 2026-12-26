/* ===== Sky Citadel — light and weather =====
   Every island has its own sky: colours, haze and something in the air. js/sky-art.js mixes the altitude
   palette first (day / galaxy / underground); tint() then leans each colour towards the current island's
   mood, so a change of island is a slow change of weather. Only uniforms and light colours move — no
   shader ever changes. The air is one Points cloud (snow, petals, embers …) and one line set (rain),
   both created before the shader warm-up. Presentation only: sky.js calls enter(island).
*/
const SkyMood = (() => {
  // colours: top/hor/bot sky, fog, sun, hemiS/hemiG sky+ground fill, cloud, seaL/seaS cloud sea, mote
  // numbers: sunI/hemiI light level, disc sun disc, stars, neb, near/far haze; wx what is in the air
  const M = {
    dawn: { top: 0x3d7ee6, hor: 0xffd9b8, bot: 0xf6e4e4, fog: 0xf3dccb, sun: 0xffe2b0, cloud: 0xfff3ea, seaL: 0xfff4ea, seaS: 0xd0bede, wx: 'motes' },
    meadow: { top: 0x1c74e4, hor: 0xb8e6ff, fog: 0xb8e2f8, wx: 'seeds' },
    forest: { top: 0x3f8f8a, hor: 0xc8e6c0, bot: 0xb8d8c4, fog: 0xb4d8bc, sun: 0xfff2b8, hemiS: 0xd0f0cc, hemiG: 0x5a7a4a, cloud: 0xeefbe8, seaL: 0xf4fff0, seaS: 0x9cc4b0, sunI: .88, near: 34, far: 250, wx: 'leaves' },
    falls: { top: 0x1478c8, hor: 0xa8f0f0, bot: 0xc8f4f0, fog: 0xa8e4ec, seaS: 0x9ad4de, wx: 'spray' },
    flower: { top: 0x6a86e8, hor: 0xffc8dc, bot: 0xffdfe8, fog: 0xf8cce0, sun: 0xffe4d0, cloud: 0xffeef4, seaL: 0xfff0f6, seaS: 0xe0b8d8, wx: 'petals' },
    mushroom: { top: 0x4a5ab8, hor: 0xc8d8f0, bot: 0xd8d0ec, fog: 0xbccbe4, sun: 0xffeccc, hemiS: 0xd8d8ff, cloud: 0xf4f0ff, seaL: 0xf6f2ff, seaS: 0xb4b0dc, sunI: .9, near: 40, far: 290, wx: 'spores' },
    gold: { top: 0x3a78c8, hor: 0xffd68c, bot: 0xffe2b4, fog: 0xf0cd96, sun: 0xffc868, hemiS: 0xffe8c4, hemiG: 0xa07a4a, cloud: 0xfff0d0, seaL: 0xfff0cc, seaS: 0xe0b088, wx: 'dust' },
    study: { top: 0x1b2a72, hor: 0xe8a090, bot: 0x8a78b8, fog: 0x9484b4, sun: 0xffc48a, hemiS: 0xb8b4ec, hemiG: 0x8a6a58, cloud: 0xf0c8d0, seaL: 0xf0c4cc, seaS: 0x6a5c9c, sunI: .78, hemiI: 1.15, disc: 1, stars: .55, wx: 'pages' },
    crystal: { top: 0x5a4ad0, hor: 0xdcc8ff, bot: 0xe4d8ff, fog: 0xcabcf4, sun: 0xfff0ff, hemiS: 0xe0d4ff, cloud: 0xf6eeff, seaL: 0xf8f0ff, seaS: 0xb4a4e4, wx: 'glint' },
    cloud: { top: 0x58a4f4, hor: 0xffe6f0, bot: 0xffffff, fog: 0xeaf0fc, sun: 0xfffaf0, cloud: 0xffffff, seaL: 0xffffff, seaS: 0xd4dcf4, near: 60, far: 340, wx: 'fluff' },
    fair: { top: 0x3458b8, hor: 0xffb47a, bot: 0xffc89a, fog: 0xf0b48a, sun: 0xffb868, hemiS: 0xffd8c0, hemiG: 0x9a6a4a, cloud: 0xffd8c0, seaL: 0xffdcc0, seaS: 0xc48a9c, sunI: .92, wx: 'motes' },
    ice: { top: 0x5a96d0, hor: 0xe4f2fc, bot: 0xe8f4ff, fog: 0xd8e8f4, sun: 0xeaf4ff, hemiS: 0xe4f2ff, hemiG: 0x9ab0c8, cloud: 0xeef6ff, seaL: 0xf4faff, seaS: 0xb4cce0, sunI: .8, hemiI: 1.1, disc: .25, near: 22, far: 190, wx: 'snow' },
    lava: { top: 0x3a1c2c, hor: 0xff8a4a, bot: 0xff7a3a, fog: 0xa8563c, sun: 0xffb070, hemiS: 0xffb090, hemiG: 0xc04a24, cloud: 0xb07868, seaL: 0xf08a5a, seaS: 0x6a2c34, sunI: .82, hemiI: 1.05, disc: .35, near: 40, far: 270, wx: 'embers' },
    wind: { top: 0x1a8ac0, hor: 0xd4f6e8, bot: 0xe0faf0, fog: 0xc4ecec, cloud: 0xffffff, seaS: 0xa8d8dc, wx: 'gust' },
    waste: { top: 0x6a7aa8, hor: 0xf6d8a4, bot: 0xf0d0a0, fog: 0xe4c294, sun: 0xffdc9c, hemiS: 0xffe6c0, hemiG: 0xb08a58, cloud: 0xfae4c4, seaL: 0xfcecd0, seaS: 0xd0a884, near: 28, far: 220, wx: 'sand' },
    storm: { top: 0x1c2238, hor: 0x6a7694, bot: 0x4a5472, fog: 0x5a6684, sun: 0xb8c8f0, hemiS: 0xa8b4d8, hemiG: 0x5a607c, cloud: 0x6a728e, seaL: 0x8a94b4, seaS: 0x2e3450, mote: 0x9ab8ff, sunI: .7, hemiI: 1.6, disc: 0, near: 30, far: 230, wx: 'rain' },
    calm: { top: 0x2f6ad0, hor: 0xffe0a8, bot: 0xffecd0, fog: 0xf4dcb4, sun: 0xffe0a0, cloud: 0xfff4e0, seaL: 0xfff4e4, seaS: 0xc8bcd8, wx: 'motes' },
    // galaxy
    hub: { hor: 0x4a3aa0, fog: 0x33267a, neb: 1.05, wx: 'stars' },
    nebula: { top: 0x14041e, hor: 0x8a2a80, bot: 0x3a0c3a, fog: 0x55205e, hemiS: 0xf0a8f0, hemiG: 0x6a2a6a, seaL: 0xff9ae0, seaS: 0x5a1c66, cloud: 0xffc0f0, neb: 1.5, wx: 'stars' },
    moon: { top: 0x02030c, hor: 0x2a3050, bot: 0x10142a, fog: 0x1e2440, hemiS: 0xb8c4ec, hemiG: 0x4a4e66, sun: 0xf4f6ff, seaL: 0xa8b4dc, seaS: 0x262c4a, cloud: 0xc4cce8, neb: .35, sunI: 1.15, wx: 'dust' },
    comet: { top: 0x020a1e, hor: 0x1c5a90, bot: 0x0a2242, fog: 0x143e68, hemiS: 0x9ad8ff, hemiG: 0x2a4a7a, seaL: 0x8adcff, seaS: 0x1c3c6e, cloud: 0xb8e8ff, neb: .7, wx: 'streak' },
    aurora: { top: 0x021414, hor: 0x1c7a6a, bot: 0x0a3434, fog: 0x145450, hemiS: 0xa8ffe0, hemiG: 0x3a5a7a, seaL: 0x9affdc, seaS: 0x1c4c5c, cloud: 0xc4fff0, neb: .8, wx: 'snow' },
    alien: { top: 0x080c1c, hor: 0x4a7a2a, bot: 0x1c2e1a, fog: 0x34552e, hemiS: 0xccffa8, hemiG: 0x5a3a7a, seaL: 0xc8ff9a, seaS: 0x2e4a3a, cloud: 0xe0ffc4, neb: .6, wx: 'spores' },
    nest: { top: 0x0a0208, hor: 0x5a1236, bot: 0x220616, fog: 0x3e1030, hemiS: 0xe09ad0, hemiG: 0x5a1c3a, seaL: 0xd86aa0, seaS: 0x3a0e2c, cloud: 0xc890b8, neb: 1, wx: 'embers' },
    eclipse: { top: 0x05030f, hor: 0x6a4a2a, bot: 0x1e1226, fog: 0x3c2a3e, sun: 0xffdca0, hemiS: 0xd8c0f0, hemiG: 0x6a4a3a, seaL: 0xffd09a, seaS: 0x3a2444, neb: .8, wx: 'stars' },
    // secret islands
    grotto: { top: 0x0a1c30, hor: 0x2f6a8a, bot: 0x123448, fog: 0x27556e, sun: 0xb8e4ff, hemiS: 0x9ad8f0, hemiG: 0x4a5a8a, cloud: 0x6a94b0, seaL: 0x8accec, seaS: 0x1c3e5a, sunI: .55, hemiI: 1.25, disc: 0, stars: .3, near: 26, far: 210, wx: 'glint' },
    mirror: { top: 0x24307c, hor: 0xf4b0c0, bot: 0xa090d0, fog: 0xb098cc, sun: 0xffd0b8, hemiS: 0xd0c4ff, hemiG: 0x6a7aa8, cloud: 0xffd4dc, seaL: 0xffd0dc, seaS: 0x7a6cb0, sunI: .8, hemiI: 1.15, stars: .5, wx: 'spores' },
    mist: { top: 0x8aa4b4, hor: 0xdce8e8, bot: 0xd4e2e2, fog: 0xcddcdc, sun: 0xf4f6ec, hemiS: 0xe4f0f0, hemiG: 0x8a9a94, cloud: 0xeef4f4, seaL: 0xf4f8f8, seaS: 0xb4c8cc, sunI: .7, hemiI: 1.15, disc: .15, near: 12, far: 105, wx: 'fluff' },
    emerald: { top: 0x1c5a6a, hor: 0xd4f0a8, bot: 0xb8e4b4, fog: 0xa8d49c, sun: 0xffeea0, hemiS: 0xd4ffc4, hemiG: 0x5a7a3a, cloud: 0xf0ffe0, seaL: 0xf4ffe8, seaS: 0x94c4a0, near: 34, far: 260, wx: 'spores' },
    // underground
    rift: { fog: 0x2e0f0a, hor: 0x4a1a0c, wx: 'embers' },
    lagoon: { top: 0x020610, hor: 0x124a78, bot: 0x1c78b0, fog: 0x0e2e50, sun: 0x9ad8ff, hemiS: 0x5aa0d8, hemiG: 0x3a6ab8, mote: 0x8ae4ff, hemiI: 1.15, wx: 'glint' },
    magma: { hor: 0x7a1e08, fog: 0x4a1408, hemiG: 0xff6a1e, wx: 'embers' },
    tomb: { top: 0x080806, hor: 0x3a3a22, bot: 0x5a7a3a, fog: 0x24281a, hemiS: 0x9a9a6a, hemiG: 0x7aa05a, mote: 0xb8ffb0, wx: 'spores' },
    core: { top: 0x120602, hor: 0x8a4a10, bot: 0xffb03a, fog: 0x4c260a, sun: 0xffd08a, hemiS: 0xe0a060, hemiG: 0xffa83a, hemiI: 1.1, mote: 0xffd86a, wx: 'embers' },
  };
  const TYPE = { grass: 'meadow', forest: 'forest', water: 'falls', flower: 'flower', mushroom: 'mushroom', ruin: 'gold', crystal: 'crystal', cloud: 'cloud', village: 'fair', ice: 'ice', lava: 'lava', pillars: 'wind', bone: 'waste', storm: 'storm',
    star: 'hub', nebula: 'nebula', moon: 'moon', comet: 'comet', aurora: 'aurora', alien: 'alien', temple: 'eclipse', cave: 'grotto', lake: 'mirror', mist: 'mist', garden: 'flower', vault: 'lava', tree: 'emerald', relic: 'gold',
    cavefloor: 'rift', deepcrystal: 'lagoon', magma: 'magma', bonecave: 'tomb', coretemple: 'core' };
  const ISLE = { isle_dawn: 'dawn', isle_library: 'study', isle_gx_dragon: 'nest', isle_gx_crown: 'eclipse' };

  // the air: colour, size, fall speed (− = rises), sideways drift, sway, additive, share of the points, sprite
  const AIR = {
    motes: { c: 0xffeab0, s: .3, fall: -.3, wind: .3, sway: 1.4, add: 1, n: .3 },
    seeds: { c: 0xffffff, s: .34, fall: .16, wind: 1.3, sway: 1.8, n: .45, tex: 'puff' },
    leaves: { c: 0x9ccc4a, s: .52, fall: .8, wind: .9, sway: 2.2, n: .4, tex: 'leaf' },
    spray: { c: 0xe4ffff, s: .2, fall: -.5, wind: .7, sway: .8, add: 1, n: .8 },
    petals: { c: 0xff9ec4, s: .5, fall: .85, wind: 1.1, sway: 2, n: .7, tex: 'petal' },
    spores: { c: 0xb8ffb0, s: .34, fall: -.35, wind: .25, sway: 1.6, add: 1, n: .7 },
    dust: { c: 0xffe2a0, s: .22, fall: .08, wind: .6, sway: 1, add: 1, n: .7 },
    pages: { c: 0xfff6e0, s: .75, fall: .4, wind: .5, sway: 2.6, n: .22, tex: 'page' },
    glint: { c: 0xd8e8ff, s: .4, fall: .1, wind: .15, sway: .6, add: 1, n: .55, tex: 'star' },
    fluff: { c: 0xffffff, s: 1.5, fall: .05, wind: .7, sway: 1, n: .35, o: .35 },
    snow: { c: 0xffffff, s: .3, fall: 2.1, wind: 1.6, sway: 1.1, n: 1 },
    embers: { c: 0xff8a2e, s: .3, fall: -1.7, wind: .5, sway: 1.2, add: 1, n: .75 },
    gust: { c: 0x8ad8a0, s: .5, fall: .25, wind: 9, sway: 1.6, n: .35, tex: 'leaf' },
    sand: { c: 0xffe0a8, s: .24, fall: .25, wind: 7, sway: .7, n: 1, o: .8 },
    stars: { c: 0xe8dcff, s: .42, fall: .12, wind: .1, sway: .5, add: 1, n: .5, tex: 'star' },
    streak: { c: 0xb8f0ff, s: .36, fall: 1.6, wind: 6, sway: .2, add: 1, n: .6, tex: 'star' },
    rain: { rain: 1 },
  };
  const BOX = 44, TALL = 26;
  const NUM = { sunI: 1, hemiI: 1, disc: -1, stars: -1, neb: -1, near: -1, far: -1 };   // −1 = leave the altitude value
  let low = false, still = false, scene = null, tex = null, pts = null, rain = null, seed = null, N = 0, NR = 0;
  let mood = null, w = 0, air = null, airO = 0, nextAir = null, clock = 0;
  let cur = null, tgt = null;
  const lerp = (a, b, k) => a + (b - a) * k;
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  function sprite(kind, canvasTex, CPU) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d', CPU); c.translate(32, 32); c.fillStyle = '#fff';
    if (kind === 'petal') { c.rotate(.7); c.beginPath(); c.moveTo(0, 26); c.bezierCurveTo(-26, 8, -16, -24, 0, -16); c.bezierCurveTo(16, -24, 26, 8, 0, 26); c.fill(); }
    else if (kind === 'leaf') { c.rotate(.8); c.beginPath(); c.moveTo(0, -28); c.quadraticCurveTo(20, 0, 0, 28); c.quadraticCurveTo(-20, 0, 0, -28); c.fill(); c.strokeStyle = 'rgba(60,90,30,.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -22); c.lineTo(0, 26); c.stroke(); }
    else if (kind === 'page') { c.rotate(.25); c.fillRect(-18, -24, 36, 48); c.fillStyle = 'rgba(90,70,60,.55)'; for (let i = 0; i < 6; i++) c.fillRect(-13, -18 + i * 6.5, i % 3 === 2 ? 16 : 26, 2.6); }
    else if (kind === 'star') { const g = c.createRadialGradient(0, 0, 0, 0, 0, 13); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-32, -32, 64, 64); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 3 : 30, a = i * Math.PI / 4; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } c.fill(); }
    else { c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 2.4; for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * .32; c.beginPath(); c.moveTo(0, 8); c.lineTo(Math.cos(a) * 25, 6 + Math.sin(a) * 25); c.stroke(); } c.lineWidth = 3; c.beginPath(); c.moveTo(0, 8); c.lineTo(0, 28); c.stroke(); }
    return canvasTex(cv);
  }

  // k = { scene, low, dot, canvasTex, CPU2D, rnd } — called once per adventure, before the warm-up
  function init(k) {
    scene = k.scene; low = k.low; still = reduced();
    N = low ? 110 : k.touch ? 260 : 460; NR = low ? 90 : k.touch ? 220 : 420;
    tex = { dot: k.dot };
    ['petal', 'leaf', 'page', 'star', 'puff'].forEach(n => { tex[n] = sprite(n, k.canvasTex, k.CPU2D); });
    seed = new Float32Array(Math.max(N, NR) * 4);
    for (let i = 0; i < seed.length; i += 4) { seed[i] = k.rnd() * BOX; seed[i + 1] = k.rnd() * TALL; seed[i + 2] = k.rnd() * BOX; seed[i + 3] = k.rnd() * 6.283; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: .3, map: tex.dot, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true }));
    const r = new THREE.BufferGeometry();
    r.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NR * 6), 3));
    rain = new THREE.LineSegments(r, new THREE.LineBasicMaterial({ color: 0xbcd0f4, transparent: true, opacity: 0, depthWrite: false }));
    [pts, rain].forEach(o => { o.frustumCulled = false; o.renderOrder = 4; scene.add(o); });
    cur = {}; tgt = {}; w = 0; mood = null; air = null; nextAir = null; airO = 0; bolt = null; flash = 0; wait = 5;
    for (const key in M) for (const f in M[key]) if (typeof M[key][f] === 'number' && !(f in NUM) && !cur[f]) cur[f] = { c: new THREE.Color(), w: 0 };
    for (const f in NUM) cur[f] = { v: 0, w: 0 };
    if (pend) { const p = pend; pend = null; enter(p[0], p[1], true); }
  }

  let pend = null;
  // over = the storm has been beaten: its island gets clear skies from then on
  function enter(isle, over, now) {
    if (!isle) return;
    if (!cur) { pend = [isle, over]; return; }
    const id = isle.type === 'storm' && over ? 'calm' : ISLE[isle.id] || TYPE[isle.type] || 'meadow';
    if (id === mood) return;
    const first = !mood || now;
    mood = id;
    const m = M[id];
    nextAir = m.wx;
    for (const f in cur) {
      const e = cur[f];
      e.to = m[f] === undefined ? 0 : 1;
      if (!e.to) continue;
      if (e.c) { (e.tc || (e.tc = new THREE.Color())).setHex(m[f]); if (first || e.w < .02) e.c.copy(e.tc); } else { e.tv = m[f]; if (first || e.w < .02) e.v = e.tv; }
      if (first) e.w = 1;
    }
  }

  // sky-art.js: lean an already mixed colour / number towards the island's mood
  function tint(f, out) { const e = cur && cur[f]; if (e && e.w > 0) out.lerp(e.c, e.w); return out; }
  function num(f, v) { const e = cur && cur[f]; return e && e.w > 0 ? lerp(v, e.v, e.w) : v; }

  // ---- lightning: one soft flash at a time, never closer than 6 s, none with reduced motion ----
  let bolt = null, flash = 0, wait = 5, onThunder = null, far = null;
  function strike(p) {
    const a = Math.random() * 6.283, d = 120 + Math.random() * 60, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, top = p.y + 75, n = 11;
    const px = -Math.sin(a), pz = Math.cos(a), arr = [], ix = [];
    let ox = 0;
    for (let i = 0; i <= n; i++) {
      ox += (Math.random() - .5) * 13;
      const y = top - i * 11, t = .95 * (1 - i / n * .6);
      arr.push(x + px * (ox - t), y, z + pz * (ox - t), x + px * (ox + t), y, z + pz * (ox + t));
      if (i < n) { const b = i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    if (!bolt) {
      bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xe4f0ff, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false, fog: false }));
      bolt.frustumCulled = false; scene.add(bolt);
    }
    bolt.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.setIndex(ix);
    bolt.geometry = g; bolt.visible = true; flash = 1; far = d;
    setTimeout(() => onThunder && mood === 'storm' && onThunder(.95 - (far - 120) / 160), 500 + (far - 120) * 14);
  }

  // p = player, cp = camera
  function update(dt, p, cp, warming) {
    if (!cur) return;
    clock += dt;
    const k = 1 - Math.exp(-dt / 1.1);
    for (const f in cur) {
      const e = cur[f];
      if (e.to) { if (e.c) e.c.lerp(e.tc, k); else e.v = lerp(e.v, e.tv, k); }
      e.w += ((e.to || 0) - e.w) * k;
      if (e.w < .003 && !e.to) e.w = 0;
    }
    if (warming) return;   // both air meshes stay visible (at opacity 0) so their programs compile
    // the air fades out, changes, fades in
    if (nextAir !== air) { airO -= dt * 1.6; if (airO <= 0 || !air) { airO = 0; air = nextAir; const a = AIR[air]; if (a && !a.rain) { const m = pts.material; m.map = tex[a.tex || 'dot']; m.color.setHex(a.c); m.size = a.s; m.blending = a.add ? THREE.AdditiveBlending : THREE.NormalBlending; pts.geometry.setDrawRange(0, Math.round(N * a.n)); } } }
    else airO = Math.min(1, airO + dt * .8);
    const a = AIR[air];
    pts.visible = !!a && !a.rain && airO > .01;
    rain.visible = !!a && !!a.rain && airO > .01;
    const wrap = (v, b) => ((v % b) + b * 1.5) % b - b / 2, speed = still ? .35 : 1;
    if (pts.visible) {
      pts.material.opacity = airO * (a.o || .92);
      const arr = pts.geometry.attributes.position.array, n = Math.round(N * a.n), fall = clock * a.fall * speed, wind = clock * a.wind * speed;
      for (let i = 0; i < n; i++) {
        const b = i * 4, ph = seed[b + 3], v = .75 + (ph / 6.283) * .5, sw = a.sway * (still ? .3 : 1);
        arr[i * 3] = cp.x + wrap(seed[b] + wind * v + Math.sin(clock * .7 + ph) * sw - cp.x, BOX);
        arr[i * 3 + 1] = cp.y + wrap(seed[b + 1] - fall * v + Math.sin(clock * .9 + ph * 2) * .3 - cp.y, TALL);
        arr[i * 3 + 2] = cp.z + wrap(seed[b + 2] + wind * .35 * v + Math.cos(clock * .6 + ph) * sw - cp.z, BOX);
      }
      pts.geometry.attributes.position.needsUpdate = true;
    } else if (rain.visible) {
      rain.material.opacity = airO * .42;
      const arr = rain.geometry.attributes.position.array, fall = clock * 26 * (still ? .5 : 1);
      for (let i = 0; i < NR; i++) {
        const b = i * 4, v = .85 + seed[b + 3] * .05, x = cp.x + wrap(seed[b] + fall * .2 * v - cp.x, BOX), y = cp.y + wrap(seed[b + 1] - fall * v - cp.y, TALL), z = cp.z + wrap(seed[b + 2] - cp.z, BOX);
        arr[i * 6] = x; arr[i * 6 + 1] = y; arr[i * 6 + 2] = z; arr[i * 6 + 3] = x - .2; arr[i * 6 + 4] = y + 1; arr[i * 6 + 5] = z;
      }
      rain.geometry.attributes.position.needsUpdate = true;
    }
    if (mood === 'storm' && airO > .8) {
      wait -= dt;
      if (wait <= 0) { wait = 7 + Math.random() * 8; if (!still) strike(p); else if (onThunder) onThunder(.6); }
    }
    if (flash > 0) { flash = Math.max(0, flash - dt * 2.4); if (bolt) { bolt.material.opacity = flash; bolt.visible = flash > 0; } }
  }

  return { init, enter, tint, num, update, get flash() { return flash; }, get mood() { return mood; }, onThunder(fn) { onThunder = fn; }, M, TYPE, ISLE, AIR };
})();
