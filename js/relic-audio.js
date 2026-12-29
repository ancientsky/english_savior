/* ===== RelicAudio — sound of 秘境遠征 (Relic Expedition) =====
   SFX, region ambiences and cinematic stingers are all synthesized with the
   Web Audio API (no audio files). Voice lines play pre-rendered clips from
   audio/relic/<hash>.mp3 when listed in RELIC_VOICE, else the system voice.

   Every synth function writes into a "group" { r, d, w, src, nodes } that
   belongs to a rig built over ANY BaseAudioContext, so the same code plays
   live and renders offline (RelicAudio.render, used by tests). */

const RelicAudio = (() => {
  const NAMES_SFX = ('ui_tap ui_back ui_hover map_move map_reveal node_enter card_draw card_pick card_play card_fizzle ' +
    'card_upgrade card_master shuffle energy rune_right rune_wrong hit_light hit_heavy hit_all block ' +
    'block_break burn heal buff debuff enemy_attack enemy_die boss_roar boss_ask turn_start victory ' +
    'defeat coin chest_open relic_get camp_fire stone_slide stone_lock lantern_light lantern_wrong ' +
    'plate_step plate_crumble mirror_turn beam_on crystal_ring ring_click door_open puzzle_solved ' +
    'star whoosh ' +
    'bell_low bell_mid bell_high bell_wrong stone_rise stone_sink scale_tip scale_settle dial_tick dial_lock ' +
    'mask_speak mask_true mask_false tile_step tile_wrong ' +
    'drum_spin drum_lock dial_up dial_down urn_drop urn_ok urn_wrong cord_tie cord_snap oracle_ask ' +
    'plaque_ok plaque_wrong stone_crack chisel_fix ' +
    'page_turn letter_place letter_wrong word_done gate_open gate_rattle forge_pour forge_hammer forge_fail ' +
    'slab_slide slab_lock sign_swing sign_ok sign_wrong ' +
    'horn_call horn_ok thread_tie thread_snap loom_done seal_press seal_wrong bust_sink bust_wrong ' +
    'shell_ring rhyme_ok rhyme_wrong board_flip board_ok board_wrong ' +
    'mirror_ok mirror_wrong shard_break gem_place gem_wrong echo_ring echo_ok echo_wrong drum_hit drum_strong ' +
    'gong_strike pillar_rise pillar_crack well_drop well_ok well_wrong').split(' ');
  const REGIONS = ['dunes', 'jungle', 'bazaar', 'peaks', 'aegean', 'fjord', 'kyoto', 'andes', 'raj', 'venice', 'rapa', 'savanna', 'steppe', 'celtic', 'abyss', 'delta', 'canyon', 'astral'];
  const VOICES = {
    guide: { pitch: 1.0, rate: 0.92 },
    keeper: { pitch: 0.82, rate: 0.86 },
    trader: { pitch: 1.08, rate: 0.98 },
  };

  // ---------- voice-clip hash ----------
  /* FNV-1a 32-bit over the UTF-16 code units of voice + '|' + normalised text.
     Reference value, computed independently of this code (Python, utf-16-le):
       h = 0x811c9dc5; for each unit of "guide|take a photo":
       h = ((h ^ unit) * 0x01000193) mod 2^32   →   0x3a3c1585
     The offline voice builder must produce the same names. */
  const HASH_CHECK = '3a3c1585';

  function normText(text) { return String(text == null ? '' : text).trim().replace(/\s+/g, ' ').toLowerCase(); }

  function hash(text, voice) {
    const s = (voice || 'guide') + '|' + normText(text);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return ('0000000' + (h >>> 0).toString(16)).slice(-8);
  }

  function selfCheck() { return hash('take a photo', 'guide') === HASH_CHECK; }

  // ---------- environment ----------
  function soundOn() {
    try { return localStorage.getItem('sound_enabled') !== '0'; } catch { return true; }
  }

  let ctx = null, live = null, unlocked = false;

  function gestureSeen() {
    return unlocked || !!(navigator.userActivation && navigator.userActivation.hasBeenActive);
  }

  // The live rig. Never built before a user gesture.
  function getRig() {
    if (live) {
      if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
      return live;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !gestureSeen()) return null;
    try {
      ctx = new AC();
      live = makeRig(ctx, ctx.destination);
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch { ctx = null; live = null; }
    return live;
  }

  function onGesture() {
    unlocked = true;
    if (ctx && ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
    if (wantAmb && !amb && soundOn()) startAmbience(wantAmb);
  }

  let listening = false;
  function listen() {
    if (listening || typeof document === 'undefined') return;
    listening = true;
    ['pointerdown', 'keydown', 'touchstart', 'click'].forEach(e =>
      document.addEventListener(e, onGesture, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) { ctx.suspend().catch(() => {}); stopVoice(); }
      else ctx.resume().catch(() => {});
    });
  }

  // ---------- rig ----------
  const bufCache = new Map(); // sampleRate → { white, brown, ir }

  function buffers(c) {
    let b = bufCache.get(c.sampleRate);
    if (b) return b;
    const sr = c.sampleRate;
    const white = c.createBuffer(1, sr * 2, sr);
    const w = white.getChannelData(0);
    for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
    const brown = c.createBuffer(1, sr * 4, sr);
    const br = brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < br.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      br[i] = last * 3.5;
    }
    // stone-hall impulse: darkening noise with exponential decay, decorrelated L/R
    const len = Math.floor(sr * 2.1);
    const ir = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const p = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (0.85 - 0.65 * p);
        d[i] = lp * Math.pow(1 - p, 2.6) * (i < sr * 0.012 ? i / (sr * 0.012) : 1);
      }
    }
    b = { white, brown, ir };
    bufCache.set(sr, b);
    return b;
  }

  let curveCache = null;
  // linear up to 0.7, then soft knee; can never exceed ~0.95
  function softCurve() {
    if (curveCache) return curveCache;
    const n = 4097;
    curveCache = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) * 2 - 1) * 2; // input is pre-scaled by 0.5
      const a = Math.abs(x);
      const y = a <= 0.7 ? a : 0.7 + 0.26 * Math.tanh((a - 0.7) / 0.34);
      curveCache[i] = Math.sign(x) * y;
    }
    return curveCache;
  }

  function makeRig(c, dest) {
    const b = buffers(c);
    const pre = c.createGain(); pre.gain.value = 0.5;
    const shaper = c.createWaveShaper(); shaper.curve = softCurve();
    pre.connect(shaper).connect(dest);
    const dry = c.createGain(); dry.connect(pre);
    const wet = c.createGain();
    const conv = c.createConvolver(); conv.buffer = b.ir;
    const ret = c.createGain(); ret.gain.value = 0.9;
    wet.connect(conv).connect(ret).connect(pre);
    return { c, dry, wet, white: b.white, brown: b.brown };
  }

  // ---------- groups ----------
  function makeGroup(r, vol = 1, pan = 0, pitch = 0) {
    const c = r.c;
    const d = c.createGain(); d.gain.value = vol;
    const w = c.createGain(); w.gain.value = vol;
    const nodes = [d, w];
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      d.connect(p).connect(r.dry);
      nodes.push(p);
    } else d.connect(r.dry);
    w.connect(r.wet);
    return {
      r, c, d, w, nodes, src: new Set(), dead: false,
      k: Math.pow(2, pitch / 12) * (1 + (Math.random() - 0.5) * 0.028), // per-play detune
      vol,
      mid: false, // cue groups set this: adds 300 Hz–3 kHz layers so phones hear the weight
    };
  }

  // cue groups: tame the sub and lift the band a phone speaker can actually play
  function phoneEQ(g) {
    const c = g.c;
    g.mid = true;
    [[g.d, g.r.dry], [g.w, g.r.wet]].forEach(([from, to]) => {
      const shelf = c.createBiquadFilter();
      shelf.type = 'lowshelf'; shelf.frequency.value = 220; shelf.gain.value = -5;
      const presence = c.createBiquadFilter();
      presence.type = 'peaking'; presence.frequency.value = 900; presence.Q.value = 0.55; presence.gain.value = 5;
      from.disconnect();
      from.connect(shelf).connect(presence).connect(to);
      g.nodes.push(shelf, presence);
    });
  }

  function releaseGroup(g) {
    if (g.released) return;
    g.released = true;
    g.nodes.forEach(n => { try { n.disconnect(); } catch { /* gone */ } });
  }

  function killGroup(g, fade = 0.25) {
    if (!g || g.dead) return;
    g.dead = true;
    const t = g.c.currentTime;
    [g.d, g.w].forEach(n => {
      n.gain.cancelScheduledValues(t);
      n.gain.setValueAtTime(n.gain.value, t);
      n.gain.linearRampToValueAtTime(0.0001, t + fade);
    });
    g.src.forEach(s => { try { s.stop(t + fade + 0.02); } catch { /* ended */ } });
    setTimeout(() => releaseGroup(g), (fade + 0.3) * 1000);
  }

  // Wire a voice: src → [filters] → amp → (panner) → group; reverb send optional.
  // Everything disconnects when the source ends.
  function voice(g, sources, head, o) {
    const c = g.c;
    const made = [];
    let n = head;
    const chain = node => { n.connect(node); made.push(node); n = node; };
    if (o.filter) {
      const f = c.createBiquadFilter();
      f.type = o.filter;
      f.frequency.setValueAtTime(o.ff, o.t);
      if (o.ff2) f.frequency.exponentialRampToValueAtTime(o.ff2, o.t + o.len);
      f.Q.value = o.q == null ? 0.8 : o.q;
      chain(f);
    }
    const amp = c.createGain();
    const a = o.a == null ? 0.004 : o.a;
    const hold = o.hold || 0;
    amp.gain.value = 0;
    amp.gain.setValueAtTime(0.0001, o.t);
    amp.gain.linearRampToValueAtTime(Math.max(0.0002, o.peak), o.t + a);
    if (hold) amp.gain.setValueAtTime(Math.max(0.0002, o.peak), o.t + a + hold);
    amp.gain.exponentialRampToValueAtTime(0.0001, o.t + o.len);
    chain(amp);
    if (o.pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = o.pan;
      chain(p);
    }
    n.connect(g.d);
    if (o.rev) {
      const s = c.createGain(); s.gain.value = o.rev;
      n.connect(s); s.connect(g.w); made.push(s);
    }
    const main = sources[0];
    sources.forEach(s => {
      g.src.add(s);
      s.start(o.t, s.buffer && !s.loop ? Math.random() * 0.5 : 0);
      s.stop(o.t + o.len + 0.02);
    });
    main.onended = () => {
      sources.forEach(s => { g.src.delete(s); try { s.disconnect(); } catch { /* gone */ } });
      made.forEach(x => { try { x.disconnect(); } catch { /* gone */ } });
      if (o.extra) o.extra.forEach(x => { try { x.disconnect(); } catch { /* gone */ } });
    };
  }

  // ---------- primitives ----------
  // oscillator tone with pitch glide, optional vibrato
  function tone(g, t, o) {
    const c = g.c;
    const len = o.len || 0.3;
    const s = c.createOscillator();
    s.type = o.type || 'sine';
    s.frequency.setValueAtTime(o.f * g.k, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2 * g.k, t + (o.glide || len));
    if (o.detune) s.detune.value = o.detune;
    const sources = [s], extra = [];
    if (o.vib) {
      const l = c.createOscillator(); l.frequency.value = o.vibRate || 5.5;
      const lg = c.createGain(); lg.gain.value = o.f * g.k * o.vib;
      l.connect(lg); lg.connect(s.frequency);
      sources.push(l); extra.push(lg);
    }
    voice(g, sources, s, Object.assign({}, o, { t, len, extra, peak: o.peak == null ? 0.3 : o.peak }));
  }

  function noise(g, t, o) {
    const s = g.c.createBufferSource();
    s.buffer = o.brown ? g.r.brown : g.r.white;
    const len = o.len || 0.2;
    if (len > s.buffer.duration - 0.6) s.loop = true;
    s.playbackRate.value = o.speed || 1;
    voice(g, [s], s, Object.assign({ filter: 'lowpass', ff: 4000 }, o, { t, len, peak: o.peak == null ? 0.3 : o.peak }));
  }

  // two-operator FM — bells, struck metal, glass
  function fm(g, t, o) {
    const c = g.c;
    const len = o.len || 0.8;
    const car = c.createOscillator(), mod = c.createOscillator(), depth = c.createGain();
    const f = o.f * g.k;
    car.frequency.value = f;
    mod.frequency.value = f * (o.ratio || 1.41);
    depth.gain.setValueAtTime(f * (o.index == null ? 2 : o.index), t);
    depth.gain.exponentialRampToValueAtTime(Math.max(1, f * (o.indexEnd || 0.05)), t + len * 0.7);
    mod.connect(depth); depth.connect(car.frequency);
    voice(g, [car, mod], car, Object.assign({}, o, { t, len, extra: [depth], peak: o.peak == null ? 0.25 : o.peak }));
  }

  // inharmonic additive bell with an FM strike
  function bell(g, t, f, peak, len, rev = 0.5, pan = 0) {
    [[1, 1, 1], [2.0, 0.45, 0.7], [2.76, 0.3, 0.5], [5.4, 0.14, 0.25]].forEach(([m, a, d]) =>
      tone(g, t, { f: f * m, len: len * d, peak: peak * a, rev, pan, a: 0.003 }));
    fm(g, t, { f, ratio: 3.5, index: 1.6, len: Math.min(0.35, len), peak: peak * 0.35, rev, pan });
  }

  // pitched body hit + click
  function thump(g, t, f, peak, len, rev = 0.15) {
    tone(g, t, { f: f * 2.6, f2: f * 0.7, glide: len * 0.55, len, peak, rev, a: 0.002 });
    noise(g, t, { filter: 'lowpass', ff: 2200, ff2: 200, len: 0.07, peak: peak * 0.5, rev });
  }

  function taiko(g, t, level, f = 58, len = 1.1) {
    let peak = level;
    if (g.mid) {
      // pitched skin an octave or three up, plus slap: what a phone speaker can play
      peak = level * 0.72;
      tone(g, t, { type: 'triangle', f: f * 9, f2: f * 6, glide: 0.05, len: Math.min(0.5, len * 0.5), peak: level * 0.55, rev: 0.45 });
      tone(g, t, { type: 'square', f: f * 12, f2: f * 11, len: 0.16, peak: level * 0.16, filter: 'lowpass', ff: 2400, rev: 0.3 });
      noise(g, t, { filter: 'bandpass', ff: 950, q: 0.8, len: 0.24, peak: level * 1.0, rev: 0.45 });
    }
    tone(g, t, { f: f * 2.2, f2: f, glide: 0.09, len, peak, rev: 0.45, a: 0.003 });
    tone(g, t, { f: f * 1.52, f2: f * 1.45, len: len * 0.45, peak: peak * 0.4, rev: 0.45, type: 'triangle' });
    noise(g, t, { filter: 'lowpass', ff: 1500, ff2: 120, len: 0.28, peak: peak * 0.75, rev: 0.55 });
    noise(g, t, { filter: 'bandpass', ff: 2600, q: 1.2, len: 0.045, peak: peak * 0.28, rev: 0.3 });
  }

  // frame drum / darbuka
  function frame(g, t, dum, peak, pan = 0) {
    if (dum) {
      tone(g, t, { f: 170, f2: 82, glide: 0.08, len: 0.45, peak, rev: 0.35, pan });
      noise(g, t, { filter: 'lowpass', ff: 700, len: 0.12, peak: peak * 0.6, rev: 0.35, pan });
    } else {
      noise(g, t, { filter: 'bandpass', ff: 2900, q: 2.2, len: 0.09, peak: peak * 1.3, rev: 0.35, pan });
      tone(g, t, { f: 420, f2: 330, len: 0.07, peak: peak * 0.3, pan });
    }
  }

  function whoosh(g, t, len, from, to, peak, pan = 0, rev = 0.25) {
    noise(g, t, { filter: 'bandpass', ff: from, ff2: to, q: 1.3, len, a: len * 0.55, peak, pan, rev });
  }

  // reverse-cymbal riser: swells into t + len and cuts
  function riser(g, t, len, peak) {
    noise(g, t, { filter: 'highpass', ff: 900, ff2: 8000, len: len + 0.06, a: len, peak, rev: 0.5 });
    tone(g, t, { type: 'sawtooth', f: 110, f2: 880, len: len + 0.05, a: len, peak: peak * 0.16, filter: 'lowpass', ff: 300, ff2: 5000, rev: 0.4 });
  }

  function cymbal(g, t, peak, len = 2.2) {
    noise(g, t, { filter: 'highpass', ff: 5200, len, peak, rev: 0.6 });
    noise(g, t, { filter: 'bandpass', ff: 3300, q: 0.8, len: len * 0.5, peak: peak * 0.6, rev: 0.6 });
  }

  function subSwell(g, t, len, f, level, a) {
    let peak = level * 0.72; // leave headroom for the drums and melody
    if (g.mid) {
      // harmonics of the sub ("saturation"): same swell, audible on small speakers
      const at = a == null ? len * 0.6 : a;
      peak *= 0.72;
      tone(g, t, { type: 'sawtooth', f: f * 4, len, a: at, peak: level * 0.3, filter: 'bandpass', ff: 560, q: 0.7, rev: 0.25 });
      tone(g, t, { type: 'triangle', f: f * 8, len, a: at, peak: level * 0.24, rev: 0.25, pan: -0.25 });
      tone(g, t, { type: 'triangle', f: f * 12.02, len, a: at, peak: level * 0.12, rev: 0.3, pan: 0.25 });
    }
    tone(g, t, { f, f2: f * 0.94, len, a: a == null ? len * 0.6 : a, peak });
    tone(g, t, { f: f * 2.01, len, a: a == null ? len * 0.6 : a, peak: peak * 0.25, type: 'triangle' });
  }

  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // choir-ish pad: detuned saws through vowel formants
  function choir(g, t, midis, len, peak, a = 0.8) {
    midis.forEach((m, i) => {
      [-9, 8].forEach((cents, j) => {
        const pan = (j ? 0.35 : -0.35) + (i % 2 ? 0.1 : -0.1);
        tone(g, t, { type: 'sawtooth', f: hz(m), detune: cents, len, a, hold: Math.max(0, len - a - 1.2), peak, filter: 'bandpass', ff: 760, q: 0.9, vib: 0.004, rev: 0.6, pan });
      });
      tone(g, t, { type: 'triangle', f: hz(m), len, a, hold: Math.max(0, len - a - 1.2), peak: peak * 1.3, rev: 0.4 });
    });
  }

  function brassHit(g, t, midis, len, peak) {
    midis.forEach(m => {
      [-7, 7].forEach(cents =>
        tone(g, t, { type: 'sawtooth', f: hz(m), detune: cents, len, a: 0.05, hold: len * 0.3, peak, filter: 'lowpass', ff: 2600, ff2: 500, q: 1.5, rev: 0.45 }));
    });
  }

  // plucked string (oud / harp): bright attack that darkens quickly
  function pluck(g, t, m, peak, len = 1.1, pan = 0) {
    tone(g, t, { type: 'sawtooth', f: hz(m), len, peak, filter: 'lowpass', ff: 4200, ff2: 350, q: 2, rev: 0.35, pan });
    tone(g, t, { type: 'triangle', f: hz(m), detune: 6, len: len * 0.8, peak: peak * 0.6, rev: 0.3, pan });
    noise(g, t, { filter: 'bandpass', ff: 3200, q: 1.5, len: 0.025, peak: peak * 0.5, pan });
  }

  function mallet(g, t, m, peak, len = 0.7, pan = 0) {
    const f = hz(m);
    tone(g, t, { f, len, peak, rev: 0.3, pan, a: 0.002 });
    tone(g, t, { f: f * 3.93, len: len * 0.22, peak: peak * 0.35, pan, a: 0.001 });
    noise(g, t, { filter: 'bandpass', ff: f * 6, q: 2, len: 0.02, peak: peak * 0.4, pan });
  }

  // breathy flute (ney / pan pipes)
  function flute(g, t, m, len, peak, pan = 0, bendFrom = 0.97) {
    const f = hz(m);
    tone(g, t, { type: 'triangle', f: f * bendFrom, f2: f, glide: 0.11, len, a: 0.09, hold: len * 0.55, peak, vib: 0.008, rev: 0.55, pan });
    noise(g, t, { filter: 'bandpass', ff: f * 2, q: 7, len, a: 0.05, hold: len * 0.5, peak: peak * 0.75, rev: 0.45, pan });
  }

  function crackle(g, t, len, n, peak) {
    for (let i = 0; i < n; i++) {
      noise(g, t + Math.random() * len, { filter: 'bandpass', ff: 900 + Math.random() * 3800, q: 3, len: 0.012 + Math.random() * 0.03, peak: peak * (0.3 + Math.random()), pan: Math.random() * 0.8 - 0.4 });
    }
  }

  // stone dragging on stone: rumble with a grainy tremor
  function grind(g, t, len, peak) {
    noise(g, t, { brown: true, filter: 'lowpass', ff: 520, len, a: 0.08, hold: len * 0.7, peak: peak * 1.1, rev: 0.3 });
    tone(g, t, { type: 'sawtooth', f: 47, f2: 39, len, a: 0.1, hold: len * 0.65, peak: peak * 0.55, filter: 'lowpass', ff: 240, vib: 0.2, vibRate: 19 });
    const steps = Math.floor(len / 0.055);
    for (let i = 0; i < steps; i++) {
      noise(g, t + i * 0.055 + Math.random() * 0.02, { filter: 'bandpass', ff: 500 + Math.random() * 1400, q: 2, len: 0.05, peak: peak * (0.25 + Math.random() * 0.35), rev: 0.2 });
    }
  }

  function sparkle(g, t, base, n, step, peak) {
    const r = [0, 4, 7, 12, 16, 19, 24, 28];
    for (let i = 0; i < n; i++) {
      tone(g, t + i * step, { f: hz(base + r[i % r.length]), len: 0.45, peak, rev: 0.6, pan: (i % 2 ? 0.4 : -0.4) });
    }
  }

  // struck bronze: beating hum and prime, minor-third tierce, long tail
  function bronze(g, t, f, peak, len, bright = 1) {
    [[0.5, 0.45, 1], [0.502, 0.25, 0.9], [1, 1, 0.82], [1.004, 0.5, 0.7], [1.19, 0.5, 0.6], [1.5, 0.22, 0.45],
      [2, 0.55, 0.55], [2.52, 0.26, 0.34], [3.01, 0.2, 0.26], [4.2, 0.13, 0.15]].forEach(([m, a, d]) =>
      tone(g, t, { f: f * m, len: len * d, a: 0.003, peak: peak * a * (m >= 2 ? bright : 1), rev: 0.18 }));
    fm(g, t, { f: f * 2, ratio: 1.41, index: 2.6, len: 0.3, peak: peak * 0.4, rev: 0.2 });
    noise(g, t, { filter: 'bandpass', ff: f * 6, q: 1.5, len: 0.04, peak: peak * 0.8 });
  }

  // Tibetan singing bowl: slow swell of beating partials
  function bowl(g, t, f, peak, len, pan = 0) {
    [[1, 1], [1.006, 0.7], [2.71, 0.4], [2.722, 0.25], [5.1, 0.12]].forEach(([m, a], i) =>
      tone(g, t, { f: f * m, len: len * (i > 1 ? 0.7 : 1), a: 0.04, peak: peak * a, rev: 0.6, pan }));
    noise(g, t, { filter: 'bandpass', ff: f * 2.7, q: 8, len: 0.12, peak: peak * 0.6, pan });
  }

  // long temple horn / lur: the filter opens as the breath builds
  function horn(g, t, m, len, peak, pan = 0) {
    const f = hz(m);
    [-6, 5].forEach(c => tone(g, t, { type: 'sawtooth', f, detune: c, len, a: len * 0.3, hold: len * 0.4, peak, filter: 'lowpass', ff: 420, ff2: 1600, q: 2.2, vib: 0.004, rev: 0.5, pan }));
    tone(g, t, { type: 'triangle', f: f * 2, len, a: len * 0.35, hold: len * 0.35, peak: peak * 0.45, rev: 0.5, pan });
  }

  // bowed tagelharpa: nasal, scratchy
  function harpa(g, t, m, len, peak, pan = 0) {
    const f = hz(m);
    [-10, 9].forEach(c => tone(g, t, { type: 'sawtooth', f: f * 0.985, f2: f, glide: 0.12, detune: c, len, a: 0.14, hold: len * 0.55, peak, filter: 'bandpass', ff: 1050, q: 1.1, vib: 0.007, vibRate: 4.6, rev: 0.45, pan }));
    noise(g, t, { filter: 'bandpass', ff: f * 6, q: 3, len, a: 0.1, hold: len * 0.4, peak: peak * 0.3, pan });
  }

  // double reed
  function aulos(g, t, m, len, peak, pan = 0) {
    const f = hz(m);
    tone(g, t, { type: 'square', f: f * 0.96, f2: f, glide: 0.05, len, a: 0.03, hold: len * 0.6, peak: peak * 0.6, filter: 'bandpass', ff: 1400, q: 0.9, vib: 0.006, rev: 0.4, pan });
    tone(g, t, { type: 'sawtooth', f, detune: 11, len, a: 0.03, hold: len * 0.6, peak: peak * 0.55, filter: 'bandpass', ff: 2100, q: 1.4, rev: 0.4, pan });
  }

  // a splash of water: bright burst then droplets
  function splash(g, t, peak) {
    noise(g, t, { filter: 'bandpass', ff: 2600, ff2: 600, q: 0.7, len: 0.55, a: 0.02, peak, rev: 0.35 });
    for (let i = 0; i < 6; i++) {
      const f = 700 + Math.random() * 1400;
      tone(g, t + 0.08 + Math.random() * 0.45, { f, f2: f * 1.8, len: 0.06, peak: peak * 0.22, rev: 0.4, pan: Math.random() - 0.5 });
    }
  }

  // koto: bright pick, short woody body, a little pitch settle
  function koto(g, t, m, peak, len = 1.3, pan = 0) {
    const f = hz(m);
    tone(g, t, { type: 'sawtooth', f: f * 1.012, f2: f, glide: 0.07, len: len * 0.7, peak: peak * 0.75, filter: 'lowpass', ff: 5200, ff2: 900, q: 3, rev: 0.45, pan });
    tone(g, t, { type: 'triangle', f, len, peak, rev: 0.45, pan });
    tone(g, t, { f: f * 3.01, len: len * 0.3, peak: peak * 0.25, pan });
    noise(g, t, { filter: 'bandpass', ff: 2600, q: 2, len: 0.02, peak: peak * 1.1, pan });
  }

  // shakuhachi: a scoop into the note, lots of breath, wide late vibrato
  function shaku(g, t, m, len, peak, pan = 0) {
    const f = hz(m);
    tone(g, t, { type: 'triangle', f: f * 0.92, f2: f, glide: 0.22, len, a: 0.14, hold: len * 0.55, peak, vib: 0.012, vibRate: 4.8, rev: 0.6, pan });
    noise(g, t, { filter: 'bandpass', ff: f, ff2: f * 1.04, q: 6, len, a: 0.06, hold: len * 0.45, peak: peak * 1.1, rev: 0.5, pan });
    noise(g, t, { filter: 'bandpass', ff: f * 3, q: 4, len: Math.min(0.3, len), a: 0.02, peak: peak * 0.5, pan });
  }

  // charango: a quick strum across high double strings
  function strum(g, t, midis, peak, up = false, pan = 0) {
    (up ? midis.slice().reverse() : midis).forEach((m, i) => {
      pluck(g, t + i * 0.022, m, peak, 0.55, pan);
      tone(g, t + i * 0.022, { type: 'triangle', f: hz(m + 12), detune: 8, len: 0.3, peak: peak * 0.45, rev: 0.3, pan });
    });
  }

  // sitar: buzzing bridge (moving formant) plus sympathetic strings that shimmer behind
  function sitar(g, t, m, len, peak, pan = 0) {
    const f = hz(m);
    tone(g, t, { type: 'sawtooth', f: f * 0.96, f2: f, glide: 0.11, len, peak, filter: 'bandpass', ff: 3200, ff2: 800, q: 2.4, vib: 0.006, vibRate: 5, rev: 0.45, pan });
    tone(g, t, { type: 'triangle', f, len: len * 0.8, peak: peak * 0.6, rev: 0.35, pan });
    noise(g, t, { filter: 'bandpass', ff: 3000, q: 3, len: 0.02, peak: peak * 0.7, pan });
    [2, 3, 4].forEach((h, i) => tone(g, t + 0.05 + i * 0.04, { f: f * h * 1.003, len: len * 1.2, a: 0.18, peak: peak * 0.12, rev: 0.7, pan: (i - 1) * 0.5 }));
  }

  // tabla: 'na' = ringing rim stroke, otherwise the gliding bass drum 'ge'
  function tabla(g, t, na, peak, pan = 0) {
    if (na) {
      tone(g, t, { f: 587, f2: 572, len: 0.22, peak, rev: 0.25, pan });
      tone(g, t, { f: 1178, len: 0.09, peak: peak * 0.4, pan });
      noise(g, t, { filter: 'bandpass', ff: 2400, q: 2, len: 0.025, peak: peak * 0.9, pan });
    } else {
      tone(g, t, { f: 98, f2: 147, glide: 0.18, len: 0.4, peak: peak * 1.1, rev: 0.25, pan });
      tone(g, t, { type: 'triangle', f: 294, f2: 400, glide: 0.16, len: 0.22, peak: peak * 0.45, pan });
      noise(g, t, { filter: 'bandpass', ff: 700, q: 1.2, len: 0.06, peak: peak * 0.8, pan });
    }
  }

  // hard wooden knock
  function knock(g, t, f, peak, rev = 0.25, pan = 0) {
    tone(g, t, { f: f * 1.25, f2: f, glide: 0.02, len: 0.11, peak, rev, pan, a: 0.001 });
    tone(g, t, { type: 'triangle', f: f * 2.73, len: 0.05, peak: peak * 0.45, pan, a: 0.001 });
    noise(g, t, { filter: 'bandpass', ff: f * 3.5, q: 2, len: 0.025, peak: peak * 1.2, rev, pan });
  }

  // mandolin: paired strings struck over and over
  function mandolin(g, t, m, len, peak, pan = 0) {
    const n = Math.max(1, Math.round(len / 0.085));
    for (let i = 0; i < n; i++) pluck(g, t + i * 0.085, m, peak * (i ? 0.55 + 0.2 * Math.sin(i / n * Math.PI) : 1), 0.3, pan);
  }

  // harpsichord: hard quill pluck, two ranks an octave apart
  function harpsi(g, t, m, peak, len = 0.8, pan = 0) {
    const f = hz(m);
    tone(g, t, { type: 'sawtooth', f, len, peak, filter: 'highpass', ff: 320, rev: 0.4, pan });
    tone(g, t, { type: 'square', f: f * 2, detune: 5, len: len * 0.6, peak: peak * 0.4, rev: 0.4, pan });
    noise(g, t, { filter: 'bandpass', ff: 3000, q: 2, len: 0.015, peak: peak * 1.2, pan });
  }

  // conch shell: a hollow, swelling call
  function conch(g, t, m, len, peak, pan = 0) {
    const f = hz(m);
    tone(g, t, { type: 'sawtooth', f: f * 0.9, f2: f, glide: 0.35, len, a: 0.25, hold: len * 0.45, peak, filter: 'bandpass', ff: f * 2.2, q: 2.5, vib: 0.006, rev: 0.65, pan });
    tone(g, t, { type: 'triangle', f: f * 0.9, f2: f, glide: 0.35, len, a: 0.2, hold: len * 0.5, peak: peak * 0.8, rev: 0.6, pan });
    noise(g, t, { filter: 'bandpass', ff: f * 2, q: 5, len, a: 0.2, hold: len * 0.3, peak: peak * 0.6, rev: 0.5, pan });
  }

  // hollow log / slit drum
  function slit(g, t, f, peak, pan = 0) {
    tone(g, t, { f: f * 1.3, f2: f, glide: 0.025, len: 0.24, peak, rev: 0.3, pan, a: 0.002 });
    tone(g, t, { type: 'triangle', f: f * 2.4, len: 0.08, peak: peak * 0.45, pan, a: 0.001 });
    noise(g, t, { filter: 'bandpass', ff: f * 3, q: 2.5, len: 0.03, peak: peak * 0.9, rev: 0.3, pan });
  }

  // thumb piano: pure tine with a metallic edge and bottle-cap buzz
  function kalimba(g, t, m, peak, pan = 0) {
    const f = hz(m);
    tone(g, t, { f, len: 0.8, peak, rev: 0.4, pan, a: 0.002 });
    tone(g, t, { f: f * 5.9, len: 0.09, peak: peak * 0.3, pan, a: 0.001 });
    noise(g, t, { filter: 'bandpass', ff: 2600, q: 6, len: 0.07, peak: peak * 0.5, pan });
  }

  // djembe: 'bass', 'tone' or 'slap'
  function djembe(g, t, kind, peak, pan = 0) {
    if (kind === 'bass') {
      tone(g, t, { f: 165, f2: 82, glide: 0.06, len: 0.35, peak: peak * 1.2, rev: 0.25, pan });
      noise(g, t, { filter: 'bandpass', ff: 520, q: 1, len: 0.06, peak: peak * 0.9, pan });
    } else if (kind === 'tone') {
      tone(g, t, { f: 420, f2: 330, glide: 0.04, len: 0.18, peak, rev: 0.25, pan });
      noise(g, t, { filter: 'bandpass', ff: 1100, q: 2, len: 0.05, peak: peak * 0.8, pan });
    } else {
      noise(g, t, { filter: 'bandpass', ff: 2600, q: 1.6, len: 0.06, peak: peak * 1.6, rev: 0.25, pan });
      tone(g, t, { f: 640, f2: 520, len: 0.07, peak: peak * 0.5, pan });
    }
  }

  // horse-head fiddle: two bowed strings sliding up into the note
  function fiddle(g, t, m, len, peak, pan = 0) {
    const f = hz(m);
    [-8, 8].forEach(c => tone(g, t, { type: 'sawtooth', f: f * 0.87, f2: f, glide: 0.22, detune: c, len, a: 0.09, hold: len * 0.6, peak, filter: 'bandpass', ff: 1250, q: 1.2, vib: 0.012, vibRate: 5.6, rev: 0.45, pan }));
    tone(g, t, { type: 'triangle', f: f * 0.87, f2: f, glide: 0.22, len, a: 0.09, hold: len * 0.55, peak: peak * 0.8, vib: 0.012, vibRate: 5.6, rev: 0.35, pan });
  }

  // throat singing: a low buzzing note with a whistling overtone above it
  function throat(g, t, m, len, peak, pan = 0) {
    const f = hz(m);
    tone(g, t, { type: 'sawtooth', f, len, a: 0.4, hold: len * 0.6, peak: peak * 2.2, filter: 'bandpass', ff: f * 6, ff2: f * 12, q: 9, rev: 0.4, pan });
    tone(g, t, { type: 'sawtooth', f, detune: 7, len, a: 0.4, hold: len * 0.6, peak: peak * 0.6, filter: 'lowpass', ff: 650, q: 1, rev: 0.3, pan });
  }

  function whistle(g, t, m, len, peak, pan = 0) {
    const f = hz(m);
    tone(g, t, { f: f * 0.94, f2: f, glide: 0.045, len, a: 0.025, hold: len * 0.6, peak, vib: 0.005, rev: 0.5, pan });
    tone(g, t, { type: 'triangle', f: f * 2, len: len * 0.8, a: 0.03, peak: peak * 0.1, rev: 0.4, pan });
    noise(g, t, { filter: 'bandpass', ff: f * 1.5, q: 6, len: Math.min(len, 0.16), a: 0.01, peak: peak * 0.8, pan });
  }

  function bodhran(g, t, hit, peak, pan = 0) {
    tone(g, t, { f: hit ? 170 : 230, f2: hit ? 105 : 150, glide: 0.05, len: hit ? 0.28 : 0.13, peak: peak * (hit ? 1 : 0.55), rev: 0.25, pan });
    noise(g, t, { filter: 'bandpass', ff: hit ? 700 : 1300, q: 1.4, len: 0.05, peak: peak * (hit ? 0.9 : 0.6), rev: 0.2, pan });
  }

  // whale song: long bending tone
  function whaleSong(g, t, f, len, peak, pan = 0) {
    [[0, 0.42, 0.8, 1.55], [0.36, 0.3, 1.55, 1.3], [0.62, 0.38, 1.3, 0.7]].forEach(([d, l, a, b]) => {
      tone(g, t + d * len, { f: f * a, f2: f * b, len: l * len + 0.25, a: 0.2, hold: l * len * 0.4, peak, vib: 0.018, vibRate: 4, rev: 0.9, pan });
      tone(g, t + d * len, { type: 'triangle', f: f * a * 2, f2: f * b * 2, len: l * len, a: 0.25, peak: peak * 0.22, rev: 0.9, pan });
    });
  }

  // one water bubble
  function bubble(g, t, f, peak, pan = 0) {
    tone(g, t, { f, f2: f * 2.1, len: 0.09, a: 0.012, peak, rev: 0.4, pan });
  }

  // bronze metallophone key: two beating partials and a hard mallet
  function gamelan(g, t, m, peak, pan = 0) {
    const f = hz(m);
    [[1, 1], [1.006, 0.7], [2.76, 0.35], [5.4, 0.1]].forEach(([r, p], i) => tone(g, t, { f: f * r, len: i > 1 ? 0.35 : 1.1, a: 0.002, peak: peak * p, rev: 0.45, pan }));
    noise(g, t, { filter: 'bandpass', ff: f * 3, q: 4, len: 0.02, peak: peak * 1.2, pan });
  }

  // steel string bent up into the note
  function twang(g, t, m, peak, len = 1.2, pan = 0) {
    const f = hz(m);
    tone(g, t, { type: 'sawtooth', f: f * 0.92, f2: f, glide: 0.1, len, peak, filter: 'lowpass', ff: 4600, ff2: 600, q: 4, rev: 0.45, pan });
    tone(g, t, { type: 'square', f: f * 0.92, f2: f, glide: 0.1, detune: 9, len: len * 0.6, peak: peak * 0.35, filter: 'bandpass', ff: 1500, q: 2, rev: 0.4, pan });
    noise(g, t, { filter: 'bandpass', ff: 3000, q: 2, len: 0.015, peak: peak, pan });
  }

  function rattleShake(g, t, peak, pan = 0) {
    for (let i = 0; i < 5; i++) noise(g, t + i * 0.032, { filter: 'bandpass', ff: 3800 + (i % 2) * 900, q: 3, len: 0.03, peak: peak * (1 - i * 0.14), pan });
  }

  // glass / celesta note
  function celesta(g, t, m, peak, len = 1.6, pan = 0) {
    const f = hz(m);
    tone(g, t, { f, len, a: 0.003, peak, rev: 0.7, pan });
    tone(g, t, { f: f * 1.003, len: len * 0.8, a: 0.02, peak: peak * 0.4, rev: 0.7, pan: -pan });
    tone(g, t, { f: f * 4, len: 0.25, a: 0.002, peak: peak * 0.16, rev: 0.5, pan });
  }

  // a call thrown back by the rock, quieter each time
  function echoed(g, t, f, peak, pan = 0, gap = 0.24, n = 4) {
    for (let i = 0; i < n; i++) {
      const p = peak * Math.pow(0.52, i), side = i ? (i % 2 ? 0.6 : -0.6) : pan;
      tone(g, t + i * gap, { type: 'triangle', f, f2: f * 0.985, len: 0.2, a: 0.02, peak: p, rev: 0.6, pan: side });
      tone(g, t + i * gap, { f: f * 2, len: 0.14, a: 0.02, peak: p * 0.25, rev: 0.6, pan: side });
    }
  }

  // ---------- SFX ----------
  const SFX_FN = {
    ui_tap(g, t) {
      tone(g, t, { f: 920, f2: 610, len: 0.07, peak: 0.28, rev: 0.12 });
      noise(g, t, { filter: 'bandpass', ff: 3600, q: 2, len: 0.022, peak: 0.25 });
    },
    ui_back(g, t) {
      tone(g, t, { f: 520, f2: 300, len: 0.11, peak: 0.28, rev: 0.12, type: 'triangle' });
      noise(g, t, { filter: 'bandpass', ff: 1800, q: 2, len: 0.03, peak: 0.18 });
    },
    ui_hover(g, t) { tone(g, t, { f: 1500, f2: 1750, len: 0.05, peak: 0.07, rev: 0.2 }); },
    map_move(g, t) {
      thump(g, t, 110, 0.3, 0.14);
      thump(g, t + 0.13, 95, 0.24, 0.14);
      noise(g, t, { filter: 'bandpass', ff: 2400, q: 0.8, len: 0.26, a: 0.03, peak: 0.1 });
    },
    map_reveal(g, t) {
      whoosh(g, t, 0.7, 500, 4200, 0.22);
      [62, 66, 69, 74].forEach((m, i) => pluck(g, t + 0.1 + i * 0.09, m + 12, 0.14, 0.9, i * 0.25 - 0.4));
    },
    node_enter(g, t) {
      thump(g, t, 60, 0.6, 0.6, 0.4);
      whoosh(g, t, 0.55, 250, 1900, 0.3);
      bell(g, t + 0.18, 294, 0.16, 1.2);
    },
    card_draw(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 2200, ff2: 6500, q: 1.1, len: 0.14, a: 0.05, peak: 0.75, pan: -0.25 });
      tone(g, t + 0.08, { f: 340, f2: 240, len: 0.05, peak: 0.12 });
    },
    card_pick(g, t) {
      noise(g, t, { filter: 'highpass', ff: 3500, len: 0.06, a: 0.012, peak: 0.22 });
      tone(g, t, { f: 660, f2: 990, len: 0.12, peak: 0.2, type: 'triangle', rev: 0.25 });
    },
    card_play(g, t) {
      whoosh(g, t, 0.24, 700, 3800, 0.42);
      thump(g, t + 0.17, 120, 0.45, 0.2);
      fm(g, t + 0.17, { f: 587, ratio: 2.76, index: 1.2, len: 0.45, peak: 0.12, rev: 0.45 });
    },
    card_fizzle(g, t) {
      noise(g, t, { filter: 'lowpass', ff: 4500, ff2: 180, len: 0.55, a: 0.02, peak: 0.32, rev: 0.2 });
      tone(g, t, { type: 'sawtooth', f: 330, f2: 70, len: 0.45, peak: 0.16, filter: 'lowpass', ff: 1200, ff2: 200 });
      crackle(g, t + 0.05, 0.35, 10, 0.14);
    },
    card_upgrade(g, t) {
      // anvil twice, then a rising shimmer
      [0, 0.19].forEach((d, i) => {
        fm(g, t + d, { f: 820 + i * 90, ratio: 1.41, index: 3.5, len: 0.55, peak: 0.28, rev: 0.4 });
        noise(g, t + d, { filter: 'highpass', ff: 2500, len: 0.05, peak: 0.35 });
        thump(g, t + d, 130, 0.35, 0.14);
      });
      sparkle(g, t + 0.36, 74, 6, 0.055, 0.1);
    },
    // a mastered card rings like struck gold
    card_master(g, t) {
      thump(g, t, 70, 0.55, 0.5, 0.35);
      noise(g, t, { filter: 'highpass', ff: 4000, len: 0.08, peak: 0.3, rev: 0.4 });
      [[523.25, 0.28], [783.99, 0.18], [1046.5, 0.14]].forEach(([f, p], i) => bell(g, t + i * 0.015, f, p, 2.4, 0.6, (i - 1) * 0.3));
      fm(g, t, { f: 1318.5, ratio: 1.414, index: 1.4, len: 1.8, peak: 0.1, rev: 0.6 });
      tone(g, t, { f: 1049.5, len: 2.0, peak: 0.09, rev: 0.5 });
      whoosh(g, t + 0.1, 0.7, 2000, 9000, 0.12);
      sparkle(g, t + 0.3, 84, 8, 0.07, 0.07);
    },
    shuffle(g, t) {
      for (let i = 0; i < 9; i++) {
        noise(g, t + i * 0.045 + Math.random() * 0.012, { filter: 'bandpass', ff: 2500 + Math.random() * 3000, q: 1.5, len: 0.055, a: 0.012, peak: 0.42, pan: (i % 2 ? 0.35 : -0.35) });
      }
      thump(g, t + 0.45, 140, 0.22, 0.12);
    },
    energy(g, t) {
      tone(g, t, { f: 220, f2: 880, len: 0.35, a: 0.06, peak: 0.26, rev: 0.4 });
      tone(g, t, { f: 331, f2: 1324, len: 0.35, a: 0.08, peak: 0.12, type: 'triangle', rev: 0.4 });
      fm(g, t + 0.2, { f: 1175, ratio: 2, index: 1, len: 0.4, peak: 0.14, rev: 0.5 });
    },
    rune_right(g, t) {
      [74, 78, 81].forEach((m, i) => bell(g, t + i * 0.075, hz(m), 0.2, 0.9, 0.45, (i - 1) * 0.3));
      thump(g, t, 150, 0.2, 0.12);
    },
    rune_wrong(g, t) {
      noise(g, t, { filter: 'highpass', ff: 1400, len: 0.09, peak: 0.4, rev: 0.3 });   // crack
      crackle(g, t + 0.03, 0.2, 7, 0.22);
      [174.6, 185].forEach(f => tone(g, t + 0.02, { type: 'triangle', f, f2: f * 0.85, len: 0.42, peak: 0.24, rev: 0.25 }));
      thump(g, t, 75, 0.35, 0.25);
    },
    hit_light(g, t) {
      thump(g, t, 120, 0.55, 0.16);
      noise(g, t, { filter: 'bandpass', ff: 2600, ff2: 900, q: 1, len: 0.09, peak: 0.45, rev: 0.15 });
    },
    hit_heavy(g, t) {
      thump(g, t, 52, 0.82, 0.6, 0.35);
      tone(g, t, { type: 'sine', f: 95, f2: 34, len: 0.7, peak: 0.6 });
      noise(g, t, { brown: true, filter: 'lowpass', ff: 900, ff2: 90, len: 0.5, peak: 0.85, rev: 0.4 });
      noise(g, t, { filter: 'bandpass', ff: 1900, q: 0.7, len: 0.12, peak: 0.5, rev: 0.3 });
      fm(g, t, { f: 190, ratio: 1.41, index: 4, len: 0.35, peak: 0.16, rev: 0.3 });
    },
    hit_all(g, t) {
      whoosh(g, t, 0.26, 400, 5000, 0.4, -0.5);
      [0.18, 0.25, 0.33].forEach((d, i) => {
        thump(g, t + d, 70 + i * 14, 0.6, 0.35, 0.35);
        noise(g, t + d, { filter: 'bandpass', ff: 1800 + i * 500, q: 0.8, len: 0.14, peak: 0.38, pan: (i - 1) * 0.6, rev: 0.3 });
      });
      noise(g, t + 0.18, { brown: true, filter: 'lowpass', ff: 700, len: 0.7, peak: 0.55, rev: 0.4 });
    },
    block(g, t) {
      thump(g, t, 100, 0.45, 0.18);
      fm(g, t, { f: 523, ratio: 1.41, index: 3, len: 0.5, peak: 0.22, rev: 0.35 });
      fm(g, t, { f: 1244, ratio: 2.41, index: 1.5, len: 0.28, peak: 0.13, rev: 0.35 });
      noise(g, t, { filter: 'highpass', ff: 3000, len: 0.045, peak: 0.32 });
    },
    block_break(g, t) {
      noise(g, t, { filter: 'highpass', ff: 1800, len: 0.24, peak: 0.5, rev: 0.45 });
      [1760, 2350, 2960, 3700].forEach((f, i) => fm(g, t + 0.015 * i, { f, ratio: 1.73, index: 2, len: 0.3 + i * 0.05, peak: 0.1, rev: 0.45, pan: (i - 1.5) * 0.35 }));
      crackle(g, t + 0.06, 0.4, 14, 0.18);
      thump(g, t, 65, 0.55, 0.3);
    },
    burn(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 350, ff2: 2400, q: 0.6, len: 0.75, a: 0.18, peak: 0.95, rev: 0.2 });
      noise(g, t, { brown: true, filter: 'lowpass', ff: 420, len: 0.8, a: 0.15, peak: 0.45 });
      crackle(g, t + 0.1, 0.65, 22, 0.45);
    },
    heal(g, t) {
      [62, 66, 69, 74, 78].forEach((m, i) =>
        tone(g, t + i * 0.085, { f: hz(m + 7), len: 0.75, a: 0.05, peak: 0.17, rev: 0.6, pan: i * 0.2 - 0.4 }));
      choir(g, t, [62, 69], 1.3, 0.035, 0.45);
      noise(g, t, { filter: 'highpass', ff: 6000, len: 0.9, a: 0.4, peak: 0.07, rev: 0.6 });
    },
    buff(g, t) {
      tone(g, t, { type: 'sawtooth', f: 147, f2: 440, len: 0.5, a: 0.12, peak: 0.18, filter: 'lowpass', ff: 500, ff2: 3200, rev: 0.35 });
      tone(g, t, { f: 294, f2: 880, len: 0.5, a: 0.15, peak: 0.2, rev: 0.4 });
      sparkle(g, t + 0.3, 81, 4, 0.05, 0.09);
    },
    debuff(g, t) {
      tone(g, t, { type: 'sawtooth', f: 330, f2: 98, len: 0.6, a: 0.04, peak: 0.19, filter: 'lowpass', ff: 1600, ff2: 260, vib: 0.05, vibRate: 11, rev: 0.4 });
      tone(g, t, { f: 349, f2: 104, len: 0.6, a: 0.04, peak: 0.17, rev: 0.4 });
      noise(g, t, { filter: 'bandpass', ff: 900, ff2: 200, q: 3, len: 0.55, a: 0.1, peak: 0.2, rev: 0.4 });
    },
    enemy_attack(g, t) {
      tone(g, t, { type: 'sawtooth', f: 90, f2: 160, len: 0.24, a: 0.1, peak: 0.18, filter: 'lowpass', ff: 700, vib: 0.12, vibRate: 27 });
      whoosh(g, t + 0.05, 0.22, 500, 3000, 0.4);
      thump(g, t + 0.24, 72, 0.7, 0.3, 0.3);
      noise(g, t + 0.24, { filter: 'bandpass', ff: 2000, len: 0.08, peak: 0.35 });
    },
    enemy_die(g, t) {
      tone(g, t, { type: 'sawtooth', f: 220, f2: 45, len: 0.8, peak: 0.2, filter: 'lowpass', ff: 1400, ff2: 150, vib: 0.06, vibRate: 13, rev: 0.45 });
      noise(g, t + 0.15, { filter: 'lowpass', ff: 3500, ff2: 250, len: 1.1, a: 0.12, peak: 0.34, rev: 0.5 });  // dust
      crackle(g, t + 0.15, 0.6, 16, 0.22);
      thump(g, t + 0.1, 55, 0.5, 0.45);
      fm(g, t + 0.45, { f: 880, f2: 440, ratio: 2.76, index: 0.8, len: 0.9, peak: 0.07, rev: 0.7 });
    },
    boss_roar(g, t) {
      [55, 58.3, 82.4].forEach((f, i) =>
        tone(g, t, { type: 'sawtooth', f: f * 1.3, f2: f * 0.8, len: 1.9, a: 0.16, hold: 0.7, peak: 0.24, filter: 'bandpass', ff: 380 + i * 160, ff2: 200 + i * 90, q: 1.1, vib: 0.09, vibRate: 23 + i * 4, rev: 0.5 }));
      noise(g, t, { filter: 'bandpass', ff: 700, ff2: 260, q: 1.4, len: 1.8, a: 0.2, hold: 0.6, peak: 0.55, rev: 0.6 });
      subSwell(g, t, 2.0, 41, 0.6, 0.15);
      taiko(g, t, 0.6);
    },
    boss_ask(g, t) {
      subSwell(g, t, 1.6, 73.4, 0.4, 0.5);
      bell(g, t + 0.1, 293.7, 0.2, 1.8, 0.7, -0.3);
      bell(g, t + 0.5, 311.1, 0.17, 1.8, 0.7, 0.3);
      whoosh(g, t, 0.9, 200, 1600, 0.2);
    },
    turn_start(g, t) {
      frame(g, t, true, 0.45);
      frame(g, t + 0.14, false, 0.2);
      bell(g, t + 0.14, 587, 0.13, 0.7);
    },
    victory(g, t) {
      [[0, [62, 66, 69]], [0.16, [66, 69, 74]], [0.32, [69, 74, 78]]].forEach(([d, ch]) => brassHit(g, t + d, ch, d > 0.3 ? 1.4 : 0.2, 0.07));
      taiko(g, t + 0.32, 0.7);
      cymbal(g, t + 0.32, 0.22, 1.6);
      bell(g, t + 0.34, 1175, 0.14, 1.8);
      sparkle(g, t + 0.45, 78, 7, 0.08, 0.07);
    },
    defeat(g, t) {
      [[0, 62], [0.35, 58], [0.7, 57]].forEach(([d, m]) => {
        tone(g, t + d, { type: 'sawtooth', f: hz(m - 12), len: 0.9, a: 0.08, peak: 0.16, filter: 'lowpass', ff: 900, ff2: 250, rev: 0.5 });
        tone(g, t + d, { f: hz(m - 24), len: 0.9, peak: 0.3 });
      });
      taiko(g, t + 0.7, 0.55, 44, 1.6);
      noise(g, t + 0.3, { brown: true, filter: 'lowpass', ff: 300, len: 1.8, a: 0.6, peak: 0.3, rev: 0.4 });
    },
    coin(g, t) {
      fm(g, t, { f: 2093, ratio: 1.52, index: 1.3, len: 0.16, peak: 0.2, rev: 0.2 });
      fm(g, t + 0.065, { f: 2794, ratio: 1.52, index: 1.1, len: 0.38, peak: 0.2, rev: 0.3 });
      noise(g, t, { filter: 'highpass', ff: 6000, len: 0.025, peak: 0.2 });
    },
    chest_open(g, t) {
      thump(g, t, 110, 0.4, 0.16);                                         // latch
      tone(g, t + 0.1, { type: 'sawtooth', f: 180, f2: 310, len: 0.55, a: 0.1, peak: 0.12, filter: 'bandpass', ff: 900, q: 6, vib: 0.08, vibRate: 31, rev: 0.3 }); // hinge creak
      thump(g, t + 0.65, 80, 0.45, 0.3);
      choir(g, t + 0.65, [69, 74, 78], 1.4, 0.03, 0.25);
      sparkle(g, t + 0.68, 81, 7, 0.07, 0.09);
    },
    relic_get(g, t) {
      subSwell(g, t, 1.8, 73.4, 0.4, 0.3);
      choir(g, t, [62, 69, 74, 78], 2.2, 0.035, 0.5);
      [74, 81, 86].forEach((m, i) => bell(g, t + 0.25 + i * 0.16, hz(m), 0.16, 1.7, 0.65, (i - 1) * 0.4));
      whoosh(g, t, 0.5, 400, 6000, 0.16);
    },
    camp_fire(g, t) {
      noise(g, t, { brown: true, filter: 'lowpass', ff: 520, len: 2.4, a: 0.35, hold: 1.4, peak: 0.5 });
      noise(g, t, { filter: 'bandpass', ff: 1100, q: 0.5, len: 2.4, a: 0.4, hold: 1.4, peak: 0.07 });
      crackle(g, t + 0.05, 2.2, 38, 0.3);
    },
    stone_slide(g, t) { grind(g, t, 0.9, 0.55); },
    stone_lock(g, t) {
      grind(g, t, 0.18, 0.35);
      thump(g, t + 0.17, 62, 0.85, 0.4, 0.4);
      noise(g, t + 0.17, { filter: 'bandpass', ff: 1200, q: 1.4, len: 0.1, peak: 0.45, rev: 0.45 });
      tone(g, t + 0.17, { type: 'square', f: 210, f2: 150, len: 0.07, peak: 0.12, filter: 'lowpass', ff: 1500 });
    },
    // a lantern blooms: flare, warm chord, glassy halo
    lantern_light(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 600, ff2: 5200, q: 0.8, len: 0.3, a: 0.09, peak: 0.3, rev: 0.4 });
      [[659.25, 0.18], [987.8, 0.13], [1318.5, 0.09]].forEach(([f, p], i) =>
        tone(g, t + 0.05 + i * 0.03, { f, len: 1.1, a: 0.12, peak: p, rev: 0.6, pan: (i - 1) * 0.35 }));
      fm(g, t + 0.1, { f: 2637, ratio: 2, index: 0.7, len: 0.8, peak: 0.07, rev: 0.6 });
      noise(g, t + 0.1, { filter: 'highpass', ff: 7000, len: 0.6, a: 0.1, peak: 0.08, rev: 0.5 });
    },
    lantern_wrong(g, t) {
      noise(g, t, { filter: 'lowpass', ff: 3000, ff2: 150, len: 0.4, a: 0.01, peak: 0.42, rev: 0.3 });   // snuffed
      tone(g, t, { type: 'triangle', f: 233, f2: 196, len: 0.5, peak: 0.26, rev: 0.4 });
      tone(g, t, { type: 'triangle', f: 247, f2: 208, len: 0.5, peak: 0.2, rev: 0.4 });
      crackle(g, t + 0.1, 0.25, 6, 0.14);
    },
    plate_step(g, t) {
      thump(g, t, 92, 0.6, 0.2, 0.3);
      grind(g, t + 0.02, 0.16, 0.22);
      noise(g, t, { filter: 'bandpass', ff: 1600, q: 2, len: 0.04, peak: 0.3 });
    },
    plate_crumble(g, t) {
      crackle(g, t, 0.45, 24, 0.3);
      noise(g, t, { brown: true, filter: 'lowpass', ff: 1100, ff2: 120, len: 1.1, a: 0.05, peak: 0.75, rev: 0.45 });
      [0.1, 0.27, 0.5, 0.72].forEach((d, i) => thump(g, t + d, 90 - i * 14, 0.5 - i * 0.08, 0.22, 0.55));
    },
    mirror_turn(g, t) {
      grind(g, t, 0.28, 0.2);
      fm(g, t + 0.02, { f: 1480, ratio: 1.01, index: 0.9, len: 0.4, peak: 0.1, rev: 0.45 });
      tone(g, t + 0.28, { f: 1900, f2: 1400, len: 0.05, peak: 0.22 });
    },
    beam_on(g, t) {
      tone(g, t, { type: 'sawtooth', f: 110, f2: 220, len: 1.3, a: 0.3, hold: 0.5, peak: 0.14, filter: 'lowpass', ff: 300, ff2: 3200, rev: 0.4 });
      [440, 660, 880.8].forEach((f, i) => tone(g, t + 0.05, { f, len: 1.3, a: 0.35, hold: 0.45, peak: 0.12 - i * 0.02, vib: 0.006, vibRate: 9, rev: 0.55, pan: (i - 1) * 0.4 }));
      noise(g, t, { filter: 'highpass', ff: 5000, len: 1.2, a: 0.35, peak: 0.1, rev: 0.5 });
      riser(g, t, 0.3, 0.14);
    },
    crystal_ring(g, t) {
      [[1046.5, 0.24], [1567.98, 0.16], [2349.3, 0.09]].forEach(([f, p], i) => {
        tone(g, t, { f, len: 1.9 - i * 0.4, peak: p, rev: 0.6 });
        tone(g, t, { f: f * 1.004, len: 1.6 - i * 0.3, peak: p * 0.5, rev: 0.6 });   // slow beating
      });
      noise(g, t, { filter: 'highpass', ff: 6000, len: 0.04, peak: 0.25, rev: 0.5 });
    },
    ring_click(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 2400, q: 3, len: 0.028, peak: 0.55, rev: 0.15 });
      tone(g, t, { f: 260, f2: 150, len: 0.07, peak: 0.3 });
      fm(g, t, { f: 1700, ratio: 1.41, index: 1.5, len: 0.09, peak: 0.1 });
    },
    door_open(g, t) {
      thump(g, t, 55, 0.7, 0.45, 0.4);
      grind(g, t + 0.15, 1.8, 0.55);
      subSwell(g, t + 0.15, 2.0, 49, 0.35, 0.5);
      taiko(g, t + 1.95, 0.55, 46, 1.0);
      whoosh(g, t + 1.0, 1.3, 200, 2600, 0.2);
    },
    puzzle_solved(g, t) {
      [62, 66, 69, 74, 78, 81].forEach((m, i) => pluck(g, t + i * 0.075, m, 0.15, 1.2, i * 0.15 - 0.4));
      choir(g, t + 0.35, [62, 69, 74], 1.9, 0.034, 0.3);
      bell(g, t + 0.48, 1175, 0.2, 2.0, 0.65);
      taiko(g, t + 0.46, 0.5, 62, 0.8);
    },
    star(g, t) {
      bell(g, t, 1568, 0.2, 0.9, 0.55);
      sparkle(g, t + 0.05, 91, 4, 0.045, 0.08);
      noise(g, t, { filter: 'highpass', ff: 7000, len: 0.2, a: 0.03, peak: 0.1, rev: 0.4 });
    },
    whoosh(g, t) {
      whoosh(g, t, 0.5, 300, 2800, 1.0);
      whoosh(g, t + 0.05, 0.42, 900, 5500, 0.4, 0.4);
    },
    bell_low(g, t) { bronze(g, t, 196, 0.24, 4.2, 1.9); },        // G3
    bell_mid(g, t) { bronze(g, t, 293.66, 0.25, 3.6); },     // D4
    bell_high(g, t) { bronze(g, t, 440, 0.23, 3.0); },       // A4
    // a cracked bell: clashing partials, choked at once
    bell_wrong(g, t) {
      [220, 233, 311, 466, 497].forEach((f, i) => tone(g, t, { type: i < 2 ? 'triangle' : 'sine', f, f2: f * 0.96, len: 0.42 - i * 0.04, peak: 0.19, rev: 0.25 }));
      fm(g, t, { f: 370, ratio: 1.07, index: 4, len: 0.3, peak: 0.14 });
      noise(g, t, { filter: 'bandpass', ff: 1500, q: 1.2, len: 0.09, peak: 0.4 });
      thump(g, t + 0.02, 70, 0.3, 0.2);
    },
    stone_rise(g, t) {
      grind(g, t, 0.55, 0.3);
      tone(g, t, { type: 'triangle', f: 130, f2: 390, len: 0.6, a: 0.2, peak: 0.2, rev: 0.4 });
      splash(g, t + 0.2, 0.2);
      thump(g, t + 0.55, 130, 0.35, 0.18, 0.35);
    },
    stone_sink(g, t) {
      grind(g, t, 0.45, 0.34);
      tone(g, t, { type: 'triangle', f: 330, f2: 82, len: 0.7, peak: 0.24, rev: 0.4 });
      splash(g, t + 0.3, 0.55);
      thump(g, t + 0.32, 62, 0.5, 0.4, 0.4);
    },
    scale_tip(g, t) {
      tone(g, t, { type: 'sawtooth', f: 260, f2: 190, len: 0.4, a: 0.08, peak: 0.3, filter: 'bandpass', ff: 1100, q: 5, vib: 0.07, vibRate: 29, rev: 0.25 }); // beam creak
      [0.03, 0.11, 0.17, 0.27].forEach((d, i) => fm(g, t + d, { f: 2100 + i * 230, ratio: 1.73, index: 1.6, len: 0.14, peak: 0.19, rev: 0.3, pan: (i % 2 ? 0.3 : -0.3) }));   // chains
      thump(g, t + 0.32, 120, 0.3, 0.16);
    },
    scale_settle(g, t) {
      thump(g, t, 105, 0.45, 0.18, 0.25);
      thump(g, t + 0.19, 100, 0.22, 0.14, 0.25);
      thump(g, t + 0.31, 96, 0.1, 0.12, 0.25);
      fm(g, t, { f: 660, ratio: 1.41, index: 1.8, len: 0.8, peak: 0.13, rev: 0.45 });
      tone(g, t + 0.34, { f: 990, len: 0.9, a: 0.03, peak: 0.1, rev: 0.55 });
    },
    dial_tick(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 3300, q: 4, len: 0.018, peak: 0.9 });
      tone(g, t, { f: 1250, f2: 900, len: 0.03, peak: 0.18 });
    },
    dial_lock(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 2000, q: 2, len: 0.04, peak: 0.55, rev: 0.2 });
      thump(g, t, 115, 0.5, 0.2, 0.25);
      noise(g, t + 0.09, { filter: 'bandpass', ff: 1300, q: 3, len: 0.05, peak: 0.4, rev: 0.3 });
      bell(g, t + 0.12, 784, 0.14, 1.1, 0.45);
    },
    // a carved face draws breath: hollow vowel
    mask_speak(g, t) {
      [[520, -0.2], [880, 0.2]].forEach(([ff, pan]) =>
        tone(g, t, { type: 'sawtooth', f: 104, f2: 92, len: 0.6, a: 0.12, hold: 0.15, peak: 0.85, filter: 'bandpass', ff, ff2: ff * 0.8, q: 6, vib: 0.03, vibRate: 6, rev: 0.5, pan }));
      noise(g, t, { filter: 'bandpass', ff: 1100, ff2: 700, q: 3, len: 0.55, a: 0.15, peak: 0.55, rev: 0.5 });
    },
    mask_true(g, t) {
      choir(g, t, [62, 69, 74], 1.5, 0.06, 0.2);
      [74, 78, 81, 86].forEach((m, i) => bell(g, t + 0.1 + i * 0.09, hz(m), 0.2, 1.3, 0.55, i * 0.2 - 0.3));
    },
    mask_false(g, t) {
      [[147, 156], [139, 131]].forEach(([a, b], i) =>
        tone(g, t + i * 0.22, { type: 'sawtooth', f: a * 2, f2: b * 1.6, len: 0.55, a: 0.03, peak: 0.2, filter: 'lowpass', ff: 1400, ff2: 300, vib: 0.05, vibRate: 9, rev: 0.45 }));
      noise(g, t, { filter: 'bandpass', ff: 3000, ff2: 500, q: 2, len: 0.7, a: 0.05, peak: 0.22, rev: 0.45 });   // hiss
      thump(g, t + 0.22, 60, 0.45, 0.35, 0.4);
    },
    tile_step(g, t) {
      thump(g, t, 150, 0.4, 0.12, 0.2);
      noise(g, t, { filter: 'bandpass', ff: 2000, q: 2, len: 0.035, peak: 0.35 });
      tone(g, t + 0.02, { f: 880, f2: 1175, len: 0.18, a: 0.02, peak: 0.13, rev: 0.4 });
    },
    tile_wrong(g, t) {
      thump(g, t, 80, 0.55, 0.3, 0.3);
      crackle(g, t + 0.02, 0.22, 9, 0.24);
      [392, 415].forEach(f => tone(g, t + 0.03, { type: 'square', f, f2: f * 0.8, len: 0.34, peak: 0.19, filter: 'lowpass', ff: 2000, rev: 0.25 }));
    },
    // carved drum turning on its axle: a ratchet that slows down
    drum_spin(g, t) {
      let at = 0;
      for (let i = 0; i < 11; i++) {
        knock(g, t + at, 620 + (i % 3) * 70, 0.3, 0.15, (i % 2 ? 0.2 : -0.2));
        at += 0.035 + i * 0.006;
      }
      noise(g, t, { filter: 'bandpass', ff: 700, ff2: 420, q: 1.6, len: at, a: 0.08, peak: 0.3, rev: 0.2 });
    },
    drum_lock(g, t) {
      knock(g, t, 420, 0.5, 0.3);
      knock(g, t + 0.07, 340, 0.3, 0.3);
      bell(g, t + 0.1, 659.25, 0.14, 0.9, 0.45);
    },
    dial_up(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 3000, q: 4, len: 0.016, peak: 0.6 });
      tone(g, t, { type: 'triangle', f: 820, f2: 1240, len: 0.09, peak: 0.26, rev: 0.15 });
    },
    dial_down(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 2200, q: 4, len: 0.016, peak: 0.6 });
      tone(g, t, { type: 'triangle', f: 780, f2: 510, len: 0.09, peak: 0.28, rev: 0.15 });
    },
    // a tile dropping into a clay jar
    urn_drop(g, t) {
      tone(g, t, { f: 620, f2: 390, len: 0.28, peak: 0.34, rev: 0.45 });
      noise(g, t, { filter: 'bandpass', ff: 540, q: 7, len: 0.3, peak: 0.75, rev: 0.45 });
      [0.06, 0.13, 0.18].forEach((d, i) => knock(g, t + d, 950 - i * 110, 0.17 - i * 0.04, 0.4));
    },
    urn_ok(g, t) {
      [[659.25, 0.34], [987.77, 0.25], [1318.5, 0.18]].forEach(([f, p], i) =>
        fm(g, t + i * 0.08, { f, ratio: 2.76, index: 0.9, len: 0.9, peak: p, rev: 0.5, pan: (i - 1) * 0.3 }));
      noise(g, t, { filter: 'bandpass', ff: 700, q: 6, len: 0.16, peak: 0.35, rev: 0.4 });
    },
    urn_wrong(g, t) {
      knock(g, t, 330, 0.45, 0.25);
      crackle(g, t + 0.02, 0.18, 8, 0.28);
      [349, 370].forEach(f => tone(g, t + 0.05, { type: 'triangle', f, f2: f * 0.86, len: 0.42, peak: 0.24, rev: 0.35 }));
    },
    // fibres creak, the knot pulls tight
    cord_tie(g, t) {
      for (let i = 0; i < 6; i++) noise(g, t + i * 0.045, { filter: 'bandpass', ff: 800 + i * 220, q: 5, len: 0.05, a: 0.015, peak: 0.45, pan: (i % 2 ? 0.2 : -0.2) });
      knock(g, t + 0.3, 520, 0.3, 0.25);
      tone(g, t + 0.3, { type: 'triangle', f: 392, f2: 588, len: 0.35, a: 0.03, peak: 0.2, rev: 0.4 });
    },
    cord_snap(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 2600, q: 0.9, len: 0.07, peak: 0.85, rev: 0.35 });
      tone(g, t + 0.01, { type: 'sawtooth', f: 920, f2: 330, len: 0.32, peak: 0.24, filter: 'lowpass', ff: 3000, ff2: 700, vib: 0.08, vibRate: 34, rev: 0.3 });
      crackle(g, t + 0.05, 0.14, 5, 0.2);
    },
    // the stone head draws breath and intones
    oracle_ask(g, t) {
      [[700, -0.25], [1150, 0.25]].forEach(([ff, pan]) =>
        tone(g, t, { type: 'sawtooth', f: 165, f2: 220, glide: 0.5, len: 0.9, a: 0.2, hold: 0.25, peak: 0.6, filter: 'bandpass', ff, ff2: ff * 1.25, q: 7, vib: 0.02, rev: 0.6, pan }));
      noise(g, t, { filter: 'bandpass', ff: 900, ff2: 2000, q: 3, len: 0.8, a: 0.35, peak: 0.25, rev: 0.6 });
      bell(g, t + 0.3, 880, 0.1, 1.2, 0.7);
    },
    plaque_ok(g, t) {
      knock(g, t, 700, 0.3, 0.3);
      bell(g, t + 0.05, 783.99, 0.16, 0.8, 0.45, -0.25);
      bell(g, t + 0.16, 1046.5, 0.17, 1.1, 0.5, 0.25);
    },
    plaque_wrong(g, t) {
      knock(g, t, 380, 0.42, 0.25);
      [[466, 0], [440, 0.16]].forEach(([f, d]) => tone(g, t + 0.04 + d, { type: 'square', f, f2: f * 0.94, len: 0.24, peak: 0.16, filter: 'lowpass', ff: 1800, rev: 0.3 }));
    },
    stone_crack(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 1900, q: 0.8, len: 0.06, peak: 0.9, rev: 0.4 });
      crackle(g, t + 0.03, 0.3, 16, 0.32);
      noise(g, t + 0.02, { filter: 'bandpass', ff: 620, q: 1.4, len: 0.42, a: 0.01, peak: 0.45, rev: 0.35 });
      knock(g, t + 0.05, 460, 0.24, 0.35);
    },
    // three chisel taps, then the letters shine
    chisel_fix(g, t) {
      [0, 0.17, 0.34].forEach((d, i) => {
        fm(g, t + d, { f: 1720 + i * 160, ratio: 1.41, index: 2.2, len: 0.16, peak: 0.2, rev: 0.3 });
        noise(g, t + d, { filter: 'bandpass', ff: 2300, q: 2, len: 0.035, peak: 0.55, rev: 0.25 });
        knock(g, t + d, 540, 0.2, 0.2);
      });
      sparkle(g, t + 0.52, 79, 5, 0.06, 0.12);
    },
    page_turn(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 1100, ff2: 3000, q: 0.9, len: 0.22, a: 0.09, peak: 0.75, pan: -0.3 });
      noise(g, t + 0.14, { filter: 'bandpass', ff: 2800, ff2: 900, q: 1, len: 0.2, a: 0.04, peak: 0.45, pan: 0.3 });
      for (let i = 0; i < 7; i++) noise(g, t + 0.03 + Math.random() * 0.26, { filter: 'bandpass', ff: 1800 + Math.random() * 2000, q: 3, len: 0.012, peak: 0.3 });
    },
    letter_place(g, t) {
      knock(g, t, 610, 0.4, 0.2);
      tone(g, t + 0.01, { f: 1220, len: 0.16, peak: 0.13, rev: 0.35 });
    },
    letter_wrong(g, t) {
      knock(g, t, 360, 0.4, 0.2);
      tone(g, t + 0.05, { type: 'square', f: 415, f2: 330, len: 0.26, peak: 0.17, filter: 'lowpass', ff: 1700, rev: 0.25 });
    },
    word_done(g, t) {
      [72, 76, 79, 84].forEach((m, i) => mallet(g, t + i * 0.075, m, 0.24, 0.8, i * 0.2 - 0.3));
      choir(g, t + 0.25, [67, 72, 76], 1.2, 0.035, 0.15);
      bell(g, t + 0.32, 1046.5, 0.16, 1.3, 0.55);
    },
    // old hinges and a latch, then air from beyond
    gate_open(g, t) {
      knock(g, t, 480, 0.45, 0.35);
      [[0.1, 340, 520], [0.55, 420, 660]].forEach(([d, a, b]) =>
        tone(g, t + d, { type: 'sawtooth', f: a * 0.5, f2: b * 0.5, len: 0.55, a: 0.12, hold: 0.2, peak: 0.3, filter: 'bandpass', ff: a * 2.4, ff2: b * 2.4, q: 6, vib: 0.1, vibRate: 27, rev: 0.35 }));
      noise(g, t + 0.3, { filter: 'bandpass', ff: 600, ff2: 2200, q: 1, len: 0.9, a: 0.4, peak: 0.3, rev: 0.4 });
      knock(g, t + 1.15, 330, 0.4, 0.5);
      bell(g, t + 1.18, 587.33, 0.12, 1.0, 0.6);
    },
    gate_rattle(g, t) {
      for (let i = 0; i < 7; i++) {
        const d = i * 0.065 + Math.random() * 0.015;
        fm(g, t + d, { f: 760 + Math.random() * 500, ratio: 1.73, index: 2.4, len: 0.1, peak: 0.17, rev: 0.3, pan: (i % 2 ? 0.25 : -0.25) });
        knock(g, t + d, 400 + (i % 2) * 90, 0.24, 0.2);
      }
    },
    // molten metal: hiss, glug and sizzle
    forge_pour(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 2400, ff2: 1300, q: 0.8, len: 1.2, a: 0.15, hold: 0.6, peak: 0.34, rev: 0.25 });
      for (let i = 0; i < 16; i++) {
        const f = 340 + Math.random() * 420 + i * 18;
        tone(g, t + 0.08 + i * 0.065 + Math.random() * 0.02, { f, f2: f * 1.7, len: 0.08, a: 0.012, peak: 0.2, rev: 0.2, pan: Math.random() * 0.5 - 0.25 });
      }
      crackle(g, t + 0.2, 0.9, 14, 0.22);
    },
    forge_hammer(g, t) {
      [0, 0.3].forEach((d, i) => {
        const v = i ? 0.75 : 1;
        fm(g, t + d, { f: 880, ratio: 1.41, index: 3.6, len: 0.7, peak: 0.28 * v, rev: 0.45 });
        fm(g, t + d, { f: 2093, ratio: 2.41, index: 1.4, len: 0.35, peak: 0.13 * v, rev: 0.45 });
        noise(g, t + d, { filter: 'bandpass', ff: 1900, q: 1, len: 0.05, peak: 0.75 * v, rev: 0.3 });
        knock(g, t + d, 390, 0.35 * v, 0.25);
      });
    },
    // quenched and cracked
    forge_fail(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 3200, ff2: 700, q: 0.8, len: 0.8, a: 0.02, peak: 0.55, rev: 0.3 });
      fm(g, t + 0.06, { f: 330, ratio: 1.07, index: 4, len: 0.4, peak: 0.24, rev: 0.25 });
      tone(g, t + 0.12, { type: 'triangle', f: 494, f2: 311, len: 0.55, peak: 0.22, rev: 0.35 });
    },
    slab_slide(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 700, ff2: 520, q: 1.2, len: 0.55, a: 0.08, hold: 0.3, peak: 0.7, rev: 0.25 });
      for (let i = 0; i < 11; i++) noise(g, t + i * 0.045 + Math.random() * 0.015, { filter: 'bandpass', ff: 800 + Math.random() * 1600, q: 2.5, len: 0.035, peak: 0.25 + Math.random() * 0.25, rev: 0.2 });
    },
    slab_lock(g, t) {
      knock(g, t, 350, 0.6, 0.4);
      noise(g, t, { filter: 'bandpass', ff: 1400, q: 1.4, len: 0.07, peak: 0.6, rev: 0.4 });
      knock(g, t + 0.09, 520, 0.28, 0.35);
      tone(g, t + 0.1, { f: 784, len: 0.6, a: 0.02, peak: 0.1, rev: 0.5 });
    },
    sign_swing(g, t) {
      [[0, 620, 760], [0.34, 720, 570], [0.68, 610, 700]].forEach(([d, a, b], i) => {
        tone(g, t + d, { type: 'sawtooth', f: a * 0.5, f2: b * 0.5, len: 0.26, a: 0.08, peak: 0.85 - i * 0.18, filter: 'bandpass', ff: a * 2, q: 7, vib: 0.06, vibRate: 33, rev: 0.3, pan: (i % 2 ? 0.35 : -0.35) });
        fm(g, t + d + 0.22, { f: 1900 + i * 160, ratio: 1.73, index: 1.4, len: 0.12, peak: 0.2, rev: 0.3 });
      });
    },
    sign_ok(g, t) {
      bell(g, t, 987.77, 0.2, 0.9, 0.45, -0.25);
      bell(g, t + 0.17, 783.99, 0.2, 1.3, 0.5, 0.25);
    },
    sign_wrong(g, t) {
      [0, 0.17].forEach(d => [311, 330].forEach(f => tone(g, t + d, { type: 'square', f, len: 0.14, hold: 0.07, peak: 0.14, filter: 'bandpass', ff: 900, q: 0.7, rev: 0.2 })));
    },
    horn_call(g, t) {
      horn(g, t, 55, 0.55, 0.2, -0.15);
      horn(g, t + 0.42, 62, 1.1, 0.24, 0.15);
    },
    horn_ok(g, t) {
      [55, 59, 62].forEach((m, i) => horn(g, t + i * 0.16, m + 12, 0.7 + i * 0.15, 0.13, (i - 1) * 0.3));
      bell(g, t + 0.5, hz(79), 0.16, 1.4, 0.5);
    },
    thread_tie(g, t) {
      pluck(g, t, 67, 0.3, 0.5, -0.2);
      pluck(g, t + 0.11, 74, 0.34, 0.7, 0.2);
      knock(g, t + 0.2, 900, 0.14, 0.2);
    },
    thread_snap(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 2400, q: 1, len: 0.05, peak: 0.9, rev: 0.25 });
      tone(g, t + 0.01, { type: 'sawtooth', f: 520, f2: 170, len: 0.4, peak: 0.32, filter: 'bandpass', ff: 1000, q: 1.2, vib: 0.07, vibRate: 24, rev: 0.25 });
    },
    loom_done(g, t) {
      [0, 0.14, 0.28].forEach((d, i) => knock(g, t + d, 420 + i * 70, 0.32, 0.25, (i - 1) * 0.5));
      [62, 66, 69, 74, 78, 81].forEach((m, i) => pluck(g, t + 0.42 + i * 0.075, m, 0.2, 1.3, (i - 2.5) * 0.2));
      sparkle(g, t + 0.9, 86, 6, 0.07, 0.07);
    },
    seal_press(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 3200, ff2: 1500, q: 0.8, len: 0.12, a: 0.05, peak: 0.25, rev: 0.2 });
      knock(g, t + 0.1, 260, 0.55, 0.3);
      thump(g, t + 0.1, 130, 0.35, 0.22);
      noise(g, t + 0.3, { filter: 'bandpass', ff: 1800, q: 1.5, len: 0.1, a: 0.02, peak: 0.22, rev: 0.25 });
    },
    seal_wrong(g, t) {
      knock(g, t, 230, 0.35, 0.2);
      [0.08, 0.27].forEach(d => [233, 247].forEach(f => tone(g, t + d, { type: 'sawtooth', f, len: 0.16, hold: 0.08, peak: 0.2, filter: 'bandpass', ff: 800, q: 0.8, rev: 0.2 })));
    },
    bust_sink(g, t) {
      grind(g, t, 1.1, 0.4);
      noise(g, t, { filter: 'bandpass', ff: 800, ff2: 350, q: 1.2, len: 1.1, a: 0.1, hold: 0.6, peak: 0.75, rev: 0.3 });
      knock(g, t + 1.12, 300, 0.4, 0.45);
    },
    bust_wrong(g, t) {
      knock(g, t, 420, 0.4, 0.35, -0.3);
      knock(g, t + 0.13, 390, 0.34, 0.35, 0.3);
      tone(g, t + 0.1, { type: 'sawtooth', f: 392, f2: 247, len: 0.6, a: 0.04, peak: 0.26, filter: 'bandpass', ff: 700, q: 1.5, rev: 0.4 });
    },
    shell_ring(g, t) {
      [[523.25, 0.31], [659.25, 0.21], [1046.5, 0.13], [1318.5, 0.07]].forEach(([f, p], i) =>
        tone(g, t + i * 0.05, { f, len: 1.4 - i * 0.2, a: 0.08, peak: p, vib: 0.008, vibRate: 7, rev: 0.7, pan: (i % 2 ? 0.35 : -0.35) }));
      noise(g, t, { filter: 'bandpass', ff: 900, ff2: 1900, q: 3, len: 1.1, a: 0.3, peak: 0.2, rev: 0.6 });
    },
    rhyme_ok(g, t) {
      [659.25, 830.61, 987.77].forEach((f, i) => bell(g, t + i * 0.12, f, 0.19, 1.1, 0.5, (i - 1) * 0.35));
      for (let i = 0; i < 5; i++) bubble(g, t + 0.3 + i * 0.07, 700 + i * 170, 0.07, (i - 2) * 0.3);
    },
    rhyme_wrong(g, t) {
      [0, 0.2].forEach((d, i) => {
        tone(g, t + d, { f: 660 - i * 140, f2: 260 - i * 50, len: 0.22, a: 0.01, peak: 0.34, rev: 0.35 });
        tone(g, t + d, { type: 'triangle', f: 1320 - i * 280, f2: 520 - i * 100, len: 0.14, peak: 0.08, rev: 0.3 });
      });
      splash(g, t + 0.3, 0.12);
    },
    board_flip(g, t) {
      for (let i = 0; i < 12; i++) {
        noise(g, t + i * 0.045, { filter: 'bandpass', ff: 1700 + (i % 3) * 450, q: 2, len: 0.028, peak: 0.85 - i * 0.025, rev: 0.2, pan: (i / 11 - 0.5) * 0.8 });
        knock(g, t + i * 0.045, 520 + (i % 2) * 90, 0.19, 0.15);
      }
    },
    board_ok(g, t) {
      [[659.25, 0], [880, 0.22], [1108.73, 0.44]].forEach(([f, d]) => {
        tone(g, t + d, { f, len: 0.8, a: 0.01, peak: 0.24, rev: 0.55 });
        tone(g, t + d, { f: f * 2, len: 0.35, peak: 0.05, rev: 0.5 });
      });
    },
    board_wrong(g, t) {
      [0, 0.24].forEach(d => [196, 208].forEach(f => tone(g, t + d, { type: 'square', f, len: 0.18, hold: 0.12, peak: 0.18, filter: 'bandpass', ff: 750, q: 0.7, rev: 0.2 })));
    },
    mirror_ok(g, t) {
      [76, 81, 85, 88].forEach((m, i) => celesta(g, t + i * 0.08, m, 0.22, 1.3, (i - 1.5) * 0.3));
      noise(g, t, { filter: 'highpass', ff: 5000, len: 0.7, a: 0.3, peak: 0.08, rev: 0.6 });
    },
    mirror_wrong(g, t) {
      knock(g, t, 480, 0.45, 0.4);
      [466, 494].forEach(f => tone(g, t + 0.04, { type: 'triangle', f, f2: f * 0.8, len: 0.7, peak: 0.24, rev: 0.45 }));
    },
    shard_break(g, t) {
      noise(g, t, { filter: 'highpass', ff: 2600, len: 0.14, peak: 0.6, rev: 0.4 });
      noise(g, t, { filter: 'bandpass', ff: 1700, q: 1.2, len: 0.09, peak: 0.6, rev: 0.4 });
      for (let i = 0; i < 12; i++) fm(g, t + 0.03 + i * 0.035 + Math.random() * 0.03, { f: 1500 + Math.random() * 2600, ratio: 2.76, index: 1.2, len: 0.18 + Math.random() * 0.25, peak: 0.13 - i * 0.007, rev: 0.55, pan: Math.random() * 1.4 - 0.7 });
    },
    gem_place(g, t) {
      knock(g, t, 620, 0.35, 0.3);
      celesta(g, t + 0.05, 83, 0.24, 1.1, -0.2);
      celesta(g, t + 0.13, 90, 0.14, 0.9, 0.3);
    },
    gem_wrong(g, t) {
      knock(g, t, 300, 0.45, 0.25);
      knock(g, t + 0.12, 250, 0.3, 0.25);
      tone(g, t + 0.1, { type: 'sawtooth', f: 370, f2: 220, len: 0.45, peak: 0.24, filter: 'bandpass', ff: 700, q: 1.2, rev: 0.3 });
    },
    echo_ring(g, t) {
      echoed(g, t, 587.33, 0.36, 0);
    },
    echo_ok(g, t) {
      echoed(g, t, 659.25, 0.38, -0.3, 0.3, 3);
      echoed(g, t + 0.15, 987.77, 0.33, 0.3, 0.3, 3);
    },
    echo_wrong(g, t) {
      echoed(g, t, 392, 0.42, -0.2, 0.28, 3);
      echoed(g, t + 0.03, 277.18, 0.36, 0.2, 0.28, 3);
    },
    // unstressed syllable: a small, dry fingertip tap
    drum_hit(g, t) {
      tone(g, t, { f: 420, f2: 330, glide: 0.03, len: 0.11, a: 0.002, peak: 0.3, rev: 0.1 });
      noise(g, t, { filter: 'bandpass', ff: 1400, q: 2, len: 0.03, peak: 0.35, rev: 0.1 });
    },
    // stressed syllable: the whole hand, deep, long and ringing
    drum_strong(g, t) {
      tone(g, t, { f: 200, f2: 105, glide: 0.09, len: 0.7, a: 0.002, peak: 0.42, rev: 0.4 });
      tone(g, t, { type: 'triangle', f: 520, f2: 330, glide: 0.08, len: 0.6, a: 0.002, peak: 0.5, rev: 0.4 });
      tone(g, t, { f: 840, f2: 560, glide: 0.07, len: 0.3, a: 0.002, peak: 0.2, rev: 0.35 });
      noise(g, t, { filter: 'bandpass', ff: 700, q: 0.8, len: 0.22, peak: 1, rev: 0.45 });
      noise(g, t, { filter: 'bandpass', ff: 2200, q: 1.2, len: 0.07, peak: 0.65, rev: 0.3 });
      thump(g, t, 75, 0.22, 0.45);
    },
    // short, so the word spoken 300 ms later stays clear
    gong_strike(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 900, q: 0.8, len: 0.07, peak: 0.55, rev: 0.05 });
      [[196, 0.27, 0.85], [198.6, 0.17, 0.8], [474, 0.26, 0.6], [523, 0.18, 0.55], [765, 0.15, 0.45], [1180, 0.09, 0.28]]
        .forEach(([f, p, len]) => tone(g, t, { f, f2: f * 0.99, len, a: 0.006, peak: p, rev: 0.06 }));
    },
    pillar_rise(g, t) {
      grind(g, t, 1.0, 0.38);
      noise(g, t, { filter: 'bandpass', ff: 420, ff2: 1100, q: 1.3, len: 1.0, a: 0.15, hold: 0.55, peak: 0.6, rev: 0.3 });
      knock(g, t + 1.0, 330, 0.5, 0.45);
      tone(g, t + 1.02, { f: 659.25, len: 0.7, a: 0.03, peak: 0.12, rev: 0.6 });
    },
    pillar_crack(g, t) {
      noise(g, t, { filter: 'bandpass', ff: 1900, q: 0.6, len: 0.2, peak: 1.1, rev: 0.4 });
      knock(g, t + 0.05, 420, 0.4, 0.4);
      for (let i = 0; i < 9; i++) noise(g, t + 0.1 + i * 0.055 + Math.random() * 0.03, { filter: 'bandpass', ff: 700 + Math.random() * 1700, q: 2.5, len: 0.09, peak: 0.8 - i * 0.06, rev: 0.35, pan: Math.random() - 0.5 });
    },
    well_drop(g, t) {
      tone(g, t, { f: 1250, f2: 430, len: 0.55, a: 0.04, peak: 0.2, rev: 0.6 });
      splash(g, t + 0.55, 0.42);
      tone(g, t + 0.6, { f: 260, f2: 520, len: 0.16, peak: 0.24, rev: 0.7 });
    },
    well_ok(g, t) {
      splash(g, t, 0.18);
      [72, 76, 79, 84].forEach((m, i) => celesta(g, t + 0.12 + i * 0.1, m, 0.2, 1.1, (i - 1.5) * 0.3));
    },
    well_wrong(g, t) {
      knock(g, t, 280, 0.42, 0.6);
      tone(g, t + 0.14, { f: 480, f2: 170, len: 0.4, a: 0.02, peak: 0.32, rev: 0.6 });
      noise(g, t + 0.14, { filter: 'bandpass', ff: 600, ff2: 250, q: 2, len: 0.45, a: 0.05, peak: 0.3, rev: 0.6 });
    },
  };

  let lastSfx = {};
  const bells = new Set();
  // when a voice starts: let the strike be heard, then drop the tail fast
  function duckBells() {
    bells.forEach(b => {
      bells.delete(b);
      if (b.g.released) return;
      const t = b.g.c.currentTime;
      const from = Math.max(t, b.at + 0.28);
      [b.g.d, b.g.w].forEach(n => {
        n.gain.cancelScheduledValues(t);
        n.gain.setValueAtTime(b.g.vol, t);
        n.gain.setValueAtTime(b.g.vol, from);
        n.gain.exponentialRampToValueAtTime(Math.max(0.0001, b.g.vol * 0.08), from + 0.16);
      });
    });
  }
  function sfx(name, opts = {}) {
    if (!Object.prototype.hasOwnProperty.call(SFX_FN, name) || !soundOn()) return;
    const r = getRig();
    if (!r) return;
    const now = r.c.currentTime;
    if (lastSfx[name] != null && now - lastSfx[name] < 0.03 && now >= lastSfx[name]) return;
    lastSfx[name] = now;
    try {
      const g = makeGroup(r, opts.vol == null ? 1 : Math.max(0, Math.min(1, +opts.vol || 0)), +opts.pan || 0, +opts.pitch || 0);
      if (name.startsWith('bell_') || name === 'gong_strike') {
        g.k = Math.pow(2, (+opts.pitch || 0) / 12); // tuned: no random detune
        bells.add({ g, at: now });
      }
      SFX_FN[name](g, now + 0.005);
      // the longest effect is under 3.5 s; drop the group bus after its tail
      setTimeout(function drop() {
        if (g.src.size) { setTimeout(drop, 1500); return; }
        releaseGroup(g);
        bells.forEach(b => { if (b.g === g) bells.delete(b); });
      }, 4000);
    } catch (e) { console.warn('RelicAudio.sfx failed:', name, e); }
  }

  // ---------- cinematic cues ----------
  // Each score pushes (time, fn) events; a small lookahead loop (live) or a
  // single pass (offline) turns them into nodes.
  const PHRYG_D = [62, 63, 66, 67, 69, 70, 72, 74];

  function impact(at, t, big = 1) {
    at(t, (g, x) => {
      taiko(g, x, 0.72 * big, 52, 1.5);
      taiko(g, x + 0.015, 0.45 * big, 78, 0.8);
      tone(g, x, { f: 74, f2: 30, len: 1.8, peak: (g.mid ? 0.3 : 0.45) * big });
      if (g.mid) {
        // brass-and-anvil doubling of the hit
        [293.66, 440, 587.33].forEach((f, i) =>
          tone(g, x, { type: 'sawtooth', f, detune: i * 6 - 6, len: 1.1, a: 0.012, peak: 0.12 * big, filter: 'lowpass', ff: 3000, ff2: 600, q: 1.2, rev: 0.45, pan: (i - 1) * 0.3 }));
        fm(g, x, { f: 880, ratio: 1.41, index: 2.5, len: 1.0, peak: 0.09 * big, rev: 0.5 });
      }
      cymbal(g, x, 0.2 * big, 2.4);
    });
  }

  function regionDunes(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [50, 57, 62], len, 0.032, 1.6);
      subSwell(g, x, len, 36.7, 0.3, 1.5);
      noise(g, x, { filter: 'bandpass', ff: 420, ff2: 900, q: 1.6, len, a: len * 0.4, peak: 0.16, rev: 0.4 }); // wind
    });
    const beat = len / 14;
    for (let i = 0; i < 12; i++) {
      at(t0 + i * beat, (g, x) => {
        frame(g, x, i % 4 === 0 || i % 4 === 2, i % 4 === 0 ? 0.5 : 0.28, i % 2 ? 0.2 : -0.2);
        frame(g, x + beat * 0.5, false, 0.14, 0.3);
        if (i % 4 === 3) frame(g, x + beat * 0.75, false, 0.18, -0.3);
      });
    }
    // ney phrase in D Phrygian dominant
    [[1, 69, 1.5], [2.5, 70, 0.5], [3, 69, 1], [4, 67, 1], [5, 66, 2], [7, 63, 1], [8, 66, 1], [9, 67, 0.5], [9.5, 66, 0.5], [10, 63, 1], [11, 62, 3]]
      .forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => flute(g, x, m, d * beat + 0.2, 0.23, -0.15, 0.95)));
    [0, 4, 8].forEach(b => at(t0 + b * beat, (g, x) => [38, 50, 57].forEach((m, i) => pluck(g, x + i * 0.04, m, 0.13, 1.6, 0.3))));
  }

  function regionJungle(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [52, 59, 64], len, 0.028, 1.4);
      subSwell(g, x, len, 41.2, 0.3, 1.4);
      noise(g, x, { filter: 'highpass', ff: 3200, len, a: len * 0.3, hold: len * 0.4, peak: 0.06, rev: 0.3 });   // rain
      noise(g, x, { filter: 'bandpass', ff: 5200, q: 12, len, a: len * 0.4, peak: 0.09 });                        // insects
    });
    const step = len / 32;
    const riff = [64, 71, 67, 71, 69, 71, 67, 62];
    for (let i = 0; i < 30; i++) {
      at(t0 + i * step, (g, x) => {
        mallet(g, x, riff[i % 8] + (i >= 16 && i % 8 === 0 ? 12 : 0), i % 4 === 0 ? 0.32 : 0.22, 0.8, i % 2 ? 0.35 : -0.35);
        if (i % 4 === 0) thump(g, x, i % 8 === 0 ? 70 : 105, 0.45, 0.35, 0.35);    // log drum
        if (i % 2 === 1) noise(g, x, { filter: 'highpass', ff: 6500, len: 0.05, a: 0.02, peak: 0.12, pan: 0.4 });
      });
    }
    [[2, 76, 4], [6, 79, 2], [8, 81, 6], [16, 83, 3], [19, 81, 2], [21, 79, 3], [24, 76, 6]]
      .forEach(([b, m, d]) => at(t0 + b * step, (g, x) => flute(g, x, m, d * step + 0.3, 0.2, 0.2, 0.96)));
    [0.3, 0.72].forEach(p => at(t0 + len * p, (g, x) => {
      [0, 0.14, 0.26].forEach(d => tone(g, x + d, { f: 2400, f2: 3500, len: 0.1, peak: 0.07, rev: 0.7, pan: 0.6 }));
    }));
  }

  function regionBazaar(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [50, 57, 65], len, 0.028, 1.4);
      subSwell(g, x, len, 36.7, 0.3, 1.4);
    });
    const step = len / 32;
    const oud = [50, 57, 62, 57, 65, 64, 62, 57, 50, 57, 62, 57, 61, 64, 62, 57];
    for (let i = 0; i < 30; i++) {
      at(t0 + i * step, (g, x) => {
        pluck(g, x, oud[i % 16], i % 4 === 0 ? 0.22 : 0.15, 0.9, -0.3);
        const s = i % 8;
        if (s === 0) frame(g, x, true, 0.45);
        else if (s === 3 || s === 6) frame(g, x, false, 0.24, 0.3);
        else if (s === 4) frame(g, x, true, 0.3);
        else if (s % 2) frame(g, x, false, 0.08, 0.4);
      });
    }
    [[3, 74, 2], [5, 76, 1], [6, 77, 3], [9, 76, 1], [10, 74, 2], [14, 73, 2], [16, 74, 3], [20, 81, 3], [23, 79, 1], [24, 77, 2], [26, 76, 2], [28, 74, 4]]
      .forEach(([b, m, d]) => at(t0 + b * step, (g, x) => {
        for (let k = 0; k < Math.min(5, d * 3); k++) pluck(g, x + k * step * 0.33, m, 0.16 - k * 0.018, 0.8, 0.25);   // tremolo qanun
      }));
    [0.05, 0.4, 0.75].forEach((p, i) => at(t0 + len * p, (g, x) => bell(g, x, hz([86, 81, 89][i]), 0.08, 2.2, 0.8, i % 2 ? 0.6 : -0.6)));
  }

  function regionPeaks(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [50, 57, 62], len, 0.03, 1.8);
      subSwell(g, x, len, 36.7, 0.28, 1.6);
      noise(g, x, { filter: 'bandpass', ff: 1300, ff2: 2200, q: 3, len, a: len * 0.45, peak: 0.09, rev: 0.4 }); // high wind
    });
    const beat = len / 10;
    [[0, 587.33, -0.5], [3, 440, 0.5], [6, 659.25, 0]].forEach(([b, f, pan]) => at(t0 + b * beat, (g, x) => bowl(g, x, f, 0.13, 3.2, pan)));
    [[0.5, 50, 3], [3.8, 53, 2], [6, 57, 2], [8, 50, 2.4]].forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => horn(g, x, m, d * beat, 0.11, -0.15)));
    [[1, 74, 1.5], [2.5, 77, 1], [4, 79, 1.5], [6, 81, 1], [7, 84, 1], [8, 81, 2]]
      .forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => flute(g, x, m, d * beat + 0.3, 0.13, 0.25, 0.95)));
    for (let i = 0; i < 10; i += 2) at(t0 + i * beat, (g, x) => { taiko(g, x, i % 4 ? 0.22 : 0.34, 68, 0.9); });
  }

  function regionAegean(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [50, 57, 66], len, 0.028, 1.4);
      subSwell(g, x, len, 36.7, 0.24, 1.4);
      noise(g, x, { filter: 'bandpass', ff: 700, ff2: 1900, q: 0.6, len: len * 0.55, a: len * 0.3, peak: 0.13, rev: 0.4 });   // surf
    });
    const step = len / 36;                       // three bars of lilting 12/8
    const lyre = [62, 69, 74, 66, 69, 74, 68, 73, 76, 69, 74, 78];
    for (let i = 0; i < 34; i++) {
      at(t0 + i * step, (g, x) => {
        pluck(g, x, lyre[i % 12], i % 3 === 0 ? 0.19 : 0.12, 0.9, i % 2 ? 0.3 : -0.3);
        if (i % 6 === 0) frame(g, x, true, 0.4);
        else if (i % 3 === 0) frame(g, x, false, 0.22, 0.3);
        else if (i % 3 === 2) frame(g, x, false, 0.08, -0.3);
      });
    }
    [[0, 81, 3], [3, 80, 1], [4, 81, 2], [6, 85, 3], [9, 83, 3], [12, 81, 2], [14, 80, 1], [15, 78, 3], [18, 76, 2], [20, 78, 1], [21, 80, 3], [24, 81, 3], [27, 85, 3], [30, 86, 5]]
      .forEach(([b, m, d]) => at(t0 + b * step, (g, x) => aulos(g, x, m - 12, d * step + 0.1, 0.11, 0.1)));
  }

  function regionFjord(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [40, 47, 52], len, 0.032, 1.8);
      subSwell(g, x, len, 41.2, 0.3, 1.4);
      harpa(g, x, 52, len, 0.085, -0.4);                                   // drone string
      noise(g, x, { filter: 'bandpass', ff: 500, ff2: 1100, q: 1.8, len, a: len * 0.4, peak: 0.13, rev: 0.4 });
    });
    const beat = len / 10;
    for (let i = 0; i < 10; i++) {
      at(t0 + i * beat, (g, x) => {
        if (i % 2 === 0) taiko(g, x, i % 4 ? 0.34 : 0.48, 62, 0.9);
        else frame(g, x, true, 0.42);
        frame(g, x + beat * 0.66, false, 0.16, 0.3);
      });
    }
    [[0.5, 64, 1.5], [2, 67, 1], [3, 66, 1], [4, 71, 2], [6, 72, 0.7], [6.7, 71, 0.8], [7.5, 67, 1], [8.5, 64, 1.8]]
      .forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => harpa(g, x, m, d * beat + 0.2, 0.15, 0.2)));
    [[1, 52], [5, 59]].forEach(([b, m]) => at(t0 + b * beat, (g, x) => horn(g, x, m, 2.4, 0.09, 0.4)));
    [0.25, 0.65].forEach(p => at(t0 + len * p, (g, x) => [1567.98, 1975.5, 2349.3].forEach((f, i) =>
      tone(g, x + i * 0.2, { f, len: 2.2, a: 0.8, peak: 0.035, vib: 0.012, rev: 0.8, pan: (i - 1) * 0.6 }))));   // aurora
  }

  function regionKyoto(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [50, 57, 63], len, 0.026, 2);
      subSwell(g, x, len, 36.7, 0.26, 1.6);
      noise(g, x, { filter: 'bandpass', ff: 1800, ff2: 2800, q: 1.4, len, a: len * 0.45, peak: 0.07, rev: 0.5 });   // wind in blossom
    });
    const step = len / 24;
    [62, 69, 70, 69, 64, 65, 69, 74, 70, 69, 65, 64, 62, 69, 74, 76, 77, 76, 74, 70, 69, 65, 64, 62]
      .forEach((m, i) => at(t0 + i * step, (g, x) => koto(g, x, m, i % 4 === 0 ? 0.22 : 0.15, 1.4, i % 2 ? 0.3 : -0.3)));
    [[1, 69, 4], [6, 70, 2], [9, 74, 4], [14, 76, 2], [17, 77, 3], [20.5, 74, 4]]
      .forEach(([b, m, d]) => at(t0 + b * step, (g, x) => shaku(g, x, m, d * step + 0.3, 0.14, 0.15)));
    [0, 8, 16, 20].forEach((b, i) => at(t0 + b * step, (g, x) => taiko(g, x, i ? 0.4 : 0.5, 60, 1.2)));
    [22, 22.6, 23.1, 23.55].forEach((b, i) => at(t0 + b * step, (g, x) => taiko(g, x, 0.2 + i * 0.07, 82, 0.4)));
  }

  function regionAndes(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [52, 59, 64], len, 0.028, 1.6);
      subSwell(g, x, len, 41.2, 0.28, 1.4);
      noise(g, x, { filter: 'bandpass', ff: 700, ff2: 1500, q: 2.2, len, a: len * 0.4, peak: 0.11, rev: 0.45 });    // thin air
    });
    const beat = len / 16;
    const chords = [[64, 67, 71], [62, 67, 71], [64, 69, 72], [64, 67, 71]];
    for (let i = 0; i < 16; i++) {
      at(t0 + i * beat, (g, x) => {
        strum(g, x, chords[Math.floor(i / 4)], 0.08, false, -0.3);
        strum(g, x + beat * 0.5, chords[Math.floor(i / 4)], 0.05, true, -0.3);
        if (i % 2 === 0) taiko(g, x, i % 4 ? 0.3 : 0.45, 66, 0.8);        // bombo
        else knock(g, x + beat * 0.5, 620, 0.13, 0.2, 0.3);
      });
    }
    [[1, 76, 1.5], [2.5, 79, 0.5], [3, 81, 2], [5, 83, 1.5], [6.5, 81, 0.5], [7, 79, 2], [9, 86, 1.5], [10.5, 83, 0.5], [11, 81, 1], [12, 79, 1], [13, 76, 3]]
      .forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => {
        flute(g, x, m, d * beat + 0.2, 0.15, 0.25, 0.955);                 // zampona: two hocketing rows
        noise(g, x, { filter: 'bandpass', ff: hz(m), q: 9, len: 0.14, a: 0.01, peak: 0.2, rev: 0.4, pan: 0.25 });
      }));
  }

  function regionRaj(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [50, 57, 62], len, 0.026, 1.6);
      subSwell(g, x, len, 36.7, 0.26, 1.4);
      [50, 57, 62].forEach((m, i) => tone(g, x, { type: 'sawtooth', f: hz(m), detune: i * 4, len, a: 1.2, hold: len - 2.6, peak: 0.04, filter: 'bandpass', ff: 900, ff2: 1800, q: 2, rev: 0.6, pan: (i - 1) * 0.5 }));   // tanpura
    });
    const beat = len / 16;
    for (let i = 0; i < 16; i++) {
      at(t0 + i * beat, (g, x) => {
        tabla(g, x, i % 4 === 1 || i % 4 === 2, i % 4 === 0 ? 0.34 : 0.2, -0.2);
        tabla(g, x + beat * 0.5, true, 0.1, 0.3);
        if (i % 4 === 3) { tabla(g, x + beat * 0.25, true, 0.14, 0.2); tabla(g, x + beat * 0.75, true, 0.18, 0.2); }
      });
    }
    [[0.5, 62, 1.5], [2, 63, 1], [3, 66, 2], [5, 67, 1], [6, 69, 2], [8, 70, 1], [9, 73, 1], [10, 74, 2], [12, 73, 0.5], [12.5, 70, 0.5], [13, 69, 1], [14, 66, 0.5], [14.5, 63, 0.5], [15, 62, 1]]
      .forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => sitar(g, x, m, d * beat + 0.6, 0.17, 0.15)));
    [4, 12].forEach(b => at(t0 + b * beat, (g, x) => sparkle(g, x, 86, 6, 0.07, 0.05)));      // mirror mosaics
  }

  function regionVenice(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [50, 57, 65], len, 0.028, 1.6);
      subSwell(g, x, len, 36.7, 0.26, 1.4);
      noise(g, x, { filter: 'bandpass', ff: 550, ff2: 1100, q: 1.2, len: len * 0.6, a: len * 0.3, peak: 0.08, rev: 0.45 });   // canal
    });
    const step = len / 36;                                  // barcarolle: six beats of three
    const bass = [[50, 57, 62, 65, 62, 57], [45, 57, 61, 64, 61, 57], [46, 58, 62, 65, 62, 58], [45, 57, 61, 64, 67, 61]];
    for (let i = 0; i < 36; i++) {
      at(t0 + i * step, (g, x) => {
        harpsi(g, x, bass[Math.floor(i / 9)][i % 6] + 12, i % 3 === 0 ? 0.13 : 0.08, 0.7, i % 2 ? 0.3 : -0.3);
        if (i % 6 === 0) taiko(g, x, 0.3, 70, 0.8);
        else if (i % 6 === 3) frame(g, x, true, 0.26);
      });
    }
    [[0, 74, 3], [3, 77, 2], [5, 76, 1], [6, 81, 5], [12, 79, 2], [14, 77, 1], [15, 76, 3], [18, 74, 3], [21, 82, 3], [24, 81, 2], [26, 79, 1], [27, 73, 3], [30, 74, 6]]
      .forEach(([b, m, d]) => at(t0 + b * step, (g, x) => mandolin(g, x, m, d * step, 0.15, 0.1)));
    [9, 27].forEach(b => at(t0 + b * step, (g, x) => bell(g, x, 587.33, 0.08, 2.2, 0.8, b > 10 ? 0.5 : -0.5)));
  }

  function regionRapa(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [53, 60, 65], len, 0.028, 1.6);
      subSwell(g, x, len, 43.65, 0.28, 1.4);
      noise(g, x, { filter: 'bandpass', ff: 450, ff2: 1600, q: 0.6, len: len * 0.55, a: len * 0.3, peak: 0.15, rev: 0.4 });   // surf
    });
    at(t0, (g, x) => conch(g, x, 60, 2.2, 0.17, -0.3));
    at(t0 + len * 0.52, (g, x) => conch(g, x, 65, 2.0, 0.15, 0.35));
    const beat = len / 16;
    const chords = [[65, 69, 72], [65, 70, 74], [67, 72, 76], [65, 69, 72]];
    for (let i = 0; i < 16; i++) {
      at(t0 + i * beat, (g, x) => {
        const c = chords[Math.floor(i / 4)];
        strum(g, x, c, 0.06, false, -0.25);
        strum(g, x + beat * 0.66, c, 0.045, true, -0.25);
        slit(g, x, i % 4 === 0 ? 220 : 330, 0.26, 0.3);
        slit(g, x + beat * 0.5, 392, 0.14, 0.45);
        if (i % 4 === 3) slit(g, x + beat * 0.75, 294, 0.2, 0.15);
        if (i % 2 === 0) taiko(g, x, i % 4 ? 0.28 : 0.42, 64, 0.8);
      });
    }
    [[1, 77, 2], [3, 81, 1], [4, 84, 3], [8, 82, 1.5], [9.5, 81, 0.5], [10, 79, 2], [12, 81, 1], [13, 77, 3]]
      .forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => flute(g, x, m, d * beat + 0.3, 0.13, 0.15, 0.95)));
  }

  function regionSavanna(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [55, 62, 67], len, 0.03, 1.8);
      subSwell(g, x, len, 49, 0.26, 1.4);
      noise(g, x, { filter: 'bandpass', ff: 1400, ff2: 2400, q: 1.4, len, a: len * 0.45, peak: 0.07, rev: 0.4 });   // grass
    });
    const step = len / 36;                                  // 12/8, three bars
    const mbira = [67, 74, 71, 79, 74, 71, 69, 76, 72, 81, 76, 72];
    const kit = ['bass', '', 'slap', 'tone', 'tone', 'bass', 'bass', '', 'slap', 'tone', 'slap', 'slap'];
    for (let i = 0; i < 36; i++) {
      at(t0 + i * step, (g, x) => {
        kalimba(g, x, mbira[i % 12], i % 3 === 0 ? 0.16 : 0.1, i % 2 ? 0.35 : -0.35);
        if (kit[i % 12]) djembe(g, x, kit[i % 12], 0.22, 0.15);
        if (i % 3 === 0) noise(g, x, { filter: 'highpass', ff: 5500, len: 0.06, a: 0.015, peak: 0.1, pan: -0.4 });   // shaker
      });
    }
    // balafon calls, voices answer
    [[0, 79], [1, 83], [2, 86], [3, 83], [4, 81], [12, 84], [13, 86], [14, 88], [15, 86], [16, 83], [24, 86], [25, 83], [26, 81], [27, 79], [28, 74], [30, 79]]
      .forEach(([b, m]) => at(t0 + b * step, (g, x) => mallet(g, x, m - 12, 0.3, 0.6, 0.2)));
    [[6, [67, 71]], [18, [69, 72]], [31, [67, 74]]].forEach(([b, ch]) => at(t0 + b * step, (g, x) => choir(g, x, ch, 1.3, 0.05, 0.12)));
  }

  function regionSteppe(at, t0, len) {
    at(t0, (g, x) => {
      throat(g, x, 40, len, 0.085, -0.1);
      choir(g, x, [52, 59, 64], len, 0.022, 1.8);
      subSwell(g, x, len, 41.2, 0.24, 1.4);
      noise(g, x, { filter: 'bandpass', ff: 600, ff2: 1500, q: 0.9, len, a: len * 0.4, peak: 0.13, rev: 0.4 });   // wind
    });
    const beat = len / 16;
    for (let i = 0; i < 16; i++) {
      at(t0 + i * beat, (g, x) => {
        [0, 0.5, 0.75].forEach((d, j) => knock(g, x + d * beat, j ? 420 : 330, j ? 0.14 : 0.24, 0.2, j ? 0.3 : -0.3));
        pluck(g, x, i % 4 < 2 ? 52 : 59, 0.09, 0.4, -0.35);
        if (i % 2 === 0) taiko(g, x, i % 8 ? 0.28 : 0.45, 62, 0.8);
      });
    }
    [[0, 64, 1.5], [1.5, 71, 2.5], [4, 74, 1], [5, 71, 1], [6, 69, 2], [8, 76, 3], [11, 74, 0.5], [11.5, 76, 0.5], [12, 81, 2], [14, 76, 2]]
      .forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => fiddle(g, x, m, d * beat + 0.25, 0.085, 0.15)));
    at(t0 + len * 0.72, (g, x) => horn(g, x, 52, 2, 0.06, -0.4));
  }

  function regionCeltic(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [50, 57, 62], len, 0.03, 1.8);
      subSwell(g, x, len, 36.7, 0.22, 1.4);
      horn(g, x, 38, len, 0.028, -0.2);                                       // pipes' drone
      noise(g, x, { filter: 'highpass', ff: 3000, len, a: 2, hold: len * 0.5, peak: 0.05, rev: 0.3 });   // rain
    });
    const step = len / 36;                                 // 6/8, six bars
    const harp = [62, 69, 74, 67, 71, 74, 60, 67, 72, 62, 69, 74];
    for (let i = 0; i < 36; i++) {
      at(t0 + i * step, (g, x) => {
        if (i >= 6) bodhran(g, x, i % 3 === 0, i < 18 ? 0.24 : 0.34, 0.2);
        pluck(g, x, harp[i % 12], i % 3 === 0 ? 0.11 : 0.075, 0.9, -0.35);
      });
    }
    let b = 0;
    [[74, 3], [76, 1], [77, 2], [81, 3], [79, 2], [83, 1], [81, 2], [77, 1], [76, 3], [74, 2], [76, 1], [79, 3], [81, 2], [84, 1], [83, 2], [79, 1], [86, 6]]
      .forEach(([m, d]) => { const s = b; b += d; if (s < 36) at(t0 + s * step, (g, x) => whistle(g, x, m, d * step + 0.12, 0.13, 0.15)); });
  }

  function regionAbyss(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [48, 55, 64, 66], len, 0.03, 2);
      choir(g, x + len * 0.5, [60, 67, 71, 78], len * 0.5, 0.024, 1.5);
      subSwell(g, x, len, 32.7, 0.3, 1.4);
      noise(g, x, { brown: true, filter: 'bandpass', ff: 380, ff2: 700, q: 0.8, len, a: len * 0.4, peak: 0.22, rev: 0.5 });   // the deep
    });
    at(t0 + 0.2, (g, x) => whaleSong(g, x, 220, 3.6, 0.085, -0.45));
    at(t0 + len * 0.55, (g, x) => whaleSong(g, x, 294, 3, 0.06, 0.5));
    const beat = len / 16;
    const ost = [60, 66, 72, 66];
    for (let i = 0; i < 16; i++) {
      at(t0 + i * beat, (g, x) => {
        if (i % 2 === 0) thump(g, x, 60, 0.28, 0.4);
        if (i >= 6) {
          for (let k = 0; k < 4; k++) tone(g, x + k * beat / 4, { type: 'sawtooth', f: hz(ost[k] + (i >= 12 ? 2 : 0)), len: beat * 0.28, peak: 0.035 + i * 0.0022, filter: 'lowpass', ff: 2400, rev: 0.3, pan: k % 2 ? 0.3 : -0.3 });
          taiko(g, x, 0.16 + i * 0.018, 50, 0.7);
        }
        if (i % 2) bubble(g, x, 500 + (i * 137) % 900, 0.035, i % 4 === 1 ? 0.5 : -0.5);
      });
    }
    [[0, 78], [2, 83], [4, 81], [6, 86], [8, 88], [10, 86], [12, 90], [14, 95]]
      .forEach(([b, m], i) => at(t0 + b * beat, (g, x) => bell(g, x, hz(m), 0.1, 2.6, 0.75, i % 2 ? 0.4 : -0.4)));
    [[8, [60, 64, 67]], [12, [62, 66, 69]], [14, [64, 68, 71]]]
      .forEach(([b, ch]) => at(t0 + b * beat, (g, x) => brassHit(g, x, ch, beat * 2.4, 0.03)));
  }

  function regionDelta(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [48, 55, 62], len, 0.024, 1.8);
      subSwell(g, x, len, 32.7, 0.2, 1.4);
      noise(g, x, { filter: 'bandpass', ff: 500, ff2: 1100, q: 0.8, len, a: len * 0.3, hold: len * 0.4, peak: 0.1, rev: 0.4 });   // river
    });
    const beat = len / 16;
    const keys = [72, 77, 79, 77, 74, 79, 82, 79];
    for (let i = 0; i < 16; i++) {
      at(t0 + i * beat, (g, x) => {
        gamelan(g, x, keys[i % 8], 0.11, -0.3);
        gamelan(g, x + beat / 2, keys[(i + 3) % 8] + (i >= 8 ? 12 : 0), 0.07, 0.35);
        if (i % 4 === 0) bronze(g, x, 130.8, 0.07, 2.6, 1);
        if (i % 2) noise(g, x, { filter: 'bandpass', ff: 700, q: 2.5, len: 0.3, a: 0.1, peak: 0.14, pan: i % 4 === 1 ? -0.5 : 0.5, rev: 0.3 });
      });
    }
    [[0, 72, 2], [2, 74, 1], [3, 77, 3], [6, 79, 2], [8, 82, 3], [11, 79, 1], [12, 77, 2], [14, 84, 2.5]]
      .forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => fiddle(g, x, m, d * beat + 0.2, 0.075, 0.15)));
  }

  function regionCanyon(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [52, 59, 64], len, 0.022, 1.8);
      subSwell(g, x, len, 41.2, 0.22, 1.4);
      noise(g, x, { filter: 'bandpass', ff: 750, ff2: 1500, q: 1.8, len, a: len * 0.45, peak: 0.11, rev: 0.4 });   // dry wind
    });
    const beat = len / 16;
    for (let i = 0; i < 16; i++) {
      at(t0 + i * beat, (g, x) => {
        twang(g, x, i % 4 < 2 ? 52 : 59, 0.15, 0.8, -0.3);
        if (i % 2) twang(g, x + beat / 2, 64, 0.08, 0.5, 0.3);
        if (i % 2 === 0) taiko(g, x, i % 8 ? 0.26 : 0.42, 70, 0.8);
        if (i >= 8) [0, 0.5, 0.75].forEach((d, j) => knock(g, x + d * beat, j ? 480 : 370, j ? 0.09 : 0.16, 0.2, j ? 0.4 : -0.1));
        if (i % 4 === 3) rattleShake(g, x, 0.18, 0.45);
      });
    }
    [[0, 71, 1.5], [1.5, 74, 0.5], [2, 76, 3], [5, 74, 1], [6, 71, 2], [8, 76, 1.5], [9.5, 79, 0.5], [10, 83, 3], [13, 81, 1], [14, 76, 2.5]]
      .forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => flute(g, x, m, d * beat + 0.2, 0.14, 0.15, 0.9)));
    at(t0 + len * 0.66, (g, x) => noise(g, x, { brown: true, filter: 'lowpass', ff: 700, ff2: 150, len: 2.4, a: 0.05, peak: 0.3, rev: 0.7 }));   // thunder
  }

  function regionAstral(at, t0, len) {
    at(t0, (g, x) => {
      choir(g, x, [53, 60, 69, 71], len, 0.028, 1.8);
      choir(g, x + len * 0.5, [65, 72, 76, 83], len * 0.5, 0.026, 1.4);
      subSwell(g, x, len, 43.65, 0.28, 1.4);
    });
    const beat = len / 16;
    const arp = [65, 72, 76, 81, 83, 81, 76, 72];
    for (let i = 0; i < 32; i++) {
      at(t0 + i * beat / 2, (g, x) => celesta(g, x, arp[i % 8] + (i >= 16 ? 2 : 0), 0.05 + i * 0.0014, 0.9, i % 2 ? 0.6 : -0.6));
    }
    [[0, 81, 3], [3, 83, 1], [4, 84, 3], [8, 88, 3], [11, 90, 1], [12, 91, 4]].forEach(([b, m, d]) => at(t0 + b * beat, (g, x) => {
      horn(g, x, m - 24, d * beat + 0.3, 0.05, -0.2);
      bell(g, x, hz(m), 0.1, 2.4, 0.7, 0.3);
    }));
    for (let i = 8; i < 16; i++) at(t0 + i * beat, (g, x) => taiko(g, x, 0.18 + (i - 8) * 0.04, i % 4 === 3 ? 73 : 55, 0.8));
    [[12, [67, 71, 74]], [14, [69, 73, 76]]].forEach(([b, ch]) => at(t0 + b * beat, (g, x) => brassHit(g, x, ch, beat * 2.4, 0.034)));
    [5, 10.5].forEach((b, i) => at(t0 + b * beat, (g, x) => noise(g, x, { filter: 'bandpass', ff: 6000, ff2: 900, q: 6, len: 1.1, a: 0.1, peak: 0.2, rev: 0.7, pan: i ? 0.6 : -0.6 })));
  }

  const CUES = {
    cue_opening: { len: 30, beats: { needle: 1.0, dunes: 3, jungle: 10.5, bazaar: 18, riser: 24.4, title: 26 }, build(at) {
      at(0, (g, x) => { subSwell(g, x, 3.1, 36.7, 0.55, 2.4); noise(g, x, { brown: true, filter: 'lowpass', ff: 200, ff2: 700, len: 3, a: 2.5, peak: 0.4, rev: 0.4 }); });
      at(1.0, (g, x) => { bell(g, x, 1760, 0.16, 2.4, 0.9); tone(g, x, { f: 3520, len: 1.8, a: 0.3, peak: 0.05, vib: 0.01, rev: 0.9 }); });
      at(1.6, (g, x) => riser(g, x, 1.4, 0.3));
      impact(at, 3);
      regionDunes(at, 3, 7.5);
      at(9.5, (g, x) => riser(g, x, 1.0, 0.26));
      impact(at, 10.5, 0.9);
      regionJungle(at, 10.5, 7.5);
      at(17, (g, x) => riser(g, x, 1.0, 0.26));
      impact(at, 18, 0.9);
      regionBazaar(at, 18, 7);
      at(24.4, (g, x) => { riser(g, x, 1.6, 0.42); subSwell(g, x, 1.65, 55, 0.45, 1.5); });
      for (let i = 0; i < 10; i++) at(24.9 + i * 0.105, (g, x) => taiko(g, x, 0.14 + i * 0.035, 80, 0.3));
      // the logo
      impact(at, 26, 1.15);
      at(26, (g, x) => {
        brassHit(g, x, [38, 50, 57, 62, 66], 3.2, 0.055);
        choir(g, x, [62, 66, 69, 74], 4, 0.04, 0.12);
        [74, 81, 86, 90].forEach((m, i) => bell(g, x + i * 0.07, hz(m), 0.15, 3.6, 0.7, (i - 1.5) * 0.4));
        sparkle(g, x + 0.5, 86, 10, 0.11, 0.05);
      });
    } },
    cue_region_dunes: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionDunes, [50, 57, 62, 66], 38); } },
    cue_region_jungle: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionJungle, [52, 59, 64, 67], 40); } },
    cue_region_bazaar: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionBazaar, [50, 57, 62, 65], 38); } },
    cue_region_peaks: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionPeaks, [50, 57, 62, 65], 38); } },
    cue_region_aegean: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionAegean, [50, 57, 62, 66], 38); } },
    cue_region_fjord: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionFjord, [52, 59, 64, 67], 40); } },
    cue_region_kyoto: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionKyoto, [50, 57, 62, 63], 38); } },
    cue_region_andes: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionAndes, [52, 59, 64, 67], 40); } },
    cue_region_raj: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionRaj, [50, 57, 62, 66], 38); } },
    cue_region_venice: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionVenice, [50, 57, 62, 65], 38); } },
    cue_region_rapa: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionRapa, [53, 60, 65, 69], 41); } },
    cue_region_savanna: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionSavanna, [55, 62, 67, 71], 43); } },
    cue_region_steppe: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionSteppe, [52, 59, 64, 71], 40); } },
    cue_region_celtic: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionCeltic, [50, 57, 62, 69], 38); } },
    cue_region_abyss: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionAbyss, [48, 55, 64, 66], 36); } },
    cue_region_delta: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionDelta, [48, 55, 62, 65], 36); } },
    cue_region_canyon: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionCanyon, [52, 59, 64, 71], 40); } },
    cue_region_astral: { len: 14, beats: { name: 3.5, line1: 5, impact: 11 }, build(at) { regionCue(at, regionAstral, [53, 60, 69, 71], 41); } },
    cue_travel: { len: 1.6, short: true, beats: { impact: 0.75 }, build(at) {
      at(0, (g, x) => { whoosh(g, x, 1.3, 180, 3200, 0.55); whoosh(g, x + 0.1, 1.1, 700, 6000, 0.18, 0.5); subSwell(g, x, 1.4, 49, 0.4, 0.6); });
      at(0.75, (g, x) => { taiko(g, x, 0.55, 55, 0.8); noise(g, x, { filter: 'highpass', ff: 2500, len: 0.7, a: 0.1, peak: 0.12, rev: 0.5 }); });
    } },
    cue_boss: { len: 8.5, beats: { dark: 0, eyes: 3.0, name: 4.2, roar: 5.6, impact: 7.6 }, build(at) {
      at(0, (g, x) => {
        taiko(g, x, 0.6, 42, 1.8);
        subSwell(g, x, 7.6, 36.7, 0.5, 4);
        choir(g, x + 0.3, [38, 45, 50, 51], 6.5, 0.04, 3);
      });
      [1.2, 2.3, 3.0, 3.6, 4.2].forEach((t, i) => at(t, (g, x) => taiko(g, x, 0.35 + i * 0.08, 55, 0.9)));
      at(3.0, (g, x) => { bell(g, x, 622, 0.2, 2.6, 0.8); tone(g, x, { f: 1244, f2: 1320, len: 1.8, a: 0.5, peak: 0.07, vib: 0.02, rev: 0.7 }); });
      at(4.2, (g, x) => { brassHit(g, x, [38, 45, 50, 51], 1.4, 0.06); taiko(g, x, 0.7, 48, 1.4); });
      at(5.6, (g, x) => SFX_FN.boss_roar(g, x));
      at(6.3, (g, x) => riser(g, x, 1.3, 0.34));
      impact(at, 7.6, 1.1);
    } },
    cue_ask: { len: 2.2, short: true, beats: { impact: 0.5 }, build(at) {
      at(0, (g, x) => { riser(g, x, 0.48, 0.24); subSwell(g, x, 2.2, 55, 0.4, 0.4); });
      at(0.5, (g, x) => {
        taiko(g, x, 0.5, 46, 1.4);
        choir(g, x, [57, 58, 64], 1.7, 0.03, 0.15);
        bell(g, x, 440, 0.2, 1.7, 0.85, -0.3); bell(g, x + 0.3, 466, 0.14, 1.4, 0.85, 0.3);
      });
    } },
    cue_victory: { len: 9.5, beats: { impact: 0.3, reveal: 4.2, finale: 6.0 }, build(at) {
      // slow-motion crumble, then light breaks through
      at(0, (g, x) => { grind(g, x, 2.2, 0.4); subSwell(g, x, 2.4, 49, 0.45, 0.2); });
      impact(at, 0.3, 0.8);
      at(1.6, (g, x) => riser(g, x, 1.4, 0.3));
      [[3.0, [50, 62, 66, 69]], [4.2, [55, 67, 71, 74]], [5.1, [57, 69, 73, 76]]].forEach(([t, ch]) => at(t, (g, x) => {
        brassHit(g, x, ch, t < 4 ? 1.1 : 0.8, 0.055);
        choir(g, x, ch.slice(1), 1.4, 0.03, 0.15);
        taiko(g, x, 0.6, 58, 1.0);
      }));
      at(4.2, (g, x) => [81, 86, 90, 93].forEach((m, i) => bell(g, x + i * 0.11, hz(m), 0.12, 2.6, 0.75, (i - 1.5) * 0.4)));
      impact(at, 6.0, 1.0);
      at(6.0, (g, x) => {
        brassHit(g, x, [50, 57, 62, 66, 69], 2.8, 0.05);
        choir(g, x, [62, 66, 69, 74], 3.4, 0.038, 0.1);
        bell(g, x, hz(86), 0.2, 3, 0.75);
        sparkle(g, x + 0.4, 86, 12, 0.13, 0.055);
      });
    } },
    cue_defeat: { len: 5, beats: { name: 2.2, impact: 3.0 }, build(at) {
      at(0, (g, x) => { taiko(g, x, 0.65, 42, 1.8); subSwell(g, x, 5, 36.7, 0.4, 0.8); });
      at(0.1, (g, x) => noise(g, x, { brown: true, filter: 'lowpass', ff: 700, ff2: 120, len: 4.6, a: 0.8, peak: 0.45, rev: 0.5 }));
      [[0.4, 69, 1.0], [1.3, 67, 0.8], [2.0, 63, 0.9], [2.9, 62, 2.0]].forEach(([t, m, d]) => at(t, (g, x) => flute(g, x, m, d, 0.2, -0.1, 0.94)));
      at(0.5, (g, x) => choir(g, x, [50, 53, 57], 4.2, 0.032, 1.2));
      at(3.0, (g, x) => { taiko(g, x, 0.4, 38, 2); bell(g, x, 146.8, 0.16, 2, 0.8); crackle(g, x, 1.5, 14, 0.09); });
    } },
    cue_mastery: { len: 2.6, short: true, beats: { sweep: 0.3, stamp: 0.85 }, build(at) {
      at(0, (g, x) => { whoosh(g, x, 0.8, 800, 8000, 0.2); riser(g, x, 0.8, 0.14); sparkle(g, x + 0.2, 79, 7, 0.085, 0.08); });
      at(0.85, (g, x) => { taiko(g, x, 0.7, 60, 0.9); SFX_FN.card_master(g, x); choir(g, x, [60, 67, 72, 76], 1.7, 0.028, 0.08); });
    } },
    cue_title_hit: { len: 3.4, short: true, beats: { impact: 0 }, build(at) {
      impact(at, 0, 1.05);
      at(0, (g, x) => {
        brassHit(g, x, [38, 50, 57, 62], 2.0, 0.05);
        choir(g, x, [62, 66, 69], 2.8, 0.035, 0.06);
        [74, 81, 86].forEach((m, i) => bell(g, x + 0.05 * i, hz(m), 0.15, 2.8, 0.75, (i - 1) * 0.45));
      });
    } },
  };

  // 14 s: establishing bed (0-3.5), the region's music, landing chord at 11 s
  function regionCue(at, region, chord, bass) {
    at(0, (g, x) => {
      subSwell(g, x, 3.6, hz(bass - 12), 0.45, 2.4);
      whoosh(g, x, 3.0, 150, 2200, 0.28);
    });
    at(2.0, (g, x) => riser(g, x, 1.45, 0.3));
    impact(at, 3.5, 0.95);
    region(at, 3.5, 7.5);
    at(9.9, (g, x) => riser(g, x, 1.05, 0.25));
    impact(at, 11, 0.9);
    at(11, (g, x) => {
      brassHit(g, x, chord, 2.4, 0.042);
      choir(g, x, chord.map(m => m + 12), 3, 0.028, 0.15);
      bell(g, x, hz(bass + 48), 0.16, 2.8, 0.75);
    });
  }

  function cueEvents(name) {
    const ev = [];
    CUES[name].build((t, fn) => ev.push({ t, fn }));
    return ev.sort((a, b) => a.t - b.t);
  }

  const running = new Set(); // { name, group, timer, end, done }

  function finishCue(q, fade) {
    if (!running.delete(q)) return;
    clearInterval(q.timer);
    if (fade) killGroup(q.group, fade);
    else setTimeout(function drop() { if (q.group.src.size) setTimeout(drop, 1000); else releaseGroup(q.group); }, 500);
    duckSync();
    q.done();
  }

  function cue(name) {
    if (!Object.prototype.hasOwnProperty.call(CUES, name) || !soundOn()) return Promise.resolve();
    const r = getRig();
    if (!r) return Promise.resolve();
    const def = CUES[name];
    // long cues replace each other; short stingers layer on top
    if (!def.short) running.forEach(q => finishCue(q, 0.35));
    else running.forEach(q => { if (q.name === name) finishCue(q, 0.15); });

    return new Promise(done => {
      let group, ev;
      try { group = makeGroup(r, 0.9); phoneEQ(group); ev = cueEvents(name); } catch (e) { console.warn('RelicAudio.cue failed:', e); done(); return; }
      group.k = 1; // scores stay in tune with the zone music
      const t0 = r.c.currentTime + 0.06;
      const q = { name, group, done, timer: 0, end: t0 + def.len };
      let i = 0;
      const tick = () => {
        try {
          while (i < ev.length && t0 + ev[i].t < r.c.currentTime + 1.4) {
            const e = ev[i++];
            e.fn(group, Math.max(t0 + e.t, r.c.currentTime));
          }
        } catch (err) { console.warn('RelicAudio.cue failed:', name, err); i = ev.length; }
        if (!soundOn()) finishCue(q, 0.2);
        else if (r.c.currentTime >= q.end) finishCue(q, 0);
      };
      running.add(q);
      q.timer = setInterval(tick, 100);
      duckSync();
      tick();
      // a suspended context never advances; still settle the promise
      setTimeout(() => finishCue(q, 0.2), (def.len + 2) * 1000);
    });
  }

  function cueStop() { running.forEach(q => finishCue(q, 0.3)); }

  // ---------- ducking ----------
  let speaking = false;
  function duckSync() {
    const cueOn = running.size > 0;
    const longCue = [...running].some(q => !CUES[q.name].short);
    if (typeof MusicManager !== 'undefined' && MusicManager.dim) {
      // zone music halts under a long cue, dips under a stinger or a voice
      MusicManager.dim('relic-cue', longCue ? 0 : cueOn ? 0.35 : 1, cueOn ? 0.15 : 0.9);
      MusicManager.dim('relic-voice', speaking ? 0.45 : 1, speaking ? 0.12 : 0.5);
    }
    if (amb && !amb.group.dead) {
      const level = (cueOn ? 0.25 : 1) * (speaking ? 0.55 : 1);
      const t = amb.group.c.currentTime;
      [amb.group.d, amb.group.w].forEach(n => {
        n.gain.cancelScheduledValues(t);
        n.gain.setValueAtTime(n.gain.value, t);
        n.gain.linearRampToValueAtTime(level, t + 0.4);
      });
    }
  }

  // ---------- ambience ----------
  // continuous looping layer with an optional slow LFO on gain / filter
  function bed(g, t, o) {
    const c = g.c;
    let s;
    if (o.osc) { s = c.createOscillator(); s.type = o.osc; s.frequency.value = o.f; }
    else { s = c.createBufferSource(); s.buffer = o.brown ? g.r.brown : g.r.white; s.loop = true; }
    let n = s;
    const made = [];
    const chain = x => { n.connect(x); made.push(x); n = x; };
    let filt = null;
    if (o.filter) {
      filt = c.createBiquadFilter(); filt.type = o.filter; filt.frequency.value = o.ff; filt.Q.value = o.q == null ? 0.7 : o.q;
      chain(filt);
    }
    const amp = c.createGain(); amp.gain.value = o.gain; chain(amp);
    if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = o.pan; chain(p); }
    n.connect(g.d);
    if (o.rev) { const send = c.createGain(); send.gain.value = o.rev; n.connect(send); send.connect(g.w); made.push(send); }
    const sources = [s];
    const lfo = (rate, depth, param) => {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = rate; lg.gain.value = depth;
      l.connect(lg); lg.connect(param);
      sources.push(l); made.push(lg);
    };
    if (o.am) lfo(o.am[0], o.am[1] * o.gain, amp.gain);
    if (o.sweep && filt) lfo(o.sweep[0], o.sweep[1], filt.frequency);
    sources.forEach(x => {
      g.src.add(x);
      x.start(t);
      x.onended = () => { g.src.delete(x); x.disconnect(); if (x === s) made.forEach(m => m.disconnect()); };
    });
  }

  const AMBIENCE = {
    dunes: {
      beds(g, t) {
        bed(g, t, { brown: true, filter: 'bandpass', ff: 380, q: 0.9, gain: 0.34, am: [0.09, 0.55], sweep: [0.063, 170], pan: -0.2 });
        bed(g, t, { filter: 'bandpass', ff: 820, q: 9, gain: 0.035, am: [0.13, 0.9], sweep: [0.05, 260], rev: 0.5, pan: 0.35 });
        bed(g, t, { osc: 'sine', f: 73.42, gain: 0.07, am: [0.11, 0.4] });
        bed(g, t, { osc: 'sine', f: 110.3, gain: 0.035, am: [0.077, 0.6] });
      },
      events: [
        { gap: [5, 11], play(g, t) {   // sand hissing off a ledge
          noise(g, t, { filter: 'highpass', ff: 3500 + Math.random() * 2000, len: 2.2, a: 0.9, peak: 0.07, pan: Math.random() * 1.6 - 0.8, rev: 0.25 });
        } },
        { gap: [14, 26], play(g, t) { flute(g, t, PHRYG_D[Math.floor(Math.random() * 6)], 2.6, 0.025, Math.random() - 0.5, 0.94); } },
      ],
    },
    jungle: {
      beds(g, t) {
        bed(g, t, { filter: 'bandpass', ff: 2600, q: 0.4, gain: 0.05, am: [0.07, 0.3], rev: 0.15 });          // soft rain
        bed(g, t, { brown: true, filter: 'lowpass', ff: 500, gain: 0.16 });
        bed(g, t, { osc: 'sine', f: 4630, gain: 0.006, am: [17, 0.95], pan: -0.6 });                           // insects
        bed(g, t, { osc: 'sine', f: 5480, gain: 0.0035, am: [23, 0.95], pan: 0.65 });
      },
      events: [
        { gap: [0.15, 0.7], play(g, t) {   // drips
          const f = 900 + Math.random() * 1800;
          tone(g, t, { f, f2: f * 1.7, len: 0.07, peak: 0.02 + Math.random() * 0.035, rev: 0.5, pan: Math.random() * 1.6 - 0.8 });
        } },
        { gap: [3, 9], play(g, t) {        // bird
          const base = 1800 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4), pan = Math.random() * 1.4 - 0.7;
          const up = Math.random() < 0.5 ? 1.45 : 0.72;
          for (let i = 0; i < n; i++) tone(g, t + i * 0.16, { f: base * (1 + i * 0.04), f2: base * up, len: 0.11, a: 0.02, peak: 0.06, rev: 0.8, pan });
        } },
        { gap: [7, 15], play(g, t) {       // frog
          [0, 0.17].forEach(d => tone(g, t + d, { type: 'sawtooth', f: 190, f2: 150, len: 0.12, a: 0.02, peak: 0.05, filter: 'bandpass', ff: 700, q: 3, vib: 0.2, vibRate: 38, rev: 0.4, pan: -0.5 }));
        } },
      ],
    },
    bazaar: {
      beds(g, t) {
        bed(g, t, { brown: true, filter: 'lowpass', ff: 320, gain: 0.2, am: [0.06, 0.4] });
        bed(g, t, { osc: 'sine', f: 146.8, gain: 0.018, am: [0.05, 0.8], rev: 0.4 });
      },
      events: [
        { gap: [0.5, 1.1], play(g, t) {    // crickets
          const pan = Math.random() < 0.5 ? -0.6 : 0.55, f = pan < 0 ? 4200 : 4650;
          for (let i = 0; i < 4; i++) tone(g, t + i * 0.045, { f, len: 0.032, a: 0.008, peak: 0.022, pan, rev: 0.25 });
        } },
        { gap: [4, 10], play(g, t) {       // far bells and chimes
          const notes = [74, 75, 78, 79, 81, 86];
          const n = 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++) bell(g, t + i * 0.35, hz(notes[Math.floor(Math.random() * notes.length)]), 0.035, 2.4, 1, Math.random() * 1.4 - 0.7);
        } },
        { gap: [9, 18], play(g, t) { [0, 0.45, 0.6].forEach(d => frame(g, t + d, d === 0, 0.05, 0.4)); } },
      ],
    },
  };

  const rnd = (a, b) => a + Math.random() * (b - a);

  Object.assign(AMBIENCE, {
    peaks: {
      beds(g, t) {
        bed(g, t, { brown: true, filter: 'bandpass', ff: 520, q: 0.8, gain: 0.26, am: [0.08, 0.6], sweep: [0.057, 260], pan: 0.2 });
        bed(g, t, { filter: 'bandpass', ff: 1500, q: 11, gain: 0.03, am: [0.11, 0.9], sweep: [0.044, 520], rev: 0.5, pan: -0.4 });
        bed(g, t, { osc: 'sine', f: 146.83, gain: 0.016, am: [0.06, 0.7], rev: 0.5 });
      },
      events: [
        { gap: [3, 8], play(g, t) {       // prayer flags snapping
          const pan = rnd(-0.7, 0.7), n = 4 + Math.floor(Math.random() * 6);
          for (let i = 0; i < n; i++) noise(g, t + i * rnd(0.07, 0.11), { filter: 'bandpass', ff: rnd(600, 1600), q: 1, len: 0.06, a: 0.012, peak: rnd(0.04, 0.1), pan });
        } },
        { gap: [7, 15], play(g, t) { bowl(g, t, [293.66, 440, 587.33, 659.25][Math.floor(Math.random() * 4)], 0.035, 5, rnd(-0.6, 0.6)); } },
        { gap: [18, 34], play(g, t) { horn(g, t, Math.random() < 0.5 ? 50 : 45, 3.6, 0.022, rnd(-0.5, 0.5)); } },
      ],
    },
    aegean: {
      beds(g, t) {
        bed(g, t, { brown: true, filter: 'lowpass', ff: 650, gain: 0.24, am: [0.11, 0.8], sweep: [0.11, 250], pan: -0.25 });   // swell
        bed(g, t, { filter: 'bandpass', ff: 1700, q: 0.5, gain: 0.04, am: [0.11, 0.92], rev: 0.25, pan: 0.2 });              // foam
        bed(g, t, { filter: 'bandpass', ff: 6200, q: 9, gain: 0.02, am: [31, 0.9], pan: 0.6 });                              // cicadas
      },
      events: [
        { gap: [0.3, 1.2], play(g, t) {   // water lapping the steps
          const f = rnd(350, 800);
          tone(g, t, { f, f2: f * 1.9, len: 0.09, a: 0.02, peak: rnd(0.015, 0.04), rev: 0.4, pan: rnd(-0.6, 0.6) });
        } },
        { gap: [5, 12], play(g, t) {      // gulls
          const pan = rnd(-0.8, 0.8), n = 2 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++) tone(g, t + i * 0.34, { type: 'sawtooth', f: rnd(1100, 1300), f2: 820, len: 0.26, a: 0.06, peak: 0.035, filter: 'bandpass', ff: 2200, q: 2.5, rev: 0.6, pan });
        } },
        { gap: [12, 24], play(g, t) { [62, 66, 69, 74].forEach((m, i) => pluck(g, t + i * 0.22, m, 0.02, 1.6, 0.4)); } },
      ],
    },
    fjord: {
      beds(g, t) {
        bed(g, t, { brown: true, filter: 'bandpass', ff: 300, q: 0.7, gain: 0.32, am: [0.07, 0.6], sweep: [0.05, 140] });
        bed(g, t, { filter: 'bandpass', ff: 950, q: 7, gain: 0.025, am: [0.1, 0.9], sweep: [0.037, 330], rev: 0.5, pan: 0.45 });
        bed(g, t, { osc: 'sine', f: 82.4, gain: 0.045, am: [0.09, 0.5] });
        bed(g, t, { osc: 'sine', f: 1318.5, gain: 0.0035, am: [0.21, 0.95], rev: 0.8, pan: -0.5 });                          // aurora
      },
      events: [
        { gap: [0.15, 0.6], play(g, t) {  // embers in the hall
          noise(g, t, { filter: 'bandpass', ff: rnd(1200, 4200), q: 3, len: rnd(0.012, 0.035), peak: rnd(0.02, 0.09), pan: rnd(-0.5, 0.1) });
        } },
        { gap: [0.8, 2.4], play(g, t) {   // water on the hull
          noise(g, t, { filter: 'bandpass', ff: rnd(400, 900), q: 2, len: 0.5, a: 0.2, peak: rnd(0.03, 0.07), pan: rnd(-0.7, 0.7) });
        } },
        { gap: [9, 20], play(g, t) {      // raven
          const pan = rnd(-0.7, 0.7);
          [0, 0.3].forEach(d => tone(g, t + d, { type: 'sawtooth', f: 520, f2: 400, len: 0.2, a: 0.03, peak: 0.04, filter: 'bandpass', ff: 1250, q: 3, vib: 0.16, vibRate: 47, rev: 0.6, pan }));
        } },
        { gap: [20, 36], play(g, t) { horn(g, t, 40, 3.8, 0.025, rnd(-0.6, 0.6)); } },
      ],
    },
  });

  Object.assign(AMBIENCE, {
    kyoto: {
      beds(g, t) {
        bed(g, t, { filter: 'bandpass', ff: 2400, q: 0.7, gain: 0.07, am: [0.09, 0.75], sweep: [0.061, 700], rev: 0.3, pan: -0.3 });  // leaves
        bed(g, t, { brown: true, filter: 'bandpass', ff: 420, q: 0.8, gain: 0.32, am: [0.07, 0.5] });
        bed(g, t, { osc: 'sine', f: 4350, gain: 0.007, am: [19, 0.95], pan: 0.6 });                                               // dusk insects
      },
      events: [
        { gap: [6, 13], play(g, t) {      // wind chime
          const n = 2 + Math.floor(Math.random() * 3), pan = rnd(-0.6, 0.6);
          for (let i = 0; i < n; i++) fm(g, t + i * rnd(0.12, 0.3), { f: [2093, 2349, 2794, 3136][Math.floor(Math.random() * 4)], ratio: 2.76, index: 0.4, len: 1.8, peak: 0.022, rev: 0.6, pan });
        } },
        { gap: [9, 17], play(g, t) {      // bamboo water clapper: trickle, then clack
          for (let i = 0; i < 7; i++) tone(g, t + i * 0.09, { f: rnd(900, 1500), f2: 1900, len: 0.05, peak: 0.018, rev: 0.4, pan: 0.45 });
          knock(g, t + 0.85, 480, 0.11, 0.55, 0.45);
        } },
        { gap: [11, 22], play(g, t) {     // bush warbler
          tone(g, t, { f: 1500, f2: 1560, len: 0.7, a: 0.3, peak: 0.035, rev: 0.7, pan: -0.55 });
          [[2400, 3300], [2900, 2000], [2100, 2600]].forEach(([a, b], i) => tone(g, t + 0.75 + i * 0.13, { f: a, f2: b, len: 0.12, a: 0.015, peak: 0.045, rev: 0.7, pan: -0.55 }));
        } },
        { gap: [22, 40], play(g, t) { bronze(g, t, 146.83, 0.035, 5, 1.6); } },   // far temple bell
      ],
    },
    andes: {
      beds(g, t) {
        bed(g, t, { brown: true, filter: 'bandpass', ff: 600, q: 0.9, gain: 0.44, am: [0.085, 0.65], sweep: [0.052, 300], pan: -0.2 });
        bed(g, t, { filter: 'bandpass', ff: 1250, q: 10, gain: 0.06, am: [0.12, 0.9], sweep: [0.041, 450], rev: 0.55, pan: 0.45 });
        bed(g, t, { filter: 'bandpass', ff: 3200, q: 1.5, gain: 0.016, am: [6.3, 0.5], pan: 0.6 });                                // stream far below
      },
      events: [
        { gap: [8, 17], play(g, t) {      // condor cry with a canyon echo
          const pan = rnd(-0.7, 0.7);
          [[0, 0.04], [0.55, 0.018], [1.0, 0.008]].forEach(([d, p], i) => tone(g, t + d, { type: 'sawtooth', f: 1750, f2: 1050, len: 0.5, a: 0.07, peak: p, filter: 'bandpass', ff: 1700, q: 2.2, vib: 0.05, vibRate: 24, rev: 0.7, pan: pan * (1 - i * 0.5) }));
        } },
        { gap: [13, 26], play(g, t) {     // someone piping on a terrace
          const notes = [76, 79, 81, 83, 86];
          let at = t;
          for (let i = 0; i < 4; i++) {
            const d = rnd(0.35, 0.8);
            flute(g, at, notes[Math.floor(Math.random() * notes.length)], d + 0.15, 0.022, 0.4, 0.95);
            at += d;
          }
        } },
        { gap: [5, 11], play(g, t) {      // woven banners stirring
          for (let i = 0; i < 5; i++) noise(g, t + i * rnd(0.08, 0.13), { filter: 'bandpass', ff: rnd(500, 1200), q: 1, len: 0.08, a: 0.02, peak: rnd(0.03, 0.07), pan: -0.55 });
        } },
      ],
    },
    raj: {
      beds(g, t) {
        bed(g, t, { brown: true, filter: 'lowpass', ff: 380, gain: 0.12, am: [0.06, 0.4] });
        bed(g, t, { filter: 'bandpass', ff: 2900, q: 1.1, gain: 0.06, am: [7.7, 0.45], rev: 0.25, pan: 0.35 });                  // lotus-pool fountain
        [[146.83, -0.4], [220.3, 0.4], [293.66, 0]].forEach(([f, pan], i) =>
          bed(g, t, { osc: 'sawtooth', f, filter: 'bandpass', ff: 1100, q: 3, gain: 0.085, am: [0.13 + i * 0.04, 0.8], sweep: [0.08 + i * 0.03, 500], rev: 0.5, pan }));   // tanpura shimmer
      },
      events: [
        { gap: [0.25, 0.9], play(g, t) {  // droplets
          const f = rnd(900, 2200);
          tone(g, t, { f, f2: f * 1.6, len: 0.06, peak: rnd(0.01, 0.028), rev: 0.5, pan: rnd(0.1, 0.7) });
        } },
        { gap: [10, 21], play(g, t) {     // peacock: "may-awe"
          const pan = rnd(-0.7, 0.7), n = 2 + Math.floor(Math.random() * 2);
          for (let i = 0; i < n; i++) {
            tone(g, t + i * 0.7, { type: 'sawtooth', f: 620, f2: 1050, glide: 0.14, len: 0.2, a: 0.04, peak: 0.04, filter: 'bandpass', ff: 1500, q: 2.5, rev: 0.7, pan });
            tone(g, t + i * 0.7 + 0.19, { type: 'sawtooth', f: 1050, f2: 640, len: 0.34, a: 0.02, peak: 0.045, filter: 'bandpass', ff: 1200, q: 2.5, vib: 0.03, vibRate: 14, rev: 0.7, pan });
          }
        } },
        { gap: [7, 15], play(g, t) {      // ankle bells passing
          const pan = rnd(-0.6, 0.6);
          for (let i = 0; i < 8; i++) noise(g, t + i * 0.12 + rnd(0, 0.02), { filter: 'bandpass', ff: rnd(5200, 7200), q: 7, len: 0.06, peak: i % 2 ? 0.035 : 0.06, rev: 0.45, pan });
        } },
        { gap: [18, 34], play(g, t) { [62, 63, 66, 69].forEach((m, i) => sitar(g, t + i * 0.4, m, 1.6, 0.018, -0.4)); } },
      ],
    },
  });

  Object.assign(AMBIENCE, {
    venice: {
      beds(g, t) {
        bed(g, t, { filter: 'bandpass', ff: 700, q: 1.1, gain: 0.22, am: [0.17, 0.75], sweep: [0.13, 280], rev: 0.3, pan: -0.25 });   // water on stone
        bed(g, t, { filter: 'bandpass', ff: 620, q: 3, gain: 0.16, am: [0.31, 0.6], sweep: [0.19, 170], rev: 0.5, pan: 0.4 });         // carnival crowd far off
        bed(g, t, { brown: true, filter: 'lowpass', ff: 300, gain: 0.06, am: [0.07, 0.4] });
      },
      events: [
        { gap: [0.4, 1.6], play(g, t) {   // lapping
          noise(g, t, { filter: 'bandpass', ff: rnd(600, 1500), q: 2.5, len: rnd(0.18, 0.4), a: 0.07, peak: rnd(0.05, 0.13), rev: 0.3, pan: rnd(-0.6, 0.6) });
        } },
        { gap: [11, 22], play(g, t) {     // a mandolin on some balcony
          const notes = [69, 74, 76, 77, 81];
          let at = t;
          for (let i = 0; i < 3; i++) { const d = rnd(0.4, 0.8); mandolin(g, at, notes[Math.floor(Math.random() * 5)], d, 0.022, 0.5); at += d; }
        } },
        { gap: [14, 28], play(g, t) { [0, 1.1].forEach(d => bronze(g, t + d, 392, 0.022, 3, 1.3)); } },   // campanile
        { gap: [8, 16], play(g, t) {      // oar
          noise(g, t, { filter: 'bandpass', ff: 1800, ff2: 500, q: 1.2, len: 0.7, a: 0.2, peak: 0.1, rev: 0.4, pan: rnd(-0.7, 0.7) });
          knock(g, t + 0.8, 390, 0.04, 0.5, 0.3);
        } },
      ],
    },
    rapa: {
      beds(g, t) {
        bed(g, t, { filter: 'bandpass', ff: 900, q: 0.8, gain: 0.19, am: [0.1, 0.9], sweep: [0.1, 320], rev: 0.25, pan: -0.3 });   // surf
        bed(g, t, { filter: 'bandpass', ff: 2300, q: 0.8, gain: 0.07, am: [0.14, 0.8], rev: 0.2, pan: 0.4 });                      // palm fronds
        bed(g, t, { brown: true, filter: 'lowpass', ff: 260, gain: 0.06, am: [0.1, 0.7] });                                           // the mountain
      },
      events: [
        { gap: [0.2, 0.8], play(g, t) {   // tiki torches
          noise(g, t, { filter: 'bandpass', ff: rnd(900, 3200), q: 3, len: rnd(0.012, 0.04), peak: rnd(0.03, 0.11), pan: rnd(-0.6, -0.1) });
        } },
        { gap: [7, 15], play(g, t) {      // seabirds
          const pan = rnd(-0.8, 0.8);
          [0, 0.22, 0.44].forEach(d => tone(g, t + d, { type: 'triangle', f: rnd(1500, 1800), f2: 1150, len: 0.16, a: 0.03, peak: 0.05, rev: 0.7, pan }));
        } },
        { gap: [10, 20], play(g, t) { [0, 0.3, 0.45, 0.75].forEach((d, i) => slit(g, t + d, i % 2 ? 392 : 294, 0.045, 0.45)); } },   // far slit drums
        { gap: [19, 34], play(g, t) { conch(g, t, Math.random() < 0.5 ? 60 : 65, 2.8, 0.028, rnd(-0.6, 0.6)); } },
      ],
    },
    savanna: {
      beds(g, t) {
        bed(g, t, { filter: 'bandpass', ff: 1500, q: 0.7, gain: 0.085, am: [0.08, 0.8], sweep: [0.055, 550], rev: 0.25, pan: -0.25 });   // grass
        bed(g, t, { brown: true, filter: 'bandpass', ff: 420, q: 0.8, gain: 0.13, am: [0.065, 0.5] });
        bed(g, t, { osc: 'sine', f: 4100, gain: 0.0055, am: [13, 0.95], pan: 0.65 });                                                       // crickets
        bed(g, t, { osc: 'sine', f: 2750, gain: 0.004, am: [9, 0.95], pan: -0.6 });
      },
      events: [
        { gap: [4, 9], play(g, t) {       // doves
          const pan = rnd(-0.7, 0.7);
          [[0, 520, 0.22], [0.3, 620, 0.34], [0.72, 500, 0.3]].forEach(([d, f, len]) => tone(g, t + d, { f, f2: f * 0.9, len, a: 0.07, peak: 0.055, vib: 0.02, vibRate: 13, rev: 0.6, pan }));
        } },
        { gap: [9, 18], play(g, t) {      // hornbill
          const pan = rnd(-0.7, 0.7);
          for (let i = 0; i < 6; i++) tone(g, t + i * (0.16 - i * 0.008), { type: 'sawtooth', f: 1050 + i * 20, f2: 880, len: 0.09, a: 0.012, peak: 0.035, filter: 'bandpass', ff: 1400, q: 3, rev: 0.6, pan });
        } },
        { gap: [12, 24], play(g, t) {     // an mbira by the wall
          [67, 71, 74, 69, 72, 76].forEach((m, i) => kalimba(g, t + i * 0.24, m, 0.028, 0.45));
        } },
        { gap: [24, 45], play(g, t) {     // a lion, very far away
          tone(g, t, { type: 'sawtooth', f: 130, f2: 88, len: 1.7, a: 0.35, hold: 0.4, peak: 0.07, filter: 'bandpass', ff: 420, q: 1.4, vib: 0.1, vibRate: 27, rev: 0.9, pan: -0.5 });
          noise(g, t, { filter: 'bandpass', ff: 500, ff2: 300, q: 2, len: 1.6, a: 0.4, peak: 0.06, rev: 0.9, pan: -0.5 });
        } },
      ],
    },
  });

  Object.assign(AMBIENCE, {
    steppe: {
      beds(g, t) {
        bed(g, t, { filter: 'bandpass', ff: 650, q: 1.3, gain: 0.19, am: [0.11, 0.7], sweep: [0.07, 260], rev: 0.25, pan: -0.3 });   // wind
        bed(g, t, { filter: 'bandpass', ff: 2200, q: 0.9, gain: 0.06, am: [0.16, 0.85], sweep: [0.12, 600], rev: 0.2, pan: 0.4 });   // grass
        bed(g, t, { brown: true, filter: 'lowpass', ff: 320, gain: 0.07, am: [0.08, 0.5] });
      },
      events: [
        { gap: [9, 18], play(g, t) {      // a horse whinnies, far off
          const pan = rnd(-0.7, 0.7);
          tone(g, t, { type: 'sawtooth', f: 1250, f2: 520, len: 1.1, a: 0.06, hold: 0.3, peak: 0.055, filter: 'bandpass', ff: 1500, q: 2, vib: 0.09, vibRate: 11, rev: 0.7, pan });
          noise(g, t + 1.15, { filter: 'bandpass', ff: 700, q: 1.5, len: 0.22, a: 0.03, peak: 0.05, rev: 0.6, pan });
        } },
        { gap: [7, 14], play(g, t) {      // hooves passing
          const pan = rnd(-0.6, 0.6);
          for (let i = 0; i < 6; i++) [0, 0.13, 0.22].forEach((d, j) => knock(g, t + i * 0.4 + d, j ? 420 : 330, 0.022 + 0.018 * Math.sin(i / 5 * Math.PI), 0.5, pan + (i - 3) * 0.08));
        } },
        { gap: [5, 11], play(g, t) {      // skylark
          const pan = rnd(-0.8, 0.8);
          for (let i = 0; i < 5; i++) tone(g, t + i * 0.11, { f: rnd(2400, 3600), f2: rnd(2400, 3600), len: 0.07, a: 0.01, peak: 0.022, rev: 0.6, pan });
        } },
        { gap: [20, 36], play(g, t) { fiddle(g, t, 64, 1.2, 0.012, -0.5); fiddle(g, t + 1.1, 71, 2, 0.012, -0.5); } },   // someone plays by a ger
      ],
    },
    celtic: {
      beds(g, t) {
        bed(g, t, { filter: 'bandpass', ff: 2400, q: 0.5, gain: 0.085, am: [0.09, 0.3], rev: 0.15 });                              // rain
        bed(g, t, { filter: 'bandpass', ff: 420, q: 1.6, gain: 0.17, am: [0.07, 0.75], sweep: [0.05, 140], rev: 0.35, pan: -0.3 });   // low wind
        bed(g, t, { brown: true, filter: 'lowpass', ff: 280, gain: 0.07, am: [0.06, 0.5] });
      },
      events: [
        { gap: [0.15, 0.6], play(g, t) {  // drops off the stones
          bubble(g, t, rnd(800, 1800), rnd(0.012, 0.04), rnd(-0.8, 0.8));
        } },
        { gap: [6, 13], play(g, t) {      // crows
          const pan = rnd(-0.8, 0.8), n = 2 + Math.floor(Math.random() * 2);
          for (let i = 0; i < n; i++) {
            tone(g, t + i * 0.36, { type: 'sawtooth', f: 640, f2: 500, len: 0.22, a: 0.025, hold: 0.08, peak: 0.075, filter: 'bandpass', ff: 1250, q: 2.5, vib: 0.08, vibRate: 55, rev: 0.6, pan });
            noise(g, t + i * 0.36, { filter: 'bandpass', ff: 1400, q: 3, len: 0.2, a: 0.02, peak: 0.05, rev: 0.6, pan });
          }
        } },
        { gap: [16, 30], play(g, t) {     // thunder over the loch
          noise(g, t, { brown: true, filter: 'lowpass', ff: 520, ff2: 160, len: 3.5, a: 0.5, peak: 0.14, rev: 0.7, pan: rnd(-0.5, 0.5) });
        } },
        { gap: [22, 40], play(g, t) { [[74, 0], [81, 0.7], [79, 1.3]].forEach(([m, d]) => whistle(g, t + d, m, 0.9, 0.016, 0.5)); } },
      ],
    },
    abyss: {
      beds(g, t) {
        bed(g, t, { brown: true, filter: 'lowpass', ff: 260, gain: 0.08, am: [0.07, 0.5] });                                            // rumble
        bed(g, t, { brown: true, filter: 'bandpass', ff: 620, q: 1.1, gain: 0.4, am: [0.11, 0.55], sweep: [0.08, 180], rev: 0.4, pan: -0.25 });   // water pressing
        bed(g, t, { filter: 'bandpass', ff: 1150, q: 3, gain: 0.1, am: [0.19, 0.8], sweep: [0.13, 400], rev: 0.6, pan: 0.35 });        // currents
      },
      events: [
        { gap: [0.6, 2.4], play(g, t) {   // bubbles rising
          const pan = rnd(-0.7, 0.7), f = rnd(380, 800);
          const n = 3 + Math.floor(Math.random() * 5);
          for (let i = 0; i < n; i++) bubble(g, t + i * rnd(0.05, 0.11), f * (1 + i * 0.12), rnd(0.025, 0.065), pan);
        } },
        { gap: [10, 20], play(g, t) { whaleSong(g, t, rnd(180, 300), rnd(3, 4.5), 0.04, rnd(-0.7, 0.7)); } },
        { gap: [8, 17], play(g, t) {      // old stone settling
          knock(g, t, rnd(220, 340), 0.05, 0.9, rnd(-0.6, 0.6));
        } },
        { gap: [18, 32], play(g, t) { [1568, 1975.5].forEach((f, i) => tone(g, t + i * 0.4, { f, len: 2, a: 0.5, peak: 0.012, rev: 0.9, pan: i - 0.5 })); } },   // jellyfish light
      ],
    },
  });

  Object.assign(AMBIENCE, {
    delta: {
      beds(g, t) {
        bed(g, t, { filter: 'bandpass', ff: 750, q: 1.4, gain: 0.2, am: [0.23, 0.75], sweep: [0.17, 300], rev: 0.25, pan: -0.3 });    // water on hulls
        bed(g, t, { filter: 'bandpass', ff: 520, q: 3, gain: 0.12, am: [0.37, 0.65], sweep: [0.21, 140], rev: 0.5, pan: 0.45 });       // the market far off
        bed(g, t, { brown: true, filter: 'lowpass', ff: 300, gain: 0.05, am: [0.08, 0.4] });
      },
      events: [
        { gap: [0.5, 1.8], play(g, t) {   // lapping
          noise(g, t, { filter: 'bandpass', ff: rnd(500, 1300), q: 2.5, len: rnd(0.2, 0.45), a: 0.09, peak: rnd(0.05, 0.12), rev: 0.3, pan: rnd(-0.6, 0.6) });
        } },
        { gap: [5, 10], play(g, t) {      // an oar
          const pan = rnd(-0.7, 0.7);
          knock(g, t, 360, 0.045, 0.4, pan);
          noise(g, t + 0.1, { filter: 'bandpass', ff: 1500, ff2: 500, q: 1.2, len: 0.75, a: 0.25, peak: 0.11, rev: 0.35, pan });
        } },
        { gap: [3, 8], play(g, t) {       // birds at dawn
          const pan = rnd(-0.8, 0.8), f = rnd(1900, 2900), n = 2 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++) tone(g, t + i * 0.13, { f, f2: f * rnd(1.15, 1.45), len: 0.09, a: 0.015, peak: 0.035, rev: 0.6, pan });
        } },
        { gap: [14, 28], play(g, t) { [0, 0.45, 0.7].forEach((d, i) => gamelan(g, t + d, [79, 82, 77][i], 0.018, 0.5)); } },   // a vendor's chimes
      ],
    },
    canyon: {
      beds(g, t) {
        bed(g, t, { filter: 'bandpass', ff: 620, q: 2.4, gain: 0.2, am: [0.09, 0.8], sweep: [0.07, 250], rev: 0.4, pan: -0.3 });      // wind through rock
        bed(g, t, { filter: 'bandpass', ff: 1300, q: 5, gain: 0.07, am: [0.14, 0.9], sweep: [0.11, 420], rev: 0.4, pan: 0.35 });
        bed(g, t, { filter: 'bandpass', ff: 3300, q: 7, gain: 0.02, am: [27, 0.95], pan: 0.6 });                                          // cicadas
        bed(g, t, { brown: true, filter: 'lowpass', ff: 280, gain: 0.06, am: [0.06, 0.5] });
      },
      events: [
        { gap: [6, 13], play(g, t) { rattleShake(g, t, rnd(0.03, 0.06), rnd(-0.7, 0.7)); rattleShake(g, t + 0.2, 0.04, 0.3); } },
        { gap: [12, 24], play(g, t) {     // thunder far away
          const pan = rnd(-0.6, 0.6);
          noise(g, t, { brown: true, filter: 'lowpass', ff: 650, ff2: 170, len: 3.2, a: 0.3, peak: 0.13, rev: 0.7, pan });
          noise(g, t, { filter: 'bandpass', ff: 420, q: 0.8, len: 1.4, a: 0.15, peak: 0.07, rev: 0.7, pan });
        } },
        { gap: [10, 21], play(g, t) {     // a hawk
          tone(g, t, { type: 'sawtooth', f: 2500, f2: 1500, len: 1.0, a: 0.08, hold: 0.3, peak: 0.028, filter: 'bandpass', ff: 2200, q: 2, vib: 0.03, vibRate: 30, rev: 0.8, pan: rnd(-0.8, 0.8) });
        } },
        { gap: [7, 16], play(g, t) {      // a stone rattles down
          const pan = rnd(-0.7, 0.7);
          [0, 0.16, 0.28, 0.36].forEach((d, i) => knock(g, t + d, 620 + i * 90, 0.05 - i * 0.01, 0.6, pan));
        } },
      ],
    },
    astral: {
      beds(g, t) {
        bed(g, t, { filter: 'bandpass', ff: 2400, q: 2, gain: 0.07, am: [0.11, 0.7], sweep: [0.06, 700], rev: 0.7, pan: 0.4 });    // shimmer
        bed(g, t, { filter: 'bandpass', ff: 620, q: 3, gain: 0.24, am: [0.07, 0.7], sweep: [0.045, 170], rev: 0.7, pan: -0.4 });
        bed(g, t, { osc: 'sine', f: 65.41, gain: 0.018, am: [0.09, 0.4] });                                                                  // hum of the spheres
        bed(g, t, { osc: 'sine', f: 98.1, gain: 0.012, am: [0.067, 0.6] });
        bed(g, t, { osc: 'sine', f: 392.4, gain: 0.022, am: [0.13, 0.9], rev: 0.6, pan: -0.5 });
        bed(g, t, { osc: 'sine', f: 523.9, gain: 0.016, am: [0.097, 0.9], rev: 0.6, pan: 0.5 });
      },
      events: [
        { gap: [2.5, 7], play(g, t) {     // faint chimes
          celesta(g, t, [77, 81, 83, 84, 88, 89][Math.floor(Math.random() * 6)], rnd(0.018, 0.035), 2.4, rnd(-0.8, 0.8));
        } },
        { gap: [9, 18], play(g, t) {      // shooting star
          noise(g, t, { filter: 'bandpass', ff: 5000, ff2: 1100, q: 7, len: 1.3, a: 0.2, peak: 0.09, rev: 0.8, pan: rnd(-0.8, 0.8) });
        } },
        { gap: [14, 26], play(g, t) {     // the armillary turns
          [0, 0.3, 0.6, 0.9].forEach((d, i) => fm(g, t + d, { f: 1150 + (i % 2) * 180, ratio: 1.41, index: 1.5, len: 0.12, peak: 0.02, rev: 0.6, pan: 0.45 }));
        } },
      ],
    },
  });

  let amb = null, wantAmb = null;

  function buildAmbience(g, t, id) { AMBIENCE[id].beds(g, t); }

  function stopAmbienceNow(fade) {
    if (!amb) return;
    clearInterval(amb.timer);
    killGroup(amb.group, fade);
    amb = null;
  }

  function startAmbience(id) {
    const r = getRig();
    if (!r) return;
    stopAmbienceNow(1.5);
    const group = makeGroup(r, 1);
    group.k = 1;
    const now = r.c.currentTime;
    [group.d, group.w].forEach(n => {
      n.gain.setValueAtTime(0.0001, now);
      n.gain.linearRampToValueAtTime(1, now + 1.5);
    });
    buildAmbience(group, now, id);
    const due = AMBIENCE[id].events.map(e => now + 0.5 + Math.random() * e.gap[1]);
    const timer = setInterval(() => {
      if (!soundOn()) { stopAmbienceNow(0.4); return; }
      const t = r.c.currentTime;
      AMBIENCE[id].events.forEach((e, i) => {
        if (due[i] > t + 0.6) return;
        const when = Math.max(due[i], t + 0.02);
        e.play(group, when);
        due[i] = when + e.gap[0] + Math.random() * (e.gap[1] - e.gap[0]);
      });
    }, 250);
    amb = { id, group, timer };
    if (running.size || speaking) duckSync();
  }

  function ambience(regionId) {
    wantAmb = Object.prototype.hasOwnProperty.call(AMBIENCE, regionId || '') ? regionId : null;
    if (!wantAmb) { stopAmbienceNow(0.8); return; }
    if (!soundOn()) { stopAmbienceNow(0.3); return; }
    if (amb && amb.id === wantAmb) return;
    startAmbience(wantAmb);
  }

  // ---------- voice ----------
  let clipSrc = null, clipSet = new Set();
  function manifest() { return typeof RELIC_VOICE !== 'undefined' && RELIC_VOICE ? RELIC_VOICE : null; }

  function clipUrl(text, who) {
    const m = manifest();
    if (!m || !m.has) return null;
    if (clipSrc !== m.has) { clipSrc = m.has; clipSet = new Set(String(m.has).split(/\s+/).filter(Boolean)); }
    const h = hash(text, who);
    return clipSet.has(h) ? (m.dir || 'audio/relic/') + h + '.' + (m.ext || 'mp3') : null;
  }

  function hasClip(text, who) { return !!clipUrl(text, who || 'guide'); }

  const warmed = new Map();
  let player = null;       // one element: iOS keeps it unlocked after the first tap
  let current = null;      // cancel function of the line being spoken
  let voiceGen = 0;        // bumps on stopVoice / interrupting say
  let voiceTail = Promise.resolve();

  function preload(lines) {
    (Array.isArray(lines) ? lines : [lines]).forEach(l => {
      const text = typeof l === 'string' ? l : l && l.text;
      if (!text) return;
      const url = clipUrl(text, (l && l.voice) || 'guide');
      if (!url || warmed.has(url)) return;
      try {
        const a = new Audio();
        a.preload = 'auto';
        a.src = url;
        warmed.set(url, a);
        if (warmed.size > 60) warmed.delete(warmed.keys().next().value);
      } catch { /* no Audio element */ }
    });
  }

  let voiceList = [];
  function loadVoices() {
    try { voiceList = window.speechSynthesis.getVoices() || []; } catch { voiceList = []; }
  }

  function bestVoice(who) {
    if (!voiceList.length) loadVoices();
    const en = voiceList.filter(v => /^en([-_]|$)/i.test(v.lang));
    if (!en.length) return null;
    const score = v => (/natural|neural/i.test(v.name) ? 40 : 0) + (/enhanced|premium/i.test(v.name) ? 30 : 0) +
      (/google us/i.test(v.name) ? 25 : 0) + (/en[-_]US/i.test(v.lang) ? 10 : 0) - (/compact|espeak|eloquence/i.test(v.name) ? 20 : 0);
    const ranked = en.slice().sort((a, b) => score(b) - score(a));
    // give the keeper a second voice when two are equally good
    return who === 'keeper' && ranked[1] && score(ranked[1]) === score(ranked[0]) ? ranked[1] : ranked[0];
  }

  // Speaks one line; returns a cancel function. done() fires exactly once.
  function speakLine(text, who, rate, done) {
    let over = false, timer = 0, stopImpl = () => {};
    const finish = () => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      done();
    };
    const arm = ms => { clearTimeout(timer); timer = setTimeout(() => { stopImpl(); finish(); }, ms); };
    const estimate = 1500 + normText(text).split(' ').length * 520 / (rate || 0.9);

    const tts = () => {
      if (over) return;
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') { finish(); return; }
      try {
        // ALL-CAPS words get spelled letter by letter by most engines
        const u = new SpeechSynthesisUtterance(String(text).replace(/\b[A-Z][A-Z'-]+\b/g, m => m.toLowerCase()));
        const p = VOICES[who] || VOICES.guide;
        u.lang = 'en-US';
        const v = bestVoice(who);
        if (v) u.voice = v;
        u.rate = rate || p.rate;
        u.pitch = p.pitch;
        u.onend = finish;
        u.onerror = finish;
        stopImpl = () => { u.onend = u.onerror = null; try { synth.cancel(); } catch { /* ignore */ } };
        synth.cancel();
        synth.speak(u);
        arm(voiceList.length ? estimate + 2500 : estimate);
      } catch { finish(); }
    };

    const url = clipUrl(text, who);
    if (url) {
      try {
        if (!player) { player = new Audio(); player.preload = 'auto'; }
        const a = player;
        let fell = false;
        const fallback = () => { if (fell || over) return; fell = true; a.onended = a.onerror = a.onloadedmetadata = null; tts(); };
        a.onended = finish;
        a.onerror = fallback;
        a.onloadedmetadata = () => { if (isFinite(a.duration) && !over) arm(a.duration * 1000 / a.playbackRate + 3000); };
        a.src = url;
        a.defaultPlaybackRate = a.playbackRate = rate ? Math.max(0.6, Math.min(1.5, rate)) : 1;
        stopImpl = () => { a.onended = a.onerror = a.onloadedmetadata = null; try { a.pause(); } catch { /* ignore */ } };
        arm(12000);
        const p = a.play();
        if (p && p.catch) p.catch(err => { if (!over && err && err.name !== 'AbortError') fallback(); });
      } catch { tts(); }
    } else tts();

    return () => { if (over) return; stopImpl(); finish(); };
  }

  let lineSeq = 0, activeLine = 0;
  function playOne(text, who, rate, gen) {
    return new Promise(resolve => {
      if (gen !== voiceGen || !soundOn() || !normText(text)) { resolve(); return; }
      const id = activeLine = ++lineSeq;
      let over = false;
      speaking = true;
      duckBells();
      duckSync();
      const cancel = speakLine(text, who, rate, () => {
        over = true;
        if (activeLine === id) { current = null; speaking = false; duckSync(); }
        resolve();
      });
      current = over ? null : cancel; // a line may finish synchronously
    });
  }

  function interruptVoice() {
    voiceGen++;
    const c = current;
    if (c) c();
    current = null;
    voiceTail = Promise.resolve();
  }

  function stopVoice() {
    interruptVoice();
    if (speaking) { speaking = false; duckSync(); }
  }

  function say(text, opts = {}) {
    if (opts.interrupt !== false) {
      interruptVoice();
      voiceTail = playOne(text, opts.voice || 'guide', opts.rate, voiceGen);
    } else {
      const gen = voiceGen;
      voiceTail = voiceTail.then(() => playOne(text, opts.voice || 'guide', opts.rate, gen));
    }
    return voiceTail;
  }

  function sayAll(lines, opts = {}) {
    if (opts.interrupt !== false) interruptVoice();
    const gen = voiceGen;
    const list = (lines || []).map(l => typeof l === 'string' ? { text: l } : l).filter(l => l && l.text);
    preload(list.map(l => ({ text: l.text, voice: l.voice || opts.voice })));
    let chain = voiceTail;
    list.forEach((l, i) => {
      chain = chain.then(() => {
        if (gen !== voiceGen) return undefined;
        const gap = i ? new Promise(res => setTimeout(res, 220)) : Promise.resolve();
        return gap.then(() => playOne(l.text, l.voice || opts.voice || 'guide', opts.rate, gen));
      });
    });
    voiceTail = chain;
    return chain;
  }

  // ---------- offline render (tests) ----------
  // kind: 'sfx' | 'cue' | 'ambience' → Promise<AudioBuffer>
  function render(kind, name, seconds) {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const len = seconds || (kind === 'cue' ? CUES[name].len + 1 : kind === 'sfx' ? 3.5 : 6);
    const c = new OC(2, Math.ceil(44100 * len), 44100);
    const r = makeRig(c, c.destination);
    const g = makeGroup(r, kind === 'cue' ? 0.9 : 1);
    if (kind === 'sfx') SFX_FN[name](g, 0.005);
    else if (kind === 'cue') { g.k = 1; phoneEQ(g); cueEvents(name).forEach(e => e.fn(g, 0.06 + e.t)); }
    else {
      g.k = 1;
      buildAmbience(g, 0, name);
      AMBIENCE[name].events.forEach((e, i) => e.play(g, 0.5 + i * 0.7));
    }
    return c.startRendering();
  }

  function init() {
    listen();
    if (!selfCheck()) console.error('RelicAudio: voice hash self-check failed');
    if (window.speechSynthesis) {
      loadVoices();
      if (window.speechSynthesis.addEventListener) window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    }
  }

  /* Another game adds its own effects and ambiences, built from the same synths and played through the
     same rig (reverb, limiter, one ambience at a time). fn gets the primitives plus the two tables.   */
  function extend(fn) {
    fn({ SFX: SFX_FN, AMBIENCE, hz, tone, noise, fm, bell, thump, taiko, frame, whoosh, riser, cymbal, subSwell, choir, brassHit, pluck, mallet, flute, crackle, grind, sparkle, bronze, bowl, horn, splash, knock, bed });
  }

  listen(); // remember a gesture that happens before init()

  return {
    init, extend, sfx, say, sayAll, stopVoice, preload, ambience, hash, hasClip,
    cue, cueStop, selfCheck, render,
    SFX: NAMES_SFX.slice(),
    CUES: Object.keys(CUES),
    cueLength: name => (CUES[name] ? CUES[name].len : 0),
    cueBeats: name => (CUES[name] ? Object.entries(CUES[name].beats).map(([label, t]) => ({ label, t })).sort((a, b) => a.t - b.t) : []),
  };
})();
