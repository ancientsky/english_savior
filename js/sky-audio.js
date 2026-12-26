/* ===== Sky Citadel — audio =====
   Everything 天空之城 sounds like: effects sk_*, ambiences sk_*, footsteps by ground, and which sky_* track
   (js/music.js) plays where. Built on RelicAudio's rig (js/relic-audio.js extend()); all synthesized.
   Falls back to the site-wide SoundManager when the rig is missing. Presentation only: listens to
   ctx.onFx and is told the island by sky.js — it never decides anything.
*/
const SkyAudio = (() => {
  const ok = typeof RelicAudio !== 'undefined' && !!RelicAudio.extend;
  const rnd = (a, b) => a + Math.random() * (b - a);
  // island type → [track, ambience, footstep]
  const TYPE = {
    grass: ['sky_isles', 'sk_meadow', 'grass'], forest: ['sky_isles', 'sk_wood', 'grass'], water: ['sky_isles', 'sk_falls', 'grass'],
    flower: ['sky_bloom', 'sk_meadow', 'grass'], mushroom: ['sky_bloom', 'sk_wood', 'grass'],
    ruin: ['sky_ruins', 'sk_ruin', 'stone'], relic: ['sky_ruins', 'sk_ruin', 'stone'], pillars: ['sky_ruins', 'sk_high', 'stone'],
    crystal: ['sky_frost', 'sk_chime', 'glass'], ice: ['sky_frost', 'sk_snow', 'snow'], cloud: ['sky_frost', 'sk_high', 'snow'],
    village: ['sky_market', 'sk_market', 'grass'],
    lava: ['sky_ember', 'sk_ember', 'stone'], vault: ['sky_ember', 'sk_ember', 'stone'], bone: ['sky_ember', 'sk_dust', 'sand'],
    storm: ['sky_tempest', 'sk_storm', 'stone'],
    star: ['sky_cosmos', 'sk_space', 'glass'], nebula: ['sky_cosmos', 'sk_space', 'glass'], moon: ['sky_cosmos', 'sk_space', 'sand'],
    comet: ['sky_cosmos', 'sk_space', 'glass'], aurora: ['sky_cosmos', 'sk_space', 'snow'], alien: ['sky_cosmos', 'sk_space', 'grass'],
    temple: ['sky_secret', 'sk_space', 'stone'], cave: ['sky_secret', 'sk_cave', 'stone'], lake: ['sky_secret', 'sk_falls', 'wet'],
    mist: ['sky_secret', 'sk_wood', 'grass'], garden: ['sky_secret', 'sk_meadow', 'grass'], tree: ['sky_secret', 'sk_wood', 'wood'],
    cavefloor: ['sky_deep', 'sk_deep', 'stone'], deepcrystal: ['sky_deep', 'sk_cave', 'glass'], magma: ['sky_deep', 'sk_deep', 'stone'],
    bonecave: ['sky_deep', 'sk_deep', 'sand'], coretemple: ['sky_deep', 'sk_deep', 'stone'],
  };

  if (ok) RelicAudio.extend(({ SFX, AMBIENCE, hz, tone, noise, fm, bell, thump, taiko, whoosh, riser, cymbal, subSwell, choir, brassHit, pluck, mallet, flute, crackle, grind, sparkle, horn, splash, knock, bed }) => {
    const pan = () => rnd(-.75, .75);
    const pop = (g, t, f, p) => tone(g, t, { f, f2: f * 1.8, glide: .05, len: .11, peak: p, rev: .15 });
    const boom = (g, t, v) => { thump(g, t, 64, .5 * v, .6, .3); noise(g, t, { filter: 'lowpass', ff: 1500, ff2: 110, len: .8, peak: .4 * v, rev: .4 }); };
    const roar = (g, t, f, len, p) => { [1, 1.49, .5].forEach((k, i) => tone(g, t, { type: 'sawtooth', f: f * k * .8, f2: f * k * 1.25, glide: len * .35, len, a: .08, peak: p / (i + 1), filter: 'bandpass', ff: 620 + i * 260, q: 1.1, vib: .06, vibRate: 23 + i * 5, rev: .5 })); noise(g, t, { filter: 'bandpass', ff: 900, ff2: 260, q: .8, len, a: .06, peak: p * 1.3, rev: .5 }); };
    const bells = (g, t, list, step, p, len = .7) => list.forEach((m, i) => fm(g, t + i * step, { f: hz(m), ratio: 2, index: .8, len, peak: p, rev: .4 }));
    Object.assign(SFX, {
      sk_start(g, t) { whoosh(g, t, 1.5, 260, 2400, .16); bells(g, t + .35, [69, 74, 78, 81, 86], .11, .11, 1); choir(g, t + .5, [62, 66, 69, 74], 1.9, .02, .4); },
      sk_jump(g, t) { tone(g, t, { type: 'triangle', f: 300, f2: 560, glide: .1, len: .16, peak: .13 }); noise(g, t, { filter: 'bandpass', ff: 900, ff2: 1900, q: .8, len: .1, peak: .06 }); },
      sk_air(g, t) { tone(g, t, { type: 'triangle', f: 470, f2: 900, glide: .1, len: .18, peak: .12, rev: .2 }); whoosh(g, t, .24, 700, 2800, .12); fm(g, t + .03, { f: hz(88), ratio: 2, index: .5, len: .3, peak: .04, rev: .5 }); },
      sk_land(g, t) { thump(g, t, 115, .3, .16, .05); noise(g, t, { filter: 'lowpass', ff: 900, ff2: 250, len: .14, peak: .24 }); },
      sk_pad(g, t) { tone(g, t, { f: 180, f2: 820, glide: .28, len: .45, peak: .22, vib: .03, vibRate: 17, rev: .25 }); whoosh(g, t + .02, .7, 420, 3200, .2); bells(g, t + .06, [74, 81, 86], .06, .07, .5); },
      sk_dash(g, t) { whoosh(g, t, .3, 1900, 420, .26); tone(g, t, { type: 'sawtooth', f: 240, f2: 90, len: .16, peak: .05, filter: 'lowpass', ff: 1200 }); },
      sk_hurt(g, t) { thump(g, t, 150, .34, .2, .1); tone(g, t + .02, { type: 'triangle', f: 330, f2: 175, len: .28, peak: .2 }); noise(g, t, { filter: 'bandpass', ff: 1500, q: 1, len: .08, peak: .2 }); },
      sk_fall(g, t) { tone(g, t, { f: 880, f2: 190, glide: .6, len: .7, peak: .13, vib: .03, vibRate: 9, rev: .3 }); whoosh(g, t, .7, 2200, 300, .16); bells(g, t + .72, [69, 76, 81], .07, .09); },
      bell_sk_coin(g, t) { fm(g, t, { f: hz(79), ratio: 3, index: .5, len: .28, peak: .11, rev: .25 }); fm(g, t + .035, { f: hz(91), ratio: 2, index: .4, len: .22, peak: .055, rev: .3 }); },
      sk_lucky(g, t) { sparkle(g, t, 86, 8, .035, .07); },
      sk_arrive(g, t) { [[0, 62], [0, 69], [.16, 74], [.32, 78], [.5, 81]].forEach(([d, m]) => mallet(g, t + d, m, .13, .9)); brassHit(g, t + .5, [62, 66, 69], .9, .02); sparkle(g, t + .55, 86, 6, .06, .04); },
      sk_portal(g, t) { riser(g, t, .5, .06); tone(g, t, { type: 'sawtooth', f: 90, f2: 520, glide: .55, len: .75, a: .1, peak: .09, filter: 'bandpass', ff: 900, q: 3, vib: .05, vibRate: 13, rev: .5 }); sparkle(g, t + .4, 79, 12, .045, .06); choir(g, t + .45, [64, 71, 76], 1.3, .02, .1); },
      sk_secret(g, t) { [76, 75, 72, 66, 65, 73, 77, 81].forEach((m, i) => fm(g, t + i * .1, { f: hz(m), ratio: 2, index: .9, len: .6, peak: .11, rev: .5 })); },
      sk_stairs(g, t) { for (let i = 0; i < 9; i++) { knock(g, t + i * .11, 190 + i * 24, .2, .3); mallet(g, t + i * .11 + .02, 62 + [0, 2, 4, 7, 9, 12, 14, 16, 19][i], .11, .6); } sparkle(g, t + 1.05, 86, 8, .05, .06); },
      sk_quest(g, t) { [[0, [62, 66, 69]], [.15, [62, 66, 69]], [.3, [66, 69, 74]]].forEach(([d, c], i) => brassHit(g, t + d, c, i === 2 ? .8 : .13, .04)); taiko(g, t + .3, .34); },
      sk_talk(g, t) { [74, 78, 81].forEach((m, i) => pluck(g, t + i * .05, m, .12, .6)); noise(g, t, { filter: 'bandpass', ff: 2200, q: 1, len: .06, peak: .1 }); },
      sk_right(g, t) { bells(g, t, [74, 78, 81, 86], .06, .14, .5); },
      sk_wrong(g, t) { tone(g, t, { type: 'triangle', f: 262, f2: 220, len: .2, peak: .2 }); tone(g, t + .16, { type: 'triangle', f: 208, f2: 165, len: .32, peak: .2, rev: .25 }); },
      sk_hint(g, t) { sparkle(g, t, 83, 9, .05, .09); },
      sk_rune(g, t) { mallet(g, t, 74, .16, .8); fm(g, t + .05, { f: hz(86), ratio: 1.5, index: 1, len: .8, peak: .08, rev: .6 }); },
      sk_ring(g, t) { whoosh(g, t, .3, 800, 3000, .14); bells(g, t, [81, 86, 90], .045, .1, .45); },
      sk_chest(g, t) { grind(g, t, .28, .09); knock(g, t + .28, 170, .34, .3); sparkle(g, t + .32, 79, 14, .04, .08); choir(g, t + .32, [62, 66, 69, 74], 1.1, .025, .08); },
      sk_clear(g, t) { [[0, [62, 66, 69]], [.16, [62, 66, 69]], [.32, [67, 71, 74]], [.58, [69, 74, 78]]].forEach(([d, c], i) => brassHit(g, t + d, c, i === 3 ? 1.5 : .15, .042)); taiko(g, t + .58, .42); cymbal(g, t + .58, .09, 1.8); sparkle(g, t + .62, 86, 10, .06, .06); },
      sk_zap(g, t) { tone(g, t, { type: 'sawtooth', f: 1500, f2: 320, glide: .2, len: .26, peak: .1, filter: 'bandpass', ff: 1900, q: 1.5, rev: .25 }); sparkle(g, t, 88, 5, .025, .05); },
      sk_hit(g, t) { thump(g, t, 130, .34, .22, .15); noise(g, t, { filter: 'bandpass', ff: 1700, ff2: 500, q: .8, len: .14, peak: .3, rev: .2 }); },
      sk_kill(g, t) { SFX.sk_hit(g, t); tone(g, t + .04, { type: 'triangle', f: 720, f2: 170, glide: .24, len: .3, peak: .13 }); for (let i = 0; i < 4; i++) pop(g, t + .16 + i * .05, rnd(420, 900), .08); bells(g, t + .32, [81, 86], .07, .1); },
      sk_lightning(g, t) { noise(g, t, { filter: 'highpass', ff: 2600, len: .16, peak: .34, rev: .4 }); crackle(g, t, .4, 16, .2); boom(g, t + .04, .7); },
      sk_boss(g, t) { subSwell(g, t, 1.5, 40, .16, .9); grind(g, t, 1, .12); roar(g, t + .85, 105, 1.7, .15); [.85, 1.35, 1.85].forEach(d => taiko(g, t + d, .5, 48)); horn(g, t + .9, 38, 2, .1); horn(g, t + .9, 45, 2, .07); },
      sk_boss_hit(g, t) { boom(g, t, .55); fm(g, t, { f: 420, ratio: 1.41, index: 2.6, len: .4, peak: .11, rev: .3 }); bells(g, t + .1, [74, 81], .06, .1); },
      sk_rage(g, t) { roar(g, t, 135, 1.3, .22); riser(g, t, .9, .08); taiko(g, t + .9, .5, 48); },
      sk_warn(g, t) { [0, .36, .72].forEach(d => { tone(g, t + d, { type: 'square', f: 620, f2: 560, len: .16, peak: .06, filter: 'lowpass', ff: 2200 }); thump(g, t + d, 70, .2, .2); }); },
      sk_shock(g, t) { boom(g, t, 1); whoosh(g, t + .05, .9, 240, 1500, .26); },
      sk_boss_die(g, t) { roar(g, t, 120, 1.1, .17); boom(g, t + .35, .8); grind(g, t + .4, 1.1, .11); [62, 69, 74, 78, 81].forEach((m, i) => brassHit(g, t + 1.2 + i * .14, [m], i === 4 ? 1.2 : .2, .05)); choir(g, t + 1.3, [62, 66, 69, 74], 1.7, .03, .3); sparkle(g, t + 1.75, 86, 12, .06, .06); },
      sk_meteor(g, t) { for (let i = 0; i < 4; i++) tone(g, t + i * .22, { f: rnd(1900, 2600), f2: 420, glide: .7, len: .8, peak: .045, pan: pan(), rev: .6 }); bells(g, t + .3, [79, 83, 86, 91], .12, .09, 1); },
      sk_shard(g, t) { bells(g, t, [84, 91], .05, .13, .7); noise(g, t, { filter: 'highpass', ff: 6000, len: .2, peak: .05, rev: .5 }); },
      sk_screech(g, t) { tone(g, t, { type: 'sawtooth', f: 1300, f2: 2100, glide: .12, len: .45, a: .02, peak: .11, filter: 'bandpass', ff: 2400, q: 2, vib: .06, vibRate: 31, rev: .4 }); whoosh(g, t + .1, .5, 2600, 500, .13); },
      sk_raid(g, t) { [0, .55].forEach(d => { horn(g, t + d, 50, .45, .11); horn(g, t + d, 56, .45, .08); taiko(g, t + d, .4); }); SFX.sk_screech(g, t + 1.05); },
      sk_pop(g, t) { pop(g, t, 700, .16); noise(g, t, { filter: 'highpass', ff: 3000, len: .05, peak: .1 }); },
      sk_item(g, t) { choir(g, t, [66, 69, 74], .9, .025, .08); sparkle(g, t, 81, 10, .045, .07); },
      sk_check(g, t) { bells(g, t, [74, 81], .09, .15, .6); knock(g, t, 240, .14); },
      sk_gate(g, t) { SFX.sk_right(g, t); whoosh(g, t, .35, 500, 2400, .12); },
      sk_go(g, t) { [0, .16, .32].forEach(d => mallet(g, t + d, 69, .14, .2)); bells(g, t + .5, [81, 85, 88], .02, .1, .8); whoosh(g, t + .5, .5, 500, 3000, .16); },
      sk_finish(g, t) { SFX.sk_clear(g, t); for (let i = 0; i < 5; i++) { whoosh(g, t + .9 + i * .16, .16, 900, 3000, .05, pan()); crackle(g, t + 1.05 + i * .16, .2, 6, .06); } },
      sk_egg(g, t) { knock(g, t, rnd(380, 520), .2, .15); crackle(g, t + .01, .16, 6, .12); },
      sk_hatch(g, t) { crackle(g, t, .3, 12, .2); [69, 74, 78, 81, 86, 90].forEach((m, i) => fm(g, t + .1 + i * .07, { f: hz(m), ratio: 2, index: .7, len: .8, peak: .11, rev: .5 })); choir(g, t + .3, [62, 69, 74, 78], 1.6, .028, .2); },
      sk_hatch_big(g, t) { SFX.sk_hatch(g, t); brassHit(g, t + .55, [62, 66, 69, 74], 1.8, .045); taiko(g, t + .55, .45); cymbal(g, t + .55, .1, 2); sparkle(g, t + .7, 86, 16, .07, .06); },
      sk_thunder(g, t) { const p = pan(); noise(g, t, { filter: 'lowpass', ff: 900, ff2: 90, len: 2.6, a: .04, peak: .75, pan: p, rev: .6 }); noise(g, t + .2, { filter: 'lowpass', ff: 300, ff2: 60, len: 2.8, a: .3, peak: .8, rev: .5 }); crackle(g, t, .25, 9, .14); },
      // footsteps
      sk_st_grass(g, t) { noise(g, t, { filter: 'bandpass', ff: rnd(1300, 2100), q: .7, len: .07, a: .01, peak: .085 }); },
      sk_st_stone(g, t) { thump(g, t, rnd(180, 230), .055, .06, .08); noise(g, t, { filter: 'bandpass', ff: rnd(1700, 2300), q: 2, len: .035, peak: .08, rev: .1 }); },
      sk_st_snow(g, t) { noise(g, t, { filter: 'bandpass', ff: rnd(2300, 3100), q: .9, len: .11, a: .03, peak: .085 }); },
      sk_st_sand(g, t) { noise(g, t, { filter: 'lowpass', ff: rnd(1100, 1500), len: .1, a: .02, peak: .1 }); },
      sk_st_wood(g, t) { knock(g, t, rnd(170, 215), .1, .08); },
      sk_st_glass(g, t) { fm(g, t, { f: rnd(1700, 2300), ratio: 2.7, index: .5, len: .13, peak: .022, rev: .3 }); noise(g, t, { filter: 'bandpass', ff: 2600, q: 2, len: .03, peak: .06 }); },
      sk_st_wet(g, t) { noise(g, t, { filter: 'bandpass', ff: rnd(700, 1200), ff2: 420, q: 1.2, len: .13, a: .015, peak: .12, rev: .1 }); },
    });

    const wind = (g, t, ff, gain) => bed(g, t, { brown: true, filter: 'bandpass', ff, q: .7, gain, am: [.09, .6], sweep: [.06, ff * .35] });
    const bird = (g, t) => { const f = rnd(2400, 3700), p = pan(), n = 2 + Math.floor(rnd(0, 4)); for (let i = 0; i < n; i++) tone(g, t + i * .11, { f, f2: f * rnd(.78, 1.28), len: .08, peak: .02, pan: p, rev: .45 }); };
    const dove = (g, t) => { const p = pan(); [0, .3, .5].forEach((d, i) => tone(g, t + d, { f: i === 1 ? 560 : 500, f2: 470, len: i === 1 ? .16 : .3, a: .05, peak: .018, pan: p, rev: .5 })); };
    const cricket = (g, t) => { const p = pan(); for (let i = 0; i < 5; i++) tone(g, t + i * .07, { f: 4200, len: .035, peak: .009, pan: p }); };
    const drip = (g, t) => { const p = pan(), f = rnd(900, 1700); tone(g, t, { f, f2: f * 1.5, glide: .04, len: .1, peak: .045, pan: p, rev: .9 }); };
    const chime = (scale, peak) => (g, t) => { const p = pan(); for (let i = 0; i < 3; i++) bell(g, t + i * rnd(.12, .4), hz(scale[Math.floor(Math.random() * scale.length)]), peak, 2.6, .8, p); };
    const gust = (g, t) => noise(g, t, { filter: 'bandpass', ff: 420, ff2: 900, q: 1.2, len: rnd(2, 3.4), a: 1.1, peak: .11, pan: pan(), rev: .3 });
    const ember = (g, t) => crackle(g, t, .6, 6, .045);
    const bubble = (g, t) => { const p = pan(); for (let i = 0; i < 3; i++) tone(g, t + i * rnd(.1, .22), { f: rnd(90, 150), f2: rnd(190, 260), glide: .09, len: .14, peak: .06, pan: p, rev: .2 }); };
    const rumble = (g, t) => noise(g, t, { filter: 'lowpass', ff: 190, ff2: 60, len: 3, a: 1, peak: .13, rev: .4 });
    const murmur = (g, t) => { const p = pan(), f = rnd(170, 310); for (let i = 0; i < 5; i++) tone(g, t + i * .16, { type: 'sawtooth', f: f * rnd(.88, 1.15), len: .13, a: .04, peak: .014, filter: 'bandpass', ff: rnd(500, 1100), q: 2, pan: p, rev: .2 }); };
    const handbell = (g, t) => { const p = pan(); [0, .22].forEach(d => bell(g, t + d, 1760, .014, .8, .4, p)); };
    const plop = (g, t) => { const p = pan(); tone(g, t, { f: 260, f2: 620, glide: .07, len: .12, peak: .04, pan: p, rev: .5 }); };
    const twinkle = (g, t) => { const p = pan(); [0, .13, .3].forEach(d => tone(g, t + d, { f: rnd(2200, 4400), len: .5, a: .02, peak: .01, pan: p, rev: .9 })); };
    const whale = (g, t) => tone(g, t, { f: rnd(130, 180), f2: rnd(210, 290), glide: 1.6, len: 2.8, a: .6, peak: .035, vib: .012, vibRate: 4, pan: pan(), rev: .9 });
    const flap = (g, t) => { const p = pan(); for (let i = 0; i < 3; i++) noise(g, t + i * .16, { filter: 'bandpass', ff: 700, q: 1, len: .09, a: .03, peak: .035, pan: p }); };
    AMBIENCE.sk_meadow = { beds: (g, t) => wind(g, t, 560, .07), events: [{ gap: [1.2, 3.6], play: bird }, { gap: [7, 15], play: dove }] };
    AMBIENCE.sk_wood = { beds: (g, t) => { wind(g, t, 440, .08); bed(g, t, { filter: 'bandpass', ff: 2600, q: .5, gain: .006, am: [.13, .8] }); }, events: [{ gap: [2.4, 6], play: bird }, { gap: [1.4, 3.6], play: cricket }, { gap: [8, 16], play: dove }] };
    AMBIENCE.sk_falls = { beds: (g, t) => { bed(g, t, { filter: 'bandpass', ff: 1100, q: .4, gain: .022, am: [.2, .2] }); bed(g, t, { brown: true, filter: 'lowpass', ff: 420, gain: .07, am: [.15, .3] }); }, events: [{ gap: [2, 5], play: plop }, { gap: [3, 8], play: bird }] };
    AMBIENCE.sk_ruin = { beds: (g, t) => { wind(g, t, 380, .11); bed(g, t, { filter: 'bandpass', ff: 760, q: 9, gain: .008, am: [.11, .9], sweep: [.05, 200], rev: .5 }); }, events: [{ gap: [7, 15], play: chime([62, 65, 69, 74], .014) }, { gap: [6, 13], play: gust }] };
    AMBIENCE.sk_high = { beds: (g, t) => { wind(g, t, 620, .14); }, events: [{ gap: [3, 7], play: gust }, { gap: [6, 14], play: flap }] };
    AMBIENCE.sk_snow = { beds: (g, t) => { wind(g, t, 480, .12); bed(g, t, { filter: 'bandpass', ff: 1500, q: 7, gain: .007, am: [.08, .9], sweep: [.06, 400], rev: .4 }); }, events: [{ gap: [5, 11], play: gust }, { gap: [8, 16], play: chime([76, 80, 83, 88], .008) }] };
    AMBIENCE.sk_chime = { beds: (g, t) => { wind(g, t, 520, .05); bed(g, t, { osc: 'sine', f: 164.8, gain: .012, am: [.09, .5] }); bed(g, t, { osc: 'sine', f: 247.6, gain: .008, am: [.07, .6] }); }, events: [{ gap: [2.6, 6], play: chime([76, 80, 82, 83, 88], .016) }] };
    AMBIENCE.sk_market = { beds: (g, t) => { wind(g, t, 460, .05); bed(g, t, { brown: true, filter: 'bandpass', ff: 700, q: .8, gain: .04, am: [.7, .4] }); }, events: [{ gap: [.9, 2.4], play: murmur }, { gap: [4, 9], play: handbell }, { gap: [4, 9], play: bird }] };
    AMBIENCE.sk_ember = { beds: (g, t) => { bed(g, t, { brown: true, filter: 'lowpass', ff: 170, gain: .13, am: [.12, .4] }); wind(g, t, 340, .05); }, events: [{ gap: [.8, 2.4], play: ember }, { gap: [1.8, 4.5], play: bubble }, { gap: [9, 18], play: rumble }] };
    AMBIENCE.sk_dust = { beds: (g, t) => { wind(g, t, 420, .12); bed(g, t, { filter: 'highpass', ff: 3600, gain: .004, am: [.12, .9] }); }, events: [{ gap: [4, 9], play: gust }] };
    AMBIENCE.sk_storm = { beds: (g, t) => { bed(g, t, { filter: 'highpass', ff: 2200, gain: .02, am: [.2, .3] }); bed(g, t, { filter: 'bandpass', ff: 900, q: .4, gain: .014, am: [.13, .4] }); wind(g, t, 380, .14); }, events: [{ gap: [3, 7], play: gust }] };
    AMBIENCE.sk_space = { beds: (g, t) => { bed(g, t, { osc: 'sine', f: 110, gain: .012, am: [.06, .6] }); bed(g, t, { osc: 'sine', f: 165.3, gain: .007, am: [.045, .7] }); wind(g, t, 260, .05); }, events: [{ gap: [2, 5], play: twinkle }, { gap: [12, 24], play: whale }] };
    AMBIENCE.sk_cave = { beds: (g, t) => { bed(g, t, { brown: true, filter: 'lowpass', ff: 220, gain: .055, am: [.07, .5] }); }, events: [{ gap: [.9, 3], play: drip }, { gap: [6, 13], play: chime([69, 73, 76, 81], .011) }] };
    AMBIENCE.sk_deep = { beds: (g, t) => { bed(g, t, { brown: true, filter: 'lowpass', ff: 150, gain: .07, am: [.08, .5] }); bed(g, t, { osc: 'sine', f: 55, gain: .014, am: [.05, .6] }); }, events: [{ gap: [2, 5], play: bubble }, { gap: [7, 14], play: rumble }, { gap: [3, 8], play: drip }, { gap: [1.5, 4], play: ember }] };
  });

  const FALLBACK = { sk_right: 'playCorrect', sk_gate: 'playCorrect', sk_check: 'playCorrect', sk_rune: 'playCorrect', sk_ring: 'playCorrect', sk_kill: 'playCorrect', sk_boss_hit: 'playCorrect', sk_shard: 'playCorrect', sk_arrive: 'playCorrect', sk_hint: 'playCorrect', sk_pad: 'playCorrect', sk_lightning: 'playCorrect',
    sk_wrong: 'playWrong', sk_hurt: 'playWrong', sk_fall: 'playWrong', sk_screech: 'playWrong', sk_secret: 'playAchievement', sk_stairs: 'playAchievement', sk_portal: 'playAchievement', sk_quest: 'playAchievement', sk_boss: 'playAchievement', sk_raid: 'playAchievement', sk_hatch: 'playAchievement', sk_hatch_big: 'playAchievement',
    sk_clear: 'playQuestComplete', sk_chest: 'playQuestComplete', sk_finish: 'playQuestComplete' };
  function sfx(name, o) {
    if (ok) RelicAudio.sfx(name, o);
    else if (FALLBACK[name] && typeof SoundManager !== 'undefined') SoundManager[FALLBACK[name]]();
  }

  // ---- what plays: a special (boss / race / meteor) wins over the island's own track ----
  let isle = null, special = null, live = false;
  const SPECIAL = { boss: 'sky_boss', race: 'sky_race', meteor: 'sky_meteor', raid: 'sky_race' };
  function apply() {
    if (!live) return;
    const d = TYPE[isle && isle.type] || TYPE.grass, tr = SPECIAL[special] || d[0];
    if (typeof MusicManager !== 'undefined' && MusicManager.current() !== tr) MusicManager.play(tr);
    if (ok) RelicAudio.ambience(d[1]);
  }
  function region(i) { isle = i; live = true; apply(); }
  function mode(m) { if (special === m) return; special = m || null; apply(); }
  function quiet() { live = false; if (ok) RelicAudio.ambience(null); }
  function resume() { if (isle) { live = true; apply(); } }

  // ---- movement and world events (sky.js emitFx) ----
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  function onFx(name, d) {
    switch (name) {
      case 'start': sfx('sk_start'); break;
      case 'jump': sfx('sk_jump'); break;
      case 'airjump': sfx('sk_air', { pitch: ((d && d.n) || 1) * 2 - 2 }); break;
      case 'land': sfx('sk_land', { vol: Math.min(1, .25 + ((d && d.v) || 0) / 26) }); break;
      case 'pad': sfx('sk_pad'); break;
      case 'dash': sfx('sk_dash'); break;
      case 'hurt': sfx('sk_hurt'); break;
      case 'arrive': sfx('sk_arrive'); break;
      case 'coin': sfx('bell_sk_coin', { pitch: PENTA[Math.min((d && d.combo) || 0, PENTA.length - 1)] - 5, vol: .8 }); break;
      case 'checkpoint': sfx('sk_check'); break;
      case 'gate': sfx(d && d.ok ? 'sk_gate' : 'sk_wrong'); break;
      case 'courseStart': sfx('sk_go'); break;
      case 'courseFinish': sfx('sk_finish'); break;
      case 'hatch': sfx(d && /legendary|epic/.test(d.rarity) ? 'sk_hatch_big' : 'sk_hatch'); break;
      case 'thunder': sfx('sk_thunder', { vol: d && d.vol }); break;
    }
  }
  // footsteps: one per stride, by what is underfoot (`on` = 'isle' | 'seg' bridge | other)
  let stride = 0;
  function walk(dt, m, on) {
    if (!m.grounded || !m.moving || m.riding) { stride = .7; return; }
    stride += dt * m.speed / 2.5;
    if (stride < 1) return;
    stride %= 1;
    const d = TYPE[isle && isle.type] || TYPE.grass;
    sfx('sk_st_' + (on === 'isle' ? d[2] : on === 'seg' ? 'wood' : 'stone'), { vol: m.sprint ? .8 : .6, pan: (Math.random() - .5) * .3 });
  }

  return { ok, sfx, region, mode, quiet, resume, onFx, walk, TYPE };
})();
