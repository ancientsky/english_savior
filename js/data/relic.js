/* ===== 秘境遠征 world data: regions, guardians, relics, rewards, narration =====
   Regions are played in order; region N+1 opens when N's guardian falls.

   Enemy `pattern` steps: atk {v, hits?} · blk {v} · buff {str} ·
   debuff {weak} or {vuln} · burn {v}.  ai 'cycle' walks the pattern in order,
   'random' picks a step each turn. Each region fights differently:
     dunes   plain hitters and blockers — learn to block
     jungle  burn and weak — a war of attrition
     bazaar  buffs and many small hits — finish them quickly
   Boss `asks` are listening questions (asked once, at half HP). Exactly one
   option may be defensible.
*/

const RELIC_REGIONS = [
  { id: 'dunes', no: 1, name: '沙海王陵', en: 'Tombs of the Sand Sea',
    intro: '黃昏的沙海底下，沉睡著商隊傳說中的第一座王陵。',
    tiers: [1, 2], accent: '#d9a441',
    enemies: ['scarab', 'sand_cobra', 'tomb_jackal', 'dune_vulture', 'bandage_wraith'],
    elites: ['lapis_sentinel', 'brass_scorpion'], boss: 'sun_king',
    music: { explore: 'relic_dunes', battle: 'relic_dunes_battle', boss: 'relic_boss' } },
  { id: 'jungle', no: 2, name: '雨林神殿', en: 'Temple of the Rain Forest',
    intro: '濃霧深處的石階神殿，青苔之下仍有什麼在呼吸。',
    tiers: [1, 2], accent: '#2fbf8f',
    enemies: ['jade_beetle', 'vine_serpent', 'mist_spirit', 'stone_monkey_idol', 'ember_macaw'],
    elites: ['shadow_jaguar', 'moss_colossus'], boss: 'rain_serpent',
    music: { explore: 'relic_jungle', battle: 'relic_jungle_battle', boss: 'relic_boss' } },
  { id: 'bazaar', no: 3, name: '月光藍城', en: 'The Moonlit Blue City',
    intro: '燈籠與星磚交錯的藍色城市，商隊的路在這裡走到盡頭。',
    tiers: [2, 3], accent: '#6f86e8',
    enemies: ['lamp_djinn', 'clockwork_thief', 'alley_cat', 'night_heron', 'coin_mimic'],
    elites: ['tile_golem', 'astrolabe_keeper'], boss: 'moon_vizier',
    music: { explore: 'relic_bazaar', battle: 'relic_bazaar_battle', boss: 'relic_boss' } },
];

