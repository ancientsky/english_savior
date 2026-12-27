// node tools/wait_sprites.js [url] — renders the pictures of the loading screen (js/waiting.js) from the site's own 3D models:
// art/wait-items.webp (one 160 px square per word of Waiting.WORDS, 8 in a row) and art/wait-hero.webp (12 frames of a running hero).
// Needs Playwright and ffmpeg, and the site served locally (python3 -m http.server 8000).
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs');
const url = process.argv[2] || 'http://localhost:8000/index.html', art = path.join(__dirname, '../art');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
  p.on('pageerror', e => console.log(e.message)); await p.goto(url); await p.evaluate(() => __hubTest.wake()); await p.waitForSelector('.hb-hero.has-art', { timeout: 40000 });   // the shared materials need a lit scene first
  const out = await p.evaluate(() => {
    const T = THREE, sheet = (w, h, cols, n, draw) => {
      const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(w * 2, h * 2, false); r.setClearColor(0, 0); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
      const c = document.createElement('canvas'); c.width = w * cols; c.height = h * Math.ceil(n / cols); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      const s = new T.Scene(), k = new T.DirectionalLight(0xfff2dc, 2.6), f = new T.DirectionalLight(0xc0d4ff, .9); k.position.set(2, 4, 5); f.position.set(-4, 1, 2); s.add(k, f, new T.HemisphereLight(0xffffff, 0xb0a0c0, 1.5));
      for (let i = 0; i < n; i++) { const cam = draw(i, s); r.render(s, cam); x.drawImage(r.domElement, i % cols * w, (i / cols | 0) * h, w, h); }
      r.dispose(); return c.toDataURL('image/png');
    };
    let last = null; const box = new T.Box3(), v = new T.Vector3(), m = new T.Vector3();
    const items = sheet(160, 160, 8, Waiting.WORDS.length, (i, s) => {
      if (last) s.remove(last); const [w, , e] = Waiting.WORDS[i], it = ArcadeItems.build(e, w.toUpperCase()); it.update(1, .016); last = new T.Group(); last.add(it.g); last.rotation.set(.16, -.38, 0); s.add(last); last.updateMatrixWorld(true);
      box.setFromObject(last); box.getSize(v); box.getCenter(m); const h = Math.max(v.x, v.y) * .54, cam = new T.OrthographicCamera(-h, h, h, -h, .1, 20); cam.position.set(m.x, m.y, 8); return cam;
    });
    const d = RpgCast.make('human hair=spike:7a4424 top=3a78d0 bot=5a4632 scarf=e8483a cape=e8483a', { hero: true }); d.phase = 0; d.walk = 1; d.smile = .8; d.blink = 99;
    const hero = sheet(150, 170, 12, 12, (i, s) => { if (!i) s.add(d.g); d.g.rotation.y = 1.05; d.update(i / 12 * Math.PI * 2 / 13, .016); const cam = new T.OrthographicCamera(-.8, .8, 1.72, -.09, .1, 20); cam.position.z = 8; return cam; });
    return { items, hero };
  });
  for (const k in out) { const png = path.join(os.tmpdir(), `wait-${k}.png`); fs.writeFileSync(png, Buffer.from(out[k].split(',')[1], 'base64')); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-quality', '78', '-compression_level', '6', path.join(art, `wait-${k}.webp`)]); console.log(k, fs.statSync(path.join(art, `wait-${k}.webp`)).size); }
  await b.close();
})();
