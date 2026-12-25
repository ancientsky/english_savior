#!/usr/bin/env node
/* 秘境遠征 content validator.
     node tools/validate_relic.js            schema and consistency checks
     node tools/validate_relic.js --review   also print every card and puzzle
                                             answer for the human read-through
   The schema cannot tell whether a "wrong" option is really wrong — that is what
   --review is for.
   Loads all six data files (base + regions 4-6 expansion). */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const review = process.argv.includes('--review');
const errors = [];
const err = (where, msg) => errors.push(where + ': ' + msg);

const fakeEl = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  appendChild() {}, setAttribute() {}, addEventListener() {}, getContext: () => null, querySelector: () => null });
const sandbox = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  document: { createElement: fakeEl, getElementById: () => null, querySelector: () => null,
    querySelectorAll: () => [], addEventListener() {}, head: fakeEl(), body: fakeEl(), documentElement: fakeEl() },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  navigator: { userAgent: 'node' }, location: { hostname: 'localhost', search: '' },
  addEventListener() {}, removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  requestAnimationFrame: () => 0, cancelAnimationFrame() {},
};
sandbox.window = sandbox;
vm.createContext(sandbox);

function load(file) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
}
/* same order as the script tags in index.html */
['js/data/relic.js', 'js/data/relic-cards.js', 'js/data/relic-puz.js',
  'js/data/relic2.js', 'js/data/relic-cards2.js', 'js/data/relic-puz2.js'].forEach(load);
const get = (name) => vm.runInContext('typeof ' + name + " === 'undefined' ? null : " + name, sandbox);
const NAMES = ['RELIC_REGIONS', 'RELIC_ENEMIES', 'RELIC_RELICS', 'RELIC_REWARDS', 'RELIC_CINE', 'RELIC_CARDS', 'RELIC_PUZ'];
const D = {};
NAMES.forEach((n) => { D[n] = get(n); if (!D[n]) err(n, 'missing'); });
if (errors.length) finish();

const isStr = (s) => typeof s === 'string' && s.trim().length > 0;
const isInt = (n) => Number.isInteger(n);
const uniq = (list, where) => {
  const seen = new Set();
  list.forEach((v) => { if (seen.has(v)) err(where, 'duplicate "' + v + '"'); seen.add(v); });
};
const need = (obj, keys, where) => keys.forEach((k) => { if (!isStr(obj[k])) err(where, 'missing text "' + k + '"'); });

/* no markup anywhere (js/cloud.js would reject it, and nothing here needs it) */
(function scan(v, where) {
  if (typeof v === 'string') { if (/[<>]/.test(v)) err(where, 'contains < or >'); }
  else if (v && typeof v === 'object') Object.keys(v).forEach((k) => scan(v[k], where + '.' + k));
})(D, 'data');

