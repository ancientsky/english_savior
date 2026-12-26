/* ===== Cozy Fishing Pond — audio =====
   Effects for 悠閒釣魚塘, added to RelicAudio's rig (js/relic-audio.js extend()); everything is synthesized.
   Music: fish_* tracks in js/music.js. Ambiences: rp_* (js/rpg-audio.js) plus fh_water / fh_falls / fh_storm.
   Falls back to the site-wide SoundManager when the rig is missing.
*/
const FishAudio = (() => {
  const ok = typeof RelicAudio !== 'undefined' && !!RelicAudio.extend;
  const rnd = (a, b) => a + Math.random() * (b - a);
  // light (FishArt.POND[n].m) → [track, ambience]; PONDS overrides single ponds
  const SCENE = {
    day: ['fish_lake', 'fh_water'], grove: ['fish_lake', 'fh_water'], beach: ['fish_bay', 'rp_beach'], dusk: ['fish_bay', 'fh_water'], night: ['fish_night', 'rp_night'],
    lava: ['fish_zen', 'rp_lava'], snow: ['fish_ice', 'rp_snow'], sea: ['fish_deep', 'rp_deep'], space: ['fish_deep', 'rp_hum'], omen: ['fish_spook', 'rp_night'],
    candy: ['fish_fair', 'fh_water'], show: ['fish_fair', 'fh_water'], cyber: ['fish_neon', 'rp_hum'], mystic: ['fish_spook', 'rp_night'], storm: ['fish_spook', 'fh_storm'],
  };
  const PONDS = { 7: ['fish_zen', 'fh_falls'], 10: ['fish_zen', 'fh_water'], 15: ['fish_zen', 'rp_night'], 17: ['fish_lake', 'fh_falls'], 19: ['fish_bay', 'rp_beach'], 21: ['fish_zen', 'fh_water'], 25: ['fish_bay', 'rp_beach'], 28: ['fish_ice', 'fh_water'], 29: ['fish_ice', 'fh_falls'] };

  if (ok) RelicAudio.extend(({ SFX, AMBIENCE, hz, tone, noise, fm, bell, thump, taiko, whoosh, cymbal, choir, brassHit, crackle, sparkle, subSwell, bed }) => {
    const plop = (g, t, s) => { tone(g, t, { f: 260 * s, f2: 720 * s, glide: .07, len: .11, peak: .2, rev: .2 }); noise(g, t, { filter: 'bandpass', ff: 1500, ff2: 700, q: .8, len: .16, peak: .16, rev: .2 }); };
    const splash = (g, t, v) => { noise(g, t, { filter: 'bandpass', ff: 2600, ff2: 700, q: .6, len: .5, peak: .34 * v, rev: .3 }); noise(g, t + .06, { filter: 'highpass', ff: 3400, len: .4, a: .03, peak: .1 * v, rev: .3 }); tone(g, t, { f: 190, f2: 90, len: .16, peak: .2 * v }); [.16, .25, .37].forEach(d => tone(g, t + d, { f: rnd(500, 900), f2: rnd(1000, 1500), glide: .04, len: .06, peak: .06 * v, rev: .4, pan: rnd(-.4, .4) })); };
    const click = (g, t, f, p) => noise(g, t, { filter: 'bandpass', ff: f, q: 6, len: .025, peak: p });
    Object.assign(SFX, {
      fh_aim(g, t) { click(g, t, 1800, .24); tone(g, t + .02, { type: 'triangle', f: 330, f2: 494, glide: .12, len: .18, peak: .12, rev: .2 }); },
      fh_cast(g, t) { whoosh(g, t, .3, 600, 3800, .3); for (let i = 0; i < 9; i++) click(g, t + .1 + i * .04, 2600 + i * 60, .1); },
      fh_plop(g, t) { plop(g, t, 1); splash(g, t, .35); },
      fh_nibble(g, t) { plop(g, t, 1.4); },
      fh_bite(g, t) { splash(g, t, .8); [76, 83].forEach((m, i) => fm(g, t + .03 + i * .09, { f: hz(m), ratio: 2, index: 1.2, len: .22, peak: .2, rev: .25 })); thump(g, t, 110, .3, .16, .1); },
      fh_reel(g, t) { click(g, t, rnd(2100, 2500), .2); click(g, t + .035, rnd(2500, 2900), .13); },
      fh_strain(g, t) { tone(g, t, { type: 'sawtooth', f: 210, f2: 330, len: .28, a: .05, peak: .3, filter: 'bandpass', ff: 1300, q: 6, vib: .05, vibRate: 17 }); },
      fh_snap(g, t) { noise(g, t, { filter: 'highpass', ff: 2600, len: .05, peak: .3 }); tone(g, t, { type: 'triangle', f: 940, f2: 160, glide: .2, len: .28, peak: .24, rev: .3 }); splash(g, t + .12, .5); },
      fh_away(g, t) { splash(g, t, .5); tone(g, t + .12, { type: 'triangle', f: 330, f2: 262, len: .24, peak: .16 }); tone(g, t + .34, { type: 'triangle', f: 262, f2: 196, len: .4, peak: .16, rev: .3 }); },
      fh_leap(g, t) { splash(g, t, 1); whoosh(g, t + .04, .4, 500, 3200, .16); [67, 72, 76, 79, 84].forEach((m, i) => bell(g, t + .1 + i * .07, hz(m), .1, 1)); },
      fh_right(g, t) { [72, 76, 79, 84].forEach((m, i) => fm(g, t + i * .06, { f: hz(m), ratio: 2, index: .8, len: .42, peak: .15, rev: .35 })); },
      fh_wrong(g, t) { tone(g, t, { type: 'triangle', f: 247, f2: 208, len: .2, peak: .2 }); tone(g, t + .15, { type: 'triangle', f: 196, f2: 156, len: .3, peak: .2, rev: .25 }); },
      fh_catch(g, t) { [[0, [60, 64, 67]], [.16, [62, 67, 71]], [.34, [64, 67, 72]]].forEach(([d, c], i) => brassHit(g, t + d, c, i === 2 ? 1 : .15, .05)); taiko(g, t + .34, .45); sparkle(g, t + .5, 84, 7, .06, .05); },
      fh_legend(g, t) { choir(g, t, [60, 64, 67, 72], 2.2, .03, .2); [[0, [60, 64, 67]], [.2, [60, 64, 67]], [.4, [65, 69, 72]], [.7, [67, 72, 76]]].forEach(([d, c], i) => brassHit(g, t + d, c, i === 3 ? 1.8 : .18, .042)); taiko(g, t + .7, .4); cymbal(g, t + .7, .13, 2.2); sparkle(g, t + .9, 86, 14, .08, .06); },
      fh_tile(g, t) { tone(g, t, { type: 'triangle', f: 660, f2: 880, glide: .04, len: .09, peak: .13, rev: .15 }); },
      fh_page(g, t) { noise(g, t, { filter: 'bandpass', ff: 2200, ff2: 4800, q: .8, len: .16, a: .05, peak: .16, rev: .15 }); },
      fh_thunder(g, t) { subSwell(g, t + .35, 2.2, 42, .3, .5); crackle(g, t + .3, .9, 20, .16); noise(g, t + .3, { filter: 'lowpass', ff: 900, ff2: 90, len: 2, peak: .34, rev: .6 }); },
    });
    const drip = (g, t) => { const p = rnd(-.7, .7); for (let i = 0; i < 2; i++) tone(g, t + i * rnd(.09, .2), { f: rnd(480, 760), f2: rnd(900, 1400), glide: .05, len: .08, peak: .028, pan: p, rev: .5 }); };
    const lap = (g, t) => noise(g, t, { filter: 'bandpass', ff: rnd(500, 800), ff2: 300, q: .7, len: .7, a: .25, peak: .035, pan: rnd(-.6, .6) });
    const chirp = (g, t) => { const f = rnd(2300, 3500), p = rnd(-.8, .8); for (let i = 0; i < 3; i++) tone(g, t + i * .11, { f, f2: f * rnd(1.1, 1.35), len: .08, peak: .018, pan: p, rev: .4 }); };
    const frog = (g, t) => { const p = rnd(-.7, .7); [0, .19].forEach(d => tone(g, t + d, { type: 'sawtooth', f: 150, f2: 190, len: .13, a: .02, peak: .03, filter: 'bandpass', ff: 700, q: 4, vib: .12, vibRate: 34, pan: p })); };
    AMBIENCE.fh_water = { beds: (g, t) => bed(g, t, { brown: true, filter: 'bandpass', ff: 480, q: .8, gain: .11, am: [.13, .6], sweep: [.07, 180] }), events: [{ gap: [.9, 2.4], play: lap }, { gap: [1.6, 5], play: drip }, { gap: [3, 8], play: chirp }, { gap: [9, 18], play: frog }] };
    AMBIENCE.fh_falls = { beds: (g, t) => { bed(g, t, { filter: 'bandpass', ff: 1100, q: .4, gain: .022, am: [.2, .15] }); bed(g, t, { brown: true, filter: 'lowpass', ff: 420, gain: .06, am: [.11, .2] }); }, events: [{ gap: [2, 6], play: drip }, { gap: [4, 9], play: chirp }] };
    AMBIENCE.fh_storm = { beds: (g, t) => { bed(g, t, { filter: 'highpass', ff: 2400, gain: .013, am: [.3, .3] }); bed(g, t, { brown: true, filter: 'bandpass', ff: 300, q: .7, gain: .13, am: [.1, .6], sweep: [.06, 160] }); }, events: [{ gap: [1, 2.6], play: lap }] };
  });

  const FALLBACK = { fh_right: 'playCorrect', fh_wrong: 'playWrong', fh_bite: 'playCorrect', fh_leap: 'playAchievement', fh_catch: 'playAchievement', fh_legend: 'playQuestComplete' };
  const of = n => PONDS[n] || SCENE[(typeof FishArt !== 'undefined' && FishArt.POND[n] || {}).m] || SCENE.day;
  return {
    sfx(name, o) { if (ok) RelicAudio.sfx(name, o); else if (FALLBACK[name] && typeof SoundManager !== 'undefined') SoundManager[FALLBACK[name]](); },
    scene(n) { const s = of(n); if (typeof MusicManager !== 'undefined' && MusicManager.current() !== s[0]) MusicManager.play(s[0]); if (ok) RelicAudio.ambience(s[1]); },
    quiet() { if (ok) RelicAudio.ambience(null); },
    of,
  };
})();
