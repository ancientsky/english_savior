/* ===== English Detective Agency Module (英語偵探社) =====
   Escape-room-style reading-comprehension mystery game. Cases are declared
   in js/data/detective.js (DETECTIVE_CASES) and interpreted here: a case
   select screen (rpg.js chapter-select conventions), a scene intro, several
   "rooms" — one of six puzzle types (read/liar/code/witness plus the
   advanced timeline/alibi types) — that build fragments onto a cork-board
   線索板 (clue board), and a final suspect line-up. Adding a basic case only
   requires appending to DETECTIVE_CASES; the same array also holds the
   optional "特別調查組" advanced cases (case.adv === true), which get their
   own case-select section, a bumped case-clear reward, and — when
   case.arcZh is set — a 怪盜主線 interstitial card shown after a correct
   accusation and before the case-clear screen.

   The picture is DetectiveArt's (js/detective-art.js), the sound
   DetectiveAudio's; both only hear what happened here. Without WebGL the
   view shows the case emoji and everything plays the same.
*/

const DetectiveGame = (() => {
  const STORAGE_KEY = 'english_savior_detective';

  let save = loadSave();          // { done: { caseId: stars } }
  let cs = null;                  // active case data
  let roomIdx = 0;
  let clues = [];                 // clueZh fragments collected this case
  let firstTryCount = 0;          // rooms solved without a wrong attempt
  let wrongAccuseCount = 0;       // wrong culprit guesses this case
  let screen = 'select';          // 'select' | 'scene' | 'room' | 'accuse' | 'arc' | 'clear'
  let roomRT = null;              // per-room runtime state (firstTry/hintUsed/bank/built)
  let els = {};

  let caseTok = 0;                // changes when a case is entered or left: drops its timers
  let solving = false;            // this room / line-up is already solved, the next screen is on its way
  let pendingClose = false;       // culprit found, reward not paid out yet

  // ---- picture and sound
  const LOAD_CAP = 9000;
  const snd = typeof DetectiveAudio !== 'undefined' ? DetectiveAudio : { sfx() {}, scene() {}, quiet() {} };
  let art = null;                 // RelicArt lease
  let scene = null;               // live 3D scene, null = emoji view
  let sceneId = null;             // 'H' or a case index
  let sceneTok = 0;
  let loading = null;
  let shown = false;
  let wide = false;               // 3D is up: give the picture time to play
  const later = (ms, fn) => { const t = caseTok; setTimeout(() => { if (t === caseTok) fn(); }, ms); };
  const caseIdx = () => DETECTIVE_CASES.indexOf(cs);

  function init() {
    const root = document.getElementById('dt-root');
    if (!root) return;
    root.innerHTML = buildHTML();
    cacheEls(root);
    bindStatic();
    renderSelect();
    showScreen('select');
    setupArt();

    window.__dtTest = {
      save: () => JSON.parse(JSON.stringify(save)),
      startCase: id => {
        const c = DETECTIVE_CASES.find(x => x.id === id);
        if (c) enterCase(c);
      },
      room: () => (screen === 'room' && cs ? { idx: roomIdx, type: cs.rooms[roomIdx].type } : null),
      answer: correctBool => testAnswer(correctBool),
      accuse: idx => testAccuse(idx),
      screen: () => screen,
      // Room-runtime peek (useful for the new timeline picks array, etc.)
      roomState: () => (screen === 'room' && roomRT
        ? { firstTry: roomRT.firstTry, picks: roomRT.picks ? roomRT.picks.slice() : undefined }
        : null),
      dismissArc: () => { if (screen === 'arc') els.arcGo.click(); },
      scene: () => scene,
      loading: () => !!loading,
    };
  }

  // ===== Picture =====
  function setupArt() {
    if (typeof DetectiveArt === 'undefined' || !DetectiveArt.ok || typeof RelicArt === 'undefined' || !RelicArt.lease) return;
    art = RelicArt.lease('detective');
    RelicArt.onLost(() => { dropScene(); art = null; els.root.classList.remove('can-art'); });
    const zone = document.getElementById('zone-detective');
    if (zone) new MutationObserver(() => { if (!zone.classList.contains('active')) onHide(); }).observe(zone, { attributes: true, attributeFilter: ['class'] });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (shown && art) RelicArt.resize(); }).observe(els.view);
    els.view.addEventListener('click', e => {
      if (!scene) return;
      if (screen === 'select') { scene.wave(); snd.sfx('dt_meow'); return; }
      const k = scene.pick(e.clientX, e.clientY);
      const btn = k >= 0 && [...els.root.querySelectorAll(screen === 'accuse' ? '#dt-suspect-grid .dt-opt' : '#dt-stage .dt-opt')].find(b => Number(b.dataset.idx) === k);
      if (!btn) return;
      const card = btn.closest('.dt-statement') || btn;
      scene.speak(k); later(700, () => scene && scene.speak(-1));
      snd.sfx('dt_tap');
      card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      card.classList.remove('dt-flash'); void card.offsetWidth; card.classList.add('dt-flash');
    });
  }

  // Called by app.js when the zone becomes visible
  function onShow() {
    const back = !shown;
    shown = true;
    sound();
    if (back) stage();
  }

  function onHide() {
    if (!shown) return;
    shown = false;
    dropScene();
    snd.quiet();
    TTSManager.stop();
    if (art) art.show(false);
  }

  function sound() {
    if (!shown) return;
    const part = screen === 'select' ? 'office' : screen === 'accuse' ? 'accuse' : screen === 'arc' ? 'arc' : 'case';
    snd.scene(part, cs ? caseIdx() : 'H', cs && cs.adv);
  }

  function dropScene() {
    sceneTok++;
    if (scene) { scene.close(); scene = null; }
    sceneId = null;
    loading = null;
    wide = false;
    els.root.classList.remove('has-art', 'art-loading');
  }

  // Put the office or the current case on screen
  async function stage() {
    const id = cs ? caseIdx() : 'H';
    if (!shown || !art) return;
    if (sceneId === id && scene) { syncScene(); return; }
    if (loading === id) return;
    dropScene();
    if (!art.claim(els.artHost)) return;
    const tok = sceneTok;
    loading = id;
    els.root.classList.add('can-art', 'art-loading');
    setTimeout(() => { if (tok === sceneTok) els.root.classList.remove('art-loading'); }, LOAD_CAP);
    art.show(true);
    RelicArt.resize();
    try {
      await art.setRegion(DetectiveArt.regionId(id));
      if (tok !== sceneTok) return;
      if (!RelicArt.ok()) throw new Error('no picture');
      art.setMode('battle', { cut: true });
      scene = DetectiveArt.open(id, { skin: GameEngine.getEquippedSkin?.(), solved: Object.keys(save.done).length, rooms: cs ? cs.rooms.length : 0 });
    } catch (e) {
      console.warn('[detective art]', e);
      if (tok === sceneTok) { dropScene(); els.root.classList.remove('can-art'); }
      return;
    }
    sceneId = id;
    loading = null;
    wide = true;
    scene.onGone = () => { if (screen === 'scene') snd.sfx('dt_gone'); };
    els.root.classList.remove('art-loading');
    els.root.classList.add('has-art');
    RelicArt.resize();
    syncScene();
  }

  // Bring the picture to wherever the case is (after loading or coming back)
  function syncScene() {
    if (!scene) return;
    if (screen === 'select') { scene.home(); return; }
    if (screen === 'scene') { scene.intro(); return; }
    scene.gone();
    scene.solved(screen === 'room' ? roomIdx : cs.rooms.length);
    if (screen === 'room') showRoom();
    else if (screen === 'accuse') scene.accuse(cs.culprit.suspects);
    else if (screen === 'arc') scene.arc();
    else if (screen === 'clear') scene.win([cs.culprit.suspects[cs.culprit.answer]]);
  }

  // The people an evidence spot is about, in button order
  function peopleOf(room) {
    if (room.type === 'witness') return room.options.map(o => ({ emoji: o.emoji, name: o.label }));
    if (room.type === 'alibi') return room.suspects;
    if (room.type === 'liar') return room.statements.map(s => { const [emoji, ...n] = s.speaker.split(' '); return { emoji, name: n.join(' ') }; });
    return null;
  }

  function showRoom() {
    const room = currentRoom();
    if (scene && room) scene.room(roomIdx, room.type, peopleOf(room));
  }

  // While a line is read aloud, whoever says it moves their mouth (-2 = the detective)
  function talkOn(btn, k, text) {
    btn.addEventListener('click', () => {
      if (!scene) return;
      scene.speak(k);
      const on = scene;
      later(text.length * 62 + 700, () => { if (scene === on) scene.speak(-1); });
    });
    return btn;
  }

  // ===== Persistence =====
  function loadSave() {
    try {
      const d = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return { done: (d && d.done) || {} };
    } catch {
      return { done: {} };
    }
  }
  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  }
  function isUnlocked(i) {
    return i === 0 || !!save.done[DETECTIVE_CASES[i - 1].id];
  }

  // ===== Shell HTML =====
  function buildHTML() {
    return `
      <div class="dt-view" id="dt-view">
        <div class="dt-view-emoji" id="dt-view-emoji">🕵️</div>
        <div class="dt-art" id="dt-art"></div>
        <div class="dt-veil"><i></i><span>🔍 正在趕往現場…</span></div>
      </div>
      <div class="dt-side">
      <div class="dt-select" id="dt-select">
        <p class="dt-select-intro">🔍 歡迎加入英語偵探社！閱讀英文線索、找出說謊的人、破解密碼，指認出真正的兇手吧！</p>
        <div class="dt-cases" id="dt-cases"></div>
      </div>

      <div class="dt-case" id="dt-case-screen" style="display:none">
        <div class="dt-topbar">
          <button class="dt-exit-btn" id="dt-exit-btn">⬅ 返回案件列表</button>
          <h3 id="dt-case-title"></h3>
        </div>
        <div class="dt-tools">
          <div class="dt-progress" id="dt-progress"></div>
          <button class="dt-clue-toggle" id="dt-clue-toggle">📌 線索板（<span id="dt-clue-count">0</span>）</button>
        </div>
        <div class="dt-clueboard" id="dt-clueboard" style="display:none"></div>

        <div class="dt-scene-overlay" id="dt-scene-overlay">
          <div class="dt-scene-card">
            <div class="dt-scene-icon" id="dt-scene-icon"></div>
            <p class="dt-scene-text" id="dt-scene-text"></p>
            <button class="dt-scene-go" id="dt-scene-go">🔍 開始辦案！</button>
          </div>
        </div>

        <div class="dt-stage" id="dt-stage"></div>

        <div class="dt-accuse" id="dt-accuse" style="display:none">
          <h3>🎯 指認兇手！</h3>
          <p class="dt-accuse-hint">根據你收集到的所有線索，誰才是真正的兇手？</p>
          <div class="dt-suspect-grid" id="dt-suspect-grid"></div>
        </div>

        <div class="dt-arc-overlay" id="dt-arc-overlay" style="display:none">
          <div class="dt-arc-card">
            <div class="dt-arc-icon">🐾</div>
            <h4 class="dt-arc-title">🐾 午夜貓影的線索</h4>
            <p class="dt-arc-text" id="dt-arc-text"></p>
            <button class="dt-arc-go" id="dt-arc-go">繼續 →</button>
          </div>
        </div>
      </div>

      <div class="dt-clear" id="dt-clear" style="display:none">
        <div id="dt-clear-info"></div>
        <button class="dt-clear-btn" id="dt-clear-btn">回案件列表</button>
      </div>
      </div>
    `;
  }

  function cacheEls(root) {
    els = {
      root,
      view: root.querySelector('#dt-view'),
      viewEmoji: root.querySelector('#dt-view-emoji'),
      artHost: root.querySelector('#dt-art'),
      select: root.querySelector('#dt-select'),
      cases: root.querySelector('#dt-cases'),
      caseScreen: root.querySelector('#dt-case-screen'),
      caseTitle: root.querySelector('#dt-case-title'),
      progress: root.querySelector('#dt-progress'),
      clueToggle: root.querySelector('#dt-clue-toggle'),
      clueCount: root.querySelector('#dt-clue-count'),
      clueboard: root.querySelector('#dt-clueboard'),
      sceneOverlay: root.querySelector('#dt-scene-overlay'),
      sceneIcon: root.querySelector('#dt-scene-icon'),
      sceneText: root.querySelector('#dt-scene-text'),
      sceneGo: root.querySelector('#dt-scene-go'),
      stage: root.querySelector('#dt-stage'),
      accuse: root.querySelector('#dt-accuse'),
      suspectGrid: root.querySelector('#dt-suspect-grid'),
      exitBtn: root.querySelector('#dt-exit-btn'),
      clear: root.querySelector('#dt-clear'),
      clearInfo: root.querySelector('#dt-clear-info'),
      clearBtn: root.querySelector('#dt-clear-btn'),
      arcOverlay: root.querySelector('#dt-arc-overlay'),
      arcText: root.querySelector('#dt-arc-text'),
      arcGo: root.querySelector('#dt-arc-go'),
    };
  }

  function bindStatic() {
    els.exitBtn.addEventListener('click', exitToSelect);
    els.clearBtn.addEventListener('click', exitToSelect);
    els.clueToggle.addEventListener('click', () => {
      snd.sfx('dt_card');
      const showing = els.clueboard.style.display !== 'none';
      els.clueboard.style.display = showing ? 'none' : 'block';
    });
    els.sceneGo.addEventListener('click', startInvestigation);
    els.arcGo.addEventListener('click', closeCase);
  }

  function showScreen(name) {
    screen = name;
    els.select.style.display = name === 'select' ? 'block' : 'none';
    els.caseScreen.style.display = (name === 'scene' || name === 'room' || name === 'accuse' || name === 'arc') ? 'block' : 'none';
    els.clear.style.display = name === 'clear' ? 'flex' : 'none';
    els.sceneOverlay.style.display = name === 'scene' ? 'flex' : 'none';
    els.stage.style.display = name === 'room' ? 'block' : 'none';
    els.accuse.style.display = name === 'accuse' ? 'block' : 'none';
    els.arcOverlay.style.display = name === 'arc' ? 'flex' : 'none';
    els.root.dataset.screen = name;
    els.viewEmoji.textContent = cs ? (name === 'arc' ? '🌙' : cs.icon) : '🕵️';
    sound();
  }

  // ===== Case select =====
  function renderSelect() {
    els.cases.innerHTML = '';
    const basics = [];
    const advs = [];
    DETECTIVE_CASES.forEach((c, i) => (c.adv ? advs : basics).push({ c, i }));

    const basicHeader = document.createElement('div');
    basicHeader.className = 'dt-section-header';
    basicHeader.innerHTML = '<h3>📁 事務所檔案</h3>';
    els.cases.appendChild(basicHeader);

    const basicGrid = document.createElement('div');
    basicGrid.className = 'dt-cases-grid';
    basics.forEach(({ c, i }) => basicGrid.appendChild(buildCaseCard(c, i)));
    els.cases.appendChild(basicGrid);

    if (advs.length) {
      const advHeader = document.createElement('div');
      advHeader.className = 'dt-section-header dt-section-header-adv';
      advHeader.innerHTML = '<h3>🌙 特別調查組</h3><p class="dt-section-sub">偵破全部事務所檔案後開放</p>';
      els.cases.appendChild(advHeader);

      const advGrid = document.createElement('div');
      advGrid.className = 'dt-cases-grid dt-cases-grid-adv';
      advs.forEach(({ c, i }) => advGrid.appendChild(buildCaseCard(c, i)));
      els.cases.appendChild(advGrid);
    }
  }

  function buildCaseCard(c, i) {
    const unlocked = isUnlocked(i);
    const stars = save.done[c.id] || 0;
    const card = document.createElement('button');
    card.className = 'dt-case-card' + (c.adv ? ' dt-case-card-adv' : '') + (unlocked ? '' : ' locked') + (stars ? ' cleared' : '');
    card.innerHTML =
      `<span class="dt-case-icon">${unlocked ? c.icon : '🔒'}</span>` +
      `<span class="dt-case-name">案件 ${i + 1}：${c.title}</span>` +
      `<span class="dt-case-stars">${stars ? '⭐'.repeat(stars) : (unlocked ? '尚未偵破' : '完成上一案解鎖')}</span>`;
    if (unlocked) card.addEventListener('click', () => enterCase(c));
    return card;
  }

  function exitToSelect() {
    TTSManager.stop();
    // leaving while the culprit is being caught (or at Luna's card): the case is solved, settle it first
    if (pendingClose) { closeCase(); return; }
    caseTok++;
    solving = false;
    GameEngine.setDeferLevelUp(false);
    GameEngine.flushPendingLevelUps();
    cs = null;
    showScreen('select');
    renderSelect();
    stage();
  }

  // ===== Case flow =====
  function enterCase(c) {
    caseTok++;
    solving = false;
    pendingClose = false;
    cs = c;
    roomIdx = 0;
    clues = [];
    firstTryCount = 0;
    wrongAccuseCount = 0;
    roomRT = null;
    GameEngine.setDeferLevelUp(true);

    els.caseTitle.textContent = `${c.icon} ${c.title}`;
    els.sceneIcon.textContent = c.icon;
    els.sceneText.textContent = c.sceneZh;
    renderProgress();
    renderClueBoard();
    els.clueboard.style.display = 'none';
    showScreen('scene');
    snd.sfx('dt_open');
    toView();
    stage();
  }

  function startInvestigation() {
    if (scene) scene.gone();
    renderRoom(0);
  }

  // A new step starts at the top: picture first, then its question
  function toView() {
    if (!shown) return;
    const hud = document.getElementById('hud'), bar = hud ? hud.offsetHeight : 0;   // sticky, hidden when maximized
    els.root.style.setProperty('--dt-top', bar + 'px');
    const top = els.root.getBoundingClientRect().top - bar;
    if (top < -4 || top > 60) els.root.scrollIntoView({ block: 'start' });
  }

  function renderProgress() {
    els.progress.innerHTML = '';
    cs.rooms.forEach((r, i) => {
      const dot = document.createElement('span');
      dot.className = 'dt-progress-dot' + (i < roomIdx || screen === 'accuse' ? ' done' : (i === roomIdx && screen === 'room' ? ' active' : ''));
      dot.textContent = i < roomIdx || screen === 'accuse' ? '✅' : String(i + 1);
      els.progress.appendChild(dot);
    });
  }

  function renderClueBoard() {
    els.clueCount.textContent = String(clues.length);
    els.clueboard.innerHTML = clues.length
      ? clues.map((c, i) => `<div class="dt-clue-note">📌 <b>線索 ${i + 1}：</b>${c}</div>`).join('')
      : '<div class="dt-clue-empty">尚未發現任何線索……快去解開謎題吧！</div>';
  }

  // ===== Rooms =====
  function currentRoom() {
    return cs ? cs.rooms[roomIdx] : null;
  }

  function renderRoom(idx) {
    roomIdx = idx;
    solving = false;
    TTSManager.stop();
    showScreen('room');
    renderProgress();
    const room = currentRoom();
    roomRT = { firstTry: true, hintUsed: false };
    els.stage.innerHTML = '';
    els.stage.appendChild(buildPuzzle(room));
    snd.sfx(peopleOf(room) ? 'dt_who' : 'dt_step');
    showRoom();
    toView();
  }

  function buildPuzzle(room) {
    const wrap = document.createElement('div');
    wrap.className = 'dt-puzzle dt-puzzle-' + room.type;

    if (room.type === 'read') {
      wrap.innerHTML = `
        <div class="dt-puzzle-label">📖 閱讀線索</div>
        <p class="dt-passage" id="dt-passage-text">${room.textEn}</p>
        <p class="dt-question">${room.question}</p>
        <div class="dt-options" id="dt-options"></div>
        <div class="dt-feedback" id="dt-feedback"></div>
      `;
      if (TTSManager.isSupported()) {
        wrap.querySelector('#dt-passage-text').after(ttsAfter(room.textEn));
      }
      const optWrap = wrap.querySelector('#dt-options');
      room.options.forEach((opt, j) => optWrap.appendChild(makeOptionButton(opt, j, room)));
      maybeAddHintOption(wrap, room);
    } else if (room.type === 'liar') {
      wrap.innerHTML = `
        <div class="dt-puzzle-label">🕵️ 誰在說謊？</div>
        <p class="dt-fact">📋 已知事實：${room.factZh}</p>
        <div class="dt-statements" id="dt-statements"></div>
        <div class="dt-feedback" id="dt-feedback"></div>
      `;
      const stWrap = wrap.querySelector('#dt-statements');
      room.statements.forEach((st, j) => {
        const row = document.createElement('div');
        row.className = 'dt-statement';
        const speaker = document.createElement('div');
        speaker.className = 'dt-speaker';
        speaker.textContent = st.speaker;
        const text = document.createElement('div');
        text.className = 'dt-statement-text';
        text.textContent = `"${st.textEn}"`;
        row.appendChild(speaker);
        row.appendChild(text);
        if (TTSManager.isSupported()) row.appendChild(talkOn(TTSManager.createButton(st.textEn, 'en-US'), j, st.textEn));
        const btn = document.createElement('button');
        btn.className = 'dt-opt dt-liar-btn';
        btn.dataset.idx = j;
        btn.textContent = '🚨 就是這句是謊言！';
        btn.addEventListener('click', () => onAnswer(room, j, btn, wrap));
        row.appendChild(btn);
        stWrap.appendChild(row);
      });
      maybeAddHintOption(wrap, room);
    } else if (room.type === 'code') {
      wrap.innerHTML = `
        <div class="dt-puzzle-label">🔐 解碼謎題</div>
        <p class="dt-riddle" id="dt-riddle-text">${room.riddleEn}</p>
        <div class="dt-code-display" id="dt-code-display"></div>
        <div class="dt-letter-bank" id="dt-letter-bank"></div>
        <div class="dt-code-actions">
          <button class="dt-backspace-btn" id="dt-backspace-btn">⌫ 刪除</button>
        </div>
        <div class="dt-feedback" id="dt-feedback"></div>
      `;
      if (TTSManager.isSupported()) wrap.querySelector('#dt-riddle-text').after(ttsAfter(room.riddleEn));
      setupCodeRoom(wrap, room);
    } else if (room.type === 'witness') {
      wrap.innerHTML = `
        <div class="dt-puzzle-label">👀 目擊者描述</div>
        <p class="dt-desc" id="dt-desc-text">${room.descEn}</p>
        <div class="dt-suspect-grid" id="dt-suspect-options"></div>
        <div class="dt-feedback" id="dt-feedback"></div>
      `;
      if (TTSManager.isSupported()) wrap.querySelector('#dt-desc-text').after(ttsAfter(room.descEn));
      const grid = wrap.querySelector('#dt-suspect-options');
      room.options.forEach((opt, j) => {
        const btn = document.createElement('button');
        btn.className = 'dt-opt dt-suspect-opt';
        btn.dataset.idx = j;
        btn.innerHTML = `<span class="dt-suspect-emoji">${opt.emoji}</span><span class="dt-suspect-label">${opt.label}</span>`;
        btn.addEventListener('click', () => onAnswer(room, j, btn, wrap));
        grid.appendChild(btn);
      });
      maybeAddHintOption(wrap, room);
    } else if (room.type === 'timeline') {
      wrap.innerHTML = `
        <div class="dt-puzzle-label">🕰️ 事件時間線</div>
        <p class="dt-timeline-intro">${room.introZh}</p>
        <div class="dt-timeline-events" id="dt-timeline-events"></div>
        <div class="dt-timeline-strip" id="dt-timeline-strip"></div>
        <div class="dt-timeline-actions">
          <button class="dt-timeline-undo" id="dt-timeline-undo">🔄 重排</button>
        </div>
        <div class="dt-feedback" id="dt-feedback"></div>
      `;
      setupTimelineRoom(wrap, room);
    } else if (room.type === 'alibi') {
      wrap.innerHTML = `
        <div class="dt-puzzle-label">🗂️ 案件檔案：找出矛盾的不在場證明</div>
        <div class="dt-alibi-fact">📋 <b>已知事實：</b>${room.factZh}</div>
        <div class="dt-alibi-grid" id="dt-alibi-grid"></div>
        <div class="dt-feedback" id="dt-feedback"></div>
      `;
      const grid = wrap.querySelector('#dt-alibi-grid');
      room.suspects.forEach((s, j) => {
        const file = document.createElement('div');
        file.className = 'dt-alibi-file';
        const btn = document.createElement('button');
        btn.className = 'dt-opt dt-alibi-suspect';
        btn.dataset.idx = j;
        btn.innerHTML =
          `<span class="dt-alibi-tab">案 ${j + 1} 號檔案</span>` +
          `<span class="dt-suspect-emoji">${s.emoji}</span>` +
          `<span class="dt-suspect-label">${s.name}</span>` +
          `<span class="dt-alibi-text">"${s.alibiEn}"</span>`;
        btn.addEventListener('click', () => {
          if (btn.disabled || solving) return;
          if (j !== room.a) {
            wrap.classList.add('dt-shake');
            setTimeout(() => wrap.classList.remove('dt-shake'), 500);
          }
          onAnswer(room, j, btn, wrap);
        });
        file.appendChild(btn);
        grid.appendChild(file);
      });
    }
    return wrap;
  }

  // ===== Timeline puzzle =====
  function setupTimelineRoom(wrap, room) {
    roomRT.picks = [];
    const evWrap = wrap.querySelector('#dt-timeline-events');
    room.events.forEach((ev, j) => {
      const card = document.createElement('button');
      card.className = 'dt-timeline-card';
      card.dataset.idx = j;
      card.innerHTML = `<span class="dt-timeline-text">${ev}</span>`;
      card.addEventListener('click', () => pickTimelineEvent(wrap, room, j));
      evWrap.appendChild(card);
    });
    wrap.querySelector('#dt-timeline-undo').addEventListener('click', () => { if (!solving) resetTimelinePicks(wrap, room); });
    renderTimelineStrip(wrap, room);
  }

  function pickTimelineEvent(wrap, room, j) {
    if (solving || roomRT.picks.includes(j) || roomRT.picks.length >= room.events.length) return;
    roomRT.picks.push(j);
    snd.sfx('dt_card');
    const card = wrap.querySelector(`.dt-timeline-card[data-idx="${j}"]`);
    if (card) card.classList.add('picked');
    renderTimelineStrip(wrap, room);
    if (roomRT.picks.length === room.events.length) checkTimeline(wrap, room);
  }

  function renderTimelineStrip(wrap, room) {
    const strip = wrap.querySelector('#dt-timeline-strip');
    strip.innerHTML = '';
    for (let i = 0; i < room.events.length; i++) {
      const slot = document.createElement('div');
      const filled = i < roomRT.picks.length;
      slot.className = 'dt-timeline-slot' + (filled ? ' filled' : '');
      slot.innerHTML =
        `<span class="dt-timeline-stamp">${i + 1}</span>` +
        `<span class="dt-timeline-slot-text">${filled ? room.events[roomRT.picks[i]] : '？'}</span>`;
      strip.appendChild(slot);
    }
  }

  function resetTimelinePicks(wrap, room) {
    roomRT.picks = [];
    wrap.querySelectorAll('.dt-timeline-card').forEach(c => c.classList.remove('picked'));
    renderTimelineStrip(wrap, room);
  }

  function checkTimeline(wrap, room) {
    const correct = roomRT.picks.every((v, i) => v === room.order[i]);
    if (correct) {
      finishRoomCorrect(room, wrap);
    } else {
      roomRT.firstTry = false;
      snd.sfx('dt_wrong');
      if (scene) scene.wrong(-1);
      wrap.classList.add('dt-shake');
      setTimeout(() => wrap.classList.remove('dt-shake'), 500);
      const fb = wrap.querySelector('#dt-feedback');
      fb.textContent = `💡 ${room.explainZh} 再試一次！`;
      fb.classList.add('show');
      const rt = roomRT;
      later(700, () => { if (roomRT === rt) resetTimelinePicks(wrap, room); });
    }
  }

  function ttsAfter(text) {
    const span = document.createElement('div');
    span.className = 'dt-tts-row';
    if (TTSManager.isSupported()) span.appendChild(talkOn(TTSManager.createButton(text, 'en-US'), -2, text));
    return span;
  }

  function makeOptionButton(text, j, room) {
    const btn = document.createElement('button');
    btn.className = 'dt-opt';
    btn.dataset.idx = j;
    btn.textContent = text;
    btn.addEventListener('click', () => onAnswer(room, j, btn, btn.closest('.dt-puzzle')));
    return btn;
  }

  // Hint crystal: eliminate one wrong option (read/liar/witness)
  function maybeAddHintOption(wrap, room) {
    if (!GameEngine.hasBuff('hint') || roomRT.hintUsed) return;
    const hb = document.createElement('button');
    hb.className = 'dt-hint-btn';
    hb.textContent = '🔮 用提示水晶刪去一個錯誤選項';
    hb.addEventListener('click', () => {
      if (!GameEngine.hasBuff('hint') || roomRT.hintUsed) return;
      GameEngine.consumeBuff('hint');
      roomRT.hintUsed = true;
      snd.sfx('dt_hint');
      GameEngine.showToast('🔮 提示水晶生效！', 'achievement');
      const wrongBtns = [...wrap.querySelectorAll('.dt-opt')].filter(b => Number(b.dataset.idx) !== room.a && !b.disabled);
      if (wrongBtns.length) { wrongBtns[0].disabled = true; wrongBtns[0].classList.add('eliminated'); }
      hb.remove();
    });
    wrap.appendChild(hb);
  }

  function onAnswer(room, idx, btn, wrap) {
    if (btn.disabled || solving) return;
    if (idx === room.a) {
      btn.classList.add('correct');
      finishRoomCorrect(room, wrap);
    } else {
      btn.disabled = true;
      btn.classList.add('wrong');
      roomRT.firstTry = false;
      snd.sfx('dt_wrong');
      if (scene) scene.wrong(idx);
      const fb = wrap.querySelector('#dt-feedback');
      fb.textContent = `💡 ${room.explainZh} 再試一次！`;
      fb.classList.add('show');
    }
  }

  function finishRoomCorrect(room, wrap) {
    if (solving) return;
    solving = true;
    snd.sfx(room.type === 'code' ? 'dt_safe' : room.type === 'timeline' ? 'dt_clock' : 'dt_right');
    if (scene) scene.right(peopleOf(room) ? room.a : -1);
    const fb = wrap.querySelector('#dt-feedback');
    if (fb) { fb.textContent = `✅ 答對了！${room.explainZh}`; fb.classList.add('show', 'good'); }

    let xp = 15, gems = 1;
    if (GameEngine.hasBuff('double_xp')) {
      xp *= 2;
      GameEngine.consumeBuff('double_xp');
      GameEngine.showToast('📜 雙倍經驗卷軸生效！', 'achievement');
    }
    if (GameEngine.hasBuff('gem_bonus')) {
      gems += 2;
      GameEngine.consumeBuff('gem_bonus');
      GameEngine.showToast('💠 寶石探測器生效！+2 額外寶石', 'gem');
    }
    GameEngine.addXP(xp);
    GameEngine.addGems(gems);

    if (roomRT.firstTry) firstTryCount++;
    clues.push(room.clueZh);
    renderClueBoard();

    if (fb && shown) fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    later(wide ? 1900 : 900, () => {
      if (roomIdx + 1 < cs.rooms.length) {
        renderRoom(roomIdx + 1);
      } else {
        renderAccuse();
      }
    });
  }

  // ===== Code puzzle =====
  function setupCodeRoom(wrap, room) {
    const bankLetters = shuffle(room.letterBank.slice());
    roomRT.bank = bankLetters.map(ch => ({ ch, used: false }));
    roomRT.built = []; // array of bank indices, in order typed
    const bankWrap = wrap.querySelector('#dt-letter-bank');
    roomRT.bank.forEach((entry, bi) => {
      const b = document.createElement('button');
      b.className = 'dt-letter-btn';
      b.textContent = entry.ch;
      b.dataset.bi = bi;
      b.addEventListener('click', () => pickLetter(wrap, room, bi));
      bankWrap.appendChild(b);
    });
    wrap.querySelector('#dt-backspace-btn').addEventListener('click', () => backspaceLetter(wrap, room));
    renderCodeDisplay(wrap, room);

    // Hint crystal: reveal the next correct letter
    if (GameEngine.hasBuff('hint') && !roomRT.hintUsed) {
      const hb = document.createElement('button');
      hb.className = 'dt-hint-btn';
      hb.textContent = '🔮 用提示水晶顯示下一個字母';
      hb.addEventListener('click', () => {
        if (!GameEngine.hasBuff('hint') || roomRT.hintUsed) return;
        const need = room.answer[roomRT.built.length];
        const bi = roomRT.bank.findIndex(e => !e.used && e.ch === need);
        if (bi === -1) return;
        GameEngine.consumeBuff('hint');
        roomRT.hintUsed = true;
        snd.sfx('dt_hint');
        GameEngine.showToast('🔮 提示水晶生效！', 'achievement');
        pickLetter(wrap, room, bi);
        hb.remove();
      });
      wrap.appendChild(hb);
    }
  }

  function renderCodeDisplay(wrap, room) {
    const disp = wrap.querySelector('#dt-code-display');
    disp.innerHTML = '';
    for (let i = 0; i < room.answer.length; i++) {
      const slot = document.createElement('span');
      slot.className = 'dt-code-slot' + (i < roomRT.built.length ? ' filled' : '');
      slot.textContent = i < roomRT.built.length ? roomRT.bank[roomRT.built[i]].ch : '_';
      disp.appendChild(slot);
    }
  }

  function pickLetter(wrap, room, bi) {
    if (solving || roomRT.built.length >= room.answer.length) return;
    const entry = roomRT.bank[bi];
    if (!entry || entry.used) return;
    entry.used = true;
    roomRT.built.push(bi);
    snd.sfx('dt_dial');
    if (scene) scene.code(roomRT.built.length / room.answer.length);
    const btn = wrap.querySelector(`.dt-letter-btn[data-bi="${bi}"]`);
    if (btn) btn.disabled = true;
    renderCodeDisplay(wrap, room);
    if (roomRT.built.length === room.answer.length) checkCode(wrap, room);
  }

  function backspaceLetter(wrap, room) {
    if (solving || !roomRT.built.length) return;
    snd.sfx('dt_dial');
    const bi = roomRT.built.pop();
    roomRT.bank[bi].used = false;
    const btn = wrap.querySelector(`.dt-letter-btn[data-bi="${bi}"]`);
    if (btn) btn.disabled = false;
    renderCodeDisplay(wrap, room);
  }

  function checkCode(wrap, room) {
    const built = roomRT.built.map(bi => roomRT.bank[bi].ch).join('');
    if (built === room.answer) {
      finishRoomCorrect(room, wrap);
    } else {
      roomRT.firstTry = false;
      snd.sfx('dt_wrong');
      if (scene) scene.wrong(-1);
      const fb = wrap.querySelector('#dt-feedback');
      fb.textContent = `💡 ${room.explainZh} 再試一次！`;
      fb.classList.add('show');
      const rt = roomRT;
      later(700, () => {
        if (roomRT !== rt) return;
        // reset the attempt so the player (or test) can retry
        roomRT.built.forEach(bi => { roomRT.bank[bi].used = false; });
        roomRT.built = [];
        wrap.querySelectorAll('.dt-letter-btn').forEach(b => { b.disabled = false; });
        renderCodeDisplay(wrap, room);
        if (scene) scene.code(0);
      });
    }
  }

  // ===== Culprit accusation =====
  function renderAccuse() {
    solving = false;
    showScreen('accuse');
    renderProgress();
    snd.sfx('dt_lineup');
    if (scene) scene.accuse(cs.culprit.suspects);
    toView();
    els.suspectGrid.innerHTML = '';
    cs.culprit.suspects.forEach((s, j) => {
      const btn = document.createElement('button');
      btn.className = 'dt-opt dt-suspect-opt dt-accuse-opt';
      btn.dataset.idx = j;
      btn.innerHTML = `<span class="dt-suspect-emoji">${s.emoji}</span><span class="dt-suspect-label">${s.name}</span><span class="dt-suspect-desc">${s.zh}</span>`;
      btn.addEventListener('click', () => onAccuse(j, btn));
      els.suspectGrid.appendChild(btn);
    });
  }

  function onAccuse(idx, btn) {
    if (solving) return;
    if (idx === cs.culprit.answer) {
      solving = true;
      pendingClose = true;
      btn.classList.add('correct');
      snd.sfx('dt_caught');
      if (!scene) { afterCaught(); return; }
      scene.accuseRight(idx);
      later(1300, () => snd.sfx('dt_item'));
      later(3000, afterCaught);
    } else {
      btn.classList.add('wrong');
      wrongAccuseCount++;
      snd.sfx('dt_no');
      if (scene) scene.accuseWrong(idx);
      GameEngine.showToast('❌ 不是這個人！再想想線索板上的證據吧！', 'error');
      setTimeout(() => { btn.classList.remove('wrong'); }, 500);
    }
  }

  function afterCaught() {
    if (!cs.arcZh) { closeCase(); return; }
    els.arcText.textContent = cs.arcZh;
    showScreen('arc');
    snd.sfx('dt_moon');
    if (scene) scene.arc();
    toView();
  }

  function closeCase() {
    if (!pendingClose) return;
    pendingClose = false;
    caseTok++;
    solving = false;
    const ratio = firstTryCount / cs.rooms.length;
    let stars = ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : 1;
    if (wrongAccuseCount > 0) stars = Math.max(1, stars - 1);

    let xp = cs.adv ? 60 : 40;
    let gems = cs.adv ? 15 : 10;
    if (GameEngine.hasBuff('double_xp')) {
      xp *= 2;
      GameEngine.consumeBuff('double_xp');
      GameEngine.showToast('📜 雙倍經驗卷軸生效！', 'achievement');
    }
    if (GameEngine.hasBuff('gem_bonus')) {
      gems += 5;
      GameEngine.consumeBuff('gem_bonus');
      GameEngine.showToast('💠 寶石探測器生效！+5 額外寶石', 'gem');
    }
    GameEngine.addXP(xp);
    GameEngine.addGems(gems);
    GameEngine.recordDetectiveCase();
    snd.sfx('dt_case');

    save.done[cs.id] = Math.max(save.done[cs.id] || 0, stars);
    persist();

    GameEngine.setDeferLevelUp(false);
    GameEngine.flushPendingLevelUps();

    const idx = DETECTIVE_CASES.findIndex(c => c.id === cs.id);
    const next = DETECTIVE_CASES[idx + 1];
    els.clearInfo.innerHTML =
      `<div class="dt-clear-stars">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` +
      `${cs.icon} <b>${cs.title}</b> 案件偵破！（答對率 ${Math.round(ratio * 100)}%）<br>` +
      `🔎 <b>兇手就是：${cs.culprit.suspects[cs.culprit.answer].emoji} ${cs.culprit.suspects[cs.culprit.answer].name}</b><br>` +
      `<p class="dt-clear-clue">${cs.culprit.clueZh}</p>` +
      `獲得 <b>+${xp} XP</b> 和 <b>+${gems} 💎</b><br>` +
      (next ? `🔓 已解鎖：案件 ${idx + 2}：${next.icon} ${next.title}` : '🏆 恭喜你偵破了英語偵探社的所有案件！');
    showScreen('clear');
    if (scene) scene.win([cs.culprit.suspects[cs.culprit.answer]]);
    toView();
  }

  // ===== Test helpers =====
  function testAnswer(correctBool) {
    const room = currentRoom();
    if (!room || screen !== 'room') return;
    if (room.type === 'code') {
      const guess = correctBool ? room.answer.split('') : wrongCodeGuess(room);
      // Clear any partially built state first
      if (roomRT.built.length) {
        while (roomRT.built.length) {
          const bi = roomRT.built.pop();
          roomRT.bank[bi].used = false;
        }
        const wrap = els.stage.querySelector('.dt-puzzle-code');
        if (wrap) { wrap.querySelectorAll('.dt-letter-btn').forEach(b => { b.disabled = false; }); renderCodeDisplay(wrap, room); }
      }
      const wrap = els.stage.querySelector('.dt-puzzle-code');
      guess.forEach(ch => {
        const bi = roomRT.bank.findIndex(e => !e.used && e.ch === ch);
        if (bi !== -1) pickLetter(wrap, room, bi);
      });
    } else if (room.type === 'timeline') {
      const wrap = els.stage.firstElementChild;
      resetTimelinePicks(wrap, room);
      const seq = correctBool ? room.order.slice() : wrongTimelineGuess(room);
      seq.forEach(j => {
        const btn = wrap.querySelector(`.dt-timeline-card[data-idx="${j}"]`);
        if (btn) btn.click();
      });
    } else if (room.type === 'alibi') {
      const idx = correctBool ? room.a : (room.a === 0 ? 1 : 0);
      const wrap = els.stage.firstElementChild;
      const btn = wrap && wrap.querySelector(`.dt-alibi-suspect[data-idx="${idx}"]`);
      if (btn) btn.click();
    } else {
      const idx = correctBool ? room.a : (room.a === 0 ? 1 : 0);
      const wrap = els.stage.firstElementChild;
      const btn = wrap && wrap.querySelector(`.dt-opt[data-idx="${idx}"]`);
      if (btn) btn.click();
    }
  }

  // Build a wrong tap order for a timeline room, guaranteed to differ from
  // room.order (swapping the first two picks always differs since order
  // holds distinct indexes).
  function wrongTimelineGuess(room) {
    const g = room.order.slice();
    [g[0], g[1]] = [g[1], g[0]];
    return g;
  }

  // Build a wrong-length-matching guess for a code room's answer, guaranteed
  // to differ from the real answer (used by wrong-path tests).
  function wrongCodeGuess(room) {
    const bankChars = room.letterBank.slice();
    const len = room.answer.length;
    // Rotate the answer's own letters by one so length matches but the
    // word (almost certainly) doesn't, falling back to a decoy swap.
    let guess = room.answer.split('');
    guess.push(guess.shift());
    if (guess.join('') === room.answer) {
      // answer was a single repeated letter (never happens here) — swap
      // in a decoy letter instead.
      const decoy = bankChars.find(ch => !room.answer.includes(ch));
      if (decoy) guess[0] = decoy;
    }
    return guess;
  }

  function testAccuse(idx) {
    if (screen !== 'accuse') return;
    const btn = els.suspectGrid.querySelector(`.dt-opt[data-idx="${idx}"]`);
    if (btn) btn.click();
  }

  // ===== Utils =====
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  return { init, onShow };
})();
