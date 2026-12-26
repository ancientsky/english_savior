/* ===== Empire English — audio =====
   Effects for 英語帝國, added to RelicAudio's rig (js/relic-audio.js extend()); everything is synthesized.
   Music: em_* tracks in js/music.js, one per age plus em_siege for waves with a battering ram.
   Falls back to the site-wide SoundManager when the rig is missing.
*/
const EmpireAudio = (() => {
  const ok = typeof RelicAudio !== 'undefined' && !!RelicAudio.extend;
  const rnd = (a, b) => a + Math.random() * (b - a);
  // age → [track, ambience]
  const SCENE = { 1: ['em_dark', 'em_camp'], 2: ['em_feudal', 'em_field'], 3: ['em_castle', 'em_field'], 4: ['em_imperial', 'em_city'] };

  if (ok) RelicAudio.extend(({ SFX, AMBIENCE, hz, tone, noise, fm, bell, thump, taiko, whoosh, riser, cymbal, choir, brassHit, crackle, grind, sparkle, subSwell, horn, pluck, knock, bed }) => {
    const wood = (g, t, f, p) => { knock(g, t, f, p, .2); noise(g, t, { filter: 'bandpass', ff: f * 4, q: 1.2, len: .07, peak: p * .7, rev: .2 }); };
    const steel = (g, t, p) => { fm(g, t, { f: rnd(900, 1300), ratio: 1.41, index: 2.4, len: .5, peak: p, rev: .35 }); noise(g, t, { filter: 'highpass', ff: 4200, len: .05, peak: p }); };
    const boom = (g, t, v) => { thump(g, t, 70, .5 * v, .5, .3); noise(g, t, { filter: 'lowpass', ff: 1600, ff2: 120, len: .7, peak: .42 * v, rev: .4 }); crackle(g, t + .05, .4, 9, .16 * v); };
    const step = (g, t, p, pan) => noise(g, t, { filter: 'lowpass', ff: rnd(420, 700), len: .07, peak: p, pan });
    Object.assign(SFX, {
      em_show(g, t) { [62, 69, 74].forEach((m, i) => pluck(g, t + i * .05, m, .12, .6)); },
      em_fire1(g, t) { wood(g, t, 190, .34); whoosh(g, t + .03, .36, 500, 2200, .24); wood(g, t + .16, 120, .2); },
      em_fire2(g, t) { wood(g, t, 150, .36); whoosh(g, t + .03, .4, 400, 2600, .26); crackle(g, t + .06, .35, 10, .1); },
      em_fire3(g, t) { tone(g, t, { type: 'sawtooth', f: 90, f2: 150, len: .2, peak: .2, filter: 'bandpass', ff: 700, q: 4 }); whoosh(g, t + .05, .45, 300, 2400, .3); wood(g, t + .22, 90, .34); },
      em_fire4(g, t) { boom(g, t, .9); whoosh(g, t + .05, .35, 700, 2800, .18); },
      em_hit(g, t) { boom(g, t, .55); steel(g, t + .02, .09); },
      em_hit_ram(g, t) { wood(g, t, 110, .4); wood(g, t + .06, 160, .3); crackle(g, t, .3, 9, .2); thump(g, t, 80, .3, .3); },
      em_kill(g, t) { boom(g, t, .6); steel(g, t + .02, .08); tone(g, t + .05, { type: 'triangle', f: 380, f2: 1500, glide: .6, len: .65, peak: .1, vib: .03, vibRate: 11, rev: .3 }); fm(g, t + .7, { f: 2093, ratio: 3, index: .8, len: .6, peak: .1, rev: .6 }); },
      em_kill_ram(g, t) { boom(g, t, 1); for (let i = 0; i < 6; i++) wood(g, t + .05 + i * .07, rnd(90, 230), .26); cymbal(g, t, .08, 1); },
      em_right(g, t) { [67, 72, 76].forEach((m, i) => fm(g, t + i * .06, { f: hz(m), ratio: 2, index: .8, len: .36, peak: .13, rev: .3 })); },
      em_wrong(g, t) { tone(g, t, { type: 'triangle', f: 247, f2: 208, len: .2, peak: .2 }); tone(g, t + .15, { type: 'triangle', f: 196, f2: 156, len: .3, peak: .2, rev: .25 }); },
      em_rush(g, t) { horn(g, t + .25, 50, .7, .09); for (let i = 0; i < 10; i++) step(g, t + .3 + i * .1, .2, rnd(-.4, .4)); },
      em_gate(g, t) { boom(g, t, .85); wood(g, t + .02, 75, .5); grind(g, t + .08, .5, .16); },
      em_horn(g, t) { horn(g, t, 50, .9, .11); horn(g, t + .75, 57, 1.5, .12); [0, .75].forEach(d => taiko(g, t + d, .34)); },
      em_horn_ram(g, t) { [0, .5, 1].forEach((d, i) => { horn(g, t + d, [43, 44, 43][i], i === 2 ? 1.6 : .55, .13); taiko(g, t + d, .36, 50); }); grind(g, t + 1, 1.2, .1); },
      em_combo(g, t) { sparkle(g, t, 72, 6, .05, .06); },
      em_combo_big(g, t) { sparkle(g, t, 74, 10, .05, .07); brassHit(g, t + .05, [62, 66, 69], .5, .04); },
      em_wave(g, t) { [[0, [62, 66, 69]], [.17, [62, 66, 69]], [.34, [67, 71, 74]], [.6, [69, 74, 78]]].forEach(([d, c], i) => brassHit(g, t + d, c, i === 3 ? 1.5 : .16, .045)); taiko(g, t + .6, .42); cymbal(g, t + .6, .1, 1.8); },
      em_age(g, t) { subSwell(g, t, 2.3, 46, .24, 1.6); grind(g, t, 2.1, .12); riser(g, t + .6, 1.6, .1); [[2.25, [62, 66, 69, 74]], [2.6, [67, 71, 74]], [2.95, [69, 73, 76]], [3.3, [74, 78, 81]]].forEach(([d, c], i) => brassHit(g, t + d, c, i === 3 ? 2 : .3, .042)); choir(g, t + 2.25, [62, 69, 74], 2.8, .03, .3); [2.25, 3.3].forEach(d => { taiko(g, t + d, .36); cymbal(g, t + d, .1, 2.2); }); },
      em_fall(g, t) { boom(g, t, .85); grind(g, t + .1, 1.8, .15); boom(g, t + .6, .8); [57, 56, 53, 50].forEach((m, i) => horn(g, t + .5 + i * .42, m, i === 3 ? 1.8 : .5, .09)); subSwell(g, t + .3, 2.6, 38, .3, .5); },
      em_burn(g, t) { whoosh(g, t, .5, 300, 3000, .34); boom(g, t + .2, 1); crackle(g, t + .3, 1.2, 24, .16); },
      em_freeze(g, t) { [84, 91, 96, 88, 103].forEach((m, i) => bell(g, t + i * .06, hz(m), .09, 1.2)); noise(g, t, { filter: 'highpass', ff: 5000, len: .9, a: .2, peak: .1, rev: .5 }); },
      em_ward(g, t) { choir(g, t, [62, 69, 74], 1.6, .03, .15); sparkle(g, t + .1, 79, 9, .06, .06); },
      em_rocket(g, t) { whoosh(g, t, .3, 900, 4200, .07); noise(g, t + .32, { filter: 'lowpass', ff: 1200, ff2: 200, len: .5, peak: .15, rev: .5 }); crackle(g, t + .4, .6, 10, .07); },
    });
    const bird = (g, t) => { const f = rnd(2300, 3600), p = rnd(-.8, .8); for (let i = 0; i < 4; i++) tone(g, t + i * .1, { f, f2: f * rnd(.8, 1.3), len: .07, peak: .017, pan: p, rev: .4 }); };
    const crow = (g, t) => { const p = rnd(-.8, .8); [0, .32].forEach(d => tone(g, t + d, { type: 'sawtooth', f: 520, f2: 400, len: .2, a: .02, peak: .018, filter: 'bandpass', ff: 1300, q: 3, vib: .08, vibRate: 40, pan: p, rev: .5 })); };
    const snap = (g, t) => crackle(g, t, .5, 5, .035), far = (g, t) => { for (let i = 0; i < 4; i++) step(g, t + i * .3, .045, .5); };
    const smith = (g, t) => { for (let i = 0; i < 3; i++) fm(g, t + i * .42, { f: 1240, ratio: 1.41, index: 1.6, len: .4, peak: .018, pan: -.5, rev: .5 }); };
    const sheep = (g, t) => tone(g, t, { type: 'sawtooth', f: rnd(300, 380), f2: 290, len: .55, a: .05, peak: .02, filter: 'bandpass', ff: 1000, q: 2, vib: .06, vibRate: 13, pan: rnd(.2, .8), rev: .3 });
    const chime = (g, t) => { [62, 66, 69].forEach((m, i) => bell(g, t + i * .5, hz(m), .013, 2.4, .7, -.4)); };
    AMBIENCE.em_camp = { beds: (g, t) => bed(g, t, { brown: true, filter: 'bandpass', ff: 380, q: .7, gain: .1, am: [.09, .6], sweep: [.05, 160] }), events: [{ gap: [1, 3], play: snap }, { gap: [6, 14], play: crow }, { gap: [5, 11], play: far }] };
    AMBIENCE.em_field = { beds: (g, t) => bed(g, t, { brown: true, filter: 'bandpass', ff: 560, q: .7, gain: .075, am: [.1, .6], sweep: [.06, 200] }), events: [{ gap: [1.4, 4], play: bird }, { gap: [8, 17], play: sheep }, { gap: [9, 18], play: smith }] };
    AMBIENCE.em_city = { beds: (g, t) => { bed(g, t, { brown: true, filter: 'bandpass', ff: 480, q: .6, gain: .07, am: [.1, .5], sweep: [.06, 150] }); bed(g, t, { filter: 'bandpass', ff: 1900, q: .5, gain: .006, am: [.2, .3] }); }, events: [{ gap: [1.8, 5], play: bird }, { gap: [11, 20], play: chime }] };
  });

  const FALLBACK = { em_right: 'playCorrect', em_wrong: 'playWrong', em_gate: 'playWrong', em_combo: 'playCorrect', em_combo_big: 'playCorrect', em_wave: 'playQuestComplete', em_age: 'playAchievement', em_fall: 'playWrong' };
  return {
    sfx(name, o) { if (ok) RelicAudio.sfx(name, o); else if (FALLBACK[name] && typeof SoundManager !== 'undefined' && SoundManager[FALLBACK[name]]) SoundManager[FALLBACK[name]](); },
    scene(age, siege) { const s = SCENE[age] || SCENE[1], m = siege ? 'em_siege' : s[0]; if (typeof MusicManager !== 'undefined' && MusicManager.current() !== m) MusicManager.play(m); if (ok) RelicAudio.ambience(s[1]); },
    quiet() { if (ok) RelicAudio.ambience(null); },
  };
})();
