/* ===== English Adventure RPG — audio =====
   Effects and ambiences for 英語冒險物語, added to RelicAudio's rig (js/relic-audio.js extend()).
   Everything is synthesized. Chapter music lives in js/music.js (rpg_* tracks); `scene(mood)` maps a
   light from js/rpg-art.js (CH[i].m) to its track and ambience.
   RpgAudio.sfx() falls back to the site-wide SoundManager when the rig is missing.
*/
const RpgAudio = (() => {
  const ok = typeof RelicAudio !== 'undefined' && !!RelicAudio.extend;
  const rnd = (a, b) => a + Math.random() * (b - a);
  // light → [track, ambience]
  const SCENE = {
    day: ['rpg_town', 'meadow'], grove: ['rpg_town', 'forest'], dusk: ['rpg_fest', 'meadow'], candy: ['rpg_town', 'room'], snow: ['rpg_deep', 'snow'],
    clinic: ['rpg_cozy', 'room'], beach: ['rpg_town', 'beach'], hall: ['rpg_cozy', 'room'], show: ['rpg_cozy', 'room'], night: ['rpg_fest', 'night'],
    metro: ['rpg_neon', 'hum'], cyber: ['rpg_neon', 'hum'], sea: ['rpg_deep', 'deep'], space: ['rpg_neon', 'hum'], lava: ['rpg_wild', 'lava'],
    mystic: ['rpg_deep', 'night'], omen: ['rpg_wild', 'lava'],
  };

  if (ok) RelicAudio.extend(({ SFX, AMBIENCE, hz, tone, noise, fm, bell, thump, taiko, whoosh, riser, cymbal, subSwell, choir, brassHit, crackle, grind, sparkle, horn, knock, bed }) => {
    Object.assign(SFX, {
      rp_step(g, t) { noise(g, t, { filter: 'bandpass', ff: rnd(700, 1000), q: 1, len: .06, peak: .14 }); tone(g, t, { f: 150, f2: 95, len: .06, peak: .1 }); },
      rp_bump(g, t) { thump(g, t, 105, .32, .14, .05); noise(g, t, { filter: 'lowpass', ff: 900, len: .07, peak: .2 }); },
      rp_talk(g, t) { tone(g, t, { type: 'triangle', f: 523, f2: 659, glide: .05, len: .1, peak: .13, rev: .2 }); tone(g, t + .07, { type: 'triangle', f: 784, len: .14, peak: .1, rev: .3 }); },
      rp_page(g, t) { noise(g, t, { filter: 'bandpass', ff: 2200, ff2: 4800, q: .8, len: .16, a: .05, peak: .16, rev: .15 }); },
      rp_key(g, t) { [79, 84, 88, 91].forEach((m, i) => bell(g, t + i * .065, hz(m), .13, .8)); sparkle(g, t + .2, 91, 4, .05, .04); },
      rp_door(g, t) { knock(g, t, 620, .3, .3); knock(g, t + .09, 480, .3, .3); grind(g, t + .16, .55, .12); tone(g, t + .18, { type: 'sawtooth', f: 160, f2: 250, len: .45, a: .1, peak: .05, filter: 'bandpass', ff: 900, q: 5, vib: .04, vibRate: 13, rev: .4 }); [72, 76, 79].forEach((m, i) => bell(g, t + .5 + i * .07, hz(m), .09, .8)); },
      rp_locked(g, t) { [0, .1].forEach(d => { knock(g, t + d, 300, .3, .2); noise(g, t + d, { filter: 'bandpass', ff: 2600, q: 4, len: .05, peak: .2 }); }); tone(g, t + .2, { type: 'triangle', f: 196, f2: 165, len: .2, peak: .16 }); },
      rp_gate(g, t) { thump(g, t, 80, .5, .2, .2); grind(g, t + .08, .8, .2); for (let i = 0; i < 7; i++) knock(g, t + .1 + i * .09, 900 + (i % 2) * 240, .12, .3, i % 2 ? .3 : -.3); taiko(g, t + .85, .45, 58, .8); },
      rp_portal(g, t) { whoosh(g, t, .55, 400, 4200, .3); tone(g, t, { f: 260, f2: 1040, glide: .4, len: .5, a: .08, peak: .26, vib: .04, vibRate: 11, rev: .6 }); sparkle(g, t + .3, 84, 6, .05, .05); },
      rp_chest(g, t) { knock(g, t, 420, .3, .2); grind(g, t + .05, .22, .08); [[.22, 67], [.32, 72], [.42, 76], [.54, 79]].forEach(([d, m]) => bell(g, t + d, hz(m), .14, 1.1)); sparkle(g, t + .6, 86, 7, .06, .05); },
      rp_crack(g, t) { taiko(g, t, .6, 62, .7); crackle(g, t, .6, 26, .3); noise(g, t, { filter: 'lowpass', ff: 3000, ff2: 260, len: .55, peak: .45, rev: .4 }); },
      rp_right(g, t) { [72, 76, 79, 84].forEach((m, i) => fm(g, t + i * .06, { f: hz(m), ratio: 2, index: .8, len: .42, peak: .15, rev: .35 })); },
      rp_wrong(g, t) { tone(g, t, { type: 'triangle', f: 247, f2: 208, len: .2, peak: .2 }); tone(g, t + .15, { type: 'triangle', f: 196, f2: 156, len: .3, peak: .2, rev: .25 }); },
      rp_smite(g, t) { whoosh(g, t, .16, 700, 4800, .26); thump(g, t + .1, 84, .55, .25, .25); [67, 72, 76, 79].forEach((m, i) => fm(g, t + .1 + i * .05, { f: hz(m), ratio: 2, index: 1.4, len: .5, peak: .13, rev: .4 })); },
      rp_free(g, t) { choir(g, t, [60, 64, 67], 1.1, .03, .15); [67, 72, 74, 79, 84].forEach((m, i) => bell(g, t + i * .08, hz(m), .11, 1.3)); sparkle(g, t + .4, 88, 8, .06, .05); },
      rp_ready(g, t) { taiko(g, t, .6, 52, 1.1); taiko(g, t + .3, .7, 48, 1.4); brassHit(g, t + .3, [48, 55, 60], 1.1, .055); cymbal(g, t + .3, .12, 1.4); },
      rp_boss(g, t) { subSwell(g, t, 1.2, 50, .5, .5); riser(g, t, .5, .1); taiko(g, t + .5, .7, 48, 1.3); brassHit(g, t + .5, [48, 51, 55], 1, .06); },
      rp_clear(g, t) { [[0, [60, 64, 67]], [.18, [60, 64, 67]], [.36, [65, 69, 72]], [.62, [67, 72, 76]]].forEach(([d, c], i) => brassHit(g, t + d, c, i === 3 ? 1.5 : .17, .055)); taiko(g, t + .62, .55); cymbal(g, t + .62, .18, 1.8); sparkle(g, t + .8, 84, 9, .07, .06); },
    });

    const air = (g, t, ff, gain, o) => bed(g, t, Object.assign({ brown: true, filter: 'bandpass', ff, q: .8, gain, am: [.09, .5], sweep: [.06, ff * .4] }, o));
    const chirp = (g, t) => { const f = rnd(2300, 3600), n = 2 + (Math.random() * 3 | 0), p = rnd(-.8, .8); for (let i = 0; i < n; i++) tone(g, t + i * .11, { f, f2: f * rnd(1.1, 1.4), len: .08, peak: .02, pan: p, rev: .4 }); };
    const cricket = (g, t) => { const f = rnd(4200, 4800), p = rnd(-.8, .8); for (let i = 0; i < 5; i++) tone(g, t + i * .05, { f, len: .035, peak: .012, pan: p }); };
    const bub = (g, t) => { const p = rnd(-.7, .7); for (let i = 0; i < 4; i++) tone(g, t + i * rnd(.05, .1), { f: rnd(300, 600), f2: rnd(800, 1300), glide: .06, len: .07, peak: .035, pan: p, rev: .4 }); };
    const chime = s => (g, t) => bell(g, t, hz(s[Math.random() * s.length | 0]), .028, 2.4, .8, rnd(-.6, .6));
    const A = (id, beds, events) => { AMBIENCE['rp_' + id] = { beds, events }; };
    A('meadow', (g, t) => air(g, t, 520, .12), [{ gap: [1.6, 4.5], play: chirp }, { gap: [6, 13], play: chirp }]);
    A('forest', (g, t) => air(g, t, 620, .16), [{ gap: [1, 3], play: chirp }, { gap: [8, 15], play: (g, t) => { for (let i = 0; i < 5; i++) knock(g, t + i * .08, 760, .05, .4, .5); } }]);
    A('room', (g, t) => air(g, t, 260, .1), [{ gap: [7, 15], play: chime([72, 76, 79, 84]) }]);
    A('snow', (g, t) => air(g, t, 780, .2, { filter: 'bandpass', q: 2 }), [{ gap: [4, 9], play: chime([79, 84, 86, 91]) }]);
    A('beach', (g, t) => bed(g, t, { brown: true, filter: 'lowpass', ff: 900, gain: .07, am: [.12, .85], sweep: [.12, 500] }), [{ gap: [5, 12], play: (g, t) => { for (let i = 0; i < 3; i++) tone(g, t + i * .24, { type: 'triangle', f: 1500, f2: 1050, glide: .16, len: .2, peak: .018, pan: .5, rev: .5 }); } }]);
    A('night', (g, t) => air(g, t, 330, .13), [{ gap: [.9, 2.6], play: cricket }, { gap: [9, 17], play: chime([69, 74, 76, 81]) }]);
    A('hum', (g, t) => { air(g, t, 300, .1); bed(g, t, { osc: 'sine', f: 110, gain: .012, am: [.1, .4] }); bed(g, t, { osc: 'sine', f: 165, gain: .007, am: [.07, .6] }); }, [{ gap: [3, 8], play: (g, t) => { const f = rnd(1400, 2400); [0, .09].forEach((d, i) => tone(g, t + d, { f: f * (1 + i * .5), len: .05, peak: .014, pan: rnd(-.7, .7), rev: .5 })); } }]);
    A('deep', (g, t) => { air(g, t, 190, .11); bed(g, t, { osc: 'sine', f: 82.4, gain: .03, am: [.08, .5] }); }, [{ gap: [.8, 2.6], play: bub }, { gap: [11, 20], play: (g, t) => tone(g, t, { f: 230, f2: 150, glide: 1.6, len: 2.6, a: .5, peak: .04, vib: .03, vibRate: 4, rev: .9 }) }]);
    A('lava', (g, t) => { air(g, t, 300, .1); bed(g, t, { brown: true, filter: 'lowpass', ff: 170, gain: .11, am: [.21, .4] }); }, [{ gap: [.8, 2.4], play: (g, t) => crackle(g, t, .7, 6, .06) }, { gap: [12, 22], play: (g, t) => subSwell(g, t, 2.4, 44, .16, .6) }]);
  });

  const FALLBACK = { rp_right: 'playCorrect', rp_smite: 'playCorrect', rp_wrong: 'playWrong', rp_key: 'playCorrect', rp_crack: 'playCorrect', rp_door: 'playAchievement', rp_gate: 'playAchievement', rp_portal: 'playAchievement', rp_chest: 'playQuestComplete', rp_clear: 'playQuestComplete' };
  const music = id => { if (typeof MusicManager !== 'undefined' && MusicManager.current() !== id) MusicManager.play(id); };
  return {
    sfx(name, o) { if (ok) RelicAudio.sfx(name, o); else if (FALLBACK[name] && typeof SoundManager !== 'undefined') SoundManager[FALLBACK[name]](); },
    scene(mood) { const s = SCENE[mood] || SCENE.day; music(s[0]); if (ok) RelicAudio.ambience('rp_' + s[1]); },
    music,
    quiet() { if (ok) RelicAudio.ambience(null); },
    SCENE,
  };
})();