const RELIC_ENEMIES = {
  /* ---------- 沙海王陵 ---------- */
  scarab: { id: 'scarab', name: '聖甲蟲', en: 'Gilded Scarab', hp: [18, 22],
    look: { kind: 'beetle', scale: 0.85, c1: '#1f3f73', c2: '#c99a3b', glow: '#ffd873', crest: false },
    ai: 'cycle', pattern: [{ t: 'atk', v: 5 }, { t: 'blk', v: 5 }, { t: 'atk', v: 7 }] },
  sand_cobra: { id: 'sand_cobra', name: '沙紋眼鏡蛇', en: 'Sand Cobra', hp: [19, 23],
    look: { kind: 'serpent', scale: 0.95, c1: '#b98a4e', c2: '#5a3b22', glow: '#ff8a3d', crest: true },
    ai: 'cycle', pattern: [{ t: 'atk', v: 6 }, { t: 'atk', v: 5 }, { t: 'debuff', vuln: 1 }] },
  tomb_jackal: { id: 'tomb_jackal', name: '守墓胡狼', en: 'Tomb Jackal', hp: [20, 24],
    look: { kind: 'feline', scale: 0.95, c1: '#2b2622', c2: '#c99a3b', glow: '#ffb347', crest: false },
    ai: 'random', pattern: [{ t: 'atk', v: 6 }, { t: 'atk', v: 7 }, { t: 'blk', v: 4 }] },
  dune_vulture: { id: 'dune_vulture', name: '沙丘禿鷲', en: 'Dune Vulture', hp: [18, 21],
    look: { kind: 'bird', scale: 0.95, c1: '#6e5138', c2: '#d8c29a', glow: '#ffcf66', crest: false },
    ai: 'cycle', pattern: [{ t: 'atk', v: 3, hits: 2 }, { t: 'buff', str: 1 }, { t: 'atk', v: 6 }] },
  bandage_wraith: { id: 'bandage_wraith', name: '纏布亡靈', en: 'Linen Wraith', hp: [21, 24],
    look: { kind: 'wraith', scale: 1, c1: '#cbb894', c2: '#6b5a43', glow: '#7fe0d0', crest: false },
    ai: 'cycle', pattern: [{ t: 'blk', v: 6 }, { t: 'atk', v: 7 }, { t: 'debuff', weak: 1 }, { t: 'atk', v: 5 }] },
  lapis_sentinel: { id: 'lapis_sentinel', name: '青金石衛士', en: 'Lapis Sentinel', hp: [48, 52], elite: true,
    look: { kind: 'golem', scale: 1.3, c1: '#24477f', c2: '#d4a843', glow: '#6fb6ff', crest: true },
    ai: 'cycle', pattern: [{ t: 'blk', v: 9 }, { t: 'atk', v: 10 }, { t: 'atk', v: 5, hits: 2 }, { t: 'buff', str: 2 }] },
  brass_scorpion: { id: 'brass_scorpion', name: '黃銅蠍衛', en: 'Brass Scorpion', hp: [45, 50], elite: true,
    look: { kind: 'automaton', scale: 1.2, c1: '#a9772f', c2: '#3b2a18', glow: '#ff6a3a', crest: true },
    ai: 'cycle', pattern: [{ t: 'atk', v: 8 }, { t: 'debuff', vuln: 2 }, { t: 'atk', v: 4, hits: 2 }, { t: 'blk', v: 8 }] },
  sun_king: { id: 'sun_king', name: '日冕法老', en: 'The Sun-Crowned King', hp: [90, 90], boss: true,
    look: { kind: 'idol', scale: 1.8, c1: '#c9992f', c2: '#1d3566', glow: '#ffe08a', crest: true },
    ai: 'cycle', pattern: [{ t: 'atk', v: 8 }, { t: 'blk', v: 10 }, { t: 'debuff', weak: 1 }, { t: 'buff', str: 1 }, { t: 'atk', v: 15 }],
    asks: [
      { q: 'Which one can you wear?', opts: ['a scarf', 'a river', 'a ladder'], a: 0, zh: '哪一個可以穿戴？' },
      { q: 'Which animal can live in the desert for a long time without water?', opts: ['a frog', 'a camel', 'a shark'], a: 1, zh: '哪一種動物可以在沙漠中很久不喝水？' },
      { q: 'What do you use to open a lock?', opts: ['a spoon', 'a pillow', 'a key'], a: 2, zh: '你用什麼開鎖？' },
      { q: 'Where does the sun go down?', opts: ['in the west', 'in the east', 'in the north'], a: 0, zh: '太陽從哪邊落下？' },
      { q: 'Which one is the hottest?', opts: ['ice', 'fire', 'snow'], a: 1, zh: '哪一個最熱？' },
      { q: 'You are thirsty. What do you need?', opts: ['a blanket', 'a pencil', 'water'], a: 2, zh: '你口渴了，需要什麼？' },
      { q: 'Which one has wheels?', opts: ['a cart', 'a pyramid', 'a lamp'], a: 0, zh: '哪一個有輪子？' },
    ] },

  /* ---------- 雨林神殿 ---------- */
  jade_beetle: { id: 'jade_beetle', name: '翡翠甲蟲', en: 'Jade Beetle', hp: [23, 27],
    look: { kind: 'beetle', scale: 0.9, c1: '#2f8f6b', c2: '#14352b', glow: '#9dffce', crest: true },
    ai: 'cycle', pattern: [{ t: 'blk', v: 6 }, { t: 'atk', v: 6 }, { t: 'burn', v: 2 }] },
  vine_serpent: { id: 'vine_serpent', name: '藤蔓蟒', en: 'Vine Serpent', hp: [24, 28],
    look: { kind: 'serpent', scale: 1.05, c1: '#4f7a3a', c2: '#a8b85a', glow: '#d8ff6a', crest: false },
    ai: 'cycle', pattern: [{ t: 'debuff', weak: 1 }, { t: 'atk', v: 7 }, { t: 'atk', v: 8 }] },
  mist_spirit: { id: 'mist_spirit', name: '霧靈', en: 'Mist Spirit', hp: [22, 26],
    look: { kind: 'wraith', scale: 0.95, c1: '#8fc7c2', c2: '#2e5a5c', glow: '#c8fff6', crest: false },
    ai: 'random', pattern: [{ t: 'debuff', weak: 1 }, { t: 'atk', v: 6 }, { t: 'burn', v: 2 }, { t: 'atk', v: 7 }] },
  stone_monkey_idol: { id: 'stone_monkey_idol', name: '石猴神像', en: 'Monkey Idol', hp: [26, 30],
    look: { kind: 'idol', scale: 0.95, c1: '#7d8274', c2: '#4c6b45', glow: '#ffd25a', crest: true },
    ai: 'cycle', pattern: [{ t: 'atk', v: 7 }, { t: 'blk', v: 7 }, { t: 'atk', v: 4, hits: 2 }] },
  ember_macaw: { id: 'ember_macaw', name: '燼羽金剛鸚鵡', en: 'Ember Macaw', hp: [22, 25],
    look: { kind: 'bird', scale: 0.95, c1: '#b5412c', c2: '#1e6f7a', glow: '#ff9a3c', crest: true },
    ai: 'cycle', pattern: [{ t: 'burn', v: 3 }, { t: 'atk', v: 6 }, { t: 'atk', v: 3, hits: 2 }] },
  shadow_jaguar: { id: 'shadow_jaguar', name: '影豹', en: 'Shadow Jaguar', hp: [50, 55], elite: true,
    look: { kind: 'feline', scale: 1.3, c1: '#141b1c', c2: '#2f8f6b', glow: '#b6ff4a', crest: false },
    ai: 'cycle', pattern: [{ t: 'debuff', vuln: 1 }, { t: 'atk', v: 11 }, { t: 'atk', v: 5, hits: 2 }, { t: 'blk', v: 8 }] },
  moss_colossus: { id: 'moss_colossus', name: '苔石巨像', en: 'Moss Colossus', hp: [54, 58], elite: true,
    look: { kind: 'golem', scale: 1.4, c1: '#66705f', c2: '#3f6b3a', glow: '#7dffb0', crest: true },
    ai: 'cycle', pattern: [{ t: 'blk', v: 10 }, { t: 'burn', v: 4 }, { t: 'atk', v: 10 }, { t: 'debuff', weak: 2 }, { t: 'atk', v: 12 }] },
  rain_serpent: { id: 'rain_serpent', name: '雨神羽蛇', en: 'The Feathered Rain Serpent', hp: [120, 120], boss: true,
    look: { kind: 'serpent', scale: 2, c1: '#1f8a72', c2: '#e0b64a', glow: '#7fffe0', crest: true },
    ai: 'cycle', pattern: [{ t: 'burn', v: 4 }, { t: 'atk', v: 9 }, { t: 'debuff', weak: 2 }, { t: 'blk', v: 12 }, { t: 'atk', v: 17 }],
    asks: [
      { q: 'Which animal can climb trees?', opts: ['a whale', 'a monkey', 'a horse'], a: 1, zh: '哪一種動物會爬樹？' },
      { q: 'What do you use when it rains?', opts: ['a candle', 'a fork', 'an umbrella'], a: 2, zh: '下雨時你用什麼？' },
      { q: 'Which one grows from a seed?', opts: ['a tree', 'a stone', 'a mirror'], a: 0, zh: '哪一個是從種子長出來的？' },
      { q: 'Where do fish live?', opts: ['in a nest', 'in water', 'in sand'], a: 1, zh: '魚住在哪裡？' },
      { q: 'What can you see in the sky after rain?', opts: ['a carpet', 'a ladder', 'a rainbow'], a: 2, zh: '雨後你能在天空看到什麼？' },
      { q: 'Which animal has no legs?', opts: ['a snake', 'a frog', 'a turtle'], a: 0, zh: '哪一種動物沒有腳？' },
      { q: 'What do you need to cross a river?', opts: ['a pillow', 'a boat', 'a spoon'], a: 1, zh: '要渡河你需要什麼？' },
    ] },

  /* ---------- 月光藍城 ---------- */
  lamp_djinn: { id: 'lamp_djinn', name: '燈中精靈', en: 'Lamp Djinn', hp: [28, 32],
    look: { kind: 'wraith', scale: 1.05, c1: '#3a4bb0', c2: '#d9a441', glow: '#ffcf7a', crest: true },
    ai: 'cycle', pattern: [{ t: 'buff', str: 2 }, { t: 'atk', v: 6 }, { t: 'atk', v: 3, hits: 3 }] },
  clockwork_thief: { id: 'clockwork_thief', name: '發條盜賊', en: 'Clockwork Thief', hp: [27, 31],
    look: { kind: 'automaton', scale: 0.95, c1: '#8a6a3a', c2: '#2a2f55', glow: '#5fe6ff', crest: false },
    ai: 'random', pattern: [{ t: 'atk', v: 3, hits: 3 }, { t: 'blk', v: 7 }, { t: 'debuff', vuln: 1 }, { t: 'atk', v: 8 }] },
  alley_cat: { id: 'alley_cat', name: '藍巷靈貓', en: 'Blue Alley Cat', hp: [26, 29],
    look: { kind: 'feline', scale: 0.8, c1: '#2c3f8c', c2: '#cfd8ff', glow: '#8ff3ff', crest: false },
    ai: 'random', pattern: [{ t: 'atk', v: 4, hits: 2 }, { t: 'debuff', weak: 1 }, { t: 'atk', v: 9 }] },
  night_heron: { id: 'night_heron', name: '月下夜鷺', en: 'Night Heron', hp: [26, 30],
    look: { kind: 'bird', scale: 1.05, c1: '#31406e', c2: '#e8e2cf', glow: '#b9c8ff', crest: true },
    ai: 'cycle', pattern: [{ t: 'atk', v: 2, hits: 4 }, { t: 'buff', str: 1 }, { t: 'blk', v: 6 }, { t: 'atk', v: 9 }] },
  coin_mimic: { id: 'coin_mimic', name: '金幣偽像', en: 'Coin Mimic', hp: [30, 34],
    look: { kind: 'idol', scale: 0.9, c1: '#c59a3c', c2: '#4a2c5e', glow: '#ffe27a', crest: false },
    ai: 'cycle', pattern: [{ t: 'blk', v: 9 }, { t: 'buff', str: 2 }, { t: 'atk', v: 5, hits: 2 }] },
  tile_golem: { id: 'tile_golem', name: '星磚魔像', en: 'Zellige Golem', hp: [58, 62], elite: true,
    look: { kind: 'golem', scale: 1.35, c1: '#1f6f8f', c2: '#e6d8b8', glow: '#ffb65c', crest: false },
    ai: 'cycle', pattern: [{ t: 'blk', v: 12 }, { t: 'buff', str: 2 }, { t: 'atk', v: 10 }, { t: 'atk', v: 4, hits: 3 }] },
  astrolabe_keeper: { id: 'astrolabe_keeper', name: '星盤守護者', en: 'Astrolabe Keeper', hp: [55, 60], elite: true,
    look: { kind: 'automaton', scale: 1.3, c1: '#b98c3d', c2: '#1b2250', glow: '#9fb4ff', crest: true },
    ai: 'cycle', pattern: [{ t: 'debuff', weak: 1 }, { t: 'atk', v: 3, hits: 4 }, { t: 'buff', str: 2 }, { t: 'blk', v: 10 }, { t: 'atk', v: 13 }] },
  moon_vizier: { id: 'moon_vizier', name: '蝕月宰相', en: 'The Eclipse Vizier', hp: [150, 150], boss: true,
    look: { kind: 'wraith', scale: 2, c1: '#151a45', c2: '#c9a24a', glow: '#b7a8ff', crest: true },
    ai: 'cycle', pattern: [{ t: 'buff', str: 2 }, { t: 'atk', v: 4, hits: 3 }, { t: 'debuff', vuln: 2 }, { t: 'blk', v: 14 }, { t: 'atk', v: 18 }],
    asks: [
      { q: 'Which one gives light at night?', opts: ['a carpet', 'a lantern', 'a basket'], a: 1, zh: '哪一個在夜晚會發光？' },
      { q: 'Where do you usually go to buy fruit?', opts: ['to a library', 'to a museum', 'to a market'], a: 2, zh: '你通常去哪裡買水果？' },
      { q: 'What do you call a person who sells things?', opts: ['a seller', 'a buyer', 'a sailor'], a: 0, zh: '賣東西的人叫什麼？' },
      { q: 'Which is longer, a week or a month?', opts: ['a week', 'a month', 'They are the same.'], a: 1, zh: '一週和一個月，哪個比較長？' },
      { q: 'If something is expensive, what do you need a lot of?', opts: ['time', 'water', 'money'], a: 2, zh: '如果某樣東西很貴，你需要很多什麼？' },
      { q: 'Which day comes right after Friday?', opts: ['Saturday', 'Sunday', 'Thursday'], a: 0, zh: '星期五的隔天是哪一天？' },
      { q: 'Which one uses falling sand to measure time?', opts: ['a pillow', 'an hourglass', 'a spoon'], a: 1, zh: '哪一個用落下的沙子來計時？' },
    ] },
};