/* ---------- cards ---------- */
const CARD_TIERS = [1, 2, 3, 4, 5, 6];
const KINDS = ['attack', 'guard', 'skill', 'power'];
const RARITY = ['starter', 'common', 'rare', 'epic'];
const NUM_FX = ['dmg', 'hits', 'block', 'draw', 'energy', 'nextEnergy', 'heal', 'burn', 'weak', 'vuln', 'str', 'thorns'];
const BOOL_FX = ['all', 'exhaust'];
function checkFx(fx, where) {
  if (!fx || typeof fx !== 'object') return err(where, 'missing fx');
  Object.keys(fx).forEach((k) => {
    if (NUM_FX.includes(k)) { if (!(isInt(fx[k]) && fx[k] > 0)) err(where, k + ' must be a positive integer'); }
    else if (BOOL_FX.includes(k)) { if (typeof fx[k] !== 'boolean') err(where, k + ' must be boolean'); }
    else err(where, 'unknown fx key "' + k + '"');
  });
}
const cards = D.RELIC_CARDS;
uniq(cards.map((c) => c.id), 'card id');
uniq(cards.map((c) => String(c.phrase).toLowerCase()), 'card phrase');
cards.forEach((c) => {
  const w = 'card ' + c.id;
  need(c, ['id', 'phrase', 'gap', 'zh', 'ex', 'text'], w);
  if (!/^[a-z0-9_]+$/.test(c.id)) err(w, 'id must be snake_case');
  const words = String(c.phrase).split(' ');
  if (/^\s|\s$|\s\s/.test(c.phrase)) err(w, 'phrase spacing');
  if (/\s/.test(c.gap) || words.filter((x) => x === c.gap).length !== 1) err(w, 'gap must be exactly one whole word of phrase');
  if (!Array.isArray(c.opts) || c.opts.length !== 3) err(w, 'opts must have 3 entries');
  else {
    const low = c.opts.map((o) => String(o).toLowerCase());
    if (low.includes(String(c.gap).toLowerCase())) err(w, 'opts contains the answer');
    uniq(low, w + ' opts');
    c.opts.forEach((o) => { if (!isStr(o) || /\s/.test(o)) err(w, 'opt must be one word'); });
  }
  if (!String(c.ex).toLowerCase().includes(String(c.phrase).toLowerCase())) err(w, 'ex does not contain the phrase');
  if (c.note !== undefined && !isStr(c.note)) err(w, 'empty note');
  if (!CARD_TIERS.includes(c.tier)) err(w, 'bad tier');
  if (!KINDS.includes(c.kind)) err(w, 'bad kind');
  if (!RARITY.includes(c.rarity)) err(w, 'bad rarity');
  if (![0, 1, 2, 3].includes(c.cost)) err(w, 'bad cost');
  checkFx(c.fx, w + ' fx');
  checkFx(c.up, w + ' up');
  Object.keys(c.up || {}).forEach((k) => { if (!(k in (c.fx || {}))) err(w, 'up adds key "' + k + '" that the text cannot show'); });
  (String(c.text).match(/\{[^}]*\}/g) || []).forEach((p) => {
    const k = p.slice(1, -1);
    if (!(k in (c.fx || {}))) err(w, 'text placeholder ' + p + ' not in fx');
  });
  Object.keys(c.fx || {}).forEach((k) => {
    if (NUM_FX.includes(k) && !(k === 'hits' && c.fx[k] === 1) && !String(c.text).includes('{' + k + '}')) {
      err(w, 'text never mentions {' + k + '}');
    }
  });
});
if (cards.length !== 240) err('cards', 'expected 240, got ' + cards.length);
CARD_TIERS.forEach((t) => {
  const n = cards.filter((c) => c.tier === t).length;
  if (n !== 40) err('cards', 'tier ' + t + ' has ' + n + ', expected 40');
});
const starters = cards.filter((c) => c.rarity === 'starter');
if (starters.length !== 10) err('starter deck', 'has ' + starters.length + ' cards, expected 10');
starters.forEach((c) => { if (c.tier !== 1 || c.cost !== 1) err('starter ' + c.id, 'must be tier 1, cost 1'); });
[['attack', 5], ['guard', 4], ['skill', 1]].forEach(([k, n]) => {
  if (starters.filter((c) => c.kind === k).length !== n) err('starter deck', 'needs ' + n + ' ' + k);
});

/* ---------- regions, enemies ---------- */
const LOOKS = ['golem', 'beetle', 'serpent', 'feline', 'wraith', 'idol', 'automaton', 'bird', 'ram', 'knight', 'squid'];
const MUSIC = ['relic_dunes', 'relic_dunes_battle', 'relic_jungle', 'relic_jungle_battle', 'relic_bazaar', 'relic_bazaar_battle',
  'relic_peaks', 'relic_peaks_battle', 'relic_aegean', 'relic_aegean_battle', 'relic_fjord', 'relic_fjord_battle', 'relic_boss'];
