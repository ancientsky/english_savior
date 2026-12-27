/* ===== App Init & Navigation ===== */

document.addEventListener('DOMContentLoaded', () => {
  // Load game state
  GameEngine.load();
  GameEngine.recordStreak();
  GameEngine.updateStats();
  MusicManager.init();
  MusicManager.playForZone('hub');   // starts sounding after the first user gesture

  // The parts every page needs; a game's own module starts when it is first opened (openZone below).
  // Isolated so one failing can't break the rest.
  [DailyQuests, CloudSave, HubView].forEach(startModule);

  // Navigation: anything that names a zone opens it
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-zone]');
    if (el) openZone(el.dataset.zone);
  });

  // Deep links: index.html#relic (or ?zone=relic) opens a zone directly, by
  // clicking its nav tab so the zone's own onShow hook runs exactly as for a tap.
  const openFromUrl = () => {
    const want = (location.hash || '').replace(/^#\/?/, '') || new URLSearchParams(location.search).get('zone');
    if (!want || !/^[a-z]+$/.test(want)) return;
    const tab = document.querySelector(`.nav-tab[data-zone="${want}"]`);
    if (tab && !tab.classList.contains('active')) tab.click();
  };
  window.addEventListener('hashchange', openFromUrl);
  openFromUrl();

  // Modal close buttons
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close).classList.remove('active');
    });
  });

  // Close modals on backdrop click
  document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', e => {
      if (e.target === modal) modal.classList.remove('active');
    });
  });

  // Game fullscreen buttons (one per game zone)
  document.querySelectorAll('.zone-fs-btn').forEach(btn => {
    btn.addEventListener('click', toggleGameFullscreen);
  });
  // Leaving native fullscreen (Esc / system gesture) also exits maximize mode
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(evt => {
    document.addEventListener(evt, () => {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        setGameMax(false);
      }
    });
  });
  // Esc exits the CSS-only fallback mode (browsers without the Fullscreen API)
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('game-max') &&
        !document.fullscreenElement && !document.webkitFullscreenElement) {
      setGameMax(false);
    }
  });

  // HUD buttons
  document.getElementById('btn-shop').addEventListener('click', GameEngine.showShop);
  document.getElementById('btn-inventory').addEventListener('click', GameEngine.showInventory);
  document.getElementById('btn-achievements').addEventListener('click', GameEngine.showAchievements);
  document.getElementById('btn-cloud').addEventListener('click', CloudSave.showModal);
  const musicBtn = document.getElementById('btn-music');
  const syncMusicBtn = () => {
    musicBtn.textContent = MusicManager.isEnabled() ? '🎵' : '🔇';
    musicBtn.title = MusicManager.isEnabled() ? '背景音樂：開（點擊關閉）' : '背景音樂：關（點擊開啟）';
  };
  musicBtn.addEventListener('click', () => {
    MusicManager.setEnabled(!MusicManager.isEnabled());
    syncMusicBtn();
  });
  syncMusicBtn();
  // Aa 字體大小三段切換（標準/大/特大），全站生效並記憶
  const FONT_SCALES = [
    { key: 'std', label: 'Aa', title: '字體大小：標準（點擊放大）' },
    { key: 'lg',  label: 'A+', title: '字體大小：大（點擊再放大）' },
    { key: 'xl',  label: 'A++', title: '字體大小：特大（點擊回標準）' },
  ];
  const fontBtn = document.getElementById('btn-fontsize');
  const applyFontScale = key => {
    if (key === 'std') document.body.removeAttribute('data-fontscale');
    else document.body.setAttribute('data-fontscale', key);
    const s = FONT_SCALES.find(f => f.key === key) || FONT_SCALES[0];
    fontBtn.textContent = s.label;
    fontBtn.title = s.title;
    // canvas/3D games re-fit to the zoomed layout
    window.dispatchEvent(new Event('resize'));
  };
  let fontScale = localStorage.getItem('font_scale') || 'std';
  if (!FONT_SCALES.some(f => f.key === fontScale)) fontScale = 'std';
  applyFontScale(fontScale);
  fontBtn.addEventListener('click', () => {
    const idx = FONT_SCALES.findIndex(f => f.key === fontScale);
    fontScale = FONT_SCALES[(idx + 1) % FONT_SCALES.length].key;
    localStorage.setItem('font_scale', fontScale);
    applyFontScale(fontScale);
  });
  document.getElementById('btn-help').addEventListener('click', () => {
    document.getElementById('modal-help').classList.add('active');
  });
});

/* ===== Game fullscreen (畫面最大化) =====
   Uses the native Fullscreen API where available (desktop, Android),
   plus a CSS class that hides the HUD/nav so the active game fills the
   viewport. On iPhone Safari (no Fullscreen API for regular elements)
   the CSS mode alone still maximizes the play area. */
function setGameMax(on) {
  document.body.classList.toggle('game-max', on);
  document.querySelectorAll('.zone-fs-btn').forEach(b => {
    b.textContent = on ? '✕' : '⛶';
    b.title = on ? '離開最大化（Esc）' : '遊戲畫面最大化';
  });
  // Let canvas games (spelling runner, empire 3D) recompute their size
  window.dispatchEvent(new Event('resize'));
}

