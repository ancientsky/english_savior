/* ===== App Init & Navigation ===== */

document.addEventListener('DOMContentLoaded', () => {
  // Load game state
  GameEngine.load();
  GameEngine.recordStreak();
  GameEngine.updateStats();
  MusicManager.init();
  MusicManager.playForZone('hub');   // starts sounding after the first user gesture

  // Init modules — isolated so one game failing can't break the rest
  [
    MinecraftGame, RobloxGame, YoutubeGame, SpellingGame, ListeningGame,
    EmpireGame, CandyGame, SlingGame, BuilderGame, SpeakGame, TowerGame,
    RpgGame, SkyGame, PetsGame, TypingGame, TutorGame, DetectiveGame, FishingGame,
    WizardGame, RhythmGame, AlchemyGame, OrderGame, RelicGame,
    DailyQuests, CloudSave, HubView,
  ].forEach(mod => {
    try {
      mod.init();
    } catch (err) {
      console.error('Module init failed:', err);
    }
  });

  // Navigation
  document.querySelectorAll('[data-zone]').forEach(el => {
    el.addEventListener('click', () => {
      const zone = el.dataset.zone;
      switchZone(zone);
      // Update daily quests when visiting
      if (zone === 'daily') DailyQuests.render();
      // Resume paused game loops when their zone becomes visible again
      if (zone === 'empire') EmpireGame.onShow();
      if (zone === 'sling') SlingGame.onShow();
      if (zone === 'candy') CandyGame.onShow();
      if (zone === 'builder') BuilderGame.onShow();
      if (zone === 'spelling') SpellingGame.onShow();
      if (zone === 'sky') SkyGame.onShow();
      if (zone === 'wizard') WizardGame.onShow();
      if (zone === 'rhythm') RhythmGame.onShow();
      if (zone === 'order') OrderGame.onShow();
      if (zone === 'listening') ListeningGame.onShow();
      if (zone === 'relic') RelicGame.onShow();
      if (zone === 'tower') TowerGame.onShow();
      if (zone === 'rpg') RpgGame.onShow();
      if (zone === 'fishing') FishingGame.onShow();
      if (zone === 'detective') DetectiveGame.onShow();
      if (zone === 'pets') PetsGame.onShow();
      if (zone === 'typing') TypingGame.onShow();
      if (zone === 'tutor') TutorGame.onShow();
      if (zone === 'alchemy') AlchemyGame.onShow();
      if (zone === 'minecraft') MinecraftGame.onShow();
      if (zone === 'roblox') RobloxGame.onShow();
      if (zone === 'youtube') YoutubeGame.onShow();
      if (zone === 'speak') SpeakGame.onShow();
    });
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

function switchZone(zoneId) {
  document.querySelectorAll('.zone').forEach(z => z.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));

  const zone = document.getElementById('zone-' + zoneId);
  if (zone) zone.classList.add('active');

  const tab = document.querySelector(`.nav-tab[data-zone="${zoneId}"]`);
  if (tab) tab.classList.add('active');

  // Background music follows the zone's mood — except 英語節奏星, which plays
  // its own in-time backing track and must not have a second tempo underneath.
  if (typeof MusicManager !== 'undefined') {
    if (zoneId === 'rhythm') MusicManager.stop();
    else MusicManager.playForZone(zoneId);
  }
}
