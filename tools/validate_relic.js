#!/usr/bin/env node
/* 秘境遠征 content validator.
     node tools/validate_relic.js            schema and consistency checks
     node tools/validate_relic.js --review   also print every card and puzzle
                                             answer for the human read-through
   The schema cannot tell whether a "wrong" option is really wrong — that is what
   --review is for.
   Loads all eighteen data files (base and the five expansions, 18 regions). */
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
  'js/data/relic2.js', 'js/data/relic-cards2.js', 'js/data/relic-puz2.js',
  'js/data/relic3.js', 'js/data/relic-cards3.js', 'js/data/relic-puz3.js',
  'js/data/relic4.js', 'js/data/relic-cards4.js', 'js/data/relic-puz4.js',
  'js/data/relic5.js', 'js/data/relic-cards5.js', 'js/data/relic-puz5.js',
  'js/data/relic6.js', 'js/data/relic-cards6.js', 'js/data/relic-puz6.js'].forEach(load);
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
const CARD_TIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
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
if (cards.length !== 720) err('cards', 'expected 720, got ' + cards.length);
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
const LOOKS = ['golem', 'beetle', 'serpent', 'feline', 'wraith', 'idol', 'automaton', 'bird', 'ram', 'knight', 'squid', 'oni', 'elephant', 'monkey', 'harlequin', 'turtle', 'crocodile', 'stag', 'fish', 'crab', 'frog', 'insect', 'orb'];
/* optional variants; ART falls back to the default body for anything it does not know */
const FORMS = { frog: ['toad', 'salamander'], insect: ['moth', 'mantis', 'firefly'], orb: ['comet', 'eye', 'weaver'],
  ram: ['yak', 'bull', 'wolf', 'llama', 'hyena', 'buffalo', 'bison', 'coyote'], stag: ['horse'], fish: ['angler', 'ray'], crab: ['lobster', 'scorpion'], feline: ['kitsune', 'tiger', 'lion', 'lioness', 'puma'],
  bird: ['crane', 'condor', 'peacock', 'vulture', 'gull', 'eagle', 'raven', 'heron', 'roadrunner', 'starbird'],
  serpent: ['naga', 'eel', 'leviathan', 'rattler'], golem: ['moai', 'dolmen', 'ovoo', 'mesa', 'constellation'], idol: ['tiki', 'ovoo'], wraith: ['phantom', 'banshee', 'drowned', 'nebula'] };
const ARMS = ['temple', 'hoplite', 'viking', 'samurai', 'inca', 'rajput', 'duelist', 'islander', 'plains', 'nomad', 'clansman', 'triton', 'boatman', 'ranger', 'stargazer'];
const MUSIC = ['relic_dunes', 'relic_dunes_battle', 'relic_jungle', 'relic_jungle_battle', 'relic_bazaar', 'relic_bazaar_battle',
  'relic_peaks', 'relic_peaks_battle', 'relic_aegean', 'relic_aegean_battle', 'relic_fjord', 'relic_fjord_battle',
  'relic_kyoto', 'relic_kyoto_battle', 'relic_andes', 'relic_andes_battle', 'relic_raj', 'relic_raj_battle',
  'relic_venice', 'relic_venice_battle', 'relic_rapa', 'relic_rapa_battle', 'relic_savanna', 'relic_savanna_battle',
  'relic_steppe', 'relic_steppe_battle', 'relic_celtic', 'relic_celtic_battle', 'relic_abyss', 'relic_abyss_battle',
  'relic_delta', 'relic_delta_battle', 'relic_canyon', 'relic_canyon_battle', 'relic_astral', 'relic_astral_battle', 'relic_boss'];
