// node tools/hub_poster.js [url] — takes the stills of the home page's 3D scene: art/hub-wide.webp and art/hub-tall.webp
// Needs Playwright and ffmpeg, and the site served locally (python3 -m http.server 8000).
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), path = require('path'), os = require('os');
const url = process.argv[2] || 'http://localhost:8000/index.html', art = path.join(__dirname, '../art');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([['wide', 1920, 760], ['tall', 800, 1040]].map(async ([name, w, h]) => {
    const p = await b.newPage({ viewport: { width: name === 'tall' ? 760 : w, height: 1100 } }); await p.goto(url);
    // the box takes the still's own shape, everything but the canvas goes
    await p.addStyleTag({ content: `.hb-hero{position:fixed!important;left:0;top:0;width:${w}px!important;height:${h}px!important;z-index:9999}.hb-hello,.hb-poster,.hb-hero::after,#hud,.hb-content{display:none!important}` });
    await p.setViewportSize({ width: name === 'tall' ? 760 : w, height: 1100 }); await p.evaluate(() => __hubTest.wake()); await p.waitForSelector('.hb-hero.has-art', { timeout: 60000 }); await p.waitForTimeout(3500);
    if (name === 'tall') { await p.setViewportSize({ width: 800, height: 1100 }); await p.waitForTimeout(1500); }
    const png = path.join(os.tmpdir(), `hub-${name}.png`); await p.screenshot({ path: png, clip: { x: 0, y: 0, width: w, height: h } });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-quality', '62', '-compression_level', '6', path.join(art, `hub-${name}.webp`)]); console.log(name);
  }));
  await b.close();
})();