const HEX = /^#[0-9a-fA-F]{6}$/;
const enemies = D.RELIC_ENEMIES;
const regions = D.RELIC_REGIONS;
if (regions.length !== 6) err('regions', 'expected 6');
uniq(regions.map((r) => r.id), 'region id');
regions.forEach((r, i) => {
  const w = 'region ' + r.id;
  need(r, ['id', 'name', 'en', 'intro', 'accent'], w);
  if (r.no !== i + 1) err(w, 'no must be ' + (i + 1));
  if (!HEX.test(r.accent)) err(w, 'bad accent');
  if (!Array.isArray(r.tiers) || !r.tiers.length || r.tiers.some((t) => !CARD_TIERS.includes(t))) err(w, 'bad tiers');
  if ((r.enemies || []).length !== 5) err(w, 'needs 5 normal enemies');
  if ((r.elites || []).length !== 2) err(w, 'needs 2 elites');
  [...(r.enemies || []), ...(r.elites || []), r.boss].forEach((id) => { if (!enemies[id]) err(w, 'missing enemy "' + id + '"'); });
  (r.enemies || []).forEach((id) => { if (enemies[id] && (enemies[id].elite || enemies[id].boss)) err(w, id + ' is not a normal enemy'); });
  (r.elites || []).forEach((id) => { if (enemies[id] && !enemies[id].elite) err(w, id + ' is not flagged elite'); });
  if (enemies[r.boss] && !enemies[r.boss].boss) err(w, 'boss not flagged boss');
  ['explore', 'battle', 'boss'].forEach((k) => { if (!r.music || !MUSIC.includes(r.music[k])) err(w, 'bad music.' + k); });
});
const used = regions.flatMap((r) => [...r.enemies, ...r.elites, r.boss]);
uniq(used, 'enemy used by regions');
if (Object.keys(enemies).length !== 48) err('enemies', 'expected 48, got ' + Object.keys(enemies).length);
Object.entries(enemies).forEach(([key, e]) => {
  const w = 'enemy ' + key;
  if (e.id !== key) err(w, 'id differs from key');
  if (!used.includes(key)) err(w, 'not used by any region');
  need(e, ['name', 'en'], w);
  if (!Array.isArray(e.hp) || e.hp.length !== 2 || !isInt(e.hp[0]) || !isInt(e.hp[1]) || e.hp[0] > e.hp[1] || e.hp[0] <= 0) err(w, 'bad hp');
  const L = e.look || {};
  if (!LOOKS.includes(L.kind)) err(w, 'bad look.kind');
  if (!(L.scale > 0)) err(w, 'bad look.scale');
  ['c1', 'c2', 'glow'].forEach((k) => { if (!HEX.test(L[k])) err(w, 'bad look.' + k); });
  if (typeof L.crest !== 'boolean') err(w, 'bad look.crest');
  if (!['cycle', 'random'].includes(e.ai)) err(w, 'bad ai');
  if (!Array.isArray(e.pattern) || e.pattern.length < 3 || e.pattern.length > 5) err(w, 'pattern needs 3-5 steps');
  (e.pattern || []).forEach((s, i) => {
    const pos = (n) => isInt(n) && n > 0;
    const ok = (s.t === 'atk' && pos(s.v) && (s.hits === undefined || pos(s.hits))) ||
      ((s.t === 'blk' || s.t === 'burn') && pos(s.v)) ||
      (s.t === 'buff' && pos(s.str)) ||
      (s.t === 'debuff' && (pos(s.weak) || pos(s.vuln)));
    if (!ok) err(w, 'bad pattern step ' + i);
  });
  if (e.boss) {
    if (e.pattern.length !== 5) err(w, 'boss needs a 5-step pattern');
    const late = regions.some((r) => r.boss === key && r.no >= 4);
    const big = late ? 22 : 14, asks = late ? 7 : 6;
    if (!e.pattern.some((s) => s.t === 'atk' && s.v * (s.hits || 1) >= big)) err(w, 'boss needs a hit of ' + big + '+');
    if (!Array.isArray(e.asks) || e.asks.length < asks) err(w, 'boss needs ' + asks + '+ asks');
    (e.asks || []).forEach((q, i) => {
      const qw = w + ' ask ' + i;
      need(q, ['q', 'zh'], qw);
      if (!Array.isArray(q.opts) || q.opts.length !== 3 || !q.opts.every(isStr)) err(qw, 'needs 3 opts');
      else uniq(q.opts, qw);
      if (!isInt(q.a) || q.a < 0 || q.a > 2) err(qw, 'a out of range');
    });
  }
});