/* Relics. `fx` semantics — applied each time `hook` fires:
     block, draw, energy, heal   to the hero
     str, thorns                 to the hero, for the battle
     dmg, burn, weak, vuln       to ALL enemies
     once: true                  only the first time in each battle
   passive / special keys:
     maxHp      raise maximum HP
     freeFirst  the first card of each battle costs no energy
     goldPct    +N% in-run gold
     discount   merchant prices -N%
     choices    +N cards offered after a battle
     gold       in-run gold gained when the hook fires
   Hooks: onCorrect = a first-try correct rune; onMastered = a mastered card is
   played; onPuzzle = a puzzle chamber is solved; campRest = resting at a camp. */
const RELIC_RELICS = [
  { id: 'gold_scarab', name: '黃金聖甲蟲', en: 'Golden Scarab', desc: '每場戰鬥開始時獲得 6 點格擋', rarity: 'common', icon: 'scarab', hook: 'battleStart', fx: { block: 6 } },
  { id: 'watching_eye', name: '守望之眼', en: 'The Watching Eye', desc: '每場戰鬥開始時抽 2 張牌', rarity: 'common', icon: 'eye', hook: 'battleStart', fx: { draw: 2 } },
  { id: 'life_ankh', name: '生命之符', en: 'Ankh of Life', desc: '最大生命 +12', rarity: 'common', icon: 'ankh', hook: 'passive', fx: { maxHp: 12 } },
  { id: 'night_lotus', name: '夜蓮', en: 'Night Lotus', desc: '營火休息時多回復 10 點生命', rarity: 'common', icon: 'lotus', hook: 'campRest', fx: { heal: 10 } },
  { id: 'macaw_feather', name: '彩羽', en: 'Macaw Feather', desc: '每場戰鬥第一次答對時抽 1 張牌', rarity: 'common', icon: 'feather', hook: 'onCorrect', fx: { draw: 1, once: true } },
  { id: 'scribe_scroll', name: '書記官卷軸', en: "Scribe's Scroll", desc: '每次第一次就答對，獲得 2 點格擋', rarity: 'rare', icon: 'scroll', hook: 'onCorrect', fx: { block: 2 } },
  { id: 'jade_mask', name: '翡翠面具', en: 'Jade Mask', desc: '打出已精通的牌時獲得 3 點格擋', rarity: 'rare', icon: 'mask', hook: 'onMastered', fx: { block: 3 } },
  { id: 'old_seal', name: '大師玉印', en: "Master's Jade Seal", desc: '每場戰鬥第一次打出精通牌時，獲得 1 點能量', rarity: 'rare', icon: 'jade', hook: 'onMastered', fx: { energy: 1, once: true } },
  { id: 'sun_disc', name: '日輪', en: 'Sun Disc', desc: '每場戰鬥開始時，全體敵人受到 4 點傷害', rarity: 'common', icon: 'sun', hook: 'battleStart', fx: { dmg: 4 } },
  { id: 'moon_shard', name: '月牙碎片', en: 'Crescent Shard', desc: '每回合開始時獲得 2 點格擋', rarity: 'rare', icon: 'moon', hook: 'turnStart', fx: { block: 2 } },
  { id: 'brass_lamp', name: '黃銅神燈', en: 'Brass Lamp', desc: '每場戰鬥第一回合多 1 點能量', rarity: 'rare', icon: 'lamp', hook: 'battleStart', fx: { energy: 1 } },
  { id: 'temple_key', name: '神殿之鑰', en: 'Temple Key', desc: '解開機關時回復 8 點生命', rarity: 'common', icon: 'key', hook: 'onPuzzle', fx: { heal: 8 } },
  { id: 'caravan_compass', name: '商隊羅盤', en: 'Caravan Compass', desc: '戰鬥獎勵多 1 張牌可選', rarity: 'rare', icon: 'compass', hook: 'passive', fx: { choices: 1 } },
  { id: 'old_coin', name: '古王銀幣', en: "Old King's Coin", desc: '獲得的遠征金幣增加 25%', rarity: 'common', icon: 'coin', hook: 'passive', fx: { goldPct: 25 } },
  { id: 'trader_token', name: '行商信物', en: "Trader's Token", desc: '商人的價格打八折', rarity: 'common', icon: 'coin', hook: 'passive', fx: { discount: 20 } },
  { id: 'sand_hourglass', name: '流沙沙漏', en: 'Sand Hourglass', desc: '每場戰鬥第一張牌不耗能量', rarity: 'epic', icon: 'hourglass', hook: 'passive', fx: { freeFirst: true } },
  { id: 'obsidian_dagger', name: '黑曜石匕首', en: 'Obsidian Dagger', desc: '每場戰鬥開始時，力量 +1', rarity: 'rare', icon: 'dagger', hook: 'battleStart', fx: { str: 1 } },
  { id: 'thorn_mask', name: '荊棘儺面', en: 'Thorn Mask', desc: '攻擊你的敵人受到 3 點傷害', rarity: 'common', icon: 'mask', hook: 'battleStart', fx: { thorns: 3 } },
  { id: 'hunter_fang', name: '獵手短刃', en: "Hunter's Blade", desc: '每擊倒一個敵人，回復 3 點生命', rarity: 'common', icon: 'dagger', hook: 'onKill', fx: { heal: 3 } },
  { id: 'star_compass', name: '星盤指針', en: 'Star Needle', desc: '每擊倒一個敵人，抽 1 張牌', rarity: 'rare', icon: 'compass', hook: 'onKill', fx: { draw: 1 } },
  { id: 'ember_lantern', name: '餘燼燈', en: 'Ember Lantern', desc: '每場戰鬥開始時，全體敵人灼燒 3 層', rarity: 'rare', icon: 'lamp', hook: 'battleStart', fx: { burn: 3 } },
  { id: 'gaze_amulet', name: '凝視護符', en: 'Gazing Amulet', desc: '每場戰鬥開始時，全體敵人易傷 1 回合', rarity: 'rare', icon: 'eye', hook: 'battleStart', fx: { vuln: 1 } },
  { id: 'map_fragment', name: '失落地圖殘頁', en: 'Lost Map Page', desc: '解開機關時多得 30 遠征金幣', rarity: 'common', icon: 'scroll', hook: 'onPuzzle', fx: { gold: 30 } },
  { id: 'sun_crown', name: '日冕金冠', en: 'Sun Crown', desc: '每回合開始時抽 1 張牌', rarity: 'epic', icon: 'sun', hook: 'turnStart', fx: { draw: 1 } },
];

