/* ===== Empire English =====
   Castle defense: enemies march down the road to the player's castle; answering English questions
   (vocabulary / dialogues / grammar / daily-life English) fires the castle's engine at the one in front.
   Progress persists in localStorage.

   This file is every rule, the HUD and the question panel. Enemy positions are plain numbers (e.z). What it
   looks like is a `scene` that is only told what happened: EmpireArt.open() (js/empire-art.js, the 3D
   battlefield) or, without WebGL, laneScene() below, a flat emoji road with the same calls. The one thing that
   waits for the picture is the march (≤ 9 s while an age is being built). window.__empTest = test hooks.
*/

const EmpireGame = (() => {
  const SAVE_KEY = 'english_savior_empire';

  // ===== Ages (difficulty tiers) =====
  const AGES = [
    { id: 1, name: '黑暗時代', icon: '🌑', xp: 10, waveBonus: 5 },
    { id: 2, name: '封建時代', icon: '🏘️', xp: 15, waveBonus: 10 },
    { id: 3, name: '城堡時代', icon: '🏰', xp: 20, waveBonus: 15 },
    { id: 4, name: '帝王時代', icon: '👑', xp: 25, waveBonus: 20 },
  ];
  const WAVES_PER_AGE = 3;
  const MAX_HP = 10;
  const PATH_START_Z = -78;   // enemy spawn
  const CASTLE_LINE_Z = 6;    // reaching this = castle takes damage

  // Enemy archetypes
  const ENEMY_TYPES = {
    militia: { name: '民兵', icon: '🪓', speed: 2.0, hp: 1, damage: 1, scale: 1.0 },
    archer:  { name: '弓箭手', icon: '🏹', speed: 2.4, hp: 1, damage: 1, scale: 1.0 },
    knight:  { name: '騎士', icon: '🛡️', speed: 2.9, hp: 1, damage: 2, scale: 1.15 },
    ram:     { name: '攻城槌', icon: '🪵', speed: 1.1, hp: 3, damage: 3, scale: 1.0 },
  };

  // ===== Persistent progress =====
  let progress = { wave: 1, kills: 0, correct: 0, wrong: 0, bestWave: 0 };

  // ===== Battle state =====
  let battleActive = false;
  let battleId = 0;          // timers of an earlier battle must not touch this one
  let castleHp = MAX_HP;
  let castleHpCap = MAX_HP;  // raised (up to 13) for the battle by 城牆工事 (wall_repair)
  let enemies = [];          // { type, z, hp, damage, baseSpeed, rushUntil, dying, dieT, question, foe }
  let shots = [];            // { target, t } — a hit is paid when the shot lands
  let currentTarget = null;
  let currentQuestion = null;
  let wrongAttempts = 0;
  let spawnQueue = [];
  let spawnTimer = 0;
  let waveInProgress = false;
  let siege = false;         // a battering ram is on the road
  let comboCount = 0;
  let comboBonusGiven = false;
  // 消耗品：火焰彈／冰凍陷阱是「每場一次」的軍火，開戰時上膛（arm），
  // 於下一次相關事件觸發時引爆並卸除（disarm）
  let fireBombArmed = false;
  let freezeTrapArmed = false;
  let freezeUntil = 0;      // performance.now() timestamp; enemies frozen while now < this
  let rafId = null, lastT = 0;

  // ===== Picture =====
  const art = typeof EmpireArt !== 'undefined' && EmpireArt.ok ? RelicArt.lease('empire') : null;
  const snd = typeof EmpireAudio !== 'undefined' ? EmpireAudio : { sfx() {}, scene() {}, quiet() {} };
  const LOAD_CAP = 9000;
  let shown = false;         // zone on screen
  let scene = null, sceneAge = 0, sceneTok = 0;
  let loading = null;        // { age, done } while a battlefield is being built
  let loadUntil = 0;         // the march waits for the picture until then

  // DOM refs
  let els = {};

  function init() {
    const $ = id => document.getElementById(id);
    els = {
      box: document.querySelector('#zone-empire .emp-container'),
      wrap: $('emp-canvas-wrap'), artHost: $('emp-art'), veil: $('emp-veil'), lane: $('emp-lane'),
      ageDisplay: $('emp-age-display'), hp: $('emp-hp'), wave: $('emp-wave'), kills: $('emp-kills'), accuracy: $('emp-accuracy'),
      startScreen: $('emp-start-screen'), startBtn: $('emp-start-btn'), resetBtn: $('emp-reset-btn'), startStats: $('emp-start-stats'),
      defeatScreen: $('emp-defeat-screen'), defeatStats: $('emp-defeat-stats'), retryBtn: $('emp-retry-btn'),
      ageupBanner: $('emp-ageup-banner'), damageFlash: $('emp-damage-flash'),
      question: $('emp-question'), qTarget: $('emp-q-target'), qPrompt: $('emp-q-prompt'), qOptions: $('emp-q-options'), qFeedback: $('emp-q-feedback'),
    };

    // In-world toast + combo badge (added via JS — see empire.css)
    els.toast = document.createElement('div');
    els.toast.className = 'emp-toast';
    els.toast.id = 'emp-toast';
    els.wrap.appendChild(els.toast);

    els.comboBadge = document.createElement('div');
    els.comboBadge.className = 'emp-combo-badge';
    els.comboBadge.id = 'emp-combo-badge';
    els.wrap.appendChild(els.comboBadge);

    loadProgress();
    renderStartStats();
    updateHUD();
    menu(true);

    els.startBtn.addEventListener('click', startBattle);
    els.retryBtn.addEventListener('click', startBattle);
    els.resetBtn.addEventListener('click', () => {
      if (confirm('確定要重新開始帝國戰役嗎？所有波數進度將歸零（成就和寶石會保留）。')) {
        progress = { wave: 1, kills: 0, correct: 0, wrong: 0, bestWave: progress.bestWave };
        saveProgress();
        renderStartStats();
        updateHUD();
        snd.scene(1);
        stage();
      }
    });

    $('emp-cam-reset').addEventListener('click', () => { if (scene) scene.home(); });
    $('emp-cam-zoomin').addEventListener('click', () => { if (scene) scene.zoom(0.85); });
    $('emp-cam-zoomout').addEventListener('click', () => { if (scene) scene.zoom(1.18); });
    setupCameraControls();

    const zone = $('zone-empire');
    new MutationObserver(() => { if (!zone.classList.contains('active')) onHide(); })
      .observe(zone, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', frameView);
    if (art) RelicArt.onLost(() => { if (shown) { dropScene(); useLane(); } });
  }

  // Called by app.js when the zone becomes visible
  function onShow() {
    const back = !shown;      // the tab can also be pressed while already here
    shown = true;
    snd.scene(currentAge().id, siege);
    if (back) stage(!battleActive);
    if (!rafId) { lastT = 0; rafId = requestAnimationFrame(loop); }
  }

  function onHide() {
    if (!shown) return;
    shown = false;
    dropScene();
    snd.quiet();
    if (art) art.show(false);
  }

  // ===== Stage =====
  function dropScene() {
    sceneTok++;
    if (scene) { scene.close(); scene = null; }
    sceneAge = 0;
    loading = null;
    loadUntil = 0;
    enemies.forEach(e => { e.foe = null; });
    els.box.classList.remove('has-art', 'art-loading', 'flat');
  }

  // Put the current age on screen; resolves true once the 3D battlefield is up
  function stage(film) {
    const age = currentAge().id;
    if (!shown) return Promise.resolve(false);
    if (scene && sceneAge === age) return Promise.resolve(true);
    if (loading && loading.age === age) return loading.done;
    dropScene();
    const job = { age };
    loading = job;
    job.done = build(age, film);
    return job.done;
  }

  async function build(age, film) {
    const up = art && art.claim(els.artHost);
    els.box.classList.toggle('can-art', !!up);
    if (!up) { useLane(); return false; }
    const tok = sceneTok;
    loadUntil = performance.now() + LOAD_CAP;
    els.box.classList.add('art-loading');
    setTimeout(() => { if (tok === sceneTok) els.box.classList.remove('art-loading'); }, LOAD_CAP);
    art.show(true);
    RelicArt.resize();
    try {
      await art.setRegion(EmpireArt.regionId(age));
      if (tok !== sceneTok) return false;
      if (!RelicArt.ok()) throw new Error('no picture');
      art.setMode('battle', { cut: true });
      scene = EmpireArt.open(age, { skin: GameEngine.getEquippedSkin?.() });
    } catch (e) {
      console.warn('[empire art]', e);
      if (tok === sceneTok) { dropScene(); useLane(); }
      return false;
    }
    sceneAge = age;
    loading = null;
    loadUntil = 0;
    scene.onRocket = () => snd.sfx('em_rocket');
    els.box.classList.remove('art-loading');
    els.box.classList.add('has-art');
    syncScene();
    frameView();
    if (film && !battleActive) scene.intro();
    return true;
  }

  function useLane() {
    loading = null;
    els.box.classList.remove('can-art');
    els.box.classList.add('flat');
    scene = laneScene(currentAge().id);
    sceneAge = currentAge().id;
    syncScene();
  }

  const uOf = e => (e.z - PATH_START_Z) / (CASTLE_LINE_Z - PATH_START_Z);
  const hpShare = () => (battleActive ? Math.min(1, castleHp / MAX_HP) : 1);

  function addFoe(e) {
    e.foe = scene ? scene.spawn(e.type, e.hp) : null;
    if (!e.foe) return;
    e.foe.place(uOf(e), false, false);
    if (e.type === 'ram' && e.hp < ENEMY_TYPES.ram.hp) e.foe.hit(e.hp);
    if (e === currentTarget) e.foe.mark(true);
  }

  // Bring a new picture to wherever the battle is (after loading or coming back)
  function syncScene() {
    if (!scene) return;
    scene.castle(hpShare());
    enemies.forEach(e => { if (!e.dying) addFoe(e); });
  }

  // cb once the picture is ready, or after the cap
  function whenReady(cb) {
    const id = battleId;
    (function look() {
      if (id !== battleId || !battleActive) return;
      if (performance.now() < loadUntil) setTimeout(look, 120); else cb();
    })();
  }

  // Start and defeat screens: a taller picture, no HUD
  function menu(on) {
    els.box.classList.toggle('emp-menu', on);
    frameView();
  }

  // On an upright phone the menu card covers the lower half: lift the castle above it
  function frameView() {
    if (!shown || !art) return;
    RelicArt.resize();
    if (scene) scene.view(els.box.classList.contains('emp-menu') && els.wrap.clientHeight > els.wrap.clientWidth ? 0.17 : 0);
  }

  // Drag to turn, wheel or two fingers to zoom, double tap to reset
  function setupCameraControls() {
    const w = els.wrap, P = new Map();
    let pinch = 0, tapAt = 0, moved = 0;
    const own = e => !e.target.closest('button, .emp-start-screen, .emp-defeat-screen');
    const span = () => { const [a, b] = [...P.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    w.addEventListener('pointerdown', e => {
      if (!own(e)) return;
      P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0;
      if (P.size === 2) pinch = span();
      try { w.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    });
    w.addEventListener('pointermove', e => {
      const p = P.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (!scene) return;
      if (P.size === 1) scene.orbit(dx, dy);
      else if (P.size === 2) { const d = span(); if (pinch > 0 && d > 0) scene.zoom(pinch / d); pinch = d; }
    });
    const up = e => {
      if (!P.delete(e.pointerId)) return;
      pinch = 0;
      if (e.type !== 'pointerup' || moved > 8 || P.size) return;
      const now = performance.now();
      if (now - tapAt < 320) { if (scene) scene.home(); tapAt = 0; } else tapAt = now;
    };
    w.addEventListener('pointerup', up);
    w.addEventListener('pointercancel', up);
    w.addEventListener('wheel', e => { if (!own(e) || !scene || !battleActive) return; e.preventDefault(); scene.zoom(e.deltaY > 0 ? 1.08 : 0.93); }, { passive: false });
  }

  // ----- the same calls as EmpireArt.open(), drawn with emoji (no WebGL, or the context was lost) -----
  function laneScene(age) {
    const box = els.lane;
    box.innerHTML = `<div class="emp-lane-castle">${['', '🛖', '🏡', '🏰', '🏯'][age]}</div>`;
    box.dataset.age = age;
    const castle = box.firstChild, foes = new Set();
    const pop = (e, cls, ms, gone) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); setTimeout(() => { e.classList.remove(cls); if (gone) e.remove(); }, ms); };
    const bit = (html, x, cls, ms) => { const s = document.createElement('span'); s.className = 'emp-lane-bit ' + cls; s.textContent = html; s.style.left = x + '%'; box.appendChild(s); setTimeout(() => s.remove(), ms); return s; };
    const S = {
      spawn(type) {
        const el = document.createElement('div');
        el.className = 'emp-lane-foe';
        el.textContent = { militia: '🥷', archer: '🧝', knight: '🏇', ram: '🐏' }[type];
        box.appendChild(el);
        const f = {
          x: 96, el,
          place(u, rush, frozen) { f.x = 96 - Math.max(0, Math.min(1, u)) * 74; el.style.left = f.x + '%'; el.classList.toggle('rush', !!rush); el.classList.toggle('ice', !!frozen); },
          mark(on) { el.classList.toggle('mark', on); },
          hit() { pop(el, 'hit', 300); bit('💥', f.x, 'boom', 500); },
          die() { foes.delete(f); el.classList.remove('mark'); pop(el, 'fly', 800, true); bit('💥', f.x, 'boom', 500); },
          burn() { bit('🔥', f.x, 'boom', 700); f.die(); },
          strike(ward) { foes.delete(f); el.remove(); if (ward) bit('🪶', 16, 'boom', 700); else S.hurt(); },
        };
        foes.add(f);
        return f;
      },
      fire(f, ms) { const b = bit('☄️', 16, 'shot', ms); b.style.setProperty('--dx', (f.x - 16) / 100 * box.clientWidth + 'px'); b.style.animationDuration = ms + 'ms'; },
      castle(v) { castle.classList.toggle('weak', v < 0.65); castle.classList.toggle('burning', v < 0.35); },
      hurt() { pop(castle, 'hit', 400); },
      ice() { bit('❄️', 50, 'boom', 900); },
      raise() { pop(castle, 'rise', 1200); },
      intro() {}, orbit() {}, zoom() {}, home() {}, view() {},
      cheer(big) { for (let i = 0; i < (big ? 6 : 3); i++) setTimeout(() => bit('🎆', 15 + Math.random() * 70, 'boom', 800), i * 200); },
      fall() { castle.classList.add('burning'); pop(castle, 'hit', 400); },
      clear() { foes.clear(); box.querySelectorAll('.emp-lane-foe, .emp-lane-bit').forEach(n => n.remove()); },
      at(f) { return f ? [f.x, 48] : [16, 40]; },
      close() { box.innerHTML = ''; },
    };
    return S;
  }

  // ===== Progress persistence =====
  function loadProgress() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) progress = { ...progress, ...JSON.parse(raw) };
    } catch { /* keep defaults */ }
  }

  function saveProgress() {
    progress.bestWave = Math.max(progress.bestWave, progress.wave - 1);
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
  }

  function currentAge() {
    const idx = Math.min(AGES.length - 1, Math.floor((progress.wave - 1) / WAVES_PER_AGE));
    return AGES[idx];
  }

  function renderStartStats() {
    const age = currentAge();
    const total = progress.correct + progress.wrong;
    const acc = total > 0 ? Math.round(progress.correct / total * 100) : 0;
    els.startStats.innerHTML = `
      <div class="emp-stat"><span>${age.icon}</span><b>${age.name}</b><small>目前時代</small></div>
      <div class="emp-stat"><span>🚩</span><b>第 ${progress.wave} 波</b><small>戰役進度</small></div>
      <div class="emp-stat"><span>⚔️</span><b>${progress.kills}</b><small>擊敗敵人</small></div>
      <div class="emp-stat"><span>🎯</span><b>${acc}%</b><small>答對率</small></div>
    `;
    els.startBtn.textContent = progress.wave > 1 ? '⚔️ 繼續戰役' : '⚔️ 開始戰役';
  }

  // ---- confetti celebration (ported from js/sky.js spawnConfetti) ----
  function empConfetti(n = 30) {
    const colors = ['#ffd166', '#ff6b81', '#4ade80', '#7fd4ff', '#c77dff', '#fff'];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'emp-confetti';
      c.style.left = 8 + Math.random() * 84 + '%';
      c.style.background = colors[i % colors.length];
      c.style.animationDelay = Math.random() * 0.5 + 's';
      c.style.animationDuration = 1.6 + Math.random() * 1.2 + 's';
      c.style.transform = `rotate(${Math.random() * 360}deg)`;
      els.wrap.appendChild(c);
      setTimeout(() => c.remove(), 3200);
    }
  }

  // ---- in-world toast (wave start / ram spawn / age-up name) ----
  let toastTimer = null;
  function showEmpToast(msg) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('on'), 2200);
  }

  // ---- combo badge ----
  let comboBadgeTimer = null;
  function showComboBadge(n) {
    if (!els.comboBadge) return;
    els.comboBadge.textContent = `🔥 連擊 ×${n}！`;
    els.comboBadge.classList.remove('pop', 'tier-3', 'tier-5', 'tier-8');
    void els.comboBadge.offsetWidth; // reflow so the pop animation restarts
    els.comboBadge.classList.add('pop', 'tier-' + n);
    clearTimeout(comboBadgeTimer);
    comboBadgeTimer = setTimeout(() => els.comboBadge.classList.remove('pop', 'tier-' + n), 1000);
  }

  function hideComboBadge() {
    if (!els.comboBadge) return;
    clearTimeout(comboBadgeTimer);
    els.comboBadge.classList.remove('pop', 'tier-3', 'tier-5', 'tier-8');
  }

  // ---- floating reward text ("+10 XP", "💎+1") over the enemy it was earned from ----
  function spawnRewardText(text, foe, crit, row) {
    if (!scene || !foe) return;
    const [x, y] = scene.at(foe), s = document.createElement('span');
    s.className = 'emp-reward' + (crit ? ' crit' : '');
    s.textContent = text;
    s.style.left = x + '%';
    s.style.top = `calc(${y}% + ${row * 24}px)`;
    els.wrap.appendChild(s);
    setTimeout(() => s.remove(), 1300);
  }

  function makeEnemy(type, waveNum) {
    const t = ENEMY_TYPES[type];
    const speedScale = 1 + Math.min(0.5, (waveNum - 1) * 0.035);
    const e = {
      type,
      z: PATH_START_Z - Math.random() * 6,
      hp: t.hp,
      damage: t.damage,
      baseSpeed: t.speed * speedScale,
      rushUntil: 0,
      dying: false,
      dieT: 0,
      question: makeQuestion(),
      foe: null,
    };
    addFoe(e);
    return e;
  }

  // ===== Question generation =====
  function makeQuestion() {
    const age = currentAge().id;
    // Question type pools open up as ages advance
    const pools = {
      1: ['vocab', 'dialogue', 'life', 'vocab'],
      2: ['vocab', 'dialogue', 'life', 'grammar'],
      3: ['vocab', 'dialogue', 'life', 'grammar', 'grammar'],
      4: ['vocab', 'dialogue', 'life', 'grammar'],
    }[age];
    const type = pools[Math.floor(Math.random() * pools.length)];
    const diff = age === 1 ? 'easy' : age === 2 ? 'medium' : age === 3 ? (Math.random() < 0.5 ? 'medium' : 'hard') : 'hard';

    if (type === 'vocab') return makeVocabQuestion(diff);
    if (type === 'dialogue') return makeChoiceQuestion(EMPIRE_DIALOGUES[diff], 'dialogue');
    if (type === 'life') return makeChoiceQuestion(EMPIRE_LIFE[diff], 'life');
    return makeGrammarQuestion(age);
  }

  function makeVocabQuestion(diff) {
    const pool = VOCAB_DATA[diff];
    const entry = pool[Math.floor(Math.random() * pool.length)];
    const options = [entry.word];
    while (options.length < 4) {
      const w = pool[Math.floor(Math.random() * pool.length)].word;
      if (!options.includes(w)) options.push(w);
    }
    const shuffled = shuffle(options);
    return {
      type: 'vocab',
      typeLabel: '📖 單字',
      prompt: `${entry.hint} ${entry.zh.replace(/\*\*/g, '')}`,
      sub: '選出正確的英文單字',
      options: shuffled,
      correctIndex: shuffled.indexOf(entry.word),
      speak: entry.word,
      word: entry.word,
      explain: entry.sentence.replace('_____', entry.word),
    };
  }

  function makeChoiceQuestion(pool, type) {
    const entry = pool[Math.floor(Math.random() * pool.length)];
    const options = shuffle([entry.a, ...entry.wrong]);
    if (type === 'dialogue') {
      return {
        type, typeLabel: '💬 對話',
        prompt: `對方說：「${entry.q}」`,
        sub: `（${entry.qZh}）該怎麼回應呢？`,
        options,
        correctIndex: options.indexOf(entry.a),
        speak: entry.a,
        speakFirst: entry.q,
        explain: `${entry.q} → ${entry.a}`,
      };
    }
    return {
      type, typeLabel: '🌏 生活英文',
      prompt: `${entry.scene}`,
      sub: entry.q,
      options,
      correctIndex: options.indexOf(entry.a),
      speak: entry.a,
      explain: entry.a,
    };
  }

  function makeGrammarQuestion(age) {
    // Later ages draw from deeper (harder) sections of the grammar bank
    const n = GRAMMAR_DATA.length;
    const lo = age === 2 ? 0 : Math.floor(n * 0.3);
    const hi = age >= 4 ? n : Math.floor(n * (age === 2 ? 0.4 : 0.75));
    const entry = GRAMMAR_DATA[lo + Math.floor(Math.random() * (hi - lo))];
    const options = shuffle([...entry.options]);
    return {
      type: 'grammar',
      typeLabel: '✏️ 文法',
      prompt: entry.sentence,
      sub: entry.translation || entry.topic,
      options,
      correctIndex: options.indexOf(entry.blank),
      speak: entry.sentence.replace(/_+/g, entry.blank),
      explain: entry.explain,
    };
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ===== Battle flow =====
  function startBattle() {
    battleId++;
    els.startScreen.style.display = 'none';
    els.defeatScreen.style.display = 'none';

    battleActive = true;
    waveInProgress = false;
    spawnQueue = [];
    siege = false;
    castleHp = MAX_HP;
    castleHpCap = MAX_HP;
    fireBombArmed = false;
    freezeTrapArmed = false;
    freezeUntil = 0;
    comboCount = 0;
    comboBonusGiven = false;
    hideComboBadge();
    menu(false);
    clearField();
    stage();
    if (scene) scene.castle(1);
    snd.scene(currentAge().id);
    GameEngine.setDeferLevelUp(true);
    applyBattleStartBuffs();
    updateHUD();
    intoView();
  }

  // Picture and question together on the screen, below the site's sticky header
  function intoView() {
    const r = els.box.getBoundingClientRect(), head = document.querySelector('header');
    const top = head && /sticky|fixed/.test(getComputedStyle(head).position) ? head.offsetHeight : 0;
    if (r.bottom > innerHeight || r.top < top) window.scrollBy({ top: r.top - top, behavior: 'smooth' });
  }

  // Consumes the once-per-battle consumables (fire_bomb / castle_wall /
  // freeze_trap) and announces every battle-relevant item still active
  // (hint/double_xp/gem_bonus/revive/double_gems included) via one in-world
  // toast, then a follow-up for the wall-repair HP bump. Both fire before
  // startWave()'s own "⚔️ 第 X 波來襲" toast so the player gets a moment to
  // read the loadout instead of it being instantly overwritten.
  function applyBattleStartBuffs() {
    const id = battleId;
    const parts = [];
    ['hint', 'double_xp', 'gem_bonus', 'revive', 'double_gems'].forEach(t => {
      if (GameEngine.hasBuff(t)) parts.push(`${BUFF_META[t].icon} ${BUFF_META[t].name}`);
    });

    let wallApplied = false;
    if (GameEngine.hasBuff('wall_repair')) {
      GameEngine.consumeBuff('wall_repair');
      castleHpCap = Math.min(13, MAX_HP + 3);
      castleHp = Math.min(castleHpCap, castleHp + 3);
      wallApplied = true;
      parts.push(`${BUFF_META.wall_repair.icon} ${BUFF_META.wall_repair.name}`);
    }
    if (GameEngine.hasBuff('fire_bomb')) {
      GameEngine.consumeBuff('fire_bomb');
      fireBombArmed = true;
      parts.push(`${BUFF_META.fire_bomb.icon} ${BUFF_META.fire_bomb.name}`);
    }
    if (GameEngine.hasBuff('freeze_trap')) {
      GameEngine.consumeBuff('freeze_trap');
      freezeTrapArmed = true;
      parts.push(`${BUFF_META.freeze_trap.icon} ${BUFF_META.freeze_trap.name}`);
    }
    updateHUD();

    if (parts.length === 0) {
      whenReady(startWave);
      return;
    }
    showEmpToast(`🎒 本場道具：${parts.join('、')}`);
    setTimeout(() => {
      if (id !== battleId) return;
      if (wallApplied) showEmpToast(`${BUFF_META.wall_repair.icon} 城牆工事！城堡生命 +3`);
      setTimeout(() => { if (battleActive && id === battleId) whenReady(startWave); }, wallApplied ? 1800 : 1600);
    }, 1600);
  }

  function startWave() {
    const wave = progress.wave;
    const age = currentAge();
    updateHUD();

    // Compose the wave
    const count = Math.min(4 + Math.ceil(wave / 2), 9);
    spawnQueue = [];
    for (let i = 0; i < count; i++) {
      let type = 'militia';
      const r = Math.random();
      if (age.id >= 2 && r > 0.7) type = 'knight';
      else if (r > 0.45) type = 'archer';
      spawnQueue.push(type);
    }
    // Boss ram closes out every 3rd wave
    if (wave % 3 === 0) spawnQueue.push('ram');

    spawnTimer = 0;
    waveInProgress = true;
    snd.sfx('em_horn');
    showEmpToast(`⚔️ 第 ${wave} 波來襲！`);
  }

  function clearField() {
    if (scene) scene.clear();
    enemies = [];
    shots = [];
    currentTarget = null;
    currentQuestion = null;
    hideQuestion(true);
  }

  // Frontmost living enemy becomes the question target
  function pickTarget() {
    let front = null;
    enemies.forEach(e => { if (!e.dying && (!front || e.z > front.z)) front = e; });
    if (!front) {
      if (currentTarget) { currentTarget = null; hideQuestion(); }
      return;
    }
    if (front !== currentTarget) {
      if (currentTarget && currentTarget.foe) currentTarget.foe.mark(false);
      currentTarget = front;
      if (front.foe) front.foe.mark(true);
      showQuestion(front);
      snd.sfx('em_show');
    }
  }

  function showQuestion(enemy) {
    currentQuestion = enemy.question;
    wrongAttempts = 0;
    const t = ENEMY_TYPES[enemy.type];
    els.question.style.display = 'block';
    els.question.classList.remove('idle');
    els.qTarget.innerHTML = `${t.icon} <b>${t.name}</b> 逼近中！${enemy.hp > 1 ? `（還需答對 ${enemy.hp} 題）` : ''} <span class="emp-q-type">${currentQuestion.typeLabel}</span>`;
    els.qPrompt.innerHTML = '';
    const promptText = document.createElement('span');
    promptText.textContent = currentQuestion.prompt;
    els.qPrompt.appendChild(promptText);
    if (currentQuestion.speakFirst && TTSManager.isSupported()) {
      els.qPrompt.appendChild(TTSManager.createButton(currentQuestion.speakFirst, 'en-US'));
      TTSManager.speak(currentQuestion.speakFirst, 'en-US', 0.9);
    }
    const sub = document.createElement('div');
    sub.className = 'emp-q-sub';
    sub.textContent = currentQuestion.sub || '';
    els.qPrompt.appendChild(sub);

    els.qFeedback.textContent = '';
    els.qFeedback.className = 'emp-q-feedback';
    els.qOptions.innerHTML = '';

    let options = currentQuestion.options.map((opt, i) => ({ opt, i }));
    // Hint crystal: remove two wrong options
    if (GameEngine.hasBuff('hint')) {
      GameEngine.consumeBuff('hint');
      GameEngine.showToast('🔮 提示水晶生效！移除兩個錯誤選項', 'achievement');
      const wrongs = shuffle(options.filter(o => o.i !== currentQuestion.correctIndex)).slice(0, 1);
      options = options.filter(o => o.i === currentQuestion.correctIndex || wrongs.includes(o));
      options = shuffle(options);
    }

    els.qOptions.classList.toggle('long', options.some(o => o.opt.length > 26));
    options.forEach(({ opt, i }) => {
      const btn = document.createElement('button');
      btn.className = 'emp-q-option';
      btn.textContent = opt;
      btn.addEventListener('click', () => answer(i, btn));
      els.qOptions.appendChild(btn);
    });
  }

  // Between two enemies the panel keeps its place (and the last explanation) instead of jumping away
  function hideQuestion(clear) {
    if (!battleActive) { els.question.style.display = 'none'; return; }
    els.question.style.display = 'block';
    els.question.classList.add('idle');
    els.qTarget.textContent = '👀 守住城門，下一個敵人馬上就來！';
    els.qOptions.querySelectorAll('.emp-q-option').forEach(b => { b.disabled = true; });
    if (clear) { els.qPrompt.textContent = ''; els.qOptions.innerHTML = ''; els.qFeedback.textContent = ''; }
  }

  function answer(index, btn) {
    if (!battleActive || !currentTarget || !currentQuestion) return;

    if (index === currentQuestion.correctIndex) {
      snd.sfx('em_right');
      progress.correct++;
      els.qFeedback.textContent = `✅ 正確！${currentQuestion.explain || ''}`;
      els.qFeedback.className = 'emp-q-feedback correct';
      if (TTSManager.isSupported() && currentQuestion.speak) {
        TTSManager.speak(currentQuestion.speak, 'en-US', 0.9);
      }
      els.qOptions.querySelectorAll('.emp-q-option').forEach(b => {
        b.disabled = true;
        if (b === btn) b.classList.add('correct');
      });

      // Combo tracking: 3 / 5 / 8 pop an escalating badge; exactly 5 grants
      // a once-per-battle gem bonus (normal reward path, not an achievement)
      comboCount++;
      let milestone = 0;
      if ([3, 5, 8].includes(comboCount)) {
        milestone = comboCount;
        showComboBadge(comboCount);
        snd.sfx(comboCount === 3 ? 'em_combo' : 'em_combo_big');
        if (comboCount === 5 && !comboBonusGiven) {
          comboBonusGiven = true;
          GameEngine.addGems(2);
          GameEngine.showToast('🔥 連擊 ×5！額外 +2 💎', 'gem');
        }
      }

      // Rewards are granted when the shot lands (feels causal)
      currentTarget.pendingReward = { question: currentQuestion };
      shots.push({ target: currentTarget, t: 0 });
      if (currentTarget.foe) scene.fire(currentTarget.foe, 450, milestone > 0);
      snd.sfx('em_fire' + currentAge().id);
      saveProgress();
    } else {
      snd.sfx('em_wrong');
      snd.sfx('em_rush');
      progress.wrong++;
      wrongAttempts++;
      comboCount = 0;
      hideComboBadge();
      btn.disabled = true;
      btn.classList.add('wrong');
      // Penalty: the enemy charges for a few seconds
      currentTarget.rushUntil = performance.now() + 3500;
      if (wrongAttempts >= 2) {
        // Reveal the answer so they learn it, then let them click it
        const correct = currentQuestion.options[currentQuestion.correctIndex];
        els.qOptions.querySelectorAll('.emp-q-option').forEach(b => {
          if (b.textContent === correct) b.classList.add('reveal');
        });
        els.qFeedback.textContent = `💡 答案是「${correct}」，點它擊退敵人！`;
        els.qFeedback.className = 'emp-q-feedback hint';
      } else {
        els.qFeedback.textContent = '❌ 答錯了！敵人加速衝鋒，再試一次！';
        els.qFeedback.className = 'emp-q-feedback wrong';
      }
      saveProgress();
    }
  }

  function grantKillRewards(enemy) {
    if (!enemy.pendingReward) return;
    const { question } = enemy.pendingReward;
    enemy.pendingReward = null;

    enemy.hp--;
    if (enemy.hp > 0) {
      // Siege ram survives — assign a fresh question
      enemy.question = makeQuestion();
      if (enemy.foe) enemy.foe.hit(enemy.hp);
      snd.sfx('em_hit_ram');
      GameEngine.showToast(`🪵 攻城槌受創！再答對 ${enemy.hp} 題摧毀它！`, 'info');
      if (currentTarget === enemy) showQuestion(enemy);
      return;
    }

    enemy.dying = true;
    enemy.dieT = 0;
    progress.kills++;

    const age = currentAge();
    let xp = age.xp;
    let crit = false;
    if (GameEngine.hasBuff('double_xp')) {
      xp *= 2;
      crit = true;
      GameEngine.consumeBuff('double_xp');
      GameEngine.showToast('📜 雙倍經驗卷軸生效！', 'achievement');
    }
    let gems = 1;
    if (GameEngine.hasBuff('gem_bonus')) {
      gems += 2;
      crit = true;
      GameEngine.consumeBuff('gem_bonus');
      GameEngine.showToast('💠 寶石探測器生效！+2 額外寶石', 'gem');
    }
    payKill(question, xp, gems, crit, enemy, '');
    if (enemy.foe) enemy.foe.die();
    snd.sfx(enemy.type === 'ram' ? 'em_kill_ram' : 'em_kill');

    currentTarget = null; // next frame picks the new frontmost enemy
    hideQuestion();

    // 🔥 Fire bomb: if armed, the NEXT kill that leaves ≥1 other enemy alive
    // also detonates the nearest other living enemy for a half-value kill.
    if (fireBombArmed) {
      let nearest = null;
      enemies.forEach(o => { if (o !== enemy && !o.dying && (!nearest || Math.abs(o.z - enemy.z) < Math.abs(nearest.z - enemy.z))) nearest = o; });
      if (nearest) {
        fireBombArmed = false;
        showEmpToast('🔥 火焰彈引爆！');
        fireBombKill(nearest);
      }
    }
  }

  // XP, gems, records and the floating numbers of one defeated enemy
  function payKill(question, xp, gems, crit, enemy, mark) {
    // Check double_gems BEFORE addGems (which consumes it internally) so the
    // floating text can flag the doubling even though the actual multiply
    // happens inside GameEngine.addGems.
    const doubled = GameEngine.hasBuff('double_gems');
    GameEngine.addXP(xp);
    GameEngine.addGems(gems);
    GameEngine.recordEmpire();
    if (question && question.type === 'vocab' && question.word) GameEngine.recordWord(question.word);
    saveProgress();
    updateHUD();
    spawnRewardText(`${mark}+${xp} XP`, enemy.foe, crit, 0);
    spawnRewardText(doubled ? `💎+${gems * 2} ×2` : `💎+${gems}`, enemy.foe, crit || doubled, 1);
  }

  // 🔥 Fire bomb bonus kill: grants HALF the usual XP since it wasn't earned by answering a question.
  function fireBombKill(enemy) {
    if (enemy.dying) return;
    enemy.hp = 0;
    enemy.dying = true;
    enemy.dieT = 0;
    progress.kills++;
    payKill(enemy.question, Math.max(1, Math.round(currentAge().xp / 2)), 1, false, enemy, '🔥');
    if (enemy.foe) enemy.foe.burn();
    snd.sfx('em_burn');
    if (currentTarget === enemy) { currentTarget = null; hideQuestion(); }
  }

  // An enemy is at the gate. True = the freeze trap absorbed it (it survives, pushed back).
  function castleDamaged(enemy) {
    // Freeze trap is the OUTER shield — checked before revive, since it
    // prevents the hit from ever "landing" at all.
    if (freezeTrapArmed) {
      freezeTrapArmed = false;
      freezeUntil = performance.now() + 4000;
      enemy.z -= 6;
      enemy.rushUntil = 0;
      if (scene) scene.ice();
      snd.sfx('em_freeze');
      showEmpToast('❄️ 冰凍陷阱發動！');
      return true;
    }
    // Revive feather blocks one hit
    if (GameEngine.hasBuff('revive')) {
      GameEngine.consumeBuff('revive');
      GameEngine.showToast('🪶 復活羽毛擋下了這次攻擊！', 'achievement');
      if (enemy.foe) enemy.foe.strike(true);
      snd.sfx('em_ward');
      return false;
    }
    castleHp = Math.max(0, castleHp - enemy.damage);
    if (enemy.foe) enemy.foe.strike(false);
    if (scene) scene.castle(hpShare());
    GameEngine.showToast(`💥 ${ENEMY_TYPES[enemy.type].name} 攻擊了城堡！-${enemy.damage} ❤️`, 'error');
    els.damageFlash.classList.add('active');
    setTimeout(() => els.damageFlash.classList.remove('active'), 350);
    snd.sfx('em_gate');
    updateHUD();
    if (castleHp <= 0) defeat();
    return false;
  }

  function waveCleared() {
    waveInProgress = false;
    siege = false;
    const id = battleId, age = currentAge();

    const bonus = age.waveBonus;
    GameEngine.addGems(bonus);
    castleHp = Math.min(castleHpCap, castleHp + 2);
    if (scene) scene.castle(hpShare());
    GameEngine.showToast(`🎉 第 ${progress.wave} 波防守成功！+${bonus} 💎，城堡修復 +2 ❤️`, 'achievement');

    progress.wave++;
    saveProgress();
    updateHUD();
    hideQuestion(true);

    const newAge = currentAge();
    const next = () => setTimeout(() => { if (battleActive && id === battleId) startWave(); }, 3400);   // short breather
    if (newAge.id > age.id) {
      GameEngine.recordEmpireAge(newAge.id);
      ageUp(newAge, id).then(next);
    } else {
      snd.scene(age.id);
      snd.sfx('em_wave');
      if (scene) scene.cheer(false);
      next();
    }

    GameEngine.setDeferLevelUp(false);
    GameEngine.flushPendingLevelUps();
    GameEngine.setDeferLevelUp(true);
  }

  // The next age: build its battlefield, then let the new castle rise out of the ground
  async function ageUp(age, id) {
    snd.scene(age.id);
    const cap = new Promise(r => setTimeout(r, LOAD_CAP));
    await Promise.race([stage(), cap]);
    if (id !== battleId || !battleActive) return;
    if (scene) scene.raise(2300);
    snd.sfx('em_age');
    empConfetti(30);
    showEmpToast(`${age.icon} ${age.name}`);
    els.ageupBanner.innerHTML = `<b>${age.icon} 晉升「${age.name}」！</b><small>城堡大升級，連天空都變了！敵人與題目也更強了！</small>`;
    els.ageupBanner.style.display = 'flex';
    setTimeout(() => { els.ageupBanner.style.display = 'none'; }, 3600);
  }

  function defeat() {
    battleActive = false;
    waveInProgress = false;
    siege = false;
    spawnQueue = [];
    const id = battleId;
    GameEngine.setDeferLevelUp(false);
    GameEngine.flushPendingLevelUps();
    hideQuestion();
    if (scene) scene.fall();
    snd.sfx('em_fall');
    snd.scene(currentAge().id);

    const total = progress.correct + progress.wrong;
    const acc = total > 0 ? Math.round(progress.correct / total * 100) : 0;
    els.defeatStats.innerHTML = `
      <p>🏰 城堡被攻陷了……但你的英文變強了！</p>
      <p>本場戰役進度：第 <b>${progress.wave}</b> 波 ｜ 總擊敗 <b>${progress.kills}</b> 敵人 ｜ 答對率 <b>${acc}%</b></p>
      <p><small>別擔心，波數進度會保留，再接再厲！</small></p>
    `;
    saveProgress();
    // leave a moment to see the castle fall
    setTimeout(() => {
      if (id !== battleId || battleActive) return;
      menu(true);
      els.defeatScreen.style.display = 'flex';
    }, 1500);
  }

  function updateHUD() {
    let hearts = '';
    // Hearts row tracks castleHpCap so 城牆工事 (wall_repair, cap 13) renders
    // the extra hearts instead of silently clipping the bonus HP.
    for (let i = 0; i < castleHpCap; i++) hearts += i < castleHp ? '❤️' : '🖤';
    els.hp.textContent = hearts;
    els.wave.textContent = `第 ${progress.wave} 波`;
    els.kills.textContent = `⚔️ ${progress.kills}`;
    const age = currentAge();
    els.ageDisplay.textContent = `${age.icon} ${age.name}`;
    const total = progress.correct + progress.wrong;
    els.accuracy.textContent = `🎯 ${total > 0 ? Math.round(progress.correct / total * 100) : 0}%`;
  }

  // ===== Rules clock =====
  function loop(now) {
    // Pause the battle when the zone is hidden (onShow starts it again)
    if (!shown) { rafId = null; return; }
    rafId = requestAnimationFrame(loop);
    const dt = lastT ? Math.min((now - lastT) / 1000, 0.1) : 0;
    lastT = now;
    if (battleActive && performance.now() >= loadUntil) tick(dt, performance.now());
  }

  function tick(dt, now) {
    // Spawn queued enemies with spacing
    if (spawnQueue.length > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        const type = spawnQueue.shift();
        if (type === 'ram') {
          siege = true;
          showEmpToast('🐏 攻城槌出現！小心！');
          snd.sfx('em_horn_ram');
          snd.scene(currentAge().id, true);
        }
        enemies.push(makeEnemy(type, progress.wave));
        spawnTimer = 2.6;
      }
    }

    // March
    const frozen = now < freezeUntil;
    for (const e of enemies) {
      if (e.dying) { e.dieT += dt; if (e.dieT > 1.1) e.remove = true; continue; }
      const rush = now < e.rushUntil;
      if (!frozen) e.z += e.baseSpeed * (rush ? 1.55 : 1) * dt;
      if (e.z >= CASTLE_LINE_Z && !frozen) {
        if (currentTarget === e) { currentTarget = null; hideQuestion(); }
        if (!castleDamaged(e)) {
          e.remove = true;
          if (!battleActive) break;
          continue;
        }
      }
      if (e.foe) e.foe.place(uOf(e), rush && !frozen, now < freezeUntil);
    }
    enemies = enemies.filter(e => !e.remove);

    // Shots land after 0.45 s
    for (const s of shots) {
      s.t += dt / 0.45;
      if (s.t >= 1) { s.done = true; grantKillRewards(s.target); }
    }
    shots = shots.filter(s => !s.done);

    if (battleActive && waveInProgress && !spawnQueue.length && !enemies.length && !shots.length) waveCleared();
    if (battleActive) pickTarget();
  }

  // ===== Automated test hook =====
  window.__empTest = {
    state: () => ({
      wave: progress.wave,
      castleHp,
      castleHpCap,
      kills: progress.kills,
      enemies: enemies.length,
      combo: comboCount,
      ageId: currentAge().id,
      queue: spawnQueue.length,
      sceneryAge: sceneAge,
      fireBombArmed,
      freezeTrapArmed,
      frozen: performance.now() < freezeUntil,
      active: battleActive,
      loading: performance.now() < loadUntil,
    }),
    scene: () => scene,
    correctIndex: () => (currentQuestion ? currentQuestion.correctIndex : -1),
    answerCorrect: () => {
      if (!currentQuestion || !currentTarget) return false;
      const correctText = currentQuestion.options[currentQuestion.correctIndex];
      const btn = [...els.qOptions.querySelectorAll('.emp-q-option:not(:disabled)')].find(b => b.textContent === correctText);
      if (btn) { btn.click(); return true; }
      return false;
    },
    skipToWave: n => {
      progress.wave = Math.max(1, n);
      saveProgress();
      if (battleActive) {
        clearField();
        spawnQueue = [];
        waveInProgress = false;
        siege = false;
        stage();
        snd.scene(currentAge().id);
        whenReady(startWave);
        updateHUD();
      }
    },
    drawCalls: () => (art && scene ? RelicArt.debug().calls : 0),
    // Pushes a buff straight into GameEngine's activeBuffs (as if bought + used)
    giveBuff: (type, uses) => {
      const st = GameEngine.getState();
      st.activeBuffs.push({ type, uses: uses || 1 });
      GameEngine.renderItemBar();
    },
    // Teleports the frontmost living enemy right up to the castle line
    forceBreach: () => {
      let front = null;
      enemies.forEach(e => { if (!e.dying && (!front || e.z > front.z)) front = e; });
      if (!front) return false;
      front.z = CASTLE_LINE_Z;
      return true;
    },
    enemyPositions: () => enemies.filter(e => !e.dying).map(e => e.z),
    place: (i, z) => { if (enemies[i]) enemies[i].z = z; },
  };

  return { init, onShow };
})();
