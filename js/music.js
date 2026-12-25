/* ===== MusicManager — synthesized background music (Web Audio API) =====
   No audio files: every track is composed as data (chords / bass / melody)
   and rendered live through oscillators, matching the project's fully
   self-contained rule. Two sound palettes:
     soft — triangle/sine leads, warm pads, gentle (learning screens)
     chip — square leads, driving bass, noise drums (battle / action)
     relic — plucked strings, marimba, flutes, hand drums (秘境遠征)
   A bar-level lookahead scheduler keeps timing solid even when the UI
   thread stutters. Tracks crossfade on zone switches. */

const MusicManager = (() => {
  const STORAGE_KEY = 'music_enabled';

  let ctx = null;
  let masterGain = null;
  let trackGain = null;        // per-track gain for crossfades
  let enabled = true;
  let unlocked = false;        // becomes true on first user gesture
  let currentId = null;
  let pendingId = null;        // requested before the audio unlock
  let lastZone = 'hub';
  const zoneVisitCount = {}; // module-level rotation counters per zone (not persisted)
  let schedTimer = null;
  let nextBarTime = 0;
  let barIdx = 0;

  // ---------- track compositions ----------
  // bars: { b: bass midi, p: [pad midis], m: [[melody midi|0=rest, beats], ...] }
  const TRACKS = {
    // 溫暖平靜 — hub / youtube / daily
    home: {
      style: 'soft', tempo: 72,
      bars: [
        { b: 36, p: [60, 64, 67], m: [[64, 1.5], [67, 0.5], [69, 1], [67, 1]] },
        { b: 45, p: [57, 60, 64], m: [[64, 2], [60, 1], [57, 1]] },
        { b: 41, p: [57, 60, 65], m: [[65, 1.5], [64, 0.5], [62, 1], [60, 1]] },
        { b: 43, p: [59, 62, 67], m: [[62, 4]] },
        { b: 36, p: [60, 64, 67], m: [[67, 1.5], [69, 0.5], [72, 1], [69, 1]] },
        { b: 45, p: [57, 60, 64], m: [[67, 2], [64, 2]] },
        { b: 41, p: [57, 60, 65], m: [[65, 1], [64, 1], [62, 1], [60, 1]] },
        { b: 43, p: [59, 62, 67], m: [[62, 2], [64, 2]] },
      ],
    },
    // 溫暖搖擺 — hub / youtube 輪播
    home2: {
      style: 'soft', tempo: 76,
      bars: [
        { b: 36, p: [60, 64, 67], m: [[64, 1], [67, 1], [71, 1], [67, 1]] },
        { b: 33, p: [57, 60, 64], m: [[64, 1], [60, 1], [64, 1], [67, 1]] },
        { b: 41, p: [53, 57, 60], m: [[65, 1], [69, 1], [65, 1], [60, 1]] },
        { b: 43, p: [55, 59, 62], m: [[62, 1], [67, 1], [71, 1], [67, 1]] },
        { b: 36, p: [60, 64, 67], m: [[72, 1], [67, 1], [64, 1], [67, 1]] },
        { b: 33, p: [57, 60, 64], m: [[69, 1], [64, 1], [60, 1], [64, 1]] },
        { b: 41, p: [53, 57, 60], m: [[65, 1], [69, 1], [72, 1], [69, 1]] },
        { b: 43, p: [55, 59, 62], m: [[71, 2], [67, 2]] },
      ],
    },
    // 真.搖籃曲 — hub / daily 輪播
    home3: {
      style: 'soft', tempo: 58,
      bars: [
        { b: 43, p: [55, 59, 62], m: [[74, 2], [71, 2]] },
        { b: 40, p: [52, 55, 59], m: [[71, 2], [67, 2]] },
        { b: 36, p: [60, 64, 67], m: [[67, 3], [0, 1]] },
        { b: 38, p: [50, 54, 57], m: [[64, 4]] },
        { b: 43, p: [55, 59, 62], m: [[62, 2], [59, 2]] },
        { b: 40, p: [52, 55, 59], m: [[59, 2], [55, 2]] },
        { b: 36, p: [60, 64, 67], m: [[64, 3], [0, 1]] },
        { b: 38, p: [50, 54, 57], m: [[62, 2], [0, 2]] },
      ],
    },
    // 飄逸琶音 — sky / listening / speak
    explore: {
      style: 'soft', tempo: 84, arp: true,
      bars: [
        { b: 33, p: [57, 60, 64], m: [[76, 2], [72, 2]] },
        { b: 41, p: [53, 57, 60], m: [[74, 3], [0, 1]] },
        { b: 36, p: [55, 60, 64], m: [[72, 2], [67, 2]] },
        { b: 43, p: [55, 59, 62], m: [[71, 4]] },
        { b: 33, p: [57, 60, 64], m: [[76, 1], [77, 1], [76, 1], [72, 1]] },
        { b: 41, p: [53, 57, 60], m: [[74, 2], [69, 2]] },
        { b: 36, p: [55, 60, 64], m: [[72, 2], [64, 2]] },
        { b: 40, p: [56, 59, 64], m: [[71, 3], [0, 1]] },
      ],
    },
    // 開闊四五度 — sky / listening 輪播
    explore2: {
      style: 'soft', tempo: 84, arp: true,
      bars: [
        { b: 41, p: [53, 57, 60], m: [[65, 1], [72, 1], [79, 1], [72, 1]] },
        { b: 36, p: [60, 64, 67], m: [[67, 1], [74, 1], [67, 1], [62, 1]] },
        { b: 38, p: [57, 60, 65], m: [[62, 1], [69, 1], [65, 1], [69, 1]] },
        { b: 36, p: [60, 64, 67], m: [[60, 4]] },
        { b: 41, p: [53, 57, 60], m: [[65, 1], [70, 1], [77, 1], [70, 1]] },
        { b: 36, p: [60, 64, 67], m: [[67, 1], [74, 1], [67, 1], [64, 1]] },
        { b: 38, p: [57, 60, 65], m: [[62, 1], [67, 1], [74, 1], [67, 1]] },
        { b: 36, p: [60, 64, 67], m: [[72, 2], [0, 2]] },
      ],
    },
    // 神秘 drone — listening 輪播調味
    mystic: {
      style: 'soft', tempo: 62,
      bars: [
        { b: 40, p: [64, 67, 71], m: [[64, 1.5], [65, 0.5], [64, 1], [0, 1]] },
        { b: 40, p: [64, 67, 71], m: [[0, 1], [71, 1.5], [72, 0.5], [71, 1]] },
        { b: 41, p: [65, 69, 72], m: [[65, 2], [64, 1], [0, 1]] },
        { b: 41, p: [65, 69, 72], m: [[0, 2], [69, 1.5], [68, 0.5]] },
        { b: 40, p: [64, 67, 71], m: [[64, 1], [65, 1], [64, 2]] },
        { b: 40, p: [64, 67, 71], m: [[0, 1.5], [71, 1], [72, 0.5], [71, 1]] },
        { b: 43, p: [67, 71, 74], m: [[67, 2], [0, 2]] },
        { b: 43, p: [67, 71, 74], m: [[67, 1], [68, 1], [67, 2]] },
      ],
    },
    // 湖面五聲 — listening / builder 輪播
    lake: {
      style: 'soft', tempo: 56,
      bars: [
        { b: 41, p: [60, 65, 69], m: [[65, 2], [72, 2]] },
        { b: 41, p: [60, 65, 69], m: [[69, 2], [60, 2]] },
        { b: 41, p: [55, 60, 65], m: [[74, 1], [0, 1], [65, 2]] },
        { b: 41, p: [55, 60, 65], m: [[67, 4]] },
        { b: 36, p: [55, 60, 65], m: [[60, 2], [69, 2]] },
        { b: 36, p: [55, 60, 65], m: [[72, 2], [62, 2]] },
        { b: 36, p: [60, 65, 69], m: [[65, 1], [0, 1], [74, 2]] },
        { b: 36, p: [60, 65, 69], m: [[69, 4]] },
      ],
    },
    // 敘事搖籃曲 — rpg / builder
    story: {
      style: 'soft', tempo: 66,
      bars: [
        { b: 41, p: [57, 60, 65], m: [[69, 1], [72, 1], [69, 1], [65, 1]] },
        { b: 38, p: [57, 62, 65], m: [[67, 3], [65, 1]] },
        { b: 34, p: [58, 62, 65], m: [[65, 1], [67, 1], [69, 1], [70, 1]] },
        { b: 36, p: [55, 60, 64], m: [[67, 4]] },
        { b: 41, p: [57, 60, 65], m: [[72, 1.5], [74, 0.5], [72, 1], [69, 1]] },
        { b: 38, p: [57, 62, 65], m: [[70, 2], [67, 2]] },
        { b: 34, p: [58, 62, 65], m: [[69, 1], [67, 1], [65, 1], [62, 1]] },
        { b: 36, p: [55, 60, 64], m: [[65, 4]] },
      ],
    },
    // 惆悵敘事弧線 — rpg / builder 輪播
    story2: {
      style: 'soft', tempo: 70,
      bars: [
        { b: 38, p: [57, 60, 65], m: [[62, 1], [65, 1], [69, 1], [65, 1]] },
        { b: 34, p: [58, 62, 65], m: [[65, 1], [67, 1], [70, 1], [67, 1]] },
        { b: 36, p: [60, 64, 67], m: [[67, 1], [69, 1], [72, 1], [69, 1]] },
        { b: 33, p: [57, 60, 64], m: [[72, 2], [74, 2]] },
        { b: 38, p: [57, 60, 65], m: [[74, 1.5], [72, 0.5], [69, 1], [65, 1]] },
        { b: 34, p: [58, 62, 65], m: [[65, 1], [64, 1], [62, 1], [60, 1]] },
        { b: 36, p: [60, 64, 67], m: [[60, 2], [57, 2]] },
        { b: 33, p: [57, 60, 64], m: [[57, 4]] },
      ],
    },
    // 跳跳糖節奏 — minecraft / candy / sling
    playful: {
      style: 'chip', tempo: 132,
      bars: [
        { b: 36, p: [60, 64, 67], m: [[60, 0.5], [64, 0.5], [67, 0.5], [64, 0.5], [60, 0.5], [64, 0.5], [67, 1]] },
        { b: 41, p: [57, 60, 65], m: [[65, 0.5], [69, 0.5], [72, 0.5], [69, 0.5], [65, 0.5], [69, 0.5], [72, 1]] },
        { b: 43, p: [59, 62, 67], m: [[67, 0.5], [71, 0.5], [74, 0.5], [71, 0.5], [67, 0.5], [71, 0.5], [74, 1]] },
        { b: 36, p: [60, 64, 67], m: [[72, 1], [67, 1], [64, 1], [60, 1]] },
        { b: 36, p: [60, 64, 67], m: [[64, 0.5], [65, 0.5], [67, 0.5], [69, 0.5], [67, 1], [64, 1]] },
        { b: 41, p: [57, 60, 65], m: [[69, 0.5], [70, 0.5], [72, 0.5], [74, 0.5], [72, 1], [69, 1]] },
        { b: 43, p: [59, 62, 67], m: [[74, 0.5], [72, 0.5], [71, 0.5], [67, 0.5], [71, 1], [62, 1]] },
        { b: 36, p: [60, 64, 67], m: [[72, 2], [0, 2]] },
      ],
    },
    // 彈跳切分 — minecraft / candy / sling 輪播
    playful2: {
      style: 'chip', tempo: 132,
      bars: [
        { b: 36, p: [60, 64, 67], m: [[64, 1.5], [67, 0.5], [72, 1], [67, 1]] },
        { b: 41, p: [57, 60, 65], m: [[65, 0.5], [69, 1.5], [65, 0.5], [72, 1.5]] },
        { b: 43, p: [59, 62, 67], m: [[67, 1.5], [71, 0.5], [74, 1], [71, 1]] },
        { b: 36, p: [60, 64, 67], m: [[72, 0.5], [67, 1.5], [64, 0.5], [60, 1.5]] },
        { b: 36, p: [60, 64, 67], m: [[64, 1.5], [67, 0.5], [71, 1.5], [67, 0.5]] },
        { b: 41, p: [57, 60, 65], m: [[69, 0.5], [65, 1.5], [72, 0.5], [69, 1.5]] },
        { b: 43, p: [59, 62, 67], m: [[74, 1.5], [71, 0.5], [67, 1.5], [71, 0.5]] },
        { b: 36, p: [60, 64, 67], m: [[72, 2], [0, 2]] },
      ],
    },
    // 快速歡樂音階 — minecraft / candy 輪播
    playful3: {
      style: 'chip', tempo: 144,
      bars: [
        { b: 43, p: [59, 62, 67], m: [[62, 0.5], [64, 0.5], [67, 0.5], [69, 0.5], [71, 0.5], [74, 0.5], [71, 0.5], [67, 0.5]] },
        { b: 36, p: [60, 64, 67], m: [[64, 0.5], [67, 0.5], [71, 0.5], [74, 0.5], [71, 0.5], [67, 0.5], [64, 0.5], [60, 0.5]] },
        { b: 38, p: [62, 66, 69], m: [[66, 0.5], [69, 0.5], [71, 0.5], [74, 0.5], [76, 0.5], [74, 0.5], [71, 0.5], [69, 0.5]] },
        { b: 43, p: [59, 62, 67], m: [[74, 1], [71, 1], [67, 1], [62, 1]] },
        { b: 43, p: [59, 62, 67], m: [[67, 0.5], [69, 0.5], [71, 0.5], [74, 0.5], [76, 0.5], [74, 0.5], [71, 0.5], [67, 0.5]] },
        { b: 36, p: [60, 64, 67], m: [[71, 0.5], [74, 0.5], [76, 0.5], [79, 0.5], [76, 0.5], [72, 0.5], [67, 0.5], [64, 0.5]] },
        { b: 38, p: [62, 66, 69], m: [[69, 0.5], [71, 0.5], [74, 0.5], [76, 0.5], [74, 0.5], [71, 0.5], [69, 0.5], [66, 0.5]] },
        { b: 43, p: [59, 62, 67], m: [[79, 2], [0, 2]] },
      ],
    },
    // 進行曲小調 — tower / empire / roblox / spelling
    battle: {
      style: 'chip', tempo: 140,
      bars: [
        { b: 33, p: [57, 60, 64], m: [[69, 0.5], [69, 0.5], [72, 1], [69, 0.5], [67, 0.5], [69, 1]] },
        { b: 33, p: [57, 60, 64], m: [[69, 0.5], [71, 0.5], [72, 1], [74, 1], [72, 1]] },
        { b: 41, p: [53, 57, 60], m: [[72, 0.5], [72, 0.5], [74, 1], [72, 0.5], [70, 0.5], [69, 1]] },
        { b: 43, p: [55, 59, 62], m: [[71, 1], [74, 1], [71, 1], [67, 1]] },
        { b: 33, p: [57, 60, 64], m: [[76, 0.5], [74, 0.5], [72, 1], [71, 0.5], [72, 0.5], [74, 1]] },
        { b: 33, p: [57, 60, 64], m: [[72, 1], [69, 1], [72, 1], [76, 1]] },
        { b: 40, p: [56, 59, 64], m: [[76, 1], [71, 1], [68, 1], [71, 1]] },
        { b: 33, p: [57, 60, 64], m: [[69, 2], [0, 2]] },
      ],
    },
    // 緊迫固定音型 — tower / empire / roblox / spelling 輪播
    battle2: {
      style: 'chip', tempo: 152,
      bars: [
        { b: 33, p: [57, 60, 64], m: [[69, 0.5], [69, 0.5], [69, 0.5], [69, 0.5], [72, 1], [69, 1]] },
        { b: 41, p: [57, 60, 65], m: [[65, 0.5], [65, 0.5], [65, 0.5], [65, 0.5], [69, 1], [65, 1]] },
        { b: 36, p: [60, 64, 67], m: [[67, 0.5], [67, 0.5], [67, 0.5], [67, 0.5], [72, 1], [67, 1]] },
        { b: 43, p: [59, 62, 67], m: [[71, 1], [69, 1], [67, 1], [71, 1]] },
        { b: 33, p: [57, 60, 64], m: [[69, 0.5], [69, 0.5], [72, 0.5], [69, 0.5], [76, 1], [72, 1]] },
        { b: 41, p: [57, 60, 65], m: [[65, 0.5], [65, 0.5], [69, 0.5], [65, 0.5], [72, 1], [69, 1]] },
        { b: 36, p: [60, 64, 67], m: [[67, 0.5], [67, 0.5], [71, 0.5], [67, 0.5], [74, 1], [71, 1]] },
        { b: 43, p: [59, 62, 67], m: [[71, 2], [0, 2]] },
      ],
    },
    // 進行曲附點 — tower / empire / roblox / spelling 輪播
    battle3: {
      style: 'chip', tempo: 120,
      bars: [
        { b: 36, p: [60, 63, 67], m: [[72, 1.5], [0, 0.5], [67, 1], [63, 1]] },
        { b: 44, p: [56, 60, 63], m: [[68, 1.5], [0, 0.5], [63, 1], [60, 1]] },
        { b: 41, p: [57, 60, 65], m: [[65, 1.5], [0, 0.5], [69, 1], [65, 1]] },
        { b: 43, p: [59, 62, 67], m: [[71, 2], [67, 1], [62, 1]] },
        { b: 36, p: [60, 63, 67], m: [[72, 1.5], [0, 0.5], [75, 1], [72, 1]] },
        { b: 44, p: [56, 60, 63], m: [[68, 1.5], [0, 0.5], [72, 1], [68, 1]] },
        { b: 41, p: [57, 60, 65], m: [[69, 1.5], [0, 0.5], [65, 1], [63, 1]] },
        { b: 43, p: [59, 62, 67], m: [[67, 2], [0, 2]] },
      ],
    },
    // 永動八分音符 — sling / roblox / spelling 輪播
    race: {
      style: 'chip', tempo: 160,
      bars: [
        { b: 40, p: [64, 67, 71], m: [[64, 0.5], [67, 0.5], [71, 0.5], [74, 0.5], [71, 0.5], [67, 0.5], [64, 0.5], [62, 0.5]] },
        { b: 36, p: [60, 64, 67], m: [[67, 0.5], [71, 0.5], [74, 0.5], [76, 0.5], [74, 0.5], [71, 0.5], [67, 0.5], [64, 0.5]] },
        { b: 38, p: [62, 66, 69], m: [[69, 0.5], [71, 0.5], [74, 0.5], [76, 0.5], [78, 0.5], [76, 0.5], [74, 0.5], [71, 0.5]] },
        { b: 40, p: [64, 67, 71], m: [[76, 0.5], [74, 0.5], [71, 0.5], [67, 0.5], [64, 0.5], [67, 0.5], [71, 0.5], [74, 0.5]] },
        { b: 40, p: [64, 67, 71], m: [[64, 0.5], [66, 0.5], [67, 0.5], [69, 0.5], [71, 0.5], [69, 0.5], [67, 0.5], [66, 0.5]] },
        { b: 36, p: [60, 64, 67], m: [[67, 0.5], [69, 0.5], [71, 0.5], [72, 0.5], [71, 0.5], [69, 0.5], [67, 0.5], [64, 0.5]] },
        { b: 38, p: [62, 66, 69], m: [[71, 0.5], [74, 0.5], [76, 0.5], [78, 0.5], [76, 0.5], [74, 0.5], [71, 0.5], [69, 0.5]] },
        { b: 40, p: [64, 67, 71], m: [[79, 2], [0, 2]] },
      ],
    },
    // 凱旋號角琶音 — 過關慶祝可用背景
    victory: {
      style: 'chip', tempo: 112,
      bars: [
        { b: 36, p: [60, 64, 67], m: [[60, 1], [64, 1], [67, 1], [72, 1]] },
        { b: 41, p: [57, 60, 65], m: [[65, 1], [69, 1], [72, 1], [77, 1]] },
        { b: 43, p: [59, 62, 67], m: [[67, 1], [71, 1], [74, 1], [79, 1]] },
        { b: 36, p: [60, 64, 67], m: [[72, 2], [76, 1], [79, 1]] },
        { b: 36, p: [60, 64, 67], m: [[79, 1], [76, 1], [72, 1], [67, 1]] },
        { b: 41, p: [57, 60, 65], m: [[77, 1], [72, 1], [69, 1], [65, 1]] },
        { b: 43, p: [59, 62, 67], m: [[79, 1], [74, 1], [71, 1], [67, 1]] },
        { b: 36, p: [60, 64, 67], m: [[72, 4]] },
      ],
    },
    // 幽暗洞穴 drone — 地底區域（直接 play('cave')）
    cave: {
      style: 'soft', tempo: 58,
      bars: [
        { b: 40, p: [52, 55, 59], m: [[64, 1], [0, 1], [65, 0.5], [64, 0.5], [0, 1]] },
        { b: 40, p: [52, 55, 59], m: [[0, 1.5], [71, 1], [70, 0.5], [71, 1]] },
        { b: 38, p: [50, 54, 57], m: [[62, 1], [0, 1], [61, 0.5], [62, 0.5], [0, 1]] },
        { b: 38, p: [50, 54, 57], m: [[0, 2], [57, 1], [58, 0.5], [57, 0.5]] },
        { b: 40, p: [52, 55, 59], m: [[0, 1], [64, 1], [65, 0.5], [64, 1.5]] },
        { b: 40, p: [52, 55, 59], m: [[67, 1], [0, 1], [68, 0.5], [67, 1.5]] },
        { b: 43, p: [55, 59, 62], m: [[0, 1.5], [67, 1], [66, 0.5], [67, 1]] },
        { b: 43, p: [55, 59, 62], m: [[0, 4]] },
      ],
    },
    // 流星微光五聲 — 流星雨事件（直接 play('starfall')）
    starfall: {
      style: 'soft', tempo: 70,
      bars: [
        { b: 36, p: [60, 64, 67], m: [[79, 0.5], [76, 0.5], [74, 1], [72, 1], [0, 1]] },
        { b: 45, p: [57, 60, 64], m: [[76, 1], [74, 0.5], [72, 0.5], [69, 1], [0, 1]] },
        { b: 41, p: [53, 57, 60], m: [[79, 1], [76, 1], [74, 1], [72, 1]] },
        { b: 43, p: [55, 59, 62], m: [[81, 0.5], [79, 0.5], [76, 1], [72, 2]] },
        { b: 36, p: [60, 64, 67], m: [[72, 0.5], [74, 0.5], [76, 0.5], [79, 0.5], [76, 1], [0, 1]] },
        { b: 45, p: [57, 60, 64], m: [[74, 1], [72, 0.5], [69, 0.5], [72, 1], [0, 1]] },
        { b: 41, p: [53, 57, 60], m: [[76, 0.5], [79, 0.5], [81, 1], [76, 1], [0, 1]] },
        { b: 43, p: [55, 59, 62], m: [[79, 1], [76, 1], [74, 1], [72, 1]] },
      ],
    },
    // 音樂盒童趣 — hub 輪播
    home4: {
      style: 'soft', tempo: 66,
      bars: [
        { b: 43, p: [55, 59, 62], m: [[79, 0.5], [76, 0.5], [74, 0.5], [71, 0.5], [74, 0.5], [76, 0.5], [79, 0.5], [71, 0.5]] },
        { b: 38, p: [50, 54, 57], m: [[74, 0.5], [78, 0.5], [74, 0.5], [71, 0.5], [74, 0.5], [78, 0.5], [81, 0.5], [78, 0.5]] },
        { b: 41, p: [48, 52, 55], m: [[72, 0.5], [76, 0.5], [79, 0.5], [76, 0.5], [72, 0.5], [76, 0.5], [79, 0.5], [76, 0.5]] },
        { b: 43, p: [55, 59, 62], m: [[71, 1], [74, 1], [79, 2]] },
        { b: 40, p: [52, 55, 59], m: [[76, 0.5], [79, 0.5], [76, 0.5], [71, 0.5], [76, 0.5], [79, 0.5], [76, 0.5], [71, 0.5]] },
        { b: 38, p: [50, 54, 57], m: [[78, 0.5], [74, 0.5], [71, 0.5], [74, 0.5], [78, 0.5], [81, 0.5], [78, 0.5], [74, 0.5]] },
        { b: 41, p: [48, 52, 55], m: [[79, 0.5], [76, 0.5], [72, 0.5], [76, 0.5], [79, 0.5], [83, 0.5], [79, 0.5], [76, 0.5]] },
        { b: 43, p: [55, 59, 62], m: [[79, 1], [76, 1], [74, 1], [71, 1]] },
      ],
    },
    // 開闊冒險弧線 — sky 輪播
    adventure: {
      style: 'soft', tempo: 92, arp: true,
      bars: [
        { b: 41, p: [53, 57, 60], m: [[65, 1], [70, 1], [72, 1], [77, 1]] },
        { b: 34, p: [58, 62, 65], m: [[70, 1], [74, 1], [77, 1], [82, 1]] },
        { b: 36, p: [60, 64, 67], m: [[72, 1], [76, 1], [79, 1], [84, 1]] },
        { b: 41, p: [53, 57, 60], m: [[77, 2], [72, 1], [65, 1]] },
        { b: 38, p: [62, 65, 69], m: [[62, 1], [65, 1], [69, 1], [74, 1]] },
        { b: 34, p: [58, 62, 65], m: [[70, 1.5], [74, 0.5], [77, 1], [82, 1]] },
        { b: 36, p: [60, 64, 67], m: [[79, 1], [76, 1], [72, 2]] },
        { b: 41, p: [53, 57, 60], m: [[65, 1], [72, 1], [77, 2]] },
      ],
    },
    // 嘉年華彈跳 — minecraft / candy 輪播
    carnival: {
      style: 'chip', tempo: 126,
      bars: [
        { b: 38, p: [62, 66, 69], m: [[62, 0.5], [74, 1.5], [69, 0.5], [66, 1.5]] },
        { b: 45, p: [69, 73, 76], m: [[69, 0.5], [81, 1.5], [73, 0.5], [76, 1.5]] },
        { b: 47, p: [71, 74, 78], m: [[71, 0.5], [78, 1.5], [74, 0.5], [71, 1.5]] },
        { b: 43, p: [67, 71, 74], m: [[67, 0.5], [79, 1.5], [71, 0.5], [74, 1.5]] },
        { b: 38, p: [62, 66, 69], m: [[74, 0.5], [62, 1.5], [78, 0.5], [66, 1.5]] },
        { b: 45, p: [69, 73, 76], m: [[76, 0.5], [69, 1.5], [81, 0.5], [73, 1.5]] },
        { b: 43, p: [67, 71, 74], m: [[79, 0.5], [67, 1.5], [74, 0.5], [71, 1.5]] },
        { b: 38, p: [62, 66, 69], m: [[74, 1], [78, 1], [81, 1], [74, 1]] },
      ],
    },
    // 夢境利底亞 — listening / speak 輪播
    dream: {
      style: 'soft', tempo: 62,
      bars: [
        { b: 36, p: [60, 64, 67], m: [[72, 2], [64, 2]] },
        { b: 38, p: [50, 54, 57], m: [[74, 1.5], [78, 0.5], [67, 2]] },
        { b: 45, p: [57, 60, 64], m: [[69, 2], [60, 2]] },
        { b: 43, p: [55, 59, 62], m: [[71, 1], [79, 1], [62, 2]] },
        { b: 36, p: [60, 64, 67], m: [[76, 2], [65, 2]] },
        { b: 38, p: [50, 54, 57], m: [[78, 1.5], [74, 0.5], [69, 2]] },
        { b: 45, p: [57, 60, 64], m: [[72, 2], [57, 2]] },
        { b: 36, p: [60, 64, 67], m: [[64, 1], [67, 1], [72, 2]] },
      ],
    },
    // 快速緊張 — 天空之城魔王戰
    boss: {
      style: 'chip', tempo: 160,
      bars: [
        { b: 38, p: [62, 65, 69], m: [[74, 0.5], [74, 0.5], [77, 1], [74, 0.5], [72, 0.5], [74, 1]] },
        { b: 38, p: [62, 65, 69], m: [[77, 0.5], [79, 0.5], [81, 1], [79, 0.5], [77, 0.5], [74, 1]] },
        { b: 34, p: [58, 62, 65], m: [[82, 1], [81, 0.5], [79, 0.5], [77, 1], [74, 1]] },
        { b: 33, p: [57, 61, 64], m: [[73, 1], [76, 1], [73, 1], [69, 1]] },
        { b: 38, p: [62, 65, 69], m: [[74, 0.5], [74, 0.5], [77, 1], [74, 0.5], [72, 0.5], [74, 1]] },
        { b: 36, p: [60, 64, 67], m: [[76, 0.5], [76, 0.5], [79, 1], [76, 0.5], [74, 0.5], [76, 1]] },
        { b: 34, p: [58, 62, 65], m: [[77, 1], [79, 1], [81, 1], [82, 1]] },
        { b: 33, p: [57, 61, 64], m: [[81, 2], [73, 2]] },
      ],
    },
    // 秘境遠征 沙海王陵：D 弗里吉亞屬音階、框鼓、ney 笛、烏德琴
    relic_dunes: {
      style: 'relic', tempo: 74, lead: 'ney', pluck: 'oud', bass: 'drone',
      perc: { dum: [0, 2.5], tek: [1, 1.5, 3], shk: [] },
      bars: [
        { b: 38, p: [50, 57, 62], m: [[69, 1.5], [70, 0.5], [69, 2]], o: [50, 0, 57, 0, 62, 57, 63, 62] },
        { b: 38, p: [50, 57, 62], m: [[67, 1], [66, 1], [63, 1], [66, 1]], o: [50, 0, 57, 0, 66, 63, 62, 57] },
        { b: 39, p: [51, 58, 63], m: [[67, 2], [70, 1], [67, 1]], o: [51, 0, 58, 0, 63, 58, 67, 63] },
        { b: 38, p: [50, 57, 62], m: [[66, 3], [0, 1]], o: [50, 0, 57, 0, 62, 57, 63, 62] },
        { b: 38, p: [50, 57, 62], m: [[74, 1.5], [72, 0.5], [70, 1], [69, 1]], o: [50, 0, 57, 0, 66, 63, 62, 57] },
        { b: 36, p: [48, 55, 63], m: [[67, 1], [69, 0.5], [67, 0.5], [63, 2]], o: [48, 0, 55, 0, 63, 60, 55, 0] },
        { b: 39, p: [51, 58, 63], m: [[70, 1], [67, 1], [66, 1], [63, 1]], o: [51, 0, 58, 0, 63, 58, 67, 63] },
        { b: 38, p: [50, 57, 62], m: [[62, 3], [0, 1]], o: [50, 0, 57, 0, 62, 57, 63, 62] },
      ],
    },
    // 沙海王陵戰鬥
    relic_dunes_battle: {
      style: 'relic', tempo: 126, lead: 'reed', pluck: 'oud', bass: 'pulse',
      perc: { dum: [0, 2], tek: [1.5, 3, 3.5], shk: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5] },
      bars: [
        { b: 38, p: [50, 57, 62], m: [[74, 0.5], [75, 0.5], [74, 1], [70, 0.5], [72, 0.5], [74, 1]], o: [50, 62, 57, 62, 50, 63, 62, 57] },
        { b: 38, p: [50, 57, 62], m: [[69, 0.5], [70, 0.5], [69, 0.5], [67, 0.5], [66, 2]], o: [50, 66, 63, 62, 57, 62, 63, 66] },
        { b: 39, p: [51, 58, 63], m: [[75, 1], [74, 0.5], [72, 0.5], [70, 1], [67, 1]], o: [51, 63, 58, 63, 51, 67, 63, 58] },
        { b: 38, p: [50, 57, 62], m: [[69, 2], [0, 2]], o: [50, 62, 57, 62, 50, 63, 62, 57] },
        { b: 38, p: [50, 57, 62], m: [[74, 0.5], [75, 0.5], [78, 1], [75, 0.5], [74, 0.5], [72, 1]], o: [50, 66, 63, 62, 57, 62, 63, 66] },
        { b: 36, p: [48, 55, 63], m: [[72, 1], [70, 0.5], [69, 0.5], [67, 2]], o: [50, 62, 57, 62, 50, 63, 62, 57] },
        { b: 39, p: [51, 58, 63], m: [[70, 0.5], [67, 0.5], [70, 0.5], [72, 0.5], [75, 1], [72, 1]], o: [51, 63, 58, 63, 51, 67, 63, 58] },
        { b: 38, p: [50, 57, 62], m: [[74, 2], [62, 1], [0, 1]], o: [50, 66, 63, 62, 57, 62, 63, 66] },
      ],
    },
    // 秘境遠征 雨林神殿：小調五聲、馬林巴、排笛、木鼓
    relic_jungle: {
      style: 'relic', tempo: 80, lead: 'pan', pluck: 'marimba', bass: 'drone',
      perc: { dum: [0, 1.75, 2.5], tek: [], shk: [.5, 1.5, 2.5, 3.5], log: [1, 3, 3.25] },
      bars: [
        { b: 33, p: [57, 64, 69], m: [[76, 2], [74, 1], [72, 1]], o: [57, 64, 69, 64, 60, 64, 67, 64] },
        { b: 33, p: [57, 64, 69], m: [[69, 3], [0, 1]], o: [57, 64, 69, 64, 60, 64, 67, 64] },
        { b: 38, p: [57, 62, 69], m: [[74, 1.5], [76, 0.5], [79, 2]], o: [62, 69, 74, 69, 64, 69, 72, 69] },
        { b: 33, p: [57, 64, 69], m: [[76, 3], [0, 1]], o: [57, 64, 69, 64, 60, 64, 67, 64] },
        { b: 31, p: [55, 62, 67], m: [[79, 1], [81, 1], [79, 1], [76, 1]], o: [55, 62, 67, 62, 60, 62, 64, 62] },
        { b: 40, p: [55, 59, 64], m: [[74, 2], [71, 2]], o: [52, 59, 64, 59, 57, 59, 62, 59] },
        { b: 31, p: [55, 62, 67], m: [[72, 1], [74, 1], [76, 1], [79, 1]], o: [55, 62, 67, 62, 60, 62, 64, 62] },
        { b: 33, p: [57, 64, 69], m: [[69, 4]], o: [57, 64, 69, 64, 60, 64, 67, 64] },
      ],
    },
    // 雨林神殿戰鬥
    relic_jungle_battle: {
      style: 'relic', tempo: 132, lead: 'pan', pluck: 'marimba', bass: 'pulse',
      perc: { dum: [0, .75, 2, 2.75], tek: [3], shk: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], log: [1, 1.5, 3.25, 3.5] },
      bars: [
        { b: 33, p: [57, 64, 69], m: [[81, 0.5], [79, 0.5], [76, 1], [74, 0.5], [76, 0.5], [81, 1]], o: [57, 69, 64, 69, 67, 69, 64, 62] },
        { b: 33, p: [57, 64, 69], m: [[76, 1], [72, 1], [69, 2]], o: [57, 69, 64, 69, 67, 69, 64, 62] },
        { b: 38, p: [57, 62, 69], m: [[74, 0.5], [76, 0.5], [79, 1], [81, 0.5], [79, 0.5], [86, 1]], o: [62, 74, 69, 74, 72, 74, 69, 67] },
        { b: 33, p: [57, 64, 69], m: [[81, 2], [0, 2]], o: [57, 69, 64, 69, 67, 69, 64, 62] },
        { b: 31, p: [55, 62, 67], m: [[79, 0.5], [79, 0.5], [81, 1], [79, 0.5], [76, 0.5], [74, 1]], o: [55, 67, 62, 67, 64, 67, 62, 60] },
        { b: 40, p: [55, 59, 64], m: [[71, 1], [74, 1], [76, 1], [79, 1]], o: [57, 69, 64, 69, 67, 69, 64, 62] },
        { b: 31, p: [55, 62, 67], m: [[84, 1], [81, 0.5], [79, 0.5], [76, 1], [74, 1]], o: [55, 67, 62, 67, 64, 67, 62, 60] },
        { b: 33, p: [57, 64, 69], m: [[81, 3], [0, 1]], o: [57, 69, 64, 69, 67, 69, 64, 62] },
      ],
    },
    // 秘境遠征 月光藍城：D 多利亞與 Hijaz、撥弦 oud、qanun、達布卡鼓
    relic_bazaar: {
      style: 'relic', tempo: 88, lead: 'qanun', pluck: 'oud', bass: 'drone',
      perc: { dum: [0, 2], tek: [.5, 1.5, 3], shk: [1, 2.5, 3.5] },
      bars: [
        { b: 38, p: [50, 57, 65], m: [[74, 1.5], [76, 0.5], [77, 1], [76, 1]], o: [50, 57, 62, 65, 69, 65, 62, 57] },
        { b: 43, p: [55, 59, 62], m: [[74, 2], [71, 2]], o: [55, 59, 62, 67, 71, 67, 62, 59] },
        { b: 38, p: [50, 57, 65], m: [[69, 1], [72, 1], [74, 1], [76, 1]], o: [50, 57, 62, 65, 69, 65, 62, 57] },
        { b: 45, p: [57, 61, 64], m: [[73, 1], [70, 1], [69, 2]], o: [57, 61, 64, 70, 69, 64, 61, 58] },
        { b: 41, p: [53, 57, 60], m: [[77, 1], [79, 0.5], [81, 0.5], [79, 1], [77, 1]], o: [53, 57, 60, 65, 69, 65, 60, 57] },
        { b: 43, p: [55, 59, 62], m: [[76, 1.5], [74, 0.5], [71, 2]], o: [55, 59, 62, 67, 71, 67, 62, 59] },
        { b: 45, p: [57, 61, 64], m: [[69, 0.5], [70, 0.5], [73, 1], [74, 1], [73, 1]], o: [57, 61, 64, 70, 69, 64, 61, 58] },
        { b: 38, p: [50, 57, 65], m: [[74, 3], [0, 1]], o: [50, 57, 62, 65, 69, 65, 62, 57] },
      ],
    },
    // 月光藍城戰鬥
    relic_bazaar_battle: {
      style: 'relic', tempo: 140, lead: 'reed', pluck: 'oud', bass: 'pulse',
      perc: { dum: [0, 1.5, 2], tek: [.5, 1, 3, 3.5], shk: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5] },
      bars: [
        { b: 38, p: [50, 57, 65], m: [[74, 0.5], [77, 0.5], [76, 0.5], [74, 0.5], [81, 1], [77, 1]], o: [50, 57, 62, 65, 69, 65, 62, 57] },
        { b: 43, p: [55, 59, 62], m: [[79, 1], [76, 0.5], [74, 0.5], [71, 2]], o: [55, 59, 62, 67, 71, 67, 62, 59] },
        { b: 38, p: [50, 57, 65], m: [[74, 0.5], [76, 0.5], [77, 0.5], [79, 0.5], [81, 1], [84, 1]], o: [50, 57, 62, 65, 69, 65, 62, 57] },
        { b: 45, p: [57, 61, 64], m: [[82, 0.5], [81, 0.5], [73, 1], [69, 2]], o: [57, 61, 64, 70, 69, 64, 61, 58] },
        { b: 41, p: [53, 57, 60], m: [[81, 1], [77, 1], [84, 1], [81, 1]], o: [53, 57, 60, 65, 69, 65, 60, 57] },
        { b: 43, p: [55, 59, 62], m: [[79, 0.5], [81, 0.5], [83, 1], [79, 0.5], [76, 0.5], [74, 1]], o: [55, 59, 62, 67, 71, 67, 62, 59] },
        { b: 45, p: [57, 61, 64], m: [[73, 0.5], [74, 0.5], [76, 0.5], [77, 0.5], [81, 1], [82, 1]], o: [57, 61, 64, 70, 69, 64, 61, 58] },
        { b: 38, p: [50, 57, 65], m: [[74, 2], [0, 2]], o: [50, 57, 62, 65, 69, 65, 62, 57] },
      ],
    },
    // 秘境遠征 守護者：低沉弗里吉亞、太鼓、銅管
    relic_boss: {
      style: 'relic', tempo: 136, lead: 'brass', pluck: 'oud', bass: 'pulse',
      perc: { dum: [0, .75, 1.5, 2, 3], tek: [1, 3.5], shk: [0, .25, .5, 1, 1.5, 2, 2.25, 2.5, 3, 3.5] },
      bars: [
        { b: 26, p: [50, 53, 57], m: [[62, 1.5], [63, 0.5], [62, 2]], o: [50, 50, 57, 50, 51, 50, 57, 50] },
        { b: 26, p: [50, 53, 57], m: [[69, 1], [70, 1], [69, 2]], o: [50, 50, 58, 50, 57, 50, 51, 50] },
        { b: 34, p: [46, 50, 53], m: [[65, 1.5], [67, 0.5], [70, 2]], o: [46, 46, 53, 46, 58, 46, 53, 46] },
        { b: 27, p: [51, 55, 58], m: [[67, 2], [63, 2]], o: [51, 51, 58, 51, 55, 51, 58, 51] },
        { b: 26, p: [50, 53, 57], m: [[74, 1], [72, 0.5], [70, 0.5], [69, 2]], o: [50, 50, 57, 50, 51, 50, 57, 50] },
        { b: 31, p: [55, 58, 62], m: [[70, 1], [69, 1], [67, 1], [65, 1]], o: [50, 50, 58, 50, 57, 50, 51, 50] },
        { b: 27, p: [51, 55, 58], m: [[75, 1.5], [74, 0.5], [70, 1], [67, 1]], o: [51, 51, 58, 51, 55, 51, 58, 51] },
        { b: 26, p: [50, 57, 62], m: [[62, 3], [0, 1]], o: [50, 50, 57, 50, 51, 50, 57, 50] },
      ],
    },
  };

  const ZONE_TRACKS = {
    hub: ['home', 'home2', 'home3', 'home4'],
    youtube: ['home', 'home2'],
    daily: ['home', 'home3'],
    sky: ['explore', 'explore2', 'adventure'],
    listening: ['explore', 'lake', 'explore2', 'dream'],
    speak: ['explore', 'lake', 'dream'],
    rpg: ['story', 'story2'],
    builder: ['story', 'story2', 'lake'],
    minecraft: ['playful', 'playful2', 'playful3', 'carnival'],
    candy: ['playful', 'playful2', 'playful3', 'carnival'],
    sling: ['playful2', 'race', 'playful'],
    tower: ['battle', 'battle2', 'battle3'],
    empire: ['battle', 'battle3', 'battle2'],
    roblox: ['battle2', 'race', 'battle'],
    spelling: ['battle', 'race', 'battle2'],
    pets: ['adventure', 'carnival', 'playful3'],
    typing: ['battle2', 'battle3', 'race'],
    tutor: ['story', 'playful', 'story2'],
    detective: ['mystic', 'story2', 'dream'],
    fishing: ['lake', 'mystic', 'dream'],
    wizard: ['mystic', 'dream', 'story2'],
    rhythm: ['playful2', 'carnival', 'race'],
    alchemy: ['mystic', 'story', 'dream'],
    order: ['playful', 'carnival', 'playful3'],
    relic: ['relic_dunes', 'relic_jungle', 'relic_bazaar'],
  };

  // ---------- audio plumbing ----------
  function noteFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function getCtx() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.16 * dimLevel();
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  let noiseBuf = null;
  function getNoise() {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function env(g, t, attack, peak, dur, release) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, Math.max(t + attack, t + dur - release));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function osc(type, freq, out) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(out);
    return o;
  }

  // ---------- voices ----------
  function softLead(t, midi, dur) {
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1900;
    g.connect(lp).connect(trackGain);
    env(g, t, Math.min(0.12, dur * 0.25), 0.15, dur, Math.min(0.35, dur * 0.4));
    const o = osc('triangle', noteFreq(midi), g);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function chipLead(t, midi, dur) {
    const g = ctx.createGain();
    g.connect(trackGain);
    const len = Math.min(dur * 0.85, dur - 0.02);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.075, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.02, t + len * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const o = osc('square', noteFreq(midi), g);
    o.start(t);
    o.stop(t + len + 0.03);
  }

  function bassNote(t, midi, dur, chip) {
    const g = ctx.createGain();
    g.connect(trackGain);
    env(g, t, 0.01, chip ? 0.11 : 0.12, dur, Math.min(0.2, dur * 0.4));
    const o = osc(chip ? 'triangle' : 'sine', noteFreq(midi), g);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function padChord(t, midis, dur) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    lp.connect(trackGain);
    for (const m of midis) {
      [-4, 4].forEach(cents => {
        const g = ctx.createGain();
        g.connect(lp);
        env(g, t, 0.35, 0.03, dur, 0.5);
        const o = osc('triangle', noteFreq(m), g);
        o.detune.value = cents;
        o.start(t);
        o.stop(t + dur + 0.1);
      });
    }
  }

  function arpNote(t, midi, dur) {
    const g = ctx.createGain();
    g.connect(trackGain);
    env(g, t, 0.01, 0.045, dur, dur * 0.5);
    const o = osc('triangle', noteFreq(midi + 12), g);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  function hat(t) {
    const g = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    g.connect(hp).connect(trackGain);
    g.gain.setValueAtTime(0.03, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    const s = ctx.createBufferSource();
    s.buffer = getNoise();
    s.connect(g);
    s.start(t);
    s.stop(t + 0.04);
  }

  function kick(t) {
    const g = ctx.createGain();
    g.connect(trackGain);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    const o = osc('sine', 140, g);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.1);
    o.start(t);
    o.stop(t + 0.13);
  }

  function snare(t) {
    const g = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    g.connect(bp).connect(trackGain);
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    const s = ctx.createBufferSource();
    s.buffer = getNoise();
    s.connect(g);
    s.start(t);
    s.stop(t + 0.12);
  }

  // ---------- drum grooves (beat offsets within a 4-beat bar) ----------
  // Shared by the rhythm game so its 20 songs don't all feel identical.
  const GROOVES = {
    pop:    { kick: [0, 2],          snare: [1, 3],    hat: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5] },
    rock:   { kick: [0, 1.5, 2],     snare: [1, 3],    hat: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5] },
    march:  { kick: [0, 1, 2, 3],    snare: [1, 3],    hat: [0, 1, 2, 3] },
    swing:  { kick: [0, 2],          snare: [1, 3],    hat: [0, .66, 1, 1.66, 2, 2.66, 3, 3.66] },
    latin:  { kick: [0, 1.5, 2.5],   snare: [1, 3],    hat: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5] },
    chiptune: { kick: [0, .75, 2],   snare: [1, 3],    hat: [0, .25, .5, .75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75] },
    ballad: { kick: [0],             snare: [2],       hat: [0, 1, 2, 3] },
    bossa:  { kick: [0, 1.5, 2, 3.5], snare: [1.5, 3], hat: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5] },
  };

  // ---------- 'relic' style: plucked strings, marimba, flutes, hand drums ----------
  // one enveloped oscillator, optional filter sweep
  function rlVoice(t, type, freq, peak, attack, dur, o = {}) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    if (o.hold) g.gain.setValueAtTime(peak, t + Math.max(attack, dur * o.hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let dest = trackGain;
    if (o.filter) {
      const f = ctx.createBiquadFilter();
      f.type = o.filter;
      f.frequency.setValueAtTime(o.ff, t);
      if (o.ff2) f.frequency.exponentialRampToValueAtTime(o.ff2, t + dur);
      if (o.q) f.Q.value = o.q;
      f.connect(trackGain);
      dest = f;
    }
    g.connect(dest);
    const s = osc(type, freq, g);
    if (o.from) {
      s.frequency.setValueAtTime(freq * o.from, t);
      s.frequency.exponentialRampToValueAtTime(freq, t + (o.glide || 0.08));
    }
    if (o.detune) s.detune.value = o.detune;
    s.start(t);
    s.stop(t + dur + 0.03);
  }

  function rlNoise(t, peak, dur, type, freq, q, attack = 0.002) {
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(f).connect(trackGain);
    const s = ctx.createBufferSource();
    s.buffer = getNoise();
    s.loop = true;
    s.connect(g);
    s.start(t, Math.random() * 0.2);
    s.stop(t + dur + 0.02);
  }

  function rlPluck(t, midi, peak, dur) {
    const f = noteFreq(midi);
    rlVoice(t, 'sawtooth', f, peak * 0.7, 0.003, dur, { filter: 'lowpass', ff: 3600, ff2: 320, q: 2 });
    rlVoice(t, 'triangle', f, peak, 0.003, dur * 0.7, { detune: 7 });
  }

  function rlMarimba(t, midi, peak, dur) {
    const f = noteFreq(midi);
    rlVoice(t, 'sine', f, peak * 1.4, 0.002, dur);
    rlVoice(t, 'sine', f * 3.93, peak * 0.45, 0.001, dur * 0.2);
  }

  function rlLead(t, kind, midi, dur) {
    const f = noteFreq(midi);
    if (kind === 'ney' || kind === 'pan') {
      const len = Math.max(0.2, dur * 0.96);
      rlVoice(t, kind === 'ney' ? 'triangle' : 'sine', f, 0.15, 0.07, len, { from: 0.965, hold: 0.65 });
      rlVoice(t, 'sine', f * 2, 0.022, 0.09, len, { hold: 0.6, detune: 5 });
      rlNoise(t, 0.13, len * 0.8, 'bandpass', f * 2, 9, 0.04);    // breath
    } else if (kind === 'qanun') {
      const n = Math.max(1, Math.min(6, Math.round(dur / 0.11)));   // tremolo strikes
      for (let i = 0; i < n; i++) rlPluck(t + i * 0.11, midi, 0.075 * (i ? 0.6 : 1), i === n - 1 ? 0.7 : 0.3);
    } else if (kind === 'reed') {
      rlVoice(t, 'sawtooth', f, 0.14, 0.02, dur * 0.92, { filter: 'bandpass', ff: 1500, q: 1.4, hold: 0.7, from: 0.95, glide: 0.05 });
      rlVoice(t, 'square', f, 0.018, 0.02, dur * 0.9, { hold: 0.7, detune: 9 });
    } else {                                                        // brass
      [-8, 8].forEach(c => rlVoice(t, 'sawtooth', f, 0.07, 0.04, dur * 0.95, { filter: 'lowpass', ff: 2400, ff2: 700, hold: 0.6, detune: c }));
      rlVoice(t, 'sawtooth', f / 2, 0.05, 0.05, dur * 0.95, { filter: 'lowpass', ff: 900, hold: 0.6 });
    }
  }

  function scheduleRelicBar(track, t) {
    const bar = track.bars[barIdx % track.bars.length];
    const beat = 60 / track.tempo;
    const fast = track.bass === 'pulse';
    const boss = track.lead === 'brass';

    if (fast) {
      for (let s = 0; s < 8; s++) {
        rlVoice(t + s * beat / 2, 'triangle', noteFreq(bar.b + (boss || s % 4 !== 3 ? 0 : 12) + (boss ? 12 : 0)), s % 2 ? 0.09 : 0.13, 0.008, beat * 0.46);
      }
      if (boss) rlVoice(t, 'sine', noteFreq(bar.b + 12), 0.13, 0.02, beat * 4, { hold: 0.7 });
    } else {
      rlVoice(t, 'sine', noteFreq(bar.b), 0.12, 0.25, beat * 4.1, { hold: 0.75 });
      rlVoice(t, 'triangle', noteFreq(bar.b + 19), 0.025, 0.6, beat * 4.1, { hold: 0.6 });
    }
    padChord(t, bar.p, beat * 4);

    bar.o.forEach((m, s) => {
      if (!m) return;
      const at = t + s * beat / 2;
      if (track.pluck === 'marimba') rlMarimba(at, m, s % 4 ? 0.055 : 0.08, fast ? 0.35 : 0.6);
      else rlPluck(at, m, s % 4 ? 0.042 : 0.065, fast ? 0.32 : 0.75);
    });

    const p = track.perc;
    p.dum.forEach(b => {
      const at = t + b * beat;
      rlVoice(at, 'sine', boss ? 62 : 88, boss ? 0.34 : 0.22, 0.003, boss ? 0.45 : 0.3, { from: 2.1, glide: 0.07 });
      rlNoise(at, boss ? 0.16 : 0.08, 0.11, 'lowpass', 800, 0.7);
    });
    p.tek.forEach(b => {
      rlNoise(t + b * beat, 0.11, 0.07, 'bandpass', 2900, 2);
      rlVoice(t + b * beat, 'triangle', 430, 0.035, 0.002, 0.06);
    });
    p.shk.forEach((b, i) => rlNoise(t + b * beat, i % 2 ? 0.02 : 0.032, 0.06, 'highpass', 6500, 0.7, 0.015));
    if (p.log) p.log.forEach((b, i) => rlVoice(t + b * beat, 'sine', i % 2 ? 196 : 147, 0.13, 0.002, 0.16, { from: 1.35, glide: 0.04 }));

    let off = 0;
    for (const [midi, beats] of bar.m) {
      if (midi > 0) rlLead(t + off * beat, track.lead, midi, beats * beat);
      off += beats;
    }
  }

  // ---------- scheduler (one bar of lookahead) ----------
  function scheduleBar(track, t) {
    // Nothing owns the bus right now (the track was stopped between ticks) —
    // silently drop the bar instead of throwing on connect(null).
    if (!trackGain) return;
    if (track.style === 'relic') { scheduleRelicBar(track, t); barIdx++; return; }
    const bar = track.bars[barIdx % track.bars.length];
    const beat = 60 / track.tempo;
    const chip = track.style === 'chip';

    // bass
    if (chip) {
      for (let s = 0; s < 8; s++) {
        bassNote(t + s * beat / 2, s % 2 ? bar.b + 12 : bar.b, beat / 2 * 0.9, true);
      }
    } else {
      bassNote(t, bar.b, beat * 4, false);
    }

    // pad
    padChord(t, bar.p, beat * 4);

    // arpeggio (soft-explore flavour)
    if (track.arp) {
      const seq = [0, 1, 2, 1, 0, 1, 2, 1];
      for (let s = 0; s < 8; s++) {
        arpNote(t + s * beat / 2, bar.p[seq[s]], beat / 2 * 0.95);
      }
    }

    // percussion — `groove` (used by the rhythm game) wins over the old
    // chip-only default, so a soft-palette song can still have a real beat.
    const g = track.groove && GROOVES[track.groove];
    if (g) {
      g.kick.forEach(b => kick(t + b * beat));
      g.snare.forEach(b => snare(t + b * beat));
      g.hat.forEach(b => hat(t + b * beat));
    } else if (chip) {
      kick(t);
      kick(t + beat * 2);
      snare(t + beat);
      snare(t + beat * 3);
      for (let s = 0; s < 8; s++) hat(t + s * beat / 2);
    }

    // melody
    let off = 0;
    for (const [midi, beats] of bar.m) {
      if (midi > 0) {
        if (chip) chipLead(t + off * beat, midi, beats * beat);
        else softLead(t + off * beat, midi, beats * beat);
      }
      off += beats;
    }

    barIdx++;
  }

  function startScheduler(trackId) {
    stopScheduler();
    const track = TRACKS[trackId];
    if (!track) return;
    getCtx();
    trackGain = ctx.createGain();
    trackGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    trackGain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.6);
    trackGain.connect(masterGain);
    barIdx = 0;
    nextBarTime = ctx.currentTime + 0.06;
    const barDur = () => (60 / track.tempo) * 4;
    schedTimer = setInterval(() => {
      while (nextBarTime < ctx.currentTime + 0.35) {
        scheduleBar(track, nextBarTime);
        nextBarTime += barDur();
      }
    }, 90);
  }

  function stopScheduler() {
    if (schedTimer) {
      clearInterval(schedTimer);
      schedTimer = null;
    }
    if (trackGain && ctx) {
      // fade out whatever tail is still scheduled, then disconnect
      const g = trackGain;
      g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      setTimeout(() => { try { g.disconnect(); } catch { /* already gone */ } }, 900);
    }
    trackGain = null;
  }

  /* ---------- game-driven track (英語節奏星) ----------
     A rhythm game has to share ONE clock with its music, and that clock must be
     the AudioContext's: performance.now() drifts against the audio hardware, so
     over a two-minute song the notes slowly stop landing on the beat. This
     returns the exact ctx time bar 0 begins, and the caller builds its chart
     against that. It also takes the speakers away from the zone BGM — playing a
     92 BPM zone track underneath a 76 BPM chart is what made the game feel
     wrong in the first place. */
  let gameSched = null, gameGain = null;

  function startGameTrack(def) {
    stopGameTrack();
    stopScheduler();            // hand the speakers over from the zone playlist
    currentId = null;
    pendingId = null;
    if (!enabled) return null;  // 🔇 off — caller falls back to its own clock
    getCtx();

    gameGain = ctx.createGain();
    gameGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gameGain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.3);
    gameGain.connect(masterGain);

    // scheduleBar() routes its voices through trackGain; stopScheduler() above
    // already released it from the zone playlist, so the game owns it now.
    trackGain = gameGain;
    barIdx = 0;

    const barDur = (60 / def.tempo) * 4;
    const startTime = ctx.currentTime + 0.25;   // small lead-in for scheduling
    let next = startTime;
    // prime two bars synchronously so nothing is ever late on the downbeat
    while (next < startTime + barDur * 2) { scheduleBar(def, next); next += barDur; }
    gameSched = setInterval(() => {
      trackGain = gameGain;
      while (next < ctx.currentTime + 0.4) {
        scheduleBar(def, next);
        next += barDur;
      }
    }, 90);

    return { startTime, tempo: def.tempo, barDur };
  }

  function stopGameTrack() {
    if (gameSched) { clearInterval(gameSched); gameSched = null; }
    if (gameGain && ctx) {
      const g = gameGain;
      g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
      setTimeout(() => { try { g.disconnect(); } catch { /* already gone */ } }, 500);
    }
    gameGain = null;
    trackGain = null;
  }

  // The audio clock the game judges against (seconds).
  function audioNow() { return ctx ? ctx.currentTime : 0; }

  // Duck the music while the TTS speaks a word, so the two don't fight.
  function duck(seconds) {
    if (!gameGain || !ctx) return;
    const t = ctx.currentTime;
    gameGain.gain.cancelScheduledValues(t);
    gameGain.gain.setValueAtTime(gameGain.gain.value, t);
    gameGain.gain.linearRampToValueAtTime(0.35, t + 0.08);
    gameGain.gain.linearRampToValueAtTime(1, t + Math.max(0.3, seconds));
  }

  /* Keyed volume dips for other sound sources (秘境遠征's cues and voice).
     level 0..1; 1 releases that key. The lowest active key wins. */
  const dims = {};
  function dimLevel() { return Math.min(1, ...Object.values(dims)); }
  function dim(key, level, seconds = 0.25) {
    const before = dimLevel();
    if (level >= 1) delete dims[key];
    else dims[key] = Math.max(0, level);
    if (!masterGain || dimLevel() === before) return;
    const t = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(t);
    masterGain.gain.setValueAtTime(masterGain.gain.value, t);
    masterGain.gain.linearRampToValueAtTime(0.16 * dimLevel(), t + seconds);
  }

  // ---------- public API ----------
  function play(trackId) {
    if (!TRACKS[trackId]) return;
    if (currentId === trackId && schedTimer) return;
    // A game-driven track owns trackGain and re-claims it every 90ms. Starting
    // a zone playlist on top of one leaves both schedulers fighting over it,
    // and whichever stops first nulls the gain node the other is still
    // connecting voices to. Only one may be alive at a time.
    stopGameTrack();
    currentId = trackId;
    if (!unlocked || !enabled) {
      pendingId = trackId;
      return;
    }
    pendingId = null;
    startScheduler(trackId);
  }

  function playForZone(zoneId) {
    const list = ZONE_TRACKS[zoneId] || ['home'];
    // Same zone as last time and already playing something from its family?
    // Keep it going instead of restarting/rotating (e.g. re-navigating to
    // the same tab, or a track directly forced by a game — like the sky
    // boss track — that already belongs to this zone's rotation).
    if (zoneId === lastZone && list.includes(currentId)) {
      lastZone = zoneId;
      return;
    }
    const count = zoneVisitCount[zoneId] || 0;
    zoneVisitCount[zoneId] = count + 1;
    lastZone = zoneId;
    play(list[count % list.length]);
  }

  function stop() {
    currentId = null;
    pendingId = null;
    stopGameTrack();
    stopScheduler();
  }

  function setEnabled(value) {
    enabled = value;
    localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
    if (!value) {
      stopGameTrack();
      stopScheduler();
    } else if (currentId || lastZone) {
      const id = currentId || (ZONE_TRACKS[lastZone] || ['home'])[0];
      currentId = null; // force restart
      unlocked ? play(id) : (pendingId = id, currentId = id);
    }
  }

  function isEnabled() { return enabled; }
  function current() { return schedTimer ? currentId : (pendingId || null); }

  // RMS level at the master bus — used by automated tests to confirm the
  // synth graph is actually producing signal
  let analyser = null;
  function debugLevel() {
    if (!ctx || !masterGain) return 0;
    if (!analyser) {
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      masterGain.connect(analyser);
    }
    const buf = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    getCtx();
    if (enabled && (pendingId || currentId)) {
      const id = pendingId || currentId;
      currentId = null;
      play(id);
    }
  }

  function init() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) enabled = saved === '1';
    // browsers only allow audio after a user gesture
    ['pointerdown', 'keydown'].forEach(evt =>
      document.addEventListener(evt, unlock, { once: false, passive: true }));
  }

  return {
    init, play, playForZone, stop, setEnabled, isEnabled, current, debugLevel,
    startGameTrack, stopGameTrack, audioNow, duck, dim, GROOVES,
  };
})();
