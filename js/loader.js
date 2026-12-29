/* ===== ZoneLoader — every game is downloaded the first time it is opened =====
   index.html carries only what the home page needs. This file knows which scripts and stylesheets each game wants and
   fetches the missing ones when its card is tapped (js/app.js openZone), so the home page appears at once.
     ZoneLoader.load(zone, onProgress)  promise; onProgress(0..1); files already here are never asked for twice
     ZoneLoader.ready(zone)             true when nothing is missing
     ZoneLoader.hint(zone)              lets the browser fetch ahead without running anything (finger or mouse on a card)
   Scripts keep the order of ORDER whatever the zone, because expansion packs, art kits and drawings build on each other.
   A new file needs a line in ORDER and in every ZONES list that uses it; `node tools/check_loader.js` finds what is missing.
*/
const ZoneLoader = (() => {
  // the ?v=N of this very file goes on everything it loads
  const V = typeof document === 'undefined' ? '' : (document.currentScript.src.match(/\?.*$/) || [''])[0];

  const ORDER = `vendor/three.min
    data/vocab data/vocab2 data/grammar data/grammar2 data/video data/empire data/empire2 data/rpg data/rpg2 data/rpg3 data/rpg4
    data/sky data/sky-play data/pets data/detective data/detective2 data/detective3 data/detective4 data/fishing data/wizard data/rhythm
    data/alchemy data/order data/order2 data/order3 data/relic data/relic-cards data/relic-puz data/relic2 data/relic-cards2 data/relic-puz2
    data/relic3 data/relic-cards3 data/relic-puz3 data/relic4 data/relic-cards4 data/relic-puz4 data/relic5 data/relic-cards5 data/relic-puz5 data/relic6 data/relic-cards6 data/relic-puz6 data/relic-voice data/candy
    sky-loader relic-audio sky-audio sky-mood sky-mark sky-art sky-probe sky-avatar sky-play sky
    relic-art tower-art tower-audio tower rpg-cast rpg-art rpg-audio rpg fish-items fish-catch fish-art
    plane-stage arcade-items arcade-items2 candy-items sling-art spelling-art wizard-art rhythm-art listening-art candy-art
    builder-models builder-art pets-art typing-art tutor-art alchemy-art mine-art parkour-art video-art speak-art hub-art arcade-audio
    minecraft roblox youtube builder speak pets typing tutor alchemy candy spelling listening sling wizard rhythm
    empire-art empire-audio empire detective-set detective-art detective-audio detective order-art order
    fish-audio fishing relic-puzzles relic`.split(/\s+/);
  const CSS = 'minecraft roblox youtube spelling listening pets typing tutor detective fishing empire candy sling plane-stage builder speak tower rpg sky sky-play wizard rhythm alchemy order relic fullscreen'.split(' ');

  // shared parts
  const WORDS = 'data/vocab data/vocab2', GRAMMAR = 'data/grammar data/grammar2', TALK = 'data/empire data/empire2';
  const ART = 'vendor/three.min relic-audio relic-art', DOLLS = ART + ' rpg-cast rpg-art', STAGE = DOLLS + ' plane-stage arcade-audio';
  const ITEMS = 'fish-items fish-catch arcade-items arcade-items2 candy-items';
  const ZONES = {
    hub3d: `${STAGE} ${ITEMS} hub-art`,
    minecraft: `${WORDS} ${STAGE} ${ITEMS} mine-art minecraft`,
    roblox: `${GRAMMAR} ${STAGE} ${ITEMS} parkour-art roblox`,
    youtube: `data/video ${STAGE} ${ITEMS} video-art youtube`,
    spelling: `${WORDS} ${STAGE} ${ITEMS} spelling-art spelling`,
    listening: `${WORDS} ${STAGE} ${ITEMS} listening-art listening`,
    sling: `${WORDS} ${STAGE} ${ITEMS} sling-art sling`,
    wizard: `data/wizard ${STAGE} ${ITEMS} wizard-art wizard`,
    rhythm: `data/rhythm ${STAGE} ${ITEMS} rhythm-art rhythm`,
    candy: `${WORDS} data/candy ${STAGE} ${ITEMS} candy-art candy`,
    builder: `${WORDS} ${GRAMMAR} ${STAGE} ${ITEMS} builder-models builder-art builder`,
    speak: `${WORDS} ${TALK} ${STAGE} ${ITEMS} speak-art speak`,
    pets: `${WORDS} data/pets ${STAGE} ${ITEMS} pets-art pets`,
    typing: `${WORDS} ${STAGE} ${ITEMS} typing-art typing`,
    tutor: `${WORDS} ${STAGE} ${ITEMS} tutor-art tutor`,
    alchemy: `data/alchemy ${STAGE} ${ITEMS} alchemy-art alchemy`,
    order: `data/order data/order2 data/order3 ${STAGE} ${ITEMS} detective-set detective-art order-art order`,
    tower: `${WORDS} ${ART} tower-art tower-audio tower`,
    rpg: `data/rpg data/rpg2 data/rpg3 data/rpg4 ${DOLLS} rpg-audio rpg`,
    empire: `${WORDS} ${GRAMMAR} ${TALK} ${DOLLS} empire-art empire-audio empire`,
    detective: `data/detective data/detective2 data/detective3 data/detective4 ${DOLLS} detective-set detective-art detective-audio detective`,
    fishing: `data/fishing ${DOLLS} fish-items fish-catch fish-art fish-audio fishing`,
    sky: `${WORDS} ${GRAMMAR} ${TALK} data/sky data/sky-play vendor/three.min sky-loader relic-audio sky-audio sky-mood sky-mark sky-art sky-probe sky-avatar sky-play sky`,
    relic: `data/relic data/relic-cards data/relic-puz data/relic2 data/relic-cards2 data/relic-puz2 data/relic3 data/relic-cards3 data/relic-puz3 data/relic4 data/relic-cards4 data/relic-puz4 data/relic5 data/relic-cards5 data/relic-puz5 data/relic6 data/relic-cards6 data/relic-puz6 data/relic-voice ${ART} relic-puzzles relic`,
  };
  const SHEETS = { hub3d: 'plane-stage', sky: 'sky sky-play fullscreen' };

  // Web fonts come on their own and nothing waits for them: a game must open even where Google Fonts does not answer.
  const FONTS = {
    relic: 'https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@500;700;900&display=swap',
    sky: 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap',
  };

  const scriptsOf = z => { const want = new Set((ZONES[z] || '').split(/\s+/)); return ORDER.filter(f => want.has(f)); };
  const sheetsOf = z => (!ZONES[z] ? [] : (SHEETS[z] || `plane-stage ${z} fullscreen`).split(' '));
  const got = new Map(), done = new Set(), hinted = new Set();   // file → promise
  const urls = z => [...sheetsOf(z).map(f => `css/${f}.css`), ...scriptsOf(z).map(f => `js/${f}.js`)];

  function fetchFile(f) {
    if (got.has(f)) return got.get(f);
    const css = f.startsWith('css/'), el = document.createElement(css ? 'link' : 'script');
    const p = new Promise((res, rej) => { el.onload = () => { done.add(f); res(); }; el.onerror = () => rej(new Error('cannot load ' + f)); });
    if (css) {
      el.rel = 'stylesheet'; el.href = f + V;
      // sheets keep their old order too: fullscreen.css wins over every game's own rules
      const at = CSS.indexOf(f.slice(4, -4)); el.dataset.at = at;
      document.head.insertBefore(el, [...document.head.querySelectorAll('link[data-at]')].find(l => +l.dataset.at > at) || null);
    } else { el.async = false; el.src = f + V; document.body.appendChild(el); }   // parallel download, run in order
    got.set(f, p); return p;
  }

  function font(z) { if (!FONTS[z]) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONTS[z]; document.head.appendChild(l); delete FONTS[z]; }

  async function load(z, onProgress) {
    font(z);
    const list = urls(z), miss = list.filter(f => !done.has(f)); let n = 0;
    await Promise.all(miss.map(f => fetchFile(f).then(() => { if (onProgress) onProgress(++n / miss.length); })));
  }
  const ready = z => urls(z).every(f => done.has(f));
  function hint(z) {
    for (const f of urls(z)) { if (got.has(f) || hinted.has(f)) continue; hinted.add(f); const l = document.createElement('link'); l.rel = 'prefetch'; l.as = f.startsWith('css/') ? 'style' : 'script'; l.href = f + V; document.head.appendChild(l); }
  }
  return { load, ready, hint, ORDER, ZONES, scriptsOf, sheetsOf };
})();
if (typeof module !== 'undefined') module.exports = ZoneLoader;
