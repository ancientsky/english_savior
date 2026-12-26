/* ===== Word Boss Tower — audio =====
   Effects, twelve boss voices and twelve rooftop ambiences, added to RelicAudio's rig (js/relic-audio.js
   extend()). Everything is synthesized. The battle music lives in js/music.js (tower_* tracks).
   TowerAudio.sfx() falls back to the site-wide SoundManager when the rig is missing.
*/
const TowerAudio = (() => {
  const ok = typeof RelicAudio !== 'undefined' && !!RelicAudio.extend;
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  // boss index → voice
  const VOICES = ['slime', 'zombie', 'bones', 'spider', 'boar', 'witch', 'deep', 'blaze', 'ghost', 'wither', 'dragon', 'demon'];
  const rnd = (a, b) => a + Math.random() * (b - a);

  if (ok) RelicAudio.extend(({ SFX, AMBIENCE, hz, tone, noise, fm, bell, thump, taiko, whoosh, riser, cymbal, subSwell, choir, brassHit, pluck, flute, crackle, grind, sparkle, horn, splash, knock, bed }) => {
    const growl = (g, t, o) => { [1, 1.06, 1.5].forEach((k, i) => tone(g, t, { type: 'sawtooth', f: o.f * k, f2: o.f * k * (o.fall || .6), len: o.len, a: o.a || .1, hold: o.len * .3, peak: (o.peak || .26) / (1 + i * .4), filter: 'bandpass', ff: (o.ff || 420) * (1 + i * .5), ff2: (o.ff || 420) * .5, q: 1.2, vib: o.vib || .09, vibRate: (o.rate || 23) + i * 5, rev: .5 })); noise(g, t, { filter: 'bandpass', ff: (o.ff || 420) * 2, ff2: o.ff || 420, q: 1.2, len: o.len * .95, a: o.a || .1, peak: o.air || .35, rev: .5 }); };
    Object.assign(SFX, {
      // tuned glass, one step up the scale per orb (name starts with bell_ so the rig does not detune it)
      bell_orb(g, t) { fm(g, t, { f: 523.25, ratio: 2, index: .9, len: .5, peak: .2, rev: .35 }); tone(g, t, { f: 1046.5, len: .22, peak: .07, rev: .3 }); noise(g, t, { filter: 'highpass', ff: 5200, len: .025, peak: .1 }); },
      tw_pop(g, t) { tone(g, t, { f: 420, f2: 1150, glide: .06, len: .1, peak: .2, rev: .2 }); noise(g, t, { filter: 'bandpass', ff: 3400, q: 1.2, len: .07, peak: .2, rev: .25 }); },
      tw_miss(g, t) { tone(g, t, { type: 'triangle', f: 247, f2: 196, len: .2, peak: .22 }); tone(g, t + .14, { type: 'triangle', f: 196, f2: 147, len: .32, peak: .22, rev: .25 }); noise(g, t, { filter: 'lowpass', ff: 700, len: .16, peak: .2 }); },
      tw_cast(g, t) { whoosh(g, t, .36, 500, 5200, .34); tone(g, t, { type: 'sawtooth', f: 220, f2: 880, len: .34, a: .24, peak: .1, filter: 'lowpass', ff: 700, ff2: 5200, rev: .3 }); sparkle(g, t + .06, 79, 4, .06, .05); },
      tw_hit(g, t) { thump(g, t, 88, .7, .3, .25); noise(g, t, { filter: 'bandpass', ff: 2300, ff2: 700, q: .9, len: .15, peak: .5, rev: .25 }); fm(g, t, { f: 392, ratio: 1.5, index: 2, len: .28, peak: .1, rev: .35 }); },
      tw_crit(g, t) { taiko(g, t, .75, 52, .9); noise(g, t, { filter: 'highpass', ff: 3200, ff2: 900, len: .4, peak: .34, rev: .5 }); [0, .035, .07].forEach((d, i) => fm(g, t + d, { f: 660 * (1 + i * .5), ratio: 1.41, index: 3, len: .4, peak: .12, rev: .5 })); cymbal(g, t, .16, 1.1); },
      tw_quest(g, t) { [72, 76, 79, 84].forEach((m, i) => bell(g, t + i * .075, hz(m), .13, .9)); choir(g, t, [60, 67, 72], 1.1, .03, .2); },
      tw_hurt(g, t) { thump(g, t, 58, .8, .42, .3); noise(g, t, { brown: true, filter: 'lowpass', ff: 700, ff2: 120, len: .36, peak: .7 }); tone(g, t, { type: 'square', f: 150, f2: 62, len: .3, peak: .12, filter: 'lowpass', ff: 900 }); },
      tw_warn(g, t) { [0, .2].forEach(d => { tone(g, t + d, { type: 'triangle', f: 98, f2: 92, len: .22, peak: .35, rev: .3 }); tone(g, t + d, { type: 'sawtooth', f: 392, f2: 370, len: .16, peak: .05, filter: 'lowpass', ff: 1400, rev: .4 }); }); },
      tw_climb(g, t) { subSwell(g, t, 1.6, 55, .4, .9); riser(g, t, 1.35, .13); [0, .32, .64, .96].forEach((d, i) => knock(g, t + d, 190 + i * 34, .24, .5)); },
      tw_name(g, t) { taiko(g, t, .62, 55, 1.2); brassHit(g, t, [50, 57, 62], .9, .06); cymbal(g, t, .12, 1.3); },
      tw_fall(g, t) { subSwell(g, t, 1.9, 48, .5, .1); noise(g, t, { filter: 'lowpass', ff: 2800, ff2: 200, len: 1.8, a: .12, peak: .42, rev: .6 }); crackle(g, t + .1, 1.4, 26, .22); taiko(g, t + 1.15, .5, 46, 1.2); [0, .16, .32, .48, .7].forEach((d, i) => bell(g, t + 1.2 + d, hz([67, 72, 76, 79, 84][i]), .1, 1.2)); },
      tw_win(g, t) { [[0, [60, 64, 67]], [.16, [60, 64, 67]], [.32, [65, 69, 72]], [.56, [67, 72, 76]]].forEach(([d, c], i) => brassHit(g, t + d, c, i === 3 ? 1.5 : .16, .06)); taiko(g, t + .56, .6); cymbal(g, t + .56, .2, 1.8); sparkle(g, t + .7, 84, 8, .07, .06); },
      tw_lose(g, t) { [[0, 57], [.34, 55], [.68, 53], [1.1, 45]].forEach(([d, m]) => horn(g, t + d, m, d > 1 ? 1.5 : .5, .1)); taiko(g, t + 1.1, .4, 44, 1.5); },

      tw_v_slime(g, t) { [0, .13, .3].forEach((d, i) => { tone(g, t + d, { f: 130 + i * 40, f2: 420 - i * 60, glide: .12, len: .24, peak: .36, rev: .25 }); noise(g, t + d, { filter: 'bandpass', ff: 700, ff2: 1900, q: 3, len: .16, peak: .4, rev: .2 }); }); tone(g, t + .45, { f: 240, f2: 70, len: .5, peak: .3, vib: .1, vibRate: 9, rev: .3 }); },
      tw_v_zombie(g, t) { growl(g, t, { f: 82, fall: .72, len: 1.3, a: .25, ff: 520, rate: 11, vib: .05, peak: .3, air: .2 }); },
      tw_v_bones(g, t) { for (let i = 0; i < 9; i++) knock(g, t + i * .065 + rnd(0, .02), rnd(520, 980), .3, .35, rnd(-.5, .5)); tone(g, t + .5, { type: 'sawtooth', f: 180, f2: 120, len: .7, a: .1, peak: .12, filter: 'bandpass', ff: 1100, q: 3, vib: .05, vibRate: 17, rev: .5 }); },
      tw_v_spider(g, t) { noise(g, t, { filter: 'bandpass', ff: 6200, ff2: 2600, q: 1.4, len: 1.1, a: .14, peak: .5, rev: .35 }); for (let i = 0; i < 14; i++) knock(g, t + .25 + i * .045, 1500 + (i % 3) * 260, .12, .25, i % 2 ? .4 : -.4); growl(g, t + .1, { f: 150, len: .8, ff: 900, rate: 33, peak: .12, air: .1 }); },
      tw_v_boar(g, t) { [0, .28].forEach((d, i) => growl(g, t + d, { f: 105 + i * 22, fall: 1.5 - i * .9, len: .42 + i * .4, a: .04, ff: 650, rate: 31, vib: .16, peak: .3, air: .45 })); thump(g, t + .7, 62, .55, .3); },
      tw_v_witch(g, t) { [0, .15, .3, .45, .6, .75].forEach((d, i) => tone(g, t + d, { type: 'sawtooth', f: 620 - i * 42, f2: 440 - i * 34, len: .13, peak: .5, filter: 'bandpass', ff: 1500, q: 2.4, rev: .5 })); fm(g, t + .9, { f: 311, ratio: 1.41, index: 3, len: .9, peak: .16, rev: .7 }); },
      tw_v_deep(g, t) { subSwell(g, t, 1.6, 49, .55, .3); tone(g, t, { type: 'sine', f: 190, f2: 92, glide: 1.1, len: 1.4, a: .2, peak: .3, vib: .05, vibRate: 5, rev: .7 }); for (let i = 0; i < 10; i++) tone(g, t + .2 + i * .1, { f: rnd(260, 520), f2: rnd(700, 1200), glide: .07, len: .09, peak: .1, pan: rnd(-.6, .6), rev: .4 }); },
      tw_v_blaze(g, t) { noise(g, t, { filter: 'bandpass', ff: 500, ff2: 2400, q: .7, len: 1.2, a: .35, peak: .6, rev: .4 }); crackle(g, t, 1.2, 34, .3); growl(g, t + .2, { f: 92, len: .9, ff: 800, rate: 27, peak: .16, air: .1 }); fm(g, t + .1, { f: 146, ratio: 2.76, index: 4, len: .8, peak: .12, rev: .4 }); },
      tw_v_ghost(g, t) { [220, 277, 330].forEach((f, i) => tone(g, t + i * .06, { type: 'triangle', f: f * .8, f2: f, glide: .7, len: 1.5, a: .5, peak: .12, vib: .03, vibRate: 5 + i, rev: .8, pan: i * .5 - .5 })); noise(g, t, { filter: 'bandpass', ff: 900, ff2: 1900, q: 5, len: 1.4, a: .6, peak: .3, rev: .7 }); bell(g, t + .2, 196, .2, 1.6, .7); },
      tw_v_wither(g, t) { [0, .12, .24].forEach((d, i) => growl(g, t + d, { f: 62 + i * 17, len: 1.3, ff: 480 + i * 200, rate: 19 + i * 7, peak: .17, air: .14 })); fm(g, t, { f: 98, ratio: 1.41, index: 6, len: 1.2, peak: .14, rev: .6 }); },
      tw_v_dragon(g, t) { growl(g, t, { f: 78, fall: .55, len: 1.9, a: .16, ff: 620, rate: 25, peak: .34, air: .55 }); tone(g, t + .05, { type: 'sawtooth', f: 330, f2: 140, len: 1.2, a: .1, peak: .09, filter: 'bandpass', ff: 1500, q: 1.5, vib: .1, vibRate: 31, rev: .6 }); subSwell(g, t, 2, 41, .5, .15); },
      tw_v_demon(g, t) { growl(g, t, { f: 52, fall: .8, len: 1.8, a: .12, ff: 360, rate: 17, peak: .36, air: .4 }); taiko(g, t, .6, 48, 1.3); brassHit(g, t + .1, [38, 44, 50], 1.1, .05); },
    });

    // ---- rooftop air. w: wind [centre Hz, gain]; d: drone [Hz, gain]; ev: occasional sounds
    const LEVEL = [1, .5, 1, .55, .8, 1, .55, .45, .45, 1, .55, .8];   // the band leads; heavy realms sit back
    let lv = 1;
    const air = (g, t, o) => bed(g, t, Object.assign(o, { gain: o.gain * lv }));
    const amb = (i, w, d, extra, ev) => { AMBIENCE['tw' + i] = { beds(g, t) { lv = LEVEL[i]; air(g, t, { brown: true, filter: 'bandpass', ff: w[0], q: .8, gain: w[1], am: [.09, .5], sweep: [.06, w[0] * .4], pan: -.2 }); if (d) { air(g, t, { osc: 'sine', f: d[0], gain: d[1], am: [.1, .4] }); air(g, t, { osc: 'sine', f: d[0] * 1.502, gain: d[1] * .5, am: [.073, .6] }); } if (extra) extra(g, t); }, events: ev }; };
    const chirp = (g, t) => { const f = rnd(2300, 3600), n = 2 + (Math.random() * 3 | 0), p = rnd(-.8, .8); for (let i = 0; i < n; i++) tone(g, t + i * .11, { f, f2: f * rnd(1.1, 1.4), len: .08, peak: .02, pan: p, rev: .4 }); };
    const fire = (g, t) => crackle(g, t, .7, 6, .07);
    const thunder = (g, t) => { noise(g, t, { brown: true, filter: 'lowpass', ff: 420, ff2: 70, len: 3, a: .06, peak: .5, rev: .6 }); noise(g, t, { filter: 'bandpass', ff: 1500, ff2: 300, len: .5, peak: .1, rev: .6 }); };
    const lava = (g, t) => air(g, t, { brown: true, filter: 'lowpass', ff: 170, gain: .34, am: [.21, .4] });
    const chime = scale => (g, t) => bell(g, t, hz(scale[Math.random() * scale.length | 0]), .03, 2.4, .8, rnd(-.6, .6));
    amb(0, [520, .16], null, null, [{ gap: [1.4, 4], play: chirp }, { gap: [6, 13], play: chirp }]);
    amb(1, [340, .26], [55, .05], lava, [{ gap: [.8, 2.2], play: fire }, { gap: [9, 17], play: (g, t) => grind(g, t, 1.1, .06) }]);
    amb(2, [760, .26], null, (g, t) => air(g, t, { filter: 'bandpass', ff: 1500, q: 8, gain: .03, am: [.13, .9], sweep: [.05, 420], rev: .5 }), [{ gap: [4, 9], play: chime([79, 84, 86, 91]) }]);
    amb(3, [430, .3], [49, .05], (g, t) => air(g, t, { filter: 'bandpass', ff: 2700, q: .4, gain: .05, am: [.07, .3] }), [{ gap: [5, 12], play: thunder }]);
    amb(4, [300, .12], [58, .04], (g, t) => air(g, t, { osc: 'sine', f: 4630, gain: .005, am: [17, .95], pan: -.5 }), [{ gap: [.7, 2.4], play: (g, t) => tone(g, t, { f: rnd(180, 320), f2: rnd(420, 700), glide: .08, len: .11, peak: .07, pan: rnd(-.7, .7), rev: .3 }) }, { gap: [5, 11], play: (g, t) => growl(g, t, { f: 140, len: .3, ff: 500, rate: 38, peak: .03, air: .01 }) }]);
    amb(5, [390, .3], null, null, [{ gap: [6, 12], play: (g, t) => noise(g, t, { filter: 'highpass', ff: 3800, len: 2, a: .8, peak: .06, pan: rnd(-.7, .7), rev: .25 }) }, { gap: [13, 24], play: (g, t) => flute(g, t, [62, 63, 66, 69][Math.random() * 4 | 0], 2.4, .022) }]);
    amb(6, [190, .4], [73.4, .05], null, [{ gap: [.5, 1.8], play: (g, t) => { const p = rnd(-.7, .7); for (let i = 0; i < 4; i++) tone(g, t + i * rnd(.05, .1), { f: rnd(300, 600), f2: rnd(800, 1300), glide: .06, len: .07, peak: .035, pan: p, rev: .4 }); } }, { gap: [11, 20], play: (g, t) => tone(g, t, { f: 210, f2: 130, glide: 1.6, len: 2.6, a: .5, peak: .05, vib: .03, vibRate: 4, rev: .9 }) }]);
    amb(7, [260, .24], [51.9, .08], (g, t) => air(g, t, { osc: 'triangle', f: 77.8, gain: .025, am: [.17, .8], rev: .5 }), [{ gap: [6, 13], play: (g, t) => noise(g, t, { filter: 'bandpass', ff: 1100, ff2: 2100, q: 6, len: 1.6, a: .7, peak: .09, pan: rnd(-.9, .9), rev: .8 }) }]);
    amb(8, [240, .26], [46.2, .07], lava, [{ gap: [.6, 1.7], play: fire }, { gap: [6, 12], play: (g, t) => tone(g, t, { f: 60, f2: 130, glide: .2, len: .5, peak: .2, rev: .4 }) }]);
    amb(9, [900, .16], null, (g, t) => air(g, t, { filter: 'lowpass', ff: 900, gain: .03, am: [.11, .3], pan: .4 }), [{ gap: [3, 8], play: chime([74, 78, 81, 86]) }, { gap: [4, 10], play: chirp }]);
    amb(10, [330, .28], [55, .06], null, [{ gap: [10, 19], play: (g, t) => tone(g, t, { type: 'triangle', f: 330, f2: 440, glide: .5, len: 2.2, a: .4, peak: .035, vib: .02, vibRate: 5, pan: rnd(-.7, .7), rev: .9 }) }, { gap: [5, 12], play: (g, t) => { for (let i = 0; i < 5; i++) noise(g, t + i * .09, { filter: 'bandpass', ff: 1700, q: 2, len: .06, peak: .05, pan: i * .3 - .6, rev: .4 }); } }]);
    amb(11, [600, .1], [65.4, .04], (g, t) => { air(g, t, { osc: 'triangle', f: 130.8, gain: .012, am: [.09, .7], rev: .7 }); air(g, t, { osc: 'triangle', f: 196, gain: .009, am: [.12, .7], rev: .7 }); }, [{ gap: [5, 10], play: chime([72, 76, 79, 84]) }, { gap: [9, 16], play: (g, t) => choir(g, t, [60, 64, 67], 3.6, .014, 1.4) }]);
  });

  const FALLBACK = { tw_miss: 'playWrong', tw_hurt: 'playWrong', tw_hit: 'playCorrect', tw_crit: 'playCorrect', tw_win: 'playQuestComplete' };
  function sfx(name, o) {
    if (ok) RelicAudio.sfx(name, o);
    else if (FALLBACK[name] && typeof SoundManager !== 'undefined') SoundManager[FALLBACK[name]]();
  }
  return {
    sfx,
    pick: n => sfx('bell_orb', { pitch: PENTA[Math.min(n, PENTA.length) - 1] || 0, vol: .8 }),
    voice: (i, o) => sfx('tw_v_' + VOICES[i % 12], o),
    ambience: i => { if (ok) RelicAudio.ambience(i == null ? null : 'tw' + i); },
    TRACKS: ['tower_wild', 'tower_fury', 'tower_frost', 'tower_fury', 'tower_wild', 'tower_wild', 'tower_frost', 'tower_dark', 'tower_fury', 'tower_frost', 'tower_dark', 'tower_final'],
  };
})();
