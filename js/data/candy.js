/* ===== 糖果消消樂 — board shapes and worlds =====
   CANDY_SHAPES: { id, name, e, rows, mv }. rows: X = a cell, anything else = no cell (a hole or outside the board); at most
   9 × 9, or the cells get too small for a finger on a phone. Candies fall straight down their column and pass over holes.
   Every cell must lie on a possible line of three or a 2×2. mv = extra moves on top of 24, set by simulation so that no
   shape is harder than the plain square (tools/candy_sim.js).
   Levels 1-2 are the square; from level 3 on the other shapes take turns. Their number (21) shares no factor with the 20
   food themes, so a shape meets a different theme every time.
   CANDY_WORLD: food theme id → the country behind the board (js/candy-art.js WORLD, js/arcade-audio.js SCENE).
*/
const CANDY_SHAPES = [
  { id: 'square', name: '方糖', e: '🧊', mv: 0, rows: ['XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX'] },
  { id: 'heart', name: '愛心', e: '💖', mv: 3, rows: ['.XX...XX.', 'XXXX.XXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '...XXX...', '....X....'] },
  { id: 'diamond', name: '鑽石', e: '💎', mv: 1, rows: ['...XXX...', '..XXXXX..', '.XXXXXXX.', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '...XXX...'] },
  { id: 'donut', name: '甜甜圈', e: '🍩', mv: 6, rows: ['..XXXXX..', '.XXXXXXX.', 'XXXXXXXXX', 'XXX...XXX', 'XXX...XXX', 'XXX...XXX', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..'] },
  { id: 'cross', name: '十字', e: '➕', mv: 0, rows: ['..XXXXX..', '..XXXXX..', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', '..XXXXX..', '..XXXXX..'] },
  { id: 'star', name: '星星', e: '⭐', mv: 3, rows: ['....X....', '...XXX...', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', '.XXXXXXX.', 'XXXXXXXXX', 'XXXX.XXXX', 'XX.....XX'] },
  { id: 'twin', name: '雙子島', e: '🏝️', mv: 5, rows: ['XXXX.XXXX', 'XXXX.XXXX', 'XXXX.XXXX', 'XXXX.XXXX', 'XXXX.XXXX', 'XXXX.XXXX', 'XXXX.XXXX', 'XXXX.XXXX'] },
  { id: 'cat', name: '貓咪臉', e: '🐱', mv: 5, rows: ['XX.....XX', 'XXX...XXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XX.XXX.XX', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.'] },
  { id: 'house', name: '小屋', e: '🏠', mv: 4, rows: ['....X....', '...XXX...', '..XXXXX..', '.XXXXXXX.', 'XXXXXXXXX', '.XXXXXXX.', '.XXXXXXX.', '.XXX.XXX.', '.XXX.XXX.'] },
  { id: 'hourglass', name: '沙漏', e: '⏳', mv: 0, rows: ['XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '..XXXXX..', '..XXXXX..', '.XXXXXXX.', 'XXXXXXXXX', 'XXXXXXXXX'] },
  { id: 'candy', name: '包裝糖', e: '🍬', mv: 2, rows: ['XX.XXX.XX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XX.XXX.XX'] },
  { id: 'crown', name: '皇冠', e: '👑', mv: 4, rows: ['X..XXX..X', 'XX.XXX.XX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX'] },
  { id: 'butterfly', name: '蝴蝶', e: '🦋', mv: 3, rows: ['XXX...XXX', 'XXXX.XXXX', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', 'XXXXXXXXX', 'XXXX.XXXX', 'XXX...XXX'] },
  { id: 'cheese', name: '起司洞', e: '🧀', mv: 3, rows: ['XXXXXXXXX', 'XX.XXXXXX', 'XXXXXX.XX', 'XXXXXXXXX', 'XXX.XXXXX', 'XXXXXXX.X', 'XXXXXXXXX', 'XX.XXX.XX', 'XXXXXXXXX'] },
  { id: 'stairs', name: '階梯', e: '🪜', mv: 2, rows: ['XXX......', 'XXX......', 'XXXXX....', 'XXXXX....', 'XXXXXXX..', 'XXXXXXX..', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX'] },
  { id: 'mushroom', name: '蘑菇', e: '🍄', mv: 1, rows: ['..XXXXX..', '.XXXXXXX.', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', '..XXXXX..', '..XXXXX..', '..XXXXX..'] },
  { id: 'ladder', name: '工字糖', e: '🪵', mv: 5, rows: ['XXX...XXX', 'XXX...XXX', 'XXX...XXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXX...XXX', 'XXX...XXX', 'XXX...XXX'] },
  { id: 'fish', name: '小魚', e: '🐟', mv: 6, rows: ['X...XXX..', 'XX.XXXXX.', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XX.XXXXX.', 'X...XXX..'] },
  { id: 'bolt', name: '閃電', e: '⚡', mv: 2, rows: ['XXXXXX...', 'XXXXXX...', 'XXXXXX...', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', '...XXXXXX', '...XXXXXX', '...XXXXXX'] },
  { id: 'cake', name: '雙層蛋糕', e: '🎂', mv: 5, rows: ['..XXXXX..', '..XXXXX..', '..XXXXX..', '..XXXXX..', '.........', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX'] },
  { id: 'mug', name: '馬克杯', e: '☕', mv: 3, rows: ['XXXXXXX..', 'XXXXXXXXX', 'XXXXXXX.X', 'XXXXXXX.X', 'XXXXXXXXX', 'XXXXXXX..', '.XXXXX...'] },
  { id: 'tree', name: '聖誕樹', e: '🎄', mv: 3, rows: ['...XXX...', '..XXXXX..', '.XXXXXXX.', '..XXXXX..', '.XXXXXXX.', 'XXXXXXXXX', '.XXXXXXX.', 'XXXXXXXXX', '...XXX...'] },
];
const CANDY_WORLD = {
  fruit1: 'orchard', fruit2: 'orchard', fruit3: 'orchard', veggie: 'orchard', veggie2: 'orchard', grains: 'orchard',
  breakfast: 'bakery', bakery: 'bakery', kitchen: 'bakery', seasoning: 'bakery', global: 'bakery',
  dessert: 'candyland', party: 'candyland', world: 'candyland',
  drinks: 'seaside', seafood: 'seaside', bbq: 'seaside',
  asian: 'market', snacks: 'market', fastfood: 'market',
};

/* Outline of a shape as closed loops of grid corners [x, y] (y down), interior on the right-hand side; a hole runs the
   other way round. Straight runs are merged. Used by the flat frame (SVG) and the 3D one. */
function candyOutline(rows) {
  const on = (r, c) => !!rows[r] && rows[r][c] === 'X', E = new Map(), K = (x, y) => x + ',' + y, loops = [];
  const add = (x, y, dx, dy) => { const k = K(x, y); if (!E.has(k)) E.set(k, []); E.get(k).push([dx, dy]); };
  rows.forEach((s, r) => [...s].forEach((_, c) => {
    if (!on(r, c)) return;
    if (!on(r - 1, c)) add(c, r, 1, 0);
    if (!on(r, c + 1)) add(c + 1, r, 0, 1);
    if (!on(r + 1, c)) add(c + 1, r + 1, -1, 0);
    if (!on(r, c - 1)) add(c, r + 1, 0, -1);
  }));
  for (;;) {
    const st = [...E.entries()].find(e => e[1].length); if (!st) break;
    let [x, y] = st[0].split(',').map(Number), d = st[1].shift(); const x0 = x, y0 = y, pts = [[x, y]];
    for (let g = 0; g < 400; g++) {
      x += d[0]; y += d[1]; if (x === x0 && y === y0) break;
      const o = E.get(K(x, y)), right = [-d[1], d[0]];     // two cells that only touch at a corner stay two outlines
      let i = o.findIndex(q => q[0] === right[0] && q[1] === right[1]); if (i < 0) i = 0;
      const n = o.splice(i, 1)[0]; if (n[0] !== d[0] || n[1] !== d[1]) pts.push([x, y]); d = n;
    }
    const n = pts.length, a = pts[0], p = pts[n - 1], q = pts[1];
    if ((a[0] === p[0] && a[0] === q[0]) || (a[1] === p[1] && a[1] === q[1])) pts.shift();
    let ar = 0; pts.forEach((u, i) => { const v = pts[(i + 1) % pts.length]; ar += u[0] * v[1] - v[0] * u[1]; });
    loops.push({ pts, hole: ar < 0 });
  }
  return loops;
}
/* The same loop moved outwards by d, corners rounded with radius r, as [x, y] points (n per corner). */
function candyRound(loop, d, r, n) {
  const P = loop.pts, N = P.length, sg = (a, b) => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
  const off = P.map((p, i) => { const u = sg(P[(i + N - 1) % N], p), v = sg(p, P[(i + 1) % N]); return [p[0] + d * (u[1] + v[1]), p[1] - d * (u[0] + v[0])]; });
  const out = [];
  off.forEach((p, i) => {
    const a = off[(i + N - 1) % N], b = off[(i + 1) % N], la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), q = Math.min(r, la * .48, lb * .48);
    const s = [p[0] + (a[0] - p[0]) / la * q, p[1] + (a[1] - p[1]) / la * q], e = [p[0] + (b[0] - p[0]) / lb * q, p[1] + (b[1] - p[1]) / lb * q];
    for (let j = 0; j <= n; j++) { const t = j / n, m = 1 - t; out.push([m * m * s[0] + 2 * m * t * p[0] + t * t * e[0], m * m * s[1] + 2 * m * t * p[1] + t * t * e[1]]); }
  });
  return out;
}
