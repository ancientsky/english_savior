/* ===== English Detective Agency — audio =====
   Effects for 英語偵探社, added to RelicAudio's rig (js/relic-audio.js extend()); everything is synthesized.
   Music: dt_* tracks in js/music.js. Ambiences: rp_* / em_* from the older games plus dt_room / dt_hall / dt_rain / dt_night.
   Falls back to the site-wide SoundManager when the rig is missing.
*/
const DetectiveAudio = (() => {
  const ok = typeof RelicAudio !== 'undefined' && !!RelicAudio.extend;
  const rnd = (a, b) => a + Math.random() * (b - a);
  // light of the scene (DetectiveSet.SCENES[n].m) → ambience; CASES overrides single cases
  const AMB = {
    day: 'fh_water', grove: 'rp_night', dusk: 'dt_hall', beach: 'rp_beach', candy: 'dt_hall', room: 'dt_room', clinic: 'dt_room', dim: 'dt_room', noir: 'dt_room', warm: 'dt_room', gallery: 'dt_hall', gallery2: 'dt_hall', hall: 'dt_hall', hall2: 'dt_hall',
    pool: 'fh_water', xmas: 'dt_hall', show: 'dt_hall', opera: 'dt_hall', candy2: 'dt_hall', cyber: 'rp_hum', cyber2: 'rp_hum', space: 'rp_hum', storm: 'dt_rain', ice: 'rp_snow', night: 'dt_night', moon: 'dt_night', garden: 'dt_night', stars: 'dt_rail', fog: 'rp_beach', fog2: 'rp_beach',
  };
  const CASES = { 2: 'dt_hall', 4: 'dt_hall', 8: 'dt_hall', 9: 'dt_hall', 10: 'dt_night', 15: 'dt_night', 20: 'dt_rail', 29: 'rp_beach', 40: 'dt_rail', 45: 'dt_hall' };
  const FUN = new Set([6, 8, 9, 11, 13, 14, 15, 16, 18, 22]);    // parties, fairs and games get the brighter tune

  if (ok) RelicAudio.extend(({ SFX, AMBIENCE, hz, tone, noise, fm, bell, thump, taiko, whoosh, cymbal, choir, brassHit, sparkle, bed }) => {
    const click = (g, t, f, p) => noise(g, t, { filter: 'bandpass', ff: f, q: 6, len: .025, peak: p });
    const pizz = (g, t, m, p) => { tone(g, t, { type: 'triangle', f: hz(m), len: .22, a: .003, peak: p, rev: .25 }); tone(g, t, { type: 'sawtooth', f: hz(m), len: .09, a: .002, peak: p * .3, filter: 'lowpass', ff: 2600, ff2: 500 }); };
    const box = (g, t, m, p) => { bell(g, t, hz(m), p, 1.4); tone(g, t, { f: hz(m), len: .5, peak: p * .8, rev: .5 }); };
    Object.assign(SFX, {
      dt_tap(g, t) { click(g, t, 1500, .22); tone(g, t, { type: 'triangle', f: 420, f2: 560, glide: .05, len: .09, peak: .13 }); },
      dt_open(g, t) { noise(g, t, { filter: 'bandpass', ff: 1800, ff2: 4200, q: .8, len: .2, a: .06, peak: .2, rev: .15 }); [45, 52, 57].forEach((m, i) => pizz(g, t + .16 + i * .11, m + 12, .22)); },
      dt_gone(g, t) { whoosh(g, t, .32, 500, 4200, .26); [71, 77, 80].forEach((m, i) => fm(g, t + .22 + i * .02, { f: hz(m), ratio: 1.5, index: 1.6, len: .9, peak: .07, rev: .5 })); thump(g, t + .22, 90, .3, .24, .1); },
      dt_step(g, t) { [0, .19, .38].forEach((d, i) => { thump(g, t + d, 150, .06, .12, .05); click(g, t + d, 900 + i * 60, .1); }); pizz(g, t + .62, 64, .16); pizz(g, t + .74, 69, .16); },
      dt_who(g, t) { [57, 60, 64].forEach((m, i) => pizz(g, t + i * .13, m, .2)); fm(g, t + .42, { f: hz(68), ratio: 2, index: .9, len: .5, peak: .1, rev: .4 }); },
      dt_dial(g, t) { click(g, t, rnd(2300, 2700), .4); click(g, t + .045, 1500, .16); },
      dt_card(g, t) { noise(g, t, { filter: 'bandpass', ff: 2400, ff2: 1200, q: .9, len: .09, peak: .26 }); thump(g, t + .04, 190, .05, .16, .05); },
      dt_hint(g, t) { sparkle(g, t, 84, 10, .05, .1); },
      dt_right(g, t) { [69, 73, 76, 81].forEach((m, i) => fm(g, t + i * .07, { f: hz(m), ratio: 2, index: .8, len: .45, peak: .15, rev: .35 })); click(g, t + .3, 1200, .2); },
      dt_safe(g, t) { [0, .07, .14].forEach(d => click(g, t + d, 2200, .2)); thump(g, t + .22, 120, .2, .4, .1); tone(g, t + .3, { type: 'sawtooth', f: 190, f2: 330, len: .34, a: .08, peak: .1, filter: 'bandpass', ff: 1100, q: 5, rev: .3 }); sparkle(g, t + .5, 81, 6, .05, .05); },
      dt_clock(g, t) { for (let i = 0; i < 6; i++) click(g, t + i * .09, i % 2 ? 1700 : 2300, .18); [76, 72, 74, 67].forEach((m, i) => box(g, t + .5 + i * .14, m, .13)); },
      dt_wrong(g, t) { tone(g, t, { type: 'triangle', f: 233, f2: 196, len: .22, peak: .22 }); tone(g, t + .17, { type: 'triangle', f: 185, f2: 147, len: .34, peak: .22, rev: .25 }); },
      dt_lineup(g, t) { thump(g, t, 60, .5, .5, .2); [[0, [38, 50]], [.42, [39, 51]], [.84, [44, 50, 56]]].forEach(([d, c], i) => c.forEach(m => tone(g, t + d, { type: 'sawtooth', f: hz(m), len: i === 2 ? 1.5 : .3, a: .02, peak: .09, filter: 'lowpass', ff: 1500, ff2: 500, rev: .4 }))); taiko(g, t + .84, .4); [.02, .16, .3, .44].forEach(d => click(g, t + d + .9, 3000, .1)); },
      dt_no(g, t) { [[0, 155], [.2, 147], [.4, 110]].forEach(([d, f], i) => tone(g, t + d, { type: 'sawtooth', f, f2: f * .94, len: i === 2 ? .5 : .16, a: .015, peak: .16, filter: 'lowpass', ff: 1300, rev: .25 })); },
      dt_caught(g, t) { noise(g, t, { filter: 'highpass', ff: 3000, len: .06, peak: .32 }); click(g, t + .07, 1700, .3); taiko(g, t + .1, .5); [[.1, [50, 57, 62]], [.34, [50, 57, 62]], [.58, [54, 62, 66, 69]]].forEach(([d, c], i) => brassHit(g, t + d, c, i === 2 ? 1.2 : .15, .045)); cymbal(g, t + .58, .1, 1.6); },
      dt_item(g, t) { choir(g, t, [62, 66, 69], 1.4, .02, .15); sparkle(g, t, 81, 12, .07, .06); box(g, t + .45, 86, .14); },
      dt_case(g, t) { [[0, [62, 66, 69]], [.18, [62, 66, 69]], [.36, [64, 67, 71]], [.62, [66, 69, 74]]].forEach(([d, c], i) => brassHit(g, t + d, c, i === 3 ? 1.6 : .16, .042)); taiko(g, t + .62, .4); cymbal(g, t + .62, .12, 2); sparkle(g, t + .8, 86, 12, .07, .05); },
      dt_moon(g, t) { [76, 71, 72, 64, 69, 76].forEach((m, i) => box(g, t + i * .24, m, .11)); choir(g, t, [45, 52, 60], 2.4, .02, .5); SFX.dt_meow(g, t + 1.7); },
      dt_meow(g, t) { tone(g, t, { type: 'sawtooth', f: 520, f2: 860, glide: .16, len: .2, a: .05, peak: .2, filter: 'bandpass', ff: 1500, q: 2.4, rev: .3 }); tone(g, t + .17, { type: 'sawtooth', f: 850, f2: 470, glide: .3, len: .36, a: .02, peak: .2, filter: 'bandpass', ff: 1300, q: 2.4, rev: .3 }); },
    });
    const pan = () => rnd(-.7, .7);
    const tick = (g, t) => { for (let i = 0; i < 4; i++) noise(g, t + i * .5, { filter: 'bandpass', ff: i % 2 ? 1900 : 2500, q: 9, len: .02, peak: .05, pan: -.4 }); };
    const creak = (g, t) => tone(g, t, { type: 'sawtooth', f: rnd(140, 190), f2: rnd(200, 260), len: .4, a: .12, peak: .012, filter: 'bandpass', ff: 900, q: 7, vib: .05, vibRate: 13, pan: pan() });
    const steps = (g, t) => { const p = pan(); for (let i = 0; i < 4; i++) thump(g, t + i * .42, 170 - i * 4, .05, .03 - i * .004, .05, p); };
    const murmur = (g, t) => { const p = pan(), f = rnd(170, 300); for (let i = 0; i < 4; i++) tone(g, t + i * .17, { type: 'sawtooth', f: f * rnd(.9, 1.12), len: .14, a: .04, peak: .012, filter: 'bandpass', ff: rnd(500, 900), q: 3, pan: p, rev: .5 }); };
    const cricket = (g, t) => { const p = pan(); for (let i = 0; i < 5; i++) tone(g, t + i * .07, { f: 4100, len: .035, peak: .009, pan: p }); };
    const owl = (g, t) => { const p = pan(); [[0, .2], [.34, .5]].forEach(([d, l]) => tone(g, t + d, { f: 370, f2: 340, len: l, a: .05, peak: .03, pan: p, rev: .7 })); };
    const cat = (g, t) => { const p = pan(); tone(g, t, { type: 'sawtooth', f: 540, f2: 800, glide: .2, len: .5, a: .1, peak: .012, filter: 'bandpass', ff: 1400, q: 3, pan: p, rev: .7 }); };
    const clack = (g, t) => { for (let i = 0; i < 3; i++) [0, .13].forEach(d => { thump(g, t + i * .86 + d, 95, .06, .05, .06); noise(g, t + i * .86 + d, { filter: 'bandpass', ff: 700, q: 2, len: .05, peak: .025 }); }); };
    const drops = (g, t) => { for (let i = 0; i < 6; i++) noise(g, t + rnd(0, 1), { filter: 'bandpass', ff: rnd(1800, 4200), q: 5, len: .03, peak: .014, pan: pan() }); };
    AMBIENCE.dt_room = { beds: (g, t) => bed(g, t, { brown: true, filter: 'lowpass', ff: 260, gain: .045, am: [.08, .3] }), events: [{ gap: [2, 2], play: tick }, { gap: [7, 16], play: creak }] };
    AMBIENCE.dt_hall = { beds: (g, t) => { bed(g, t, { brown: true, filter: 'bandpass', ff: 420, q: .6, gain: .06, am: [.17, .4], sweep: [.09, 120] }); }, events: [{ gap: [1.2, 3.4], play: murmur }, { gap: [4, 9], play: steps }] };
    AMBIENCE.dt_night = { beds: (g, t) => bed(g, t, { brown: true, filter: 'bandpass', ff: 340, q: .7, gain: .07, am: [.09, .6], sweep: [.05, 140] }), events: [{ gap: [.8, 2.2], play: cricket }, { gap: [8, 17], play: owl }, { gap: [12, 26], play: cat }] };
    AMBIENCE.dt_rail = { beds: (g, t) => bed(g, t, { brown: true, filter: 'lowpass', ff: 200, gain: .1, am: [1.1, .3] }), events: [{ gap: [2.6, 2.6], play: clack }] };
    AMBIENCE.dt_rain = { beds: (g, t) => { bed(g, t, { filter: 'highpass', ff: 2600, gain: .01, am: [.2, .3] }); bed(g, t, { brown: true, filter: 'lowpass', ff: 210, gain: .1, am: [1.1, .3] }); }, events: [{ gap: [2.6, 2.6], play: clack }, { gap: [.7, 1.4], play: drops }] };
  });

  const FALLBACK = { dt_right: 'playCorrect', dt_safe: 'playCorrect', dt_clock: 'playCorrect', dt_wrong: 'playWrong', dt_no: 'playWrong', dt_caught: 'playAchievement', dt_case: 'playQuestComplete' };
  const amb = n => { if (n === 'H') return 'dt_room'; if (CASES[n]) return CASES[n]; const q = typeof DetectiveSet !== 'undefined' && DetectiveSet.SCENES[n]; return AMB[q && q.m] || 'dt_room'; };
  // what plays: the office, a case being worked on, the line-up, or Luna's moonlit card
  const tune = (part, n, adv) => (part === 'office' ? 'dt_office' : part === 'accuse' ? 'dt_accuse' : part === 'arc' ? 'dt_luna' : adv ? 'dt_night' : FUN.has(n) ? 'dt_play' : 'dt_case');
  return {
    sfx(name, o) { if (ok) RelicAudio.sfx(name, o); else if (FALLBACK[name] && typeof SoundManager !== 'undefined') SoundManager[FALLBACK[name]](); },
    scene(part, n, adv) { const s = tune(part, n, adv); if (typeof MusicManager !== 'undefined' && MusicManager.current() !== s) MusicManager.play(s); if (ok) RelicAudio.ambience(amb(part === 'office' ? 'H' : n)); },
    quiet() { if (ok) RelicAudio.ambience(null); },
    amb, tune,
  };
})();
