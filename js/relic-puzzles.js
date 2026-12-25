/* ===== RelicPuzzles — the six puzzle chambers of 秘境遠征 =====

   Three layers, top to bottom:
     1. content   sentence templates, generators, solvers. Pure functions of (tier, rng); no DOM
                  and no THREE, because tools/validate_relic.js and the offline voice builder run
                  them in plain Node.
     2. session   one running chamber: inscription panel, voice, camera framing, mistakes, finish.
     3. chambers  BUILD[type](s) puts the props on kit.stage and wires the interaction.

   Every spoken line goes through s.speak() and must be in voiceLines(): that list is what the
   human voice is pre-rendered from. Every await inside a session is wrapped in s.w(), which never
   resumes once the session is over, so stop() is safe at any moment. */

const RelicPuzzles = (() => {
  const TYPES = ['lanterns', 'statues', 'riddle', 'plates', 'beam', 'cipher'];

  // ================================================================ 1. content
  const KEEPER = {
    intro: {
      lanterns: 'Light the lanterns in the right order.',
      statues: 'Put every statue in its right place.',
      riddle: 'Answer my riddle, and lay the right stone on the altar.',
      plates: 'Step only on the stone that matches my words.',
      beam: 'Turn the mirrors, and guide the light.',
      cipher: 'Listen well. My story hides a number.',
    },
    win: ['Well done. The way is open.', 'Yes. You have understood my words.', 'You have a sharp mind, explorer. Go on.'],
    wrong: ['That is not right. Try again.', 'No. Think about my words once more.'],
    fail: 'The old machine opens by itself. Remember the answer, and walk on.',
  };
  const FIXED = [...Object.values(KEEPER.intro), ...KEEPER.win, ...KEEPER.wrong, KEEPER.fail];

  const shuffle = (list, rng) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const pick = (list, rng) => list[Math.floor(rng() * list.length)];
  function* perms(list) {
    if (list.length < 2) { yield list.slice(); return; }
    for (let i = 0; i < list.length; i++) for (const p of perms([...list.slice(0, i), ...list.slice(i + 1)])) yield [list[i], ...p];
  }

  // ---------------------------------------------------------------- lanterns
  const COLORS = ['red', 'blue', 'green', 'gold', 'white', 'purple'];
  const COLOR_ZH = { red: '紅', blue: '藍', green: '綠', gold: '金', white: '白', purple: '紫' };
  const lit = c => COLOR_ZH[c] + '燈籠';
  // before / after / until all mean "b is lit earlier than a": the lantern named FIRST is lit LATER.
  const LANTERN = {
    first: { en: a => `First, light the ${a} lantern.`, zh: a => `首先點亮${lit(a)}。` },
    start: { en: a => `Light the ${a} lantern first.`, zh: a => `最先點亮${lit(a)}。` },
    then: { en: a => `Then light the ${a} lantern.`, zh: a => `接著點亮${lit(a)}。` },
    next: { en: a => `After that, light the ${a} lantern.`, zh: a => `在那之後，點亮${lit(a)}。` },
    last: { en: a => `Light the ${a} lantern last.`, zh: a => `最後才點亮${lit(a)}。` },
    not: { en: a => `Do not light the ${a} lantern.`, zh: a => `不要點亮${lit(a)}。` },
    before: { two: 1, en: (a, b) => `Before you light the ${a} lantern, light the ${b} lantern.`, zh: (a, b) => `點亮${lit(a)}之前，先點亮${lit(b)}。` },
    after: { two: 1, en: (a, b) => `Light the ${a} lantern after the ${b} lantern.`, zh: (a, b) => `${lit(b)}點亮之後，再點亮${lit(a)}。` },
    until: { two: 1, en: (a, b) => `Do not light the ${a} lantern until the ${b} lantern is burning.`, zh: (a, b) => `${lit(b)}還沒亮之前，不要點亮${lit(a)}。` },
  };
  // White glass and gold glass are too close to tell apart at a glance: never hang both.
  const clash = (a, b) => (a === 'gold' && b === 'white') || (a === 'white' && b === 'gold');

  // Every lighting order that obeys the sentences.
  function lanternSolutions(clues) {
    const named = [];
    clues.forEach(c => { if (c.k !== 'not') [c.a, c.b].forEach(x => { if (x && !named.includes(x)) named.push(x); }); });
    const out = [];
    for (const p of perms(named)) {
      const at = x => p.indexOf(x), before = new Set();
      const ok = clues.every(c => {
        let r = true;
        if (c.k === 'first' || c.k === 'start') r = at(c.a) === 0;
        else if (c.k === 'last') r = at(c.a) === p.length - 1;
        else if (c.k === 'then' || c.k === 'next') r = [...before].every(x => at(x) < at(c.a));   // after everything said so far
        else if (c.b) r = at(c.b) < at(c.a);
        if (c.k !== 'not') { before.add(c.a); if (c.b) before.add(c.b); }
        return r;
      });
      if (ok) out.push(p);
    }
    return out;
  }
  function genLanterns(tier, rng) {
    const drop = rng() < .5 ? 'gold' : 'white', five = shuffle(COLORS.filter(c => c !== drop), rng);
    const inv = () => pick(tier > 2 ? ['before', 'after', 'until'] : ['before', 'after'], rng);
    let clues, hung;
    if (tier === 1) {
      const [a, b, c] = five; hung = five.slice(0, 4);
      clues = [{ k: 'first', a }, { k: 'then', a: b }, { k: rng() < .5 ? 'last' : 'next', a: c }];
    } else if (tier === 2) {
      const [a, b, c, d] = five; hung = rng() < .5 ? five.slice(0, 4) : five;
      clues = pick([
        [{ k: 'first', a }, { k: inv(), a: c, b }, { k: 'last', a: d }],
        [{ k: 'first', a }, { k: inv(), a: c, b }, { k: 'next', a: d }],
        [{ k: inv(), a: b, b: a }, { k: 'then', a: c }, { k: 'last', a: d }],
      ], rng);
    } else {
      const [a, b, c, d, e] = five; hung = five;
      const [p, q] = shuffle(['before', 'after', 'until'], rng);
      clues = pick([
        () => shuffle([{ k: p, a: b, b: a }, { k: q, a: c, b }, { k: 'last', a: d }, { k: 'not', a: e }], rng),
        () => shuffle([{ k: 'start', a }, { k: p, a: c, b }, { k: q, a: d, b: c }, { k: 'not', a: e }], rng),
        () => shuffle([{ k: 'start', a }, { k: p, a: c, b }, { k: q, a: d, b: c }, { k: 'last', a: e }], rng),
      ], rng)();
    }
    const order = lanternSolutions(clues)[0];
    let row = shuffle(hung, rng);
    const same = r => order.every((c, i) => r.filter(x => order.includes(x))[i] === c);
    while (same(row) || same(row.slice().reverse())) row = shuffle(hung, rng);   // hanging order must not be the answer
    return { row, clues, order, lines: clues.map(c => ({ en: LANTERN[c.k].en(c.a, c.b), zh: LANTERN[c.k].zh(c.a, c.b) })) };
  }

  // ---------------------------------------------------------------- statues
  const ANIMALS = ['cat', 'bird', 'snake', 'monkey', 'turtle'];
  const ANIMAL_ZH = { cat: '貓', bird: '鳥', snake: '蛇', monkey: '猴子', turtle: '烏龜' };
  const az = a => ANIMAL_ZH[a];
  /* "somewhere to the left of" says out loud that they need not be neighbours. A between-clue is
     only ever used when the three really stand side by side, while the solver reads it loosely:
     both ways a child can take the sentence lead to the same row. */
  const STATUE = {
    farL: { abs: 1, en: a => `The ${a} stands on the far left.`, zh: a => `${az(a)}站在最左邊。`, ok: (p, a) => p.indexOf(a) === 0 },
    farR: { abs: 1, en: a => `The ${a} stands on the far right.`, zh: a => `${az(a)}站在最右邊。`, ok: (p, a) => p.indexOf(a) === p.length - 1 },
    mid: { abs: 1, en: a => `The ${a} stands in the middle.`, zh: a => `${az(a)}站在正中間。`, ok: (p, a) => p.indexOf(a) === (p.length - 1) / 2 },
    next: { n: 2, sym: 1, en: (a, b) => `The ${a} is next to the ${b}.`, zh: (a, b) => `${az(a)}在${az(b)}旁邊。`, ok: (p, a, b) => Math.abs(p.indexOf(a) - p.indexOf(b)) === 1 },
    not: { n: 2, sym: 1, en: (a, b) => `The ${a} is not next to the ${b}.`, zh: (a, b) => `${az(a)}不在${az(b)}旁邊。`, ok: (p, a, b) => Math.abs(p.indexOf(a) - p.indexOf(b)) > 1 },
    left: { n: 2, en: (a, b) => `The ${a} is somewhere to the left of the ${b}.`, zh: (a, b) => `${az(a)}在${az(b)}的左邊某處。`, ok: (p, a, b) => p.indexOf(a) < p.indexOf(b) },
    right: { n: 2, en: (a, b) => `The ${a} is somewhere to the right of the ${b}.`, zh: (a, b) => `${az(a)}在${az(b)}的右邊某處。`, ok: (p, a, b) => p.indexOf(a) > p.indexOf(b) },
    between: {
      n: 3, en: (a, b, c) => `The ${a} is between the ${b} and the ${c}.`, zh: (a, b, c) => `${az(a)}在${az(b)}和${az(c)}之間。`,
      ok: (p, a, b, c) => (p.indexOf(a) - p.indexOf(b)) * (p.indexOf(a) - p.indexOf(c)) < 0,
      strict: (p, a, b, c) => Math.abs(p.indexOf(b) - p.indexOf(c)) === 2 && (p.indexOf(a) - p.indexOf(b)) * (p.indexOf(a) - p.indexOf(c)) < 0,
    },
  };
  // Every way the template can be filled from `names` (symmetrical ones in one fixed word order).
  function statueFills(k, names) {
    const t = STATUE[k], n = t.n || 1, out = [], idx = x => ANIMALS.indexOf(x);
    for (const a of names) {
      if (n === 1) { out.push([a]); continue; }
      for (const b of names) {
        if (b === a || (t.sym && idx(b) < idx(a))) continue;
        if (n === 2) { out.push([a, b]); continue; }
        for (const c of names) if (c !== a && idx(c) > idx(b)) out.push([a, b, c]);
      }
    }
    return out;
  }
  const holds = (c, p) => STATUE[c.k].ok(p, ...c.w);
  const statueSolutions = (clues, names) => { const out = []; for (const p of perms(names)) if (clues.every(c => holds(c, p))) out.push(p); return out; };
  function genStatues(tier, rng) {
    const n = tier > 2 ? 5 : 4;
    const kinds = tier === 1 ? ['farL', 'farR', 'next', 'left', 'right'] : tier === 2 ? ['farL', 'farR', 'next', 'not', 'left', 'right', 'between'] : Object.keys(STATUE);
    const maxAbs = tier === 1 ? 2 : 1, want = tier === 1 ? [2, 3] : tier === 2 ? [3, 4] : [4, 5];
    for (let guard = 0; ; guard++) {
      const row = shuffle(ANIMALS, rng).slice(0, n), names = ANIMALS.filter(a => row.includes(a)), cap = guard > 400 ? 9 : 2;
      const pool = [];
      kinds.forEach(k => { const f = shuffle(statueFills(k, names).filter(w => (STATUE[k].strict || STATUE[k].ok)(row, ...w)), rng); f.slice(0, 2).forEach(w => pool.push({ k, w })); });
      let clues = [], left = [...perms(names)];
      for (const c of shuffle(pool, rng)) {
        if (left.length === 1) break;
        if (STATUE[c.k].abs && clues.filter(x => STATUE[x.k].abs).length >= maxAbs) continue;
        if (clues.filter(x => x.k === c.k).length >= cap) continue;
        const l2 = left.filter(p => holds(c, p));
        if (l2.length < left.length) { clues.push(c); left = l2; }
      }
      if (left.length !== 1) continue;
      for (const c of clues.slice()) { const rest = clues.filter(x => x !== c); if (statueSolutions(rest, names).length === 1) clues = rest; }   // nothing said twice
      const said = new Set(clues.flatMap(c => c.w));
      if (guard <= 400 && (clues.length < want[0] || clues.length > want[1] || said.size < n - 1 || (tier === 1 && !clues.some(c => STATUE[c.k].abs)))) continue;
      if (tier === 1) clues.sort((x, y) => (STATUE[y.k].abs || 0) - (STATUE[x.k].abs || 0));
      let start = shuffle(row, rng);
      while (start.filter((a, i) => a !== row[i]).length < 3) start = shuffle(row, rng);
      return { row, start, names, clues, lines: clues.map(c => ({ en: STATUE[c.k].en(...c.w), zh: STATUE[c.k].zh(...c.w) })) };
    }
  }

  // ---------------------------------------------------------------- beam
  /* 5 × 5 cells seen from above, row 0 at the back. > v < ^ = the lamp and where it points,
     M = mirror (turns in 45° steps, both faces reflect), A B C = crystals, # = pillar.
     selfTest() proves that all three crystals can be reached in every layout. */
  const BEAM_LAYOUTS = [
    { tier: 1, g: ['C.M.M', '.....', '....B', 'A.M..', '..^..'] },
    { tier: 1, g: ['..A..', '.....', 'M...C', 'M.M..', '^.B..'] },
    { tier: 1, g: ['M.M.A', '.....', 'C....', '..M.B', '..^..'] },
    { tier: 1, g: ['.v...', 'B....', '.....', 'MM..M', 'A...C'] },
    { tier: 2, g: ['.....', '....B', '>.M..', '.MM.M', '.C..A'] },
    { tier: 2, g: ['.A...', '.....', '.MM.M', 'C...M', '..^.B'] },
    { tier: 2, g: ['B.MMM', '....C', '.....', '..M.<', '...A.'] },
    { tier: 2, g: ['v.C..', '.....', 'M...M', 'M.M..', '..A.B'] },
    { tier: 3, g: ['>..M.', 'M.MMM', 'C...A', '...#.', '..B..'] },
    { tier: 3, g: ['C....', '....#', 'M.M.B', 'M.MM.', 'A..^.'] },
    { tier: 3, g: ['..v.B', '#....', 'M.M.M', 'M...M', 'A...C'] },
    { tier: 3, g: ['.A.MM', '>.MM.', 'B.M.C', '.....', '...#.'] },
  ];
  const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // east, south (towards the player), west, north
  // REFLECT[mirror angle in 45° steps][direction in] → direction out; same = edge-on, -1 = thrown straight back
  const REFLECT = [[0, -1, 2, -1], [3, 2, 1, 0], [-1, 1, -1, 3], [1, 0, 3, 2]];
  function readLayout(l) {
    const cells = {}, mirrors = []; let src = null;
    l.g.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      if ('>v<^'.includes(ch)) src = { x, y, d: '>v<^'.indexOf(ch) };
      cells[x + ',' + y] = { ch, x, y, i: ch === 'M' ? mirrors.push({ x, y }) - 1 : -1 };
    }));
    return { cells, mirrors, src };
  }
  function traceBeam(L, turn) {
    let { x, y, d } = L.src; const pts = [[x, y]], used = [];
    for (let i = 0; i < 80; i++) {
      x += DIR[d][0]; y += DIR[d][1];
      if (x < 0 || y < 0 || x > 4 || y > 4) { pts.push([x - DIR[d][0] * .1, y - DIR[d][1] * .1]); return { pts, hit: null, used }; }
      const c = L.cells[x + ',' + y]; if (!c) continue;
      if (c.ch !== 'M') { pts.push([x, y]); return { pts, hit: 'ABC'.includes(c.ch) ? c.ch : null, used }; }
      const nd = REFLECT[turn[c.i]][d];
      if (nd === d) continue;
      pts.push([x, y]); used.push(c.i);
      if (nd < 0) return { pts, hit: null, used };
      d = nd;
    }
    return { pts, hit: null, used };
  }
  // letter → the mirror setting that needs the fewest turns from `from`
  function beamRoutes(L, from) {
    const n = L.mirrors.length, best = {}, useful = new Set();
    for (let c = 0; c < 4 ** n; c++) {
      const t = []; for (let i = 0, q = c; i < n; i++, q >>= 2) t.push(q & 3);
      const r = traceBeam(L, t); if (!r.hit) continue;
      r.used.forEach(i => useful.add(i));
      const cost = t.reduce((m, v, i) => m + (v - from[i] + 4) % 4, 0);
      if (!best[r.hit] || cost < best[r.hit].cost) best[r.hit] = { turn: t, cost };
    }
    return { best, useful };
  }
  // "the opposite of 'hot'" / "another word for 'happy'" → the sentence the keeper says
  const beamLine = b => `Send the light to ${b.clue}.`;
  function beamZh(b) {
    const w = (b.clue.match(/'([^']+)'/) || [])[1] || '';
    return (/^the opposite/.test(b.clue) ? `把光送到「${w}」的相反詞。` : `把光送到和「${w}」意思相同的字。`) + (/for a person/.test(b.clue) ? '（形容人的時候）' : '');
  }

  // ---------------------------------------------------------------- data-driven chambers
  const data = kind => (typeof RELIC_PUZ !== 'undefined' && RELIC_PUZ[kind]) || [];
  const ofTier = (kind, tier) => { const l = data(kind).filter(x => x.tier === tier); return l.length ? l : data(kind); };

  /* 「看中文」 translations of the data-driven texts, keyed by the answer. They translate the question
     and nothing more. An entry without one simply has no translation button. */
  const ZH_RIDDLE = {
    clock: '我有手，卻不能拍手；我有臉，卻不能微笑。我是什麼？', piano: '我有很多 key，卻打不開任何一扇門。我是什麼？',
    towel: '我擦得越乾，自己就越濕。我是什麼？', egg: '要先把我打破，才能煮我裡面的東西。我是什麼？',
    needle: '我有一隻眼睛，卻看不見。我是什麼？', comb: '我有很多牙齒，卻從不吃東西。我是什麼？',
    shadow: '在陽光下我整天跟著你，卻從不說一句話。我是什麼？', candle: '我年輕時很高，年老時很矮。我是什麼？',
    bottle: '我有脖子，卻沒有頭。我是什麼？', stamp: '我待在一個角落裡，就能環遊世界。我是什麼？',
    echo: '我沒有嘴巴，但你在山裡大喊時，我會回答你。我是什麼？', map: '我有城市卻沒有房子，有河流卻沒有水。我是什麼？',
    footsteps: '你拿走（take）越多的我，身後就留下越多的我。我是什麼？', secret: '你擁有我時，可能想和人分享；一分享，你就失去我。我是什麼？',
    fire: '我沒有生命，卻會長大。我需要空氣，水會殺死我。我是什麼？', hole: '從我這裡拿走越多，我就越大。我是什麼？',
    silence: '你一說出我的名字，就把我打破了。我是什麼？', river: '我會跑（run）卻從不走路，有嘴（mouth）卻從不說話。我是什麼？',
    mirror: '我模仿你做的每一件事，但我沒有生命。你的左手是我的右手。', umbrella: '雨落下來時，我就升到你的頭上。我是什麼？',
    tomorrow: '我總是快要來了，卻從來沒有到達。我是什麼？', age: '我每年都往上升，卻從不下降。我是什麼？',
    name: '它是你的，但別人用它的次數比你多得多。', light: '我能充滿整個房間，卻不占任何空間。我是什麼？',
    book: '我有脊椎（spine）卻沒有骨頭，有很多葉子（leaves）卻沒有根。我是什麼？', promise: '你不用碰我就能打破我，所以許下我之前要想清楚。',
    breath: '我比羽毛還輕，但最強壯的人也無法把我留住（hold）很久。', sponge: '我全身都是洞，卻還是能裝住水。我是什麼？',
    compass: '我有一根針，卻從不縫衣服。旅人靠我找到北方。', hourglass: '我身體裡有一片小沙漠。把我倒過來，時間就重新開始。',
  };
  const ZH_PLATE = {
    socks: '穿在腳上、鞋子裡面的東西。', gloves: '天冷時戴在手上的東西。', scarf: '冬天圍在脖子上的東西。', belt: '繫在腰上，讓褲子不會掉的東西。',
    camel: '這種動物背上有駝峰，在沙漠裡行走。', elephant: '這種動物有很長的鼻子，叫作 trunk。', snake: '這種動物沒有腳，用肚子移動。', turtle: '這種動物把硬殼的家背在背上。',
    spoon: '用它來喝湯。', knife: '用它來切麵包。', fridge: '這台機器讓食物保持低溫。', cup: '用它來喝茶。',
    eraser: '用它擦掉鉛筆的痕跡。', ruler: '用它畫一條直線。', library: '去這個地方借書。', teacher: '這個人在課堂上幫助學生學習。',
    sun: '它白天在天空發光，讓我們溫暖。', rain: '水從雲裡落下來，就成了這個。', island: '四面都是水的陸地。', desert: '非常乾燥、充滿沙子的地方。',
    ears: '你用它們來聽。', nose: '你用它聞花香。', knee: '它在腿的中間，可以彎曲。', fingers: '你的手上有五根。',
    firefighter: '這個人負責滅火。', dentist: '這個人照顧你的牙齒。', pilot: '這個人駕駛飛機。', baker: '這個人做麵包和蛋糕來賣。',
    museum: '去那裡看歷史上古老又重要的東西。', pharmacy: '去那裡買藥。', station: '在那裡等著上火車。', bridge: '蓋在河上，讓人可以過去。',
    typhoon: '從海上來、帶著大雨的強風。', lightning: '天空中一道明亮的電光。', fog: '靠近地面、讓人看不清楚的雲。', drought: '很長一段時間完全沒下雨。',
    compass: '它告訴你哪邊是北方。', tent: '在野外露營時睡在它裡面。', lantern: '用它可以把光提在手上。', rope: '它又長又堅固，用來綁東西。',
    price: '買一樣東西要付的錢數。', customer: '在商店買東西的人。', change: '付太多錢之後找回來的錢。', cheap: '只要很少的錢。',
    thirsty: '需要喝水時的感覺。', nervous: '大考前一刻的感覺。', bored: '沒有有趣的事可做時的感覺。', proud: '把一件事做得很好之後的感覺。',
    pyramid: '有四個三角形側面的巨大石造建築。', treasure: '黃金、珠寶和其他非常貴重的東西。', ruins: '非常古老的建築留下的殘破部分。', king: '統治國家、戴著王冠的男人。',
    caravan: '一起穿越沙漠的一群人和動物。', oasis: '沙漠中有水和樹的地方。', guide: '為別人帶路的人。', journey: '從一地到另一地的漫長旅程。',
    brave: '不怕面對危險的人。', honest: '總是說實話的人。', patient: '可以等很久而不生氣的人。', generous: '喜歡把東西送給別人的人。',
    discover: '找到以前沒有人知道的東西。', disappear: '離開，並且變得再也看不見。', protect: '讓人或物不受傷害。', promise: '說你一定會做某件事。',
    century: '一百年的時間。', dozen: '十二個東西一組。', midnight: '晚上十二點。', dawn: '太陽剛升起的時候。',
    statue: '用石頭或金屬做成的人像或動物像。', stairs: '在建築裡爬上爬下所走的東西。', tunnel: '在地底下的狹長通道。', secret: '很少人知道、被藏起來的事。',
  };
  const ZH_CIPHER = {
    '1:715': ['神殿的大門在七點十五分打開。不要遲到。', '大門幾點打開？'], '1:206': ['舊地圖在兩百零六號房。門是藍色的。', '房間號碼是多少？'],
    '1:12': ['商人有二十個燈籠。他在市場賣掉八個。', '他現在有幾個燈籠？'], '1:15': ['井邊有九隻駱駝。又有六隻從沙漠走進來。', '現在有幾隻駱駝？'],
    '1:24': ['Lina 找到十一枚金幣，接著找到十三枚銀幣。', '她總共找到幾枚硬幣？'], '1:840': ['漲潮時，船在八點四十分離港。', '船幾點離開？'],
    '1:13': ['塔有三十級階梯。守衛已經爬了十七級。', '還剩幾級？'], '1:20': ['帳篷裡有五個籃子，每個籃子有四顆柳橙。', '有幾顆柳橙？'],
    '2:14': ['商隊帶著十二隻駱駝出發。三隻在暴風中跑走了，後來商人又買了五隻。', '現在有幾隻駱駝？'],
    '2:46': ['夜市有六排攤位，每排八攤。有兩攤沒開。', '有幾攤是開著的？'], '2:125': ['一張地毯九十枚硬幣，一盞燈三十五枚。你各買一個。', '你要付幾枚硬幣？'],
    '2:23': ['祭司在神殿點了四十根蠟燭。風吹熄了一半，之後他又重新點亮三根。', '現在有幾根蠟燭亮著？'],
    '2:710': ['船預定六點五十分到。因為起霧，晚了二十分鐘。', '船幾點到的？'], '2:35': ['Omar 有一百枚硬幣。他花四十五枚買地圖、二十枚買繩子。', '他還剩幾枚？'],
    '2:30': ['四位探險家平分椰棗，每人分到七顆，還剩兩顆。', '一開始有幾顆？'], '2:32': ['第一座塔高五十公尺，第二座塔矮十八公尺。', '第二座塔高幾公尺？'],
    '3:93': ['墓裡有一打罐子，每個罐子裝九顆珍珠。小偷拿走十五顆。', '還剩幾顆珍珠？'], '3:150': ['商隊一天走二十五公里。走了六天，然後休息。', '一共走了幾公里？'],
    '3:50': ['商人買了八十個燈籠。星期一賣掉四分之一，星期二賣掉十個。', '還剩幾個燈籠？'], '3:108': ['船上有三十六名水手，商人的人數是水手的兩倍。', '水手和商人加起來有幾人？'],
    '3:915': ['九點四十五分漲潮。洞穴在那之前三十分鐘為止都是乾的。', '洞穴到幾點為止是乾的？'], '3:20': ['國王有兩百名守衛。他派六十名往北，再派那個數字的兩倍往南。', '有幾名守衛留在國王身邊？'],
    '3:10': ['每片地圖十五枚硬幣。你有一百枚，能買幾片就買幾片。', '你還剩幾枚？'], '3:63': ['舊橋有七十二塊木板，每八塊就有一塊壞掉。', '有幾塊沒有壞？'],
  };

  // ---------------------------------------------------------------- one session's content
  /* plan = { type, tier, lines:[{en, zh}] the inscription, speech:[…] everything this session can
     say aloud, …type-specific }. The runtime speaks nothing that is not in plan.speech. */
  function makePlan(type, tier, rng) {
    let p;
    if (type === 'lanterns') p = genLanterns(tier, rng);
    else if (type === 'statues') p = genStatues(tier, rng);
    else if (type === 'riddle') {
      const r = pick(ofTier('riddle', tier), rng);
      p = { item: r, words: shuffle([r.a, ...r.no], rng), answer: r.a, lines: [{ en: r.text, zh: ZH_RIDDLE[r.a] }], note: `${r.a}：${r.zh}` };
    } else if (type === 'plates') {
      const set = pick(ofTier('plates', tier), rng);
      p = { title: set.title, rows: set.rows.map(r => ({ en: r.clue, zh: ZH_PLATE[r.ok], ok: r.ok, words: shuffle([r.ok, ...r.no], rng) })) };
      p.lines = p.rows.map(r => ({ en: r.en, zh: r.zh }));
      p.note = p.rows.map(r => r.ok).join('・');
    } else if (type === 'beam') {
      const b = pick(ofTier('beam', tier), rng), l = pick(BEAM_LAYOUTS.filter(x => x.tier === tier), rng), L = readLayout(l);
      const words = shuffle([b.a, ...b.no], rng), letter = 'ABC'[words.indexOf(b.a)];
      let turn; do turn = L.mirrors.map(() => Math.floor(rng() * 4)); while (traceBeam(L, turn).hit || beamRoutes(L, turn).best[letter].cost < 2);
      p = { layout: L, words, answer: b.a, letter, turn, lines: [{ en: beamLine(b), zh: beamZh(b) }], note: b.zh };
    } else {
      const c = pick(ofTier('cipher', tier), rng), z = ZH_CIPHER[c.tier + ':' + c.code] || [];
      p = { code: c.code, lines: [{ en: c.text, zh: z[0] }, { en: c.ask, zh: z[1] }], note: c.zh };
    }
    p.type = type; p.tier = tier;
    p.speech = [KEEPER.intro[type], ...p.lines.map(l => l.en), ...KEEPER.win, ...KEEPER.wrong, KEEPER.fail];
    return p;
  }

  function linesByType() {
    const out = { fixed: FIXED.slice(), lanterns: [], statues: [], riddle: [], plates: [], beam: [], cipher: [] };
    for (const k in LANTERN) for (const a of COLORS) {
      if (!LANTERN[k].two) out.lanterns.push(LANTERN[k].en(a));
      else for (const b of COLORS) if (b !== a && !clash(a, b)) out.lanterns.push(LANTERN[k].en(a, b));
    }
    for (const k in STATUE) statueFills(k, ANIMALS).forEach(w => out.statues.push(STATUE[k].en(...w)));
    data('riddle').forEach(r => out.riddle.push(r.text));
    data('plates').forEach(s => s.rows.forEach(r => out.plates.push(r.clue)));
    data('beam').forEach(b => out.beam.push(beamLine(b)));
    data('cipher').forEach(c => out.cipher.push(c.text, c.ask));
    return out;
  }
  function voiceLines() {
    const seen = new Set(), out = [];
    Object.values(linesByType()).forEach(l => l.forEach(text => { if (!seen.has(text)) { seen.add(text); out.push({ text, voice: 'keeper' }); } }));
    return out;
  }

  function mulberry(seed) {
    return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function selfTest() {
    const problems = [], bad = (w, m) => { if (problems.length < 40) problems.push(w + ': ' + m); };
    const voiced = new Set(voiceLines().map(l => l.text)), counts = {}, by = linesByType();
    for (const k in by) counts[k] = new Set(by[k]).size;
    voiced.forEach(t => { if (!/^[A-Z][^<>]*[.?!]$/.test(t)) bad('line', 'not a clean sentence: ' + t); });
    const used = new Set(), noZh = new Set(); let sessions = 0;
    for (const type of TYPES) for (const tier of [1, 2, 3]) for (let seed = 1; seed <= 500; seed++) {
      const w = `${type} t${tier} #${seed}`; let p;
      try { p = makePlan(type, tier, mulberry(seed * 7919 + tier)); } catch (e) { bad(w, 'threw ' + e.message); continue; }
      sessions++;
      p.speech.forEach(t => { used.add(t); if (!voiced.has(t)) bad(w, 'not in voiceLines(): ' + t); });
      p.lines.forEach(l => { if (!l.zh) noZh.add(l.en); });
      if (type === 'lanterns') {
        const sol = lanternSolutions(p.clues);
        if (sol.length !== 1) bad(w, sol.length + ' orders fit');
        if (sol[0].join() !== p.order.join()) bad(w, 'stored order is not the solution');
        if (p.order.length !== [0, 3, 4][tier] && !(tier === 3 && [4, 5].includes(p.order.length))) bad(w, p.order.length + ' steps');
        if (!p.order.every(c => p.row.includes(c)) || p.row.some(a => p.row.some(b => clash(a, b)))) bad(w, 'bad lantern set');
        p.clues.filter(c => c.k === 'not').forEach(c => { if (p.order.includes(c.a) || !p.row.includes(c.a)) bad(w, 'decoy is wrong'); });
      } else if (type === 'statues') {
        const sol = statueSolutions(p.clues, p.names);
        if (sol.length !== 1 || sol[0].join() !== p.row.join()) bad(w, sol.length + ' rows fit');
        const strict = [...perms(p.names)].filter(q => p.clues.every(c => (STATUE[c.k].strict || STATUE[c.k].ok)(q, ...c.w)));
        if (strict.length !== 1) bad(w, 'the strict reading of "between" gives ' + strict.length);
        p.clues.forEach((c, i) => { if (statueSolutions(p.clues.filter((_, j) => j !== i), p.names).length < 2) bad(w, 'redundant clue: ' + p.lines[i].en); });
        if (p.row.length !== (tier > 2 ? 5 : 4) || p.start.join() === p.row.join()) bad(w, 'bad row');
        if (p.clues.length > 5) bad(w, p.clues.length + ' clues');
      } else if (type === 'riddle') {
        if (p.words.length !== 4 || new Set(p.words).size !== 4 || !p.words.includes(p.answer)) bad(w, 'bad tablets');
      } else if (type === 'plates') {
        if (p.rows.length !== 4 || p.rows.some(r => r.words.length !== 3 || !r.words.includes(r.ok))) bad(w, 'bad rows');
      } else if (type === 'beam') {
        const best = beamRoutes(p.layout, p.turn).best[p.letter];
        if (!best || traceBeam(p.layout, best.turn).hit !== p.letter) bad(w, 'no route to the answer');
        if (traceBeam(p.layout, p.turn).hit) bad(w, 'starts on a crystal');
      } else if (!/^\d{2,3}$/.test(p.code)) bad(w, 'code ' + p.code);
    }
    BEAM_LAYOUTS.forEach((l, i) => {
      const L = readLayout(l), w = 'layout ' + i, r = beamRoutes(L, L.mirrors.map(() => 0));
      if (l.g.length !== 5 || l.g.some(x => x.length !== 5) || !L.src) bad(w, 'shape');
      'ABC'.split('').forEach(c => { if (!r.best[c]) bad(w, c + ' cannot be reached'); });
      if (r.useful.size !== L.mirrors.length) bad(w, 'a mirror is never needed');
    });
    if (BEAM_LAYOUTS.length < 8) bad('layouts', 'fewer than 8');
    return { ok: !problems.length, report: { sessions, voiceLines: voiced.size, perType: counts, linesHeard: used.size, layouts: BEAM_LAYOUTS.length, withoutZh: [...noZh], problems } };
  }

  // ================================================================ 2. session
  const TITLES = {
    lanterns: ['順序燈籠', 'Lanterns in Order'], statues: ['方位石像', 'The Row of Statues'], riddle: ['祭壇謎語', 'The Riddle Altar'],
    plates: ['踏板之路', 'The Stepping Stones'], beam: ['光之鏡', 'Mirrors of Light'], cipher: ['密碼轉輪', 'The Number Lock'],
  };
  const HOWTO = {
    lanterns: '依照銘文的順序點燈籠。沒有提到的燈不要點。', statues: '點一座石像，再點另一個位置交換。左右以你面對石像的方向為準。',
    riddle: '選出謎底石板，再放上祭壇。', plates: '踩上符合描述的石板，一排一排走過深淵。',
    beam: '點鏡子轉方向，讓光照到正確的水晶，再釋放光芒。', cipher: '拖動轉輪（或直接點數字），由外圈到內圈排出密碼。',
  };
  const ACTION = { statues: '拉下把手', riddle: '放上祭壇', beam: '釋放光芒', cipher: '拉下把手' };

  const CSS = `
.rl-pz-root{position:absolute;inset:0;pointer-events:none;overflow:hidden;color:#f4ead6;font-family:var(--ui-font,system-ui,sans-serif);-webkit-user-select:none;user-select:none;
 --pz-gold:#d9b06a;--pz-hi:#f7e2ae;--pz-serif:Georgia,'Iowan Old Style','Palatino Linotype','Times New Roman',serif}
.rl-pz-root *,.rl-pz-root *::before,.rl-pz-root *::after{box-sizing:border-box}
.rl-pz-root button{font:inherit;color:inherit;background:none;border:0;margin:0;padding:0;cursor:pointer;pointer-events:auto;touch-action:manipulation}
.rl-pz-root button:focus-visible{outline:2px solid var(--pz-hi);outline-offset:2px}
.rl-pz-root svg{display:block;width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.rl-pz-panel{position:absolute;left:50%;top:calc(var(--pz-top,0px) + 12px);width:min(660px,calc(100% - 20px));padding:11px 18px 10px;transform:translate(-50%,-14px);opacity:0;transition:opacity .6s,transform .8s cubic-bezier(.2,.8,.2,1);
 background:linear-gradient(180deg,rgba(28,19,14,.93),rgba(14,9,8,.9));border:1px solid rgba(217,176,106,.62);border-radius:3px;box-shadow:0 14px 40px rgba(0,0,0,.5),inset 0 0 40px rgba(0,0,0,.35)}
.rl-pz-panel::before{content:'';position:absolute;inset:4px;border:1px solid rgba(217,176,106,.24);border-radius:2px}
.rl-pz-panel::after{content:'';position:absolute;left:50%;top:-5px;width:9px;height:9px;transform:translateX(-50%) rotate(45deg);background:#1a110d;border:1px solid var(--pz-gold)}
.rl-pz-root.is-in .rl-pz-panel{opacity:1;transform:translate(-50%,0)}
.rl-pz-head{display:flex;align-items:baseline;gap:9px;padding-bottom:6px;border-bottom:1px solid rgba(217,176,106,.26)}
.rl-pz-head strong{font-family:'Noto Serif TC','Songti TC',var(--pz-serif);font-size:15px;font-weight:700;letter-spacing:.12em;color:var(--pz-hi)}
.rl-pz-head em{font-family:var(--pz-serif);font-size:12.5px;font-style:italic;color:#c3ab7e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1}
.rl-pz-stars{display:flex;gap:4px;align-self:center;font-size:17px;color:var(--pz-hi)}
.rl-pz-stars svg{fill:currentColor;stroke:none;filter:drop-shadow(0 0 5px rgba(247,200,110,.7));transition:opacity .5s,transform .5s}
.rl-pz-stars .is-lost{opacity:.2;transform:scale(.78);filter:none}
.rl-pz-stars .is-pop{animation:rl-pz-pop .6s cubic-bezier(.2,1.6,.4,1) both}
.rl-pz-body{display:flex;gap:13px;align-items:center;padding:8px 0 6px}
.rl-pz-say{position:relative;flex:none;width:44px;height:44px;border-radius:50%!important;display:grid;place-items:center;font-size:21px!important;color:var(--pz-hi)!important;border:1px solid rgba(217,176,106,.6)!important;background:radial-gradient(circle at 50% 35%,rgba(217,176,106,.26),rgba(30,18,12,.4))!important}
.rl-pz-say.is-on::after{content:'';position:absolute;inset:-1px;border-radius:50%;border:1px solid var(--pz-hi);animation:rl-pz-wave 1.5s ease-out infinite}
.rl-pz-lines{flex:1;min-width:0;margin:0;padding:0;list-style:none}
.rl-pz-line{position:relative;padding:2px 0;font-family:var(--pz-serif);font-size:18.5px;line-height:1.34;color:#f6ecd8;transition:color .3s,opacity .3s}
.rl-pz-line small{display:block;font-family:var(--ui-font,system-ui,sans-serif);font-size:13px;line-height:1.45;color:#cdb991}
.rl-pz-lines.is-talking .rl-pz-line{opacity:.62}
.rl-pz-lines.is-talking .rl-pz-line.is-now{opacity:1;color:#fff6dc;text-shadow:0 0 14px rgba(247,206,120,.45)}
.rl-pz-line.is-many{padding-left:17px}
.rl-pz-line.is-many::before{content:'';position:absolute;left:2px;top:.72em;width:6px;height:6px;transform:rotate(45deg);border:1px solid var(--pz-gold)}
.rl-pz-line.is-broken{color:#ff9e86}
.rl-pz-line.is-broken::before{background:#e2553a;border-color:#ff9e86}
.rl-pz-lines.is-recap{display:grid;grid-template-columns:1fr 1fr;gap:2px 16px}
.rl-pz-line.is-ghost{color:#cdb991;font-style:italic}
.rl-pz-tools{display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center;min-height:32px}
.rl-pz-tool{position:relative;height:32px;display:inline-flex;align-items:center;gap:6px;font-size:13.5px!important;color:#e6cf9c!important}
.rl-pz-tool::before{content:'';position:absolute;inset:-6px -8px}
.rl-pz-tool span{border-bottom:1px solid rgba(217,176,106,.45);padding-bottom:1px}
.rl-pz-tool i{display:inline-flex;align-items:center;gap:1px;font-style:normal;font-size:12px;color:#c3ab7e}
.rl-pz-tool i svg{fill:currentColor;stroke:none}
.rl-pz-tool.is-skip{margin-left:auto;color:#a8967a!important}
.rl-pz-note{display:none;margin-top:6px;padding-top:8px;border-top:1px solid rgba(217,176,106,.26);font-size:15px;line-height:1.5;color:#f3e2ba}
.rl-pz-note b{display:block;font-size:13px;font-weight:700;letter-spacing:.1em;color:#c9ac74}
.rl-pz-root.is-done .rl-pz-note{display:block;animation:rl-pz-in .7s both}
.rl-pz-root.is-done .rl-pz-tools{display:none}
.rl-pz-foot{position:absolute;left:0;right:0;bottom:0;padding:16px 14px 14px;display:flex;align-items:center;justify-content:center;gap:16px;opacity:0;transition:opacity .6s;background:linear-gradient(0deg,rgba(8,5,4,.78),transparent)}
.rl-pz-root.is-in .rl-pz-foot{opacity:1}
.rl-pz-tip{font-size:14px;line-height:1.45;color:#eadfc6;text-shadow:0 1px 4px #000,0 0 10px rgba(0,0,0,.8);transition:color .2s;max-width:30em}
.rl-pz-tip.is-warn{color:#ffb39c}
.rl-pz-tip.is-good{color:#ffe7a6}
.rl-pz-btn{flex:none;min-height:46px;padding:9px 22px!important;border-radius:3px!important;font-size:16px!important;font-weight:700!important;letter-spacing:.08em;color:#2a1708!important;white-space:nowrap;
 background:linear-gradient(180deg,#f8e2a4,#d9a850 55%,#b9832f)!important;border:1px solid #ffeebc!important;box-shadow:0 6px 20px rgba(0,0,0,.5),0 0 22px rgba(240,180,80,.22);transition:opacity .3s,filter .3s,transform .12s}
.rl-pz-btn:active{transform:translateY(2px)}
.rl-pz-btn:disabled{opacity:.42;filter:saturate(.35);cursor:default}
.rl-pz-root.is-port .rl-pz-panel{padding:9px 13px 7px;top:calc(var(--pz-top,0px) + 9px)}
.rl-pz-root.is-port .rl-pz-line{font-size:16.5px;line-height:1.3;padding:1.5px 0}
.rl-pz-root.is-port .rl-pz-line.is-many{padding-left:15px}
.rl-pz-root.is-port .rl-pz-lines.is-long .rl-pz-line{font-size:15px}
.rl-pz-root.is-port .rl-pz-body{gap:10px;padding:6px 0 4px}
.rl-pz-root.is-port .rl-pz-foot{flex-direction:column;gap:9px;padding:14px 16px 13px;text-align:center}
.rl-pz-root.is-port .rl-pz-tip{font-size:13.5px}
@keyframes rl-pz-pop{from{opacity:0;transform:scale(2.2) rotate(-25deg)}to{opacity:1;transform:none}}
@keyframes rl-pz-wave{from{opacity:.9;transform:scale(1)}to{opacity:0;transform:scale(1.55)}}
@keyframes rl-pz-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.rl-pz-root *,.rl-pz-root *::after{animation:none!important;transition:none!important}}`;

  const SVG = 'http://www.w3.org/2000/svg';
  const ICONS = {
    voice: 'M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5zM15.2 9a4.2 4.2 0 0 1 0 6M17.8 6.4a8 8 0 0 1 0 11.2',
    zh: 'M4 6h9M8.5 4v2M11 6c-1 4-3.6 6.6-7 8M6 9c1.2 2.4 3 4 5.4 5M13 20l4-10 4 10M14.4 16.6h5.2',
    text: 'M6 3.5h9l3.5 3.5v13.5H6zM9 10.5h6.5M9 14h6.5M9 17.4h4',
    skip: 'M5 6l7 6-7 6zM14 6v12',
    star: 'M12 2.2l2.7 6.3 6.8.6-5.2 4.5 1.6 6.7L12 16.7l-5.9 3.6 1.6-6.7-5.2-4.5 6.8-.6z',
  };
  function icon(name) {
    const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p);
    return s;
  }
  function h(tag, cls, ...kids) {
    const e = document.createElement(tag); if (cls) e.className = cls;
    kids.forEach(k => { if (k !== null && k !== undefined) e.append(k); });
    return e;
  }
  function button(cls, label, fn, ...kids) {
    const b = h('button', cls, ...kids); b.type = 'button'; if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', e => { e.stopPropagation(); fn(b); });
    return b;
  }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const media = q => typeof matchMedia !== 'undefined' && matchMedia(q).matches;

  /* Camera distance and vertical shift that fit `pts` between the inscription and the foot bar on
     ANY stage shape. view = { dir: from the look point to the camera, look, pts, fov }; free =
     { t, b } as fractions of the stage height. Mirrors the portrait widening in RelicArt's camera. */
  function solveShot(view, asp, free) {
    const port = clamp((1.15 - asp) / .65, 0, 1), fov = view.fov || 38, th = Math.tan(Math.min(fov + port * 14, 66) * Math.PI / 360);
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const n = norm(view.dir); let best = null;
    for (let d = 3.4; d < 27; d += .15) {
      const pos = view.look.map((v, i) => v + n[i] * d); pos[1] = Math.min(pos[1], 7.2); pos[2] = Math.min(pos[2], 18.5);
      const f = norm(sub(view.look, pos)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
      let mx = 0, lo = 9, hi = -9;
      for (const p of view.pts) { const q = sub(p, pos), z = Math.max(dot(q, f), .2), x = dot(q, r) / (z * th * asp), y = dot(q, u) / (z * th); mx = Math.max(mx, Math.abs(x)); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      best = { pos, lift: ((.5 - (lo + hi) / 4) - (free.t + free.b) / 2) / (1 + port * .7) };
      if (mx < .955 && (hi - lo) / 2 < (free.b - free.t) * .97) break;
    }
    return { pos: best.pos, look: view.look, fov, fit: 0, lift: best.lift };
  }

  let S = null;   // the running session

  function start(type, o) {
    stop();
    if (!TYPES.includes(type) || !o || !o.kit || !o.kit.stage || !o.hostEl) throw new Error('RelicPuzzles.start: bad arguments');
    const rng = o.rng || Math.random, tier = clamp(Math.round(o.tier) || 1, 1, 3), kit = o.kit;
    const s = S = {
      type, tier, rng, kit, o, plan: makePlan(type, tier, rng), T: kit.THREE, pal: kit.palette(), mistakes: 0, hints: 0, over: false, live: false, busy: true,
      quick: media('(prefers-reduced-motion: reduce)'), port: o.hostEl.clientWidth < o.hostEl.clientHeight * .9, offs: [], owned: [], objs: [], at: {}, talk: 0, main: false,
    };
    const never = new Promise(() => {}), alive = () => S === s;
    s.alive = alive;
    s.w = p => Promise.resolve(p).then(v => (alive() ? v : never));
    s.wait = ms => s.w(new Promise(r => { s.offs.push(kit.later(ms, r)); }));
    s.sfx = (n, q) => { if (alive()) o.sfx(n, q); };
    s.tick = fn => { const off = kit.tick(fn); s.offs.push(off); return off; };
    s.add = (obj, x, y, z, ry) => { obj.position.set(x || 0, y || 0, z || 0); if (ry) obj.rotation.y = ry; kit.stage.add(obj); s.objs.push(obj); return obj; };
    s.center = (name, obj, dy) => { s.at[name] = () => { const v = obj.getWorldPosition(new s.T.Vector3()); v.y += dy || 0; return v; }; };
    s.tween = (t, p, ms, e) => s.w(kit.tween(t, p, s.quick ? Math.min(ms, 120) : ms, e));
    s.burst = (v, col, n, q) => { if (alive()) kit.burst(v, col === undefined ? s.pal.glow : col, n, q); };
    // comes up out of the floor (or down from the ceiling when `from` > 0)
    s.rise = (obj, delay, from, ms) => { const y = obj.position.y; if (s.quick) return; obj.position.y = y + (from || -2.4); s.offs.push(kit.later(delay || 0, () => { if (alive()) kit.tween(obj, { 'position.y': y }, ms || 1100, 'out'); })); };
    buildPanel(s);
    s.ctl = BUILD[type](s);
    if (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) exposeForTests(s);
    if (typeof ResizeObserver !== 'undefined') { const r = new ResizeObserver(() => { if (s.main) s.reframe(250); }); r.observe(o.hostEl); s.offs.push(() => r.disconnect()); }
    if (typeof RelicAudio !== 'undefined' && RelicAudio.preload) RelicAudio.preload(s.plan.speech.map(text => ({ text, voice: 'keeper' })));
    enter(s);
  }

  function stop() {
    const s = S; if (!s) return;
    S = null; s.talk++;
    s.offs.splice(0).forEach(f => { try { f(); } catch (e) { /* already gone */ } });
    if (s.root) s.root.remove();
    if (!s.over && typeof RelicAudio !== 'undefined' && RelicAudio.stopVoice) RelicAudio.stopVoice();
    s.objs.forEach(o => { s.kit.offPick(o); s.kit.offDrag(o); });
    if (typeof RelicArt !== 'undefined' && RelicArt.kit === s.kit && RelicArt.clearStage) RelicArt.clearStage();
    else s.objs.forEach(o => s.kit.stage.remove(o));
    s.owned.forEach(x => x.dispose());
    if (typeof window !== 'undefined' && window.__relicPuz) window.__relicPuz = null;
  }

  // ---------------------------------------------------------------- the inscription
  function buildPanel(s) {
    if (!document.getElementById('rl-pz-css')) { const st = document.createElement('style'); st.id = 'rl-pz-css'; st.textContent = CSS; document.head.append(st); }
    const p = s.plan, t = TITLES[s.type], e = s.el = {};
    e.stars = h('div', 'rl-pz-stars', ...[1, 2, 3].map(() => icon('star')));
    e.lines = h('ul', 'rl-pz-lines');
    e.say = button('rl-pz-say', '再聽一次', () => { s.sfx('ui_tap'); s.recite(false); }, icon('voice'));
    const cost = () => h('i', '', '−1', icon('star'));
    e.text = s.type === 'cipher' ? button('rl-pz-tool', '', () => showText(true), icon('text'), h('span', '', '看英文原文'), s.tier > 1 ? cost() : null) : null;
    e.zh = button('rl-pz-tool', '', showZh, icon('zh'), h('span', '', '看中文'), cost());
    e.skip = button('rl-pz-tool is-skip', '', askSkip, icon('skip'), h('span', '', '略過'));
    e.tools = h('div', 'rl-pz-tools', e.text, e.zh, e.skip);
    e.note = h('div', 'rl-pz-note');
    e.panel = h('section', 'rl-pz-panel', h('div', 'rl-pz-head', h('strong', '', t[0]), h('em', '', p.title ? `${t[1]} · ${p.title}` : t[1]), e.stars), h('div', 'rl-pz-body', e.say, e.lines), e.tools, e.note);
    e.panel.setAttribute('aria-label', '銘文');
    e.tip = h('p', 'rl-pz-tip', HOWTO[s.type]); e.tip.style.margin = '0'; e.tip.setAttribute('aria-live', 'polite');
    e.act = ACTION[s.type] ? button('rl-pz-btn', '', () => { if (s.live && !s.busy && s.ctl.act) s.ctl.act(); }, ACTION[s.type]) : null;
    e.foot = h('div', 'rl-pz-foot', e.tip, e.act);
    s.root = h('div', 'rl-pz-root' + (s.port ? ' is-port' : ''), e.panel, e.foot);
    const top = s.o.hostEl.parentElement && s.o.hostEl.parentElement.querySelector('.rl-top.is-on');
    if (top) s.root.style.setProperty('--pz-top', top.offsetHeight + 'px');
    s.o.hostEl.append(s.root);
    s.zhOn = false; s.textOn = s.type !== 'cipher'; s.row = 0;

    s.shown = () => (s.type !== 'plates' ? p.lines : s.over ? p.rows.map(r => ({ en: r.ok, zh: r.zh })) : [p.lines[s.row]]);
    s.draw = () => {
      const list = s.shown();
      e.lines.className = 'rl-pz-lines' + (list.length > 3 ? ' is-long' : '') + (s.over && s.type === 'plates' ? ' is-recap' : '');
      e.lines.replaceChildren(...list.map((l, i) => {
        const hide = !s.textOn && !s.over;
        return h('li', 'rl-pz-line' + (list.length > 2 ? ' is-many' : '') + (hide ? ' is-ghost' : ''), hide ? (i ? 'Then answer the question.' : 'Listen to the story…') : l.en, (s.zhOn || (s.over && (list.length < 3 || s.type === 'plates' || !s.stars))) && l.zh ? h('small', '', l.zh) : null);
      }));
      e.zh.style.display = s.zhOn || !list.some(l => l.zh) ? 'none' : '';
      if (e.text) e.text.style.display = s.textOn ? 'none' : '';
      drawStars();
    };
    const drawStars = () => [...e.stars.children].forEach((x, i) => x.classList.toggle('is-lost', i >= s.score()));
    s.score = () => (s.mistakes > 2 ? 0 : Math.max(1, 3 - s.mistakes - s.hints));
    function showZh() { if (!s.live || s.zhOn) return; s.zhOn = true; s.hints++; s.sfx('rune_right', { pitch: -5, vol: .5 }); s.draw(); s.reframe(500); }
    function showText(paid) { if (s.textOn || s.over) return; s.textOn = true; if (paid && s.tier > 1) s.hints++; if (paid) s.sfx('ui_tap'); s.draw(); s.reframe(500); }
    s.showText = showText;
    let sure = 0;
    function askSkip() {
      if (!s.live || s.busy) return;
      if (sure) { s.skipped = true; s.lose(); return; }
      sure = 1; e.skip.querySelector('span').textContent = '再按一次確定略過'; s.sfx('ui_tap');
      s.offs.push(s.kit.later(3500, () => { if (S !== s || s.over) return; sure = 0; e.skip.querySelector('span').textContent = '略過'; }));
    }
    let tipOff = null;
    s.tip = (text, tone, ms) => {
      if (tipOff) tipOff();
      e.tip.textContent = text || HOWTO[s.type]; e.tip.className = 'rl-pz-tip' + (tone ? ' is-' + tone : ''); tipOff = null;
      if (text && ms !== 0) { tipOff = s.kit.later(ms || 4200, () => { if (S === s && !s.over) s.tip(''); }); s.offs.push(tipOff); }
    };
    s.free = () => {
      const H = s.o.hostEl.getBoundingClientRect(), a = e.panel.getBoundingClientRect(), b = e.foot.getBoundingClientRect(), k = v => (v - H.top) / Math.max(H.height, 1);
      return { t: Math.min(k(a.bottom) + .015, .62), b: Math.max(k(b.top) + .012, .7) };
    };
    s.aspect = () => s.o.hostEl.clientWidth / Math.max(s.o.hostEl.clientHeight, 1);
    s.shoot = (view, ms, free) => s.w(s.kit.setShot(solveShot(view, s.aspect(), free || s.free()), s.quick ? 0 : ms));
    s.reframe = ms => { if (s.main) s.shoot(s.ctl.view, ms); };
    s.draw();

    // the only way this module ever speaks
    s.speak = (text, first) => {
      if (S !== s) return Promise.resolve();
      if (!p.speech.includes(text)) console.error('RelicPuzzles: line missing from voiceLines(): ' + text);
      return Promise.resolve(s.o.say(text, { voice: 'keeper', interrupt: first !== false })).catch(() => {});
    };
    // read the inscription aloud, lighting up the line being read
    s.recite = async intro => {
      const id = ++s.talk, list = s.shown().slice(), same = () => S === s && s.talk === id;
      e.say.classList.add('is-on');
      if (intro) { await s.w(s.speak(KEEPER.intro[s.type])); if (!same()) return; await s.wait(260); }
      for (let i = 0; i < list.length && same(); i++) {
        const li = e.lines.children[i]; e.lines.classList.add('is-talking'); if (li) li.classList.add('is-now');
        const t0 = performance.now(); await s.w(s.speak(list[i].en, i === 0));
        if (!same()) return;
        if (li) li.classList.remove('is-now');
        // no sound on this device: a listening task would be impossible, so show the words for free
        if (s.type === 'cipher' && performance.now() - t0 < 350) { showText(false); break; }
        await s.wait(220);
      }
      if (same()) { e.lines.classList.remove('is-talking'); e.say.classList.remove('is-on'); }
    };
    s.hush = () => { s.talk++; e.lines.classList.remove('is-talking'); e.say.classList.remove('is-on'); [...e.lines.children].forEach(li => li.classList.remove('is-now')); };
  }

  // ---------------------------------------------------------------- the arc of a session
  async function enter(s) {
    const c = s.ctl;
    if (!s.quick) { await s.shoot(c.est, 1300, { t: .12, b: .92 }); await s.wait(250); }
    s.root.classList.add('is-in'); s.main = true;
    s.recite(true);
    const go = s.shoot(c.view, 1700);
    await s.wait(700);
    s.live = true; s.busy = false; if (c.ready) c.ready();
    await go;
  }
  /* One mistake. Resolves true when that was the third: the mechanism then opens by itself. */
  async function slip(s, msg) {
    s.busy = true; s.mistakes++; s.hush();
    try { s.o.onMistake && s.o.onMistake(); } catch (e) { console.warn('RelicPuzzles.onMistake', e); }
    [...s.el.stars.children].forEach((x, i) => x.classList.toggle('is-lost', i >= s.score()));
    if (s.mistakes > 2) { await s.wait(700); s.lose(); return true; }
    s.speak(KEEPER.wrong[s.mistakes - 1]);
    s.tip(msg, 'warn', 6000);
    await s.wait(650);
    s.busy = false;
    return false;
  }
  const settle = async (s, ok) => {
    if (s.over || S !== s) return;
    s.live = false; s.busy = true; s.over = true; s.hush(); s.main = false;
    s.stars = ok ? s.score() : 0;
    if (!ok) s.speak(KEEPER.fail);
    s.tip(ok ? '機關啟動了……' : '機關自己轉動了起來……', ok ? 'good' : '', 0);
    if (s.el.act) s.el.act.disabled = true;
    await s.ctl.finale(ok);
    s.sfx(ok ? 'puzzle_solved' : 'door_open');
    if (ok) s.speak(pick(KEEPER.win, s.rng));
    const e = s.el, note = s.plan.note;
    e.note.replaceChildren(h('b', '', ok ? '機關解開了' : '答案是'), s.type === 'plates' ? '' : note || '');
    if (!note && ok) e.note.textContent = '機關解開了';
    if (!note && !ok) e.note.replaceChildren(h('b', '', '機關自行開啟'), s.ctl.answer || '');
    s.root.classList.add('is-done');
    s.draw();
    [...e.stars.children].forEach((x, i) => {
      x.classList.toggle('is-lost', i >= s.stars);
      if (i < s.stars) s.offs.push(s.kit.later(250 + i * 260, () => { if (S === s) { x.classList.add('is-pop'); s.sfx('star', { pitch: i * 3 }); } }));
    });
    let told = false;
    const done = () => { if (told || S !== s) return; told = true; next.disabled = true; s.o.onDone({ stars: s.stars, mistakes: s.mistakes, skipped: !!s.skipped }); };
    const next = button('rl-pz-btn', '', () => { s.sfx('ui_tap'); done(); }, '繼續');
    if (e.act) e.act.remove();
    e.tip.textContent = ''; e.foot.append(next);
    s.offs.push(s.kit.later(20000, done));   // nobody is ever stuck here
  };
  function sessionVerbs(s) { s.slip = m => slip(s, m); s.solve = () => settle(s, true); s.lose = () => settle(s, false); }

  function exposeForTests(s) {
    window.__relicPuz = {
      type: s.type, plan: s.plan, names: () => Object.keys(s.at),
      state: () => ({ live: s.live, busy: s.busy, over: s.over, mistakes: s.mistakes, hints: s.hints, row: s.row, ...(s.ctl.state ? s.ctl.state() : {}) }),
      at: name => { const p = s.kit.toScreen(s.at[name]()), r = s.o.hostEl.getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; },
    };
  }

  // ================================================================ 3. chambers
  const box = (x0, x1, y0, y1, z0, z1) => { const o = []; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1 === undefined ? z0 : z1]) o.push([x, y, z]); return o; };
  function canvasPlane(s, w, d, px, draw, opt) {
    const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(d * px);
    draw(c.getContext('2d', { willReadFrequently: true }), c.width, c.height);
    const t = new s.T.CanvasTexture(c); t.colorSpace = s.T.SRGBColorSpace; t.anisotropy = 4;
    const m = new s.T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, ...(opt || {}) }), me = new s.T.Mesh(new s.T.PlaneGeometry(w, d), m);
    me.rotation.x = -Math.PI / 2; me.raycast = () => {}; s.owned.push(t, m);
    return me;
  }
  const hover = (obj, on, off) => { obj.userData.onHover = v => obj.userData.glow(v ? on : off === undefined ? 1 : typeof off === 'function' ? off() : off, 160); };
  // an unseen touch target around a thin prop, so a finger never slips past it to the one behind
  function touchBox(s, obj, w, hh, d) {
    const g = new s.T.BoxGeometry(w, hh, d), m = new s.T.MeshBasicMaterial({ visible: false }), me = new s.T.Mesh(g, m);
    me.position.y = hh / 2; me.userData.shared = true; obj.add(me); s.owned.push(g, m);
  }
  // a pillar of light at x,z
  function pillar(s, x, z, col, ms, y0) {
    y0 = y0 || .9;
    const b = s.kit.prop.beam({ color: col }); s.add(b); b.userData.on(0, 0); b.userData.set([x, y0, z], [x, y0 + .1, z]);
    const g = s.kit.glow(col, 5); g.material.opacity = 0; s.add(g, x, y0 + .6, z);
    const o = { v: 0 }, off = s.tick(() => b.userData.set([x, y0, z], [x, y0 + .1 + o.v * 7, z]));
    b.userData.on(1, 200); s.kit.tween(g.material, { opacity: .7 }, ms);
    return s.tween(o, { v: 1 }, ms, 'out').then(off);
  }
  // The great door at the back, with a row of gems on its leaf that light up as the player gets on.
  function gemDoor(s, z, n) {
    const d = s.add(s.kit.prop.door({}), 0, 0, z), T = s.T, geo = new T.OctahedronGeometry(.17, 0), rim = new T.TorusGeometry(.27, .035, 8, 24), off = s.kit.mat('stoneDark'), on = s.kit.mat('emissive');
    const gems = []; s.owned.push(geo, rim);
    for (let i = 0; i < n; i++) {
      const g = new T.Mesh(geo, off), r = new T.Mesh(rim, s.kit.mat('gold')), a = n > 1 ? lerp(-1, 1, i / (n - 1)) : 0, x = a * Math.min(1.35, n * .33), y = 2.75 - a * a * .35;
      g.scale.set(1, 1.35, .6); g.position.set(x, y, .22); r.position.set(x, y, .2); [g, r].forEach(m => { m.userData.shared = true; d.userData.slab.add(m); });
      const l = s.kit.glow(s.pal.glow, 1.3); l.material.opacity = 0; l.position.set(x, y, .3); d.userData.slab.add(l); gems.push({ g, l });
    }
    d.userData.gem = (i, v) => { const q = gems[i]; if (!q) return; q.g.material = v ? on : off; s.kit.tween(q.l.material, { opacity: v ? .8 : 0 }, 300); };
    return d;
  }
  async function openDoor(s, d, ms) {
    const z = d.position.z;
    s.sfx('stone_slide'); s.shoot({ dir: [0, .16, 1], look: [0, 2.2, z], pts: box(-2.5, 2.5, 0, 4.9, z), fov: 40 }, 2100, { t: .16, b: .9 });
    await s.wait(300); s.sfx('door_open'); s.kit.shake(.35);
    await s.w(d.userData.open(s.quick ? 500 : ms || 2500));
    const halo = d.children.find(c => c.isSprite); if (halo) s.kit.tween(halo.material, { opacity: .2 }, 700);   // let the doorway read as light, not as a white card
    s.burst([0, 1.6, z + .6], s.pal.glow, 90, { speed: 3.4, spread: 1.4, life: 1.6 });
  }

  const BUILD = {
    // ------------------------------------------------------------ 順序燈籠
    lanterns(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.row.length, gap = port ? 1.2 : 1.62, k = port ? 1.12 : 1.2, CEIL = 7.7, z = .5, EMBER = .1;
      const door = gemDoor(s, -3.2, p.order.length), L = {};
      const yOf = i => 2.35 + (port ? (i % 2 ? .62 : -.38) : (i % 2 ? .28 : -.2));
      p.row.forEach((c, i) => {
        const piv = new s.T.Group(), l = kit.prop.lantern({ color: c, s: k, chain: 5.6 }), x = (i - (n - 1) / 2) * gap;
        l.position.y = yOf(i) - CEIL; piv.add(l); s.add(piv, x, CEIL, z + (port && i % 2 ? -.5 : 0)); piv.userData.swing = 0;
        s.tick((dt, t) => { piv.rotation.z = Math.sin(t * .8 + i * 1.9) * .007 + Math.sin(t * 5) * piv.userData.swing; piv.rotation.x = Math.sin(t * .63 + i) * .006; piv.userData.swing *= Math.exp(-dt * 1.3); });
        L[c] = { l, piv, on: false }; s.objs.push(l); s.center('lantern:' + c, l); s.rise(piv, 120 + i * 130, 4.6, 1300);
        l.userData.onHover = v => { if (!L[c].on) l.userData.setLit(v ? .24 : EMBER, 160); }; l.userData.setLit(EMBER, 900);
        kit.onPick(l, () => tap(c));
      });
      if (port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: .8 }), q * 2.3, 0, -1.2), 100, -1.8);
      s.add(kit.prop.rug({ w: port ? 3.2 : 4.2, d: 3 }), 0, 0, 1);
      let step = 0;
      async function tap(c) {
        const q = L[c]; if (!s.live || s.busy || q.on) return;
        q.piv.userData.swing = .035;
        if (c === p.order[step]) {
          q.on = true; q.l.userData.setLit(1, 420); s.sfx('lantern_light', { pitch: step * 2 }); door.userData.gem(step, 1);
          s.burst(s.at['lantern:' + c](), q.l.userData.color, 26, { speed: 1.4 }); step++;
          if (step === p.order.length) { s.busy = true; await s.wait(700); s.solve(); }
          return;
        }
        s.busy = true; s.sfx('lantern_wrong'); q.piv.userData.swing = .07; kit.shake(.25);
        await s.w(q.l.userData.setLit(.45, 90)); await s.w(q.l.userData.setLit(EMBER, 220));
        if (step) s.sfx('whoosh');
        for (const x of p.order.slice(0, step).reverse()) { L[x].on = false; L[x].l.userData.setLit(EMBER, 260); await s.wait(90); }
        for (let i = 0; i < p.order.length; i++) door.userData.gem(i, 0);
        const had = step; step = 0;
        await s.slip(had ? '順序不對，火光全熄了。從第一盞重新開始。' : '不是這一盞。再讀一次銘文。');
      }
      const half = (n - 1) / 2 * gap + .6 * k;
      return {
        view: { dir: [0, port ? .1 : .13, 1], look: [0, 2.0, 0], fov: 38, pts: [...box(-half, half, yOf(0) - .8, yOf(1) + 1.05, z), [0, port ? .15 : .3, 1.4]] },
        est: { dir: [.55, -.12, 1], look: [-.3, 2.7, 0], fov: 40, pts: box(-1.4, 1.4, 1.3, 3.8, z) },
        answer: p.order.join(' → '), state: () => ({ step }),
        async finale(ok) {
          for (const c of p.row) if (!p.order.includes(c)) L[c].l.userData.setLit(0, 200);
          for (let i = 0; i < p.order.length; i++) { const q = L[p.order[i]]; if (!ok) { q.l.userData.setLit(1, 300); door.userData.gem(i, 1); s.sfx('lantern_light', { pitch: i * 2, vol: .7 }); await s.wait(420); } else q.piv.userData.swing = .03; }
          if (ok) { s.sfx('crystal_ring'); for (const c of p.order) { s.burst(s.at['lantern:' + c](), L[c].l.userData.color, 34, { speed: 2.4, up: 1.6 }); await s.wait(110); } }
          p.row.forEach((c, i) => kit.tween(L[c].piv, { 'position.y': CEIL + 4 }, 1700 + i * 80, 'inOut'));   // they lift out of the way
          await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 方位石像
    statues(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.row.length, gap = port ? 1.27 : 1.62, k = port ? 1.08 : 1.16, H = .5, z = .4;
      const door = gemDoor(s, -3.3, n), X = i => (i - (n - 1) / 2) * gap, slot = p.start.slice(), st = {};
      p.start.forEach((_, i) => { const d = s.add(kit.prop.pedestal({ h: H, r: .55 }), X(i), 0, z); s.rise(d, 80 + i * 90, -1.2); kit.onPick(d, () => tap(i)); hover(d, 1.8); s.center('place:' + i, d, .3); });
      p.start.forEach((a, i) => {
        const o = s.add(kit.prop.statue({ animal: a }), X(i), H, z); o.scale.setScalar(k); st[a] = o; s.rise(o, 260 + i * 110, -3, 1200);
        touchBox(s, o, .92, 1.75, .6); hover(o, 1.7, () => (sel === slot.indexOf(a) ? 2.2 : 1)); kit.onPick(o, () => tap(slot.indexOf(a))); s.center('statue:' + a, o, 1);
      });
      const lever = s.add(kit.prop.lever({}), port ? 0 : (n / 2 + .35) * gap, 0, port ? 3.5 : 1.5); s.rise(lever, 500, -1.6); touchBox(s, lever, 1, port ? .85 : 1.4, .5); kit.onPick(lever, () => act()); hover(lever, 2); s.center('lever', lever, .4);
      if (port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: .75 }), q * 2.6, 0, -1.6), 100, -1.8);
      const halo = kit.glow(s.pal.glow, 2.9); halo.material.opacity = 0; s.add(halo, 0, 1.6, z - .5);
      let sel = -1;
      const drop = i => { const o = st[slot[i]]; o.userData.glow(1, 200); kit.tween(halo.material, { opacity: 0 }, 200); return kit.tween(o, { 'position.y': H }, 220, 'in'); };
      async function tap(i) {
        if (!s.live || s.busy) return;
        if (sel < 0) { sel = i; const o = st[slot[i]]; s.sfx('stone_slide', { vol: .35, pitch: 5 }); o.userData.glow(2.2, 200); halo.position.x = X(i); kit.tween(halo.material, { opacity: .5 }, 250); kit.tween(o, { 'position.y': H + .42 }, 260, 'back'); return; }
        if (sel === i) { sel = -1; drop(i); s.sfx('stone_lock', { vol: .4 }); return; }
        const a = sel; sel = -1; s.busy = true; await swap(a, i); s.busy = false;
        s.el.lines.querySelectorAll('.is-broken').forEach(e => e.classList.remove('is-broken'));
      }
      async function swap(a, b) {
        const A = st[slot[a]], B = st[slot[b]]; [slot[a], slot[b]] = [slot[b], slot[a]];
        kit.tween(halo.material, { opacity: 0 }, 200); s.sfx('whoosh', { vol: .5 });
        await s.w(Promise.all([kit.tween(A, { 'position.y': H + .75, 'position.z': z + .75 }, 200, 'out'), kit.tween(B, { 'position.y': H + .45, 'position.z': z - .75 }, 200, 'out')]));
        await s.w(Promise.all([kit.tween(A, { 'position.x': X(b) }, 380, 'inOut'), kit.tween(B, { 'position.x': X(a) }, 380, 'inOut')]));
        await s.w(Promise.all([kit.tween(A, { 'position.y': H, 'position.z': z }, 190, 'in'), kit.tween(B, { 'position.y': H, 'position.z': z }, 190, 'in')]));
        s.sfx('stone_lock'); kit.shake(.12); A.userData.glow(1, 300); B.userData.glow(1, 300);
        for (const i of [a, b]) s.burst([X(i), H + .08, z + .4], s.pal.stone, 10, { speed: .9, up: .2, gain: .5 });
      }
      async function act() {
        if (!s.live || s.busy) return; s.busy = true;
        if (sel >= 0) { drop(sel); sel = -1; }
        s.sfx('ring_click'); await s.w(lever.userData.pull());
        const i = p.clues.findIndex(c => !holds(c, slot));
        if (i < 0) { s.solve(); return; }
        s.sfx('rune_wrong'); kit.shake(.4);
        slot.forEach((a, j) => { const o = st[a]; o.userData.glow(.2, 120); kit.tween(o, { 'rotation.z': j % 2 ? .05 : -.05 }, 90).then(() => kit.tween(o, { 'rotation.z': 0 }, 260, 'back')); });
        const li = s.el.lines.children[i]; if (li) li.classList.add('is-broken');   // which sentence is not true yet — not where anything goes
        await s.wait(400); slot.forEach(a => st[a].userData.glow(1, 400));
        await s.slip('有一句還不成立（標紅的那句）。再調整看看。');
      }
      const half = (n - 1) / 2 * gap + .62;
      return {
        act,
        view: { dir: [0, port ? .3 : .27, 1], look: [0, 1.2, .2], fov: 36, pts: [...box(-half, half, .1, 2.35 * k, z), [0, 0, port ? 3.9 : 1.9], ...(port ? [] : [[half + .9, .5, 1.5]])] },
        est: { dir: [-.75, .1, 1], look: [.2, 1.3, z], fov: 38, pts: box(-1.3, 1.3, .2, 2.5, z) },
        answer: p.row.join(' → ') + '（由左到右）', state: () => ({ slot: slot.slice(), sel }),
        async finale(ok) {
          for (let i = 0; i < n && !ok; i++) { const j = slot.indexOf(p.row[i]); if (j !== i) await swap(i, j); }
          for (let i = 0; i < n; i++) { st[p.row[i]].userData.glow(2.6, 260); door.userData.gem(i, 1); s.sfx('crystal_ring', { pitch: [0, 2, 4, 7, 9][i], vol: .8 }); s.burst([X(i), 2, z], s.pal.glow, 18); await s.wait(230); }
          await s.wait(250);
          await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 祭壇謎語
    riddle(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, az2 = -1.5, Y = port ? 1.15 : .7, altar = s.add(kit.prop.altar(), 0, Y, az2), T = {};
      [[3.9, 2.7, Y / 2], [3.1, 1.95, Y]].forEach(([w, d, hh], i) => s.rise(s.add(kit.prop.tile({ w, d, h: hh }), 0, 0, az2 + (i ? 0 : .12)), 40 + i * 60, -2.6));
      // seals are pure ornament: a picture of the word would answer the riddle without reading it
      const seal = v => x => {
        x.lineWidth = .045; x.beginPath(); x.arc(0, 0, .44, 0, 7); x.stroke();
        const m = [8, 6, 12, 5][v]; x.beginPath();
        for (let i = 0; i <= m * 2; i++) { const a = i / (m * 2) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? [.17, .2, .25, .15][v] : .36; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
        x.closePath(); x.fill(); x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(0, 0, [.09, .1, .13, .07][v], 0, 7); x.fill(); x.restore();
      };
      s.rise(altar, 160, -2.8);
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: .85 }), q * (port ? 2.35 : 2.5), 0, -1.7), 100, -1.8);
      if (port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.tile({ w: 2.2, d: .7, h: .55 }), q * 1.14, 0, .75), 160, -1);
      p.words.forEach((w, i) => {
        const o = kit.prop.tablet({ text: w, w: port ? 2 : 1.95, h: 1.4, icon: seal(i) });
        const home = port ? [i % 2 ? 1.14 : -1.14, i < 2 ? .55 : 0, i < 2 ? .75 : 2.4, 0] : [(i - 1.5) * 2.2, 0, 1.35 + Math.abs(i - 1.5) * .22, -(i - 1.5) * .1];
        s.add(o, ...home); o.rotation.x = -.1; T[w] = { o, home, dead: false }; s.rise(o, 320 + i * 140, -2.4);
        hover(o, 1.8, () => (sel === w ? 2.2 : 1)); s.center('tablet:' + w, o, .7);
        kit.onPick(o, () => choose(w));
        let held = false, from = null;
        kit.onDrag(o, {
          start: q => { from = q ? q.clone() : null; held = false; },
          move: q => {
            if (!s.live || s.busy || T[w].dead || !from) return;
            if (!held && q.distanceTo(from) > .35) { held = true; if (sel !== w) choose(w); }
            if (held) { o.position.x += (clamp(q.x, -4, 4) - o.position.x) * .45; o.position.z += (clamp(q.z, -1, 3.2) - o.position.z) * .45; o.position.y = 1; }
          },
          end: q => { if (!held) return; held = false; if (!s.live || s.busy) return; if (o.position.z < .35 && Math.abs(o.position.x) < 1.8) place(); else home1(w, .28); },
        });
      });
      s.center('altar', altar, .9);
      kit.onPick(altar, () => { if (sel) place(); else if (s.live && !s.busy) { s.sfx('ui_tap'); s.tip('先選一塊石板。'); } });
      let sel = null;
      const home1 = (w, up) => { const t = T[w]; t.o.userData.glow(up ? 2.2 : 1, 250); return kit.tween(t.o, { 'position.x': t.home[0], 'position.y': t.home[1] + (up || 0), 'position.z': t.home[2], 'rotation.y': t.home[3], 'rotation.x': -.1 }, 320, 'out'); };
      s.el.act.disabled = true;
      function choose(w) {
        if (!s.live || s.busy || T[w].dead) return;
        if (sel === w) { return; }
        if (sel) home1(sel); sel = w; s.sfx('stone_slide', { vol: .35, pitch: 6 }); home1(w, .28); s.el.act.disabled = false; altar.userData.glow(1.9, 300);
      }
      async function place() {
        if (!s.live || s.busy || !sel) return; s.busy = true; s.el.act.disabled = true;
        const w = sel, o = T[w].o; sel = null; s.sfx('whoosh');
        await s.w(kit.tween(o, { 'position.y': Y + 1.7, 'position.z': Math.min(o.position.z, .4), 'rotation.x': 0 }, 330, 'out'));
        await s.w(kit.tween(o, { 'position.x': 0, 'position.z': az2, 'rotation.y': 0 }, 420, 'inOut'));
        await s.w(kit.tween(o, { 'position.y': Y + 1.04 }, 230, 'in')); s.sfx('stone_lock'); kit.shake(.22);
        await s.wait(420);
        if (w === p.answer) { s.solve(); return; }
        T[w].dead = true; kit.offPick(o); kit.offDrag(o); s.sfx('rune_wrong'); altar.userData.glow(0, 140); o.userData.glow(0, 140); await s.wait(260);
        s.sfx('plate_crumble'); kit.shake(.5); s.burst([0, Y + 1.6, az2 + .2], s.pal.stone, 90, { speed: 2.6, spread: .7, gain: .7 }); o.visible = false;
        altar.userData.glow(1, 600);
        await s.slip('祭壇不接受這塊石板，它碎了。再讀一次謎語。');
      }
      return {
        act: place,
        view: { dir: [0, port ? .5 : .34, 1], look: [0, .9, .2], fov: 36, pts: port ? [...box(-2.25, 2.25, 0, 1.5, 2.5), ...box(-1.3, 1.3, Y, Y + 1.7, az2)] : [...box(-4.35, 4.35, 0, 1.45, 1.7), [0, Y + 1.7, az2]] },
        est: { dir: [.7, .12, 1], look: [0, Y + .9, az2], fov: 38, pts: box(-1.7, 1.7, Y - .3, Y + 2, az2) },
        answer: p.answer, state: () => ({ sel }),
        async finale(ok) {
          const o = T[p.answer].o;
          for (const w of p.words) if (w !== p.answer && !T[w].dead) { T[w].o.userData.glow(0, 300); kit.tween(T[w].o, { 'position.y': -2.4 }, 1300, 'in'); }
          if (!ok) { s.sfx('stone_slide'); o.userData.glow(2, 300); await s.tween(o, { 'position.y': Y + 1.7, 'rotation.x': 0 }, 500, 'out'); await s.tween(o, { 'position.x': 0, 'position.z': az2, 'rotation.y': 0 }, 600, 'inOut'); await s.tween(o, { 'position.y': Y + 1.04 }, 260, 'in'); s.sfx('stone_lock'); }
          altar.userData.glow(2.6, 400); o.userData.glow(2.4, 400); s.sfx('crystal_ring'); s.shoot({ dir: [.28, .16, 1], look: [0, Y + 1.5, az2], pts: box(-1.7, 1.7, Y, Y + 3.3, az2), fov: 38 }, 1900, { t: .3, b: .92 });
          await s.wait(500); s.sfx('beam_on'); s.kit.tween(o, { 'position.y': Y + 1.85 }, 1500, 'inOut'); const up = pillar(s, 0, az2 - .25, s.pal.glow, 900, Y + 1);
          s.burst([0, Y + 2.2, az2], s.pal.gold, 110, { speed: 3, up: 1.8, life: 1.7 }); await up; await s.wait(700);
        },
      };
    },

    // ------------------------------------------------------------ 踏板之路
    plates(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, TOP = 1.15, gap = port ? 1.84 : 2.12, PW = gap - .1, Z = r => 1.75 - r * 1.42, X = c => (c - 1) * gap, geo = [], grid = [], NOW = port ? 1.6 : .95;
      // the pit: painted darkness over the chamber floor, the path standing on broken pillars above it
      const pit = canvasPlane(s, 15.4, 13, 24, (x, W, H) => { const g = x.createRadialGradient(W / 2, H / 2, H * .12, W / 2, H / 2, W * .52); g.addColorStop(0, 'rgba(2,2,5,1)'); g.addColorStop(.72, 'rgba(3,3,6,1)'); g.addColorStop(1, 'rgba(4,3,5,.55)'); x.fillStyle = g; x.fillRect(0, 0, W, H); });
      s.add(pit, 0, .03, .6);
      const deep = kit.glow(s.pal.fog, 9); deep.material.opacity = .16; s.add(deep, 0, .4, -.8);
      const T = s.T, col = (w, hh, d, x, y, z, tw) => { const g = new T.BoxGeometry(w, hh, d); g.rotateY(tw || 0); g.translate(x, y, z); geo.push(g); };
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { col(.62, TOP - .2, .62, X(c), (TOP - .2) / 2, Z(r), (r * 3 + c) * .37 % .5); col(.95, .16, .8, X(c), TOP - .3, Z(r)); }
      const cols = new T.Mesh(T.BufferGeometryUtils.mergeGeometries(geo), kit.mat('stoneDark')); geo.forEach(g => g.dispose()); s.add(cols); cols.raycast = () => {};
      const ledgeA = s.add(kit.prop.tile({ w: 7.6, d: 4.6, h: TOP }), 0, 0, 5.2), ledgeB = s.add(kit.prop.tile({ w: 7.6, d: 1.9, h: TOP }), 0, 0, -4.35);
      const chest = s.add(kit.prop.chest(), 0, TOP, -4.35); chest.scale.setScalar(1.05);
      for (const q of [-1, 1]) s.add(kit.prop.brazier({ s: .7 }), q * 2.5, TOP, -4.3);
      p.rows.forEach((row, r) => grid.push(row.words.map((w, c) => {
        const o = s.add(kit.prop.plate({ text: w, w: PW, d: 1.24 }), X(c), TOP, Z(r)); s.rise(o, 150 + r * 150 + c * 60, -2.2, 1000); o.userData.set('idle'); o.userData.glow(r ? .5 : NOW, 0);
        kit.onPick(o, () => tap(r, c)); hover(o, NOW + .7, () => (r === s.row ? NOW : .5)); s.center(`plate:${r}:${w}`, o); return { o, w, dead: false };
      })));
      const hero = s.add(kit.prop.explorer({}), 0, TOP, 3.35); hero.rotation.y = Math.PI; hero.scale.setScalar(port ? .8 : .92); s.center('hero', hero);
      const okAt = r => p.rows[r].words.indexOf(p.rows[r].ok), stand = r => Z(r) + .34;
      const half = gap + PW / 2 + .05, viewOf = r => ({ dir: [0, port ? 1.3 : .92, 1], look: [0, TOP, Z(r) - (port ? .6 : .35)], fov: port ? 52 : 36, pts: [...box(-half, half, TOP, TOP, Z(r) + 1.35, Z(r) - .7), ...box(-1.7, 1.7, TOP, TOP, Z(r) - (port ? 2.6 : 2.1))] });
      const walk = async (x, z, ms) => { hero.userData.walk(x, z, s.quick ? 120 : ms); await s.wait(s.quick ? 130 : ms * .5); s.sfx('plate_step'); await s.wait(s.quick ? 10 : ms * .5); };
      async function tap(r, c) {
        if (!s.live || s.busy) return; const q = grid[r][c]; if (q.dead) return;
        if (r !== s.row) { s.sfx('ui_back'); s.tip(r > s.row ? '一次只能走一排。先找出這一排的石板。' : '這一排已經走過了。'); return; }
        s.busy = true;
        if (c === okAt(r)) {
          s.hush(); q.o.userData.glow(1.9, 160); await walk(X(c), stand(r), 620); q.o.userData.press(); q.o.userData.set('ok'); s.sfx('stone_lock'); s.sfx('rune_right', { pitch: r * 2 });
          s.burst([X(c), TOP + .1, Z(r)], s.pal.glow, 34, { speed: 1.5, spread: .6 }); grid[r].forEach((g, i) => { if (i !== c && !g.dead) g.o.userData.glow(.25, 500); });
          if (r === 3) { await s.wait(350); s.solve(); return; }
          s.row = r + 1; s.ctl.view = viewOf(s.row); s.draw(); grid[s.row].forEach(g => g.o.userData.glow(NOW, 500)); s.tip(`${q.w}：${p.rows[r].zh || p.rows[r].en}`, 'good', 5200);
          s.reframe(900); s.recite(false); await s.wait(250); s.busy = false; return;
        }
        q.dead = true; kit.offPick(q.o); const hx = hero.position.x, hz = hero.position.z;
        await walk(lerp(hx, X(c), .45), lerp(hz, stand(r), .45), 330);
        q.o.userData.set('bad'); await s.wait(240); s.sfx('plate_crumble'); q.o.userData.crumble(); kit.shake(.6);
        await walk(hx, hz, 380); hero.userData.walk && kit.tween(hero, { 'rotation.y': Math.PI }, 250);
        await s.slip(`${q.w} 不符合描述，石板掉進了深淵。`);
      }
      return {
        view: viewOf(0),
        est: { dir: [.8, .42, 1], look: [0, TOP, 1.3], fov: 40, pts: box(-2.6, 2.6, TOP - .4, TOP + 1.2, 1.6) },
        state: () => ({}),
        async finale(ok) {
          const wide = { dir: [.34, .5, 1], look: [0, TOP + .3, -3.2], fov: 38, pts: box(-2.4, 2.4, TOP - .1, TOP + 1.8, -3.9) };
          if (!ok) {
            s.sfx('stone_slide'); s.shoot({ dir: [0, .8, 1], look: [0, TOP, -1], fov: 38, pts: box(-3.2, 3.2, TOP, TOP, 2.2, -3.4) }, 900);
            for (let r = s.row; r < 4; r++) { const q = grid[r][okAt(r)]; q.o.userData.set('ok'); await walk(X(okAt(r)), stand(r), 480); }
          }
          s.shoot(wide, 1900, { t: .34, b: .9 }); await walk(0, -3.35, 900); await s.wait(250); s.sfx('chest_open'); await s.w(chest.userData.open(1000));
          s.burst([0, TOP + 1, -4.2], s.pal.gold, 110, { speed: 3, up: 2, life: 1.6 }); await s.wait(500);
        },
      };
    },

    // ------------------------------------------------------------ 光之鏡
    beam(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, L = p.layout, k = port ? .74 : 1, sx = port ? .97 : 1.62, sz = port ? 1.16 : 1.3, W = (x, y) => [(x - 2) * sx, k, (y - 2) * sz], C = {}, M = [];
      const w2 = 2.5 * sx + .3 * k, d2 = 2.5 * sz + .3 * k, gold = '#' + new s.T.Color(s.pal.gold).getHexString();
      const floor = canvasPlane(s, w2 * 2, d2 * 2, 90, (x, w, hh) => {
        x.fillStyle = 'rgba(12,8,8,.62)'; x.fillRect(0, 0, w, hh); x.strokeStyle = gold; x.lineWidth = 5; x.strokeRect(10, 10, w - 20, hh - 20); x.lineWidth = 2; x.strokeRect(22, 22, w - 44, hh - 44); x.globalAlpha = .34; x.lineWidth = 2.5;
        for (let i = 0; i < 5; i++) { const a = w / 2 + (i - 2) * sx * 90, b = hh / 2 + (i - 2) * sz * 90; x.beginPath(); x.moveTo(a, 24); x.lineTo(a, hh - 24); x.moveTo(24, b); x.lineTo(w - 24, b); x.stroke(); }
        x.globalAlpha = .7; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const a = w / 2 + (i - 2) * sx * 90, b = hh / 2 + (j - 2) * sz * 90; x.beginPath(); x.moveTo(a, b - 9); x.lineTo(a + 9, b); x.lineTo(a, b + 9); x.lineTo(a - 9, b); x.closePath(); x.stroke(); }
      });
      s.add(floor, 0, .07, 0);
      const hues = shuffle(['purple', 'green', 'blue'], s.rng), turn = p.turn.slice(), angle = turn.map(t => t * Math.PI / 4);
      for (const key in L.cells) {
        const c = L.cells[key], [x, , z] = W(c.x, c.y), delay = 120 + (c.x + c.y) * 70, put = (o, ry) => { s.add(o, x, 0, z, ry); o.scale.setScalar(k); s.rise(o, delay); return o; };
        if (c.ch === 'M') {
          const m = put(kit.prop.mirror({ ry: angle[c.i] })), back = new s.T.Mesh(m.userData.glass.geometry, m.userData.glass.material);
          back.position.set(0, 1, -.05); back.rotation.y = Math.PI; back.userData.shared = true; m.userData.pivot.add(back);   // both faces are glass
          M[c.i] = m; touchBox(s, m, 1.05, 1.5, .5); hover(m, 2); s.center('mirror:' + c.i, m, k); kit.onPick(m, () => tap(c.i));
        } else if ('ABC'.includes(c.ch)) {
          // the plaque draws after the rays, so its word stays readable when light passes in front of it
          const w = p.words['ABC'.indexOf(c.ch)], o = put(kit.prop.crystal({ color: hues['ABC'.indexOf(c.ch)] })), q = kit.plaque(w, port ? 1.86 : 1.9, .52);
          q.position.set((clamp(x, -w2 + .96 * k, w2 - .96 * k) - x) / k, .44, .42); q.rotation.x = -.75; q.traverse(m => { if (m.isMesh) { m.renderOrder = m.material.transparent ? 9 : 8; m.material.transparent = true; } }); o.add(q); C[c.ch] = { o, w, x, z }; s.center('crystal:' + w, o, k);
        } else if (c.ch === '#') put(kit.prop.pedestal({ h: 1.5, r: .5 }));
        else { const o = put(kit.prop.source({}), Math.atan2(DIR[L.src.d][0], DIR[L.src.d][1])); s.lamp = o; s.center('lamp', o, k); kit.onPick(o, () => act()); hover(o, 2.2); }
      }
      const segs = Array.from({ length: L.mirrors.length * 3 + 2 }, () => { const b = s.add(kit.prop.beam({ color: 0xffe2a0 })); b.userData.on(0, 0); b.visible = false; return b; });
      const DIM = .3;
      function ray(v, ms) {
        const r = traceBeam(L, turn);
        segs.forEach((b, i) => { const a = r.pts[i], c = r.pts[i + 1]; if (!c) { b.visible = false; return; } b.visible = true; b.userData.set(W(...a), W(...c)); b.userData.on(v, ms || 0); });
        return r;
      }
      function tap(i) {
        if (!s.live || s.busy) return;
        turn[i] = (turn[i] + 1) % 4; angle[i] += Math.PI / 4; M[i].userData.turn(angle[i], 300); s.sfx('mirror_turn', { pitch: turn[i] }); ray(DIM);
      }
      async function fire() {
        const r = traceBeam(L, turn); s.sfx('beam_on'); s.lamp.userData.glow(2.6, 200); segs.forEach(b => { b.visible = false; });
        for (let i = 0; i + 1 < r.pts.length; i++) {
          const b = segs[i], a = W(...r.pts[i]), c = W(...r.pts[i + 1]), o = { u: 0 }; b.visible = true; b.userData.on(1, 0);
          const off = s.tick(() => b.userData.set(a, a.map((v, j) => lerp(v, c[j], Math.max(o.u, .02)))));
          await s.tween(o, { u: 1 }, 190, 'sine'); off(); b.userData.set(a, c); if (i + 2 < r.pts.length) { s.sfx('mirror_turn', { pitch: 7 + i * 2, vol: .4 }); s.burst(c, 0xffe2a0, 10, { speed: 1 }); }
        }
        return r;
      }
      async function act() {
        if (!s.live || s.busy) return; s.busy = true; s.el.act.disabled = true;
        const r = await fire();
        if (r.hit === p.letter) { s.solve(); return; }
        if (!r.hit) { await s.wait(700); s.tip('光沒有照到水晶。再轉一轉鏡子。', 'warn'); s.lamp.userData.glow(1, 400); ray(DIM, 300); s.busy = false; s.el.act.disabled = false; return; }
        const c = C[r.hit]; c.o.userData.glow(3, 160); s.sfx('rune_wrong'); kit.shake(.4); await s.wait(420); c.o.userData.glow(.15, 500); s.burst([c.x, k, c.z], 0xff5030, 40, { speed: 2 });
        ray(0, 200); s.lamp.userData.glow(1, 400); s.el.act.disabled = false;
        if (!await s.slip(`光照到了 ${c.w}，水晶暗了下去。再想想銘文的意思。`)) { c.o.userData.glow(1, 600); ray(DIM, 300); }
        else s.el.act.disabled = true;
      }
      const corners = box(-w2, w2, 0, 0, -d2, d2);
      return {
        act, ready: () => ray(DIM, 500),
        view: { dir: [0, port ? 1.7 : 1.2, 1], look: [0, .4, 0], fov: port ? 52 : 34, pts: [...corners, ...box(-w2 + .5, w2 - .5, 1.6 * k, 1.6 * k, -2 * sz)] },
        est: { dir: [-.7, .3, 1], look: [0, .9, 0], fov: 40, pts: box(-2.2, 2.2, 0, 1.8, .6) },
        state: () => ({ turn: turn.slice(), goal: beamRoutes(L, turn).best, hit: traceBeam(L, turn).hit }),
        async finale(ok) {
          const c = C[p.letter];
          if (!ok) { const g = beamRoutes(L, turn).best[p.letter].turn; g.forEach((v, i) => { const d = (v - turn[i] + 4) % 4; if (d) { turn[i] = v; angle[i] += d * Math.PI / 4; M[i].userData.turn(angle[i], 600); } }); s.sfx('mirror_turn'); await s.wait(700); await fire(); }
          c.o.userData.glow(4, 500); s.sfx('crystal_ring'); kit.shake(.2); s.burst([c.x, k, c.z], s.pal.glow, 70, { speed: 2.6, up: 1.4 });
          for (const k in C) if (k !== p.letter) C[k].o.userData.glow(.1, 600);
          await s.wait(450);
          s.shoot({ dir: [c.x > 0 ? -.4 : .4, .42, 1], look: [c.x * .85, 1.2, c.z], pts: box(c.x * .85 - 1.9, c.x * .85 + 1.9, 0, 3, c.z), fov: 38 }, 1700, { t: .34, b: .92 });
          await pillar(s, c.x, c.z, s.pal.glow, 1100, k); s.burst([c.x, 2.4, c.z], s.pal.gold, 90, { speed: 3, life: 1.7 }); await s.wait(600);
        },
      };
    },

    // ------------------------------------------------------------ 密碼轉輪
    cipher(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.code.length, door = s.add(kit.prop.door({}), 0, 0, -1.6), TAU = Math.PI * 2, R = n > 2 ? [[1.78, .54], [1.22, .54], [.66, .5]] : [[1.78, .68], [1.06, .68]];
      const zF = -1.6 + .32, DY = door.userData.dialY, code = R.map(() => 0), rings = [];
      s.rise(door, 40, -6.2, 1500);
      const read = s.add(kit.prop.tablet({ text: code.join('  '), w: 2.1, h: 1.0 }), port ? -.95 : -3.5, 0, port ? 1.1 : .5, port ? 0 : .3); read.rotation.x = -.12; s.rise(read, 500, -1.8);
      const lever = s.add(kit.prop.lever({}), port ? 1.35 : 3.4, 0, port ? 1.2 : .8); lever.scale.setScalar(1.25); s.rise(lever, 600, -1.8); touchBox(s, lever, 1.1, 1.45, .5); kit.onPick(lever, () => act()); hover(lever, 2); s.center('lever', lever, .8);
      if (port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: .8 }), q * 2.7, 0, -1.1), 120, -1.8);
      const show = () => read.userData.setText(code.join('  '));
      const set = (i, v, ms) => { v = ((v % 10) + 10) % 10; const ch = v !== code[i]; code[i] = v; rings[i].userData.setIndex(v, ms); if (ch) { s.sfx('ring_click', { pitch: -i * 3 }); show(); } };
      R.forEach(([r, w], i) => {
        code[i] = Math.floor(s.rng() * 10); if (String(code[i]) === p.code[i]) code[i] = (code[i] + 3) % 10;
        const g = kit.prop.ring({ r, w }); g.position.set(0, DY, .26); door.userData.slab.add(g); g.userData.setIndex(code[i], 0); rings.push(g); s.objs.push(g); g.userData.r = r - w / 2; hover(g, 1.9);
        const spin = g.userData.spin;
        kit.onPick(g, hit => {   // tap a number and the ring brings it to the pointer
          if (!s.live || s.busy) return;
          const q = spin.worldToLocal(hit.point.clone()); set(i, Math.round(Math.atan2(q.x, q.y) / TAU * 10));
        });
        let last = null, moved = 0;
        const ang = e => { const c = kit.toScreen(g.getWorldPosition(new s.T.Vector3())), b = s.o.hostEl.getBoundingClientRect(); return Math.atan2(e.clientY - b.top - c.y, e.clientX - b.left - c.x); };
        const onMove = e => {
          if (last === null) { last = ang(e); return; } if (!s.live || s.busy) return;
          const a = ang(e); let d = a - last; d = d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; last = a; moved += Math.abs(d); if (moved < .06) return;
          spin.rotation.z -= d; const v = ((Math.round(spin.rotation.z / TAU * 10) % 10) + 10) % 10; if (v !== code[i]) { code[i] = v; s.sfx('ring_click', { pitch: -i * 3 }); show(); }
        };
        const end = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); if (S === s && moved >= .06) g.userData.setIndex(code[i]); last = null; };
        kit.onDrag(g, { start: () => { last = null; moved = 0; window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end); } });
        s.offs.push(end);
        for (let v = 0; v < 10; v++) s.at[`ring:${i}:${v}`] = () => { const a = v / 10 * TAU; return spin.localToWorld(new s.T.Vector3(Math.sin(a) * g.userData.r, Math.cos(a) * g.userData.r, .08)); };
      });
      show();
      async function act() {
        if (!s.live || s.busy) return; s.busy = true; s.hush(); s.sfx('ring_click', { pitch: -7 }); await s.w(lever.userData.pull());
        if (code.join('') === p.code) { s.solve(); return; }
        s.sfx('rune_wrong'); kit.shake(.45); rings.forEach((g, i) => { g.userData.glow(.1, 100); const z0 = g.userData.spin.rotation.z; kit.tween(g.userData.spin, { 'rotation.z': z0 + (i % 2 ? .12 : -.12) }, 90).then(() => kit.tween(g.userData.spin, { 'rotation.z': z0 }, 300, 'back')); });
        await s.wait(420); rings.forEach(g => g.userData.glow(1, 500));
        await s.slip(`${code.join('')} 打不開。再聽一次故事。`);
      }
      return {
        act,
        view: { dir: [0, port ? .16 : .12, 1], look: [0, 2.2, -1.4], fov: 38, pts: port ? [...box(-2.35, 2.35, .7, 4.5, zF), [0, .1, 1.6]] : [...box(-4.4, 4.4, .1, .8, .6), ...box(-2.4, 2.4, .1, 4.5, zF)] },
        est: { dir: [-.55, -.02, 1], look: [0, 2.3, -1.6], fov: 40, pts: box(-2, 2, .8, 4.2, zF) },
        state: () => ({ code: code.join('') }),
        async finale(ok) {
          if (!ok) { s.sfx('stone_slide'); [...p.code].forEach((d, i) => set(i, Number(d), 900)); await s.wait(1100); }
          for (let i = 0; i < n; i++) { rings[i].userData.glow(2.8, 250); s.sfx('stone_lock', { pitch: i * 3 }); s.burst([0, DY + rings[i].userData.r, zF + .2], s.pal.glow, 24); await s.wait(300); }
          read.userData.glow(2.4, 300);
          await openDoor(s, door, 2700);
        },
      };
    },
  };

  return { types: TYPES, start, stop, voiceLines, selfTest };
})();