/* ---------- relics, rewards, narration ---------- */
const ICONS = ['scarab', 'eye', 'ankh', 'lotus', 'feather', 'mask', 'jade', 'sun', 'moon', 'lamp', 'key', 'compass', 'coin', 'hourglass', 'dagger', 'scroll'];
const HOOKS = ['battleStart', 'turnStart', 'onCorrect', 'onMastered', 'onKill', 'onPuzzle', 'campRest', 'passive'];
/* must match the comment above RELIC_RELICS */
const RELIC_FX = ['block', 'draw', 'energy', 'heal', 'str', 'thorns', 'dmg', 'burn', 'weak', 'vuln', 'once', 'maxHp', 'freeFirst', 'goldPct', 'discount', 'choices', 'gold'];
const relics = D.RELIC_RELICS;
if (relics.length !== 24) err('relics', 'expected 24, got ' + relics.length);
uniq(relics.map((r) => r.id), 'relic id');
uniq(relics.map((r) => r.name), 'relic name');
relics.forEach((r) => {
  const w = 'relic ' + r.id;
  need(r, ['id', 'name', 'en', 'desc'], w);
  if (!['common', 'rare', 'epic'].includes(r.rarity)) err(w, 'bad rarity');
  if (!ICONS.includes(r.icon)) err(w, 'bad icon');
  if (!HOOKS.includes(r.hook)) err(w, 'bad hook');
  const keys = Object.keys(r.fx || {});
  if (!keys.length) err(w, 'missing fx');
  keys.forEach((k) => { if (!RELIC_FX.includes(k)) err(w, 'unknown fx key "' + k + '"'); });
});
const R = D.RELIC_REWARDS;
['phraseXp', 'battleGems', 'eliteGems', 'puzzleXp', 'bossXp', 'bossGems'].forEach((k) => {
  if (!Array.isArray(R[k]) || R[k].length !== 6 || !R[k].every((n) => isInt(n) && n > 0)) err('rewards', 'bad ' + k);
});
if (!(isInt(R.askXp) && R.askXp > 0)) err('rewards', 'bad askXp');

const CINE = D.RELIC_CINE;
function line(l, w) {
  if (!l || !isStr(l.en) || !isStr(l.zh)) return err(w, 'needs en and zh');
  const n = l.en.trim().split(/\s+/).length;
  if (n > 14) err(w, n + ' words, max 14');
}
function lines(a, count, w) {
  if (!Array.isArray(a) || a.length !== count) return err(w, 'needs ' + count + ' lines');
  a.forEach((l, i) => line(l, w + '[' + i + ']'));
}
lines(CINE.opening, 4, 'cine.opening');
lines(CINE.defeat, 3, 'cine.defeat');
regions.forEach((r) => {
  const c = CINE[r.id];
  if (!c) return err('cine', 'missing region ' + r.id);
  lines(c.intro, 2, 'cine.' + r.id + '.intro');
  ['short', 'boss', 'win'].forEach((k) => line(c[k], 'cine.' + r.id + '.' + k));
});

/* ---------- puzzles ---------- */
const P = D.RELIC_PUZ;
function count(list, total, perTier, name) {
  if (!Array.isArray(list) || list.length !== total) return err(name, 'expected ' + total + ' entries');
  list.forEach((x, i) => { if (![1, 2, 3].includes(x.tier)) err(name + ' ' + i, 'bad puzzle tier'); });
  [1, 2, 3].forEach((t) => {
    const n = list.filter((x) => x.tier === t).length;
    if (perTier === null ? !n : n !== perTier) err(name, 'tier ' + t + ' has ' + n);
  });
}
count(P.riddle, 30, 10, 'riddle');
count(P.plates, 18, 6, 'plates');
count(P.beam, 30, 10, 'beam');
count(P.cipher, 24, 8, 'cipher');
function choice(x, answer, n, w) {
  if (!isStr(answer)) err(w, 'missing answer');
  if (!Array.isArray(x) || x.length !== n || !x.every(isStr)) return err(w, 'needs ' + n + ' wrong options');
  const low = x.map((s) => s.toLowerCase());
  if (low.includes(String(answer).toLowerCase())) err(w, 'answer is inside its own "no"');
  uniq(low, w);
}
uniq(P.riddle.map((r) => r.text), 'riddle text');
uniq(P.riddle.map((r) => r.a), 'riddle answer');
P.riddle.forEach((r, i) => {
  const w = 'riddle ' + i;
  need(r, ['text', 'a', 'zh'], w);
  choice(r.no, r.a, 3, w);
});
uniq(P.plates.map((s) => s.title), 'plates title');
P.plates.forEach((s, i) => {
  const w = 'plates ' + i;
  need(s, ['title'], w);
  if (!Array.isArray(s.rows) || s.rows.length !== 4) return err(w, 'needs 4 rows');
  uniq(s.rows.map((r) => r.ok), w + ' answers');
  s.rows.forEach((r, j) => { need(r, ['clue', 'ok'], w + ' row ' + j); choice(r.no, r.ok, 2, w + ' row ' + j); });
});
uniq(P.beam.map((b) => b.clue), 'beam clue');
P.beam.forEach((b, i) => {
  const w = 'beam ' + i;
  need(b, ['clue', 'a', 'zh'], w);
  choice(b.no, b.a, 2, w);
});
P.cipher.forEach((c, i) => {
  const w = 'cipher ' + i;
  need(c, ['text', 'ask', 'calc', 'code', 'zh'], w);
  if (/\d/.test(c.text)) err(w, 'numbers in text must be written as words');
  if (!/^[1-9]\d{1,2}$/.test(c.code)) err(w, 'code must be 2 or 3 digits');
  if (!/^[\d+\-*/() ]+$/.test(c.calc)) return err(w, 'calc has illegal characters');
  let v;
  try { v = vm.runInNewContext(c.calc); } catch (e) { return err(w, 'calc does not parse'); }
  if (v !== Number(c.code)) err(w, 'calc = ' + v + ', code = ' + c.code);
});

