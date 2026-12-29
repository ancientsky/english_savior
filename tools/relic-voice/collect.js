#!/usr/bin/env node
/* Lists every English line 秘境遠征 can speak, as JSON [{ text, voice }] on stdout.
   Sources: card phrases + example sentences (guide), boss questions and cutscene
   narration (keeper), and everything RelicPuzzles.voiceLines() enumerates. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..', '..');
const sandbox = { console, Math, JSON, setTimeout, clearTimeout };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
sandbox.location = { hostname: 'build' };
vm.createContext(sandbox);
const names = ['RELIC_REGIONS', 'RELIC_ENEMIES', 'RELIC_CARDS', 'RELIC_PUZ', 'RELIC_CINE', 'RelicPuzzles'];
for (const f of ['js/data/relic.js', 'js/data/relic-cards.js', 'js/data/relic-puz.js', 'js/data/relic2.js', 'js/data/relic-cards2.js', 'js/data/relic-puz2.js', 'js/data/relic3.js', 'js/data/relic-cards3.js', 'js/data/relic-puz3.js', 'js/data/relic4.js', 'js/data/relic-cards4.js', 'js/data/relic-puz4.js', 'js/data/relic5.js', 'js/data/relic-cards5.js', 'js/data/relic-puz5.js', 'js/data/relic6.js', 'js/data/relic-cards6.js', 'js/data/relic-puz6.js', 'js/relic-puzzles.js']) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  // top-level const/let are not properties of the sandbox — publish them
  vm.runInContext(src + '\n;' + names.map(n => `if (typeof ${n} !== 'undefined') globalThis.__${n} = ${n};`).join(''), sandbox, { filename: f });
}
const g = n => sandbox['__' + n];
const out = [], seen = new Set();
const add = (text, voice) => {
  if (!text || typeof text !== 'string') return;
  const k = voice + '|' + text.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!seen.has(k)) { seen.add(k); out.push({ text: text.trim(), voice }); }
};
for (const c of g('RELIC_CARDS')) { add(c.phrase, 'guide'); add(c.ex, 'guide'); }
for (const e of Object.values(g('RELIC_ENEMIES'))) (e.asks || []).forEach(a => add(a.q, 'keeper'));
(function walk(o) {            // every { en } anywhere in RELIC_CINE
  if (!o || typeof o !== 'object') return;
  if (typeof o.en === 'string') add(o.en, 'keeper');
  Object.values(o).forEach(walk);
})(g('RELIC_CINE'));
// fixed flavour lines spoken by js/relic.js (camp / merchant)
add('Rest here. The night is quiet.', 'guide');
add('Welcome, traveller. Take your time.', 'trader');
add('A fine choice. Safe travels!', 'trader');
const P = g('RelicPuzzles');
if (P && typeof P.voiceLines === 'function') P.voiceLines().forEach(l => add(l.text, l.voice || 'keeper'));
else console.error('note: RelicPuzzles.voiceLines() not available — puzzle lines skipped');
process.stdout.write(JSON.stringify(out, null, 1));
console.error(out.length + ' lines');