function toggleGameFullscreen() {
  const on = !document.body.classList.contains('game-max');
  if (on) {
    const el = document.documentElement;
    try {
      if (el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    } catch { /* CSS-only fallback below still applies */ }
  } else {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } catch { /* ignore */ }
  }
  setGameMax(on);
}

/* ===== Opening a zone =====
   A game is downloaded the first time it is opened (js/loader.js), then its init() runs once, then it is shown.
   With everything already here the whole thing happens inside the click, so sound and fullscreen keep their gesture. */
const GAMES = {
  minecraft: () => MinecraftGame, roblox: () => RobloxGame, youtube: () => YoutubeGame, spelling: () => SpellingGame,
  listening: () => ListeningGame, empire: () => EmpireGame, candy: () => CandyGame, sling: () => SlingGame,
  builder: () => BuilderGame, speak: () => SpeakGame, tower: () => TowerGame, rpg: () => RpgGame, sky: () => SkyGame,
  pets: () => PetsGame, typing: () => TypingGame, tutor: () => TutorGame, detective: () => DetectiveGame,
  fishing: () => FishingGame, wizard: () => WizardGame, rhythm: () => RhythmGame, alchemy: () => AlchemyGame,
  order: () => OrderGame, relic: () => RelicGame,
};
const startedGames = new Set();
let openTicket = 0;   // a newer choice makes an older download irrelevant

function startModule(mod) {
  try { mod.init(); } catch (err) { console.error('Module init failed:', err); }
}

function openZone(zone) {
  const mine = ++openTicket;
  if (ZoneLoader.ready(zone)) { showZone(zone); return; }
  const card = document.querySelector(`.hb-card[data-zone="${zone}"]`);
  Waiting.open({ pic: card.querySelector('img').src, name: card.querySelector('.hb-name').textContent });
  ZoneLoader.load(zone, f => { if (mine === openTicket) Waiting.progress(f); }).then(
    () => { if (mine === openTicket) showZone(zone); },
    err => {
      console.error(err);
      if (mine !== openTicket) return;
      // Scripts that ran without their missing neighbour can't be repaired in place, so trying again means a fresh page.
      Waiting.fail('網路好像斷了，這個遊戲沒有載入完成。',
        () => { location.hash = zone; location.reload(); }, () => { history.replaceState(null, '', location.pathname); location.reload(); });
    });
}

function showZone(zone) {
  const game = GAMES[zone];
  if (game && !startedGames.has(zone)) {
    startedGames.add(zone);
    try { game().init(); } catch (err) { console.error('Module init failed:', err); }
  }
  switchZone(zone);
  if (zone === 'daily') DailyQuests.render();
  if (game) HubView.visited(zone);
  // One microtask later: the zone we left hears about it through a MutationObserver and silences its ambience,
  // and that has to happen before the new one starts its own.
  queueMicrotask(() => {
    if (!document.getElementById('zone-' + zone).classList.contains('active')) return;
    if (zone === 'hub') HubView.onShow();
    // Resume paused game loops when their zone becomes visible again
    if (game) try { game().onShow(); } catch (err) { console.error('Zone failed to open:', err); }
    if (Waiting.shown) { if (game) closeCurtainWhenBuilt(zone, openTicket); else Waiting.close(); }
  });
}

/* The loading screen (js/waiting.js) stays until the game's 3D picture stands, so a child never looks at a half-built page.
   Nothing to wait for (a list page, no WebGL) closes it at once; nine seconds is the most it may hold a game back. */
function sceneBuilding(zone) {
  const root = document.getElementById('zone-' + zone);
  if (root.querySelector('.art-loading, .rl-veil:not(.is-out)') || (root.querySelector('.rl-cine.is-prep') && !root.querySelector('.rl-prep-tap'))) return true;   // (秘境遠征 may be asking for a tap)
  return zone === 'tower' && RelicArt.ok() && !root.querySelector('.has-art');   // the tower has no mark of its own while it builds
}
function closeCurtainWhenBuilt(zone, mine) {
  const until = performance.now() + 9000; let calm = 0;
  Waiting.creep(4200);
  (function look() {
    if (mine !== openTicket) return;   // the next zone looks after the curtain now
    calm = sceneBuilding(zone) ? 0 : calm + 1;
    if (calm > 1 || performance.now() > until) Waiting.close(); else setTimeout(look, 60);
  })();
}

let hubScroll = 0;
function switchZone(zoneId) {
  const wasHub = document.body.classList.contains('at-hub');
  if (wasHub && zoneId !== 'hub') hubScroll = window.scrollY;
  document.querySelectorAll('.zone').forEach(z => z.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));

  const zone = document.getElementById('zone-' + zoneId);
  if (zone) zone.classList.add('active');

  const tab = document.querySelector(`.nav-tab[data-zone="${zoneId}"]`);
  if (tab) tab.classList.add('active');

  document.body.classList.toggle('at-hub', zoneId === 'hub');
  if (wasHub !== (zoneId === 'hub')) window.scrollTo(0, zoneId === 'hub' ? hubScroll : 0);

  // Background music follows the zone's mood — except 英語節奏星, which plays
  // its own in-time backing track and must not have a second tempo underneath.
  if (typeof MusicManager !== 'undefined') {
    if (zoneId === 'rhythm') MusicManager.stop();
    else MusicManager.playForZone(zoneId);
  }
}