/* index = region.no - 1 */
const RELIC_REWARDS = {
  phraseXp: [8, 10, 12],
  battleGems: [2, 3, 4],
  eliteGems: [4, 6, 8],
  puzzleXp: [15, 20, 25],
  bossXp: [60, 90, 120],
  bossGems: [12, 16, 20],
  askXp: 10,
};

/* Narration, spoken by the keeper voice. English stays short and concrete
   (at most 14 words a line); zh is the subtitle. */
const RELIC_CINE = {
  opening: [
    { en: 'Long ago, a great caravan crossed the edge of the world.', zh: '很久以前，一支龐大的商隊橫越了世界的盡頭。' },
    { en: 'It carried words so old that stones still remember them.', zh: '它載著古老的話語，古老到連石頭都還記得。' },
    { en: 'Then one night, the caravan was gone.', zh: '然而某一夜，商隊消失了。' },
    { en: 'Its road is waiting. Will you follow it?', zh: '那條路仍在等待。你願意追尋嗎？' },
  ],
  dunes: {
    intro: [
      { en: 'Under this golden sand, a forgotten king still sleeps.', zh: '金色黃沙之下，一位被遺忘的國王仍在沉睡。' },
      { en: 'They say the caravan stopped here and never came back.', zh: '據說商隊在此停留，從此一去不返。' },
    ],
    short: { en: 'The sand is moving again. Walk carefully.', zh: '黃沙又動了。腳步放輕些。' },
    boss: { en: 'Who dares to wake the King of the Sun?', zh: '是誰膽敢喚醒太陽之王？' },
    win: { en: 'The king bows his head. The road goes south.', zh: '國王低下了頭。道路通往南方。' },
  },
  jungle: {
    intro: [
      { en: 'Deep in the rain forest, an old temple waits in the mist.', zh: '雨林深處，一座古老神殿在霧中等候。' },
      { en: 'The drums are silent, but something is still breathing.', zh: '鼓聲早已沉寂，卻仍有什麼在呼吸。' },
    ],
    short: { en: 'The mist is thick today. Stay close to the light.', zh: '今天霧很濃。別離開火光太遠。' },
    boss: { en: 'The rain serpent opens its eyes.', zh: '雨神羽蛇睜開了雙眼。' },
    win: { en: 'The rain stops. A blue city shines far away.', zh: '雨停了。遠方有座藍色的城市正在發亮。' },
  },
  bazaar: {
    intro: [
      { en: 'When the moon rises, the Blue City lights its lanterns.', zh: '月亮升起時，藍城點亮了燈籠。' },
      { en: 'Every door has a secret, and every secret has a price.', zh: '每扇門都藏著秘密，每個秘密都有代價。' },
    ],
    short: { en: 'The lanterns are lit. The night market is open.', zh: '燈籠亮了。夜市開張了。' },
    boss: { en: 'So you found me. The moon belongs to me.', zh: '你終究找到我了。月亮是屬於我的。' },
    win: { en: 'Dawn comes at last. The caravan can finally go home.', zh: '黎明終於到來。商隊可以回家了。' },
  },
  defeat: [
    { en: 'The road is long. Rest, and try again.', zh: '路還很長。歇一歇，再出發。' },
    { en: 'Even the best explorers lose their way sometimes.', zh: '再厲害的探險家，也有迷路的時候。' },
    { en: 'The sands will keep your footsteps until you return.', zh: '黃沙會留住你的腳印，直到你歸來。' },
  ],
};
