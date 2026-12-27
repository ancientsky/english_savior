/* ===== Arcade audio — sound for the smaller games =====
   單字彈弓 sg_, 拼字跑酷 sp_, 單字魔法師 wz_, 英語節奏星 rh_, 魔法聽力 ls_, 打工大亂鬥 od_, 糖果 cd_, 工地 bd_, 寵物島 pt_, 打字防衛戰 tp_,
   打字訓練營 tu_, 鍊金術 al_, 合成工坊 mc_, 文法跑酷 rb_, 影片教室 yt_, 咒語學院 sk_: effects and ambiences for
   RelicAudio's rig (js/relic-audio.js extend()), everything synthesized, and which track plays where (SCENE).
     ArcadeAudio.sfx(name, { vol, pitch, pan }) · scene(key)  music + ambience · ambience(id|null) · quiet()
   Nothing here plays under a spoken English line for longer than a short tail. Falls back to the site-wide
   SoundManager when the rig is missing.
*/
const ArcadeAudio = (() => {
  const ok = typeof RelicAudio !== 'undefined' && !!RelicAudio.extend;
  const rnd = (a, b) => a + Math.random() * (b - a);
  // where → [track, ambience]
  const SCENE = {
    sg0: ['sg_meadow', 'ar_meadow'], sg1: ['sg_desert', 'ar_wind'], sg2: ['sg_snow', 'ar_snow'], sg3: ['sg_sunset', 'ar_sea'],
    sp0: ['sp_run', 'ar_meadow'], sp1: ['sp_run2', 'ar_wind'], sp2: ['sp_run', 'ar_snow'], sp3: ['sp_run2', 'ar_lava'],
    wz1: ['wz_forest', 'ar_meadow'], wz2: ['wz_cave', 'ar_cave'], wz3: ['wz_castle', 'ar_torch'], wz4: ['wz_sky', 'ar_wind'], wz5: ['wz_lab', 'ar_lab'],
    cd_orchard: ['cd_orchard', 'ar_meadow'], cd_bakery: ['cd_bakery', 'ar_town'], cd_candyland: ['cd_candyland', 'ar_magic'], cd_seaside: ['cd_seaside', 'ar_sea'], cd_market: ['cd_market', 'ar_street'],
    bd_park: ['bd_site', 'ar_meadow'], bd_city: ['bd_site', 'ar_town'], bd_peak: ['bd_site', 'ar_wind'], bd_grove: ['bd_sand', 'ar_meadow'], bd_snow: ['bd_site', 'ar_snow'], bd_sea: ['bd_sea', 'ar_sea'],
    bd_desert: ['bd_sand', 'ar_wind'], bd_dusk: ['bd_sand', 'ar_town'], bd_jungle: ['bd_sand', 'ar_meadow'], bd_sakura: ['bd_east', 'ar_meadow'], bd_night: ['bd_east', 'ar_town'],
    ls: ['ls_class', 'ar_magic'], rh: ['rh_lobby', null],
    court: ['od_court', 'ar_shop'], night: ['od_night', 'ar_street'], mall: ['od_mall', 'ar_shop'], world: ['od_world', 'ar_street'], chef: ['od_chef', 'ar_dine'],
    pt_home: ['pt_island', 'ar_sea'], pt_wild: ['pt_wild', 'ar_meadow'], pt_battle: ['pt_battle', 'ar_wind'], pt_gym: ['pt_gym', 'ar_torch'],
    tp_rest: ['tp_watch', 'ar_wind'], tp_easy: ['tp_field', 'ar_meadow'], tp_medium: ['tp_field', 'ar_wind'], tp_hard: ['tp_storm', 'ar_torch'], tp_boss: ['tp_boss', 'ar_torch'],
    tu_camp: ['tu_camp', 'ar_torch'], tu_wood: ['tu_hike', 'ar_meadow'], tu_lake: ['tu_hike', 'ar_sea'], tu_peak: ['tu_peak', 'ar_wind'],
    al_lab: ['al_lab', 'ar_lab'], al_brew: ['al_brew', 'ar_lab'], mc_easy: ['mc_quarry', 'ar_meadow'], mc_medium: ['mc_mine', 'ar_torch'], mc_hard: ['mc_deep', 'ar_cave'],
    rb_meadow: ['rb_run', 'ar_meadow'], rb_desert: ['rb_heat', 'ar_wind'], rb_ice: ['rb_run', 'ar_snow'], rb_volcano: ['rb_heat', 'ar_lava'], rb_space: ['rb_space', null],
    yt_show: ['yt_show', null], yt_calm: ['yt_calm', null],
    sk_lobby: ['sk_lobby', 'ar_magic'], sk_easy: ['sk_yard', 'ar_meadow'], sk_medium: ['sk_library', 'ar_torch'], sk_hard: ['sk_night', 'ar_wind'],
    errand: ['od_town', 'ar_town'], outing: ['od_lobby', 'ar_hall'], fitting: ['od_town', 'ar_shop'], waiting: ['od_lobby', 'ar_hall'],
  };

  if (ok) RelicAudio.extend(({ SFX, AMBIENCE, hz, tone, noise, fm, bell, thump, taiko, whoosh, riser, cymbal, choir, brassHit, crackle, grind, sparkle, subSwell, horn, pluck, knock, bed }) => {
    const wood = (g, t, f, p) => { knock(g, t, f, p, .2); noise(g, t, { filter: 'bandpass', ff: f * 4, q: 1.2, len: .07, peak: p * .7, rev: .2 }); };
    const boom = (g, t, v) => { thump(g, t, 70, .5 * v, .5, .3); noise(g, t, { filter: 'lowpass', ff: 1600, ff2: 120, len: .7, peak: .42 * v, rev: .4 }); crackle(g, t + .05, .4, 9, .16 * v); };
    const chirp = (g, t, f, p) => { tone(g, t, { f, f2: f * 1.5, len: .07, peak: p }); tone(g, t + .08, { f: f * 1.35, f2: f * .95, len: .09, peak: p }); };
    const glass = (g, t, p) => { for (let i = 0; i < 6; i++) bell(g, t + i * .025 + Math.random() * .02, rnd(2200, 5200), p, .35, .3, rnd(-.4, .4)); noise(g, t, { filter: 'highpass', ff: 5000, len: .12, peak: p * 1.6 }); };
    const ding = (g, t, m, p, len) => fm(g, t, { f: hz(m), ratio: 2, index: .8, len: len || .4, peak: p, rev: .3 });
    const arp = (g, t, ms, d, p, len) => ms.forEach((m, i) => ding(g, t + i * d, m, p, len));
    const down = (g, t) => { tone(g, t, { type: 'triangle', f: 262, f2: 220, len: .2, peak: .18 }); tone(g, t + .15, { type: 'triangle', f: 208, f2: 165, len: .3, peak: .18, rev: .25 }); };
    const coin = (g, t, p) => { bell(g, t, 1976, p, .25, .2); bell(g, t + .07, 2637, p, .55, .3); };
    const splash = (g, t, v) => { noise(g, t, { filter: 'bandpass', ff: 900, ff2: 2600, q: .7, len: .45, peak: .3 * v, rev: .35 }); noise(g, t + .06, { filter: 'highpass', ff: 3000, len: .5, a: .05, peak: .1 * v, rev: .4 }); for (let i = 0; i < 4; i++) tone(g, t + .18 + i * .07, { f: rnd(500, 900), f2: rnd(1000, 1500), len: .05, peak: .06 * v, rev: .3 }); };
    const fanfare = (g, t, r) => { [[0, 0], [.13, 4], [.26, 7], [.42, 12]].forEach(([d, s], i) => { brassHit(g, t + d, [r + s, r + s + (i === 3 ? 4 : 0)], i === 3 ? 1.1 : .16, .045); pluck(g, t + d, r + s + 12, .1, .5); }); cymbal(g, t + .42, .07, 1.5); sparkle(g, t + .5, r + 24, 8, .06, .05); };
    const womp = (g, t, r) => [0, -1, -2, -5].forEach((s, i) => horn(g, t + i * .24, r + s, i === 3 ? 1 : .24, .08));

    Object.assign(SFX, {
      // slingshot
      sg_pull(g, t) { tone(g, t, { type: 'sawtooth', f: 90, f2: 170, len: .22, peak: .09, filter: 'bandpass', ff: 700, q: 5 }); wood(g, t + .02, 240, .06); },
      sg_launch(g, t) { tone(g, t, { type: 'triangle', f: 210, f2: 95, len: .28, vib: .12, vibRate: 32, peak: .22 }); whoosh(g, t + .02, .34, 500, 2800, .22); chirp(g, t + .1, 1500, .07); },
      sg_right(g, t) { wood(g, t, 150, .34); wood(g, t + .05, 230, .26); crackle(g, t, .25, 8, .16); arp(g, t + .06, [67, 71, 74, 79], .07, .13); },
      sg_wrong(g, t) { wood(g, t, 120, .34); wood(g, t + .05, 90, .22); down(g, t + .08); },
      sg_ice(g, t) { glass(g, t, .09); thump(g, t, 180, .16, .12); },
      sg_stone(g, t) { thump(g, t, 95, .4, .25); grind(g, t, .3, .16); crackle(g, t + .02, .3, 8, .18); },
      sg_boom(g, t) { boom(g, t, 1.05); },
      sg_pop(g, t) { noise(g, t, { filter: 'bandpass', ff: 1800, q: .8, len: .05, peak: .34 }); tone(g, t, { f: 900, f2: 240, len: .07, peak: .2 }); coin(g, t + .1, .1); },
      sg_dash(g, t) { whoosh(g, t, .3, 900, 5200, .3); tone(g, t, { type: 'sawtooth', f: 260, f2: 1100, len: .22, peak: .06, filter: 'lowpass', ff: 2600 }); },
      sg_split(g, t) { [0, .06, .12].forEach((d, i) => chirp(g, t + d, 1200 + i * 260, .08)); whoosh(g, t, .25, 700, 2600, .12); },
      sg_bounce(g, t) { thump(g, t, 130, .16, .1); noise(g, t, { filter: 'lowpass', ff: 700, len: .06, peak: .12 }); },
      // runner
      sp_jump(g, t) { tone(g, t, { type: 'triangle', f: 300, f2: 620, len: .14, peak: .16 }); whoosh(g, t, .16, 600, 1800, .08); },
      sp_jump2(g, t) { tone(g, t, { type: 'triangle', f: 460, f2: 940, len: .14, peak: .15 }); whoosh(g, t, .18, 900, 3000, .1); sparkle(g, t + .03, 84, 4, .03, .04); },
      sp_land(g, t) { thump(g, t, 110, .15, .09); noise(g, t, { filter: 'lowpass', ff: 800, len: .06, peak: .1 }); },
      sp_letter(g, t) { ding(g, t, 72, .17, .3); ding(g, t + .06, 79, .13, .4); wood(g, t, 420, .07); },
      sp_hurt(g, t) { thump(g, t, 90, .34, .22); wood(g, t, 130, .24); down(g, t + .05); },
      sp_shield(g, t) { bell(g, t, 880, .13, .9, .5); bell(g, t, 1318, .09, .9, .5); whoosh(g, t, .3, 2400, 700, .12); },
      sp_word(g, t) { arp(g, t, [72, 76, 79, 84], .07, .14); cymbal(g, t + .2, .05, 1); sparkle(g, t + .25, 84, 6, .05, .05); },
      sp_gem(g, t) { coin(g, t, .11); },
      sp_power(g, t) { riser(g, t, .4, .07); arp(g, t + .05, [67, 72, 76, 79, 84], .055, .11); },
      sp_whoosh(g, t) { whoosh(g, t, .9, 300, 2200, .16); choir(g, t, [64, 71, 76], 1.1, .025, .3); },
      sp_slide(g, t) { noise(g, t, { filter: 'bandpass', ff: 1300, ff2: 500, q: 1, len: .2, peak: .12 }); },
      // word wizard
      wz_cast(g, t) { riser(g, t, .35, .08); sparkle(g, t + .05, 76, 8, .04, .07); fm(g, t + .3, { f: 784, ratio: 3, index: 1.2, len: .7, peak: .13, rev: .6 }); choir(g, t + .1, [64, 71, 76], .9, .024, .15); },
      wz_drop(g, t) { whoosh(g, t, .25, 1800, 500, .1); },
      wz_thud(g, t) { thump(g, t, 85, .34, .25); wood(g, t, 120, .2); },
      wz_splash(g, t) { splash(g, t, 1); },
      wz_fire(g, t) { whoosh(g, t, .5, 300, 2400, .24); crackle(g, t + .1, .7, 16, .14); },
      wz_ice(g, t) { [84, 91, 96, 88].forEach((m, i) => bell(g, t + i * .06, hz(m), .09, 1)); noise(g, t, { filter: 'highpass', ff: 5000, len: .7, a: .15, peak: .08, rev: .5 }); },
      wz_light(g, t) { choir(g, t, [67, 74, 79], 1.3, .035, .2); sparkle(g, t + .1, 79, 9, .06, .06); },
      wz_clear(g, t) { arp(g, t, [69, 73, 76, 81], .08, .14, .5); },
      wz_chain(g, t) { arp(g, t, [74, 78, 81, 86, 90], .06, .12, .5); sparkle(g, t + .2, 86, 8, .05, .06); },
      wz_wrong(g, t) { down(g, t); noise(g, t, { filter: 'lowpass', ff: 900, ff2: 200, len: .3, peak: .1 }); },
      wz_step(g, t) { noise(g, t, { filter: 'lowpass', ff: rnd(420, 700), len: .06, peak: .11 }); },
      wz_out(g, t) { womp(g, t, 52); },
      // rhythm
      rh_cheer(g, t) { noise(g, t, { filter: 'bandpass', ff: 1300, q: .5, len: 1.5, a: .2, peak: .12, rev: .5 }); for (let i = 0; i < 9; i++) noise(g, t + .1 + i * .11 + Math.random() * .05, { filter: 'bandpass', ff: rnd(1400, 2400), q: 1, len: .03, peak: .09, pan: rnd(-.7, .7), rev: .3 }); tone(g, t + .15, { f: 1500, f2: 2400, len: .25, a: .04, peak: .025, rev: .4 }); },
      rh_fail(g, t) { womp(g, t, 48); noise(g, t, { filter: 'lowpass', ff: 1500, ff2: 120, len: 1, peak: .14 }); },
      // listening
      ls_deal(g, t) { for (let i = 0; i < 3; i++) { noise(g, t + i * .13, { filter: 'bandpass', ff: 2400, ff2: 900, q: 1, len: .1, peak: .15, pan: (i - 1) * .4 }); knock(g, t + .05 + i * .13, 520, .07, .15, (i - 1) * .4); } },
      ls_right(g, t) { arp(g, t, [67, 74, 79, 83], .07, .14, .5); sparkle(g, t + .2, 83, 7, .05, .05); },
      ls_magic(g, t) { sparkle(g, t, 79, 5, .05, .045); },
      // order
      od_door(g, t) { bell(g, t, 1568, .1, .9, .4); bell(g, t + .16, 1244, .1, 1.2, .4); },
      od_item(g, t) { knock(g, t, 420, .16, .12); ding(g, t + .02, 79, .07, .16); },
      od_take(g, t) { knock(g, t, 260, .14, .12); },
      od_mod(g, t) { ding(g, t, 84, .06, .14); noise(g, t, { filter: 'highpass', ff: 4000, len: .03, peak: .06 }); },
      od_serve(g, t) { bell(g, t, 2093, .16, 1.1, .3); knock(g, t, 900, .1, .1); },
      od_right(g, t) { bell(g, t, 2093, .12, .9, .3); arp(g, t + .1, [72, 76, 79, 84], .07, .12); coin(g, t + .42, .1); },
      od_wrong(g, t) { down(g, t + .05); knock(g, t, 180, .16); },
      // match-3
      cd_pick(g, t) { tone(g, t, { f: 620, f2: 820, len: .05, peak: .1 }); knock(g, t, 700, .06, .06); },
      cd_swap(g, t) { whoosh(g, t, .14, 900, 2200, .1); ding(g, t + .02, 76, .07, .14); },
      cd_no(g, t) { tone(g, t, { type: 'triangle', f: 240, f2: 180, len: .11, peak: .15 }); tone(g, t + .12, { type: 'triangle', f: 200, f2: 150, len: .14, peak: .14 }); },
      cd_pop(g, t) { [72, 76, 79].forEach((m, i) => { tone(g, t + i * .035, { f: hz(m) * .7, f2: hz(m) * 1.5, len: .06, peak: .13 }); ding(g, t + i * .035 + .02, m, .1, .3); }); noise(g, t, { filter: 'bandpass', ff: 2400, q: 1, len: .05, peak: .14 }); },
      cd_land(g, t) { for (let i = 0; i < 4; i++) knock(g, t + .13 + i * .032, rnd(380, 620), .055, .05); },
      cd_deal(g, t) { for (let i = 0; i < 14; i++) knock(g, t + .1 + i * .045, 340 + i * 26, .06, .06, rnd(-.6, .6)); whoosh(g, t, .5, 1800, 500, .1); sparkle(g, t + .3, 79, 6, .05, .04); },
      cd_born(g, t) { arp(g, t, [76, 79, 84, 88], .055, .12, .4); sparkle(g, t + .15, 88, 6, .04, .045); },
      cd_super(g, t) { riser(g, t, .5, .08); choir(g, t + .1, [67, 72, 76], 1.2, .035, .2); arp(g, t + .35, [72, 76, 79, 84, 88], .06, .13, .6); },
      cd_stripe(g, t) { whoosh(g, t, .4, 500, 5200, .3); tone(g, t, { type: 'sawtooth', f: 300, f2: 1700, len: .3, peak: .06, filter: 'lowpass', ff: 3200 }); arp(g, t + .1, [79, 84, 91], .05, .09); },
      cd_wrap(g, t) { boom(g, t, .95); sparkle(g, t + .15, 79, 8, .05, .05); },
      cd_rainbow(g, t) { arp(g, t, [72, 74, 76, 79, 81, 84, 86, 88], .05, .1, .5); for (let i = 0; i < 6; i++) tone(g, t + .1 + i * .06, { type: 'sawtooth', f: rnd(900, 1900), f2: rnd(300, 600), len: .07, peak: .04, filter: 'bandpass', ff: 1800, q: 2 }); choir(g, t, [64, 71, 76], .9, .03, .15); },
      cd_fish(g, t) { splash(g, t, .7); for (let i = 0; i < 3; i++) tone(g, t + .1 + i * .11, { f: 420 + i * 90, f2: 860 + i * 130, len: .1, peak: .1, rev: .3 }); },
      cd_nova(g, t) { boom(g, t + .08, 1.15); cymbal(g, t + .08, .09, 1.6); choir(g, t, [60, 67, 72, 76], 1.5, .045, .1); sparkle(g, t + .3, 84, 12, .05, .06); },
      cd_shuffle(g, t) { for (let i = 0; i < 10; i++) knock(g, t + i * .04, rnd(420, 800), .07, .06, rnd(-.6, .6)); whoosh(g, t, .45, 600, 2600, .14); },
      // building site: short and low under the English line that follows a right answer
      bd_place(g, t) { knock(g, t, 330, .2, .1); noise(g, t, { filter: 'bandpass', ff: 1500, q: 1.2, len: .05, peak: .12 }); ding(g, t + .02, 76, .05, .14); },
      bd_back(g, t) { knock(g, t, 230, .13, .1); whoosh(g, t, .1, 1600, 700, .06); },
      bd_right(g, t) { arp(g, t, [67, 71, 74, 79], .07, .13, .45); },
      bd_wrong(g, t) { wood(g, t, 150, .2); wood(g, t + .11, 118, .16); down(g, t + .1); },
      bd_crane(g, t) { tone(g, t + .3, { type: 'sawtooth', f: 74, f2: 110, len: .8, a: .15, peak: .05, filter: 'lowpass', ff: 520 }); for (let i = 0; i < 7; i++) knock(g, t + .35 + i * .11, 900, .02, .03, -.3); },
      bd_land(g, t) { thump(g, t, 74, .3, .17, .15); knock(g, t, 190, .13, .1); noise(g, t, { filter: 'lowpass', ff: 900, ff2: 200, len: .28, peak: .1 }); },
      bd_gold(g, t) { thump(g, t, 80, .26, .2, .15); bell(g, t + .03, 1568, .07, .9, .4); sparkle(g, t + .1, 86, 7, .05, .04); },
      bd_start(g, t) { tone(g, t, { type: 'triangle', f: 587, len: .12, peak: .1, rev: .3 }); tone(g, t + .16, { type: 'triangle', f: 784, len: .22, peak: .1, rev: .3 }); for (let i = 0; i < 4; i++) wood(g, t + .42 + i * .14, 240 + (i % 2) * 60, .13); },
      bd_done(g, t) { fanfare(g, t, 62); },
      bd_pop(g, t) { thump(g, t, 95, .16, .16, .3); crackle(g, t + .06, .4, 9, .05); },
      // pet island
      pt_right(g, t) { arp(g, t, [72, 76, 79], .07, .13, .4); sparkle(g, t + .16, 84, 5, .05, .04); },
      pt_wrong(g, t) { down(g, t); },
      pt_throw(g, t) { whoosh(g, t, .36, 500, 2600, .22); tone(g, t, { type: 'triangle', f: 380, f2: 820, len: .24, peak: .08 }); },
      pt_rustle(g, t) { for (let i = 0; i < 5; i++) noise(g, t + i * .07, { filter: 'bandpass', ff: rnd(2200, 4200), q: 1, len: .08, peak: .13, pan: rnd(-.4, .4) }); chirp(g, t + .4, 1100, .06); },
      pt_free(g, t) { noise(g, t, { filter: 'bandpass', ff: 1800, q: .8, len: .06, peak: .26 }); chirp(g, t + .08, 900, .08); down(g, t + .16); },
      pt_flee(g, t) { for (let i = 0; i < 6; i++) knock(g, t + i * .07, 340 - i * 26, .12 - i * .014, .05); whoosh(g, t + .1, .4, 1800, 500, .12); },
      pt_caught(g, t) { [0, .24, .48].forEach(d => { knock(g, t + d, 300, .16, .08); knock(g, t + d + .09, 260, .1, .06); }); bell(g, t + .74, 1568, .09, .5, .3); fanfare(g, t + .85, 60); },
      pt_atk_grass(g, t) { for (let i = 0; i < 4; i++) noise(g, t + i * .06, { filter: 'bandpass', ff: 1700 + i * 500, q: 1.4, len: .12, peak: .16 }); whoosh(g, t, .3, 700, 3000, .14); thump(g, t + .26, 120, .24, .16); },
      pt_atk_fire(g, t) { whoosh(g, t, .5, 260, 2200, .26); crackle(g, t + .08, .5, 14, .14); thump(g, t + .28, 80, .18, .22); },
      pt_atk_water(g, t) { splash(g, t + .06, .9); tone(g, t, { f: 300, f2: 760, len: .2, peak: .1, rev: .3 }); },
      pt_atk_electric(g, t) { for (let i = 0; i < 6; i++) tone(g, t + i * .045, { type: 'sawtooth', f: rnd(900, 2000), f2: rnd(260, 600), len: .06, peak: .06, filter: 'bandpass', ff: 2400, q: 1 }); noise(g, t, { filter: 'highpass', ff: 3200, len: .3, peak: .1 }); thump(g, t + .24, 100, .24, .14); },
      pt_atk_normal(g, t) { whoosh(g, t, .18, 700, 2400, .16); thump(g, t + .16, 105, .22, .16); noise(g, t + .16, { filter: 'bandpass', ff: 900, q: .8, len: .08, peak: .18 }); },
      pt_down(g, t) { tone(g, t, { type: 'triangle', f: 520, f2: 150, len: .5, peak: .15, rev: .3 }); thump(g, t + .46, 90, .24, .2); },
      // typing defence: a key press is short and dry, the streak climbs a scale
      tp_key(g, t) { knock(g, t, 520, .13, .05); ding(g, t + .004, 76, .075, .14); },
      tp_wrong(g, t) { knock(g, t, 170, .2, .08); tone(g, t, { type: 'triangle', f: 190, f2: 140, len: .13, peak: .12 }); },
      tp_kill(g, t) { tone(g, t, { type: 'sawtooth', f: 1500, f2: 420, len: .14, peak: .06, filter: 'lowpass', ff: 3600 }); boom(g, t + .1, .42); arp(g, t + .12, [79, 84], .06, .1, .3); },
      tp_bosskill(g, t) { boom(g, t, .5); cymbal(g, t + .05, .07, 1.4); arp(g, t + .2, [67, 72, 76, 79, 84], .08, .13, .6); },
      tp_hit(g, t) { boom(g, t, .45); wood(g, t + .04, 110, .14); down(g, t + .2); },
      tp_wave(g, t) { horn(g, t, 55, .3, .05); horn(g, t + .32, 62, .6, .055); taiko(g, t, .13); taiko(g, t + .32, .16); },
      tp_boss(g, t) { [0, .34, .68].forEach((d, i) => taiko(g, t + d, .15 + i * .02)); horn(g, t, 43, 1.3, .05); choir(g, t + .3, [48, 55, 60], 1.4, .04, .2); },
      tp_clear(g, t) { arp(g, t, [67, 72, 76, 79], .08, .13, .5); cymbal(g, t + .26, .045, 1); },
      // typing camp
      tu_hop(g, t) { tone(g, t, { type: 'triangle', f: 330, f2: 560, len: .08, peak: .09 }); ding(g, t + .02, 72, .1, .2); knock(g, t + .09, 330, .09, .05); },
      tu_trip(g, t) { knock(g, t, 180, .13, .09); knock(g, t + .08, 140, .1, .09); tone(g, t, { type: 'triangle', f: 230, f2: 150, len: .16, peak: .11 }); },
      tu_start(g, t) { tone(g, t, { type: 'triangle', f: 1568, vib: .03, vibRate: 26, len: .16, peak: .07, rev: .2 }); tone(g, t + .22, { type: 'triangle', f: 1568, vib: .03, vibRate: 26, len: .32, peak: .075, rev: .3 }); },
      // alchemy
      al_open(g, t) { noise(g, t, { filter: 'bandpass', ff: 1900, ff2: 800, q: 1, len: .16, peak: .14 }); sparkle(g, t + .1, 81, 5, .05, .04); },
      al_drop(g, t) { bell(g, t, 1175, .1, .5, .3); tone(g, t + .06, { f: 420, f2: 900, len: .09, peak: .1, rev: .3 }); },
      al_brew(g, t) { splash(g, t + .2, .55); riser(g, t, .4, .06); arp(g, t + .4, [69, 73, 76, 81], .07, .13, .5); sparkle(g, t + .6, 85, 6, .05, .045); },
      al_fail(g, t) { noise(g, t + .18, { filter: 'lowpass', ff: 1500, ff2: 180, len: .5, peak: .24, rev: .3 }); tone(g, t + .2, { type: 'triangle', f: 230, f2: 110, len: .4, peak: .14 }); for (let i = 0; i < 3; i++) tone(g, t + .3 + i * .1, { f: 360 - i * 50, f2: 620, len: .06, peak: .07, rev: .3 }); },
      // block mine
      mc_dig(g, t) { knock(g, t, 880, .1, .05); thump(g, t + .02, 120, .22, .1); noise(g, t + .02, { filter: 'bandpass', ff: 1100, ff2: 500, q: .8, len: .13, peak: .24 }); crackle(g, t + .06, .2, 6, .1); ding(g, t + .05, 72, .06, .2); },
      mc_clang(g, t) { bell(g, t, 740, .13, .35, .2); bell(g, t, 1110, .07, .28, .2); knock(g, t, 190, .16, .1); down(g, t + .1); },
      mc_craft(g, t) { knock(g, t, 420, .14, .07); knock(g, t + .1, 520, .13, .07); arp(g, t + .2, [67, 74, 79, 83], .07, .13, .5); sparkle(g, t + .45, 86, 6, .05, .045); },
      mc_vein(g, t) { sparkle(g, t + .1, 84, 8, .05, .05); arp(g, t + .5, [79, 83, 86, 91, 95], .07, .1, .7); coin(g, t + .9, .1); },
      // parkour
      rb_leap(g, t) { tone(g, t, { type: 'triangle', f: 280, f2: 700, len: .2, peak: .14 }); whoosh(g, t, .4, 500, 2400, .13); thump(g, t + .6, 115, .2, .1); arp(g, t + .6, [72, 76, 79], .06, .12, .35); },
      rb_fall(g, t) { tone(g, t, { type: 'triangle', f: 640, f2: 130, len: .62, peak: .14, rev: .2 }); thump(g, t + .66, 85, .2, .2); noise(g, t + .66, { filter: 'lowpass', ff: 900, ff2: 200, len: .3, peak: .15 }); },
      rb_world(g, t) { whoosh(g, t, .7, 300, 2600, .16); arp(g, t + .3, [67, 71, 74, 79, 83], .08, .11, .6); },
      // film studio
      yt_right(g, t) { arp(g, t, [72, 76, 79, 84], .06, .12, .4); },
      yt_wrong(g, t) { down(g, t); },
      yt_page(g, t) { knock(g, t + .16, 620, .13, .05); noise(g, t + .16, { filter: 'bandpass', ff: 1800, q: .8, len: .05, peak: .2 }); noise(g, t, { filter: 'bandpass', ff: 2600, ff2: 1000, q: 1, len: .14, peak: .1 }); },
      // spell academy: nothing here is longer than the pause before the next word
      sk_enter(g, t) { thump(g, t, 95, .2, .16); thump(g, t + .2, 85, .22, .18); tone(g, t + .06, { type: 'triangle', f: 150, f2: 110, len: .34, peak: .1, rev: .3 }); },
      sk_cast(g, t) { for (let i = 0; i < 6; i++) ding(g, t + i * .045, 72 + [0, 2, 4, 7, 9, 12][i], .075, .2); whoosh(g, t + .05, .42, 600, 3400, .13); noise(g, t + .46, { filter: 'highpass', ff: 2600, len: .16, peak: .14 }); tone(g, t + .46, { type: 'sawtooth', f: 1700, f2: 240, len: .2, peak: .06, filter: 'lowpass', ff: 4200 }); boom(g, t + .5, .36); arp(g, t + .6, [76, 79, 84], .07, .11, .5); },
      sk_wrong(g, t) { noise(g, t, { filter: 'bandpass', ff: 1600, ff2: 500, q: 1, len: .24, peak: .13 }); down(g, t + .06); },
      sk_hit(g, t) { whoosh(g, t, .2, 900, 300, .13); boom(g, t + .18, .32); down(g, t + .32); },
      sk_block(g, t) { bell(g, t, 880, .12, .9, .4); bell(g, t + .05, 1320, .09, .9, .4); sparkle(g, t + .1, 84, 6, .05, .045); },
      // shared
      ar_win(g, t) { fanfare(g, t, 60); },
      ar_over(g, t) { womp(g, t, 50); },
    });

    const birdie = (g, t) => { const f = rnd(2300, 3600), p = rnd(-.8, .8); for (let i = 0; i < 4; i++) tone(g, t + i * .1, { f, f2: f * rnd(.8, 1.3), len: .07, peak: .016, pan: p, rev: .4 }); };
    const drip = (g, t) => tone(g, t, { f: rnd(900, 1500), f2: rnd(1600, 2300), len: .05, peak: .04, pan: rnd(-.7, .7), rev: .9 });
    const gull = (g, t) => { const p = rnd(-.7, .7); for (let i = 0; i < 3; i++) tone(g, t + i * .28, { type: 'triangle', f: 1300, f2: 850, len: .2, a: .03, peak: .014, pan: p, rev: .5 }); };
    const chime = (g, t) => bell(g, t, hz([79, 81, 84, 86, 91][Math.random() * 5 | 0]), .012, 2.4, .8, rnd(-.6, .6));
    const clink = (g, t) => { const p = rnd(-.7, .7); bell(g, t, rnd(2200, 3400), .014, .3, .4, p); if (Math.random() < .5) bell(g, t + .12, rnd(2200, 3400), .01, .3, .4, p); };
    const sizzle = (g, t) => noise(g, t, { filter: 'highpass', ff: 4200, len: 1.6, a: .3, peak: .016, pan: rnd(-.5, .5) });
    const bubble = (g, t) => { for (let i = 0; i < 4; i++) tone(g, t + i * rnd(.08, .16), { f: rnd(300, 600), f2: rnd(700, 1100), len: .06, peak: .03, pan: rnd(-.6, .6), rev: .3 }); };
    const horn2 = (g, t) => { const p = rnd(-.8, .8); tone(g, t, { type: 'triangle', f: 392, len: .1, peak: .012, pan: p, rev: .5 }); tone(g, t + .15, { type: 'triangle', f: 392, len: .16, peak: .012, pan: p, rev: .5 }); };
    const pa = (g, t) => [76, 72, 79].forEach((m, i) => bell(g, t + i * .32, hz(m), .012, 1.6, .7, -.3));
    const talk = o => (g, t) => { bed(g, t, { brown: true, filter: 'bandpass', ff: o.f || 520, q: .8, gain: o.g || .06, am: [.35, .6], sweep: [.13, 160] }); bed(g, t, { filter: 'bandpass', ff: 1500, q: .7, gain: .005, am: [.5, .5] }); };
    const wind = (ff, gain) => (g, t) => bed(g, t, { brown: true, filter: 'bandpass', ff, q: .7, gain, am: [.1, .6], sweep: [.06, ff * .4] });
    Object.assign(AMBIENCE, {
      ar_meadow: { beds: wind(560, .06), events: [{ gap: [1.4, 4], play: birdie }] },
      ar_wind: { beds: wind(420, .11), events: [{ gap: [6, 14], play: chime }] },
      ar_snow: { beds: wind(760, .07), events: [{ gap: [2.5, 6], play: chime }] },
      ar_sea: { beds: (g, t) => { bed(g, t, { brown: true, filter: 'lowpass', ff: 700, gain: .1, am: [.12, .8] }); bed(g, t, { filter: 'highpass', ff: 2600, gain: .006, am: [.12, .9] }); }, events: [{ gap: [5, 12], play: gull }] },
      ar_lava: { beds: wind(170, .16), events: [{ gap: [.8, 2.4], play: (g, t) => crackle(g, t, .5, 5, .04) }, { gap: [3, 8], play: bubble }] },
      ar_cave: { beds: wind(200, .1), events: [{ gap: [1, 3.4], play: drip }] },
      ar_torch: { beds: wind(300, .07), events: [{ gap: [1, 3], play: (g, t) => crackle(g, t, .5, 5, .035) }] },
      ar_lab: { beds: (g, t) => bed(g, t, { brown: true, filter: 'bandpass', ff: 130, q: 2, gain: .09, am: [.4, .2] }), events: [{ gap: [1, 3.2], play: bubble }, { gap: [5, 11], play: chime }] },
      ar_magic: { beds: wind(330, .04), events: [{ gap: [2, 5], play: chime }, { gap: [2, 5], play: (g, t) => crackle(g, t, .4, 4, .025) }] },
      ar_shop: { beds: talk({}), events: [{ gap: [1.6, 5], play: clink }, { gap: [4, 9], play: sizzle }] },
      ar_dine: { beds: talk({ f: 420, g: .045 }), events: [{ gap: [1.4, 4], play: clink }] },
      ar_street: { beds: talk({ f: 640, g: .08 }), events: [{ gap: [2, 5], play: sizzle }, { gap: [6, 14], play: horn2 }, { gap: [2, 6], play: clink }] },
      ar_town: { beds: wind(520, .05), events: [{ gap: [2, 6], play: birdie }, { gap: [8, 18], play: horn2 }] },
      ar_hall: { beds: talk({ f: 460, g: .05 }), events: [{ gap: [12, 24], play: pa }] },
    });
  });

  const R = 'playCorrect', W = 'playWrong', Q = 'playQuestComplete';
  const FALLBACK = { sg_right: R, sg_wrong: W, sp_letter: R, sp_hurt: W, sp_gem: R, wz_clear: R, wz_chain: R, wz_wrong: W, wz_out: W, ls_right: R, bd_right: R, bd_wrong: W, bd_done: Q, sg_pop: R, cd_pop: R, cd_born: 'playAchievement', cd_no: W, cd_stripe: Q, cd_wrap: Q, cd_rainbow: Q, cd_fish: Q, cd_nova: Q, cd_super: Q, od_right: R, od_wrong: W, ar_win: Q, ar_over: W,
    pt_right: R, pt_wrong: W, pt_caught: Q, tp_key: 'playClick', tp_wrong: W, tp_kill: R, tp_bosskill: Q, tp_hit: W, tp_clear: Q, tu_hop: R, tu_trip: W, al_brew: R, al_fail: W, mc_clang: W, mc_craft: R, rb_leap: R, rb_fall: W, rb_world: R, yt_right: R, yt_wrong: W, sk_cast: R, sk_wrong: W, sk_hit: W, sk_block: R };
  const amb = id => { if (ok) RelicAudio.ambience(id); };
  return {
    sfx(name, o) { if (ok) RelicAudio.sfx(name, o); else if (FALLBACK[name] && typeof SoundManager !== 'undefined' && SoundManager[FALLBACK[name]]) SoundManager[FALLBACK[name]](); },
    scene(key) { const s = SCENE[key]; if (!s) return; if (typeof MusicManager !== 'undefined' && MusicManager.current() !== s[0]) MusicManager.play(s[0]); amb(s[1]); },
    ambience: amb, quiet() { amb(null); },
  };
})();
