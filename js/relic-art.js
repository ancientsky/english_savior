/* 秘境遠征 — RelicArt: the living 3D backdrop, the battle stage, the puzzle toolbox and the
   cinematics camera. One WebGL canvas, everything procedural (no asset files).

   How it is put together
   - UBER MATERIAL: one patched MeshStandardMaterial draws stone, gold, cloth and glowing trim in
     the same draw call. A per-vertex `aK` = (metal, emissive, sway, texture) selects the look, so
     a whole building is one merged mesh. Metal is a canvas-made matcap (no PMREM / float targets),
     fog is height + sun-tinted and lives in the material, as does the colour grade — so the bloom
     path and the plain path are the same picture minus the bloom.
   - NO SHADOW MAPS, on any device (PowerVR GPU processes die on them): contact shadows are soft
     decals, ambient occlusion is baked into vertex colours and textures.
   - BLOOM only on desktop, or on a touch device whose 天空之城 record says tier 'full' and whose
     GPU is not PowerVR. Everybody else gets halo sprites — always drawn, bloom only adds to them.
   - Each region is three merged groups: `vista` (sky, far monuments), `court` (gate, colonnade,
     stage) and `chamber` (the interior used by puzzle / treasure). Modes switch groups and moods.

   Public API and the prop catalogue are documented at the bottom (search "KIT PROPS"). */
const RelicArt = (() => {
  'use strict';
  const CPU2D = { willReadFrequently: true };
  const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const isLocal = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const has3 = typeof THREE !== 'undefined';
  const SERIF = '"Cinzel","Cormorant Garamond","Palatino Linotype",Palatino,Georgia,"Noto Serif TC","Songti TC",serif';
  const TAU = Math.PI * 2;

  let host = null, renderer = null, scene = null, camera = null, cv = null;
  let composer = null, bloomPass = null, useBloom = false, gpuName = '';
  let alive = false, inited = false, shown = false, raf = 0, last = 0, T = 0, W = 1, H = 1, DPR = 1;
  let region = null, mode = 'title', env = null;
  const envs = {};
  let lostFn = null, lostTold = false;
  const frameFns = new Set();

  // ================================================================ maths
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rngOf = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const EASE = {
    linear: t => t, in: t => t * t, out: t => 1 - (1 - t) * (1 - t), inOut: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
    sine: t => .5 - .5 * Math.cos(Math.PI * t), outCubic: t => 1 - Math.pow(1 - t, 3), inCubic: t => t * t * t,
    outExpo: t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t), back: t => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2),
  };
  const easeOf = e => typeof e === 'function' ? e : EASE[e] || EASE.inOut;

  // tileable 5-octave value noise, one 256² field reused at every scale
  const NZ = 256;
  let nField = null;
  function noiseField() {
    if (nField) return nField;
    const f = new Float32Array(NZ * NZ), r = rngOf(7717);
    let amp = 1, tot = 0;
    for (let cells = 8; cells <= 128; cells *= 2) {
      const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r();
      const st = cells / NZ;
      for (let y = 0; y < NZ; y++) {
        const fy = y * st, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), a = (y0 % cells) * cells, b = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < NZ; x++) {
          const fx = x * st, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), c = x0 % cells, d = (x0 + 1) % cells;
          f[y * NZ + x] += amp * lerp(lerp(g[a + c], g[a + d], sx), lerp(g[b + c], g[b + d], sx), sy);
        }
      }
      tot += amp; amp *= .55;
    }
    let mn = 9, mx = -9;
    for (let i = 0; i < f.length; i++) { f[i] /= tot; mn = Math.min(mn, f[i]); mx = Math.max(mx, f[i]); }
    for (let i = 0; i < f.length; i++) f[i] = (f[i] - mn) / (mx - mn);
    return nField = f;
  }
  function nz(u, v) {   // u,v in tiles; bilinear, wraps
    const f = noiseField(); u = (u - Math.floor(u)) * NZ; v = (v - Math.floor(v)) * NZ;
    const x = u | 0, y = v | 0, tx = u - x, ty = v - y, x1 = (x + 1) & 255, y1 = (y + 1) & 255;
    return lerp(lerp(f[(y & 255) * NZ + (x & 255)], f[(y & 255) * NZ + x1], tx), lerp(f[y1 * NZ + (x & 255)], f[y1 * NZ + x1], tx), ty);
  }

  // ================================================================ canvas textures
  const track = new Set();   // textures to free on dispose
  function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
  function texOf(c, srgb, rep) {
    const t = new THREE.CanvasTexture(c);
    if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
    if (rep !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = renderer ? Math.min(isTouch ? 2 : 8, renderer.capabilities.getMaxAnisotropy()) : 1;
    track.add(t);
    return t;
  }
  /* Paint a stone surface from two drawings: `height` (greyscale, 128 = face of the block) and
     `color`. Grain, cavity darkening, edge wear and a tangent-space normal map come for free. */
  function surface(o) {
    const s = o.size || 512, r = rngOf(o.seed || 1);
    const hc = canvasOf(s), hx = hc.getContext('2d', CPU2D);
    hx.fillStyle = 'rgb(150,150,150)'; hx.fillRect(0, 0, s, s); hx.lineCap = hx.lineJoin = 'round';
    o.height && o.height(hx, s, r);
    const cc = canvasOf(s), cx = cc.getContext('2d', CPU2D);
    cx.fillStyle = o.base || '#fff'; cx.fillRect(0, 0, s, s); cx.lineCap = cx.lineJoin = 'round';
    o.color && o.color(cx, s, rngOf((o.seed || 1) + 5));
    const hd = hx.getImageData(0, 0, s, s).data, cd = cx.getImageData(0, 0, s, s), c = cd.data;
    const h = new Float32Array(s * s), rough = o.rough === undefined ? .16 : o.rough, gs = o.grainScale || 1;
    for (let y = 0, i = 0; y < s; y++) for (let x = 0; x < s; x++, i++) {
      const u = x / s, v = y / s;
      h[i] = hd[i * 4] / 255 + (nz(u * 2 * gs, v * 2 * gs) - .5) * rough + (nz(u * 7 * gs + .3, v * 7 * gs) - .5) * rough * .55;
    }
    const nc = canvasOf(s), nx = nc.getContext('2d', CPU2D), nd = nx.createImageData(s, s), n = nd.data;
    const st = (o.strength || 1) * s / 512 * 5, sp = Math.max(2, s >> 7), cav = o.cavity === undefined ? 1 : o.cavity, stain = o.stain || 0;
    const M = s - 1;
    for (let y = 0, i = 0; y < s; y++) for (let x = 0; x < s; x++, i++) {
      const xl = (x - 1) & M, xr = (x + 1) & M, yu = (y - 1) & M, yd = (y + 1) & M;
      const dx = (h[y * s + xl] - h[y * s + xr]) * st, dy = (h[yd * s + x] - h[yu * s + x]) * st;
      const l = 1 / Math.sqrt(dx * dx + dy * dy + 1), k = i * 4;
      n[k] = (dx * l * .5 + .5) * 255; n[k + 1] = (dy * l * .5 + .5) * 255; n[k + 2] = (l * .5 + .5) * 255; n[k + 3] = 255;
      // cavity: this point against its neighbourhood
      const av = (h[y * s + ((x - sp) & M)] + h[y * s + ((x + sp) & M)] + h[((y - sp) & M) * s + x] + h[((y + sp) & M) * s + x]) * .25;
      const cv2 = clamp((h[i] - av) * 3.2 * cav, -.55, .13);
      const m = nz(x / s * 1 + .17, y / s * 1 + .61), g = nz(x / s * 9 * gs, y / s * 9 * gs);
      let f = 1 + cv2 + (m - .5) * (o.mottle === undefined ? .35 : o.mottle) + (g - .5) * .22;
      if (stain) f *= 1 - stain * smooth(.55, .8, nz(x / s * 3, y / s * .5 + .4));
      c[k] = clamp(c[k] * f, 0, 255); c[k + 1] = clamp(c[k + 1] * f, 0, 255); c[k + 2] = clamp(c[k + 2] * f, 0, 255);
      if (o.moss) {   // moss lives in the cavities and on the noise highs
        const q = smooth(.5, .72, m * .75 + (av - h[i]) * 1.6 + g * .3) * o.moss;
        c[k] = lerp(c[k], 40 + g * 58, q); c[k + 1] = lerp(c[k + 1], 62 + g * 70, q); c[k + 2] = lerp(c[k + 2], 18 + g * 26, q);
      }
    }
    cx.putImageData(cd, 0, 0); nx.putImageData(nd, 0, 0);
    return { map: texOf(cc), normalMap: texOf(nc, false), canvas: cc };
  }
  const gray = v => { v = clamp(v | 0, 0, 255); return `rgb(${v},${v},${v})`; };

  // masonry: courses of blocks with worn arrises; `tint(r)` colours each block
  function masonry(x, s, r, rows, cols, gap, fn) {
    for (let j = 0; j < rows; j++) {
      const y0 = j * s / rows, hh = s / rows, off = (j % 2) * .5;
      for (let i = 0; i < cols; i++) {
        const w = s / cols, x0 = (i + off) * w;
        for (const dx of [0, -s]) fn(x0 + dx + gap, y0 + gap, w - gap * 2, hh - gap * 2, r, i, j);
      }
    }
  }
  function rr(x, a, b, w, h, q) { q = Math.min(q, w / 2, h / 2); x.beginPath(); x.moveTo(a + q, b); x.arcTo(a + w, b, a + w, b + h, q); x.arcTo(a + w, b + h, a, b + h, q); x.arcTo(a, b + h, a, b, q); x.arcTo(a, b, a + w, b, q); x.closePath(); }

  // ---- carved signs. Each draws inside a unit box centred on 0,0 with the current fill/stroke.
  const SIGNS = {
    eye(c) { c.lineWidth = .09; c.beginPath(); c.moveTo(-.45, -.05); c.quadraticCurveTo(0, -.42, .45, -.05); c.quadraticCurveTo(0, .2, -.45, -.05); c.stroke(); c.beginPath(); c.arc(0, -.09, .13, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-.05, .1); c.lineTo(-.1, .42); c.moveTo(.12, .08); c.quadraticCurveTo(.2, .42, .42, .3); c.stroke(); },
    ankh(c) { c.lineWidth = .11; c.beginPath(); c.ellipse(0, -.24, .13, .19, 0, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(0, -.05); c.lineTo(0, .46); c.moveTo(-.24, .06); c.lineTo(.24, .06); c.stroke(); },
    wave(c) { c.lineWidth = .08; for (let k = -1; k < 2; k++) { c.beginPath(); for (let i = 0; i < 9; i++) c.lineTo(-.45 + i * .1125, k * .24 + (i % 2 ? .09 : -.05)); c.stroke(); } },
    sun(c) { c.beginPath(); c.arc(0, 0, .2, 0, TAU); c.fill(); c.lineWidth = .06; c.beginPath(); c.arc(0, 0, .36, 0, TAU); c.stroke(); },
    reed(c) { c.beginPath(); c.moveTo(-.06, .45); c.lineTo(-.06, -.05); c.quadraticCurveTo(-.2, -.3, .06, -.46); c.quadraticCurveTo(.22, -.2, .05, -.02); c.lineTo(.05, .45); c.fill(); },
    bird(c) { c.beginPath(); c.moveTo(-.12, -.42); c.quadraticCurveTo(.12, -.44, .1, -.2); c.quadraticCurveTo(.34, 0, .42, .34); c.quadraticCurveTo(.2, .24, .1, .26); c.lineTo(.06, .44); c.lineTo(-.02, .44); c.lineTo(-.02, .24); c.quadraticCurveTo(-.24, .1, -.14, -.22); c.lineTo(-.34, -.26); c.closePath(); c.fill(); },
    beetle(c) { c.beginPath(); c.ellipse(0, .08, .2, .28, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(0, -.26, .12, 0, TAU); c.fill(); c.lineWidth = .055; for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(k * .16, -.08 + i * .15); c.lineTo(k * .34, -.18 + i * .2); c.lineTo(k * .4, -.04 + i * .2); c.stroke(); } },
    man(c) { c.beginPath(); c.arc(-.02, -.32, .12, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-.12, -.18); c.lineTo(.12, -.18); c.lineTo(.14, .1); c.lineTo(.36, .14); c.lineTo(.36, .42); c.lineTo(-.2, .42); c.closePath(); c.fill(); c.lineWidth = .07; c.beginPath(); c.moveTo(.08, -.1); c.lineTo(.34, -.16); c.stroke(); },
    lotus(c) { c.lineWidth = .06; c.beginPath(); c.moveTo(0, .46); c.lineTo(0, .05); c.stroke(); for (const a of [-.8, -.4, 0, .4, .8]) { c.save(); c.translate(0, .08); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(.1, -.24, 0, -.46); c.quadraticCurveTo(-.1, -.24, 0, 0); c.fill(); c.restore(); } },
    snake(c) { c.lineWidth = .09; c.beginPath(); c.moveTo(-.44, .34); c.quadraticCurveTo(-.28, .06, -.12, .3); c.quadraticCurveTo(.02, .5, .1, .2); c.lineTo(.12, -.2); c.quadraticCurveTo(.14, -.4, .34, -.36); c.stroke(); },
    // mesoamerican block signs
    fret(c) { c.lineWidth = .11; c.beginPath(); for (const [a, b] of [[-.44, .4], [-.44, -.38], [.4, -.38], [.4, .2], [-.12, .2], [-.12, -.08], [.14, -.08]]) c.lineTo(a, b); c.stroke(); },
    face(c) { c.lineWidth = .08; rr(c, -.42, -.42, .84, .84, .16); c.stroke(); c.fillRect(-.28, -.18, .18, .13); c.fillRect(.1, -.18, .18, .13); c.beginPath(); c.moveTo(0, -.12); c.lineTo(.1, .1); c.lineTo(-.1, .1); c.fill(); c.fillRect(-.24, .19, .48, .11); },
    jaguar(c) { c.lineWidth = .08; c.beginPath(); c.arc(.05, 0, .34, -2.6, 2.3); c.stroke(); c.beginPath(); c.arc(.1, -.1, .09, 0, TAU); c.fill(); for (let i = 0; i < 4; i++) c.fillRect(-.3 + i * .15, .2 - (i % 2) * .05, .07, .16); c.beginPath(); c.moveTo(-.4, -.4); c.lineTo(-.12, -.3); c.lineTo(-.32, -.1); c.fill(); },
    dots(c) { for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-.28 + i * .28, -.28, .1, 0, TAU); c.fill(); } c.fillRect(-.42, 0, .84, .14); c.fillRect(-.42, .24, .84, .14); },
    spiral(c) { c.lineWidth = .1; c.beginPath(); for (let i = 0; i < 40; i++) { const a = i * .33, q = .42 - i * .0098; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.stroke(); },
  };
  const EGY = ['eye', 'ankh', 'wave', 'sun', 'reed', 'bird', 'beetle', 'man', 'lotus', 'snake'], MESO = ['fret', 'face', 'jaguar', 'dots', 'spiral', 'snake', 'fret', 'face'];
  function sign(c, name, x, y, s, flip) { c.save(); c.translate(x, y); c.scale(flip ? -s : s, s); SIGNS[name](c); c.restore(); }

  // 8-fold star pattern, `n` stars per tile. Calls paint(kind, path) — kind star | cross | kite
  function zellige(c, s, n, cols, grout) {
    const u = s / n; c.fillStyle = grout; c.fillRect(0, 0, s, s);
    const g = u * .012;
    const star = (x, y, q, col) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, d = i % 2 ? q * .765 : q; c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } c.closePath(); c.fill(); };
    const poly = (p, col) => { c.fillStyle = col; c.beginPath(); p.forEach(q => c.lineTo(q[0], q[1])); c.closePath(); c.fill(); };
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
      const x = (i + .5) * u, y = (j + .5) * u, k = ((i + j) % 2 + 2) % 2, R = u * .5;
      // corner crosses
      const cx = x + u / 2, cy = y + u / 2, q = u * .5 - g * 2, d = R * .293;
      poly([[cx, cy - q + d * .9], [cx + d, cy - d], [cx + q - d * .9, cy], [cx + d, cy + d], [cx, cy + q - d * .9], [cx - d, cy + d], [cx - q + d * .9, cy], [cx - d, cy - d]].map(p => p), cols[2]);
      star(cx, cy, u * .13, cols[4]);
      star(x, y, R - g, cols[k]);
      star(x, y, R * .8, grout); star(x, y, R * .75, cols[3]);
      star(x, y, R * .5, grout); star(x, y, R * .45, cols[k]);
      star(x, y, R * .2, cols[4]);
    }
  }

  // matcaps: a painted sphere — horizon line, warm bounce, tight highlight
  function matcap(lo, mid, hi, spec, cool) {
    const s = 128, c = canvasOf(s), x = c.getContext('2d', CPU2D);
    const g = x.createLinearGradient(0, 0, 0, s); g.addColorStop(0, mid); g.addColorStop(.3, hi); g.addColorStop(.47, mid); g.addColorStop(.54, lo); g.addColorStop(.72, lo); g.addColorStop(.88, mid); g.addColorStop(1, lo);
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    let q = x.createRadialGradient(44, 34, 1, 44, 34, 40); q.addColorStop(0, spec); q.addColorStop(.25, 'rgba(255,240,210,.55)'); q.addColorStop(1, 'rgba(255,240,210,0)'); x.fillStyle = q; x.fillRect(0, 0, s, s);
    q = x.createRadialGradient(64, 64, 44, 64, 64, 66); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(.7, 'rgba(0,0,0,.35)'); q.addColorStop(1, cool || 'rgba(120,150,190,.5)'); x.fillStyle = q; x.fillRect(0, 0, s, s);
    const t = texOf(c, true, false); return t;
  }
  let TX = {};   // shared small textures
  function sharedTex() {
    if (TX.soft) return TX;
    let c = canvasOf(128), x = c.getContext('2d', CPU2D), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.12, 'rgba(255,255,255,.62)'); g.addColorStop(.35, 'rgba(255,255,255,.2)'); g.addColorStop(.7, 'rgba(255,255,255,.045)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); x.fillStyle = g; x.fillRect(0, 0, 128, 128); TX.soft = texOf(c, false, false);
    c = canvasOf(128); x = c.getContext('2d', CPU2D); g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,.72)'); g.addColorStop(.45, 'rgba(0,0,0,.5)'); g.addColorStop(.75, 'rgba(0,0,0,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); TX.blob = texOf(c, true, false);
    // noise as data: r = fbm, g = fbm offset, b = fine
    c = canvasOf(256); x = c.getContext('2d', CPU2D); const d = x.createImageData(256, 256);
    for (let j = 0, i = 0; j < 256; j++) for (let k = 0; k < 256; k++, i += 4) { d.data[i] = nz(k / 256, j / 256) * 255; d.data[i + 1] = nz(k / 256 + .37, j / 256 + .71) * 255; d.data[i + 2] = nz(k / 64, j / 64) * 255; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); TX.noise = texOf(c, false); TX.noise.anisotropy = 1;
    TX.gold = matcap('#4a2a08', '#b07a25', '#ffe09a', '#fffbe8', 'rgba(150,120,80,.6)');
    return TX;
  }

  // ================================================================ shared uniforms & uber material
  const U = {
    uTime: { value: 0 }, uFogCol: { value: null }, uFogSun: { value: null }, uSunDir: { value: null },
    uFogD: { value: .01 }, uFogH: { value: .03 }, uGlow: { value: 1 }, uEmMax: { value: 50 }, uEnv: { value: 1 }, uRimCol: { value: null },
    uSat: { value: 1 }, uCon: { value: 1.14 }, uTint: { value: null }, uMatcap: { value: null }, uNoise: { value: null }, uBack: { value: 0 },
  };
  const AIR = `
    uniform vec3 uFogCol, uFogSun, uSunDir, uTint; uniform float uFogD, uFogH, uSat, uCon;
    vec3 rlAir(vec3 c, vec3 wp){
      vec3 d = wp - cameraPosition; float L = length(d); vec3 v = d / max(L, .001);
      float h = exp(-max(wp.y * .6 + cameraPosition.y * .4, 0.) * uFogH);
      float f = 1. - exp(-pow(L * uFogD, 1.35) * h);
      float s = max(dot(v, uSunDir), 0.);
      return mix(c, mix(uFogCol, uFogSun, pow(s, 5.) * .85), f);
    }
    vec3 rlGrade(vec3 c){ float l = dot(c, vec3(.2126,.7152,.0722)); c = max(mix(vec3(l), c, uSat), 0.) * uTint; return .2 * pow(c * 5., vec3(uCon)); }`;
  const airU = () => ({ uFogCol: U.uFogCol, uFogSun: U.uFogSun, uSunDir: U.uSunDir, uTint: U.uTint, uFogD: U.uFogD, uFogH: U.uFogH, uSat: U.uSat, uCon: U.uCon, uTime: U.uTime, uNoise: U.uNoise, uGlow: U.uGlow, uEmMax: U.uEmMax });

  /* o: { map, normalMap, rough, normal, vc:true (vertex colours + aK), color, metal, emis, tex, rim, side, alphaTest, transparent, opacity } */
  function uber(o) {
    const m = new THREE.MeshStandardMaterial({
      color: o.color === undefined ? 0xffffff : o.color, map: o.map || null, normalMap: o.normalMap || null, roughness: o.rough === undefined ? .86 : o.rough, metalness: 0,
      vertexColors: !!o.vc, side: o.side || THREE.FrontSide, alphaTest: o.alphaTest || 0, transparent: !!o.transparent, opacity: o.opacity === undefined ? 1 : o.opacity,
    });
    if (o.normal) m.normalScale.set(o.normal, o.normal);
    m.fog = false;
    const own = m.userData.u = {
      uMetal: { value: o.metal || 0 }, uEmis: { value: o.emis || 0 }, uRim: { value: o.rim === undefined ? .35 : o.rim }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(0xffffff) },
      uDis: { value: 0 }, uDisCol: { value: new THREE.Color(0xffb050) }, uEmisCol: { value: new THREE.Color(o.emisCol === undefined ? 0xffffff : o.emisCol) }, uGl: { value: 1 },
    };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U, own);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec4 aK; varying vec4 vK; varying vec3 vWP; varying vec3 vLP; uniform float uTime;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vK = aK; vLP = position;
          if (aK.z > .001) { float ph = position.x * .7 + position.z * .55; float w = aK.z * aK.z;
            transformed.x += w * (sin(uTime * 1.15 + ph + position.y * .5) * .22 + sin(uTime * 2.9 + ph * 2.3) * .06);
            transformed.z += w * (cos(uTime * 1.4 + ph * 1.3 + position.y * .8) * .26 + sin(uTime * 3.7 + position.y * 2.) * .05); }`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 rlw = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            rlw = instanceMatrix * rlw;
          #endif
          vWP = (modelMatrix * rlw).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec4 vK; varying vec3 vWP; varying vec3 vLP; uniform float uMetal, uEmis, uRim, uFlash, uDis, uGlow, uEmMax, uEnv, uTime, uGl, uBack; uniform vec3 uFlashCol, uDisCol, uRimCol, uEmisCol; uniform sampler2D uMatcap, uNoise;` + AIR)
        .replace('#include <map_fragment>', `
          #ifdef USE_MAP
            vec4 rlt = texture2D(map, vMapUv); diffuseColor.rgb *= mix(vec3(1.), rlt.rgb, vK.w); diffuseColor.a *= rlt.a;
          #endif
          float rlEdge = 0.;
          if (uDis > .001) { float dn = texture2D(uNoise, vLP.xy * .45 + vLP.z * .31).r * .75 + clamp(vLP.y * .16, 0., .35); float q = dn - (1. - uDis * 1.15); if (q > 0.) discard; rlEdge = smoothstep(-.05, 0., q); }`)
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * vK.w;'))
        .replace('#include <opaque_fragment>', `
          totalSpecular = totalSpecular / (1. + totalSpecular * .9); outgoingLight = totalDiffuse + totalSpecular; vec3 rlN = normalize(normal), rlV = normalize(vViewPosition);
          float mt = clamp(vK.x + uMetal, 0., 1.);
          if (mt > .003) {
            vec3 mx = normalize(vec3(rlV.z, 0., -rlV.x)), my = cross(rlV, mx);
            vec3 mc = texture2D(uMatcap, vec2(dot(mx, rlN), dot(my, rlN)) * .495 + .5).rgb;
            outgoingLight = mix(outgoingLight, diffuseColor.rgb * mc * (uEnv * 1.9 + reflectedLight.directDiffuse * .55) + totalSpecular * .7, mt);
          }
          float fr = pow(1. - saturate(dot(rlN, rlV)), 3.2);
          vec3 wn = inverseTransformDirection(rlN, viewMatrix);
          outgoingLight += uRimCol * fr * uRim * (.25 + .75 * saturate(wn.y * .5 + dot(wn.xz, uSunDir.xz) + .25));
          outgoingLight += diffuseColor.rgb * uEmisCol * (vK.y * 2.1 + uEmis) * uGlow * uGl;
          { float emx = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); if ((vK.y + uEmis) * uGl > .3 && emx > uEmMax) { float nv = abs(dot(normalize(normal), normalize(vViewPosition))); outgoingLight = pow(outgoingLight / emx, vec3(mix(2.4, .75, smoothstep(.25, 1., nv)))) * uEmMax * mix(.8, 1.05, nv); } }
          float bk = 1. - uBack * smoothstep(-3.2, -9., vWP.z); outgoingLight = mix(vec3(dot(outgoingLight, vec3(.3, .55, .15))), outgoingLight, .45 + .55 * bk) * bk;
          outgoingLight = mix(outgoingLight, uFlashCol, uFlash) + uDisCol * rlEdge * 1.5;
          #include <opaque_fragment>
          gl_FragColor.rgb = rlGrade(rlAir(gl_FragColor.rgb, vWP));`)
        .replace('#include <fog_fragment>', '');
    };
    m.customProgramCacheKey = () => 'rl-uber2';
    return m;
  }

  // ================================================================ merged geometry
  const _m = has3 ? new THREE.Matrix4() : null, _q = has3 ? new THREE.Quaternion() : null, _e = has3 ? new THREE.Euler() : null,
    _p = has3 ? new THREE.Vector3() : null, _s = has3 ? new THREE.Vector3() : null, _nm = has3 ? new THREE.Matrix3() : null, _c = has3 ? new THREE.Color() : null, _c2 = has3 ? new THREE.Color() : null;
  const lin = hex => { _c.set(hex); return [_c.r, _c.g, _c.b]; };
  const mat4 = (p, r, s) => {
    _e.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0); _q.setFromEuler(_e);
    _p.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
    if (typeof s === 'number') _s.set(s, s, s); else _s.set(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1);
    return new THREE.Matrix4().compose(_p, _q, _s);
  };
  /* Collects geometry per material key. add(key, geo, o):
     p, r, s | m   transform          c   colour (hex)      c2  colour at the top (vertical ramp)
     k             [metal, emissive, sway, texture]
     uv            metres per texture tile (box projection) or false = keep the geometry's own UVs
     ao            height above y0 over which the base is darkened      y0  (default: lowest vertex)
     sw            sway grows with height: [yRest, yFull] (hang: yRest above yFull)                 */
  class Bag {
    constructor() { this.b = {}; this.base = null; }
    with(m, fn) { const o = this.base; this.base = o ? o.clone().multiply(m) : m; fn(); this.base = o; return this; }
    at(p, r, s, fn) { return this.with(mat4(p, r, s), fn); }
    add(key, geo, o) {
      o = o || {};
      const B = this.b[key] || (this.b[key] = { p: [], n: [], u: [], c: [], k: [] });
      const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv;
      _m.copy(o.m || mat4(o.p, o.r, o.s)); if (this.base) _m.premultiply(this.base);
      _nm.getNormalMatrix(_m);
      const flip = _m.determinant() < 0;
      const a = lin(o.c === undefined ? 0xffffff : o.c), b = o.c2 === undefined ? null : lin(o.c2), k = o.k || [0, 0, 0, 1], uv = o.uv === undefined ? 2 : o.uv;
      const e = _m.elements, ne = _nm.elements, n = P.count, W3 = new Float32Array(n * 3);
      let y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < n; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        W3[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; const wy = W3[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W3[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        if (wy < y0) y0 = wy; if (wy > y1) y1 = wy;
      }
      const ay = o.y0 === undefined ? y0 : o.y0, span = Math.max(y1 - y0, .001);
      for (let i = 0; i < n; i += 3) {
        const A = i * 3;
        const ux = W3[A + 3] - W3[A], uy = W3[A + 4] - W3[A + 1], uz = W3[A + 5] - W3[A + 2], vx = W3[A + 6] - W3[A], vy = W3[A + 7] - W3[A + 1], vz = W3[A + 8] - W3[A + 2];
        const fx = Math.abs(uy * vz - uz * vy), fy = Math.abs(uz * vx - ux * vz), fz = Math.abs(ux * vy - uy * vx);
        for (let q = 0; q < 3; q++) {
          const j = i + (flip ? 2 - q : q), J = j * 3, x = W3[J], y = W3[J + 1], z = W3[J + 2];
          B.p.push(x, y, z);
          const nx = N.getX(j), ny = N.getY(j), nzz = N.getZ(j);
          let X = ne[0] * nx + ne[3] * ny + ne[6] * nzz, Y = ne[1] * nx + ne[4] * ny + ne[7] * nzz, Z = ne[2] * nx + ne[5] * ny + ne[8] * nzz; const l = Math.hypot(X, Y, Z) || 1;
          B.n.push(X / l, Y / l, Z / l);
          if (uv === false) B.u.push(UV ? UV.getX(j) : 0, UV ? UV.getY(j) : 0);
          else if (Array.isArray(uv)) B.u.push(UV.getX(j) * uv[0] + (uv[2] || 0), UV.getY(j) * uv[1] + (uv[3] || 0));
          else if (fy > fx && fy > fz) B.u.push(x / uv, -z / uv);
          else if (fx > fz) B.u.push(z / uv, y / uv);
          else B.u.push(x / uv, y / uv);
          let f = o.ao ? lerp(o.aoMin === undefined ? .42 : o.aoMin, 1, smooth(0, 1, (y - ay) / o.ao)) : 1;
          if (o.fn) f *= o.fn(x, y, z);
          const t = b ? clamp((y - y0) / span, 0, 1) : 0;
          B.c.push((b ? lerp(a[0], b[0], t) : a[0]) * f, (b ? lerp(a[1], b[1], t) : a[1]) * f, (b ? lerp(a[2], b[2], t) : a[2]) * f);
          B.k.push(k[0], k[1], o.sw ? k[2] * clamp((y - o.sw[0]) / (o.sw[1] - o.sw[0]), 0, 1) : k[2], k[3]);
        }
      }
      return this;
    }
    geo(key) {
      const B = this.b[key], g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(B.k, 4));
      return g;
    }
    build(mats, parent) {   // one mesh per key
      const out = {};
      for (const key in this.b) { if (!mats[key]) throw new Error('RelicArt: no material ' + key); const me = new THREE.Mesh(this.geo(key), mats[key]); me.name = key; me.matrixAutoUpdate = false; if (parent) parent.add(me); out[key] = me; }
      this.b = {};
      return out;
    }
  }
  // geometry helpers (cached by arguments — Bag copies them, props share them)
  const gCache = new Map();
  const cached = (name, fn) => (...a) => { const k = name + a.join(); let g = gCache.get(k); if (!g) gCache.set(k, g = fn(...a)); return g; };
  const G = {
    box: cached('b', (w, h, d) => new THREE.BoxGeometry(w, h, d)),
    rbox: cached('rb', (w, h, d, r, s) => new THREE.RoundedBoxGeometry(w, h, d, s || 1, r || .05)),
    cyl: cached('c', (a, b, h, n, open) => new THREE.CylinderGeometry(a, b, h, n || 24, 1, !!open)),
    sph: cached('s', (r, a, b) => new THREE.SphereGeometry(r, a || 20, b || 14)),
    dome: cached('d', (r, a, b) => new THREE.SphereGeometry(r, a || 24, b || 10, 0, TAU, 0, Math.PI / 2)),
    cone: cached('k', (r, h, n) => new THREE.ConeGeometry(r, h, n || 16)),
    tor: cached('t', (r, t, a, b, arc) => new THREE.TorusGeometry(r, t, a || 8, b || 32, arc || TAU)),
    cap: cached('p', (r, l, a, b) => new THREE.CapsuleGeometry(r, l, a || 6, b || 14)),
    oct: cached('o', (r, d) => new THREE.OctahedronGeometry(r, d || 0)),
    ico: cached('i', (r, d) => new THREE.IcosahedronGeometry(r, d || 0)),
    dodeca: cached('dd', r => new THREE.DodecahedronGeometry(r, 0)),
    plane: cached('pl', (w, h, a, b) => new THREE.PlaneGeometry(w, h, a || 1, b || 1)),
    // tapered box: bottom w0×d0, top w1×d1, origin at the bottom centre
    tbox: cached('tb', (w0, d0, w1, d1, h, bev) => {
      const g = bev ? new THREE.RoundedBoxGeometry(1, 1, 1, 1, bev) : new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5; p.setXYZ(i, p.getX(i) * lerp(w0, w1, t), t * h, p.getZ(i) * lerp(d0, d1, t)); }
      const q = g.index ? g.toNonIndexed() : g; q.computeVertexNormals(); return q;
    }),
  };
  const lathe = (pts, n) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n || 24);
  function extrude(pts, depth, bevel, curve) {
    const sh = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: !!bevel, bevelSize: bevel || 0, bevelThickness: bevel || 0, bevelSegments: 2, curveSegments: curve || 14, steps: 1 });
    g.translate(0, 0, -depth / 2); return g;
  }
  const tube = (pts, r, seg, rad, closed) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), !!closed), seg || 24, r, rad || 8, !!closed);
  // tube whose radius varies along its length: rf(t)
  function taper(pts, rf, seg, rad) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, seg || 24, 1, rad || 10, false), p = g.attributes.position, S = seg || 24, R = rad || 10, v = new THREE.Vector3();
    for (let i = 0; i <= S; i++) { c.getPointAt(i / S, v); const k = rf(i / S); for (let j = 0; j <= R; j++) { const q = i * (R + 1) + j; p.setXYZ(q, v.x + (p.getX(q) - v.x) * k, v.y + (p.getY(q) - v.y) * k, v.z + (p.getZ(q) - v.z) * k); } }
    g.computeVertexNormals(); return g;
  }

  // ================================================================ air, light and particles
  const OUT = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;
  function shader(o) {
    const m = new THREE.ShaderMaterial({ uniforms: Object.assign(airU(), o.u || {}), vertexShader: o.v, fragmentShader: AIR + '\nuniform float uTime, uGlow; uniform sampler2D uNoise;\n' + o.f, transparent: o.transparent !== false, depthWrite: !!o.depthWrite, side: o.side || THREE.FrontSide, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending });
    m.fog = false; return m;
  }
  // instanced quads: list of { attribute: n[] }
  function quads(n, attrs, mat, order, base) {
    const b = base || new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv);
    for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(attrs[k]), attrs[k].length / n));
    g.instanceCount = n;
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order || 0; m.matrixAutoUpdate = false; return m;
  }

  function skyDome(d) {
    const u = { cTop: { value: null }, cMid: { value: null }, uDisc: { value: new THREE.Vector4(d.disc[0], d.disc[1], d.disc[2], d.stars || 0) }, uDiscCol: { value: new THREE.Color(d.discCol) }, uCloud: { value: new THREE.Vector3(d.cloud[0], d.cloud[1], d.cloud[2]) }, uSkyI: { value: 1 }, uMoon: { value: d.moon ? 1 : 0 }, uDiscDir: { value: new THREE.Vector3(...d.dir).normalize() } };
    const m = shader({
      u, transparent: false, side: THREE.BackSide,
      v: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`,
      f: `varying vec3 vD; uniform vec3 cTop, cMid, uDiscCol, uCloud, uDiscDir; uniform vec4 uDisc; uniform float uSkyI, uMoon;
        float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        void main(){
          vec3 v = normalize(vD); float y = v.y;
          float s = max(dot(v, uDiscDir), 0.);
          vec3 hor = mix(uFogCol, uFogSun, pow(s, 5.) * .85);
          vec3 c = mix(hor, cMid, smoothstep(-.01, .24, y)); c = mix(c, cTop, smoothstep(.09, .5, y));
          // stars
          if (uDisc.w > 0.) { vec2 g = vec2(atan(v.x, v.z) * 38., v.y * 46.); vec2 id = floor(g); float h = hash(id); vec2 o = fract(g) - .5 - (vec2(hash(id + 3.1), hash(id + 7.7)) - .5) * .7;
            float tw = .6 + .4 * sin(uTime * (1. + h * 3.) + h * 40.); c += vec3(.8, .88, 1.) * smoothstep(.11 * h, 0., length(o)) * step(.62, h) * tw * smoothstep(.04, .3, y) * uDisc.w * 1.6; }
          // clouds: two sheets, lit from the disc
          vec2 cu = v.xz / (abs(y) + .16);
          float n1 = texture2D(uNoise, cu * uCloud.y * vec2(.055, .13) + vec2(uTime * .0011, 0.)).r, n2 = texture2D(uNoise, cu * uCloud.y * vec2(.13, .3) - vec2(uTime * .0016, .3)).g;
          float cl = smoothstep(1. - uCloud.x, 1.25 - uCloud.x, n1 * .68 + n2 * .42) * smoothstep(.015, .16, y) * uCloud.z;
          vec3 cc = mix(mix(cMid, cTop, .35) * .75, uDiscCol * .8 + cMid * .3, pow(s, 3.) * .8 + .12);
          c = mix(c, cc, cl * .8);
          // sun or moon
          float a = acos(clamp(dot(v, uDiscDir), -1., 1.));
          float disc = smoothstep(uDisc.x, uDisc.x * (uMoon > .5 ? .985 : .9), a);
          if (uMoon > .5) { vec3 rx = normalize(cross(vec3(0., 1., 0.), uDiscDir)), ry = cross(uDiscDir, rx); vec2 mu = vec2(dot(v, rx), dot(v, ry)) / uDisc.x;
            float cr = texture2D(uNoise, mu * .16 + .4).r, c2 = texture2D(uNoise, mu * .5 + .1).g; float tx = .62 + .5 * smoothstep(.36, .62, cr) - .16 * c2; float limb = sqrt(max(1. - dot(mu, mu), 0.));
            c = mix(c, uDiscCol * tx * (.55 + .5 * limb) * uDisc.y, disc * (1. - cl * .35)); }
          else c = mix(c, uDiscCol * uDisc.y, disc * (1. - cl * .5));
          c += uDiscCol * (exp(-a * uDisc.z) * .55 + exp(-a * uDisc.z * .28) * .22) * mix(1., .3, uMoon);
          c = mix(c, hor, smoothstep(.02, -.05, y));
          gl_FragColor = vec4(rlGrade(c * uSkyI), 1.); ${OUT} }`,
    });
    const me = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m); me.frustumCulled = false; me.renderOrder = -10; me.userData.u = u; return me;
  }

  // halo sprites. list: { p:[x,y,z], c:hex, s:size, f:flicker 0..1, i:intensity }
  function halos(list) {
    const p = [], c = [], q = []; const r = rngOf(3);
    list.forEach(l => { p.push(...l.p); const a = lin(l.c), i = l.i === undefined ? 1 : l.i; c.push(a[0] * i, a[1] * i, a[2] * i); q.push(l.s, l.f || 0, r() * 60); });
    const u = { uMap: { value: sharedTex().soft }, uI: { value: 1 } };
    const m = shader({ add: true, u,
      v: `attribute vec3 iP, iC, iQ; varying vec3 vC; varying vec2 vU; varying vec3 vWP; uniform float uTime; void main(){ vU = uv; float f = 1. + iQ.y * (sin(uTime * 9. + iQ.z) * .09 + sin(uTime * 23. + iQ.z * 2.) * .06); vC = iC * f; vWP = (modelMatrix * vec4(iP, 1.)).xyz; vec4 mv = viewMatrix * vec4(vWP, 1.); mv.xy += position.xy * iQ.x * f; mv.z += min(iQ.x * .12, .4); gl_Position = projectionMatrix * mv; }`,
      f: `varying vec3 vC; varying vec2 vU; varying vec3 vWP; uniform sampler2D uMap; uniform float uI; void main(){ float a = texture2D(uMap, vU).r; float L = length(vWP - cameraPosition); gl_FragColor = vec4(rlGrade(vC * a * a * uGlow * uI * exp(-pow(L * uFogD, 1.35) * .7) * .85), a); ${OUT} }` });
    const me = quads(list.length, { iP: p, iC: c, iQ: q }, m, 6); me.userData.u = u; return me;
  }

  // flames: list { p, s:[w,h], c? }
  function flames(list) {
    const p = [], q = [], r = rngOf(9);
    list.forEach(l => { p.push(...l.p); q.push(l.s[0], l.s[1], r() * 10); });
    const u = { uI: { value: 1 }, uA: { value: new THREE.Color(0xffe2a0) }, uB: { value: new THREE.Color(0xff6a14) } };
    const m = shader({ add: true, u,
      v: `attribute vec3 iP, iQ; varying vec2 vU; varying float vS; void main(){ vU = uv; vS = iQ.z; vec3 w = (modelMatrix * vec4(iP, 1.)).xyz; vec3 r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); w += r * position.x * iQ.x + vec3(0., (position.y + .5) * iQ.y, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      f: `varying vec2 vU; varying float vS; uniform float uI; uniform vec3 uA, uB; void main(){
        vec2 q = vU; float t = uTime * .9 + vS; float n = texture2D(uNoise, vec2(q.x * .35 + vS, q.y * .28 - t * .55)).r, n2 = texture2D(uNoise, vec2(q.x * .8 - vS, q.y * .6 - t * 1.1)).g;
        float x = (q.x - .5) * 2. + (n - .5) * 1.1 * q.y; float w = mix(.62, .02, pow(q.y, .8)) * smoothstep(0., .1, q.y);
        float b = smoothstep(w, w * .15, abs(x)) * smoothstep(1., .45, q.y + (n2 - .4) * .55);
        vec3 c = mix(uB, uA, smoothstep(.25, .95, b)) * (1.2 + b * 2.2); gl_FragColor = vec4(rlGrade(c * b * uI), b); ${OUT} }` });
    const me = quads(list.length, { iP: p, iQ: q }, m, 7); me.userData.u = u; return me;
  }

  // drifting mist sheets: list { p, s:[w,h], o:opacity, v:speed }
  function mist(list, col, add) {
    const p = [], q = []; list.forEach((l, i) => { p.push(...l.p); q.push(l.s[0], l.s[1], l.o, i * 1.37 + (l.v || 0)); });
    const u = { uCol: { value: col ? new THREE.Color(col) : null }, uI: { value: 1 } }; if (!col) u.uCol = U.uFogCol;
    const m = shader({ add, u,
      v: `attribute vec3 iP; attribute vec4 iQ; varying vec2 vU; varying vec2 vS; varying float vD; void main(){ vU = uv; vS = iQ.zw; vec3 w = (modelMatrix * vec4(iP, 1.)).xyz; vec3 r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); w += r * position.x * iQ.x + vec3(0., position.y * iQ.y, 0.); vec4 mv = viewMatrix * vec4(w, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      f: `varying vec2 vU, vS; varying float vD; uniform vec3 uCol; uniform float uI; void main(){
        vec2 q = vU; float n = texture2D(uNoise, vec2(q.x * .55 + uTime * .008 + vS.y, q.y * .32 + vS.y * .7)).r, n2 = texture2D(uNoise, vec2(q.x * 1.2 - uTime * .013, q.y * .7 + vS.y)).g;
        float e = smoothstep(0., .3, q.x) * smoothstep(1., .7, q.x) * smoothstep(0., .35, q.y) * smoothstep(1., .45, q.y);
        float a = smoothstep(.28, .85, n * .65 + n2 * .4) * e * vS.x * uI * smoothstep(1.5, 9., vD); gl_FragColor = vec4(rlGrade(uCol * 1.08), a); ${OUT} }` });
    const me = quads(list.length, { iP: p, iQ: q }, m, 4); me.userData.u = u; return me;
  }

  // light shafts: list { a:[x,y,z] top, b:[x,y,z] bottom, w0, w1, o }
  function shafts(list, col) {
    const pos = [], uv = [], al = [];
    list.forEach(l => {
      const A = new THREE.Vector3(...l.a), B = new THREE.Vector3(...l.b), d = B.clone().sub(A).normalize();
      for (const f of [[0, 0, 1], [1, 0, .35]]) { const s = new THREE.Vector3().crossVectors(d, new THREE.Vector3(...f)).normalize();
        const q = [A.clone().addScaledVector(s, -l.w0), A.clone().addScaledVector(s, l.w0), B.clone().addScaledVector(s, l.w1), B.clone().addScaledVector(s, -l.w1)], t = [[0, 1], [1, 1], [1, 0], [0, 0]];
        for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(q[i].x, q[i].y, q[i].z); uv.push(...t[i]); al.push(l.o); } }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aA', new THREE.Float32BufferAttribute(al, 1));
    const u = { uCol: { value: new THREE.Color(col) }, uI: { value: 1 } };
    const m = shader({ add: true, side: THREE.DoubleSide, u,
      v: `attribute float aA; varying vec2 vU; varying float vA, vD; void main(){ vU = uv; vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      f: `varying vec2 vU; varying float vA, vD; uniform vec3 uCol; uniform float uI; void main(){ float e = pow(sin(vU.x * 3.14159), 1.6) * smoothstep(0., .3, vU.y) * (.35 + .65 * vU.y) * smoothstep(1., .72, vU.y); float n = texture2D(uNoise, vec2(vU.x * .5 + uTime * .006, vU.y * .12 + uTime * .004)).r; float n2 = texture2D(uNoise, vec2(vU.x * .9 - uTime * .01, .3)).g;
        gl_FragColor = vec4(rlGrade(uCol * e * vA * uI * (.45 + n * .6) * (.5 + n2) * smoothstep(.5, 5., vD)), 1.); ${OUT} }` });
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 5; me.userData.u = u; me.matrixAutoUpdate = false; return me;
  }

  // ambient motes wrapped around the camera: kind 0 dust, 1 fireflies, 2 embers
  function motes(n, o) {
    const p = [], q = [], r = rngOf(o.seed || 21); for (let i = 0; i < n; i++) { p.push(r(), r(), r()); q.push(r(), r()); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2));
    const u = { uCol: { value: new THREE.Color(o.c) }, uBox: { value: new THREE.Vector3(...(o.box || [18, 7, 18])) }, uVel: { value: new THREE.Vector3(...(o.v || [.25, .06, .1])) }, uSz: { value: (o.s || 1) * 1 }, uPx: { value: 1 }, uFly: { value: o.fly ? 1 : 0 }, uMap: { value: sharedTex().soft }, uI: { value: 1 }, uY: { value: o.y || 0 } };
    const m = shader({ add: true, u,
      v: `attribute vec2 aQ; uniform vec3 uBox, uVel; uniform float uSz, uPx, uFly, uTime, uY; varying float vA; void main(){
        vec3 q = position * uBox + uVel * uTime * (.5 + aQ.x) + vec3(sin(uTime * (.3 + aQ.y * .5) + aQ.x * 40.), sin(uTime * (.4 + aQ.x * .5) + aQ.y * 30.) * .6, cos(uTime * .35 + aQ.y * 50.)) * (.35 + uFly * .9);
        vec3 b = vec3(cameraPosition.x - uBox.x * .5, uY, cameraPosition.z - uBox.z); vec3 w = b + mod(q - b, uBox);
        vec4 mv = viewMatrix * vec4(w, 1.); float tw = mix(.55 + .45 * sin(uTime * (.8 + aQ.x) + aQ.y * 40.), pow(max(sin(uTime * (.7 + aQ.x) + aQ.y * 40.), 0.), 3.), uFly);
        vec3 k = (w - b) / uBox; float e = smoothstep(0., .12, k.x) * smoothstep(1., .88, k.x) * smoothstep(1., .8, k.y) * smoothstep(.0, .1, k.y) * smoothstep(0., .12, k.z);
        vA = tw * e * smoothstep(.6, 2.2, -mv.z); gl_PointSize = uSz * uPx * (.5 + aQ.y) * 26. / max(-mv.z, .5); gl_Position = projectionMatrix * mv; }`,
      f: `varying float vA; uniform vec3 uCol; uniform sampler2D uMap; uniform float uI; void main(){ float a = texture2D(uMap, gl_PointCoord).r; gl_FragColor = vec4(rlGrade(uCol * a * vA * uI), 1.); ${OUT} }` });
    const me = new THREE.Points(g, m); me.frustumCulled = false; me.renderOrder = 8; me.userData.u = u; me.userData.mote = 1; me.matrixAutoUpdate = false; return me;
  }

  // a flock circling far away
  function birds(n, c, R, y, z, col, sz) {
    const base = new THREE.BufferGeometry(); // body + two wings, wing tip flagged in uv.x
    base.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .3, 0, 0, -.35, -1, 0, -.1, 0, 0, .3, 1, 0, -.1, 0, 0, -.35], 3)); base.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 2)); base.setIndex([0, 1, 2, 3, 4, 5]);
    const q = [], r = rngOf(n); for (let i = 0; i < n; i++) q.push(r() * TAU, .7 + r() * .6, (r() - .5) * 8, r() * 10);
    const m = shader({ side: THREE.DoubleSide, transparent: false, depthWrite: true, u: { uCol: { value: new THREE.Color(col) }, uC: { value: new THREE.Vector3(c, y, z) }, uR: { value: R }, uS: { value: sz || .55 } },
      v: `attribute vec4 iQ; uniform vec3 uC; uniform float uTime, uR, uS; varying vec3 vWP; void main(){ float a = iQ.x * .35 + uTime * .06 * iQ.y; vec3 c = uC + vec3(cos(a) * uR * iQ.y, iQ.z + sin(uTime * .3 + iQ.w), sin(a) * uR * .5 * iQ.y); float f = sin(uTime * (5. + iQ.y * 3.) + iQ.w * 6.) * smoothstep(-.4, .3, sin(uTime * .5 + iQ.w)); vec3 p = position * uS; p.y += uv.x * f * .55 * uS; vec2 d = vec2(-sin(a), cos(a)); p.xz = vec2(p.x * d.y + p.z * d.x, -p.x * d.x + p.z * d.y); vWP = c + p; gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.); }`,
      f: `uniform vec3 uCol; varying vec3 vWP; void main(){ gl_FragColor = vec4(rlGrade(rlAir(uCol, vWP)), 1.); ${OUT} }` });
    return quads(n, { iQ: q }, m, 0, base);
  }

  // still water: sky mirror, rippled glints, streak under the sun / moon
  function water(w, d, p, o) {
    const u = { cDeep: { value: new THREE.Color(o.deep) }, cSky: { value: new THREE.Color(o.sky) }, cGlint: { value: new THREE.Color(o.glint) }, uRp: { value: o.ripple || 1 }, uSp: { value: new THREE.Vector4(...(o.lamps || [0, 0, 0, 0])) }, uSpC: { value: new THREE.Color(o.lampCol || 0) } };
    const m = shader({ u, transparent: false, depthWrite: true,
      v: `varying vec3 vWP; void main(){ vWP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.); }`,
      f: `varying vec3 vWP; uniform vec3 cDeep, cSky, cGlint, uSpC; uniform float uRp; uniform vec4 uSp;
        void main(){ vec3 v = normalize(vWP - cameraPosition); vec2 q = vWP.xz; float a = texture2D(uNoise, q * .11 + vec2(uTime * .012, uTime * .007)).r, b = texture2D(uNoise, q * .31 - vec2(uTime * .016, uTime * .011)).g, c = texture2D(uNoise, q * .9 + uTime * .02).r;
          vec3 n = normalize(vec3((a - .5) * .22 + (b - .5) * .16, 1. / uRp, (a - .5) * .1 + (b - .5) * .3 + (c - .5) * .1)); vec3 r = reflect(v, n); float fr = .06 + .94 * pow(1. - max(dot(-v, n), 0.), 4.);
          vec3 sk = mix(uFogCol, cSky, smoothstep(0., .5, r.y)); vec3 col = mix(cDeep, sk, clamp(fr, 0., 1.));
          vec3 sd = normalize(vec3(uSunDir.x, max(uSunDir.y, .02), uSunDir.z)); float sx = abs(dot(normalize(r.xz), normalize(vec2(sd.z, -sd.x)))); float fw = step(0., dot(r.xz, sd.xz)); col += cGlint * (pow(max(dot(r, sd), 0.), 90.) * 3. + smoothstep(.16, .0, sx) * fw * .32 * smoothstep(.35, .75, b + c * .4));
          if (uSp.w > 0.) { float lx = abs(mod(vWP.x - uSp.x + uSp.y * .5, uSp.y) - uSp.y * .5); col += uSpC * smoothstep(.55, 0., lx + (c - .5) * .8) * (.35 + b) * uSp.w * fr; }
          gl_FragColor = vec4(rlGrade(rlAir(col, vWP)), 1.); ${OUT} }` });
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const me = new THREE.Mesh(g, m); me.position.set(...p); me.userData.u = u; return me;
  }

  // falling sheets: water or streaming sand. list { p:[x,yTop,z], w, h, ry }
  function falls(list, col, sp, op) {
    const pos = [], uv = []; list.forEach(l => { const c = Math.cos(l.ry || 0) * l.w / 2, s = Math.sin(l.ry || 0) * l.w / 2, [x, y, z] = l.p; const v = [[x - c, y, z + s, 0, l.h], [x + c, y, z - s, l.w, l.h], [x + c * 1.15, y - l.h, z - s + .3, l.w, 0], [x - c * 1.15, y - l.h, z + s + .3, 0, 0]]; for (const i of [0, 3, 2, 0, 2, 1]) { pos.push(v[i][0], v[i][1], v[i][2]); uv.push(v[i][3] / l.w, v[i][4] / l.h * 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const u = { uCol: { value: new THREE.Color(col) }, uI: { value: 1 }, uV: { value: sp || 1 }, uO: { value: op || .9 } };
    const m = shader({ side: THREE.DoubleSide, u,
      v: `varying vec2 vU; varying vec3 vWP; void main(){ vU = uv; vWP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.); }`,
      f: `varying vec2 vU; varying vec3 vWP; uniform vec3 uCol; uniform float uI, uV, uO; void main(){ float a = texture2D(uNoise, vec2(vU.x * 1.4, vU.y * .22 + uTime * uV * .32)).r, b = texture2D(uNoise, vec2(vU.x * 3.1 + .4, vU.y * .5 + uTime * uV * .55)).g; float e = smoothstep(0., .22, vU.x + (a - .5) * .2) * smoothstep(1., .78, vU.x + (b - .5) * .2); float k = smoothstep(.25, .75, a * .6 + b * .5);
        vec3 c = rlAir(uCol * (.6 + k * .75), vWP); gl_FragColor = vec4(rlGrade(c), e * (.35 + k * .65) * uI * uO); ${OUT} }` });
    const me = new THREE.Mesh(g, m); me.renderOrder = 3; me.userData.u = u; me.matrixAutoUpdate = false; return me;
  }

  // soft contact shadows, one mesh. list { x, z, rx, rz, y, o }
  function blobs(list) {
    const pos = [], uv = [], c = []; list.forEach(l => { const y = (l.y || 0) + .015, a = l.rx, b = l.rz || l.rx; const v = [[-a, -b, 0, 0], [a, -b, 1, 0], [a, b, 1, 1], [-a, b, 0, 1]]; for (const i of [0, 2, 1, 0, 3, 2]) { pos.push(l.x + v[i][0], y, l.z + v[i][1]); uv.push(v[i][2], v[i][3]); c.push(l.o === undefined ? 1 : l.o); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aO', new THREE.Float32BufferAttribute(c, 1));
    const me = new THREE.Mesh(g, blobMat()); me.renderOrder = 1; me.matrixAutoUpdate = false; return me;
  }
  let _blob = null;
  function blobMat() {
    if (_blob) return _blob;
    _blob = shader({ u: { uMap: { value: sharedTex().blob }, uO: { value: 1 } }, v: `attribute float aO; varying vec2 vU; varying float vO; void main(){ vU = uv; vO = aO; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, f: `varying vec2 vU; varying float vO; uniform sampler2D uMap; uniform float uO; void main(){ gl_FragColor = vec4(uFogCol * .02, texture2D(uMap, vU).a * vO * uO); ${OUT} }` });
    _blob.polygonOffset = true; _blob.polygonOffsetFactor = -2; _blob.polygonOffsetUnits = -2; return _blob;
  }
  function blob(rx, rz, o) { const b = blobs([{ x: 0, z: 0, rx, rz: rz || rx, o }]); b.matrixAutoUpdate = true; return b; }

  // ---- one-shot particles: a single Points object, CPU-simulated
  const PN = isTouch ? 420 : 900;
  let parts = null;
  function makeParts() {
    const g = new THREE.BufferGeometry(), mk = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(PN * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a.array; };
    const o = { p: mk(3, 'position'), c: mk(3, 'color'), q: mk(2, 'aQ'), v: new Float32Array(PN * 3), l: new Float32Array(PN), l0: new Float32Array(PN), g: new Float32Array(PN), d: new Float32Array(PN), s: new Float32Array(PN), a: new Float32Array(PN), tgt: new Array(PN), i: 0, live: 0 };
    const m = shader({ add: true, u: { uMap: { value: sharedTex().soft }, uPx: { value: 1 } },
      v: `attribute vec3 color; attribute vec2 aQ; varying vec3 vC; uniform float uPx; void main(){ vC = color * aQ.y; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = min(aQ.x * uPx * 60. / max(-mv.z, .4), 220.); gl_Position = projectionMatrix * mv; }`,
      f: `varying vec3 vC; uniform sampler2D uMap; void main(){ float a = texture2D(uMap, gl_PointCoord).r; gl_FragColor = vec4(rlGrade(vC * a), 1.); ${OUT} }` });
    o.mesh = new THREE.Points(g, m); o.mesh.frustumCulled = false; o.mesh.renderOrder = 9; o.mesh.visible = false; parts = o; scene.add(o.mesh);
  }
  // o: { p, v, life, size, col:[r,g,b], grav, drag, tgt:Vector3 }
  function emit(px, py, pz, vx, vy, vz, life, size, col, grav, drag, tgt) {
    const o = parts, i = o.i = (o.i + 1) % PN, k = i * 3;
    o.p[k] = px; o.p[k + 1] = py; o.p[k + 2] = pz; o.v[k] = vx; o.v[k + 1] = vy; o.v[k + 2] = vz; o.c[k] = col[0]; o.c[k + 1] = col[1]; o.c[k + 2] = col[2];
    o.l[i] = o.l0[i] = life; o.s[i] = size; o.g[i] = grav || 0; o.d[i] = drag || 0; o.tgt[i] = tgt || null; o.live = Math.max(o.live, life);
  }
  function stepParts(dt) {
    const o = parts; if (o.live <= 0) { if (o.mesh.visible) o.mesh.visible = false; return; }
    o.mesh.visible = true; o.live -= dt;
    for (let i = 0; i < PN; i++) {
      if (o.l[i] <= 0) { o.q[i * 2] = 0; o.q[i * 2 + 1] = 0; continue; }
      const k = i * 3; o.l[i] -= dt; const f = Math.exp(-o.d[i] * dt), t = o.tgt[i];
      if (t) { const u = 1 - o.l[i] / o.l0[i], w = 26 * u * dt; o.v[k] += (t.x - o.p[k]) * w; o.v[k + 1] += (t.y - o.p[k + 1]) * w; o.v[k + 2] += (t.z - o.p[k + 2]) * w; }
      o.v[k] *= f; o.v[k + 1] = o.v[k + 1] * f - o.g[i] * dt; o.v[k + 2] *= f;
      o.p[k] += o.v[k] * dt; o.p[k + 1] += o.v[k + 1] * dt; o.p[k + 2] += o.v[k + 2] * dt;
      const a = clamp(o.l[i] / o.l0[i], 0, 1); o.q[i * 2] = o.s[i] * (.4 + .6 * a); o.q[i * 2 + 1] = Math.min(1, a * 1.8) * Math.min(1, (1 - a) * 12 + .15);
    }
    for (const k of ['position', 'color', 'aQ']) o.mesh.geometry.attributes[k].needsUpdate = true;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  function burst(pos, hex, n, o) {
    if (!parts) return; o = o || {}; const c = lin(hex), g = o.gain || 1.6; n = Math.min(n || 26, 200);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, z = rnd(-1, 1), q = Math.sqrt(1 - z * z), s = (o.speed || 2.2) * rnd(.25, 1), w = rnd(.5, 1.2) * g;
      emit(pos.x + rnd(-1, 1) * (o.spread || .1), pos.y + rnd(-1, 1) * (o.spreadY || o.spread || .1), pos.z + rnd(-1, 1) * (o.spread || .1), Math.cos(a) * q * s, z * s + (o.up === undefined ? .8 : o.up), Math.sin(a) * q * s, rnd(.4, 1) * (o.life || 1), rnd(.5, 1.3) * (o.size || .8), [c[0] * w, c[1] * w, c[2] * w], o.grav === undefined ? 1.6 : o.grav, o.drag === undefined ? 1.4 : o.drag);
    }
  }

  // ================================================================ region palettes and stone
  const PAL = {
    dunes: { stone: 0xd9b27c, stoneDark: 0x8d6a45, accent: 0x1f4f9c, accent2: 0xc2512a, gold: 0xf0b64a, glow: 0xffa040, fog: 0xe9b27a, ink: 0x2a1a0e },
    jungle: { stone: 0x9aa48c, stoneDark: 0x55604f, accent: 0x1fa57e, accent2: 0xc8462c, gold: 0xd9a83e, glow: 0x7dffc2, fog: 0x8fb5a2, ink: 0x0f1f1a },
    bazaar: { stone: 0xd8cbb8, stoneDark: 0x5b5f86, accent: 0x1d6fb8, accent2: 0xd8843a, gold: 0xe6b05a, glow: 0xffb45a, fog: 0x28356e, ink: 0x0c1030 },
  };
  const mixHex = (a, b, t) => { const c = new THREE.Color(a).lerp(_c2.set(b), t); return '#' + c.getHexString(); };
  const SZ = isTouch ? 512 : 1024;

  // detail map shared by gold, cloth, wood … (almost white: vertex colour does the talking)
  function plainTex() { return TX.plain || (TX.plain = surface({ size: 512, seed: 4, base: '#f2f0ec', rough: .2, mottle: .22, strength: .45, cavity: .7, height(x, s, r) { x.strokeStyle = gray(136); for (let i = 0; i < 90; i++) { x.lineWidth = .5 + r() * 1.4; const a = r() * s, b = r() * s; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (r() - .5) * 90, b + (r() - .5) * 90); x.stroke(); } } })); }

  const TEXTURES = {
    dunes: {
      wall: () => surface({ size: SZ, seed: 11, base: '#8a6238', rough: .15, strength: 1.1, stain: .1, mottle: .4,
        height(x, s, r) { x.fillStyle = gray(70); x.fillRect(0, 0, s, s); masonry(x, s, r, 8, 4, s * .004, (a, b, w, h) => { x.fillStyle = gray(140 + r() * 22); rr(x, a, b, w, h, s * .008); x.fill(); }); x.fillStyle = gray(96); for (let i = 0; i < 46; i++) { x.beginPath(); x.ellipse(r() * s, r() * s, r() * s * .014 + 1, r() * s * .008 + 1, r() * 3, 0, TAU); x.fill(); } },
        color(x, s, r) { const cs = ['#d4b48a', '#cba87c', '#dabd96', '#c5a173', '#cfae84', '#bb9668']; masonry(x, s, r, 8, 4, s * .002, (a, b, w, h) => { x.fillStyle = cs[r() * cs.length | 0]; x.fillRect(a, b, w, h); }); } }),
      // four registers per 4 m tile: signs · painted band · signs · star band
      relief: () => { const lay = (x, s, r, col) => {
        const R = s / 8, ink = c => { x.fillStyle = x.strokeStyle = c; };
        const rows = [[0, 2], [3, 2], [6, 1]];
        for (const [y, h] of rows) for (let i = 0, n = h === 2 ? 5 : 8; i < n; i++) { const cw = s / n, name = EGY[(i * 3 + y * 7 + (r() * 3 | 0)) % EGY.length];
          ink(col ? (r() < .3 ? ['#3d6494', '#94482e', '#3f7a6c', '#b98a3c'][r() * 4 | 0] : '#9c6e42') : gray(66)); sign(x, name, cw * (i + .5), (y + h / 2) * R, h === 2 ? cw * .74 : R * .72, r() < .3);
          if (h === 2) { x.lineWidth = s * .004; x.strokeStyle = col ? '#8d6238' : gray(88); x.beginPath(); x.moveTo(cw * i, y * R + 8); x.lineTo(cw * i, (y + 2) * R - 8); x.stroke(); } }
        // painted bands
        const band = (y, h) => { ink(col ? '#2b5c9e' : gray(140)); x.fillRect(0, y, s, h); const n = 16; for (let i = 0; i < n; i++) { const a = i * s / n; ink(col ? ['#c98a2e', '#9c3f22'][i % 2] : gray(170)); x.beginPath(); x.moveTo(a, y + h); x.lineTo(a + s / n / 2, y + h * .16); x.lineTo(a + s / n, y + h); x.fill(); } ink(col ? '#d9a748' : gray(190)); x.fillRect(0, y, s, h * .1); x.fillRect(0, y + h * .92, s, h * .1); };
        band(R * 2.08, R * .84); band(R * 5.1, R * .8); band(R * 7.1, R * .8); };
        return surface({ size: SZ, seed: 12, base: '#d2b48c', rough: .13, strength: 1.5, cavity: 1.3, mottle: .42, stain: .1, height(x, s, r) { lay(x, s, r, false); }, color(x, s, r) { lay(x, s, rngOf(12), true); } }); },
      floor: () => surface({ size: SZ, seed: 13, base: '#6e4c2c', rough: .12, strength: .8, stain: 0,
        height(x, s, r) { x.fillStyle = gray(80); x.fillRect(0, 0, s, s); masonry(x, s, r, 4, 4, s * .004, (a, b, w, h) => { x.fillStyle = gray(144 + r() * 16); rr(x, a, b, w, h, s * .012); x.fill(); }); },
        color(x, s, r) { const cs = ['#c4a580', '#b89772', '#cfb28c', '#ac8b66', '#c09f78']; masonry(x, s, r, 4, 4, s * .002, (a, b, w, h) => { x.fillStyle = cs[r() * cs.length | 0]; x.fillRect(a, b, w, h); }); } }),
      ground: () => surface({ size: 512, seed: 14, base: '#e2ae6c', rough: .05, strength: .34, mottle: .12, cavity: .6,
        height(x, s) { const im = x.getImageData(0, 0, s, s), d = im.data; for (let y = 0, i = 0; y < s; y++) for (let q = 0; q < s; q++, i += 4) { const w = nz(q / s, y / s) * 5 + nz(q / s * 2, y / s * 2) * 1.6; d[i] = 128 + Math.sin((y / s * 14 + q / s * 2 + w) * TAU) * 34; } x.putImageData(im, 0, 0); } }),
    },
    jungle: {
      wall: () => surface({ size: SZ, seed: 31, base: '#2f352a', rough: .3, strength: 1.4, moss: .95, mottle: .4, stain: .35,
        height(x, s, r) { x.fillStyle = gray(46); x.fillRect(0, 0, s, s); masonry(x, s, r, 6, 4, s * .007, (a, b, w, h) => { x.fillStyle = gray(130 + r() * 44); rr(x, a, b, w, h, s * .02); x.fill(); }); },
        color(x, s, r) { const cs = ['#8c927e', '#7d8572', '#9a9f8c', '#737b6a', '#878a76']; masonry(x, s, r, 6, 4, s * .003, (a, b, w, h) => { x.fillStyle = cs[r() * cs.length | 0]; x.fillRect(a, b, w, h); }); } }),
      relief: () => { const lay = (x, s, r, col) => { const n = 4, w = s / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i * w, b = j * w; x.fillStyle = col ? ['#8f9682', '#838b77', '#9aa08d'][r() * 3 | 0] : gray(118); rr(x, a + w * .03, b + w * .03, w * .94, w * .94, w * .1); x.fill(); x.lineWidth = w * .04; x.strokeStyle = col ? '#6e7765' : gray(176); rr(x, a + w * .09, b + w * .09, w * .82, w * .82, w * .12); x.stroke(); const c = j % 2 && r() < .55 ? '#8e4a34' : r() < .3 ? '#3f8a73' : '#a5ab98'; x.fillStyle = x.strokeStyle = col ? c : gray(205); sign(x, MESO[(i * 3 + j * 5) % MESO.length], a + w / 2, b + w / 2, w * .66, r() < .3); } };
        return surface({ size: SZ, seed: 32, base: '#3c4437', rough: .26, strength: 1.7, cavity: 1.3, moss: .8, stain: .3, height(x, s) { x.fillStyle = gray(50); x.fillRect(0, 0, s, s); lay(x, s, rngOf(32), false); }, color(x, s) { lay(x, s, rngOf(32), true); } }); },
      floor: () => surface({ size: SZ, seed: 33, base: '#313a2a', rough: .24, strength: 1.1, moss: .85, stain: .1,
        height(x, s, r) { x.fillStyle = gray(56); x.fillRect(0, 0, s, s); masonry(x, s, r, 5, 4, s * .009, (a, b, w, h) => { x.fillStyle = gray(136 + r() * 30); rr(x, a, b, w, h, s * .03); x.fill(); }); },
        color(x, s, r) { const cs = ['#7f8672', '#727a67', '#8b9280', '#69725f']; masonry(x, s, r, 5, 4, s * .003, (a, b, w, h) => { x.fillStyle = cs[r() * cs.length | 0]; x.fillRect(a, b, w, h); }); } }),
      ground: () => surface({ size: 512, seed: 34, base: '#4a5a30', rough: .5, strength: 1.3, moss: .7, mottle: .6, color(x, s, r) { for (let i = 0; i < 500; i++) { x.fillStyle = ['#5a4a2c', '#3f5427', '#6b6a34', '#4a3a22'][r() * 4 | 0]; x.beginPath(); x.ellipse(r() * s, r() * s, 3 + r() * 9, 1.5 + r() * 4, r() * 3, 0, TAU); x.fill(); } }, height(x, s, r) { for (let i = 0; i < 400; i++) { x.fillStyle = gray(110 + r() * 100); x.beginPath(); x.ellipse(r() * s, r() * s, 3 + r() * 9, 1.5 + r() * 4, r() * 3, 0, TAU); x.fill(); } } }),
    },
    bazaar: {
      wall: () => surface({ size: SZ, seed: 51, base: '#cdbfae', rough: .12, strength: .9, stain: .3, mottle: .4,   // tadelakt plaster with ghosted brick
        height(x, s, r) { masonry(x, s, r, 16, 6, s * .003, (a, b, w, h) => { if (r() < .4) { x.fillStyle = gray(158); rr(x, a, b, w, h, 4); x.fill(); } }); x.strokeStyle = gray(90); for (let i = 0; i < 14; i++) { let a = r() * s, b = r() * s; x.lineWidth = 1 + r(); x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 7; k++) x.lineTo(a += (r() - .5) * 60, b += r() * 40); x.stroke(); } } }),
      relief: () => { const cols = ['#1a5a9c', '#0f3f78', '#e4dcc8', '#1f8a8a', '#d79a3c']; return surface({ size: SZ, seed: 52, rough: .05, strength: .7, mottle: .25, cavity: .5, height(x, s) { zellige(x, s, 4, [gray(170), gray(160), gray(150), gray(176), gray(190)], gray(90)); }, color(x, s) { zellige(x, s, 4, cols, '#2a2a3c'); } }); },
      floor: () => { const cols = ['#e2d8c4', '#cfc3ac', '#1c5a94', '#1c4f86', '#b9803a']; return surface({ size: SZ, seed: 53, rough: .05, strength: .55, mottle: .3, cavity: .5, height(x, s) { zellige(x, s, 3, [gray(165), gray(160), gray(158), gray(170), gray(172)], gray(100)); }, color(x, s) { zellige(x, s, 3, cols, '#3a3644'); } }); },
      ground: () => surface({ size: 512, seed: 54, base: '#9b8f94', rough: .14, strength: .9, height(x, s, r) { x.fillStyle = gray(80); x.fillRect(0, 0, s, s); masonry(x, s, r, 10, 6, 3, (a, b, w, h) => { x.fillStyle = gray(130 + r() * 40); rr(x, a, b, w, h, 8); x.fill(); }); } }),
    },
  };

  // foliage atlas 2×2 (alpha-tested): 0 broadleaf cluster · 1 fern/palm frond · 2 vine strand · 3 big leaf
  function leafTex() {
    if (TX.leaf) return TX.leaf;
    const s = 1024, h = s / 2, c = canvasOf(s), x = c.getContext('2d', CPU2D), r = rngOf(77);
    const leaf = (a, b, l, w, ang, c1, c2) => { x.save(); x.translate(a, b); x.rotate(ang); const g = x.createLinearGradient(0, -w, 0, w); g.addColorStop(0, c1); g.addColorStop(.5, c1); g.addColorStop(.52, c2); g.addColorStop(1, c2); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(l * .3, -w, l * .7, -w * .8, l, 0); x.bezierCurveTo(l * .7, w * .8, l * .3, w, 0, 0); x.fill(); x.restore(); };
    const G1 = ['#5d8a3a', '#6fa045', '#4b7a34', '#86b254', '#3e6a30'], G2 = ['#3d6428', '#48712e', '#2f5423', '#5b8238', '#294a20'];
    for (let i = 0; i < 230; i++) { const a = r() * TAU, d = Math.sqrt(r()) * h * .36, k = r() * 5 | 0; leaf(h / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 34 + r() * 40, 9 + r() * 8, a + (r() - .5) * 1.6, G1[k], G2[k]); }
    // frond, stem along the left-bottom → right-top of cell 1, base at the bottom centre
    x.save(); x.translate(h + h / 2, h - 8); for (let i = 0; i < 40; i++) { const t = i / 40, y = -t * (h - 40), l = Math.sin(Math.min(1, t * 1.25 + .16) * Math.PI) * h * .4 + 8, k = i % 5; for (const q of [-1, 1]) { x.save(); x.translate(0, y); x.scale(q, 1); leaf(0, 0, l, 6.5, -.55 - t * .5, G1[k], G2[k]); x.restore(); } } x.strokeStyle = '#7d8d4a'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -h + 40); x.stroke(); x.restore();
    // vine: hangs from the top of cell 2
    x.save(); x.translate(0, h); for (let v = 0; v < 5; v++) { let a = h * (.16 + v * .17), len = h * (.55 + r() * .42); x.strokeStyle = '#4c4a2a'; x.lineWidth = 4; x.beginPath(); x.moveTo(a, 0); for (let y = 0; y < len; y += 12) { a += Math.sin(y * .03 + v * 2) * 1.2; x.lineTo(a, y); } x.stroke(); a = h * (.16 + v * .17); for (let y = 6; y < len; y += 12) { a += Math.sin(y * .03 + v * 2) * 1.2; const k = r() * 5 | 0; leaf(a, y, 20 + r() * 16, 7, (r() < .5 ? .5 : 2.5) + r() * .5, G1[k], G2[k]); } } x.restore();
    // single broad tropical leaf, stem at the bottom
    x.save(); x.translate(h + h / 2, s - 6); x.fillStyle = '#4f8a3c'; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-h * .46, -h * .2, -h * .4, -h * .8, 0, -h * .96); x.bezierCurveTo(h * .4, -h * .8, h * .46, -h * .2, 0, 0); x.fill(); x.strokeStyle = '#8fb55e'; x.lineWidth = 6; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -h * .92); x.stroke(); x.lineWidth = 2.5; for (let i = 1; i < 11; i++) { const y = -h * .08 * i; for (const q of [-1, 1]) { x.beginPath(); x.moveTo(0, y); x.quadraticCurveTo(q * h * .2, y - 12, q * h * .36, y - 58); x.stroke(); } } x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 8; i++) for (const q of [-1, 1]) { x.beginPath(); x.ellipse(q * h * (.33 + r() * .05), -h * (.16 + i * .09), h * .12, 5, q * -.42, 0, TAU); x.fill(); } x.restore();
    // bleed colour under the transparent texels so mip-maps do not fringe
    const im = x.getImageData(0, 0, s, s), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 62; d[i + 1] = 96; d[i + 2] = 42; }
    x.putImageData(im, 0, 0);
    TX.leaf = texOf(c, true, false); return TX.leaf;
  }
  const CELL = [[.5, .5, 0, .5], [.5, .5, .5, .5], [.5, .5, 0, 0], [.5, .5, .5, 0]];   // [uScale, vScale, uOff, vOff]

  const matsOf = {};
  function regionMats(id) {
    if (matsOf[id]) return matsOf[id];
    const t = TEXTURES[id], M = matsOf[id] = {}, sharp = id === 'bazaar';
    const mk = (k, o) => { const s = t[k](); return uber(Object.assign({ vc: true, map: s.map, normalMap: s.normalMap }, o)); };
    M._lazy = [
      () => { M.wall = mk('wall', { rough: .9 }); }, () => { M.relief = mk('relief', { rough: sharp ? .3 : .85 }); },
      () => { M.floor = mk('floor', { rough: sharp ? .4 : id === 'jungle' ? .55 : .8 }); }, () => { M.ground = mk('ground', { rough: .95, rim: .1 }); },
      () => { const p = plainTex(); M.plain = uber({ vc: true, map: p.map, normalMap: p.normalMap, rough: .62 }); M.cloth = uber({ vc: true, map: p.map, normalMap: p.normalMap, rough: .95, side: THREE.DoubleSide, rim: .15 }); },
      () => { M.leaf = uber({ vc: true, map: leafTex(), rough: .8, side: THREE.DoubleSide, alphaTest: .42, rim: .5 }); },
    ];
    return M;
  }

  // ---- scenery vocabulary shared by the regions
  const GOLD = 0xf2b850, BRONZE = 0xb8793a, MET = [1, 0, 0, .35], EMI = [0, 1, 0, 0];
  function brazier(b, L, x, y, z, s, col) {   // bronze bowl on a tripod
    b.at([x, y, z], null, s, () => {
      b.add('plain', lathe([[0, .92], [.12, .9], [.34, .98], [.46, 1.12], [.5, 1.2], [.46, 1.2], [.36, 1.1], [0, 1.06]], 20), { c: BRONZE, k: MET });
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; b.add('plain', taper([[Math.cos(a) * .36, 1, Math.sin(a) * .36], [Math.cos(a) * .2, .55, Math.sin(a) * .2], [Math.cos(a) * .42, 0, Math.sin(a) * .42]], t => .035 + t * .015, 10, 6), { c: BRONZE, k: MET }); }
      b.add('plain', G.tor(.22, .022, 6, 20), { p: [0, .52, 0], r: [Math.PI / 2, 0, 0], c: GOLD, k: MET });
      b.add('plain', G.sph(.36, 12, 6), { p: [0, 1.06, 0], s: [1, .3, 1], c: 0xff7a22, k: [0, .55, 0, 1] });
    });
    L.flames.push({ p: [x, y + 1.08 * s, z], s: [.95 * s, 1.35 * s] }, { p: [x + .1 * s, y + 1.06 * s, z + .04], s: [.6 * s, .9 * s] });
    L.halos.push({ p: [x, y + 1.5 * s, z], c: col || 0xff9a40, s: 5 * s, f: 1, i: .55 }, { p: [x, y + 1.35 * s, z], c: 0xffd9a0, s: 1.7 * s, f: 1, i: .55 });
    L.blobs.push({ x, z, y, rx: .75 * s });
  }
  function clothBanner(b, x, y, z, w, h, c, trim, ry) {   // hangs from (x,y,z)
    b.at([x, y, z], [0, ry || 0, 0], 1, () => {
      b.add('cloth', G.plane(w, h, 4, 14), { p: [0, -h / 2, 0], c, k: [0, 0, 1, .8], uv: 1.5, sw: [y, y - h], ao: 0, fn: (a, q) => .8 + .2 * Math.sin((a + x) * 9) });
      b.add('cloth', G.plane(w, h * .07, 4, 1), { p: [0, -h * .93, .012], c: trim, k: [.8, 0, .92, .5], sw: [y, y - h] });
      b.add('cloth', G.plane(w * .09, h, 1, 14), { p: [w * .45, -h / 2, .012], c: trim, k: [.8, 0, 1, .5], sw: [y, y - h] });
      b.add('cloth', G.plane(w * .09, h, 1, 14), { p: [-w * .45, -h / 2, .012], c: trim, k: [.8, 0, 1, .5], sw: [y, y - h] });
      b.add('plain', G.cyl(.04, .04, w * 1.15, 8), { r: [0, 0, Math.PI / 2], c: BRONZE, k: MET });
    });
  }
  function jar(b, L, x, y, z, s, c, trim) {
    b.add('plain', lathe([[0, 0], [.2, 0], [.3, .12], [.42, .42], [.4, .7], [.22, .92], [.18, 1.02], [.26, 1.12], [.22, 1.12], [.14, 1.02], [0, .9]], 20), { p: [x, y, z], s, c, c2: mixHex(c, 0xffffff, .15), ao: .5 * s });
    b.add('plain', G.tor(.405, .025, 6, 24), { p: [x, y + .56 * s, z], r: [Math.PI / 2, 0, 0], s, c: trim, k: [.8, 0, 0, .4] });
    L.blobs.push({ x, z, y, rx: .7 * s });
  }
  function leafCard(b, cell, p, w, h, r, c, sway) {   // pivot at the bottom centre
    const g = G.plane(w, h, 1, 3); b.add('leaf', g, { m: mat4(p, [0, r[1], 0], 1).multiply(mat4(null, [r[0], 0, r[2]], 1)).multiply(new THREE.Matrix4().makeTranslation(0, h / 2, 0)), c, uv: CELL[cell], k: [0, 0, sway === undefined ? .5 : sway, 1] });
  }
  function bush(b, x, y, z, s, c, r, n) { n = n || 5; for (let i = 0; i < n; i++) leafCard(b, 0, [x + (r() - .5) * s * .7, y - s * .15 + r() * s * .3, z + (r() - .5) * s * .5], s * (.9 + r() * .5), s * (.9 + r() * .5), [(r() - .5) * .5, r() * TAU, (r() - .5) * .5], mixHex(c, 0x0a1a08, r() * .5), .35); }
  function fern(b, x, y, z, s, c, r, n) { n = n || 7; for (let i = 0; i < n; i++) leafCard(b, 1, [x, y, z], s * .55, s * (1 + r() * .4), [.75 + r() * .4, i * TAU / n + r() * .5, 0].map((v, k) => k === 0 ? v : v), mixHex(c, 0x10240c, r() * .45), .5); }
  // a palm: curved trunk, arched geometry fronds
  function palm(b, x, y, z, h, lean, r, tint) {
    const tx = x + lean * h * .25, tz = z + (r() - .5) * h * .1;
    b.add('plain', taper([[x, y, z], [x + lean * h * .04, y + h * .4, z], [tx, y + h, tz]], t => h * .03 * (1.35 - t * .6), 16, 8), { c: 0x6d5236, c2: 0x9a7a50, uv: .6, ao: 1 });
    for (let i = 0; i < 11; i++) { const a = i * TAU / 11 + r() * .4, l = h * (.42 + r() * .12), up = .35 + r() * .35, seg = 7, p = [], n = [], u = [], ix = [];
      for (let k = 0; k <= seg; k++) { const t = k / seg, d = l * t, yy = y + h + Math.sin(t * 2.1 + .1) * l * up * .8 - t * t * l * .55, w = l * .21 * Math.sin(Math.min(1, t * 1.02 + .12) * Math.PI); const cx = tx + Math.cos(a) * d, cz = tz + Math.sin(a) * d; for (const q of [-1, 0, 1]) { p.push(cx - Math.sin(a) * w * q, yy - Math.abs(q) * w * .5, cz + Math.cos(a) * w * q); n.push(0, 1, 0); u.push(.5 + (.5 + q * .45) * .5, .5 + (.02 + t * .94) * .5); } }
      for (let k = 0; k < seg; k++) for (let q = 0; q < 2; q++) { const o = k * 3 + q; ix.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
      b.add('leaf', g, { uv: false, c: tint || 0xc8d08a, k: [0, 0, .55, 1] }); }
  }
  // pierced brass lantern, body centre at the origin of the current frame
  function brassLantern(b, L, p, s, col, chain) {
    b.at(p, null, s, () => {
      b.add('plain', lathe([[0, -.52], [.05, -.5], [.03, -.44], [.12, -.4], [.24, -.3], [.27, -.26], [.2, -.24]], 8), { c: GOLD, k: MET });
      b.add('plain', lathe([[.2, -.25], [.3, -.1], [.3, .1], [.2, .25]], 8), { c: col, k: [0, .8, 0, 0] });
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8; b.add('plain', tube([[Math.cos(a) * .21, -.25, Math.sin(a) * .21], [Math.cos(a) * .315, -.1, Math.sin(a) * .315], [Math.cos(a) * .315, .1, Math.sin(a) * .315], [Math.cos(a) * .21, .25, Math.sin(a) * .21]], .018, 6, 4), { c: GOLD, k: MET }); }
      b.add('plain', G.tor(.312, .016, 4, 8), { r: [Math.PI / 2, 0, 0], c: GOLD, k: MET });
      b.add('plain', lathe([[.2, .24], [.28, .27], [.24, .33], [.14, .42], [.1, .52], [.12, .55], [.03, .6], [.02, .7], [0, .7]], 8), { c: GOLD, k: MET });
      if (chain) b.add('plain', G.cyl(.012, .012, chain / s, 4), { p: [0, .7 + chain / s / 2, 0], c: 0x9a7038, k: MET });
    });
    if (L) L.halos.push({ p, c: col, s: 2.9 * s, f: .4, i: .5 });
  }
  const horseshoe = (R, spring, cx) => {   // path of a horseshoe opening (points, left foot → right foot)
    const pts = [], a0 = Math.PI * 1.17, a1 = -Math.PI * .17, cy = spring + R * Math.sin(Math.PI * .17), n = 34; const fx = R * Math.cos(Math.PI * .17);
    pts.push([cx - fx, 0]); for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R * 1.06]); } pts.push([cx + fx, 0]); return pts;
  };
  function wallWithHoles(w, h, d, holes, bevel) {
    const sh = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(p => new THREE.Vector2(...p)));
    holes.forEach(pts => { const q = pts.map(p => new THREE.Vector2(p[0], Math.max(p[1], .002))); sh.holes.push(new THREE.Path(q)); });
    return extrude(sh, d, bevel || 0, 6);
  }
  // rim moulding that follows an opening
  const moulding = (pts, r, z) => tube(pts.map(p => [p[0], p[1], z]), r, 70, 6);
  function decal(size, y, draw, alpha) {
    const c = canvasOf(SZ), x = c.getContext('2d', CPU2D); x.translate(SZ / 2, SZ / 2); x.scale(SZ / 2, SZ / 2); x.lineCap = x.lineJoin = 'round'; draw(x);
    x.setTransform(1, 0, 0, 1, 0, 0); const im = x.getImageData(0, 0, SZ, SZ), d = im.data; for (let i = 0, k = 0; i < SZ; i++) for (let j = 0; j < SZ; j++, k += 4) { const n = nz(j / SZ * 3, i / SZ * 3), f = .78 + n * .4; d[k] *= f; d[k + 1] *= f; d[k + 2] *= f; d[k + 3] *= smooth(.08, .34, n) * .92; }
    x.putImageData(im, 0, 0);
    const g = new THREE.PlaneGeometry(size, size); g.rotateX(-Math.PI / 2);
    const m = uber({ map: texOf(c, true, false), rough: .5, transparent: true }); m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1;
    const me = new THREE.Mesh(g, m); me.position.y = y; me.renderOrder = 0; return me;
  }
  const ringText = (x, names, r, s) => names.forEach((n, i) => { const a = i / names.length * TAU; x.save(); x.rotate(a); x.translate(0, -r); x.scale(s, s); SIGNS[n](x); x.restore(); });

  // woven rug, laid flat, long side along z
  const rugTexs = {};
  function rug(w, d, cols, p, ry) {
    const key = cols.join(), t = rugTexs[key] || (rugTexs[key] = surface({ size: 512, seed: 91, base: cols[0], rough: .1, strength: .5, cavity: .4, mottle: .3,
      height(x, s) { for (let i = 0; i < s; i += 4) { x.fillStyle = gray(i % 8 ? 138 : 158); x.fillRect(0, i, s, 4); } },
      color(x, s) { const b = (q, c) => { x.fillStyle = c; x.fillRect(q, q, s - q * 2, s - q * 2); }; b(12, cols[1]); b(20, cols[2]); b(66, cols[1]); b(74, cols[0]); b(92, cols[3]); b(97, cols[0]);
        x.fillStyle = cols[1]; for (let i = 0; i < 14; i++) for (const k of [0, 1, 2, 3]) { x.save(); x.translate(s / 2, s / 2); x.rotate(k * Math.PI / 2); x.translate(-s / 2 + 43 + i * (s - 86) / 13, -s / 2 + 43); x.rotate(Math.PI / 4); x.fillStyle = i % 2 ? cols[1] : cols[3]; x.fillRect(-9, -9, 18, 18); x.fillStyle = cols[2]; x.fillRect(-4, -4, 8, 8); x.restore(); }
        const med = (cx, cy, q) => { for (const [k, c] of [[1, cols[1]], [.9, cols[2]], [.66, cols[3]], [.56, cols[0]], [.3, cols[1]]]) { x.fillStyle = c; x.beginPath(); const n = 24; for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, e = q * k * (i % 2 ? .9 : 1); x.lineTo(cx + Math.cos(a) * e * .8, cy + Math.sin(a) * e); } x.fill(); } }; med(s / 2, s / 2, 118);
        for (const [a, c] of [[0, 0], [1, 0], [0, 1], [1, 1]]) med(108 + a * (s - 216), 108 + c * (s - 216), 40); x.strokeStyle = cols[3]; x.lineWidth = 3; for (let i = 0; i < 26; i++) { const a = 150 + (i * 97) % 212, c = 112 + (i * 61) % 290; if (Math.hypot((a - 256) / .8, c - 256) < 128) continue; x.beginPath(); x.arc(a, c, 7, 0, 5); x.stroke(); x.fillStyle = cols[1]; x.fillRect(a - 2, c - 2, 4, 4); } } }));
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const m = uber({ map: t.map, normalMap: t.normalMap, rough: .96, rim: .1 }), me = new THREE.Mesh(g, m); me.position.set(...p); me.rotation.y = ry || 0; return me;
  }
  /* The key light's shadow, baked once on the CPU: every lit triangle of the set is projected onto
     the floor and filled into a small canvas, then laid over the floor as a decal. No shadow map. */
  function bakedShadow(b, dir, x0, x1, z0, z1, o) {
    const s = 512, c = canvasOf(s), x = c.getContext('2d', CPU2D), D = new THREE.Vector3(...dir).normalize(), kx = s / (x1 - x0), kz = s / (z1 - z0), lim = o.maxX || 99; x.fillStyle = '#fff'; x.beginPath(); let n = 0;
    for (const key in b.b) { if (key === 'leaf' || key === 'ground') continue; const p = b.b[key].p; for (let i = 0; i < p.length; i += 9) {
      const ym = Math.max(p[i + 1], p[i + 4], p[i + 7]); if (ym < .12 || Math.min(p[i + 1], p[i + 4], p[i + 7]) > (o.maxY || 99) || Math.abs(p[i]) > lim) continue;
      const q = []; for (let k = 0; k < 3; k++) { const y = Math.max(p[i + k * 3 + 1], 0), t = y / D.y; q.push((p[i + k * 3] - D.x * t - x0) * kx, (p[i + k * 3 + 2] - D.z * t - z0) * kz); }
      if ((q[2] - q[0]) * (q[5] - q[1]) - (q[3] - q[1]) * (q[4] - q[0]) <= 0) continue;   // one winding only, so the union never cancels
      x.moveTo(q[0], q[1]); x.lineTo(q[2], q[3]); x.lineTo(q[4], q[5]); x.closePath(); if (++n % 1500 === 0) { x.fill(); x.beginPath(); } } } x.fill();
    if (o.dapple) { const r = rngOf(8); for (let i = 0; i < 260; i++) { const a = r() * s, q = r() * s, m = nz(a / s * 1.4, q / s * 1.4); if (m < .42) continue; x.beginPath(); x.ellipse(a, q, 6 + r() * 20, 4 + r() * 9, r() * 3, 0, TAU); x.fill(); } }
    // soften: two box-ish passes through a smaller canvas
    const c2 = canvasOf(s / 2), y = c2.getContext('2d', CPU2D); y.fillStyle = '#000'; y.fillRect(0, 0, s / 2, s / 2); y.imageSmoothingQuality = 'high'; for (const [a, e] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]]) { y.globalAlpha = .34; y.drawImage(c, a, e, s / 2, s / 2); }
    const t = texOf(c2, false, false), g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2);
    const m = shader({ u: { uMap: { value: t }, uCol: { value: new THREE.Color(o.c || 0x0c0a18) }, uO: { value: o.o || .6 } }, v: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, f: `varying vec2 vU; uniform sampler2D uMap; uniform vec3 uCol; uniform float uO; void main(){ vec2 e = smoothstep(vec2(0.), vec2(.05), vU) * smoothstep(vec2(1.), vec2(.95), vU); gl_FragColor = vec4(uCol, texture2D(uMap, vU).r * uO * e.x * e.y); ${OUT} }` });
    m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -3; const me = new THREE.Mesh(g, m); me.position.set((x0 + x1) / 2, .02, (z0 + z1) / 2); me.renderOrder = 1; return me;
  }

  // ================================================================ the three regions
  // Moods: colours are hex, every number / colour is blended when the mode changes.
  const MOOD = {
    dunes: {
      base: { top: 0x1c4f86, mid: 0xe0ac7c, fog: 0xe3ac78, sun: 0xffd08a, key: 0xffdcb2, keyI: 3.3, keyDir: [-.8, .6, .42], hemiS: 0x8fb4ee, hemiG: 0xa8663a, hemiI: .95, rim: 0xffb060, rimI: 2.2, fogD: .0066, fogH: .035, exp: .8, sat: 1.06, tint: 0xffffff, glow: 1, env: 1, skyI: 1, lampI: 14, shaft: .5, mist: .55, back: 0, flame: 1 },
      map: { fogD: .0055, exp: .78 },
      battle: { back: .42, exp: .84 },
      boss: { back: .45, top: 0x1a1c3e, mid: 0xa8583c, fog: 0x7c4a40, sun: 0xff8a44, key: 0xffc49a, keyI: 2.1, hemiS: 0x8a7c98, hemiG: 0x6a3a24, hemiI: 1.05, rim: 0xff6a30, rimI: 3.6, fogD: .013, exp: .98, sat: .92, glow: 1.25, env: .8, lampI: 30, shaft: .9 },
      puzzle: { fog: 0x3a2416, sun: 0x7a5028, key: 0xffd9a4, keyI: 2.6, keyDir: [-.35, .85, .55], hemiS: 0x88a0e0, hemiG: 0x6e4a34, hemiI: 1.15, rim: 0xffa858, rimI: 1.4, fogD: .012, fogH: .01, exp: .92, lampI: 15, env: .95, shaft: 1.1, mist: .15 },
      camp: { top: 0x0a1738, mid: 0x2c3a72, fog: 0x2f3560, sun: 0x8a6a70, key: 0x90a8e8, keyI: 1.0, hemiS: 0x5a74b8, hemiG: 0x3a2c34, hemiI: .9, rim: 0x9ab4ff, rimI: 1.5, fogD: .009, exp: 1.1, glow: 1.2, env: .6, skyI: 1, lampI: 13, shaft: 0 },
      merchant: { keyI: 2.5, lampI: 5, exp: .82 },
      defeat: { top: 0x2a2a30, mid: 0x6a5848, fog: 0x5c4a3c, sun: 0x8a6a48, key: 0xc0a890, keyI: 1.2, hemiI: .7, rimI: 1.2, sat: .28, exp: .72, fogD: .02, glow: .8, lampI: 8 },
      victory: { keyI: 3.8, exp: .92, fogD: .006, shaft: 1.6, sat: 1.12 },
    },
    jungle: {
      base: { top: 0x3a7a92, mid: 0xb4d0b4, fog: 0x82aa98, sun: 0xfaf0b0, key: 0xffe6a4, keyI: 3.3, keyDir: [-.6, .8, .42], hemiS: 0xa4cfe0, hemiG: 0x55562c, hemiI: 1.0, rim: 0xd8ffd8, rimI: 1.7, fogD: .0088, fogH: .045, exp: .84, sat: 1.16, tint: 0xfafffa, glow: 1, env: .9, skyI: 1, lampI: 10, shaft: .8, mist: .42, back: 0, flame: 1 },
      map: { fogD: .0072, exp: .82 },
      battle: { back: .4, exp: .88 },
      boss: { back: .45, top: 0x0c2430, mid: 0x2c6660, fog: 0x2c4a48, sun: 0x5ac8a0, key: 0xd4ece0, keyI: 1.7, hemiS: 0x5aa89c, hemiG: 0x24301c, hemiI: 1.05, rim: 0x64ffc0, rimI: 2.8, fogD: .022, exp: 1.0, sat: .9, glow: 1.3, env: .7, lampI: 30, shaft: .7, mist: 1 },
      puzzle: { fog: 0x142824, sun: 0x3a7a66, key: 0xe8ffe6, keyI: 2.4, keyDir: [-.3, .88, .5], hemiS: 0x86bcae, hemiG: 0x3c4c30, hemiI: .85, rim: 0xa0ffd8, rimI: 1.3, fogD: .015, fogH: .01, exp: .95, lampI: 24, env: .9, mist: .4 },
      camp: { top: 0x06161f, mid: 0x123c48, fog: 0x15383c, sun: 0x3a6a60, key: 0x84c0d8, keyI: .9, hemiS: 0x4a8a94, hemiG: 0x22301e, hemiI: .95, rim: 0x9affe0, rimI: 1.4, fogD: .018, exp: 1.12, glow: 1.25, env: .6, lampI: 15, shaft: .1, mist: .7 },
      merchant: { keyI: 2.4, lampI: 7 },
      defeat: { top: 0x20282a, mid: 0x46524c, fog: 0x39443f, sun: 0x5a665c, key: 0x9ab0a4, keyI: 1.0, hemiI: .7, rimI: 1, sat: .25, exp: .75, fogD: .03, glow: .7, lampI: 8 },
      victory: { keyI: 3.6, exp: .98, shaft: 1.7, fogD: .012 },
    },
    bazaar: {
      base: { top: 0x070d2c, mid: 0x26397e, fog: 0x243266, sun: 0x8fa4e0, key: 0xa9bfff, keyI: 1.75, keyDir: [.62, .72, .4], hemiS: 0x6d86d8, hemiG: 0x6e4a44, hemiI: 1.25, rim: 0x9ab8ff, rimI: 1.5, fogD: .0085, fogH: .04, exp: 1.02, sat: 1.1, tint: 0xffffff, glow: 1, env: .85, skyI: 1, lampI: 34, shaft: .35, mist: .5, back: 0, flame: 1 },
      map: { fogD: .007, exp: 1.02 },
      battle: { back: .42 },
      boss: { back: .45, top: 0x050418, mid: 0x2c1c56, fog: 0x231a48, sun: 0x9a5cc0, key: 0xc4b4f4, keyI: 1.45, hemiS: 0x6058b0, hemiG: 0x40242c, hemiI: 1.0, rim: 0xd080ff, rimI: 3.0, fogD: .014, exp: 1.02, sat: .88, glow: 1.3, env: .75, lampI: 40, shaft: .8 },
      puzzle: { fog: 0x141a3c, sun: 0x3c4a8a, key: 0xffdcae, keyI: 1.9, keyDir: [-.4, .85, .5], hemiS: 0x8094dc, hemiG: 0x6e4a3c, hemiI: 1.1, rim: 0xffc070, rimI: 1.6, fogD: .011, fogH: .01, exp: 1.1, lampI: 30, env: .95 },
      camp: { keyI: 1.0, hemiI: .95, lampI: 13, exp: 1.05, fogD: .012, glow: 1.2, env: .65 },
      merchant: { lampI: 9, exp: 1.05, env: 1 },
      defeat: { top: 0x101018, mid: 0x2a2c3c, fog: 0x232634, sun: 0x40465a, key: 0x8890a8, keyI: .9, hemiI: .7, rimI: .9, sat: .22, exp: .78, fogD: .02, glow: .6, lampI: 8 },
      victory: { keyI: 2.6, exp: 1.22, glow: 1.3, shaft: 1.4 },
    },
  };
  const MOODCOL = ['top', 'mid', 'fog', 'sun', 'key', 'hemiS', 'hemiG', 'rim', 'tint'];
  function moodOf(id, md) {
    const m = Object.assign({}, MOOD[id].base, MOOD[id][md === 'treasure' ? 'puzzle' : md === 'title' ? 'title' : md] || {}), o = {};
    for (const k in m) o[k] = MOODCOL.includes(k) ? new THREE.Color(m[k]) : Array.isArray(m[k]) ? new THREE.Vector3(...m[k]).normalize() : m[k];
    return o;
  }

  const newLists = () => ({ flames: [], halos: [], blobs: [] });
  function finishGroup(g, b, L, M, E, sh) {
    if (sh) g.add(bakedShadow(b, sh.dir, sh.b[0], sh.b[1], sh.b[2], sh.b[3], sh));
    b.build(M, g);
    if (L.blobs.length) g.add(blobs(L.blobs));
    if (L.halos.length) { const h = halos(L.halos); g.add(h); g.userData.halos = h; }
    if (L.flames.length) { const f = flames(L.flames); g.add(f); g.userData.flames = f; }
    E.root.add(g); g.visible = false;
  }
  const cam0 = { title: { pos: [-1.6, 1.7, 14.6], look: [.5, 3.7, -8], fov: 42 }, map: { pos: [0, 8.6, 5], look: [0, 6.2, -40], fov: 50 }, battle: { pos: [0, 2.2, 9.9], look: [0, 2.25, -1.5], fov: 43, fit: 4.6 }, boss: { pos: [0, 1.6, 9.8], look: [0, 2.6, -2.4], fov: 47, fit: 3.3 }, puzzle: { pos: [0, 4.1, 9.7], look: [0, 1.25, -.6], fov: 42, fit: 4.5 }, camp: { pos: [2.4, 1.7, 6.2], look: [-.5, 1.05, -.8], fov: 44, fit: 2.4 }, merchant: { pos: [-1.6, 1.85, 6.4], look: [.2, 1.3, -1], fov: 44, fit: 2.6 }, treasure: { pos: [0, 2.2, 6.4], look: [0, 1.0, -.6], fov: 40, fit: 1.9 }, victory: { pos: [0, 6.4, 8.4], look: [0, 7.4, -30], fov: 48 }, defeat: { pos: [.8, .5, 7.6], look: [-.6, 1.6, -4], fov: 46 } };

  // court platform with steps, shared footprint x ±8.4, z −10 … 9
  function platform(b, key, topKey, c, edge) {
    b.add(topKey, G.box(16.8, .3, 19.4), { p: [0, -.15, -.4], c, uv: 4 });
    for (let i = 0; i < 4; i++) b.add(key, G.box(17.6 + i * .9, .24, 20.2 + i * .9), { p: [0, -.36 - i * .24, -.4], c: edge, uv: 2 });
  }

  // ---------------------------------------------------------------- dunes · 沙海王陵
  function buildDunes(E, M) {
    const S = PAL.dunes, r = rngOf(100), sand = 0xffe0b0;
    const dh = (x, z) => { const d = Math.hypot(x, z * .8), far = smooth(16, 90, d), near = smooth(9, 26, d); const rq = nz(x * .0036 + .2, z * .005 + .1) * 2 - 1, rd = 1 - Math.sqrt(rq * rq + .006); return -1.35 + near * nz(x * .02, z * .02 + .4) * 2.6 + far * (Math.pow(rd, 1.7) * 13 + nz(x * .012, z * .012) * 5 - 3) * smooth(0, 1, (Math.abs(x + 4) + 14) / 60 + (z < -90 ? .4 : 0)); };
    return [
      () => { // ---- vista
        E.ground = dh; const g = E.vista = new THREE.Group(), b = new Bag(), L = newLists();
        E.sky = skyDome({ dir: [-.1, .115, -1], disc: [.036, 5, 14], discCol: 0xffdf9e, cloud: [.42, 1, .85] }); g.add(E.sky); E.sunDir = new THREE.Vector3(-.1, .115, -1).normalize();
        const N = isTouch ? 84 : 120, t = new THREE.PlaneGeometry(2, 2, N, N); t.rotateX(-Math.PI / 2); const p = t.attributes.position;
        for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * Math.pow(Math.abs(v), 2.1) * 290 + v * 14; const x = f(p.getX(i)), z = f(p.getZ(i)) - 20; p.setXYZ(i, x, dh(x, z), z); }
        t.computeVertexNormals(); b.add('ground', t, { c: 0xfff0dc, uv: 7, fn: (x, y) => .8 + smooth(-2, 12, y) * .3 });
        const pyr = (x, z, w, h, y) => { b.add('wall', new THREE.ConeGeometry(w * .7071, h, 4, 1), { p: [x, y + h / 2, z], r: [0, Math.PI / 4 + .16, 0], c: 0xffe6c2, uv: 14, ao: h * .35, aoMin: .75 }); b.add('plain', new THREE.ConeGeometry(w * .0707, h * .1, 4, 1), { p: [x, y + h * .953, z], r: [0, Math.PI / 4 + .16, 0], s: 1.04, c: GOLD, k: [.8, .25, 0, 0] }); };
        pyr(-50, -150, 92, 60, -3); pyr(38, -210, 80, 52, -2); pyr(92, -190, 46, 30, 0); pyr(-118, -200, 70, 44, 0);
        // ruined colossi and obelisks along the processional way
        const ob = (x, z, h, tilt) => b.at([x, dh(x, z) - .4, z], [tilt || 0, .1, (tilt || 0) * .7], 1, () => { b.add('relief', G.tbox(1.5, 1.5, .95, .95, h), { c: 0xffe0b8, uv: 5, ao: 3 }); b.add('plain', new THREE.ConeGeometry(.68, 1.3, 4, 1), { p: [0, h + .65, 0], r: [0, Math.PI / 4, 0], c: GOLD, k: [1, .3, 0, 0] }); });
        ob(-7.5, -22, 13); ob(8, -23, 11.5, .05); ob(-15, -46, 13); ob(15.5, -48, 13);
        for (let i = 0; i < 7; i++) for (const q of [-1, 1]) { const z = -19 - i * 6.5, x = q * (5.2 + i * .25), y = dh(x, z); b.at([x, y - .1, z], [0, -q * Math.PI / 2, 0], .9, () => sphinx(b, 0xd9ad78)); L.blobs.push({ x, z, y: y + .05, rx: 1.6, rz: 1 }); }
        for (let i = 0; i < 9; i++) { const q = i % 2 ? 1 : -1, x = q * (13 + r() * 16), z = -6 - r() * 40; palm(b, x, dh(x, z) - .3, z, 6 + r() * 3.4, (r() - .5) * 1.6, r); }
        for (let i = 0; i < 16; i++) { const x = (r() - .5) * 60, z = -14 - r() * 44; if (Math.abs(x) < 8) continue; b.add('wall', G.rbox(1.6, 1.1, 1.3, .12), { p: [x, dh(x, z) + .1, z], r: [r() * .7, r() * 3, r() * .6], s: .5 + r() * 1.1, c: 0xf0cfa2, uv: 3 }); }
        finishGroup(g, b, L, M, E);
        // the lost caravan, on the crest against the sun
        const car = caravan(9, 0x3a2010); const seat = () => { let m = -9; for (let q = -20; q <= 20; q += 4) m = Math.max(m, dh(car.position.x + q, -83.4)); return m; }; car.position.set(-34, 0, -84); car.position.y = seat() - 1.1; car.scale.setScalar(1.5); g.add(car); E.anim.push(t2 => { car.position.x = -34 + (t2 * .22) % 60; if ((t2 * 10 | 0) % 5 === 0) car.position.y += (seat() - 1.1 - car.position.y) * .04; }); E.caravan = car;
        g.add(birds(9, -14, 26, 26, -70, 0x3a2418, .7));
        const ms = mist([{ p: [-20, 3, -52], s: [90, 13], o: .8 }, { p: [24, 3, -36], s: [70, 9], o: .6 }, { p: [0, 1.4, -18], s: [44, 5], o: .55 }, { p: [-40, 6, -110], s: [180, 24], o: .9 }], 0xf0b880); g.add(ms); E.refs.mist.push(ms);
      },
      () => { // ---- court
        const g = E.court = new THREE.Group(), b = new Bag(), L = newLists();
        platform(b, 'wall', 'floor', 0xffeed8, 0xe8c79c);
        // pylon: left tower broken, right tower whole
        const tower = (x, w, h, whole) => {
          b.add('relief', G.tbox(w, 3.2, w * .8, 2.3, h), { p: [x, 0, -10.4], c: 0xffe6c4, uv: 3, ao: 2.4 });
          for (const q of [-1, 1]) b.add('plain', taper([[x + q * w * .5, 0, -8.86], [x + q * w * .4, h, -9.27]], () => .13, 4, 8), { c: 0xd9ad78, uv: 1 });
          if (whole) { b.add('plain', extrudeCornice(w * .8 + .5, 2.8), { p: [x, h, -10.4], c: 0xd8a868, c2: 0xf0cf98, uv: 2 }); const n = 13; for (let i = 0; i < n; i++) b.add('plain', G.box(.16, .56, .06), { p: [x - w * .4 + (i + .5) * w * .8 / n, h + .42, -8.92], r: [.42, 0, 0], c: i % 3 === 0 ? 0xa8402a : i % 3 === 1 ? S.accent : 0x2c7c6c }); }
          else for (let i = 0; i < 9; i++) b.add('relief', G.rbox(1 + r(), .7 + r() * .5, 2.1, .08), { p: [x - w * .32 + i * w * .08 + r() * .2, h + (i < 5 ? .4 + (4 - i) * .32 : .2), -10.4 + (r() - .5) * .3], r: [0, (r() - .5) * .25, (r() - .5) * .16], c: 0xf4d4a8, uv: 3 });
        };
        tower(-4.9, 5.2, 5.6, false); tower(4.9, 5.2, 9.4, true);
        // lintel, resting broken on the left
        b.add('relief', G.rbox(5.6, 1.25, 2, .07), { p: [.1, 6.35, -10.4], r: [0, 0, -.012], c: 0xffe6c4, uv: 3 }); b.add('plain', extrudeCornice(5.8, 2.2), { p: [.1, 6.95, -10.4], r: [0, 0, -.012], s: [1, .8, 1], c: 0xe0b070, c2: 0xf4d4a0 });
        wingedSun(b, [.1, 6.4, -9.34], 1.05, S.accent);
        // colonnade
        const col = (x, z, h, broken) => b.at([x, 0, z], null, 1, () => {
          b.add('wall', lathe([[.98, 0], [.98, .22], [.86, .34], [0, .34]], 26), { c: 0xf0cfa4, uv: 2 });
          b.add('relief', lathe([[.5, .34], [.66, .75], [.68, 1.4], [.6, h - 1.2], [.55, h - .9]], 26), { c: 0xffe8c8, uv: [2, h / 2.1, 0, 0], ao: 1.4 });
          if (broken) { b.add('wall', G.ico(.56, 1), { p: [0, h - .95, 0], s: [1, .4, 1], c: 0xe0b888, uv: 1.4 }); }
          else {
            for (let i = 0; i < 4; i++) b.add('plain', G.cyl(.575, .575, .1, 24, true), { p: [0, h - 1.42 + i * .14, 0], c: i % 2 ? GOLD : S.accent, k: i % 2 ? MET : [0, 0, 0, 1] });
            b.add('plain', lathe([[.55, h - .9], [.6, h - .55], [.82, h - .22], [1.02, h - .04], [.98, h], [0, h]], 32), { c: 0xcf9f62, c2: 0xe9c48c });
            for (let i = 0; i < 16; i++) { const a = i * TAU / 16; b.add('plain', taper([[Math.cos(a) * .58, h - .86, Math.sin(a) * .58], [Math.cos(a) * .68, h - .42, Math.sin(a) * .68], [Math.cos(a) * 1.0, h - .07, Math.sin(a) * 1.0]], t => .085 * Math.sin(Math.PI * (.12 + t * .8)), 6, 5), { c: i % 2 ? S.accent : 0x2c7c6c }); }
            b.add('wall', G.box(1.3, .4, 1.3), { p: [0, h + .2, 0], c: 0xf0cfa4 });
          }
          L.blobs.push({ x, z, rx: 1.7 });
        });
        for (const q of [-1, 1]) { col(q * 7.2, -5.6, 6.6); col(q * 7.2, -1.4, 6.6, q < 0); col(q * 7.2, 2.8, 6.6); col(q * 5.9, 7.4, 6.6); }
        b.add('relief', G.rbox(1.3, .9, 9.6, .06), { p: [7.2, 7.4, -1.4], c: 0xffe2bc, uv: 4 }); b.add('relief', G.rbox(1.3, .9, 3.2, .06), { p: [-7.2, 7.4, -5.9], r: [.02, 0, .01], c: 0xffe2bc, uv: 4 });
        // fallen drum + drifts of sand
        b.add('relief', G.cyl(.62, .62, 1.7, 22), { p: [-5.6, .55, -2.1], r: [Math.PI / 2, 0, .9], c: 0xf6d8b0, uv: 3 }); L.blobs.push({ x: -5.6, z: -2.1, rx: 1.6, rz: 1.3 });
        for (const [x, z, a, d, h] of [[-7.6, -7.6, 2.6, 1.7, .55], [6.9, -7.9, 2.2, 1.4, .5], [-6.8, .8, 1.9, 1.5, .34], [7.9, 1, 1.6, 2.2, .42], [-3.1, -9, 1.3, .8, .3]]) b.add('ground', G.dome(1, 20, 6), { p: [x, -.05, z], s: [a, h, d], c: sand, uv: 5 });
        // jackals on plinths, guardians of the gate
        for (const q of [-1, 1]) { b.at([q * 3.5, 0, -7.6], [0, 0, 0], 1, () => { b.add('relief', G.rbox(1.25, 1, 2.3, .05), { p: [0, .5, 0], c: 0xffe2bc, uv: 4 }); b.add('plain', G.rbox(1.36, .1, 2.42, .03), { p: [0, 1.02, 0], c: GOLD, k: MET }); b.at([0, 1.06, 0], null, .98, () => jackal(b)); }); L.blobs.push({ x: q * 3.5, z: -7.6, rx: 1.3, rz: 1.9 }); }
        brazier(b, L, -5.0, 0, -4.4, 1.15); brazier(b, L, 5.0, 0, -4.4, 1.15); brazier(b, L, 1.9, 0, -9.2, .8); brazier(b, L, -1.9, 0, -9.2, .8);
        for (const x of [3.3, 6.5]) clothBanner(b, x, 8.6, -8.75, .95, 5.4, S.accent, GOLD);
        finishGroup(g, b, L, M, E, { dir: MOOD.dunes.base.keyDir, b: [-8.4, 8.4, -10, 9.2], o: .62, c: 0x140c1c });
        g.add(decal(7.2, .014, x => { x.strokeStyle = '#2b5c9e'; x.lineWidth = .05; for (const q of [.95, .66]) { x.beginPath(); x.arc(0, 0, q, 0, TAU); x.stroke(); } x.strokeStyle = '#d9a544'; x.lineWidth = .014; for (const q of [.985, .905, .7, .615, .3]) { x.beginPath(); x.arc(0, 0, q, 0, TAU); x.stroke(); } x.fillStyle = x.strokeStyle = '#7c4f28'; ringText(x, EGY.concat(EGY.slice(0, 6)), .8, .17); for (let i = 0; i < 24; i++) { x.save(); x.rotate(i * TAU / 24); x.fillStyle = i % 2 ? '#d9a544' : '#a8442a'; x.beginPath(); x.moveTo(-.035, -.3); x.lineTo(0, i % 2 ? -.6 : -.5); x.lineTo(.035, -.3); x.fill(); x.restore(); } x.fillStyle = '#d9a544'; x.beginPath(); x.arc(0, 0, .2, 0, TAU); x.fill(); x.fillStyle = '#8a3a22'; x.save(); x.scale(.3, .3); x.strokeStyle = '#6a3a1c'; SIGNS.eye(x); x.restore(); }));
        E.gate = gateLeaves(g, M, 'relief', 0xffd8a4, 4.4, 5.8, -10.4, 4.4);
        const sh = shafts([{ a: [-3, 12, -26], b: [1.6, .2, -4], w0: 1.2, w1: 2.4, o: .22 }, { a: [-1, 11, -26], b: [-1.8, .1, -3], w0: .7, w1: 1.6, o: .2 }], 0xffc27a); g.add(sh); E.refs.shaft.push(sh);
        const mo = motes(isTouch ? 130 : 240, { c: 0xffd9a0, v: [.55, .03, .22], s: .9 }); g.add(mo); const m3 = mist([{ p: [0, .7, -8], s: [22, 3], o: .5 }, { p: [3, .5, 3], s: [18, 1.8], o: .22 }], 0xeebc86); g.add(m3); E.refs.mist.push(m3);
      },
      () => { // ---- chamber
        const g = E.chamber = new THREE.Group(), b = new Bag(), L = newLists();
        chamberShell(b, 'relief', 'floor', 0xf2cfa2, 0xffe4c2, 3);
        // false door with the winged sun, flanked by seated kings
        for (let i = 0; i < 4; i++) b.add(i === 1 ? 'plain' : 'relief', G.rbox(4.4 - i * .72, 5.2 - i * .5, .34, .04), { p: [0, 2.6 - i * .25, -5.05 + i * .06 - .1 + i * .05], c: [0xffdfb4, 0xb8863e, 0xe8bc84, 0xb8905c][i], k: i === 1 ? MET : [0, 0, 0, 1], uv: 3 });
        wingedSun(b, [0, 4.55, -4.72], 1.25, S.accent); b.add('plain', extrudeCornice(4.7, 1), { p: [0, 5.15, -5.05], c: 0xc89454, c2: 0xf0c890 });
        for (const q of [-1, 1]) { b.at([q * 3.7, 0, -4], [0, -q * .5, 0], 1, () => { b.add('relief', G.rbox(1.5, 1.7, 2.3, .05), { p: [0, .85, 0], c: 0xffe2bc, uv: 3, ao: .8 }); b.add('plain', G.rbox(1.62, .12, 2.42, .03), { p: [0, 1.74, 0], c: GOLD, k: MET }); b.at([0, 1.78, -.05], null, 1.2, () => jackal(b)); }); L.blobs.push({ x: q * 3.7, z: -3.9, rx: 1.7, rz: 1.9 }); b.at([q * 6.1, 0, -1.6], null, 1, () => { b.add('relief', lathe([[.72, 0], [.72, .25], [.5, .35], [.58, .9], [.5, 5.2], [.8, 5.9], [.8, 6.2]], 22), { c: 0xffe2bc, uv: [2, 3, 0, 0], ao: 1.2 }); }); L.blobs.push({ x: q * 6.1, z: -1.6, rx: 1.3 }); }
        brazier(b, L, -4.95, 0, -2.6, 1); brazier(b, L, 4.95, 0, -2.6, 1);
        for (const [x, z, s, c] of [[-6, 1.2, .9, 0xa8623a], [-5.4, 1.9, .65, 0x7a3e26], [6, 1.5, 1, 0x2f5f96]]) jar(b, L, x, 0, z, s, c, GOLD);
        for (const [x, z, a, d, h] of [[-6.9, -4.4, 1.7, 1.3, .7], [7, -4.6, 1.4, 1.2, .9], [6.8, .6, .9, 1.8, .3]]) b.add('ground', G.dome(1, 18, 6), { p: [x, -.04, z], s: [a, h, d], c: sand, uv: 5 });
        finishGroup(g, b, L, M, E, { dir: MOOD.dunes.puzzle.keyDir, b: [-7.6, 7.6, -5.4, 8], o: .5, c: 0x140c10, maxX: 7.3, maxY: 6.8 });
        const f = falls([{ p: [6.5, 7, -4.3], w: .34, h: 6.4 }, { p: [-6.7, 7, -4.1], w: .22, h: 6.5 }], 0xf0bc78, 1.5, .85); g.add(f);
        const sh = shafts([{ a: [-2.6, 8.4, -1.4], b: [.5, 0, .5], w0: .8, w1: 2.7, o: .34 }], 0xffd9a0); g.add(sh); E.refs.shaft.push(sh);
        g.add(motes(isTouch ? 90 : 170, { c: 0xffd9a0, v: [.06, .05, .03], s: .7, box: [12, 6, 11] }));
      },
    ];
  }
  function extrudeCornice(w, d) { const g = extrude([[0, 0], [.1, 0], [.12, .3], [.42, .72], [.42, .84], [-.42, .84], [-.42, .72], [-.12, .3], [-.1, 0]], w, 0); g.rotateY(Math.PI / 2); g.scale(1, 1, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); const f = smooth(.1, .72, y) * .42; p.setZ(i, Math.sign(z) * (d / 2 - .05 + f)); p.setX(i, p.getX(i) + Math.sign(p.getX(i)) * f); } g.computeVertexNormals(); return g; }
  function wingedSun(b, p, s, blue) {
    b.at(p, null, s, () => {
      b.add('plain', G.sph(.3, 20, 12), { s: [1, 1, .4], c: 0xffc860, k: [.9, .35, 0, 0] }); b.add('plain', G.tor(.33, .035, 6, 28), { c: 0xb0402a });
      for (const q of [-1, 1]) for (let j = 0; j < 3; j++) for (let i = 0; i < 9 - j; i++) { const l = .42 - j * .1, x = q * (.36 + i * .17), y = .14 - j * .13 - i * i * .0035; b.add('plain', G.rbox(.15, l, .05, .02), { p: [x, y - l * .22, .02 * (3 - j)], r: [0, 0, q * (.1 + i * .045)], c: j === 1 ? blue : j === 0 ? GOLD : 0x2c7c6c, k: j === 0 ? MET : [.25, 0, 0, .5] }); }
      for (const q of [-1, 1]) b.add('plain', tube([[q * .28, -.1, .1], [q * .4, -.34, .12], [q * .3, -.46, .16], [q * .36, -.3, .22]], .035, 12, 6), { c: GOLD, k: MET });
    });
  }
  function jackal(b) { // couchant, ears up, facing +z
    const c = 0x23202a, k = [.28, 0, 0, .2];
    b.add('plain', taper([[0, .34, -.95], [0, .4, -.4], [0, .42, .2], [0, .46, .5]], t => .2 + Math.sin(t * Math.PI) * .09, 14, 14), { c, k });
    b.add('plain', taper([[0, .4, .42], [0, .72, .62], [0, 1.02, .66]], t => .24 - t * .1, 10, 12), { c, k }); b.add('plain', G.tor(.2, .055, 8, 22), { p: [0, .72, .62], r: [Math.PI / 2 - .5, 0, 0], c: GOLD, k: MET });
    b.add('plain', taper([[0, 1.02, .52], [0, 1.06, .7], [0, .98, .95], [0, .95, 1.12]], t => .16 - t * .1, 10, 10), { c, k });
    for (const q of [-1, 1]) { b.add('plain', G.cone(.075, .46, 5), { p: [q * .1, 1.34, .58], r: [-.08, 0, -q * .1], c, k }); b.add('plain', G.cone(.04, .3, 5), { p: [q * .1, 1.3, .615], r: [-.08, 0, -q * .1], c: GOLD, k: MET }); b.add('plain', G.sph(.022, 8, 6), { p: [q * .09, 1.07, .8], c: 0xffc040, k: [0, 1, 0, 0] });
      b.add('plain', G.cap(.085, .8, 4, 10), { p: [q * .17, .1, .72], r: [Math.PI / 2, 0, 0], c, k }); b.add('plain', G.sph(.24, 12, 10), { p: [q * .2, .26, -.62], s: [.7, 1.05, 1.3], c, k }); b.add('plain', G.cap(.075, .4, 4, 10), { p: [q * .24, .08, -.34], r: [Math.PI / 2, 0, 0], c, k }); }
    b.add('plain', taper([[0, .36, -.95], [.02, .2, -1.16], [.03, -.3, -1.2]], t => .07 + t * .03, 10, 8), { c, k });
  }
  function sphinx(b, c) { // small ram-sphinx, facing +z
    b.add('wall', G.rbox(1.1, .7, 2.5, .05), { p: [0, .35, 0], c, ao: .6 }); b.at([0, .7, 0], null, 1, () => {
      b.add('plain', taper([[0, .3, -1], [0, .4, -.2], [0, .45, .5]], t => .28 + Math.sin(t * Math.PI) * .1, 10, 10), { c }); for (const q of [-1, 1]) b.add('plain', G.cap(.12, .9, 3, 8), { p: [q * .24, .13, .75], r: [Math.PI / 2, 0, 0], c });
      b.add('plain', G.tbox(.85, .3, .5, .3, .95), { p: [0, .35, .52], c }); b.add('plain', G.sph(.25, 14, 10), { p: [0, 1.02, .68], s: [.85, 1.1, 1], c });
      for (const q of [-1, 1]) b.add('plain', G.box(.15, .62, .2), { p: [q * .3, .66, .66], r: [0, 0, q * .12], c });
    });
  }
  function caravan(n, col) {
    const c = canvasOf(1024, 128), x = c.getContext('2d', CPU2D); x.fillStyle = '#fff'; const r = rngOf(5);
    const camel = (o, s, load) => { x.save(); x.translate(o, 124); x.scale(s, -s); x.beginPath(); x.moveTo(8, 46); x.bezierCurveTo(16, 50, 22, 56, 28, 72); x.bezierCurveTo(34, 78, 40, 74, 46, 58); x.bezierCurveTo(52, 52, 58, 50, 62, 44); x.bezierCurveTo(70, 34, 78, 40, 82, 58); x.bezierCurveTo(83, 68, 84, 76, 90, 76); x.lineTo(101, 70); x.lineTo(100, 65); x.lineTo(91, 66); x.bezierCurveTo(90, 48, 84, 26, 66, 28); x.bezierCurveTo(50, 22, 30, 24, 12, 32); x.closePath(); x.fill(); const ph = r() * 3; for (const [a, d] of [[14, 0], [22, 1.6], [56, 2.4], [64, .8]]) { const k = Math.sin(ph + d) * 7; x.beginPath(); x.moveTo(a - 4, 36); x.lineTo(a + 5, 36); x.lineTo(a + k * .4 + 3, 16); x.lineTo(a + k + 3, 0); x.lineTo(a + k - 2, 0); x.lineTo(a + k * .4 - 2, 16); x.fill(); } if (load) { x.fillRect(24, 44, 26, 20); x.beginPath(); x.moveTo(30, 70); x.quadraticCurveTo(28, 92, 36, 96); x.quadraticCurveTo(46, 92, 46, 70); x.fill(); x.beginPath(); x.arc(37, 100, 6, 0, TAU); x.fill(); } else { x.fillRect(20, 40, 34, 28); } x.restore(); };
    const man = (o, s) => { x.save(); x.translate(o, 124); x.scale(s, -s); x.beginPath(); x.moveTo(-10, 0); x.quadraticCurveTo(-8, 40, -3, 52); x.lineTo(5, 52); x.quadraticCurveTo(9, 30, 11, 0); x.fill(); x.beginPath(); x.arc(1, 58, 7, 0, TAU); x.fill(); x.fillRect(12, 0, 2, 66); x.restore(); };
    man(1000, .95); for (let i = 0; i < n; i++) camel(20 + i * 106, .92 + r() * .12, i % 3 !== 1);
    const g = new THREE.PlaneGeometry(32, 4); g.translate(0, 2, 0); const m = uber({ map: texOf(c, true, false), color: col, alphaTest: .4, side: THREE.DoubleSide, rim: 0 }); return new THREE.Mesh(g, m);
  }
  function gateLeaves(g, M, key, c, w, h, z, uv) {
    const o = { v: 1 }, leaf = q => { const b = new Bag(); b.add(key, G.rbox(w / 2 + .04, h, .5, .04), { p: [0, h / 2, 0], c, uv }); for (let i = 0; i < 4; i++) b.add('plain', G.rbox(w / 2 - .1, .16, .1, .03), { p: [0, h * (.14 + i * .24), .26], c: GOLD, k: MET }); b.add('plain', G.tor(.26, .045, 8, 24), { p: [-q * w * .16, h * .46, .32], c: GOLD, k: MET }); const s = new THREE.Group(); b.build(M, s); s.position.z = z; g.add(s); return s; };
    const l = leaf(-1), r2 = leaf(1); o.set = v => { o.v = v; l.position.x = -w / 4 - v * w * .53; r2.position.x = w / 4 + v * w * .53; l.visible = r2.visible = v < .995; }; o.set(1); return o;
  }
  // interior shell: back wall z −5.4, side walls x ±7.6, ceiling beams; open towards the camera
  function chamberShell(b, wallKey, floorKey, c, fc, uv) {
    b.add(floorKey, G.box(15.6, .3, 26), { p: [0, -.15, 7], c: fc, uv: 4, fn: (x, y, z) => lerp(.42, 1, smooth(8, 3, Math.hypot(x * .95, (z - .4) * .8))) });
    const sh = (x, y, z) => lerp(.38, 1, smooth(7.4, 2.4, y)) * lerp(.55, 1, smooth(0, 1.1, y));
    b.add(wallKey, G.plane(15.6, 8, 20, 14), { p: [0, 4, -5.4], c, uv, fn: sh });
    for (const q of [-1, 1]) b.add(wallKey, G.plane(26, 8, 20, 14), { p: [q * 7.6, 4, 7.4], r: [0, -q * Math.PI / 2, 0], c, uv, fn: (x, y, z) => sh(x, y, z) * lerp(.35, 1, smooth(9, 0, z)) });
    b.add('wall', G.plane(15.6, 26, 1, 1), { p: [0, 7.9, 7.4], r: [Math.PI / 2, 0, 0], c, fn: () => .2 });
    for (let i = 0; i < 4; i++) b.add('wall', G.rbox(15.6, .6, .7, .06), { p: [0, 7.6, -4.4 + i * 3], c, fn: () => .4 });
  }

  // ---------------------------------------------------------------- jungle · 雨林神殿
  function buildJungle(E, M) {
    const S = PAL.jungle, r = rngOf(200), MS = 0xe6ecd8;
    const jh = (x, z) => { const d = Math.hypot(x, z * .8); return -1.2 + smooth(10, 40, d) * (nz(x * .02 + .1, z * .02) * 7 - 1.4) * smooth(6, 20, Math.abs(x)) + smooth(70, 160, -z) * 16 * nz(x * .008, .3); };
    const tree = (b, x, z, h, s) => { const y = jh(x, z) - .5, t = []; b.add('plain', taper([[x, y, z], [x + (r() - .5) * s, y + h * .5, z], [x + (r() - .5) * 2 * s, y + h, z]], q => s * (.62 - q * .2 + Math.pow(1 - q, 9) * .5), 14, 10), { c: 0x4f4a38, c2: 0x6f6a50, uv: 1.2, ao: 2 }); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + r() * .5; b.add('plain', taper([[x + Math.cos(a) * s * 1.9, y + .1, z + Math.sin(a) * s * 1.9], [x + Math.cos(a) * s * .9, y + s * .7, z + Math.sin(a) * s * .9], [x + Math.cos(a) * s * .35, y + s * 3, z + Math.sin(a) * s * .35]], q => s * (.12 + q * .14), 8, 6), { c: 0x565240, uv: 1.2 }); } for (let i = 0; i < 8; i++) { const a = r() * TAU, d = h * .3 * r(); leafCard(b, 0, [x + Math.cos(a) * d, y + h * (.82 + r() * .2), z + Math.sin(a) * d], h * .5, h * .42, [(r() - .5) * .7, r() * 3, 0], mixHex(0x8fae6a, 0x2c4a2a, r() * .7), .3); } };
    return [
      () => {
        E.ground = jh; const g = E.vista = new THREE.Group(), b = new Bag(), L = newLists();
        E.sky = skyDome({ dir: [-.42, .5, -.76], disc: [.05, 1.6, 5], discCol: 0xfffbe0, cloud: [.62, .8, .8] }); g.add(E.sky); E.sunDir = new THREE.Vector3(-.42, .5, -.76).normalize();
        const N = isTouch ? 70 : 100, t = new THREE.PlaneGeometry(2, 2, N, N); t.rotateX(-Math.PI / 2); const p = t.attributes.position;
        for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * Math.pow(Math.abs(v), 2) * 170 + v * 14; const x = f(p.getX(i)), z = f(p.getZ(i)) - 20; p.setXYZ(i, x, jh(x, z), z); } t.computeVertexNormals(); b.add('ground', t, { c: 0xc4d6a0, uv: 4 });
        // the great pyramid
        const py = (x, z, w, n, hh, y, lit) => { for (let i = 0; i < n; i++) { const q = w * (1 - i / (n + 1.6)); b.add(i % 2 ? 'relief' : 'wall', G.tbox(q, q * .9, q * .94, q * .84, hh), { p: [x, y + i * hh, z], c: MS, uv: 5, ao: hh * .8, aoMin: .62 }); b.add('wall', G.box(q * .97, hh * .1, q * .87), { p: [x, y + i * hh + hh * .97, z], c: 0xb8c894, uv: 4 }); }
          const top = y + n * hh, sw = w * .24, L2 = n * hh, run = w * (n / (n + 1.6)) * .45; const len = Math.hypot(L2, run), an = Math.atan2(run, L2);
          b.add('wall', G.box(sw, len, 1.2), { p: [x, y + L2 / 2, z + w * .45 - run / 2 + .2], r: [-an, 0, 0], c: 0xf4f6e4, uv: 2.2 }); for (const k of [-1, 1]) b.add('relief', G.box(sw * .16, len * 1.01, 1.9), { p: [x + k * sw * .56, y + L2 / 2, z + w * .45 - run / 2 + .2], r: [-an, 0, 0], c: MS, uv: 3 });
          const tw = w * (1 - (n - 1) / (n + 1.6)) * .8; b.add('relief', G.tbox(tw, tw * .7, tw * .95, tw * .66, hh * 1.6), { p: [x, top, z - .4], c: MS, uv: 4 }); b.add('plain', G.box(tw * .24, hh * 1.05, .4), { p: [x, top + hh * .52, z - .4 + tw * .34], c: lit ? 0xffa040 : 0x0a100c, k: [0, lit ? .9 : 0, 0, 0] }); b.add('wall', G.tbox(tw * 1.1, tw * .8, tw * .9, tw * .6, hh * .45), { p: [x, top + hh * 1.6, z - .4], c: 0xc6d4a6, uv: 4 }); b.add('relief', G.tbox(tw * .8, .8, tw * .6, .5, hh * 1.7), { p: [x, top + hh * 2, z - .6], c: MS, uv: 3 });
          if (lit) L.halos.push({ p: [x, top + hh * .7, z + tw * .4], c: 0xffb060, s: 13, f: .8, i: .9 }); for (let i = 0; i < n * 3; i++) { const a = (r() - .5) * w * .8, k = r() * n | 0; if (Math.abs(a - 0) > sw) bush(b, x + a * (1 - k / (n + 2)), y + k * hh + hh, z + w * .45 * (1 - k / (n + 1.6)), 1.6 + r() * 1.6, 0x7ea05a, r, 2); } };
        py(-9, -66, 54, 9, 3.7, -1.5, true); py(44, -96, 34, 7, 2.6, 3, false); py(-58, -110, 30, 6, 2.6, 4, false);
        for (let i = 0; i < 26; i++) { const q = i % 2 ? 1 : -1; tree(b, q * (13 + r() * 28), -8 - r() * 62, 13 + r() * 9, 1 + r() * .6); }
        // canopy ridges, thinner as they recede
        for (const [z, y, n, s] of [[-84, 3, 22, 17], [-120, 9, 20, 24], [-38, -1, 12, 7]]) for (let i = 0; i < n; i++) { const x = ((i + r() * .6) / n - .5) * -z * 2.7; if (z > -60 && Math.abs(x) < 15) continue; leafCard(b, 0, [x, y - s * .3 + r() * 3, z + r() * 8], s * (1 + r() * .5), s * (.8 + r() * .4), [0, (r() - .5) * .9, (r() - .5) * .5], mixHex(0x7c9e62, 0x3a5c40, r()), .12); }
        for (let i = 0; i < 60; i++) { const q = i % 2 ? 1 : -1, x = q * (9 + r() * 16), z = 3 - r() * 40, y = jh(x, z); if (r() < .5) fern(b, x, y - .1, z, 1.7 + r() * 1.6, 0x9ab86a, r, 6); else bush(b, x, y - .2, z, 1.5 + r() * 1.8, 0x84a45c, r, 4); }
        // cliff for the waterfall
        for (let i = 0; i < 12; i++) b.add('wall', G.ico(5.5, 1), { p: [27 + (i % 4) * 5 + r() * 3, 1 + (i / 4 | 0) * 7, -58 - r() * 8], s: [1, 1.1 + r() * .4, .8], r: [r(), r(), r()], c: 0x9aa886, uv: 6 });
        finishGroup(g, b, L, M, E);
        const f = falls([{ p: [30, 20, -51], w: 5, h: 23, ry: -.25 }, { p: [35.6, 14, -51.5], w: 2.4, h: 17, ry: -.25 }], 0xe6fbf4, .8, .95); g.add(f);
        const w = water(9.4, 70, [0, -1.0, -47], { deep: 0x0b2c2a, sky: 0x9cc8b8, glint: 0xfff4c0, ripple: 1.2 }); g.add(w); E.refs.water = w;
        g.add(birds(8, 6, 20, 19, -48, 0x8a2c22, .6));
        const ms = mist([{ p: [0, 1, -34], s: [80, 7], o: .6 }, { p: [-10, 7, -52], s: [120, 17], o: .75 }, { p: [10, 14, -88], s: [200, 30], o: .9 }, { p: [16, 2, -20], s: [40, 7], o: .55 }, { p: [31, 1, -47], s: [26, 12], o: .9 }], 0xc4e2d2); g.add(ms); E.refs.mist.push(ms);
      },
      () => {
        const g = E.court = new THREE.Group(), b = new Bag(), L = newLists();
        platform(b, 'wall', 'floor', 0xdfe6cc, 0xc2caae);
        // corbelled gate: stepped jambs closing towards the top, mask over the lintel
        for (const q of [-1, 1]) { for (let i = 0; i < 9; i++) { const open = 2.3 - Math.pow(Math.max(0, i - 3), 1.35) * .22, out = 7.6 - i * .32, w = out - open; b.add(i % 3 === 1 ? 'relief' : 'wall', G.rbox(w, .78, 2.8 - i * .05, .06), { p: [q * (open + w / 2), .39 + i * .76, -10.4], c: MS, uv: i % 3 === 1 ? 3 : 2.4, ao: i ? 0 : .8 }); }
          b.at([q * 3.0, 0, -8.5], null, .92, () => serpentHead(b, S)); L.blobs.push({ x: q * 3, z: -8.2, rx: 1.1, rz: 1.7 }); }
        b.add('relief', G.rbox(10, 1.1, 2.7, .08), { p: [0, 7.3, -10.4], c: MS, uv: 3 }); b.add('wall', G.tbox(9.4, 2.4, 6, 1.6, 1), { p: [0, 7.85, -10.4], c: 0xc6d4a6, uv: 2.4 }); b.at([0, 7.4, -8.98], null, 1.25, () => stoneMask(b, S));
        // stelae
        for (const [x, z, ry, h] of [[-6.4, -5.2, .5, 4], [6.4, -5.2, -.5, 4], [-7.3, .3, .9, 3.4], [7.3, .3, -.9, 3.4]]) { b.at([x, 0, z], [0, ry, 0], 1, () => { b.add('wall', G.rbox(2.1, .4, 1.4, .06), { p: [0, .2, 0], c: MS }); b.add('relief', G.tbox(1.5, .7, 1.35, .6, h, .06), { p: [0, .38, 0], c: 0xf4f8e6, uv: 2.6, ao: 1 }); b.add('wall', G.cyl(.68, .68, .6, 20), { p: [0, h + .36, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, .7], c: MS }); b.at([0, h * .66, .36], null, .62, () => stoneMask(b, S, true)); }); L.blobs.push({ x, z, rx: 1.5 }); }
        // big trunks framing, roots over the platform
        tree(b, -11.6, -3, 17, 1.7); tree(b, 11.8, -4.5, 18, 1.9); tree(b, -11, 7.5, 16, 1.6); tree(b, 11.5, 7, 16, 1.5);
        for (const pts of [[[-10, .5, -2.4], [-8, .35, -2], [-7, .18, -.9], [-5.6, .1, -1.2], [-4.6, .02, -.4]], [[10.6, .6, -4], [8.6, .5, -3.4], [7, .2, -3.2], [5.8, .1, -2], [5, 0, -2.2]], [[-9.6, .6, 6], [-7.8, .3, 5.4], [-6.4, .16, 6], [-5.4, .02, 5.4]]]) b.add('plain', taper(pts, t => .34 * (1 - t * .85), 24, 8), { c: 0x565040, uv: 1.2 });
        // vines from the gate and across the frame
        for (let i = 0; i < 16; i++) { const x = (r() - .5) * 13, y = 7.6 + r() * .8, h = 1.8 + r() * 3.2; if (Math.abs(x) < 1.7 && h > 3) continue; const gg = G.plane(1.5, h, 1, 6); b.add('leaf', gg, { p: [x, y - h / 2, -8.85 + r() * .4], c: mixHex(0xa8c878, 0x3c5c34, r() * .8), uv: CELL[2], k: [0, 0, .8, 1], sw: [y, y - h] }); }
        for (let i = 0; i < 9; i++) { const q = i % 2 ? 1 : -1, x = q * (4.2 + r() * 4.4), z = 3 + r() * 5, y = 9 + r() * 1.6, h = 3.4 + r() * 2.6; b.add('leaf', G.plane(1.7, h, 1, 6), { p: [x, y - h / 2, z], r: [0, (r() - .5) * 1.4, 0], c: mixHex(0x6a8a50, 0x223420, r()), uv: CELL[2], k: [0, 0, .95, 1], sw: [y, y - h] }); }
        // foreground growth
        for (const [x, z, s] of [[-6.6, 7.6, 2.2], [6.9, 7.8, 2.4], [-7.6, 4.6, 1.6], [7.8, 4.4, 1.7]]) { for (let i = 0; i < 6; i++) leafCard(b, 3, [x + (r() - .5), -.2, z + (r() - .5)], s * .62, s * (.9 + r() * .4), [.4 + r() * .7, r() * TAU, 0], mixHex(0x6f9a58, 0x1c3420, r() * .8), .5); }
        for (let i = 0; i < 24; i++) { const q = i % 2 ? 1 : -1, x = q * (6.4 + r() * 2), z = -9 + r() * 15; fern(b, x, 0, z, .7 + r() * .8, 0xa0c070, r, 6); }
        for (const [x, y, z] of [[-3.4, .15, -9], [3.9, .15, -9], [-5.6, 1.6, -9.4], [5.4, 2.4, -9.4], [0, 8.6, -9.6], [-3, 8.5, -9.6], [3, 8.4, -9.6]]) bush(b, x, y, z, 1.1, 0x8cae62, r, 4);
        brazier(b, L, -4.7, 0, -4.8, 1.05); brazier(b, L, 4.7, 0, -4.8, 1.05); brazier(b, L, -1.75, 0, -9.7, .7); brazier(b, L, 1.75, 0, -9.7, .7);
        for (let i = 0; i < 12; i++) b.add('wall', G.rbox(.8, .5, .7, .08), { p: [(r() < .5 ? -1 : 1) * (5.4 + r() * 2.4), .15, -8 + r() * 12], r: [r() * .6, r() * 3, r() * .5], s: .5 + r() * .9, c: MS });
        finishGroup(g, b, L, M, E, { dir: MOOD.jungle.base.keyDir, b: [-8.4, 8.4, -10, 9.2], o: .6, c: 0x04120e, dapple: true });
        g.add(decal(7.4, .014, x => { const L2 = '#5c6a54', J = '#3f9a7e'; x.strokeStyle = L2; x.lineWidth = .05; for (const q of [.95, .62, .3]) { x.beginPath(); x.arc(0, 0, q, 0, TAU); x.stroke(); } x.strokeStyle = J; x.lineWidth = .016; for (const q of [.985, .9, .67, .57]) { x.beginPath(); x.arc(0, 0, q, 0, TAU); x.stroke(); } x.fillStyle = x.strokeStyle = '#48543f'; ringText(x, MESO.concat(MESO), .785, .185); x.fillStyle = J; for (let i = 0; i < 8; i++) { x.save(); x.rotate(i * TAU / 8); x.beginPath(); x.moveTo(-.07, -.34); x.lineTo(0, -.54); x.lineTo(.07, -.34); x.fill(); x.restore(); } x.save(); x.scale(.5, .5); x.fillStyle = x.strokeStyle = '#46523e'; SIGNS.face(x); x.restore(); }));
        E.gate = gateLeaves(g, M, 'relief', MS, 4.2, 6.4, -10.5, 3);
        // glowing water runnels on both sides of the stage
        const sh = shafts([{ a: [-9, 15, -13], b: [-1.6, 0, -1], w0: .9, w1: 1.9, o: .42 }, { a: [-6.4, 15, -15], b: [2.2, 0, -3.4], w0: .7, w1: 1.5, o: .4 }, { a: [-12, 15, -11], b: [-5, 0, 1.6], w0: .8, w1: 1.6, o: .3 }, { a: [-3, 16, -20], b: [6, 0, -7], w0: 1, w1: 1.9, o: .34 }], 0xf2f8c8); g.add(sh); E.refs.shaft.push(sh);
        g.add(motes(isTouch ? 46 : 80, { c: 0xc8ff8a, v: [.12, .05, .06], s: 2.6, fly: 1, box: [17, 5, 16] })); g.add(motes(isTouch ? 90 : 150, { c: 0xd0f0e0, v: [.1, -.12, .05], s: .6, seed: 5 }));
        const m3 = mist([{ p: [0, .8, -8.6], s: [20, 3], o: .5 }, { p: [-3, .5, 2], s: [18, 2], o: .3 }], 0xc8e4d4); g.add(m3); E.refs.mist.push(m3);
      },
      () => {
        const g = E.chamber = new THREE.Group(), b = new Bag(), L = newLists();
        chamberShell(b, 'relief', 'floor', 0xdfe6cc, 0xdfe6cc, 3.6);
        b.add('wall', G.rbox(6.4, 5.6, .5, .1), { p: [0, 2.8, -5.3], c: MS, uv: 2.4 }); b.at([0, 2.9, -4.96], null, 3.1, () => stoneMask(b, S, false, true)); L.halos.push({ p: [-1.3, 3.5, -4.3], c: 0x40ffb0, s: 1.7, i: .3 }, { p: [1.3, 3.5, -4.3], c: 0x40ffb0, s: 1.7, i: .3 });
        for (const q of [-1, 1]) { for (let i = 0; i < 7; i++) b.add(i % 2 ? 'relief' : 'wall', G.rbox(1.5 - (i % 2) * .16, 1.02, 1.5 - (i % 2) * .16, .08), { p: [q * 5.95, .5 + i * 1.02, -3.9], c: MS, uv: 3, ao: i ? 0 : .8 }); L.blobs.push({ x: q * 5.95, z: -3.8, rx: 1.5 }); b.at([q * 6.3, 0, .4], [0, -q * .9, 0], .75, () => serpentHead(b, S)); L.blobs.push({ x: q * 6.2, z: .5, rx: 1.3 }); }
        for (const pts of [[[-6.6, 7.9, -4.6], [-5.2, 6.2, -4.7], [-5.6, 4, -4.6], [-4.4, 2, -4.5], [-4.8, .1, -4]], [[3.8, 7.9, -5], [4.4, 6, -4.8], [3.6, 4.4, -4.8], [4.2, 2.2, -4.7], [3.8, 0, -4.2]], [[7.4, 7, -1], [7.2, 4, -.4], [7.3, 2, -1.4], [6.9, 0, -1.8]]]) b.add('plain', taper(pts, t => .24 * (1 - t * .45), 26, 8), { c: 0x5a523e, uv: 1 });
        for (let i = 0; i < 12; i++) { const x = (r() - .5) * 14, h = 1.4 + r() * 3; if (Math.abs(x) < 2.6) continue; b.add('leaf', G.plane(1.4, h, 1, 6), { p: [x, 7.7 - h / 2, -4.7 + r()], c: mixHex(0x8cac68, 0x2c4428, r() * .8), uv: CELL[2], k: [0, 0, .5, 1], sw: [7.7, 7.7 - h] }); }
        for (let i = 0; i < 14; i++) { const q = i % 2 ? 1 : -1; fern(b, q * (5.4 + r() * 1.8), 0, -4.6 + r() * 7, .7 + r() * .6, 0x90b468, r, 6); }
        brazier(b, L, -4.75, 0, -2.6, 1); brazier(b, L, 4.75, 0, -2.6, 1);
        finishGroup(g, b, L, M, E, { dir: MOOD.jungle.puzzle.keyDir, b: [-7.6, 7.6, -5.4, 8], o: .5, c: 0x04100c, maxX: 7.3, maxY: 6.8 });
        const sh = shafts([{ a: [-3, 8.4, -2], b: [.3, 0, .4], w0: .7, w1: 2.5, o: .42 }, { a: [-1.4, 8.4, -2.6], b: [2.6, 0, -.6], w0: .4, w1: 1.1, o: .3 }], 0xe8ffd8); g.add(sh); E.refs.shaft.push(sh);
        g.add(motes(isTouch ? 34 : 60, { c: 0xa0ffb0, v: [.05, .04, .04], s: 2.2, fly: 1, box: [13, 5.5, 11] })); const m3 = mist([{ p: [0, .6, -3.6], s: [15, 2.4], o: .6 }], 0xa8d4c0); g.add(m3); E.refs.mist.push(m3);
      },
    ];
  }
  function serpentHead(b, S) { // feathered-serpent balustrade head, facing +z
    const c = 0x9aa58a, k = [0, 0, 0, 1], a = (g, p, o) => b.add('plain', g, Object.assign({ p, c, k, uv: 1.4 }, o || {}));
    b.add('wall', G.rbox(1.3, .5, 2.6, .06), { p: [0, .25, -.2], c: 0xe6ecd8 });
    a(G.rbox(1.05, .34, 1.7, .12), [0, .7, .45]); a(G.rbox(1.1, .5, 1.5, .16), [0, 1.42, .2], { r: [-.24, 0, 0] }); a(G.rbox(.8, .3, .7, .1), [0, 1.5, 1.05], { r: [-.45, 0, 0] });
    for (const q of [-1, 1]) { a(G.sph(.2, 14, 10), [q * .48, 1.62, .42], { c: 0xc8462c }); a(G.sph(.11, 10, 8), [q * .57, 1.64, .5], { c: 0x9affc8, k: [0, .8, 0, 0] }); a(G.tor(.25, .06, 6, 20), [q * .47, 1.62, .42], { r: [0, q * 1.1, 0] }); for (let i = 0; i < 4; i++) { a(G.cone(.07, .3, 6), [q * .4, 1.02, .35 + i * .26], { r: [Math.PI, 0, 0], c: 0xe8e2cc }); a(G.cone(.06, .22, 6), [q * .4, .96, .45 + i * .24], { c: 0xe8e2cc }); } a(tube([[q * .3, 1.62, 1.25], [q * .42, 1.8, 1.3], [q * .3, 1.92, 1.16]], .06, 10, 6), [0, 0, 0]); }
    for (let i = 0; i < 9; i++) { const t = (i / 8 - .5) * 2.5; a(G.rbox(.24, .95, .14, .05), [Math.sin(t) * .85, 1.35 + Math.cos(t) * .62, -.5], { r: [0, 0, -t], c: i % 2 ? S.accent : 0x9aa58a }); }
    a(tube([[0, .88, .7], [0, .9, 1.4], [.1, .8, 1.75]], .07, 10, 6), [0, 0, 0], { c: 0xb8402c });
  }
  function stoneMask(b, S, small, eyes) { // square rain-god face, about 1.8 × 1.6, centre origin
    const a = (g, p, o) => b.add('wall', g, Object.assign({ p, c: 0xd2dcc4, uv: 1.1, ao: .3, aoMin: .7 }, o || {})), dk = { c: 0x1c241c, uv: 1 }, P = o => Object.assign({ k: [0, 0, 0, .6] }, o);
    a(G.rbox(1.6, 1.4, .22, .06), [0, 0, 0]); a(G.tbox(1.66, .3, 1.9, .42, .3, .1), [0, .56, .06]); a(G.tbox(.4, .4, .2, .2, .62, .12), [0, -.22, .2]); a(G.rbox(.52, .15, .28, .05), [0, -.2, .18]);
    for (const q of [-1, 1]) { a(G.rbox(.52, .4, .12, .05), [q * .44, .2, .1], dk); a(G.rbox(.62, .2, .3, .06), [q * .43, .4, .17], { r: [.25, 0, q * .2] }); a(G.rbox(.52, .1, .2, .04), [q * .43, .02, .17], { r: [0, 0, q * -.1] }); a(G.rbox(eyes ? .3 : .24, eyes ? .075 : .1, .06, .02), [q * .42, .2, .19], eyes ? { r: [0, 0, q * .12], c: 0x48f0a8, k: [0, .55, 0, 0] } : dk);
      a(G.rbox(.3, .3, .2, .07), [q * .52, -.16, .12]); a(G.tbox(.3, .26, .24, .3, .95, .1), [q * .96, -.5, .02]); b.add('plain', G.cyl(.15, .15, .1, 16), P({ p: [q * .96, -.3, .18], r: [Math.PI / 2, 0, 0], c: S.accent })); b.add('plain', G.tor(.15, .03, 6, 18), P({ p: [q * .96, -.3, .23], c: 0xa88840, k: [.7, 0, 0, .8] }));
      b.add('plain', taper([[q * .3, -.36, .22], [q * .36, -.62, .28], [q * .24, -.8, .3]], t => .075 * (1 - t * .85), 8, 6), P({ c: 0xcfc8ae })); a(tube([[q * .12, -.3, .28], [q * .3, -.28, .3], [q * .52, -.4, .22], [q * .56, -.62, .14]], .05, 10, 6), [0, 0, 0]); }
    a(G.rbox(.84, .24, .14, .05), [0, -.46, .1], dk); for (let i = 0; i < 6; i++) b.add('plain', G.rbox(.1, .14 - Math.abs(i - 2.5) * .012, .07, .02), P({ p: [-.3 + i * .12, -.41, .19], c: 0xc8c2a8 }));
    if (!small) for (let i = 0; i < 11; i++) { const t = (i / 10 - .5) * 2.2; b.add(i % 2 ? 'plain' : 'wall', G.tbox(.12, .1, .24, .06, .66, .08), P({ p: [Math.sin(t) * .86, .6 + Math.cos(t) * .24, -.04], r: [0, 0, -t], c: i % 2 ? [S.accent, 0x9a4630][(i >> 1) % 2] : 0xd2dcc4, uv: 1.1 })); }
  }

  // ---------------------------------------------------------------- bazaar · 月光藍城
  function buildBazaar(E, M) {
    const S = PAL.bazaar, r = rngOf(300), W0 = 0xe8dcd0, WARM = 0xffb860;
    const LC = [0xffb050, 0xff8a3c, 0x4ab0ff, 0xffc870, 0xe05848, 0x40d0b0];
    const onion = (b, x, y, z, s, c) => { b.add('plain', lathe([[.8, 0], [.8, .5], [.86, .55], [.98, .95], [.96, 1.3], [.78, 1.7], [.42, 2.1], [.14, 2.42], [.05, 2.6], [0, 2.66]], 28), { p: [x, y, z], s, c, c2: mixHex(c, 0xffffff, .22), k: [.25, 0, 0, .7] }); b.add('plain', G.tor(.84, .05, 6, 28), { p: [x, y + .52 * s, z], r: [Math.PI / 2, 0, 0], s, c: GOLD, k: MET }); b.add('plain', lathe([[.05, 2.6], [.12, 2.72], [.03, 2.82], [.08, 2.92], [.02, 3], [.012, 3.4], [0, 3.42]], 10), { p: [x, y, z], s, c: GOLD, k: [1, .15, 0, 0] }); };
    const win = (b, x, y, z, w, h, ry, c) => { const p = [[-w / 2, 0], [w / 2, 0], [w / 2, h * .6]]; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; p.push([Math.cos(a) * w / 2, h * .6 + Math.sin(a) * h * .4]); } b.add('plain', new THREE.ShapeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q)))), { p: [x, y, z], r: [0, ry || 0, 0], c, k: [0, .55, 0, 0] }); };
    const house = (b, x, y, z, w, h, d, c) => { b.add('wall', G.box(w, h, d), { p: [x, y + h / 2, z], c, uv: 5, ao: h * .4, aoMin: .6 }); b.add('wall', G.box(w + .3, .3, d + .3), { p: [x, y + h, z], c, uv: 5 }); const n = Math.max(1, w / 2 | 0); for (let i = 0; i < n; i++) for (let j = 0; j < Math.max(1, h / 2.6 | 0); j++) if (r() < .55) win(b, x - w / 2 + (i + .5) * w / n, y + .9 + j * 2.5, z + d / 2 + .03, .7, 1.2, 0, [WARM, 0xffa040, 0xffd490][r() * 3 | 0]); };
    return [
      () => {
        E.ground = () => -1.3; const g = E.vista = new THREE.Group(), b = new Bag(), L = newLists(), D = [.3, .36, -.86];
        E.sky = skyDome({ dir: D, disc: [.105, 1.25, 7], discCol: 0xf4ecd2, cloud: [.36, .9, .7], stars: 1, moon: true }); g.add(E.sky); E.sunDir = new THREE.Vector3(...D).normalize();
        b.add('ground', G.plane(420, 300, 1, 1), { p: [0, -1.3, -120], r: [-Math.PI / 2, 0, 0], c: 0xb8a8b8, uv: 5 });
        // palace across the pool
        const pz = -62; b.add('wall', G.box(44, 13, 10), { p: [0, 5, pz], c: W0, uv: 6 }); b.add('relief', G.box(44.2, 1.6, 10.2), { p: [0, 10.4, pz], c: 0xffffff, uv: 3.2 }); b.add('wall', G.box(17, 18, 12), { p: [0, 7.6, pz + 1.5], c: 0xf4ead8, uv: 6 }); b.add('relief', G.box(13, 14, .6), { p: [0, 5.8, pz + 7.6], c: 0xffffff, uv: 4 }); b.add('plain', G.box(17.4, .7, 12.4), { p: [0, 16.8, pz + 1.5], c: GOLD, k: MET });
        const ho = new THREE.Shape(horseshoe(4, 5, 0).map(p => new THREE.Vector2(...p))); b.add('plain', new THREE.ShapeGeometry(ho), { p: [0, -1.2, pz + 7.95], c: 0xd87428, c2: 0x2a1008, k: [0, .3, 0, 0] }); for (const [q, c1, c22] of [[.74, 0xffa648, 0x6a2c10], [.44, 0xffd08a, 0xc86a20]]) b.add('plain', new THREE.ShapeGeometry(ho), { p: [0, -1.2, pz + 7.96 + q * .1], s: [q, q, 1], c: c1, c2: c22, k: [0, .3, 0, 0] }); b.add('plain', moulding(horseshoe(4.1, 5, 0), .28, 0), { p: [0, -1.2, pz + 8], c: GOLD, k: MET });
        onion(b, 0, 17, pz, 8.4, 0x2a6cae); onion(b, -14, 11.6, pz, 4.4, 0x2c8a94); onion(b, 14, 11.6, pz, 4.4, 0x2c8a94); onion(b, -21, 11.6, pz + 1, 2.4, 0x2a6cae); onion(b, 21, 11.6, pz + 1, 2.4, 0x2a6cae);
        for (let i = 0; i < 5; i++) for (const q of [-1, 1]) { win(b, q * (10.5 + i * 2.5), 1, pz + 5.05, 1.4, 4.4, 0, i % 2 ? WARM : 0xff9a48); win(b, q * (10.5 + i * 2.5), 7, pz + 5.05, .9, 1.8, 0, WARM); }
        for (const [x, z, h] of [[-27, -56, 34], [27, -58, 36], [-46, -90, 38], [50, -96, 34]]) { b.add('wall', G.cyl(1.5, 1.9, h, 12), { p: [x, h / 2 - 1.3, z], c: W0, uv: 5 }); for (const t of [.55, .82]) { b.add('relief', G.cyl(1.62, 1.72, 2.4, 12), { p: [x, h * t - 3.6, z], c: 0xffffff, uv: 3 }); b.add('plain', G.cyl(2.5, 1.7, .9, 12), { p: [x, h * t - 1.5, z], c: 0xdcc8a8 }); L.halos.push({ p: [x, h * t - .4, z + 2], c: WARM, s: 6, i: .5, f: .2 }); } onion(b, x, h - 1.4, z, 1.7, 0x2a6cae); }
        for (let i = 0; i < 74; i++) { const q = i % 2 ? 1 : -1, z = -16 - r() * 74, x = q * (13 + r() * 40 + (-z) * .12), h = 3.5 + r() * 6 + (-z) * .03; house(b, x, -1.3, z, 4 + r() * 4, h, 4 + r() * 3, mixHex([0xe8d8c8, 0x7e9cd0, 0xd8b8a0, 0x9ab0dc][r() * 4 | 0], 0x6a78b8, r() * .4)); if (r() < .16) onion(b, x, h - 1.4, z, 1.3 + r(), [0x2c8a94, 0x2a6cae, 0xc89048][r() * 3 | 0]); }
        for (let i = 0; i < 12; i++) { const q = i % 2 ? 1 : -1, z = -16 - (i >> 1) * 6.4; const x = q * 7.6; b.add('plain', lathe([[0, 0], [.16, 0], [.16, .8], [.7, 1.5], [.85, 2.6], [.5, 5.2], [0, 7.4]], 10), { p: [x, -1.3, z], c: 0x2c4a3c, c2: 0x49685a, uv: .7 }); L.halos.push({ p: [q * 5.5, -.4, z + 3], c: WARM, s: 2.6, i: .8, f: .3 }); b.add('plain', G.sph(.2, 8, 6), { p: [q * 5.5, -.6, z + 3], c: WARM, k: [0, 1, 0, 0] }); }
        finishGroup(g, b, L, M, E);
        const w = water(8.6, 40, [0, -1.22, -34], { deep: 0x060c26, sky: 0x2c4490, glint: 0xf0ecd8, ripple: .7, lamps: [5.5, 11, 0, 1.6], lampCol: 0xffa040 }); g.add(w); E.refs.water = w;
        const ms = mist([{ p: [0, 1, -44], s: [110, 10], o: .7 }, { p: [-20, 5, -74], s: [190, 22], o: .8 }, { p: [0, 0, -20], s: [50, 5], o: .4 }], 0x5468ac); g.add(ms); E.refs.mist.push(ms);
        g.add(birds(7, 12, 18, 25, -55, 0x10142c, .6));
      },
      () => {
        const g = E.court = new THREE.Group(), b = new Bag(), L = newLists();
        platform(b, 'wall', 'floor', 0xffffff, 0xcfc0b8);
        // the great gate
        const op = horseshoe(2.5, 3.2, 0); b.add('wall', wallWithHoles(13, 7.9, 1.7, [op], .04), { p: [0, 0, -10.3], c: W0, uv: 4, ao: 1.8 });
        const alf = horseshoe(2.72, 3.1, 0); b.add('relief', wallWithHoles(7.4, 6.9, .16, [alf]), { p: [0, .02, -9.36], c: 0xffffff, uv: 2.4 }); b.add('plain', moulding(op, .13, 0), { p: [0, 0, -9.35], c: GOLD, k: MET }); b.add('plain', moulding(horseshoe(2.86, 3.06, 0), .07, 0), { p: [0, 0, -9.24], c: GOLD, k: MET });
        for (const q of [-1, 1]) { b.add('plain', G.rbox(.16, 6.9, .22, .03), { p: [q * 3.72, 3.45, -9.3], c: GOLD, k: MET }); b.add('relief', G.rbox(1.5, 5.2, .1, .02), { p: [q * 5.05, 3.4, -9.36], c: 0xffffff, uv: 1.5 }); b.add('plain', moulding(horseshoe(.62, 3.4, 0), .06, 0), { p: [q * 5.05, 1.1, -9.28], c: GOLD, k: MET }); win(b, q * 5.05, 1.1, -9.3, 1.1, 3.9, 0, 0x0c1238); b.add('wall', G.cyl(.62, .7, 9, 16), { p: [q * 6.7, 4.5, -9.9], c: W0, uv: 3 }); onion(b, q * 6.7, 8.9, -9.9, .82, S.accent); }
        b.add('plain', G.rbox(7.6, .16, .26, .03), { p: [0, 6.95, -9.3], c: GOLD, k: MET }); for (let i = 0; i < 17; i++) b.add('wall', G.tbox(.56, 1.2, .3, 1.2, .7), { p: [-6 + i * .75, 7.9, -10.3], c: W0 });
        // side arcades
        for (const q of [-1, 1]) { const holes = [-6.2, -2, 2.2, 6.4].map(c => horseshoe(1.5, 2.6, c)); b.add('wall', wallWithHoles(17, 6.2, .7, holes, .03), { p: [q * 8.2, 0, -.6], r: [0, -q * Math.PI / 2, 0], c: W0, uv: 4, ao: 1.4 }); b.add('relief', G.box(.76, 1, 17), { p: [q * 8.18, 5.55, -.6], c: 0xffffff, uv: 2 }); b.add('plain', G.rbox(.9, .14, 17.2, .03), { p: [q * 8.18, 6.12, -.6], c: GOLD, k: MET }); b.add('wall', G.plane(17, 7), { p: [q * 10.6, 3.4, -.6], r: [0, -q * Math.PI / 2, 0], c: 0x6a5870, uv: 4 });
          for (const c of [-6.2, -2, 2.2, 6.4]) { const z = -.6 + q * c; b.add('plain', moulding(horseshoe(1.53, 2.58, c), .055, .4), { p: [q * 8.2, 0, -.6], r: [0, -q * Math.PI / 2, 0], c: GOLD, k: MET }); }
          for (let i = 0; i < 4; i++) { const z = -6.6 + i * 4.2; brassLantern(b, L, [q * 7.7, 3.5 + (i % 2) * .5, z + 2.1 * (i % 2 ? 1 : .0)], .8, LC[(i + (q > 0 ? 3 : 0)) % 6], 1.6); } }
        // strings of small lamps across the court
        const strand = (A, B, sag, n) => { const P = []; for (let i = 0; i <= 20; i++) { const t = i / 20; P.push([lerp(A[0], B[0], t), lerp(A[1], B[1], t) - Math.sin(t * Math.PI) * sag, lerp(A[2], B[2], t)]); } b.add('plain', tube(P, .012, 24, 3), { c: 0x3a2c28 }); for (let i = 1; i < n; i++) { const t = i / n, p = [lerp(A[0], B[0], t), lerp(A[1], B[1], t) - Math.sin(t * Math.PI) * sag - .17, lerp(A[2], B[2], t)], c = LC[(i * 5 + n) % 6]; b.add('plain', lathe([[0, -.13], [.08, -.09], [.1, 0], [.07, .09], [0, .13]], 8), { p, c, k: [0, 1, 0, 0] }); L.halos.push({ p, c, s: 1.15, i: .5, f: .25 }); } };
        strand([-7.8, 6.1, -8], [7.8, 6.1, -5], 1.3, 12); strand([7.8, 6.1, -8.4], [-7.8, 6.1, -2.6], 1.5, 12); strand([-7.8, 6.2, -1], [7.8, 6.2, 2.4], 1.4, 11);
        // hero lanterns
        brassLantern(b, L, [-3.9, 4.6, -5.6], 1.5, 0xffa848, 4); brassLantern(b, L, [3.9, 4.3, -5.9], 1.35, 0x58b4ff, 4); brassLantern(b, L, [-5.3, 4.5, 5.6], 1.5, 0xffb458, 4); brassLantern(b, L, [5.6, 5, 6.4], 1.3, 0xff9040, 4); brassLantern(b, L, [0, 5.35, -9.9], .95, 0xffc060, 1.6);
        // rugs, cushions, jars, spice bowls, citrus trees
        for (const [x, z, s, c, t] of [[-6.8, -6.8, 1.1, 0x1f5fa4, GOLD], [-6, -7.5, .8, 0xb8602c, GOLD], [6.8, -6.9, 1.2, 0x2a8a86, GOLD], [6.1, -7.6, .75, 0xc8a070, 0x2458a0], [-7, 5.4, 1, 0xa04828, GOLD], [7.1, 4.6, .9, 0x1f5fa4, GOLD]]) jar(b, L, x, 0, z, s, c, t);
        for (const [x, z, c] of [[-6.6, -3.4, 0xb8483c], [-6.3, -2.2, 0xd8983c], [6.6, -3, 0x2c7ca8], [6.7, -1.8, 0xc85c40]]) { b.add('cloth', G.sph(.42, 14, 10), { p: [x, .24, z], s: [1, .5, 1], c }); L.blobs.push({ x, z, rx: .7 }); }
        for (const [x, z] of [[-4.5, -8.4], [4.5, -8.4]]) { b.add('relief', G.tbox(.8, .8, 1, 1, .75), { p: [x, 0, z], c: 0xffffff, uv: 1.2 }); b.add('plain', taper([[x, .7, z], [x + .05, 1.8, z]], () => .06, 5, 6), { c: 0x5a4632 }); bush(b, x, 1.5, z, 1.5, 0x9ac08a, r, 7); for (let i = 0; i < 9; i++) b.add('plain', G.sph(.075, 8, 6), { p: [x + (r() - .5) * 1.1, 1.9 + r() * .9, z + .1 + r() * .5], c: 0xff9028, k: [0, .16, 0, 0] }); L.blobs.push({ x, z, rx: .9 }); }
        for (const [x, y, z, w, d, c1, ry] of [[-7.4, 4.5, 1.6, 2.4, 3.6, 0xb84038, 0], [7.4, 4.6, -3, 2.4, 3.6, 0x2462a0, 0]]) { const q = Math.sign(x), n = 8; for (let i = 0; i < n; i++) b.add('cloth', G.plane(w, d / n, 5, 1), { p: [x - q * .5, y - .25, z - d / 2 + (i + .5) * d / n], r: [-Math.PI / 2, 0, q * 0], m: mat4([x - q * .4, y - .3, z - d / 2 + (i + .5) * d / n], [-Math.PI / 2, q * -.32, 0]), c: i % 2 ? 0xead8b8 : c1, k: [0, 0, .25, .8] }); }
        g.add(rug(2.1, 3.3, ['#7a1f2a', '#d9a552', '#1d2c50', '#e8d8b4'], [-5.9, .03, -3], .12), rug(2.1, 3.3, ['#17506a', '#dba850', '#5c1a26', '#ead9b4'], [6, .03, -2.4], -.1));
        finishGroup(g, b, L, M, E, { dir: MOOD.bazaar.base.keyDir, b: [-8.4, 8.4, -10, 9.2], o: .5, c: 0x040618, maxX: 8, maxY: 7 });
        E.gate = gateLeaves(g, M, 'plain', 0x7a4a2c, 5, 6, -10.6, 1.6);
        const sh = shafts([{ a: [7, 13, -16], b: [-.6, 0, -2.4], w0: 1.2, w1: 2.4, o: .32 }, { a: [9.4, 13, -14], b: [3.4, 0, -1], w0: .7, w1: 1.4, o: .26 }], 0x9ab4ff); g.add(sh); E.refs.shaft.push(sh);
        g.add(motes(isTouch ? 70 : 130, { c: 0xffc888, v: [.08, .1, .04], s: .9 })); const m3 = mist([{ p: [0, .6, -8.4], s: [20, 2.6], o: .45 }, { p: [2, .5, 2], s: [18, 1.8], o: .22 }], 0x7084c8); g.add(m3); E.refs.mist.push(m3);
      },
      () => {
        const g = E.chamber = new THREE.Group(), b = new Bag(), L = newLists();
        chamberShell(b, 'wall', 'floor', 0xb4a8c4, 0xffffff, 4);
        // tiled dado all round, star-lattice alcove in the middle
        b.add('relief', G.box(15.4, 1.9, .16), { p: [0, .95, -5.34], c: 0xffffff, uv: 2 }); for (const q of [-1, 1]) b.add('relief', G.box(.16, 1.9, 18), { p: [q * 7.54, .95, 3.4], c: 0xffffff, uv: 2, fn: (x, y, z) => lerp(.3, 1, smooth(8, -1, z)) }); b.add('plain', G.rbox(15.4, .12, .24, .03), { p: [0, 1.95, -5.32], c: GOLD, k: MET });
        const op = horseshoe(1.75, 2.5, 0); b.add('relief', wallWithHoles(5.6, 6.2, .3, [op]), { p: [0, 0, -5.15], c: 0xffffff, uv: 2.2 }); b.add('plain', moulding(op, .1, 0), { p: [0, 0, -4.98], c: GOLD, k: MET }); for (const q of [-1, 1]) b.add('plain', G.rbox(.14, 6.2, .36, .03), { p: [q * 2.84, 3.1, -5.1], c: GOLD, k: MET }); b.add('plain', G.rbox(5.8, .14, .36, .03), { p: [0, 6.2, -5.1], c: GOLD, k: MET });
        b.add('plain', G.plane(3.6, 5), { p: [0, 2.4, -5.36], c: 0x101c50, c2: 0x5878d0, k: [0, .16, 0, 0] });
        for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) { const x = -1.5 + i * .6, y = .4 + j * .6; if (Math.hypot(x, Math.max(0, y - 3)) > 1.8) continue; for (const a of [0, Math.PI / 4]) b.add('plain', G.tor(.22, .028, 4, 4), { p: [x, y, -5.2], r: [0, 0, a], c: 0x3a2418 }); b.add('plain', G.rbox(.4, .03, .04, .01), { p: [x + .3, y, -5.2], c: 0x3a2418 }); b.add('plain', G.rbox(.03, .4, .04, .01), { p: [x, y + .3, -5.2], c: 0x3a2418 }); }
        for (const q of [-1, 1]) { b.at([q * 5.05, 0, -4.7], null, 1, () => { b.add('plain', lathe([[.44, 0], [.44, .3], [.3, .42], [.26, .6], [.25, 4.2], [.36, 4.5], [.5, 4.9], [.5, 5.05], [0, 5.05]], 20), { c: 0xf0e6d8, ao: 1 }); b.add('plain', G.tor(.27, .04, 6, 20), { p: [0, 4.2, 0], r: [Math.PI / 2, 0, 0], c: GOLD, k: MET }); }); L.blobs.push({ x: q * 5.05, z: -4.6, rx: .9 }); clothBanner(b, q * 6.4, 6.4, -5.1, 1.6, 4.2, q < 0 ? 0x8a2430 : 0x1d4f88, GOLD); }
        [[-4.3, 5, -2.6, 1.25, 0xffa848], [4.3, 5, -2.6, 1.25, 0xffa848], [-6.2, 4.2, 0, 1, 0x58b4ff], [6.2, 4.2, 0, 1, 0xff8a48], [-2.9, 5.7, -4.2, .8, 0xffc870], [2.9, 5.7, -4.2, .8, 0xffc870]].forEach(l => brassLantern(b, L, [l[0], l[1], l[2]], l[3], l[4], 7.6 - l[1] - .6 * l[3]));
        g.add(rug(3.9, 5.2, ['#7a1f2a', '#d9a552', '#1d2c50', '#e8d8b4'], [0, .024, .6], Math.PI / 2));
        for (const [x, z, s, c] of [[-6.4, -3.6, 1.2, 0x1f5fa4], [-5.7, -2.9, .7, 0xb8602c], [6.4, -3.6, 1.1, 0x2a8a86], [5.7, -3, .75, 0xc8a070]]) jar(b, L, x, 0, z, s, c, GOLD);
        for (const [x, z, c] of [[-6.2, .6, 0xb8483c], [-6.5, 1.6, 0xd8983c], [6.3, .4, 0x2c7ca8]]) { b.add('cloth', G.sph(.5, 14, 10), { p: [x, .28, z], s: [1, .5, 1], c }); L.blobs.push({ x, z, rx: .8 }); }
        finishGroup(g, b, L, M, E, { dir: MOOD.bazaar.puzzle.keyDir, b: [-7.6, 7.6, -5.4, 8], o: .42, c: 0x080614, maxX: 7.3, maxY: 6.8 });
        const sh = shafts([{ a: [0, 4.6, -5], b: [.8, 0, 1.2], w0: 1.1, w1: 2.1, o: .3 }], 0x9ab8ff); g.add(sh); E.refs.shaft.push(sh); g.add(motes(isTouch ? 60 : 110, { c: 0xffc888, v: [.04, .07, .03], s: .7, box: [12, 6, 11] }));
      },
    ];
  }

  const RUGS = { dunes: ['#8a2f22', '#d9a552', '#1f3f74', '#ecd9b0'], jungle: ['#1d5a4a', '#d0a048', '#7a2f22', '#dfe0bc'], bazaar: ['#7a1f2a', '#d9a552', '#1d2c50', '#e8d8b4'] };
  // ---- camp / merchant / treasure dressing, tinted per region (built on first use)
  function dressing(E, kind) {
    if (E.dress[kind]) return E.dress[kind];
    const g = new THREE.Group(), b = new Bag(), L = newLists(), S = PAL[E.id], M = matsOf[E.id], r = rngOf(kind.length * 31 + E.id.length);
    if (kind === 'camp') {
      for (let i = 0; i < 10; i++) { const a = i * TAU / 10; b.add('wall', G.ico(.2, 1), { p: [-.4 + Math.cos(a) * .72, .1, -.4 + Math.sin(a) * .72], s: [1.1, .8, 1], r: [r() * 3, r() * 3, 0], c: 0xffffff, uv: .8 }); }
      for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + .3; b.add('plain', G.cyl(.06, .075, .95, 8), { p: [-.4 + Math.cos(a) * .2, .28, -.4 + Math.sin(a) * .2], r: [Math.sin(a) * .95, 0, -Math.cos(a) * .95], c: 0x4a3020, c2: 0x8a4a24 }); } b.add('plain', G.sph(.34, 12, 6), { p: [-.4, .06, -.4], s: [1, .4, 1], c: 0xff6a1a, k: [0, .9, 0, .5] });
      L.flames.push({ p: [-.4, .1, -.4], s: [1.15, 1.7] }, { p: [-.28, .1, -.34], s: [.8, 1.15] }, { p: [-.54, .1, -.3], s: [.7, 1.3] }); L.halos.push({ p: [-.4, .7, -.3], c: 0xff8a30, s: 6, f: 1, i: .42 }, { p: [-.4, .5, -.2], c: 0xffd9a0, s: 2.0, f: 1, i: .7 });
      // tent
      const tc = E.id === 'jungle' ? 0x5c7a58 : E.id === 'bazaar' ? 0x8a2c38 : 0xd8c0a0; const P = (x, y, z) => new THREE.Vector3(x, y, z); const tri = (a, c, d, k) => { const gg = new THREE.PlaneGeometry(1, 1, 8, 8), p = gg.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) + .5, v = p.getY(i) + .5; const e = a.clone().lerp(c, u).lerp(d.clone(), v); e.y -= Math.sin(u * Math.PI) * .1 * (1 - v) * 0 + Math.sin(v * Math.PI) * .16; p.setXYZ(i, e.x, e.y, e.z); } gg.computeVertexNormals(); b.add('cloth', gg, { c: k, uv: 1, k: [0, 0, .12, .8] }); };
      const ap = P(-3.3, 2.7, -3.2), q1 = P(-5.3, 0, -2), q2 = P(-3.6, 0, -1.6), q3 = P(-1.7, 0, -2.6), q4 = P(-2.2, 0, -4.8), q5 = P(-5, 0, -4.6); tri(q1, q2.clone().add(P(-.5, 0, 0)), ap, tc); tri(q3, q4, ap, tc); tri(q4, q5, ap, tc); tri(q5, q1, ap, tc); tri(q3.clone().add(P(-.5, 0, .3)), q3, ap, mixHex(tc, S.accent, .5)); b.add('plain', G.cyl(.04, .04, 3, 8), { p: [-3.3, 1.45, -3.2], c: 0x6a4a30 }); L.halos.push({ p: [-3.1, .8, -2.8], c: 0xffb060, s: 2.6, i: .5, f: .4 });
      b.add('plain', G.cyl(.22, .24, 1.8, 10), { p: [1.4, .22, -.9], r: [Math.PI / 2, 0, 1.2], c: 0x6a4a30, uv: .7 }); g.add(rug(1.4, 2.1, RUGS[E.id], [.9, .026, .95], 1.2));
      b.add('plain', G.rbox(.5, .5, .34, .1), { p: [1.9, .28, .1], r: [0, .5, 0], c: 0x7a5234 }); b.add('plain', G.cap(.12, .5, 4, 10), { p: [1.9, .62, .1], r: [0, .5, Math.PI / 2], c: 0xb89a6a }); b.add('plain', lathe([[0, 0], [.16, 0], [.2, .12], [.16, .26], [.08, .3], [0, .3]], 14), { p: [.35, .05, -.05], c: BRONZE, k: MET }); jar(b, L, 2.6, 0, -1.2, .6, 0xa8623a, GOLD);
      L.blobs.push({ x: -.4, z: -.4, rx: 1.2 }, { x: 1.4, z: -.9, rx: 1.1, rz: .7 }, { x: 1.9, z: .1, rx: .5 }, { x: -3.4, z: -3.2, rx: 2.6 });
    } else if (kind === 'merchant') {
      b.add('plain', G.rbox(3.8, .95, 1.1, .05), { p: [.2, .48, -1.2], c: 0x5a3a26, uv: 1 }); b.add('relief', G.rbox(3.4, .62, .06, .02), { p: [.2, .5, -.63], c: 0xffffff, uv: 1.4 }); b.add('plain', G.rbox(4, .08, 1.3, .03), { p: [.2, .98, -1.2], c: 0x7a5234 }); b.add('cloth', G.plane(1.5, 1.4, 6, 6), { p: [.2, 1.035, -1.15], r: [-Math.PI / 2, 0, 0], c: S.accent, k: [0, 0, 0, .8] });
      for (const q of [-1, 1]) for (const z of [-.5, -2.1]) b.add('plain', G.cyl(.055, .065, z > -1 ? 2.75 : 3.2, 8), { p: [.2 + q * 2, z > -1 ? 1.37 : 1.6, z], c: 0x6a4428 });
      const cs = [S.accent, 0xeadcc0, S.accent2, 0xeadcc0]; for (let i = 0; i < 12; i++) { b.add('cloth', G.plane(.36, 2.1, 1, 6), { p: [.2 - 1.98 + i * .36, 3.0, -1.25], r: [-Math.PI / 2 + .26, 0, 0], c: cs[i % 4], k: [0, 0, .12, .8] }); b.add('cloth', new THREE.CircleGeometry(.18, 10, Math.PI, Math.PI), { p: [.2 - 1.98 + i * .36, 2.74, -.24], s: [1, 1.7, 1], c: cs[i % 4], k: [0, 0, .3, .8] }); }
      b.add('plain', G.cyl(.018, .018, .7, 6), { p: [.2, 1.4, -1.2], c: GOLD, k: MET }); b.add('plain', G.cyl(.016, .016, .8, 6), { p: [.2, 1.72, -1.2], r: [0, 0, Math.PI / 2 - .1], c: GOLD, k: MET }); for (const q of [-1, 1]) { const y = 1.36 - q * .04; b.add('plain', lathe([[0, 0], [.12, .02], [.17, .07], [.16, .07], [0, .03]], 16), { p: [.2 + q * .38, y, -1.2], c: GOLD, k: MET }); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; b.add('plain', tube([[.2 + q * .38 + Math.cos(a) * .15, y + .07, -1.2 + Math.sin(a) * .15], [.2 + q * .38, y + .4, -1.2]], .005, 2, 3), { c: GOLD, k: MET }); } }
      for (let i = 0; i < 4; i++) { const x = -1.35 + i * .36; b.add('plain', lathe([[0, 0], [.12, 0], [.17, .1], [.155, .1], [0, .08]], 14), { p: [x, 1.02, -.85], c: BRONZE, k: MET }); b.add('plain', G.cone(.14, .16, 14), { p: [x, 1.17, -.85], c: [0xd8501c, 0xe8b030, 0x8a3020, 0x5a7a30][i] }); }
      jar(b, L, 1.35, 1.02, -1.4, .42, 0x1f5fa4, GOLD); jar(b, L, 1.75, 1.02, -1.1, .32, 0xb8602c, GOLD); b.add('plain', G.rbox(.42, .26, .3, .04), { p: [1.35, 1.15, -.85], c: 0x6a3a20 }); b.add('plain', G.rbox(.44, .05, .32, .02), { p: [1.35, 1.2, -.85], c: GOLD, k: MET });
      b.at([-1.2, 1.02, -1.45], null, .55, () => { b.add('plain', G.rbox(.5, .7, .06, .02), { p: [0, .4, 0], r: [-.15, 0, 0], c: GOLD, k: MET }); });
      brassLantern(b, L, [-1.5, 2.2, -.55], .6, S.glow, .35); brassLantern(b, L, [1.9, 2.15, -.55], .6, 0xffb050, .35); L.halos.push({ p: [.2, 1.8, -.9], c: 0xffb060, s: 4, i: .35, f: .3 });
      g.add(rug(2.2, 3.6, RUGS[E.id], [.2, .026, .95], Math.PI / 2));
      for (const [x, z, s, ry] of [[-2.7, -.4, .8, .3], [-2.9, -1.3, .9, -.2], [-2.75, -.8, .55, .7], [2.9, -.6, .75, .2]]) { const y = s === .55 ? .8 : 0; b.at([x, y, z], [0, ry, 0], s, () => { b.add('plain', G.rbox(1, 1, 1, .03), { p: [0, .5, 0], c: 0x7a5636, uv: 1 }); for (const k of [.1, .9]) b.add('plain', G.rbox(1.05, .12, 1.05, .02), { p: [0, k, 0], c: 0x4e3420 }); }); L.blobs.push({ x, z, y, rx: s * .8 }); }
      for (const [x, z, s, c] of [[3, .4, 1, 0xa8623a], [-2.2, .7, .75, 0x2a7a7c]]) jar(b, L, x, 0, z, s, c, GOLD); L.blobs.push({ x: .2, z: -1.2, rx: 2.7, rz: 1.2 });
    } else {
      b.add('relief', G.tbox(3.8, 2.8, 3.4, 2.4, .35, .04), { p: [0, 0, -.6], c: 0xffffff, uv: 3 }); b.add('relief', G.tbox(2.7, 1.9, 2.4, 1.6, .3, .04), { p: [0, .35, -.6], c: 0xffffff, uv: 3 }); b.add('plain', G.rbox(3.42, .05, 2.42, .02), { p: [0, .35, -.6], c: GOLD, k: MET }); L.blobs.push({ x: 0, z: -.5, rx: 2.7, rz: 2.1 });
      for (let i = 0; i < 70; i++) { const a = r() * TAU, d = .6 + r() * 1.1; b.add('plain', G.cyl(.07, .07, .018, 12), { p: [Math.cos(a) * d, .67 + r() * .03 - (d > 1.05 ? .3 : 0) - (d > 1.55 ? .35 : 0), -.5 + Math.sin(a) * d * .62], r: [r() * .5, 0, r() * .5], c: GOLD, k: MET }); }
      L.halos.push({ p: [0, 1.35, -.5], c: 0xffb850, s: 4.4, i: .4, f: .3 });
    }
    finishGroup(g, b, L, M, E); g.visible = false;
    if (kind === 'treasure') { const c = chest({}); own.length = Math.max(0, own.length - 1); c.position.set(0, .65, -.6); c.scale.setScalar(1.15); g.add(c); g.userData.chest = c; }
    return E.dress[kind] = g;
  }

  async function buildEnv(id) {
    if (envs[id] && envs[id].ready) return envs[id];
    if (envs[id]) return envs[id].promise;
    const E = envs[id] = { id, root: new THREE.Group(), anim: [], refs: { mist: [], shaft: [] }, dress: {}, ready: false, shots: cam0 };
    E.root.visible = false; scene.add(E.root);
    E.promise = (async () => {
      sharedTex(); const M = regionMats(id);
      for (const f of M._lazy || []) { f(); await wait(0); } delete M._lazy;
      for (const f of ({ dunes: buildDunes, jungle: buildJungle, bazaar: buildBazaar })[id](E, M)) { f(); await wait(0); }
      for (const m of ['title', 'map', 'battle', 'boss', 'puzzle']) E.shots = Object.assign({}, cam0, (SHOTS[id] || {}));
      E.ready = true; return E;
    })();
    return E.promise;
  }
  const SHOTS = { dunes: {}, jungle: {}, bazaar: {} };

  // ================================================================ guardians and beasts
  /* Eight parameterised bodies. Each is a handful of merged parts (drawn with one shared program)
     hung on pivots: `parts[name]` is a Group whose origin is the joint. Local space: feet at y=0,
     facing +z, roughly 2 units tall at scale 1. `top` = head height for the DOM hp bar.          */
  let stage = null, foes = null, fxRoot = null;
  const foeMap = new Map(), stageTicks = new Set();
  function carveTex() {
    return TX.carve || (TX.carve = surface({ size: 512, seed: 61, base: '#efece6', rough: .2, strength: 1.2, cavity: 1.6, mottle: .3, height(x, s, r) {
      x.fillStyle = x.strokeStyle = gray(84); const all = Object.keys(SIGNS); for (let j = 0; j < 4; j++) { x.lineWidth = 6; x.beginPath(); x.moveTo(0, j * s / 4 + 6); x.lineTo(s, j * s / 4 + 6); x.moveTo(0, j * s / 4 + 16); x.lineTo(s, j * s / 4 + 16); x.stroke(); if (j % 2) for (let i = 0; i < 6; i++) sign(x, all[(i * 5 + j * 3) % all.length], (i + .5) * s / 6, (j + .55) * s / 4, s / 6 * .66); else for (let i = 0; i < 8; i++) { x.save(); x.translate((i + .5) * s / 8, (j + .55) * s / 4); x.scale(s / 9, s / 9); x.lineWidth = .1; SIGNS.fret(x); x.restore(); } } } }));
  }
  function figure(look) {
    const t = carveTex(), mat = uber({ vc: true, map: t.map, normalMap: t.normalMap, rough: .58, rim: 1.15 }), root = new THREE.Group(), parts = {};
    const part = (name, parent, pivot, fn) => { const g = new THREE.Group(); g.position.set(...pivot); (parent ? parts[parent] : root).add(g); const b = new Bag(); fn(b); for (const k in b.b) { const m = new THREE.Mesh(b.geo(k), mat); g.add(m); } g.userData.r0 = g.rotation.clone(); g.userData.p0 = g.position.clone(); parts[name] = g; return g; };
    return { root, parts, part, mat, c1: look.c1, c2: look.c2, glow: look.glow, crest: !!look.crest };
  }
  const ST = [0, 0, 0, 1], SM = [0, 0, 0, .35], ME = [.95, 0, 0, .25], GL = [0, 1, 0, 0];
  const mirror = fn => { fn(-1); fn(1); };
  const BODY = {
    golem(f) {
      const { c1, c2, glow, part } = f, dk = mixHex(c1, 0x0c0a10, .55), A = (b, g, p, o) => b.add('m', g, Object.assign({ p, c: c1, k: ST, uv: 1.3 }, o || {}));
      part('legs', null, [0, 0, 0], b => { mirror(q => { A(b, G.tbox(.56, .66, .44, .5, .62, .1), [q * .36, 0, .02], { ao: .5 }); A(b, G.tbox(.4, .42, .5, .5, .46, .1), [q * .32, .6, 0]); A(b, G.rbox(.5, .1, .56, .04), [q * .35, .6, .02], { c: c2, k: ME }); }); A(b, G.rbox(.98, .36, .6, .1), [0, 1.06, 0]); A(b, G.tbox(.34, .1, .5, .12, .5, .1), [0, .68, .3], { c: c2, k: ME }); });
      part('torso', null, [0, 1.16, 0], b => { A(b, G.tbox(.8, .56, 1.44, .82, .98, .1), [0, 0, 0]); A(b, G.rbox(1.62, .34, .92, .12), [0, .98, -.04], { c: mixHex(c1, 0xffffff, .12) }); A(b, G.rbox(.9, .5, .16, .06), [0, .62, .4], { r: [-.12, 0, 0], c: dk }); A(b, G.tor(.2, .05, 6, 6), [0, .6, .5], { r: [-.12, 0, 0], c: c2, k: ME }); A(b, G.oct(.15, 0), [0, .6, .5], { s: [1, 1.2, .5], c: glow, k: GL });
        mirror(q => { A(b, G.rbox(.05, .5, .05, .015), [q * .42, .42, .43], { r: [-.12, 0, q * .5], c: glow, k: [0, .7, 0, 0] }); A(b, G.rbox(.3, .3, .1, .04), [q * .5, .7, .4], { r: [-.1, q * .2, 0] }); }); });
      part('head', 'torso', [0, 1.14, .16], b => { A(b, G.tbox(.46, .5, .58, .52, .5, .12), [0, 0, 0]); A(b, G.rbox(.62, .15, .2, .05), [0, .34, .22], { c: c2, k: ME }); A(b, G.rbox(.44, .12, .06, .02), [0, .22, .25], { c: 0x0a0808, k: SM }); mirror(q => A(b, G.rbox(.13, .055, .05, .015), [q * .12, .22, .285], { r: [0, 0, q * .16], c: glow, k: GL })); A(b, G.tbox(.3, .12, .4, .16, .16, .1), [0, 0, .24]);
        if (f.crest) for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 1.9; A(b, G.tbox(.1, .06, .03, .03, .5 - Math.abs(i - 3) * .06, .1), [Math.sin(a) * .28, .4 + Math.cos(a) * .1, 0], { r: [-.1, 0, -a * .9], c: c2, k: ME }); } });
      mirror(q => part(q < 0 ? 'armL' : 'armR', 'torso', [q * .92, .9, 0], b => { A(b, G.ico(.36, 1), [0, .02, 0], { s: [1, .9, .95], c: mixHex(c1, 0xffffff, .08) }); A(b, G.tor(.31, .05, 6, 20), [0, -.16, 0], { r: [Math.PI / 2, 0, 0], c: c2, k: ME }); A(b, G.tbox(.34, .36, .3, .3, .5, .1), [q * .06, -.6, .02]); A(b, G.tbox(.54, .56, .38, .42, .56, .12), [q * .1, -1.16, .1]); A(b, G.rbox(.58, .5, .6, .14), [q * .1, -1.3, .14], { c: dk }); A(b, G.rbox(.6, .08, .6, .03), [q * .1, -1.04, .13], { c: c2, k: ME }); for (let i = 0; i < 3; i++) A(b, G.rbox(.14, .2, .12, .04), [q * .1 + (i - 1) * .17, -1.44, .42]); }));
      f.top = 2.95; f.eye = [0, 2.5, .5]; f.idle = (t, p) => { const s = Math.sin(t * 1.4); p.torso.position.y = 1.16 + s * .025; p.torso.rotation.set(.04 + s * .015, Math.sin(t * .7) * .06, 0); p.head.rotation.y = Math.sin(t * .6 + 1) * .16; p.armL.rotation.set(-.1 + s * .06, 0, -.1); p.armR.rotation.set(-.1 - s * .06, 0, .1); }; f.atk = (u, p) => { p.armR.rotation.x = -2.5 * u; p.torso.rotation.y = -.35 * u; };
    },
    beetle(f) {
      const { c1, c2, glow, part } = f, dk = mixHex(c1, 0x05060c, .6), sheen = [.55, 0, 0, .25], A = (b, g, p, o) => b.add('m', g, Object.assign({ p, c: c1, k: sheen, uv: 1 }, o || {}));
      const cr = q => { const g = new THREE.SphereGeometry(.82, 20, 14, q > 0 ? 0 : Math.PI, Math.PI, 0, Math.PI * .56); g.rotateY(Math.PI / 2 * 0); return g; };
      part('body', null, [0, .62, 0], b => { A(b, G.sph(.62, 20, 12), [0, -.02, -.35], { s: [1.05, .55, 1.3], c: dk }); A(b, G.sph(.55, 22, 14), [0, .12, .5], { s: [1.18, .72, .72] }); A(b, G.tor(.5, .05, 6, 28), [0, .1, .4], { s: [1.22, .8, 1], c: c2, k: ME }); A(b, G.sph(.1, 10, 8), [0, .5, .54], { s: [1.4, .6, 1.8], c: glow, k: GL }); mirror(q => A(b, tube([[q * .12, .5, .5], [q * .36, .38, .66], [q * .5, .16, .72]], .022, 10, 5), [0, 0, 0], { c: glow, k: [0, .7, 0, 0] })); });
      part('head', 'body', [0, .02, .86], b => { A(b, G.sph(.3, 18, 12), [0, 0, .06], { s: [1.25, .75, 1] }); A(b, G.tbox(.62, .1, .42, .08, .22, .1), [0, .06, .24], { r: [1.1, 0, 0], c: c2, k: ME }); mirror(q => { A(b, G.sph(.085, 12, 8), [q * .27, .08, .2], { c: glow, k: GL }); A(b, taper([[q * .16, .05, .26], [q * .36, .22, .52], [q * .32, .56, .6], [q * .1, .74, .5]], u => .075 * (1 - u * .8), 14, 8), [0, 0, 0], { c: c2, k: ME }); A(b, taper([[q * .1, -.1, .3], [q * .2, -.14, .5], [q * .06, -.14, .6]], u => .04 * (1 - u * .6), 8, 6), [0, 0, 0], { c: dk }); });
        if (f.crest) { A(b, G.sph(.2, 18, 12), [0, .86, .46], { s: [1, 1, .45], c: glow, k: [.2, .4, 0, 0] }); A(b, G.tor(.23, .03, 6, 26), [0, .86, .46], { c: c2, k: ME }); } });
      mirror(q => part(q < 0 ? 'wingL' : 'wingR', 'body', [q * .06, .22, .22], b => { const g = lathe([[0, .52], [.2, .5], [.42, .38], [.56, .16], [.6, -.06]], 1); const s = new THREE.SphereGeometry(.68, 18, 14, q > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI, 0, Math.PI * .54); A(b, s, [0, -.12, -.62], { s: [.98, .86, 1.24] }); for (let i = 0; i < 3; i++) { const e = .16 + i * .17; A(b, tube([[q * e * .7, .44 - i * .05, -.02 - i * .03], [q * e * 1.05, .47 - i * .08, -.6], [q * e * .75, .24 - i * .07, -1.22]], .016, 14, 4), [0, 0, 0], { c: i === 1 ? glow : c2, k: i === 1 ? [0, .5, 0, 0] : ME }); } }));
      mirror(q => { for (let i = 0; i < 3; i++) part((q < 0 ? 'l' : 'r') + i, 'body', [q * .5, -.1, .55 - i * .5], b => { const z = [.35, .02, -.35][i]; A(b, taper([[0, 0, 0], [q * .42, .26, z * .5], [q * .62, .1, z * .9]], u => .1 - u * .035, 10, 8), [0, 0, 0], { c: dk }); A(b, taper([[q * .62, .12, z * .9], [q * .78, -.18, z * 1.1], [q * .86, -.52, z * 1.4]], u => .065 * (1 - u * .7), 10, 7), [0, 0, 0], { c: c2, k: ME }); A(b, G.sph(.085, 8, 6), [q * .62, .11, z * .9], { c: c2, k: ME }); }); });
      f.top = 1.75; f.eye = [0, .8, 1.2]; f.r0 = [-.2, -.42, 0]; f.idle = (t, p) => { p.body.position.y = .66 + Math.sin(t * 1.9) * .03; p.body.rotation.set(-.16 + Math.sin(t * 1.1) * .02, 0, 0); p.head.rotation.x = Math.sin(t * 1.6) * .1; const o = Math.max(0, Math.sin(t * .8)) ** 8 * .5; p.wingL.rotation.set(0, -o * .5, -o * .5); p.wingR.rotation.set(0, o * .5, o * .5); for (let i = 0; i < 3; i++) { p['l' + i].rotation.y = Math.sin(t * 2 + i * 2) * .06; p['r' + i].rotation.y = -Math.sin(t * 2 + i * 2 + 1) * .06; } }; f.atk = (u, p) => { p.wingL.rotation.set(-.3 * u, -.7 * u, -1.1 * u); p.wingR.rotation.set(-.3 * u, .7 * u, 1.1 * u); p.body.rotation.x = -.16 - .4 * u; };
    },
    serpent(f) {
      const { c1, c2, glow, part } = f, bel = mixHex(c1, 0xf0e0b0, .55), K = [.18, 0, 0, .45], A = (b, g, p, o) => b.add('m', g, Object.assign({ p, c: c1, k: K, uv: .8 }, o || {}));
      part('coil', null, [0, 0, 0], b => { const P = []; for (let i = 0; i <= 46; i++) { const u = i / 46, a = u * TAU * 2.35 + 1.2, r2 = lerp(.95, .34, u); P.push([Math.cos(a) * r2, .2 + u * .62, Math.sin(a) * r2 * .85 - .1]); } A(b, taper(P, u => u < .12 ? .02 + u * 1.5 : .2 + Math.sin(u * 3) * .03, 90, 12), [0, 0, 0], { ao: .5, fn: (x, y, z) => .82 + .3 * Math.sin(Math.atan2(z, x) * 26) * Math.sin(y * 30) }); for (let i = 6; i < 42; i += 5) { const q = P[i]; A(b, G.tor(.21, .022, 5, 18), q, { r: [0, -Math.atan2(q[2] + .1, q[0]), 0], c: c2, k: ME }); } });
      part('neck', null, [0, .7, -.12], b => { A(b, taper([[.24, 0, .1], [.1, .26, -.14], [0, .62, -.2], [0, 1.0, -.06], [0, 1.32, .12]], u => .22 - Math.sin(u * 3.1) * .03, 26, 14), [0, 0, 0]);
        // hood: a cupped shield behind the head
        const g = new THREE.SphereGeometry(1, 26, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const w = .66 * Math.pow(Math.max(0, 1 - y * y), .5) * (1 - y * .16); p.setXYZ(i, Math.sign(x) * Math.min(Math.abs(x), 1) * .66 * (1 - y * .18), y * .74, z * .1 - x * x * -.2 - .06); } g.computeVertexNormals(); A(b, g, [0, 1.02, -.12], {}); A(b, g, [0, 1.0, -.06], { s: [.78, .86, .8], c: bel, k: SM });
        for (let i = 0; i < 6; i++) A(b, G.rbox(.42 - Math.abs(i - 2.6) * .05, .045, .07, .02), [0, .6 + i * .125, .07 - Math.abs(i - 3) * .015], { c: c2, k: ME }); mirror(q => { A(b, G.tor(.12, .03, 6, 18), [q * .34, 1.12, .07], { s: [.8, 1.2, 1], r: [0, -q * .5, 0], c: c2, k: ME }); A(b, G.sph(.065, 10, 8), [q * .34, 1.12, .07], { s: [1, 1.3, .5], c: glow, k: GL }); }); });
      part('head', 'neck', [0, 1.38, .1], b => { A(b, G.sph(.27, 18, 14), [0, .06, .02], { s: [1, .74, 1.05] }); A(b, taper([[0, .08, .1], [0, .06, .36], [0, .02, .58]], u => .22 - u * .11, 10, 12), [0, 0, 0], { s: [1.1, .72, 1] }); mirror(q => { A(b, G.sph(.06, 10, 8), [q * .18, .13, .24], { s: [.7, 1, 1.2], c: glow, k: GL }); A(b, G.rbox(.1, .04, .28, .015), [q * .18, .2, .22], { r: [.15, q * .2, q * .3], c: c2, k: ME }); A(b, G.cone(.026, .2, 6), [q * .09, -.12, .48], { r: [Math.PI, 0, 0], c: 0xf4ecd8, k: SM }); });
        if (f.crest) { for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.1; A(b, G.tbox(.11, .03, .05, .02, .62 - Math.abs(i - 3) * .07, .1), [Math.sin(a) * .16, .2, -.14], { r: [-.45, 0, -a * .7], c: i % 2 ? c2 : glow, k: i % 2 ? ME : [0, .25, 0, .4] }); } } });
      part('jaw', 'head', [0, -.03, .08], b => { A(b, taper([[0, -.04, 0], [0, -.08, .28], [0, -.06, .46]], u => .16 - u * .09, 8, 10), [0, 0, 0], { s: [1.1, .5, 1], c: bel, k: SM }); A(b, tube([[0, -.03, .3], [0, -.02, .6], [.05, .04, .74]], .014, 8, 4), [0, 0, 0], { c: 0xc02838, k: SM }); });
      f.top = 2.55; f.eye = [0, 2.2, .35]; f.idle = (t, p) => { p.neck.rotation.set(Math.sin(t * 1.3) * .05, Math.sin(t * .8) * .16, Math.sin(t * 1.05) * .09); p.head.rotation.set(-Math.sin(t * 1.3) * .08, -Math.sin(t * .8) * .1, -Math.sin(t * 1.05) * .1); p.jaw.rotation.x = .12 + Math.max(0, Math.sin(t * .9)) ** 6 * .28; }; f.atk = (u, p) => { p.neck.rotation.x = .75 * u; p.head.rotation.x = -.7 * u; p.jaw.rotation.x = .85 * u; };
    },
    feline(f) {
      const { c1, c2, glow, part } = f, dk = mixHex(c1, 0x08060a, .45), K = [.12, 0, 0, .3], A = (b, g, p, o) => b.add('m', g, Object.assign({ p, c: c1, k: K, uv: .9 }, o || {}));
      part('body', null, [0, .98, 0], b => { A(b, taper([[0, -.02, -.85], [0, .06, -.5], [0, .0, 0], [0, .02, .42], [0, .06, .66]], u => .27 + Math.sin(u * Math.PI * 1.6 + .4) * .05 + u * .06, 22, 16), [0, 0, 0], { s: [1.05, 1.12, 1] }); mirror(q => { A(b, G.sph(.27, 14, 12), [q * .22, .06, .48], { s: [.72, 1.25, 1] }); A(b, G.sph(.28, 14, 12), [q * .22, -.02, -.66], { s: [.72, 1.2, 1.05] }); for (let i = 0; i < 4; i++) A(b, tube([[q * .06, .37 - Math.abs(i - 1) * .02, .22 - i * .24], [q * .24, .22, .18 - i * .24], [q * .33, -.02, .22 - i * .24]], .014, 8, 4), [0, 0, 0], { c: glow, k: [0, .55, 0, 0] }); }); A(b, G.tor(.3, .055, 8, 26), [0, .16, .66], { r: [.35, 0, 0], s: [1, 1.1, 1.2], c: c2, k: ME }); A(b, G.oct(.09, 0), [0, -.12, .8], { s: [1, 1.3, .6], c: glow, k: GL }); });
      part('head', 'body', [0, .28, .82], b => { A(b, taper([[0, -.18, -.2], [0, .02, .02]], () => .23, 4, 12), [0, 0, 0]); A(b, G.sph(.29, 20, 14), [0, .1, .1], { s: [1.02, .9, .95] }); A(b, G.tbox(.34, .3, .22, .16, .24, .14), [0, .02, .2], { r: [Math.PI / 2, 0, 0] }); A(b, G.rbox(.13, .07, .07, .03), [0, .1, .46], { c: 0x140c10, k: SM });
        mirror(q => { A(b, G.sph(.13, 12, 8), [q * .1, -.0, .34], { s: [.9, .75, .9], c: mixHex(c1, 0xffffff, .14) }); A(b, G.cone(.11, .3, 8), [q * .2, .38, .02], { r: [-.1, 0, -q * .28], s: [1, 1, .55] }); A(b, G.cone(.06, .2, 8), [q * .2, .37, .055], { r: [-.1, 0, -q * .28], s: [1, 1, .4], c: c2, k: ME }); A(b, G.sph(.052, 10, 8), [q * .14, .17, .31], { s: [1.4, .7, .6], r: [0, 0, q * .35], c: glow, k: GL }); A(b, G.rbox(.17, .035, .07, .012), [q * .14, .235, .31], { r: [0, 0, q * .3], c: dk }); A(b, G.cone(.024, .13, 6), [q * .07, -.1, .42], { r: [Math.PI, 0, 0], c: 0xf4ecd8, k: SM }); });
        A(b, G.tbox(.2, .05, .06, .03, .24, .1), [0, .26, .27], { r: [-.5, 0, 0], c: c2, k: ME }); if (f.crest) { for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.7; A(b, G.tbox(.13, .04, .05, .02, .5 - Math.abs(i - 4) * .03, .1), [Math.sin(a) * .26, .12 + Math.cos(a) * .2, -.06], { r: [-.2, 0, -a], c: i % 2 ? c2 : mixHex(glow, c1, .35), k: i % 2 ? ME : [0, .12, 0, .4] }); } } });
      part('jaw', 'head', [0, -.07, .16], b => { A(b, G.tbox(.2, .24, .15, .16, .1, .1), [0, -.08, .13]); });
      [['fl', -.22, .56], ['fr', .22, .56], ['bl', -.24, -.66], ['br', .24, -.66]].forEach(([n, x, z], i) => part(n, 'body', [x, -.12, z], b => { const h = i > 1; A(b, taper(h ? [[0, .05, 0], [0, -.28, .12], [0, -.5, -.12], [0, -.78, -.04]] : [[0, .05, 0], [0, -.35, -.04], [0, -.6, .02], [0, -.8, .04]], u => (h ? .17 : .145) - u * .075, 14, 10), [0, 0, 0]); A(b, G.sph(.12, 12, 8), [0, -.81, .08], { s: [.95, .55, 1.35], c: dk }); A(b, G.tor(.1, .028, 6, 18), [0, -.62, h ? -.09 : .02], { r: [Math.PI / 2, 0, 0], c: c2, k: ME }); }));
      part('tail', 'body', [0, .04, -.88], b => A(b, taper([[0, 0, 0], [0, -.2, -.3], [.06, .1, -.62], [.12, .52, -.6], [.06, .74, -.42]], u => .07 - u * .025, 22, 8), [0, 0, 0], { c2: c2 }));
      f.top = 2.05; f.eye = [0, 1.45, 1.25]; f.r0 = [0, -.62, 0]; f.idle = (t, p) => { const s = Math.sin(t * 1.7); p.body.position.y = .96 + s * .02; p.head.rotation.set(.1 + s * .04, .42 + Math.sin(t * .7) * .12, 0); p.tail.rotation.set(0, Math.sin(t * 1.2) * .35, 0); p.fl.rotation.x = -.12 + s * .02; p.fr.rotation.x = .16; p.bl.rotation.x = .12; p.br.rotation.x = -.14; p.jaw.rotation.x = Math.max(0, Math.sin(t * .8)) ** 8 * .3; }; f.atk = (u, p) => { p.body.rotation.x = -.42 * u; p.fl.rotation.x = -1.3 * u; p.fr.rotation.x = -.9 * u; p.jaw.rotation.x = .7 * u; };
    },
    wraith(f) {
      const { c1, c2, glow, part } = f, dk = mixHex(c1, 0x04040a, .6), CL = [0, 0, .75, .3], A = (b, g, p, o) => b.add('m', g, Object.assign({ p, c: c1, k: SM, uv: 1 }, o || {}));
      f.mat.side = THREE.DoubleSide;
      part('robe', null, [0, .1, 0], b => { const g = lathe([[.62, .06], [.52, .35], [.42, .8], [.36, 1.2], [.42, 1.5], [.3, 1.74], [.16, 1.84]], 40), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + Math.sin(a * 9) * .1 * smooth(1.5, .1, y) + Math.sin(a * 5 + 1) * .05; p.setXYZ(i, x * k, y < .1 ? y + Math.sin(a * 7) * .16 + Math.sin(a * 13) * .1 : y, z * k * .82); } g.computeVertexNormals(); A(b, g, [0, 0, 0], { c: dk, c2: c1, k: CL, sw: [1.5, 0] }); A(b, g, [0, .12, 0], { s: [.86, .9, .86], c: mixHex(glow, dk, .75), k: [0, .12, .8, 0], sw: [1.5, 0] });
        A(b, G.tor(.36, .045, 6, 30), [0, 1.24, 0], { r: [Math.PI / 2, 0, 0], s: [1.04, .86, 1], c: c2, k: ME }); mirror(q => A(b, G.tbox(.16, .03, .11, .03, .95, .1), [q * .1, .28, .36], { r: [-.13, 0, q * .02], c: c2, k: [.7, 0, 0, 1] })); A(b, G.oct(.1, 0), [0, 1.24, .34], { s: [1, 1.4, .6], c: glow, k: GL }); A(b, G.sph(.5, 20, 10), [0, 1.62, -.02], { s: [1.12, .42, .72], c: c1 }); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; A(b, G.tbox(.12, .02, .02, .02, .2, .1), [Math.cos(a) * .5, 1.56, Math.sin(a) * .34], { r: [Math.sin(a) * .3, -a, Math.PI - Math.cos(a) * .0], c: c2, k: ME }); } });
      part('head', 'robe', [0, 1.82, .02], b => { const g = new THREE.SphereGeometry(.36, 26, 18, 0, TAU, 0, Math.PI * .74), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z > .06) { const m = Math.hypot(x / .25, (y - .0) / .29); if (m < 1) z = -.12 - (1 - m) * .1; else z += .06; } if (y > .2) z -= (y - .2) * 1.1; p.setXYZ(i, x, y * 1.12, z); } g.computeVertexNormals(); A(b, g, [0, .14, 0], { c: c1, k: SM, fn: (x, y, z) => z < -.02 && z > -.36 && Math.abs(x) < .24 && y > -.1 && y < .4 ? 1 : 1 }); A(b, G.sph(.24, 16, 12), [0, .13, .02], { s: [1, 1.15, .7], c: 0x030308, k: [0, 0, 0, 0] }); mirror(q => A(b, G.sph(.05, 10, 8), [q * .1, .16, .185], { s: [1.35, .65, .5], r: [0, 0, q * .3], c: glow, k: GL }));
        if (f.crest) for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.4; A(b, G.oct(.09, 0), [Math.sin(a) * .5, .3 + Math.cos(a) * .42, -.1], { r: [0, 0, -a], s: [.55, 2.1 - Math.abs(i - 3) * .25, .4], c: i % 2 ? c2 : glow, k: i % 2 ? ME : [0, .6, 0, 0] }); } });
      mirror(q => part(q < 0 ? 'armL' : 'armR', 'robe', [q * .44, 1.56, 0], b => { A(b, taper([[0, 0, 0], [q * .26, -.2, .16], [q * .38, -.42, .46]], u => .13 + u * u * .15, 16, 14), [0, 0, 0], { c: c1, c2: dk, k: [0, 0, .25, .3] }); for (let i = 0; i < 4; i++) { const o = (i - 1.5) * .055; A(b, taper([[q * .38 + o, -.4, .5], [q * .4 + o * 1.5, -.42, .64], [q * .4 + o * 1.8, -.52, .76]], u => .022 * (1 - u * .6), 8, 5), [0, 0, 0], { c: c2, k: ME }); } A(b, G.tor(.1, .025, 6, 16), [q * .37, -.4, .48], { r: [.4, 0, 0], c: c2, k: ME }); }));
      part('orb', 'robe', [0, 1.1, .85], b => { A(b, G.ico(.13, 1), [0, 0, 0], { c: glow, k: GL }); A(b, G.tor(.24, .014, 5, 30), [0, 0, 0], { r: [1.2, .3, 0], c: c2, k: ME }); A(b, G.tor(.29, .012, 5, 30), [0, 0, 0], { r: [.4, .9, 0], c: c2, k: ME }); });
      f.top = 2.7; f.eye = [0, 2.1, .3]; f.floats = 1; f.idle = (t, p) => { p.robe.position.y = .3 + Math.sin(t * 1.2) * .09; p.robe.rotation.set(.06, Math.sin(t * .6) * .1, Math.sin(t * .9) * .03); p.head.rotation.set(.06, Math.sin(t * .8 + 1) * .18, 0); p.armL.rotation.set(Math.sin(t * 1.1) * .12, 0, 0); p.armR.rotation.set(Math.sin(t * 1.1 + 1.4) * .12, 0, 0); p.orb.rotation.set(t * .7, t * .9, 0); p.orb.position.y = 1.1 + Math.sin(t * 1.7) * .06; }; f.atk = (u, p) => { p.armL.rotation.x = -1.2 * u; p.armR.rotation.x = -1.2 * u; p.robe.rotation.x = .06 + .3 * u; p.orb.position.z = .85 + .9 * u; };
    },
    idol(f) {
      const { c1, c2, glow, part } = f, dk = mixHex(c1, 0x0a0a0c, .55), A = (b, g, p, o) => b.add('m', g, Object.assign({ p, c: c1, k: ST, uv: 1.1 }, o || {}));
      part('base', null, [0, 0, 0], b => { A(b, G.cyl(.62, .78, .3, 8), [0, .15, 0], { ao: .3 }); A(b, G.cyl(.66, .66, .07, 8), [0, .33, 0], { c: c2, k: ME }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + TAU / 16; A(b, G.rbox(.16, .1, .05, .02), [Math.cos(a) * .67, .16, Math.sin(a) * .67], { r: [0, Math.PI / 2 - a, 0], c: glow, k: [0, .5, 0, 0] }); } });
      part('mid', null, [0, .42, 0], b => { A(b, G.cyl(.56, .5, .52, 12), [0, .3, 0]); A(b, G.tor(.56, .05, 6, 12), [0, .56, 0], { r: [Math.PI / 2, 0, 0], c: c2, k: ME }); mirror(q => { A(b, G.rbox(.22, .5, .3, .07), [q * .55, .32, .16], { r: [0, 0, q * .1] }); A(b, G.rbox(.3, .16, .26, .06), [q * .34, .16, .46]); }); A(b, G.rbox(.5, .1, .1, .03), [0, .42, .5], { c: dk }); });
      part('head', null, [0, 1.12, 0], b => { A(b, G.tbox(1.02, .74, 1.22, .8, 1.02, .08), [0, 0, 0]); A(b, G.rbox(1.34, .2, .94, .06), [0, 1.05, 0], { c: c2, k: ME }); A(b, G.rbox(1.0, .28, .2, .06), [0, .8, .38]);
        mirror(q => { A(b, G.rbox(.36, .26, .1, .05), [q * .27, .58, .4], { c: 0x0a0808, k: SM }); A(b, G.sph(.095, 12, 8), [q * .27, .58, .43], { s: [1.25, .9, .6], c: glow, k: GL }); A(b, G.rbox(.4, .1, .16, .03), [q * .27, .74, .44], { r: [0, 0, q * .22], c: mixHex(c1, 0xffffff, .12) }); A(b, G.rbox(.16, .82, .34, .06), [q * .67, .46, .05], { c: dk }); A(b, G.cyl(.17, .17, .1, 18), [q * .69, .22, .26], { r: [Math.PI / 2, 0, 0], c: c2, k: ME }); A(b, G.sph(.07, 10, 8), [q * .69, .22, .32], { s: [1, 1, .4], c: glow, k: [0, .4, 0, 0] }); A(b, G.cone(.055, .22, 5), [q * .24, .13, .44], { r: [Math.PI, 0, 0], c: 0xe8e0cc, k: SM }); });
        A(b, G.tbox(.28, .24, .16, .14, .36, .1), [0, .36, .42]); A(b, G.rbox(.66, .2, .1, .04), [0, .17, .37], { c: glow, c2: mixHex(glow, 0x200804, .6), k: [0, .42, 0, 0] }); for (let i = 0; i < 6; i++) A(b, G.rbox(.075, .1, .07, .015), [-.25 + i * .1, .24, .42], { c: 0xe8e0cc, k: SM });
        const n = f.crest ? 11 : 5, sp = f.crest ? 2.5 : 1; for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * sp; A(b, G.tbox(.15, .06, .07, .04, (f.crest ? .72 : .4) - Math.abs(i - (n - 1) / 2) * .035, .1), [Math.sin(a) * (f.crest ? .72 : .5), .78 + Math.cos(a) * .42, -.12], { r: [0, 0, -a], c: [c2, mixHex(c1, 0xffffff, .1), glow][i % 3], k: i % 3 === 0 ? ME : i % 3 === 1 ? ST : [0, .3, 0, .4] }); } });
      part('orbit', null, [0, 1.25, 0], b => { for (let i = 0; i < 5; i++) { const a = i * TAU / 5; A(b, G.oct(.13, 0), [Math.cos(a) * 1.18, Math.sin(a * 2) * .16, Math.sin(a) * 1.18], { r: [a, a * 2, 0], s: [1, 1.5, 1], c: i % 2 ? c1 : glow, k: i % 2 ? ST : [0, .6, 0, 0] }); } });
      f.top = 2.75; f.eye = [0, 1.7, .6]; f.idle = (t, p) => { p.head.position.y = 1.16 + Math.sin(t * 1.3) * .045; p.head.rotation.set(0, Math.sin(t * .5) * .14, Math.sin(t * .7) * .015); p.mid.rotation.y = -Math.sin(t * .5) * .3; p.orbit.rotation.set(Math.sin(t * .4) * .14, t * .6, 0); }; f.atk = (u, p) => { p.head.rotation.x = .36 * u; p.head.position.y = 1.16 + .3 * u; p.orbit.scale.setScalar(1 + u * .35); };
    },
    automaton(f) {
      const { c1, c2, glow, part } = f, MB = [.88, 0, 0, .5], A = (b, g, p, o) => b.add('m', g, Object.assign({ p, c: c1, k: MB, uv: 1 }, o || {})), steel = { c: 0xe4ecf8, k: [.9, 0, 0, .1] };
      const gear = (b, p, r2, n, r, c) => { A(b, G.cyl(r2, r2, .07, 24), p, { r, c, k: ME }); const m = mat4(p, r, 1); for (let i = 0; i < n; i++) { const a = i * TAU / n; b.add('m', G.rbox(r2 * .26, .075, r2 * .3, .015), { m: m.clone().multiply(mat4([Math.cos(a) * r2 * 1.06, 0, Math.sin(a) * r2 * 1.06], [0, -a, 0], 1)), c, k: ME }); } A(b, G.cyl(r2 * .3, r2 * .3, .1, 12), p, { r, c: 0x2a2024, k: [.5, 0, 0, 0] }); };
      part('legs', null, [0, 0, 0], b => { mirror(q => { A(b, G.tbox(.26, .46, .2, .3, .16, .1), [q * .25, 0, .08], { c: c2 }); A(b, G.cyl(.085, .12, .42, 14), [q * .25, .36, 0]); A(b, G.sph(.13, 14, 10), [q * .25, .6, .01], { c: c2 }); A(b, G.cyl(.13, .09, .4, 14), [q * .24, .82, 0]); }); A(b, G.cyl(.34, .26, .2, 18), [0, 1.06, 0], { c: c2 }); for (let i = 0; i < 9; i++) { const a = i * TAU / 9; A(b, G.tbox(.2, .03, .25, .04, .44, .1), [Math.sin(a) * .38, .66, Math.cos(a) * .34], { r: [-Math.cos(a) * .16, a, 0], c: i % 2 ? c1 : mixHex(c1, 0x2a1008, .45) }); A(b, G.sph(.035, 8, 6), [Math.sin(a) * .41, .74, Math.cos(a) * .37], { c: c2 }); } });
      part('torso', null, [0, 1.14, 0], b => { A(b, lathe([[0, 0], [.22, 0], [.3, .1], [.44, .42], [.46, .66], [.34, .84], [.14, .9], [0, .9]], 28), [0, 0, 0], { s: [1.12, 1, .88] }); A(b, G.tor(.45, .035, 6, 32), [0, .56, 0], { r: [Math.PI / 2, 0, 0], s: [1.12, .88, 1], c: c2 }); A(b, G.cyl(.24, .24, .06, 24), [0, .46, .37], { r: [Math.PI / 2 - .08, 0, 0], c: 0x140c10, k: SM }); A(b, G.tor(.25, .035, 6, 28), [0, .46, .39], { r: [-.08, 0, 0], c: c2 }); A(b, G.sph(.09, 12, 8), [0, .46, .4], { s: [1, 1, .5], c: glow, k: GL }); for (let i = 0; i < 8; i++) A(b, G.sph(.024, 6, 5), [Math.cos(i * TAU / 8) * .32, .46 + Math.sin(i * TAU / 8) * .32, .36], { c: c2 }); });
      part('gear', 'torso', [0, .46, .4], b => { gear(b, [0, 0, 0], .15, 9, [Math.PI / 2, 0, 0], c2); });
      part('head', 'torso', [0, .92, 0], b => { A(b, G.cyl(.1, .13, .14, 12), [0, .04, 0], { c: 0x3a3038 }); A(b, G.sph(.25, 22, 14), [0, .28, 0], { s: [1, 1.08, 1] }); A(b, G.rbox(.4, .13, .12, .04), [0, .28, .18], { c: 0x140c10, k: SM }); A(b, G.sph(.06, 12, 8), [0, .28, .24], { s: [1.5, .8, .6], c: glow, k: GL }); A(b, lathe([[.27, .34], [.3, .4], [.3, .5], [.2, .66], [.07, .78], [.03, .88], [0, .9]], 22), [0, 0, 0], { c: c2 }); A(b, G.tor(.28, .03, 6, 28), [0, .37, 0], { r: [Math.PI / 2, 0, 0] }); mirror(q => A(b, G.tbox(.06, .2, .04, .12, .26, .1), [q * .25, .06, .04], { c: c2 })); if (f.crest) { for (let i = 0; i < 5; i++) A(b, taper([[0, .82, 0], [0, 1.02 + i * .03, -.06 - i * .04], [0, 1.0 - i * .07, -.26 - i * .06]], u => .05 * (1 - u * .8), 10, 6), [0, 0, 0], { c: glow, k: [0, .22, 0, 0] }); } });
      part('armL', 'torso', [-.6, .68, 0], b => { A(b, G.sph(.18, 16, 12), [0, 0, 0], { c: c2 }); A(b, G.cyl(.075, .09, .42, 12), [-.05, -.28, 0]); A(b, G.sph(.1, 12, 8), [-.06, -.52, 0], { c: c2 }); A(b, G.cyl(.1, .07, .36, 12), [-.05, -.68, .1], { r: [-.5, 0, 0] }); A(b, G.cyl(.42, .42, .07, 30), [-.1, -.78, .32], { r: [Math.PI / 2, 0, 0] }); A(b, G.tor(.41, .04, 6, 32), [-.1, -.78, .34], { c: c2 }); A(b, G.tor(.24, .02, 6, 28), [-.1, -.78, .37], { c: c2 }); A(b, G.sph(.1, 12, 8), [-.1, -.78, .36], { s: [1, 1, .6], c: c2 }); });
      part('armR', 'torso', [.6, .68, 0], b => { A(b, G.sph(.18, 16, 12), [0, 0, 0], { c: c2 }); A(b, G.cyl(.075, .09, .42, 12), [.05, -.28, 0]); A(b, G.sph(.1, 12, 8), [.06, -.52, 0], { c: c2 }); A(b, G.cyl(.1, .07, .36, 12), [.05, -.66, .14], { r: [-.8, 0, 0] }); A(b, G.sph(.09, 10, 8), [.05, -.76, .3], { c: 0x3a3038 });
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(.02, .5, .16, .86, .5, 1.12); sh.bezierCurveTo(.3, .82, .22, .5, .16, 0); sh.closePath(); A(b, extrude(sh, .025, .012, 14), [0, -.66, .34], { r: [.35, -.2, -.15], ...steel }); A(b, G.rbox(.34, .05, .1, .02), [.09, -.68, .33], { r: [.35, 0, -.1], c: c2 }); });
      f.top = 2.85; f.eye = [0, 2.35, .3]; f.r0 = [0, -.2, 0]; f.idle = (t, p) => { const k = Math.floor(t * 1.5), q = smooth(0, .25, t * 1.5 - k), tick = n => lerp(Math.sin(n * 2.4), Math.sin((n + 1) * 2.4), q); p.gear.rotation.z = -(k + q) * .7; p.torso.rotation.set(0, tick(k) * .06, 0); p.head.rotation.set(0, tick(k + 7) * .24, 0); p.armL.rotation.set(-.35 + tick(k + 3) * .04, .2, 0); p.armR.rotation.set(-.2 + tick(k + 5) * .06, 0, .12); }; f.atk = (u, p) => { p.armR.rotation.set(-2.4 * u, 0, .3); p.torso.rotation.y = -.5 * u; };
    },
    bird(f) {
      const { c1, c2, glow, part } = f, K = [.15, 0, 0, .3], dk = mixHex(c1, 0x06060c, .5), A = (b, g, p, o) => b.add('m', g, Object.assign({ p, c: c1, k: K, uv: .7 }, o || {}));
      part('body', null, [0, 1.35, 0], b => { A(b, taper([[0, -.55, -.32], [0, -.25, -.06], [0, .1, .06], [0, .42, .04]], u => .1 + Math.sin(Math.min(1, u * 1.12 + .1) * Math.PI) * .24, 22, 16), [0, 0, 0], { s: [1, 1, .92] }); for (let j = 0; j < 6; j++) for (let i = 0; i < 7; i++) { const a = (i - 3 + (j % 2) * .5) * .3, y = -.42 + j * .125, u = clamp((y + .55) / .97, 0, 1), rr2 = (.1 + Math.sin(Math.min(1, u * 1.12 + .1) * Math.PI) * .24) * .98, cz = lerp(-.3, .05, smooth(0, .75, u)) * .92; A(b, G.tbox(.04, .02, .15, .03, .19, .14), [Math.sin(a) * rr2, y, cz + Math.cos(a) * rr2], { r: [.1 - (y < -.2 ? .35 : 0), a, 0], c: j > 3 ? (i % 2 ? c2 : mixHex(c1, 0xffffff, .1)) : mixHex(c1, 0xf4e4c0, .22 + (j % 2) * .16), k: j > 3 && i % 2 ? ME : K }); } A(b, G.tor(.24, .05, 6, 26), [0, .36, .05], { r: [Math.PI / 2 - .1, 0, 0], c: c2, k: ME });
        for (let i = 0; i < 5; i++) { const a = (i - 2) * .2; A(b, G.tbox(.05, .02, .17, .03, .75, .1), [Math.sin(a) * .12, -.45, -.36], { r: [Math.PI - .55, 0, a], c: i % 2 ? dk : c1 }); A(b, G.rbox(.15, .05, .04, .012), [Math.sin(a) * .5, -1.0, -.72], { r: [Math.PI - .55, 0, a], c: c2, k: ME }); }
        mirror(q => { A(b, taper([[q * .14, -.42, .02], [q * .17, -.68, .1], [q * .16, -.84, .06]], u => .1 - u * .06, 8, 8), [0, 0, 0]); for (let i = 0; i < 3; i++) A(b, taper([[q * .16, -.84, .06], [q * .16 + (i - 1) * .08, -.9, .2], [q * .16 + (i - 1) * .1, -1.0, .24]], u => .03 * (1 - u * .7), 6, 5), [0, 0, 0], { c: c2, k: ME }); }); });
      part('head', 'body', [0, .5, .06], b => { A(b, G.sph(.21, 20, 14), [0, .1, .04], { s: [1, 1.02, 1.08] }); const bk = taper([[0, .1, .2], [0, .1, .36], [0, .0, .46], [0, -.1, .44]], u => .09 * (1 - u * .85), 12, 8); A(b, bk, [0, 0, 0], { c: c2, k: ME }); mirror(q => { A(b, G.sph(.048, 10, 8), [q * .135, .14, .17], { s: [.7, 1, 1], c: glow, k: GL }); A(b, G.rbox(.05, .03, .2, .01), [q * .14, .2, .16], { r: [.25, q * .25, 0], c: dk }); A(b, tube([[q * .15, .08, .18], [q * .18, -.02, .13], [q * .16, -.12, .16]], .02, 8, 5), [0, 0, 0], { c: dk }); }); if (f.crest) { A(b, G.sph(.2, 20, 12), [0, .5, .02], { s: [1, 1, .4], c: glow, k: [.2, .42, 0, 0] }); A(b, G.tor(.23, .032, 6, 28), [0, .5, .02], { c: c2, k: ME }); } else for (let i = 0; i < 4; i++) A(b, taper([[0, .24, -.08], [0, .4 + i * .04, -.2], [0, .42 + i * .08, -.36 - i * .02]], u => .04 * (1 - u * .8), 8, 5), [(i - 1.5) * .05, 0, 0], { c: c2, k: ME }); });
      mirror(q => part(q < 0 ? 'wingL' : 'wingR', 'body', [q * .24, .2, -.04], b => { A(b, taper([[0, 0, 0], [q * .4, .22, -.02], [q * .85, .3, -.06], [q * 1.2, .16, -.1]], u => .085 * (1 - u * .55), 16, 8), [0, 0, 0], { c: c2, k: ME }); for (let i = 0; i < 11; i++) { const u = i / 10, x = q * (.1 + u * 1.12), y = .04 + Math.sin(u * 2.6) * .24, l = .5 + u * .55, a = q * (.1 + u * .85); for (const [z, k, c] of [[-.05, 1, i % 2 ? c1 : dk], [-.005, .58, i % 2 ? mixHex(c1, 0xffffff, .2) : c2], [.03, .3, c2]]) A(b, G.tbox(.13, .02, .1, .012, l * k, .12), [x, y, z - u * .05], { r: [Math.PI, 0, -a], c, k: c === c2 ? [.8, 0, 0, .2] : K }); if (i > 6) A(b, G.rbox(.09, .06, .03, .01), [x + Math.sin(a) * l * .92, y - Math.cos(a) * l * .92, -.03 - u * .05], { r: [0, 0, a], c: glow, k: [0, .5, 0, 0] }); } }));
      f.top = 2.5; f.eye = [0, 2, .4]; f.floats = 1; f.idle = (t, p) => { const w = Math.sin(t * 2.6); p.body.position.y = 1.42 + Math.sin(t * 2.6 + 2.4) * .08; p.body.rotation.set(-.1, Math.sin(t * .7) * .1, 0); p.wingL.rotation.set(0, .25 + w * .12, .1 + w * .3); p.wingR.rotation.set(0, -.25 - w * .12, -.1 - w * .3); p.head.rotation.set(.1, Math.sin(t * .9) * .22, 0); }; f.atk = (u, p) => { p.body.rotation.x = .55 * u; p.wingL.rotation.z = .9 * u; p.wingR.rotation.z = -.9 * u; };
    },
  };

  const SLOTS = { 1: [[0, -.9]], 2: [[-1.75, -1.1], [1.75, -.7]], 3: [[-3.2, -.9], [0, -1.5], [3.2, -.9]] };
  function spawnEnemies(list) {
    if (!inited) return; dropFoes(); list = (list || []).slice(0, 3); const sl = SLOTS[list.length] || [];
    list.forEach((e, i) => {
      const L = Object.assign({ kind: 'golem', scale: 1, c1: '#8a7a60', c2: '#d9a544', glow: '#ffb050' }, e.look || {}), f = figure(L); (BODY[L.kind] || BODY.golem)(f);
      const boss = list.length === 1 && mode === 'boss', s0 = clamp(+L.scale || 1, .5, 2.6) * (list.length === 3 ? 1.12 : 1.28) * (boss && (+L.scale || 1) < 1.3 ? 1.35 : 1)
      const s = Math.min(s0, (boss ? 5.0 : list.length > 1 ? 3.55 : 4.1) / f.top);
      const g = new THREE.Group(); g.add(f.root); g.scale.setScalar(s); g.position.set(sl[i][0], 0, boss ? -2.3 : sl[i][1]); if (f.r0) f.root.rotation.set(0, f.r0[1] * (sl[i][0] > .5 ? 1 : sl[i][0] < -.5 ? -.6 : 1), 0); else f.root.rotation.y = -sl[i][0] * .07;
      const bl = blob(1.0, .9, .95); g.add(bl); const eye = glowSprite(L.glow, .9); eye.position.set(...f.eye); eye.material.opacity = .4; f.root.add(eye);
      foes.add(g); const F = { uid: e.uid, f, g, s, home: g.position.clone(), yaw: f.root.rotation.y, eye, bl, L, t0: Math.random() * 20, lunge: 0, rec: 0, atk: 0, tele: 0, stun: 0, ask: 0, dead: false, dis: 0, wake: 1, spd: 1 }; foeMap.set(e.uid, F);
      f.mat.userData.u.uDisCol.value.set(L.glow); F.dis = 1; tweenRaw(F, { dis: 0 }, 900 + i * 160, 'out', 'foe'); g.position.z -= 1.6; tweenRaw(g, { 'position.z': F.home.z }, 850 + i * 140, 'outCubic', 'foe');
      for (let k = 0; k < 14; k++) { const a = Math.random() * TAU; emit(F.home.x + Math.cos(a) * .7 * s, .1, F.home.z + Math.sin(a) * .6, Math.cos(a) * .7, rnd(.2, 1), Math.sin(a) * .5, rnd(.6, 1.2), rnd(1, 2), lin(L.glow).map(v => v * .5), .4, 1); }
    });
  }
  function dropFoes() { for (const F of foeMap.values()) killFoe(F); foeMap.clear(); for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].scope === 'foe') tweens.splice(i, 1)[0].done(); }
  function killFoe(F) { foes.remove(F.g); F.g.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); }); F.f.mat.dispose(); F.eye.material.dispose(); F.gone = true; }
  function stepFoes(dt) {
    if (!foes || !foes.visible) return;
    for (const F of foeMap.values()) {
      const t = (F.ft = (F.ft || F.t0) + dt * F.spd * (F.stun > 0 ? .12 : 1) * F.wake), p = F.f.parts, u = F.f.mat.userData.u; F.f.idle(t, p); if (F.atk > .001) F.f.atk(F.atk, p); if (F.stun > 0) { F.stun -= dt; }
      const st = F.stun > 0 ? 1 : 0; F.sag = lerp(F.sag || 0, st, Math.min(1, dt * 5));
      F.f.root.position.set(Math.sin(T * 50) * F.rec * .06, -F.sink || 0, F.lunge * 1.7 - F.rec * .35 + F.ask * .7); F.f.root.rotation.set(F.lunge * .16 - F.rec * .22 + F.sag * .16 + F.ask * .1, F.yaw * (1 - F.ask * .8), F.sag * .1);
      const pulse = .85 + Math.sin(T * 3 + F.t0) * .15; u.uDis.value = F.dis; u.uGl.value = F.eyeOff !== undefined ? F.eyeOff * (pulse + F.tele * .5) : (pulse + F.tele * .8 + F.ask * .6) * (1 - F.sag * .75); F.eye.material.opacity = clamp((.22 + F.tele * .55 + F.ask * .4) * (1 - F.dis) * (F.eyeOff === undefined ? 1 : F.eyeOff) * (1 - F.sag * .8), 0, 1); if (!composer) F.eye.material.opacity = Math.min(1, F.eye.material.opacity * 2.2); F.eye.scale.setScalar((composer ? 0 : .5) + .8 + F.tele * 1.3 + F.ask * .8);
      F.bl.scale.setScalar(F.f.floats ? .8 : 1); F.bl.visible = F.dis < .6; F.bl.position.y = .005;
    }
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const mid = F => V(F.g.position.x, F.f.top * F.s * .5, F.g.position.z + .4);
  let shieldG = null;
  function enemyFx(uid, name, data) {
    const F = foeMap.get(uid); if (!F || !alive) return Promise.resolve(); data = data || {}; const u = F.f.mat.userData.u, tw = (o, to, ms, e) => tweenRaw(o, to, ms, e, 'foe'), c = mid(F);
    const ringUp = (hex, down) => { const cc = lin(hex); for (let i = 0; i < 34; i++) { const a = i / 34 * TAU; emit(F.g.position.x + Math.cos(a) * .9 * F.s, down ? 2.2 * F.s : .1, F.g.position.z + Math.sin(a) * .7 * F.s, 0, (down ? -1 : 1) * rnd(1.2, 2.2), 0, rnd(.7, 1.1), rnd(.7, 1.3), cc.map(v => v * 1.6), 0, .4); } };
    switch (name) {
      case 'hit': { const hv = !!data.heavy || (data.dmg || 0) >= 12; u.uFlashCol.value.set(hv ? 0xfff0d0 : 0xffffff); u.uFlash.value = hv ? .95 : .75; tw(u, { 'uFlash.value': 0 }, hv ? 260 : 180, 'out'); F.rec = hv ? 1.5 : .85; tw(F, { rec: 0 }, hv ? 480 : 320, 'outCubic'); burst(c, 0xffd8a0, hv ? 40 : 20, { speed: hv ? 5 : 3.4, spread: .25, life: .6, size: hv ? 1 : .7, grav: 5 }); burst(c, F.L.c1, hv ? 26 : 10, { speed: 2.6, spread: .4, life: .9, size: 1.2, grav: 4, gain: .7 }); cam.shake = Math.max(cam.shake, hv ? .75 : .28); lights.pop.color.set(0xffe0b0); lights.pop.position.copy(c).add(V(0, .4, 1)); lights.pop.intensity = hv ? 60 : 26; return tw({ a: 0 }, { a: 1 }, 300); }
      case 'block': { const m = shield(); m.position.copy(c).add(V(0, .1, .5 * F.s)); m.scale.setScalar(1.15 * F.s); m.visible = true; const q = m.material.uniforms; q.uCol.value.set(data.color || 0x8fc4ff); q.uA.value = 1; tw(q, { 'uA.value': 0 }, 700, 'in').then(() => { m.visible = false; }); burst(c, 0xa8d0ff, 14, { speed: 2.4, spread: .6, life: .5 }); return tw({ a: 0 }, { a: 1 }, 400); }
      case 'attack': { tw(F, { tele: 1, atk: .55, lunge: -.22 }, 260, 'out').then(() => tw(F, { lunge: 1, atk: 1 }, 130, 'in')).then(() => { cam.shake = Math.max(cam.shake, .35); burst(V(F.g.position.x * .6, 1.2, F.g.position.z + 2.2), F.L.glow, 18, { speed: 3, life: .5 }); return tw(F, { lunge: 0, atk: 0, tele: 0 }, 480, 'inOut'); }); return tw({ a: 0 }, { a: 1 }, 400); }   // resolves on contact
      case 'telegraph': return tw(F, { tele: data.on === false ? 0 : 1 }, 400);
      case 'buff': ringUp(data.color || 0xffb040); tw(F, { tele: 1 }, 250).then(() => tw(F, { tele: 0 }, 600)); return tw({ a: 0 }, { a: 1 }, 500);
      case 'debuff': ringUp(data.color || 0xa060ff, true); F.rec = .5; tw(F, { rec: 0 }, 500); return tw({ a: 0 }, { a: 1 }, 500);
      case 'burn': for (let i = 0; i < 40; i++) later(i * 14, () => { if (!F.gone) emit(F.g.position.x + rnd(-.6, .6) * F.s, rnd(.1, 1.5) * F.s, F.g.position.z + rnd(0, .7), rnd(-.2, .2), rnd(1, 2.4), rnd(0, .3), rnd(.4, .9), rnd(1, 2.2), Math.random() < .4 ? [2.4, 1.3, .4] : [2, .5, .08], -.8, .8); }, 'foe'); u.uFlashCol.value.set(0xff6a18); u.uFlash.value = .4; tw(u, { 'uFlash.value': 0 }, 600); return tw({ a: 0 }, { a: 1 }, 550);
      case 'stun': F.stun = data.sec || 3; burst(V(c.x, F.f.top * F.s, c.z), 0xffe8a0, 26, { speed: 1.8, life: 1.1, grav: .2 }); return tw({ a: 0 }, { a: 1 }, 500);
      case 'unstun': F.stun = 0; return Promise.resolve();
      case 'ask': return tw(F, { ask: data.on === false ? 0 : 1 }, 700, 'inOut');
      case 'die': { if (F.dead) return Promise.resolve(); F.dead = true; F.ask = 0; const ms = data.ms || 1250, gl = lin(F.L.glow), st = lin(F.L.c1); u.uFlash.value = .9; tw(u, { 'uFlash.value': 0 }, 240); F.rec = 1.4; tw(F, { rec: .25 }, 500); cam.shake = Math.max(cam.shake, .6); lights.pop.color.set(F.L.glow); lights.pop.position.copy(c).add(V(0, .3, 1)); lights.pop.intensity = 70;
        for (let i = 0; i < (isTouch ? 90 : 170); i++) later(i / 170 * ms * .8, () => { if (F.gone) return; const y = lerp(F.f.top, 0, Math.random()) * F.s, g = Math.random() < .3; emit(F.g.position.x + rnd(-.7, .7) * F.s, y, F.g.position.z + rnd(-.3, .6), rnd(-.5, .9), rnd(-.2, 1), rnd(-.1, .7), rnd(.7, 1.7), g ? rnd(.6, 1.2) : rnd(1.2, 2.6), g ? gl.map(v => v * 2) : st.map(v => v * .5), g ? -.3 : .9, .9); }, 'foe');
        tw(F, { sink: .25 * F.s }, ms, 'in'); return tw(F, { dis: 1 }, ms, 'in').then(() => { if (!F.gone) { killFoe(F); foeMap.delete(uid); } }); }
    }
    return Promise.resolve();
  }
  function shield() {
    if (shieldG) return shieldG; const m = shader({ add: true, side: THREE.DoubleSide, u: { uCol: { value: new THREE.Color(0x8fc4ff) }, uA: { value: 0 } }, v: `varying vec2 vU; varying float vF; void main(){ vU = position.xy; vec3 n = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vF = 1. - abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
      f: `varying vec2 vU; varying float vF; uniform vec3 uCol; uniform float uA; void main(){ vec2 p = vU * 6.; vec2 r = vec2(1., 1.732), h = r * .5; vec2 a = mod(p, r) - h, b = mod(p - h, r) - h; vec2 g = dot(a, a) < dot(b, b) ? a : b; float e = max(abs(g.x), dot(abs(g), normalize(r))); float l = smoothstep(.4, .5, e); float w = smoothstep(.25, 0., abs(length(vU) - (1. - uA) * 1.4)); gl_FragColor = vec4(rlGrade(uCol * (l * .55 + pow(vF, 2.) * 1.2 + w * 1.2 + .06) * uA * 1.3), 1.); ${OUT} }` });
    const g = new THREE.SphereGeometry(1, 28, 18, 0, Math.PI); shieldG = new THREE.Mesh(g, m); shieldG.renderOrder = 8; shieldG.visible = false; foes.add(shieldG); return shieldG;
  }
  function playerFx(name, data) {
    if (!alive || !inited) return Promise.resolve(); data = data || {}; const front = (x, y, d) => { const v = V(x, y, -d); return v.applyMatrix4(camera.matrixWorld); }, tw = (o, to, ms, e) => tweenRaw(o, to, ms, e, 'core');
    switch (name) {
      case 'hit': { const d = data.dmg || 6; cam.shake = Math.max(cam.shake, clamp(.35 + d * .05, .4, 1.3)); for (let i = 0; i < 26; i++) { const p = front(rnd(-1.4, 1.4), rnd(-.9, .9), 2.4); emit(p.x, p.y, p.z, rnd(-1, 1), rnd(-.5, 1), rnd(.5, 2), rnd(.3, .7), rnd(.3, .8), [1.8, .3, .12], 2, 1); } lights.pop.color.set(0xff4020); lights.pop.position.copy(front(0, 0, 3)); lights.pop.intensity = 30; return tw({ a: 0 }, { a: 1 }, 300); }
      case 'block': for (let i = 0; i < 46; i++) { const a = i / 46 * TAU, p = front(Math.cos(a) * 1.7, Math.sin(a) * 1.05, 3); emit(p.x, p.y, p.z, 0, .15, 0, rnd(.4, .8), rnd(.5, 1), [.5, 1, 1.9], 0, 1); } return tw({ a: 0 }, { a: 1 }, 300);
      case 'heal': for (let i = 0; i < 46; i++) { const p = front(rnd(-1.7, 1.7), rnd(-1.4, .1), rnd(2.6, 3.6)); emit(p.x, p.y, p.z, rnd(-.1, .1), rnd(.5, 1.3), 0, rnd(.8, 1.5), rnd(.5, 1.1), Math.random() < .5 ? [.5, 1.7, .8] : [1.6, 1.4, .6], -.2, .5); } return tw({ a: 0 }, { a: 1 }, 500);
      case 'burn': for (let i = 0; i < 40; i++) { const p = front(rnd(-1.8, 1.8), rnd(-1.4, -.6), rnd(2.4, 3.2)); emit(p.x, p.y, p.z, rnd(-.2, .2), rnd(.8, 2), 0, rnd(.5, 1.1), rnd(.6, 1.4), [2, .6, .1], -.4, .5); } return tw({ a: 0 }, { a: 1 }, 400);
      case 'cast': { const col = { attack: 0xffb060, guard: 0x78b8ff, skill: 0x80ffc8, power: 0xd890ff }[data.kind] || 0xffd080, F = data.uid !== undefined ? foeMap.get(data.uid) : null, tgt = data.all ? V(0, 1.3, -.6) : F ? mid(F) : front(0, .25, 4), c = lin(col).map(v => v * 2.2), s = front(rnd(-.4, .4), -.85, 2.6), side = Math.random() < .5 ? -1 : 1;
        const o = { u: 0 }, tick = () => { for (let k = 0; k < 4; k++) { const u = clamp(o.u - k * .012, 0, 1), w = Math.sin(u * Math.PI); const x = lerp(s.x, tgt.x, u) + side * w * .7, y = lerp(s.y, tgt.y, u) + w * .5, z = lerp(s.z, tgt.z, u); emit(x + rnd(-.05, .05), y + rnd(-.05, .05), z, rnd(-.25, .25), rnd(-.2, .3), rnd(-.2, .2), rnd(.25, .5), rnd(.7, 1.5), c, 0, 1); } lights.pop.color.set(col); lights.pop.position.set(lerp(s.x, tgt.x, o.u), lerp(s.y, tgt.y, o.u) + .3, lerp(s.z, tgt.z, o.u) + .5); lights.pop.intensity = Math.max(lights.pop.intensity, 14); };
        frameFns.add(tick); return tw(o, { u: 1 }, F || data.all ? 340 : 260, 'in').then(() => { frameFns.delete(tick); burst(tgt, col, F || data.all ? 30 : 16, { speed: 3.4, life: .55, grav: .6 }); }); }
    }
    return Promise.resolve();
  }
  function enemyScreenPos(uid) {
    const F = foeMap.get(uid); if (!F || !alive || !foes.visible) return null; const a = toScreen(F.g.position), b = toScreen(V(F.g.position.x, F.f.top * F.s, F.g.position.z)); return { x: b.x, y: a.y, top: b.y };
  }
  function toScreen(v) { const p = V(v.x, v.y, v.z).project(camera); return { x: (p.x * .5 + .5) * W, y: (-p.y * .5 + .5) * H }; }
  function pickEnemy(cx, cy) {
    if (!alive || !foes.visible || !foeMap.size) return null; const r = host.getBoundingClientRect(), x = cx - r.left, y = cy - r.top; let best = null, bd = 1e9;
    for (const [uid, F] of foeMap) { if (F.dead) continue; const s = enemyScreenPos(uid), h = Math.max(40, s.y - s.top), w = h * .55, my = (s.y + s.top) / 2, dx = Math.abs(x - s.x) / w, dy = Math.abs(y - my) / (h * .62); if (dx < 1 && dy < 1 && dx + dy < bd) { bd = dx + dy; best = uid; } }
    return best;
  }

  // ================================================================ the puzzle toolbox
  /* KIT PROPS — every builder returns a THREE.Object3D standing on y=0 and facing +z (towards the
     player) unless it says otherwise. Add it to kit.stage; clearStage() removes and frees it.
     Sizes are world units (w × h × d). Common to ALL props:
       userData.glow(v, ms?)   ease the inlay / rune light, 0 dark … 1 resting … 2.5 blazing
       userData.kind           the builder's name
     Give kit.onPick the root object: hits on any child count.

     pedestal({h=.9, r=.55})   Ø1.1 × .9. Round drum, gold bands. userData.top = h (put things here).
     lantern({color, chain=1.4, s=1})   hangs: ORIGIN = CENTRE OF THE LANTERN BODY, body Ø.95 × 1.75,
                               chain goes up `chain`. color: red blue green gold white purple.
                               Starts unlit. userData.setLit(0..1, ms?), userData.lit, userData.halo.
                               Swing it with rotation.z (pivot is the body centre).
     statue({animal})          .9 × ~1.7 × .9 incl. plinth (.5 high). animal: cat bird snake monkey
                               turtle. userData.body = the animal (rotate / lift it), userData.top.
     tablet({text, sub?, w=1.5, h=1.05, icon?})   upright slab .16 thick, origin bottom centre.
                               icon: fn(ctx) draws a gold glyph in a unit box centred on 0,0 (y down).
                               userData.setText(text, sub?), userData.face = the inlay mesh.
     crystal({color, text?})   Ø.8 × 1.75. Cluster on a claw stand; the point a beam should hit is
                               y = 1.0 (userData.beamY). text = small plate under it.
                               userData.gem = the crystal (spins by itself), userData.glow lights it.
     mirror({ry=0})            .95 × 1.5. Disc on a fork. userData.pivot.rotation.y turns the glass,
                               glass normal = pivot +z, glass centre y = 1.0 (userData.beamY).
                               userData.turn(angle, ms?) eases to an absolute angle.
     plate({text, w=2, d=1.3}) floor plate, TOP FACE AT y=0 (.22 thick, goes down).
                               userData.set('idle'|'ok'|'bad'), userData.press(ms?),
                               userData.crumble() -> Promise (falls into the pit, hides itself).
     altar()                   2.4 × 1.0 × 1.2. userData.top = 1.0, userData.slot = Object3D on the top centre.
     ring({symbols, r=1.75, w=.48, label?})   flat stone dial, centre at the origin, facing +z, .14 thick.
                               r = outer radius, w = band width; nest r 1.75 / 1.22 / .69.
                               Symbol 0 is at 12 o'clock when index = 0. userData.setIndex(i, ms?)
                               turns the short way so that symbol i is on top; userData.index;
                               userData.spin = the rotating group.
     door({w=3.8, h=4.6})      outer frame 5.4 × 5.6 × .9. userData.slab = the stone leaf: add rings to it
                               at (0, userData.dialY = 2.35, .26), they sink away with it.
                               userData.open(ms=2600) -> Promise, userData.close(). Has a gold pointer
                               above the dial position.
     beam({color})             light ray. userData.set(from, to) with THREE.Vector3 / [x,y,z] in the
                               parent's space, userData.color(hex), userData.on(0..1, ms?).
     Extras: source({color}) emitter lens, beam leaves at y=1.0 along +z · lever({}) .5 × 1.2,
     userData.pull() -> Promise · explorer({}) cloaked traveller with a staff-lamp, 1.15 high,
     userData.walk(x, z, ms) -> Promise · chest({}) 1.3 × .95, userData.open(ms) -> Promise ·
     brazier({s=1}) lit fire bowl, 1.2 high · rug({w, d}) · tile({w, d, h}) plain stone block        */
  const kit = { THREE: has3 ? THREE : null, scene: null, camera: null, stage: null };
  const LCOL = { red: 0xf01c14, blue: 0x1450ff, green: 0x0cb850, gold: 0xffa010, white: 0xf2eee6, purple: 0x9422f0 };
  function stoneTex() { return TX.stone || (TX.stone = surface({ size: 512, seed: 71, base: '#e9e4da', rough: .3, strength: .9, cavity: 1, mottle: .45, height(x, s, r) { x.fillStyle = gray(112); for (let i = 0; i < 60; i++) { x.beginPath(); x.ellipse(r() * s, r() * s, 1 + r() * 7, 1 + r() * 4, r() * 3, 0, TAU); x.fill(); } } })); }
  const pal = () => PAL[region] || PAL.dunes, own = [];
  const stageMat = o => { const t = stoneTex(), m = uber(Object.assign({ vc: true, map: t.map, normalMap: t.normalMap, rough: .7, rim: .7 }, o || {})); own.push(m); return m; };
  const mCache = new Map();
  function kitMat(name, o) {
    o = o || {}; const key = region + '|' + name + '|' + JSON.stringify(o); if (mCache.has(key)) return mCache.get(key); const S = pal(), t = stoneTex(), p = plainTex(), st = { map: t.map, normalMap: t.normalMap }, pl = { map: p.map, normalMap: p.normalMap };
    const D = { stone: { color: S.stone, rough: .85, ...st }, stoneDark: { color: S.stoneDark, rough: .85, ...st }, gold: { color: S.gold, metal: 1, rough: .35, ...pl }, brass: { color: 0xc08a44, metal: .95, rough: .4, ...pl }, jade: { color: 0x2f9a74, metal: .22, rough: .25, rim: 1, ...pl }, lapis: { color: 0x2450a4, metal: .2, rough: .28, rim: .9, ...pl }, wood: { color: 0x6e4a30, rough: .8, ...pl }, cloth: { color: S.accent, rough: .95, side: THREE.DoubleSide, ...pl }, crystal: { color: S.glow, metal: .35, emis: .55, rough: .1, rim: 1.6, transparent: true, opacity: .88 }, emissive: { color: S.glow, emis: 1.8 } }[name] || { color: S.stone, ...st };
    const m = uber(Object.assign(D, o)); mCache.set(key, m); return m;
  }
  function glowSprite(hex, size, op) { const m = new THREE.SpriteMaterial({ map: sharedTex().soft, color: hex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: op === undefined ? 1 : op }); m.fog = false; const s = new THREE.Sprite(m); s.scale.setScalar(size || 1); s.renderOrder = 7; s.raycast = () => {}; return s; }
  // canvas text. Returns { c, w, h } in canvas pixels
  function textCanvas(lines, o) { const px = 96, c = canvasOf(8), x = c.getContext('2d', CPU2D), F = l => `${l.w || 600} ${l.px || px}px ${SERIF}`; let W2 = 0, H2 = 0; lines.forEach(l => { x.font = F(l); l.wd = x.measureText(l.t).width; W2 = Math.max(W2, l.wd); H2 += (l.px || px) * 1.24; }); const pad = o.bg ? 46 : 22; c.width = Math.ceil(W2 + pad * 2); c.height = Math.ceil(H2 + pad * 1.1); if (o.bg) { x.fillStyle = o.bg; rr(x, 3, 3, c.width - 6, c.height - 6, 22); x.fill(); x.strokeStyle = 'rgba(232,190,110,.9)'; x.lineWidth = 3; rr(x, 9, 9, c.width - 18, c.height - 18, 16); x.stroke(); } x.textAlign = 'center'; x.textBaseline = 'middle'; let y = pad * .55; lines.forEach(l => { const h = (l.px || px) * 1.24; x.font = F(l); if (!o.bg) { x.shadowColor = 'rgba(0,0,0,.85)'; x.shadowBlur = 12; } x.fillStyle = l.c || o.color || '#ffe9bf'; x.fillText(l.t, c.width / 2, y + h / 2); if (!o.bg) x.fillText(l.t, c.width / 2, y + h / 2); y += h; }); return c; }
  const ownTex = c => { const t = texOf(c, true, false); track.delete(t); own.push(t); return t; }, cssHex = v => typeof v === 'number' ? '#' + v.toString(16).padStart(6, '0') : v;
  function label(text, o) { o = Object.assign({ size: .4 }, o || {}); const c = textCanvas(String(text).split('\n').map(t => ({ t })), { color: cssHex(o.color === undefined ? 0xffe9bf : o.color), bg: o.bg === true ? 'rgba(16,12,10,.86)' : o.bg ? cssHex(o.bg) : null }); const m = new THREE.SpriteMaterial({ map: ownTex(c), transparent: true, depthWrite: false, toneMapped: false }); m.fog = false; const s = new THREE.Sprite(m), k = o.size / 119; s.scale.set(c.width * k, c.height * k, 1); s.renderOrder = 12; own.push(m); return s; }
  // gold inlay plate: transparent plane carrying engraved lettering / glyphs
  function inlay(w, h, draw, o) { o = o || {}; const px = Math.min(512 / Math.max(w, h), 300), c = canvasOf(Math.max(8, Math.round(w * px)), Math.max(8, Math.round(h * px))), x = c.getContext('2d', CPU2D); const m = uber({ map: ownTex(c), transparent: true, rough: .4, emis: o.emis === undefined ? .42 : o.emis, rim: .2 }); m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; own.push(m); const me = new THREE.Mesh(G.plane(w, h), m); me.userData.shared = true; me.userData.redraw = d => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); d(x, c.width, c.height, px); m.map.needsUpdate = true; }; me.userData.redraw(draw); return me; }
  function engrave(x, t, cx, cy, mw, px, col, wt) { let s = px; const words = String(t).split(' '); const lay = q => { x.font = `${wt || 700} ${q}px ${SERIF}`; const ls = []; let l = ''; for (const w of words) { const n = l ? l + ' ' + w : w; if (x.measureText(n).width > mw && l) { ls.push(l); l = w; } else l = n; } ls.push(l); return ls; }; let ls = lay(s); const one = words.length < 2; while (s > 12 && (ls.some(l => x.measureText(l).width > mw) || (ls.length > (one ? 1 : 2)))) { s -= 2; ls = lay(s); } x.textAlign = 'center'; x.textBaseline = 'middle'; ls.forEach((l, i) => { const y = cy + (i - (ls.length - 1) / 2) * s * 1.1; x.fillStyle = 'rgba(20,10,4,.8)'; x.fillText(l, cx + s * .035, y + s * .05); x.fillStyle = col || '#ffdf9a'; x.fillText(l, cx, y); }); return s; }
  // finish a prop: one mesh from the Bag, glow control, contact shadow
  function prop(kind, b, o) { o = o || {}; const root = new THREE.Group(), mat = stageMat(o.mat); for (const k in b.b) { const m = new THREE.Mesh(b.geo(k), mat); root.add(m); root.userData.mesh = m; } const u = mat.userData.u; root.userData.kind = kind; root.userData.mat = mat; root.userData.glows = [u.uGl]; root.userData.glow = (v, ms) => Promise.all(root.userData.glows.map(q => tweenRaw(q, { value: v }, ms || 0, 'sine', 'stage'))); if (o.blob) root.add(blob(o.blob[0], o.blob[1] || o.blob[0], o.blob[2])); return root; }
  const addMesh = (parent, b, mat) => { let m; for (const k in b.b) { m = new THREE.Mesh(b.geo(k), mat); parent.add(m); } return m; };
  const A3 = v => v.isVector3 ? v : new THREE.Vector3(v[0], v[1], v[2]);

  const PROP = {
    pedestal(o) { o = Object.assign({ h: .9, r: .55 }, o); const S = pal(), b = new Bag(), h = o.h, r = o.r; b.add('m', lathe([[0, 0], [r, 0], [r, .1], [r * .9, .15], [r * .8, .22], [r * .74, h * .5], [r * .8, h - .2], [r * .96, h - .12], [r, h - .1], [r, h], [0, h]], 36), { c: S.stone, uv: 1.4, ao: .4 }); for (const y of [.18, h - .16]) b.add('m', G.tor(r * .86, .025, 6, 36), { p: [0, y, 0], r: [Math.PI / 2, 0, 0], c: S.gold, k: ME }); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; b.add('m', G.oct(.05, 0), { p: [Math.cos(a) * r * .765, h * .5, Math.sin(a) * r * .765], s: [1, 1.5, 1], c: S.glow, k: [0, .45, 0, 0] }); } b.add('m', G.cyl(r * .8, r * .8, .012, 36), { p: [0, h + .004, 0], c: S.stoneDark }); const g = prop('pedestal', b, { blob: [r * 1.7] }); g.userData.top = h; return g; },
    lantern(o) { o = Object.assign({ color: 'gold', chain: 1.4, s: 1 }, o); const hex = LCOL[o.color] || o.color, S = pal(), root = new THREE.Group(), b = new Bag(); b.at([0, -.02, 0], null, 1.55 * o.s, () => { b.add('m', lathe([[0, -.52], [.05, -.5], [.03, -.44], [.12, -.4], [.24, -.3], [.27, -.26], [.2, -.24]], 8), { c: S.gold, k: ME }); b.add('m', lathe([[.2, .24], [.28, .27], [.24, .33], [.14, .42], [.1, .52], [.12, .55], [.03, .6], [0, .6]], 8), { c: S.gold, k: ME }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; b.add('m', tube([[Math.cos(a) * .21, -.25, Math.sin(a) * .21], [Math.cos(a) * .315, -.1, Math.sin(a) * .315], [Math.cos(a) * .315, .1, Math.sin(a) * .315], [Math.cos(a) * .21, .25, Math.sin(a) * .21]], .018, 6, 4), { c: S.gold, k: ME }); const a2 = a + TAU / 16; b.add('m', G.tor(.045, .009, 4, 10), { p: [Math.cos(a2) * .285, 0, Math.sin(a2) * .285], r: [0, Math.PI / 2 - a2, 0], c: S.gold, k: ME }); } for (const y of [-.1, .1]) b.add('m', G.tor(.312, .014, 4, 8), { p: [0, y, 0], r: [Math.PI / 2, 0, 0], c: S.gold, k: ME }); b.add('m', G.tor(.05, .012, 5, 14), { p: [0, .64, 0], c: S.gold, k: ME }); b.add('m', G.sph(.05, 8, 6), { p: [0, -.55, 0], c: hex, k: [.3, .12, 0, 0] }); }); for (let i = 0, y = 1.08 * o.s; y < 1.0 * o.s + o.chain; y += .1, i++) b.add('m', G.tor(.035, .009, 4, 8), { p: [0, y, 0], r: [0, i % 2 ? Math.PI / 2 : 0, 0], s: [1, 1.5, 1], c: 0xa07840, k: ME });
      const f = prop('lantern', b); const gb = new Bag(); gb.add('m', lathe([[.2, -.25], [.3, -.1], [.3, .1], [.2, .25]], 8), { p: [0, -.02, 0], s: 1.55 * o.s, c: hex, k: [.1, .5, 0, .5] }); const gm = stageMat({ rough: .2, rim: 1.4 }); addMesh(f, gb, gm); const u = gm.userData.u.uGl, h1 = glowSprite(hex, 3.6 * o.s, 0), h2 = glowSprite(mixHex(hex, 0xffffff, .35), 1.5 * o.s, 0); f.add(h1, h2); u.value = .1; f.userData.lit = 0; f.userData.halo = h1; f.userData.color = hex;
      const st = { v: 0 }, ap = () => { u.value = .06 + st.v * .95; const fl = 1 + Math.sin(T * 9 + f.id) * .05 * st.v; h1.material.opacity = st.v * .8 * fl; h2.material.opacity = st.v * .22 * fl; }; stageTicks.add(ap); f.userData.setLit = (v, ms) => { f.userData.lit = v; return tweenRaw(st, { v }, ms === undefined ? 450 : ms, 'out', 'stage'); }; f.userData.glows = [u]; return f; },
    statue(o) { const an = (o && o.animal) || 'cat', S = pal(), pb = new Bag(); pb.add('m', G.rbox(.9, .14, .9, .03), { p: [0, .07, 0], c: S.stone, uv: 1.4 }); pb.add('m', G.tbox(.74, .74, .68, .68, .3, .04), { p: [0, .13, 0], c: S.stoneDark, uv: 1.4 }); pb.add('m', G.rbox(.8, .08, .8, .025), { p: [0, .46, 0], c: S.gold, k: ME }); const root = prop('statue', pb, { blob: [.85] }), body = new THREE.Group(); body.position.y = .5; const b = new Bag(); ANIMAL[an](b); const m = stageMat({ rough: .34, rim: 1.2 }); addMesh(body, b, m); body.rotation.y = o && o.ry !== undefined ? o.ry : ANIMAL_RY[an]; root.add(body); root.userData.body = body; root.userData.top = 1.75; root.userData.animal = an; root.userData.glows.push(m.userData.u.uGl); return root; },
    tablet(o) { o = Object.assign({ text: '', w: 1.5, h: 1.05 }, o); const S = pal(), { w, h } = o, b = new Bag(), sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h * .8); sh.quadraticCurveTo(w * .47, h * .97, w * .25, h * .985); sh.quadraticCurveTo(0, h * 1.03, -w * .25, h * .985); sh.quadraticCurveTo(-w * .47, h * .97, -w / 2, h * .8); sh.closePath(); b.add('m', extrude(sh, .1, .03, 8), { c: S.stoneDark, c2: mixHex(S.stoneDark, S.stone, .45), uv: 1.2 }); b.add('m', G.rbox(w + .16, .12, .34, .03), { p: [0, .03, 0], c: S.stone, uv: 1.2 }); b.add('m', G.rbox(w * .86, .018, .02, .006), { p: [0, h * .14, .085], c: S.gold, k: ME });
      const g = prop('tablet', b, { blob: [w * .62, .36] }); const dr = (t, sub) => (x, W2, H2, px) => { const q = px * .035; x.strokeStyle = 'rgba(240,190,100,.75)'; x.lineWidth = px * .012; rr(x, q, q, W2 - q * 2, H2 - q * 2, px * .07); x.stroke(); const top = o.icon ? .7 : sub ? .42 : .5; if (o.icon) { x.save(); x.translate(W2 / 2, H2 * .34); x.scale(H2 * .46, H2 * .46); x.fillStyle = x.strokeStyle = '#ffd98a'; o.icon(x); x.restore(); } engrave(x, t, W2 / 2, H2 * top, W2 * .86, H2 * (o.icon ? .25 : sub ? .36 : .42), '#ffe6b0'); if (sub) engrave(x, sub, W2 / 2, H2 * (o.icon ? .9 : .76), W2 * .84, H2 * .17, '#e2c48e', 500); }; const f = inlay(w * .9, h * .78, dr(o.text, o.sub)); f.position.set(0, h * .55, .086); g.add(f); g.userData.face = f; g.userData.glows = [f.material.userData.u.uGl]; g.userData.setText = (t, sub) => f.userData.redraw(dr(t, sub)); return g; },
    crystal(o) { o = Object.assign({ color: pal().glow }, o); const hex = LCOL[o.color] || o.color, S = pal(), b = new Bag(); b.add('m', lathe([[0, 0], [.36, 0], [.36, .08], [.2, .14], [.12, .3], [.15, .42], [.27, .5], [.22, .52], [0, .5]], 24), { c: S.gold, k: ME }); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .4; b.add('m', taper([[Math.cos(a) * .2, .48, Math.sin(a) * .2], [Math.cos(a) * .33, .68, Math.sin(a) * .33], [Math.cos(a) * .24, .9, Math.sin(a) * .24]], u => .032 * (1 - u * .7), 10, 6), { c: S.gold, k: ME }); } const g = prop('crystal', b, { blob: [.65] }); const gb = new Bag(), sh = (x, z, l, r2, rx, rz) => { const cg = new THREE.CylinderGeometry(r2 * .8, r2, l * .7, 6, 1), tp = new THREE.ConeGeometry(r2 * .8, l * .34, 6, 1), bt = new THREE.ConeGeometry(r2, l * .24, 6, 1); const M2 = mat4([x, 0, z], [rx, 0, rz], 1); const add = (gg, y, fl) => { const ng = gg.toNonIndexed(); ng.computeVertexNormals(); gb.add('m', ng, { m: M2.clone().multiply(mat4([0, y, 0], [fl ? Math.PI : 0, 0, 0], 1)), c: mixHex(hex, 0x0a0820, .18), c2: mixHex(hex, 0xffffff, .35), k: [.45, .26, 0, 0] }); }; add(cg, 0); add(tp, l * .52); add(bt, -l * .47, true); }; sh(0, 0, .82, .17, 0, 0); sh(.15, .04, .5, .095, .1, -.38); sh(-.14, .05, .46, .09, .16, .42); sh(.02, -.14, .5, .09, -.4, 0); const gem = new THREE.Group(); gem.position.y = 1.0; const m = stageMat({ rough: .08, rim: 1.9 }); addMesh(gem, gb, m); g.add(gem); const h = glowSprite(hex, 2.2, .2); h.position.y = 1; g.add(h); const u = m.userData.u.uGl; stageTicks.add(() => { gem.rotation.y = T * .35; h.material.opacity = clamp(.16 * u.value, 0, .85); h.scale.setScalar(2 + u.value * .35); }); g.userData.gem = gem; g.userData.beamY = 1; g.userData.glows = [u]; if (o.text) { const p = kitPlaque(o.text, 1.25, .34); p.position.set(0, .2, .44); p.rotation.x = -.25; g.add(p); } return g; },
    mirror(o) { const S = pal(), b = new Bag(); b.add('m', lathe([[0, 0], [.42, 0], [.42, .07], [.3, .12], [.09, .2], [.06, .42], [0, .42]], 28), { c: S.gold, k: ME }); for (let i = 0; i < 16; i++) { const a = i * TAU / 16; b.add('m', G.rbox(.016, .008, .06, .003), { p: [Math.cos(a) * .36, .098, Math.sin(a) * .36], r: [0, -a + Math.PI / 2, 0], c: S.glow, k: [0, .6, 0, 0] }); } const g = prop('mirror', b, { blob: [.62] }), piv = new THREE.Group(), pb = new Bag(); pb.add('m', tube([[-.48, 1, 0], [-.42, .62, 0], [0, .42, 0], [.42, .62, 0], [.48, 1, 0]], .035, 24, 8), { c: S.gold, k: ME }); for (const q of [-1, 1]) pb.add('m', G.sph(.06, 12, 8), { p: [q * .48, 1, 0], c: S.gold, k: ME }); pb.add('m', G.tor(.4, .05, 10, 44), { p: [0, 1, 0], c: S.gold, k: ME }); pb.add('m', G.cyl(.4, .4, .05, 40), { p: [0, 1, -.02], r: [Math.PI / 2, 0, 0], c: mixHex(S.stoneDark, 0x201408, .5) }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; pb.add('m', G.oct(.05, 0), { p: [Math.cos(a) * .47, 1 + Math.sin(a) * .47, 0], c: i % 2 ? S.accent : S.gold, k: i % 2 ? [.3, .15, 0, 0] : ME }); } addMesh(piv, pb, g.userData.mat);
      const gm = kitMat('gold', { color: 0xc8dcf4, metal: 1, rough: .1, rim: 1.2 }), gl = new THREE.Mesh(new THREE.CircleGeometry(.37, 40), gm); gl.position.set(0, 1, .012); gl.userData.shared = false; piv.add(gl); piv.rotation.y = (o && o.ry) || 0; g.add(piv); g.userData.pivot = piv; g.userData.glass = gl; g.userData.beamY = 1; g.userData.turn = (a, ms) => tweenRaw(piv, { 'rotation.y': a }, ms === undefined ? 380 : ms, 'back', 'stage'); return g; },
    plate(o) { o = Object.assign({ text: '', w: 2, d: 1.3 }, o); const S = pal(), { w, d } = o, b = new Bag(); b.add('m', G.rbox(w, .22, d, .04), { p: [0, -.11, 0], c: S.stone, uv: 1.8 }); b.add('m', G.rbox(w - .2, .02, d - .2, .008), { p: [0, -.004, 0], c: mixHex(S.stoneDark, 0x140c08, .5), uv: 1.8 }); for (const [x, z, a, l] of [[0, d / 2 - .07, 0, w - .14], [0, -d / 2 + .07, 0, w - .14], [w / 2 - .07, 0, 1, d - .14], [-w / 2 + .07, 0, 1, d - .14]]) b.add('m', G.rbox(l, .014, .026, .005), { p: [x, .002, z], r: [0, a * Math.PI / 2, 0], c: S.gold, k: ME }); const g = new THREE.Group(), in2 = prop('plate', b); g.add(in2); g.userData = Object.assign({}, in2.userData, { kind: 'plate' }); const f = inlay(w * .86, d * .7, (x, W2, H2) => engrave(x, o.text, W2 / 2, H2 / 2, W2 * .94, H2 * .5, '#fff0cc'), { emis: .75 }); f.rotation.x = -Math.PI / 2; f.position.y = .012; in2.add(f); const u = f.material.userData.u, mu = in2.userData.mat.userData.u; g.userData.glows = [u.uGl]; g.userData.face = f;
      g.userData.set = s => { mu.uFlashCol.value.set(s === 'ok' ? S.glow : 0xff3010); u.uEmisCol.value.set(s === 'bad' ? 0xff6040 : 0xffffff); return Promise.all([tweenRaw(mu, { 'uFlash.value': s === 'ok' ? .14 : s === 'bad' ? .22 : 0 }, 260, 'out', 'stage'), g.userData.glow(s === 'idle' ? 1 : 1.7, 260)]); }; g.userData.press = ms => tweenRaw(in2, { 'position.y': -.07 }, ms || 160, 'out', 'stage'); g.userData.crumble = () => { const p = g.getWorldPosition(new THREE.Vector3()); for (let i = 0; i < 46; i++) emit(p.x + rnd(-w / 2, w / 2), p.y, p.z + rnd(-d / 2, d / 2), rnd(-.7, .7), rnd(0, 1.6), rnd(-.7, .7), rnd(.5, 1.2), rnd(1, 2.4), lin(S.stone).map(v => v * .5), 3, .8); cam.shake = Math.max(cam.shake, .4); tweenRaw(in2, { 'rotation.x': rnd(-.7, .7), 'rotation.z': rnd(-.6, .6) }, 700, 'in', 'stage'); return tweenRaw(in2, { 'position.y': -5 }, 800, 'in', 'stage').then(() => { g.visible = false; }); }; return g; },
    altar() { const S = pal(), b = new Bag(); b.add('m', G.rbox(2.5, .16, 1.3, .04), { p: [0, .08, 0], c: S.stone, uv: 1.6 }); b.add('m', G.tbox(2.0, .9, 1.8, .78, .66, .04), { p: [0, .16, 0], c: S.stoneDark, uv: 1.6 }); b.add('m', G.rbox(2.4, .18, 1.2, .05), { p: [0, .91, 0], c: S.stone, uv: 1.6 }); for (const y of [.83, .17]) b.add('m', G.rbox(2.1, .035, 1.0, .012), { p: [0, y, 0], c: S.gold, k: ME }); b.add('m', G.cyl(.4, .42, .03, 32), { p: [0, 1.0, 0], c: S.gold, k: ME }); b.add('m', G.cyl(.33, .33, .034, 32), { p: [0, 1.002, 0], c: S.glow, k: [0, .3, 0, 0] }); for (const q of [-1, 1]) { b.add('m', G.tbox(.16, .5, .2, .56, .7, .06), { p: [q * 1.0, .16, 0], c: S.stone }); b.add('m', G.oct(.07, 0), { p: [q * .72, .5, .43], s: [1, 1.6, .5], c: S.accent, k: [.3, .2, 0, 0] }); }
      const g = prop('altar', b, { blob: [1.7, 1.1] }), f = inlay(1.25, .5, (x, W2, H2) => { x.fillStyle = x.strokeStyle = '#f0c070'; const set = region === 'jungle' ? MESO : EGY; for (let i = 0; i < 5; i++) if (region === 'bazaar') { x.save(); x.translate(W2 * (.1 + i * .2), H2 / 2); x.lineWidth = 5; for (const a of [0, Math.PI / 4]) { x.save(); x.rotate(a); x.strokeRect(-H2 * .24, -H2 * .24, H2 * .48, H2 * .48); x.restore(); } x.restore(); } else sign(x, set[(i * 2) % set.length], W2 * (.1 + i * .2), H2 / 2, H2 * .74); }); f.position.set(0, .5, .455); f.rotation.x = -.09; g.add(f); const s = new THREE.Object3D(); s.position.y = 1.02; g.add(s); g.userData.slot = s; g.userData.top = 1.02; g.userData.glows.push(f.material.userData.u.uGl); return g; },
    ring(o) { o = Object.assign({ symbols: '0123456789'.split(''), r: 1.75, w: .48 }, o); const S = pal(), r = o.r, r0 = o.r - o.w, n = o.symbols.length, b = new Bag(), sh = new THREE.Shape(); sh.absarc(0, 0, r - .02, 0, TAU); const ho = new THREE.Path(); ho.absarc(0, 0, r0 + .02, 0, TAU); sh.holes.push(ho); b.add('m', extrude(sh, .1, .02, 40), { c: mixHex(S.stoneDark, S.stone, .35), uv: 1.6 }); for (const q of [r - .015, r0 + .015]) b.add('m', G.tor(q, .022, 6, 72), { p: [0, 0, .06], c: S.gold, k: ME }); for (let i = 0; i < n; i++) { const a = (i + .5) / n * TAU; b.add('m', G.rbox(.014, o.w * .7, .02, .004), { p: [Math.sin(a) * (r + r0) / 2, Math.cos(a) * (r + r0) / 2, .07], r: [0, 0, -a], c: S.gold, k: ME }); } const root = new THREE.Group(), spin = prop('ring', b); root.add(spin); root.userData = Object.assign({}, spin.userData, { kind: 'ring', spin, index: 0 });
      const f = inlay(r * 2, r * 2, (x, W2, H2, px) => { o.symbols.forEach((s, i) => { x.save(); x.translate(W2 / 2, H2 / 2); x.rotate(i / n * TAU); const fs = Math.min(o.w * .82, (r + r0) / 2 * TAU / n * .95); engrave(x, s, 0, -(r + r0) / 2 * px, o.w * px, fs * px, '#ffe9bb'); x.restore(); }); }, { emis: .7 }); f.position.z = .076; f.raycast = () => {}; spin.add(f); root.userData.glows = [f.material.userData.u.uGl]; root.userData.setIndex = (i, ms) => { i = ((i % n) + n) % n; root.userData.index = i; const want = i / n * TAU, cur = spin.rotation.z, d = ((want - cur) % TAU + TAU * 1.5) % TAU - Math.PI; return tweenRaw(spin, { 'rotation.z': cur + d }, ms === undefined ? 260 : ms, 'back', 'stage'); }; return root; },
    door(o) { o = Object.assign({ w: 3.8, h: 4.6 }, o); const S = pal(), { w, h } = o, b = new Bag(), W3 = w / 2 + .4; for (const q of [-1, 1]) { b.add('m', G.tbox(.95, .95, .8, .86, h + .1, .05), { p: [q * W3, 0, 0], c: S.stone, uv: 1.6, ao: 1 }); b.add('m', G.rbox(.12, h - .1, .06, .02), { p: [q * (W3 - .02), h / 2, .47], c: S.gold, k: ME }); for (let i = 0; i < 5; i++) b.add('m', G.oct(.1, 0), { p: [q * W3, .7 + i * .85, .5], s: [1, 1.4, .5], c: i % 2 ? S.accent : S.glow, k: i % 2 ? [.3, .12, 0, 0] : [0, .45, 0, 0] }); } b.add('m', G.tbox(w + 1.7, .95, w + 2.0, 1.1, .8, .05), { p: [0, h, 0], c: S.stone, uv: 1.6 }); b.add('m', G.rbox(w + 2.1, .16, 1.2, .04), { p: [0, h + .86, 0], c: S.gold, k: ME }); b.add('m', G.cone(.15, .34, 4), { p: [0, h - .16, .52], r: [Math.PI, 0, 0], s: [1, 1, .5], c: 0xffd070, k: [.5, .5, 0, 0] }); b.at([0, h + .42, .52], null, .5, () => wingedSun2(b, S));
      const g = prop('door', b, { blob: [w * .85, .9] }); const sb = new Bag(); sb.add('m', G.rbox(w + .06, h, .36, .03), { p: [0, h / 2, 0], c: S.stoneDark, uv: 1.8, ao: 1.2 }); for (const q of [-1, 1]) for (const y of [.3, h - .3]) sb.add('m', G.cyl(.09, .09, .06, 12), { p: [q * (w / 2 - .25), y, .19], r: [Math.PI / 2, 0, 0], c: S.gold, k: ME }); for (const [x, y, l, a] of [[0, .22, w - .7, 0], [0, h - .12, w - .7, 0], [w / 2 - .14, h / 2, h - .8, 1], [-w / 2 + .14, h / 2, h - .8, 1]]) sb.add('m', G.rbox(l, .05, .04, .012), { p: [x, y, .19], r: [0, 0, a * Math.PI / 2], c: S.gold, k: ME }); const slab = new THREE.Group(); addMesh(slab, sb, stageMat()); g.add(slab);
      const void2 = new THREE.Mesh(G.plane(w, h), (() => { const m = shader({ transparent: false, u: { uCol: { value: new THREE.Color(S.glow) }, uO: { value: 0 } }, v: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, f: `varying vec2 vU; uniform vec3 uCol; uniform float uO; void main(){ float d = length((vU - vec2(.5, .42)) * vec2(1., 1.25)); float n = texture2D(uNoise, vU * .5 + uTime * .02).r; gl_FragColor = vec4(rlGrade(uCol * exp(-d * 3.2) * (1.2 + n) * 2.2 * uO), 1.); ${OUT} }` }); own.push(m); return m; })()); void2.userData.shared = true; void2.position.set(0, h / 2, -.22); void2.raycast = () => {}; g.add(void2); const halo = glowSprite(S.glow, 9, 0); halo.position.set(0, h * .45, .3); g.add(halo); const vu = void2.material.uniforms.uO;
      g.userData.slab = slab; g.userData.dialY = 2.35; g.userData.open = ms => { ms = ms || 2600; const p = g.getWorldPosition(new THREE.Vector3()), t0 = T; const tick = () => { if (T - t0 > ms / 1000) return stageTicks.delete(tick); cam.shake = Math.max(cam.shake, .16); for (let i = 0; i < 3; i++) emit(p.x + rnd(-w / 2, w / 2), p.y + .05, p.z + .35, rnd(-.5, .5), rnd(.2, 1), rnd(.2, 1), rnd(.6, 1.3), rnd(1.5, 3), lin(S.stone).map(v => v * .4), .5, 1); }; stageTicks.add(tick); tweenRaw(vu, { value: 1 }, ms * .6, 'in', 'stage'); tweenRaw(halo.material, { opacity: .5 }, ms, 'in', 'stage'); return tweenRaw(slab, { 'position.y': -h - .1 }, ms, 'inOut', 'stage'); }; g.userData.close = () => { slab.position.y = 0; vu.value = 0; halo.material.opacity = 0; }; return g; },
    beam(o) { const hex = (o && o.color) || 0xffe6a8, u = { uCol: { value: new THREE.Color(hex) }, uO: { value: 1 }, uLen: { value: 1 } }, m = shader({ add: true, side: THREE.DoubleSide, u, v: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, f: `varying vec2 vU; uniform vec3 uCol; uniform float uO, uLen; void main(){ float d = abs(vU.y - .5) * 2.; float n = texture2D(uNoise, vec2(vU.x * uLen * .22 - uTime * .35, vU.y * .3)).r; float c = exp(-d * d * 70.) * 1.6 + exp(-d * d * 9.) * .42 * (.55 + n); gl_FragColor = vec4(rlGrade((uCol * c + vec3(1.) * exp(-d * d * 220.)) * uO), 1.); ${OUT} }` }); own.push(m); const p1 = new THREE.PlaneGeometry(1, .5); p1.translate(.5, 0, 0); p1.rotateY(-Math.PI / 2); const p2 = p1.clone(); p2.rotateZ(Math.PI / 2); const me = new THREE.Mesh(THREE.BufferGeometryUtils.mergeGeometries([p1, p2]), m); me.renderOrder = 7; me.frustumCulled = false; me.raycast = () => {}; const g = new THREE.Group(); g.add(me); const e0 = glowSprite(hex, .9, .6), e1 = glowSprite(hex, 1.1, .75); g.add(e0, e1);
      g.userData = { kind: 'beam', glows: [u.uO], set(a, b) { a = A3(a); b = A3(b); const d = b.clone().sub(a), l = Math.max(d.length(), .001); me.position.copy(a); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.divideScalar(l)); me.scale.set(1, 1, l); u.uLen.value = l; e0.position.copy(a); e1.position.copy(b); return g; }, color(c) { u.uCol.value.set(c); e0.material.color.set(c); e1.material.color.set(c); }, on(v, ms) { tweenRaw(e0.material, { opacity: v * .6 }, ms || 0, 'sine', 'stage'); tweenRaw(e1.material, { opacity: v * .75 }, ms || 0, 'sine', 'stage'); return tweenRaw(u.uO, { value: v }, ms || 0, 'sine', 'stage'); } }; g.userData.glow = g.userData.on; g.userData.set([0, 1, 0], [0, 1, 3]); return g; },
    source(o) { const S = pal(), hex = (o && o.color) || 0xffe6a8, b = new Bag(); b.add('m', lathe([[0, 0], [.42, 0], [.42, .1], [.26, .16], [.2, .6], [.26, .66], [0, .66]], 8), { c: S.stone, uv: 1.2 }); b.add('m', G.tor(.24, .025, 6, 24), { p: [0, .2, 0], r: [Math.PI / 2, 0, 0], c: S.gold, k: ME }); b.add('m', G.sph(.3, 22, 14), { p: [0, 1, 0], c: S.gold, k: ME }); b.add('m', G.cyl(.2, .26, .2, 24), { p: [0, 1, .3], r: [Math.PI / 2, 0, 0], c: S.gold, k: ME }); b.add('m', G.sph(.17, 16, 10), { p: [0, 1, .36], s: [1, 1, .5], c: hex, k: [0, .9, 0, 0] }); for (const q of [-1, 1]) b.add('m', tube([[q * .1, .66, 0], [q * .36, .78, 0], [q * .33, 1, 0]], .035, 12, 6), { c: S.gold, k: ME }); const g = prop('source', b, { blob: [.6] }); const h = glowSprite(hex, 1.6, .45); h.position.set(0, 1, .5); g.add(h); g.userData.beamY = 1; return g; },
    lever() { const S = pal(), b = new Bag(); b.add('m', G.tbox(.6, .5, .5, .42, .5, .05), { c: S.stone, uv: 1.2 }); b.add('m', G.rbox(.54, .06, .46, .02), { p: [0, .5, 0], c: S.gold, k: ME }); const g = prop('lever', b, { blob: [.55] }), arm = new THREE.Group(), ab = new Bag(); ab.add('m', G.cyl(.035, .045, .72, 12), { p: [0, .36, 0], c: S.gold, k: ME }); ab.add('m', G.sph(.1, 18, 12), { p: [0, .76, 0], c: S.accent2, k: [.35, .12, 0, 0] }); ab.add('m', G.tor(.06, .02, 6, 18), { p: [0, .66, 0], r: [Math.PI / 2, 0, 0], c: S.gold, k: ME }); addMesh(arm, ab, g.userData.mat); arm.position.y = .5; arm.rotation.z = .55; g.add(arm); g.userData.arm = arm; g.userData.pull = async () => { await tweenRaw(arm, { 'rotation.z': -.55 }, 320, 'in', 'stage'); cam.shake = Math.max(cam.shake, .12); return tweenRaw(arm, { 'rotation.z': .55 }, 700, 'inOut', 'stage'); }; return g; },
    explorer() { const S = pal(), b = new Bag(), cl = 0x8c3428, CL = [0, 0, .28, .4]; b.add('m', lathe([[.3, 0], [.26, .2], [.19, .52], [.15, .72], [.2, .8], [.06, .88], [0, .88]], 26), { c: mixHex(cl, 0x000000, .25), c2: mixHex(cl, 0xffffff, .1), k: CL, sw: [.6, 0], fn: (x, y, z) => .82 + .22 * Math.sin(Math.atan2(z, x) * 9) }); b.add('m', lathe([[.21, .72], [.2, .82], [.15, .9], [.155, 1.0], [.13, 1.09], [.07, 1.17], [0, 1.2]], 22), { c: cl, c2: mixHex(cl, 0xffffff, .16), k: [0, 0, 0, .4], fn: (x, y, z) => .9 + .15 * Math.sin(Math.atan2(z, x) * 7) }); b.add('m', taper([[0, 1.15, -.02], [0, 1.2, -.1], [0, 1.12, -.2]], u => .06 * (1 - u * .8), 8, 8), { c: cl }); b.add('m', G.sph(.1, 14, 10), { p: [0, .99, .085], c: 0x140c0a, k: SM }); b.add('m', G.tor(.21, .012, 6, 28), { p: [0, .73, 0], r: [Math.PI / 2, 0, 0], c: S.gold, k: ME }); b.add('m', G.tor(.292, .012, 6, 30), { p: [0, .04, 0], r: [Math.PI / 2, 0, 0], c: S.gold, k: ME }); b.add('m', G.rbox(.24, .2, .12, .04), { p: [0, .62, -.19], c: 0x7a5434 }); b.add('m', G.cyl(.013, .016, 1.25, 8), { p: [.27, .62, .1], c: 0x6a4a2c }); b.add('m', taper([[.12, .74, .04], [.2, .66, .1], [.27, .7, .1]], () => .045, 8, 8), { c: cl }); b.add('m', G.oct(.07, 0), { p: [.27, 1.32, .1], s: [1, 1.4, 1], c: 0xffd080, k: [0, 1, 0, 0] }); const g = prop('explorer', b, { blob: [.42] }); const h = glowSprite(0xffb860, 1.5, .55); h.position.set(.27, 1.32, .1); g.add(h); g.userData.walk = (x, z, ms) => { ms = ms || 700; const y0 = g.position.y, t0 = T, tk = () => { const u = (T - t0) * 1000 / ms; if (u >= 1) { g.position.y = y0; stageTicks.delete(tk); return; } g.position.y = y0 + Math.abs(Math.sin(u * Math.PI * 3)) * .045; }; stageTicks.add(tk); const a = Math.atan2(x - g.position.x, z - g.position.z); tweenRaw(g, { 'rotation.y': a }, 200, 'out', 'stage'); return tweenRaw(g, { 'position.x': x, 'position.z': z }, ms, 'sine', 'stage'); }; return g; },
    chest, brazier(o) { const s = (o && o.s) || 1, S = pal(), b = new Bag(), L = newLists(); const pk = { add: (k, g, q) => b.add('m', g, q), at: (...a) => b.at(...a) }; brazier(pk, L, 0, 0, 0, s, S.glow); const g = prop('brazier', b, { blob: [.75 * s] }); const f = flames(L.flames); f.matrixAutoUpdate = true; f.raycast = () => {}; g.add(f); const h = glowSprite(0xff9a40, 4 * s, .4); h.position.y = 1.4 * s; g.add(h); return g; },
    rug(o) { o = Object.assign({ w: 2, d: 3 }, o); const m = rug(o.w, o.d, RUGS[region] || RUGS.dunes, [0, .02, 0]); m.userData.kind = 'rug'; m.userData.glow = () => Promise.resolve(); own.push(m.material); return m; },
    tile(o) { o = Object.assign({ w: 1, d: 1, h: .3 }, o); const b = new Bag(), S = pal(); b.add('m', G.rbox(o.w, o.h, o.d, .03), { p: [0, o.h / 2, 0], c: S.stone, uv: 1.8 }); return prop('tile', b); },
  };
  function wingedSun2(b, S) { b.add('m', G.sph(.42, 20, 12), { s: [1, 1, .4], c: S.glow, k: [.3, .5, 0, 0] }); b.add('m', G.tor(.46, .05, 6, 28), { c: S.gold, k: ME }); for (const q of [-1, 1]) for (let i = 0; i < 7; i++) b.add('m', G.tbox(.2, .05, .12, .03, .8 - i * .05, .1), { p: [q * (.6 + i * .28), .22 - i * .02, 0], r: [0, 0, Math.PI - q * (.12 + i * .08)], c: i % 2 ? S.accent : S.gold, k: i % 2 ? [.3, 0, 0, .3] : ME }); }
  function kitPlaque(text, w, h) { const S = pal(), b = new Bag(); b.add('m', G.rbox(w, h, .06, .02), { p: [0, 0, 0], c: mixHex(S.stoneDark, 0x1a120c, .5), uv: 1 }); b.add('m', G.rbox(w + .05, h + .05, .04, .02), { p: [0, 0, -.012], c: S.gold, k: ME }); const g = prop('plaque', b), f = inlay(w * .94, h * .9, (x, W2, H2) => engrave(x, text, W2 / 2, H2 / 2, W2 * .94, H2 * .74, '#ffeabf'), { emis: .8 }); f.position.z = .035; g.add(f); return g; }
  function chest() {
    const S = pal(), b = new Bag(), wd = 0x5a3420; b.add('m', G.rbox(1.3, .55, .8, .04), { p: [0, .3, 0], c: wd, uv: 1 }); for (const x of [-.6, -.2, .2, .6]) b.add('m', G.rbox(.09, .58, .84, .02), { p: [x, .3, 0], c: S.gold, k: ME }); for (const y of [.05, .55]) b.add('m', G.rbox(1.35, .07, .85, .02), { p: [0, y, 0], c: S.gold, k: ME }); b.add('m', G.rbox(1.15, .04, .66, .01), { p: [0, .56, 0], c: 0xffc860, k: [.7, .3, 0, .3] }); const r = rngOf(6); b.add('m', G.dome(1, 20, 6), { p: [0, .54, 0], s: [.54, .22, .3], c: GOLD, k: [.9, .1, 0, 1] }); for (let i = 0; i < 70; i++) { const x = (r() - .5) * 1.04, z = (r() - .5) * .56, y = .56 + .2 * Math.max(0, 1 - (x * x) / .29 - (z * z) / .1); b.add('m', G.cyl(.065, .065, .016, 12), { p: [x, y, z], r: [(r() - .5) * 1.4, 0, (r() - .5) * 1.4], c: r() < .5 ? GOLD : 0xffdc80, k: [1, .06, 0, 0] }); } for (const [x, z, c2] of [[-.26, .16, 0xd02838], [.2, .2, 0x20a070], [.36, .04, 0x3060d0], [-.05, .22, 0xf0f0ff]]) b.add('m', G.oct(.07, 0), { p: [x, .74, z], r: [.4, x * 3, .3], c: c2, k: [.4, .35, 0, 0] });
    const g = prop('chest', b, { blob: [1.0, .7] }), lid = new THREE.Group(), lb = new Bag(), half = new THREE.CylinderGeometry(.4, .4, 1.28, 24, 1, false, -Math.PI / 2, Math.PI); half.rotateZ(Math.PI / 2); half.rotateX(-Math.PI / 2); const hp = half.attributes.position; let mn = 9; for (let i = 0; i < hp.count; i++) mn = Math.min(mn, hp.getY(i)); if (mn < -.2) half.rotateX(Math.PI); mn = 9; for (let i = 0; i < hp.count; i++) mn = Math.min(mn, hp.getY(i)); lb.add('m', half, { p: [0, -mn, .4], s: [1, .8, 1], c: wd, uv: 1 }); for (const x of [-.6, -.2, .2, .6]) lb.add('m', G.tor(.405, .03, 6, 20, Math.PI), { p: [x, 0, .4], r: [0, Math.PI / 2, 0], s: [1, .8, 1.4], c: S.gold, k: ME }); lb.add('m', G.rbox(1.2, .03, .7, .01), { p: [0, .02, .4], c: 0x6a1420, k: [0, .12, 0, .6] }); for (const q of [0, 1]) lb.add('m', G.rbox(1.35, .07, .07, .02), { p: [0, .02, .02 + q * .77], c: S.gold, k: ME }); for (const q of [-1, 1]) lb.add('m', G.rbox(.07, .07, .82, .02), { p: [q * .64, .02, .4], c: S.gold, k: ME }); lb.add('m', G.oct(.1, 0), { p: [0, -.005, .4], s: [1.6, .3, 1], c: S.gold, k: ME }); lb.add('m', G.rbox(.22, .26, .06, .02), { p: [0, -.04, .83], c: S.gold, k: ME }); lb.add('m', G.oct(.06, 0), { p: [0, -.03, .87], c: S.glow, k: [0, .8, 0, 0] }); addMesh(lid, lb, g.userData.mat); lid.position.set(0, .6, -.4); g.add(lid); const h = glowSprite(0xffc050, 3, 0); h.position.set(0, .9, .1); g.add(h); g.userData.lid = lid; const st = { v: 0 }; g.userData.tick = t => { h.material.opacity = st.v * (.7 + Math.sin(t * 3) * .08); };
    stageTicks.add(() => g.userData.tick(T)); g.userData.open = ms => { tweenRaw(st, { v: 1 }, ms || 1100, 'in', 'core'); return tweenRaw(lid, { 'rotation.x': -1.7 }, ms || 1100, 'back', 'core').then(() => { const p = g.getWorldPosition(new THREE.Vector3()); p.y += 1; burst(p, 0xffc860, 60, { speed: 2.4, up: 1.6, life: 1.4 }); }); }; g.userData.close = () => { lid.rotation.x = 0; st.v = 0; }; return g;
  }

  // ---- five carved animals, feet on y=0, ≈1.2 high
  const ANIMAL_RY = { cat: .5, bird: .85, snake: -.3, monkey: .32, turtle: .85 };
  const ANIMAL = {
    cat(b) { const c = 0x26232c, K = [.32, 0, 0, .25], A = (g, p, o) => b.add('m', g, Object.assign({ p, c, k: K, uv: 1 }, o || {}));   // seated Bastet
      A(taper([[0, .22, -.2], [0, .42, -.1], [0, .66, .04], [0, .84, .09]], u => .25 - u * .12, 20, 18), [0, 0, 0]); mirror(q => { A(G.sph(.19, 16, 12), [q * .13, .18, -.12], { s: [.72, 1, 1.25] }); A(G.cap(.055, .14, 4, 10), [q * .15, .045, .1], { r: [Math.PI / 2, 0, 0] }); A(taper([[q * .075, .62, .1], [q * .075, .32, .19], [q * .075, .05, .2]], u => .062 - u * .012, 12, 10), [0, 0, 0]); A(G.sph(.055, 10, 8), [q * .075, .035, .235], { s: [1, .6, 1.4] }); A(G.cone(.075, .24, 10), [q * .095, 1.16, .07], { r: [-.05, 0, -q * .16], s: [1, 1, .5] }); A(G.cone(.042, .16, 10), [q * .095, 1.15, .095], { r: [-.05, 0, -q * .16], s: [1, 1, .4], c: GOLD, k: ME }); A(G.sph(.028, 8, 6), [q * .062, .985, .235], { s: [1.4, .7, .5], c: 0xffc850, k: [0, .8, 0, 0] }); A(G.tor(.045, .009, 5, 16), [q * .15, 1.1, .1], { r: [0, 1.2, 0], c: GOLD, k: ME }); });
      A(G.sph(.155, 20, 14), [0, .97, .12], { s: [1, .92, .98] }); A(G.sph(.075, 14, 10), [0, .925, .245], { s: [1.1, .72, .9] }); A(G.tor(.125, .028, 8, 28), [0, .77, .07], { r: [Math.PI / 2 - .3, 0, 0], c: GOLD, k: ME }); A(G.sph(.04, 10, 8), [0, .69, .19], { s: [1.4, .9, .7], c: 0x2a9a8a, k: [.3, .2, 0, 0] }); A(taper([[0, .08, -.34], [.2, .05, -.3], [.3, .045, -.05], [.26, .045, .2], [.16, .045, .3]], u => .045 - u * .012, 22, 8), [0, 0, 0]); },
    bird(b) { const c = 0x274a86, K = [.22, 0, 0, .4], A = (g, p, o) => b.add('m', g, Object.assign({ p, c, k: K, uv: 1 }, o || {}));   // standing falcon
      A(taper([[0, .2, -.1], [0, .45, -.03], [0, .75, .05], [0, .96, .06]], u => .1 + Math.sin(Math.min(1, u * .92 + .16) * Math.PI * .95) * .105, 22, 18), [0, 0, 0]); mirror(q => A(taper([[q * .1, .46, .02], [q * .1, .3, .05], [q * .1, .16, .04]], u => .095 - u * .045, 10, 10), [0, 0, 0])); for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) A(G.sph(.03, 8, 5), [Math.sin((i - 2 + (j % 2) * .5) * .36) * .2, .38 + j * .075, .045 + j * .018 + Math.cos((i - 2) * .36) * .165], { s: [1, 1.3, .35], c: j % 2 ? GOLD : 0x3f6cb0, k: j % 2 ? ME : K }); A(G.sph(.155, 20, 14), [0, 1.02, .08], { s: [1, .95, 1.05] }); A(taper([[0, 1.03, .2], [0, 1.02, .3], [0, .95, .35], [0, .9, .33]], u => .062 * (1 - u * .8), 12, 8), [0, 0, 0], { c: GOLD, k: ME });
      mirror(q => { A(taper([[q * .2, .82, .03], [q * .24, .55, -.1], [q * .16, .2, -.3], [q * .1, .04, -.42]], u => .12 * Math.sin(Math.min(1, .35 + u * .75) * Math.PI) + .015, 20, 10), [0, 0, 0], { s: [1, 1, 1] }); for (let i = 0; i < 4; i++) A(tube([[q * (.3 - i * .012), .74 - i * .09, .0 - i * .03], [q * (.3 - i * .015), .52 - i * .1, -.12 - i * .03], [q * (.2 - i * .01), .26 - i * .05, -.27 - i * .02]], .011, 10, 4), [0, 0, 0], { c: GOLD, k: ME }); A(G.sph(.033, 10, 8), [q * .118, 1.05, .17], { s: [.6, 1, 1], c: 0xffc850, k: [0, .8, 0, 0] }); A(taper([[q * .13, 1.0, .18], [q * .145, .92, .15], [q * .12, .86, .18]], () => .014, 8, 5), [0, 0, 0], { c: GOLD, k: ME }); A(G.cyl(.05, .042, .2, 10), [q * .1, .12, .04], { c: GOLD, k: ME }); for (let i = 0; i < 3; i++) A(G.cap(.024, .1, 3, 8), [q * .1 + (i - 1) * .045, .025, .12], { r: [Math.PI / 2, 0, (i - 1) * .3], c: GOLD, k: ME }); });
      A(G.tbox(.2, .04, .14, .04, .4, .1), [0, .02, -.44], { r: [.42, 0, 0] }); A(lathe([[.1, 0], [.13, .1], [.11, .2], [.05, .29], [.055, .33], [0, .35]], 18), [0, 1.13, .05], { r: [-.14, 0, 0], c: 0xe8e0d0, k: [.1, 0, 0, .4] }); A(G.tor(.115, .022, 6, 24), [0, 1.14, .06], { r: [Math.PI / 2 - .14, 0, 0], c: GOLD, k: ME }); for (let i = 0; i < 3; i++) A(G.tor(.2 - i * .02, .016, 6, 26), [0, .74 + i * .055, .07], { r: [Math.PI / 2 - .3, 0, 0], c: i % 2 ? 0xb04028 : GOLD, k: i % 2 ? K : ME }); },
    snake(b) { const c = 0x2c8a64, K = [.25, 0, 0, .35], A = (g, p, o) => b.add('m', g, Object.assign({ p, c, k: K, uv: .8 }, o || {})), P = []; for (let i = 0; i <= 40; i++) { const u = i / 40, a = u * TAU * 2.2 + 2.2, r = lerp(.33, .15, u); P.push([Math.cos(a) * r, .075 + u * .3, Math.sin(a) * r - .03]); }   // reared cobra
      A(taper(P, u => u < .14 ? .012 + u * .5 : .083, 80, 12), [0, 0, 0], { fn: (x, y, z) => .85 + .25 * Math.sin(Math.atan2(z, x) * 22) }); A(taper([[.02, .36, .1], [0, .5, -.08], [0, .74, -.1], [0, .96, -.02], [0, 1.08, .08]], u => .085 - u * .01, 22, 12), [0, 0, 0]); const g = new THREE.SphereGeometry(1, 24, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * .3 * (1 - y * .2), y * .33, z * .055 + x * x * .09); } g.computeVertexNormals(); A(g, [0, .86, -.07]); A(g, [0, .85, -.035], { s: [.74, .84, .7], c: 0xd8cc98, k: SM }); for (let i = 0; i < 6; i++) A(G.rbox(.2 - Math.abs(i - 2.5) * .016, .02, .03, .008), [0, .64 + i * .062, .015], { c: GOLD, k: ME });
      A(G.sph(.115, 18, 12), [0, 1.12, .09], { s: [1.02, .72, 1.25] }); A(G.sph(.075, 14, 10), [0, 1.1, .2], { s: [1.05, .62, 1.1] }); mirror(q => { A(G.sph(.024, 8, 6), [q * .08, 1.145, .175], { c: 0xffc850, k: [0, .85, 0, 0] }); A(G.sph(.032, 10, 8), [q * .17, .9, .0], { s: [1, 1.4, .4], c: GOLD, k: ME }); }); A(tube([[0, 1.08, .26], [0, 1.07, .34], [.02, 1.09, .38]], .006, 6, 4), [0, 0, 0], { c: 0xc03030 }); A(tube([[0, 1.08, .26], [0, 1.07, .34], [-.02, 1.09, .38]], .006, 6, 4), [0, 0, 0], { c: 0xc03030 }); },
    monkey(b) { const c = 0x9a5238, K = [.12, 0, 0, .7], F = { c: 0xc07a58, k: [.12, 0, 0, .5] }, A = (g, p, o) => b.add('m', g, Object.assign({ p, c, k: K, uv: 1 }, o || {}));   // seated, one hand to its chin
      A(taper([[0, .14, -.1], [0, .38, -.08], [0, .62, 0], [0, .74, .02]], u => .23 - u * .09, 18, 16), [0, 0, 0]); A(G.sph(.16, 14, 10), [0, .36, .06], { s: [.95, 1.2, .72], ...F }); mirror(q => { A(taper([[q * .13, .12, -.02], [q * .27, .34, .16], [q * .22, .1, .26], [q * .2, .045, .3]], u => .095 - u * .045, 18, 10), [0, 0, 0]); A(G.cap(.045, .12, 4, 8), [q * .2, .04, .34], { r: [Math.PI / 2, 0, 0], ...F }); });
      A(taper([[-.17, .66, .02], [-.29, .5, .06], [-.26, .34, .2]], u => .07 - u * .02, 14, 10), [0, 0, 0]); A(G.sph(.055, 12, 8), [-.255, .34, .22], F); A(taper([[.17, .66, .02], [.3, .5, .1], [.22, .58, .24], [.1, .74, .25]], u => .07 - u * .024, 16, 10), [0, 0, 0]); A(G.sph(.055, 12, 8), [.085, .76, .25], F);
      A(G.sph(.2, 22, 16), [0, .95, .04], { s: [1, .98, .95] }); A(G.sph(.15, 18, 12), [0, .95, .13], { s: [1.02, .9, .7], ...F }); A(G.sph(.1, 16, 10), [0, .88, .2], { s: [1.15, .72, .8], ...F }); A(G.rbox(.09, .012, .02, .004), [0, .862, .285], { c: 0x40201a, k: SM }); mirror(q => { A(G.sph(.085, 14, 10), [q * .215, .97, .02], { s: [.5, 1, .9], ...F }); A(G.tor(.075, .02, 6, 18), [q * .225, .97, .02], { r: [0, Math.PI / 2, 0] }); A(G.sph(.026, 10, 8), [q * .058, .985, .222], { c: 0x1a0c08, k: [.5, 0, 0, 0] }); A(G.sph(.009, 6, 5), [q * .058 + .008, .995, .246], { c: 0xffe0a0, k: [0, .9, 0, 0] }); A(G.cap(.02, .06, 3, 8), [q * .062, 1.035, .2], { r: [0, 0, Math.PI / 2 + q * .15] }); });
      A(G.tor(.15, .025, 8, 28), [0, .745, .03], { r: [Math.PI / 2 - .15, 0, 0], c: GOLD, k: ME }); A(lathe([[.13, 0], [.15, .05], [.1, .11], [.03, .15], [0, .19]], 18), [0, 1.11, .02], { c: GOLD, k: ME }); A(taper([[0, .1, -.26], [-.26, .08, -.34], [-.44, .24, -.22], [-.42, .54, -.18], [-.3, .66, -.2], [-.27, .56, -.2]], u => .042 - u * .012, 30, 8), [0, 0, 0]); },
    turtle(b) { const c = 0x5c7a58, sh = 0x8a6a3a, K = [.12, 0, 0, .6], A = (g, p, o) => b.add('m', g, Object.assign({ p, c, k: K, uv: 1 }, o || {}));   // walking, neck raised
      A(G.dome(.42, 28, 12), [0, .24, -.05], { s: [.95, .98, 1.12], c: sh }); A(G.tor(.41, .05, 8, 36), [0, .25, -.05], { r: [Math.PI / 2, 0, 0], s: [.97, 1.14, 1], c: GOLD, k: ME }); A(G.sph(.4, 20, 10), [0, .24, -.05], { s: [.92, .3, 1.08], c: 0xc8b888 });
      const hex = (th, ph, s) => { const n = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), m = new THREE.Matrix4().compose(new THREE.Vector3(n.x * .42 * .95, .24 + n.y * .42 * .98, -.05 + n.z * .42 * 1.12), q, new THREE.Vector3(1, 1, 1)); b.add('m', new THREE.CylinderGeometry(s * .72, s, .05, 6, 1), { m, c: mixHex(sh, 0x3a7a5a, .55), k: [.2, 0, 0, .5], uv: 1 }); b.add('m', new THREE.TorusGeometry(s * .86, .011, 5, 6), { m: m.clone().multiply(mat4([0, .012, 0], [Math.PI / 2, 0, Math.PI / 6], 1)), c: GOLD, k: ME }); b.add('m', G.sph(.022, 8, 6), { m: m.clone().multiply(mat4([0, .03, 0], null, 1)), c: GOLD, k: ME }); }; hex(0, 0, .15); for (let i = 0; i < 6; i++) hex(.72, i * TAU / 6 + .5, .14); for (let i = 0; i < 10; i++) hex(1.24, i * TAU / 10, .085);
      A(taper([[0, .24, .34], [0, .3, .5], [0, .44, .6], [0, .56, .64]], u => .1 - u * .025, 16, 12), [0, 0, 0]); A(G.sph(.1, 18, 12), [0, .61, .68], { s: [.92, .82, 1.2] }); mirror(q => { A(G.sph(.022, 8, 6), [q * .072, .645, .73], { c: 0xffc850, k: [0, .8, 0, 0] }); A(taper([[q * .28, .22, .24], [q * .46, .14, .36], [q * .52, .03, .44]], u => .1 - u * .035, 12, 10), [0, 0, 0]); A(taper([[q * .28, .2, -.32], [q * .43, .12, -.42], [q * .46, .03, -.5]], u => .09 - u * .03, 12, 10), [0, 0, 0]); }); A(G.cone(.05, .2, 8), [0, .2, -.6], { r: [-1.9, 0, 0] }); },
  };

  // ---- pointer
  const picks = new Map(), drags = new Map(); let ray = null, down = null, hoverOn = null;
  const evXY = e => { const r = host.getBoundingClientRect(); return [(e.clientX - r.left) / W * 2 - 1, -((e.clientY - r.top) / H * 2 - 1)]; };
  const seen = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === stage) return true; } return true; };
  function hitTest(map, e, slop) { if (!map.size || !alive) return null; ray = ray || new THREE.Raycaster(); const [x, y] = evXY(e), px = 2 / W, py = 2 / H, tries = [[0, 0]]; if (slop) for (let i = 0; i < 8; i++) { const a = i * TAU / 8; tries.push([Math.cos(a) * slop * px, Math.sin(a) * slop * py]); }
    const objs = [...map.keys()].filter(seen); for (const [a, b] of tries) { ray.setFromCamera(new THREE.Vector2(x + a, y + b), camera); const hs = ray.intersectObjects(objs, true); for (const h of hs) { if (!seen(h.object)) continue; let o = h.object; while (o && !map.has(o)) o = o.parent; if (o) return { o, h }; } } return null; }
  const floorPt = e => { ray = ray || new THREE.Raycaster(); const [x, y] = evXY(e); ray.setFromCamera(new THREE.Vector2(x, y), camera); const p = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null; };
  function onDown(e) { if (cineRun) return; const d = hitTest(drags, e, isTouch ? 12 : 0); down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, drag: d && d.o }; if (d) { try { cv.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } const h = drags.get(d.o); if (h && h.start) h.start(floorPt(e) || d.h.point, d.h); } }
  function onMove(e) { if (down && down.drag && down.id === e.pointerId) { const h = drags.get(down.drag), p = floorPt(e); if (h && h.move && p) h.move(p, e); return; } if (e.pointerType === 'mouse' && !cineRun) { const h = hitTest(picks, e, 0) || hitTest(drags, e, 0), o = h ? h.o : null; if (o !== hoverOn) { if (hoverOn && hoverOn.userData.onHover) hoverOn.userData.onHover(false); hoverOn = o; if (o && o.userData.onHover) o.userData.onHover(true); cv.style.cursor = o ? 'pointer' : ''; } } }
  function onUp(e) { const d = down; down = null; if (!d || d.id !== e.pointerId) return; if (d.drag) { const h = drags.get(d.drag); if (h && h.end) h.end(floorPt(e), e); if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14 || !picks.has(d.drag)) return; } if (cineRun || e.type === 'pointercancel' || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 16 || performance.now() - d.t > 900) return; const h = hitTest(picks, e, isTouch || e.pointerType === 'touch' ? 16 : 5); if (h) { const f = picks.get(h.o); if (f) f(h.h, e); } }

  function clearStage() {
    if (!inited) return; dropFoes(); picks.clear(); drags.clear(); stageTicks.clear(); hoverOn = null; if (cv) cv.style.cursor = '';
    for (let i = timers.length - 1; i >= 0; i--) if (timers[i].scope !== 'core') timers.splice(i, 1);
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].scope === 'stage') tweens.splice(i, 1)[0].done();
    for (const o of [...stage.children]) { stage.remove(o); o.traverse(q => { if (q.geometry && !q.isSprite && !q.userData.shared && ![...gCache.values()].includes(q.geometry)) q.geometry.dispose(); if (q.isSprite && !q.userData.keep) q.material.dispose(); }); }
    for (const m of own.splice(0)) m.dispose(); stage.position.set(0, 0, 0); stage.rotation.set(0, 0, 0); stage.scale.setScalar(1);
  }
  Object.assign(kit, {
    palette: () => Object.assign({}, pal()), mat: kitMat, prop: PROP, label, plaque: kitPlaque, glow: glowSprite, burst: (p, c, n, o) => burst(A3(p), c, n, o), tween: (o, to, ms, e) => tweenRaw(o, to, ms, e, 'stage'), later: (ms, fn) => later(ms, fn, 'stage'),
    onPick: (o, fn) => { picks.set(o, fn); }, offPick: o => { picks.delete(o); }, onDrag: (o, h) => { if (h) drags.set(o, h); else drags.delete(o); }, offDrag: o => { drags.delete(o); }, setShot: (s, ms) => setShot(Object.assign({ fit: 4.4 }, s), ms), toScreen: v => toScreen(A3(v)), shake: a => { cam.shake = Math.max(cam.shake, a === undefined ? .4 : a); }, tick: fn => { stageTicks.add(fn); return () => stageTicks.delete(fn); }, colors: LCOL, region: () => region,
  });

  // ================================================================ cinematics
  /* A sequence is authored data: beats (seconds), shots (each a camera spline with its own easing,
     region and mood) and cues (one-shot actions). The clock is the render clock, so picture and
     onBeat never disagree. Beat times match RelicAudio.cueBeats(). Every sequence ends in a real
     mode, and cineSkip() jumps to exactly that end state.                                          */
  let cineRun = null, emblem = null, relicObj = null;
  // spline through keys [u, [x,y,z], [lx,ly,lz], fov] — Hermite with finite-difference tangents on uneven u
  function track3(keys, idx, u, out) {
    let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1] || a, h = b[0] - a[0] || 1, t = clamp((u - a[0]) / h, 0, 1), A = keys[i - 1] || a, B = keys[i + 2] || b;
    const val = (k, c) => idx === 3 ? k[3] : k[idx][c], n = idx === 3 ? 1 : 3, t2 = t * t, t3 = t2 * t;
    for (let c = 0; c < n; c++) { const p0 = val(a, c), p1 = val(b, c), s = (p1 - p0) / h, m0 = A === a ? s : (s + (p0 - val(A, c)) / (a[0] - A[0])) / 2, m1 = B === b ? s : (s + (val(B, c) - p1) / (B[0] - b[0])) / 2; out[c] = (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * p1 + (t3 - t2) * h * m1; }
    return out;
  }
  function enter(id, md, over) { const E = envs[id]; if (!E || !E.ready) return; region = id; env = E; mode = md; if (moodTw) { const d = moodTw.done; moodTw = null; d(); } mood = moodOf(id, md); if (over) moodTo(over, 0); dress(); if (E.gate) E.gate.set(1); flamesTo(1, 0); }
  function flamesTo(v, ms) { if (!env) return; for (const g of [env.vista, env.court]) { if (!g) continue; for (const k of ['flames', 'halos']) { const o = g.userData[k]; if (o) tweenRaw(o.userData.u.uI, { value: v }, ms, 'sine', 'core'); } } }
  // compass emblem: lives in camera space above the black veil
  function getEmblem() {
    if (emblem) return emblem; const g = new THREE.Group(), s = 1024, c = canvasOf(s), x = c.getContext('2d', CPU2D); x.translate(s / 2, s / 2); x.scale(s / 2, s / 2); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
    for (const [r, w] of [[.96, .008], [.9, .003], [.7, .004], [.66, .002], [.3, .004]]) { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); } for (let i = 0; i < 72; i++) { const a = i * TAU / 72; x.lineWidth = i % 6 ? .003 : .007; x.beginPath(); x.moveTo(Math.cos(a) * .9, Math.sin(a) * .9); x.lineTo(Math.cos(a) * (i % 6 ? .87 : .83), Math.sin(a) * (i % 6 ? .87 : .83)); x.stroke(); }
    for (const [n, off, l, w, al] of [[8, Math.PI / 8, .5, .045, .5], [4, Math.PI / 4, .66, .08, .75], [4, 0, .82, .1, 1]]) for (let i = 0; i < n; i++) { x.save(); x.rotate(i * TAU / n + off); x.globalAlpha = al; x.beginPath(); x.moveTo(0, -l); x.lineTo(w, -w * 1.2); x.lineTo(0, 0); x.closePath(); x.fill(); x.globalAlpha = al * .35; x.beginPath(); x.moveTo(0, -l); x.lineTo(-w, -w * 1.2); x.lineTo(0, 0); x.closePath(); x.fill(); x.restore(); }
    const d = x.getImageData(0, 0, s, s).data, pts = [], r = rngOf(41); for (let k = 0; k < 90000 && pts.length < 1100 * 3; k++) { const px = r() * s | 0, py = r() * s | 0; if (d[(py * s + px) * 4 + 3] > 70) pts.push(px / s * 2 - 1, 1 - py / s * 2, r()); }
    const n = pts.length / 3, st = []; for (let i = 0; i < n; i++) { const a = r() * TAU, q = 1.2 + r() * 2.6; st.push(Math.cos(a) * q, Math.sin(a) * q * .7 - .2, r()); }
    const u = { uMap: { value: texOf(c, false, false) }, uA: { value: 0 }, uCol: { value: new THREE.Color(0xffc466) }, uSweep: { value: 0 } }, flat = (f, uu) => { const m = shader({ add: true, u: uu, v: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, f }); m.depthTest = false; return m; };
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flat(`varying vec2 vU; uniform sampler2D uMap; uniform float uA, uSweep; uniform vec3 uCol; void main(){ float a = texture2D(uMap, vU).a; float d = vU.x * .7 + (1. - vU.y) * .3; float sw = exp(-pow((d - uSweep) * 9., 2.)); gl_FragColor = vec4(uCol * a * uA * (.75 + sw * 3.5), 1.); ${OUT} }`, u)); dial.renderOrder = 101;
    const nu = { uA: { value: 0 }, uCol: u.uCol }, needle = new THREE.Mesh(new THREE.PlaneGeometry(.5, 2), flat(`varying vec2 vU; uniform float uA; uniform vec3 uCol; void main(){ vec2 p = (vU - .5) * vec2(.5, 2.); float y = abs(p.y); float w = .055 * (1. - y / .84); float in1 = smoothstep(w, w - .008, abs(p.x)) * step(y, .84); float facet = p.x > 0. ? 1. : .45; float gl = exp(-abs(p.x) * 30.) * exp(-y * 1.7) * .4; float tip = exp(-length(p - vec2(0., .8)) * 16.) * 1.5; vec3 c = mix(uCol, vec3(1., .95, .85), step(0., p.y) * .7) * in1 * facet * 1.3 + uCol * (gl + tip); gl_FragColor = vec4(c * uA, 1.); ${OUT} }`, nu)); needle.renderOrder = 103;
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); pg.setAttribute('aS', new THREE.Float32BufferAttribute(st, 3)); const pu = { uU: { value: 0 }, uA: { value: 0 }, uCol: u.uCol, uPx: { value: 1 }, uMap: { value: sharedTex().soft } };
    const pm = shader({ add: true, u: pu, v: `attribute vec3 aS; uniform float uU, uPx, uTime; varying float vA; void main(){ float k = clamp(uU * 1.6 - position.z * .6, 0., 1.); float e = 1. - pow(1. - k, 3.); float a = (1. - e) * (2.2 + aS.z * 2.); vec2 q = mix(aS.xy, position.xy, e); q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q; q += vec2(sin(uTime * 2. + aS.z * 40.), cos(uTime * 1.7 + aS.z * 30.)) * .03 * (1. - e); vA = smoothstep(0., .15, k) * (.5 + aS.z); gl_PointSize = uPx * (2.2 + aS.z * 4.) * (1.6 - e * .7); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 0., 1.); }`, f: `varying float vA; uniform sampler2D uMap; uniform vec3 uCol; uniform float uA; void main(){ gl_FragColor = vec4(uCol * texture2D(uMap, gl_PointCoord).r * vA * uA * 1.6, 1.); ${OUT} }` }); pm.depthTest = false;
    const dust = new THREE.Points(pg, pm); dust.renderOrder = 102; for (const o of [dial, needle, dust]) { o.frustumCulled = false; o.raycast = () => {}; g.add(o); } g.visible = false; camera.add(g); g.position.z = -3;
    return emblem = { g, dial: u, needle: nu, nm: needle, dust: pu };
  }
  function stepEmblem() { const e = emblem; if (!e) return; const on = e.dial.uA.value > .002 || e.needle.uA.value > .002 || e.dust.uA.value > .002; e.g.visible = on; if (!on) return; const k = Math.tan(camera.fov * Math.PI / 360) * 3 * .66 * Math.min(1, W / H * 1.35); e.g.scale.setScalar(k); e.g.position.y = k * .16; e.dust.uPx.value = H * DPR / 800; }
  // the relic revealed after a guardian falls
  function getRelic() {
    if (!relicObj) { const S = PAL.dunes, b = new Bag(); b.add('m', G.oct(.3, 0), { s: [1, 1.5, 1], c: 0xffffff, k: [.35, .5, 0, 0] }); for (const [r, w, rx, ry] of [[.52, .03, .3, .2], [.64, .022, 1.2, .5], [.74, .016, .7, 1.4]]) b.add('m', G.tor(r, w, 8, 64), { r: [rx, ry, 0], c: S.gold, k: ME }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; b.add('m', G.oct(.045, 0), { p: [Math.cos(a) * .4, 0, Math.sin(a) * .4], c: S.gold, k: ME }); } const p = plainTex(), m = uber({ vc: true, map: p.map, normalMap: p.normalMap, rough: .2, rim: 1.4 }), me = new THREE.Mesh(b.geo('m'), m), g = new THREE.Group(); g.add(me); const h = glowSprite(0xffd890, 4.4, .55), h2 = glowSprite(0xffffff, 1.6, .5); g.add(h, h2); const sh = shafts(Array.from({ length: 7 }, (_, i) => { const a = i * TAU / 7; return { a: [Math.cos(a) * .1, Math.sin(a) * .1, 0], b: [Math.cos(a) * 3, Math.sin(a) * 3, 0], w0: .04, w1: .5, o: .5 }; }), 0xffdc9c); sh.matrixAutoUpdate = true; g.add(sh); g.visible = false; fxRoot.add(g); relicObj = { g, me, sh, h, u: m.userData.u }; }
    return relicObj;
  }
  const hideExtras = () => { if (relicObj) relicObj.g.visible = false; if (emblem) { emblem.dial.uA.value = emblem.needle.uA.value = emblem.dust.uA.value = 0; } };

  const TL = {   // authored beat times, seconds
    opening: [['start', 0], ['needle', 1], ['dunes', 3], ['line1', 4], ['jungle', 10.5], ['line2', 11.4], ['bazaar', 18], ['line3', 18.8], ['line4', 22], ['riser', 24.4], ['title', 26]],
    region_intro: [['start', 0], ['name', 3.5], ['line1', 5], ['line2', 8.2], ['impact', 11]], region_intro_short: [['name', .5], ['line1', 1], ['impact', 2]],
    travel: [['impact', .75]], boss_intro: [['dark', 0], ['eyes', 3], ['name', 4.2], ['roar', 5.6], ['impact', 7.6]], boss_ask: [['impact', .5]],
    victory: [['impact', .3], ['reveal', 4.2], ['finale', 6]], defeat: [['name', 2.2], ['impact', 3]], mastery: [['impact', .5]],
  };
  const LEN = { opening: 30, region_intro: 14, region_intro_short: 4, travel: 1.6, boss_intro: 8.5, boss_ask: 2.2, victory: 9.5, defeat: 5, mastery: 1.5 };
  const cineBeats = (name, o) => (TL[name + (o && o.short ? '_short' : '')] || TL[name] || []).map(b => ({ label: b[0], t: b[1] }));
  const mapEnd = () => { const s = cam0.map; return [s.pos, s.look, s.fov]; };

  // per-region camera work. Shot = [t0, t1, ease, keys]; keys = [u, pos, look, fov]
  const REEL = {
    opening: {
      dunes: [[0, [-31, 3.2, -60], [-20, 5, -86], 34], [.38, [-22, 5.4, -58], [-17, 7, -96], 36], [.72, [-8, 12, -46], [-26, 15, -130], 42], [1, [4, 16.5, -33], [-32, 17, -150], 46]],
      jungle: [[0, [6.4, 1.1, 8.2], [1, 2.4, -8], 50], [.34, [2.4, 1.9, 1], [0, 3.4, -12], 48], [.62, [0, 2.5, -9.6], [-3, 9, -40], 52], [1, [-3, 5.6, -27], [-9, 24, -66], 50]],
      bazaar: [[0, [13, 21, -14], [27, 38, -54], 34], [.3, [8, 17, -6], [9, 18, -50], 42], [.66, [2.2, 8.4, 4.6], [0, 5.4, -20], 48], [1, [0, 2.5, 7.4], [0, 3.5, -12], 44]],
      rise: [[0, [0, 2.5, 7.4], [0, 3.5, -12], 44], [1, [0, 3.4, 3.2], [7, 14, -18], 58]],
    },
    intro: {
      dunes: { a: [[0, [26, 20, -40], [-40, 16, -150], 38], [1, [10, 14, -34], [-44, 20, -150], 34]], b: [[0, [-2.6, .5, 8.6], [-3.4, 2.6, -4], 40], [.5, [-1.4, 1.1, 5], [2.4, 3, -8], 42], [1, [2.6, 1.7, 2.4], [3.6, 2.2, -8], 34]] },
      jungle: { a: [[0, [22, 9, -14], [-6, 17, -66], 40], [1, [12, 12, -20], [-8, 22, -66], 36]], b: [[0, [-1.6, .5, 7.2], [-5, 2.4, -4], 40], [.5, [-1.8, 1, 4.6], [-3, 2.5, -7], 40], [1, [1.8, 1.5, 1.6], [2.9, 1.5, -8.5], 34]] },
      bazaar: { a: [[0, [-26, 18, -10], [6, 17, -62], 40], [1, [-13, 14, -15], [10, 19, -62], 36]], b: [[0, [-5.2, 4.8, 9], [-5.2, 4.2, 4], 40], [.5, [-4.4, 2.6, 5], [0, 3.6, -8], 44], [1, [-1.8, 1.7, 2.2], [-3.9, 3.9, -6], 36]] },
    },
    gate: [[0, [0, 1.0, 5.6], [0, 3.2, -10], 46], [.42, [0, 1.5, 2.6], [0, 3.1, -10], 40], [1, null, null, null]],   // last key = map framing
  };
  // slow-in, steady, slow-out: integral of a trapezoid speed profile
  const glide = (a, b) => t => { const k = 1 / (1 - a / 2 - b / 2); return t < a ? k * t * t / (2 * a) : t > 1 - b ? 1 - k * (1 - t) * (1 - t) / (2 * b) : k * (t - a / 2); };

  function settle(md, natural) { hideExtrasExcept(md); if (env && env.gate) env.gate.set(1); flamesTo(1, 0); fadeTo('black', 0, natural ? 500 : 0); fadeTo('v', 0, natural ? 500 : 0); mode = md; dress(); moodTo(md, natural ? 1100 : 0); setShot(shotOf(md), natural ? 1100 : 0, 'inOut'); }
  const hideExtrasExcept = md => { if (md === 'victory' && relicObj) { relicObj.g.visible = false; } if (md !== 'title') hideExtras(); };

  const SCORE = {
    opening() {
      const e = getEmblem(), tw = (o, to, ms, k) => tweenRaw(o, to, ms, k, 'core');
      return { shots: [[3, 10.5, glide(.05, .02), REEL.opening.dunes], [10.5, 18, glide(.04, .02), REEL.opening.jungle], [18, 24.4, glide(.03, .3), REEL.opening.bazaar], [24.4, 26, EASE.inCubic, REEL.opening.rise], [26, 30, EASE.outCubic, [[0, [-2.4, 1.3, 16.4], [.5, 4.6, -8], 46], [1, cam0.title.pos, cam0.title.look, cam0.title.fov]]]],
        cues: [[0, () => { fade.black = 1; fade.v = 0; hideExtras(); e.nm.rotation.z = 2.4; }], [.7, () => { tw(e.needle.uA, { value: 1 }, 500, 'out'); tw(e.nm.rotation, { z: -.5 }, 900, 'inOut').then(() => tw(e.nm.rotation, { z: .24 }, 500, 'inOut')).then(() => tw(e.nm.rotation, { z: 0 }, 420, 'inOut')); }], [1.0, () => { tw(e.dial.uA, { value: .5 }, 1100); tw(e.dial.uSweep, { value: 1.2 }, 1500, 'linear'); }], [2.55, () => { tw(e.needle.uA, { value: 0 }, 420); tw(e.dial.uA, { value: 0 }, 420); }],
          [3, () => { fade.black = 0; enter('dunes', 'title', { exp: .84, fogD: .0052 }); }], [10.5, () => { hideExtras(); enter('jungle', 'title', { exp: .9, shaft: 1.2 }); }], [18, () => { enter('bazaar', 'title', { exp: .98 }); flamesTo(.15, 0); flamesTo(1.15, 4200); }],
          [24.4, () => { e.dust.uU.value = 0; tw(e.dust.uA, { value: 1 }, 500); tw(e.dust.uU, { value: 1 }, 1700, 'in'); fadeTo('black', .88, 1450, 'in'); }],
          [26, () => { enter('dunes', 'title', { exp: .4, sat: .85 }); fade.black = .35; fadeTo('black', 0, 1200, 'out'); moodTo('title', 3600); e.dial.uSweep.value = -.2; e.needle.uA.value = 1; e.nm.rotation.z = .5; tw(e.nm.rotation, { z: 0 }, 1400, 'back'); e.dial.uA.value = 1.8; tw(e.dial.uA, { value: .55 }, 900, 'out'); tw(e.dial.uSweep, { value: 1.3 }, 1700, 'inOut'); tw(e.dust.uA, { value: 0 }, 900); }], [28.4, () => { tw(e.dial.uA, { value: 0 }, 1500); tw(e.needle.uA, { value: 0 }, 1500); }]],
        end(nat) { if (!nat) { if (envs.dunes && envs.dunes.ready) { region = 'dunes'; env = envs.dunes; } hideExtras(); } settle('title', nat); } };
    },
    region_intro(o) {
      const R1 = REEL.intro[region], me = mapEnd(), gate = REEL.gate.map(k => k.slice()), Y = env.id === 'bazaar' ? .2 : 0; gate[2] = [1, me[0], me[1], me[2]]; gate[1][1] = [0, 1.5 + Y, 2.6];
      const open = ms => { const g = env.gate, st = { v: 0 }, p = new THREE.Vector3(0, .1, -10), t0 = T; g.set(0); const tk = () => { if ((T - t0) * 1000 > ms || !cineRun) return frameFns.delete(tk); g.set(st.v); cam.shake = Math.max(cam.shake, .13); for (let i = 0; i < 4; i++) emit(rnd(-2.4, 2.4), .1, -9.8, rnd(-.6, .6), rnd(.3, 1.6), rnd(.4, 2), rnd(.7, 1.5), rnd(1.5, 3.2), lin(PAL[region].stone).map(v => v * .5), .4, 1); }; frameFns.add(tk); tweenRaw(st, { v: 1 }, ms, 'inOut', 'core').then(() => { if (g) g.set(1); }); burst(p, PAL[region].glow, 70, { speed: 4, spread: 1.6, life: 1.6, up: 1.6, grav: .6 }); };
      if (o.short) return { shots: [[0, 4, glide(.05, .4), gate]], cues: [[0, () => { enter(region, 'map', { exp: MOOD[region].base.exp * .7 }); fade.black = 1; fadeTo('black', 0, 700); env.gate.set(0); flamesTo(.1, 0); flamesTo(1, 1500); moodTo('map', 2600); }], [2, () => { open(1500); cam.shake = .5; }]], end: nat => settle('map', nat) };
      return { shots: [[0, 5, glide(.02, .1), R1.a], [5, 9.4, glide(.03, .12), R1.b], [9.4, 14, glide(.06, .35), gate]],
        cues: [[0, () => { enter(region, 'title', { fogD: MOOD[region].base.fogD * .8 }); fade.black = 1; fadeTo('black', 0, 1300); }], [5, () => { env.gate.set(0); flamesTo(0, 0); flamesTo(1.1, 3000); moodTo({ exp: mood.exp * .8, back: .3 }, 0); }], [9.4, () => { env.gate.set(0); }], [11, () => { open(2300); cam.shake = .7; moodTo('map', 2200); }]], end: nat => settle('map', nat) };
    },
    travel(o) {
      const c = [camOut.p.toArray(), camOut.l.toArray(), cam.f], hi = c[0][1] > 5; return { travel: true, shots: [[0, .85, EASE.inCubic, [[0, c[0], c[1], c[2]], [.55, [0, hi ? 4.4 : 2.4, hi ? 1.5 : 1], [0, 2.8, -14], 54], [1, [0, 2.3, -8.6], [0, 2.8, -24], 66]]]],
        cues: [[.28, () => { fadeTo('v', 1, 420, 'in'); }], [.72, () => { fade.v = 1; }], [.8, () => { if (o.mode) setMode(o.mode, o.modeOpts); }], [1.5, r => { if (!r.free) later(4000, () => { if (fade.v > .9) fadeTo('v', 0, 600); }, 'core'); }]], end(nat) { if (!nat) { if (o.mode && !cineFree) setMode(o.mode, Object.assign({}, o.modeOpts, { cut: true })); else fade.v = 0; } } };
    },
    boss_intro(o) {
      const F = foeMap.get(o.uid) || [...foeMap.values()][0], s = F ? F.s : 2, h = F ? F.f.top * s : 4, z = F ? F.home.z : -2.3, B = shotOf('boss'), fz = z + .6 * s, tw = (q, to, ms, k) => tweenRaw(q, to, ms, k, 'core');
      return { shots: [[0, 4.1, glide(.04, .06), [[0, [h * 1.15, .5, z + h * .8], [h * .2, h * .3, z], 40], [.5, [h * .8, .6, z + h * 1.35], [0, h * .5, z], 40], [1, [h * .2, h * .42, z + h * 1.5], [0, h * .62, z], 34]]], [4.1, 7.5, glide(.08, .0), [[0, [-h * .65, .5, z + h * 1.55], [0, h * .52, z], 42], [.44, [-h * .4, .55, z + h * 1.45], [0, h * .56, z], 39], [1, [-h * .1, .6, z + h * 1.15], [0, h * .58, fz], 50]]], [7.5, 8.5, EASE.outExpo, [[0, [-h * .1, .6, z + h * 1.15], [0, h * .58, fz], 50], [1, B.pos, B.look, B.fov]]]],
        cues: [[0, () => { enter(region, 'boss', { keyI: .12, hemiI: .2, rimI: 2.2, lampI: 1.5, exp: .85, skyI: .4, glow: .5, shaft: .5 }); fade.black = 1; fadeTo('black', 0, 900); flamesTo(.06, 0); if (F) { F.wake = 0; F.eyeOff = 0; F.dis = 0; F.g.position.copy(F.home); } }],
          [3, () => { if (F) { F.eyeOff = 0; tw(F, { eyeOff: 1.15 }, 260, 'out'); burst(V(0, h * .8, fz + .4), F.L.glow, 34, { speed: 1.6, life: 1.4, grav: -.2 }); lights.pop.color.set(F.L.glow); lights.pop.position.set(0, h * .8, fz + 1.4); lights.pop.intensity = 16; } cam.shake = .25; }], [4.1, () => { moodTo({ keyI: .5, hemiI: .45, lampI: 10, glow: 1 }, 1200); flamesTo(.6, 1200); if (F) { tw(F, { wake: 1 }, 1200); } }],
          [5.6, () => { cam.shake = 1.5; moodTo('boss', 900); flamesTo(1.5, 220); if (F) { tw(F, { atk: .8, tele: 1 }, 260, 'out').then(() => tw(F, { atk: 0 }, 900, 'inOut')); } for (let i = 0; i < 90; i++) { const a = Math.random() * TAU; emit(Math.cos(a) * 1.4, rnd(0, .4), z + Math.sin(a) * 1.4, Math.cos(a) * rnd(2, 6), rnd(.2, 2), Math.sin(a) * rnd(2, 6), rnd(.6, 1.6), rnd(1.6, 3.6), lin(PAL[region].stone).map(v => v * .4), .5, 1.6); } }], [6.3, () => { cam.shake = Math.max(cam.shake, .6); }], [7.6, () => { cam.shake = .8; flamesTo(1, 700); if (F) tw(F, { tele: 0 }, 600); }]],
        end(nat) { if (F) { F.wake = 1; F.atk = F.tele = 0; F.dis = 0; delete F.eyeOff; } settle('boss', nat); } };
    },
    boss_ask(o) {
      const F = foeMap.get(o.uid) || [...foeMap.values()][0], s = F ? F.s : 2, h = F ? F.f.top * s : 4, z = F ? F.home.z : -2.3, pk = W < H ? 1.32 : 1, c = [camOut.p.toArray(), camOut.l.toArray(), cam.f];
      return { shots: [[0, 2.2, glide(.1, .7), [[0, c[0], c[1], c[2]], [.45, [h * .12, h * .5, z + h * 1.4 * pk], [0, h * .6, z], 36], [1, [h * .06, h * .58, z + h * 1.15 * pk], [0, h * .62, z], 34]]]], cues: [[0, () => { moodTo({ keyI: mood.keyI * .45, hemiI: mood.hemiI * .6, back: .72, sat: .8 }, 700); if (F) { tweenRaw(F, { ask: 1, spd: .22 }, 700, 'inOut', 'core'); } }], [.5, () => { if (F) { burst(V(0, h * .82, z + s), F.L.glow, 30, { speed: 1.2, life: 1.6, grav: -.15 }); } }]], end(nat) { if (F) { F.spd = 1; if (!o.hold) tweenRaw(F, { ask: 0 }, nat ? 900 : 0, 'inOut', 'core'); } if (o.hold) { mode = 'boss'; if (!nat) setShot({ pos: [h * .06, h * .58, z + h * 1.15 * pk], look: [0, h * .62, z], fov: 34, fit: 0 }, 0); } else settle('boss', nat); } };
    },
    victory(o) {
      const F = foeMap.get(o.uid) || [...foeMap.values()][0], s = F ? F.s : 2, h = F ? F.f.top * s : 4, z = F ? F.home.z : -2.3, e = shotOf('victory'), rel = getRelic(), tw = (q, to, ms, k) => tweenRaw(q, to, ms, k, 'core'), rp = V(0, 2.2, z + .5);
      return { shots: [[0, 3.9, glide(.02, .1), [[0, [h * .6, .7, z + h * 1.4], [0, h * .5, z], 44], [.5, [-h * .15, .8, z + h * 1.5], [0, h * .45, z], 42], [1, [-2.6, 1.4, z + 5.4], [0, 1.7, z], 38]]], [3.9, 6.2, glide(.1, .1), [[0, [-1.5, 1.2, z + 5.2], [0, 1.4, z], 38], [1, [.3, 1.9, z + 4.2], [0, 2.3, z + .4], 34]]], [6.2, 9.5, glide(.35, .3), [[0, [.3, 1.9, z + 4.2], [0, 2.3, z + .4], 34], [.45, [.2, 4.4, z + 8], [0, 4, -10], 44], [1, e.pos, e.look, e.fov]]]],
        cues: [[0, () => { mode = 'victory'; dress(); foes.visible = true; rel.g.visible = false; }], [.3, () => { if (F) { F.spd = .2; enemyFx(F.uid, 'die', { ms: 3300 }); } cam.shake = 1; moodTo({ sat: .55, exp: mood.exp * 1.05 }, 200); }], [1.4, () => { moodTo('victory', 2800); flamesTo(1.3, 1200); }], [3.9, () => { rel.u.uEmisCol.value.set(PAL[region].glow); rel.sh.userData.u.uCol.value.set(PAL[region].glow); rel.sh.userData.u.uI.value = composer ? 1 : .45; rel.h.material.opacity = composer ? .55 : .3; rel.g.visible = true; rel.g.position.set(rp.x, .2, rp.z); rel.g.scale.setScalar(.01); tw(rel.g.position, { y: rp.y }, 1300, 'outCubic'); tw(rel.g.scale, { x: 1, y: 1, z: 1 }, 700, 'back'); const tk = () => { if (!rel.g.visible) return frameFns.delete(tk); rel.me.rotation.set(T * .5, T * .9, 0); rel.sh.rotation.z = T * .12; rel.sh.lookAt(camera.position); rel.sh.rotateZ(T * .15); }; frameFns.add(tk); }], [4.2, () => { burst(rp, 0xffd890, 90, { speed: 3, life: 1.8, grav: .2 }); lights.pop.color.set(0xffe0a0); lights.pop.position.copy(rp); lights.pop.intensity = 24; }],
          [6, () => { for (let i = 0; i < 80; i++) emit(rnd(-6, 6), rnd(0, 3), rnd(-7, 3), rnd(-.2, .2), rnd(.6, 1.8), rnd(-.2, .2), rnd(1.6, 3.2), rnd(.6, 1.4), [1.8, 1.2, .5], -.05, .2); tw(rel.g.position, { y: 7.6, z: -14 }, 3000, 'inOut'); }], [8.6, () => { tw(rel.g.scale, { x: .01, y: .01, z: .01 }, 850, 'in'); }]],
        end(nat) { if (F && !F.gone) { killFoe(F); foeMap.delete(F.uid); } settle('victory', nat); } };
    },
    defeat() {
      const c = [camOut.p.toArray(), camOut.l.toArray(), cam.f], e = shotOf('defeat'); return { shots: [[0, 5, glide(.12, .5), [[0, c[0], c[1], c[2]], [.4, [.3, Math.min(c[0][1], 1.5), 8.6], [-.2, 2, -4], 44], [1, e.pos, e.look, e.fov]]]], cues: [[0, () => { mode = 'defeat'; dress(); foes.visible = true; cam.shake = .8; moodTo('defeat', 2400); flamesTo(.35, 2600); }], [1, () => { const t0 = T, tk = () => { if (T - t0 > 3.6) return frameFns.delete(tk); if (Math.random() < .7) emit(rnd(-5, 5), rnd(0, .4), rnd(-4, 5), rnd(-.2, .4), rnd(.4, 1.3), rnd(-.1, .3), rnd(1.4, 2.8), rnd(.5, 1.1), [1.9, .55, .12], -.05, .3); }; frameFns.add(tk); }], [3, () => { cam.shake = .5; }]], end: nat => { settle('defeat', nat); flamesTo(.35, 0); } };
    },
    mastery() { return { free: true, shots: [], cues: [[.5, () => { for (let i = 0; i < 60; i++) { const a = Math.random() * TAU, p = V(Math.cos(a) * rnd(.3, 1.2), Math.sin(a) * rnd(.3, .9), -3).applyMatrix4(camera.matrixWorld); emit(p.x, p.y, p.z, Math.cos(a) * rnd(.4, 1.6), Math.sin(a) * rnd(.4, 1.6), 0, rnd(.5, 1.1), rnd(.5, 1.2), [2, 1.45, .55], .5, 1.4); } lights.pop.color.set(0xffd890); lights.pop.position.copy(V(0, 0, -3).applyMatrix4(camera.matrixWorld)); lights.pop.intensity = 24; }]], end() {} }; },
  };
  let cineFree = false;
  /* Build + upload everything a sequence needs. Await this BEFORE starting the audio cue; cine()
     also calls it, but then the picture starts late if the regions are not ready yet. */
  async function cinePrep(name, o) {
    if (!inited || !alive) return; o = o || {}; const ids = name === 'opening' ? ['dunes', 'jungle', 'bazaar'] : [o.regionId || region || 'dunes'];
    if (name === 'opening') getEmblem(); if (name === 'opening' && !env) { fade.black = 1; }
    for (const id of ids) await preheat(id, name === 'opening' ? ['title'] : ['title', 'battle']);
    if (!env && envs[ids[0]]) { region = ids[0]; env = envs[ids[0]]; mood = moodOf(region, mode); dress(); setShot(shotOf(mode), 0); }
  }
  async function cine(name, o) {
    o = o || {}; const mk = SCORE[name]; if (!mk || !inited || !alive) return; if (cineRun) cineSkip();
    const my = cineTok = {}, hot = name === 'opening' ? ['dunes', 'jungle', 'bazaar'].every(i => envs[i] && envs[i].hot) : env && (!o.regionId || (envs[o.regionId] && envs[o.regionId].ready));
    if (!hot) { await cinePrep(name, o); if (cineTok !== my || !alive) return; }

    if (o.regionId && o.regionId !== region && envs[o.regionId]) { region = o.regionId; env = envs[region]; mood = moodOf(region, mode); }
    reducedM = reduced(); const key = name + (o.short && TL[name + '_short'] ? '_short' : ''); cineFree = false;
    const S = mk(o); if (reducedM || my.skip) { cineTok = null; S.end(false); return; }
    if (cam.tw && !S.free) { const d = cam.tw.done; cam.tw = null; d(); }
    kick();
    return new Promise(done => { cineRun = { name, S, t: 0, ci: 0, bi: 0, beats: TL[key], len: LEN[key], done, onBeat: o.onBeat, travel: !!S.travel, free: !!S.free }; runDue(cineRun); });
  }
  let cineTok = null;
  function runDue(R0) { const S = R0.S; for (;;) { const c = S.cues[R0.ci], b = R0.beats[R0.bi], ct = c ? c[0] : 1e9, bt = b ? b[1] : 1e9; if (Math.min(ct, bt) > R0.t + 1e-4 || cineRun !== R0) return; if (ct <= bt) { R0.ci++; c[1](R0); } else { R0.bi++; if (R0.onBeat) { try { R0.onBeat(b[0]); } catch (e) { setTimeout(() => { throw e; }); } } } } }
  const _o3 = [0, 0, 0], _o1 = [0];
  function stepCine(dt) {
    const R0 = cineRun; R0.t += dt; runDue(R0); if (cineRun !== R0) return; const t = R0.t; 
    if (!R0.free) { let s = null; for (const q of R0.S.shots) if (t >= q[0]) s = q; if (s && !(R0.travel && t > s[1])) { const u = clamp(s[2](clamp((t - s[0]) / (s[1] - s[0]), 0, 1)), 0, 1); track3(s[3], 1, u, _o3); cam.p.set(_o3[0], _o3[1], _o3[2]); if (env.ground && cam.p.z < -12) cam.p.y = Math.max(cam.p.y, env.ground(cam.p.x, cam.p.z) + 1.3); track3(s[3], 2, u, _o3); cam.l.set(_o3[0], _o3[1], _o3[2]); cam.f = track3(s[3], 3, u, _o1)[0]; cam.fit = 0; cam.lift = 0; cam.still = .45; } }
    if (t >= R0.len) { cineRun = cineTok = null; cam.still = 0; R0.S.end(true, R0); R0.done(); }
  }
  function cineSkip() { const R0 = cineRun; if (!R0) { if (cineTok) cineTok.skip = true; return; } cineRun = cineTok = null; cam.still = 0; cam.shake = 0; lights.pop.intensity = 0; for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].scope === 'core') tweens.splice(i, 1)[0].done(); cineFree = R0.free; if (R0.S.end) R0.S.end(false, R0); R0.done(); }

  // ================================================================ renderer, moods, loop
  let lights = null, veil = null, mood = null, moodTw = null, fade = { v: 0, black: 0 };
  const cam = { p: null, l: null, f: 45, fit: 0, lift: 0, tw: null, shake: 0, px: 0, py: 0, tx: 0, ty: 0, still: 0 };
  let camOut = null, frames = 0, slowT = 0, slowN = 0, warmT = 0;

  function wantBloom() {
    if (/PowerVR/i.test(gpuName)) return false;
    if (isLocal && /[?&]rlbloom=0/.test(location.search)) return false;
    if (isTouch) { let g = null; try { g = JSON.parse(localStorage.getItem('english_savior_sky_gfx') || 'null'); } catch (e) { /* no record */ } if (!g || g.v !== 3 || g.tier !== 0 || g.ok !== 0) return false; }
    try { return !!(renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')); } catch (e) { return false; }
  }
  function setupComposer() {
    composer = bloomPass = null; if (!(useBloom = wantBloom())) return;
    try {
      const gl = renderer.getContext(); let smp = 0; if (!isTouch) { try { smp = Math.max(0, ...Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || []).filter(n => n <= 4)); } catch (e) { smp = 0; } }
      composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: smp }));
      composer.addPass(new THREE.RenderPass(scene, camera)); bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(64, 64), .26, .55, 1.0); composer.addPass(bloomPass); composer.addPass(new THREE.OutputPass());
      renderer.setRenderTarget(composer.renderTarget1); const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); renderer.setRenderTarget(null); if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fb');
    } catch (e) { composer = bloomPass = null; useBloom = false; }
  }
  function init(hostEl) {
    if (inited) { if (hostEl && hostEl !== host) { host = hostEl; host.appendChild(cv); resize(); } return alive; }
    if (!has3 || !hostEl) return false;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { renderer = null; return false; }
    host = hostEl; cv = renderer.domElement; cv.className = 'rl-canvas'; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none';
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.appendChild(cv); inited = alive = true;
    try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); gpuName = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch (e) { gpuName = ''; }
    renderer.shadowMap.enabled = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.info.autoReset = false; renderer.setClearColor(0x05060a, 1);
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(45, 1.6, .12, 900); scene.add(camera);
    cam.p = new THREE.Vector3(0, 2, 12); cam.l = new THREE.Vector3(0, 2, -5); camOut = { p: new THREE.Vector3(), l: new THREE.Vector3() };
    U.uFogCol.value = new THREE.Color(); U.uFogSun.value = new THREE.Color(); U.uSunDir.value = new THREE.Vector3(0, .2, -1); U.uRimCol.value = new THREE.Color(); U.uTint.value = new THREE.Color(1, 1, 1);
    sharedTex(); U.uMatcap.value = TX.gold; U.uNoise.value = TX.noise;
    lights = { hemi: new THREE.HemisphereLight(0xffffff, 0x888888, 1), key: new THREE.DirectionalLight(0xffffff, 2), rim: new THREE.DirectionalLight(0xffffff, 1), pts: [], pop: null };
    scene.add(lights.hemi, lights.key, lights.key.target, lights.rim, lights.rim.target);
    for (let i = 0; i < 2; i++) { const p = new THREE.PointLight(0xffa050, 0, 16, 1.7); lights.pts.push(p); scene.add(p); }
    lights.pop = new THREE.PointLight(0xffffff, 0, 14, 1.6); scene.add(lights.pop);
    stage = new THREE.Group(); foes = new THREE.Group(); fxRoot = new THREE.Group(); scene.add(stage, foes, fxRoot);
    kit.scene = scene; kit.camera = camera; kit.stage = stage;
    makeParts(); makeVeil(); setupComposer();
    cv.addEventListener('webglcontextlost', onGone); cv.addEventListener('webglcontextrestored', onBack);
    window.addEventListener('resize', resize); if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(host);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
    window.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && shown) { const r = host.getBoundingClientRect(); cam.tx = clamp((e.clientX - r.left) / W * 2 - 1, -1, 1); cam.ty = clamp((e.clientY - r.top) / H * 2 - 1, -1, 1); } }, { passive: true });
    if (isTouch) window.addEventListener('deviceorientation', e => { if (shown && e.gamma !== null) { cam.tx = clamp((e.gamma || 0) / 28, -1, 1); cam.ty = clamp(((e.beta || 45) - 45) / 40, -1, 1); } }, { passive: true });
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
    resize();
    if (isLocal) window.__relicArt = dbg();
    return true;
  }

  // ---- context loss: give the browser 3 s to restore, otherwise hand over to the CSS fallback
  let goneAt = 0, losses = 0;
  function onGone(e) {
    e.preventDefault(); alive = false; stopLoop(); losses++; const id = goneAt = Date.now();
    const giveUp = () => { if (alive || goneAt !== id) return; if (document.hidden) return setTimeout(giveUp, 3000); settleAll(); if (!lostTold) { lostTold = true; if (lostFn) lostFn(); } };
    if (losses > 2) giveUp(); else setTimeout(giveUp, 3000);
  }
  function onBack() { if (lostTold) return; alive = true; useBloom = false; composer = bloomPass = null; kick(); }   // come back without the composer
  function settleAll() { tweens.splice(0).forEach(t => t.done()); if (moodTw) { const d = moodTw.done; moodTw = null; d(); } if (cam.tw) { const d = cam.tw.done; cam.tw = null; d(); } if (cineRun) { const c = cineRun; cineRun = null; c.done(); } fadeTw.splice(0).forEach(t => t.done()); }

  function makeVeil() {
    const g = new THREE.PlaneGeometry(2, 2), m = shader({ u: { uV: { value: 0 }, uB: { value: 0 }, uCol: { value: new THREE.Color(0xd8a870) }, uAsp: { value: 1.6 } },
      v: `varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      f: `varying vec2 vU; uniform float uV, uB, uAsp; uniform vec3 uCol; void main(){ vec2 q = vec2(vU.x * uAsp, vU.y); float n = texture2D(uNoise, q * .42 + vec2(uTime * .5, uTime * .07)).r, n2 = texture2D(uNoise, q * 1.1 + vec2(uTime * 1.1, -uTime * .13)).g; float d = length(vU - .5);
        float a = smoothstep(1.25 - uV * 1.7, 1.75 - uV * 1.7, n * .62 + n2 * .3 + (1. - d) * .32 + .12); a = max(a, smoothstep(.75, 1., uV)); vec3 c = uCol * (.42 + n * .62 + n2 * .3); c = mix(c, vec3(.004, .005, .008), uB); a = max(a * step(.001, uV), uB); gl_FragColor = vec4(c, a); ${OUT} }` });
    m.depthTest = false; veil = new THREE.Mesh(g, m); veil.frustumCulled = false; veil.renderOrder = 100; veil.visible = false; scene.add(veil);
  }
  const fadeTw = [];
  const fadeTo = (k, v, ms, e) => new Promise(res => { for (let i = fadeTw.length - 1; i >= 0; i--) if (fadeTw[i].k === k) fadeTw.splice(i, 1)[0].done(); if (!alive || !(ms > 0)) { fade[k] = v; return res(); } fadeTw.push({ k, a: fade[k], b: v, t: 0, ms, e: easeOf(e || 'sine'), done: res }); });

  // ---- moods
  function moodTo(target, ms) {
    if (typeof target === 'string') target = moodOf(region, target);
    else { const m = {}; for (const k in mood) m[k] = mood[k] && mood[k].clone ? mood[k].clone() : mood[k]; for (const k in target) m[k] = MOODCOL.includes(k) ? new THREE.Color(target[k]) : target[k]; target = m; }
    if (moodTw) { const d = moodTw.done; moodTw = null; d(); }
    if (!mood || !(ms > 0)) { mood = target; return Promise.resolve(); }
    const a = {}; for (const k in mood) a[k] = mood[k] && mood[k].clone ? mood[k].clone() : mood[k];
    return new Promise(res => { moodTw = { a, b: target, t: 0, ms, done: res }; });
  }
  const LAMPS = { battle: [[-4.6, 2.3, -2.4], [4.6, 2.3, -2.4]], puzzle: [[-4.4, 2.8, -1.4], [4.4, 2.8, -1.4]], camp: [[-.4, 1.15, .3, 1.1], [-2.8, 1.4, -2.6, .25]], merchant: [[-1.4, 2.3, .3, .8], [2.1, 2.3, .4, .7]] };
  function stepMood(dt) {
    if (moodTw) { const w = moodTw; w.t += dt * 1000; const u = EASE.sine(clamp(w.t / w.ms, 0, 1)), m = {}; for (const k in w.b) { const A = w.a[k], B = w.b[k]; m[k] = B && B.isColor ? new THREE.Color().copy(A).lerp(B, u) : B && B.isVector3 ? new THREE.Vector3().copy(A).lerp(B, u).normalize() : lerp(A === undefined ? B : A, B, u); } mood = m; if (w.t >= w.ms) { moodTw = null; w.done(); } }
    const m = mood; if (!m || !env) return;
    U.uFogCol.value.copy(m.fog); U.uFogSun.value.copy(m.sun); U.uSunDir.value.copy(env.sunDir); U.uFogD.value = m.fogD; U.uFogH.value = m.fogH; U.uGlow.value = m.glow; U.uEmMax.value = composer ? 50 : .95; U.uEnv.value = m.env; U.uRimCol.value.copy(m.rim); U.uSat.value = m.sat; U.uBack.value = m.back || 0; U.uTint.value.copy(m.tint); renderer.toneMappingExposure = m.exp;
    lights.hemi.color.copy(m.hemiS); lights.hemi.groundColor.copy(m.hemiG); lights.hemi.intensity = m.hemiI; lights.key.color.copy(m.key); lights.key.intensity = m.keyI; lights.key.position.copy(m.keyDir).multiplyScalar(20);
    lights.rim.color.copy(m.rim); lights.rim.intensity = m.rimI; const sd = env.sunDir; lights.rim.position.set(sd.x * 20, Math.max(sd.y, .38) * 20, sd.z * 20);
    const su = env.sky.userData.u; su.cTop.value = m.top; su.cMid.value = m.mid; su.uSkyI.value = m.skyI;
    env.refs.shaft.forEach(s => { s.userData.u.uI.value = m.shaft; }); env.refs.mist.forEach(s => { s.userData.u.uI.value = m.mist; });
    if (env.refs.water) env.refs.water.material.uniforms.cSky.value.copy(m.mid);
    const lp = LAMPS[mode === 'treasure' ? 'puzzle' : mode] || LAMPS.battle, bz = env.id === 'bazaar';
    [1 + Math.sin(T * 11) * .06 + Math.sin(T * 23.7) * .05, 1 + Math.sin(T * 9.3 + 2) * .06 + Math.sin(T * 27.1) * .05].forEach((f, i) => { const p = lights.pts[i], q = lp[i]; p.position.set(q[0] + Math.sin(T * 7 + i) * .04, q[1], q[2]); p.color.set(bz && i && mode !== 'camp' && mode !== 'merchant' ? 0x7ab0ff : 0xff9444); p.intensity = m.lampI * (q[3] || 1) * lerp(1, f, bz ? .35 : 1); });
    lights.pop.intensity *= Math.exp(-dt * 5);
  }

  // ---- camera
  let _v1, _v2, _q1, _q2, _up; if (has3) { _v1 = new THREE.Vector3(); _v2 = new THREE.Vector3(); _q1 = new THREE.Quaternion(); _q2 = new THREE.Quaternion(); _up = new THREE.Vector3(0, 1, 0); }
  function stepCam(dt) {
    if (cam.tw) {
      const w = cam.tw; w.t += dt * 1000; const u = w.e(clamp(w.t / w.ms, 0, 1));
      // swing around the look point instead of cutting straight through the set
      cam.l.lerpVectors(w.l0, w.l1, u); const a = _v1.copy(w.p0).sub(w.l0), b = _v2.copy(w.p1).sub(w.l1), ra = a.length(), rb = b.length(); a.normalize(); b.normalize();
      _q1.setFromUnitVectors(a, b); _q2.identity().slerp(_q1, u); cam.p.copy(a.applyQuaternion(_q2)).multiplyScalar(lerp(ra, rb, u)).add(cam.l); if (cam.p.y < .3) cam.p.y = .3;
      cam.f = lerp(w.f0, w.f1, u); cam.fit = lerp(w.fit0, w.fit1, u); cam.lift = lerp(w.lift0, w.lift1, u); if (w.t >= w.ms) { cam.tw = null; w.done(); }
    }
    const asp = W / H, port = clamp((1.15 - asp) / .65, 0, 1), f = Math.min(cam.f + port * 14, 66), P = camOut.p.copy(cam.p), L = camOut.l.copy(cam.l);
    const d0 = _v1.copy(P).sub(L).length();
    if (cam.fit > .01) { const k = cam.fit / (Math.tan(f * Math.PI / 360) * asp * d0); if (k > 1) { P.sub(L).multiplyScalar(Math.min(k, 2.1)).add(L); if (INSIDE[mode] && P.y > 7) P.y = 7; } }
    const k = reducedM ? 0 : 1 - cam.still, br = .5 * k; cam.px += (cam.tx - cam.px) * Math.min(1, dt * 3); cam.py += (cam.ty - cam.py) * Math.min(1, dt * 3);
    const dir = _v1.copy(L).sub(P).normalize(), side = _v2.crossVectors(dir, _up).normalize(), amp = Math.min(d0, 14) * .022;
    P.addScaledVector(side, (Math.sin(T * .31) * .32 + Math.sin(T * .17 + 1) * .2) * br * amp * 2 + cam.px * amp * 1.5 * k); P.y += (Math.sin(T * .43 + 2) * .22 * br - cam.py * .8 * k) * amp;
    if (cam.shake > .001) { const s = cam.shake; P.x += Math.sin(T * 61) * s * .16; P.y += Math.sin(T * 73 + 1) * s * .13; L.x += Math.sin(T * 53 + 2) * s * .1; L.y += Math.sin(T * 67) * s * .1; cam.shake *= Math.exp(-dt * 5.5); }
    camera.position.copy(P); camera.lookAt(L); if (cam.shake > .001) camera.rotateZ(Math.sin(T * 47) * cam.shake * .012);
    camera.fov = f; camera.aspect = asp; const lift = cam.lift * (1 + port * .7); if (Math.abs(lift) > .001) camera.setViewOffset(W, H, 0, lift * H, W, H); else if (camera.view) camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  function setShot(s, ms, ease) {
    if (!inited) return Promise.resolve();
    if (cam.tw) { const d = cam.tw.done; cam.tw = null; d(); }
    const p = new THREE.Vector3(...s.pos), l = new THREE.Vector3(...s.look), f = s.fov || 45, fit = s.fit || 0, lift = s.lift || 0; if (ms === undefined) ms = 1200;
    if (!alive || !(ms > 0)) { cam.p.copy(p); cam.l.copy(l); cam.f = f; cam.fit = fit; cam.lift = lift; return Promise.resolve(); }
    return new Promise(res => { cam.tw = { p0: cam.p.clone(), l0: cam.l.clone(), f0: cam.f, fit0: cam.fit, lift0: cam.lift, p1: p, l1: l, f1: f, fit1: fit, lift1: lift, t: 0, ms, e: easeOf(ease || 'inOut'), done: res }; });
  }

  // ---- region / mode
  const INSIDE = { puzzle: 1, treasure: 1 }, LIFT = { battle: .09, boss: .07, puzzle: .02 };
  let reducedM = false;
  function dress() {   // which groups are on for the current region + mode
    for (const k in envs) envs[k].root.visible = envs[k] === env;
    if (!env) return; const E = env, ins = !!INSIDE[mode];
    E.vista.visible = !ins; E.court.visible = !ins; E.chamber.visible = ins;
    for (const k in E.dress) E.dress[k].visible = false; if (mode === 'camp' || mode === 'merchant' || mode === 'treasure') dressing(E, mode).visible = true;
    foes.visible = mode === 'battle' || mode === 'boss' || (mode === 'victory' && !!cineRun); stage.visible = ins;
    veil.material.uniforms.uCol.value.set({ dunes: 0xe0ac70, jungle: 0xa8c8b4, bazaar: 0x5a68a8 }[E.id]);
  }
  const shotOf = m => Object.assign({ lift: LIFT[m] || 0 }, env.shots[m] || cam0[m]);
  function treasureOpen(opts) {   // the chest starts shut and opens by itself; pass { open: false } to keep it shut
    if (mode !== 'treasure' || !env.dress.treasure) return; const c = env.dress.treasure.userData.chest; c.userData.close(); if (opts && opts.open === false) return;
    later((opts && opts.openAt) || 900, () => { if (mode === 'treasure' && env.dress.treasure && env.dress.treasure.userData.chest === c) c.userData.open(); }, 'core');
  }
  async function setRegion(id) {
    if (!inited || !PAL[id]) return; const E = await buildEnv(id); if (!alive) return;
    if (region !== id) { region = id; env = E; if (moodTw) { const d = moodTw.done; moodTw = null; d(); } mood = moodOf(id, mode); dress(); setShot(shotOf(mode), 0); treasureOpen(); }
    kick();
  }
  async function setMode(m, opts) {
    opts = opts || {}; if (!inited || !alive || !cam0[m]) return; reducedM = reduced(); if (!env) { mode = m; return; }
    if (cineRun) { if (cineRun.travel) cineRun.free = true; else cineSkip(); }
    const DR = { camp: 1, merchant: 1 }, swap = !!INSIDE[m] !== !!INSIDE[mode] || (m !== mode && (DR[m] || DR[mode])), covered = fade.v > .9 || fade.black > .9, cut = opts.cut || reducedM;
    const shot = Object.assign(shotOf(m), opts.shot || {}); if (opts.lift !== undefined) shot.lift = opts.lift;
    if (swap && !cut && !covered) await fadeTo('v', 1, 380, 'in');
    mode = m; dress(); lights.pop.intensity = 0; cam.still = 0; treasureOpen(opts);
    if (cut) { moodTo(m, 0); fade.v = fade.black = 0; return setShot(shot, 0); }
    if (swap || covered) { moodTo(m, 0); setShot(Object.assign({}, shot, { pos: [shot.pos[0] * .9, shot.pos[1] + .5, shot.pos[2] + 1.9] }), 0); fadeTo('v', 0, 720, 'out'); fadeTo('black', 0, 600, 'out'); return setShot(shot, 1400, 'outCubic'); }
    const ms = opts.ms === undefined ? 1500 : opts.ms; moodTo(m, ms * 1.1); return setShot(shot, ms);
  }

  // ---- tweens & timers on the render clock
  const tweens = [], timers = [];
  function tweenRaw(o, to, ms, ease, scope) {
    return new Promise(res => {
      const items = []; for (const path in to) { const ks = path.split('.'), key = ks.pop(); let t = o; for (const k of ks) t = t && t[k]; if (!t) continue; for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.items = w.items.filter(q => !(q.t === t && q.k === key)); if (!w.items.length) { tweens.splice(i, 1); w.done(); } } items.push({ t, k: key, a: t[key], b: to[path] }); }
      if (!alive || !(ms > 0) || !items.length) { items.forEach(q => { q.t[q.k] = q.b; }); return res(); }
      tweens.push({ items, t: 0, ms, e: easeOf(ease), done: res, scope });
    });
  }
  function stepTweens(dt) {
    for (const w of fadeTw.slice()) { w.t += dt * 1000; const u = clamp(w.t / w.ms, 0, 1); fade[w.k] = lerp(w.a, w.b, w.e(u)); if (u >= 1) { const i = fadeTw.indexOf(w); if (i >= 0) fadeTw.splice(i, 1); w.done(); } }
    for (const w of tweens.slice()) { if (!tweens.includes(w)) continue; w.t += dt * 1000; const u = clamp(w.t / w.ms, 0, 1), k = w.e(u); w.items.forEach(q => { q.t[q.k] = u >= 1 ? q.b : lerp(q.a, q.b, k); }); if (u >= 1) { const i = tweens.indexOf(w); if (i >= 0) tweens.splice(i, 1); w.done(); } }
    for (const w of timers.slice()) { w.t -= dt * 1000; if (w.t <= 0) { const i = timers.indexOf(w); if (i >= 0) { timers.splice(i, 1); w.fn(); } } }
  }
  function later(ms, fn, scope) { const w = { t: ms, fn, scope: scope || 'stage' }; timers.push(w); return () => { const i = timers.indexOf(w); if (i >= 0) timers.splice(i, 1); }; }

  let DPRmax = 2;
  function resize() {
    if (!inited || !host) return; const w = host.clientWidth, h = host.clientHeight; if (w < 2 || h < 2) return;
    const d = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2, DPRmax); if (w === W && h === H && d === DPR) return; W = w; H = h; DPR = d;
    renderer.setPixelRatio(d); renderer.setSize(w, h, false); if (composer) { composer.setPixelRatio(d); composer.setSize(w, h); } pixels();
  }
  function pixels() { const px = H * DPR / 900; scene.traverse(o => { if (o.userData.mote) o.userData.u.uPx.value = px * 1.15; }); parts.mesh.material.uniforms.uPx.value = px * 1.4; }
  function update(dt) {
    T += dt; U.uTime.value = T % 3600;
    if (cineRun) stepCine(dt);
    stepTweens(dt); stepMood(dt); stepCam(dt); if (env) { for (const f of env.anim) f(T, dt); if (env.dress.treasure && env.dress.treasure.visible) env.dress.treasure.userData.chest.userData.tick(T); }
    stepFoes(dt); stepParts(dt); for (const f of [...frameFns]) f(dt, T); for (const f of [...stageTicks]) f(dt, T);
    stepEmblem(); const u = veil.material.uniforms; veil.visible = fade.v > .001 || fade.black > .001; u.uV.value = fade.v; u.uB.value = fade.black; u.uAsp.value = W / H;
  }
  let calls = 0, tris = 0;
  function render() { if (!alive || !env) return; if (frames % 40 === 0) pixels(); renderer.info.reset(); if (composer) composer.render(0); else renderer.render(scene, camera); calls = renderer.info.render.calls; tris = renderer.info.render.triangles; frames++; }
  const zoneOn = () => { const z = host.closest && host.closest('.zone'); return !z || z.classList.contains('active'); };
  function loop(now) {
    raf = 0; if (!alive || !shown || document.hidden) return; if (!zoneOn()) { shown = false; return; }
    raf = requestAnimationFrame(loop); const real = (now - last) / 1000; last = now;
    if (!env) return; update(clamp(real, .001, cineRun ? .6 : .12)); render();
    // adaptive resolution: persistent < 26 fps drops the pixel ratio, never the art
    if (real < .4 && now - warmT > 4000) { slowT += real; if (++slowN >= 50) { if (slowT / slowN > .038 && DPR > 1) { DPRmax = Math.max(1, DPR - .25); resize(); } slowT = slowN = 0; } }
  }
  function kick() { if (alive && shown && !raf && !document.hidden && inited) { last = warmT = performance.now(); raf = requestAnimationFrame(loop); } }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function show(on) { shown = !!on; if (on) { if (inited) resize(); kick(); } else stopLoop(); }

  // draw one frame of a region behind black so its programs and textures are on the GPU before the cut
  async function preheat(id, modes) {
    const E = await buildEnv(id); if (E.hot || !alive) return; E.hot = true;
    for (const m of modes) {
      if (!alive) return; const keep = [region, env, mode, mood, fade.black, foes.visible]; region = id; env = E; mode = m; mood = moodOf(id, m); dress(); stepMood(0); veil.visible = true; veil.material.uniforms.uB.value = 1;
      render(); [region, env, mode, mood] = keep; if (env) dress(); veil.material.uniforms.uB.value = fade.black; foes.visible = keep[5]; await wait(0);
    }
  }

  function dbg() {
    return { get scene() { return scene; }, get camera() { return camera; }, cam, envs, get foes() { return foeMap; }, renderer, get mood() { return mood; }, set mood(m) { mood = m; }, fade, U, mats: matsOf, PAL, cam0, MOOD, get composer() { return composer; },
      step(sec, fps) { const n = Math.max(1, Math.round(sec * (fps || 20))); for (let i = 0; i < n; i++) update(sec / n); }, render() { pixels(); render(); }, stop: stopLoop,
      // deterministic cinematics: run to `t` seconds without drawing, then draw one frame
      async cineAt(name, o, t) { stopLoop(); cine(name, o); for (let i = 0; i < 900 && !cineRun; i++) await wait(50); let g = 0; while (cineRun && cineRun.t < t && g++ < 4000) { update(1 / 24); await Promise.resolve(); } pixels(); render(); return cineRun ? +cineRun.t.toFixed(2) : -1; },
      async cineTo(t) { let g = 0; while (cineRun && cineRun.t < t && g++ < 4000) { update(1 / 24); await Promise.resolve(); } pixels(); render(); return cineRun ? +cineRun.t.toFixed(2) : -1; } };
  }
  function debug() { return { calls, tris, tier: composer ? 'bloom' : 'plain', region, mode, dpr: DPR, gpu: gpuName, frames, lost: losses }; }

  return {
    init, ok: () => alive, show, resize, setRegion, setMode, spawnEnemies, enemyFx, playerFx, enemyScreenPos, pickEnemy, clearStage,
    onFrame: f => { frameFns.add(f); }, offFrame: f => { frameFns.delete(f); }, onLost: f => { lostFn = f; if (lostTold && f) f(); }, kit, cine, cineSkip, cineBeats, cinePrep, debug,
  };
})();