const HEX = /^#[0-9a-fA-F]{6}$/;
const enemies = D.RELIC_ENEMIES;
const regions = D.RELIC_REGIONS;
if (regions.length !== 18) err('regions', 'expected 18');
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
if (Object.keys(enemies).length !== 144) err('enemies', 'expected 144, got ' + Object.keys(enemies).length);
Object.entries(enemies).forEach(([key, e]) => {
  const w = 'enemy ' + key;
  if (e.id !== key) err(w, 'id differs from key');
  if (!used.includes(key)) err(w, 'not used by any region');
  need(e, ['name', 'en'], w);
  if (!Array.isArray(e.hp) || e.hp.length !== 2 || !isInt(e.hp[0]) || !isInt(e.hp[1]) || e.hp[0] > e.hp[1] || e.hp[0] <= 0) err(w, 'bad hp');
  const L = e.look || {};
  if (!LOOKS.includes(L.kind)) err(w, 'bad look.kind');
  if (!(L.scale > 0)) err(w, 'bad look.scale');
  if (L.form !== undefined && !(FORMS[L.kind] || []).includes(L.form)) err(w, 'bad look.form for ' + L.kind);
  if (L.arms !== undefined && !(L.kind === 'knight' && ARMS.includes(L.arms))) err(w, 'bad look.arms');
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
    const last = regions.some((r) => r.boss === key && r.no >= 7);
    const endgame = (regions.find((r) => r.boss === key) || {}).no >= 10;
    const top = (regions.find((r) => r.boss === key) || {}).no >= 13;
    const final = (regions.find((r) => r.boss === key) || {}).no >= 16;
    const big = final ? 40 : top ? 36 : endgame ? 32 : last ? 28 : late ? 22 : 14, asks = last ? 8 : late ? 7 : 6;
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
  if (!Array.isArray(R[k]) || R[k].length !== 18 || !R[k].every((n) => isInt(n) && n > 0)) err('rewards', 'bad ' + k);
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

/* ---------- v3 chambers ---------- */
count(P.wheels, 24, null, 'wheels');
count(P.abacus, 20, null, 'abacus');
count(P.urns, 16, null, 'urns');
count(P.knots, 20, null, 'knots');
count(P.oracle, 20, null, 'oracle');
count(P.tablet, 20, null, 'tablet');
const low = (s) => String(s).toLowerCase();
/* n distinct wrong strings, none equal to the answer */
function wrongs(list, answer, n, w) {
  if (!isStr(answer)) return err(w, 'missing answer');
  choice(list, answer, n, w);
}
uniq((P.wheels || []).map((x) => x.s), 'wheels sentence');
(P.wheels || []).forEach((x, i) => {
  const w = 'wheels ' + i;
  need(x, ['s', 'zh', 'why'], w);
  if (String(x.s).split('___').length !== 2) err(w, 's needs exactly one ___');
  if (!Array.isArray(x.forms) || x.forms.length !== 4 || !x.forms.every(isStr)) return err(w, 'needs 4 forms');
  uniq(x.forms.map(low), w + ' forms');
  if (!isInt(x.a) || x.a < 0 || x.a > 3) err(w, 'a does not index forms');
});
uniq((P.abacus || []).map((x) => x.say), 'abacus say');
(P.abacus || []).forEach((x, i) => {
  const w = 'abacus ' + i;
  need(x, ['say', 'digits', 'zh'], w);
  if (!/^[0-9]{3,5}$/.test(x.digits)) err(w, 'digits must be 3-5 digits');
  if (/\d/.test(x.say)) err(w, 'say must be written in words');
  if (x.fmt !== undefined && !['price', 'dec'].includes(x.fmt)) err(w, 'bad fmt');
});
(P.urns || []).forEach((x, i) => {
  const w = 'urns ' + i;
  need(x, ['zh', 'note'], w);
  if (!Array.isArray(x.urns) || x.urns.length < 2 || x.urns.length > 3 || !x.urns.every(isStr)) return err(w, 'needs 2-3 urns');
  uniq(x.urns.map(low), w + ' urns');
  if (!Array.isArray(x.tiles) || x.tiles.length !== 6) return err(w, 'needs 6 tiles');
  uniq(x.tiles.map((t) => low(t.w)), w + ' tiles');
  x.tiles.forEach((t) => {
    if (!isStr(t.w)) err(w, 'tile without w');
    if (!isInt(t.u) || t.u < 0 || t.u >= x.urns.length) err(w, 'tile "' + t.w + '" has no such urn');
  });
  x.urns.forEach((u, k) => { if (!x.tiles.some((t) => t.u === k)) err(w, 'urn "' + u + '" is never used'); });
});
const CONJ = ['because', 'so', 'but', 'although', 'unless', 'until', 'while', 'if', 'even though', 'as soon as'];
uniq((P.knots || []).map((x) => x.a + ' ' + x.b), 'knots sentence');
(P.knots || []).forEach((x, i) => {
  const w = 'knots ' + i;
  need(x, ['a', 'b', 'conj', 'zh'], w);
  wrongs(x.wrong, x.conj, 3, w);
  [x.conj, ...(x.wrong || [])].forEach((c) => { if (!CONJ.includes(c)) err(w, 'unknown connective "' + c + '"'); });
});
uniq((P.oracle || []).map((x) => x.q), 'oracle q');
(P.oracle || []).forEach((x, i) => {
  const w = 'oracle ' + i;
  need(x, ['q', 'a', 'zh', 'azh'], w);
  wrongs(x.wrong, x.a, 2, w);
});
uniq((P.tablet || []).map((x) => (x.words || []).join(' ')), 'tablet sentence');
(P.tablet || []).forEach((x, i) => {
  const w = 'tablet ' + i;
  need(x, ['fix', 'zh', 'why'], w);
  if (!Array.isArray(x.words) || x.words.length < 4 || !x.words.every((s) => isStr(s) && !/\s/.test(s))) return err(w, 'bad words');
  if (!isInt(x.bad) || x.bad < 0 || x.bad >= x.words.length) return err(w, 'bad does not index words');
  if (low(x.fix) === low(x.words[x.bad].replace(/[.,?!]+$/, ''))) err(w, 'fix equals the wrong word');
  wrongs(x.wrong, x.fix, 2, w);
  (x.wrong || []).forEach((s) => { if (low(s) === low(x.words[x.bad].replace(/[.,?!]+$/, ''))) err(w, 'a wrong option repeats the mistake'); });
});

/* ---------- v4 chambers ---------- */
['scrolls', 'glyphs', 'gates', 'forge', 'chronicle', 'signs'].forEach((k) => count(P[k], 20, null, k));
const oneGap = (s) => String(s).split('___').length === 2;
uniq((P.scrolls || []).map((x) => x.text), 'scrolls text');
(P.scrolls || []).forEach((x, i) => {
  const w = 'scrolls ' + i;
  need(x, ['text', 'q', 'a', 'zh', 'qzh'], w);
  if (String(x.text).trim().split(/\s+/).length > 45) err(w, 'text over 45 words');
  wrongs(x.wrong, x.a, 2, w);
});
uniq((P.glyphs || []).map((x) => x.w), 'glyphs word');
(P.glyphs || []).forEach((x, i) => {
  const w = 'glyphs ' + i;
  need(x, ['w', 'zh', 's', 'extra'], w);
  if (!/^[a-z]+$/.test(x.w)) err(w, 'w must be a-z');
  if (!oneGap(x.s)) err(w, 's needs exactly one ___');
  if (!/^[a-z]{2,3}$/.test(x.extra)) err(w, 'extra must be 2-3 letters');
  if (new RegExp('\\b' + x.w + '\\b', 'i').test(x.s)) err(w, 's gives the word away');
});
uniq((P.gates || []).map((x) => x.ans + '|' + x.q), 'gates item');
(P.gates || []).forEach((x, i) => {
  const w = 'gates ' + i;
  need(x, ['ans', 'focus', 'q', 'a', 'zh'], w);
  if (!String(x.ans).includes(x.focus)) err(w, 'focus is not in ans');
  if (!oneGap(x.q)) err(w, 'q needs exactly one ___');
  wrongs(x.wrong, x.a, 3, w);
});
uniq((P.forge || []).map((x) => x.s), 'forge sentence');
(P.forge || []).forEach((x, i) => {
  const w = 'forge ' + i;
  need(x, ['s', 'root', 'zh', 'why'], w);
  if (!oneGap(x.s)) err(w, 's needs exactly one ___');
  if (!Array.isArray(x.forms) || x.forms.length !== 4 || !x.forms.every(isStr)) return err(w, 'needs 4 forms');
  uniq(x.forms.map(low), w + ' forms');
  if (!isInt(x.a) || x.a < 0 || x.a > 3) err(w, 'a does not index forms');
});
uniq((P.chronicle || []).map((x) => x.lines && x.lines[0]), 'chronicle story');
(P.chronicle || []).forEach((x, i) => {
  const w = 'chronicle ' + i;
  need(x, ['title_zh'], w);
  const n = x.tier === 3 ? 5 : 4;
  if (!Array.isArray(x.lines) || x.lines.length !== n || !x.lines.every(isStr)) return err(w, 'needs ' + n + ' lines');
  if (!Array.isArray(x.zh) || x.zh.length !== n || !x.zh.every(isStr)) return err(w, 'zh must match lines');
  uniq(x.lines, w + ' lines');
});
uniq((P.signs || []).map((x) => x.sign), 'signs sign');
(P.signs || []).forEach((x, i) => {
  const w = 'signs ' + i;
  need(x, ['sign', 'a', 'zh'], w);
  if (x.sign !== String(x.sign).toUpperCase()) err(w, 'sign must be in capitals');
  wrongs(x.wrong, x.a, 2, w);
});

/* ---------- v5 chambers ---------- */
['heralds', 'looms', 'seals', 'misfit', 'rhymes', 'ledger'].forEach((k) => count(P[k], 20, null, k));
uniq((P.heralds || []).map((x) => x.say), 'heralds say');
(P.heralds || []).forEach((x, i) => {
  const w = 'heralds ' + i;
  need(x, ['say', 'q', 'a', 'zh', 'qzh'], w);
  if (String(x.say).trim().split(/\s+/).length > 35) err(w, 'say over 35 words');
  wrongs(x.wrong, x.a, 2, w);
});
(P.looms || []).forEach((x, i) => {
  const w = 'looms ' + i;
  const n = x.tier === 3 ? 4 : 3;
  if (!Array.isArray(x.pairs) || x.pairs.length !== n || !x.pairs.every((p) => Array.isArray(p) && p.length === 2 && p.every(isStr))) return err(w, 'needs ' + n + ' pairs');
  if (!Array.isArray(x.zh) || x.zh.length !== n || !x.zh.every(isStr)) return err(w, 'zh must match pairs');
  uniq(x.pairs.map((p) => low(p[0])), w + ' heads');
  uniq(x.pairs.map((p) => low(p[1])), w + ' tails');
});
uniq([].concat(...(P.looms || []).map((x) => (x.pairs || []).map((p) => p.join(' ')))), 'looms sentence');
uniq((P.seals || []).map((x) => x.s), 'seals sentence');
(P.seals || []).forEach((x, i) => {
  const w = 'seals ' + i;
  need(x, ['s', 'a', 'zh', 'why'], w);
  if (!oneGap(x.s)) err(w, 's needs exactly one ___');
  wrongs(x.wrong, x.a, 3, w);
});
uniq((P.misfit || []).map((x) => (x.words || []).slice().sort().join(' ')), 'misfit set');
(P.misfit || []).forEach((x, i) => {
  const w = 'misfit ' + i;
  need(x, ['why'], w);
  if (!Array.isArray(x.words) || x.words.length !== 4 || !x.words.every(isStr)) return err(w, 'needs 4 words');
  uniq(x.words.map(low), w + ' words');
  if (!isInt(x.a) || x.a < 0 || x.a > 3) err(w, 'a does not index words');
  if (!Array.isArray(x.zh) || x.zh.length !== 4 || !x.zh.every(isStr)) err(w, 'needs 4 zh');
});
uniq((P.rhymes || []).map((x) => x.w), 'rhymes word');
(P.rhymes || []).forEach((x, i) => {
  const w = 'rhymes ' + i;
  need(x, ['w', 'a', 'zh', 'azh'], w);
  if (!Array.isArray(x.wrong) || x.wrong.length !== 2) return err(w, 'needs 2 wrong');
  const all = [x.w, x.a, ...x.wrong];
  if (!all.every((s) => /^[a-z]+$/.test(s))) err(w, 'words must be single lowercase words');
  uniq(all, w + ' words');
});
uniq((P.ledger || []).map((x) => x.q + '|' + JSON.stringify(x.rows)), 'ledger item');
(P.ledger || []).forEach((x, i) => {
  const w = 'ledger ' + i;
  need(x, ['title', 'q', 'a', 'zh', 'qzh'], w);
  if (!Array.isArray(x.cols) || x.cols.length < 2 || x.cols.length > 3 || !x.cols.every(isStr)) return err(w, 'needs 2-3 cols');
  if (!Array.isArray(x.rows) || x.rows.length < 3 || x.rows.length > 4) return err(w, 'needs 3-4 rows');
  x.rows.forEach((r) => {
    if (!Array.isArray(r) || r.length !== x.cols.length) err(w, 'row width');
    else r.forEach((c) => { if (!isStr(c) || c.length > 14) err(w, 'cell "' + c + '" empty or over 14 characters'); });
  });
  x.cols.forEach((c) => { if (c.length > 14) err(w, 'column header over 14 characters'); });
  wrongs(x.wrong, x.a, 2, w);
});

/* ---------- v6 chambers ---------- */
['mirrors', 'altar', 'echoes', 'drums', 'decrees', 'twins'].forEach((k) => count(P[k], 20, null, k));
uniq((P.mirrors || []).map((x) => x.w), 'mirrors word');
(P.mirrors || []).forEach((x, i) => {
  const w = 'mirrors ' + i;
  need(x, ['w', 'zh', 'a', 'azh'], w);
  if (!['opp', 'syn'].includes(x.mode)) err(w, 'mode must be opp or syn');
  if (x.mode === 'syn' && x.tier !== 3) err(w, 'syn only at tier 3');
  wrongs(x.wrong, x.a, 2, w);
  if (!Array.isArray(x.wzh) || x.wzh.length !== 2 || !x.wzh.every(isStr)) err(w, 'needs 2 wzh');
  const all = [x.w, x.a, ...(x.wrong || [])];
  if (!all.every((v) => /^[a-z]+$/.test(v))) err(w, 'words must be single lowercase words');
  uniq(all, w + ' words');
  if (all.some((v) => v === 'flammable' || v === 'inflammable')) err(w, 'flammable/inflammable is not allowed');
});
{
  const t3 = (P.mirrors || []).filter((x) => x.tier === 3);
  if (t3.filter((x) => x.mode === 'syn').length * 2 !== t3.length) err('mirrors', 'half of tier 3 must be syn');
  /* no word pair the set itself declares opposite may sit on one mirror as a wrong shard */
  const opp = new Set([].concat(...(P.mirrors || []).filter((x) => x.mode === 'opp').map((x) => [x.w + '|' + x.a, x.a + '|' + x.w])));
  (P.mirrors || []).forEach((x, i) => (x.wrong || []).forEach((v) => {
    if (x.mode === 'opp' && opp.has(x.w + '|' + v)) err('mirrors ' + i, '"' + v + '" is also an opposite of ' + x.w);
  }));
}
/* the canonical table in the header of relic-puz6.js */
const ALTAR = { vases: ['between', 'left', 'right', 'behind', 'front'], chest: ['in', 'on', 'beside', 'behind', 'front'],
  table: ['on', 'under', 'next', 'behind'], statue: ['front', 'behind', 'left', 'right'] };
uniq((P.altar || []).map((x) => x.say), 'altar say');
(P.altar || []).forEach((x, i) => {
  const w = 'altar ' + i;
  need(x, ['scene', 'say', 'a', 'zh'], w);
  if (!ALTAR[x.scene]) err(w, 'unknown scene "' + x.scene + '"');
  else if (!ALTAR[x.scene].includes(x.a)) err(w, 'scene ' + x.scene + ' has no spot "' + x.a + '"');
  if (!/\bgem\b/i.test(x.say)) err(w, 'say must be about the gem');
  const noun = { vases: /vases?\b/i, chest: /\bchest\b/i, table: /\btable\b/i, statue: /\bstatue\b/i }[x.scene];
  if (noun && !noun.test(x.say)) err(w, 'say does not name the ' + x.scene);
});
uniq((P.echoes || []).map((x) => x.s), 'echoes sentence');
(P.echoes || []).forEach((x, i) => {
  const w = 'echoes ' + i;
  need(x, ['s', 'a', 'zh', 'why'], w);
  if (!oneGap(x.s) || !/, ___\?$/.test(x.s)) err(w, 's must end ", ___?"');
  wrongs(x.wrong, x.a, 2, w);
});
uniq((P.drums || []).map((x) => x.w), 'drums word');
(P.drums || []).forEach((x, i) => {
  const w = 'drums ' + i;
  need(x, ['w', 'zh'], w);
  if (!Array.isArray(x.syl) || x.syl.length < 2 || x.syl.length > 4 || !x.syl.every(isStr)) return err(w, 'needs 2-4 syllables');
  if (x.syl.join('') !== x.w) err(w, 'syl.join does not equal w');
  if (!x.syl.every((v) => /^[a-z]+$/.test(v))) err(w, 'syllables must be lowercase letters');
  if (!isInt(x.stress) || x.stress < 0 || x.stress >= x.syl.length) err(w, 'stress does not index syl');
  if (x.tier === 1 && x.syl.length !== 2) err(w, 'tier 1 has two syllables');
  if (x.tier === 2 && x.syl.length !== 3) err(w, 'tier 2 has three syllables');
  /* words whose stress differs between speakers or between noun and verb */
  if (['address', 'adult', 'garage', 'television', 'record', 'present', 'object', 'permit', 'produce', 'increase', 'decrease', 'umbrella', 'kilometer'].includes(x.w)) err(w, 'no single standard stress');
});
uniq((P.decrees || []).map((x) => x.s), 'decrees sentence');
uniq((P.decrees || []).map((x) => x.sit), 'decrees situation');
const SAME_MODAL = [['may', 'might'], ['must', 'have to'], ['must', 'has to'], ['should', 'had better'], ['can', 'may'], ['might', 'could']];
(P.decrees || []).forEach((x, i) => {
  const w = 'decrees ' + i;
  need(x, ['sit', 's', 'a', 'zh', 'why'], w);
  if (String(x.sit).length > 24) err(w, 'sit over 24 characters');
  if (!oneGap(x.s)) err(w, 's needs exactly one ___');
  wrongs(x.wrong, x.a, 2, w);
  const opts = [x.a, ...(x.wrong || [])].map(low);
  SAME_MODAL.forEach(([p, q]) => {
    if (opts.includes(p) && opts.includes(q) && (low(x.a) === p || low(x.a) === q)) err(w, p + ' and ' + q + ' may both work');
  });
});
/* every homophone set the chamber may draw on (General American) */
const HOMOPHONES = [['two', 'too', 'to'], ['here', 'hear'], ['see', 'sea'], ['right', 'write'], ['son', 'sun'], ["they're", 'their', 'there'],
  ['your', "you're"], ['its', "it's"], ['whose', "who's"], ['by', 'buy', 'bye'], ['weather', 'whether'], ['piece', 'peace'],
  ['through', 'threw'], ['allowed', 'aloud'], ['passed', 'past'], ['principal', 'principle'], ['stationary', 'stationery']];
uniq((P.twins || []).map((x) => x.s), 'twins sentence');
(P.twins || []).forEach((x, i) => {
  const w = 'twins ' + i;
  need(x, ['s', 'a', 'zh', 'azh'], w);
  if (!oneGap(x.s)) err(w, 's needs exactly one ___');
  if (!Array.isArray(x.wrong) || x.wrong.length < 1 || x.wrong.length > 2 || !x.wrong.every(isStr)) return err(w, 'needs 1-2 wrong');
  if (!Array.isArray(x.wzh) || x.wzh.length !== x.wrong.length || !x.wzh.every(isStr)) err(w, 'wzh must match wrong');
  const all = [x.a, ...x.wrong].map(low);
  uniq(all, w + ' words');
  if (!HOMOPHONES.some((set) => all.every((v) => set.includes(v)))) err(w, 'not a listed homophone set: ' + all.join(' / '));
  if (/(^|")___/.test(x.s) !== /^[A-Z]/.test(x.a)) err(w, 'capital letter does not match the gap position');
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
  const mark = (ok) => (ok ? '  ✓ ' : '  ✗ ');
  console.log('\n===== WHEELS (only the ✓ line may be grammatical) =====');
  P.wheels.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.zh + '  (' + x.why + ')');
    x.forms.forEach((f, i) => console.log(mark(i === x.a) + x.s.replace('___', f)));
  });
  console.log('\n===== SCROLLS =====');
  P.scrolls.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.text + '\n    ' + x.zh + '\n    ' + x.q + '  (' + x.qzh + ')');
    [x.a, ...x.wrong].forEach((r, i) => console.log(mark(i === 0) + r));
  });
  console.log('\n===== GLYPHS =====');
  P.glyphs.forEach((x) => console.log('[' + x.tier + '] ' + x.w + '  ' + x.zh + '  ' + x.s + '  stones: ' +
    (x.w + x.extra).split('').sort().join(' ') + '  (slots ' + x.w.length + ')'));
  console.log('\n===== GATES (only the ✓ question may ask for [focus]) =====');
  P.gates.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.ans.replace(x.focus, '[' + x.focus + ']') + '  ' + x.zh);
    [x.a, ...x.wrong].forEach((r, i) => console.log(mark(i === 0) + x.q.replace('___', r)));
  });
  console.log('\n===== FORGE (only the ✓ line may be grammatical) =====');
  P.forge.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.root + '  ' + x.zh + '  (' + x.why + ')');
    x.forms.forEach((f, i) => console.log(mark(i === x.a) + x.s.replace('___', f)));
  });
  console.log('\n===== CHRONICLE (correct order; no two lines may swap) =====');
  P.chronicle.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.title_zh);
    x.lines.forEach((l, i) => console.log('  ' + (i + 1) + '. ' + l + '  ' + x.zh[i]));
  });
  console.log('\n===== SIGNS =====');
  P.signs.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.sign + '  ' + x.zh);
    [x.a, ...x.wrong].forEach((r, i) => console.log(mark(i === 0) + r));
  });
  console.log('\n===== HERALDS =====');
  P.heralds.forEach((x) => {
    console.log('[' + x.tier + '] (spoken) ' + x.say + '\n    ' + x.zh + '\n    ' + x.q + '  (' + x.qzh + ')');
    [x.a, ...x.wrong].forEach((r, i) => console.log(mark(i === 0) + r));
  });
  console.log('\n===== LOOMS (every ✗ sentence must be broken) =====');
  P.looms.forEach((x, n) => {
    console.log('[' + x.tier + '] set ' + n);
    x.pairs.forEach((p, i) => console.log(mark(true) + p[0] + ' ' + p[1] + '  ' + x.zh[i]));
    x.pairs.forEach((p, i) => x.pairs.forEach((q, k) => { if (i !== k) console.log(mark(false) + p[0] + ' ' + q[1]); }));
  });
  console.log('\n===== SEALS =====');
  P.seals.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.zh + '  (' + x.why + ')');
    [x.a, ...x.wrong].forEach((r, i) => console.log(mark(i === 0) + x.s.replace('___', r)));
  });
  console.log('\n===== MISFIT =====');
  P.misfit.forEach((x) => console.log('[' + x.tier + '] ' + x.words.map((v, i) => (i === x.a ? '*' : '') + v + '(' + x.zh[i] + ', ' + v.length + ')').join('  ') + '  → ' + x.why));
  console.log('\n===== RHYMES =====');
  P.rhymes.forEach((x) => console.log('[' + x.tier + '] ' + x.w + ' → ' + x.a + ' ✓ / ' + x.wrong.map((v) => v + ' ✗').join(' / ')));
  console.log('\n===== LEDGER =====');
  P.ledger.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.title + '  (' + x.zh + ')');
    [x.cols, ...x.rows].forEach((r) => console.log('    | ' + r.map((c) => c.padEnd(14)).join(' | ') + ' |'));
    console.log('    ' + x.q + '  (' + x.qzh + ')');
    [x.a, ...x.wrong].forEach((r, i) => console.log(mark(i === 0) + r));
  });
  console.log('\n===== MIRRORS (only the ✓ shard may fit) =====');
  P.mirrors.forEach((x) => console.log('[' + x.tier + '] ' + (x.mode === 'opp' ? 'opposite' : 'same') + ' of ' + x.w + '(' + x.zh + ') → ' +
    x.a + '(' + x.azh + ') ✓ / ' + x.wrong.map((v, i) => v + '(' + x.wzh[i] + ') ✗').join(' / ')));
  console.log('\n===== ALTAR =====');
  P.altar.forEach((x) => console.log('[' + x.tier + '] ' + x.scene + ': ' + x.say + '  → ' + x.a + '  ' + x.zh));
  console.log('\n===== ECHOES =====');
  P.echoes.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.zh + '  (' + x.why + ')');
    [x.a, ...x.wrong].forEach((r, i) => console.log(mark(i === 0) + x.s.replace('___', r)));
  });
  console.log('\n===== DRUMS (capitals = stress) =====');
  P.drums.forEach((x) => console.log('[' + x.tier + '] ' + x.syl.map((v, i) => (i === x.stress ? v.toUpperCase() : v)).join('-') + '  ' + x.zh));
  console.log('\n===== DECREES (only the ✓ line may fit the situation) =====');
  P.decrees.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.sit + '  ' + x.zh + '  (' + x.why + ')');
    [x.a, ...x.wrong].forEach((r, i) => console.log(mark(i === 0) + x.s.replace('___', r)));
  });
  console.log('\n===== TWINS =====');
  P.twins.forEach((x) => console.log('[' + x.tier + '] ' + x.s.replace('___', '[' + x.a + ']') + '  ✗ ' + x.wrong.join(' / ') + '  ' + x.zh));
  console.log('\n===== ABACUS =====');
  P.abacus.forEach((x) => console.log('[' + x.tier + '] ' + x.say + '  → ' +
    (x.fmt ? x.digits.slice(0, -2) + '.' + x.digits.slice(-2) : x.digits) + '  ' + x.zh));
  console.log('\n===== URNS (each tile must fit one urn only) =====');
  P.urns.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.zh + '  ' + x.urns.join(' | ') + '  (' + x.note + ')');
    x.urns.forEach((u, k) => console.log('      ' + u + ' ← ' + x.tiles.filter((t) => t.u === k).map((t) => t.w).join(' ; ')));
  });
  console.log('\n===== KNOTS (every ✗ sentence must be illogical or ungrammatical) =====');
  P.knots.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.zh);
    [x.conj, ...x.wrong].forEach((c, i) => console.log(mark(i === 0) + x.a + ' ' + c + ' ' + x.b));
  });
  console.log('\n===== ORACLE =====');
  P.oracle.forEach((x) => {
    console.log('[' + x.tier + '] ' + x.q + '  (' + x.zh + ')');
    [x.a, ...x.wrong].forEach((r, i) => console.log(mark(i === 0) + r));
  });
  console.log('\n===== TABLET =====');
  P.tablet.forEach((x) => {
    const punct = (x.words[x.bad].match(/[.,?!]+$/) || [''])[0];
    console.log('[' + x.tier + '] ' + x.words.join(' ') + '   wrong stone: ' + x.words[x.bad] + '  (' + x.why + ' / ' + x.zh + ')');
    [x.fix, ...x.wrong].forEach((r, i) => console.log(mark(i === 0) + x.words.map((v, k) => (k === x.bad ? r + punct : v)).join(' ')));
  });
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
  console.log(['wheels', 'abacus', 'urns', 'knots', 'oracle', 'tablet'].map((k) => k + ' ' + D.RELIC_PUZ[k].length).join('  '));
  console.log(['scrolls', 'glyphs', 'gates', 'forge', 'chronicle', 'signs'].map((k) => k + ' ' + D.RELIC_PUZ[k].length).join('  '));
  console.log(['heralds', 'looms', 'seals', 'misfit', 'rhymes', 'ledger'].map((k) => k + ' ' + D.RELIC_PUZ[k].length).join('  '));
  console.log(['mirrors', 'altar', 'echoes', 'drums', 'decrees', 'twins'].map((k) => k + ' ' + D.RELIC_PUZ[k].length).join('  '));
  console.log('RelicPuzzles.selfTest: ' + st);
  console.log('PASS');
  process.exit(0);
}
