/* ===== RelicPuzzles — the thirty-six puzzle chambers of 秘境遠征 =====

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
  const TYPES = ['lanterns', 'statues', 'riddle', 'plates', 'beam', 'cipher', 'scales', 'route', 'sundial', 'bridge', 'masks', 'bells', 'wheels', 'abacus', 'urns', 'knots', 'oracle', 'tablet', 'scrolls', 'glyphs', 'gates', 'forge', 'chronicle', 'signs', 'heralds', 'looms', 'seals', 'misfit', 'rhymes', 'ledger', 'mirrors', 'altar', 'echoes', 'drums', 'decrees', 'twins'];

  // ================================================================ 1. content
  const KEEPER = {
    intro: {
      lanterns: 'Light the lanterns in the right order.',
      statues: 'Put every statue in its right place.',
      riddle: 'Answer my riddle, and lay the right stone on the altar.',
      plates: 'Step only on the stone that matches my words.',
      beam: 'Turn the mirrors, and guide the light.',
      cipher: 'Listen well. My story hides a number.',
      scales: 'Read my words, and put the treasures in order.',
      route: 'Follow my directions, and show me where the road ends.',
      sundial: 'Listen to the time, and turn the hands of the dial.',
      bridge: 'Put my words in the right order, and the bridge will hold.',
      masks: 'Only one of these masks tells the truth. Find it.',
      bells: 'Listen to the word, and ring the right bell.',
      wheels: 'Turn the wheel, and lock the right word in place.',
      abacus: 'Listen to the number, and set it on the wheels.',
      urns: 'Every word belongs in one urn. Put them all in the right place.',
      knots: 'Choose the right cord, and tie the two halves together.',
      oracle: 'Listen to me, and choose the best reply.',
      tablet: 'One word on this tablet is wrong. Find it, and mend it.',
      scrolls: 'Read the scroll with care, and answer its question.',
      glyphs: 'Listen to the word, and spell it with the stones.',
      gates: 'Read the answer, and open the gate that asks for it.',
      forge: 'Pour the metal into the word that fits.',
      chronicle: 'These slabs tell a story. Put them back in order.',
      signs: 'Read the sign, and choose what it means.',
      heralds: 'Listen to the herald, and answer the question.',
      looms: 'Tie each beginning to the right ending.',
      seals: 'Press the right seal into the gap.',
      misfit: 'Three of these belong together. Send the other one away.',
      rhymes: 'Listen to the word, and find the shell that rhymes with it.',
      ledger: 'Read the board, and answer its question.',
      mirrors: 'Read the sign on the mirror, and find the right word.',
      altar: 'Listen well, and put the gem in the right place.',
      echoes: 'The valley waits for an ending. Find the right echo.',
      drums: 'Listen to the word, and beat its strongest drum.',
      decrees: 'Read the law of this place, and choose the right pillar.',
      twins: 'These words sound the same. Find the one that fits.',
    },
    win: ['Well done. The way is open.', 'Yes. You have understood my words.', 'You have a sharp mind, explorer. Go on.'],
    wrong: ['That is not right. Try again.', 'No. Think about my words once more.'],
    fail: 'The old machine opens by itself. Remember the answer, and walk on.',
  };
  const FIXED = [...Object.values(KEEPER.intro), 'One of these masks is lying. Find it.', ...KEEPER.win, ...KEEPER.wrong, KEEPER.fail];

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

  // ---------------------------------------------------------------- scales
  const ITEM_ZH = { mask: '面具', cup: '杯子', scroll: '卷軸', lamp: '油燈', coin: '錢幣', dagger: '匕首', vase: '花瓶', crown: '王冠', key: '鑰匙', bell: '鈴鐺', horn: '號角', gem: '寶石' };
  const ADJ_ZH = { heavy: ['重', '輕'], big: ['大', '小'], old: ['古老', '新'], tall: ['高', '矮'], long: ['長', '短'], bright: ['亮', '暗'], expensive: ['貴', '便宜'], valuable: ['有價值', ''] };
  const adjZh = (t, i) => (ADJ_ZH[t.as] || [t.as, ''])[i];
  // p = the row from least to most. All five are shown on stone, never spoken: the pre-rendered voice does not cover them.
  const SCALE = {
    more: { n: 2, en: (t, a, b) => `The ${a} is ${t.more} than the ${b}.`, zh: (t, a, b) => `${ITEM_ZH[a]}比${ITEM_ZH[b]}${adjZh(t, 0)}。`, ok: (p, a, b) => p.indexOf(a) > p.indexOf(b) },
    less: { n: 2, en: (t, a, b) => `The ${a} is ${t.less} than the ${b}.`, zh: (t, a, b) => (adjZh(t, 1) ? `${ITEM_ZH[a]}比${ITEM_ZH[b]}${adjZh(t, 1)}。` : `${ITEM_ZH[a]}的價值比${ITEM_ZH[b]}低。`), ok: (p, a, b) => p.indexOf(a) < p.indexOf(b) },
    notas: { n: 2, en: (t, a, b) => `The ${a} is not as ${t.as} as the ${b}.`, zh: (t, a, b) => `${ITEM_ZH[a]}沒有${ITEM_ZH[b]}那麼${adjZh(t, 0)}。`, ok: (p, a, b) => p.indexOf(a) < p.indexOf(b) },
    most: { n: 1, en: (t, a) => `The ${a} is ${t.most} of all.`, zh: (t, a) => `最${adjZh(t, 0)}的是${ITEM_ZH[a]}。`, ok: (p, a) => p.indexOf(a) === p.length - 1 },
    least: { n: 1, en: (t, a) => `The ${a} is ${t.least} of all.`, zh: (t, a) => (adjZh(t, 1) ? `最${adjZh(t, 1)}的是${ITEM_ZH[a]}。` : `價值最低的是${ITEM_ZH[a]}。`), ok: (p, a) => p.indexOf(a) === 0 },
  };
  const weighs = (c, p) => SCALE[c.k].ok(p, ...c.w);
  const scaleSolutions = (clues, names) => [...perms(names)].filter(p => clues.every(c => weighs(c, p)));
  function genScales(tier, rng) {
    const set = pick(ofTier('scales', tier), rng), n = tier > 2 ? 5 : 4, t = set.attr;
    for (;;) {
      const row = shuffle(set.items, rng).slice(0, n), names = shuffle(row, rng), pool = [];
      for (const k of tier === 1 ? ['more', 'more', 'less', 'less', 'most', 'least'] : ['more', 'less', 'notas', 'notas', 'most', 'least']) {
        if (SCALE[k].n === 1) pool.push({ k, w: [k === 'most' ? row[n - 1] : row[0]] });
        else for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && SCALE[k].ok(row, row[i], row[j])) pool.push({ k, w: [row[i], row[j]] });
      }
      let left = [...perms(names)], clues = [];
      for (const c of shuffle(pool, rng)) {
        if (left.length === 1) break;
        if (clues.some(x => x.k === c.k && (SCALE[c.k].n === 1 || clues.filter(y => y.k === c.k).length > 1))) continue;
        if (SCALE[c.k].n === 1 && clues.some(x => SCALE[x.k].n === 1)) continue;
        const l2 = left.filter(p => weighs(c, p));
        if (l2.length < left.length) { clues.push(c); left = l2; }
      }
      if (left.length !== 1) continue;
      for (const c of clues.slice()) { const rest = clues.filter(x => x !== c); if (scaleSolutions(rest, names).length === 1) clues = rest; }
      if (clues.length > n - 1 || new Set(clues.map(c => c.k)).size < 2 || (tier > 1 && !clues.some(c => c.k === 'notas'))) continue;
      if (names.join() === row.join() || names.join() === row.slice().reverse().join()) continue;   // the bench must not show the answer
      return { attr: t, row, names, clues, lines: clues.map(c => ({ en: SCALE[c.k].en(t, ...c.w), zh: SCALE[c.k].zh(t, ...c.w) })), note: `${row.join(' → ')}（${t.order}）` };
    }
  }

  // ---------------------------------------------------------------- route
  const GW = 6, GH = 5, NUM = ['', 'one', 'two', 'three', 'four'], NUM_ZH = ['', '一', '兩', '三', '四'];
  const COMPASS = ['north', 'east', 'south', 'west'], COMPASS_ZH = ['北', '東', '南', '西'], STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const LANDMARKS = ['well', 'tree', 'statue', 'gate', 'tent', 'fire', 'rock', 'boat'], LAND_ZH = { well: '水井', tree: '樹', statue: '雕像', gate: '石門', tent: '帳篷', fire: '營火', rock: '岩石', boat: '小船' };
  const squares = n => `${NUM[n]} square${n > 1 ? 's' : ''}`, HAND = { left: 3, right: 1 }, HAND_ZH = { left: '左', right: '右' };
  /* A leg has a = the turn or compass point, and n squares or l = a landmark. You stop ON the landmark's
     square with "until you reach", and one square further on with "past". */
  const LEG = {
    go: { en: q => `Go ${COMPASS[q.a]} ${squares(q.n)}.`, zh: q => `往${COMPASS_ZH[q.a]}走${NUM_ZH[q.n]}格。` },
    then: { en: q => `Then go ${COMPASS[q.a]} ${squares(q.n)}.`, zh: q => `然後往${COMPASS_ZH[q.a]}走${NUM_ZH[q.n]}格。` },
    turn: { en: q => `Turn ${q.a} and go ${squares(q.n)}.`, zh: q => `向${HAND_ZH[q.a]}轉，走${NUM_ZH[q.n]}格。` },
    back: { en: q => `Turn around and go ${squares(q.n)}.`, zh: q => `向後轉，走${NUM_ZH[q.n]}格。` },
    until: { en: q => `Go ${COMPASS[q.a]} until you reach the ${q.l}.`, zh: q => `往${COMPASS_ZH[q.a]}走，直到抵達${LAND_ZH[q.l]}。` },
    turnUntil: { en: q => `Turn ${q.a} and walk until you reach the ${q.l}.`, zh: q => `向${HAND_ZH[q.a]}轉，一直走到${LAND_ZH[q.l]}。` },
    past: { en: q => `Go straight past the ${q.l} and stop on the next square.`, zh: q => `直直走過${LAND_ZH[q.l]}，停在它的下一格。` },
  };
  const inGrid = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH;
  // Walk one leg from { x, y, h }. Returns the squares stepped on, or null when it cannot be walked.
  function walkLeg(land, at, q) {
    const h = q.k === 'turn' || q.k === 'turnUntil' ? (at.h + HAND[q.a]) % 4 : q.k === 'back' ? (at.h + 2) % 4 : q.k === 'past' ? at.h : q.a, out = [];
    let { x, y } = at, stop = q.n || 99;
    for (let i = 0; i < stop; i++) {
      x += STEP[h][0]; y += STEP[h][1]; if (!inGrid(x, y)) return null;
      out.push({ x, y, h }); if (q.l && land[q.l] && land[q.l].x === x && land[q.l].y === y) stop = i + (q.k === 'past' ? 2 : 1);
    }
    return out;
  }
  function genRoute(tier, rng) {
    const int = (a, b) => a + Math.floor(rng() * (b - a + 1)), want = tier === 1 ? 2 : tier === 2 ? 3 : int(3, 4);
    for (;;) {
      const cells = shuffle(Array.from({ length: GW * GH }, (_, i) => ({ x: i % GW, y: Math.floor(i / GW) })), rng), start = cells.pop(), land = {};
      shuffle(LANDMARKS, rng).slice(0, tier > 2 ? 6 : 4).forEach((l, i) => { land[l] = cells[i]; });
      const legs = [], path = []; let at = { ...start, h: 0 }, bad = false;
      for (let i = 0; i < want && !bad; i++) {
        const opts = [], add = q => { const w = walkLeg(land, at, q); if (w && !(i && (q.k === 'then' || q.k === 'until') && q.a % 2 === at.h % 2)) opts.push({ q, w }); };
        const num = f => { for (let n = 1; n <= 4; n++) f(n); };
        if (!i) { for (let a = 0; a < 4; a++) { num(n => add({ k: 'go', a, n })); if (tier > 2) Object.keys(land).forEach(l => add({ k: 'until', a, l })); } }
        else if (tier === 1) for (let a = 0; a < 4; a++) num(n => add({ k: 'then', a, n }));
        else {
          for (const a of ['left', 'right']) { num(n => add({ k: 'turn', a, n })); if (tier > 2) Object.keys(land).forEach(l => add({ k: 'turnUntil', a, l })); }
          if (tier > 2) { num(n => { if (legs[i - 1].k !== 'back') add({ k: 'back', n }); }); if (!legs[i - 1].l) Object.keys(land).forEach(l => add({ k: 'past', l })); }
        }
        const kinds = [...new Set(opts.map(o => o.q.k))]; if (!kinds.length) { bad = true; break; }
        const kind = pick(kinds, rng), o = pick(opts.filter(x => x.q.k === kind), rng);
        legs.push(o.q); path.push(o.w); at = o.w[o.w.length - 1];
      }
      if (bad || (tier > 2 && legs.filter(q => q.l).length < 2) || (at.x === start.x && at.y === start.y)) continue;
      const all = path.flat(); if (tier < 3 && all.some(c => Object.values(land).some(l => l.x === c.x && l.y === c.y))) continue;
      if (new Set(all.map(c => c.x + ',' + c.y)).size < all.length && tier < 3) continue;
      return { start, land, legs, path, goal: { x: at.x, y: at.y }, lines: legs.map(q => ({ en: LEG[q.k].en(q), zh: LEG[q.k].zh(q) })) };
    }
  }
  function routeLines() {
    const out = [], num = f => { for (let n = 1; n <= 4; n++) f(n); };
    for (let a = 0; a < 4; a++) { num(n => { out.push(LEG.go.en({ a, n }), LEG.then.en({ a, n })); }); LANDMARKS.forEach(l => out.push(LEG.until.en({ a, l }))); }
    for (const a of ['left', 'right']) { num(n => out.push(LEG.turn.en({ a, n }))); LANDMARKS.forEach(l => out.push(LEG.turnUntil.en({ a, l }))); }
    num(n => out.push(LEG.back.en({ n }))); LANDMARKS.forEach(l => out.push(LEG.past.en({ l })));
    return out;
  }
  // The proof: follow the ENGLISH alone, knowing nothing of how the route was made.
  function readRoute(p) {
    let { x, y } = p.start, h = 0;
    for (const { en } of p.lines) {
      const turn = /^Turn (left|right|around)/.exec(en), dir = /(north|east|south|west)/.exec(en), n = NUM.findIndex(w => w && en.includes(` ${w} square`)), l = /(?:reach|past) the (\w+)/.exec(en);
      if (turn) h = (h + { left: 3, right: 1, around: 2 }[turn[1]]) % 4; if (dir) h = COMPASS.indexOf(dir[1]);
      const go = () => { x += STEP[h][0]; y += STEP[h][1]; if (!inGrid(x, y)) throw new Error('off the grid: ' + en); };
      if (l) { const t = p.land[l[1]]; if (!t) throw new Error('no such landmark: ' + en); do go(); while (x !== t.x || y !== t.y); if (/ past /.test(en)) go(); } else if (n > 0) for (let i = 0; i < n; i++) go(); else throw new Error('cannot read: ' + en);
    }
    return { x, y };
  }

  // ---------------------------------------------------------------- masks
  const THING = { jar: ['jar', 'jars', '罐子'], miniLantern: ['lantern', 'lanterns', '燈籠'], scroll: ['scroll', 'scrolls', '卷軸'], shield: ['shield', 'shields', '盾牌'] };
  const PLACE = { left: ['on the left shelf', '左邊的架子上'], right: ['on the right shelf', '右邊的架子上'], table: ['on the table', '桌子上'], rug: ['on the rug', '地毯上'] };
  const one = k => THING[k][0], many = k => THING[k][1], thZh = k => THING[k][2], colZh = c => COLOR_ZH[c] + '色';
  const MASK_ASK = { truth: { en: 'Only one of these masks tells the truth. Find it.', zh: '只有一張面具說真話，把它找出來。' }, lie: { en: 'One of these masks is lying. Find it.', zh: '有一張面具在說謊，把它找出來。' } };
  // Things a region already has standing or hanging about. Never count them: a wall full of shields
  // would make "more jars than shields" a matter of opinion.
  const DECOR = { dunes: 'jar', bazaar: 'jar', peaks: 'jar', aegean: 'jar', fjord: 'shield', kyoto: 'miniLantern', andes: 'jar', raj: 'miniLantern', venice: 'miniLantern', rapa: 'jar', savanna: 'jar', steppe: 'shield', celtic: 'miniLantern', abyss: 'jar', delta: 'miniLantern', canyon: 'jar', astral: 'miniLantern' };
  function genRoom(tier, rng, region) {
    for (;;) {
      const colors = shuffle(COLORS, rng).filter((c, i, a) => !a.slice(0, i).some(x => clash(x, c))).slice(0, 3), kinds = shuffle(Object.keys(THING).filter(k => k !== DECOR[region]), rng).slice(0, tier === 1 ? 3 : 4);
      const cap = { left: 6, right: 6, table: 3, rug: tier > 1 ? 4 : 0 }, place = Object.keys(cap).filter(k => cap[k]), got = { left: [], right: [], table: [], rug: [] };
      for (let g = 0, seen = new Set(); g < [0, 5, 7, 8][tier]; g++) {
        const kind = pick(kinds, rng), color = pick(colors, rng), home = pick(place, rng); if (seen.has(kind + color)) continue; seen.add(kind + color);
        for (let i = 1 + Math.floor(rng() * 3); i > 0; i--) { const free = place.filter(q => got[q].length < cap[q]); if (!free.length) break; const q = free.includes(home) && rng() < .75 ? home : pick(free, rng); got[q].push({ kind, color }); }
      }
      const items = [];
      place.forEach(q => { const l = shuffle(got[q], rng), top = q === 'left' || q === 'right' ? Math.ceil(l.length / 2) : l.length; l.forEach((o, j) => { const row = j < top ? 0 : 1; items.push({ ...o, place: q, row, i: row ? j - top : j, n: row ? l.length - top : top }); }); });
      if (got.left.length > 1 && got.right.length > 1 && got.table.length && items.length >= [0, 7, 9, 10][tier] && kinds.every(k => items.some(o => o.kind === k))) return items;
    }
  }
  /* Everything that can be said about the room, each with its truth. A sentence whose truth a careful
     reader could argue about is left out: "there are three" is never claimed when there are more than
     three, and "next to" is only ever false when the two things are in different places. */
  function roomTalk(items, tier) {
    const out = [], N = f => items.filter(f).length, say = (form, ok, en, zh, about) => out.push({ form, ok, en, zh, about: about || form });
    const kinds = [...new Set(items.map(o => o.kind))], colors = [...new Set(items.map(o => o.color))], places = [...new Set(items.map(o => o.place))];
    for (const k of kinds) for (const c of colors) {
      const all = items.filter(o => o.kind === k && o.color === c); if (!all.length) continue;
      for (const q of places) {
        const n = all.filter(o => o.place === q).length;
        for (let m = Math.max(1, n); m <= Math.min(4, n + 2); m++) say('count', m === n, `There ${m === 1 ? 'is' : 'are'} ${NUM[m]} ${c} ${m === 1 ? one(k) : many(k)} ${PLACE[q][0]}.`, `${PLACE[q][1]}有${NUM_ZH[m]}個${colZh(c)}的${thZh(k)}。`, k + c + q);
        if (all.length > 1) say('no', n === 0, `There are no ${c} ${many(k)} ${PLACE[q][0]}.`, `${PLACE[q][1]}沒有${colZh(c)}的${thZh(k)}。`, k + c + q);
        if (tier > 2 && all.length === 2) { say('both', n === 2, `Both ${c} ${many(k)} are ${PLACE[q][0]}.`, `兩個${colZh(c)}的${thZh(k)}都在${PLACE[q][1]}。`); say('neither', n === 0, `Neither of the ${c} ${many(k)} is ${PLACE[q][0]}.`, `兩個${colZh(c)}的${thZh(k)}都不在${PLACE[q][1]}。`); }
      }
      if (tier > 1 && all.length === 1) for (const o of items) {
        const same = items.filter(x => x.kind === o.kind && x.color === o.color).length === 1, a = all[0]; if (!same || o === a) continue;
        const near = o.place === a.place && o.row === a.row && Math.abs(o.i - a.i) === 1; if (!near && o.place === a.place) continue;
        say('next', near, `The ${c} ${one(k)} is next to the ${o.color} ${one(o.kind)}.`, `${colZh(c)}的${thZh(k)}在${colZh(o.color)}的${thZh(o.kind)}旁邊。`);
      }
    }
    if (tier > 1) for (const k of kinds) {
      const mine = items.filter(o => o.kind === k), n = mine.length;
      for (const j of kinds) if (j !== k && N(o => o.kind === j) !== n) { const m = N(o => o.kind === j); say('more', n > m, `There are more ${many(k)} than ${many(j)}.`, `${thZh(k)}比${thZh(j)}多。`); if (tier > 2) say('fewer', n < m, `There are fewer ${many(k)} than ${many(j)}.`, `${thZh(k)}比${thZh(j)}少。`); }
      if (n > 2) for (const q of places) { const m = mine.filter(o => o.place === q).length; say('all', m === n, `All the ${many(k)} are ${PLACE[q][0]}.`, `所有的${thZh(k)}都在${PLACE[q][1]}。`); if (tier > 2) say('none', m === 0, `None of the ${many(k)} are ${PLACE[q][0]}.`, `沒有任何${thZh(k)}在${PLACE[q][1]}。`); }
      if (tier > 2) for (let m = 3; m <= 4; m++) say('least', n >= m, `There are at least ${NUM[m]} ${many(k)}.`, `至少有${NUM_ZH[m]}個${thZh(k)}。`);
      if (tier > 2 && n > 1) for (const c of colors) if (mine.some(o => o.color === c)) say('every', mine.every(o => o.color === c), `Every ${one(k)} is ${c}.`, `每個${thZh(k)}都是${colZh(c)}的。`);
    }
    return out;
  }
  // The proof again: judge the English sentence against the room with a second, separate reader.
  function judge(en, items) {
    const kindOf = w => Object.keys(THING).find(k => THING[k].includes(w)), placeOf = t => Object.keys(PLACE).find(q => en.endsWith(PLACE[q][0] + '.')), C = '(red|blue|green|gold|white|purple)', W = '(\\w+)', q = placeOf(), at = l => l.filter(o => o.place === q).length;
    const of = (c, w) => items.filter(o => (!c || o.color === c) && o.kind === kindOf(w)); let m;
    if ((m = new RegExp(`^There (?:is|are) (one|two|three|four) ${C} ${W} on`).exec(en))) return at(of(m[2], m[3])) === NUM.indexOf(m[1]);
    if ((m = new RegExp(`^There are no ${C} ${W} on`).exec(en))) return at(of(m[1], m[2])) === 0;
    if ((m = new RegExp(`^Both ${C} ${W} are`).exec(en))) return of(m[1], m[2]).length === 2 && at(of(m[1], m[2])) === 2;
    if ((m = new RegExp(`^Neither of the ${C} ${W} is`).exec(en))) return of(m[1], m[2]).length === 2 && at(of(m[1], m[2])) === 0;
    if ((m = new RegExp(`^The ${C} ${W} is next to the ${C} ${W}\\.`).exec(en))) { const a = of(m[1], m[2]), b = of(m[3], m[4]); if (a.length !== 1 || b.length !== 1) return null; if (a[0].place !== b[0].place) return false; return a[0].row === b[0].row && Math.abs(a[0].i - b[0].i) === 1 ? true : null; }
    if ((m = /^There are (more|fewer) (\w+) than (\w+)\.$/.exec(en))) { const d = of('', m[2]).length - of('', m[3]).length; return m[1] === 'more' ? d > 0 : d < 0; }
    if ((m = /^All the (\w+) are/.exec(en))) return at(of('', m[1])) === of('', m[1]).length;
    if ((m = /^None of the (\w+) are/.exec(en))) return at(of('', m[1])) === 0;
    if ((m = /^There are at least (\w+) (\w+)\.$/.exec(en))) return of('', m[2]).length >= NUM.indexOf(m[1]);
    if ((m = new RegExp(`^Every ${W} is ${C}\\.`).exec(en))) return of('', m[1]).every(o => o.color === m[2]);
    return null;
  }
  /* Three deals about the same room: after a wrong guess the masks say something new, so nobody gets
     there by crossing masks off. */
  function genMasks(tier, rng, region) {
    for (;;) {
      const items = genRoom(tier, rng, region), mode = tier === 1 ? 'truth' : tier === 2 ? 'lie' : pick(['truth', 'lie'], rng), talk = roomTalk(items, tier), used = new Set(), rounds = [];
      const draw = (ok, not) => { const l = talk.filter(x => x.ok === ok && !used.has(x.en) && !not.includes(x.form)), forms = [...new Set(l.map(x => x.form))]; if (!forms.length) return null; const f = pick(forms, rng), t = pick(l.filter(x => x.form === f), rng); used.add(t.en); return t; };
      for (let r = 0; r < 3; r++) {
        const odd = mode === 'truth', a = draw(odd, []); if (!a) break;
        const b = draw(!odd, tier > 1 ? [a.form] : []), c = b && draw(!odd, tier > 1 ? [a.form, b.form] : []); if (!c) break;
        const says = shuffle([a, b, c], rng); if (new Set(says.map(x => x.about)).size < 3) break; rounds.push({ says, answer: says.indexOf(a) });
      }
      if (rounds.length < 3) continue;
      return { items, mode, rounds, lines: [MASK_ASK[mode], ...rounds.flatMap(r => r.says)].map(l => ({ en: l.en, zh: l.zh })), intro: MASK_ASK[mode].en };
    }
  }

  // ---------------------------------------------------------------- sundial, bridge, bells
  const dialLine = d => `Set the dial to ${d.say}.`;
  const bridgeText = b => b.chunks.join(' ');
  function genBells(tier, rng) {
    const set = pick(ofTier('bells', tier), rng), order = shuffle(set.words.map((_, i) => i), rng), words = order.map(i => set.words[i]), zh = order.map(i => set.zh[i]);
    const calls = shuffle(words, rng); while (calls.length < 5) { const w = pick(words, rng); if (w !== calls[calls.length - 1]) calls.push(w); }
    return { words, zh, calls, guide: words.slice(), lines: words.map((w, i) => ({ en: w, zh: zh[i] })) };
  }

  // ---------------------------------------------------------------- wheels, abacus, urns, knots, oracle, tablet
  const CORDS = ['red', 'blue', 'green', 'gold', 'purple'];
  const take = (kind, tier, n, rng) => shuffle(ofTier(kind, tier), rng).slice(0, n);
  const wheelText = x => x.s.replace('___', x.forms[x.a]);
  const knotText = x => `${x.a} ${x.conj} ${x.b}`;
  // the mended sentence: the new word takes over the punctuation of the one it replaces
  const mended = (x, w) => { const end = (x.words[x.bad].match(/[.,?!]+$/) || [''])[0]; return x.words.map((v, i) => (i === x.bad ? (w || x.fix) + end : v)); };
  const tabletText = x => mended(x).join(' ');
  function genWheels(tier, rng) {
    const rounds = take('wheels', tier, 3, rng).map(x => { const forms = shuffle(x.forms, rng), a = forms.indexOf(x.forms[x.a]); return { s: x.s, forms, a, from: (a + 1 + Math.floor(rng() * 3)) % 4, full: wheelText(x), zh: x.zh, why: x.why }; });
    return { rounds, lines: rounds.map(r => ({ en: r.full, zh: r.zh })), guide: rounds.map(r => r.full) };
  }
  function genAbacus(tier, rng) {
    const rounds = take('abacus', tier, 3, rng).map(x => ({ say: x.say, digits: x.digits, fmt: x.fmt || '', dot: x.fmt ? x.digits.length - 2 : 0, zh: x.zh }));
    return { rounds, lines: rounds.map(r => ({ en: r.say, zh: r.zh })) };
  }
  function genUrns(tier, rng) {
    const x = pick(ofTier('urns', tier), rng);
    return { urns: x.urns, tiles: shuffle(x.tiles, rng), task: x.zh, note: x.note, lines: [{ en: x.urns.join(' / '), zh: x.zh }] };
  }
  function genKnots(tier, rng) {
    const rounds = take('knots', tier, 3, rng).map(x => { const c = shuffle(CORDS, rng); return { a: x.a, b: x.b, conj: x.conj, cords: shuffle([x.conj, ...x.wrong], rng).map((w, i) => ({ w, color: c[i] })), full: knotText(x), zh: x.zh }; });
    return { rounds, lines: rounds.map(r => ({ en: r.full, zh: r.zh })), guide: rounds.map(r => r.full) };
  }
  function genOracle(tier, rng) {
    const rounds = take('oracle', tier, 3, rng).map(x => ({ q: x.q, a: x.a, says: shuffle([x.a, ...x.wrong], rng), zh: x.zh, azh: x.azh }));
    return { rounds, lines: rounds.map(r => ({ en: r.q, zh: r.zh })), guide: rounds.map(r => r.a) };
  }
  function genTablet(tier, rng) {
    const rounds = take('tablet', tier, 2, rng).map(x => ({ words: x.words, bad: x.bad, fix: x.fix, options: shuffle([x.fix, ...x.wrong], rng), good: mended(x), full: tabletText(x), zh: x.zh, why: x.why }));
    return { rounds, lines: rounds.map(r => ({ en: r.full, zh: r.zh })), guide: rounds.map(r => r.full) };
  }

  // ---------------------------------------------------------------- scrolls, glyphs, gates, forge, chronicle, signs
  const gateText = x => x.q.replace('___', x.a), forgeText = x => x.s.replace('___', x.forms[x.a]);
  function genScrolls(tier, rng) {
    const rounds = take('scrolls', tier, 2, rng).map(x => ({ text: x.text, q: x.q, a: x.a, says: shuffle([x.a, ...x.wrong], rng), zh: x.zh, qzh: x.qzh }));
    return { rounds, lines: rounds.map(r => ({ en: r.text, zh: r.zh })) };
  }
  // the stones never lie in an order that already spells the word
  function genGlyphs(tier, rng) {
    const rounds = take('glyphs', tier, 3, rng).map(x => { let stones; do stones = shuffle([...(x.w + x.extra)], rng); while (stones.join('').includes(x.w)); return { w: x.w, s: x.s, zh: x.zh, stones }; });
    return { rounds, lines: rounds.map(r => ({ en: r.w, zh: r.zh })), guide: rounds.map(r => r.w) };
  }
  function genGates(tier, rng) {
    const rounds = take('gates', tier, 3, rng).map(x => ({ ans: x.ans, focus: x.focus, q: x.q, a: x.a, says: shuffle([x.a, ...x.wrong], rng), full: gateText(x), zh: x.zh }));
    return { rounds, lines: rounds.map(r => ({ en: r.ans, zh: r.zh })), guide: rounds.map(r => r.full) };
  }
  function genForge(tier, rng) {
    const rounds = take('forge', tier, 3, rng).map(x => { const forms = shuffle(x.forms, rng); return { s: x.s, root: x.root, forms, a: forms.indexOf(x.forms[x.a]), full: forgeText(x), zh: x.zh, why: x.why }; });
    return { rounds, lines: rounds.map(r => ({ en: r.full, zh: r.zh })), guide: rounds.map(r => r.full) };
  }
  function genChronicle(tier, rng) {
    const rounds = take('chronicle', tier, tier === 1 ? 2 : 1, rng).map(x => { const id = x.lines.map((_, i) => i); let start; do start = shuffle(id, rng); while (start.join() === id.join()); return { title: x.title_zh, text: x.lines, zh: x.zh, start }; });
    return { rounds, lines: rounds.flatMap(r => r.text.map((en, i) => ({ en, zh: r.zh[i] }))) };
  }
  function genSigns(tier, rng) {
    const rounds = take('signs', tier, 3, rng).map(x => ({ sign: x.sign, a: x.a, says: shuffle([x.a, ...x.wrong], rng), zh: x.zh }));
    return { rounds, lines: rounds.map(r => ({ en: r.sign, zh: r.zh })), guide: rounds.map(r => r.a) };
  }

  // ---------------------------------------------------------------- heralds, looms, seals, misfit, rhymes, ledger
  const sealText = x => x.s.replace('___', x.a), pairText = x => `${x.w}, ${x.a}.`, loomText = q => q.join(' ');
  function genHeralds(tier, rng) {
    const rounds = take('heralds', tier, 2, rng).map(x => ({ say: x.say, q: x.q, a: x.a, says: shuffle([x.a, ...x.wrong], rng), zh: x.zh, qzh: x.qzh }));
    return { rounds, lines: rounds.map(r => ({ en: r.say, zh: r.zh })) };
  }
  // both sides are shuffled; at most one end hangs straight across from its beginning
  function genLooms(tier, rng) {
    const rounds = take('looms', tier, tier === 1 ? 2 : 1, rng).map(x => {
      const id = x.pairs.map((_, i) => i), L = shuffle(id, rng); let R; do R = shuffle(id, rng); while (R.filter((v, i) => v === L[i]).length > 1);
      return { heads: L.map(i => x.pairs[i][0]), tails: R.map(i => x.pairs[i][1]), of: L.map(i => R.indexOf(i)), full: L.map(i => loomText(x.pairs[i])), zh: L.map(i => x.zh[i]) };
    });
    return { rounds, lines: rounds.flatMap(r => r.full.map((en, i) => ({ en, zh: r.zh[i] }))), guide: rounds.flatMap(r => r.full) };
  }
  function genSeals(tier, rng) {
    const rounds = take('seals', tier, 3, rng).map(x => ({ s: x.s, a: x.a, says: shuffle([x.a, ...x.wrong], rng), full: sealText(x), zh: x.zh, why: x.why }));
    return { rounds, lines: rounds.map(r => ({ en: r.full, zh: r.zh })), guide: rounds.map(r => r.full) };
  }
  function genMisfit(tier, rng) {
    const rounds = take('misfit', tier, 3, rng).map(x => { const o = shuffle([0, 1, 2, 3], rng); return { words: o.map(i => x.words[i]), zh: o.map(i => x.zh[i]), a: o.indexOf(x.a), why: x.why }; });
    return { rounds, lines: rounds.map(r => ({ en: r.words.join(', '), zh: r.why })) };
  }
  function genRhymes(tier, rng) {
    const rounds = take('rhymes', tier, 3, rng).map(x => ({ w: x.w, a: x.a, says: shuffle([x.a, ...x.wrong], rng), pair: pairText(x), zh: x.zh, azh: x.azh }));
    return { rounds, lines: rounds.map(r => ({ en: r.pair, zh: `${r.zh}、${r.azh}` })), guide: rounds.flatMap(r => [r.w, ...r.says, r.pair]) };
  }
  /* The rows that settle a question, to be marked once it is answered: for a sum or a difference the ones the question
     names, otherwise the one that holds the answer. */
  const LEDGER_ROWS = { 'Town Buses': [1] };
  function ledgerRows(x) {
    if (LEDGER_ROWS[x.title]) return LEDGER_ROWS[x.title];
    const all = x.rows.map((_, i) => i), q = x.q.toLowerCase(), named = all.filter(i => q.includes(x.rows[i][0].toLowerCase())), holds = all.filter(i => x.rows[i].includes(x.a));
    return x.tier > 2 && named.length ? named : holds.length ? holds : named;
  }
  function genLedger(tier, rng) {
    const rounds = take('ledger', tier, 2, rng).map(x => ({ title: x.title, cols: x.cols, rows: x.rows, q: x.q, a: x.a, says: shuffle([x.a, ...x.wrong], rng), zh: x.zh, qzh: x.qzh, mark: ledgerRows(x) }));
    return { rounds, lines: rounds.map(r => ({ en: r.q, zh: r.qzh })) };
  }

  // ---------------------------------------------------------------- mirrors, altar, echoes, drums, decrees, twins
  const filled = x => x.s.replace('___', x.a);
  // the places of each altar scene, as in the header of relic-puz6.js; a round shows four of them
  const ALTAR_SPOTS = { vases: ['between', 'left', 'right', 'behind', 'front'], chest: ['in', 'on', 'beside', 'behind', 'front'], table: ['on', 'under', 'next', 'behind'], statue: ['front', 'behind', 'left', 'right'] };
  function genMirrors(tier, rng) {
    const rounds = take('mirrors', tier, 3, rng).map(x => { const l = shuffle([[x.a, x.azh], ...x.wrong.map((w, i) => [w, x.wzh[i]])], rng); return { mode: x.mode, w: x.w, a: x.a, says: l.map(v => v[0]), saysZh: l.map(v => v[1]), pair: pairText(x), zh: x.zh, azh: x.azh }; });
    return { rounds, lines: rounds.map(r => ({ en: r.pair, zh: `${r.zh}、${r.azh}` })), guide: rounds.flatMap(r => [r.w, r.pair]) };
  }
  function genAltar(tier, rng) {
    const rounds = take('altar', tier, 3, rng).map(x => {
      const all = ALTAR_SPOTS[x.scene] || [], named = all.filter(id => ({ between: /between the/, in: /inside|in the/, front: /in front of/ })[id] && ({ between: /between the/, in: /inside|in the/, front: /in front of/ })[id].test(x.say));
      const others = shuffle(all.filter(id => id !== x.a && !named.includes(id)), rng);   // a place the words warn against is always on offer
      return { scene: x.scene, say: x.say, a: x.a, spots: shuffle([x.a, ...[...named.filter(id => id !== x.a), ...others].slice(0, 3)], rng), zh: x.zh };
    });
    return { rounds, lines: rounds.map(r => ({ en: r.say, zh: r.zh })), guide: rounds.map(r => r.say) };
  }
  // one gap, one right filling: echoes, decrees and twins share their shape
  const genGap = (type, more) => (tier, rng) => {
    const rounds = take(type, tier, 3, rng).map(x => { const l = shuffle([x.a, ...x.wrong], rng); return { s: x.s, a: x.a, says: l, full: filled(x), zh: x.zh, ...more(x, l) }; });
    return { rounds, lines: rounds.map(r => ({ en: r.full, zh: r.zh })), guide: rounds.map(r => r.full) };
  };
  function genDrums(tier, rng) {
    const rounds = take('drums', tier, 3, rng).map(x => ({ w: x.w, says: x.syl, a: x.stress, zh: x.zh }));
    return { rounds, lines: rounds.map(r => ({ en: r.w, zh: r.zh })), guide: rounds.map(r => r.w) };
  }

  // ---------------------------------------------------------------- one session's content
  /* plan = { type, tier, lines:[{en, zh}] the inscription, speech:[…] everything this session can
     say aloud, …type-specific }. The runtime speaks nothing that is not in plan.speech. */
  const READ_ONLY = { scales: 1, masks: 1, bells: 1, wheels: 1, urns: 1, knots: 1, tablet: 1, scrolls: 1, glyphs: 1, gates: 1, forge: 1, chronicle: 1, signs: 1, looms: 1, seals: 1, misfit: 1, rhymes: 1, ledger: 1, mirrors: 1, altar: 1, echoes: 1, drums: 1, decrees: 1, twins: 1 };
  const V6 = { mirrors: genMirrors, altar: genAltar, echoes: genGap('echoes', x => ({ why: x.why })), drums: genDrums, decrees: genGap('decrees', x => ({ why: x.why, sit: x.sit })), twins: genGap('twins', (x, l) => ({ azh: x.azh, saysZh: l.map(w => (w === x.a ? x.azh : x.wzh[x.wrong.indexOf(w)])) })) };
  const V5 = { heralds: genHeralds, looms: genLooms, seals: genSeals, misfit: genMisfit, rhymes: genRhymes, ledger: genLedger };
  const V4 = { scrolls: genScrolls, glyphs: genGlyphs, gates: genGates, forge: genForge, chronicle: genChronicle, signs: genSigns };
  const V3 = { wheels: genWheels, abacus: genAbacus, urns: genUrns, knots: genKnots, oracle: genOracle, tablet: genTablet };
  function makePlan(type, tier, rng, region) {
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
    } else if (type === 'scales') p = genScales(tier, rng);
    else if (type === 'route') p = genRoute(tier, rng);
    else if (type === 'sundial') {
      const dials = shuffle(ofTier('sundial', tier), rng).slice(0, 3);
      p = { dials, from: dials.map(d => { let h, m; do { h = Math.floor(rng() * 12); m = Math.floor(rng() * 12) * 5; } while (h === d.h % 12 || m === d.m); return { h, m }; }), lines: dials.map(d => ({ en: dialLine(d), zh: `把日晷轉到${d.zh}。` })) };
    } else if (type === 'bridge') {
      const b = pick(ofTier('bridge', tier), rng), n = b.chunks.length; let pool;
      do pool = shuffle(b.chunks.map((_, i) => i), rng); while (pool.every((v, i) => v === i) || pool.every((v, i) => v === n - 1 - i));
      p = { chunks: b.chunks, pool, lines: [{ en: bridgeText(b), zh: b.zh }] };
    } else if (type === 'masks') p = genMasks(tier, rng, region);
    else if (type === 'bells') p = genBells(tier, rng);
    else if (V3[type] || V4[type] || V5[type] || V6[type]) p = (V3[type] || V4[type] || V5[type] || V6[type])(tier, rng);
    else {
      const c = pick(ofTier('cipher', tier), rng), z = ZH_CIPHER[c.tier + ':' + c.code] || [];
      p = { code: c.code, lines: [{ en: c.text, zh: z[0] }, { en: c.ask, zh: z[1] }], note: c.zh };
    }
    p.type = type; p.tier = tier;
    p.intro = p.intro || KEEPER.intro[type];
    // reading chambers (scales, masks) never speak their inscriptions; bells speak bare words, in the guide's voice
    p.guide = p.guide || [];
    p.speech = [p.intro, ...(READ_ONLY[type] ? [] : p.lines.map(l => l.en)), ...KEEPER.win, ...KEEPER.wrong, KEEPER.fail];
    return p;
  }

  function linesByType() {
    const out = { fixed: FIXED.slice(), lanterns: [], statues: [], riddle: [], plates: [], beam: [], cipher: [], scales: [], route: routeLines(), sundial: data('sundial').map(dialLine), bridge: data('bridge').map(bridgeText), masks: [], bells: data('bells').flatMap(b => b.words),
      wheels: data('wheels').map(wheelText), abacus: data('abacus').map(x => x.say), urns: [], knots: data('knots').map(knotText), oracle: data('oracle').map(x => x.q), oracleReply: data('oracle').map(x => x.a), tablet: data('tablet').map(tabletText),
      scrolls: [], glyphs: data('glyphs').map(x => x.w), gates: data('gates').map(gateText), forge: data('forge').map(forgeText), chronicle: [], signs: data('signs').map(x => x.a),
      heralds: data('heralds').map(x => x.say), looms: data('looms').flatMap(x => x.pairs.map(loomText)), seals: data('seals').map(sealText), misfit: [], rhymes: data('rhymes').flatMap(x => [x.w, x.a, ...x.wrong]), rhymePair: data('rhymes').map(pairText), ledger: [],
      mirrors: data('mirrors').map(x => x.w), mirrorPair: data('mirrors').map(pairText), altar: data('altar').map(x => x.say), echoes: data('echoes').map(filled), drums: data('drums').map(x => x.w), decrees: data('decrees').map(filled), twins: data('twins').map(filled) };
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
  // who says it: the keeper asks, the guide says single words and finished sentences
  const GUIDE = { bells: 1, wheels: 1, knots: 1, oracleReply: 1, tablet: 1, glyphs: 1, gates: 1, forge: 1, signs: 1, looms: 1, seals: 1, rhymes: 1, rhymePair: 1, mirrors: 1, mirrorPair: 1, altar: 1, echoes: 1, drums: 1, decrees: 1, twins: 1 };
  function voiceLines() {
    const seen = new Set(), out = [];
    const by = linesByType();
    for (const k in by) { const voice = GUIDE[k] ? 'guide' : 'keeper'; by[k].forEach(text => { if (!seen.has(voice + text)) { seen.add(voice + text); out.push({ text, voice }); } }); }
    return out;
  }

  function mulberry(seed) {
    return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function testV3(p, bad) {
    const n = l => new Set(l).size, R = p.rounds || [];
    if (p.type === 'urns') {
      if (p.tiles.length !== 6 || n(p.tiles.map(t => t.w)) !== 6 || p.tiles.some(t => !p.urns[t.u]) || p.urns.some((_, i) => !p.tiles.some(t => t.u === i))) bad('bad tiles');
      if (!p.note || !p.task) bad('no zh'); return;
    }
    if (R.length !== (p.type === 'tablet' ? 2 : 3) || n(p.lines.map(l => l.en)) !== R.length) bad('bad rounds');
    R.forEach(r => {
      if (!r.zh) bad('no zh');
      if (p.type === 'wheels') { if (n(r.forms) !== 4 || r.from === r.a || !r.forms[r.from] || r.s.replace('___', r.forms[r.a]) !== r.full || r.forms.filter(f => r.s.replace('___', f) === r.full).length !== 1 || !r.why) bad('bad drum: ' + r.s); }
      else if (p.type === 'abacus') { if (!/^\d{3,5}$/.test(r.digits) || !+r.digits || (r.fmt && (r.dot < 1 || r.dot !== r.digits.length - 2)) || (!r.fmt && r.dot)) bad('bad number: ' + r.say); }
      else if (p.type === 'knots') { if (r.cords.length !== 4 || n(r.cords.map(c => c.w)) !== 4 || n(r.cords.map(c => c.color)) !== 4 || r.cords.filter(c => `${r.a} ${c.w} ${r.b}` === r.full).length !== 1) bad('bad cords: ' + r.full); }
      else if (p.type === 'oracle') { if (r.says.length !== 3 || n(r.says) !== 3 || !r.says.includes(r.a) || !r.azh) bad('bad replies: ' + r.q); }
      else { const old = r.words.join(' '); if (r.options.length !== 3 || n(r.options) !== 3 || !r.options.includes(r.fix) || r.full === old || r.good.filter((v, i) => v !== r.words[i]).length !== 1 || !r.why || mended(r).join(' ') !== r.full || r.options.some(o => o !== r.fix && mended(r, o).join(' ') === old)) bad('bad stones: ' + r.full); }
    });
  }
  function testV4(p, bad) {
    const n = l => new Set(l).size, R = p.rounds, one3 = (r, k, what) => { if (r.says.length !== k || n(r.says) !== k || r.says.filter(x => x === r.a).length !== 1) bad('bad choices: ' + what); };
    if (R.length !== ({ scrolls: 2, chronicle: p.tier === 1 ? 2 : 1 }[p.type] || 3) || n(p.lines.map(l => l.en)) !== p.lines.length) bad('bad rounds');
    R.forEach(r => {
      if (!r.zh || !r.zh.length) bad('no zh');
      if (p.type === 'scrolls') { one3(r, 3, r.q); if (!r.qzh || !/\?$/.test(r.q) || r.text.split(/\s+/).length > 45) bad('bad scroll: ' + r.q); }
      else if (p.type === 'glyphs') {
        const left = r.stones.slice(); [...r.w].forEach(c => { const i = left.indexOf(c); if (i < 0) bad('cannot spell ' + r.w); else left.splice(i, 1); });
        if (left.length < 2 || left.length > 3 || r.stones.some(c => !/^[a-z]$/.test(c)) || r.stones.join('').includes(r.w) || r.s.split('___').length !== 2) bad('bad stones: ' + r.w);
      } else if (p.type === 'gates') { one3(r, 4, r.q); if (r.ans.split(r.focus).length !== 2 || r.q.split('___').length !== 2 || r.says.filter(x => r.q.replace('___', x) === r.full).length !== 1) bad('bad gate: ' + r.ans); }
      else if (p.type === 'forge') { if (r.forms.length !== 4 || n(r.forms) !== 4 || r.forms.filter(f => r.s.replace('___', f) === r.full).length !== 1 || r.s.replace('___', r.forms[r.a]) !== r.full || !r.why || !r.root) bad('bad moulds: ' + r.s); }
      else if (p.type === 'chronicle') { const k = p.tier > 2 ? 5 : 4; if (r.text.length !== k || r.zh.length !== k || n(r.text) !== k || r.start.slice().sort().join() !== r.text.map((_, i) => i).join() || r.start.every((v, i) => v === i) || !r.title) bad('bad story: ' + r.title); }
      else { one3(r, 3, r.sign); if (r.sign !== r.sign.toUpperCase()) bad('sign is not in capitals: ' + r.sign); }
    });
  }
  function testV5(p, bad) {
    const n = l => new Set(l).size, R = p.rounds, pickOne = (r, k, what) => { if (r.says.length !== k || n(r.says) !== k || r.says.filter(x => x === r.a).length !== 1) bad('bad choices: ' + what); };
    if (R.length !== ({ heralds: 2, ledger: 2, looms: p.tier === 1 ? 2 : 1 }[p.type] || 3) || n(p.lines.map(l => l.en)) !== p.lines.length) bad('bad rounds');
    R.forEach(r => {
      if (p.type !== 'misfit' && (!r.zh || !r.zh.length)) bad('no zh');
      if (p.type === 'heralds') { pickOne(r, 3, r.q); if (!r.qzh || !/\?$/.test(r.q) || r.say.split(/\s+/).length > 35) bad('bad message: ' + r.q); }
      else if (p.type === 'looms') {
        const k = p.tier > 2 ? 4 : 3; if ([r.heads, r.tails, r.of, r.full, r.zh].some(l => l.length !== k || n(l) !== k) || r.zh.some(z => !z)) bad('bad set: ' + r.heads[0]);
        if (r.heads.some((h, i) => `${h} ${r.tails[r.of[i]]}` !== r.full[i])) bad('wrong ends: ' + r.heads[0]); if (r.of.filter((v, i) => v === i).length > 1) bad('already in order: ' + r.heads[0]);
      } else if (p.type === 'seals') { pickOne(r, 4, r.s); if (r.s.split('___').length !== 2 || r.says.filter(x => r.s.replace('___', x) === r.full).length !== 1 || !r.why) bad('bad seal: ' + r.s); if (/^___|[.?!] ___/.test(r.s) && r.says.some(x => !/^[A-Z]/.test(x))) bad('no capital: ' + r.s); }
      else if (p.type === 'misfit') { if (r.words.length !== 4 || n(r.words) !== 4 || r.zh.length !== 4 || r.zh.some(z => !z) || !r.words[r.a] || !r.why) bad('bad busts: ' + r.words); }
      else if (p.type === 'rhymes') { pickOne(r, 3, r.w); if (!r.azh || r.says.includes(r.w) || [r.w, ...r.says].some(w => !/^[a-z]+$/.test(w))) bad('bad shells: ' + r.w); }
      else { pickOne(r, 3, r.q); if (!r.qzh || r.cols.length < 2 || r.cols.length > 3 || r.rows.length < 3 || r.rows.length > 4 || r.rows.some(c => c.length !== r.cols.length || c.some(v => !v || v.length > 14)) || !r.mark.length || r.mark.some(i => !r.rows[i])) bad('bad board: ' + r.q); }
    });
  }
  function testV6(p, bad) {
    const n = l => new Set(l).size, R = p.rounds, one = (r, lo, hi, what) => { if (r.says.length < lo || r.says.length > hi || n(r.says) !== r.says.length || r.says.filter(x => x === r.a).length !== 1) bad('bad choices: ' + what); };
    if (R.length !== 3 || n(p.lines.map(l => l.en)) !== 3) bad('bad rounds');
    R.forEach(r => {
      if (!r.zh) bad('no zh');
      if (p.type === 'mirrors') { one(r, 3, 3, r.w); if (r.says.includes(r.w) || r.saysZh.length !== 3 || r.saysZh.some(z => !z) || !r.azh || !(r.mode === 'opp' || (r.mode === 'syn' && p.tier > 2)) || [r.w, ...r.says].some(w => !/^[a-z]+$/.test(w))) bad('bad mirror: ' + r.w); }
      else if (p.type === 'altar') { const all = ALTAR_SPOTS[r.scene]; if (!all || r.spots.length !== 4 || n(r.spots) !== 4 || !r.spots.includes(r.a) || r.spots.some(id => !all.includes(id))) bad('bad places: ' + r.say); }
      else if (p.type === 'drums') { if (r.says.join('') !== r.w || r.says.length < 2 || r.says.length > 4 || !r.says[r.a]) bad('bad drums: ' + r.w); }
      else {
        one(r, p.type === 'twins' ? 2 : 3, 3, r.s); if (r.s.split('___').length !== 2 || r.says.filter(x => r.s.replace('___', x) === r.full).length !== 1) bad('bad gap: ' + r.s);
        if (p.type !== 'twins' && !r.why) bad('no reason: ' + r.s); if (p.type === 'decrees' && !r.sit) bad('no situation: ' + r.s); if (p.type === 'echoes' && !/, ___\?$/.test(r.s)) bad('not a tag: ' + r.s);
        if (p.type === 'twins' && (r.saysZh.length !== r.says.length || r.saysZh.some(z => !z))) bad('no zh for a bucket: ' + r.s); if (/^___/.test(r.s) && r.says.some(x => !/^[A-Z]/.test(x))) bad('no capital: ' + r.s);
      }
    });
  }
  function selfTest() {
    const problems = [], bad = (w, m) => { if (problems.length < 40) problems.push(w + ': ' + m); };
    const all = voiceLines(), voiced = new Set(all.filter(l => l.voice === 'keeper').map(l => l.text)), words = new Set(all.filter(l => l.voice === 'guide').map(l => l.text)), counts = {}, by = linesByType();
    for (const k in by) counts[k] = new Set(by[k]).size;
    const bare = new Set([...by.bells, ...by.glyphs, ...by.rhymes, ...by.mirrors, ...by.drums]), pairs = new Set([...by.rhymePair, ...by.mirrorPair]), counted = new Set(by.abacus);
    voiced.forEach(t => { if (counted.has(t) ? !/^[a-z][a-z -]+$/.test(t) : !/^[A-Z][^<>]*[.?!]$/.test(t)) bad('line', 'not a clean sentence: ' + t); });
    words.forEach(t => { if (pairs.has(t) ? !/^[a-z]+, [a-z]+\.$/.test(t) : bare.has(t) ? !/^[a-z']+$/.test(t) : !/^[A-Z][^<>_]*[.?!]"?$/.test(t)) bad('line', 'not a clean line: ' + t); });
    const used = new Set(), noZh = new Set(); let sessions = 0;
    for (const type of TYPES) for (const tier of [1, 2, 3]) for (let seed = 1; seed <= 500; seed++) {
      const w = `${type} t${tier} #${seed}`; let p;
      try { p = makePlan(type, tier, mulberry(seed * 7919 + tier), ["", "dunes", "jungle", "bazaar", "peaks", "aegean", "fjord", "kyoto", "andes", "raj", "venice", "rapa", "savanna", "steppe", "celtic", "abyss", "delta", "canyon", "astral"][seed % 19]); } catch (e) { bad(w, 'threw ' + e.message); continue; }
      sessions++;
      p.speech.forEach(t => { used.add(t); if (!voiced.has(t)) bad(w, 'not in voiceLines(): ' + t); });
      p.guide.forEach(t => { used.add('guide ' + t); if (!words.has(t)) bad(w, 'not in voiceLines(): ' + t); });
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
      } else if (type === 'scales') {
        const sol = scaleSolutions(p.clues, p.names);
        if (sol.length !== 1 || sol[0].join() !== p.row.join()) bad(w, sol.length + ' orders fit');
        if (p.row.length !== (tier > 2 ? 5 : 4) || p.clues.length > 4) bad(w, 'size');
        p.clues.forEach((c, i) => { if (scaleSolutions(p.clues.filter((_, j) => j !== i), p.names).length < 2) bad(w, 'redundant clue: ' + p.lines[i].en); });
      } else if (type === 'route') {
        try { const g = readRoute(p); if (g.x !== p.goal.x || g.y !== p.goal.y) bad(w, 'the words lead somewhere else'); } catch (e) { bad(w, e.message); }
        if (p.goal.x === p.start.x && p.goal.y === p.start.y) bad(w, 'ends where it starts');
        if (p.legs.length < [0, 2, 3, 3][tier] || p.legs.length > [0, 2, 3, 4][tier]) bad(w, p.legs.length + ' legs');
        if (new Set([p.start, ...Object.values(p.land)].map(c => c.x + ',' + c.y)).size !== 1 + Object.keys(p.land).length) bad(w, 'two things on one square');
      } else if (type === 'sundial') {
        if (new Set(p.dials.map(d => d.say)).size !== 3 || p.dials.some((d, i) => d.m % 5 || (p.from[i].h === d.h % 12 && p.from[i].m === d.m))) bad(w, 'bad dials');
      } else if (type === 'bridge') {
        if (new Set(p.chunks).size !== p.chunks.length || p.pool.slice().sort().join() !== p.chunks.map((_, i) => i).join()) bad(w, 'bad stones');
        for (const q of perms(p.pool)) if (q.every((v, i) => p.chunks[v] === p.chunks[i]) !== (q.map(v => p.chunks[v]).join(' ') === p.lines[0].en)) bad(w, 'accepts another order');
      } else if (type === 'masks') {
        const odd = p.mode === 'truth';
        if ((tier === 1 && !odd) || (tier === 2 && odd) || p.rounds.length !== 3) bad(w, 'mode');
        p.rounds.forEach(r => { const t = r.says.map(x => judge(x.en, p.items)); if (t.some((v, i) => v === null || v !== r.says[i].ok)) bad(w, 'truth is not certain: ' + r.says.map((x, i) => x.en + t[i]).join(' ')); if (t.filter(v => v === odd).length !== 1 || t[r.answer] !== odd) bad(w, 'not exactly one'); if (new Set(r.says.map(x => x.en)).size !== 3) bad(w, 'said twice'); });
        for (const q in PLACE) { const l = p.items.filter(o => o.place === q); if (l.length > { left: 6, right: 6, table: 3, rug: 4 }[q]) bad(w, 'crowded'); }
      } else if (type === 'bells') {
        if (p.words.length !== (tier === 1 ? 3 : 4) || new Set(p.words).size !== p.words.length || p.calls.length !== 5 || !p.calls.every((c, i) => p.words.includes(c) && c !== p.calls[i - 1])) bad(w, 'bad bells');
      } else if (V3[type]) testV3(p, m => bad(w, m));
      else if (V4[type]) testV4(p, m => bad(w, m));
      else if (V5[type]) testV5(p, m => bad(w, m));
      else if (V6[type]) testV6(p, m => bad(w, m));
      else if (!/^\d{2,3}$/.test(p.code)) bad(w, 'code ' + p.code);
    }
    BEAM_LAYOUTS.forEach((l, i) => {
      const L = readLayout(l), w = 'layout ' + i, r = beamRoutes(L, L.mirrors.map(() => 0));
      if (l.g.length !== 5 || l.g.some(x => x.length !== 5) || !L.src) bad(w, 'shape');
      'ABC'.split('').forEach(c => { if (!r.best[c]) bad(w, c + ' cannot be reached'); });
      if (r.useful.size !== L.mirrors.length) bad(w, 'a mirror is never needed');
    });
    if (BEAM_LAYOUTS.length < 8) bad('layouts', 'fewer than 8');
    return { ok: !problems.length, report: { sessions, voiceLines: all.length, perType: counts, linesHeard: used.size, layouts: BEAM_LAYOUTS.length, withoutZh: [...noZh], problems } };
  }

  // ================================================================ 2. session
  const TITLES = {
    lanterns: ['順序燈籠', 'Lanterns in Order'], statues: ['方位石像', 'The Row of Statues'], riddle: ['祭壇謎語', 'The Riddle Altar'],
    plates: ['踏板之路', 'The Stepping Stones'], beam: ['光之鏡', 'Mirrors of Light'], cipher: ['密碼轉輪', 'The Number Lock'],
    scales: ['比較天平', 'The Scales of Order'], route: ['星圖航線', 'The Explorer\'s Road'], sundial: ['時光日晷', 'The Three Sundials'],
    bridge: ['語序石橋', 'The Bridge of Words'], masks: ['真言面具', 'The Talking Masks'], bells: ['回音古鐘', 'The Echoing Bells'],
    wheels: ['時之轉輪', 'The Wheels of Time'], abacus: ['商人算珠', 'The Merchant\'s Count'], urns: ['分類之甕', 'The Sorting Urns'],
    knots: ['結繩記事', 'The Knotted Cords'], oracle: ['神諭問答', 'The Oracle\'s Question'], tablet: ['裂紋石碑', 'The Flawed Tablet'],
    scrolls: ['讀卷密室', 'The Reading Room'], glyphs: ['聽音拼字', 'The Spelling Stones'], gates: ['提問之門', 'The Gates of Asking'],
    forge: ['詞性熔爐', 'The Word Forge'], chronicle: ['紀事石板', 'The Chronicle'], signs: ['告示迷陣', 'The Hall of Signs'],
    heralds: ['傳令號角', 'The Herald\'s Horn'], looms: ['織語之機', 'The Loom of Sentences'], seals: ['代名之印', 'The Seals of Names'],
    misfit: ['異類石像', 'The Odd One Out'], rhymes: ['韻腳之泉', 'The Rhyming Spring'], ledger: ['驛站告示板', 'The Station Board'],
    mirrors: ['對映之鏡', 'The Hall of Mirrors'], altar: ['方位祭壇', 'The Altar of Places'], echoes: ['回聲之谷', 'The Valley of Echoes'],
    drums: ['重音之鼓', 'The Drums of Stress'], decrees: ['律令石柱', 'The Pillars of Decree'], twins: ['雙生之井', 'The Twin Wells'],
  };
  const HOWTO = {
    lanterns: '依照銘文的順序點燈籠。沒有提到的燈不要點。', statues: '點一座石像，再點另一個位置交換。左右以你面對石像的方向為準。',
    riddle: '選出謎底石板，再放上祭壇。', plates: '踩上符合描述的石板，一排一排走過深淵。',
    beam: '點鏡子轉方向，讓光照到正確的水晶，再釋放光芒。', cipher: '拖動轉輪（或直接點數字），由外圈到內圈排出密碼。',
    scales: '點寶物，再點秤盤。以銘文為準，別看外表。', route: '從探險家站的地方出發，點選終點那一格。',
    sundial: '拖動指針（短針是時、長針是分），對準時間再鎖定。', bridge: '照著中文的意思，依順序點石塊，鋪成一句英文。',
    masks: '面具只談架子、桌子和地毯上的東西。左右以你看到的方向為準。', bells: '聽清楚，敲響刻著那個字的鐘。可以重聽，不扣星。',
    wheels: '上下拖動轉輪（或點一下）換字，轉到正確的再鎖定。', abacus: '點數字上半加一、下半減一，也可以拖動。',
    urns: '點一塊陶片，再點它該去的甕。也可以直接拖過去。', knots: '選一條繩子，把前後兩半句接成合理的一句話。',
    oracle: '聽神諭說的話，點選最自然的回答。', tablet: '石碑上只有一個字刻錯了。對照中文，點出那一塊。',
    scrolls: '讀完卷軸和問題，點選正確的答案。', glyphs: '點或拖字母到石軌上，再點一下可以拿下來。',
    gates: '畫線的部分是答案。哪個疑問詞問得出它？打開那扇門。', forge: '看句子缺的是哪種詞性，點選該澆鑄的模子。',
    chronicle: '拖動石板（或點兩塊對調），由上到下排成故事的順序。', signs: '這塊告示是什麼意思？點選正確的說明。',
    heralds: '聽傳令官說話，再點選答案。點號角可以重聽。', looms: '先點前半句，再點它的後半句，也可以拉線過去。',
    seals: '看句子缺哪個代名詞，點選或拖動那顆印章。', misfit: '三個是同一類。點選不屬於那一類的石像。',
    rhymes: '哪個貝殼的字和泉水說的字押韻？點泉水可以重聽。', ledger: '看表格回答問題，點選正確的答案。',
    mirrors: '鏡上寫「相反」就找相反詞，寫「相同」就找同義詞。', altar: '把寶石拖到正確的位置，或點寶石再點位置。',
    echoes: '選出能接在句尾的附加問句。', drums: '敲響唸得最重的那個音節。點大鑼可以重聽。',
    decrees: '看情況選出合適的助動詞石柱。', twins: '讀音相同，拼法不同。選出對的字，點井可以重聽。',
  };
  const howTo = s => HOWTO[s.type] + (s.type === 'route' && s.tier > 2 ? '走到地標＝站上地標那一格。' : '');
  const ACTION = { statues: '拉下把手', riddle: '放上祭壇', beam: '釋放光芒', cipher: '拉下把手', scales: '啟動天平', route: '就是這裡', sundial: '鎖定時間', masks: '就是這張', wheels: '鎖定轉輪', abacus: '確認數字', chronicle: '確認順序', rhymes: '選這個貝殼' };
  const HINT = { drums: '看節奏與中文', heralds: '看英文原文', rhymes: '試聽貝殼', glyphs: '中文與首字母', chronicle: '提示第一句', bridge: '提示下一塊', urns: '看提示', tablet: '看提示' }, OWN_HINT = { bridge: 1, bells: 1, abacus: 1, urns: 1, tablet: 1, glyphs: 1, chronicle: 1, heralds: 1, looms: 1, misfit: 1, rhymes: 1, mirrors: 1, drums: 1 };
  /* What the inscription panel shows, for chambers where it is not simply plan.lines. An entry is
     { en, zh, sub?, tag?, ghost?, main? }: sub = a small line that is always visible, main = zh as the text. */
  const SHOWN = {
    plates: s => (s.over ? s.plan.rows.map(r => ({ en: r.ok, zh: r.zh })) : [s.plan.lines[s.row]]),
    sundial: s => (s.over ? s.plan.lines : [s.plan.lines[s.row]]),
    bridge: s => (s.over ? s.plan.lines : [{ en: s.plan.lines[0].zh, main: 1, sub: (s.built() || '') + ' …' }]),
    masks: s => { const r = s.plan.rounds[s.row]; return [s.plan.lines[0], ...r.says.map((x, i) => ({ en: x.en, zh: x.zh, tag: 'ABC'[i] }))]; },
    bells: s => (s.over ? s.plan.lines : [{ en: `Listen… (${s.row + 1} of ${s.plan.calls.length})`, ghost: 1, sub: [s.mute ? `找出「${s.plan.lines.find(l => l.en === s.word()).zh}」` : '', s.zhOn ? s.plan.lines.map(l => `${l.en} ${l.zh}`).join('　 ') : ''].filter(Boolean).join('　') }]),
    // the sentence keeps its blank until the wheel, or the cord, has filled it
    wheels: s => (s.over ? s.plan.rounds.map(r => ({ en: r.full, zh: `${r.zh}（${r.why}）` })) : [s.told ? { en: s.r().full, zh: s.r().zh, sub: s.r().why } : { en: s.r().s, zh: s.r().zh }]),
    abacus: s => (s.over ? s.plan.rounds.map(r => ({ en: r.say, zh: /\d/.test(r.zh) ? r.zh : `${r.digits}　${r.zh}` })) : [{ en: s.mute ? s.r().say : `Listen… (${s.row + 1} of 3)`, ghost: !s.mute, sub: s.zhOn ? s.r().zh : '' }]),
    urns: s => (s.over ? [{ en: s.plan.task, main: 1 }] : [{ en: s.plan.task, main: 1, sub: '' }, { en: s.picked && s.picked() ? s.picked() : '…', ghost: !(s.picked && s.picked()), sub: s.zhOn ? s.plan.note : '' }]),
    knots: s => (s.over ? s.plan.lines : [s.told ? { en: s.r().full, sub: s.r().zh } : { en: `${s.r().a} ___ ${s.r().b}`, zh: s.r().zh }]),
    oracle: s => (s.over ? s.plan.rounds.map(r => ({ en: `${r.q} — ${r.a}`, zh: `${r.zh} — ${r.azh}` })) : [{ en: s.r().q, zh: s.r().zh }]),
    tablet: s => (s.over ? s.plan.rounds.map(r => ({ en: r.full, zh: `${r.zh}（${r.why}）` })) : [s.told ? { en: s.r().full, sub: s.r().why } : { en: s.r().zh, main: 1, sub: s.zhOn ? s.r().why : '' }]),
    scrolls: s => (s.over ? s.plan.rounds.map(r => ({ en: `${r.q} — ${r.a}`, zh: r.qzh })) : [{ en: s.r().text, zh: s.r().zh, cls: 'is-read' }, { en: s.r().q, zh: s.r().qzh, sub: s.told ? s.r().a : '', cls: 'is-q' }]),
    glyphs: s => (s.over ? s.plan.rounds.map(r => ({ en: r.s.replace('___', r.w), zh: `${r.w}：${r.zh}` })) : [s.told ? { en: s.r().s.replace('___', s.r().w), sub: `${s.r().w}：${s.r().zh}` } : { en: s.r().s, sub: s.zhOn || s.mute ? s.r().zh : '' }]),
    gates: s => (s.over ? s.plan.rounds.map(r => ({ en: r.full, zh: r.ans })) : [{ en: marked(s.r().ans, s.r().focus), zh: s.r().zh }, { en: s.told ? s.r().full : s.r().q, cls: 'is-q' }]),
    forge: s => (s.over ? s.plan.rounds.map(r => ({ en: r.full, zh: `${r.zh}（${r.why}）` })) : [s.told ? { en: s.r().full, zh: s.r().zh, sub: s.r().why } : { en: s.r().s, zh: s.r().zh, sub: `字根：${s.r().root}` }]),
    chronicle: s => (s.over ? s.plan.lines : [{ en: `《${s.r().title}》${s.plan.rounds.length > 1 ? `（${s.row + 1}／${s.plan.rounds.length}）` : ''}`, main: 1 }]),
    signs: s => (s.over ? s.plan.rounds.map(r => ({ en: `${r.sign} — ${r.a}`, zh: r.zh })) : [{ en: s.r().sign, zh: s.r().zh, sub: s.told ? s.r().a : '' }]),
    heralds: s => (s.over ? s.plan.rounds.map(r => ({ en: r.say, zh: r.zh, sub: `${r.q} — ${r.a}` })) : [s.told || s.zhOn || s.mute ? { en: s.r().say, sub: s.told ? s.r().zh : '', cls: 'is-read' } : { en: `Listen to the herald… (${s.row + 1} of 2)`, ghost: 1 }, { en: s.r().q, zh: s.r().qzh, sub: s.told ? s.r().a : '', cls: 'is-q' }]),
    looms: s => (s.over ? s.plan.lines : [s.told ? { en: s.told, sub: s.toldZh, cls: 'is-two' } : { en: s.pickText || 'Tie each beginning to its ending.', ghost: !s.pickText, cls: 'is-two' }, ...(s.zhOn && s.open ? [{ en: s.open().join('　'), cls: 'is-zh' }] : [])]),
    seals: s => (s.over ? s.plan.rounds.map(r => ({ en: r.full, zh: `${r.zh}（${r.why}）` })) : [s.told ? { en: s.r().full, zh: s.r().zh, sub: s.r().why } : { en: s.r().s, zh: s.r().zh }]),
    misfit: s => (s.over ? s.plan.rounds.map(r => ({ en: `${r.words.filter((_, i) => i !== r.a).join(', ')} / ${r.words[r.a]}`, zh: `${r.why}；${r.words[r.a]} 是「${r.zh[r.a]}」` })) : [{ en: s.told ? `${s.r().words[s.r().a]}：${s.r().zh[s.r().a]}` : '哪一個和其他三個不是同一類？', main: 1, sub: s.told ? s.r().why : s.zhOn ? s.r().words.map((w, i) => `${w} ${s.r().zh[i]}`).join('　') : '' }]),
    rhymes: s => (s.over ? s.plan.rounds.map(r => ({ en: `${r.w} — ${r.a}`, zh: `${r.w} ${r.zh}　${r.a} ${r.azh}` })) : [s.told ? { en: `${s.r().w} — ${s.r().a}`, sub: `${s.r().w} ${s.r().zh}　${s.r().a} ${s.r().azh}` } : { en: `Which word rhymes with “${s.r().w}”?`, sub: s.zhOn ? `${s.r().w}：${s.r().zh}` : '' }]),
    ledger: s => (s.over ? s.plan.rounds.map(r => ({ en: `${r.q} — ${r.a}`, zh: `${r.zh}：${r.qzh}` })) : [{ en: s.told ? `${s.r().q} — ${s.r().a}` : s.r().q, zh: `${s.r().zh}：${s.r().qzh}` }]),
    mirrors: s => { const r = s.r(), opp = r.mode === 'opp'; return s.over ? s.plan.rounds.map(q => ({ en: `${q.w} ${q.mode === 'opp' ? '↔' : '='} ${q.a}`, zh: `${q.zh} ${q.mode === 'opp' ? '↔' : '='} ${q.azh}` })) : [s.told ? { en: `${r.w} ${opp ? '↔' : '='} ${r.a}`, sub: `${r.zh} ${opp ? '↔' : '='} ${r.azh}` } : { en: marked(opp ? `Which word is the opposite of “${r.w}”?` : `Which word means the same as “${r.w}”?`, opp ? 'opposite' : 'the same'), sub: `找意思「${opp ? '相反' : '相同'}」的字` + (s.zhOn ? `　${r.w} ${r.zh}｜${r.says.map((w, i) => w + ' ' + r.saysZh[i]).join('　')}` : '') }]; },
    altar: s => (s.over ? s.plan.lines : [{ en: s.r().say, zh: s.r().zh }]),
    echoes: s => (s.over ? s.plan.rounds.map(r => ({ en: r.full, zh: `${r.zh}（${r.why}）` })) : [s.told ? { en: s.r().full, zh: s.r().zh, sub: s.r().why } : { en: s.r().s, zh: s.r().zh }]),
    drums: s => { const beat = r => marked(r.says.join('·'), r.says[r.a], r.says.slice(0, r.a).join('·').length); return s.over ? s.plan.rounds.map(r => ({ en: beat(r), zh: r.zh })) : [s.told ? { en: beat(s.r()), sub: s.r().zh } : { en: s.r().w, sub: '哪一個音節唸得最重？' + (s.zhOn ? `　${s.r().zh}` : '') }]; },
    decrees: s => (s.over ? s.plan.rounds.map(r => ({ en: r.full, zh: `${r.zh}（${r.why}）` })) : [{ en: s.r().sit, main: 1 }, s.told ? { en: s.r().full, zh: s.r().zh, sub: s.r().why } : { en: s.r().s, zh: s.r().zh }]),
    twins: s => (s.over ? s.plan.rounds.map(r => ({ en: r.full, zh: `${r.zh}（${r.a} ${r.azh}）` })) : [s.told ? { en: s.r().full, zh: s.r().zh, sub: `${s.r().a}：${s.r().azh}` } : { en: s.r().s, zh: s.r().zh, sub: s.zhOn ? s.r().says.map((w, i) => `${w} ${s.r().saysZh[i]}`).join('　') : '' }]),
  };
  // a sentence with one part underlined
  const marked = (text, part, from) => { const i = text.indexOf(part, from || 0), f = document.createDocumentFragment(); f.append(text.slice(0, i), h('u', 'rl-pz-mark', part), text.slice(i + part.length)); return f; };
  const RECAP = { plates: 1, bells: 1 }, ALL_ZH = { plates: 1, bells: 1, sundial: 1, wheels: 1, abacus: 1, knots: 1, oracle: 1, tablet: 1, scrolls: 1, glyphs: 1, gates: 1, forge: 1, chronicle: 1, signs: 1, heralds: 1, looms: 1, seals: 1, misfit: 1, rhymes: 1, ledger: 1, mirrors: 1, altar: 1, echoes: 1, drums: 1, decrees: 1, twins: 1 };
  // What is read aloud, when that is not the panel's own lines: [text, voice].
  const ALOUD = { scales: () => [], masks: () => [], bridge: s => (s.over ? [[s.plan.lines[0].en]] : []), bells: s => (s.over ? [] : [[s.word(), 'guide']]),
    wheels: () => [], urns: () => [], knots: () => [], tablet: () => [], abacus: s => (s.over ? s.plan.rounds.map(r => [r.say]) : [[s.r().say]]), oracle: s => (s.over ? s.plan.rounds.flatMap(r => [[r.q], [r.a, 'guide']]) : [[s.r().q]]) }, REPLAY = { bells: 1, abacus: 1, oracle: 1, glyphs: 1, heralds: 1, rhymes: 1, mirrors: 1, altar: 1, drums: 1, twins: 1 };
  for (const k of ['scrolls', 'gates', 'forge', 'chronicle', 'signs', 'looms', 'seals', 'misfit', 'ledger', 'echoes', 'decrees']) ALOUD[k] = () => [];
  ALOUD.glyphs = s => (s.over ? s.plan.rounds.map(r => [r.w, 'guide']) : [[s.r().w, 'guide']]);
  ALOUD.mirrors = s => (s.over ? s.plan.rounds.map(r => [r.pair, 'guide']) : [[s.r().w, 'guide']]);
  ALOUD.drums = s => (s.over ? s.plan.rounds : [s.r()]).map(r => [r.w, 'guide']);
  ALOUD.altar = s => (s.over ? s.plan.rounds : [s.r()]).map(r => [r.say, 'guide']);
  ALOUD.twins = s => (s.over ? s.plan.rounds : [s.r()]).map(r => [r.full, 'guide']);
  ALOUD.heralds = s => (s.over ? s.plan.rounds : [s.r()]).map(r => [r.say]);
  ALOUD.rhymes = s => (s.over ? s.plan.rounds.map(r => [r.pair, 'guide']) : [[s.r().w, 'guide']]);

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
.rl-pz-line.is-main{font-family:'Noto Serif TC','Songti TC',var(--pz-serif)}
.rl-pz-line.is-main small{font-family:var(--pz-serif);font-size:18px;line-height:1.35;color:#f7e2ae}
.rl-pz-line.is-ghost small{font-style:normal}
.rl-pz-line.is-tag{padding-left:27px;cursor:pointer;pointer-events:auto}
.rl-pz-line.is-tag b{position:absolute;left:0;top:.28em;width:19px;height:19px;display:grid;place-items:center;font:700 12px/1 var(--pz-serif);color:#2a1708;background:var(--pz-gold);border-radius:2px}
.rl-pz-root.is-port .rl-pz-line.is-tag{padding-left:25px}
.rl-pz-line.is-ghost{color:#cdb991;font-style:italic}
.rl-pz-mark{color:#ffd05e;font-weight:700;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px}
.rl-pz-line.is-read{max-height:calc(var(--pz-h,800px)*.27);overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;pointer-events:auto;touch-action:pan-y;scrollbar-width:thin;scrollbar-color:var(--pz-gold) transparent;padding-right:6px}
.rl-pz-root.is-port .rl-pz-line.is-two{min-height:calc(2.6em + 3px)}
.rl-pz-line.is-zh{font:500 13.5px/1.5 'Noto Sans TC',system-ui,sans-serif!important;color:#cdb68e}
.rl-pz-line.is-q{margin-top:5px;padding-top:6px;border-top:1px solid rgba(217,176,106,.26);color:var(--pz-hi)}
.rl-pz-lines.is-roll{max-height:calc(var(--pz-h,800px)*.44);overflow-y:auto;overscroll-behavior:contain;pointer-events:auto;touch-action:pan-y;scrollbar-width:thin;scrollbar-color:var(--pz-gold) transparent}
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
      type, tier, rng, kit, o, plan: makePlan(type, tier, rng, o.regionId), T: kit.THREE, pal: kit.palette(), mistakes: 0, hints: 0, over: false, live: false, busy: true,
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
    if (typeof RelicAudio !== 'undefined' && RelicAudio.preload) RelicAudio.preload([...s.plan.speech.map(text => ({ text, voice: 'keeper' })), ...s.plan.guide.map(text => ({ text, voice: 'guide' }))]);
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
    const p = s.plan, type0 = s.type, t = TITLES[s.type], e = s.el = {};
    e.stars = h('div', 'rl-pz-stars', ...[1, 2, 3].map(() => icon('star')));
    e.lines = h('ul', 'rl-pz-lines');
    e.say = button('rl-pz-say', '再聽一次', () => { s.sfx('ui_tap'); s.recite(false); }, icon('voice'));
    const cost = () => h('i', '', '−1', icon('star'));
    e.text = s.type === 'cipher' ? button('rl-pz-tool', '', () => showText(true), icon('text'), h('span', '', '看英文原文'), s.tier > 1 ? cost() : null) : null;
    e.zh = button('rl-pz-tool', '', showZh, icon('zh'), h('span', '', HINT[type0] || '看中文'), cost());
    e.skip = button('rl-pz-tool is-skip', '', askSkip, icon('skip'), h('span', '', '略過'));
    e.tools = h('div', 'rl-pz-tools', e.text, e.zh, e.skip);
    e.note = h('div', 'rl-pz-note');
    e.panel = h('section', 'rl-pz-panel', h('div', 'rl-pz-head', h('strong', '', t[0]), h('em', '', p.title ? `${t[1]} · ${p.title}` : t[1]), e.stars), h('div', 'rl-pz-body', e.say, e.lines), e.tools, e.note);
    e.panel.setAttribute('aria-label', '銘文');
    e.tip = h('p', 'rl-pz-tip', howTo(s)); e.tip.style.margin = '0'; e.tip.setAttribute('aria-live', 'polite');
    e.act = ACTION[s.type] ? button('rl-pz-btn', '', () => { if (s.live && !s.busy && s.ctl.act) s.ctl.act(); }, ACTION[s.type]) : null;
    e.foot = h('div', 'rl-pz-foot', e.tip, e.act);
    s.root = h('div', 'rl-pz-root' + (s.port ? ' is-port' : ''), e.panel, e.foot);
    const top = s.o.hostEl.parentElement && s.o.hostEl.parentElement.querySelector('.rl-top.is-on');
    if (top) s.root.style.setProperty('--pz-top', top.offsetHeight + 'px');
    s.root.style.setProperty('--pz-h', s.o.hostEl.clientHeight + 'px');
    s.o.hostEl.append(s.root);
    s.zhOn = false; s.textOn = s.type !== 'cipher'; s.row = 0;

    s.shown = () => (SHOWN[s.type] ? SHOWN[s.type](s) : p.lines);
    s.built = s.word = () => ''; s.r = () => p.rounds[s.row];
    if (ALOUD[s.type] && !REPLAY[s.type]) e.say.style.display = 'none';   // reading and writing chambers
    s.draw = () => {
      const list = s.shown();
      e.lines.className = 'rl-pz-lines' + (list.length > 3 ? ' is-long' : '') + (s.over && RECAP[s.type] ? ' is-recap' : '') + (s.over && (V4[s.type] || V5[s.type] || V6[s.type]) ? ' is-roll' : '');
      e.lines.replaceChildren(...list.map((l, i) => {
        const hide = !s.textOn && !s.over;
        const li = h('li', 'rl-pz-line' + (l.tag ? ' is-tag' : list.length > 2 && !(s.type === 'masks' && !i) ? ' is-many' : '') + (l.main ? ' is-main' : '') + (hide || l.ghost ? ' is-ghost' : '') + (l.cls ? ' ' + l.cls : ''), l.tag ? h('b', '', l.tag) : null, hide ? (i ? 'Then answer the question.' : 'Listen to the story…') : l.en, (s.zhOn || (s.over && (list.length < 3 || ALL_ZH[s.type] || !s.stars))) && l.zh ? h('small', '', l.zh) : null, l.sub ? h('small', '', l.sub) : null);
        if (l.tag) li.addEventListener('click', () => { if (s.pickMask) s.pickMask(i - 1); });
        return li;
      }));
      e.zh.style.display = s.zhOn || (!OWN_HINT[s.type] && !list.some(l => l.zh)) ? 'none' : '';
      if (e.text) e.text.style.display = s.textOn ? 'none' : '';
      drawStars();
    };
    const drawStars = () => [...e.stars.children].forEach((x, i) => x.classList.toggle('is-lost', i >= s.score()));
    s.score = () => (s.mistakes > 2 ? 0 : Math.max(1, 3 - s.mistakes - s.hints));
    function showZh() { if (!s.live || s.zhOn) return; s.zhOn = true; s.hints++; s.sfx('rune_right', { pitch: -5, vol: .5 }); if (s.hintStone) s.hintStone(); s.draw(); s.reframe(500); }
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
      e.tip.textContent = text || howTo(s); e.tip.className = 'rl-pz-tip' + (tone ? ' is-' + tone : ''); tipOff = null;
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
    s.speak = (text, first, voice) => {
      if (S !== s) return Promise.resolve();
      if (!(voice === 'guide' ? p.guide : p.speech).includes(text)) console.error('RelicPuzzles: line missing from voiceLines(): ' + text);
      s.lastSay = Promise.resolve(s.o.say(text, { voice: voice || 'keeper', interrupt: first !== false })).catch(() => {});
      if (s.onVoice) s.onVoice(voice || 'keeper', s.lastSay);
      return s.lastSay;
    };
    // read the inscription aloud, lighting up the line being read
    s.recite = async intro => {
      const id = ++s.talk, own = ALOUD[s.type], list = own ? own(s) : s.shown().map(l => [l.en]), same = () => S === s && s.talk === id;
      e.say.classList.add('is-on');
      if (intro) { await s.w(s.speak(p.intro)); if (!same()) return; await s.wait(260); }
      for (let i = 0; i < list.length && same(); i++) {
        const li = own ? null : e.lines.children[i]; if (li) e.lines.classList.add('is-talking'); if (li) li.classList.add('is-now');
        const t0 = performance.now(); await s.w(s.speak(list[i][0], i === 0, list[i][1]));
        if (!same()) return;
        if (li) li.classList.remove('is-now');
        // no sound on this device: a listening task would be impossible, so show the words for free
        if (s.type === 'cipher' && performance.now() - t0 < 350) { showText(false); break; }
        if ((s.type === 'bells' || s.type === 'abacus' || s.type === 'glyphs' || s.type === 'heralds') && performance.now() - t0 < 120 && !s.mute) { s.mute = true; s.draw(); }   // no voice at all: ask in writing instead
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
    e.note.replaceChildren(h('b', '', ok ? '機關解開了' : '答案是'), RECAP[s.type] ? '' : note || '');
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
      at: name => { const p = s.kit.toScreen(s.at[name] ? s.at[name]() : s.ctl.point(name)), r = s.o.hostEl.getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; },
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
  // let the red of a mistake drain away before the state changes, or it turns into the colour of success on its way out
  function calm(s, o, ms) {
    const mats = new Set(); o.traverse(m => { const u = m.material && m.material.userData.u; if (u && u.uFlash) mats.add(u); });
    s.w(Promise.all([...mats].map(u => s.kit.tween(u, { 'uFlash.value': 0 }, ms)))).then(() => { if (o.userData.state === 'bad') o.userData.set('idle', 0); });
  }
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

  // a finished sentence is said by the guide; go on when it has been heard, and never before `min`
  const hear = (s, text, min) => { const said = s.speak(text, true, 'guide'); return Promise.all([Promise.race([s.w(said), s.wait(8000)]), s.wait(min)]); };
  // everything but the door and the fires goes down into the floor
  const clearAway = (s, door, by) => { s.sfx('stone_slide', { vol: .6 }); [...s.kit.stage.children].forEach(o => { if (o !== door && o.isObject3D && !o.isSprite && o.visible && o.userData.kind !== 'brazier') s.kit.tween(o, { 'position.y': o.position.y - (by || 4.8) }, 1600, 'inOut').then(() => { o.visible = false; }); }); return s.wait(500); };

  // Carry a prop with the pointer: over the floor (`lift` high, at depth clamped to `z` and nearer) or in an upright
  // plane (`wall`). A press that hardly moves stays a tap and is left to onPick. drop/move get the pointer in stage pixels.
  function carry(s, o, q) {
    const { kit } = s, V = s.T.Vector3, wall = q.wall !== undefined, cv = new s.T.Vector2(), ray = new s.T.Raycaster(), pl = new s.T.Plane(wall ? new V(0, 0, 1) : new V(0, 1, 0), -(wall ? q.wall : q.lift + .3)), v = new V(); let from = null, held = false, last = null, ox = 0, oy = 0;
    const xy = e => { const r = s.o.hostEl.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
    const hit = p => { ray.setFromCamera(cv.set(p.x / p.w * 2 - 1, 1 - p.y / p.h * 2), kit.camera); return ray.ray.intersectPlane(pl, v); };
    const free = () => s.live && !s.busy && (!q.ok || q.ok());
    kit.onDrag(o, {
      raw: 1, start: () => { from = last = null; held = false; },
      move: (_, e) => {
        if (!e) return; if (!free()) { held = false; from = null; return; } const p = xy(e); if (!from) { from = p; return; }
        if (!held && Math.hypot(p.x - from.x, p.y - from.y) > 9) { held = true; if (q.start) q.start(); s.sfx('ui_tap'); if (hit(from) && wall) { ox = clamp(o.position.x - v.x, -3, 3); oy = clamp(o.position.y - v.y, -1, 0); } kit.tween(o, wall ? { 'position.z': q.wall + .12 } : { 'position.y': q.lift }, 120, 'out'); }
        if (!held) return; last = p; if (!hit(p)) return; kit.tween(o, wall ? { 'position.x': clamp(v.x + ox, -1.4, 1.4), 'position.y': clamp(v.y + oy, 0, 6) } : { 'position.x': clamp(v.x, -6, 6), 'position.z': clamp(v.z, q.z, 6) }, 0); if (q.move) q.move(p);
      },
      end: () => { if (!held) return; held = false; if (S === s && last) q.drop(last); },
    });
  }
  // Three answer plaques: a gentle arc on a wide screen, three steps on a phone.
  function plaques(s, texts, tap, q1) {
    const flat = s.port && q1, { kit } = s, port = s.port && !flat, w = flat ? q1.w : port ? 4.4 : 3.4, h1 = flat ? q1.h : port ? .98 : 1.3, STEP = 1.1, P = [];   // q1 = {w, h, gap}: one row of small ones on a phone as well
    const place = i => (port ? [0, (2 - i) * STEP, -.6 + i * .95] : flat ? [(i - 1) * q1.gap, 0, 1.2] : [(i - 1) * 3.65, 0, 1.1 + Math.abs(i - 1) * .25]);
    texts.forEach((t, i) => {
      const [x, y, z] = place(i), o = kit.prop.plaque({ text: t, w, h: h1 }); if (port && y) s.rise(s.add(kit.prop.tile({ w: 4.7, d: .95, h: y }), 0, 0, z), 60 + i * 80, -3);
      s.add(o, x, y, z); if (!port) o.rotation.y = -(i - 1) * .14; s.rise(o, 600 + i * 130, -3, 900); touchBox(s, o, w, h1 + .15, .5); hover(o, 1.9); s.center('plaque:' + i, o, h1 * .6 + .1); kit.onPick(o, () => tap(i)); P.push({ o, out: false });
    });
    return {
      out: i => P[i].out, outs: () => P.map(q => q.out),
      async press(i, ok, fx) {
        const o = P[i].o, z0 = place(i)[2]; o.userData.glow(2, 120); await s.tween(o, { 'position.z': z0 + .22 }, 180, 'out'); s.sfx((fx || ['plaque_ok', 'plaque_wrong'])[ok ? 0 : 1], { pitch: ok ? s.row * 2 : 0 });
        if (ok) { o.userData.set('ok', 160); s.burst([o.position.x, o.position.y + h1 * .7, z0 + .5], s.pal.glow, 50, { speed: 2.2 }); P.forEach((q, j) => { if (j !== i) q.o.userData.glow(.25, 300); }); return true; }
        o.userData.set('bad', 120); kit.shake(.4); P[i].out = true; await s.wait(560); s.w(o.userData.sink(520)); await s.wait(300); return false;
      },
      async clear() { s.sfx('stone_slide', { vol: .5 }); await Promise.all(P.map((q, j) => (q.out ? null : s.w(q.o.userData.sink(460 + j * 60))))); },
      async deal(l) { P.forEach((q, j) => { q.out = false; q.o.position.set(...place(j)); q.o.visible = true; q.o.userData.set('idle', 0); q.o.userData.glow(1, 0); q.o.userData.setText(l[j]); s.w(q.o.userData.rise(560 + j * 110)); }); await s.wait(950); },
      async reveal(i) { P[i].o.userData.set('ok', 200); P[i].o.userData.glow(2.2, 200); s.sfx('plaque_ok'); await s.wait(1400); },
      // everything a view has to hold: the plaques, and what stands behind them up to `top` at depth `z`
      frame: (top, z) => (port ? [...box(-2.35, 2.35, 0, h1, 1.45), ...box(-1.7, 1.7, 0, top, z)] : [...box(-5.55, 5.55, 0, 1.4, 1.5), ...box(-1.9, 1.9, 0, top, z)]),
    };
  }

  /* A row of answers that is dealt anew every round. q = { name, make(text), place(i, n), box: [w, h, d], dy, tap }. */
  function deck(s, q) {
    let L = [];
    const drop = v => { s.kit.offPick(v.o); return s.w(s.kit.tween(v.o, { 'position.y': v.o.position.y - 4.6 }, 620, 'in')).then(() => { v.o.visible = false; }); };
    return {
      all: () => L, outs: () => L.map(v => v.out), drop,
      lay(texts, wait) {
        L.forEach((_, i) => { delete s.at[q.name + ':' + i]; });
        L = texts.map((t, i) => {
          const o = q.make(t), v = { o, u: o.userData, t, out: false }, [x, y, z, ry] = q.place(i, texts.length); s.add(o, x, y, z, ry); s.rise(o, wait + i * 120, -4.4, 900);
          touchBox(s, o, ...q.box); hover(o, 1.8, () => (v.out ? .25 : 1)); s.center(q.name + ':' + i, o, q.dy); s.kit.onPick(o, () => { if (s.live && !s.busy && !v.out) q.tap(i, v); }); return v;
        });
      },
      only(i) { L.forEach((v, j) => { if (j !== i && !v.out) v.u.glow(.25, 300); }); },
      clear() { s.sfx('stone_sink', { vol: .5 }); L.forEach(v => { if (v.o.visible) drop(v); }); return s.wait(680); },
    };
  }
  const solved = (s, door, tip) => { door.userData.gem(s.row, 1); s.told = true; s.draw(); s.reframe(500); s.tip(tip, 'good', 9000); };
  // on to the next round, or to the end after the third. `set` changes what stands behind the answers
  async function onward(s, D, texts, set) {
    if (s.row === s.plan.rounds.length - 1) { s.solve(); return; }
    await D.clear(); s.row++; s.told = false; if (set) set(s.r()); D.lay(texts(s.r()), 0); s.tip(''); s.draw(); s.reframe(500); await s.wait(1200); s.busy = false; s.recite(false);
  }
  const fires = (s, x, z, k) => { for (const q of [-1, 1]) s.rise(s.add(s.kit.prop.brazier({ s: k }), q * x, 0, z), 100, -1.8); };
  const plinth = (s, w, d, y, z) => { if (y > .05) s.rise(s.add(s.kit.prop.tile({ w, d, h: y }), 0, 0, z), 40, -4); };
  // The shafts of light wash the lettering out, so it is drawn after them, over a soft patch in the colour of its ground.
  function legible(s, u, rgb, a) {
    const f = u.face, T = s.T; if (!f) return; f.renderOrder = 8; f.geometry.computeBoundingBox(); const b = f.geometry.boundingBox, w = b.max.x - b.min.x, h = b.max.y - b.min.y;
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }), d = x.createImageData(128, 64), q = rgb.split(',').map(Number), soft = t => { t = clamp((1 - Math.abs(t)) / .3, 0, 1); return t * t * (3 - 2 * t); };
    for (let i = 0; i < 128 * 64; i++) { d.data[i * 4] = q[0]; d.data[i * 4 + 1] = q[1]; d.data[i * 4 + 2] = q[2]; d.data[i * 4 + 3] = 255 * a * soft((i % 128) / 63.5 - 1) * soft((i >> 7) / 31.5 - 1); } x.putImageData(d, 0, 0);
    const tex = new T.CanvasTexture(c), g = new T.PlaneGeometry(w * 1.04, h * 1.04), m = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), o = new T.Mesh(g, m);
    tex.colorSpace = T.SRGBColorSpace; o.renderOrder = 7; o.raycast = () => {}; o.userData.shared = true; o.position.copy(f.position); o.position.z -= .008; s.owned.push(tex, g, m); f.parent.add(o);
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
    // ------------------------------------------------------------ 比較天平
    scales(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.row.length, gap = port ? (n > 4 ? 1.12 : 1.36) : 1.66, k = port ? (n > 4 ? .92 : 1.08) : 1.2, zP = -.7, zB = port ? 2 : 1.9, HB = .42, X = i => (i - (n - 1) / 2) * gap;
      const door = gemDoor(s, -3.6, n), pans = [], T = {}, slot = Array(n).fill(null), half = X(n - 1) + .62 * k;
      for (let i = 0; i < n; i++) { const o = s.add(kit.prop.pan({}), X(i), 0, zP); o.scale.setScalar(k); s.rise(o, 80 + i * 90, -1.8); hover(o, 1.9); kit.onPick(o, () => tapPan(i)); touchBox(s, o, 1.05, 1.5, .8); s.center('pan:' + i, o, .7 * k); pans.push(o); }
      s.rise(s.add(kit.prop.tile({ w: half * 2 + .3, d: 1.05, h: HB }), 0, 0, zB), 60, -1.2);
      // a hanging sign says which end is which, in English
      const bar = kit.mat('gold'), rod = (w, hh, x, y) => { const g = new s.T.BoxGeometry(w, hh, .07), m = new s.T.Mesh(g, bar); g.userData = {}; m.userData.shared = true; s.owned.push(g); s.add(m, x, y, zP - .85); return m; }, YS = 2.42 * (port ? 1.02 : 1.1);
      rod(half * 2 + .5, .07, 0, YS + .3); for (const q of [-1, 1]) rod(.08, YS + .3, q * (half + .2), (YS + .3) / 2);
      const wS = Math.min(half * .96, 2.3); s.add(kit.plaque(p.attr.least.replace(/ /g, '\u00a0'), wS, .46), -half + wS / 2 - .05, YS, zP - .82); s.add(kit.plaque(p.attr.most.replace(/ /g, '\u00a0'),   /* one line: never wrap */ wS, .46), half - wS / 2 + .05, YS, zP - .82);
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: .8 }), q * (half + (port ? .35 : 1.3)), 0, port ? -2.4 : -1.4), 100, -1.8);
      let sel = null;
      p.names.forEach((w, i) => {
        const o = kit.prop.relicItem({ kind: w }), q = kit.plaque(w, .94, .27); q.position.set(0, -.15, .6); q.rotation.x = -.2; o.add(q);
        s.add(o, X(i), HB, zB); o.scale.setScalar(k); T[w] = { o, home: i, at: -1 }; s.rise(o, 300 + i * 110, -2, 1000);
        touchBox(s, o, .95, .85, .6); hover(o, 1.9, () => (sel === w ? 2.2 : 1)); s.center('item:' + w, o, .3 * k); kit.onPick(o, () => tapItem(w));
        let from = null, held = false;
        kit.onDrag(o, {
          raw: 1, start: v => { from = v ? v.clone() : null; held = false; },
          move: v => {
            if (!s.live || s.busy || !from || !v) return;
            if (!held && v.distanceTo(from) > .4) { held = true; if (sel !== w) choose(w); kit.stage.attach(o); o.userData.lift(0, 80); }
            if (held) { o.position.x += (clamp(v.x, -5, 5) - o.position.x) * .5; o.position.z += (clamp(v.z, zP, zB + .8) - o.position.z) * .5; o.position.y = 1.15; }
          },
          end: () => { if (!held) return; held = false; if (!s.live || s.busy) return; const i2 = Math.round(o.position.x / gap + (n - 1) / 2); if (o.position.z < zB - 1 && i2 >= 0 && i2 < n) put(w, i2); else back(w); },
        });
      });
      const full = () => slot.every(Boolean), sync = () => { s.el.act.disabled = !full(); };
      sync();
      function choose(w) { if (sel) T[sel].o.userData.lift(0, 160), T[sel].o.userData.glow(1, 200); sel = w; s.sfx('ui_tap'); T[w].o.userData.lift(.2, 200); T[w].o.userData.glow(2.2, 200); }
      function drop() { if (sel) { T[sel].o.userData.lift(0, 160); T[sel].o.userData.glow(1, 200); sel = null; } }
      function tapItem(w) {
        if (!s.live || s.busy) return;
        if (sel === w) { drop(); return; }
        if (sel && T[w].at >= 0) { put(sel, T[w].at); return; }
        choose(w);
      }
      function tapPan(i) { if (!s.live || s.busy) return; if (sel) { if (slot[i] === sel) drop(); else put(sel, i); } else if (slot[i]) choose(slot[i]); else { s.sfx('ui_tap'); s.tip('先點一件寶物，再點秤盤。'); } }
      async function fly(w, i) {   // i < 0: back to its place on the bench
        const t = T[w], o = t.o; kit.stage.attach(o); t.at = i; const x = i < 0 ? X(t.home) : X(i), y = i < 0 ? HB : .645 * k, z = i < 0 ? zB : zP;
        await s.w(kit.tween(o, { 'position.y': 1.75 }, 170, 'out')); await s.w(kit.tween(o, { 'position.x': x, 'position.z': z }, 300, 'inOut')); await s.w(kit.tween(o, { 'position.y': y }, 170, 'in')); o.rotation.set(0, 0, 0);
        if (i < 0) { s.sfx('stone_lock', { vol: .3 }); return; }
        pans[i].userData.slot.attach(o); s.sfx('scale_tip', { pitch: i * 2 - n + 1 }); pans[i].userData.settle(1); s.burst([x, y + .05, z + .2], s.pal.gold, 10, { speed: .8, gain: .6 });
      }
      async function put(w, i) {
        s.busy = true; drop(); const was = T[w].at, other = slot[i]; if (was >= 0) slot[was] = null; slot[i] = w; if (other && other !== w) { if (was >= 0) slot[was] = other; } s.sfx('whoosh', { vol: .4 });
        await Promise.all([fly(w, i), other && other !== w ? fly(other, was) : null]);
        s.busy = false; sync(); s.el.lines.querySelectorAll('.is-broken').forEach(e => e.classList.remove('is-broken'));
      }
      async function back(w) { s.busy = true; drop(); if (T[w].at >= 0) slot[T[w].at] = null; await fly(w, -1); s.busy = false; sync(); }
      async function act() {
        if (!s.live || s.busy) return; if (!full()) { s.tip('每個秤盤都要放一件寶物。'); return; } s.busy = true; drop(); s.el.act.disabled = true;
        s.sfx('scale_settle'); pans.forEach(o => o.userData.settle(.7)); await s.wait(650);
        const i = p.clues.findIndex(c => !weighs(c, slot));
        if (i < 0) { s.solve(); return; }
        s.sfx('rune_wrong'); kit.shake(.4); pans.forEach(o => { o.userData.set('bad', 120); o.userData.settle(1.4); });
        const li = s.el.lines.children[i]; if (li) li.classList.add('is-broken');
        await s.wait(480); pans.forEach(o => calm(s, o, 500));
        if (!await s.slip('有一句還不成立（標紅的那句）。再調整看看。')) sync();
      }
      return {
        act,
        view: { dir: [0, port ? .52 : .44, 1], look: [0, 1.1, .3], fov: 36, pts: [...box(-half - .1, half + .1, port ? HB - .3 : -.25, HB + .7 * k, zB + .6), ...box(-half - .2, half + .2, .2, YS + .4, zP - .85)] },
        est: { dir: [-.7, .22, 1], look: [0, .9, .3], fov: 38, pts: box(-1.6, 1.6, .2, 1.9, .4) },
        state: () => ({ slot: slot.slice(), sel }),
        async finale(ok) {
          if (!ok) { p.names.forEach(w => { if (T[w].at < 0) T[w].at = -1; }); await Promise.all(p.row.map((w, i) => (T[w].at === i ? null : fly(w, i)))); }
          // the pans climb into a staircase, least to most
          for (let i = 0; i < n; i++) { pans[i].userData.set('ok', 260); T[p.row[i]].o.userData.glow(2.4, 260); door.userData.gem(i, 1); kit.tween(pans[i], { 'position.y': i * .3 }, 900, 'back'); s.sfx('crystal_ring', { pitch: [0, 2, 4, 7, 9][i], vol: .8 }); s.burst([X(i), 1.5 + i * .3, zP], s.pal.glow, 20); await s.wait(260); }
          await s.wait(1000); s.sfx('stone_slide', { vol: .6 }); [...kit.stage.children].forEach(o => { if (o !== door && o.isObject3D && !o.isSprite && o.userData.kind !== 'brazier') kit.tween(o, { 'position.y': o.position.y - 4.6 }, 1500, 'inOut'); }); await s.wait(500); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 星圖航線
    route(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, Z0 = port ? -.5 : -.4, W = (x, y) => [x - (GW - 1) / 2, y - (GH - 1) / 2 + Z0], tiles = {}, key = (x, y) => x + ',' + y, [sx, sz] = W(p.start.x, p.start.y);
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        const [a, b] = W(x, y), isStart = x === p.start.x && y === p.start.y, o = s.add(kit.prop.gridTile({ state: isStart ? 'start' : 'idle', alt: (x + y) % 2 }), a, 0, b); tiles[key(x, y)] = o; s.rise(o, 60 + (x + (GH - y)) * 55, -1.4, 900); s.center('tile:' + key(x, y), o, .1);
        if (isStart) continue;
        kit.onPick(o, () => tap(x, y)); o.userData.onHover = v => { if (sel !== key(x, y) && s.live && !s.busy) o.userData.set(v ? 'hover' : 'idle', 120); };
      }
      const TOP = .11;
      for (const l in p.land) { const c = p.land[l], [a, b] = W(c.x, c.y), o = s.add(kit.prop.landmark({ kind: l }), a - .06, TOP, b - .12); o.scale.setScalar(.7); s.rise(o, 700, -2, 900); kit.onPick(o, () => tap(c.x, c.y)); }
      const rose = s.add(kit.prop.compassRose({ r: port ? .95 : 1.05 }), port ? -1.55 : -4.35, 0, port ? 3.15 : 1); s.rise(rose, 300, -1);
      const hero = s.add(kit.prop.explorer({}), sx, TOP, sz); hero.rotation.y = Math.PI; hero.scale.setScalar(.62); s.rise(hero, 900, 3.4, 900);
      s.el.act.disabled = true;
      let sel = null;
      function tap(x, y) {
        if (!s.live || s.busy) return; const q = key(x, y); if (sel === q) return;
        if (sel) tiles[sel].userData.set('idle', 150); sel = q; tiles[q].userData.set('goal', 160); tiles[q].userData.press && tiles[q].userData.press(); s.sfx('tile_step'); s.el.act.disabled = false;
      }
      async function act() {
        if (!s.live || s.busy || !sel) return; s.busy = true; s.el.act.disabled = true; const o = tiles[sel];
        if (sel === key(p.goal.x, p.goal.y)) { s.solve(); return; }
        sel = null; o.userData.set('bad', 120); s.sfx('tile_wrong'); kit.shake(.35); hero.userData.glow(.2, 100); await s.wait(700); calm(s, o, 400); hero.userData.glow(1, 400);
        await s.slip('終點不是這一格。從起點開始，一句一句走走看。');
      }
      const X1 = GW / 2, zA = Z0 - GH / 2, zB = Z0 + GH / 2;
      return {
        act,
        view: { dir: [0, port ? 1.7 : 1.5, 1], look: [port ? 0 : -.8, 0, port ? .5 : -.2], fov: port ? 46 : 36, pts: [...box(-X1, X1, 0, .6, zA), ...box(-X1, X1, 0, 0, zB), ...(port ? box(-2.5, 0, 0, 0, 4.1) : [[-5.45, 0, 1.2]])] },
        est: { dir: [.7, .4, 1], look: [sx * .6, .3, sz * .6], fov: 40, pts: box(sx * .6 - 1.7, sx * .6 + 1.7, 0, 1.2, sz * .6) },
        state: () => ({ sel }),
        async finale() {
          if (sel) tiles[sel].userData.set('idle', 200);
          for (let i = 0; i < p.path.length; i++) {
            [...s.el.lines.children].forEach((li, j) => { li.classList.toggle('is-now', j === i); }); s.el.lines.classList.add('is-talking');
            for (const c of p.path[i]) { const [a, b] = W(c.x, c.y), o = tiles[key(c.x, c.y)]; const ms = s.quick ? 90 : 330; hero.userData.walk(a, b, ms); await s.wait(ms * .6); o.userData.set('path', 200); s.sfx('tile_step', { pitch: i * 2 }); await s.wait(ms * .4); }
            await s.wait(220);
          }
          s.el.lines.classList.remove('is-talking'); [...s.el.lines.children].forEach(li => li.classList.remove('is-now'));
          const [a, b] = W(p.goal.x, p.goal.y); tiles[key(p.goal.x, p.goal.y)].userData.set('ok', 200); kit.tween(hero, { 'rotation.y': 0 }, 400); s.sfx('stone_lock'); kit.shake(.2);
          s.shoot({ dir: [a > 0 ? -.45 : .45, .55, 1], look: [a * .8, .7, b], pts: box(a * .8 - 1.7, a * .8 + 1.7, 0, 2, b), fov: 38 }, 1700, { t: .36, b: .92 });
          await s.wait(250); s.sfx('beam_on'); s.burst([a, .4, b], s.pal.glow, 80, { speed: 2.6, up: 1.6 }); await pillar(s, a, b - .1, s.pal.glow, 1000, .15); s.burst([a, 1.6, b], s.pal.gold, 70, { speed: 2.6, life: 1.6 }); await s.wait(500);
        },
      };
    },

    // ------------------------------------------------------------ 時光日晷
    sundial(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, gap = port ? 2.75 : 2.85, X = i => (i - 1) * gap, R = 1.02, z = .3, D = [], door = gemDoor(s, -3.4, 3);
      p.from.forEach((t, i) => {
        const o = s.add(kit.prop.sundial({ r: R }), X(i), 0, z + Math.abs(i - 1) * (port ? 0 : .35), port ? 0 : -(i - 1) * .16); o.userData.setHands(t.h, t.m, 0); o.userData.glow(i ? .35 : 1, 0); s.rise(o, 120 + i * 180, -3.6, 1300); D.push(o); s.objs.push(o.userData.dial);
      });
      if (!port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: .9 }), q * 4.9, 0, -.8), 100, -1.8);
      const arm = i => { let was = -1; D[i].userData.drag({ snap: 5, start: () => s.hush && D[i].userData.glow(1.3, 150), change: ({ h: hh, m }) => { if (hh * 60 + m === was) return; was = hh * 60 + m; s.sfx('dial_tick', { pitch: Math.round(m / 5) % 12 - 4, vol: .7 }); }, end: () => D[i].userData.glow(1.1, 250) }); };
      const viewOf = i => (port ? { dir: [0, .16, 1], look: [X(i), 1.55, z], fov: 38, pts: box(X(i) - 1.32, X(i) + 1.32, .1, 2.85, z) } : { dir: [(i - 1) * -.05, .16, 1], look: [X(i) * .2, 1.45, z], fov: 36, pts: box(-gap - 1.35, gap + 1.35, .1, 2.85, .5) });
      const clock = t => `${t.h}:${String(t.m).padStart(2, '0')}`;
      async function act() {
        if (!s.live || s.busy) return; s.busy = true; s.hush(); const i = s.row, d = p.dials[i], o = D[i], t = o.userData.time(); s.sfx('dial_lock'); await s.wait(280);
        if (t.h % 12 === d.h % 12 && t.m === d.m) {
          o.userData.lock(); o.userData.set('ok'); door.userData.gem(i, 1); s.sfx('rune_right', { pitch: i * 3 }); s.burst([X(i), 1.7, z + .4], s.pal.glow, 50, { speed: 2 });
          if (i === 2) { await s.wait(600); s.solve(); return; }
          await s.wait(500); s.tip(`${d.say}：${d.zh}`, 'good', 5200); s.row = i + 1; s.ctl.view = viewOf(s.row); s.draw(); D[s.row].userData.glow(1.1, 500); arm(s.row); s.reframe(900); s.recite(false); await s.wait(350); s.busy = false; return;
        }
        o.userData.set('bad', 120); s.sfx('rune_wrong'); kit.shake(.4); const r0 = o.rotation.z; kit.tween(o, { 'rotation.z': r0 + .03 }, 80).then(() => kit.tween(o, { 'rotation.z': r0 }, 260, 'back')); await s.wait(520); calm(s, o, 400);
        await s.slip(`你轉到的是 ${clock(t)}，不對。再聽一次。`);
      }
      return {
        act, ready: () => arm(0), view: viewOf(0),
        est: { dir: [.8, .1, 1], look: [0, 1.6, z], fov: 38, pts: box(-1.7, 1.7, .7, 2.7, z) },
        state: () => ({ time: D[s.row].userData.time() }),
        // u = turns clockwise from 12, d = distance from the hub in radii
        point: name => { const [, i, u, d] = name.split(':'); return D[i].userData.dial.localToWorld(new s.T.Vector3(Math.sin(u * Math.PI * 2) * d * R, Math.cos(u * Math.PI * 2) * d * R, .1)); },
        async finale(ok) {
          D.forEach(o => o.userData.lock());
          s.shoot({ dir: [0, .16, 1], look: [0, 1.7, 0], fov: 38, pts: box(-gap - 1, gap + 1, .1, 3, z) }, 1200, { t: .3, b: .92 });
          if (!ok) for (let i = s.row; i < 3; i++) { await s.w(D[i].userData.setHands(p.dials[i].h % 12, p.dials[i].m, 700)); D[i].userData.set('ok'); door.userData.gem(i, 1); s.sfx('dial_lock', { pitch: i * 2 }); }
          D.forEach(o => o.userData.glow(2.4, 500)); for (let i = 0; i < 3; i++) { s.sfx('crystal_ring', { pitch: i * 4 }); s.burst([X(i), 1.7, z + .3], s.pal.glow, 40, { speed: 2.4 }); await s.wait(260); }
          D.forEach((o, i) => kit.tween(o, { 'position.y': -3.4 }, 1700 + i * 90, 'inOut')); s.sfx('stone_slide'); await s.wait(500);
          await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 語序石橋
    bridge(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.chunks.length, TOP = 1.05, st = {}, GAP = .1, D1 = 1.05;
      const pit = canvasPlane(s, 15.4, 13, 24, (x, W, H) => { const g = x.createRadialGradient(W / 2, H / 2, H * .12, W / 2, H / 2, W * .52); g.addColorStop(0, 'rgba(2,2,5,1)'); g.addColorStop(.72, 'rgba(3,3,6,1)'); g.addColorStop(1, 'rgba(4,3,5,.55)'); x.fillStyle = g; x.fillRect(0, 0, W, H); });
      s.add(pit, 0, .08, .6); const deep = kit.glow(s.pal.fog, 9); deep.material.opacity = .18; s.add(deep, 0, .4, -.8);
      p.chunks.forEach((text, i) => { st[i] = { o: kit.prop.stone({ text, d: D1 }), text, done: false }; });
      const wide = p.chunks.reduce((a, _, i) => a + st[i].o.userData.w + GAP, -GAP), k = port ? .9 : Math.min(1, 8.2 / wide), zB = -1.5, PITCH = (D1 + .07) * k, zTop = -3.4;
      // where the stone laid i-th comes to rest: a row read from left to right, or on a phone from top to bottom
      const spot = (i, w) => (port ? [0, zTop + PITCH * (i + .5)] : [-wide * k / 2 + laid.reduce((a, j) => a + (st[j].o.userData.w + GAP) * k, 0) + w * k / 2, zB]);
      const endA = port ? [0, zTop - 1.1] : [-wide * k / 2 - 1.3, zB], endB = port ? [0, zTop + PITCH * n + .8] : [wide * k / 2 + 1.3, zB];
      if (port) { s.add(kit.prop.tile({ w: 6.4, d: 2.1, h: TOP }), 0, 0, zTop - 1.1); s.add(kit.prop.tile({ w: 6.4, d: 5.6, h: TOP - .2 }), 0, 0, zTop + PITCH * n + 2.95); }
      else { for (const e of [endA, endB]) s.add(kit.prop.tile({ w: 2.4, d: 2.2, h: TOP }), e[0], 0, zB); s.add(kit.prop.tile({ w: 13, d: 3.4, h: .4 }), 0, 0, 3.1); }
      const hero = s.add(kit.prop.explorer({}), endA[0] + (port ? 0 : .5), TOP, endA[1] + (port ? .5 : 0)); hero.rotation.y = port ? 0 : Math.PI / 2; hero.scale.setScalar(port ? .8 : .95); s.center('hero', hero);
      for (const q of [-1, 1]) s.add(kit.prop.brazier({ s: .7 }), port ? q * 2.2 : q * (wide * k / 2 + 2.05), TOP, port ? endA[1] - .2 : zB - .7);
      // the loose stones wait on the near bank, packed into as few rows as fit
      const room = port ? 4.9 : 9.4, rows = [[]]; let used = 0;
      p.pool.forEach(i => { const w = st[i].o.userData.w * k + .14; if (used + w > room) { rows.push([]); used = 0; } rows[rows.length - 1].push(i); used += w; });
      const zPool = port ? zTop + PITCH * n + 1.15 : 2.5, yPool = port ? TOP + .3 : 1.1;
      rows.forEach((l, r) => { let x = -l.reduce((a, i) => a + st[i].o.userData.w * k + .14, -.14) / 2; l.forEach(i => { const w = st[i].o.userData.w * k; st[i].home = [x + w / 2, zPool + r * 1.14]; x += w + .14; }); });
      p.pool.forEach((i, j) => {
        const q = st[i], o = q.o; s.add(o, q.home[0], yPool, q.home[1]); o.scale.setScalar(k); o.rotation.x = port ? .12 : .3; hover(o, 1.8); s.center('stone:' + i, o, .02); kit.onPick(o, () => tap(i));
        if (!s.quick) { o.position.y = yPool + 5; s.offs.push(kit.later(250 + j * 150, () => { if (S === s) kit.tween(o, { 'position.y': yPool }, 1000, 'out'); })); }
      });
      const laid = [];
      s.built = () => laid.map(i => p.chunks[i]).join(' ');
      s.hintStone = () => { const o = st[laid.length].o; o.userData.set('goal', 200); s.sfx('stone_rise', { vol: .5 }); s.burst([o.position.x, yPool + .1, o.position.z], s.pal.gold, 24, { speed: 1 }); s.offs.push(kit.later(2600, () => { if (S === s && !s.over && o.userData.state === 'goal') o.userData.set('idle', 400); })); };
      async function lay(i, quick) {
        const q = st[i], [x, z] = spot(laid.length, q.o.userData.w); kit.offPick(q.o); s.sfx('stone_rise', { vol: .6 }); kit.tween(q.o, { 'rotation.x': 0 }, 300);
        await s.w(q.o.userData.place(x, z, s.quick ? 120 : quick ? 420 : 620, TOP)); return [x, z];
      }
      async function tap(i) {
        if (!s.live || s.busy || st[i].done) return; s.busy = true; const q = st[i]; q.o.userData.glow(2, 120);
        const [x, z] = await lay(i);
        if (p.chunks[i] === p.chunks[laid.length]) {
          q.done = true; laid.push(i); q.o.userData.float = 0; q.o.userData.set('path', 200); s.sfx('stone_lock', { pitch: laid.length }); s.sfx('rune_right', { pitch: laid.length * 2, vol: .5 }); kit.shake(.12); s.draw();
          if (laid.length === n) { await s.wait(450); s.solve(); return; }
          s.busy = false; return;
        }
        q.o.userData.set('bad', 100); await s.wait(260); s.sfx('stone_sink'); await s.w(q.o.userData.sink(700)); q.o.userData.set('idle', 0); q.o.position.set(q.home[0], yPool + 5, q.home[1]); q.o.rotation.x = port ? .12 : .3; q.o.visible = true; kit.tween(q.o, { 'position.y': yPool }, 900, 'out'); kit.onPick(q.o, () => tap(i));
        await s.slip(laid.length ? `「${p.chunks[laid[laid.length - 1]]}」後面接這塊不對。` : '第一塊不是這個。想想句子怎麼開頭。');
      }
      const xs = wide * k / 2 + 1.6;
      return {
        view: port ? { dir: [0, 1.15, 1], look: [0, TOP, zTop + PITCH * n * .5 + 1.4], fov: 48, pts: [...box(-2.5, 2.5, TOP, TOP, zTop - .9), [0, TOP + 1, zTop - .7], ...box(-2.5, 2.5, TOP, TOP, zPool + (rows.length - 1) * 1.14 + .6)] }
          : { dir: [0, .62, 1], look: [0, TOP, .4], fov: 36, pts: [...box(-xs, xs, TOP, TOP + .9, zB), ...box(-4.4, 4.4, 1, 1, zPool + (rows.length - 1) * 1.14 + .6)] },
        est: { dir: port ? [.7, .4, 1] : [-.3, .3, 1], look: [endA[0], TOP + .5, endA[1]], fov: 40, pts: box(endA[0] - 1.5, endA[0] + 1.5, TOP - .5, TOP + 1.4, endA[1]) },
        state: () => ({ laid: laid.slice() }),
        async finale(ok) {
          s.shoot(port ? { dir: [0, 1, 1], look: [0, TOP, zTop + PITCH * n / 2], fov: 44, pts: [...box(-1.9, 1.9, TOP, TOP + .6, zTop - .4), ...box(-1.9, 1.9, TOP, TOP, endB[1])] } : { dir: [.08, .5, 1], look: [0, TOP, zB], fov: 36, pts: box(-xs, xs, TOP - .2, TOP + 1.3, zB) }, 1300, { t: .33, b: .92 });
          if (!ok) while (laid.length < n) { const i = laid.length; await lay(i, true); laid.push(i); st[i].o.userData.set('path', 150); st[i].o.userData.float = 0; s.sfx('stone_lock'); }
          for (const i of laid) { st[i].o.userData.set('ok', 160); s.sfx('crystal_ring', { pitch: i * 2, vol: .5 }); await s.wait(130); }
          const chest = s.add(kit.prop.chest(), endB[0] + (port ? .85 : .35), port ? TOP - .2 : TOP, endB[1] + (port ? .75 : 0), port ? 0 : -.5); s.rise(chest, 0, -2, 900);
          if (s.lastSay) await Promise.race([s.w(s.lastSay), s.wait(5000)]);
          const said = s.speak(p.lines[0].en), go = s.quick ? 60 : 420;
          for (const i of laid) { const o = st[i].o; hero.userData.walk(o.position.x, o.position.z, go); await s.wait(go * .7); s.sfx('plate_step'); o.userData.glow(2.6, 120); await s.wait(go * .3); }
          await s.wait(1); hero.userData.walk(endB[0] - (port ? .6 : .75), endB[1] - (port ? .15 : 0), go * 1.4); await s.wait(go * 1.5);
          s.sfx('chest_open'); await s.w(chest.userData.open(900)); s.burst([chest.position.x, TOP + .9, chest.position.z], s.pal.gold, 110, { speed: 3, up: 2, life: 1.6 });
          await Promise.race([s.w(said), s.wait(6000)]); await s.wait(200);
        },
      };
    },

    // ------------------------------------------------------------ 真言面具
    masks(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, SW = port ? 2.34 : 2.6, sx = port ? 1.24 : 3.5, zS = -1.1, zM = -1.75, MY = port ? 3.62 : 2.75, mg = port ? 1.5 : 1.58, mk = port ? .98 : 1.08, M = [], SZ = { jar: 1.08, miniLantern: 1.08, scroll: port ? .84 : .92, shield: .8 };
      const wall = s.add(kit.prop.tile({ w: port ? 4.9 : 5, d: .4, h: port ? 4.75 : 4.1 }), 0, 0, zM - .35); s.rise(wall, 0, -5, 1100);
      const moods = shuffle(['calm', 'stern', 'laugh', 'sly'], s.rng);
      for (let i = 0; i < 3; i++) {
        const o = s.add(kit.prop.mask({ mood: moods[i] }), (i - 1) * mg, MY, zM + .1), q = kit.plaque('ABC'[i], .44, .36); q.position.set(0, -.98, .3); o.add(q); o.scale.setScalar(mk); s.rise(o, 500 + i * 160, 4, 1100);
        touchBox(s, o, 1.4, 1.9, .5); o.children[o.children.length - 1].position.y = 0; hover(o, 1.8, () => (sel === i ? 2 : 1)); kit.onPick(o, () => choose(i)); s.center('mask:' + i, o, 0); M.push(o);
      }
      const seat = {}, tw = port ? 1.7 : 2.2, zT = port ? 1.5 : 1.2;
      for (const [q, x] of [['left', -sx], ['right', sx]]) { const o = s.add(kit.prop.shelf({ w: SW, rows: 2 }), x, 0, zS); s.rise(o, 100, -2.8, 1000); seat[q] = (r, i, n) => { const v = o.userData.slot(1 - r, i, n); return [x + v.x, v.y, zS + v.z]; }; }
      const table = s.add(kit.prop.table({ w: tw, d: .85 }), 0, 0, zT); s.rise(table, 160, -1.4); seat.table = (r, i, n) => { const v = table.userData.slot(i, n); return [v.x, v.y, zT + v.z]; };
      // two on each side of the table, near the front
      s.add(kit.prop.rug({ w: port ? 4.7 : 6, d: 1.9 }), 0, .03, zT + .2);
      seat.rug = (r, i, n) => { const a = Math.ceil(n / 2), l = i < a, j = l ? i : i - a, m = l ? a : n - a, x0 = tw / 2 + (port ? .42 : .55), step = port ? .72 : .85; return [(l ? -1 : 1) * (x0 + (l ? m - 1 - j : j) * step), .06, zT + .5]; };
      p.items.forEach((t, j) => { const o = s.add(kit.prop[t.kind]({ color: t.color, s: SZ[t.kind] }), ...seat[t.place](t.row, t.i, t.n)); s.rise(o, 380 + j * 45, 4.5, 900); });
      if (!port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: .85 }), q * 5.1, 0, .4), 100, -1.8);
      let sel = -1; s.el.act.disabled = true; const line = i => s.el.lines.children[i + 1];
      const quiet = () => M.forEach(o => { o.userData.speak(false); o.userData.glow(1, 200); });
      function choose(i) {
        if (!s.live || s.busy) return; quiet(); sel = i; s.el.act.disabled = false; M[i].userData.speak(true); M[i].userData.glow(2, 200); s.sfx('mask_speak', { pitch: [0, -4, 4][i] });
        [...s.el.lines.children].forEach((li, j) => li.classList.toggle('is-now', j === i + 1)); s.el.lines.classList.add('is-talking'); s.offs.push(kit.later(1500, () => { if (S === s && sel === i) M[i].userData.speak(false); }));
      }
      s.pickMask = choose;
      async function act() {
        if (!s.live || s.busy || sel < 0) return; s.busy = true; s.el.act.disabled = true; const i = sel, r = p.rounds[s.row], o = M[i]; sel = -1; quiet(); s.el.lines.classList.remove('is-talking');
        const z0 = o.position.z; kit.tween(o, { 'position.z': z0 + .55 }, 260, 'out'); await s.wait(420);
        if (i === r.answer) { s.solve(); return; }
        s.sfx('mask_false'); o.userData.set('bad', 120); kit.shake(.4); if (line(i)) line(i).classList.add('is-broken'); await s.wait(700); kit.tween(o, { 'position.z': z0 }, 300, 'in'); calm(s, o, 400);
        const last = await s.slip(`${'ABC'[i]} 說的其實是${p.mode === 'truth' ? '假' : '真'}話。面具換了新的說法，再看一次房間。`);
        if (last) return; s.row = Math.min(s.row + 1, 2); s.draw(); s.reframe(400); M.forEach((m, j) => s.offs.push(kit.later(j * 160, () => { if (S !== s || s.over) return; m.userData.speak(true); s.sfx('mask_speak', { pitch: [0, -4, 4][j], vol: .5 }); s.offs.push(kit.later(500, () => { if (S === s) m.userData.speak(false); })); })));
      }
      const xw = port ? 2.42 : sx + SW / 2;
      return {
        act, get answer() { return `${'ABC'[p.rounds[s.row].answer]} ${p.mode === 'truth' ? '說的是真話' : '在說謊'}`; },
        view: { dir: [0, port ? .3 : .22, 1], look: [0, 2, -.4], fov: 38, pts: [...box(-xw, xw, .1, port ? 2.6 : 2.5, zS), ...box(-mg - .7, mg + .7, MY - 1.1, MY + 1.22, zM), ...box(-(port ? 2.2 : 3), port ? 2.2 : 3, 0, .3, zT + .75)] },
        est: { dir: [.5, -.05, 1], look: [0, MY - .1, zM], fov: 38, pts: box(-1.9, 1.9, MY - 1.1, MY + 1, zM) },
        state: () => ({ sel, answer: p.rounds[s.row].answer }),
        async finale(ok) {
          const r = p.rounds[s.row], o = M[r.answer]; quiet(); if (line(r.answer)) line(r.answer).classList.add('is-now'); s.el.lines.classList.add('is-talking');
          s.shoot({ dir: [(r.answer - 1) * -.2, .02, 1], look: [(r.answer - 1) * mg, MY - .1, zM], pts: box((r.answer - 1) * mg - 1.2, (r.answer - 1) * mg + 1.2, MY - 1.3, MY + 1.2, zM), fov: 38 }, 1100, { t: .36, b: .9 });
          kit.tween(o, { 'position.z': zM + .6 }, 400, 'out'); await s.wait(500); o.userData.speak(true); o.userData.set('ok', 200); s.sfx('mask_true'); kit.shake(.25); s.burst([o.position.x, MY, zM + .9], s.pal.glow, 90, { speed: 3 }); await s.wait(1100); o.userData.speak(false);
          M.forEach((m, i) => { if (i !== r.answer) m.userData.glow(0, 500); });
          s.sfx('stone_slide'); s.shoot({ dir: [0, .14, 1], look: [0, 2.1, -1.4], fov: 38, pts: box(-2.6, 2.6, .2, 4.4, zM) }, 1700, { t: .3, b: .92 }); const lightUp = pillar(s, 0, zM - .9, s.pal.glow, 1800, .1);
          kit.shake(.35); [wall, ...M].forEach(m => kit.tween(m, { 'position.y': m.position.y - 5.4 }, 1900, 'inOut')); await lightUp; s.burst([0, 2, zM - .4], s.pal.gold, 100, { speed: 3.2, life: 1.7 }); await s.wait(500);
        },
      };
    },

    // ------------------------------------------------------------ 回音古鐘
    bells(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.words.length, k = port ? .94 : 1, H2 = 2.35, B = {}, door = gemDoor(s, port ? -4.2 : -3.8, 5), TONE = ['bell_low', 'bell_mid', 'bell_high'];
      const pos = i => (port ? (i < n - 2 ? [n > 3 ? (i - .5) * 2.36 : 0, H2, -1.35] : [(i - (n - 2) - .5) * 2.36, 0, .9]) : [(i - (n - 1) / 2) * 2.5, 0, .2 + Math.abs(i - (n - 1) / 2) * .16]);
      if (port) s.rise(s.add(kit.prop.tile({ w: 5, d: 1.6, h: H2 }), 0, 0, -1.4), 40, -2.6);
      p.words.forEach((w, i) => {
        const o = s.add(kit.prop.bell({ text: w }), ...pos(i)); o.scale.setScalar(k); if (!port) o.rotation.y = -(i - (n - 1) / 2) * .07; s.rise(o, 160 + i * 160, -5.4, 1300); touchBox(s, o, 2.1, 2.5, .7); hover(o, 1.9); s.center('bell:' + w, o, 1.3 * k); kit.onPick(o, () => tap(w)); B[w] = { o, tone: TONE[Math.round(i / Math.max(1, n - 1) * 2)], pitch: n > 3 ? [0, -2, 2, 0][i] : 0 };
      });
      if (!port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: .9 }), q * (n * 1.25 + .7), 0, -.9), 100, -1.8);
      s.word = () => p.calls[s.row];
      const zhOf = w => p.lines.find(l => l.en === w).zh;
      async function tap(w) {
        if (!s.live || s.busy) return; s.busy = true; s.hush(); const q = B[w], want = p.calls[s.row], good = w === want; q.o.userData.ring(good ? 1 : .6); s.sfx(good ? q.tone : 'bell_wrong', { pitch: q.pitch });
        if (good) {
          q.o.userData.set('ok', 160); door.userData.gem(s.row, 1); s.burst([q.o.position.x, q.o.position.y + 1.4, q.o.position.z + .5], s.pal.glow, 40, { speed: 2.2 }); s.tip(`${w}：${zhOf(w)}`, 'good', 5200); await s.wait(1150); q.o.userData.set('idle', 400);
          if (s.row === 4) { s.solve(); return; }
          s.row++; s.draw(); s.busy = false; s.recite(false); return;
        }
        q.o.userData.set('bad', 120); kit.shake(.35); await s.wait(700); calm(s, q.o, 400);
        if (await s.slip(`你敲的是 ${w}（${zhOf(w)}）。再聽一次，仔細分辨。`)) return;
        await Promise.race([s.w(s.lastSay), s.wait(4000)]); if (!s.busy && s.live) s.recite(false);
      }
      const ex = port ? 2.36 : (n - 1) / 2 * 2.5 + 1.2;
      return {
        view: { dir: [0, port ? .16 : .13, 1], look: [0, port ? 2.4 : 1.4, 0], fov: 38, pts: port ? [...box(-ex, ex, H2, H2 + 2.75 * k, -1.35), ...box(-ex, ex, .05, 2.6, .9)] : box(-ex, ex, .05, 2.85, .4) },
        est: { dir: [-.6, -.02, 1], look: [0, 1.6, .3], fov: 38, pts: box(-1.7, 1.7, .5, 2.9, .3) },
        state: () => ({ word: p.calls[s.row] }),
        async finale(ok) {
          for (let i = 0; i < 5; i++) door.userData.gem(i, 1);
          if (!ok) { const q = B[p.calls[s.row]]; q.o.userData.set('ok', 200); q.o.userData.ring(1); s.sfx(q.tone); await s.wait(900); }
          for (const w of p.words) { const q = B[w]; q.o.userData.ring(1.1); q.o.userData.glow(2.4, 200); s.sfx(q.tone, { pitch: q.pitch, vol: .8 }); s.burst([q.o.position.x, q.o.position.y + 1.4, q.o.position.z + .5], s.pal.glow, 26); await s.wait(260); }
          await s.wait(700); [...s.kit.stage.children].forEach(o => { if (o !== door && (o.userData.kind === 'bell' || o.userData.kind === 'tile')) kit.tween(o, { 'position.y': o.position.y - 6 }, 1900, 'inOut'); }); s.sfx('stone_slide'); await s.wait(700);
          await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 時之轉輪
    wheels(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, k = port ? 1.1 : 1.35, H = port ? 1.3 : .75, z = .5, door = gemDoor(s, -3.5, 3), o = kit.prop.drum({ texts: p.rounds[0].forms }), u = o.userData, Y = H + u.faceY * k;
      s.rise(s.add(kit.prop.tile({ w: 5.1 * k, d: 2, h: H }), 0, 0, z), 40, -2); s.add(o, 0, H, z); o.scale.setScalar(k); u.setFace(p.rounds[0].from, 0); s.rise(o, 200, -4, 1300); s.center('drum', o, u.faceY * k); hover(o, 1.4);
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .8 : 1 }), q * (port ? 2.2 : 4.6), 0, port ? -1.9 : -.7), 100, -1.8);
      const arm = () => { s.el.act.disabled = false; u.drag({ change: () => s.sfx('drum_spin', { vol: .7 }) }); };
      s.el.act.disabled = true;
      async function act() {
        if (!s.live || s.busy) return; s.busy = true; s.hush(); kit.offDrag(o); s.el.act.disabled = true; const r = p.rounds[s.row], i = u.face();
        s.sfx('drum_lock'); await s.w(u.lock());
        if (i === r.a) {
          u.set('ok', 200); door.userData.gem(s.row, 1); s.sfx('rune_right', { pitch: s.row * 3 }); s.burst([0, Y, z + 1.1], s.pal.glow, 50, { speed: 2.2 }); s.told = true; s.draw(); s.reframe(500); s.tip(r.why, 'good', 9000);
          await hear(s, r.full, 2400);
          if (s.row === 2) { s.solve(); return; }
          s.row++; s.told = false; s.tip(''); s.draw(); s.reframe(500); u.set('idle', 300); await s.w(u.unlock());
          const n = p.rounds[s.row]; s.sfx('drum_spin'); await s.w(u.setFace(u.face() + 2, 300)); u.setTexts(n.forms); await s.w(u.setFace(n.from, 420)); arm(); s.busy = false; return;
        }
        u.set('bad', 120); s.sfx('rune_wrong'); kit.shake(.4); await s.wait(620); calm(s, o, 400); await s.w(u.unlock());
        if (!await s.slip(`「${r.forms[i]}」放不進這一句。找找句子裡的時間線索。`)) arm();
      }
      const hw = 2.25 * k;
      return {
        act, ready: arm, view: { dir: [0, .16, 1], look: [0, Y, z], fov: 38, pts: box(-hw, hw, port ? H - .2 : .1, Y + 1.0 * k, z + .7) },
        est: { dir: [.75, .12, 1], look: [0, Y, z], fov: 38, pts: box(-1.7, 1.7, H, Y + .9 * k, z) },
        state: () => ({ face: u.face(), want: p.rounds[s.row].a }),
        async finale(ok) {
          if (!ok) { const r = p.rounds[s.row]; if (u.locked()) await s.w(u.unlock()); await s.w(u.setFace(r.a, 700)); s.sfx('drum_lock'); await s.w(u.lock()); u.set('ok', 200); await s.wait(900); }
          for (let i = 0; i < 3; i++) { door.userData.gem(i, 1); s.sfx('crystal_ring', { pitch: i * 4 }); s.burst([(i - 1) * 1.4 * k, Y, z + .9], s.pal.glow, 30); await s.wait(180); }
          await clearAway(s, door); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 商人算珠
    abacus(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, H = port ? 1.5 : .9, z = .4, D = {};
      s.rise(s.add(kit.prop.tile({ w: port ? 5 : 6.4, d: 1.9, h: H }), 0, 0, z), 40, -2.4);
      if (!port) { const g = [['vase', -4.1], ['coin', 4.1]]; g.forEach(([a, x], i) => { const d = s.add(kit.prop.pedestal({ h: 1, r: .55 }), x, 0, .1), t = s.add(kit.prop.relicItem({ kind: a }), x, 1, .1); t.scale.setScalar(1.5); s.rise(d, 120, -2); s.rise(t, 200 + i * 90, -3); }); }
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .8 : 1 }), q * (port ? 2.1 : 3.1), 0, -1.9), 100, -1.8);
      function make(i, wait) {   // one row of number wheels per number: how many wheels there are is part of the question
        const r = p.rounds[i], n = r.digits.length, pre = r.fmt === 'price', wide = .68 * n + .8 + (pre ? 1.1 : 0), k = Math.min((port ? 4.75 : 5.6) / wide, port ? 1.45 : 1.5), o = kit.prop.digitDial({ digits: n, dot: r.dot, pre: pre ? '$' : '' }), x = pre ? .45 * k : 0;
        s.add(o, x, H, z); o.scale.setScalar(k); s.rise(o, wait, 6.5, 1100); hover(o, 1.4); Object.assign(D, { o, u: o.userData, n, k, x, r, wide: wide * k }); s.center('dials', o, o.userData.faceY * k);
      }
      make(0, 260);
      const arm = () => { s.el.act.disabled = false; D.u.drag({ change: (i, d, dir) => s.sfx(dir > 0 ? 'dial_up' : 'dial_down', { pitch: d - 4, vol: .8 }) }); };
      const read = v => (D.r.dot ? v.slice(0, D.r.dot) + '.' + v.slice(D.r.dot) : v);
      s.el.act.disabled = true;
      async function act() {
        if (!s.live || s.busy) return; s.busy = true; s.hush(); D.u.lock(); s.el.act.disabled = true; const r = D.r, v = D.u.value(); s.sfx('dial_lock'); await s.wait(300);
        if (v === r.digits) {
          D.u.set('ok', 200); s.sfx('rune_right', { pitch: s.row * 3 }); s.burst([D.x, H + D.k, z + 1], s.pal.gold, 60, { speed: 2.2 }); s.tip(`${r.say}：${read(v)}`, 'good', 7000); await s.wait(1700);
          if (s.row === 2) { s.solve(); return; }
          const old = D.o; s.sfx('stone_slide', { vol: .5 }); await s.tween(old, { 'position.y': H - 3.4 }, 700, 'in'); old.visible = false;
          s.row++; make(s.row, 0); s.draw(); s.reframe(400); await s.wait(1050); s.busy = false; arm(); s.recite(false); return;
        }
        D.u.set('bad', 120); s.sfx('rune_wrong'); kit.shake(.4); await s.wait(520); calm(s, D.o, 400);
        if (await s.slip(`你排的是 ${read(v)}，不對。再聽一次。`)) return;
        arm(); await Promise.race([s.w(s.lastSay), s.wait(4000)]); if (!s.busy && s.live) s.recite(false);
      }
      const hw = port ? 2.5 : 3.4;
      return {
        act, ready: arm, view: { dir: [0, .16, 1], look: [0, H + 1.1, z], fov: 38, pts: box(-hw, hw, port ? H - .2 : 0, H + (port ? 2.3 : 2.4), z + .6) },
        est: { dir: [-.7, .14, 1], look: [0, H + 1, z], fov: 38, pts: box(-1.9, 1.9, H, H + 2.1, z) },
        state: () => ({ value: D.u.value(), want: D.r.digits }),
        // d:<wheel>:<1 = its upper half, -1 = its lower half>
        point: name => { const [, i, dir] = name.split(':'); return D.o.localToWorld(new s.T.Vector3((+i - (D.n - 1) / 2) * .68, D.u.faceY + dir * .27, .54)); },
        async finale(ok) {
          if (!ok) { D.u.set('idle', 0); s.sfx('dial_up'); await s.w(D.u.setValue(D.r.digits, 900)); D.u.set('ok', 200); s.sfx('dial_lock'); await s.wait(1000); }
          s.sfx('stone_slide', { vol: .5 }); await s.tween(D.o, { 'position.y': H - 3.4 }, 800, 'in'); D.o.visible = false;
          const c = s.add(kit.prop.chest(), 0, H, z); c.scale.setScalar(1.5); s.rise(c, 0, -2.6, 1000); s.shoot({ dir: [.18, .3, 1], look: [0, H + .8, z], pts: box(-1.9, 1.9, H - .2, H + 2.4, z), fov: 38 }, 1500, { t: .38, b: .92 }); await s.wait(1200);
          s.sfx('chest_open'); await s.w(c.userData.open(1000)); s.burst([0, H + 1.1, z], s.pal.gold, 140, { speed: 3.2, up: 2.2, life: 1.8 }); kit.shake(.2); await s.wait(700);
        },
      };
    },

    // ------------------------------------------------------------ 分類之甕
    urns(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.urns.length, k = port ? (n > 2 ? .92 : 1.1) : 1.2, gap = port ? (n > 2 ? 1.72 : 2.3) : 3, zU = port ? -1.1 : -.9, X = i => (i - (n - 1) / 2) * gap, U = [], T = [], door = gemDoor(s, -3.7, 6);
      p.urns.forEach((w, i) => { const o = s.add(kit.prop.urn({ label: w, color: ['blue', 'red', 'green'][i], s: k }), X(i), 0, zU); s.rise(o, 120 + i * 140, -3, 1100); hover(o, 1.8); kit.onPick(o, () => tapUrn(i)); s.center('urn:' + i, o, .75 * k); U.push(o); });
      if (!port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: 1 }), q * 5, 0, -1.2), 100, -1.8);
      // six tiles, all cut to the size the longest phrase of this set needs
      const long = Math.max(...p.tiles.map(t => t.w.length)), two = long > 14, W = port ? 2.42 : two ? 3 : 2.3, ks = two ? (port ? 1.3 : 1.45) : 1.2, cols = port ? 2 : 3, z0 = port ? 1 : 1.4, dz = 1.4;
      const letter = t => (x, W2, H2) => {
        const font = (kit.colors && getComputedStyle(document.documentElement).getPropertyValue('--pz-tile')) || 'Georgia,"Palatino Linotype",serif', ws = t.split(' '), at = q => { x.font = `700 ${q}px ${font}`; const o = ['']; ws.forEach(w => { const m = (o[o.length - 1] + ' ' + w).trim(); if (x.measureText(m).width > W2 * .95 && o[o.length - 1]) o.push(w); else o[o.length - 1] = m; }); return o; };
        let q = H2 * (two ? .44 : .66), l = at(q); while (q > 10 && (l.length > (two ? 2 : 1) || l.length * q * 1.12 > H2 || l.some(v => x.measureText(v).width > W2 * .96))) { q -= 1.5; l = at(q); }
        x.textAlign = 'center'; x.textBaseline = 'middle'; l.forEach((v, i) => { const y = H2 / 2 + (i - (l.length - 1) / 2) * q * 1.12; x.fillStyle = 'rgba(16,8,4,.85)'; x.fillText(v, W2 / 2 + q * .035, y + q * .05); x.fillStyle = '#fff0cc'; x.fillText(v, W2 / 2, y); });
      };
      let sel = -1, left = 6;
      p.tiles.forEach((t, i) => {
        const o = new s.T.Group(), c = kit.prop.wordTile({ text: '', w: W / ks }), home = [(i % cols - (cols - 1) / 2) * (W + .16), 0, z0 + Math.floor(i / cols) * dz]; c.scale.setScalar(ks); c.userData.face.userData.redraw(letter(t.w)); o.add(c); o.userData.set = c.userData.set; o.userData.glow = c.userData.glow;
        s.add(o, ...home); T.push({ o, c, home, in: false }); s.rise(o, 1350 + i * 90, 6.5, 900); touchBox(s, o, W, .7, .4); hover(o, 1.8, () => (sel === i ? 2.1 : 1)); s.center('tile:' + i, o, .35); kit.onPick(o, () => choose(i));
        const cv = new s.T.Vector2(), ray = new s.T.Raycaster(), pl = new s.T.Plane(new s.T.Vector3(0, 1, 0), -1.1), v = new s.T.Vector3(); let from = null, held = false, last = null;
        const xy = e => { const r = s.o.hostEl.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
        kit.onDrag(o, {
          raw: 1, start: () => { from = null; held = false; last = null; },
          move: (_, e) => {
            if (!s.live || s.busy || !e) return; const q = xy(e); if (!from) { from = q; return; }
            if (!held && Math.hypot(q.x - from.x, q.y - from.y) > 9) { held = true; if (sel !== i) choose(i); }
            if (!held) return; last = q; ray.setFromCamera(cv.set(q.x / q.w * 2 - 1, 1 - q.y / q.h * 2), kit.camera); if (ray.ray.intersectPlane(pl, v)) o.position.set(clamp(v.x, -6, 6), .85, clamp(v.z, zU - .3, 6));
          },
          end: () => {
            if (!held) return; held = false; if (!s.live || s.busy) return;
            const at = U.map(b => kit.toScreen(b.localToWorld(new s.T.Vector3(0, .75 * k, 0)))), foot = kit.toScreen(new s.T.Vector3(0, 0, zU + 1)).y, j = at.reduce((m, a, q) => (Math.abs(a.x - last.x) < Math.abs(at[m].x - last.x) ? q : m), 0);
            if (last.y < foot && Math.abs(at[j].x - last.x) < (n > 1 ? Math.abs(at[1].x - at[0].x) * .6 : 99)) put(i, j); else { drop(); s.w(home3(i, 300)); }
          },
        });
      });
      const home3 = (i, ms) => kit.tween(T[i].o, { 'position.x': T[i].home[0], 'position.y': 0, 'position.z': T[i].home[2] }, ms, 'back');
      s.picked = () => (sel >= 0 ? p.tiles[sel].w : '');
      function drop() { if (sel >= 0) { T[sel].o.userData.glow(1, 200); sel = -1; s.draw(); } }
      function choose(i) {
        if (!s.live || s.busy || T[i].in) return; const was = sel; s.sfx('ui_tap'); if (was >= 0) { drop(); home3(was, 220); if (was === i) return; }
        sel = i; T[i].o.userData.glow(2.1, 200); kit.tween(T[i].o, { 'position.y': .32 }, 200, 'out'); s.draw();
      }
      function tapUrn(j) { if (!s.live || s.busy) return; if (sel < 0) { s.sfx('ui_tap'); s.tip('先點一塊陶片，再點甕。'); return; } put(sel, j); }
      async function put(i, j) {
        s.busy = true; const t = T[i], w = p.tiles[i]; T[i].o.userData.glow(1, 200); sel = -1; s.sfx('whoosh', { vol: .4 }); await s.w(U[j].userData.drop(t.o, 640)); s.sfx('urn_drop'); await s.wait(140);
        if (w.u === j) { t.in = true; kit.offPick(t.o); kit.offDrag(t.o); door.userData.gem(6 - left, 1); left--; U[j].userData.set('ok', 160); s.sfx('urn_ok', { pitch: 5 - left }); s.draw(); await s.wait(350); U[j].userData.set('idle', 400); if (!left) { s.solve(); return; } s.busy = false; return; }
        U[j].userData.set('bad', 120); s.sfx('urn_wrong'); kit.shake(.35); s.draw(); await s.w(U[j].userData.spit(t.o, { x: t.home[0], z: t.home[2] }, 700)); calm(s, U[j], 400);
        const said = /___/.test(w.w) ? w.w.replace(/___/, p.urns[j].replace(/^-/, '')) : `${p.urns[j]} ＋ ${w.w}`;
        await s.slip(`「${said}」不對，甕把它吐出來了。`);
      }
      const hw = Math.max((cols - 1) / 2 * (W + .16) + W / 2, X(n - 1) + .95 * k), zF = z0 + (6 / cols - 1) * dz;
      return {
        view: { dir: [0, port ? .72 : .5, 1], look: [0, .8, .6], fov: 38, pts: [...box(-hw, hw, 0, 1.75 * k, zU), ...box(-hw, hw, 0, .5, zF + .3)] },
        est: { dir: [.6, .16, 1], look: [0, 1, zU], fov: 38, pts: box(-1.9, 1.9, .1, 2.1, zU) },
        state: () => ({ sel, left, in: T.map(t => t.in) }),
        async finale(ok) {
          if (!ok) for (let i = 0; i < 6; i++) { const t = T[i]; if (t.in) continue; t.in = true; door.userData.gem(6 - left, 1); left--; s.sfx('urn_drop', { pitch: 6 - left }); s.w(U[p.tiles[i].u].userData.drop(t.o, 560)); await s.wait(330); }
          await s.wait(500);
          for (let i = 0; i < n; i++) { U[i].userData.set('ok', 160); U[i].userData.glow(2.4, 200); s.sfx('crystal_ring', { pitch: i * 4 }); s.burst([X(i), 1.6 * k, zU], s.pal.glow, 70, { speed: 1.6, up: 3, life: 1.5 }); await s.wait(260); }
          await s.wait(500); await clearAway(s, door); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 結繩記事
    knots(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, w = port ? 3 : 3.3, z = -.7, LIFT = port ? 2.05 : 0, xa = port ? -.62 : -3.4, door = gemDoor(s, -3.9, 3), A = kit.prop.post({ text: p.rounds[0].a + '…', side: 'left', w }), B = kit.prop.post({ text: '…' + p.rounds[0].b, side: 'right', w });
      // on a phone the first half stands on a tall pillar above the second, so the sentence reads downwards
      if (port) s.rise(s.add(kit.prop.tile({ w: 1.12, d: .56, h: LIFT }), xa - .03, 0, z - .2), 40, -3);
      s.rise(s.add(A, xa, LIFT, z), 160, port ? -5 : -3.4, 1200); s.rise(s.add(B, -xa, 0, z), 300, -3.4, 1200);
      if (port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: .7 }), q * 2.3, 0, -2.3), 100, -1.8);
      let C = {}, rope = null;
      const place = i => (port ? [(i % 2 - .5) * 2.36, 0, 1.05 + Math.floor(i / 2) * 1.75] : [(i - 1.5) * 2.45, 0, 1.9]);
      function lay(d) { C = {}; p.rounds[s.row].cords.forEach((c, i) => { const o = kit.prop.cord({ color: c.color, text: c.w, w: 1.4 }); s.add(o, ...place(i)); s.rise(o, d + i * 110, 5, 900); touchBox(s, o, port ? 2.3 : 2.35, .7, .4); hover(o, 1.9); s.center('cord:' + c.w, o, .35); kit.onPick(o, () => tap(c.w)); C[c.w] = o; }); }
      lay(500);
      const gone = o => { kit.offPick(o); o.visible = false; };
      async function tap(c) {
        if (!s.live || s.busy || !C[c]) return; s.busy = true; const o = C[c], r = p.rounds[s.row], ok = c === r.conj; kit.offPick(o); s.sfx('cord_tie');
        rope = await s.w(o.userData.tie(A, B, 760)); C[c] = null;
        if (ok) {
          rope.userData.set('ok', 200); [A, B].forEach(q => q.userData.set('ok', 260)); door.userData.gem(s.row, 1); s.sfx('rune_right', { pitch: s.row * 3 }); s.told = true; s.draw(); s.reframe(500); s.tip('結打好了，聽聽整句話。', 'good', 9000);
          Object.values(C).forEach(q => { if (q) { kit.offPick(q); kit.tween(q, { 'position.y': -1.4 }, 700, 'in').then(() => { q.visible = false; }); } });
          await hear(s, r.full, 2000);
          if (s.row === 2) { s.solve(); return; }
          const old = rope; rope = null; s.sfx('whoosh', { vol: .4 }); await s.tween(old, { 'position.y': 6 }, 600, 'in'); old.visible = false;
          s.row++; s.told = false; const n = p.rounds[s.row]; [A, B].forEach(q => { q.userData.set('idle', 300); q.userData.glow(0, 220); }); await s.wait(260); A.userData.setText(n.a + '…'); B.userData.setText('…' + n.b); [A, B].forEach(q => q.userData.glow(1, 400)); s.tip(''); s.draw(); s.reframe(500); lay(60); await s.wait(1250); s.busy = false; return;
        }
        [A, B].forEach(q => q.userData.set('bad', 120)); await s.wait(420); s.sfx('cord_snap'); await s.w(rope.userData.snap(620)); gone(rope); gone(o); [A, B].forEach(q => calm(s, q, 400));
        await s.slip(`用「${c}」接起來，意思不通。繩子斷了。`);
      }
      const hw = port ? 2.42 : 5.15, top = LIFT + 2.5;
      return {
        view: { dir: [0, port ? .3 : .24, 1], look: [0, 1.4, 0], fov: 38, pts: [...box(-hw, hw, .3, top, z + .3), ...box(port ? -2.3 : -4.9, port ? 2.3 : 4.9, 0, .5, port ? 3.1 : 2.3)] },
        est: { dir: [-.55, .1, 1], look: [xa * .7, LIFT + 1.3, z], fov: 38, pts: box(xa * .7 - 1.8, xa * .7 + 1.8, LIFT + .4, LIFT + 2.4, z) },
        state: () => ({ want: p.rounds[s.row].conj, left: Object.keys(C).filter(c => C[c]) }),
        async finale(ok) {
          if (!ok) { const r = p.rounds[s.row], o = C[r.conj]; if (o) { s.sfx('cord_tie'); rope = await s.w(o.userData.tie(A, B, 760)); C[r.conj] = null; rope.userData.set('ok', 200); await s.wait(1200); } }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1);
          if (rope) { s.sfx('crystal_ring'); s.burst(rope.localToWorld(rope.userData.mid()), s.pal.glow, 70, { speed: 2.4 }); } [A, B].forEach(q => q.userData.glow(2.4, 300)); await s.wait(700);
          await clearAway(s, door, 6.4); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 神諭問答
    oracle(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, w = port ? 4.3 : 3.3, h1 = port ? .94 : 1.3, STEP = 1.08, zH = port ? -2.7 : -2.9, yH = port ? 2.75 : .9, kh = port ? .86 : 1, head = kit.prop.oracleHead(), P = [];
      s.rise(s.add(kit.prop.tile({ w: port ? 4.4 : 5, d: 2, h: yH }), 0, 0, zH), 40, -3); s.add(head, 0, yH, zH); head.scale.setScalar(kh); s.rise(head, 140, -6.5, 1500);
      const place = i => (port ? [0, (2 - i) * STEP, -.6 + i * .95] : [(i - 1) * 3.55, 0, 1.1 + Math.abs(i - 1) * .25]);
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .8 : 1.1 }), q * (port ? 2.4 : 3.6), 0, port ? -1.9 : -2), 100, -1.8);
      p.rounds[0].says.forEach((t, i) => {
        const [x, y, z] = place(i), o = kit.prop.plaque({ text: t, w, h: h1 }); if (port && y) s.rise(s.add(kit.prop.tile({ w: 4.6, d: .95, h: y }), 0, 0, z), 60 + i * 80, -3);
        s.add(o, x, y, z); if (!port) o.rotation.y = -(i - 1) * .14; s.rise(o, 500 + i * 130, -3, 900); touchBox(s, o, w, h1 + .2, .5); hover(o, 1.9); s.center('plaque:' + i, o, h1 * .6 + .1); kit.onPick(o, () => tap(i)); P.push({ o, out: false });
      });
      let talk = 0;
      s.onVoice = (voice, said) => { if (voice !== 'keeper') return; const id = ++talk; head.userData.speak(true); s.w(said).then(() => { if (id === talk) head.userData.speak(false); }); };
      async function tap(i) {
        if (!s.live || s.busy || P[i].out) return; s.busy = true; s.hush(); const r = p.rounds[s.row], o = P[i].o, t = r.says[i], z0 = o.position.z; o.userData.glow(2, 120); await s.tween(o, { 'position.z': z0 + .22 }, 180, 'out');
        if (t === r.a) {
          o.userData.set('ok', 160); s.sfx('plaque_ok', { pitch: s.row * 2 }); s.burst([o.position.x, o.position.y + h1 * .7, z0 + .5], s.pal.glow, 50, { speed: 2.2 }); s.told = true; s.draw(); s.reframe(500); s.tip(r.azh, 'good', 9000); P.forEach((q, j) => { if (j !== i) q.o.userData.glow(.25, 300); });
          await hear(s, r.a, 1700);
          if (s.row === 2) { s.solve(); return; }
          s.sfx('stone_slide', { vol: .5 }); await Promise.all(P.map((q, j) => (q.out ? null : s.w(q.o.userData.sink(460 + j * 60))))); s.row++; s.told = false; s.tip(''); s.draw(); s.reframe(500);
          const n = p.rounds[s.row]; P.forEach((q, j) => { const [x, y, z] = place(j); q.out = false; q.o.position.set(x, y, z); q.o.visible = true; q.o.userData.set('idle', 0); q.o.userData.glow(1, 0); q.o.userData.setText(n.says[j]); s.w(q.o.userData.rise(560 + j * 110)); }); s.sfx('oracle_ask'); await s.wait(750); s.busy = false; s.recite(false); return;
        }
        o.userData.set('bad', 120); s.sfx('plaque_wrong'); kit.shake(.4); P[i].out = true; await s.wait(560); s.w(o.userData.sink(520)); await s.wait(300);
        await s.slip(`「${t}」不是在回答這句話。`);
      }
      const pts = port ? [...box(-2.3, 2.3, 0, h1, 1.45), ...box(-1.5, 1.5, 0, yH + 3.45, zH)] : [...box(-5.35, 5.35, 0, 1.4, 1.5), ...box(-1.7, 1.7, 0, yH + 3.7, zH)];
      return {
        ready: () => s.sfx('oracle_ask'), view: { dir: [0, port ? .16 : .1, 1], look: [0, 2, 0], fov: 38, pts },
        est: { dir: [.35, -.06, 1], look: [0, yH + 1.9, zH], fov: 38, pts: box(-1.9, 1.9, yH + .3, yH + 3.7, zH) },
        state: () => ({ want: p.rounds[s.row].says.indexOf(p.rounds[s.row].a), out: P.map(q => q.out) }),
        async finale(ok) {
          if (!ok) { const r = p.rounds[s.row], i = r.says.indexOf(r.a); P[i].o.userData.set('ok', 200); P[i].o.userData.glow(2.2, 200); s.sfx('plaque_ok'); await s.wait(1300); }
          s.shoot({ dir: [0, .02, 1], look: [0, yH + 1.9, zH], fov: 38, pts: box(-2, 2, yH + .2, yH + 4, zH) }, 1300, { t: .34, b: .92 }); P.forEach(q => { if (!q.out) s.w(q.o.userData.sink(600)); }); await s.wait(900);
          head.userData.glow(2.4, 500); head.userData.speak(true); s.sfx('mask_true'); kit.shake(.3); s.burst([0, yH + 1.4, zH + 1], s.pal.glow, 100, { speed: 3 }); await s.wait(1000); head.userData.speak(false);
          s.sfx('stone_slide'); s.shoot({ dir: [0, .14, 1], look: [0, 2.1, -1.4], fov: 38, pts: box(-2.6, 2.6, .2, 4.4, -1.8) }, 1900, { t: .3, b: .92 }); kit.shake(.35); [...kit.stage.children].forEach(o => { if (o.isObject3D && !o.isSprite && o.userData.kind !== 'brazier') kit.tween(o, { 'position.y': o.position.y - 7.6 }, 2300, 'inOut'); }); await s.wait(900);
          await pillar(s, 0, -2.7, s.pal.glow, 1500, .1); s.burst([0, 2, -2.2], s.pal.gold, 100, { speed: 3.2, life: 1.7 }); await s.wait(500);
        },
      };
    },

    // ------------------------------------------------------------ 裂紋石碑
    tablet(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, K = port ? 1.2 : 1.25, room = port ? 4.9 : 9.9, Y = 1.05, PITCH = 1.3 * K, TILT = port ? .32 : .42, door = gemDoor(s, -4.1, 2);
      // stones run in reading order, left to right and then towards the player
      const wrap = (ws, lim) => { const rows = [[]]; let used = 0; ws.forEach((v, i) => { if (used + v > lim && rows[rows.length - 1].length) { rows.push([]); used = 0; } rows[rows.length - 1].push(i); used += v + .1; }); return rows; };
      const rowsOf = ws => { const n = wrap(ws, room).length; let lim = room; while (lim > 2 && wrap(ws, lim - .1).length === n) lim -= .1; return wrap(ws, lim); };   // as few rows as fit, evenly filled
      const wide = o => o.userData.w * K, guess = t => clamp(.6 + t.length * .15, 1.1, 2.6) * K, most = Math.max(...p.rounds.map(r => rowsOf(r.words.map(guess)).length)), z0 = port ? -1.5 : -1, zO = z0 + most * PITCH + .4;
      s.rise(s.add(kit.prop.tile({ w: room + .7, d: most * PITCH + .5, h: .34 }), 0, 0, z0 + (most - 1) * PITCH / 2), 40, -1.5); s.rise(s.add(kit.prop.tile({ w: port ? 5 : 7.4, d: 1.35, h: .2 }), 0, 0, zO), 80, -1.5);
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .8 : 1 }), q * (port ? 2.3 : 5.9), 0, port ? -2.6 : -1.4), 100, -1.8);
      let W = [], O = [], phase = 'find';
      const spots = ws => { const out = []; rowsOf(ws).forEach((l, r) => { let x = -l.reduce((a, i) => a + ws[i] + .1, -.1) / 2; l.forEach(i => { out[i] = [x + ws[i] / 2, z0 + r * PITCH]; x += ws[i] + .1; }); }); return out; };
      function carve(d) {
        const r = p.rounds[s.row]; phase = 'find'; O = []; W = r.words.map(t => kit.prop.stone({ text: t })); const at = spots(W.map(wide));
        W.forEach((o, i) => { s.add(o, at[i][0], Y, at[i][1]); o.scale.setScalar(K); o.rotation.x = TILT; hover(o, 1.8); s.center('stone:' + i, o, .02); kit.onPick(o, () => tap(i)); s.rise(o, d + i * 100, 5.5, 900); });
      }
      carve(300);
      const bye = o => { kit.offPick(o); return s.w(o.userData.sink(600)); };
      async function tap(i) {
        if (!s.live || s.busy || phase !== 'find') return; s.busy = true; const r = p.rounds[s.row], o = W[i];
        if (i !== r.bad) { o.userData.set('bad', 120); s.sfx('rune_wrong'); kit.shake(.3); await s.wait(560); calm(s, o, 400); await s.slip(`「${r.words[i].replace(/[.,?!]+$/, '')}」沒有錯。對照中文，再讀一次。`); return; }
        phase = 'fix'; s.sfx('stone_crack'); o.userData.set('crack', 200); W.forEach(q => kit.offPick(q)); await s.wait(650); s.draw(); s.tip('找到了！選一塊新的石頭換上去。', 'good', 8000);
        const l = r.options.map(t => kit.prop.stone({ text: t })), k = Math.min(K, (port ? 4.8 : 9) / l.reduce((a, q) => a + q.userData.w + .2, 0)); let x = -l.reduce((a, q) => a + q.userData.w * k + .2, -.2) / 2;
        l.forEach((q, j) => { const v = q.userData.w * k; s.add(q, x + v / 2, Y - .1, zO); q.scale.setScalar(k); q.rotation.x = TILT; x += v + .2; hover(q, 1.8); s.center('opt:' + r.options[j], q, .02); kit.onPick(q, () => mend(j)); O.push(q); q.position.y = Y - 3.2; kit.tween(q, { 'position.y': Y - .1 }, 800 + j * 120, 'back'); }); s.sfx('stone_rise', { vol: .6 });
        await s.wait(850); s.busy = false;
      }
      async function set(q, r) {   // the new stone takes the place of the cracked one and its row closes up around it
        const old = W[r.bad], x = old.position.x, z = old.position.z; kit.offPick(q); bye(old); s.sfx('stone_rise', { vol: .6 }); await s.wait(200); q.userData.setText(r.good[r.bad]); kit.tween(q.scale, { x: K, y: K, z: K }, 400); await s.w(q.userData.place(x, z, 620, Y));
        W[r.bad] = q; const at = spots(W.map(wide)); W.forEach((o, i) => kit.tween(o, { 'position.x': at[i][0], 'position.z': at[i][1] }, 300, 'out')); s.sfx('chisel_fix'); s.burst([x, Y + .1, z], s.pal.gold, 60, { speed: 2 }); kit.shake(.15);
      }
      async function mend(j) {
        if (!s.live || s.busy || phase !== 'fix' || !O[j]) return; s.busy = true; const r = p.rounds[s.row], q = O[j], t = r.options[j];
        if (t !== r.fix) { O[j] = null; q.userData.set('bad', 120); s.sfx('rune_wrong'); kit.shake(.3); await s.wait(480); s.sfx('stone_sink'); await bye(q); await s.slip(`換成「${t}」也不對。`); return; }
        O[j] = null; O.forEach(o => { if (o) bye(o); }); await set(q, r); phase = 'done'; s.told = true; door.userData.gem(s.row, 1); s.draw(); s.reframe(500); s.tip(r.why, 'good', 9000);
        const said = hear(s, r.full, 2600); for (const o of W) { o.userData.set('ok', 160); o.userData.glow(2, 160); await s.wait(110); } await said;
        if (s.row === 1) { s.solve(); return; }
        s.sfx('stone_slide', { vol: .5 }); W.forEach((o, i) => s.offs.push(kit.later(i * 60, () => { if (S === s) bye(o); }))); await s.wait(700 + W.length * 60); s.row++; s.told = false; s.tip(''); s.draw(); s.reframe(400); carve(0); await s.wait(820 + W.length * 100); s.busy = false;
      }
      const hw = port ? 2.55 : 5.2;
      return {
        view: { dir: [0, port ? .95 : .72, 1], look: [0, .8, 0], fov: 38, pts: [...box(-hw, hw, .9, 1.35, z0 - .5 * K), ...box(-hw, hw, .6, .9, zO + .5)] },
        est: { dir: [-.6, .5, 1], look: [-.4, 1, z0 + .4], fov: 38, pts: box(-2.2, 1.6, .6, 1.8, z0 + .4) },
        state: () => ({ phase, bad: p.rounds[s.row].bad, fix: p.rounds[s.row].fix }),
        async finale(ok) {
          if (!ok) { const r = p.rounds[s.row]; if (phase !== 'done') { const j = r.options.indexOf(r.fix); let q = O[j]; if (!q) { q = kit.prop.stone({ text: r.fix }); s.add(q, 0, Y - .1, zO); q.scale.setScalar(K); q.rotation.x = TILT; W[r.bad].userData.set('crack', 200); s.sfx('stone_crack'); s.rise(q, 0, -3, 700); await s.wait(900); } O.forEach((o, i) => { if (o && i !== j) bye(o); }); O = []; await set(q, r); W.forEach(o => o.userData.set('ok', 200)); await s.wait(1500); } }
          for (let i = 0; i < 2; i++) door.userData.gem(i, 1); for (let i = 0; i < W.length; i++) { s.burst([W[i].position.x, Y + .1, W[i].position.z], s.pal.glow, 16); s.sfx('crystal_ring', { pitch: [0, 2, 4, 7, 9, 12, 14, 16][i], vol: .6 }); await s.wait(110); }
          await s.wait(500); await clearAway(s, door); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 讀卷密室
    scrolls(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, zL = port ? -2.5 : -2.6, yL = port ? 2.3 : .5, k = port ? 1.15 : 1.35, door = gemDoor(s, -3.8, 2), L = kit.prop.lectern({ text: p.rounds[0].text }), u = L.userData;
      s.rise(s.add(kit.prop.tile({ w: port ? 4.4 : 4.6, d: 2.2, h: yL }), 0, 0, zL), 40, -3); s.add(L, 0, yL, zL); L.scale.setScalar(k); s.rise(L, 140, -6, 1400);
      s.offs.push(kit.later(1100, () => { s.sfx('page_turn'); u.unroll(1000); }));
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .8 : 1.1 }), q * (port ? 2.4 : 3.9), 0, port ? -1.9 : -2), 100, -1.8);
      const P = plaques(s, p.rounds[0].says, tap);
      async function tap(i) {
        if (!s.live || s.busy || P.out(i)) return; s.busy = true; s.hush(); const r = p.rounds[s.row], t = r.says[i];
        if (await P.press(i, t === r.a)) {
          s.told = true; door.userData.gem(s.row, 1); u.glow(3, 300); s.draw(); s.reframe(500); s.tip('答對了。', 'good', 6000); await s.wait(1900);
          if (s.row === 1) { s.solve(); return; }
          u.glow(1, 400); await P.clear(); s.row++; s.told = false; const n = p.rounds[s.row]; s.sfx('page_turn'); u.setText(n.text); s.w(u.unroll(900)); s.tip(''); s.draw(); s.reframe(500); await P.deal(n.says); s.busy = false; return;
        }
        await s.slip(`卷軸上不是這樣說的。再讀一次問題。`);
      }
      return {
        view: { dir: [0, port ? .16 : .1, 1], look: [0, 2, 0], fov: 38, pts: P.frame(yL + (port ? 2.2 : 2.9) * k, zL) },
        est: { dir: [.4, .1, 1], look: [0, yL + 1.8 * k, zL], fov: 38, pts: box(-2, 2, yL + .4, yL + 3 * k, zL) },
        state: () => ({ want: p.rounds[s.row].says.indexOf(p.rounds[s.row].a), out: P.outs() }),
        async finale(ok) {
          if (!ok) await P.reveal(p.rounds[s.row].says.indexOf(p.rounds[s.row].a));
          for (let i = 0; i < 2; i++) door.userData.gem(i, 1); u.glow(3.5, 400); s.sfx('page_turn'); s.burst([0, yL + 2 * k, zL + .8], s.pal.gold, 90, { speed: 2, up: 2.4, life: 1.6 }); await s.wait(900);
          await clearAway(s, door, 7); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 聽音拼字
    glyphs(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, H = port ? .25 : .55, zR = port ? 1.9 : -.6, z0 = port ? -.45 : 1, dz = port ? 1 : 1.5, UP = port ? [2.45, 1.3] : [0, 0], door = gemDoor(s, -3.9, 3);
      s.rise(s.add(kit.prop.tile({ w: port ? 5.3 : 10.2, d: 1.5, h: H }), 0, 0, zR), 40, -1.6); if (port) UP.forEach((y, i) => s.rise(s.add(kit.prop.tile({ w: 5.1, d: 1, h: y }), 0, 0, z0 + i * dz), 60 + i * 80, -3));   // on a phone the letters lie on two steps above the rail
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .8 : 1 }), q * (port ? 2.2 : 4.4), 0, -2.3), 100, -1.8);
      let sT = 1, R = null, T = [], pads = [], slot = [], cur = -1, n = 0, kR = 1;
      function lay(wait) {
        const r = p.rounds[s.row], m = r.stones.length, top = Math.ceil(m / (port || m > 9 ? 2 : 1)), gT = Math.min(port ? .98 : 1.05, (port ? 4.8 : 9.6) / top); sT = gT * .86; n = r.w.length; const gap = Math.min(port ? .82 : .98, (port ? 4.75 : 9) / n), sR = gap / 1.1; kR = sR / sT; slot = Array(n).fill(-1); cur = -1;
        R = kit.prop.rail({ slots: n, s: sR }); s.add(R, 0, H, zR); s.rise(R, wait, -2.4, 900);
        pads = slot.map((_, j) => { const g = new s.T.Group(), v = R.userData.slot(j); s.add(g, v.x, H + v.y, zR + v.z); touchBox(s, g, gap * .98, .16, sR * 1.1); kit.onPick(g, () => tapSlot(j)); s.center('slot:' + j, g, .08); return g; });
        
        T = r.stones.map((ch, i) => { const row = i < top ? 0 : 1, c = row ? i - top : i, w = row ? m - top : top, o = kit.prop.letterStone({ ch, s: sT }), home = [(c - (w - 1) / 2) * gT, UP[row], z0 + row * dz], t = { o, ch, home, at: -1, lock: false };
          s.add(o, ...home); s.rise(o, wait + 250 + i * 60, 5.5, 800); hover(o, 1.8); s.center('stone:' + i, o, .35); kit.onPick(o, () => tap(i));
          carry(s, o, { lift: port ? 2.2 : .8, z: port ? .9 : zR + .4, move: q => mark(slotAt(q)), drop: q => { mark(-1); const j = slotAt(q); if (j < 0 || (slot[j] >= 0 && T[slot[j]].lock)) { if (t.at >= 0) lift(i); else seat(i); } else put(i, j); }, ok: () => !t.lock }); return t; });
      }
      const vec = j => { const v = R.userData.slot(j); return [v.x, H + v.y, zR + v.z]; };
      function seat(i, ms) { const t = T[i], [x, y, z] = t.at < 0 ? t.home : vec(t.at), k = t.at < 0 ? 1 : kR; kit.tween(t.o.scale, { x: k, y: k, z: k }, ms || 260, 'out'); return s.w(kit.tween(t.o, { 'position.x': x, 'position.y': y, 'position.z': z }, ms || 300, 'back')); }
      let hot = -1; function mark(j) { if (j === hot) return; if (hot >= 0) R.userData.set(hot, hot === cur ? 'hover' : 'idle', 100); hot = j; if (j >= 0) R.userData.set(j, 'hover', 100); }
      function slotAt(q) { let best = -1, d = 1e9; pads.forEach((g, j) => { const a = kit.toScreen(g.getWorldPosition(new s.T.Vector3())), e = Math.abs(a.x - q.x); if (Math.abs(a.y - q.y) < 62 && e < d) { d = e; best = j; } }); return d < 46 ? best : -1; }
      function aim(j) { if (cur >= 0) R.userData.set(cur, 'idle', 120); cur = j; if (j >= 0) R.userData.set(j, 'hover', 120); }
      function lift(i) { const t = T[i]; if (t.lock) return; if (t.at >= 0) { const j = t.at; slot[j] = -1; t.at = -1; aim(j); } s.sfx('letter_place', { pitch: -4, vol: .6 }); seat(i); }
      function tap(i) { if (!s.live || s.busy || T[i].lock) return; if (T[i].at >= 0) { lift(i); return; } const j = cur >= 0 && slot[cur] < 0 ? cur : slot.indexOf(-1); if (j >= 0) put(i, j); }
      function tapSlot(j) { if (!s.live || s.busy) return; if (slot[j] >= 0) tap(slot[j]); else { s.sfx('ui_tap'); aim(j); } }
      function put(i, j) {
        const t = T[i], from = t.at, other = slot[j]; if (from >= 0) slot[from] = -1; if (other >= 0 && other !== i) { T[other].at = from; if (from >= 0) slot[from] = other; seat(other); }
        slot[j] = i; t.at = j; aim(-1); s.sfx('letter_place', { pitch: slot.filter(v => v >= 0).length }); seat(i); if (!slot.includes(-1)) check();
      }
      // nothing is judged before the last socket is filled, and then only the word as a whole
      async function check() {
        s.busy = true; s.hush(); await s.wait(520); const r = p.rounds[s.row], ok = slot.map(i => T[i].ch).join('') === r.w;
        if (ok) {
          R.userData.set('ok', 200); T.forEach(t => { if (t.at >= 0) t.o.userData.set('ok', 200); }); door.userData.gem(s.row, 1); s.sfx('word_done', { pitch: s.row * 2 }); s.burst([0, H + .9, zR + .5], s.pal.gold, 60, { speed: 2.4, spread: 1.4 }); s.told = true; s.draw(); s.reframe(500); s.tip(`${r.w}：${r.zh}`, 'good', 7000);
          await hear(s, r.w, 2000); if (s.row === 2) { s.solve(); return; }
          s.sfx('stone_slide', { vol: .5 }); const old = [R, ...T.map(t => t.o), ...pads]; old.forEach(o => { kit.offPick(o); kit.offDrag(o); kit.tween(o, { 'position.y': o.position.y - 3 }, 600, 'in').then(() => { o.visible = false; }); }); await s.wait(650); s.row++; s.told = false; s.tip(''); lay(0); s.draw(); s.reframe(500); await s.wait(1100 + T.length * 60); if (s.zhOn) first(); s.busy = false; s.recite(false); return;
        }
        s.sfx('letter_wrong'); kit.shake(.35); slot.forEach((i, j) => { if (T[i].ch !== r.w[j]) { R.userData.set(j, 'bad', 120); T[i].o.userData.set('bad', 120); } }); await s.wait(850);
        slot.forEach((i, j) => { const t = T[i]; R.userData.set(j, 'idle', 400); if (t.o.userData.state === 'bad') calm(s, t.o, 400); if (t.lock) return; slot[j] = -1; t.at = -1; seat(i, 420); }); aim(-1);
        if (await s.slip('拼得不對。再聽一次，重新排排看。')) return;
        if (s.zhOn) first(); await Promise.race([s.w(s.lastSay), s.wait(4000)]); if (!s.busy && s.live) s.recite(false);
      }
      // the hint: the first letter goes into its socket and stays there
      function first() { const r = p.rounds[s.row]; if (slot[0] >= 0 && T[slot[0]].lock) return; let i = slot[0] >= 0 && T[slot[0]].ch === r.w[0] ? slot[0] : T.findIndex(t => t.ch === r.w[0] && t.at < 0); if (i < 0) i = T.findIndex(t => t.ch === r.w[0]); const t = T[i]; if (t.at !== 0) { const was = slot[0]; if (t.at >= 0) slot[t.at] = -1; if (was >= 0) { T[was].at = -1; seat(was); } slot[0] = i; t.at = 0; } t.lock = true; aim(-1); seat(i); t.o.userData.set('ok', 200); s.sfx('letter_place'); }
      s.hintStone = () => { if (!s.busy) first(); };
      lay(300);
      const hw = port ? 2.62 : 4.9;
      return {
        view: { dir: [0, port ? .3 : .56, 1], look: [0, port ? 1.5 : .8, .2], fov: 38, pts: port ? [...box(-hw, hw, 0, H + .9, zR, zR + .5), ...box(-2.4, 2.4, 0, UP[0] + 1, z0)] : [...box(-hw, hw, H, H + 1.3, zR), ...box(-hw, hw, 0, .5, z0 + dz + .4)] },
        est: { dir: [-.6, .3, 1], look: [0, 1, zR], fov: 38, pts: box(-1.9, 1.9, .3, 1.6, zR) },
        state: () => ({ word: p.rounds[s.row].w, stones: T.map(t => t.ch), at: T.map(t => t.at), lock: T.map(t => t.lock), slot: slot.slice() }),
        async finale(ok) {
          if (!ok) { const r = p.rounds[s.row]; T.forEach((t, i) => { if (t.at >= 0) { slot[t.at] = -1; t.at = -1; seat(i); } }); for (let j = 0; j < n; j++) { const i = T.findIndex(t => t.at < 0 && t.ch === r.w[j]); T[i].at = j; slot[j] = i; s.sfx('letter_place', { pitch: j }); seat(i); T[i].o.userData.set('ok', 200); await s.wait(150); } s.sfx('word_done'); await s.wait(1100); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); for (let j = 0; j < n; j++) { const t = T[slot[j]]; t.o.userData.glow(2.6, 120); s.sfx('crystal_ring', { pitch: j * 2, vol: .5 }); await s.wait(90); } await s.wait(400);
          await clearAway(s, door); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 提問之門
    gates(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.rounds[0].says.length, w = port ? 2.05 : 2.1, h = port ? .95 : 1.75, top = h + (w - .5) / 2, tall = top + .85, UP = port ? tall + .1 : 0;
      const place = i => (port ? [(i % 2 - .5) * 2.42, i < 2 ? UP : 0, i < 2 ? -2 : -.3] : [(i - (n - 1) / 2) * 2.72, 0, -1.6 + Math.abs(i - (n - 1) / 2) * .22]), D = [];
      if (port) s.rise(s.add(kit.prop.tile({ w: 5.2, d: 1.7, h: UP }), 0, 0, -2.1), 40, -5);
      p.rounds[0].says.forEach((t, i) => { const o = kit.prop.gate({ label: t, w, h }); s.add(o, ...place(i)); if (!port) o.rotation.y = -(i - (n - 1) / 2) * .09; s.rise(o, 160 + i * 130, port ? -7 : -4.8, 1300); touchBox(s, o, w + .1, tall - .1, .5); hover(o, 1.8); kit.onPick(o, () => tap(i)); s.center('gate:' + i, o, h * .6); D.push({ o, u: o.userData, out: false }); });
      if (!port) for (const q of [-1, 0, 1]) s.rise(s.add(kit.prop.brazier({ s: .8 }), q * 2.72, 0, -.5), 100, -1.8);
      async function tap(i) {
        if (!s.live || s.busy || D[i].out) return; s.busy = true; s.hush(); const r = p.rounds[s.row], g = D[i], t = r.says[i];
        if (t === r.a) {
          g.u.set('ok', 200); s.sfx('gate_open'); s.sfx('rune_right', { pitch: s.row * 3 }); D.forEach((q, j) => { if (j !== i) q.u.glow(.25, 300); }); s.told = true; s.draw(); s.reframe(500); s.tip('門開了。聽聽完整的問句。', 'good', 9000); s.w(g.u.open(1100));
          await hear(s, r.full, 2200); if (s.row === 2) { s.solve(); return; }
          s.sfx('stone_slide', { vol: .5 }); await s.w(g.u.shut(520)); g.u.set('idle', 200); D.forEach(q => q.u.glow(0, 220)); await s.wait(260); s.row++; s.told = false; const m = p.rounds[s.row]; D.forEach((q, j) => { q.out = false; q.u.setText(m.says[j]); q.u.set('idle', 0); q.u.glow(0, 0); q.u.glow(1, 450); }); s.tip(''); s.draw(); s.reframe(500); await s.wait(500); s.busy = false; return;
        }
        g.out = true; g.u.set('bad', 120); s.sfx('gate_rattle'); await s.w(g.u.rattle()); await s.wait(250); calm(s, g.o, 400); await s.slip(`「${t}」打不開。看看畫線的部分在回答什麼。`); if (!s.over) s.offs.push(kit.later(450, () => { if (S === s && g.out) g.u.glow(.25, 300); }));
      }
      const hw = port ? 2.35 : (n - 1) / 2 * 2.72 + 1.15;
      return {
        view: { dir: [0, port ? .06 : .1, 1], look: [0, port ? 2.6 : 1.7, -1.4], fov: 38, pts: port ? [...box(-hw, hw, 0, tall, .1), ...box(-hw, hw, UP, UP + tall, -2)] : box(-hw, hw, 0, tall, -1.1) },
        est: { dir: [-.6, .08, 1], look: [place(1)[0], (port ? UP : 0) + 1.7, -1.6], fov: 38, pts: box(place(1)[0] - 1.7, place(1)[0] + 1.7, UP + .2, UP + tall, -1.6) },
        state: () => ({ want: p.rounds[s.row].says.indexOf(p.rounds[s.row].a), out: D.map(q => q.out) }),
        async finale(ok) {
          const i = p.rounds[s.row].says.indexOf(p.rounds[s.row].a), g = D[i], [x, y, z] = place(i); if (!ok) { g.u.set('ok', 200); s.sfx('gate_open'); s.w(g.u.open(1300)); await s.wait(1500); }
          // through the gate that answered
          s.sfx('stone_slide'); kit.shake(.25); s.burst([x, y + 1.4, z + .5], s.pal.glow, 100, { speed: 3.2, life: 1.6 }); for (let k = 0; k < D.length; k++) if (k !== i) { s.w(D[k].u.open(1200)); D[k].u.set('ok', 300); await s.wait(130); }
          s.shoot({ dir: [0, .06, 1], look: [x, y + tall * .5, z], fov: 38, pts: box(x - 1.5, x + 1.5, y, y + tall, z) }, 2300, { t: .3, b: .9 }); await s.wait(1900);
        },
      };
    },

    // ------------------------------------------------------------ 詞性熔爐
    forge(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, W = port ? 2.36 : 2.45, zF = port ? -1.9 : -2.2, F = kit.prop.forge({ text: p.rounds[0].root }), door = gemDoor(s, -3.8, 3); let M = [];
      s.add(F, 0, 0, zF); s.rise(F, 80, -4, 1400);
      // a pour that is still running when the chamber is left must not rain sparks on the next one
      s.offs.push(() => { F.position.y = -999; F.updateMatrixWorld(true); });
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .7 : 1 }), q * (port ? 2.3 : 3.6), 0, -2.5), 100, -1.8);
      const place = i => (port ? [(i % 2 - .5) * 2.48, 0, 1 + Math.floor(i / 2) * 1.8] : [(i - 1.5) * 2.62, 0, 1.3 + Math.abs(i - 1.5) * .12]);
      function lay(wait) { M = p.rounds[s.row].forms.map((t, i) => { const o = kit.prop.mould({ text: t, w: W }); s.add(o, ...place(i)); s.rise(o, wait + i * 110, -2, 850); hover(o, 1.9); s.center('mould:' + i, o, .4); kit.onPick(o, () => tap(i)); return { o, out: false }; }); }
      lay(500);
      const ready = async () => { while (F.userData.pouring()) await s.wait(80); };
      const sink = m => { kit.offPick(m.o); return s.w(kit.tween(m.o, { 'position.y': -1.6 }, 600, 'in')).then(() => { m.o.visible = false; }); };
      async function tap(i) {
        if (!s.live || s.busy || M[i].out) return; s.busy = true; s.hush(); const r = p.rounds[s.row], m = M[i]; m.o.userData.glow(2, 120); await ready(); s.sfx('forge_pour'); await s.w(F.userData.pour(m.o, 1900));
        if (i === r.a) {
          s.sfx('forge_hammer'); s.w(m.o.userData.cool(true)); door.userData.gem(s.row, 1); s.sfx('rune_right', { pitch: s.row * 3 }); s.told = true; s.draw(); s.reframe(500); s.tip(r.why, 'good', 9000); M.forEach((q, j) => { if (j !== i && !q.out) q.o.userData.glow(.25, 300); });
          await hear(s, r.full, 2400); if (s.row === 2) { s.solve(); return; }
          s.sfx('stone_sink', { vol: .6 }); M.forEach(q => { if (!q.out) sink(q); }); await s.wait(650); s.row++; s.told = false; F.userData.setText(p.rounds[s.row].root); lay(0); s.tip(''); s.draw(); s.reframe(500); await s.wait(1200); await ready(); s.busy = false; return;
        }
        m.out = true; s.sfx('forge_fail'); await s.w(m.o.userData.cool(false)); sink(m); await s.slip(`「${r.forms[i]}」的詞性不對，鑄出了廢渣。`);
      }
      const hw = port ? 2.45 : 5.2;
      return {
        view: { dir: [0, port ? .58 : .36, 1], look: [0, 1.1, 0], fov: 38, pts: [...box(-1.4, 1.4, 0, 2.5, zF), ...box(-hw, hw, 0, .6, port ? 3.2 : 1.7)] },
        est: { dir: [.55, .16, 1], look: [0, 1.4, zF], fov: 38, pts: box(-1.9, 1.9, .2, 2.7, zF) },
        state: () => ({ want: p.rounds[s.row].a, out: M.map(m => m.out), pouring: F.userData.pouring() }),
        async finale(ok) {
          if (!ok) { const r = p.rounds[s.row], m = M[r.a]; await ready(); s.sfx('forge_pour'); await s.w(F.userData.pour(m.o, 1600)); s.sfx('forge_hammer'); s.w(m.o.userData.cool(true)); await s.wait(1300); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); F.userData.glow(3, 500); s.sfx('forge_hammer'); kit.shake(.25); s.burst([0, 1.6, zF + .8], 0xffa040, 120, { speed: 3.4, up: 2.4, life: 1.6 }); await s.wait(900); await ready();
          await clearAway(s, door); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 紀事石板
    chronicle(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.rounds[0].text.length, w = port ? 3.95 : 5.6, h = port ? (n > 4 ? .78 : .84) : .7, z = port ? -.6 : -.8, door = gemDoor(s, -3.9, p.rounds.length), R = kit.prop.rack({ rows: n, w, h }), wall = z + .5;
      s.add(R, 0, 0, z); s.rise(R, 60, -6.5, 1400); if (!port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: 1.1 }), q * 4.6, 0, -1.2), 100, -1.8);
      let B = [], order = [], lock = false, sel = -1;   // order[row] = which sentence stands there
      const spot = r => { const v = R.userData.slot(r); return [v.x, v.y, z + v.z]; }, rowOf = i => order.indexOf(i);
      const seat = (i, ms) => { const [x, y, q] = spot(rowOf(i)); return s.w(kit.tween(B[i], { 'position.x': x, 'position.y': y, 'position.z': q }, ms || 320, 'out')); };
      const seatAll = ms => Promise.all(order.map(i => seat(i, ms)));
      function lay(wait) {
        const r = p.rounds[s.row]; order = r.start.slice(); lock = false; sel = -1; B = r.text.map((t, i) => kit.prop.slab({ text: t, w, h }));
        B.forEach((o, i) => { s.add(o, ...spot(rowOf(i))); s.rise(o, wait + rowOf(i) * 120, 8, 1000); hover(o, 1.7, () => (sel === i ? 2.1 : 1)); s.center('slab:' + i, o, h / 2); kit.onPick(o, () => tap(i)); carry(s, o, { wall, move: q => mark(rowAt(q)), drop: q => { mark(-1); const j = rowAt(q); if (j < 0 || (lock && !j)) seat(i); else move(i, j); }, ok: () => !(lock && !i), start: () => unselect() }); });
      }
      let hot = -1; const mark = j => { if (j === hot) return; if (hot >= 0) R.userData.set(hot, 'idle', 100); hot = j; if (j >= 0) R.userData.set(j, 'hover', 100); };
      function rowAt(q) { let best = -1, d = 1e9; for (let j = 0; j < n; j++) { const v = R.userData.slot(j), a = kit.toScreen(new s.T.Vector3(v.x, v.y + h / 2, wall)), e = Math.abs(a.y - q.y); if (e < d) { d = e; best = j; } } const a = kit.toScreen(new s.T.Vector3(0, R.userData.slot(0).y, wall)), b = kit.toScreen(new s.T.Vector3(0, R.userData.slot(1).y, wall)); return d < Math.abs(b.y - a.y) ? best : -1; }
      function unselect() { if (sel >= 0) { const i = sel; sel = -1; B[i].userData.glow(1, 160); seat(i, 200); } }
      function move(i, j) { const a = rowOf(i); if (a !== j) { order.splice(a, 1); order.splice(j, 0, i); } s.sfx('slab_slide'); seatAll(); }
      function tap(i) {
        if (!s.live || s.busy || (lock && !i)) return; if (sel < 0) { sel = i; s.sfx('ui_tap'); B[i].userData.glow(2.1, 160); kit.tween(B[i], { 'position.z': wall }, 180, 'out'); s.tip('再點另一塊石板，兩塊會對調。', '', 5000); return; }
        const k = sel; if (k === i) { unselect(); return; } sel = -1; B[k].userData.glow(1, 160); const a = rowOf(k), b = rowOf(i); order[a] = i; order[b] = k; s.sfx('slab_slide'); seat(i); seat(k);
      }
      function first() { if (lock) return; unselect(); const a = rowOf(0); order.splice(a, 1); order.unshift(0); lock = true; s.sfx('slab_lock'); seatAll(); B[0].userData.set('ok', 200); }
      s.hintStone = () => { if (!s.busy) first(); };
      async function act() {
        if (!s.live || s.busy) return; s.busy = true; s.hush(); unselect(); s.el.act.disabled = true; await s.wait(260); const right = order.map((v, j) => v === j);
        if (right.every(Boolean)) {
          s.told = true; for (let j = 0; j < n; j++) { B[order[j]].userData.set('ok', 160); s.sfx('slab_lock', { pitch: j * 2 }); await s.wait(170); } door.userData.gem(s.row, 1); s.sfx('rune_right', { pitch: s.row * 3 }); s.draw(); s.reframe(500); s.tip('故事接起來了。', 'good', 7000); await s.wait(2300);
          if (s.row === p.rounds.length - 1) { s.solve(); return; }
          s.sfx('stone_sink', { vol: .6 }); B.forEach(o => { kit.offPick(o); kit.offDrag(o); kit.tween(o, { 'position.y': o.position.y - 7 }, 800, 'in').then(() => { o.visible = false; }); }); await s.wait(850); s.row++; s.told = false; lay(0); s.tip(''); s.draw(); s.reframe(500); await s.wait(1100 + n * 120); if (s.zhOn) first(); s.el.act.disabled = false; s.busy = false; return;
        }
        // only now: the rows that already stand where they belong light up for a moment
        s.sfx('rune_wrong'); kit.shake(.35); const good = right.filter(Boolean).length; right.forEach((v, j) => { if (v) { R.userData.set(j, 'ok', 160); B[order[j]].userData.glow(2.4, 160); } }); await s.wait(1500); right.forEach((v, j) => { if (v) { R.userData.set(j, 'idle', 400); B[order[j]].userData.glow(lock && !order[j] ? 1.8 : 1, 400); } });
        if (await s.slip(good ? `順序不對。剛才亮起的 ${good} 塊位置是對的。` : '順序不對，沒有一塊在正確的位置。')) return; s.el.act.disabled = false;
      }
      lay(500);
      const hw = w / 2 + .6, top = R.userData.top;
      return {
        act, view: { dir: [0, .07, 1], look: [0, top * .5, z], fov: 38, pts: box(-hw, hw, .25, top - .1, z + .3) },
        est: { dir: [.55, .12, 1], look: [0, top * .6, z], fov: 38, pts: box(-1.8, 1.8, top * .35, top, z) },
        state: () => ({ order: order.slice(), lock, sel }),
        async finale(ok) {
          if (!ok) { order = order.map((_, i) => i); s.sfx('slab_slide'); await seatAll(700); for (let j = 0; j < n; j++) { B[j].userData.set('ok', 160); s.sfx('slab_lock', { pitch: j * 2 }); await s.wait(200); } await s.wait(1300); }
          for (let i = 0; i < p.rounds.length; i++) door.userData.gem(i, 1); R.userData.glow(2.4, 400); s.burst([0, top * .6, z + .6], s.pal.gold, 90, { speed: 2.4, spread: 1.6, life: 1.6 }); await s.wait(700);
          await clearAway(s, door, 7.5); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 告示迷陣
    signs(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, zB = port ? -2.3 : -2.2, yB = port ? 1.75 : .3, k = port ? 1.12 : 1.3, door = gemDoor(s, -3.7, 3), COL = shuffle(['red', 'blue', 'green'], s.rng); let G = null;
      s.rise(s.add(kit.prop.tile({ w: port ? 5 : 6.4, d: 1.7, h: yB }), 0, 0, zB), 40, -3);
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .8 : 1.1 }), q * (port ? 2.5 : 4.6), 0, port ? -1.7 : -1.9), 100, -1.8);
      function hang(wait) { const o = kit.prop.signBoard({ text: p.rounds[s.row].sign, color: COL[s.row] }); s.add(o, 0, yB, zB); o.scale.setScalar(k); s.rise(o, wait, -7, 1300); s.offs.push(kit.later(wait + 1250, () => { if (G === o) { s.sfx('sign_swing'); o.userData.swing(.14); } })); G = o; }
      hang(140); const P = plaques(s, p.rounds[0].says, tap);
      async function tap(i) {
        if (!s.live || s.busy || P.out(i)) return; s.busy = true; s.hush(); const r = p.rounds[s.row], t = r.says[i];
        if (await P.press(i, t === r.a, ['sign_ok', 'sign_wrong'])) {
          s.told = true; door.userData.gem(s.row, 1); G.userData.set('ok', 200); s.draw(); s.reframe(500); s.tip('就是這個意思。', 'good', 9000);
          await hear(s, r.a, 1900); if (s.row === 2) { s.solve(); return; }
          const old = G; s.sfx('sign_swing'); s.w(kit.tween(old, { 'position.y': yB - 8 }, 800, 'in')).then(() => { old.visible = false; }); await P.clear(); s.row++; s.told = false; hang(150); s.tip(''); s.draw(); s.reframe(500); await s.wait(500); await P.deal(p.rounds[s.row].says); s.busy = false; return;
        }
        G.userData.swing(.2); await s.slip(`告示牌說的不是「${t}」`);
      }
      return {
        view: { dir: [0, port ? .16 : .1, 1], look: [0, 2, 0], fov: 38, pts: P.frame(yB + (port ? 3.25 : 3.5) * k, zB) },
        est: { dir: [-.4, .02, 1], look: [0, yB + 2.3 * k, zB], fov: 38, pts: box(-2.1, 2.1, yB + 1 * k, yB + 3.6 * k, zB) },
        state: () => ({ want: p.rounds[s.row].says.indexOf(p.rounds[s.row].a), out: P.outs() }),
        async finale(ok) {
          if (!ok) await P.reveal(p.rounds[s.row].says.indexOf(p.rounds[s.row].a));
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); G.userData.glow(2.4, 300); s.sfx('sign_swing'); G.userData.swing(.25); await s.wait(800);
          await clearAway(s, door, 7.5); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 傳令號角
    heralds(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, zH = port ? -2.6 : -2.4, yH = port ? 2.45 : .7, k = port ? 1 : 1.15, door = gemDoor(s, -4, 2), H = kit.prop.horn({}), u = H.userData;
      s.rise(s.add(kit.prop.tile({ w: port ? 4.4 : 5, d: 2, h: yH }), 0, 0, zH), 40, -3); s.add(H, port ? -.1 : 0, yH, zH); H.scale.setScalar(k); s.rise(H, 140, -6, 1400);
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .8 : 1.1 }), q * (port ? 2.45 : 4), 0, port ? -1.8 : -2), 100, -1.8);
      touchBox(s, H, 3.2, 3.4, 1); hover(H, 1.7); s.center('horn', H, 1.75 * k); kit.onPick(H, () => { if (!s.live || s.busy) return; s.sfx('horn_call', { vol: .3 }); s.recite(false); });
      s.offs.push(kit.later(900, () => s.sfx('horn_call', { vol: .8 })));
      let talk = 0;
      s.onVoice = (voice, said) => { const id = ++talk; if (voice !== 'keeper') return; s.w(u.sound(30000)); s.w(said).then(() => { if (id === talk) u.hush(); }); };
      const P = plaques(s, p.rounds[0].says, tap);
      async function tap(i) {
        if (!s.live || s.busy || P.out(i)) return; s.busy = true; s.hush(); const r = p.rounds[s.row], t = r.says[i];
        if (await P.press(i, t === r.a, ['horn_ok', 'plaque_wrong'])) {
          s.told = true; door.userData.gem(s.row, 1); H.userData.set('ok', 300); s.draw(); s.reframe(500); s.tip('答對了，看看剛才說了什麼。', 'good', 9000); await s.wait(4200);
          if (s.row === 1) { s.solve(); return; }
          H.userData.set('idle', 400); await P.clear(); s.row++; s.told = false; s.sfx('horn_call', { vol: .6 }); s.tip(''); s.draw(); s.reframe(500); await P.deal(p.rounds[s.row].says); s.busy = false; s.recite(false); return;
        }
        await s.slip('傳令官不是這樣說的。點號角再聽一次。');
      }
      return {
        view: { dir: [0, port ? .16 : .1, 1], look: [0, 2, 0], fov: 38, pts: P.frame(yH + 3.4 * k, zH) },
        est: { dir: [.45, .06, 1], look: [0, yH + 1.7 * k, zH], fov: 38, pts: box(-2, 2, yH + .2, yH + 3.4 * k, zH) },
        state: () => ({ want: p.rounds[s.row].says.indexOf(p.rounds[s.row].a), out: P.outs() }),
        async finale(ok) {
          if (!ok) await P.reveal(p.rounds[s.row].says.indexOf(p.rounds[s.row].a));
          for (let i = 0; i < 2; i++) door.userData.gem(i, 1); s.w(u.sound(1200)); s.sfx('horn_ok'); kit.shake(.2); s.burst([1.1, yH + 2.6 * k, zH + 1], s.pal.glow, 90, { speed: 2.6, up: 1.6, life: 1.6 }); await s.wait(1300);
          await clearAway(s, door, 8); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 織語之機
    looms(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.rounds[0].heads.length, wl = port ? 2.95 : 3.5, wr = port ? 2.05 : 2.6, gap = port ? .84 : 1.3, h = port ? (n > 3 ? 1.2 : 1.35) : 1, z = -1.4, W = (wl + wr + gap) / 2, COL = ['blue', 'green', 'purple', 'red'], pairs = p.rounds.length * n;
      // beginnings are longer than endings: the frame stays symmetrical, the two halves do not
      const door = gemDoor(s, -3.9, n), Z = kit.prop.loom({ rows: n, w: (wl + wr) / 2, h, gap }), u = Z.userData; s.add(Z, 0, 0, z); s.rise(Z, 60, -8, 1500);
      if (!port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: 1 }), q * 5.6, 0, -1.6), 100, -1.8);
      const top = u.top + .7, at = (side, i) => { const v = u.slot(side, i); return [side === 'l' ? -W + wl / 2 : W - wr / 2, v.y, z + v.z]; };
      const make = (side, i) => {
        const q = { side, i, o: kit.prop.spool({ text: p.rounds[0][side === 'l' ? 'heads' : 'tails'][i], side, w: side === 'l' ? wl : wr, h }), done: false }, o = q.o; s.add(o, ...at(side, i)); s.rise(o, 500 + i * 110 + (side === 'r' ? 60 : 0), -8, 1000);
        hover(o, 1.8); s.center((side === 'l' ? 'head:' : 'tail:') + i, o, h / 2); kit.onPick(o, () => tap(q)); pull(q); return q;
      };
      let sel = null, live = null;
      const A = [], B = []; for (let i = 0; i < n; i++) { A.push(make('l', i)); B.push(make('r', i)); }
      const line = r => { const q = sel; s.pickText = q ? (q.side === 'l' ? r.heads[q.i] + ' …' : '… ' + r.tails[q.i]) : ''; };
      function choose(q, quiet) { if (sel) sel.o.userData.set('idle', 140); sel = q; if (q) { q.o.userData.set('hover', 140); if (!quiet) s.sfx('ui_tap'); } line(p.rounds[s.row]); s.draw(); }
      function tap(q) {
        if (!s.live || s.busy || q.done) return; if (sel === q) { choose(null); s.sfx('ui_tap'); return; }
        if (!sel || sel.side === q.side) { choose(q); return; }
        tie(q.side === 'l' ? q : sel, q.side === 'l' ? sel : q);
      }
      // or pull a thread across with the finger
      function pull(q) {
        const V = s.T.Vector3, pl = new s.T.Plane(new V(0, 0, 1), -(z + .5)), ray = new s.T.Raycaster(), cv = new s.T.Vector2(), end = new V(); let from = null, held = false, last = null;
        const free = () => s.live && !s.busy && !q.done, xy = e => { const r = s.o.hostEl.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
        const drop = () => { if (live) { live.visible = false; kit.stage.remove(live); live = null; } };
        kit.onDrag(q.o, {
          raw: 1, start: () => { from = last = null; held = false; },
          move: (_, e) => {
            if (!e) return; if (!free()) { drop(); held = false; from = null; return; } const m = xy(e); if (!from) { from = m; return; } if (!held && Math.hypot(m.x - from.x, m.y - from.y) < 10) return;
            last = m; ray.setFromCamera(cv.set(m.x / m.w * 2 - 1, 1 - m.y / m.h * 2), kit.camera); if (!ray.ray.intersectPlane(pl, end)) return;
            if (!held) { held = true; if (sel !== q) choose(q); live = kit.thread(q.o, end, { color: 'white' }); s.add(live); }
          },
          end: () => { if (!held) return; held = false; drop(); if (S !== s || !last || !free()) return; const o = over(last, q.side === 'l' ? B : A); if (o) tie(q.side === 'l' ? q : o, q.side === 'l' ? o : q); else choose(null); },
        });
      }
      function over(m, list) {
        return list.find(q => { if (q.done) return false; const w = q.side === 'l' ? wl : wr, v = q.o.position, a = kit.toScreen(new s.T.Vector3(v.x - w / 2 - .4, v.y + h, v.z)), b = kit.toScreen(new s.T.Vector3(v.x + w / 2 + .4, v.y, v.z)); return m.x > a.x - 4 && m.x < b.x + 4 && m.y > a.y - 3 && m.y < b.y + 3; });
      }
      let cords = [];
      async function tie(a, b) {
        s.busy = true; s.hush(); const r = p.rounds[s.row], ok = r.of[a.i] === b.i, C = kit.thread(a.o, b.o, { color: COL[a.i] }); if (sel) { sel.o.userData.set('idle', 0); sel = null; } s.pickText = ''; s.add(C); s.sfx('thread_tie', { pitch: cords.length * 2 });
        [a, b].forEach(q => q.o.userData.set('hover', 120)); await s.w(C.userData.tie(620));
        if (ok) {
          cords.push(C); C.userData.set('ok', 240); [a, b].forEach(q => { q.done = true; kit.offPick(q.o); kit.offDrag(q.o); q.o.userData.set('ok', 220); }); s.sfx('rune_right', { pitch: cords.length * 2 }); door.userData.gem(cords.length - 1, 1); s.told = r.full[a.i]; s.toldZh = r.zh[a.i]; s.draw(); s.tip('織好了，聽聽整句話。', 'good', 9000);
          await hear(s, s.told, 1700); [a, b].forEach(q => q.o.userData.glow(.55, 400));
          if (cords.length < n) { s.told = ''; s.tip(''); s.draw(); s.busy = false; return; }
          s.sfx('loom_done'); await s.w(u.run(1000)); if (s.row === p.rounds.length - 1) { s.solve(); return; }
          s.sfx('whoosh', { vol: .5 }); const all = [...A, ...B]; cords.forEach(c => { s.w(c.userData.snap(500)); }); all.forEach(q => q.o.userData.glow(0, 380)); await s.wait(560); cords.forEach(c => { c.visible = false; }); cords = []; s.row++; s.told = ''; const m = p.rounds[s.row]; for (let i = 0; i < n; i++) door.userData.gem(i, 0);
          all.forEach(q => { q.done = false; q.o.userData.setText(m[q.side === 'l' ? 'heads' : 'tails'][q.i]); q.o.userData.set('idle', 0); q.o.userData.glow(0, 0); q.o.userData.glow(1, 450); hover(q.o, 1.8); kit.onPick(q.o, () => tap(q)); pull(q); }); s.tip(''); s.draw(); s.reframe(500); await s.wait(650); s.busy = false; return;
        }
        [a, b].forEach(q => q.o.userData.set('bad', 120)); await s.wait(320); s.sfx('thread_snap'); await s.w(C.userData.snap(620)); C.visible = false; [a, b].forEach(q => calm(s, q.o, 400)); s.draw();
        await s.slip('這兩半接不起來，線斷了。唸唸看哪一句才通順。');
      }
      s.pickText = ''; s.told = '';
      s.open = () => p.rounds[s.row].zh.filter((_, i) => !A[i].done);
      const hw = W + .75;
      return {
        view: { dir: [0, .04, 1], look: [0, top / 2, z], fov: 38, pts: box(-hw, hw, .1, top - (port ? .35 : .1), z + .2) },
        est: { dir: [-.7, .1, 1], look: [-1, top * .62, z], fov: 38, pts: box(-2.6, .8, top * .35, top * .9, z) },
        state: () => ({ sel: sel ? sel.side + sel.i : '', of: p.rounds[s.row].of, tied: A.map(q => q.done), pairs }),
        async finale(ok) {
          if (!ok) { const r = p.rounds[s.row]; for (const a of A) if (!a.done) { const b = B[r.of[a.i]], C = kit.thread(a.o, b.o, { color: COL[a.i] }); s.add(C); s.sfx('thread_tie'); await s.w(C.userData.tie(420)); C.userData.set('ok', 200); [a, b].forEach(q => q.o.userData.set('ok', 200)); cords.push(C); } await s.wait(900); s.sfx('loom_done'); await s.w(u.run(900)); }
          for (let i = 0; i < n; i++) door.userData.gem(i, 1); s.burst([0, top * .6, z + .6], s.pal.gold, 100, { speed: 2.6, spread: 2, life: 1.6 }); await s.wait(700);
          await clearAway(s, door, 9); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 代名之印
    seals(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, UP = port ? 1.55 : 0, yP = port ? 2.75 : .35, zP = port ? -2.1 : -1.9, D = kit.prop.parchment({ text: p.rounds[0].s, w: port ? 3.7 : 5, h: port ? 1.7 : 1.75 }), door = gemDoor(s, -4, 3); let P = [];
      s.rise(s.add(kit.prop.tile({ w: port ? 4.9 : 6.4, d: 1.9, h: yP }), 0, 0, zP), 40, -4); s.add(D, port ? -.12 : 0, yP, zP); s.rise(D, 120, -6, 1400);
      if (port) s.rise(s.add(kit.prop.tile({ w: 4.8, d: 1.1, h: UP }), 0, 0, .35), 80, -3);
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .7 : 1 }), q * (port ? 2.7 : 4.5), 0, -2.3), 100, -1.8);
      const place = i => (port ? [(i % 2 - .5) * 2.38, i < 2 ? UP : 0, i < 2 ? .35 : 1.75] : [(i - 1.5) * 2.35, 0, 1.4 + Math.abs(i - 1.5) * .1]);
      const near = m => { const g = D.userData, c = kit.toScreen(g.mark()), k = Math.abs(kit.toScreen(new s.T.Vector3(1, 0, zP)).x - kit.toScreen(new s.T.Vector3(0, 0, zP)).x); return Math.abs(m.x - c.x) < k * 2.4 && Math.abs(m.y - c.y) < k * 1.5; };
      function lay(wait) {
        P = p.rounds[s.row].says.map((t, i) => {
          const o = kit.prop.seal({ text: t, w: port ? 2.14 : 2 }), q = { o, out: false }; s.add(o, ...place(i)); o.userData.home = o.position.clone(); s.rise(o, wait + i * 110, -4.5, 850); touchBox(s, o, port ? 2.2 : 2.1, port ? 1.35 : 1.7, .8); hover(o, 1.8); s.center('seal:' + i, o, .5); kit.onPick(o, () => tap(i));
          carry(s, o, { lift: port ? 2.6 : 1.3, z: zP + .8, ok: () => !q.out, drop: m => { if (near(m)) tap(i); else s.w(o.userData.goHome(320)); } }); return q;
        });
      }
      lay(450);
      const sink = q => { kit.offPick(q.o); kit.offDrag(q.o); return s.w(kit.tween(q.o, { 'position.y': q.o.position.y - 4.5 }, 600, 'in')).then(() => { q.o.visible = false; }); };
      async function tap(i) {
        if (!s.live || s.busy || P[i].out) return; s.busy = true; s.hush(); const r = p.rounds[s.row], q = P[i], t = r.says[i], ok = t === r.a, U = q.o.userData;
        await s.w(U.press(D, 950, () => { if (S !== s) return; D.userData.stamp(t); s.sfx('seal_press'); kit.shake(.18); if (!ok) { D.userData.set('bad', 140); s.sfx('seal_wrong'); } }));
        if (ok) {
          U.set('ok', 200); D.userData.set('ok', 260); door.userData.gem(s.row, 1); s.sfx('rune_right', { pitch: s.row * 3 }); s.told = true; s.draw(); s.reframe(500); s.tip(r.why, 'good', 9000); P.forEach((v, j) => { if (j !== i && !v.out) v.o.userData.glow(.25, 300); });
          await hear(s, r.full, 2600); if (s.row === 2) { s.solve(); return; }
          s.sfx('stone_sink', { vol: .6 }); P.forEach(sink); await s.wait(650); s.row++; s.told = false; D.userData.set('idle', 250); s.sfx('page_turn'); D.userData.setText(p.rounds[s.row].s); lay(0); s.tip(''); s.draw(); s.reframe(500); await s.wait(1200); s.busy = false; return;
        }
        q.out = true; U.set('bad', 120); await s.wait(350); D.userData.stamp(''); calm(s, D, 400); sink(q); await s.slip(`蓋上「${t}」，句子不對。`);
      }
      const hw = port ? 2.35 : 4.6;
      return {
        view: { dir: [0, port ? .3 : .24, 1], look: [0, port ? 2.4 : 1.4, 0], fov: 38, pts: [...box(port ? -2.35 : -3, port ? 2.35 : 3, yP + 1, yP + 2.8, zP), ...box(-hw, hw, 0, .9, port ? 2.15 : 1.9)] },
        est: { dir: [.5, .2, 1], look: [0, yP + 1.9, zP], fov: 38, pts: box(-2.3, 2.3, yP + .8, yP + 2.9, zP) },
        state: () => ({ want: p.rounds[s.row].says.indexOf(p.rounds[s.row].a), out: P.map(q => q.out) }),
        async finale(ok) {
          if (!ok) { const r = p.rounds[s.row], q = P[r.says.indexOf(r.a)]; await s.w(q.o.userData.press(D, 950, () => { if (S !== s) return; D.userData.stamp(r.a); s.sfx('seal_press'); })); D.userData.set('ok', 260); q.o.userData.set('ok', 200); await s.wait(1300); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); D.userData.glow(2.2, 300); s.burst([0, yP + 2, zP + .8], s.pal.gold, 80, { speed: 2.2, up: 2, life: 1.5 }); await s.wait(800);
          await clearAway(s, door, 8); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 異類石像
    misfit(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, k = port ? .84 : 1.12, w = port ? 2.55 : 2.2, UP = port ? 2.75 : .3, door = gemDoor(s, -4, 3), looks = shuffle([0, 1, 2, 3], s.rng), B = [];
      const place = i => (port ? [(i % 2 - .5) * 2.36, i < 2 ? UP : 0, i < 2 ? -1.3 : .5] : [(i - 1.5) * 2.75, UP, -.9 + Math.abs(i - 1.5) * .22]);
      if (port) s.rise(s.add(kit.prop.tile({ w: 4.9, d: 1.5, h: UP }), 0, 0, -1.35), 40, -4); else s.rise(s.add(kit.prop.tile({ w: 11.4, d: 2, h: UP }), 0, 0, -.8), 40, -1.6);
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .7 : 1 }), q * (port ? 2.7 : 6.3), 0, port ? -2.6 : -2.2), 100, -1.8);
      // each bust stands in a holder of its own, because it sinks and rises about its own floor
      p.rounds[0].words.forEach((t, i) => { const g = new s.T.Group(), o = kit.prop.bust({ text: t, look: looks[i], w }); g.add(o); g.scale.setScalar(k); s.add(g, ...place(i)); if (!port) g.rotation.y = -(i - 1.5) * .06; s.rise(g, 200 + i * 130, -6.5, 1200); hover(o, 1.7); s.center('bust:' + i, o, .66 * k); touchBox(s, o, w, 3.1, 1.1); kit.onPick(o, () => tap(i)); s.objs.push(o); B.push({ o, g, u: o.userData, out: false }); });
      async function tap(i) {
        if (!s.live || s.busy || B[i].out) return; s.busy = true; const r = p.rounds[s.row], q = B[i]; q.u.glow(2, 120);
        if (i === r.a) {
          q.u.set('hover', 120); s.sfx('bust_sink'); kit.shake(.25); await s.w(q.u.sink(1100)); q.out = true; door.userData.gem(s.row, 1); B.forEach((v, j) => { if (j !== i) { v.u.set('ok', 260); } }); s.sfx('rune_right', { pitch: s.row * 3 }); s.told = true; s.draw(); s.reframe(500); s.tip(r.why, 'good', 9000); await s.wait(2900);
          if (s.row === 2) { s.solve(); return; }
          s.sfx('bust_sink', { vol: .6 }); await Promise.all(B.map((v, j) => (j === i ? null : s.w(v.u.sink(620 + j * 60))))); s.row++; s.told = false; const m = p.rounds[s.row]; s.tip(''); s.draw(); s.reframe(500);
          await Promise.all(B.map((v, j) => { v.out = false; v.u.setText(m.words[j]); v.u.set('idle', 0); v.u.glow(1, 0); return s.w(v.u.rise(620 + j * 110)); })); s.busy = false; return;
        }
        q.u.set('bad', 120); s.sfx('bust_wrong'); await s.w(q.u.shake()); await s.wait(250); calm(s, q.o, 400); q.out = true;
        await s.slip(`「${r.words[i]}」和另外兩個是同一類。`); if (!s.over) s.offs.push(kit.later(450, () => { if (S === s && q.out && !s.told) q.u.glow(.25, 300); }));
      }
      const hw = port ? 2.35 : 5.35, tall = 3.05 * k;
      return {
        view: { dir: [0, port ? .14 : .1, 1], look: [0, port ? 2.6 : 1.8, -.8], fov: 38, pts: port ? [...box(-hw, hw, 0, tall, .9), ...box(-hw, hw, UP, UP + tall, -1.3)] : box(-hw, hw, 0, UP + tall, -.3) },
        est: { dir: [-.7, .1, 1], look: [place(1)[0], UP + 1.7 * k, place(1)[2]], fov: 38, pts: box(place(1)[0] - 1.6, place(1)[0] + 1.6, UP + .2, UP + tall, place(1)[2]) },
        state: () => ({ want: p.rounds[s.row].a, out: B.map(v => v.out) }),
        async finale(ok) {
          if (!ok) { const i = p.rounds[s.row].a; s.sfx('bust_sink'); await s.w(B[i].u.sink(1200)); B.forEach((v, j) => { if (j !== i) v.u.set('ok', 260); }); await s.wait(1100); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); B.forEach(v => v.u.glow(2.2, 400)); s.sfx('stone_slide'); kit.shake(.3); await s.wait(700);
          await clearAway(s, door, 8); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 韻腳之泉
    rhymes(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, yF = port ? 2.1 : 1.5, zF = port ? -2.4 : -2.5, k = port ? 1.1 : 1.15, w = port ? 2.2 : 2.6, gap = port ? 2.35 : 3.5, F = kit.prop.spring({ text: p.rounds[0].w }), u = F.userData, door = gemDoor(s, -4.4, 3), H = []; let sel = -1;
      s.rise(s.add(kit.prop.tile({ w: 4.6, d: 3.3, h: yF }), 0, 0, zF), 40, -4); s.add(F, 0, yF, zF); F.scale.setScalar(k); s.rise(F, 120, -6, 1400);
      for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: port ? .7 : 1 }), q * (port ? 2.85 : 4.2), 0, port ? -2.2 : -1.9), 100, -1.8);
      hover(F, 1.6); s.center('spring', F, 1.5 * k); kit.onPick(F, () => { if (s.live && !s.busy) s.recite(false); });
      s.onVoice = (voice, said) => { if (voice === 'guide' && !s.shellTalk) s.w(u.ripple(1000)); };
      // the word plate stands clear of the rocks the shell lies on
      function front(o) {
        const pv = o.children.find(c => c.isGroup && Math.abs(c.rotation.x + .2) < .01); if (!pv) return; pv.children.forEach(c => { c.position.z += .3; });
        [[w - .06, .66, 'gold', .27], [w - .16, .55, 'stoneDark', .3]].forEach(([x, y, m, z]) => { const g = new s.T.BoxGeometry(x, y, .16), me = new s.T.Mesh(g, m === 'gold' ? kit.mat(m) : ink); me.position.z = z; me.userData.shared = true; s.owned.push(g); pv.add(me); });
      }
      const ink = new s.T.MeshBasicMaterial({ color: 0x120c0b }); s.owned.push(ink);
      const place = i => [(i - 1) * gap, 0, port ? 1.2 : 1.2 + Math.abs(i - 1) * .1];
      p.rounds[0].says.forEach((t, i) => { const o = kit.prop.shell({ text: t, w }); front(o); s.add(o, ...place(i)); s.rise(o, 500 + i * 130, -3.5, 950); hover(o, 1.8, () => (i === sel ? 1.8 : 1)); s.center('shell:' + i, o, .5); touchBox(s, o, w, 2, 1.1); kit.onPick(o, () => tap(i)); H.push({ o, u: o.userData, out: false }); });
      const button = s.el.act; button.style.display = 'none';
      const say = async i => { s.shellTalk = true; s.sfx('shell_ring', { pitch: i * 2, vol: .5 }); s.w(H[i].u.ring(900)); await Promise.race([s.w(s.speak(p.rounds[s.row].says[i], true, 'guide')), s.wait(2500)]); s.shellTalk = false; };
      function mark(i) { if (sel >= 0) H[sel].u.set('idle', 140); sel = i; if (i >= 0) H[i].u.set('hover', 140); button.disabled = sel < 0; }
      // once the hint is taken a tap only plays the word, and the button makes the choice
      function tap(i) { if (!s.live || s.busy || H[i].out) return; if (!s.zhOn) { choose(i); return; } s.hush(); mark(i); say(i); }
      s.hintStone = () => { button.style.display = ''; button.disabled = true; s.tip('點貝殼聽聲音，選好再按下面的按鈕。', '', 7000); };
      async function choose(i) {
        s.busy = true; s.hush(); if (sel >= 0) mark(-1); const r = p.rounds[s.row], t = r.says[i], q = H[i]; q.u.glow(2, 120);
        if (t === r.a) {
          s.sfx('rhyme_ok', { pitch: s.row * 2 }); s.w(q.u.ring(1100)); s.w(u.ripple(1300)); q.u.set('ok', 200); F.userData.set && F.userData.set('ok', 200); door.userData.gem(s.row, 1); s.burst([q.o.position.x, 1.7, q.o.position.z + .7], s.pal.glow, 50, { speed: 2 }); H.forEach((v, j) => { if (j !== i && !v.out) v.u.glow(.25, 300); }); s.told = true; s.draw(); s.reframe(500); s.tip('兩個字押韻，聽聽看。', 'good', 9000);
          s.shellTalk = true; await hear(s, r.pair, 2300); s.shellTalk = false; if (s.row === 2) { s.solve(); return; }
          s.sfx('stone_sink', { vol: .5 }); await Promise.all(H.map((v, j) => s.w(kit.tween(v.o, { 'position.y': -3.4 }, 520 + j * 60, 'in')))); s.row++; s.told = false; const m = p.rounds[s.row]; F.userData.set && F.userData.set('idle', 200); u.setText(m.w);
          H.forEach((v, j) => { v.out = false; v.u.setText(m.says[j]); v.u.set('idle', 0); v.u.glow(1, 0); s.w(kit.tween(v.o, { 'position.y': 0 }, 620 + j * 110, 'back')); }); s.tip(''); s.draw(); s.reframe(500); button.disabled = true; await s.wait(900); s.busy = false; s.recite(false); return;
        }
        // hear for yourself that it does not rhyme
        q.out = true; q.u.set('bad', 140); s.sfx('rhyme_wrong'); await s.wait(350); await say(i); calm(s, q.o, 400); if (await s.slip(`「${t}」和「${r.w}」不押韻。拼法像，聲音不一定像。`)) return; s.offs.push(kit.later(450, () => { if (S === s && q.out) q.u.glow(.25, 300); })); button.disabled = true;
      }
      const hw = gap + w / 2;
      return {
        act() { if (sel >= 0) choose(sel); },
        view: { dir: [0, port ? .24 : .2, 1], look: [0, 1.8, 0], fov: 38, pts: [...box(-hw, hw, 0, 2.1, 1.7), ...box(-1.9, 1.9, yF, yF + 2.5 * k, zF - .6)] },
        est: { dir: [.4, .3, 1], look: [0, yF + 1.1, zF], fov: 38, pts: box(-2, 2, yF, yF + 2.8, zF) },
        state: () => ({ want: p.rounds[s.row].says.indexOf(p.rounds[s.row].a), out: H.map(v => v.out), sel }),
        async finale(ok) {
          button.style.display = 'none';
          if (!ok) { const r = p.rounds[s.row], v = H[r.says.indexOf(r.a)]; v.u.set('ok', 200); s.sfx('shell_ring'); s.w(v.u.ring(1000)); await s.wait(1400); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); s.w(u.ripple(1400)); s.sfx('rhyme_ok'); s.burst([0, yF + 1, zF + 1], s.pal.glow, 110, { speed: 2.4, up: 3, life: 1.7 }); await s.wait(1000);
          await clearAway(s, door, 7.5); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 驛站告示板
    ledger(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, zB = port ? -1.7 : -2.3, yB = port ? 1.15 : .75, k = port ? 1 : 1.12, w = port ? 5.5 : 5.8, h = port ? 3.7 : 3.3, sheet = r => ({ title: r.title, cols: r.cols, rows: r.rows }), N = kit.prop.board({ ...sheet(p.rounds[0]), w, h }), u = N.userData, door = gemDoor(s, -4, 2);
      s.rise(s.add(kit.prop.tile({ w: port ? 6.6 : 8, d: 1.5, h: yB }), 0, 0, zB), 40, -3); s.add(N, 0, yB, zB); N.scale.setScalar(k); s.rise(N, 120, -7.5, 1500); s.offs.push(kit.later(1500, () => s.sfx('board_flip')));
      if (!port) for (const q of [-1, 1]) s.rise(s.add(kit.prop.brazier({ s: 1.1 }), q * 5, 0, -2), 100, -1.8);
      const P = plaques(s, p.rounds[0].says, tap, { row: 1, w: 2.12, gap: 2.32, h: 1.15 });
      async function tap(i) {
        if (!s.live || s.busy || P.out(i)) return; s.busy = true; const r = p.rounds[s.row], t = r.says[i];
        if (await P.press(i, t === r.a, ['board_ok', 'board_wrong'])) {
          r.mark.forEach(j => u.mark(j, -1, 'ok')); s.told = true; door.userData.gem(s.row, 1); s.draw(); s.reframe(500); s.tip('看懂告示板了。', 'good', 9000); await s.wait(2600);
          if (s.row === 1) { s.solve(); return; }
          await P.clear(); s.row++; s.told = false; const m = p.rounds[s.row]; s.sfx('board_flip'); await s.w(u.setData(sheet(m), 560)); s.tip(''); s.draw(); s.reframe(500); await P.deal(m.says); s.busy = false; return;
        }
        await s.slip('告示板上不是這樣寫的。再看一次表格和問題。');
      }
      const hw = port ? 3.42 : 3.6, top = yB + (h + 1.55) * k;
      return {
        view: { dir: [0, port ? .1 : .08, 1], look: [0, 2.4, 0], fov: 38, pts: port ? [...box(-hw, hw, 0, 1.2, 1.4), ...box(-3.15, 3.15, yB, top, zB)] : [...P.frame(top, zB), ...box(-hw, hw, yB, top, zB)] },
        est: { dir: [-.45, .04, 1], look: [0, yB + u.faceY * k, zB], fov: 38, pts: box(-3, 3, yB + .8, top, zB) },
        state: () => ({ want: p.rounds[s.row].says.indexOf(p.rounds[s.row].a), out: P.outs() }),
        async finale(ok) {
          const r = p.rounds[s.row]; if (!ok) { r.mark.forEach(j => u.mark(j, -1, 'ok')); await P.reveal(r.says.indexOf(r.a)); }
          for (let i = 0; i < 2; i++) door.userData.gem(i, 1); u.glow(2, 300); s.sfx('board_ok'); s.burst([0, yB + u.faceY * k, zB + .8], s.pal.gold, 80, { speed: 2.4, spread: 2, life: 1.5 }); await s.wait(800);
          await clearAway(s, door, 8.5); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 對映之鏡
    mirrors(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, yM = port ? 1.7 : .55, zM = port ? -2.2 : -2, k = port ? 1.05 : 1, w = port ? 2.05 : 2.4, gap = port ? 2.42 : 3.3, SIGN = { opp: '相反', syn: '相同' }, M = kit.prop.mirror({ text: p.rounds[0].w, label: SIGN[p.rounds[0].mode] }), u = M.userData, door = gemDoor(s, -4.3, 3);
      plinth(s, 4.2, 1.8, yM, zM); s.add(M, 0, yM, zM); M.scale.setScalar(k); s.rise(M, 120, -6.5, 1400); fires(s, port ? 2.7 : 4.4, -2.2, port ? .7 : 1);
      legible(s, u, '6,10,20', .6);
      hover(M, 1.5); s.center('mirror', M, 2.1 * k); kit.onPick(M, () => { if (s.live && !s.busy) s.recite(false); });
      const D = deck(s, { name: 'shard', make: t => kit.prop.shard({ text: t, w }), place: i => [(i - 1) * gap, 0, 1.3 + Math.abs(i - 1) * .12], box: [w, 2.2, .7], dy: 1.25, tap }); D.lay(p.rounds[0].says, 500);
      async function tap(i, v) {
        s.busy = true; s.hush(); const r = s.r(); v.u.glow(2, 120);
        if (v.t === r.a) {
          v.u.set('ok', 200); s.sfx('mirror_ok', { pitch: s.row * 2 }); s.w(u.flash('ok', 1100)); D.only(i); s.burst(v.u.center(), s.pal.glow, 50, { speed: 2 }); solved(s, door, r.mode === 'opp' ? '正好相反，聽聽這一對。' : '意思相同，聽聽這一對。');
          await hear(s, r.pair, 2300); const was = r.mode; await onward(s, D, m => m.says, m => { u.setText(m.w, SIGN[m.mode]); }); if (S === s && !s.over && s.r().mode !== was) s.tip(s.r().mode === 'opp' ? '注意，這一題改找意思「相反」的字。' : '注意，這一題改找意思「相同」的字。', 'warn', 7000); return;
        }
        v.out = true; v.u.set('bad', 100); s.sfx('mirror_wrong'); s.w(u.flash('bad', 800)); await s.wait(320); s.sfx('shard_break'); kit.offPick(v.o); await s.w(v.u.shatter(800)); v.o.visible = false;
        await s.slip(r.mode === 'opp' ? `「${v.t}」不是「${r.w}」的相反詞。` : `「${v.t}」和「${r.w}」意思不同。`);
      }
      const hw = gap + w / 2, top = yM + 4.1 * k;
      return {
        view: { dir: [0, port ? .12 : .08, 1], look: [0, 2.4, 0], fov: 38, pts: [...box(-hw, hw, .3, 2.1, 1.5), ...box(-1.6, 1.6, yM, top, zM)] },
        est: { dir: [.5, .06, 1], look: [0, yM + 2.3, zM], fov: 38, pts: box(-1.8, 1.8, yM + .3, top, zM) },
        state: () => ({ want: s.r().says.indexOf(s.r().a), out: D.outs() }),
        async finale(ok) {
          if (!ok) { const v = D.all().find(q => q.t === s.r().a); v.u.set('ok', 200); v.u.glow(2.2, 200); s.w(u.flash('ok', 1200)); s.sfx('mirror_ok'); await s.wait(1500); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); s.w(u.flash('ok', 900)); s.burst([0, yM + 2.2, zM + .8], s.pal.glow, 100, { speed: 2.6, up: 1, life: 1.6 }); await s.wait(900);
          await clearAway(s, door, 8); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 方位祭壇
    altar(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, V = s.T.Vector3, zA = -.5, k = port ? 1 : 1.12, A = {}, door = gemDoor(s, -4.6, 3), HOME = new V(0, .05, 3.05), G = kit.prop.gem({}), g = G.userData; let cur = null, left = [], held = false, picked = false, over = null;
      for (const r of p.rounds) if (!A[r.scene]) { const a = A[r.scene] = kit.prop.altar({ scene: r.scene }); s.add(a, 0, 0, zA); a.scale.setScalar(k); a.visible = false; kit.onPick(a, (_, e) => tapAt(e)); s.objs.push(...a.userData.ids.map(id => { const m = a.userData.spot(id); kit.onPick(m, (_h, e) => tapAt(e)); return m; })); }
      s.rise(s.add(kit.prop.tile({ w: 6.2 * k, d: .4, h: 2.7 }), 0, 0, zA - 2.4 * k), 60, -4);   // a wall of its own, so that nothing of the room is taken for a landmark
      s.add(G, HOME.x, HOME.y, HOME.z); g.home = HOME.clone(); s.rise(G, 900, -2.6, 900); touchBox(s, G, 1.15, 1.3, .8); s.center('gem', G, .5); hover(G, 1.8, () => (picked ? 1.8 : 1)); if (!port) fires(s, 5, -1.6, 1);
      const xy = e => { const q = s.o.hostEl.getBoundingClientRect(); return { x: e.clientX - q.left, y: e.clientY - q.top, w: q.width, h: q.height }; }, U = () => cur.userData, local = id => kit.stage.worldToLocal(U().spot(id).userData.world());
      const ghost = v => kit.toScreen(v.clone().add(new V(0, .5 * k, 0)));
      // the tap belongs to the place it is nearest to on the screen, whatever the finger strikes first
      function under(m) { let best = null, bd = Math.max(44, m.h * .07); for (const id of left) { const q = ghost(U().spot(id).userData.world()), d = Math.hypot(q.x - m.x, q.y - m.y); if (d < bd) { bd = d; best = id; } } return best; }
      function choose(v) { picked = v; g.set(v ? 'hover' : 'idle', 140); g.glow(v ? 1.8 : 1, 140); if (v) s.tip('再點你要放的位置。', '', 5000); }
      function tapAt(e) { if (!s.live || s.busy || held) return; const id = under(xy(e)); if (!id) return; if (!picked) { s.sfx('ui_tap'); s.tip('先點寶石，再點位置。', '', 4000); s.burst([HOME.x, .7, HOME.z], s.pal.glow, 16, { speed: 1 }); return; } put(id); }
      kit.onPick(G, (_, e) => {
        if (!s.live || s.busy) return; if (picked) { const m = xy(e), id = under(m), q = ghost(G.position); if (id) { const t = ghost(U().spot(id).userData.world()); if (Math.hypot(t.x - m.x, t.y - m.y) < Math.hypot(q.x - m.x, q.y - m.y)) { put(id); return; } } }
        s.sfx('ui_tap'); choose(!picked);
      });
      const light = id => { if (over === id) return; if (over && U().spot(over)) U().spot(over).userData.set('idle', 120); over = id; if (id) U().spot(id).userData.set('hover', 120); };
      { // the gem hangs from the finger in an upright plane in front of everything
        const ray = new s.T.Raycaster(), cv = new s.T.Vector2(), pl = new s.T.Plane(new V(0, 0, 1), -2.3), v = new V(); let from = null;
        kit.onDrag(G, {
          raw: 1, start: () => { from = null; held = false; },
          move: (_, e) => {
            if (!e) return; if (!s.live || s.busy) { from = null; held = false; return; } const m = xy(e); if (!from) { from = m; return; }
            if (!held) { if (Math.hypot(m.x - from.x, m.y - from.y) < 9) return; held = true; choose(false); g.set('hover', 120); s.sfx('ui_tap'); }
            ray.setFromCamera(cv.set(m.x / m.w * 2 - 1, 1 - m.y / m.h * 2), kit.camera); if (!ray.ray.intersectPlane(pl, v)) return; kit.stage.worldToLocal(v); kit.tween(G, { 'position.x': clamp(v.x, -5, 5), 'position.y': clamp(v.y - .5, 0, 6), 'position.z': 2.3 }, 0); G.updateMatrixWorld(true); light(U().near(G.getWorldPosition(new V())));
          },
          end: () => { if (!held) return; held = false; if (S !== s || !s.live || s.busy) return; G.updateMatrixWorld(true); const id = U().near(G.getWorldPosition(new V())); light(null); if (id) put(id); else { g.set('idle', 120); s.w(g.goHome(380)); } },
        });
      }
      function stand(r, wait) { // the scene of this round comes up, with its four places
        for (const n in s.at) if (/^spot:/.test(n)) delete s.at[n];
        const a = A[r.scene], fresh = a !== cur; cur = a; left = r.spots.slice(); a.visible = true; U().show(left); U().ids.forEach(id => { const m = U().spot(id); m.userData.take(false); m.userData.set('idle', 0); s.center('spot:' + id, m, .5 * k); }); a.position.y = 0; if (fresh) s.rise(a, wait, -4, 1200);
      }
      stand(p.rounds[0], 100);
      async function put(id) {
        s.busy = true; s.hush(); choose(false); const r = s.r(), m = U().spot(id).userData, ok = id === r.a; m.set('hover', 100); await s.w(g.moveTo(local(id), 420));
        if (ok) {
          m.take(true); s.sfx('gem_place', { pitch: s.row * 2 }); m.set('ok', 160); s.w(g.land(600)); left.forEach(q => { if (q !== id) U().spot(q).userData.set('dim', 300); }); s.burst(m.world().add(new V(0, .6, 0)), s.pal.glow, 50, { speed: 2 }); s.sfx('rune_right', { pitch: s.row * 3 }); solved(s, door, '放對位置了。'); await s.wait(2300);
          if (s.row === 2) { s.solve(); return; }
          s.w(g.goHome(500)); m.take(false); s.row++; s.told = false; const q = s.r(), old = cur; if (A[q.scene] !== old) { s.sfx('stone_slide', { vol: .5 }); await s.w(kit.tween(old, { 'position.y': -4.4 }, 650, 'in')); old.visible = false; } stand(q, 0); s.tip(''); s.draw(); s.reframe(500); await s.wait(1250); s.busy = false; s.recite(false); return;
        }
        m.set('bad', 100); s.sfx('gem_wrong'); await s.w(g.land(500, 'bad')); await s.wait(150); left = left.filter(q => q !== id); m.set('idle', 0); U().show(left); s.w(g.goHome(480)); await s.slip('不是那裡。再聽一次，看看寶石該放哪個位置。');
      }
      const top = port ? 3.05 : 3.2;
      return {
        view: { dir: [0, port ? .42 : .36, 1], look: [0, 1.2, 0], fov: 38, pts: [...box(-2.75 * k, 2.75 * k, .1, .9, zA + .05), ...box(-1.3, 1.3, 1, top * k, zA - .9), ...box(-.6, .6, 0, 1, HOME.z + .3)] },
        est: { dir: [.55, .3, 1], look: [0, 1, zA], fov: 38, pts: box(-2.8, 2.8, .2, 2.6, zA) },
        state: () => ({ want: s.r().a, spots: left.slice(), scene: s.r().scene, picked, gem: G.position.toArray().map(q => +q.toFixed(2)) }),
        async finale(ok) {
          if (!ok) { const r = s.r(), m = U().spot(r.a).userData; await s.wait(400); await s.w(g.moveTo(local(r.a), 700)); m.take(true); m.set('ok', 200); s.sfx('gem_place'); await s.w(g.land(600)); await s.wait(900); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); g.glow(2.4, 300); s.burst(G.getWorldPosition(new V()).add(new V(0, .6, 0)), s.pal.gold, 90, { speed: 2.4, up: 2, life: 1.6 }); await s.wait(800);
          for (const n in A) A[n].userData.show([]); await clearAway(s, door, 6); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 回聲之谷
    echoes(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, yC = port ? 1.35 : .5, zC = port ? -2.5 : -2.3, k = port ? 1.02 : 1.08, C = kit.prop.cliff({ text: p.rounds[0].s, w: port ? 4.9 : 6.2, h: port ? 2.2 : 2.1 }), u = C.userData, w = port ? 2.22 : 2.7, gap = port ? 2.55 : 3.5, door = gemDoor(s, -4.6, 3);
      plinth(s, port ? 6.4 : 7.8, 1.9, yC, zC); s.add(C, 0, yC, zC); C.scale.setScalar(k); s.rise(C, 120, -7, 1500); if (!port) fires(s, 5.2, -1.8, 1); legible(s, u, '232,208,150', .72); s.center('cliff', C, 1.95 * k);
      const D = deck(s, { name: 'stone', make: t => kit.prop.echoStone({ text: t, w }), place: i => [(i - 1) * gap, 0, 1.3 + Math.abs(i - 1) * .15], box: [w + .1, 1.7, 1], dy: .92, tap }); D.lay(p.rounds[0].says, 550);
      async function tap(i, v) {
        s.busy = true; s.hush(); const r = s.r(); s.sfx('echo_ring', { pitch: i * 2 }); s.w(v.u.ring(900)); await s.wait(380);
        if (v.t === r.a) {
          v.u.set('ok', 200); D.only(i); s.sfx('echo_ok', { pitch: s.row * 2 }); s.w(u.ring(1200)); await s.w(u.carve(r.a, 700)); u.set('ok', 250); solved(s, door, r.why); await hear(s, r.full, 2800); await onward(s, D, m => m.says, m => { u.set('idle', 250); u.setText(m.s); }); return;
        }
        v.out = true; v.u.set('bad', 120); s.sfx('echo_wrong'); v.u.shake(); await s.wait(500); kit.offPick(v.o); s.w(v.u.sink(800)); await s.slip(`「${v.t}?」接不上前面那句話。`);
      }
      const hw = gap + w / 2 + .1, cw = (port ? 3 : 3.7) * k;
      return {
        view: { dir: [0, port ? .14 : .08, 1], look: [0, 2, 0], fov: 38, pts: [...box(-hw, hw, 0, 1.6, 1.7), ...box(-cw, cw, yC, yC + 3.5 * k, zC)] },
        est: { dir: [-.45, .05, 1], look: [0, yC + 2 * k, zC], fov: 38, pts: box(-cw, cw, yC + .5, yC + 3.6 * k, zC) },
        state: () => ({ want: s.r().says.indexOf(s.r().a), out: D.outs() }),
        async finale(ok) {
          if (!ok) { const r = s.r(), v = D.all().find(q => q.t === r.a); v.u.set('ok', 200); s.sfx('echo_ring'); s.w(v.u.ring(900)); await s.w(u.carve(r.a, 700)); u.set('ok', 250); await s.wait(1200); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); s.w(u.ring(1300)); s.sfx('echo_ok'); kit.shake(.25); s.burst([0, yC + 2, zC + 1], s.pal.glow, 100, { speed: 2.6, spread: 2, life: 1.6 }); await s.wait(900);
          await clearAway(s, door, 8); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 重音之鼓
    drums(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, n = p.rounds[0].says.length, yG = port ? 2.7 : 3, zG = port ? -2.6 : -2.6, k = port ? 1 : 1.05, wOf = m => (port ? Math.min(2.1, 7.5 / m - .12) : 2.2), gapOf = m => wOf(m) + (port ? (m > 3 ? .1 : .3) : .55), G = kit.prop.gong({}), u = G.userData, door = gemDoor(s, -4.8, 3); let beat = 0;
      plinth(s, 4.6, 1.8, yG, zG); s.add(G, 0, yG, zG); G.scale.setScalar(k); s.rise(G, 120, -6.5, 1400); fires(s, port ? 2.8 : 4.3, -2, port ? .7 : 1);
      hover(G, 1.6); s.center('gong', G, 1.57 * k); kit.onPick(G, () => { if (s.live && !s.busy) s.recite(false); });
      s.onVoice = voice => { if (voice === 'guide') { s.sfx('gong_strike', { vol: .35 }); s.w(u.strike(1200)); } };
      const D = deck(s, { name: 'drum', make: t => kit.prop.drum({ text: t, w: wOf(n) }), place: (i, m) => [(i - (m - 1) / 2) * gapOf(m), 0, 1.1 + Math.abs(i - (m - 1) / 2) * .12], box: [wOf(n), 2.5 * wOf(n) / 1.8, 1.1], dy: 1.3, tap }); D.lay(p.rounds[0].says, 500);
      // the hint lets the drums play the rhythm of the word, twice, without a sound
      async function pulse(times) { const id = ++beat, row = s.row, same = () => S === s && id === beat && s.row === row && !s.busy; for (let q = 0; q < times; q++) { const L = D.all(); for (let i = 0; i < L.length; i++) { if (!same()) return; s.w(L[i].u.beat(i === s.r().a)); await s.wait(i === s.r().a ? 620 : 380); } await s.wait(700); } }
      s.hintStone = () => pulse(2);
      async function tap(i, v) {
        beat++; s.busy = true; s.hush(); const r = s.r();
        if (i === r.a) {
          s.sfx('drum_strong', { pitch: s.row }); s.w(v.u.beat(true)); v.u.set('ok', 200); D.only(i); s.sfx('rune_right', { pitch: s.row * 3 }); solved(s, door, `重音在「${r.says[i]}」。再聽一次。`); await s.wait(650); await hear(s, r.w, 1900); await onward(s, D, m => m.says); if (S === s && !s.over && s.zhOn) pulse(1); return;
        }
        v.out = true; s.sfx('drum_hit'); s.w(v.u.beat(false)); v.u.set('bad', 120); v.u.shake(); await s.wait(600); calm(s, v.o, 400); kit.offPick(v.o); s.offs.push(kit.later(450, () => { if (S === s && v.out && !s.over) v.u.glow(.25, 300); })); await s.slip(`「${r.says[i]}」這個音節唸得比較輕。點大鑼再聽一次。`);
      }
      const hw = (n - 1) / 2 * gapOf(n) + wOf(n) / 2, dh = 2.6 * wOf(n) / 1.8;
      return {
        view: { dir: [0, port ? .14 : .1, 1], look: [0, 2.2, 0], fov: 38, pts: [...box(-Math.max(hw, 2.6), Math.max(hw, 2.6), 0, dh, 1.4), ...box(-2, 2, yG, yG + 3.4 * k, zG)] },
        est: { dir: [.45, .08, 1], look: [0, yG + 1.6, zG], fov: 38, pts: box(-2.1, 2.1, yG, yG + 3.4, zG) },
        state: () => ({ want: s.r().a, out: D.outs() }),
        async finale(ok) {
          beat++; if (!ok) { const v = D.all()[s.r().a]; s.sfx('drum_strong'); s.w(v.u.beat(true)); v.u.set('ok', 200); await s.wait(1300); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); s.sfx('gong_strike'); s.w(u.strike(1600)); s.burst([0, yG + 1.6, zG + .8], s.pal.gold, 100, { speed: 2.8, up: 1, life: 1.6 }); await s.wait(1000);
          await clearAway(s, door, 8); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 律令石柱
    decrees(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, yP = port ? 1.7 : .75, zP = port ? -2 : -2.2, N = kit.prop.parchment({ text: p.rounds[0].s, w: port ? 4.1 : 5.2, h: port ? 1.85 : 1.75 }), u = N.userData, w = port ? 2.4 : 2.8, gap = port ? 2.52 : 3.6, door = gemDoor(s, -4.4, 3);
      plinth(s, port ? 5.2 : 6.6, 1.8, yP, zP); s.add(N, port ? -.12 : 0, yP, zP); legible(s, u, '232,208,150', .72); s.rise(N, 120, -6, 1400); fires(s, port ? 2.95 : 4.9, -2.3, port ? .7 : 1);
      const D = deck(s, { name: 'pillar', make: t => kit.prop.pillar({ text: t, w }), place: i => [(i - 1) * gap, 0, 1.6 + Math.abs(i - 1) * .12], box: [w, 2.4, 1], dy: 1.02, tap }); D.lay(p.rounds[0].says, 550); s.offs.push(kit.later(600, () => s.sfx('pillar_rise', { vol: .6 })));
      async function tap(i, v) {
        s.busy = true; s.hush(); const r = s.r(); v.u.glow(2, 120); s.sfx('ui_tap'); await s.wait(160);
        if (v.t === r.a) { v.u.set('ok', 200); v.u.glow(2.4, 300); D.only(i); s.sfx('pillar_rise', { pitch: s.row * 2 }); s.sfx('rune_right', { pitch: s.row * 3 }); u.stamp(r.a); u.set('ok', 260); s.burst([v.o.position.x, 2.3, v.o.position.z], s.pal.glow, 50, { speed: 2, up: 1.4 }); solved(s, door, r.why); await hear(s, r.full, 3000); await onward(s, D, m => m.says, m => { u.set('idle', 250); s.sfx('page_turn'); u.setText(m.s); s.sfx('pillar_rise', { vol: .5 }); }); return; }
        v.out = true; kit.offPick(v.o); u.stamp(v.t); u.set('bad', 120); s.sfx('pillar_crack'); await s.w(v.u.crack(700)); await s.wait(250); u.stamp(''); calm(s, N, 400); s.w(v.u.sink(700)); await s.slip(`用「${v.t}」和這個情況不合。`);
      }
      const hw = gap + w / 2 + (port ? 0 : .3);
      return {
        view: { dir: [0, port ? .22 : .16, 1], look: [0, 1.9, 0], fov: 38, pts: [...box(-hw, hw, 0, 2.2, 1.9), ...box(port ? -2.5 : -3.1, port ? 2.75 : 3.2, yP + 1, yP + 2.9, zP)] },
        est: { dir: [.45, .16, 1], look: [0, yP + 1.9, zP], fov: 38, pts: box(-2.7, 2.7, yP + .7, yP + 2.9, zP) },
        state: () => ({ want: s.r().says.indexOf(s.r().a), out: D.outs() }),
        async finale(ok) {
          if (!ok) { const r = s.r(), v = D.all().find(q => q.t === r.a); v.u.set('ok', 200); v.u.glow(2.4, 300); u.stamp(r.a); u.set('ok', 260); s.sfx('pillar_rise'); await s.wait(1700); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); u.glow(2.2, 300); kit.shake(.25); s.burst([0, yP + 2, zP + .8], s.pal.gold, 90, { speed: 2.4, up: 1.8, life: 1.6 }); await s.wait(900);
          await clearAway(s, door, 8); await openDoor(s, door);
        },
      };
    },

    // ------------------------------------------------------------ 雙生之井
    twins(s) {
      sessionVerbs(s);
      const { kit, plan: p, port } = s, yP = port ? 3 : 1.9, zP = port ? -2.4 : -2.6, N = kit.prop.parchment({ text: p.rounds[0].s, w: port ? 4.1 : 5, h: 1.8 }), u = N.userData, W = kit.prop.well({}), zW = m => (m > 2 ? (port ? -.3 : -.4) : .5), w = port ? 2.2 : 2.4, door = gemDoor(s, -4.6, 3);
      plinth(s, port ? 5.2 : 6.4, 1.8, yP, zP); s.add(N, port ? -.12 : 0, yP, zP); legible(s, u, '232,208,150', .72); s.rise(N, 120, -6.5, 1400); { const t = kit.prop.tile({ w: 3.7, d: 2.9, h: .75 }); t.position.y = -.75; W.add(t); s.add(W, 0, .75, zW(p.rounds[0].says.length)); s.rise(W, 220, -3.4, 1200); } if (!port) fires(s, 4.8, -2.2, 1);
      hover(W, 1.5); s.center('well', W, 1.1); kit.onPick(W, () => { if (s.live && !s.busy) s.recite(false); });
      const D = deck(s, { name: 'bucket', make: t => kit.prop.bucket({ text: t, w }), place: (i, m) => (m > 2 ? [(i - 1) * (port ? 2.45 : 3.1), 0, 2 + Math.abs(i - 1) * (port ? 0 : -.2)] : [(i - .5) * (port ? 4.9 : 6), 0, port ? 1.7 : 1.3]), box: [w, 1.9, 1.2], dy: .66, tap }); D.lay(p.rounds[0].says, 550);
      s.onVoice = voice => { if (voice === 'guide' && !s.told) s.w(W.userData.splash('ok', 1100)); };
      async function tap(i, v) {
        s.busy = true; s.hush(); const r = s.r(); v.u.glow(1.9, 120);
        if (v.t === r.a) { D.only(i); s.told = true; u.stamp(r.a); u.set('ok', 260); s.sfx('well_drop'); await s.w(v.u.lower(W, 1500)); s.sfx('well_ok', { pitch: s.row * 2 }); s.burst([0, 2.1, W.position.z], s.pal.glow, 50, { speed: 1.8, up: 2 }); await s.w(v.u.raise(1100)); v.u.set('ok', 200); solved(s, door, '拼對了，聽聽整句話。'); await hear(s, r.full, 2600); await onward(s, D, m => m.says, m => { u.set('idle', 250); s.sfx('page_turn'); u.setText(m.s); s.w(kit.tween(W, { 'position.z': zW(m.says.length) }, 600, 'inOut')); }); return; }
        v.out = true; kit.offPick(v.o); u.stamp(v.t); u.set('bad', 120); s.sfx('well_wrong'); await s.w(v.u.spill(1000)); u.stamp(''); calm(s, N, 400); D.drop(v); await s.slip(`聲音一樣，但「${v.t}」不是這句話要的意思。`);
      }
      const hw = port ? 3.6 : 4.3;
      return {
        view: { dir: [0, port ? .24 : .18, 1], look: [0, 1.9, 0], fov: 38, pts: [...box(-hw, hw, 0, 1.8, 2.1), ...box(port ? -2.5 : -3, port ? 2.75 : 3.1, yP + 1, yP + 2.9, zP)] },
        est: { dir: [-.45, .3, 1], look: [0, 1.2, 0], fov: 38, pts: box(-2.3, 2.3, 0, 2.4, 0) },
        state: () => ({ want: s.r().says.indexOf(s.r().a), out: D.outs() }),
        async finale(ok) {
          if (!ok) { const r = s.r(), v = D.all().find(q => q.t === r.a); u.stamp(r.a); u.set('ok', 260); s.sfx('well_drop'); await s.w(v.u.lower(W, 1300)); s.sfx('well_ok'); await s.w(v.u.raise(1000)); v.u.set('ok', 200); await s.wait(900); }
          for (let i = 0; i < 3; i++) door.userData.gem(i, 1); s.w(W.userData.splash('ok', 1200)); s.burst([0, 2.1, W.position.z], s.pal.glow, 110, { speed: 2.2, up: 3, life: 1.7 }); await s.wait(900);
          await clearAway(s, door, 8); await openDoor(s, door);
        },
      };
    },
  };

  return { types: TYPES, start, stop, voiceLines, selfTest };
})();