count(P.scales, 20, null, 'scales');
count(P.sundial, 20, null, 'sundial');
count(P.bridge, 40, null, 'bridge');
count(P.bells, 40, null, 'bells');
const ITEMS = ['mask', 'cup', 'scroll', 'lamp', 'coin', 'dagger', 'vase', 'crown', 'key', 'bell', 'horn', 'gem'];
(P.scales || []).forEach((s, i) => {
  const w = 'scales ' + i;
  need(s.attr || {}, ['more', 'less', 'most', 'least', 'as', 'zhMore', 'order'], w + ' attr');
  if (!Array.isArray(s.items) || s.items.length < 5) return err(w, 'needs 5+ items');
  uniq(s.items, w + ' items');
  s.items.forEach((x) => { if (!ITEMS.includes(x)) err(w, 'no relicItem kind "' + x + '"'); });
});
uniq((P.sundial || []).map((s) => s.say), 'sundial say');
(P.sundial || []).forEach((s, i) => {
  const w = 'sundial ' + i;
  need(s, ['say', 'zh'], w);
  if (!isInt(s.h) || s.h < 0 || s.h > 23) err(w, 'h must be 0-23');
  if (!isInt(s.m) || s.m < 0 || s.m > 55 || s.m % 5) err(w, 'm must be a multiple of 5');
});
uniq((P.bridge || []).map((b) => (b.chunks || []).join(' ').toLowerCase()), 'bridge sentence');
(P.bridge || []).forEach((b, i) => {
  const w = 'bridge ' + i;
  need(b, ['zh'], w);
  if (!Array.isArray(b.chunks) || b.chunks.length < 4 || b.chunks.length > 6 || !b.chunks.every(isStr)) return err(w, 'needs 4-6 chunks');
  uniq(b.chunks.map((c) => c.toLowerCase()), w + ' chunks');
});
uniq((P.bells || []).map((b) => (b.words || []).slice().sort().join(' ')), 'bells set');
(P.bells || []).forEach((b, i) => {
  const w = 'bells ' + i;
  if (!Array.isArray(b.words) || b.words.length < 3 || b.words.length > 4) return err(w, 'needs 3-4 words');
  uniq(b.words, w + ' words');
  b.words.forEach((x) => { if (!/^[a-z]+('[a-z]+)?$/.test(x)) err(w, '"' + x + '" must be one lowercase word'); });
  if (!Array.isArray(b.zh) || b.zh.length !== b.words.length || !b.zh.every(isStr)) err(w, 'zh must match words');
});

/* ---------- procedural puzzles, if present ---------- */
let selfTest = 'skipped (RelicPuzzles.selfTest not available)';
if (fs.existsSync(path.join(ROOT, 'js/relic-puzzles.js'))) {
  try {
    load('js/relic-puzzles.js');
    if (vm.runInContext("typeof RelicPuzzles !== 'undefined' && typeof RelicPuzzles.selfTest === 'function'", sandbox)) {
      const res = vm.runInContext('RelicPuzzles.selfTest()', sandbox);
      selfTest = res && res.ok ? 'ok' : 'FAILED';
      if (!res || !res.ok) err('RelicPuzzles.selfTest', JSON.stringify(res && res.report));
    }
  } catch (e) {
    selfTest = 'FAILED';
    err('js/relic-puzzles.js', 'could not load or test: ' + e.message);
  }
}

if (review) {
  console.log('===== CARDS (zh → phrase   ✗ wrong options) =====');
  cards.forEach((c) => {
    console.log('[' + c.tier + '] ' + c.zh + ' → ' + c.phrase + '   ✗ ' + c.opts.map((o) =>
      c.phrase.split(' ').map((x) => (x === c.gap ? o : x)).join(' ')).join(' / '));
    console.log('      ' + c.ex);
  });
  console.log('\n===== BOSS ASKS =====');
  Object.values(enemies).filter((e) => e.boss).forEach((e) => e.asks.forEach((q) =>
    console.log(e.id + ': ' + q.q + '  → ' + q.opts[q.a] + '   ✗ ' + q.opts.filter((_, i) => i !== q.a).join(' / '))));
  console.log('\n===== RIDDLES =====');
  P.riddle.forEach((r) => console.log('[' + r.tier + '] ' + r.text + '  → ' + r.a + '   ✗ ' + r.no.join(' / ')));
  console.log('\n===== PLATES =====');
  P.plates.forEach((s) => {
    console.log('[' + s.tier + '] ' + s.title);
    s.rows.forEach((r) => console.log('      ' + r.clue + '  → ' + r.ok + '   ✗ ' + r.no.join(' / ')));
  });
  console.log('\n===== BEAM =====');
  P.beam.forEach((b) => console.log('[' + b.tier + '] ' + b.clue + '  → ' + b.a + '   ✗ ' + b.no.join(' / ')));
  console.log('\n===== CIPHER =====');
  P.cipher.forEach((c) => console.log('[' + c.tier + '] ' + c.text + '  ' + c.ask + '  → ' + c.code + '  (' + c.calc + ')'));
  console.log('\n===== SCALES =====');
  P.scales.forEach((s) => console.log('[' + s.tier + '] ' + s.attr.order + ': The ' + s.items[0] + ' is ' + s.attr.more +
    ' than the ' + s.items[1] + '. / ' + s.attr.less + ' / not as ' + s.attr.as + ' as / ' + s.attr.most + ' / ' +
    s.attr.least + '   items: ' + s.items.join(', ')));
  console.log('\n===== SUNDIAL =====');
  P.sundial.forEach((s) => console.log('[' + s.tier + '] ' + s.say + '  → ' + s.h + ':' + String(s.m).padStart(2, '0') + '  ' + s.zh));
  console.log('\n===== BRIDGE (is any other order also grammatical?) =====');
  P.bridge.forEach((b) => console.log('[' + b.tier + '] ' + b.zh + ' → ' + b.chunks.join(' | ')));
  console.log('\n===== BELLS (contrast) =====');
  P.bells.forEach((b) => console.log('[' + b.tier + '] ' + b.words.map((x, i) => x + ' ' + b.zh[i]).join(' / ')));
  console.log('');
}
finish(selfTest);

function finish(st) {
  if (errors.length) {
    console.error('FAIL — ' + errors.length + ' problem(s)');
    errors.forEach((e) => console.error('  ✗ ' + e));
    process.exit(1);
  }
  const c = D.RELIC_CARDS;
  const tally = (k) => c.reduce((m, x) => { m[x[k]] = (m[x[k]] || 0) + 1; return m; }, {});
  console.log('cards ' + c.length + '  tier ' + JSON.stringify(tally('tier')));
  console.log('kind ' + JSON.stringify(tally('kind')) + '  rarity ' + JSON.stringify(tally('rarity')));
  console.log('regions ' + D.RELIC_REGIONS.length + '  enemies ' + Object.keys(D.RELIC_ENEMIES).length +
    '  relics ' + D.RELIC_RELICS.length);
  console.log('riddle ' + D.RELIC_PUZ.riddle.length + '  plates ' + D.RELIC_PUZ.plates.length +
    '  beam ' + D.RELIC_PUZ.beam.length + '  cipher ' + D.RELIC_PUZ.cipher.length);
  console.log('scales ' + D.RELIC_PUZ.scales.length + '  sundial ' + D.RELIC_PUZ.sundial.length +
    '  bridge ' + D.RELIC_PUZ.bridge.length + '  bells ' + D.RELIC_PUZ.bells.length);
  console.log('RelicPuzzles.selfTest: ' + st);
  console.log('PASS');
  process.exit(0);
}
