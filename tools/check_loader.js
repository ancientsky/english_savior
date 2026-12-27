// node tools/check_loader.js — does every game download everything it uses? (js/loader.js ZONES)
// Finds the globals each script defines, then checks that a zone's list holds the file behind every global its scripts name.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), L = require('../js/loader.js');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const page = [...html.matchAll(/<script[^>]* src="js\/([^"?]+)\.js/g)].map(m => m[1]);
const read = f => fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');
const files = [...new Set([...page, ...L.ORDER])], own = {}, src = {}; let bad = 0; const fail = m => { bad++; console.log('✗ ' + m); };
for (const f of files) {
  if (!fs.existsSync(path.join(root, 'js', f + '.js'))) { fail(`${f}.js is listed but does not exist`); continue; }
  src[f] = f.startsWith('vendor') ? '' : read(f);
  for (const m of src[f].matchAll(/^(?:const|let|var|class)\s+([A-Z]\w+)/gm)) own[m[1]] = own[m[1]] || f;
}
own.THREE = 'vendor/three.min';
const uses = {}; for (const f in src) uses[f] = [...new Set([...src[f].matchAll(/(?:\.\.\.|(?<![\w$.'"-]))([A-Z]\w{2,})\b/g)].map(m => m[1]))].filter(n => own[n] && own[n] !== f);
// a missing name that is fine: the script asks with typeof and does without
const MAY = { 'relic-audio': ['RELIC_VOICE'], 'rpg-art': ['RPG_CHAPTERS'], 'detective-art': [], hub: null, app: null };
for (const f of page) for (const n of uses[f] || []) if (!page.includes(own[n]) && MAY[f] !== null) fail(`home page: ${f}.js uses ${n} (${own[n]}.js)`);
for (const z in L.ZONES) {
  const list = L.scriptsOf(z), have = new Set([...page, ...list]);
  for (const f of L.ZONES[z].split(/\s+/)) if (!L.ORDER.includes(f)) fail(`${z}: ${f} is not in ORDER`);
  for (const f of list) for (const n of uses[f]) if (!have.has(own[n]) && !(MAY[f] || []).includes(n)) fail(`${z}: ${f}.js uses ${n} (${own[n]}.js)`);
  for (const c of L.sheetsOf(z)) if (!fs.existsSync(path.join(root, 'css', c + '.css'))) fail(`${z}: css/${c}.css does not exist`);
}
const all = new Set([...page, ...Object.keys(L.ZONES).flatMap(L.scriptsOf)]);
for (const d of ['', 'data/']) for (const f of fs.readdirSync(path.join(root, 'js', d))) if (f.endsWith('.js') && !all.has(d + f.slice(0, -3))) fail(`${d}${f} is never loaded`);
// totals printed on the home page's badges (js/hub.js TOTAL)
const T = new Function('return ' + src.hub.match(/TOTAL = (\{[^}]*\})/)[1])(), data = l => new Function(l.map(f => fs.readFileSync(path.join(root, 'js/data', f + '.js'), 'utf8')).join('\n') + '\nreturn {' + ['RPG_CHAPTERS', 'PET_SPECIES', 'FISH_SPECIES', 'DETECTIVE_CASES', 'WIZARD_LEVELS', 'RHYTHM_SONGS', 'ALCHEMY_RECIPES', 'ORDER_WORLDS'].map(n => `${n}: typeof ${n} === 'undefined' ? 0 : ${n}`) + '}')();
const D = data(['rpg', 'rpg2', 'rpg3', 'rpg4', 'pets', 'fishing', 'detective', 'detective2', 'detective3', 'detective4', 'wizard', 'rhythm', 'alchemy', 'order', 'order2', 'order3']);
for (const [k, n] of [['rpg', D.RPG_CHAPTERS.length], ['pets', D.PET_SPECIES.length], ['fishing', D.FISH_SPECIES.length], ['detective', D.DETECTIVE_CASES.length], ['wizard', D.WIZARD_LEVELS.length], ['rhythm', D.RHYTHM_SONGS.length], ['alchemy', D.ALCHEMY_RECIPES.length], ['order', D.ORDER_WORLDS.reduce((a, w) => a + w.shops.length, 0)]]) if (T[k] !== n) fail(`hub.js TOTAL.${k} is ${T[k]}, the data has ${n}`);
console.log(bad ? `${bad} problem(s)` : `OK: ${Object.keys(L.ZONES).length} zones, ${all.size} scripts`); process.exit(bad ? 1 : 0);
