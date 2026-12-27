/* 糖果消消樂 — checks every board shape and plays it with a simple bot.
     node tools/candy_sim.js [games per shape and level] [part/parts]   e.g. 60 1/4 … 60 4/4 side by side
   Runs the real js/candy.js without a DOM (stub elements, instant timers). The bot takes a random legal swap, preferring
   goal candies half of the time, and uses a special as soon as it has one. Prints the clear rate next to the square's. */
const fs = require('fs'), vm = require('vm'), path = require('path'), root = path.join(__dirname, '..'), N = +process.argv[2] || 60, [PART, OF] = (process.argv[3] || '1/1').split('/').map(Number);
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const stub = () => { const e = { style: { setProperty() {} }, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, children: [], appendChild() {}, insertBefore() {}, replaceChildren() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], remove() {}, setAttribute() {}, closest: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) }; e.parentElement = { classList: e.classList }; return e; };
const queue = [], store = {}, noop = () => {}, any = new Proxy({}, { get: () => () => false });
const ctx = { console, Math, JSON, Set, Map, WeakMap, Array, Number, Object, Promise, Proxy, parseInt, isNaN,
  setTimeout: f => { queue.push(f); return queue.length; }, clearTimeout: noop, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
  document: { getElementById: stub, createElement: stub, createElementNS: stub, addEventListener: noop, querySelector: stub, body: stub() }, VOCAB_DATA: { easy: [], medium: [], hard: [] },
  GameEngine: any, SoundManager: any, TTSManager: any, matchMedia: () => ({ matches: false }), addEventListener: noop };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(read('js/data/candy.js') + '\n' + read('js/candy.js') + '\nthis.SHAPES=CANDY_SHAPES;this.WORLD=CANDY_WORLD;CandyGame.init();', ctx);
const T = ctx.__candyTest, S = ctx.SHAPES, flush = () => { let g = 0; while (queue.length && g++ < 5000) queue.shift()(); };
let bad = 0; const err = m => { bad++; console.log('✗', m); };
for (const th of T.themes()) if (!ctx.WORLD[th.id]) err('theme without a world: ' + th.id);
if (S.length % 2 !== 0 || [2, 5].some(k => (S.length - 1) % k === 0)) err('the number of non-square shapes shares a factor with the 20 themes');
for (const s of S) {
  const R = s.rows, w = R[0].length, on = (r, c) => (R[r] || '')[c] === 'X';
  if (R.some(x => x.length !== w) || w > 9 || R.length > 9) err(s.id + ': size');
  R.forEach((x, r) => [...x].forEach((k, c) => { if (k !== 'X') return; let ok = false;
    for (let d = -2; d <= 0; d++) { if ([0, 1, 2].every(i => on(r, c + d + i)) || [0, 1, 2].every(i => on(r + d + i, c))) ok = true; }
    for (const a of [-1, 0]) for (const b of [-1, 0]) if (on(r + a, c + b) && on(r + a + 1, c + b) && on(r + a, c + b + 1) && on(r + a + 1, c + b + 1)) ok = true;
    if (!ok) err(`${s.id}: cell ${r},${c} can never be matched`); }));
}
const rate = (shape, level, n) => {
  let won = 0;
  for (let k = 0; k < n; k++) {
    T.sim(level, shape); flush(); let g = 0;
    while (T.playing() && g++ < 400) {
      const b = T.board(), cells = []; shape.rows.forEach((x, r) => [...x].forEach((q, c) => { if (q === 'X') { if (!b[r][c]) err(shape.id + ': empty cell after settling'); cells.push([r, c]); } else if (b[r][c]) err(shape.id + ': candy in a hole'); }));
      const star = cells.find(([r, c]) => b[r][c].type === 'star');
      if (star) { T.fire(star[0], star[1]); flush(); continue; }
      const mv = T.moves(); if (!mv.length) { err(shape.id + ': dead board'); break; }
      const good = mv.filter(m => m.goal); const m = good.length && Math.random() < .5 ? good[Math.random() * good.length | 0] : mv[Math.random() * mv.length | 0]; T.swap(m.a, m.b); flush();
    }
    if (T.won()) won++;
  }
  return won / n;
};
const LV = [3, 8, 14, 30], base = LV.map(l => rate(S[0], l, N * 3)); console.log('square'.padEnd(10), base.map(x => (x * 100 | 0) + '%').join('  '), ' levels', LV.join('/'));
const mean = a => a.reduce((x, y) => x + y) / a.length;
for (const s of S.slice(1).filter((_, i) => i % OF === PART - 1)) { const n = s.rows.join('').replace(/[^X]/g, '').length, r = LV.map(l => rate(s, l, N)), d = mean(r) - mean(base); console.log(s.id.padEnd(10), r.map(x => (x * 100 | 0) + '%').join('  '), ' cells', n, 'mv', s.mv, d < -.06 ? '← harder than the square' : ''); if (d < -.1) bad++; }
console.log(bad ? bad + ' problem(s)' : 'all shapes fine'); process.exitCode = bad ? 1 : 0;
