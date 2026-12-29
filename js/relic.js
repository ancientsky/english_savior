/* ===== 秘境遠征 (Relic Expedition) — RelicGame =====
   A roguelike deck-builder where every card is an English collocation with one
   word missing. This file owns the run flow, the combat rules and all DOM UI.
   The 3D stage (RelicArt), the puzzle chambers (RelicPuzzles), the sound
   (RelicAudio) and the content (RELIC_*) are separate modules, and every one of
   them is optional at run time: without WebGL the battles fall back to a drawn
   backdrop with enemy medallions, without audio the game is simply silent.

   Layout of this file
     1. ENGINE  — pure rules over plain state objects; no DOM, no timers. Every
                  action returns a list of events the UI plays back.
     2. ORNAMENT — inline SVG: icons, card plates, enemy medallions, vistas.
     3. SHELL   — stage layers, scopes (timers that die with their screen).
     4. CINEMA  — letterbox, title cards, subtitles, skip.
     5. SCREENS — title, map, battle, rewards, camp, merchant, treasure, result.

   The language rule: a wrong rune is never called "not English". The question is
   always "which word makes the phrase that means 【zh】", and the feedback states
   what the phrase IS.

   Save: localStorage `english_savior_relic`
     { v, runs, wins, unlocked, heat, best, mastery, seenCards, seenRelics, puz,
       tut, run } — run is null or a node-boundary snapshot; the map itself is
     regenerated from the seed, never stored.
*/

const RelicGame = (() => {
  const SAVE_KEY = 'english_savior_relic';
  const HERO_HP = 60;
  const HAND_SIZE = 5;
  const HAND_MAX = 10;
  const FLOORS = 7;
  const MASTER_AT = 3;
  const ENRAGE_TURN = 14;   // from here on enemies grow stronger, so no battle can stall forever
  const MIN_DECK = 6;

  const isLocal = typeof location !== 'undefined' &&
    /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname || '');

  /* ---------- content access (tolerates missing data files) ---------- */
  const REGIONS = () => (typeof RELIC_REGIONS !== 'undefined' ? RELIC_REGIONS : []);
  const ENEMIES = () => (typeof RELIC_ENEMIES !== 'undefined' ? RELIC_ENEMIES : {});
  const RELICS = () => (typeof RELIC_RELICS !== 'undefined' ? RELIC_RELICS : []);
  const CARDS = () => (typeof RELIC_CARDS !== 'undefined' ? RELIC_CARDS : []);
  const PUZ = () => (typeof RELIC_PUZ !== 'undefined' ? RELIC_PUZ : {});
  const CINE = () => (typeof RELIC_CINE !== 'undefined' ? RELIC_CINE : {});
  const REWARDS = () => (typeof RELIC_REWARDS !== 'undefined' ? RELIC_REWARDS : {
    phraseXp: [8, 10, 12], battleGems: [2, 3, 4], eliteGems: [4, 6, 8], puzzleXp: [15, 20, 25],
    bossXp: [60, 90, 120], bossGems: [12, 16, 20], askXp: 10 });

  let cardIndex = null;
  function cardDef(id) {
    if (!cardIndex) cardIndex = new Map(CARDS().map(c => [c.id, c]));
    return cardIndex.get(id);
  }
  const relicDef = id => RELICS().find(r => r.id === id);
  const regionDef = id => REGIONS().find(r => r.id === id);

  /* ================================================================
     1. ENGINE
     ================================================================ */
  const Engine = (() => {
    function hashSeed(...parts) {
      let h = 0x811c9dc5;
      const s = parts.join('|');
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      return h >>> 0;
    }
    function makeRng(seed) {
      let a = seed >>> 0;
      return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    const rint = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
    const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
    function shuffle(rng, arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }

    /* ----- cards ----- */
    const NUMBER_KEYS = ['dmg', 'block', 'heal', 'burn', 'thorns'];
    const COUNT_KEYS = ['draw', 'energy', 'nextEnergy', 'weak', 'vuln', 'str'];

    function baseFx(card) {
      const def = cardDef(card.id);
      return def ? { ...def.fx, ...(card.up ? def.up : null) } : {};
    }
    function costOf(card) {
      const def = cardDef(card.id);
      if (!def) return 0;
      return card.up && def.up && typeof def.up.cost === 'number' ? def.up.cost : def.cost;
    }
    // mode: 'right' | 'missed' (half, but never nothing) | 'mastered' (+25%)
    function fxFor(card, mode, bonus) {
      const fx = baseFx(card);
      delete fx.cost;
      const missMul = (bonus && bonus.miss) || 0.5;
      const mastMul = 1.25 + ((bonus && bonus.mastered) || 0);
      if (mode === 'mastered') NUMBER_KEYS.forEach(k => { if (fx[k]) fx[k] = Math.ceil(fx[k] * mastMul - 1e-9); });
      if (mode === 'missed') {
        NUMBER_KEYS.concat(COUNT_KEYS).forEach(k => { if (fx[k]) fx[k] = Math.max(1, Math.ceil(fx[k] * missMul - 1e-9)); });
      }
      return fx;
    }
    const needsTarget = fx => !fx.all && !!(fx.dmg || fx.burn || fx.weak || fx.vuln);

    /* ----- relic hooks -----
       A relic is { hook, fx }. Hooked relics fire `applyRelicFx`; passive ones are
       read with `passive(B, key)`, which sums that key over every passive relic. */
    function relicsOn(B, hook) { return B.relics.map(relicDef).filter(r => r && r.hook === hook); }
    function passiveOf(ids, key) {
      return ids.reduce((s, id) => {
        const r = relicDef(id);
        const v = r && r.hook === 'passive' && r.fx ? r.fx[key] : 0;
        return s + (v === true ? 1 : Number(v) || 0);
      }, 0);
    }
    const passive = (B, key) => passiveOf(B.relics, key);

    /* ----- battle state ----- */
    // What one heat level adds, by region.no: [enemy life %, enemy damage %].
    // The further regions already sit close to the edge at base heat, so the same
    // step there would be a wall instead of a challenge.
    const HEAT_STEP = [[15, 10], [12, 8], [8, 5], [7, 4], [4, 3], [3, 2], [4, 3], [3, 2], [3, 2], [3, 2], [3, 2], [3, 2], [4, 3], [4, 3], [3, 2], [3, 2], [3, 2], [3, 2]];
    const heatStep = no => HEAT_STEP[Math.max(1, Math.min(no || 1, HEAT_STEP.length)) - 1];
    function newBattle(o) {
      const heat = o.heat || 0, step = heatStep(o.regionNo);
      const B = {
        rng: o.rng, relics: o.relics || [], heat, heatDmg: 1 + step[1] / 100 * heat, mastery: o.mastery || {},
        hero: { hp: o.hp, max: o.max, block: 0, str: veteranStr(o.regionNo), weak: 0, vuln: 0, burn: 0, thorns: 0 },
        foes: [], draw: [], hand: [], discard: [], exhaust: [],
        energy: 0, maxEnergy: 3 + passiveOf(o.relics || [], 'maxEnergy'), nextEnergy: 0,
        turn: 0, played: 0, playedTurn: 0, corrects: 0, over: null, gold: 0, used: {},
      };
      o.foes.forEach((id, i) => {
        const d = ENEMIES()[id];
        const hp = Math.round(rint(o.rng, d.hp[0], d.hp[1]) * (1 + step[0] / 100 * heat));
        B.foes.push({ uid: 'f' + i, id, hp, max: hp, block: 0, str: 0, weak: 0, vuln: 0, burn: 0, stun: 0,
          step: d.ai === 'random' ? rint(o.rng, 0, d.pattern.length - 1) : (d.boss || d.elite ? 0 : i % d.pattern.length),
          dead: false, asked: false, askDue: false });
      });
      B.draw = shuffle(o.rng, o.deck.map((c, i) => ({ u: 'c' + i, id: c.id, up: !!c.up })));
      return B;
    }
    const foeDef = f => ENEMIES()[f.id];
    const alive = B => B.foes.filter(f => !f.dead);
    const foeBy = (B, uid) => B.foes.find(f => f.uid === uid && !f.dead);
    const stepOf = f => foeDef(f).pattern[f.step % foeDef(f).pattern.length];
    const heatDmg = (B, v) => Math.round(v * B.heatDmg);

    function foeAttack(B, f, v) {
      let n = heatDmg(B, v) + f.str;
      if (f.weak > 0) n *= 0.75;
      if (B.hero.vuln > 0) n *= 1.5;
      return Math.max(0, Math.floor(n + 1e-9));
    }
    function heroAttack(B, base, f) {
      let n = base + B.hero.str;
      if (B.hero.weak > 0) n *= 0.75;
      if (f && f.vuln > 0) n *= 1.5;
      return Math.max(0, Math.floor(n + 1e-9));
    }

    // What the UI shows over an enemy's head.
    function intentOf(B, f) {
      if (f.stun > 0) return { t: 'stun' };
      const s = stepOf(f);
      if (s.t === 'atk') {
        const n = foeAttack(B, f, s.v || 0), hits = s.hits || 1;
        return { t: 'atk', n, hits, big: n * hits >= 14, extra: !!(s.weak || s.vuln || s.burn) };
      }
      if (s.t === 'blk') return { t: 'blk', n: s.v || 0 };
      if (s.t === 'buff') return { t: 'buff', n: s.str || 0 };
      if (s.t === 'burn') return { t: 'burn', n: s.v || s.burn || 0 };
      return { t: 'debuff', weak: s.weak || 0, vuln: s.vuln || 0 };
    }

    const heroSnap = B => ({ hp: B.hero.hp, max: B.hero.max, block: B.hero.block, str: B.hero.str,
      weak: B.hero.weak, vuln: B.hero.vuln, burn: B.hero.burn, thorns: B.hero.thorns, energy: B.energy });
    const foeSnap = f => ({ uid: f.uid, hp: f.hp, max: f.max, block: f.block, str: f.str, weak: f.weak,
      vuln: f.vuln, burn: f.burn, stun: f.stun });

    function checkWin(B, ev) {
      if (!B.over && B.foes.every(f => f.dead)) { B.over = 'win'; ev.push({ t: 'win' }); }
      return !!B.over;
    }
    function killFoe(B, f, ev) {
      if (f.dead) return;
      f.hp = 0; f.dead = true; f.askDue = false;
      ev.push({ t: 'foeDie', uid: f.uid });
      if (!checkWin(B, ev)) relicsOn(B, 'onKill').forEach(r => applyRelicFx(B, r, ev));
      else relicsOn(B, 'onKill').forEach(r => { // last kill: only what outlives the battle
        if (r.fx.heal) healHero(B, r.fx.heal, ev);
        if (r.fx.gold) B.gold += r.fx.gold;
      });
    }
    function hurtFoe(B, f, amount, ev, kind) {
      if (f.dead || B.over) return;
      const blocked = kind === 'burn' ? 0 : Math.min(f.block, amount);
      f.block -= blocked;
      const dmg = Math.min(f.hp, amount - blocked);
      f.hp -= dmg;
      ev.push({ t: 'foeHit', uid: f.uid, dmg: amount - blocked, blocked, kind: kind || 'hit', heavy: amount - blocked >= 12, foe: foeSnap(f) });
      if (f.hp <= 0) { killFoe(B, f, ev); return; }
      const d = foeDef(f);
      if (d.boss && !f.asked && d.asks && d.asks.length && f.hp <= f.max / 2) {
        f.asked = true; f.askDue = true;
        ev.push({ t: 'ask', uid: f.uid });
      }
    }
    function hurtHero(B, amount, ev, kind) {
      if (B.over) return;
      const h = B.hero;
      const blocked = kind === 'burn' ? 0 : Math.min(h.block, amount);
      h.block -= blocked;
      const dmg = amount - blocked;
      h.hp = Math.max(0, h.hp - dmg);
      if (h.hp <= 0 && passive(B, 'revive') && !B.used.revive) {
        B.used.revive = true;
        const v = passive(B, 'revive');
        h.hp = Math.max(1, v > 1 ? v : Math.round(h.max * v));
        ev.push({ t: 'heroHit', dmg, blocked, kind: kind || 'hit', hero: heroSnap(B) });
        ev.push({ t: 'revive', hero: heroSnap(B) });
        return;
      }
      ev.push({ t: 'heroHit', dmg, blocked, kind: kind || 'hit', hero: heroSnap(B) });
      if (h.hp <= 0) { B.over = 'lose'; ev.push({ t: 'lose' }); }
    }
    function healHero(B, n, ev) {
      const before = B.hero.hp;
      B.hero.hp = Math.min(B.hero.max, B.hero.hp + n);
      ev.push({ t: 'heal', n: B.hero.hp - before, hero: heroSnap(B) });
    }
    function drawCards(B, n, ev) {
      for (let i = 0; i < n; i++) {
        if (B.hand.length >= HAND_MAX) break;
        if (!B.draw.length) {
          if (!B.discard.length) break;
          B.draw = shuffle(B.rng, B.discard);
          B.discard = [];
          ev.push({ t: 'shuffle', n: B.draw.length });
        }
        const c = B.draw.pop();
        B.hand.push(c);
        ev.push({ t: 'draw', u: c.u, card: c, left: B.draw.length, disc: B.discard.length });
      }
    }
    function applyStatus(B, f, fx, ev) {
      ['weak', 'vuln', 'burn'].forEach(k => {
        if (fx[k] && !f.dead) { f[k] += fx[k]; ev.push({ t: 'foeStatus', uid: f.uid, k, n: fx[k], foe: foeSnap(f) }); }
      });
    }
    function applySelf(B, fx, ev) {
      if (fx.block) { B.hero.block += fx.block; ev.push({ t: 'block', n: fx.block, hero: heroSnap(B) }); }
      if (fx.heal) healHero(B, fx.heal, ev);
      ['str', 'thorns'].forEach(k => {
        if (fx[k]) { B.hero[k] += fx[k]; ev.push({ t: 'heroStatus', k, n: fx[k], hero: heroSnap(B) }); }
      });
      if (fx.energy) { B.energy += fx.energy; ev.push({ t: 'energy', n: fx.energy, energy: B.energy }); }
      if (fx.nextEnergy) { B.nextEnergy += fx.nextEnergy; ev.push({ t: 'nextEnergy', n: fx.nextEnergy }); }
      if (fx.draw) drawCards(B, fx.draw, ev);
    }
    // A relic firing in battle. Offensive numbers hit every enemy.
    function applyRelicFx(B, r, ev) {
      if (B.over) return;
      const fx = r.fx || {};
      ev.push({ t: 'relic', id: r.id });
      if (fx.gold) B.gold += fx.gold;
      if (fx.dmg) alive(B).forEach(f => hurtFoe(B, f, fx.dmg, ev, 'relic'));
      if (B.over) return;
      if (fx.weak || fx.vuln || fx.burn) alive(B).forEach(f => applyStatus(B, f, fx, ev));
      // Energy granted before the first turn has to survive that turn's refill.
      const early = B.turn === 0;
      applySelf(B, { block: fx.block, heal: fx.heal, str: fx.str, thorns: fx.thorns, energy: early ? 0 : fx.energy,
        nextEnergy: (fx.nextEnergy || 0) + (early ? fx.energy || 0 : 0), draw: fx.draw }, ev);
    }
    // `once: true` limits a relic to the first time in each battle.
    function fireRelics(B, hook, ev) {
      relicsOn(B, hook).forEach(r => {
        const fx = r.fx || {};
        if (fx.once && B.used[r.id]) return;
        B.used[r.id] = true;
        applyRelicFx(B, r, ev);
      });
    }

    function startBattle(B) {
      const ev = [];
      fireRelics(B, 'battleStart', ev);
      if (!B.over) startTurn(B, ev);
      return ev;
    }
    function startTurn(B, ev) {
      B.turn++;
      B.playedTurn = 0;
      const h = B.hero;
      if (B.turn > 1 && h.block && !passive(B, 'keepBlock')) h.block = 0;
      ev.push({ t: 'turn', turn: B.turn, hero: heroSnap(B) });
      if (h.burn > 0) { const n = h.burn; h.burn--; hurtHero(B, n, ev, 'burn'); }
      if (B.over) return;
      B.energy = B.maxEnergy + B.nextEnergy;
      B.nextEnergy = 0;
      ev.push({ t: 'energy', n: 0, energy: B.energy });
      drawCards(B, HAND_SIZE + passive(B, 'handSize') + (B.turn === 1 ? passive(B, 'firstDraw') : 0), ev);
      fireRelics(B, 'turnStart', ev);
    }

    function costNow(B, card) {
      const c = costOf(card);
      return passive(B, 'freeFirst') && B.played === 0 ? 0 : c;
    }
    const isMastered = (B, id) => (B.mastery[id] || 0) >= MASTER_AT;
    const canPlay = (B, card) => !B.over && !!cardDef(card.id) && costNow(B, card) <= B.energy;
    const bonusOf = B => ({ miss: passive(B, 'miss') || 0, mastered: passive(B, 'mastered') || 0 });

    // Play the hand card `u`. mode is decided by the caller (the rune prompt).
    function playCard(B, u, target, mode) {
      const i = B.hand.findIndex(c => c.u === u);
      if (i < 0 || !canPlay(B, B.hand[i])) return null;
      const card = B.hand[i], def = cardDef(card.id);
      const fx = fxFor(card, mode, bonusOf(B));
      const ev = [];
      B.energy -= costNow(B, card);
      B.hand.splice(i, 1);
      B.played++; B.playedTurn++;
      let f = foeBy(B, target);
      if (!f && needsTarget(fx)) f = alive(B)[0];
      ev.push({ t: 'play', u: card.u, card, mode, uid: f ? f.uid : null, energy: B.energy, kind: def.kind });
      const goesAway = fx.exhaust || def.kind === 'power';
      // The card has left the hand before anything resolves, so its own draw
      // can never reshuffle it straight back.
      if (mode === 'right') { B.corrects++; fireRelics(B, 'onCorrect', ev); }
      if (mode === 'mastered') fireRelics(B, 'onMastered', ev);
      const targets = () => (fx.all ? alive(B) : f && !f.dead ? [f] : []);
      if (fx.dmg && !B.over) {
        for (let k = 0; k < (fx.hits || 1); k++) {
          const ts = targets();
          if (!ts.length) break;
          if (ts.length > 1) ev.push({ t: 'sweep' });
          ts.forEach(t => hurtFoe(B, t, heroAttack(B, fx.dmg, t), ev));
          if (B.over) break;
        }
      }
      if (!B.over) targets().forEach(t => applyStatus(B, t, fx, ev));
      if (!B.over) applySelf(B, fx, ev);
      else if (fx.heal) healHero(B, fx.heal, ev);
      (goesAway ? B.exhaust : B.discard).push(card);
      ev.push({ t: 'settle', u: card.u, exhaust: !!goesAway, disc: B.discard.length });
      return ev;
    }

    // The guardian's question. Right → it loses its next action.
    function answerAsk(B, uid, right) {
      const ev = [], f = foeBy(B, uid);
      if (!f) return ev;
      f.askDue = false;
      if (right) { f.stun = 1; ev.push({ t: 'stun', uid, foe: foeSnap(f) }); }
      return ev;
    }

    function endTurn(B) {
      const ev = [];
      if (B.over) return ev;
      const h = B.hero;
      ev.push({ t: 'endTurn' });
      if (h.weak > 0) h.weak--;
      while (B.hand.length) B.discard.push(B.hand.pop());
      ev.push({ t: 'discardHand', disc: B.discard.length, hero: heroSnap(B) });
      const vulnBefore = h.vuln;
      for (const f of B.foes) {
        if (f.dead) continue;
        if (f.block) { f.block = 0; ev.push({ t: 'foeSync', foe: foeSnap(f) }); }
        if (f.burn > 0) { const n = f.burn; f.burn--; hurtFoe(B, f, n, ev, 'burn'); }
        if (B.over) return ev;
        if (f.dead) continue;
        if (f.stun > 0) {
          f.stun--;
          ev.push({ t: 'stunned', uid: f.uid });
        } else {
          foeAct(B, f, ev);
          if (B.over) return ev;
          if (f.dead) continue;
          nextStep(B, f);
        }
        if (f.weak > 0) f.weak--;
        if (f.vuln > 0) f.vuln--;
        ev.push({ t: 'foeSync', foe: foeSnap(f) });
      }
      // vulnerable put on the hero this round must survive into the next one
      if (h.vuln > 0 && h.vuln <= vulnBefore) h.vuln--;
      if (B.turn >= ENRAGE_TURN) {
        alive(B).forEach(f => { f.str += 2; ev.push({ t: 'foeStatus', uid: f.uid, k: 'str', n: 2, foe: foeSnap(f), rage: true }); });
      }
      startTurn(B, ev);
      return ev;
    }
    function nextStep(B, f) {
      const d = foeDef(f), n = d.pattern.length;
      if (d.ai === 'random' && n > 1) f.step = (f.step + 1 + Math.floor(B.rng() * (n - 1))) % n;
      else f.step = (f.step + 1) % n;
    }
    function foeAct(B, f, ev) {
      const s = stepOf(f), h = B.hero;
      ev.push({ t: 'foeAct', uid: f.uid, step: s });
      if (s.t === 'atk') {
        const hits = s.hits || 1;
        for (let k = 0; k < hits; k++) {
          ev.push({ t: 'foeLunge', uid: f.uid, k });
          hurtHero(B, foeAttack(B, f, s.v || 0), ev);
          if (B.over) return;
          if (h.thorns > 0) hurtFoe(B, f, h.thorns, ev, 'thorns');
          if (f.dead || B.over) return;
        }
      }
      if (s.t === 'blk' || s.block) {
        f.block += Math.round((s.t === 'blk' ? s.v || 0 : s.block) * B.heatDmg);
        ev.push({ t: 'foeBlock', uid: f.uid, foe: foeSnap(f) });
      }
      if (s.str) { f.str += s.str; ev.push({ t: 'foeStatus', uid: f.uid, k: 'str', n: s.str, foe: foeSnap(f) }); }
      ['weak', 'vuln'].forEach(k => {
        if (s[k]) { h[k] += s[k]; ev.push({ t: 'heroStatus', k, n: s[k], bad: true, hero: heroSnap(B) }); }
      });
      const burn = s.t === 'burn' ? s.v || s.burn : s.burn;
      if (burn) { h.burn += burn; ev.push({ t: 'heroStatus', k: 'burn', n: burn, bad: true, hero: heroSnap(B) }); }
    }

    /* ----- the map ----- */
    // Floors 0-6. Neighbouring floors are joined by a "staircase" walk, which
    // gives every node a way in and a way out and can never cross two paths.
    function makeMap(seed, regionId) {
      const rng = makeRng(hashSeed(seed, regionId, 'map'));
      const widths = [rint(rng, 2, 3), rint(rng, 3, 4), rint(rng, 3, 4), rint(rng, 3, 4), 3, 2, 1];
      const map = widths.map((w, f) => Array.from({ length: w }, (_, i) => ({
        k: f === 0 ? 'battle' : f === 5 ? 'camp' : f === 6 ? 'boss' : '',
        x: w === 1 ? 0.5 : (i + 0.5) / w + (rng() - 0.5) * 0.35 / w,
        y: f === 6 || f === 0 ? 0 : (rng() - 0.5) * 0.3,
        to: [],
      })));
      for (let f = 0; f < 6; f++) {
        const n = map[f].length, m = map[f + 1].length;
        let i = 0, j = 0;
        map[f][0].to.push(0);
        while (i < n - 1 || j < m - 1) {
          const canI = i < n - 1, canJ = j < m - 1;
          const r = rng();
          if (canI && canJ && r < 0.45) { i++; j++; }
          else if (canI && (!canJ || r < 0.72)) i++;
          else j++;
          map[f][i].to.push(j);
        }
      }
      // kinds for floors 1-4
      const plan = [
        ['puzzle', 'battle', 'battle', rng() < 0.5 ? 'merchant' : 'battle'],
        ['battle', 'puzzle', rng() < 0.5 ? 'elite' : 'battle', 'battle'],
        ['elite', 'battle', 'puzzle', 'treasure'],
        ['battle', 'merchant', rng() < 0.5 ? 'elite' : 'battle'],
      ];
      for (let f = 1; f <= 4; f++) {
        const kinds = shuffle(rng, plan[f - 1].slice(0, map[f].length));
        map[f].forEach((n, i) => { n.k = kinds[i]; });
      }
      // every starting point must be able to reach a puzzle chamber by floor 4
      map[0].forEach(start => {
        let layer = start.to, found = false, last = null;
        for (let f = 1; f <= 3 && !found; f++) {
          found = layer.some(i => map[f][i].k === 'puzzle');
          last = { f, layer };
          layer = [...new Set(layer.flatMap(i => map[f][i].to))];
        }
        if (!found) map[last.f][last.layer[0]].k = 'puzzle';
      });
      return map;
    }
    // Nodes the player may step onto next.
    function openNodes(map, path) {
      const f = path.length;
      if (f >= FLOORS) return [];
      return f === 0 ? map[0].map((_, i) => i) : map[f - 1][path[f - 1]].to.slice();
    }
    function pathValid(map, path) {
      const walked = [];
      return path.length < FLOORS && path.every(i => {
        const ok = openNodes(map, walked).includes(i);
        walked.push(i);
        return ok;
      });
    }

    /* ----- encounters & offers ----- */
    const HP_BUDGET = [38, 58, 66, 84, 84, 90, 100, 104, 108, 114, 118, 124, 130, 136, 142, 148, 154, 160]; // by region.no
    function encounter(region, floor, kind, rng) {
      if (kind === 'boss') return [region.boss];
      if (kind === 'elite') return [pick(rng, region.elites)];
      const avg = id => { const h = ENEMIES()[id].hp; return (h[0] + h[1]) / 2; };
      const budget = HP_BUDGET[Math.min(region.no, HP_BUDGET.length) - 1] * (floor === 0 ? 0.75 : 0.95 + floor * 0.09);
      const out = [];
      let sum = 0;
      const cap = floor === 0 ? 2 : 3;
      while (out.length < cap) {
        const fits = region.enemies.filter(id => sum + avg(id) <= budget * 1.15 && out.filter(o => o === id).length < 2);
        if (!fits.length) break;
        const id = pick(rng, fits);
        out.push(id); sum += avg(id);
        if (sum >= budget * 0.8) break;
      }
      if (!out.length) out.push(region.enemies.slice().sort((a, b) => avg(a) - avg(b))[0]);
      return out;
    }
    const RARITY_W = { common: 62, rare: 30, epic: 8 };
    const RARITY_W_HI = { common: 30, rare: 50, epic: 20 };
    function offerCards(region, n, rng, o = {}) {
      const tiers = region.tiers && region.tiers.length ? region.tiers : [1];
      const have = new Set(o.deck || []);
      const pool = CARDS().filter(c => c.rarity !== 'starter' && tiers.includes(c.tier) && (!o.rarity || o.rarity.includes(c.rarity)));
      const W = o.high ? RARITY_W_HI : RARITY_W;
      const out = [];
      while (out.length < n) {
        const left = pool.filter(c => !out.includes(c.id));
        if (!left.length) break;
        const w = left.map(c => (W[c.rarity] || 1) * (have.has(c.id) ? 0.15 : 1) *
          (c.tier === tiers[0] ? 1 : 0.33) *
          (out.length === n - 1 && !out.some(id => cardDef(id).kind === 'attack') && c.kind === 'attack' ? 3 : 1));
        let r = rng() * w.reduce((a, b) => a + b, 0), i = 0;
        while (i < left.length - 1 && (r -= w[i]) > 0) i++;
        out.push(left[i].id);
      }
      return out;
    }
    function offerRelic(owned, rng, skip = []) {
      const W = { common: 60, rare: 30, epic: 10 };
      const pool = RELICS().filter(r => !owned.includes(r.id) && !skip.includes(r.id));
      if (!pool.length) return null;
      let r = rng() * pool.reduce((s, x) => s + (W[x.rarity] || 30), 0);
      for (const x of pool) { r -= W[x.rarity] || 30; if (r <= 0) return x.id; }
      return pool[pool.length - 1].id;
    }
    const starterDeck = () => CARDS().filter(c => c.rarity === 'starter').map(c => ({ id: c.id, up: false }));
    // The far regions hit far harder, but every run starts from the same ten
    // plain cards; a veteran sets out with some of them refined and more life.
    const VETERAN = [[0, 0], [0, 0], [0, 0], [2, 4], [6, 14], [10, 24], [10, 48, 2], [10, 62, 2], [10, 78, 3], [10, 114, 3, 3], [10, 150, 4, 4], [10, 160, 4, 4], [10, 165, 5, 6, 4], [10, 145, 5, 6, 5], [10, 200, 6, 8, 5], [10, 130, 6, 8, 8], [10, 215, 6, 8, 8], [10, 245, 6, 8, 9]]; // [refined cards, extra life, relics, fine cards, strength in every battle] by region.no
    const veteran = no => VETERAN[Math.max(1, Math.min(no || 1, VETERAN.length)) - 1];
    const veteranStr = no => veteran(no)[4] || 0; // read at every battle, so a run in progress needs nothing in its save
    function outfit(region, seed = 0) {
      const [ups, hp, gifts = 0, finds = 0, str = 0] = veteran(region.no);
      const deck = starterDeck();
      deck.slice().sort((a, b) => (cardDef(b.id).kind === 'attack') - (cardDef(a.id).kind === 'attack')).slice(0, ups).forEach(c => { c.up = true; });
      const rng = makeRng(hashSeed(seed, region.id, 'outfit')), relics = [];
      const skip = RELICS().filter(r => r.fx && r.fx.maxHp).map(r => r.id); // its life would have to be paid out here too
      for (let i = 0; i < gifts; i++) { const id = offerRelic(relics, rng, skip); if (id) relics.push(id); }
      // those from the tenth on also carry a few fine cards home from the region before
      if (finds) offerCards(REGIONS()[region.no - 2] || region, finds, rng, { rarity: ['rare', 'epic'] }).forEach(id => deck.push({ id, up: false }));
      return { deck, max: HERO_HP + hp, relics, finds, str };
    }

    return { hashSeed, makeRng, rint, pick, shuffle, baseFx, costOf, fxFor, needsTarget, newBattle, startBattle,
      playCard, endTurn, answerAsk, canPlay, costNow, isMastered, bonusOf, intentOf, heroAttack, alive, foeBy, passiveOf,
      makeMap, openNodes, pathValid, encounter, offerCards, offerRelic, starterDeck, outfit, heatStep, heroSnap, foeSnap,
      _killAll: B => { const ev = []; alive(B).slice().forEach(f => killFoe(B, f, ev)); return ev; } };
  })();

  /* ================================================================
     2. ORNAMENT — every picture in the UI is inline SVG built here.
     All strings are constants or numbers; nothing from data or the save is
     ever concatenated into markup.
     ================================================================ */
  const SVG_NS = 'http://www.w3.org/2000/svg';
  let svgSeq = 0;
  function svgEl(viewBox, inner, cls) {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', viewBox);
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    if (cls) s.setAttribute('class', cls);
    s.innerHTML = inner;
    return s;
  }
  const safeHex = c => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#c79a4b');

  /* ----- icons (24 grid, currentColor) ----- */
  const L = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  const F = (d, o) => `<path d="${d}" fill="currentColor"${o ? ` opacity="${o}"` : ''}/>`;
  const C = (x, y, r, fill) => (fill ? `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>` :
    `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="currentColor" stroke-width="1.5"/>`);
  const ICONS = {
    // intents, statuses, card kinds
    attack: F('M20.5 3.5l-1.2 5.2-8.6 8.4-3.8-3.8 8.4-8.6z') + L('M5.2 12.6l6.2 6.2M7.6 16.4L4 20'),
    guard: F('M12 2.8l7.6 2.7v5.8c0 4.7-3.1 8.1-7.6 10-4.5-1.9-7.6-5.3-7.6-10V5.5z', .28) + L('M12 2.8l7.6 2.7v5.8c0 4.7-3.1 8.1-7.6 10-4.5-1.9-7.6-5.3-7.6-10V5.5zM12 6.5v10.5M8.4 10.2h7.2'),
    skill: L('M2.5 12C5 7.8 8.2 5.7 12 5.7s7 2.1 9.5 6.3c-2.5 4.2-5.7 6.3-9.5 6.3S5 16.2 2.5 12z') + C(12, 12, 3) + C(12, 12, 1.1, 1),
    power: C(12, 12, 4) + F('M12 1.5l1.7 4.6h-3.4zM12 22.5l-1.7-4.6h3.4zM1.5 12l4.6-1.7v3.4zM22.5 12l-4.6 1.7v-3.4zM4.6 4.6l4.4 2-2.4 2.4zM19.4 19.4l-4.4-2 2.4-2.4zM4.6 19.4l2-4.4 2.4 2.4zM19.4 4.6l-2 4.4-2.4-2.4z'),
    burn: F('M12.5 2c.6 3.4 5.7 5.7 5.7 11.2A6.3 6.3 0 0 1 12 21.5a6.3 6.3 0 0 1-6.2-6.4c0-2.8 1.5-4.5 2.6-6 .2 1.5.8 2.4 1.7 2.9C9.8 8.1 10.3 4.5 12.5 2z') ,
    weak: L('M5 4l5.5 6-2 2.6 5.5 7.4M19 5l-4 4.5M20 11.5h-4M8 20l-3-2.5') + F('M14 20l.6-4 3.2 2.3z'),
    vuln: L('M12 2.8l7.6 2.7v5.8c0 4.7-3.1 8.1-7.6 10-4.5-1.9-7.6-5.3-7.6-10V5.5z') + L('M13 3.5l-3 5.5 4.5 2.5-4 9'),
    str: F('M12 3l6.5 7h-3.7v4.2H9.2V10H5.5z') + L('M8 18h8M9.5 21h5'),
    thorns: L('M12 21V3M12 8L7 4.5M12 8l5-3.5M12 13.5L5.5 10M12 13.5l6.5-3.5M12 19l-6-3.5M12 19l6-3.5'),
    stun: L('M12 12a1.5 1.5 0 1 1 1.5 1.5A4 4 0 1 1 16 10a6.5 6.5 0 1 1-6.5-5.5'),
    energy: F('M13.5 2L5 13.5h5.5L9 22l9.5-12.5H13z'),
    heart: F('M12 20.5C5.5 16 3 12.7 3 9.2A4.7 4.7 0 0 1 7.7 4.5c1.8 0 3.4 1 4.3 2.6.9-1.6 2.5-2.6 4.3-2.6A4.7 4.7 0 0 1 21 9.2c0 3.5-2.5 6.8-9 11.3z'),
    draw: L('M7 3.5h10v14H7zM4.5 6.5v14h10') + F('M12 7l2.2 3.5L12 14l-2.2-3.5z'),
    discard: L('M6 6.5l9.5-2.6 3.7 13.6-9.6 2.6zM4 9.5l-1 .3 3 11') + L('M10 10.5l5 5M14.8 9.2l-4 6.8'),
    // map nodes
    battle: L('M4 4l11.5 11.5M20 4L8.5 15.5M13.5 17.5l4-4M10.5 17.5l-4-4M16.5 16.5L20 20M7.5 16.5L4 20'),
    elite: F('M12 3c-2 2.6-5.5 2.6-8 1.5.2 3.2.5 5 1.2 7C6.6 15.5 9 19 12 21.5c3-2.5 5.4-6 6.8-10 .7-2 1-3.8 1.2-7-2.5 1.1-6 1.1-8-1.5z', .3) + L('M12 3c-2 2.6-5.5 2.6-8 1.5.2 3.2.5 5 1.2 7C6.6 15.5 9 19 12 21.5c3-2.5 5.4-6 6.8-10 .7-2 1-3.8 1.2-7-2.5 1.1-6 1.1-8-1.5zM7.5 10l3 1.5M16.5 10l-3 1.5M10 16h4'),
    puzzle: C(12, 12, 8.5) + C(12, 12, 4.5) + L('M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4') + F('M12 9.8l2.2 2.2-2.2 2.2L9.8 12z'),
    camp: F('M12 3c.5 2.8 4.3 4.6 4.3 8.9A4.3 4.3 0 0 1 12 16.3a4.3 4.3 0 0 1-4.3-4.4c0-2 1-3.2 1.9-4.3.2 1.1.6 1.7 1.2 2.1C10.7 7.3 10.7 5 12 3z') + L('M4 20.5l16-4M4 16.5l16 4'),
    merchant: L('M12 3v17.5M8 20.5h8M4.5 6.5h15M4.5 6.5L2 13h5zM19.5 6.5L17 13h5z') + F('M2 13h5a2.5 2.5 0 0 1-5 0zM17 13h5a2.5 2.5 0 0 1-5 0z') + C(12, 4, 1.2, 1),
    treasure: L('M3.5 11V8.5A4 4 0 0 1 7.5 4.5h9a4 4 0 0 1 4 4V11M3 11h18v8.5H3zM7 4.5V19.5M17 4.5V19.5') + F('M10 9.5h4v5l-2 1.5-2-1.5z'),
    boss: F('M3 8l4 3 5-7.5 5 7.5 4-3-1.8 9H4.8z', .3) + L('M3 8l4 3 5-7.5 5 7.5 4-3-1.8 9H4.8zM5.5 20.5h13') + C(12, 13, 1.6, 1),
    // chrome
    coin: C(12, 12, 8.7) + C(12, 12, 6) + F('M12 8l1.2 2.7 2.8.3-2.1 1.9.6 2.9L12 14.3l-2.5 1.5.6-2.9L8 11l2.8-.3z'),
    sound: F('M4 9.5h3.5L12 5.5v13l-4.5-4H4z') + L('M15 9.3a4 4 0 0 1 0 5.4M17.5 6.8a7.5 7.5 0 0 1 0 10.4'),
    info: C(12, 12, 8.7) + L('M12 11v5.5') + C(12, 7.8, 1, 1),
    book: L('M12 6c-2-1.5-5-2-8.5-1.8v13.6c3.5-.2 6.5.3 8.5 1.8 2-1.5 5-2 8.5-1.8V4.2C17 4 14 4.5 12 6zM12 6v13.6'),
    menu: L('M4.5 7h15M4.5 12h15M4.5 17h15'),
    close: L('M6 6l12 12M18 6L6 18'),
    lock: L('M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5') + F('M5.5 10.5h13v10h-13z', .3) + L('M5.5 10.5h13v10h-13zM12 14.5v2.5'),
    film: L('M3.5 5h17v14h-17zM7.5 5v14M16.5 5v14M3.5 9.7h4M3.5 14.3h4M16.5 9.7h4M16.5 14.3h4'),
    play: F('M8 5l11 7-11 7z'),
    arrow: L('M5 12h14M13 6l6 6-6 6'),
    check: L('M5 12.5l4.5 4.5L19 7'),
    trash: L('M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5'),
    up: L('M12 20V5M6 11l6-6 6 6'),
    hand: F('M9 11V4.5a1.5 1.5 0 0 1 3 0V10l5.5 1.2c1.3.3 2 1.2 1.8 2.5l-.8 4.8a3 3 0 0 1-3 2.5h-3.7a3 3 0 0 1-2.3-1L5.5 15.5c-1-1.3.6-2.8 1.9-1.9L9 14.8z'),
    // relics
    scarab: L('M12 7v13M12 7c-3.5 0-5.5 2.8-5.5 6.5S9 20.5 12 20.5s5.5-3.3 5.5-7S15.5 7 12 7zM6.8 11L3.5 9M6.5 14.5H3M7.5 17.8L4.5 20M17.2 11l3.3-2M17.5 14.5H21M16.5 17.8l3 2.2') + C(12, 5, 2),
    eye: L('M2.5 11C5 7.5 8.2 6 12 6s7 1.5 9.5 5c-2.5 3.5-5.7 5-9.5 5s-7-1.5-9.5-5zM9.5 15.8L8 21M14 15.9c.5 2.6 2 4 4.5 4.1M3 6c2.5-2.3 5.5-3.3 9-3.3s6.5 1 9 3.3') + C(12, 11, 2.3, 1),
    ankh: L('M12 11.5c-2.5-2-4-4-4-5.7a4 4 0 0 1 8 0c0 1.7-1.5 3.7-4 5.7zM12 11.5V21.5M5.5 13.5h13'),
    lotus: L('M12 4c2.5 3 3.5 5.5 3.5 8.2S14 17.5 12 19c-2-1.5-3.5-4.1-3.5-6.8S9.5 7 12 4zM8.7 9.5C6.5 8.3 4.7 8 3 8.2c.3 5 3.5 9 9 10.8M15.3 9.5c2.2-1.2 4-1.5 5.7-1.3-.3 5-3.5 9-9 10.8M5 21.5h14'),
    feather: L('M4 20.5C8 13 12.5 8.5 18 6M6.5 16.5c-1-6 4-12.5 13.5-13.5.5 8-4 14.5-11.5 13.5zM9.5 12.5L9 9.5M12.5 9.7l-.2-3.2M11.5 14l3.5.3M14.5 11l3.3.2'),
    mask: F('M5 4.5c4.5-1.7 9.5-1.7 14 0 .5 7-1.5 13-7 17-5.5-4-7.5-10-7-17z', .28) + L('M5 4.5c4.5-1.7 9.5-1.7 14 0 .5 7-1.5 13-7 17-5.5-4-7.5-10-7-17zM8 10c1-.8 2-.8 3 0M13 10c1-.8 2-.8 3 0M12 10.5V14M9.5 17c1.6-1 3.4-1 5 0'),
    jade: C(12, 12, 8.7) + C(12, 12, 3) + L('M12 3.3v3M12 17.7v3M3.3 12h3M17.7 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2'),
    sun: C(12, 12, 4.2, 1) + L('M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2'),
    moon: F('M15.5 3A9.3 9.3 0 1 0 21 15.8 8 8 0 0 1 15.5 3z') + F('M18.5 7l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z'),
    lamp: L('M3 11.5c2 .2 3.5 1 4.5 2.5h9c1.5 0 3-1.2 3.5-3l1.5-.5M7.5 14c0 2.5 1.7 4 4.5 4s4.7-1.5 4.7-4M9.5 18l-1.5 3h8l-1.5-3M9 14c.3-2 1.5-3 3-3s2.7 1 3 3M12 11V9') + F('M3 9.5c-1-1.6.6-2.3.3-4 1.7 1 2.2 2.9.7 4z'),
    key: C(8, 8, 4.5) + L('M11.2 11.2L20 20M16.5 16.5l2.5-2.5M18.5 18.5l2-2') + C(8, 8, 1.3, 1),
    compass: C(12, 12, 8.7) + F('M16.5 7.5l-3 6-6 3 3-6z') + L('M12 3.3v1.5M12 19.2v1.5M3.3 12h1.5M19.2 12h1.5'),
    hourglass: L('M6 3h12M6 21h12M7.5 3c0 5 4.5 6 4.5 9s-4.5 4-4.5 9M16.5 3c0 5-4.5 6-4.5 9s4.5 4 4.5 9') + F('M9.5 7h5L12 10.5zM8.7 20c.5-2.5 2-3.5 3.3-3.5s2.8 1 3.3 3.5z'),
    dagger: F('M20.5 3.5l-2 6-8 7.5-3.5-3.5L14.5 5.5z') + L('M5.5 12l6.5 6.5M7.7 16.3L4 20'),
    scroll: L('M6 4h11a2.5 2.5 0 0 1 2.5 2.5V8H15M6 4a2 2 0 0 0-2 2v2h4M8 6v12.5A2.5 2.5 0 0 1 5.5 21H15a2.5 2.5 0 0 0 2.5-2.5V8M10.5 11h4.5M10.5 14.5H15'),
  };
  const icon = (name, cls) => svgEl('0 0 24 24', ICONS[name] || ICONS.info, 'rl-i' + (cls ? ' ' + cls : ''));

  /* ----- card art: a rosette grown from the card id, so no two plates match ----- */
  function star(cx, cy, r, n, k, rot) {
    const pt = i => {
      const a = rot + (i / n) * Math.PI * 2;
      return (cx + Math.cos(a) * r).toFixed(1) + ' ' + (cy + Math.sin(a) * r).toFixed(1);
    };
    let d = '';
    const g = (a, b) => (b ? g(b, a % b) : a);
    const loops = g(n, k);
    for (let s = 0; s < loops; s++) {
      for (let i = 0; i <= n / loops; i++) d += (i ? 'L' : 'M') + pt((s + i * k) % n);
      d += 'Z';
    }
    return d;
  }
  function sigil(id) {
    const rng = Engine.makeRng(Engine.hashSeed('sigil', id));
    const n = [6, 7, 8, 9, 10, 12][Math.floor(rng() * 6)];
    const k = 2 + Math.floor(rng() * (Math.floor((n - 1) / 2) - 1));
    const rot = -Math.PI / 2;
    const p = (d, w, o) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" opacity="${o}"/>`;
    let s = p(star(0, 0, 46, n, k, rot), 0.9, 0.75) + p(star(0, 0, 46, n, 1, rot), 0.6, 0.45);
    s += p(star(0, 0, 33, n, Math.max(2, k - 1), rot + Math.PI / n), 0.7, 0.55);
    let petals = '';
    const petal = 1 + Math.floor(rng() * 3);
    const inner = rng() < 0.5 ? 20 : 25;
    for (let i = 0; i < n; i++) {
      const deg = (i / n) * 360;
      petals += `<g transform="rotate(${deg.toFixed(1)})">` + (petal) + '</g>';
    }
    const shape = { 1: `<path d="M0 -46Q7 -34 0 ${-inner}Q-7 -34 0 -46Z" fill="none" stroke="currentColor" stroke-width=".7" opacity=".7"/>`,
      2: '<circle cx="0" cy="-39" r="3.2" fill="currentColor" opacity=".55"/><path d="M0 -56L2 -50L0 -47L-2 -50Z" fill="currentColor" opacity=".6"/>',
      3: `<path d="M-6 -30Q0 -54 6 -30" fill="none" stroke="currentColor" stroke-width=".7" opacity=".75"/><circle cx="0" cy="-52" r="1.5" fill="currentColor" opacity=".7"/>` };
    s += petals.replace(/>([123])<\/g>/g, (_, x) => '>' + shape[x] + '</g>');
    s += '<circle r="50" fill="none" stroke="currentColor" stroke-width=".5" opacity=".5"/><circle r="17.5" fill="var(--k-deep)" stroke="currentColor" stroke-width="1"/>';
    return s;
  }

  // One window shape per kind — the silhouette alone tells attack from guard.
  const WINDOW = {
    attack: 'M44 176V108C44 82 70 66 100 44C130 66 156 82 156 108V176Z',
    guard: 'M66 52H134L160 80V146L134 176H66L40 146V80Z',
    skill: 'M100 46A66 66 0 1 1 99.9 46Z',
    power: 'M100 42L118 62L145 58L143 86L166 104L148 124L154 152L126 154L110 178H90L74 154L46 152L52 124L34 104L57 86L55 58L82 62Z',
  };
  const CORNER = '<path d="M9 40V20Q9 9 20 9H40" /><path d="M14 46V24Q14 14 24 14H46" stroke-width=".7" opacity=".7"/><path d="M14 14Q26 16 27 27Q16 26 14 14Z" fill="var(--c-gold)" fill-opacity=".35" stroke-width=".8"/><circle cx="31" cy="31" r="1.7" fill="var(--c-gold)" stroke="none"/>';
  function plate(kind) {
    const u = 'rlg' + (++svgSeq);
    const w = WINDOW[kind] || WINDOW.skill;
    const corners = [['', 1], ['translate(200 0) scale(-1 1)', 1], ['translate(0 290) scale(1 -1)', 1], ['translate(200 290) scale(-1 -1)', 1]]
      .map(c => `<g transform="${c[0]}">${CORNER}</g>`).join('');
    return `<defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#2a201a"/><stop offset=".45" stop-color="#17110e"/><stop offset="1" stop-color="#0d0a09"/></linearGradient>
      <radialGradient id="${u}b" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="var(--k-lit)"/><stop offset=".55" stop-color="var(--k-mid)"/><stop offset="1" stop-color="var(--k-deep)"/></radialGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe7b0"/><stop offset=".35" stop-color="var(--c-gold)"/><stop offset=".65" stop-color="#8a6430"/><stop offset="1" stop-color="#e9cd8b"/></linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="197" height="287" rx="11" fill="url(#${u}a)" stroke="url(#${u}c)" stroke-width="3"/>
      <rect x="6" y="6" width="188" height="278" rx="7" fill="none" stroke="var(--k-mid)" stroke-width="1.2" opacity=".9"/>
      <g fill="none" stroke="var(--c-gold)" stroke-width="1.3">${corners}</g>
      <path d="${w}" fill="url(#${u}b)" stroke="url(#${u}c)" stroke-width="2.6"/>
      <path d="${w}" fill="none" stroke="#fff3cf" stroke-width=".7" opacity=".35" transform="translate(100 110) scale(.93) translate(-100 -110)"/>
      <path d="M22 226H76M124 226H178" stroke="var(--c-gold)" stroke-width=".9" opacity=".7"/>`;
  }

  /* ----- enemy medallions (used when there is no WebGL) ----- */
  const BODIES = {
    golem: '<path d="M50 14l12 6 2 12-6 6h-16l-6-6 2-12zM30 40l14-4h12l14 4 10 8 4 22-10 4-4-16-4 10 2 22H52l-2-14-2 14H32l2-22-4-10-4 16-10-4 4-22z"/>',
    beetle: '<path d="M50 16c7 0 11 5 11 11l-3 5h-16l-3-5c0-6 4-11 11-11zM34 36h32c7 8 9 18 7 29-2 13-11 22-23 24-12-2-21-11-23-24-2-11 0-21 7-29z"/><path d="M27 42L13 33M25 55H9M28 70l-13 9M73 42l14-9M75 55h16M72 70l13 9M44 17L36 8M56 17l8-9" fill="none" stroke-width="4" stroke-linecap="round"/><path d="M50 37v50" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="2"/>',
    serpent: '<path d="M50 5C61 5 67 11 68 20C82 25 88 40 78 54C73 61 64 64 60 69C74 69 90 73 90 83C90 93 70 97 50 97S10 93 10 83C10 73 26 69 40 69C36 64 27 61 22 54C12 40 18 25 32 20C33 11 39 5 50 5Z"/><path d="M50 40V70M42 46h16M41 52h18M43 58h14M45 64h10M24 81c12-5 40-5 52 0M20 87c14 5 46 5 60 0" fill="none" stroke="#000" stroke-opacity=".42" stroke-width="1.8"/><path d="M46 31l4 4 4-4" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="1.8"/>',
    feline: '<path d="M28 12l12 12h20l12-12 4 24c0 12-6 20-14 24l14 12-2 18H26l-2-18 14-12c-8-4-14-12-14-24z"/><path d="M46 44h8l-4 5z" fill="#000" fill-opacity=".5"/>',
    wraith: '<path d="M50 8c15 0 24 12 24 28 0 9 2 15 8 24l-10-2 4 16-12-7-3 19-11-11-11 11-3-19-12 7 4-16-10 2c6-9 8-15 8-24C26 20 35 8 50 8z"/><path d="M36 30c3-9 25-9 28 0 1 12-6 22-14 22s-15-10-14-22z" fill="#000" fill-opacity=".55"/>',
    idol: '<path d="M26 12h48l-4 14 4 6v26l-8 8v8h12v14H22V74h12v-8l-8-8V32l4-6z"/><path d="M38 56h24v5H38z" fill="#000" fill-opacity=".5"/><path d="M34 12L50 3l16 9" fill="none" stroke-width="3"/>',
    automaton: '<path d="M38 12h24v16l-5 5H43l-5-5zM30 36h40v28H30zM20 38h8v26h-8zM72 38h8v26h-8zM35 67h11v21H35zM54 67h11v21H54z"/><circle cx="50" cy="50" r="9" fill="#000" fill-opacity=".45"/><path d="M50 41v18M41 50h18M44 44l12 12M56 44L44 56" fill="none" stroke-width="1.6"/><path d="M50 12V5" fill="none" stroke-width="3"/>',
    bird: '<path d="M50 12c8 0 13 6 13 13l9 5-9 3c1 5 4 9 9 12l20-12c0 24-12 40-30 44l-4 12-8-8-8 8-4-12C20 73 8 57 8 33l20 12c6-4 9-9 9-15 0-11 5-18 13-18z"/>',
  };
  Object.assign(BODIES, {
    ram: '<path d="M50 16C61 16 68 24 68 36C68 50 60 68 50 78C40 68 32 50 32 36C32 24 39 16 50 16Z"/><path d="M36 22C20 10 4 22 7 40C9 52 22 56 28 47C32 40 24 34 19 39M64 22C80 10 96 22 93 40C91 52 78 56 72 47C68 40 76 34 81 39" fill="none" stroke-width="6.5" stroke-linecap="round"/><path d="M22 94C24 78 32 66 38 62L50 80L62 62C68 66 76 78 78 94Z"/><path d="M50 40V64M45 66l5 5 5-5" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="2"/>',
    knight: '<path d="M50 6C64 6 71 16 71 30V44L58 54V36H42V54L29 44V30C29 16 36 6 50 6Z"/><path d="M42 34h16v5H42z" fill="#000" fill-opacity=".6"/><path d="M50 2V20" fill="none" stroke-width="4" stroke-linecap="round"/><path d="M28 54L50 60L72 54L80 94H20Z"/><circle cx="35" cy="72" r="20"/><circle cx="35" cy="72" r="14" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="2"/><circle cx="35" cy="72" r="4"/><path d="M84 96V18" fill="none" stroke-width="3"/><path d="M84 3l6 14-6 8-6-8z"/>',
    squid: '<path d="M50 4C66 14 74 30 70 48C68 56 60 60 50 60S32 56 30 48C26 30 34 14 50 4Z"/><path d="M34 56C28 72 10 66 12 82C13 90 22 90 22 84M42 59C40 76 28 80 30 94M50 60V96M58 59C60 76 72 80 70 94M66 56C72 72 90 66 88 82C87 90 78 90 78 84" fill="none" stroke-width="6" stroke-linecap="round"/>',
  });
  Object.assign(BODIES, {
    oni: '<path d="M34 24C26 18 24 8 28 2C32 10 38 14 43 17ZM66 24C74 18 76 8 72 2C68 10 62 14 57 17Z"/><path d="M50 14C66 14 74 26 73 40C72 54 62 64 50 64S28 54 27 40C26 26 34 14 50 14Z"/><path d="M30 30L46 36M70 30L54 36M38 51Q50 45 62 51" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/><path d="M39 54l3-12 4 11zM61 54l-3-12-4 11z" fill="#fff" fill-opacity=".85"/><path d="M18 96C20 78 30 68 40 66L50 74L60 66C70 68 80 78 82 96Z"/><path d="M84 96L78 44Q84 34 92 42L92 96Z"/><path d="M81 52l9-3M82 62l9-3M83 72l8-3" stroke="#000" stroke-opacity=".45" stroke-width="2"/>',
    elephant: '<path d="M30 20C12 14 2 28 4 46C6 62 20 66 30 56ZM70 20C88 14 98 28 96 46C94 62 80 66 70 56Z"/><path d="M50 10C66 10 74 22 73 38C72 52 64 58 58 60V78C58 90 72 90 72 80" fill="none" stroke-width="13" stroke-linecap="round"/><path d="M50 8C68 8 76 22 74 38C72 54 62 62 50 62S28 54 26 38C24 22 32 8 50 8Z"/><path d="M36 58C32 70 24 76 16 76C22 80 36 78 42 62ZM64 58C68 68 80 72 88 68C84 76 70 78 60 64Z" fill="#fff" fill-opacity=".9"/><path d="M36 10L50 30L64 10L60 4H40Z" fill="#000" fill-opacity=".35"/><circle cx="50" cy="17" r="4"/>',
    peacock: '<path d="M50 60L7 50M50 60L12 35M50 60L22 23M50 60L35 15M50 60L50 12M50 60L65 15M50 60L78 23M50 60L88 35M50 60L93 50" fill="none" stroke-width="4.5"/><circle cx="7" cy="50" r="6.5"/><circle cx="7" cy="50" r="3" fill="#000" fill-opacity=".55"/><circle cx="12" cy="35" r="6.5"/><circle cx="12" cy="35" r="3" fill="#000" fill-opacity=".55"/><circle cx="22" cy="23" r="6.5"/><circle cx="22" cy="23" r="3" fill="#000" fill-opacity=".55"/><circle cx="35" cy="15" r="6.5"/><circle cx="35" cy="15" r="3" fill="#000" fill-opacity=".55"/><circle cx="50" cy="12" r="6.5"/><circle cx="50" cy="12" r="3" fill="#000" fill-opacity=".55"/><circle cx="65" cy="15" r="6.5"/><circle cx="65" cy="15" r="3" fill="#000" fill-opacity=".55"/><circle cx="78" cy="23" r="6.5"/><circle cx="78" cy="23" r="3" fill="#000" fill-opacity=".55"/><circle cx="88" cy="35" r="6.5"/><circle cx="88" cy="35" r="3" fill="#000" fill-opacity=".55"/><circle cx="93" cy="50" r="6.5"/><circle cx="93" cy="50" r="3" fill="#000" fill-opacity=".55"/><path d="M50 28C58 28 60 36 57 44C55 52 68 62 68 78C68 90 60 96 50 96S32 90 32 78C32 62 45 52 43 44C40 36 42 28 50 28Z"/><path d="M46 28L42 18M50 28V15M54 28L58 18" fill="none" stroke-width="2"/><path d="M47 41h6l-3 7z" fill="#000" fill-opacity=".5"/>',
    monkey: '<path d="M22 30C10 26 8 44 20 48ZM78 30C90 26 92 44 80 48Z"/><path d="M50 8C68 8 78 22 77 38C76 56 64 64 50 64S24 56 23 38C22 22 32 8 50 8Z"/><path d="M50 26C56 20 68 24 67 36C66 44 63 46 63 50C63 57 56 60 50 60S37 57 37 50C37 46 34 44 33 36C32 24 44 20 50 26Z" fill="#000" fill-opacity=".32"/><path d="M42 52Q50 57 58 52" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="2.5" stroke-linecap="round"/><path d="M24 96C24 80 32 70 42 67H58C68 70 76 80 76 96Z"/><path d="M78 92C94 86 96 66 86 62C80 60 78 68 84 70" fill="none" stroke-width="5" stroke-linecap="round"/>',
  });
  Object.assign(BODIES, {
    harlequin: '<path d="M50 24C40 8 20 4 8 20C6 26 10 30 15 28C22 20 30 24 34 36L50 30L66 36C70 24 78 20 85 28C90 30 94 26 92 20C80 4 60 8 50 24Z"/><circle cx="11" cy="31" r="5"/><circle cx="89" cy="31" r="5"/><path d="M30 34Q50 24 70 34C73 52 64 70 50 76C36 70 27 52 30 34Z"/><path d="M32 40C38 36 46 38 49 44C44 52 34 50 32 40ZM68 40C62 36 54 38 51 44C56 52 66 50 68 40Z" fill="#000" fill-opacity=".62"/><path d="M50 46v10M43 64Q50 69 57 64" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/><path d="M14 98C18 84 30 74 40 74L50 82L60 74C70 74 82 84 86 98Z"/><path d="M36 80l6 9-6 9-6-9zM64 80l6 9-6 9-6-9zM50 84l5 7-5 7-5-7z" fill="#000" fill-opacity=".4"/>',
    turtle: '<path d="M50 4C59 4 64 12 62 22C60 28 40 28 38 22C36 12 41 4 50 4Z"/><path d="M30 34C16 22 4 26 2 40C10 44 20 46 28 48ZM70 34C84 22 96 26 98 40C90 44 80 46 72 48ZM30 78C20 82 16 90 18 96C28 96 34 90 38 86ZM70 78C80 82 84 90 82 96C72 96 66 90 62 86Z"/><path d="M50 22C70 22 82 38 82 56C82 76 66 92 50 94C34 92 18 76 18 56C18 38 30 22 50 22Z"/><path d="M50 36l13 8v16l-13 8-13-8V44zM50 36V24M63 44l13-8M63 60l15 8M50 68v24M37 60l-15 8M37 44l-13-8" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2.6"/>',
    crocodile: '<path d="M38 8C30 8 26 14 28 22C20 30 20 40 26 48L34 78C36 92 42 97 50 97S64 92 66 78L74 48C80 40 80 30 72 22C74 14 70 8 62 8C56 8 54 14 50 14S44 8 38 8Z"/><path d="M44 88a2.500 2.500 0 1 0 .1 0M56 88a2.500 2.500 0 1 0 .1 0" fill="#000"/><path d="M50 26V76M42 34h16M43 46h14M44 58h12M45 70h10" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="2"/><path d="M29 54l-6 4 8 4zM32 64l-7 4 9 4zM34 75l-6 5 9 3zM71 54l6 4-8 4zM68 64l7 4-9 4zM66 75l6 5-9 3z" fill="#fff" fill-opacity=".9"/>',
    moai: '<path d="M32 6H68L74 30L70 36L74 62L66 78H34L26 62L30 36L26 30Z"/><path d="M22 34l7 2-2 26-6-6zM78 34l-7 2 2 26 6-6z"/><path d="M28 30H72L68 40H57L60 62H40L43 40H32Z" fill="#000" fill-opacity=".38"/><path d="M44 36h12l5 26H39z"/><path d="M38 70h24" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="3.500"/><path d="M14 98C16 86 26 80 36 79H64C74 80 84 86 86 98Z"/>',
    tiki: '<path d="M24 22L12 8L30 14L34 2L42 13L50 0L58 13L66 2L70 14L88 8L76 22Z"/><path d="M24 20H76V70L68 80H32L24 70Z"/><path d="M28 30Q39 24 47 34L45 46Q35 50 28 42ZM72 30Q61 24 53 34L55 46Q65 50 72 42Z" fill="#000" fill-opacity=".45"/><path d="M46 42h8l5 12H41z"/><path d="M30 60H70V74H30Z" fill="#000" fill-opacity=".6"/><path d="M34 60h7v7h-7zM46 60h8v7h-8zM59 60h7v7h-7zM40 74h7v-6h-7zM53 74h7v-6h-7z" fill="#fff" fill-opacity=".85"/><path d="M34 82H66L72 98H28Z"/>',
    lion: '<path d="M50 0L60 8L73 5L78 17L91 21L90 34L99 44L92 55L95 68L83 74L80 87L67 87L58 97L50 90L42 97L33 87L20 87L17 74L5 68L8 55L1 44L10 34L9 21L22 17L27 5L40 8Z"/><path d="M29 22C22 18 20 28 26 34ZM71 22C78 18 80 28 74 34Z"/><path d="M50 18C66 18 75 28 74 44C73 58 64 74 50 78C36 74 27 58 26 44C25 28 34 18 50 18Z" stroke="#000" stroke-opacity=".5" stroke-width="2"/><path d="M42 50h16l-8 9zM50 59v6M50 65q-7 6-12 1M50 65q7 6 12 1" fill="#000" fill-opacity=".6" stroke="#000" stroke-opacity=".6" stroke-width="2"/>',
    lioness: '<path d="M30 20L34 2L42 12L50 0L58 12L66 2L70 20Q50 12 30 20Z"/><path d="M26 26C12 14 8 32 21 42ZM74 26C88 14 92 32 79 42Z"/><path d="M50 16C68 16 80 28 78 46C77 62 66 80 50 84C34 80 23 62 22 46C20 28 32 16 50 16Z"/><path d="M41 54h18l-9 10zM50 64v6M50 70q-8 6-13 1M50 70q8 6 13 1" fill="#000" fill-opacity=".6" stroke="#000" stroke-opacity=".6" stroke-width="2"/><path d="M20 98C22 86 32 80 40 82L50 88L60 82C68 80 78 86 80 98Z"/><path d="M34 92l6-6 6 6-6 6zM54 92l6-6 6 6-6 6z" fill="#000" fill-opacity=".45"/>',
    phantom: '<path d="M22 24Q50 14 78 24L64 20L60 2H40L36 20Z"/><path d="M50 20C68 20 80 40 84 66L92 96L76 90L64 98L50 90L36 98L24 90L8 96L16 66C20 40 32 20 50 20Z"/><path d="M34 32H66C68 44 62 50 58 56L52 78H48L42 56C38 50 32 44 34 32Z" fill="#fff" fill-opacity=".82"/><path d="M36 38q7-4 11 3-5 7-11-3zM64 38q-7-4-11 3 5 7 11-3z" fill="#000" fill-opacity=".8" stroke="none"/>',
    buffalo: '<path d="M50 26C40 14 22 26 16 34C8 32 6 18 12 8C0 16 -2 44 16 48C28 50 36 42 42 38H58C64 42 72 50 84 48C102 44 100 16 88 8C94 18 92 32 84 34C78 26 60 14 50 26Z"/><path d="M20 52l12-4 2 10zM80 52l-12-4-2 10z"/><path d="M34 40H66L70 58L62 84C58 94 42 94 38 84L30 58Z"/><path d="M42 82a3 3 0 1 0 .1 0M58 82a3 3 0 1 0 .1 0" fill="#000" fill-opacity=".7"/>',
    hyena: '<path d="M22 30C8 22 8 4 20 2C32 4 36 14 36 22ZM78 30C92 22 92 4 80 2C68 4 64 14 64 22Z"/><path d="M42 18L45 4L50 14L55 4L58 18Z"/><path d="M50 14C68 14 78 26 76 42C74 56 64 60 62 72C60 84 56 90 50 90S40 84 38 72C36 60 26 56 24 42C22 26 32 14 50 14Z"/><path d="M44 72h12l-6 8z" fill="#000" fill-opacity=".7"/><path d="M34 58a2 2 0 1 0 .1 0M66 58a2 2 0 1 0 .1 0M30 50a2 2 0 1 0 .1 0M70 50a2 2 0 1 0 .1 0M44 22a2 2 0 1 0 .1 0M56 22a2 2 0 1 0 .1 0" fill="#000" fill-opacity=".5"/>',
  });
  Object.assign(BODIES, {
    stag: '<path d="M42 34C30 30 20 22 18 4L24 14L28 2L32 18C36 24 42 26 46 30ZM58 34C70 30 80 22 82 4L76 14L72 2L68 18C64 24 58 26 54 30Z"/><path d="M24 24L6 16L14 28L4 34L30 32ZM76 24L94 16L86 28L96 34L70 32Z"/><path d="M34 42L16 38Q20 52 36 50ZM66 42L84 38Q80 52 64 50Z"/><path d="M50 28C62 28 68 36 66 48L60 72C59 82 56 86 50 86S41 82 40 72L34 48C32 36 38 28 50 28Z"/><path d="M44 76h12l-6 7z" fill="#000" fill-opacity=".65"/><path d="M50 34V66M44 40l6 6 6-6" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="2"/><path d="M22 98C24 86 32 76 40 74L50 90L60 74C68 76 76 86 78 98Z"/>',
    horse: '<path d="M34 20L30 0L46 12L54 12L70 0L66 20C76 34 72 50 66 62L62 84C60 94 56 97 50 97S40 94 38 84L34 62C28 50 24 34 34 20Z"/><path d="M50 6C60 14 60 28 54 42L50 52L46 42C40 28 40 14 50 6Z" fill="#000" fill-opacity=".45"/><path d="M30 24C16 40 16 62 26 84C28 68 32 58 34 50ZM70 24C84 40 84 62 74 84C72 68 68 58 66 50Z"/><path d="M44 84a2.500 3 0 1 0 .1 0M56 84a2.500 3 0 1 0 .1 0" fill="#000" fill-opacity=".7"/><path d="M36 70H64" fill="none" stroke-width="3"/>',
    fish: '<path d="M50 2C56 12 58 18 62 24C74 30 82 42 82 54L98 72L78 68C74 82 62 92 50 94C38 92 26 82 22 68L2 72L18 54C18 42 26 30 38 24C42 18 44 12 50 2Z"/><path d="M28 62Q50 50 72 62Q66 82 50 84Q34 82 28 62Z" fill="#000" fill-opacity=".72"/><path d="M30 62l5 10 5-13 5 12 5-14 5 14 5-12 5 13 5-10Q50 50 30 62ZM36 78l5-8 4 11 5-9 5 9 4-11 5 8Q50 88 36 78Z" fill="#fff" fill-opacity=".9" stroke="none"/><path d="M22 44l8 3M20 51l9 2M78 44l-8 3M80 51l-9 2" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2.200"/>',
    angler: '<path d="M50 26C74 26 90 42 90 62C90 82 72 96 50 96S10 82 10 62C10 42 26 26 50 26Z"/><path d="M12 48L0 38L4 62ZM88 48L100 38L96 62Z"/><path d="M48 28C46 12 56 2 70 8" fill="none" stroke-width="3.500" stroke-linecap="round"/><circle cx="74" cy="12" r="7"/><path d="M18 62Q50 48 82 62Q76 90 50 90T18 62Z" fill="#000" fill-opacity=".75"/><path d="M20 62l6 18 6-23 6 20 6-23 6 22 6-22 6 23 6-20 6 23 6-18Q50 48 20 62ZM30 84l5-12 5 15 5-12 5 13 5-13 5 12 5-15 5 12Q50 96 30 84Z" fill="#fff" fill-opacity=".85" stroke="none"/>',
    ray: '<path d="M50 14C56 14 60 18 62 24C76 30 90 42 99 62C84 58 72 62 62 72C58 78 54 82 50 84C46 82 42 78 38 72C28 62 16 58 1 62C10 42 24 30 38 24C40 18 44 14 50 14Z"/><path d="M42 16C38 10 36 6 38 2M58 16C62 10 64 6 62 2" fill="none" stroke-width="4" stroke-linecap="round"/><path d="M50 82C52 90 46 94 50 100" fill="none" stroke-width="3" stroke-linecap="round"/><path d="M50 30V76M34 36Q22 46 14 54M66 36Q78 46 86 54M40 50h20M42 58h16" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="2"/>',
    crab: '<path d="M22 42C8 40 2 26 10 10C12 18 16 20 20 20C20 12 24 6 30 4C36 18 34 32 28 42ZM78 42C92 40 98 26 90 10C88 18 84 20 80 20C80 12 76 6 70 4C64 18 66 32 72 42Z"/><path d="M42 44V32M58 44V32" fill="none" stroke-width="4"/><circle cx="42" cy="30" r="6"/><circle cx="58" cy="30" r="6"/><path d="M50 40C74 40 90 50 88 62C86 78 70 86 50 86S14 78 12 62C10 50 26 40 50 40Z"/><path d="M14 66L2 78L6 90M20 76L10 90L16 98M86 66L98 78L94 90M80 76L90 90L84 98" fill="none" stroke-width="5" stroke-linecap="round"/><path d="M28 52Q50 44 72 52M24 62Q50 54 76 62M40 74Q50 80 60 74" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2.600" stroke-linecap="round"/>',
    eagle: '<path d="M50 8C70 8 80 22 78 38L90 62L78 60L82 78L70 74L68 92L50 98L32 92L30 74L18 78L22 60L10 62L22 38C20 22 30 8 50 8Z"/><path d="M36 28L50 34L64 28M34 32L46 40M66 32L54 40" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="3"/><path d="M42 42Q50 36 58 42L56 58Q54 68 50 74Q46 68 44 58Z" fill="#ffd98a"/><path d="M44 52Q50 56 56 52" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="2"/><path d="M34 76l6 8M50 80v8M66 76l-6 8" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="2"/>',
    wolf: '<path d="M22 40L16 2L40 22Q50 18 60 22L84 2L78 40L92 54L78 58L84 74L68 72L58 92L50 97L42 92L32 72L16 74L22 58L8 54Z"/><path d="M24 14L36 26L28 34ZM76 14L64 26L72 34Z" fill="#000" fill-opacity=".5"/><path d="M50 40L58 62L56 80Q50 86 44 80L42 62Z" fill="#000" fill-opacity=".25"/><path d="M44 74h12l-6 8z" fill="#000" fill-opacity=".75"/><path d="M50 22V40M30 60l8 4M70 60l-8 4" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="2.200"/>',
    dolmen: '<path d="M10 4H90L94 20L86 28H14L6 20Z"/><path d="M16 28H40L42 90H12ZM60 28H84L88 90H58Z"/><path d="M40 34H60V66L50 76L40 66Z"/><path d="M27 48a5 5 0 1 1-5 5a9 9 0 0 1 14-7M73 48a5 5 0 1 0 5 5a9 9 0 0 0-14-7M20 14h60" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="2.600"/><path d="M8 90H46V97H6ZM54 90H92L94 97H54Z"/>',
    leviathan: '<path d="M50 14L42 0L36 14L22 2L22 20L4 16L14 32L0 42L16 46L8 62L24 58ZM50 14L58 0L64 14L78 2L78 20L96 16L86 32L100 42L84 46L92 62L76 58Z"/><path d="M50 10C70 10 80 24 78 42C76 56 68 64 64 76C62 88 58 96 50 97S38 88 36 76C32 64 24 56 22 42C20 24 30 10 50 10Z"/><path d="M34 66Q50 58 66 66L60 86Q50 92 40 86Z" fill="#000" fill-opacity=".72"/><path d="M36 66l4 11 4-13 6 12 6-12 4 13 4-11Q50 58 36 66ZM42 86l3-8 5 9 5-9 3 8Q50 91 42 86Z" fill="#fff" fill-opacity=".9" stroke="none"/><path d="M50 16V50M42 24l8 6 8-6M40 34l10 7 10-7" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="2.200"/>',
  });
  Object.assign(BODIES, {
    frog: '<path d="M20 34C16 18 28 8 38 18Q50 24 62 18C72 8 84 18 80 34C92 44 94 60 84 68L98 80L82 82L88 96L70 86C62 92 38 92 30 86L12 96L18 82L2 80L16 68C6 60 8 44 20 34Z"/><path d="M14 58Q50 78 86 58Q80 74 50 76T14 58Z" fill="#000" fill-opacity=".6"/><path d="M42 44l3 4M58 44l-3 4M34 84q16 8 32 0M24 74l-6 6M76 74l6 6" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2.400" stroke-linecap="round"/><path d="M22 48a4 4 0 1 0 .1 0M78 48a4 4 0 1 0 .1 0M50 32a4 4 0 1 0 .1 0" fill="#000" fill-opacity=".28"/>',
    salamander: '<path d="M50 4C66 4 74 16 72 30C70 40 63 44 63 54C63 66 74 70 72 84C70 96 52 102 34 96C28 94 28 88 34 88C46 90 56 88 56 80C56 72 38 68 37 54C37 44 30 40 28 30C26 16 34 4 50 4Z"/><path d="M36 44C24 38 18 42 14 34L6 36L12 42L4 46L14 48L12 56L20 50C28 52 34 52 38 50ZM64 44C76 38 82 42 86 34L94 36L88 42L96 46L86 48L88 56L80 50C72 52 66 52 62 50ZM40 62C30 62 26 68 20 66L16 74L22 74L20 82L28 76L32 80L32 72L44 70ZM62 60C72 60 78 66 84 62L90 70L84 70L88 78L78 74L74 80L72 70L64 68Z"/><path d="M33 30Q50 42 67 30" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="2.600"/><path d="M46 48a4 4 0 1 0 .1 0M55 58a4 4 0 1 0 .1 0M60 72a4 4 0 1 0 .1 0M44 10a3 3 0 1 0 .1 0M58 12a3 3 0 1 0 .1 0" fill="#000" fill-opacity=".4"/>',
    insect: '<path d="M46 34C30 12 8 8 2 18C0 28 24 38 46 40ZM54 34C70 12 92 8 98 18C100 28 76 38 54 40ZM46 44C28 42 6 48 6 58C10 68 34 56 47 48ZM54 44C72 42 94 48 94 58C90 68 66 56 53 48Z" fill-opacity=".72"/><path d="M50 26C58 26 60 34 57 44L54 92Q50 100 46 92L43 44C40 34 42 26 50 26Z"/><circle cx="42" cy="22" r="9"/><circle cx="58" cy="22" r="9"/><path d="M45 54h10M45 64h9M46 74h8M46 84h7M10 20L42 36M90 20L58 36M14 58L44 47M86 58L56 47" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="1.800"/>',
    moth: '<path d="M48 34C36 10 8 6 4 20C2 38 12 52 30 54C14 58 12 76 24 86C38 88 46 72 48 58ZM52 34C64 10 92 6 96 20C98 38 88 52 70 54C86 58 88 76 76 86C62 88 54 72 52 58Z"/><path d="M50 26C58 26 60 38 58 50L54 82Q50 88 46 82L42 50C40 38 42 26 50 26Z"/><path d="M46 28C42 18 34 12 26 14M54 28C58 18 66 12 74 14" fill="none" stroke-width="3" stroke-linecap="round"/><circle cx="22" cy="32" r="8" fill="#000" fill-opacity=".5"/><circle cx="78" cy="32" r="8" fill="#000" fill-opacity=".5"/><circle cx="29" cy="70" r="5" fill="#000" fill-opacity=".5"/><circle cx="71" cy="70" r="5" fill="#000" fill-opacity=".5"/><path d="M44 56h12M45 66h10" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="2"/>',
    mantis: '<path d="M50 14L74 20Q72 40 50 50Q28 40 26 20Z"/><path d="M34 18L18 2M66 18L82 2" fill="none" stroke-width="2.600" stroke-linecap="round"/><path d="M46 48h8L58 98H42Z"/><path d="M44 58L22 72L6 44L14 34L20 48L32 56L44 50ZM56 58L78 72L94 44L86 34L80 48L68 56L56 50Z"/><path d="M8 46l8-2M12 54l8-3M92 46l-8-2M88 54l-8-3M50 60V94M44 42h12" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2.200"/>',
    firefly: '<path d="M44 32C24 14 6 22 8 38C12 52 34 50 45 44ZM56 32C76 14 94 22 92 38C88 52 66 50 55 44Z" fill-opacity=".7"/><path d="M50 16C62 16 66 26 64 38L62 54H38L36 38C34 26 38 16 50 16Z"/><path d="M36 56H64C70 72 64 92 50 98C36 92 30 72 36 56Z" fill="#fff2a0"/><path d="M34 66h32M35 76h30M39 86h22M50 30V54" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="2.200"/><path d="M42 18L32 4M58 18L68 4" fill="none" stroke-width="2.600" stroke-linecap="round"/>',
    orb: '<g fill="none" stroke-width="5"><ellipse cx="50" cy="50" rx="46" ry="15" transform="rotate(-24 50 50)"/><ellipse cx="50" cy="50" rx="46" ry="15" transform="rotate(36 50 50)"/><ellipse cx="50" cy="50" rx="15" ry="46"/></g><circle cx="50" cy="50" r="22"/><path d="M50 0v10M50 90v10M46 5h8M46 95h8" fill="none" stroke-width="3"/><path d="M34 50Q50 34 66 50Q50 66 34 50Z" fill="#000" fill-opacity=".5"/>',
    comet: '<path d="M38 60C54 30 78 12 98 2C92 20 88 28 82 36L94 34C84 50 72 66 58 80Z" fill-opacity=".75"/><circle cx="36" cy="64" r="28"/><path d="M58 40L78 20M66 52L84 34M48 34L58 24" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/><path d="M20 78a5 5 0 1 0 .1 0M46 82a4 4 0 1 0 .1 0M36 44a4 4 0 1 0 .1 0" fill="#000" fill-opacity=".4"/>',
    eye: '<path d="M50 4L56 18L70 8L70 24L86 20L80 34L98 50L80 66L86 80L70 76L70 92L56 82L50 96L44 82L30 92L30 76L14 80L20 66L2 50L20 34L14 20L30 24L30 8L44 18Z"/><path d="M12 50Q50 14 88 50Q50 86 12 50Z" fill="#000" fill-opacity=".62"/><circle cx="50" cy="50" r="17"/>',
    weaver: '<g fill="none" stroke-width="4"><circle cx="50" cy="50" r="47"/><ellipse cx="50" cy="50" rx="47" ry="17" transform="rotate(30 50 50)"/><ellipse cx="50" cy="50" rx="47" ry="17" transform="rotate(-30 50 50)"/><ellipse cx="50" cy="50" rx="17" ry="47"/></g><path d="M50 20L57 41L80 34L64 50L80 66L57 59L50 80L43 59L20 66L36 50L20 34L43 41Z"/><circle cx="50" cy="50" r="13" fill="#000" fill-opacity=".45"/><g fill="#fff6d0" stroke="none"><circle cx="50" cy="3" r="3.500"/><circle cx="91" cy="27" r="3.500"/><circle cx="91" cy="73" r="3.500"/><circle cx="50" cy="97" r="3.500"/><circle cx="9" cy="73" r="3.500"/><circle cx="9" cy="27" r="3.500"/></g>',
    heron: '<path d="M44 22C44 10 56 4 66 12L98 20L68 24C64 36 54 38 56 50C72 56 82 70 78 88L62 78L58 92H42C28 84 26 64 38 54C46 46 44 34 44 22Z"/><path d="M48 14C36 8 26 10 16 18C28 18 38 20 45 24Z"/><path d="M48 90V100M56 90V100M46 62Q60 62 70 76M42 70Q54 70 62 82" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="2.400"/>',
    roadrunner: '<path d="M52 28C56 18 70 18 76 26L98 30L76 36C74 48 72 58 60 66C48 74 34 70 28 60L2 46L6 38L30 44C42 46 48 40 52 28Z"/><path d="M56 22L44 4L58 12L60 2L68 18Z"/><path d="M46 70L38 86L24 92M56 68L66 82L80 80" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M34 56Q48 60 58 50M8 42L28 52" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="2.400"/>',
    starbird: '<path d="M50 4L56 20C58 26 58 30 57 34C72 32 86 20 98 8C98 34 84 54 64 60L74 98L56 78L50 100L44 78L26 98L36 60C16 54 2 34 2 8C14 20 28 32 43 34C42 30 42 26 44 20Z"/><path d="M50 40L54 50L64 50L56 57L59 68L50 61L41 68L44 57L36 50L46 50Z" fill="#fff6d0" stroke="none"/><path d="M14 26Q26 40 40 44M86 26Q74 40 60 44" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="2.200"/>',
    scorpion: '<path d="M50 40C38 40 34 28 40 20C48 10 64 14 66 26L58 24" fill="none" stroke-width="8" stroke-linecap="round"/><path d="M58 24L52 8L70 20Z"/><path d="M50 36C66 36 72 50 70 64C68 80 60 90 50 90S32 80 30 64C28 50 34 36 50 36Z"/><path d="M34 78L16 74L4 84L10 96L16 86L22 96L28 86ZM66 78L84 74L96 84L90 96L84 86L78 96L72 86Z"/><path d="M32 48L12 38M30 58L8 54M31 67L12 66M68 48L88 38M70 58L92 54M69 67L88 66" fill="none" stroke-width="4" stroke-linecap="round"/><path d="M34 52h32M32 62h36M36 74h28" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2.400"/>',
    rattler: '<path d="M50 4C68 4 78 18 72 34C68 44 62 48 64 58L86 66C96 74 92 90 78 94H22C8 90 4 74 14 66L36 58C38 48 32 44 28 34C22 18 32 4 50 4Z"/><path d="M14 80h72M20 70Q50 60 80 70" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="3"/><path d="M50 10L56 18L50 26L44 18ZM50 56l5 7-5 7-5-7z" fill="#000" fill-opacity=".45"/><path d="M50 40V50M50 50l-5 6M50 50l5 6" fill="none" stroke-width="2.600"/><path d="M80 66L88 44L94 46L90 68ZM86 48l8 2M84 55l8 2" stroke-width="2"/>',
    constellation: '<path d="M36 4H64L70 24L92 30L98 62L84 66L78 48L74 98H56L50 74L44 98H26L22 48L16 66L2 62L8 30L30 24Z"/><path d="M50 12L38 32L16 40L10 58M50 12L62 32L84 40L90 58M38 32L50 52L62 32M50 52L34 90M50 52L66 90" fill="none" stroke="#fff6d0" stroke-width="1.800"/><g fill="#fff6d0" stroke="none"><circle cx="50" cy="12" r="3"/><circle cx="38" cy="32" r="3"/><circle cx="62" cy="32" r="3"/><circle cx="16" cy="40" r="3"/><circle cx="84" cy="40" r="3"/><circle cx="50" cy="52" r="4"/><circle cx="34" cy="90" r="3"/><circle cx="66" cy="90" r="3"/></g>',
    mesa: '<path d="M28 6H72L76 20H88L98 50L92 72H78L80 96H54L50 78L46 96H20L22 72H8L2 50L12 20H24Z"/><path d="M26 16H74M14 32H86M8 46H92M24 60H76M22 74H46M54 74H78M22 86H45M55 86H78" fill="none" stroke="#000" stroke-opacity=".42" stroke-width="3"/>',
  });
  Object.assign(BODIES, { toad: BODIES.frog, bison: BODIES.buffalo, coyote: BODIES.wolf });
  const EYES = { golem: [[45, 26], [55, 26]], beetle: [[45, 25], [55, 25]], serpent: [[43, 19], [57, 19]], feline: [[41, 36], [59, 36]],
    wraith: [[44, 34], [56, 34]], idol: [[39, 40], [61, 40]], automaton: [[45, 22], [55, 22]], bird: [[52, 22]],
    ram: [[42, 38], [58, 38]], knight: [[45, 36], [55, 36]], squid: [[41, 46], [59, 46]],
    oni: [[40, 38], [60, 38]], elephant: [[37, 38], [63, 38]], monkey: [[42, 37], [58, 37]], peacock: [[46, 37], [54, 37]],
    harlequin: [[41, 43], [59, 43]], turtle: [[45, 14], [55, 14]], crocodile: [[37, 17], [63, 17]], moai: [[37, 37], [63, 37]], tiki: [[38, 38], [62, 38]],
    lion: [[39, 40], [61, 40]], lioness: [[38, 42], [62, 42]], phantom: [[41, 38], [59, 38]], buffalo: [[40, 55], [60, 55]], hyena: [[39, 40], [61, 40]],
    stag: [[41, 46], [59, 46]], horse: [[36, 40], [64, 40]], fish: [[37, 42], [63, 42]], angler: [[32, 45], [68, 45]], ray: [[43, 24], [57, 24]], crab: [[42, 30], [58, 30]],
    eagle: [[40, 38], [60, 38]], wolf: [[37, 48], [63, 48]], dolmen: [[45, 46], [55, 46]], leviathan: [[37, 42], [63, 42]],
    frog: [[30, 26], [70, 26]], salamander: [[41, 22], [59, 22]], insect: [[42, 22], [58, 22]], moth: [[45, 34], [55, 34]], mantis: [[36, 26], [64, 26]], firefly: [[43, 28], [57, 28]],
    orb: [[50, 50]], comet: [[28, 60], [44, 60]], eye: [[50, 50]], weaver: [[50, 50]], heron: [[57, 16]], roadrunner: [[68, 27]], starbird: [[46, 20], [54, 20]], scorpion: [[44, 46], [56, 46]],
    rattler: [[39, 24], [61, 24]], constellation: [[44, 20], [56, 20]], mesa: [[42, 24], [58, 24]] };
  Object.assign(EYES, { toad: EYES.frog, bison: EYES.buffalo, coyote: EYES.wolf });
  function medallion(look) {
    const l = look || {}, u = 'rlm' + (++svgSeq);
    const c1 = safeHex(l.c1), c2 = safeHex(l.c2), glow = safeHex(l.glow);
    const body = BODIES[l.form] || BODIES[l.kind] || BODIES.idol;
    // slanted slits, never round pupils: these are carvings with something lit inside
    const eyes = (EYES[l.form] || EYES[l.kind] || EYES.idol).map((e, i, all) => {
      const tilt = all.length < 2 ? 12 : e[0] < 50 ? 16 : -16;
      return `<circle cx="${e[0]}" cy="${e[1]}" r="8" fill="url(#${u}g)"/><path d="M-5 0Q0 -3 5 0Q0 2.4 -5 0Z" fill="#fffbe8" stroke="none" transform="translate(${e[0]} ${e[1]}) rotate(${tilt})"/>`;
    }).join('');
    let ticks = '';
    for (let i = 0; i < 24; i++) ticks += `<path d="M60 4.5v${i % 2 ? 3 : 6}" transform="rotate(${i * 15} 60 60)"/>`;
    const crest = l.crest ? `<path d="${star(60, 60, 47, 12, 5, 0)}" fill="none" stroke="${glow}" stroke-width=".6" opacity=".5"/>` : '';
    return svgEl('0 0 120 120', `<defs>
      <radialGradient id="${u}b" cx=".5" cy=".4" r=".65"><stop offset="0" stop-color="${c2}" stop-opacity=".55"/><stop offset=".7" stop-color="#120d0c"/><stop offset="1" stop-color="#070505"/></radialGradient>
      <linearGradient id="${u}f" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset=".35" stop-color="${c1}"/><stop offset="1" stop-color="#0b0808"/></linearGradient>
      <radialGradient id="${u}g"><stop offset="0" stop-color="${glow}"/><stop offset=".4" stop-color="${glow}" stop-opacity=".55"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
      <linearGradient id="${u}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe7b0"/><stop offset=".5" stop-color="#8a6430"/><stop offset="1" stop-color="#e9cd8b"/></linearGradient></defs>
      <circle cx="60" cy="60" r="57" fill="#0c0908" stroke="url(#${u}r)" stroke-width="2.5"/>
      <g stroke="#c99a4a" stroke-width="1" opacity=".8">${ticks}</g>
      <circle cx="60" cy="60" r="48" fill="url(#${u}b)" stroke="url(#${u}r)" stroke-width="1.5"/>${crest}
      <g transform="translate(17 18) scale(.86)" fill="url(#${u}f)" stroke="${c2}" stroke-width="1.1" stroke-linejoin="round">${body}</g>
      <g transform="translate(17 18) scale(.86)">${eyes}</g>`, 'rl-medal');
  }

  /* ----- vistas: the drawn backdrop, also the region plates on the title ----- */
  function vista(id) {
    const v = vistaSvg(id);
    v.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    return v;
  }
  function vistaSvg(id) {
    const u = 'rlv' + (++svgSeq);
    const g = (n, stops, v) => `<linearGradient id="${u}${n}" x1="0" y1="0" x2="0" y2="1">` +
      stops.map(s => `<stop offset="${s[0]}" stop-color="${s[1]}"${s[2] !== undefined ? ` stop-opacity="${s[2]}"` : ''}/>`).join('') + '</linearGradient>' + (v || '');
    const rg = (n, stops) => `<radialGradient id="${u}${n}">` +
      stops.map(s => `<stop offset="${s[0]}" stop-color="${s[1]}" stop-opacity="${s[2]}"/>`).join('') + '</radialGradient>';
    const url = n => `url(#${u}${n})`;
    if (id === 'jungle') {
      const leaf = (x, y, r, s) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 0C30 -20 90 -30 150 0C90 22 30 18 0 0Z"/><path d="M0 0L150 0" stroke="#0d3227" stroke-width="2"/></g>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#04110f'], [.45, '#0f3f38'], [.8, '#4f9c84'], [1, '#98cdb0']])}
        ${g('m', [[0, '#a9e0c6', 0], [.5, '#a9e0c6', .5], [1, '#a9e0c6', 0]])}${g('t', [[0, '#3c6b5a'], [1, '#0f2b26']])}${g('n', [[0, '#1a4438'], [1, '#071511']])}
        ${rg('g', [[0, '#e6ffe0', .9], [.3, '#a7f0c4', .4], [1, '#a7f0c4', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="410" cy="250" r="250" fill="${url('g')}"/>
        <g class="rl-v1"><path d="M0 400C90 330 160 360 240 320C330 280 420 350 520 310C620 280 700 340 800 300V600H0Z" fill="#2c6455" opacity=".7"/>
        <path d="M270 470V430H300V390H330V350H358V312H382V286H438V312H462V350H490V390H520V430H550V470Z" fill="${url('t')}"/>
        <path d="M396 470V312H424V470Z" fill="#6fae93" opacity=".5"/><path d="M398 312V294H422V312Z" fill="#06120f"/><path d="M376 286L380 268H440L444 286Z" fill="#33604f"/></g>
        <rect y="360" width="800" height="120" fill="${url('m')}"/>
        <g class="rl-v2"><path d="M0 470C120 440 180 480 300 465C420 450 560 485 800 450V600H0Z" fill="${url('n')}"/>
        <path d="M96 600V210C96 190 122 190 122 210V600ZM690 600V180C690 158 724 158 724 180V600Z" fill="#0a211b"/>
        <path d="M122 260C170 250 190 300 184 380M690 240C640 236 610 280 618 350" fill="none" stroke="#123a2e" stroke-width="5"/></g>
        <g class="rl-v3" fill="#04100d">${leaf(-20, 560, -38, 1.7)}${leaf(-30, 480, -14, 1.5)}${leaf(-10, 610, -62, 1.8)}${leaf(820, 560, 216, 1.8)}${leaf(830, 470, 192, 1.5)}${leaf(800, 620, 240, 1.9)}${leaf(-20, 40, 24, 1.5)}${leaf(820, 30, 158, 1.6)}</g>`, 'rl-vista');
    }
    if (id === 'bazaar') {
      let stars = '', wins = '';
      const r = Engine.makeRng(77);
      for (let i = 0; i < 70; i++) stars += `<circle cx="${(r() * 800).toFixed(0)}" cy="${(r() * 330).toFixed(0)}" r="${(0.5 + r() * 1.3).toFixed(1)}" opacity="${(0.3 + r() * 0.7).toFixed(2)}"/>`;
      for (let i = 0; i < 26; i++) { const x = 60 + r() * 680, y = 400 + r() * 90; wins += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}v-9a4 4 0 0 1 8 0v9z"/>`; }
      const dome = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-40 0V-26C-44 -56 -20 -66 0 -92C20 -66 44 -56 40 -26V0Z"/><path d="M-1.5 -92V-108H1.5V-92Z"/><path d="M0 -118a5 5 0 1 0 4 8a6 6 0 0 1 -4 -8z"/></g>`;
      const minaret = (x, h) => `<path d="M${x - 11} 600V${600 - h}H${x + 11}V600ZM${x - 16} ${600 - h}H${x + 16}V${592 - h}H${x - 16}ZM${x - 8} ${592 - h}V${562 - h}C${x - 8} ${550 - h} ${x} ${548 - h} ${x} ${536 - h}C${x} ${548 - h} ${x + 8} ${550 - h} ${x + 8} ${562 - h}V${592 - h}Z"/>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#050720'], [.5, '#1a2160'], [.82, '#4c3a86'], [1, '#b06a63']])}${g('a', [[0, '#1b2768'], [1, '#0a0e30']])}${g('b', [[0, '#141c4e'], [1, '#060820']])}
        ${rg('g', [[0, '#fff3d0', .9], [.35, '#cbd2ff', .35], [1, '#8f9cf0', 0]])}${rg('l', [[0, '#ffcf7a', .95], [.3, '#ff9d3c', .5], [1, '#ff9d3c', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><g fill="#eef0ff">${stars}</g>
        <circle cx="520" cy="185" r="170" fill="${url('g')}"/><circle cx="520" cy="185" r="66" fill="#fbf0d2"/><circle cx="502" cy="172" r="12" fill="#e3d2ab" opacity=".5"/><circle cx="540" cy="205" r="18" fill="#e3d2ab" opacity=".4"/>
        <g class="rl-v1" fill="${url('a')}"><path d="M0 600V450H90V430H170V460H250V420H330V445H430V425H540V455H620V432H720V452H800V600Z"/>${dome(210, 440, 1)}${dome(600, 440, .8)}${dome(400, 432, 1.45)}${minaret(300, 300)}${minaret(505, 330)}</g>
        <g fill="#ffbf66" opacity=".85">${wins}</g>
        <g class="rl-v2" fill="${url('b')}"><path d="M0 600V505H120V490H260V515H380V500H520V520H660V495H800V600Z"/>${dome(90, 500, .8)}${minaret(705, 260)}</g>
        <g class="rl-v3"><path d="M0 0H800V600H748V330C790 250 760 130 640 96C560 74 470 60 400 14C330 60 240 74 160 96C40 130 10 250 52 330V600H0Z" fill="#050615"/>
        <path d="M748 600V330C790 250 760 130 640 96C560 74 470 60 400 14C330 60 240 74 160 96C40 130 10 250 52 330V600" fill="none" stroke="#c79a4b" stroke-width="3" opacity=".7"/>
        <g fill="#c79a4b"><path d="M176 92V190" stroke="#c79a4b" stroke-width="1.5"/><path d="M176 186l16 18-6 34h-20l-6-34z"/><path d="M624 92V150" stroke="#c79a4b" stroke-width="1.5"/><path d="M624 146l13 15-5 28h-16l-5-28z"/></g>
        <circle cx="176" cy="214" r="70" fill="${url('l')}"/><circle cx="624" cy="170" r="58" fill="${url('l')}"/></g>`, 'rl-vista');
    }
    if (id === 'peaks') {
      let flags = '', snow = '';
      const r = Engine.makeRng(41), tint = ['#c23a34', '#e2a23a', '#e9ecf2', '#3f7f6e', '#3b62a4'];
      const line = (x1, y1, x2, y2, sag, n) => {
        let d = `<path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag * 2} ${x2} ${y2}" fill="none" stroke="#2a1a1c" stroke-width="1.6"/>`;
        for (let i = 1; i < n; i++) {
          const t = i / n, q = 1 - t, x = q * q * x1 + 2 * q * t * (x1 + x2) / 2 + t * t * x2, y = q * q * y1 + 2 * q * t * ((y1 + y2) / 2 + sag * 2) + t * t * y2;
          d += `<path d="M${(x - 8).toFixed(0)} ${y.toFixed(0)}h16l-2 21-6-3-7 4z" fill="${tint[i % 5]}"/>`;
        }
        return d;
      };
      flags = line(0, 90, 470, 214, 40, 15) + line(800, 60, 470, 214, 46, 11);
      for (let i = 0; i < 60; i++) snow += `<circle cx="${(r() * 800).toFixed(0)}" cy="${(r() * 600).toFixed(0)}" r="${(0.8 + r() * 2).toFixed(1)}" opacity="${(0.3 + r() * 0.6).toFixed(2)}"/>`;
      const roof = (x, y, w, t) => `<path d="M${x - w} ${y}Q${x - w * 0.7} ${y - 6} ${x - w * 0.55} ${y - t}H${x + w * 0.55}Q${x + w * 0.7} ${y - 6} ${x + w} ${y}L${x + w - 6} ${y + 7}H${x - w + 6}Z"/>`;
      let win = '';
      for (const [y, a, b] of [[292, 418, 522], [344, 402, 540], [396, 386, 556]]) for (let x = a; x < b; x += 24) win += `<path d="M${x} ${y}h11v18h-11z"/>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#27345f'], [.4, '#7a6a96'], [.68, '#eaa07c'], [.86, '#ffdca4'], [1, '#fff0d2']])}${g('m', [[0, '#fbf4ee'], [.6, '#a9b1cf'], [1, '#7480a8']])}${g('n', [[0, '#e9e6ee'], [1, '#4c5880']])}${g('c', [[0, '#5a4654'], [1, '#1c1722']])}${g('w', [[0, '#f7e9d4'], [1, '#c8a994']])}${g('r', [[0, '#a8302c'], [1, '#651a1e']])}
        ${rg('g', [[0, '#fff6dc', .95], [.3, '#ffd59a', .5], [1, '#ffb070', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="286" cy="300" r="240" fill="${url('g')}"/>
        <g class="rl-v1"><path d="M0 430L90 300L160 360L300 130L372 238L420 196L560 380L650 270L800 420V600H0Z" fill="${url('m')}"/>
        <path d="M300 130L372 238L420 196L560 380L470 420L400 330L352 380L322 262Z" fill="#6f78a4" opacity=".55"/><path d="M90 300L160 360L120 430L98 372ZM650 270L800 420L690 430L668 350Z" fill="#6f78a4" opacity=".45"/></g>
        <g class="rl-v2"><path d="M330 600V470L372 430H572L640 380L800 350V600Z" fill="${url('c')}"/><path d="M330 470L372 430H572L640 380L800 350V366L648 398L580 446H378Z" fill="#f4f2f6"/>
        <path d="M376 432V382H566V432ZM392 380V330H550V380ZM408 328V282H534V328Z" fill="${url('w')}"/><path d="M376 382H566V392H376ZM392 330H550V340H392ZM408 282H534V292H408Z" fill="#8f2a28"/><g fill="#3b1d20">${win}</g>
        <g fill="${url('r')}">${roof(471, 380, 108, 14)}${roof(471, 328, 92, 14)}${roof(471, 280, 78, 30)}</g><path d="M466 250h10l-2-14h4l-7-24-7 24h4z" fill="#ffd778"/><g fill="none" stroke="#ffd778" stroke-width="2"><path d="M393 280h156M379 328h184M363 380h216"/></g>${flags}</g>
        <g class="rl-v3"><path d="M0 600V486C90 440 170 500 260 520C340 540 420 560 520 556C640 552 720 520 800 500V600Z" fill="${url('n')}"/><path d="M58 600V400h9V600ZM718 600V424h9V600Z" fill="#331b1c"/><path d="M67 404C104 398 100 430 132 420V500C104 508 100 480 67 486ZM718 428C684 424 688 452 658 444V520C684 526 688 500 718 508Z" fill="#a8302c"/></g><g fill="#fff">${snow}</g>`, 'rl-vista');
    }
    if (id === 'aegean') {
      let glint = '', col = '';
      const r = Engine.makeRng(52);
      for (let i = 0; i < 70; i++) { const y = 385 + r() ** 1.4 * 210, w = 8 + (y - 380) * 0.22 * r(); glint += `<path d="M${(r() * 800).toFixed(0)} ${y.toFixed(0)}h${w.toFixed(0)}" opacity="${(0.25 + r() * 0.6).toFixed(2)}"/>`; }
      for (let x = 268; x <= 532; x += 44) col += `<path d="M${x - 10} 414V252H${x + 10}V414Z"/><path d="M${x - 14} 252v-9h28v9z"/>`;
      let flute = '';
      for (let x = 268; x <= 532; x += 44) flute += `<path d="M${x - 4} 254V414M${x + 3} 254V414"/>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#1558a8'], [.45, '#4f9fdc'], [.66, '#cfeaf0'], [1, '#e9f6ee']])}${g('w', [[0, '#5fd0d2'], [.3, '#1f97b4'], [1, '#0a3f6e']])}${g('m', [[0, '#ffffff'], [1, '#c3cddc']])}${g('c', [[0, '#e8dcc2'], [1, '#7d7a66']])}
        ${rg('g', [[0, '#ffffff', 1], [.18, '#fff8d8', .75], [1, '#fff3c0', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="560" cy="110" r="230" fill="${url('g')}"/>
        <g fill="#fff" opacity=".75"><path d="M60 250q20-26 48-14 16-30 50-12 30-8 40 26zM620 230q18-22 40-12 20-22 44-4 26-4 30 16z"/></g>
        <g class="rl-v1"><path d="M0 392L60 340L130 356L200 318L260 392ZM560 392L640 346L720 362L800 322V392Z" fill="#7fa9c4"/><path d="M0 392H260L200 318L150 372L60 340Z" fill="#5d8bae" opacity=".5"/></g>
        <rect y="386" width="800" height="214" fill="${url('w')}"/>
        <g class="rl-v2"><path d="M168 470C190 430 220 432 236 416H564C590 430 612 428 640 470Z" fill="${url('c')}"/><path d="M226 440h348v-13H226zM238 427h324v-13H238z" fill="#f4f1ea"/>
        <path d="M262 414V250H538V414Z" fill="#2c4a78"/><g fill="${url('m')}">${col}<path d="M236 243V222H564V243Z"/><path d="M230 220L400 148L570 220Z"/></g><path d="M268 214L400 160L532 214Z" fill="#2d62a8"/><circle cx="400" cy="194" r="13" fill="#e9c871"/><path d="M400 176v36M382 194h36M387 181l26 26M413 181l-26 26" stroke="#e9c871" stroke-width="2"/>
        <g fill="none" stroke="#a9b7cc" stroke-width="1.4">${flute}</g><g fill="#c8963e"><path d="M396 140h8l3 9h-14z"/></g>
        <path d="M242 440V600H262V440ZM330 440V600H350V440ZM470 440V600H490V440Z" fill="#dff4f2" opacity=".16"/></g>
        <g stroke="#e9fffb" stroke-width="2.4" stroke-linecap="round">${glint}</g>
        <g class="rl-v3"><path d="M0 600V150H16V130H92V150H78V600Z" fill="#eef2f6"/><path d="M30 152V600M48 152V600M64 152V600" stroke="#aab8ca" stroke-width="3"/><path d="M0 130V96H104V130Z" fill="#d8dfe8"/><path d="M0 116h104" stroke="#2d62a8" stroke-width="7" stroke-dasharray="12 7"/>
        <g fill="#2f4a34"><path d="M800 60C740 70 690 120 664 190L672 194C706 140 750 110 800 104Z"/>${[[676, 176, 30], [694, 150, 10], [716, 126, 44], [740, 108, 14], [764, 92, 50], [700, 138, 80], [730, 114, 96], [760, 98, 110], [686, 162, 100]].map(l => `<ellipse cx="${l[0]}" cy="${l[1]}" rx="25" ry="7" transform="rotate(${l[2]} ${l[0]} ${l[1]})" fill="${l[2] > 60 ? '#5d7a4c' : '#456444'}"/>`).join('')}</g></g>`, 'rl-vista');
    }
    if (id === 'fjord') {
      let stars = '', rays = '';
      const r = Engine.makeRng(63);
      for (let i = 0; i < 80; i++) stars += `<circle cx="${(r() * 800).toFixed(0)}" cy="${(r() * 330).toFixed(0)}" r="${(0.5 + r() * 1.2).toFixed(1)}" opacity="${(0.3 + r() * 0.7).toFixed(2)}"/>`;
      for (let i = 0; i < 46; i++) { const x = 40 + i * 16.5, y = 170 + Math.sin(i * 0.23) * 62 + Math.sin(i * 0.61) * 20, k = 90 + r() * 130; rays += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}L${(x + 26).toFixed(0)} ${(y - k).toFixed(0)}h17L${(x + 18).toFixed(0)} ${(y + 5).toFixed(0)}Z" fill="${url(i % 7 > 4 ? 'v' : 'a')}" opacity="${(0.45 + r() * 0.5).toFixed(2)}"/>`; }
      const rune = (x, y, s, t) => `<g transform="translate(${x} ${y}) rotate(${t}) scale(${s})"><path d="M-30 0L-34 -110C-32 -150 -8 -166 6 -164C28 -160 36 -130 34 -96L32 0Z" fill="#141b2a" stroke="#31425c" stroke-width="2"/><path d="M-12 -126V-86M-12 -120L4 -108L-12 -98M14 -128V-88M14 -112L2 -100M-12 -72V-34M-12 -52L6 -66M-12 -52L6 -38M16 -74V-34M8 -66L24 -58" fill="none" stroke="#7dffd0" stroke-width="3.4" stroke-linecap="round"/></g>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#040818'], [.5, '#0c2140'], [.8, '#1c4a5e'], [1, '#2f6c70']])}${g('m', [[0, '#5d7694'], [.4, '#243852'], [1, '#0b1626']])}${g('w', [[0, '#2c6f74'], [.4, '#123048'], [1, '#050c18']])}${g('a', [[0, '#5dffb0', 0], [.6, '#4dffb4', .55], [1, '#b8ffdc', .9]])}${g('v', [[0, '#a05cff', 0], [.6, '#9a6cff', .5], [1, '#7dffd6', .8]])}
        ${rg('g', [[0, '#8dffd2', .55], [1, '#4dffb4', 0]])}${rg('f', [[0, '#ffd38a', 1], [.3, '#ff8f3a', .55], [1, '#ff7a2a', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><g fill="#eaf6ff">${stars}</g><ellipse cx="400" cy="190" rx="420" ry="190" fill="${url('g')}"/><g class="rl-v1">${rays}</g>
        <g class="rl-v2"><path d="M0 600V210L70 170L130 262L176 236L262 396L320 430V600ZM800 600V190L742 150L690 250L640 226L560 392L500 430V600Z" fill="${url('m')}"/><path d="M70 170L130 262L112 300L84 236L52 262L40 188ZM742 150L690 250L706 290L736 226L764 256L772 172ZM176 236L206 292L186 306L170 266ZM640 226L612 284L632 300L648 260Z" fill="#dbe9f4" opacity=".85"/></g>
        <path d="M0 430H800V600H0Z" fill="${url('w')}"/><g stroke="#7dffd0" stroke-width="2" opacity=".4"><path d="M330 446h140M300 466h70M420 470h110M260 492h120M440 500h170M330 524h90"/></g>
        <g class="rl-v3"><path d="M264 470C300 508 500 508 536 470L548 392C560 380 574 388 570 402C566 392 556 396 556 408L552 478C520 540 280 540 248 478L244 408C244 396 234 392 230 402C226 388 240 380 252 392Z" fill="#160d0c" stroke="#7a4a2a" stroke-width="1.6"/>
        <path d="M396 486V268H404V486Z" fill="#1a100d"/><path d="M314 290C350 278 450 278 486 290C496 340 494 390 480 430C440 446 360 446 320 430C306 390 304 340 314 290Z" fill="#8e2f2a"/><path d="M346 283C340 330 342 390 354 438M382 281V442M418 281V442M454 283C460 330 458 390 446 438" fill="none" stroke="#e6d3ae" stroke-width="9" opacity=".8"/><path d="M308 290H492" stroke="#1a100d" stroke-width="5"/>
        ${[290, 324, 358, 392, 426, 460, 494].map((x, i) => `<circle cx="${x + 8}" cy="${492 + Math.sin(i / 6 * Math.PI) * 14}" r="14" fill="${['#b88a3e', '#2d5a7a', '#8e2f2a'][i % 3]}" stroke="#0e0908" stroke-width="2.5"/><circle cx="${x + 8}" cy="${492 + Math.sin(i / 6 * Math.PI) * 14}" r="4" fill="#e6d3ae"/>`).join('')}
        <circle cx="96" cy="500" r="80" fill="${url('f')}"/><path d="M90 520l-6-24 12-26 12 26-6 24z" fill="#ffc46a"/><path d="M0 600V552C120 520 210 560 300 580C480 604 620 560 800 540V600Z" fill="#070b14"/>${rune(690, 566, 1.15, 5)}${rune(134, 570, .8, -6)}</g>`, 'rl-vista');
    }
    if (id === 'kyoto') {
      const r = Engine.makeRng(74);
      const torii = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-78 0L-70 -196H-54L-58 0ZM78 0L70 -196H54L58 0Z" fill="${c}"/><path d="M-84 0h32v-16h-32zM52 0h32v-16h-32z" fill="#1b0f1e"/><path d="M-92 -158H92V-142H-92Z" fill="${c}"/><path d="M-8 -190h16v32h-16z" fill="${c}"/><path d="M-118 -214Q0 -192 118 -214L114 -190Q0 -174 -114 -190Z" fill="${c}"/><path d="M-124 -226Q0 -202 124 -226L118 -212Q0 -190 -118 -212Z" fill="#1b0f1e"/></g>`;
      const lamp = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cy="-66" r="58" fill="${url('f')}"/><path d="M-20 0h40l-6 -12h-28zM-7 -12h14v-34h-14zM-18 -46h36l-4 -8h-28zM-14 -54h28v-24h-28zM-28 -78h56L8 -96H-8ZM-5 -96h10v-8h-10z" fill="#2c2438"/><path d="M-9 -57h18v-18h-18z" fill="#ffd58a"/></g>`;
      let petals = '', bloom = '';
      for (let i = 0; i < 70; i++) petals += `<ellipse cx="${(r() * 800).toFixed(0)}" cy="${(r() * 600).toFixed(0)}" rx="${(2.4 + r() * 4).toFixed(1)}" ry="${(1.4 + r() * 2).toFixed(1)}" transform="rotate(${(r() * 180).toFixed(0)} ${(r() * 8).toFixed(0)} 0)" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`;
      for (let i = 0; i < 120; i++) { const left = i % 2, a = r(), x = left ? a * 250 : 800 - a * 230, y = (left ? 40 : 20) + r() * 110 * (1 - a * 0.55) + a * 40; bloom += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(9 + r() * 15).toFixed(0)}" fill="${['#f7b9cd', '#ee93b4', '#ffd9e2', '#d9749c'][i % 4]}" opacity="${(0.55 + r() * 0.4).toFixed(2)}"/>`; }
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#1b1b4a'], [.42, '#5a3b7c'], [.68, '#c9688e'], [.84, '#ffae93'], [1, '#ffd9b0']])}${g('m', [[0, '#5a4a86'], [1, '#a0628e']])}${g('n', [[0, '#3a2a55'], [1, '#170f28']])}${g('p', [[0, '#d8b3b0'], [1, '#4b3450']])}
        ${rg('g', [[0, '#fff3dc', 1], [.2, '#ffd9b8', .8], [1, '#ff9a9a', 0]])}${rg('f', [[0, '#ffe2a0', .9], [.4, '#ffa552', .35], [1, '#ff8a40', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="400" cy="300" r="250" fill="${url('g')}"/><circle cx="400" cy="300" r="66" fill="#fff0da"/>
        <g class="rl-v1"><path d="M0 420L120 330L210 372L330 268L360 262L470 372L560 320L680 380L800 316V600H0Z" fill="${url('m')}" opacity=".85"/></g>
        <g class="rl-v2"><path d="M0 600V392C80 380 150 420 230 440L340 452H460L570 440C650 420 720 372 800 384V600Z" fill="${url('n')}"/><g fill="#241a3a"><path d="M150 440l34-110 34 110zM196 446l26-86 26 86zM590 446l28-94 28 94zM622 440l36-122 36 122zM90 430l30-90 30 90z"/></g>
        <path d="M382 452H418L560 600H240Z" fill="${url('p')}"/><path d="M372 466h56M360 480h80M345 498h110M326 520h148M302 548h196M270 582h260" stroke="#3a2745" stroke-width="3" opacity=".7"/>
        ${torii(400, 456, .42, '#a83a30')}${torii(400, 474, .62, '#c2432f')}${torii(400, 508, .94, '#d9502f')}</g>
        ${lamp(214, 540, 1.1)}${lamp(586, 540, 1.1)}
        <g class="rl-v3">${torii(400, 612, 2.02, '#e65a33')}<path d="M0 60C70 66 150 92 236 150M80 74C110 100 128 118 150 150M800 30C730 46 660 74 590 132M720 52C700 84 684 100 660 130" fill="none" stroke="#2a1628" stroke-width="9" stroke-linecap="round"/>${bloom}</g><g fill="#ffd3de">${petals}</g>`, 'rl-vista');
    }
    if (id === 'andes') {
      const r = Engine.makeRng(85);
      let rays = '', wall = '', cloth = '';
      for (let i = 0; i < 24; i++) rays += `<path d="M-4 -62L0 ${i % 2 ? -84 : -100}L4 -62Z" transform="rotate(${i * 15})"/>`;
      for (let row = 0; row < 7; row++) for (let i = 0, x = -20 - r() * 30; x < 820; i++) { const w = 40 + r() * 46; wall += `<path d="M${(x + 3).toFixed(0)} ${476 + row * 20}h${(w - 5).toFixed(0)}l2 3v12l-3 3h${(5 - w).toFixed(0)}l-2 -3v-12z" opacity="${(0.55 + r() * 0.45).toFixed(2)}"/>`; x += w; }
      const step = (x, y, w, n, d) => { let q = ''; for (let i = 0; i < n; i++) q += `<path d="M${x - i * d} ${y + i * 20}h${w + i * d * 2}v20H${x - i * d}Z" fill="${i % 2 ? '#7f8a86' : '#8d9791'}"/><path d="M${x - i * d} ${y + i * 20}h${w + i * d * 2}v6H${x - i * d}Z" fill="#6f9a4e"/>`; return q; };
      const rag = ['#b8322e', '#1f8f8a', '#e8b53c', '#2c2438'];
      for (const [bx, k] of [[34, 1], [690, 0]]) for (let i = 0; i < 17; i++) cloth += `<path d="M${bx} ${60 + i * 22}h76v22h-76z" fill="${rag[(i + k) % 4]}"/>` + (i % 2 ? `<path d="M${bx} ${71 + i * 22}l9.500 -9 9.500 9 9.500 -9 9.500 9 9.500 -9 9.500 9 9.500 -9 9.500 9v3h-76z" fill="${rag[(i + k + 2) % 4]}"/>` : `<path d="M${bx + 30} ${71 + i * 22}l8-8 8 8-8 8z" fill="${rag[(i + k + 2) % 4]}"/>`);
      const condor = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 4C-10 -8 -30 -14 -56 -8L-66 -2L-54 -2L-62 5L-48 2L-52 9L-36 5C-22 6 -12 10 -6 14L0 24L6 14C12 10 22 6 36 5L52 9L48 2L62 5L54 -2L66 -2L56 -8C30 -14 10 -8 0 4Z"/>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#2b6f9e'], [.4, '#7fb9c9'], [.68, '#f3dfae'], [1, '#fff1cf']])}${g('m', [[0, '#3f6b56'], [.6, '#5c8a72'], [1, '#c9dcd0']])}${g('b', [[0, '#7ba3b0'], [1, '#dbe8e4']])}${g('d', [[0, '#ffe79a'], [.5, '#e9a92e'], [1, '#a8651a']])}${g('w', [[0, '#8f958f'], [1, '#4b5250']])}
        ${rg('g', [[0, '#fffbe0', 1], [.3, '#ffe39a', .6], [1, '#ffd070', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="400" cy="156" r="260" fill="${url('g')}"/>
        <g class="rl-v1"><path d="M0 330L90 250L180 310L270 220L350 300L560 210L660 290L740 236L800 280V460H0Z" fill="${url('b')}"/></g>
        <g transform="translate(400 156)" fill="${url('d')}">${rays}<circle r="58"/><circle r="46" fill="#c9851f"/><circle r="42"/><path d="M-22 -10h14v8h-14zM8 -10h14v8H8zM-4 -4h8v16h-8zM-16 20h32v6h-32z" fill="#7a4310"/></g>
        <g class="rl-v2"><path d="M300 470C330 400 372 300 412 236C428 214 446 216 456 240C486 316 520 400 566 470Z" fill="${url('m')}"/><path d="M412 236C428 214 446 216 456 240C470 276 486 316 502 356C470 330 456 300 444 280C430 320 410 350 380 380C390 330 400 280 412 236Z" fill="#2f5546" opacity=".6"/>
        <g fill="#fff"><ellipse cx="190" cy="418" rx="230" ry="38" opacity=".9"/><ellipse cx="610" cy="424" rx="250" ry="40" opacity=".92"/><ellipse cx="400" cy="446" rx="300" ry="34"/><ellipse cx="60" cy="396" rx="110" ry="26" opacity=".7"/><ellipse cx="740" cy="394" rx="120" ry="26" opacity=".7"/></g>
        ${step(330, 392, 140, 5, 34)}<path d="M352 392V340H448V392ZM340 340L400 306L460 340Z" fill="#8b938e"/><path d="M340 340L400 306L460 340L452 344L400 316L348 344Z" fill="#c79a4e"/><path d="M388 392l4-34h16l4 34zM362 352h12l2 14h-16zM426 352h12l2 14h-16z" fill="#22302e"/></g>
        <g class="rl-v3"><path d="M0 474H800V600H0Z" fill="#3c4442"/><g fill="${url('w')}">${wall}</g><path d="M0 468H800V478H0Z" fill="#6f9a4e"/><path d="M26 52H118V60H26ZM682 52H774V60H682Z" fill="#5a3618"/>${cloth}</g><g fill="#20242c">${condor(560, 104, 1)}${condor(236, 150, .6)}${condor(620, 190, .4)}</g>`, 'rl-vista');
    }
    if (id === 'raj') {
      const r = Engine.makeRng(96);
      let fan = '', jali = '', strings = '', lotus = '', powder = '';
      for (let ring = 0; ring < 3; ring++) for (let i = 0, n = 15 - ring * 3; i < n; i++) { const a = -84 + 168 * i / (n - 1), L = 226 - ring * 56; fan += `<g transform="rotate(${a.toFixed(1)})"><path d="M-2 -40L-13 ${20 - L}Q0 ${-L - 16} 13 ${20 - L}L2 -40Z" fill="${ring % 2 ? '#0f7f86' : '#12949a'}" stroke="#0a4f5e" stroke-width="1"/><ellipse cy="${26 - L}" rx="11" ry="14" fill="#e9b13a"/><ellipse cy="${28 - L}" rx="7.500" ry="9.500" fill="#19b3a6"/><circle cy="${30 - L}" r="4.500" fill="#1c2f86"/></g>`; }
      const dome = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-46 0h92v-9h-92z" fill="#f5b9a4"/><path d="M-38 -9C-50 -44 -22 -62 0 -84C22 -62 50 -44 38 -9Z" fill="${url('d')}"/><path d="M-20 -9C-26 -40 -10 -60 0 -80M20 -9C26 -40 10 -60 0 -80" fill="none" stroke="#a8455a" stroke-width="2"/><path d="M-2 -82h4v-20h-4zM-5 -92h10v5h-10z" fill="#f0c04a"/><path d="M-38 0v46h9V0zM29 0v46h9V0zM-10 0v46h6V0zM5 0v46h6V0z" fill="#e58e80"/></g>`;
      for (let y = 0; y < 13; y++) for (let x = 0; x < 3; x++) jali += `<path d="M${x * 32 + 16} ${y * 46}l13 12-13 12-13-12zM${x * 32 + 16} ${y * 46 + 28}l7 7-7 7-7-7z"/>`;
      for (const [x0, x1, y] of [[96, 300, 26], [300, 500, 14], [500, 704, 26]]) for (let i = 0; i <= 16; i++) { const t = i / 16; strings += `<circle cx="${(x0 + (x1 - x0) * t).toFixed(0)}" cy="${(y + Math.sin(t * Math.PI) * 54).toFixed(0)}" r="8.500" fill="${i % 3 ? '#f39a1f' : '#ffcf3d'}"/>`; }
      for (const [x, y, s] of [[214, 548, 1.1], [330, 574, .8], [596, 552, 1.15], [486, 578, .75], [140, 520, .7], [660, 512, .65]]) lotus += `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy="7" rx="44" ry="9" fill="#1f7a5c"/><path d="M0 6C-10 -8 -8 -22 0 -30C8 -22 10 -8 0 6ZM0 6C-22 0 -28 -12 -26 -22C-12 -20 -4 -10 0 6ZM0 6C22 0 28 -12 26 -22C12 -20 4 -10 0 6ZM0 6C-26 8 -38 0 -42 -8C-24 -12 -10 -4 0 6ZM0 6C26 8 38 0 42 -8C24 -12 10 -4 0 6Z" fill="#ff9dbb" stroke="#d3557f" stroke-width="1"/></g>`;
      for (let i = 0; i < 46; i++) powder += `<circle cx="${(r() * 800).toFixed(0)}" cy="${(120 + r() * 420).toFixed(0)}" r="${(1.5 + r() * 3).toFixed(1)}" fill="${['#ff5b8d', '#ffc83d', '#25c4b0', '#ff8a2b'][i % 4]}" opacity="${(0.4 + r() * 0.5).toFixed(2)}"/>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#3a2a6e'], [.36, '#b0527e'], [.62, '#ff9f73'], [.8, '#ffd796'], [1, '#ffe8bf']])}${g('p', [[0, '#f6a994'], [1, '#c2606a']])}${g('d', [[0, '#ffd3bd'], [.5, '#ee8f86'], [1, '#b34d63']])}${g('w', [[0, '#2fb5ae'], [1, '#0b3f5c']])}${g('h', [[0, '#5a1d3e'], [1, '#2b0d26']])}
        ${rg('g', [[0, '#fff4cc', 1], [.3, '#ffd08a', .6], [1, '#ff9a70', 0]])}${rg('a', [[0, '#ff4f8a', .55], [1, '#ff4f8a', 0]])}${rg('b', [[0, '#ffc02e', .55], [1, '#ffc02e', 0]])}${rg('c', [[0, '#1fc7b8', .5], [1, '#1fc7b8', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="400" cy="250" r="290" fill="${url('g')}"/>
        <g class="rl-v1"><ellipse cx="170" cy="210" rx="170" ry="110" fill="${url('a')}"/><ellipse cx="640" cy="180" rx="180" ry="120" fill="${url('c')}"/><ellipse cx="560" cy="300" rx="150" ry="90" fill="${url('b')}"/></g>
        <g class="rl-v2">${dome(166, 296, .9)}${dome(634, 296, .9)}${dome(262, 256, 1)}${dome(538, 256, 1)}<path d="M120 336H680V486H120ZM214 298H586V340H214Z" fill="${url('p')}"/><path d="M112 332H688V342H112ZM206 294H594V304H206Z" fill="#ffd9c4"/>
        <g fill="#7d2f4e">${[140, 186, 232, 540, 586, 632].map(x => `<path d="M${x} 486V404Q${x + 2} 390 ${x + 14} 380Q${x + 26} 390 ${x + 28} 404V486Z"/>`).join('')}</g>
        <path d="M292 486V262Q300 226 330 212Q360 172 400 160Q440 172 470 212Q500 226 508 262V486Z" fill="#ffd9c4"/><path d="M306 486V268Q312 238 340 224Q366 190 400 178Q434 190 460 224Q488 238 494 268V486Z" fill="${url('h')}"/><g transform="translate(400 452)">${fan}</g>
        <path d="M372 486C366 440 392 420 392 384C392 360 414 354 418 372L432 380L418 384C420 416 436 440 428 486Z" fill="#1a3fa8"/><circle cx="408" cy="372" r="2.600" fill="#fff"/><path d="M400 360l-7-17M404 358v-18M408 360l7-17" stroke="#19b3a6" stroke-width="2.500"/><circle cx="393" cy="342" r="3" fill="#e9b13a"/><circle cx="404" cy="339" r="3" fill="#e9b13a"/><circle cx="415" cy="342" r="3" fill="#e9b13a"/></g>
        <path d="M0 486H800V600H0Z" fill="${url('w')}"/><path d="M0 486H800V496H0Z" fill="#ffd9c4"/><path d="M340 510h120M320 530h70M430 534h90M290 556h220" stroke="#b9fff2" stroke-width="2.500" opacity=".5"/>${lotus}
        <g class="rl-v3"><path d="M0 0H96V600H0ZM704 0H800V600H704Z" fill="#a8455a"/><g fill="#ffd796" opacity=".85">${jali}</g><g fill="#ffd796" opacity=".85" transform="translate(704 0)">${jali}</g><path d="M96 0H104V600H96ZM696 0H704V600H696Z" fill="#f0c04a"/>${strings}</g>${powder}`, 'rl-vista');
    }
    if (id === 'venice') {
      const r = Engine.makeRng(107);
      let stars = '', win = '', glint = '', conf = '';
      for (let i = 0; i < 60; i++) stars += `<circle cx="${(r() * 800).toFixed(0)}" cy="${(r() * 260).toFixed(0)}" r="${(0.5 + r() * 1.2).toFixed(1)}" opacity="${(0.3 + r() * 0.6).toFixed(2)}"/>`;
      const arch = (x, y, s, lit) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-11 0V-30C-11 -42 -3 -46 0 -56C3 -46 11 -42 11 -30V0Z" fill="${lit ? url('l') : '#160c2c'}" stroke="#d9b98a" stroke-width="2"/>`;
      for (const [x0, n, k, y] of [[24, 7, 1, 326], [24, 7, 1, 412], [570, 7, 1, 326], [570, 7, 1, 412]]) for (let i = 0; i < n; i++) win += arch(x0 + i * 34, y, k, r() < 0.68);
      for (let i = 0; i < 46; i++) { const x = 60 + r() * 680, y = 476 + r() * 118; glint += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}h${(14 + r() * 46).toFixed(0)}" stroke="${['#ffc768', '#5fe0d2', '#ff8fb0'][i % 3]}" opacity="${(0.25 + r() * 0.5).toFixed(2)}"/>`; }
      for (let i = 0; i < 46; i++) conf += `<path transform="translate(${(r() * 800).toFixed(0)} ${(r() * 560).toFixed(0)}) rotate(${(r() * 90).toFixed(0)})" d="M-3 -2h6v4h-6z" fill="${['#ffcf5e', '#ff6f9c', '#54d8cf', '#b48cff'][i % 4]}" opacity="${(0.4 + r() * 0.5).toFixed(2)}"/>`;
      const pole = (x, y, w) => { let q = ''; for (let i = 0; i < 9; i++) q += `<path d="M${x} ${y + i * 44}L${x + w} ${y + 22 + i * 44}V${y + 44 + i * 44}L${x} ${y + 22 + i * 44}Z" fill="#b8324c"/>`; return `<path d="M${x} ${y}h${w}V600H${x}Z" fill="#efe2c8"/>${q}<path d="M${x + w * 0.7} ${y}h${w * 0.3}V600h${-w * 0.3}Z" fill="#12081f" opacity=".45"/><circle cx="${x + w / 2}" cy="${y - 7}" r="${w * 0.62}" fill="#e3b04b"/>`; };
      const lamp = (x, y) => `<circle cx="${x}" cy="${y}" r="58" fill="${url('f')}"/><path d="M${x - 9} ${y - 13}h18l-3 26h-12z" fill="#ffd98a" stroke="#2a1530" stroke-width="2.500"/><path d="M${x} ${y - 14}v-16" stroke="#2a1530" stroke-width="3"/>`;
      let plume = '';
      for (let i = 0; i < 9; i++) plume += `<path transform="rotate(${-56 + i * 14})" d="M0 -34C-15 -66 -12 -104 0 -${124 + (i % 2) * 12}C12 -104 15 -66 0 -34Z" fill="${['#7a2b8f', '#1c9c98', '#d6476f'][i % 3]}" stroke="#f0c667" stroke-width="1.500"/>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#0b0826'], [.45, '#33185c'], [.74, '#8a3a78'], [1, '#e88a6c']])}${g('p', [[0, '#5b3a72'], [1, '#2a1743']])}${g('q', [[0, '#8a5a7c'], [1, '#3c2050']])}${g('l', [[0, '#fff0b8'], [1, '#ff9f3f']])}${g('w', [[0, '#4b2c66'], [.3, '#14525f'], [1, '#04161f']])}${g('b', [[0, '#e9cfae'], [1, '#8b627e']])}${g('m', [[0, '#fffaf0'], [.6, '#f1dcc0'], [1, '#b98a7c']])}
        ${rg('g', [[0, '#fff0d8', .8], [.35, '#d78cff', .28], [1, '#d78cff', 0]])}${rg('f', [[0, '#ffe2a0', .95], [.35, '#ffa84a', .4], [1, '#ff8a40', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><g fill="#f3e8ff">${stars}</g><circle cx="400" cy="190" r="260" fill="${url('g')}"/>
        <g class="rl-v1" fill="#2a1a4c"><path d="M250 470V330H282V250L296 176L310 250V330H336V470ZM466 470V352H500C500 300 524 286 540 262C556 286 580 300 580 352H620V470Z"/><path d="M537 264v-26h6v26zM294 178v-26h4v26z"/></g>
        <g class="rl-v2"><path d="M0 476V210H258V476Z" fill="${url('p')}"/><path d="M546 476V210H800V476Z" fill="${url('p')}"/><path d="M0 204H266V218H0ZM0 336H262V344H0ZM538 204H800V218H538ZM542 336H800V344H542Z" fill="#c79b7c"/><path d="M8 204l10-22 10 22zM52 204l10-22 10 22zM96 204l10-22 10 22zM140 204l10-22 10 22zM184 204l10-22 10 22zM228 204l10-22 10 22zM556 204l10-22 10 22zM600 204l10-22 10 22zM644 204l10-22 10 22zM688 204l10-22 10 22zM732 204l10-22 10 22zM776 204l10-22 10 22z" fill="#a87a72"/>${win}
        <path d="M236 476V432C300 396 340 352 400 346C460 352 500 396 564 432V476H506C500 420 452 392 400 392C348 392 300 420 294 476Z" fill="${url('b')}"/><path d="M228 428C300 392 340 344 400 338C460 344 500 392 572 428" fill="none" stroke="#fff0d2" stroke-width="7"/><path d="M294 476C300 420 348 392 400 392C452 392 500 420 506 476" fill="none" stroke="#5d3b5e" stroke-width="5"/><path d="M302 400v-20M330 382v-20M360 364v-20M440 364v-20M470 382v-20M498 400v-20" stroke="#fff0d2" stroke-width="5"/></g>
        <path d="M0 474H800V600H0Z" fill="${url('w')}"/><g stroke-width="2.600" stroke-linecap="round" fill="none">${glint}</g>
        <g class="rl-v3"><g transform="translate(400 168)">${plume}<path d="M-92 -24C-60 -50 -24 -44 0 -26C24 -44 60 -50 92 -24C96 10 70 42 40 38C20 36 12 20 0 18C-12 20 -20 36 -40 38C-70 42 -96 10 -92 -24Z" fill="${url('m')}" stroke="#e3b04b" stroke-width="5"/><path d="M-68 -8C-50 -26 -26 -18 -18 0C-34 16 -60 14 -68 -8ZM68 -8C50 -26 26 -18 18 0C34 16 60 14 68 -8Z" fill="#1a0b2e" stroke="#e3b04b" stroke-width="2.500"/><path d="M0 -36l9 12-9 14-9-14z" fill="#d6304f" stroke="#ffe39c" stroke-width="2"/><path d="M-84 12q10 14 22 16M84 12q-10 14-22 16" fill="none" stroke="#b8324c" stroke-width="3"/></g>
        <path d="M150 540C260 566 520 566 640 530C660 522 668 498 664 474L676 470C688 512 676 548 640 566C520 604 240 602 128 552L112 520L124 518Z" fill="#0c0713" stroke="#d6a552" stroke-width="2"/><path d="M656 470h28v-7h-28zM660 482h22v-5h-22zM664 494h18v-5h-18z" fill="#d6a552"/><path d="M340 556C344 520 392 508 430 512L440 556Z" fill="#8f2348" stroke="#d6a552" stroke-width="2"/>
        ${lamp(282, 402)}${lamp(518, 402)}${pole(66, 300, 24)}${pole(118, 366, 19)}${pole(716, 286, 25)}</g>${conf}`, 'rl-vista');
    }
    if (id === 'rapa') {
      const r = Engine.makeRng(118);
      let stars = '', ember = '', foam = '', rock = '';
      for (let i = 0; i < 60; i++) stars += `<circle cx="${(r() * 800).toFixed(0)}" cy="${(r() * 220).toFixed(0)}" r="${(0.5 + r() * 1.2).toFixed(1)}" opacity="${(0.3 + r() * 0.6).toFixed(2)}"/>`;
      for (let i = 0; i < 44; i++) ember += `<circle cx="${(400 + (r() - 0.5) * 420).toFixed(0)}" cy="${(40 + r() * 260).toFixed(0)}" r="${(1 + r() * 2.4).toFixed(1)}" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`;
      for (let i = 0; i < 26; i++) foam += `<path d="M${(r() * 780).toFixed(0)} ${(392 + r() * 70).toFixed(0)}h${(20 + r() * 60).toFixed(0)}"/>`;
      for (let i = 0; i < 34; i++) { const x = i * 25 - 10, h = 10 + r() * 30; rock += `<path d="M${x} 600V${(566 - h).toFixed(0)}l12 -${(4 + r() * 10).toFixed(0)}l16 8V600Z" fill="${i % 2 ? '#171219' : '#221a22'}"/>`; }
      const moai = (x, y, s, f) => `<g transform="translate(${x} ${y}) scale(${f ? -s : s} ${s})"><path d="M-46 0L-52 -92C-50 -112 -40 -120 -34 -124L-40 -150L-44 -214L-38 -262C-20 -274 22 -274 38 -262L44 -214L40 -150L34 -124C42 -120 52 -112 52 -92L48 0Z" fill="${url('r')}"/><path d="M12 -270C24 -270 32 -266 38 -262L44 -214L40 -150L34 -124C42 -120 52 -112 52 -92L48 0H18C28 -60 22 -120 24 -170C26 -210 20 -244 12 -270Z" fill="#ff7a3a" opacity=".32"/><path d="M-40 -226H40L36 -208H16L20 -168H-20L-16 -208H-36Z" fill="#120d14" opacity=".72"/><path d="M-11 -222H11L19 -166C12 -160 -12 -160 -19 -166Z" fill="#7d7278"/><path d="M-22 -146C-8 -152 8 -152 22 -146M-22 -140C-8 -144 8 -144 22 -140" stroke="#120d14" stroke-width="4" fill="none" opacity=".8"/><path d="M-52 -218L-43 -224L-41 -150L-50 -158ZM52 -218L43 -224L41 -150L50 -158Z" fill="#4b4249"/><path d="M-40 -92C-30 -70 -26 -40 -8 -34M40 -92C30 -70 26 -40 8 -34" stroke="#120d14" stroke-width="4" fill="none" opacity=".55"/><path d="M-32 -214h16l-2 7h-12zM32 -214h-16l2 7h12z" fill="#ffd9a0"/></g>`;
      const hat = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-36 0C-42 -12 -40 -36 -30 -42H30C40 -36 42 -12 36 0Z" fill="#a8442f" stroke="#5e211b" stroke-width="2"/>`;
      const palm = (x, y, s, m) => `<g transform="translate(${x} ${y}) scale(${m ? -s : s} ${s})" fill="#0e0f1a"><path d="M-9 0C2 -90 14 -160 46 -236L56 -232C32 -150 18 -80 11 0Z"/>${[-150, -118, -84, -48, -16, 18, 46].map(a => `<path transform="translate(50 -236) rotate(${a})" d="M0 0C34 -22 80 -20 118 16C98 8 84 8 72 12C62 2 50 2 40 6C28 -2 14 0 0 0Z"/>`).join('')}</g>`;
      const torch = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cy="-120" r="70" fill="${url('f')}"/><path d="M-4 0L-6 -96H6L4 0Z" fill="#3a2216"/><path d="M-12 -96h24l-5 22h-14z" fill="#7a4a26"/><path d="M0 -98C-16 -112 -8 -128 -2 -148C6 -136 18 -118 0 -98Z" fill="#ffcf6a"/></g>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#071630'], [.34, '#1c4a63'], [.6, '#c7644a'], [.76, '#ffb06a'], [1, '#ffd9a0']])}${g('v', [[0, '#5b2a30'], [.5, '#33202e'], [1, '#1c1a2a']])}${g('w', [[0, '#7fe9dc'], [.35, '#1fa8ae'], [1, '#07455a']])}${g('r', [[0, '#a2969a'], [.5, '#6c6168'], [1, '#2c252c']])}${g('n', [[0, '#5a7a3e'], [1, '#1d2c1c']])}${g('u', [[0, '#fff0b0'], [.4, '#ff7a30'], [1, '#c22a1c', .2]])}
        ${rg('g', [[0, '#ffdf9a', 1], [.25, '#ff7a3a', .7], [1, '#ff4a2a', 0]])}${rg('f', [[0, '#ffe2a0', .95], [.35, '#ff8f3a', .45], [1, '#ff7a2a', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><g fill="#eaf6ff">${stars}</g>
        <g class="rl-v1"><path d="M330 150C300 100 350 60 330 10H470C500 70 440 90 474 150Z" fill="#3a2436" opacity=".75"/><circle cx="400" cy="160" r="210" fill="${url('g')}"/><path d="M90 400L322 172C350 156 376 172 400 168S452 156 480 172L720 400Z" fill="${url('v')}"/><path d="M322 172C350 156 376 172 400 168S452 156 480 172L466 184H338Z" fill="#ffcf6a"/><path d="M352 178C346 230 320 262 306 330C334 288 356 256 372 180ZM432 178C444 236 486 262 512 340C470 296 432 250 416 180Z" fill="${url('u')}"/></g><g fill="#ffb45a">${ember}</g>
        <path d="M0 384H800V500H0Z" fill="${url('w')}"/><g stroke="#e9fffb" stroke-width="2.400" stroke-linecap="round" opacity=".55">${foam}</g>
        <path d="M34 432C70 446 150 446 188 428L194 420C180 456 60 458 26 424ZM98 434V372L150 424Z" fill="#1b1220"/><path d="M60 456h104" stroke="#1b1220" stroke-width="5"/>
        <g class="rl-v2"><path d="M0 600V486C120 462 260 470 400 468S680 460 800 484V600Z" fill="${url('n')}"/><path d="M96 482H704L720 510H80Z" fill="#574d54"/><path d="M96 482H704L707 488H93Z" fill="#8f8388"/>${moai(170, 486, .62)}${moai(276, 488, .72)}${moai(524, 488, .72, 1)}${moai(630, 486, .62, 1)}${hat(276, 300, .72)}${hat(630, 328, .6)}</g>
        <g class="rl-v3">${moai(400, 580, 1.24)}${hat(400, 256, 1.2)}${torch(214, 572, 1.05)}${torch(586, 572, 1.05)}${palm(24, 610, 1.75)}${palm(780, 610, 1.6, 1)}${rock}</g>`, 'rl-vista');
    }
    if (id === 'savanna') {
      const r = Engine.makeRng(129);
      let grass = '', wall = '', wall2 = '', birds = '', cloth = '', herd = '';
      for (let i = 0; i < 230; i++) { const x = r() * 800, h = 40 + r() * 84, b = (r() - 0.5) * 34; grass += `<path d="M${x.toFixed(0)} 604Q${(x + b * 0.2).toFixed(0)} ${(604 - h * 0.6).toFixed(0)} ${(x + b).toFixed(0)} ${(604 - h).toFixed(0)}L${(x + 5).toFixed(0)} 604Z" fill="${['#c9a03a', '#7f8a2e', '#4c5e26', '#e0bd58'][i % 4]}"/>`; }
      const course = (x0, x1, y0, rows, bow) => { let q = ''; for (let j = 0; j < rows; j++) for (let x = x0 + (j % 2) * 9; x < x1 - 6; x += 19) { const t = (x - x0) / (x1 - x0) * 2 - 1, y = y0 + j * 11 + (1 - t * t) * bow; q += `<path d="M${x.toFixed(0)} ${y.toFixed(1)}h${Math.min(17, x1 - x - 1).toFixed(0)}v9h${-Math.min(17, x1 - x - 1).toFixed(0)}z" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`; } return q; };
      const chevron = (x0, x1, y0, bow) => { let q = ''; for (let x = x0; x < x1 - 10; x += 22) { const t = (x - x0) / (x1 - x0) * 2 - 1, y = y0 + (1 - t * t) * bow; q += `<path d="M${x} ${(y + 16).toFixed(1)}l11 -15 11 15v7l-11 -15 -11 15z"/>`; } return q; };
      wall = course(56, 344, 412, 11, 14); wall2 = course(456, 744, 412, 11, 14);
      const acacia = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-5 0C-2 -40 -4 -60 -26 -92L-21 -95C-6 -76 0 -70 1 -58C4 -78 18 -90 34 -100L38 -96C18 -80 8 -60 7 0Z"/><path d="M-84 -92C-70 -112 -30 -122 6 -120C48 -122 84 -108 92 -94C60 -88 -40 -86 -84 -92ZM-46 -112C-30 -128 30 -132 56 -114Z"/></g>`;
      const baobab = `<path d="M676 604C690 540 684 470 676 410C664 372 640 356 610 340L616 332C644 344 664 352 678 366C676 330 660 300 640 280L648 276C672 296 688 322 694 352C698 316 694 280 684 250L694 248C706 280 710 316 710 350C720 316 738 290 762 272L768 278C746 298 732 326 728 362C744 344 768 332 800 328V604Z"/>` + [[606, 330, 34], [640, 272, 38], [688, 242, 40], [766, 266, 42], [796, 318, 36], [724, 262, 26]].map(b => `<ellipse cx="${b[0]}" cy="${b[1]}" rx="${b[2]}" ry="${b[2] * 0.42}"/>`).join('');
      for (const [x, y, s] of [[300, 120, 1], [336, 104, .8], [262, 138, .7], [520, 90, .9], [552, 108, .7]]) birds += `<path transform="translate(${x} ${y}) scale(${s})" d="M-16 -4Q-8 -10 0 0Q8 -10 16 -4Q8 -5 0 5Q-8 -5 -16 -4Z"/>`;
      const kente = ['#d8402c', '#e9b13a', '#1f7a4c', '#2a2350'];
      for (let i = 0; i < 24; i++) { const y = 18 + i * 15; cloth += `<path d="M22 ${y}h58v15h-58z" fill="${kente[i % 4]}"/>` + (i % 2 ? `<path d="M22 ${y}h14v15h-14zM51 ${y}h14v15h-14z" fill="${kente[(i + 1) % 4]}"/>` : `<path d="M22 ${y + 5}h58v4h-58z" fill="${kente[(i + 2) % 4]}"/>`); }
      for (const [x, s] of [[238, 1], [268, .8], [556, .9]]) herd += `<path transform="translate(${x} 412) scale(${s})" d="M0 0L2 -22L6 -30L12 -60L9 -64L20 -66L18 -60L15 -34L28 -28L30 0H27L25 -18L8 -16L4 0Z"/>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#1a1546'], [.3, '#5a2664'], [.52, '#b93452'], [.7, '#f0673a'], [1, '#ffb74e']])}${g('u', [[0, '#ffe08a'], [.5, '#ff6a3a'], [1, '#e02a34']])}${g('w', [[0, '#b98a62'], [1, '#54383c']])}${g('t', [[0, '#d3a06c'], [.55, '#8d5f4c'], [1, '#4a3038']])}${g('n', [[0, '#6a7a30'], [1, '#26331c']])}
        ${rg('g', [[0, '#ffd27a', .95], [.35, '#ff6a3c', .55], [1, '#ff3a4a', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="400" cy="262" r="330" fill="${url('g')}"/><circle cx="400" cy="262" r="142" fill="${url('u')}"/>
        <g class="rl-v1"><path d="M0 214Q200 200 330 218T800 206v10Q560 226 400 226T0 224ZM120 300Q300 290 420 302T720 296v8Q560 312 400 310T120 308Z" fill="#5a2664" opacity=".55"/><path d="M0 420C90 380 180 386 260 404S520 372 640 384S760 398 800 380V470H0Z" fill="#4a2148"/><g fill="#26123a">${acacia(150, 414, .74)}${acacia(590, 408, .6)}${acacia(300, 410, .4)}${herd}</g></g><g fill="#1a1030">${birds}</g>
        <g class="rl-v2"><path d="M0 470C200 440 600 440 800 470V600H0Z" fill="${url('n')}"/><path d="M56 408Q200 436 344 408V540H56ZM456 408Q600 436 744 408V540H456Z" fill="${url('w')}"/><g fill="#e0ae7c" opacity=".75">${wall}${wall2}</g><g fill="#3a1f34">${chevron(60, 340, 424, 13)}${chevron(460, 740, 424, 13)}</g>
        <path d="M352 560L370 258C372 246 428 246 430 258L448 560Z" fill="${url('t')}"/><path d="M412 248C424 250 429 252 430 258L448 560H418C424 440 420 330 412 248Z" fill="#2a1634" opacity=".42"/>${Array.from({ length: 25 }, (_, i) => { const y = 272 + i * 11.5, w = 30 + i * 0.72 + 1; return `<path d="M${(400 - w).toFixed(1)} ${y}Q400 ${y + 6} ${(400 + w).toFixed(1)} ${y}" fill="none" stroke="#3a2230" stroke-width="1.600" opacity=".6"/>`; }).join('')}<g fill="#ffd796">${[0, 1, 2, 3].map(i => `<path d="M${370 + i * 15} 292l7.500 -12 7.500 12v6l-7.500 -12 -7.500 12z"/>`).join('')}</g><g fill="#3a1f34">${[0, 1, 2, 3].map(i => `<path d="M${370 + i * 15} 308l7.500 -12 7.500 12v6l-7.500 -12 -7.500 12z"/>`).join('')}</g></g>
        <g class="rl-v3"><g fill="#170d26">${baobab}</g><path d="M12 6h78v10H12z" fill="#2a1420"/>${cloth}${grass}</g>`, 'rl-vista');
    }
    if (id === 'steppe') {
      const r = Engine.makeRng(131);
      let grass = '', tufts = '', silk = '';
      for (let i = 0; i < 220; i++) { const x = r() * 800, h = 26 + r() * 62, b = 14 + r() * 26; grass += `<path d="M${x.toFixed(0)} 604Q${(x + b * 0.2).toFixed(0)} ${(604 - h * 0.6).toFixed(0)} ${(x + b).toFixed(0)} ${(604 - h).toFixed(0)}L${(x + 5).toFixed(0)} 604Z" fill="${['#3f8f63', '#2c6f56', '#7dbb74', '#1f5548'][i % 4]}"/>`; }
      for (let i = 0; i < 90; i++) { const x = r() * 800, y = 420 + r() * 150; tufts += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l5 -${(7 + r() * 9).toFixed(0)}l1 ${(7 + r() * 5).toFixed(0)}l5 -8l-2 10z" opacity="${(0.25 + r() * 0.5).toFixed(2)}"/>`; }
      const cloud = (x, y, s, o) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o || 1}"><path d="M-130 24C-150 4 -122 -14 -98 -8C-92 -40 -44 -50 -24 -26C-6 -58 50 -52 56 -18C84 -30 120 -10 108 12C140 10 150 28 128 32H-112C-122 32 -128 30 -130 24Z" fill="${url('c')}"/><path d="M-104 32C-60 20 -10 28 30 20C70 14 110 20 128 32Z" fill="#9cc4e2" opacity=".7"/></g>`;
      const ger = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy="4" rx="118" ry="12" fill="#1d4a3c" opacity=".45"/><path d="M-104 0V-52H104V0Z" fill="${url('f')}"/><path d="M-110 -50C-84 -92 -40 -112 -18 -118H18C40 -112 84 -92 110 -50Z" fill="#fbf6ea"/><path d="M20 -118C42 -112 84 -92 110 -50H62C54 -82 36 -104 20 -118Z" fill="#b9c6d2" opacity=".7"/><path d="M-20 -124h40v9h-40z" fill="#c8622a"/><path d="M-104 -58H104V-46H-104Z" fill="#2f6fb0"/><path d="M-100 -52${Array.from({ length: 20 }, (_, i) => `l5 ${i % 2 ? 5 : -5}`).join('')}" stroke="#f4d58a" stroke-width="2" fill="none"/><path d="M-26 0V-54H26V0Z" fill="#8f3a18"/><path d="M-21 0V-49H-2V0ZM2 0V-49H21V0Z" fill="#e5772c"/><path d="M-12 -32l5 7-5 7-5-7zM12 -32l5 7-5 7-5-7z" fill="#ffe09a"/><path d="M-104 -20H-28M28 -20H104" stroke="#cdbf9f" stroke-width="3"/><path d="M-70 -86L-86 -8M70 -86L86 -8M-46 -102L-52 -58M46 -102L52 -58" stroke="#b59a68" stroke-width="2"/></g>`;
      const tug = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 0V-206H3V0Z" fill="#5a3420"/><path d="M0 -252L9 -226L0 -210L-9 -226Z" fill="#f0c04a"/><path d="M-16 -226Q0 -204 16 -226L11 -206H-11Z" fill="#d8a23a"/><path d="M-19 -206H19L13 -197H-13Z" fill="#c8402a"/><path d="M-17 -198C-24 -168 -14 -142 -20 -108C-12 -122 -8 -120 -8 -100C-2 -120 4 -118 8 -96C10 -120 18 -120 24 -104C20 -140 28 -166 17 -198Z" fill="${c}"/><path d="M-8 -196V-130M2 -196V-122M10 -196V-134" stroke="#8fa2b4" stroke-width="1.500" opacity=".6"/></g>`;
      for (let i = 0; i < 9; i++) silk += `<path d="M${628 + i * 14} ${430 - i * 3}C${640 + i * 15} ${412 - i * 2} ${662 + i * 14} ${436 - i * 5} ${690 + i * 12} ${404 - i * 6}L${686 + i * 12} ${418 - i * 6}C${660 + i * 14} ${448 - i * 4} ${642 + i * 14} ${426} ${630 + i * 14} ${440 - i * 3}Z" fill="${['#2f7fd0', '#5aa8ec', '#1f5fa8'][i % 3]}" opacity=".9"/>`;
      const horse = (x, y, s, f) => `<path transform="translate(${x} ${y}) scale(${f ? -s : s} ${s})" d="M-34 0L-30 -24C-38 -30 -38 -40 -30 -44C-14 -50 6 -46 16 -48L28 -66L26 -72L32 -70L46 -60L44 -54L34 -54L26 -36L22 -24L24 0H19L15 -22L-12 -22L-20 -14L-18 0H-23L-26 -14L-29 0ZM-32 -42C-46 -40 -46 -26 -44 -14C-40 -22 -38 -28 -32 -32Z"/>`;
      const eagle = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 4C-10 -8 -30 -14 -56 -8L-66 -2L-54 -2L-62 5L-48 2L-52 9L-36 5C-22 6 -12 10 -6 14L0 24L6 14C12 10 22 6 36 5L52 9L48 2L62 5L54 -2L66 -2L56 -8C30 -14 10 -8 0 4Z"/>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#0f55a8'], [.4, '#3b96dc'], [.7, '#a6dcf2'], [1, '#e8f8f4']])}${g('c', [[0, '#ffffff'], [.7, '#eaf5fc'], [1, '#bcdaee']])}${g('m', [[0, '#eef6fb'], [.4, '#8fb0cc'], [1, '#5e8fa8']])}${g('h', [[0, '#7cc27c'], [1, '#3a8a68']])}${g('n', [[0, '#5fb073'], [1, '#1d5a48']])}${g('f', [[0, '#e8e0cc'], [1, '#c3b89c']])}${g('w', [[0, '#ffffff'], [.55, '#e3f1fb'], [1, '#8fc0e4', .5]])}
        ${rg('g', [[0, '#ffffff', .9], [.4, '#d5efff', .4], [1, '#d5efff', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="400" cy="190" r="260" fill="${url('g')}"/>
        <g class="rl-v1">${cloud(120, 90, 1.05, .9)}${cloud(690, 118, 1.15, .95)}${cloud(250, 268, .8, .8)}${cloud(590, 270, .75, .85)}
        <g transform="translate(400 186) scale(1.12)"><path d="M-66 -18L-84 -112L-32 -64Q0 -76 32 -64L84 -112L66 -18L108 16L78 24L96 58L58 58L36 94L16 118H-16L-36 94L-58 58L-96 58L-78 24L-108 16Z" fill="${url('w')}"/><path d="M-70 -86L-42 -56L-58 -34ZM70 -86L42 -56L58 -34Z" fill="#4c93cc"/><path d="M-50 -4L-16 14L-22 24Q-44 20 -50 -4ZM50 -4L16 14L22 24Q44 20 50 -4Z" fill="#1c5c9e"/><path d="M-34 8L-20 16M34 8L20 16" stroke="#fff3b0" stroke-width="5" stroke-linecap="round"/><path d="M0 -58L10 -10L22 40L18 84Q0 100 -18 84L-22 40L-10 -10Z" fill="#a9d2ee" opacity=".7"/><path d="M-15 76H15L6 92H-6Z" fill="#1c4c84"/><path d="M0 92v12M0 104q-10 10 -20 0M0 104q10 10 20 0" stroke="#1c4c84" stroke-width="3" fill="none"/></g></g>
        <path d="M0 400L70 344L130 378L210 326L290 380L360 350L430 384L520 330L610 382L690 336L800 384V470H0Z" fill="${url('m')}"/>
        <g class="rl-v2"><path d="M0 420C120 372 240 398 370 410S640 372 800 408V600H0Z" fill="${url('h')}"/><g fill="#24423c">${horse(214, 424, .52)}${horse(262, 430, .44)}${horse(546, 424, .46, 1)}</g><path d="M0 474C160 432 300 450 440 462S690 440 800 466V600H0Z" fill="${url('n')}"/><g fill="#a8dc9a">${tufts}</g>${ger(172, 486, .6)}</g>
        ${ger(400, 540, 1.02)}
        <g class="rl-v3">${tug(268, 560, 1.25, '#fbfdff')}${tug(532, 560, 1.25, '#24303e')}<g fill="#7f8c94"><path d="M590 548L612 500L640 470L668 440L694 470L724 498L752 548Z"/><path d="M596 540h34l8-22h-30zM640 540h40l-6-24h-30zM688 540h48l-14-24h-38zM622 510h36l4-22h-24zM668 510h40l-14-24h-26zM648 480h36l-16-32z" fill="#a4b0b6"/></g><path d="M666 442V372" stroke="#5a3420" stroke-width="5"/>${silk}${grass}</g><g fill="#1d3550">${eagle(566, 86, .9)}${eagle(236, 160, .5)}</g>`, 'rl-vista');
    }
    if (id === 'celtic') {
      const r = Engine.makeRng(142);
      let rain = '', heath = '', wisps = '';
      for (let i = 0; i < 90; i++) { const x = r() * 840, y = r() * 560, l = 14 + r() * 26; rain += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l${(-l * 0.22).toFixed(1)} ${l.toFixed(0)}" opacity="${(0.12 + r() * 0.3).toFixed(2)}"/>`; }
      for (let i = 0; i < 190; i++) { const x = r() * 800, d = Math.abs(x - 400) / 400, y = 604 - r() * (30 + d * 74); heath += `<path d="M${x.toFixed(0)} 606L${(x + 4).toFixed(0)} ${y.toFixed(0)}L${(x + 7).toFixed(0)} 606Z" fill="${['#27573f', '#1b4234', '#3d7a4c'][i % 3]}"/>` + (i % 2 ? `<circle cx="${(x + 4).toFixed(0)}" cy="${(y - 1).toFixed(0)}" r="${(2.5 + r() * 3).toFixed(1)}" fill="${['#a86fb8', '#c98fd0', '#7f4f97'][i % 3]}"/>` : ''); }
      const spiral = (n, k) => { let d = 'M0 0'; for (let i = 1; i <= n * 14; i++) { const a = i / 14 * Math.PI * 2, q = a * k; d += `L${(Math.cos(a) * q).toFixed(1)} ${(Math.sin(a) * q).toFixed(1)}`; } return d; };
      const stone = (x, y, s, f, m) => `<g transform="translate(${x} ${y}) scale(${m ? -s : s} ${s})"><path d="M-34 0L-40 -96L-32 -168L-14 -186L16 -182L34 -160L38 -80L32 0Z" fill="${f}"/><path d="M10 -182L34 -160L38 -80L32 0H12C20 -60 20 -124 10 -182Z" fill="#0f1620" opacity=".42"/><path d="M-32 -168L-14 -186L16 -182L34 -160C14 -166 -12 -168 -32 -150Z" fill="#4d8a55" opacity=".85"/></g>`;
      for (const [x, y, s] of [[156, 448, 1], [262, 392, .6], [646, 430, .9], [566, 380, .5], [92, 360, .5], [724, 350, .6]]) wisps += `<g transform="translate(${x} ${y}) scale(${s})"><circle r="52" fill="${url('w')}"/><path d="M0 -20C12 -6 10 10 0 12C-10 10 -12 -4 0 -20Z" fill="#eafff0"/></g>`;
      const crow = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-30 -10Q-16 -20 -4 -4L6 -8L14 -4L6 0Q16 -14 34 -14Q26 -8 24 -2L16 0L14 6L4 8L-10 16L-6 6Q-14 0 -22 0Z"/>`;
      const knot = `<path d="M-44 -132q11 -14 22 0t22 0t22 0t22 0M-44 -132q11 14 22 0t22 0t22 0t22 0M-40 78q10 -13 20 0t20 0t20 0t20 0M-40 78q10 13 20 0t20 0t20 0t20 0" fill="none" stroke="#a8ffcf" stroke-width="3" opacity=".8"/>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#1c1c34'], [.38, '#474668'], [.66, '#8a7f9e'], [.84, '#c2b6bd'], [1, '#d9d2cc']])}${g('m', [[0, '#5e5c80'], [1, '#8d879f']])}${g('l', [[0, '#8f92a6'], [.3, '#39465a'], [1, '#101a28']])}${g('p', [[0, '#8b94a0'], [.5, '#5a6472'], [1, '#2b333f']])}${g('q', [[0, '#6d7488'], [1, '#434a5c']])}${g('n', [[0, '#3f7d52'], [1, '#12332c']])}${g('f', [[0, '#dfe3ea', 0], [.5, '#dfe3ea', .62], [1, '#dfe3ea', 0]])}
        ${rg('g', [[0, '#f4f0ff', .85], [.35, '#c9bfe6', .4], [1, '#c9bfe6', 0]])}${rg('w', [[0, '#d8ffe6', .95], [.25, '#7dffb8', .5], [1, '#5dffaa', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="400" cy="170" r="270" fill="${url('g')}"/><circle cx="400" cy="140" r="52" fill="#f1ecf8" opacity=".75"/><path d="M0 70Q210 20 420 66T800 50V0H0ZM80 176Q250 150 400 178T760 160v18Q560 206 390 192T80 190Z" fill="#25253f" opacity=".5"/>
        <g class="rl-v1"><path d="M0 380L110 268L190 320L290 232L380 330L470 276L590 214L690 306L800 250V460H0Z" fill="${url('m')}"/><path d="M96 330V214L104 200L112 214L120 196L130 212L138 198L146 216V262L156 274V332Z" fill="#33344e"/><path d="M118 236h9v18h-9zM116 280h9v18h-9z" fill="#c8b98a" opacity=".6"/></g>
        <path d="M0 382H800V470H0Z" fill="${url('l')}"/><path d="M280 404h160M330 420h200M220 436h120M470 440h130" stroke="#d8d4e6" stroke-width="2" opacity=".4"/>
        <g class="rl-v2"><path d="M0 450C120 404 230 424 400 430S690 402 800 440V600H0Z" fill="${url('n')}"/>${stone(196, 462, .74, url('q'))}${stone(286, 452, .56, url('q'), 1)}${stone(514, 452, .56, url('q'))}${stone(604, 462, .74, url('q'), 1)}<path d="M160 334L170 314H312L322 334L316 344H166Z" fill="#6d7488"/><path d="M160 334L170 314H312L322 334C270 326 210 326 160 334Z" fill="#4d8a55"/></g>
        <rect y="392" width="800" height="110" fill="${url('f')}"/>
        <g transform="translate(400 330)"><path d="M-74 226L-84 40L-76 -120L-50 -196L-8 -214L38 -204L70 -150L84 20L76 226Z" fill="${url('p')}"/><path d="M26 -208L38 -204L70 -150L84 20L76 226H36C50 90 48 -70 26 -208Z" fill="#0f1620" opacity=".4"/><path d="M-76 -120L-50 -196L-8 -214L38 -204L70 -150C44 -172 8 -186 -18 -178C-46 -170 -60 -140 -76 -120ZM-84 60C-70 80 -64 130 -66 226H-74Z" fill="#4d8a55" opacity=".9"/><circle cy="-30" r="150" fill="${url('w')}" opacity=".6"/><g fill="none" stroke="#a8ffcf" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"><path transform="translate(0 -72) rotate(90)" d="${spiral(2.5, 2.1)}"/><path transform="translate(-34 -10) rotate(-30)" d="${spiral(2.5, 2.1)}"/><path transform="translate(34 -10) rotate(210)" d="${spiral(2.5, 2.1)}"/><circle cy="-32" r="80" stroke-width="2.500" opacity=".7"/></g>${knot}</g>
        ${stone(66, 600, 1.7, url('p'))}${stone(740, 604, 1.8, url('p'), 1)}
        <g class="rl-v3">${heath}${wisps}<g fill="#0c0f1a">${crow(312, 96, 1)}${crow(524, 116, .8)}${crow(752, 262, 1.3)}</g></g><rect y="500" width="800" height="90" fill="${url('f')}" opacity=".6"/><g stroke="#e6ecff" stroke-width="1.500">${rain}</g>`, 'rl-vista');
    }
    if (id === 'abyss') {
      const r = Engine.makeRng(153);
      let bub = '', kelp = '', coral = '', caust = '', mosaic = '';
      for (let i = 0; i < 80; i++) { const x = r() * 800, y = r() * 560, q = 1.5 + r() * r() * 9; bub += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${q.toFixed(1)}" opacity="${(0.25 + r() * 0.5).toFixed(2)}"/>`; }
      for (const [x, h, s] of [[20, 360, 1], [58, 280, -1], [96, 210, 1], [712, 230, -1], [748, 320, 1], [786, 390, -1]]) { let d = `M${x} 604`, l = ''; for (let i = 1; i <= 8; i++) { const y = 604 - h * i / 8, w = 14 * s * (i % 2 ? 1 : -1); d += `Q${x + w} ${(y + h / 16).toFixed(0)} ${x} ${y.toFixed(0)}`; l += `<path d="M${x} ${y.toFixed(0)}q${w * 2} -6 ${w * 2.6} -26q${-w * 2} 4 ${-w * 2.6} 26z"/>`; } kelp += `<path d="${d}" fill="none" stroke="#0f5a4a" stroke-width="5"/><g fill="${x % 4 ? '#15705a' : '#0f5a4a'}">${l}</g>`; }
      const fanCoral = (x, y, s, c) => { let q = ''; for (let i = -4; i <= 4; i++) q += `<path d="M0 0Q${i * 5} -34 ${i * 15} ${-74 + Math.abs(i) * 7}M${i * 7} ${-42 + Math.abs(i) * 2}q${i < 0 ? -10 : 10} -10 ${i < 0 ? -8 : 8} -24"/>`; return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round">${q}</g>`; };
      coral = fanCoral(150, 566, 1, '#e8577a') + fanCoral(238, 584, .7, '#ff9a5e') + fanCoral(640, 570, 1.05, '#ff7f66') + fanCoral(560, 588, .66, '#c65ad0') + fanCoral(690, 592, .7, '#ffc05e');
      const col = (x, y, h, w, cut) => `<path d="M${x - w} ${y}V${y - h}L${x - w * 0.4} ${y - h - cut}L${x + w * 0.2} ${y - h + 4}L${x + w} ${y - h - cut * 0.6}V${y}Z" fill="${url('p')}"/><path d="M${x - w * 0.55} ${y}V${y - h + 4}M${x - w * 0.1} ${y}V${y - h + 8}M${x + w * 0.4} ${y}V${y - h + 4}" stroke="#1d5f74" stroke-width="3" opacity=".6"/><path d="M${x - w - 8} ${y}h${w * 2 + 16}v-13h${-w * 2 - 16}z" fill="#a9d6d0"/>`;
      const cap = (x, y, w) => `<path d="M${x - w} ${y}h${w * 2}v-10h${-w * 2}zM${x - w - 10} ${y - 10}h${w * 2 + 20}l5 -14h${-w * 2 - 30}z" fill="#b5ded6"/>`;
      const jelly = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><circle r="78" fill="${url(c)}"/><path d="M-32 6C-36 -34 -14 -46 0 -46S36 -34 32 6Q24 0 16 6Q8 0 0 6Q-8 0 -16 6Q-24 0 -32 6Z" fill="${c === 'j' ? '#ffb3e6' : '#a8fff0'}" opacity=".85"/><path d="M-18 -6C-20 -26 -8 -34 0 -34" stroke="#fff" stroke-width="3" fill="none" opacity=".7"/><path d="M-22 8q-8 22 0 40t-4 36M-8 8q8 24 0 46t4 36M8 8q-8 22 0 42t-3 34M22 8q8 20 0 38t5 32" fill="none" stroke="${c === 'j' ? '#ff9ade' : '#7dffe6'}" stroke-width="2.600" opacity=".8"/></g>`;
      for (let i = 0; i < 16; i++) { const x = i * 52 - 10; caust += `<path d="M${x} ${(496 + (i % 3) * 22).toFixed(0)}q24 -14 48 0q-8 18 -30 16q-22 0 -18 -16z"/>`; }
      for (let i = 0; i < 24; i++) { const a = i * 15 * Math.PI / 180; mosaic += `<path transform="translate(${(400 + Math.cos(a) * 152).toFixed(0)} ${(560 + Math.sin(a) * 27).toFixed(0)})" d="M-7 0q7 -9 14 0q-7 5 -14 0z" fill="${['#ff8f7a', '#f6e3b8', '#2fb5ae'][i % 3]}"/>`; }
      const ray = (x, w, t, o) => `<path d="M${x} -10h${w}l${t + w * 1.6} 560h${-w * 3.4}z" fill="${url('r')}" opacity="${o}"/>`;
      const fishes = (x, y, s) => Array.from({ length: 11 }, (_, i) => `<path transform="translate(${(x + (i % 4) * 26 * s + (i > 5 ? 12 : 0)).toFixed(0)} ${(y + Math.floor(i / 4) * 15 * s + (i % 3) * 5).toFixed(0)}) scale(${s})" d="M-10 0Q0 -7 9 0L15 -5V5L9 0Q0 7 -10 0Z"/>`).join('');
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#5fe0dc'], [.14, '#1f9fb8'], [.45, '#0c4f86'], [.8, '#0a2a5c'], [1, '#0c2348']])}${g('p', [[0, '#cdeee4'], [.4, '#6fb2b8'], [1, '#1f5c78']])}${g('q', [[0, '#2f7f9c'], [1, '#123f68']])}${g('t', [[0, '#ffe9a6'], [.4, '#d9983a'], [1, '#6a4a2c']])}${g('r', [[0, '#d6fff4', .7], [.6, '#8ff0ea', .16], [1, '#8ff0ea', 0]])}${g('d', [[0, '#e6dcb4'], [.5, '#7fa8a0'], [1, '#2a5670']])}
        ${rg('g', [[0, '#eafff6', .95], [.35, '#7df0e6', .45], [1, '#7df0e6', 0]])}${rg('j', [[0, '#ff9ade', .6], [1, '#ff9ade', 0]])}${rg('k', [[0, '#7dffe6', .55], [1, '#7dffe6', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><ellipse cx="400" cy="0" rx="380" ry="210" fill="${url('g')}"/>${ray(330, 40, 60, .9)}${ray(210, 30, -120, .6)}${ray(480, 34, 160, .7)}${ray(90, 22, -140, .4)}${ray(620, 24, 190, .45)}
        <g class="rl-v1"><path d="M520 214C560 176 640 166 706 186C736 170 758 150 786 154C778 172 772 180 776 194C782 208 790 216 794 230C768 230 750 214 730 206C690 238 640 252 590 246L574 270L566 244C546 238 530 228 520 214Z" fill="#0b3f74" opacity=".85"/><path d="M526 220C560 236 610 240 660 228" stroke="#3f8fb8" stroke-width="2.500" fill="none" opacity=".6"/><g fill="#9fe8e0" opacity=".7">${fishes(96, 226, .9)}${fishes(600, 330, .7)}</g></g>
        <g class="rl-v2"><path d="M0 520V396H36V356H76V330H112V372H156V410H214V380H250V440H300V520ZM500 520V430H548V376H588V400H640V350H676V322H716V362H760V392H800V520Z" fill="${url('q')}"/><path d="M548 376L568 352L588 376ZM76 330L94 306L112 330Z" fill="#2f7f9c"/></g>
        <path d="M0 512C160 494 280 500 400 502S660 494 800 510V600H0Z" fill="${url('d')}"/><g fill="none" stroke="#eafff0" stroke-width="2.500" opacity=".4">${caust}</g>
        ${col(196, 536, 246, 25, 20)}${col(604, 536, 246, 25, -4)}${cap(604, 292, 29)}${col(284, 520, 170, 18, 16)}${col(516, 520, 212, 18, 0)}${cap(516, 310, 21)}
        <g><ellipse cx="400" cy="560" rx="176" ry="34" fill="#c9bf98" opacity=".55"/>${mosaic}<path d="M340 552L350 506H450L460 552ZM330 562h140v-14H330z" fill="${url('p')}"/><path d="M392 512V196H408V512Z" fill="${url('t')}"/><path d="M400 62L418 106L409 104V204H391V104L382 106ZM330 96L346 142L338 140C338 182 360 196 392 198V216C346 214 320 188 320 140L312 142ZM470 96L488 142L480 140C480 188 454 214 408 216V198C440 196 462 182 462 140L454 142Z" fill="${url('t')}"/><path d="M400 62L418 106L409 104V204H403Z" fill="#7a5226" opacity=".5"/><path d="M380 222h40v14h-40zM384 300h32v8h-32zM384 420h32v8h-32z" fill="#ffe9a6"/><circle cx="400" cy="208" r="13" fill="#7dfff0" stroke="#ffe9a6" stroke-width="3"/></g>
        <g class="rl-v3">${jelly(252, 170, .95, 'j')}${jelly(560, 126, .7, 'k')}${jelly(690, 420, .6, 'j')}${jelly(122, 372, .55, 'k')}${coral}${kelp}</g><g fill="none" stroke="#e6fffb" stroke-width="1.600">${bub}</g>`, 'rl-vista');
    }
    if (id === 'delta') {
      const r = Engine.makeRng(164);
      let glint = '', pads = '', leaf = '';
      for (let i = 0; i < 70; i++) { const y = 372 + r() * 216, k = (y - 360) / 230, x = 400 + (r() - 0.5) * (300 + k * 620); glint += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}h${(12 + r() * 60 * k + 8).toFixed(0)}" stroke-width="${(1 + k * 2.4).toFixed(1)}" opacity="${(0.25 + r() * 0.5).toFixed(2)}"/>`; }
      const karst = (x, y, w, h, f, o) => `<path transform="translate(${x} ${y})" d="M${-w} 0C${-w * 0.96} ${-h * 0.5} ${-w * 0.8} ${-h * 0.86} ${-w * 0.36} ${-h * 0.95}Q0 ${-h * 1.08} ${w * 0.34} ${-h * 0.92}C${w * 0.78} ${-h * 0.74} ${w * 0.9} ${-h * 0.4} ${w} 0Z" fill="${f}" opacity="${o || 1}"/>`;
      const lotus = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 4C-30 2 -44 -14 -48 -26C-32 -26 -18 -20 -10 -10ZM0 4C30 2 44 -14 48 -26C32 -26 18 -20 10 -10Z" fill="#d85a8c"/><path d="M0 4C-22 -4 -30 -24 -28 -42C-14 -36 -4 -22 0 4ZM0 4C22 -4 30 -24 28 -42C14 -36 4 -22 0 4Z" fill="#f08cb0"/><path d="M0 4C-14 -14 -12 -38 0 -54C12 -38 14 -14 0 4Z" fill="#ffd0de"/></g>`;
      const pad = (x, y, w) => `<path d="M${x} ${y}m${-w} 0a${w} ${w * 0.26} 0 1 0 ${w * 2} 0a${w} ${w * 0.26} 0 0 0 ${-w * 0.7} ${-w * 0.24}l${-w * 0.3} ${w * 0.2}l${-w * 0.24} ${-w * 0.22}a${w} ${w * 0.26} 0 0 0 ${-w * 0.76} ${w * 0.26}z" fill="#2f8a62"/><path d="M${x - w * 0.8} ${y}h${w * 1.5}M${x} ${y}l${-w * 0.5} ${w * 0.2}M${x} ${y}l${w * 0.5} ${w * 0.2}" stroke="#8fd49a" stroke-width="1.600" opacity=".6"/>`;
      for (const [x, y, w] of [[70, 566, 66], [182, 588, 50], [650, 572, 58], [752, 548, 62], [560, 594, 40], [276, 598, 34]]) pads += pad(x, y, w);
      const lantern = (x, y, s, c, d) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cy="34" r="66" fill="${url('w')}"/><path d="M0 -16V0" stroke="#4a2414" stroke-width="3"/><path d="M-12 0H12L30 22Q36 34 30 46L12 68H-12L-30 46Q-36 34 -30 22Z" fill="${c}"/><path d="M-4 0Q-16 34 -4 68M4 0Q16 34 4 68M-30 22H30M-30 46H30" stroke="${d}" stroke-width="2" fill="none" opacity=".75"/><path d="M-13 -4H13V3H-13ZM-13 65H13V72H-13Z" fill="#c8902e"/><path d="M0 72V100M-5 74V94M5 74V94" stroke="#e8b04a" stroke-width="2.500"/></g>`;
      const house = (x, y, s, f) => `<g transform="translate(${x} ${y}) scale(${f ? -s : s} ${s})"><path d="M-74 -2V76M-34 -2V86M10 -2V88M58 -2V78" stroke="#4a2a1a" stroke-width="7"/><path d="M-96 -8H92V6H-96Z" fill="#7a4a28"/><path d="M-70 -8V-66H64V-8Z" fill="#a8683a"/><path d="M-70 -46H64M-70 -28H64" stroke="#7a4424" stroke-width="3" opacity=".7"/><path d="M-16 -8V-52H14V-8Z" fill="#ffd98a"/><path d="M-56 -26V-50H-32V-26ZM30 -26V-50H52V-26Z" fill="#ffcf74"/><path d="M-94 -58C-60 -72 -34 -96 -22 -122L-8 -130L6 -122C20 -96 50 -72 88 -58L78 -52H-86Z" fill="#6a2f22"/><path d="M-94 -58C-60 -72 -34 -96 -22 -122L-8 -130L-6 -110C-20 -90 -50 -66 -86 -52Z" fill="#97482e"/></g>`;
      const fruit = [[-60, '#f0a23a'], [-46, '#e2553c'], [-33, '#f4cf4a'], [-20, '#8cc04a'], [-7, '#f0a23a'], [8, '#e8577a'], [22, '#f4cf4a'], [36, '#e2553c'], [-52, '#ffd25a', 1], [-38, '#f0a23a', 1], [-14, '#e8577a', 1], [0, '#f4cf4a', 1], [28, '#8cc04a', 1], [-24, '#f0a23a', 2]].map(([x, c, l]) => `<circle cx="${x}" cy="${-20 - (l || 0) * 11}" r="9" fill="${c}"/>`).join('');
      for (let i = 0; i < 7; i++) leaf += `<path transform="rotate(${-62 + i * 21})" d="M0 0Q14 -70 0 -150Q-14 -70 0 0Z"/>`;
      const heron = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-6 0V-56M8 0V-54" stroke="#6a4a3a" stroke-width="3"/><path d="M-34 -58C-20 -86 6 -88 20 -76C28 -92 14 -104 20 -122C24 -134 38 -136 44 -128L72 -122L44 -118C36 -104 44 -90 34 -72C22 -50 -8 -48 -34 -58Z" fill="#fffaf0"/><path d="M-34 -58C-18 -70 2 -72 16 -64C2 -54 -16 -52 -34 -58Z" fill="#b8c4cc"/><path d="M26 -130L4 -134L24 -124Z" fill="#33414e"/></g>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#4f9aa8'], [.3, '#a9cfb4'], [.56, '#ffdf9a'], [.7, '#ffc276'], [1, '#ffb05c']])}${g('v', [[0, '#ffd894'], [.25, '#8fc09a'], [.6, '#3f8f7a'], [1, '#175a55']])}${g('k', [[0, '#6fa88c'], [1, '#c8d8a0']])}${g('t', [[0, '#a8c860'], [1, '#4f9458']])}${g('b', [[0, '#8a4a26'], [1, '#4a2216']])}${g('l', [[0, '#ff8f6a'], [.5, '#ffcf7a'], [1, '#e85a5a']])}
        ${rg('g', [[0, '#fffbe0', 1], [.3, '#ffe9a8', .6], [1, '#ffd890', 0]])}${rg('w', [[0, '#ffe9a0', .75], [1, '#ffc870', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="400" cy="262" r="300" fill="${url('g')}"/><circle cx="400" cy="276" r="62" fill="#fffbe6"/>
        <g class="rl-v1">${karst(120, 384, 66, 226, url('k'), .75)}${karst(226, 384, 50, 160, url('k'), .85)}${karst(296, 384, 40, 236, url('k'), .8)}${karst(520, 384, 46, 252, url('k'), .8)}${karst(600, 384, 56, 170, url('k'), .85)}${karst(706, 384, 70, 244, url('k'), .75)}<rect y="318" width="800" height="70" fill="#fff0c0" opacity=".35"/></g>
        <path d="M0 384C40 340 120 336 190 356L300 384ZM800 384C760 336 690 334 610 352L500 384Z" fill="${url('t')}"/><path d="M10 372Q100 338 220 366M30 380Q120 352 250 376M790 370Q700 336 580 366M770 380Q680 352 550 376" stroke="#e6f0a0" stroke-width="3" fill="none" opacity=".7"/>
        <rect y="382" width="800" height="218" fill="${url('v')}"/><path d="M340 384H460L520 600H280Z" fill="#ffeab0" opacity=".45"/><g stroke="#fff6d0" fill="none">${glint}</g>
        <g class="rl-v2">${house(110, 396, .95)}${house(690, 396, .95, 1)}<path d="M0 470H86M714 470H800" stroke="#7a4a28" stroke-width="9"/><path d="M20 470V520M64 470V524M736 470V524M780 470V520" stroke="#4a2a1a" stroke-width="6"/>
        <path d="M-10 84Q190 176 400 74Q610 176 810 84" stroke="#5a2f1c" stroke-width="3" fill="none"/>${lantern(96, 138, .62, '#f08cb0', '#a83a62')}${lantern(206, 152, .7, '#ffd25a', '#b8742a')}${lantern(302, 134, .6, '#f0704a', '#a8341e')}${lantern(498, 134, .6, '#7fc8a0', '#2f7a5a')}${lantern(594, 152, .7, '#f08cb0', '#a83a62')}${lantern(704, 138, .62, '#ffd25a', '#b8742a')}</g>
        ${lantern(400, 96, 1.75, url('l'), '#a8341e')}<g transform="translate(400 166) scale(.72)">${lotus(0, 14, 1)}</g>
        <g transform="translate(400 470)"><ellipse cy="24" rx="190" ry="14" fill="#0f4a46" opacity=".5"/><path d="M-206 -34C-176 -8 -120 0 0 0S176 -8 214 -48C202 6 150 30 0 30S-170 14 -206 -34Z" fill="${url('b')}"/><path d="M-206 -34C-176 -8 -120 0 0 0S176 -8 214 -48" stroke="#f0c050" stroke-width="5" fill="none"/>${fruit}<path d="M-78 -4H52L44 8H-70Z" fill="#6a3a1e"/>${lotus(118, -12, .5)}${lotus(-118, -8, .46)}
        <path d="M66 -6L70 -58Q82 -76 94 -58L100 -6Z" fill="#2f7a8a"/><circle cx="82" cy="-76" r="11" fill="#c88a5a"/><path d="M52 -76Q82 -112 112 -76Q82 -70 52 -76Z" fill="#f0d890"/><path d="M82 -99Q100 -92 112 -76Q96 -73 82 -73Z" fill="#c8a050"/><path d="M94 -50L128 -34M136 -130L122 40" stroke="#c88a5a" stroke-width="6" stroke-linecap="round"/><path d="M138 -140L120 44" stroke="#7a5a2a" stroke-width="4"/></g>
        <g class="rl-v3">${pads}${lotus(120, 566, .9)}${lotus(700, 556, .95)}${lotus(236, 590, .55)}${heron(604, 566, .82)}<g transform="translate(-6 470) rotate(38)" fill="#1f6a4c">${leaf}</g><g transform="translate(806 470) rotate(-38)" fill="#1f6a4c">${leaf}</g></g>`, 'rl-vista');
    }
    if (id === 'canyon') {
      const r = Engine.makeRng(175);
      let sage = '', strata = '';
      for (let i = 0; i < 150; i++) { const x = r() * 800, d = Math.abs(x - 400) / 400, y = 604 - r() * (16 + d * 60), w = 7 + r() * 12; sage += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}q${(-w).toFixed(0)} ${(-w * 0.8).toFixed(0)} ${(-w * 0.9).toFixed(0)} ${(-w * 1.6).toFixed(0)}q${(w * 0.8).toFixed(0)} ${(w * 0.3).toFixed(0)} ${(w * 0.9).toFixed(0)} ${(-w * 0.4).toFixed(0)}q${(w * 0.5).toFixed(0)} ${(w * 0.4).toFixed(0)} ${(w * 0.9).toFixed(0)} ${(-w * 0.1).toFixed(0)}q0 ${(w * 1.2).toFixed(0)} ${(-w * 0.9).toFixed(0)} ${(w * 2.1).toFixed(0)}z" fill="${['#6f9a86', '#4c7a6c', '#9ab890'][i % 3]}"/>`; }
      const bands = (x0, x1, y0, n, dy, o) => { let q = ''; for (let i = 0; i < n; i++) { const y = y0 + i * dy; q += `<path d="M${x0} ${y}Q${(x0 + x1) / 2} ${(y + (r() - 0.5) * 14).toFixed(0)} ${x1} ${y}" stroke="${['#8f2f1c', '#f0a05c', '#b8452a', '#ffc88a'][i % 4]}" stroke-width="${(2 + r() * 5).toFixed(1)}" opacity="${o || 0.55}" fill="none"/>`; } return q; };
      const mesa = (x, y, w, h, f) => `<path d="M${x - w} ${y}L${x - w * 0.8} ${y - h * 0.5}L${x - w * 0.66} ${y - h * 0.54}L${x - w * 0.6} ${y - h}H${x + w * 0.56}L${x + w * 0.64} ${y - h * 0.5}L${x + w * 0.8} ${y - h * 0.46}L${x + w} ${y}Z" fill="${f}"/><path d="M${x + w * 0.2} ${y - h}H${x + w * 0.56}L${x + w * 0.64} ${y - h * 0.5}L${x + w * 0.8} ${y - h * 0.46}L${x + w} ${y}H${x + w * 0.36}Z" fill="#5a1c22" opacity=".35"/><path d="M${x - w * 0.62} ${y - h * 0.8}H${x + w * 0.58}M${x - w * 0.7} ${y - h * 0.56}H${x + w * 0.6}M${x - w * 0.84} ${y - h * 0.3}H${x + w * 0.86}" stroke="#ffc08a" stroke-width="3" opacity=".45"/>`;
      const cactus = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-13 0V-150Q0 -170 13 -150V0ZM-13 -58H-36Q-46 -58 -46 -70V-104Q-37 -116 -28 -104V-78H-13ZM13 -76H34Q44 -76 44 -88V-128Q35 -140 26 -128V-96H13Z" fill="#2f7a5c"/><path d="M-5 -4V-152M4 -4V-152M-38 -66V-104M36 -84V-126" stroke="#8fd0a0" stroke-width="2" opacity=".6"/><path d="M0 -162l5 -9 5 8zM35 -133l5 -8 4 8z" fill="#ff7aa0"/></g>`;
      const adobe = (x, y, w, h, l) => `<path d="M${x} ${y}V${y - h}H${x + w}V${y}Z" fill="#d88a54"/><path d="M${x + w * 0.7} ${y}V${y - h}H${x + w}V${y}Z" fill="#8a4028" opacity=".55"/><path d="M${x - 3} ${y - h}h${w + 6}v-6h${-w - 6}z" fill="#f0b078"/><path d="M${x + w * 0.2} ${y - h * 0.3}v${-h * 0.36}h${w * 0.18}v${h * 0.36}z" fill="#3a1418"/>${l ? `<path d="M${x + w * 0.5} ${y}l6 ${-h - 16}M${x + w * 0.5 + 13} ${y}l6 ${-h - 16}" stroke="#f0d0a0" stroke-width="3"/><path d="${Array.from({ length: 5 }, (_, i) => `M${x + w * 0.5 + 1 + i * 1.2} ${y - 7 - i * h * 0.2}h14`).join('')}" stroke="#f0d0a0" stroke-width="2.500"/>` : `<path d="M${x + w * 0.52} ${y}v${-h * 0.55}h${w * 0.2}v${h * 0.55}z" fill="#2fb0a8"/>`}`;
      strata = bands(228, 572, 96, 24, 20);
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#1f3f5e'], [.26, '#2f8a98'], [.52, '#6fd0c4'], [.72, '#ffe0a0'], [1, '#ffb468']])}${g('m', [[0, '#e8774a'], [.5, '#c04a30'], [1, '#8a2a28']])}${g('n', [[0, '#f29a62'], [1, '#c0563a']])}${g('a', [[0, '#ff9c5a'], [.3, '#e0603a'], [.7, '#b03c2c'], [1, '#742028']])}${g('f', [[0, '#f0a060'], [.4, '#c45a38'], [1, '#5a1e24']])}${g('c', [[0, '#1c2a44'], [.6, '#3f5270'], [1, '#8a94a0']])}
        ${rg('g', [[0, '#fff6d0', .95], [.4, '#ffe0a0', .45], [1, '#ffd090', 0]])}${rg('z', [[0, '#e8fff8', .9], [.4, '#8ff0e4', .4], [1, '#8ff0e4', 0]])}<clipPath id="${url('q').slice(5, -1)}"><path d="M214 560C222 380 212 250 246 160C274 92 340 74 402 76C470 72 530 96 556 164C588 252 578 380 588 560H486C484 450 492 330 466 266C448 224 424 210 398 212C366 210 344 230 330 272C308 340 314 450 312 560Z"/></clipPath></defs>
        <rect width="800" height="600" fill="${url('s')}"/><circle cx="650" cy="300" r="220" fill="${url('g')}"/><circle cx="652" cy="318" r="34" fill="#fff8dc"/>
        <path d="M0 0H800V74Q740 120 660 92Q600 140 510 104Q430 150 330 108Q250 148 160 104Q80 134 0 92Z" fill="${url('c')}"/><path d="M0 60Q120 96 230 70T470 76T800 52" stroke="#a8b8c4" stroke-width="5" fill="none" opacity=".35"/>
        <g class="rl-v1">${mesa(130, 440, 150, 170, url('n'))}${mesa(690, 440, 130, 130, url('n'))}${mesa(400, 440, 86, 96, url('n'))}</g>
        <circle cx="400" cy="330" r="120" fill="${url('z')}"/><path d="M330 236Q352 214 400 216T470 240Q454 262 420 254Q396 270 372 254Q346 262 330 236Z" fill="#33445e"/><path d="M410 250L380 316L402 312L374 392L436 300L410 304L432 250Z" fill="#f4fffa"/><path d="M410 250L380 316L402 312L374 392" stroke="#7ff0e4" stroke-width="3" fill="none"/>
        <path d="M0 470C120 430 260 440 400 446S690 430 800 462V600H0Z" fill="${url('f')}"/>
        <path d="M214 560C222 380 212 250 246 160C274 92 340 74 402 76C470 72 530 96 556 164C588 252 578 380 588 560H486C484 450 492 330 466 266C448 224 424 210 398 212C366 210 344 230 330 272C308 340 314 450 312 560Z" fill="${url('a')}"/><g clip-path="${url('q')}">${strata}<path d="M330 272C308 340 314 450 312 560H286C292 440 288 330 316 256C334 214 366 196 400 196C430 196 456 208 474 252L466 266C448 224 424 210 398 212C366 210 344 230 330 272Z" fill="#4a141e" opacity=".5"/><path d="M540 140C590 250 566 400 590 560H548C552 400 556 260 520 150Z" fill="#4a141e" opacity=".35"/></g>
        <g class="rl-v2"><path d="M0 600V250C30 236 60 262 92 252C120 246 138 270 142 300L150 352C168 400 176 480 190 600Z" fill="${url('m')}"/><path d="M0 300Q70 286 146 312M0 352Q80 340 152 360M0 548Q90 530 186 556" stroke="#ffb880" stroke-width="5" opacity=".5" fill="none"/><path d="M10 500V400Q70 370 140 398V500Z" fill="#4a141e"/>${adobe(18, 500, 40, 58)}${adobe(56, 500, 46, 86, 1)}${adobe(100, 500, 38, 48)}</g>
        <g class="rl-v3"><path d="M620 600C640 520 680 500 800 486V600Z" fill="#7a2428"/>${cactus(700, 536, 1.05)}${cactus(618, 566, .6)}${cactus(232, 580, .7)}${sage}<g transform="translate(496 560)" fill="none" stroke="#e8c080" stroke-width="2.600"><circle r="24"/><path d="M-22 -8Q0 -30 20 -12T-14 18Q-26 -2 4 -22T18 14Q-4 26 -20 8"/></g></g>`, 'rl-vista');
    }
    if (id === 'astral') {
      const r = Engine.makeRng(186);
      let stars = '', milky = '', chart = '', tick = '';
      for (let i = 0; i < 190; i++) { const x = r() * 800, y = r() * 470, q = 0.7 + r() * r() * 2.4; stars += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${q.toFixed(1)}" opacity="${(0.35 + r() * 0.65).toFixed(2)}"/>`; }
      for (let i = 0; i < 240; i++) { const x = r() * 860 - 30, y = 330 - x * 0.36 + (r() + r() + r() - 1.5) * 90; milky += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(0.6 + r() * 1.5).toFixed(1)}" opacity="${(0.3 + r() * 0.5).toFixed(2)}"/>`; }
      for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, c = Math.cos(a), s = Math.sin(a); chart += `<path d="M${(400 + c * 170).toFixed(0)} ${(548 + s * 26).toFixed(0)}L${(400 + c * (i % 2 ? 188 : 200)).toFixed(0)} ${(548 + s * (i % 2 ? 29 : 31)).toFixed(0)}"/>`; }
      for (let i = 0; i < 48; i++) { const a = i * Math.PI / 24, c = Math.cos(a), s = Math.sin(a), q = i % 4 ? 118 : 112; tick += `<path d="M${(c * q).toFixed(1)} ${(s * q).toFixed(1)}L${(c * 124).toFixed(1)} ${(s * 124).toFixed(1)}"/>`; }
      const cons = p => `<path d="M${p.map(q => q.join(' ')).join('L')}" fill="none" stroke="#a8d8ff" stroke-width="1.800" opacity=".7"/>` + p.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="9" fill="${url('t')}"/><circle cx="${x}" cy="${y}" r="${i % 2 ? 2.6 : 3.6}" fill="#fff"/>`).join('');
      const isle = (x, y, s, top) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-96 0H96L70 26L40 34L22 66L0 92L-18 60L-44 38L-74 24Z" fill="${url('r')}"/><path d="M-104 -12H104V2H-104Z" fill="#e8e4f8"/><path d="M-104 -2H104V4H-104Z" fill="#d8a848"/>${top}</g>`;
      const cols = [-70, -36, 36, 70].map(x => `<path d="M${x - 7} -12V-92H${x + 7}V-12Z" fill="${url('p')}"/><path d="M${x - 11} -92h22v-8h-22z" fill="#f0d08a"/>`).join('');
      const dome = `${cols}<path d="M-88 -100H88V-112H-88Z" fill="#e8e4f8"/><path d="M-60 -112Q-56 -168 0 -174Q56 -168 60 -112Z" fill="#4a4aa8"/><path d="M0 -174Q56 -168 60 -112H26Q30 -154 0 -174Z" fill="#23235e"/><path d="M-60 -112Q-56 -168 0 -174Q56 -168 60 -112M0 -174V-112M-28 -164Q-34 -140 -32 -112M28 -164Q34 -140 32 -112M0 -174V-196" stroke="#f0c866" stroke-width="3" fill="none"/><path d="M0 -206l3 8 8 2-8 3-3 8-3-8-8-3 8-2z" fill="#fff0b8"/>`;
      const scope = `<path d="M-30 -12L-4 -62L22 -12M-4 -62V-12" stroke="#c89a44" stroke-width="7" fill="none"/><g transform="translate(-4 -70) rotate(-36)"><path d="M-62 -11H10V11H-62Z" fill="#a87a34"/><path d="M10 -15H66V15H10Z" fill="#e0b458"/><path d="M66 -20H78V20H66Z" fill="#fff0b8"/><path d="M-72 -7H-62V7H-72ZM6 -17H14V17H6Z" fill="#fff0b8"/></g>`;
      const ringed = `<g transform="translate(640 420) rotate(-16)"><path d="M-150 0A150 34 0 0 1 150 0" fill="none" stroke="#e8c8f0" stroke-width="15" opacity=".55"/><circle r="76" fill="${url('o')}"/><path d="M-72 -22Q0 -8 72 -22M-76 6Q0 22 76 6M-66 36Q0 50 66 36" stroke="#fff" stroke-width="7" opacity=".2" fill="none"/><path d="M-150 0A150 34 0 0 0 150 0" fill="none" stroke="#f4dcff" stroke-width="15" opacity=".9"/><path d="M-128 0A128 27 0 0 0 128 0" fill="none" stroke="#a878d0" stroke-width="4"/></g>`;
      const shoot = (x, y, s) => `<g transform="translate(${x} ${y}) rotate(152) scale(${s})"><path d="M0 -2.500L150 0L0 2.500Z" fill="#dff0ff" opacity=".8"/><circle r="4.500" fill="#fff"/></g>`;
      return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#0a0a2c'], [.4, '#1e1656'], [.72, '#44268a'], [1, '#7a3f9e']])}${g('f', [[0, '#3a2f78'], [.3, '#1a1644'], [1, '#080820']])}${g('r', [[0, '#8a80c0'], [1, '#2a2460']])}${g('p', [[0, '#ffffff'], [1, '#a8a0d8']])}${g('b', [[0, '#fff2bc'], [.45, '#e0ac48'], [1, '#8a5a24']])}${g('o', [[0, '#ffc0a0'], [.5, '#c86ab0'], [1, '#4a2a88']])}${g('y', [[0, '#a8f0ff', .9], [1, '#a8f0ff', .12]])}
        ${rg('g', [[0, '#ffe8c0', .8], [.3, '#b88cff', .45], [1, '#7a4ad0', 0]])}${rg('t', [[0, '#bfe4ff', .9], [1, '#bfe4ff', 0]])}${rg('k', [[0, '#ffffff', 1], [.3, '#a8f4ff', .85], [1, '#5fc8ff', 0]])}</defs>
        <rect width="800" height="600" fill="${url('s')}"/><g transform="rotate(-20 400 190)"><ellipse cx="400" cy="190" rx="620" ry="92" fill="#8a5ae0" opacity=".28"/><ellipse cx="400" cy="190" rx="560" ry="50" fill="#d8a8f0" opacity=".25"/><path d="M-160 196Q160 168 400 196T960 180Q700 214 400 208T-160 196Z" fill="#160e40" opacity=".5"/></g><g fill="#f0e4ff">${milky}</g><g fill="#fff">${stars}</g>
        <g class="rl-v1">${cons([[70, 150], [118, 96], [178, 118], [214, 62], [262, 88]])}${cons([[118, 96], [140, 184], [196, 214]])}${cons([[546, 70], [592, 116], [650, 92], [712, 132], [744, 78]])}${cons([[650, 92], [664, 180], [712, 132]])}${shoot(300, 60, 1)}${shoot(560, 214, .7)}${ringed}</g>
        <circle cx="400" cy="210" r="230" fill="${url('g')}"/>
        <g class="rl-v2"><path d="M196 398Q300 434 400 432T560 396" stroke="${url('y')}" stroke-width="13" fill="none"/><path d="M196 398Q300 434 400 432T560 396" stroke="#eaffff" stroke-width="2.500" fill="none"/>${isle(136, 402, 1, dome)}${isle(610, 392, .72, scope)}</g>
        <path d="M0 520Q200 486 400 484T800 520V600H0Z" fill="${url('f')}"/><g fill="none" stroke="#e8bc58" stroke-width="2.500"><ellipse cx="400" cy="548" rx="206" ry="32"/><ellipse cx="400" cy="548" rx="166" ry="25"/><path d="M234 548H566M400 516V580M262 536Q400 560 538 536M262 560Q400 536 538 560" opacity=".55"/>${chart}</g>
        <g><path d="M340 552L356 528H444L460 552ZM372 528L384 440H416L428 528Z" fill="${url('b')}"/><path d="M364 520h72M378 478h44" stroke="#6a4218" stroke-width="3"/><path d="M286 226Q290 380 400 388T514 226" fill="none" stroke="${url('b')}" stroke-width="13"/><path d="M386 380h28l10 64h-48z" fill="${url('b')}"/></g>
        <g transform="translate(400 226)"><circle r="150" fill="${url('k')}" opacity=".4"/><g fill="none" stroke="${url('b')}"><circle r="121" stroke-width="11"/><ellipse rx="121" ry="38" transform="rotate(-23)" stroke-width="9"/><ellipse rx="121" ry="42" transform="rotate(38)" stroke-width="7"/><ellipse rx="44" ry="121" stroke-width="8"/><ellipse rx="86" ry="121" stroke-width="4"/></g><g stroke="#6a4218" stroke-width="2">${tick}</g><path d="M-64 104L64 -104" stroke="#fff0b8" stroke-width="4"/><path d="M58 -116L74 -110L66 -96Z" fill="#fff0b8"/><circle r="58" fill="${url('k')}"/><path d="M0 -44L9 -9L44 0L9 9L0 44L-9 9L-44 0L-9 -9Z" fill="#fff"/></g>`, 'rl-vista');
    }
    return svgEl('0 0 800 600', `<defs>${g('s', [[0, '#160c1c'], [.35, '#5a2a2c'], [.68, '#d07a3c'], [.85, '#f5c679'], [1, '#f8dca0']])}${g('a', [[0, '#e0a35a'], [1, '#8a4f28']])}${g('d', [[0, '#8f5227'], [1, '#4a2714']])}${g('e', [[0, '#4a2614'], [1, '#160b08']])}
      ${rg('g', [[0, '#fff4cf', 1], [.2, '#ffd98a', .7], [1, '#ff9a4a', 0]])}</defs>
      <rect width="800" height="600" fill="${url('s')}"/><circle cx="470" cy="352" r="270" fill="${url('g')}"/><circle cx="470" cy="352" r="42" fill="#ffd98c"/>
      <g class="rl-v1"><path d="M170 430L330 220L490 430Z" fill="${url('a')}"/><path d="M330 220L490 430H372Z" fill="#6d3b20" opacity=".75"/><path d="M470 430L570 300L670 430Z" fill="#c98a4b"/><path d="M570 300L670 430H598Z" fill="#6d3b20" opacity=".7"/><path d="M60 430L130 340L200 430Z" fill="#b87840"/></g>
      <g class="rl-v2"><path d="M0 430C120 395 220 430 340 418C470 404 600 440 800 402V600H0Z" fill="${url('d')}"/><path d="M0 500C160 450 300 500 430 480C580 458 680 500 800 470V600H0Z" fill="#5b2f18"/>
      <path d="M430 480C400 500 380 520 372 560C330 520 250 500 160 482C250 490 340 492 430 480Z" fill="#8f5227" opacity=".55"/></g>
      <g class="rl-v3" fill="${url('e')}"><path d="M0 0H110V24H96V600H0ZM800 0H690V24H704V600H800Z"/><path d="M0 24H122V40H0ZM800 24H678V40H800ZM0 560H118V600H0ZM800 560H682V600H800Z"/>
      <path d="M0 600V572C180 540 300 590 470 566C620 548 700 580 800 562V600Z"/></g>
      <g fill="none" stroke="#c98f4a" stroke-opacity=".28" stroke-width="2"><path d="M22 80V540M74 80V540M726 80V540M778 80V540"/><path d="M34 110h28M34 150c10-14 18-14 28 0M34 190h28v20H34zM48 236v40M36 250h24M34 310c10 14 18 14 28 0M48 340l14 24H34zM34 400h28M738 110h28M738 150c10-14 18-14 28 0M738 190h28v20h-28zM752 236v40M740 250h24M738 310c10 14 18 14 28 0M752 340l14 24h-28zM738 400h28"/></g>`, 'rl-vista');
  }

  // The hairline rule with a diamond that sits under every heading.
  const rule = cls => svgEl('0 0 240 12', '<path d="M2 6H104M136 6H238" stroke="currentColor" stroke-width="1"/><path d="M120 1l5 5-5 5-5-5zM110 4l2 2-2 2-2-2zM130 4l2 2-2 2-2-2z" fill="currentColor"/>', 'rl-rule' + (cls ? ' ' + cls : ''));
  const compassRose = () => svgEl('-60 -60 120 120', `<circle r="54" fill="none" stroke="currentColor" stroke-width=".8"/><circle r="46" fill="none" stroke="currentColor" stroke-width=".5" stroke-dasharray="2 3"/>
    <path d="${star(0, 0, 46, 16, 7, 0)}" fill="none" stroke="currentColor" stroke-width=".35" opacity=".6"/>
    <path d="M0 -52L7 -7L0 0L-7 -7ZM52 0L7 7L0 0L7 -7ZM0 52L-7 7L0 0L7 7ZM-52 0L-7 -7L0 0L-7 7Z" fill="currentColor" opacity=".55"/><path d="M0 -52L7 -7L0 0ZM52 0L7 7L0 0ZM0 52L-7 7L0 0ZM-52 0L-7 -7L0 0Z" fill="currentColor"/>`, 'rl-rose');

  /* ================================================================
     3. SHELL — save, stage layers, scopes, wrappers around the other modules
     ================================================================ */
  const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NO_ZH = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八'];
  let speed = 1;            // __relicTest.fast() shortens every wait
  let save = null;
  let el = {};              // stage layers
  let screen = '';          // current screen name
  let shown = false;        // zone visible
  let artTried = false;
  let battle = null;        // live battle view, see section 5
  let selRegion = -1;       // -1 = the furthest region that is open
  let artOff = false;       // the 3D module is fine but has no such region

  /* ----- save ----- */
  const clampInt = (v, a, b, d) => (Number.isFinite(Number(v)) ? Math.min(b, Math.max(a, Math.floor(Number(v)))) : d);
  const strList = (a, ok) => (Array.isArray(a) ? [...new Set(a.filter(x => typeof x === 'string' && ok(x)))] : []);
  function blankSave() {
    return { v: 1, runs: 0, wins: 0, unlocked: 1, heat: {}, mastery: {}, seenCards: [], seenRelics: [], puz: {}, tut: {}, run: null };
  }
  function cleanPend(p) {
    if (!p || typeof p !== 'object') return null;
    const card = id => !!cardDef(id), relic = id => !!relicDef(id);
    if (p.t === 'camp') return { t: 'camp' };
    if (p.t === 'shop') {
      const list = (a, ok) => (Array.isArray(a) ? a.filter(x => x && ok(x.id)).slice(0, 6)
        .map(x => ({ id: x.id, price: clampInt(x.price, 0, 999, 50), sold: !!x.sold })) : []);
      return { t: 'shop', cards: list(p.cards, card), relics: list(p.relics, relic), removed: !!p.removed };
    }
    if (p.t === 'reward') {
      return { t: 'reward', from: ['battle', 'elite', 'puzzle', 'treasure'].includes(p.from) ? p.from : 'battle',
        gold: clampInt(p.gold, 0, 999, 0), gems: clampInt(p.gems, 0, 99, 0), xp: clampInt(p.xp, 0, 999, 0),
        stars: clampInt(p.stars, 0, 3, 0), relic: relic(p.relic) ? p.relic : null,
        pickRelic: relic(p.pickRelic) ? p.pickRelic : null, cards: strList(p.cards, card).slice(0, 5) };
    }
    return null;
  }
  function cleanRun(r) {
    if (!r || typeof r !== 'object') return null;
    const region = regionDef(r.region);
    if (!region || region.no > save.unlocked) return null;
    const seed = clampInt(r.seed, 0, 4294967295, 0);
    const path = Array.isArray(r.path) ? r.path.map(x => clampInt(x, 0, 9, 0)) : [];
    if (!Engine.pathValid(Engine.makeMap(seed, region.id), path)) return null;
    const deck = Array.isArray(r.deck) ? r.deck.filter(c => c && cardDef(c.id)).slice(0, 80).map(c => ({ id: c.id, up: !!c.up })) : [];
    if (!deck.some(c => cardDef(c.id).kind === 'attack')) return null;
    const max = clampInt(r.max, 10, 999, HERO_HP); // far above any kit: a cap within reach would cost life on every reload
    const st = r.stat || {};
    return { region: region.id, heat: clampInt(r.heat, 0, 3, 0), seed, path, max, hp: clampInt(r.hp, 1, max, max),
      gold: clampInt(r.gold, 0, 9999, 0), deck, relics: strList(r.relics, id => !!relicDef(id)), pend: cleanPend(r.pend),
      miss: strList(r.miss, id => !!cardDef(id)), newMaster: strList(r.newMaster, id => !!cardDef(id)),
      stat: { right: clampInt(st.right, 0, 9999, 0), wrong: clampInt(st.wrong, 0, 9999, 0), foes: clampInt(st.foes, 0, 999, 0),
        xp: clampInt(st.xp, 0, 99999, 0), gems: clampInt(st.gems, 0, 9999, 0) } };
  }
  function loadSave() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* corrupt → fresh */ }
    save = blankSave();
    save.tut.seenIntro = {};
    if (!raw || typeof raw !== 'object') return;
    const n = Math.max(1, REGIONS().length);
    save.runs = clampInt(raw.runs, 0, 1e6, 0);
    save.wins = clampInt(raw.wins, 0, 1e6, 0);
    save.unlocked = clampInt(raw.unlocked, 1, n, 1);
    REGIONS().forEach(r => { const h = raw.heat && clampInt(raw.heat[r.id], 0, 4, 0); if (h) save.heat[r.id] = h; });
    // A guardian beaten when it was still the last one opens the region added since.
    REGIONS().forEach(r => { if (save.heat[r.id] && r.no === save.unlocked && r.no < n) save.unlocked = r.no + 1; });
    Object.keys(raw.mastery || {}).forEach(id => { if (cardDef(id)) save.mastery[id] = clampInt(raw.mastery[id], 0, MASTER_AT, 0); });
    save.seenCards = strList(raw.seenCards, id => !!cardDef(id));
    save.seenRelics = strList(raw.seenRelics, id => !!relicDef(id));
    Object.keys(raw.puz || {}).slice(0, 40).forEach(k => {
      const p = raw.puz[k];
      if (/^[a-z]{3,12}$/.test(k) && p) save.puz[k] = { n: clampInt(p.n, 0, 1e6, 0), stars3: clampInt(p.stars3, 0, 1e6, 0), last: clampInt(p.last, 0, 1e9, 0) };
    });
    const t = raw.tut || {};
    ['seenOpening', 'c1', 'c2', 'c3'].forEach(k => { if (t[k]) save.tut[k] = true; });
    REGIONS().forEach(r => { if (t.seenIntro && t.seenIntro[r.id]) save.tut.seenIntro[r.id] = true; });
    save.run = cleanRun(raw.run);
  }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* storage full or blocked: play on */ }
  }
  const masteredCount = () => Object.values(save.mastery).filter(n => n >= MASTER_AT).length;
  const mastered = id => (save.mastery[id] || 0) >= MASTER_AT;
  function sawCard(id) { if (!save.seenCards.includes(id)) save.seenCards.push(id); }

  /* ----- DOM helper: strings become text nodes, never markup ----- */
  function h(tag, cls, ...kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    kids.flat().forEach(k => { if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : String(k)); });
    return e;
  }
  function btn(cls, label, fn, ...kids) {
    const b = h('button', cls, ...kids);
    b.type = 'button';
    if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', e => { e.stopPropagation(); fn(e); });
    return b;
  }

  /* ----- scopes: every timer and flow belongs to a screen and dies with it ----- */
  let scope = null;
  const newScope = () => ({ alive: true, timers: new Set(), cleanup: [] });
  function endScope() {
    if (!scope) return;
    scope.alive = false;
    scope.timers.forEach(clearTimeout);
    scope.cleanup.forEach(fn => { try { fn(); } catch (e) { console.warn('relic cleanup', e); } });
  }
  function later(ms, fn) {
    const s = scope;
    const id = setTimeout(() => { s.timers.delete(id); if (s.alive) fn(); }, ms * speed);
    s.timers.add(id);
    return id;
  }
  const wait = ms => new Promise(r => later(ms, r));
  // Await something another module promised: gives up after `max`, and never
  // resumes at all if the player has moved to another screen meanwhile.
  function until(p, max) {
    const s = scope;
    return new Promise(res => {
      let done = false;
      const f = v => { if (!done && s.alive) { done = true; res(v); } };
      Promise.resolve(p).then(f, () => f());
      if (max) later(max, f);
    });
  }
  // Switch to a new screen: kills the old one's timers and clears its DOM.
  function go(name) {
    cineAbort();
    endScope();
    closePops();
    scope = newScope();
    screen = name;
    el.stage.dataset.screen = name;
    el.ui.className = 'rl-ui';
    el.ui.replaceChildren();
    el.foes.replaceChildren();
    el.fx.replaceChildren();
    el.pz.replaceChildren();
    el.pz.classList.remove('is-on');
    battle = null;
    return scope;
  }

  /* ----- wrappers: nothing here may throw when a module is a stub ----- */
  const art = {
    ok() { return !artOff && art.live(); },
    live() { try { return typeof RelicArt !== 'undefined' && !!RelicArt.ok && !!RelicArt.ok(); } catch { return false; } },
    call(name, ...a) {
      if (!art.ok() || typeof RelicArt[name] !== 'function') return undefined;
      try { return RelicArt[name](...a); } catch (e) { console.warn('RelicArt.' + name, e); return undefined; }
    },
  };
  const snd = {
    has: n => typeof RelicAudio !== 'undefined' && typeof RelicAudio[n] === 'function',
    call(n, ...a) { if (!shown || !snd.has(n)) return undefined; try { return RelicAudio[n](...a); } catch (e) { console.warn('RelicAudio.' + n, e); return undefined; } },
    stop(n, ...a) { if (snd.has(n)) try { RelicAudio[n](...a); } catch { /* silent */ } },
  };
  const sfx = (name, o) => snd.call('sfx', name, o);
  const say = (text, o) => Promise.resolve(snd.call('say', text, { interrupt: true, ...o })).catch(() => {});
  // Flavour lines are optional: only spoken when the recorded voice has them.
  const flavour = (text, voice) => { if (snd.call('hasClip', text, voice)) say(text, { voice }); };
  // null = silence (the guardian's entrance, a defeat): the cue has the stage.
  const music = id => { if (shown && typeof MusicManager !== 'undefined') { if (id) MusicManager.play(id); else MusicManager.stop(); } };
  const run = () => save.run;
  const xpOf = key => { const v = REWARDS()[key]; const no = run() ? regionDef(run().region).no : 1; return Array.isArray(v) ? v[Math.min(no, v.length) - 1] : v; };
  function gainXP(n) { if (n > 0) { if (run()) run().stat.xp += n; GameEngine.addXP(n); } }
  function gainGems(n) { if (n > 0) { if (run()) run().stat.gems += n; GameEngine.addGems(n); } }

  /* ----- stage ----- */
  function buildShell() {
    const root = document.getElementById('rl-root');
    if (!root) return false;
    const stage = h('div', 'rl-stage');
    el = { root, stage };
    [['back', 'rl-back'], ['art', 'rl-art'], ['shade', 'rl-shade'], ['foes', 'rl-foes'], ['pz', 'rl-pz'], ['ui', 'rl-ui'],
      ['top', 'rl-top'], ['fx', 'rl-fx'], ['pop', 'rl-pops'], ['grain', 'rl-grain'], ['cine', 'rl-cine']]
      .forEach(([k, c]) => { el[k] = h('div', c); stage.append(el[k]); });
    ['grain', 'shade', 'back'].forEach(k => el[k].setAttribute('aria-hidden', 'true'));
    root.replaceChildren(stage);
    stage.classList.add('rl-noart');
    return true;
  }
  // The site HUD is sticky and wraps to three rows on a phone; the stage takes
  // exactly what is left under it.
  function fitHud() {
    const hud = document.getElementById('hud');
    const zone = document.getElementById('zone-relic');
    if (hud && zone) zone.style.setProperty('--rl-hud', hud.offsetHeight + 'px');
  }
  let backId = '';
  function setBackdrop(id) {
    el.stage.dataset.region = id;
    const r = regionDef(id);
    if (r) el.stage.style.setProperty('--rl-accent', safeHex(r.accent));
    if (art.ok() || backId === id) return;
    backId = id;
    const old = [...el.back.children], v = h('div', 'rl-back-in', vista(id));
    el.back.append(v);
    setTimeout(() => old.forEach(o => o.remove()), 1200);
  }
  function syncArt() {
    const ok = art.ok();
    el.stage.classList.toggle('rl-noart', !ok);
    if (ok) { el.back.replaceChildren(); backId = ''; }
  }
  function startArt() {
    if (artTried) return;
    artTried = true;
    try {
      if (typeof RelicArt !== 'undefined' && RelicArt.init && RelicArt.init(el.art) && RelicArt.onLost) RelicArt.onLost(onArtLost);
    } catch (e) { console.warn('RelicArt.init', e); }
    syncArt();
  }
  function onArtLost() {
    syncArt();
    setBackdrop(el.stage.dataset.region || 'dunes');
    if (screen === 'battle' && battle) battle.rebuildFoes();
    if (screen === 'puzzle' && run()) puzzleFallback();
  }
  // Regions build asynchronously and a player can flick through six of them on
  // the title: only the last one asked for may end up on stage. A region the 3D
  // module does not have (yet) falls back to its drawn backdrop.
  let loadTok = 0;
  async function loadRegion(id) {
    const tok = ++loadTok;
    setBackdrop(id);
    if (!art.live()) return;
    try { await RelicArt.setRegion(id); } catch (e) { console.warn('setRegion', e); }
    if (tok !== loadTok) return;
    let got = id;
    try { got = RelicArt.debug().region; if (got !== id) { await RelicArt.setRegion(id); got = RelicArt.debug().region; } } catch { /* no debug(): trust it */ }
    if (!shown || tok !== loadTok || !art.live() || artOff === (got !== id)) return;
    artOff = got !== id;
    syncArt();
    setBackdrop(id);
  }
  function setMode(mode, o) { el.stage.dataset.mode = mode; return Promise.resolve(art.call('setMode', mode, o)).catch(() => {}); }

  // client → stage coordinates; body zoom (Aa 字體大小) scales the rect
  function stagePoint(e) {
    const r = el.stage.getBoundingClientRect(), k = r.width / el.stage.offsetWidth || 1;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  }
  function boxOf(node) {
    const r = el.stage.getBoundingClientRect(), b = node.getBoundingClientRect(), k = r.width / el.stage.offsetWidth || 1;
    return { x: (b.left - r.left) / k, y: (b.top - r.top) / k, w: b.width / k, h: b.height / k };
  }
  const portrait = () => el.stage.offsetWidth < el.stage.offsetHeight * 0.8;

  // One-off transform/opacity animation; a no-op for reduced motion.
  function anim(node, frames, ms, easing = 'cubic-bezier(.2,.7,.2,1)', extra) {
    if (!node || !node.animate || reduced()) return null;
    return node.animate(frames, { duration: ms * Math.max(speed, 0.01), easing, ...extra });
  }

  /* ----- popups ----- */
  const pops = [];
  function pop(cls, content, o = {}) {
    const box = h('div', 'rl-pop ' + cls);
    const panel = h('div', 'rl-pop-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    if (o.title) panel.append(h('div', 'rl-pop-head', h('h3', '', o.title), rule()));
    panel.append(...[content].flat());
    const me = { box, panel, onClose: o.onClose, closable: o.closable !== false,
      close() {
        const i = pops.indexOf(me);
        if (i < 0) return;
        pops.splice(i, 1);
        box.classList.add('is-out');
        setTimeout(() => box.remove(), 220);
        if (me.onClose) me.onClose();
      } };
    if (me.closable) {
      panel.append(btn('rl-x', '關閉', () => { sfx('ui_back'); me.close(); }, icon('close')));
      box.addEventListener('click', e => { if (e.target === box) me.close(); });
    }
    // The tap that opened this can still deliver its own click — onto whatever
    // now sits under the finger, e.g. a rune. Swallow real clicks for a moment.
    const born = performance.now();
    box.addEventListener('click', e => {
      if (e.isTrusted && e.detail > 0 && performance.now() - born < 350) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    box.append(panel);
    el.pop.append(box);
    pops.push(me);
    return me;
  }
  function closePops() { pops.length = 0; if (el.pop) el.pop.replaceChildren(); }

  // short notice inside the stage (the site toasts are for XP and gems)
  function notice(text) {
    const n = h('div', 'rl-notice', text);
    el.fx.querySelectorAll('.rl-notice').forEach(x => x.remove());
    el.fx.append(n);
    setTimeout(() => n.remove(), 1900);
  }

  /* ================================================================
     4. CINEMA — the 2D half of every sequence. RelicArt.cine() plays the
     picture; this layer adds letterbox, title cards, subtitles and skip, and
     runs the same beats on the drawn backdrop when there is no WebGL.
     ================================================================ */
  const CINE_LEN = { opening: 30, region_intro: 13.5, region_short: 4.6, boss_intro: 8, boss_ask: 2, victory: 9.5, defeat: 5.2 };
  let cine = null;

  function cineBeatTime(name, labels, dflt) {
    let beats = [];
    try { beats = art.ok() && RelicArt.cineBeats ? RelicArt.cineBeats(name) || [] : []; } catch { /* use ours */ }
    for (const l of labels) { const b = beats.find(x => x.label === l); if (b) return { t: b.t, known: true }; }
    return { t: dflt, known: false };
  }

  // o: { regionId, uid, short, cue, len, bars, items: [{ on: [labels], t, title?, run(c) }] } → Promise<skipped>
  function playCine(name, o) {
    cineAbort();
    const shot = { regionId: o.regionId, uid: o.uid, short: !!o.short };
    const s = scope;
    const len = o.len || CINE_LEN[name] || 6;
    return new Promise(resolve => {
      const layer = el.cine;
      layer.replaceChildren();
      const c = { timers: [], done: false, voice: Promise.resolve(), talking: 0, layer };
      cine = c;
      const bars = o.bars !== false;
      if (bars) layer.append(h('div', 'rl-bar rl-bar-t'), h('div', 'rl-bar rl-bar-b'));
      c.cards = h('div', 'rl-cine-cards');
      c.subs = h('div', 'rl-subs');
      c.subs.setAttribute('aria-live', 'polite');
      const skipBtn = btn('rl-skip', '跳過動畫', () => finish(true), '跳過', icon('play'), icon('play'));
      layer.append(h('div', 'rl-prep', compassRose(), h('p', '', '展開古老的地圖')), c.cards, c.subs, skipBtn);
      layer.className = 'rl-cine is-on' + (bars ? ' has-bars' : '') + (art.ok() ? '' : ' is-drawn');
      layer.dataset.cine = name;
      el.stage.classList.add('is-cine');
      let hideSkip = 0;
      c.skipOn = () => skipBtn.classList.contains('is-on');
      c.reveal = () => {
        skipBtn.classList.add('is-on');
        clearTimeout(hideSkip);
        hideSkip = setTimeout(() => skipBtn.classList.remove('is-on'), 3500);
      };
      layer.onpointerdown = c.reveal;
      const T = (ms, fn) => c.timers.push(setTimeout(() => { if (!c.done) fn(); }, ms * speed));
      c.T = T;

      function cleanup(skipped) {
        c.done = true;
        if (cine === c) cine = null;
        c.timers.forEach(clearTimeout);
        clearTimeout(hideSkip);
        layer.onpointerdown = null;
        el.stage.classList.remove('is-cine');
        if (skipped) { art.call('cineSkip'); snd.stop('cueStop'); snd.stop('stopVoice'); }
      }
      function finish(skipped) {
        if (c.done) return;
        cleanup(skipped);
        layer.classList.add('is-out');
        const seq = String(Number(layer.dataset.seq || 0) + 1);
        layer.dataset.seq = seq;
        setTimeout(() => { if (layer.dataset.seq === seq && !cine) { layer.className = 'rl-cine'; layer.replaceChildren(); } }, 700);
        if (s.alive) resolve(skipped);
      }
      c.finish = finish;
      c.abort = () => { if (!c.done) { cleanup(true); layer.className = 'rl-cine'; layer.replaceChildren(); } };

      const items = (o.items || []).map(i => ({ ...i, fired: false }));
      const fire = i => { if (!i.fired && !c.done) { i.fired = true; i.run(c); } };

      if (reduced()) {
        // straight to the end state, holding on the title card
        art.call('cine', name, shot);
        art.call('cineSkip');
        items.filter(i => i.title).forEach(fire);
        T(1800, () => finish(false));
        return;
      }
      // Build the worlds first, behind black: a cue that starts before its
      // picture can never be caught up with.
      const prep = art.call('cinePrep', name, shot);
      layer.classList.add('is-prep');
      // Arrived by link: browsers keep sound locked until the first touch, and a
      // score that joins late never matches its picture. Ask for that touch, but
      // never hold the film hostage to it.
      const locked = !touched();
      const ready = !locked ? null : new Promise(res => {
        const ask = h('p', 'rl-prep-tap', '輕觸畫面，開始旅程');
        layer.querySelector('.rl-prep').append(ask);
        const go = () => { ['pointerup', 'keydown'].forEach(n => document.removeEventListener(n, go, true)); res(); };
        ['pointerup', 'keydown'].forEach(n => document.addEventListener(n, go, true));
        c.timers.push(setTimeout(go, 9000 * speed));
      });
      Promise.all([Promise.resolve(prep).catch(() => {}), ready]).then(() => { if (!c.done) { layer.classList.remove('is-prep'); roll(); } });
      function roll() {
      if (o.cue && touched()) snd.call('cue', o.cue);
      const picture = art.call('cine', name, { ...shot,
        onBeat: label => items.forEach(i => { if (i.on && i.on.includes(label)) fire(i); }) });
      // A live picture's own beats lead, however slowly the device draws them;
      // the clock only runs items the picture has no beat for.
      const live = !!(picture && picture.then);
      items.forEach(i => {
        const b = live ? cineBeatTime(name, i.on || [], i.t) : { t: i.t, known: false };
        if (!b.known) T(b.t * 1000, () => fire(i));
      });
      let pictureDone = !live;
      if (live) picture.then(() => { pictureDone = true; }, () => { pictureDone = true; });
      const t0 = Date.now();
      const poll = () => {
        const t = (Date.now() - t0) / 1000 / Math.max(speed, 0.01);
        const over = live ? pictureDone : t >= len;
        if (live && pictureDone) items.forEach(fire); // whatever a cut-short picture never reached
        if ((over && items.every(i => i.fired) && !c.talking) || t > (live ? len * 2 : len) + 9) return finish(false);
        T(120, poll);
      };
      T(300, poll);
      }
    });
  }
  const touched = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
  function cineAbort() { if (cine) cine.abort(); }
  // Subtitles follow the voice, one line at a time, and always stay long enough to read.
  function narrate(c, line, voice = 'keeper') {
    if (!line) return;
    c.talking++;
    c.voice = c.voice.then(() => new Promise(res => {
      if (c.done) return res();
      const en = h('p', 'rl-sub-en', line.en);
      en.lang = 'en';
      const sub = h('div', 'rl-sub', en, h('p', 'rl-sub-zh', line.zh));
      c.subs.replaceChildren(sub);
      const minT = new Promise(r => c.T(1300 + line.en.length * 48, r));
      Promise.all([minT, say(line.en, { voice })]).then(() => {
        if (c.done) return res();
        sub.classList.add('is-out');
        c.T(380, () => { c.talking--; res(); });
      });
    }));
  }
  const spread = text => {
    const chars = [...text], mid = (chars.length - 1) / 2, w = h('span', 'rl-spread');
    w.setAttribute('aria-label', text);
    chars.forEach((ch, i) => {
      const s = h('span', '', ch === ' ' ? '\u00a0' : ch);
      s.style.setProperty('--d', (i - mid).toFixed(1));
      s.setAttribute('aria-hidden', 'true');
      w.append(s);
    });
    return w;
  };
  function titleCard(c, o) {
    c.cards.replaceChildren(h('div', 'rl-tcard ' + (o.cls || ''),
      o.over ? h('p', 'rl-tcard-over', o.over) : null, rule('is-top'),
      h('h2', 'rl-tcard-zh', spread(o.zh)), o.en ? h('p', 'rl-tcard-en', spread(o.en)) : null, rule('is-bot')));
    if (o.hold) c.T(o.hold, () => { const k = c.cards.firstElementChild; if (k) k.classList.add('is-out'); });
  }

  /* ----- the sequences ----- */
  async function cineOpening() {
    const lines = CINE().opening || [];
    const place = (c, id) => {
      c.layer.classList.add('is-lit');
      if (!art.ok()) setBackdrop(id);
      const r = regionDef(id);
      if (!r) return;
      const p = h('div', 'rl-place', h('span', '', r.en), h('small', '', r.name));
      c.cards.replaceChildren(p);
      c.T(4200, () => p.classList.add('is-out'));
    };
    await playCine('opening', { cue: 'cue_opening', items: [
      { on: ['dunes'], t: 3, run: c => place(c, 'dunes') },
      { on: ['line1'], t: 3.6, run: c => narrate(c, lines[0]) },
      { on: ['jungle'], t: 10.5, run: c => place(c, 'jungle') },
      { on: ['line2'], t: 11, run: c => narrate(c, lines[1]) },
      { on: ['bazaar'], t: 18, run: c => place(c, 'bazaar') },
      { on: ['line3'], t: 18.3, run: c => narrate(c, lines[2]) },
      { on: ['line4'], t: 22, run: c => narrate(c, lines[3]) },
      { on: ['title'], t: 26, title: true, run: c => { c.layer.classList.add('is-lit'); titleCard(c, { zh: '秘境遠征', en: 'RELIC EXPEDITION', cls: 'is-logo' }); } },
    ] });
    save.tut.seenOpening = true;
    persist();
  }
  async function cineRegion(region) {
    const seen = save.tut.seenIntro[region.id];
    const D = CINE()[region.id] || {};
    const card = c => titleCard(c, { over: '第' + NO_ZH[region.no] + '境', zh: region.name, en: region.en.toUpperCase(), hold: seen ? 0 : 5200 });
    const lines = D.intro || [];
    await playCine('region_intro', seen ? { regionId: region.id, short: true, len: CINE_LEN.region_short, cue: 'cue_title_hit', items: [
      { on: ['name'], t: 0.5, title: true, run: card },
      { on: ['line1'], t: 1.1, run: c => narrate(c, D.short) },
    ] } : { regionId: region.id, cue: 'cue_region_' + region.id, items: [
      { on: ['name'], t: 3.5, title: true, run: card },
      { on: ['line1'], t: 5, run: c => narrate(c, lines[0]) },
      { on: ['line2'], t: 8.8, run: c => narrate(c, lines[1]) },
    ] });
    save.tut.seenIntro[region.id] = true;
    persist();
  }
  async function cineBoss(region, uid) {
    const d = ENEMIES()[region.boss], D = CINE()[region.id] || {};
    await playCine('boss_intro', { regionId: region.id, uid, cue: 'cue_boss', items: [
      { on: ['line1', 'dark'], t: 0.6, run: c => narrate(c, D.boss) },
      { on: ['name'], t: 4.2, title: true, run: c => titleCard(c, { over: '守護者', zh: d.name, en: d.en.toUpperCase(), cls: 'is-boss' }) },
      { on: ['roar'], t: 5.6, run: () => { sfx('boss_roar'); pulse('dark'); shake(9); } },
    ] });
  }
  async function cineVictory(region, uid) {
    const D = CINE()[region.id] || {};
    await playCine('victory', { regionId: region.id, uid, cue: 'cue_victory', items: [
      { on: ['impact'], t: 0.3, run: () => pulse('gold') },
      { on: ['line1'], t: 1.6, run: c => narrate(c, D.win) },
      { on: ['reveal', 'title'], t: 4.2, title: true, run: c => titleCard(c, { over: region.name, zh: '守護者倒下', en: 'THE GUARDIAN FALLS' }) },
    ] });
  }
  async function cineDefeat(region) {
    const lines = CINE().defeat || [];
    const line = lines[Math.floor(Math.random() * lines.length)];
    await playCine('defeat', { regionId: region.id, cue: 'cue_defeat', items: [
      { on: ['line1'], t: 0.8, run: c => narrate(c, line) },
      { on: ['name', 'title'], t: 2.2, title: true, run: c => titleCard(c, { zh: '遠征到此為止', en: 'THE EXPEDITION ENDS HERE', cls: 'is-defeat' }) },
    ] });
  }
  // Through the doorway: the picture pushes in, dust sweeps across, and the
  // next screen is already standing when it clears.
  async function travel(mode, modeOpts) {
    el.ui.classList.add('is-leaving');
    sfx('map_move');
    if (reduced()) { await wait(200); return; }
    snd.call('cue', 'cue_travel');
    const moving = art.call('cine', 'travel', { regionId: run() && run().region, mode, modeOpts });
    if (!art.ok()) { // the 3D travel shot brings its own sand and mist
      const dust = h('div', 'rl-dust', h('i'), h('i'), h('i'));
      el.grain.before(dust);
      setTimeout(() => dust.remove(), 2300);
    }
    await wait(260);
    if (moving && moving.then) await until(moving, 2200);
    else { el.back.classList.add('is-push'); setTimeout(() => el.back.classList.remove('is-push'), 900); await wait(720); }
  }
  // The card rises, foil sweeps across it, the seal comes down.
  async function cineMastery(id) {
    sfx('card_master');
    snd.call('cue', 'cue_mastery');
    const seal = h('div', 'rl-seal', svgEl('-50 -50 100 100', `<path d="${star(0, 0, 47, 16, 7, 0)}" fill="#8e2f2a" stroke="#f0c777" stroke-width="1.5"/><circle r="31" fill="#6f1f1d" stroke="#f0c777" stroke-width="1.5"/>`), h('b', '', '精通'));
    const c = cardEl({ id, up: false }, { full: true, mastered: true });
    const box = h('div', 'rl-mastery', h('div', 'rl-mastery-rays'), h('div', 'rl-mastery-card', c, seal),
      h('p', 'rl-mastery-tx', h('strong', '', cardDef(id).phrase), h('span', '', '已精通：之後直接打出，威力 +25%')));
    el.pop.append(box);
    await wait(reduced() ? 1200 : 2100);
    box.classList.add('is-out');
    setTimeout(() => box.remove(), 300);
  }

  /* ----- screen-edge feedback ----- */
  function pulse(kind) {
    const p = h('div', 'rl-pulse is-' + kind);
    el.fx.append(p);
    setTimeout(() => p.remove(), 900);
  }
  function shake(px) {
    [el.ui, el.foes].concat(art.ok() ? [] : [el.back]).forEach(n =>
      anim(n, [0, -1, 0.8, -0.6, 0.35, 0].map((k, i) => ({ transform: `translate(${(k * px).toFixed(1)}px, ${(k * px * (i % 2 ? 0.4 : -0.4)).toFixed(1)}px)` })), 340, 'linear'));
  }

  /* ================================================================
     5. SCREENS
     ================================================================ */
  const KIND_ZH = { attack: '攻擊', guard: '守護', skill: '技法', power: '秘儀' };
  const RARITY_ZH = { starter: '基本', common: '普通', rare: '稀有', epic: '傳說' };
  const NODE_ZH = { battle: '戰鬥', elite: '強敵', puzzle: '機關室', camp: '營地', merchant: '行商', treasure: '寶藏', boss: '守護者' };
  const STATUS = {
    str: ['力量', n => `每次攻擊多造成 ${n} 點傷害`], weak: ['虛弱', n => `造成的傷害減少 25%，剩 ${n} 回合`],
    vuln: ['易傷', n => `受到的傷害增加 50%，剩 ${n} 回合`], burn: ['灼燒', n => `回合開始時受到 ${n} 點傷害，之後減 1`],
    thorns: ['荊棘', n => `攻擊者受到 ${n} 點傷害`], stun: ['暈眩', () => '跳過下一次行動'],
  };
  const en = (tag, cls, ...kids) => { const e = h(tag, cls, ...kids); e.lang = 'en'; return e; };

  /* ----- card plates ----- */
  // The phrase as nodes, with the gap either filled (gold) or left as a slot.
  function phraseNodes(def, hide, text) {
    const src = text || def.phrase;
    const at = text ? src.toLowerCase().indexOf(def.phrase.toLowerCase()) : 0;
    const re = new RegExp('(^|[^A-Za-z])(' + def.gap.replace(/[^A-Za-z']/g, '') + ')(?![A-Za-z])', 'i');
    const m = at >= 0 ? src.slice(at).match(re) : null;
    if (!m) return [src];
    const i = at + m.index + m[1].length;
    const g = h('span', hide ? 'rl-gap' : 'rl-gap is-full', hide ? '\u2002'.repeat(Math.max(3, Math.min(4, def.gap.length))) : src.slice(i, i + def.gap.length));
    return [src.slice(0, i), g, src.slice(i + def.gap.length)];
  }
  // Rules text with live numbers, marked when mastery/strength/weakness moved them.
  function rulesNodes(def, fx, base) {
    return def.text.split(/(\{\w+\})/).map(part => {
      const m = part.match(/^\{(\w+)\}$/);
      if (!m) return part;
      const v = fx[m[1]], b = base ? base[m[1]] : v;
      return h('b', v > b ? 'is-more' : v < b ? 'is-less' : '', v === undefined ? '' : v);
    });
  }
  function pipsEl(n) {
    const p = h('span', 'rl-card-pips');
    for (let i = 0; i < MASTER_AT; i++) p.append(h('i', i < n ? 'on' : ''));
    return p;
  }
  // o: { full: show the missing word, fx, cost, mastered }
  function cardEl(card, o = {}) {
    const def = cardDef(card.id);
    const mast = o.mastered !== undefined ? o.mastered : mastered(card.id);
    const base = Engine.baseFx(card);
    const fx = o.fx || (mast ? Engine.fxFor(card, 'mastered') : base);
    const cost = o.cost !== undefined ? o.cost : Engine.costOf(card);
    const e = h('div', `rl-card k-${def.kind} r-${def.rarity}` + (mast ? ' is-mastered' : '') + (card.up ? ' is-up' : ''));
    const len = def.phrase.length;
    e.append(svgEl('0 0 200 290', plate(def.kind), 'rl-card-frame'),
      svgEl('-60 -60 120 120', sigil(def.id), 'rl-card-sigil'), icon(def.kind, 'rl-card-kind'),
      h('div', 'rl-card-cost' + (cost < Engine.costOf(card) ? ' is-less' : ''), h('span', '', cost)),
      h('div', 'rl-card-zh' + (def.zh.length > 6 ? ' len-l' : ''), def.zh, card.up ? h('sup', '', '+') : null),
      en('div', 'rl-card-en' + (len > 22 ? ' len-xl' : len > 15 ? ' len-l' : len > 13 ? ' len-s len-m' : ' len-s'), h('span', '', phraseNodes(def, !(o.full || mast)))),
      h('div', 'rl-card-tx' + (def.text.length > 34 ? ' len-l' : ''), h('span', '', rulesNodes(def, fx, base))),
      pipsEl(mast ? MASTER_AT : save.mastery[card.id] || 0));
    if (mast) e.append(h('div', 'rl-card-foil', h('i')));
    return e;
  }
  const cardLabel = def => `${def.zh}，${KIND_ZH[def.kind]}`;

  // Everything about one card: the whole phrase, an example, a note.
  function inspectBody(card, hide, actions) {
    const def = cardDef(card.id);
    return h('div', 'rl-ins', cardEl(card, { full: !hide }), h('div', 'rl-ins-side',
      h('p', 'rl-ins-kind', `${KIND_ZH[def.kind]}・${RARITY_ZH[def.rarity]}` + (card.up ? '・已精煉' : '')),
      h('h3', 'rl-ins-zh', def.zh), en('p', 'rl-ins-en', phraseNodes(def, hide)),
      rule(), h('p', 'rl-ins-cap', '例句'), en('p', 'rl-ins-ex', phraseNodes(def, hide, def.ex)),
      hide ? h('p', 'rl-ins-note', '打出這張牌、補上缺少的字之後，就能看到完整例句。')
        : h('div', 'rl-ins-btns', btn('rl-btn', '', () => say(def.phrase), icon('sound'), '搭配詞'), btn('rl-btn', '', () => say(def.ex), icon('sound'), '例句'), actions || null),
      !hide && def.note ? h('p', 'rl-ins-note', def.note) : null));
  }
  function inspect(card, o = {}) { sfx('ui_tap'); return pop('is-inspect', inspectBody(card, !!o.hide)); }
  function deckView(cards, title, o = {}) {
    const grid = h('div', 'rl-grid');
    const me = pop('is-deck', [grid], { title: `${title}（${cards.length}）` });
    cards.slice().sort((a, b) => cardDef(a.id).kind.localeCompare(cardDef(b.id).kind) || Engine.costOf(a) - Engine.costOf(b)).forEach(c => {
      const hide = o.hide ? o.hide(c) : false;
      grid.append(btn('rl-cardbtn', cardLabel(cardDef(c.id)), () => (o.onPick ? o.onPick(c, me) : inspect(c, { hide })), cardEl(c, { full: !hide })));
    });
    if (!cards.length) grid.append(h('p', 'rl-empty', '這裡沒有牌。'));
    return me;
  }
  function relicBadge(id, cls) {
    const r = relicDef(id);
    return h('span', `rl-relic q-${r.rarity} ${cls || ''}`, icon(r.icon));
  }
  function relicView() {
    const list = h('div', 'rl-relics');
    run().relics.forEach(id => { const r = relicDef(id); list.append(h('div', 'rl-relicrow', relicBadge(id), h('div', '', h('strong', '', r.name), h('small', '', r.en), h('p', '', r.desc)))); });
    if (!run().relics.length) list.append(h('p', 'rl-empty', '還沒有遺物。擊敗強敵、打開寶藏、解開機關都有機會得到。'));
    pop('is-relics', list, { title: '隨身遺物' });
  }

  /* ----- top bar ----- */
  const floorNow = r => Math.max(1, Math.min(FLOORS, r.path.length + (r.pend ? 0 : 1)));
  function drawTop() {
    const r = run();
    const on = !!r && !['title', 'result', 'idle', 'opening', 'intro'].includes(screen);
    el.top.classList.toggle('is-on', on);
    if (!on) { el.top.replaceChildren(); return; }
    const relics = btn('rl-top-relics', '隨身遺物', () => { sfx('ui_tap'); relicView(); });
    if (r.relics.length) r.relics.slice(-6).forEach(id => relics.append(relicBadge(id)));
    else relics.append(icon('scarab'));
    relics.append(h('em', '', r.relics.length));
    el.top.replaceChildren(
      h('div', 'rl-top-place' + (r.max > 99 ? ' is-tight' : ''), h('strong', '', regionDef(r.region).name), h('small', '', `第 ${floorNow(r)} / ${FLOORS} 層` + (r.heat ? `・試煉 ${r.heat}` : ''))),
      h('div', 'rl-top-stat is-hp', icon('heart'), h('span', '', `${r.hp}/${r.max}`)),
      h('div', 'rl-top-stat is-gold', icon('coin'), h('span', '', r.gold)),
      h('span', 'rl-top-gap'), relics,
      btn('rl-top-btn', '牌組', () => { sfx('ui_tap'); deckView(r.deck, '目前牌組', { hide: c => screen === 'battle' && !mastered(c.id) }); }, icon('draw'), h('span', '', r.deck.length)),
      btn('rl-top-btn', '選單', () => { sfx('ui_tap'); menuPop(); }, icon('menu')));
  }
  function menuPop() {
    const mid = screen === 'battle' || screen === 'puzzle';
    const me = pop('is-menu', h('div', 'rl-menu',
      btn('rl-btn is-wide', '', () => me.close(), '繼續遠征'),
      btn('rl-btn is-wide', '', () => { me.close(); howTo(); }, '玩法說明'),
      btn('rl-btn is-wide', '', () => { me.close(); renderTitle(); }, '回到標題', h('small', '', mid ? '這一站會重新開始' : '進度已保存')),
      btn('rl-btn is-wide is-danger', '', () => {
        me.close();
        const ask = pop('is-menu', h('div', 'rl-menu', h('p', '', '放棄後，這次遠征就結束了。已得到的經驗值和精通進度都會保留。'),
          btn('rl-btn is-wide is-danger', '', () => { ask.close(); endRun(true); }, '確定放棄'),
          btn('rl-btn is-wide', '', () => ask.close(), '再想想')), { title: '放棄這次遠征？' });
      }, '放棄遠征')), { title: '選單' });
  }

  /* ================= title ================= */
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII'];
  const HEAT_ZH = ['原始路線', '試煉一', '試煉二', '試煉三'];
  function renderTitle() {
    go('title');
    GameEngine.setDeferLevelUp(false);
    GameEngine.flushPendingLevelUps();
    drawTop();
    const regions = REGIONS();
    if (!regions.length || !CARDS().length) { el.ui.append(h('p', 'rl-empty', '遠征資料還沒有準備好。')); return; }
    const top = save.unlocked - 1, home = run() ? regions.findIndex(r => r.id === run().region) : selRegion < 0 ? top : Math.min(selRegion, top);
    selRegion = home;
    let heat = 0, settle = 0;
    const gates = h('div', 'rl-gates'), track = h('div', 'rl-rail'), detail = h('div', 'rl-tdetail');
    const foot = h('div', 'rl-tfoot',
      btn('rl-btn', '', () => { sfx('ui_tap'); codex(); }, icon('book'), '圖鑑'),
      btn('rl-btn', '', () => { sfx('ui_tap'); howTo(); }, icon('info'), '玩法'),
      btn('rl-btn', '', async () => { sfx('ui_tap'); el.ui.classList.add('is-leaving'); await cineOpening(); renderTitle(); }, icon('film'), '片頭'));
    // On a phone the plates are a strip that is swiped through, with a rail below to
    // travel further; on a wide stage they hang side by side as narrow banners, the
    // one in focus open in the middle, and the row slides under it. Either way the plate in focus is `selRegion`.
    const strip = () => gates.scrollWidth > gates.clientWidth + 4;
    const swipe = () => getComputedStyle(gates).scrollSnapType !== 'none'; // the phone layout: the plate in the middle is the chosen one
    const centreOf = p => p.offsetLeft + p.offsetWidth / 2 - gates.clientWidth / 2;
    const glide = (i, how) => { if (strip()) gates.scrollTo({ left: centreOf(gates.children[i]), behavior: reduced() ? 'auto' : how }); };
    const choose = i => { if (i === selRegion || !regions[i]) return; sfx('ui_tap'); selRegion = i; heat = 0; draw(true); };
    const go1 = d => { const i = Math.max(0, Math.min(regions.length - 1, selRegion + d)); choose(i); glide(i, 'smooth'); };
    const prev = btn('rl-railbtn is-prev', '上一座秘境', () => go1(-1), icon('arrow')), onward = btn('rl-railbtn', '下一座秘境', () => go1(1), icon('arrow'));
    const dots = h('div', 'rl-gdots', prev, track, onward);
    track.setAttribute('aria-hidden', 'true'); // the arrows and the plates themselves say the same thing in words
    const scrub = e => { const b = track.getBoundingClientRect(), i = Math.max(0, Math.min(regions.length - 1, Math.floor((e.clientX - b.left) / b.width * regions.length))); if (i !== selRegion) { choose(i); glide(i, 'auto'); } };
    track.addEventListener('pointerdown', e => { track.setPointerCapture(e.pointerId); track.dataset.on = '1'; scrub(e); });
    track.addEventListener('pointermove', e => { if (track.dataset.on) scrub(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => track.addEventListener(n, () => { delete track.dataset.on; }));
    regions.forEach((r, i) => {
      const open = r.no <= save.unlocked, best = save.heat[r.id] || 0;
      gates.append(btn('rl-gate' + (open ? '' : ' is-locked'), open ? r.name : r.name + '（未開放）', () => { choose(i); glide(i, 'smooth'); },
        h('div', 'rl-gate-pic', vista(r.id)), h('div', 'rl-gate-in',
          h('span', 'rl-gate-no', ROMAN[r.no - 1]), h('strong', '', r.name), h('small', '', r.en),
          open ? (best ? h('span', 'rl-gate-best', icon('boss'), h('span', 'is-long', best > 1 ? `已通過試煉 ${best - 1}` : '守護者已倒下'), h('span', 'is-short', best > 1 ? `試煉 ${best - 1}` : '已擊敗')) : null)
            : h('span', 'rl-gate-best is-lock', icon('lock'), h('span', '', '尚未開放')))));
      track.append(h('i', open ? '' : 'is-locked'));
    });
    gates.addEventListener('scroll', () => {
      if (!swipe()) return;
      clearTimeout(settle);
      settle = later(130, () => {
        const x = gates.scrollLeft;
        let best = 0;
        [...gates.children].forEach((p, i, all) => { if (Math.abs(centreOf(p) - x) < Math.abs(centreOf(all[best]) - x)) best = i; });
        choose(best);
      });
    }, { passive: true });
    function draw(load) {
      const r = regions[selRegion], open = r.no <= save.unlocked, away = run() && run().region !== r.id;
      const max = run() || !open ? 0 : Math.min(3, save.heat[r.id] || 0);
      const slide = load === true && !swipe() && !reduced() && gates.animate, was = slide ? [...gates.children].map(p => p.offsetLeft) : null;
      [gates, track].forEach(box => [...box.children].forEach((p, i) => p.classList.toggle('is-sel', i === selRegion)));
      // like cards held in a fan: the nearer to the open one, the wider a banner hangs
      [...gates.children].forEach((p, i) => p.style.setProperty('--w', Math.max(1, 1.75 - 0.15 * Math.abs(i - selRegion)).toFixed(2)));
      prev.disabled = !selRegion; onward.disabled = selRegion === regions.length - 1;
      // the row re-spaces at once; every banner then travels from where it hung to its new place
      if (slide) [...gates.children].forEach((p, i) => {
        const dx = was[i] - p.offsetLeft, on = i === selRegion;
        if (dx || on) p.animate([{ transform: `translateX(${dx}px) scale(.96)`, opacity: on ? 0.35 : 1 }, { transform: `scale(${on ? 1 : 0.96})`, opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
      });
      const heats = h('div', 'rl-heats');
      for (let k = 0; max && k <= max; k++) heats.append(btn('rl-heat' + (k === heat ? ' is-on' : ''), '', () => { sfx('ui_tap'); heat = k; draw(); }, HEAT_ZH[k]));
      const lockBtn = btn('rl-btn is-big', '', () => {}, icon('lock'), '尚未開放');
      lockBtn.disabled = true;
      // Far regions hand out a stronger start; say so, or nobody would ever know.
      const kit = Engine.outfit(r), ups = kit.deck.filter(x => x.up).length, life = kit.max - HERO_HP, step = Engine.heatStep(r.no);
      const boon = !run() && (ups || life) ? h('p', 'rl-tboon', icon('up'), h('span', '', '遠征歷練：',
        [[ups, ' 張', '起始牌已精煉'], ['+' + life, '', '', '生命上限 '], ['+' + kit.str, '', '', '力量 '], [kit.relics.length, ' 件', '遺物', '隨身帶 '], [kit.finds, ' 張', '珍稀牌', '珍藏 ']]
          .filter(x => x[0] && x[0] !== '+0').map((x, i, all) => h('span', 'rl-nb', x[3] || '', h('b', '', x[0] + x[1]), x[2] + (i < all.length - 1 ? '，' : ''))))) : '';
      const trial = max ? h('div', 'rl-heatbox', heats, h('small', '', heat ? `敵人生命 +${heat * step[0]}%、傷害 +${heat * step[1]}%` : '再次挑戰，或提高試煉等級')) : '';
      const start = run() ? btn('rl-btn is-main is-big', '', () => { sfx('door_open'); resume(); }, icon('compass'), away ? `繼續${regionDef(run().region).name}的遠征` : `繼續遠征・第 ${floorNow(run())} 層`)
        : open ? btn('rl-btn is-main is-big', '', () => { sfx('door_open'); startRun(r.id, heat); }, icon('compass'), '踏上遠征') : lockBtn;
      detail.replaceChildren(en('p', 'rl-ten', r.en), h('p', 'rl-tintro', open ? r.intro : `擊敗「${regions[selRegion - 1].name}」的守護者後開放`), boon,
        h('div', 'rl-tgo', trial, start));
      if (load && open) {
        setBackdrop(r.id);
        // flicking past a region must not build it
        clearTimeout(draw.t);
        draw.t = later(load === 'now' ? 200 : 420, () => {
          music(r.music && r.music.explore);
          snd.call('ambience', r.id);
          loadRegion(r.id).then(() => { if (screen === 'title' && regions[selRegion] === r) setMode('title'); });
        });
      }
    }
    el.ui.append(h('div', 'rl-title', h('div', 'rl-logo', h('h1', '', spread('秘境遠征')), h('div', 'rl-logo-en', h('span', '', 'RELIC EXPEDITION')), rule()), gates, dots, detail, foot));
    draw('now');
    glide(selRegion, 'auto');
    const ro = new ResizeObserver(() => glide(selRegion, 'auto'));
    ro.observe(el.stage);
    scope.cleanup.push(() => ro.disconnect());
  }

  function howTo() {
    const row = (ic, t, d) => h('div', 'rl-how', icon(ic), h('div', '', h('strong', '', t), h('p', '', d)));
    pop('is-how', h('div', 'rl-hows',
      row('scroll', '每張牌都缺一個字', '打出牌時，選出能組成那個意思的字。第一次就選對，威力完整；選錯只剩一半，但牌不會浪費。'),
      row('sun', '精通', '同一張牌連續答對 3 次就會「精通」，永久有效：不必再作答，威力 +25%。中途選錯會從頭累計。'),
      row('attack', '看懂敵人的意圖', '敵人頭上的圖示，是牠下一步要做的事。數字是你會受到的傷害。'),
      row('guard', '格擋', '先抵擋傷害，但只維持到你的下個回合開始。'),
      row('burn', '狀態', '灼燒：回合開始時受傷，每回合減 1。虛弱：傷害 -25%。易傷：受到的傷害 +50%。'),
      row('compass', '路線', '每次遠征 7 層，路線、獎勵、機關都不同。第 6 層是營地，第 7 層是守護者。'),
      h('p', 'rl-how-keys', '長按卡片可以看例句。鍵盤：1–9 出牌、1–4 選字、E 結束回合')), { title: '玩法' });
  }

  function codex() {
    const list = h('div', 'rl-codex'), tabs = h('div', 'rl-tabs'), chips = h('div', 'rl-chips');
    const all = CARDS(), total = all.length, defs = { learn: '練習中', done: '已精通', relic: '遺物' };
    const tiers = [...new Set(all.map(c => c.tier))].sort((a, b) => a - b);
    const of = t => all.filter(c => c.tier === t), masteredIn = t => of(t).filter(c => mastered(c.id)).length;
    let tab = 'learn', tier = 0;
    const meter = h('div', 'rl-codex-bar', h('i'));
    meter.firstChild.style.transform = `scaleX(${(masteredCount() / Math.max(1, total)).toFixed(4)})`;
    pop('is-codex', [h('p', 'rl-codex-sum', `精通 ${masteredCount()} / ${total}　・　見過 ${save.seenCards.length} / ${total}　・　勝利 ${save.wins} 次`), meter, tabs, chips, list], { title: '圖鑑' });
    function draw() {
      tabs.replaceChildren(...Object.keys(defs).map(k => btn('rl-tab' + (k === tab ? ' is-on' : ''), '', () => { sfx('ui_tap'); tab = k; draw(); }, defs[k])));
      list.replaceChildren();
      list.scrollTop = 0;
      chips.classList.toggle('is-off', tab === 'relic');
      if (tab === 'relic') {
        RELICS().forEach(r => {
          const seen = save.seenRelics.includes(r.id);
          list.append(h('div', 'rl-relicrow' + (seen ? '' : ' is-unseen'), seen ? relicBadge(r.id) : h('span', 'rl-relic', icon('lock')),
            h('div', '', h('strong', '', seen ? r.name : '尚未發現'), seen ? h('small', '', r.en) : null, seen ? h('p', '', r.desc) : null)));
        });
        return;
      }
      chips.replaceChildren(...[0, ...tiers].map(t => btn('rl-chip' + (t === tier ? ' is-on' : ''), '', () => { sfx('ui_tap'); tier = t; draw(); },
        h('b', '', t ? `${NO_ZH[t]}階` : '全部'), h('small', '', t ? `${masteredIn(t)}/${of(t).length}` : `${masteredCount()}/${total}`))));
      const on = chips.querySelector('.is-on');
      chips.scrollLeft = on.offsetLeft - chips.offsetLeft - chips.clientWidth / 2 + on.offsetWidth / 2;
      let any = false;
      tiers.filter(t => !tier || t === tier).forEach(t => {
        const rows = of(t).filter(c => (tab === 'done' ? mastered(c.id) : save.seenCards.includes(c.id) && !mastered(c.id)))
          .sort((a, b) => (save.mastery[b.id] || 0) - (save.mastery[a.id] || 0));
        if (!rows.length) return;
        any = true;
        const where = REGIONS().filter(r => (r.tiers || []).includes(t)).map(r => r.name).join('、');
        list.append(h('div', 'rl-cxhead', h('strong', '', `${NO_ZH[t]}階`), h('span', '', where), h('em', '', `${rows.length} 張`)));
        rows.forEach(d => list.append(phraseRow(d.id, true)));
      });
      if (!any) list.append(h('p', 'rl-empty', tab === 'done' ? '同一張牌連續答對 3 次，就會收進這裡。' : '出發後見到的搭配詞，會記錄在這裡。'));
    }
    draw();
  }
  function phraseRow(id, pips) {
    const d = cardDef(id);
    return h('div', 'rl-cxrow' + (mastered(id) ? ' is-mastered' : ''),
      btn('rl-cx-main', '', () => inspect({ id, up: false }), en('strong', '', phraseNodes(d, false)), h('span', '', d.zh), pips ? pipsEl(save.mastery[id] || 0) : null),
      btn('rl-cx-say', '聽 ' + d.phrase, () => say(d.phrase), icon('sound')));
  }

  /* ================= run ================= */
  function startRun(regionId, heat = 0, seed, quick) {
    save.runs++;
    const runSeed = seed === undefined ? Math.floor(Math.random() * 4294967295) : seed >>> 0, kit = Engine.outfit(regionDef(regionId), runSeed);
    save.run = { region: regionId, heat, seed: runSeed, path: [],
      max: kit.max, hp: kit.max, gold: 40, deck: kit.deck, relics: kit.relics, pend: null, miss: [], newMaster: [],
      stat: { right: 0, wrong: 0, foes: 0, xp: 0, gems: 0 } };
    save.run.deck.forEach(c => sawCard(c.id));
    kit.relics.forEach(id => { if (!save.seenRelics.includes(id)) save.seenRelics.push(id); });
    persist();
    return quick ? renderMap() : introRun(regionDef(regionId));
  }
  async function introRun(region) {
    go('intro');
    GameEngine.setDeferLevelUp(true); // the map, after the film, shows any level-up
    drawTop();
    const veil = h('div', 'rl-veil', compassRose(), h('p', '', '展開地圖…'));
    el.ui.append(veil);
    await until(loadRegion(region.id), 20000);
    veil.classList.add('is-out');
    music(region.music && region.music.explore);
    snd.call('ambience', region.id);
    await cineRegion(region);
    renderMap();
  }
  function resume() {
    if (!run()) { renderTitle(); return; }
    const region = regionDef(run().region);
    loadRegion(region.id);
    snd.call('ambience', region.id);
    const p = run().pend;
    if (!p) renderMap();
    else if (p.t === 'camp') renderCamp();
    else if (p.t === 'shop') renderShop();
    else renderReward();
  }
  const nodeRng = salt => Engine.makeRng(Engine.hashSeed(run().seed, run().region, run().path.length, pickedNode, salt || ''));
  const addGold = n => { const g = Math.round(n * (1 + Engine.passiveOf(run().relics, 'goldPct') / 100)); run().gold += g; return g; };
  function gainRelic(id) {
    const r = run(), d = relicDef(id);
    if (!d || r.relics.includes(id)) return;
    r.relics.push(id);
    if (!save.seenRelics.includes(id)) save.seenRelics.push(id);
    const up = d.hook === 'passive' ? Number(d.fx.maxHp) || 0 : 0;
    if (up) { r.max += up; r.hp += up; }
  }
  // Out-of-battle relic hooks (campRest, onPuzzle): only heal and gold mean anything there.
  function fireRunHook(hook) {
    const out = { heal: 0, gold: 0 };
    run().relics.map(relicDef).filter(d => d && d.hook === hook).forEach(d => { out.heal += d.fx.heal || 0; out.gold += d.fx.gold || 0; });
    return out;
  }
  function healRun(n) { const r = run(), b = r.hp; r.hp = Math.min(r.max, r.hp + n); return r.hp - b; }

  /* ================= map ================= */
  const nodeKind = k => (k === 'puzzle' && !puzzleReady() ? 'treasure' : k);
  function renderMap() {
    go('map');
    GameEngine.setDeferLevelUp(false);
    GameEngine.flushPendingLevelUps();
    const r = run(), region = regionDef(r.region);
    setBackdrop(region.id);
    setMode('map');
    drawTop();
    music(region.music && region.music.explore);
    snd.call('ambience', region.id);
    const map = Engine.makeMap(r.seed, region.id), open = Engine.openNodes(map, r.path);
    const chart = h('div', 'rl-chart');
    el.ui.append(h('div', 'rl-map', h('div', 'rl-map-head', h('h2', '', region.name), h('small', '', region.en), rule()), compassRose(), chart,
      h('p', 'rl-map-foot', r.path.length ? '選擇下一站' : '選擇遠征的起點')));
    let chosen = false, tall = portrait();
    function draw(first) {
      const pos = (f, n) => {
        const main = 0.05 + (f / (FLOORS - 1)) * 0.89 + n.y * 0.05, cross = 0.03 + n.x * 0.94;
        return tall ? { x: cross * 100, y: (1 - main) * 100 } : { x: main * 100, y: cross * 100 };
      };
      let lines = '';
      map.forEach((layer, f) => layer.forEach((n, i) => {
        const a = pos(f, n);
        n.to.forEach(j => {
          const b = pos(f + 1, map[f + 1][j]);
          const walked = r.path[f] === i && r.path[f + 1] === j;
          const next = r.path.length === f + 1 && r.path[f] === i;
          const past = f + 1 < r.path.length || (f < r.path.length && r.path[f] !== i);
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          const d = tall ? `M${a.x} ${a.y}C${a.x} ${my} ${b.x} ${my} ${b.x} ${b.y}` : `M${a.x} ${a.y}C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`;
          lines += `<path class="${walked ? 'is-walked' : next ? 'is-next' : past ? 'is-past' : ''}" style="--f:${f}" d="${d}" vector-effect="non-scaling-stroke"/>`;
        });
      }));
      const svg = svgEl('0 0 100 100', lines, 'rl-routes');
      svg.setAttribute('preserveAspectRatio', 'none');
      chart.replaceChildren(svg);
      chart.classList.toggle('is-first', !!first);
      map.forEach((layer, f) => layer.forEach((n, i) => {
        const p = pos(f, n), k = nodeKind(n.k);
        const can = f === r.path.length && open.includes(i), done = r.path[f] === i;
        const b = btn(`rl-node n-${k}` + (can ? ' is-open' : done ? ' is-done' : f < r.path.length ? ' is-past' : ''),
          `第 ${f + 1} 層 ${NODE_ZH[k]}`, () => { if (can && !chosen) { chosen = true; b.classList.add('is-chosen'); enterNode(i, k); } },
          h('span', 'rl-node-disc', icon(done ? 'check' : k)), h('span', 'rl-node-tag', NODE_ZH[k]));
        b.disabled = !can;
        b.style.left = p.x + '%'; b.style.top = p.y + '%';
        b.style.setProperty('--f', f);
        chart.append(b);
      }));
    }
    draw(true);
    const ro = new ResizeObserver(() => { if (portrait() !== tall) { tall = portrait(); draw(); } });
    ro.observe(el.stage);
    scope.cleanup.push(() => ro.disconnect());
    sfx('map_reveal');
  }
  let pickedNode = 0;
  async function enterNode(i, kind) {
    pickedNode = i;
    sfx('node_enter');
    await wait(260);
    await travel({ battle: 'battle', elite: 'battle', boss: 'boss', camp: 'camp', merchant: 'merchant', treasure: 'treasure', puzzle: 'puzzle' }[kind] || 'map');
    startNode(kind);
  }
  function startNode(kind) {
    const r = run(), region = regionDef(r.region);
    if (kind === 'battle' || kind === 'elite' || kind === 'boss') { startBattle(kind); return; }
    if (kind === 'puzzle') { startPuzzle(); return; }
    const rng = nodeRng(kind);
    commitNode();
    if (kind === 'camp') r.pend = { t: 'camp' };
    else if (kind === 'merchant') r.pend = makeShop(region, rng);
    else {
      const relic = Engine.offerRelic(r.relics, rng);
      r.pend = { t: 'reward', from: 'treasure', gold: addGold(12 + Engine.rint(rng, 0, 8)), gems: 0, xp: 0, stars: 0, relic, pickRelic: null, cards: [] };
      if (relic) gainRelic(relic);
    }
    persist();
    if (kind === 'camp') renderCamp(); else if (kind === 'merchant') renderShop(); else renderReward();
  }
  // A node is finished: this is the only place the path grows.
  function commitNode() { if (run().path.length < FLOORS - 1) run().path.push(pickedNode); }

  /* ================= battle ================= */
  const battleGold = (region, kind, rng) => (kind === 'elite' ? 28 : 14) + Engine.rint(rng, 0, 7) + (region.no - 1) * 2;
  const INTENT_ICON = i => ({ atk: 'attack', blk: 'guard', buff: 'str', burn: 'burn', stun: 'stun', debuff: i.weak ? 'weak' : 'vuln' }[i.t]);
  function intentText(i) {
    if (i.t === 'stun') return '暈眩中，跳過這次行動';
    if (i.t === 'atk') return i.hits > 1 ? `準備攻擊 ${i.hits} 次，每次 ${i.n} 點傷害` : `準備攻擊，造成 ${i.n} 點傷害`;
    if (i.t === 'blk') return `準備防禦，獲得 ${i.n} 點格擋`;
    if (i.t === 'buff') return '準備強化自己，提高力量';
    if (i.t === 'burn') return `準備讓你灼燒 ${i.n} 層`;
    return i.weak ? '準備讓你虛弱（傷害 -25%）' : '準備讓你易傷（受傷 +50%）';
  }

  function startBattle(kind) {
    const r = run(), region = regionDef(r.region);
    go('battle');
    GameEngine.setDeferLevelUp(true);
    scope.cleanup.push(() => { GameEngine.setDeferLevelUp(false); el.stage.classList.remove('is-foeturn', 'is-asking', 'is-bighand'); });
    const rng = nodeRng(kind);
    const foes = Engine.encounter(region, r.path.length, kind, rng);
    const B = Engine.newBattle({ deck: r.deck, hp: r.hp, max: r.max, relics: r.relics, foes, heat: r.heat, regionNo: region.no, rng, mastery: save.mastery });
    // `solved`: cards answered in this battle — their full sentence may be shown.
    const V = battle = { B, kind, busy: true, sel: null, aim: false, foes: new Map(), cards: new Map(), solved: new Set(), gap: '' };
    const secret = c => !mastered(c.id) && !V.solved.has(c.id);
    drawTop();

    /* --- frame --- */
    const bar = () => { const o = { fill: h('div', 'rl-bar-fill'), ghost: h('div', 'rl-bar-ghost'), tx: h('span', 'rl-bar-tx') }; o.root = h('div', 'rl-hpbar', o.ghost, o.fill, o.tx); return o; };
    const badge = () => h('div', 'rl-blockbadge', icon('guard'), h('b', '', 0));
    const field = h('div', 'rl-field');
    V.hand = h('div', 'rl-hand');
    V.hp = bar(); V.block = badge(); V.stat = h('div', 'rl-stats');
    V.orb = h('div', 'rl-orb', svgEl('-50 -50 100 100', `<defs><radialGradient id="rlorb" cx=".4" cy=".35"><stop offset="0" stop-color="#ffd98a"/><stop offset=".5" stop-color="#b3622a"/><stop offset="1" stop-color="#4a1a12"/></radialGradient></defs><circle r="47" fill="#140d0a" stroke="#c99a4a" stroke-width="2"/><path d="${star(0, 0, 45, 12, 5, 0)}" fill="none" stroke="#c99a4a" stroke-width=".7" opacity=".55"/><circle r="31" fill="url(#rlorb)" stroke="#fbe7b0" stroke-width="1.5"/>`), h('b', '', '0'));
    V.orb.setAttribute('aria-label', '能量');
    V.end = btn('rl-end', '結束回合', () => endTurn(), h('span', '', '結束回合'));
    V.drawPile = btn('rl-pile is-draw', '抽牌堆', () => { sfx('ui_tap'); deckView(B.draw, '抽牌堆', { hide: secret }); }, icon('draw'), h('b', '', 0));
    V.discPile = btn('rl-pile is-disc', '棄牌堆', () => { sfx('ui_tap'); deckView(B.discard, '棄牌堆', { hide: secret }); }, icon('discard'), h('b', '', 0));
    V.hint = h('p', 'rl-aimhint', '選擇目標');
    V.heroBox = h('div', 'rl-hero', V.block, V.hp.root, V.stat);
    el.ui.append(V.hint, V.heroBox, V.hand, V.orb, V.end, V.drawPile, V.discPile);
    field.addEventListener('click', e => {
      const uid = art.call('pickEnemy', e.clientX, e.clientY);
      if (uid && Engine.foeBy(B, uid)) onFoe(uid); else if (V.sel) select(null);
    });

    /* --- hero & counters --- */
    function setBar(b, s) {
      const p = Math.max(0, s.hp / s.max);
      b.fill.style.transform = b.ghost.style.transform = `scaleX(${p.toFixed(4)})`;
      b.tx.textContent = `${s.hp} / ${s.max}`;
      return p;
    }
    function statusRow(box, s) {
      box.replaceChildren(...['str', 'thorns', 'burn', 'weak', 'vuln', 'stun'].filter(k => s[k] > 0)
        .map(k => btn(`rl-st s-${k}`, `${STATUS[k][0]} ${s[k]}`, () => notice(`${STATUS[k][0]}：${STATUS[k][1](s[k])}`), icon(k), h('b', '', s[k]))));
    }
    function setBlock(b, n) { b.classList.toggle('is-on', n > 0); if (n > 0) b.lastChild.textContent = n; }
    function heroSync(s) { V.heroBox.classList.toggle('is-low', setBar(V.hp, s) <= 0.3); setBlock(V.block, s.block); statusRow(V.stat, s); }
    function energy(n) { V.orb.lastChild.textContent = n; V.orb.classList.toggle('is-empty', n <= 0); }
    function piles(d, x) { if (d !== undefined) V.drawPile.lastChild.textContent = d; if (x !== undefined) V.discPile.lastChild.textContent = x; }

    /* --- enemies --- */
    function buildFoes() {
      V.foes.clear();
      el.foes.replaceChildren(field); // under the medallions, or it would swallow every tap on them
      const drawn = !art.ok();
      Engine.alive(B).forEach(f => {
        const d = ENEMIES()[f.id];
        const o = { uid: f.uid, idx: B.foes.indexOf(f), bar: bar(), block: badge(), stat: h('div', 'rl-stats') };
        o.root = h('div', `rl-foe${d.boss ? ' is-boss' : d.elite ? ' is-elite' : ''}`);
        o.intent = btn('rl-intent', '', () => { if (V.sel) onFoe(f.uid); else notice(intentText(Engine.intentOf(B, f))); });
        o.body = btn('rl-foe-body', d.name, () => onFoe(f.uid), drawn ? medallion(d.look) : h('span'), h('i', 'rl-foe-ring'));
        o.body.style.setProperty('--glow', safeHex(d.look && d.look.glow));
        o.root.append(o.body, o.intent, o.plate = h('div', 'rl-foe-plate', h('p', 'rl-foe-name', d.name, h('small', '', d.en)), h('div', 'rl-foe-hp', o.block, o.bar.root), o.stat));
        el.foes.append(o.root);
        V.foes.set(f.uid, o);
        foeSync(Engine.foeSnap(f));
      });
      el.foes.dataset.n = B.foes.length;
      place(true);
      intents();
    }
    V.rebuildFoes = buildFoes;
    function foeSync(s) {
      const o = V.foes.get(s.uid);
      if (!o) return;
      setBar(o.bar, s); setBlock(o.block, s.block); statusRow(o.stat, s);
    }
    function intents() {
      V.foes.forEach((o, uid) => {
        const f = Engine.foeBy(B, uid);
        if (!f) return;
        const i = Engine.intentOf(B, f);
        o.intent.className = `rl-intent i-${i.t}` + (i.big ? ' is-big' : '');
        o.intent.setAttribute('aria-label', intentText(i));
        o.intent.replaceChildren(icon(INTENT_ICON(i)), i.t === 'atk' ? h('b', '', i.n, i.hits > 1 ? h('small', '', `×${i.hits}`) : null) : i.t === 'blk' || i.t === 'burn' ? h('b', '', i.n) : '');
      });
    }
    const isBoss = o => !!ENEMIES()[B.foes[o.idx].id].boss;
    // Where a figure stands, in stage pixels: from the 3D stage, or the drawn layout.
    function spot(o) {
      const W = el.stage.offsetWidth, H = el.stage.offsetHeight;
      const handTop = V.heroBox.offsetTop || H * 0.68;
      const s = art.call('enemyScreenPos', o.uid);
      let x, y, top;
      if (s) { ({ x, y, top } = s); } else {
        const n = B.foes.length, i = o.idx, d = ENEMIES()[B.foes[i].id];
        x = W * (n === 1 ? 0.5 : n === 2 ? [0.29, 0.71][i] : [0.18, 0.5, 0.82][i]);
        const size = Math.min(W * (n === 1 ? 0.6 : n === 2 ? 0.4 : 0.3), H * (d.boss ? 0.42 : 0.33));
        const roof = d.boss ? 118 : 60;
        y = roof + (handTop - roof) * 0.47 + size / 2 - (n === 3 && i === 1 ? H * 0.03 : 0); top = y - size;
      }
      return { x: Math.max(58, Math.min(W - 58, x)), y: Math.min(y, handTop - 80), top: Math.max(top, isBoss(o) ? 158 : 96) };
    }
    function place(force) {
      V.foes.forEach(o => {
        const p = spot(o);
        if (!force && o.p && Math.abs(o.p.x - p.x) < 0.6 && Math.abs(o.p.y - p.y) < 0.6 && Math.abs(o.p.top - p.top) < 0.6) return;
        const hgt = Math.max(70, p.y - p.top);
        o.p = p;
        o.root.style.transform = `translate(${p.x.toFixed(1)}px, ${p.top.toFixed(1)}px)`;
        // a guardian's life runs along the top of the stage, well clear of the hero's
        if (isBoss(o)) o.plate.style.transform = `translate(-50%, 0) translate(${(el.stage.offsetWidth / 2 - p.x).toFixed(1)}px, ${(60 - p.top).toFixed(1)}px)`;
        if (force || !o.h || Math.abs(o.h - hgt) > 6) { o.h = hgt; o.root.style.setProperty('--h', hgt.toFixed(0) + 'px'); }
      });
    }
    const onFrame = () => place(false);
    art.call('onFrame', onFrame);
    const ro = new ResizeObserver(() => { place(true); layout(); });
    ro.observe(el.stage);
    scope.cleanup.push(() => { ro.disconnect(); art.call('offFrame', onFrame); art.call('clearStage'); });

    /* --- hand --- */
    function layout() {
      const n = B.hand.length, any = n && V.cards.get(B.hand[0].u);
      V.end.classList.toggle('is-ready', !V.busy && !B.hand.some(c => Engine.canPlay(B, c)));
      if (!any) return;
      const W = V.hand.clientWidth, cw = any.offsetWidth, tall = portrait();
      // Six or more cards on a phone stand in two ranks: the back rank shows its
      // cost and name above the front one, so nothing is reduced to an edge.
      const two = tall && n > 5, back = two ? Math.floor(n / 2) : 0;
      if (el.stage.classList.contains('is-bighand') !== two) { el.stage.classList.toggle('is-bighand', two); place(true); }
      const lift = Math.round(any.offsetHeight * 0.3), selI = B.hand.findIndex(c => c.u === V.sel);
      B.hand.forEach((c, i) => {
        const e = V.cards.get(c.u);
        if (!e || e.dataset.drag) return;
        const rear = i < back, first = two && !rear ? back : 0, m = two ? (rear ? back : n - back) : n;
        const gap = m > 1 ? Math.min(cw * 0.9, (W - cw - 6) / (m - 1)) : 0;
        const k = i - first - (m - 1) / 2, sel = i === selI, near = selI >= first && selI < first + m;
        let x = k * gap, y = Math.abs(k) ** 1.7 * (two ? 0.8 : tall ? 2.4 : 3.6) - (rear ? lift : 0), s = 1;
        if (near && !sel) x += Math.sign(i - selI) * Math.max(0, cw * 0.62 - gap * 0.35) * (Math.abs(i - selI) === 1 ? 1 : 0.6);
        if (sel) {
          y = -cw * (tall ? 0.62 : 0.42); s = tall ? 1.42 : 1.22;
          const lim = Math.max(0, (W - cw * s) / 2 - 2);
          x = Math.max(-lim, Math.min(lim, x));
        }
        e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${sel ? 0 : (k * Math.min(4, 16 / n) * (two ? 0.5 : 1)).toFixed(2)}deg) scale(${s})`;
        e.style.zIndex = sel ? 40 : 10 + i;
        e.classList.toggle('is-sel', sel);
        // a card that is partly covered fits its name into the part that shows
        const tight = !sel && i - first < m - 1 && gap < cw * 0.86;
        e.classList.toggle('is-tight', tight);
        if (tight) e.style.setProperty('--see', gap.toFixed(0) + 'px');
        e.classList.toggle('is-off', !Engine.canPlay(B, c));
      });
    }
    // What the numbers on a hand card depend on: redraw only when that changes.
    const sig = c => [mastered(c.id), save.mastery[c.id] || 0, B.hero.str, B.hero.weak > 0, Engine.costNow(B, c), V.solved.has(c.id)].join();
    function refreshHand() {
      B.hand.forEach(c => { const e = V.cards.get(c.u); if (e && e.dataset.sig !== sig(c)) fillCard(e, c); });
      layout(); energy(B.energy);
    }
    function liveFx(c) {
      const fx = Engine.fxFor(c, mastered(c.id) ? 'mastered' : 'right', Engine.bonusOf(B));
      if (fx.dmg) fx.dmg = Engine.heroAttack(B, fx.dmg);
      return fx;
    }
    function fillCard(e, c) {
      e.dataset.sig = sig(c);
      e.replaceChildren(cardEl(c, { fx: liveFx(c), cost: Engine.costNow(B, c) }), btn('rl-card-info', '卡片說明', () => inspect(c, { hide: secret(c) }), icon('info')));
    }
    function addCard(c, delay) {
      const e = h('div', 'rl-hcard');
      e.tabIndex = 0;
      e.setAttribute('role', 'button');
      e.setAttribute('aria-label', cardLabel(cardDef(c.id)));
      fillCard(e, c);
      e.style.transform = `translate(${-V.hand.clientWidth / 2}px, 30px) rotate(-24deg) scale(.3)`;
      e.style.opacity = '0';
      V.hand.append(e);
      V.cards.set(c.u, e);
      bindCard(e, c);
      later(delay, () => { sfx('card_draw'); e.style.opacity = ''; layout(); });
    }
    function select(u) { V.sel = u; V.aim = false; V.hint.classList.remove('is-on'); el.foes.classList.remove('is-aim'); layout(); }
    function bindCard(e, c) {
      let sx = 0, sy = 0, drag = false, down = false, hold = 0;
      const overHand = p => { const b = boxOf(V.hand); return p.y < b.y + b.h * 0.15; };
      // Touch: the first tap lifts the card so it can be read, the second plays it.
      const tap = type => {
        if (V.busy) return;
        if (type !== 'mouse' && V.sel !== c.u) { sfx('card_pick'); select(c.u); return; }
        tryPlay(c.u);
      };
      e.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse' && !V.busy && !V.aim && !drag && V.sel !== c.u) { select(c.u); sfx('ui_hover'); } });
      e.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse' && !V.aim && !drag && V.sel === c.u) select(null); });
      e.addEventListener('pointerdown', ev => {
        if (V.busy || ev.button || ev.target.closest('.rl-card-info')) return;
        down = true; drag = false; const p = stagePoint(ev); sx = p.x; sy = p.y;
        try { e.setPointerCapture(ev.pointerId); } catch { /* synthetic event */ }
        clearTimeout(hold);
        hold = setTimeout(() => { if (down && !drag) { down = false; inspect(c, { hide: secret(c) }); } }, 520);
      });
      e.addEventListener('pointermove', ev => {
        if (!down) return;
        const p = stagePoint(ev), dx = p.x - sx, dy = p.y - sy;
        if (!drag && Math.hypot(dx, dy) > 12) { drag = true; clearTimeout(hold); e.dataset.drag = '1'; e.classList.add('is-drag'); V.sel = c.u; e.style.zIndex = 60; }
        if (!drag) return;
        const b = boxOf(V.hand), t = dropTarget(p, c);
        e.style.transform = `translate(${(p.x - b.x - b.w / 2).toFixed(1)}px, ${(p.y - b.y - b.h + e.offsetHeight * 0.55).toFixed(1)}px) rotate(${Math.max(-10, Math.min(10, dx * 0.03)).toFixed(1)}deg) scale(1.05)`;
        V.foes.forEach((o, uid) => o.root.classList.toggle('is-target', uid === t && overHand(p)));
        e.classList.toggle('is-armed', overHand(p));
      });
      const up = ev => {
        clearTimeout(hold);
        if (!down) return;
        down = false;
        if (!drag) { if (ev.type === 'pointerup') tap(ev.pointerType); return; }
        drag = false;
        const p = stagePoint(ev);
        delete e.dataset.drag; e.classList.remove('is-drag', 'is-armed');
        V.foes.forEach(o => o.root.classList.remove('is-target'));
        if (ev.type === 'pointerup' && !V.busy && overHand(p)) { V.sel = null; tryPlay(c.u, dropTarget(p, c)); } else select(null);
      };
      e.addEventListener('pointerup', up);
      e.addEventListener('pointercancel', up);
      e.addEventListener('contextmenu', ev => ev.preventDefault());
      e.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === e) { ev.preventDefault(); ev.stopPropagation(); tap('mouse'); } });
    }
    function dropTarget(p, c) {
      if (!Engine.needsTarget(Engine.baseFx(c))) return undefined;
      let best, bd = 1e9;
      V.foes.forEach((o, uid) => { if (!Engine.foeBy(B, uid)) return; const d = Math.hypot(o.p.x - p.x, (o.p.top + o.p.y) / 2 - p.y); if (d < bd) { bd = d; best = uid; } });
      return best;
    }
    function onFoe(uid) {
      if (V.busy) return;
      if (V.sel) { tryPlay(V.sel, uid); return; }
      const f = Engine.foeBy(B, uid);
      if (f) notice(`${ENEMIES()[f.id].name}：${intentText(Engine.intentOf(B, f))}`);
    }

    /* --- playing a card --- */
    async function tryPlay(u, target) {
      if (V.busy || B.over) return false;
      const c = B.hand.find(x => x.u === u), e = V.cards.get(u);
      if (!c || !e) return false;
      if (!Engine.canPlay(B, c)) {
        sfx('card_fizzle'); notice('能量不足');
        anim(e.firstElementChild, [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], 260);
        anim(V.orb, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 300);
        select(null);
        return false;
      }
      const living = Engine.alive(B);
      if (Engine.needsTarget(Engine.baseFx(c)) && !target) {
        if (living.length > 1) { select(u); V.aim = true; V.hint.classList.add('is-on'); el.foes.classList.add('is-aim'); sfx('card_pick'); return false; }
        target = living[0].uid;
      }
      V.busy = true;
      select(null);
      coachOff();
      e.classList.add('is-away');
      let mode = 'mastered';
      if (!mastered(c.id)) {
        mode = await askRune(c, liveFx(c), V);
        if (!mode) { e.classList.remove('is-away'); V.busy = false; layout(); return false; }
      } else say(cardDef(c.id).phrase);
      const sealed = scoreRune(c, mode, V);
      sfx('card_play');
      const ev = Engine.playCard(B, u, target, mode);
      if (!ev) { e.classList.remove('is-away'); V.busy = false; layout(); return false; }
      V.cards.delete(u);
      flyCard(e, mode);
      layout();
      await playEvents(ev);
      if (sealed) await cineMastery(c.id);
      return settleUp(true);
    }
    V.tryPlay = tryPlay;
    V.redraw = () => { B.hand.forEach(c => { if (!V.cards.has(c.u)) addCard(c, 0); }); refreshHand(); };
    // After any action: the guardian may interrupt, the battle may be over.
    async function settleUp(played) {
      const due = B.foes.find(f => f.askDue && !f.dead);
      if (due && !B.over) await bossAsk(due);
      if (B.over) { finish(); return true; }
      V.busy = false;
      refreshHand(); intents();
      if (played && !save.tut.c3) coach('c3', '能量用完就結束回合。敵人頭上的圖示，是牠接下來要做的事。', V.end);
      return true;
    }
    function flyCard(e, mode) {
      e.classList.remove('is-away');
      e.classList.add('is-flying');
      const b = boxOf(V.hand), up = -(b.y + b.h - el.stage.offsetHeight * 0.5) + e.offsetHeight * 0.3, k = mode === 'missed' ? 0.75 : 1.12;
      e.style.zIndex = 70;
      anim(e, [
        { transform: `translate(0, ${up}px) scale(${k})`, opacity: 1 },
        { transform: `translate(0, ${up - 14}px) scale(${k * 1.04})`, opacity: 1, offset: 0.45 },
        { transform: `translate(${V.hand.clientWidth * 0.5}px, 10px) rotate(28deg) scale(.2)`, opacity: 0 },
      ], 620, 'cubic-bezier(.5,0,.2,1)', { fill: 'forwards' });
      setTimeout(() => e.remove(), reduced() ? 0 : 620 * speed);
    }

    /* --- event playback --- */
    const at = uid => { const o = V.foes.get(uid); return o && o.p ? { x: o.p.x, y: (o.p.top + o.p.y) / 2 } : { x: el.stage.offsetWidth / 2, y: el.stage.offsetHeight * 0.35 }; };
    const heroAt = () => { const b = boxOf(V.heroBox); return { x: b.x + b.w / 2, y: b.y - 8 }; };
    let numSide = 0;
    function number(p, text, cls) {
      const n = h('div', 'rl-num ' + cls, text);
      numSide = (numSide + 1) % 3;
      n.style.left = (p.x + (numSide - 1) * 26).toFixed(0) + 'px'; n.style.top = p.y.toFixed(0) + 'px';
      el.fx.append(n);
      setTimeout(() => n.remove(), 1200);
    }
    const banner = (text, cls) => { const t = h('div', 'rl-turn ' + (cls || ''), h('span', '', text)); el.fx.append(t); setTimeout(() => t.remove(), cls ? 1900 : 1000); };
    const domFx = (uid, frames, ms) => { const o = V.foes.get(uid); if (o && !art.ok()) anim(o.body.firstElementChild, frames, ms); };
    const bump = (n, k) => anim(n, [{ transform: 'scale(1)' }, { transform: `scale(${k})` }, { transform: 'scale(1)' }], 360);
    const PLAY = {
      relic(e) { const b = h('div', 'rl-relicpop', relicBadge(e.id), relicDef(e.id).name); el.fx.append(b); setTimeout(() => b.remove(), 1500); return 160; },
      turn(e) { heroSync(e.hero); sfx('turn_start'); intents(); if (e.turn > 1) { banner('你的回合'); return 380; } return 0; },
      energy(e) { energy(e.energy); if (e.n) { sfx('energy'); bump(V.orb, 1.25); } return 0; },
      nextEnergy(e) { if (B.turn > 0) { sfx('energy'); number(heroAt(), `下回合能量 +${e.n}`, 'is-buff'); } return 0; },
      shuffle(e) { sfx('shuffle'); piles(e.n, 0); return 160; },
      play(e) { energy(e.energy); art.call('playerFx', 'cast', { kind: e.kind, uid: e.uid }); return 260; },
      sweep() { sfx('hit_all'); return 0; },
      foeHit(e) {
        art.call('enemyFx', e.uid, e.dmg ? (e.kind === 'burn' ? 'burn' : 'hit') : 'block', { dmg: e.dmg, heavy: e.heavy });
        domFx(e.uid, [{ transform: 'translate(0,0) scale(1)' }, { transform: 'translate(7px,-3px) scale(.95)' }, { transform: 'translate(-5px,2px) scale(1.01)' }, { transform: 'none' }], 300);
        if (e.blocked && !e.dmg) { sfx('block'); number(at(e.uid), '格擋', 'is-block'); } else {
          sfx(e.kind === 'burn' ? 'burn' : e.heavy ? 'hit_heavy' : 'hit_light');
          number(at(e.uid), e.dmg, e.kind === 'burn' ? 'is-burn' : e.heavy ? 'is-heavy' : 'is-hit');
          if (e.blocked && !e.foe.block) sfx('block_break');
          if (e.heavy) shake(5);
          const o = V.foes.get(e.uid);
          if (o && !art.ok()) { const f = h('i', 'rl-foe-flash'); o.body.append(f); setTimeout(() => f.remove(), 400); }
        }
        foeSync(e.foe);
        return 210;
      },
      foeDie(e) {
        r.stat.foes++;
        const o = V.foes.get(e.uid), boss = kind === 'boss';
        sfx('enemy_die');
        if (!boss) art.call('enemyFx', e.uid, 'die');
        if (o) { o.root.classList.add('is-dead'); V.foes.delete(e.uid); setTimeout(() => o.root.remove(), 1100); }
        return boss ? 200 : 380;
      },
      foeStatus(e) {
        sfx(e.k === 'burn' ? 'burn' : e.k === 'str' ? 'buff' : 'debuff');
        art.call('enemyFx', e.uid, e.k === 'str' ? 'buff' : e.k === 'burn' ? 'burn' : 'debuff');
        number(at(e.uid), e.rage ? '秘境之怒' : `${STATUS[e.k][0]} +${e.n}`, e.k === 'str' ? 'is-bad' : 'is-debuff');
        foeSync(e.foe); intents();
        return 200;
      },
      foeBlock(e) { sfx('block'); art.call('enemyFx', e.uid, 'block'); number(at(e.uid), '格擋', 'is-block'); foeSync(e.foe); return 280; },
      foeSync(e) { foeSync(e.foe); intents(); return 0; },
      foeAct(e) { const o = V.foes.get(e.uid); if (o) anim(o.intent, [{ transform: 'translateX(-50%) scale(1)' }, { transform: 'translate(-50%,-6px) scale(1.35)' }, { transform: 'translateX(-50%) scale(1)' }], 380); return 240; },
      foeLunge(e) {
        sfx('enemy_attack');
        const contact = art.call('enemyFx', e.uid, 'attack');
        domFx(e.uid, [{ transform: 'none' }, { transform: 'translateY(-10px) scale(.96)', offset: 0.3 }, { transform: 'translateY(38px) scale(1.16)', offset: 0.55 }, { transform: 'none' }], 460);
        return contact && contact.then ? contact : e.k ? 130 : 230; // the blow lands on contact
      },
      heroHit(e) {
        heroSync(e.hero);
        if (e.dmg) {
          art.call('playerFx', e.kind === 'burn' ? 'burn' : 'hit', { dmg: e.dmg });
          sfx(e.kind === 'burn' ? 'burn' : e.dmg >= 10 ? 'hit_heavy' : 'hit_light', { pitch: -4 });
          number(heroAt(), '-' + e.dmg, 'is-hurt'); pulse('hurt'); shake(e.dmg >= 12 ? 11 : 6);
        } else { sfx('block'); art.call('playerFx', 'block'); number(heroAt(), '格擋', 'is-block'); }
        return 260;
      },
      block(e) { sfx('block'); art.call('playerFx', 'block'); heroSync(e.hero); bump(V.block, 1.3); return 170; },
      heal(e) { if (e.n) { sfx('heal'); art.call('playerFx', 'heal'); number(heroAt(), '+' + e.n, 'is-heal'); pulse('heal'); } heroSync(e.hero); return e.n ? 170 : 0; },
      heroStatus(e) { sfx(e.bad ? 'debuff' : 'buff'); if (e.k === 'burn') art.call('playerFx', 'burn'); number(heroAt(), `${STATUS[e.k][0]} +${e.n}`, e.bad ? 'is-bad' : 'is-buff'); heroSync(e.hero); return 230; },
      stun(e) { art.call('enemyFx', e.uid, 'stun'); foeSync(e.foe); intents(); return 200; },
      stunned(e) { number(at(e.uid), '暈眩', 'is-debuff'); return 360; },
      discardHand(e) {
        V.cards.forEach(c => { c.style.transform = `translate(${V.hand.clientWidth / 2}px, 40px) rotate(24deg) scale(.3)`; c.style.opacity = '0'; setTimeout(() => c.remove(), 420); });
        V.cards.clear();
        piles(undefined, e.disc); heroSync(e.hero);
        return 260;
      },
      settle(e) { piles(undefined, e.disc); return 0; },
      revive(e) { pulse('gold'); sfx('heal'); heroSync(e.hero); return 500; },
    };
    async function playEvents(ev) {
      let drawn = 0;
      for (const e of ev) {
        if (e.t === 'draw') { piles(e.left, e.disc); addCard(e.card, drawn++ * 90); continue; }
        if (drawn) { await wait(Math.min(450, 90 * drawn)); drawn = 0; }
        const ms = PLAY[e.t] ? PLAY[e.t](e) : 0;
        if (ms) await wait(ms);
      }
      if (drawn) await wait(90 * drawn);
    }

    async function endTurn() {
      if (V.busy || B.over) return false;
      V.busy = true;
      select(null); coachOff();
      sfx('ui_tap');
      V.end.classList.remove('is-ready');
      el.stage.classList.add('is-foeturn');
      await playEvents(Engine.endTurn(B));
      el.stage.classList.remove('is-foeturn');
      return settleUp();
    }
    V.endTurn = endTurn;

    /* --- the guardian's question --- */
    async function bossAsk(f) {
      const d = ENEMIES()[f.id], a = d.asks[Math.floor(Math.random() * d.asks.length)];
      sfx('boss_ask'); snd.call('cue', 'cue_ask');
      art.call('enemyFx', f.uid, 'ask');
      el.stage.classList.add('is-asking');
      const move = reduced() ? null : art.call('cine', 'boss_ask', { uid: f.uid, regionId: region.id, hold: true });
      await until(move && move.then ? move : wait(700), 3500);
      const right = await new Promise(res => {
        const s = scope, opts = Engine.shuffle(Math.random, a.opts.map((t, i) => ({ t, ok: i === a.a })));
        const fb = h('div', 'rl-ask-fb'), row = h('div', 'rl-ask-opts');
        let done = false;
        const me = pop('is-ask', h('div', 'rl-ask', h('p', 'rl-ask-over', `${d.name}的提問`), en('p', 'rl-ask-q', a.q),
          btn('rl-btn is-round', '再聽一次', () => say(a.q, { voice: 'keeper' }), icon('sound')), row, fb), { closable: false });
        opts.forEach(o => {
          const b = btn('rl-ask-opt', '', () => {
            if (done) return;
            done = true;
            [...row.children].forEach((x, i) => { x.disabled = true; x.classList.add(opts[i].ok ? 'is-right' : x === b ? 'is-wrong' : 'is-dim'); });
            sfx(o.ok ? 'rune_right' : 'rune_wrong');
            fb.replaceChildren(h('span', '', a.zh), h('strong', '', o.ok ? '守護者陷入沉默，下一次行動被打斷。' : ['答案是 ', en('em', '', a.opts[a.a]), '。你沒有損失，戰鬥繼續。']),
              btn('rl-btn is-main', '', () => { me.close(); if (s.alive) res(o.ok); }, '繼續'));
          }, o.t);
          b.lang = 'en'; b.dataset.ok = o.ok ? '1' : '';
          row.append(b);
        });
        say(a.q, { voice: 'keeper' });
      });
      el.stage.classList.remove('is-asking');
      art.call('enemyFx', f.uid, 'ask', { on: false });
      setMode('boss');
      if (right) gainXP(REWARDS().askXp);
      await playEvents(Engine.answerAsk(B, f.uid, right));
    }

    /* --- the end --- */
    async function finish() {
      if (V.closing) return;
      V.closing = V.busy = true;
      coachOff();
      if (B.over === 'lose') { await wait(500); endRun(false); return; }
      // Write the result before any celebration, so closing the tab costs nothing.
      r.hp = Math.max(1, B.hero.hp);
      GameEngine.recordRelicBattle();
      if (kind === 'boss') { bossDown(); return; }
      const rg = nodeRng('loot'), elite = kind === 'elite';
      const gems = xpOf(elite ? 'eliteGems' : 'battleGems');
      const gold = addGold(battleGold(region, kind, rg) + B.gold);
      const relic = elite ? Engine.offerRelic(r.relics, rg) : null;
      const cards = Engine.offerCards(region, 3 + Engine.passiveOf(r.relics, 'choices'), rg, { deck: r.deck.map(c => c.id), high: elite });
      commitNode();
      if (relic) gainRelic(relic);
      r.pend = { t: 'reward', from: kind, gold, gems, xp: 0, stars: 0, relic, pickRelic: null, cards };
      persist();
      gainGems(gems);
      sfx('victory');
      pulse('gold');
      banner(elite ? '強敵倒下' : '戰鬥勝利', 'is-win');
      await wait(1350);
      renderReward();
    }
    async function bossDown() {
      const heat = r.heat, first = heat >= (save.heat[region.id] || 0);
      save.wins++;
      if (first) save.heat[region.id] = heat + 1;
      const opened = region.no >= save.unlocked && region.no < REGIONS().length;
      if (opened) save.unlocked = region.no + 1;
      gainXP(first ? xpOf('bossXp') : Math.round(xpOf('bossXp') / 2));
      gainGems(first ? xpOf('bossGems') : 5);
      save.run = null;
      persist();
      GameEngine.recordRelicClear(region.no, heat);
      el.ui.classList.add('is-leaving'); el.top.classList.remove('is-on'); el.foes.replaceChildren();
      if (!art.ok()) el.back.classList.add('is-dawn');
      await cineVictory(region, B.foes[0].uid);
      renderResult(true, r, { opened, first });
    }
    V.win = () => { if (V.busy) return false; V.busy = true; playEvents(Engine._killAll(B)).then(finish); return true; };

    /* --- open the fight --- */
    (async () => {
      const boss = kind === 'boss';
      heroSync(Engine.heroSnap(B)); energy(0); piles(B.draw.length, 0);
      if (boss) { el.ui.classList.add('is-hidden'); el.top.classList.add('is-hidden'); music(null); } else music(region.music && region.music.battle);
      const ready = setMode(boss ? 'boss' : 'battle');
      if (boss) await until(ready, 4000);
      art.call('spawnEnemies', B.foes.map(f => ({ uid: f.uid, look: ENEMIES()[f.id].look })));
      if (boss) { await cineBoss(region, B.foes[0].uid); music(region.music && region.music.boss); }
      el.ui.classList.remove('is-hidden'); el.top.classList.remove('is-hidden');
      buildFoes();
      if (kind === 'elite') sfx('boss_roar', { vol: 0.5, pitch: 5 });
      await wait(450);
      await playEvents(Engine.startBattle(B));
      if (B.over) { finish(); return; }
      V.busy = false;
      refreshHand(); intents();
      if (!save.tut.c1) coach('c1', portrait() ? '點一下把牌拿起來看，再點一下打出。左上角是消耗的能量。' : '點一張牌打出它。左上角是消耗的能量。', V.hand);
    })();
  }

  // Book-keeping for one rune answer. Returns true when the card was just sealed.
  function scoreRune(c, mode, V) {
    V.solved.add(c.id);
    sawCard(c.id);
    if (mode === 'mastered') return false;
    const r = run();
    let sealed = false;
    if (mode === 'right') {
      r.stat.right++;
      save.mastery[c.id] = Math.min(MASTER_AT, (save.mastery[c.id] || 0) + 1);
      sealed = save.mastery[c.id] === MASTER_AT;
      gainXP(xpOf('phraseXp'));
      GameEngine.recordRelicPhrase();
      if (sealed) { r.newMaster.push(c.id); GameEngine.recordRelicMastery(masteredCount()); }
    } else {
      r.stat.wrong++;
      save.mastery[c.id] = 0;
      if (!r.miss.includes(c.id)) r.miss.push(c.id);
    }
    persist();
    return sealed;
  }

  /* ----- the rune prompt → 'right' | 'missed' | null (card taken back) ----- */
  function askRune(card, fx, V) {
    const def = cardDef(card.id);
    V.gap = def.gap;
    return new Promise(res => {
      const s = scope;
      let done = false;
      const words = Engine.shuffle(Math.random, [def.gap].concat(def.opts));
      const slot = h('span', 'rl-slot', '\u00a0'.repeat(8));
      const parts = phraseNodes(def, false);
      const line = en('p', 'rl-rune-en', parts[0], slot, parts[2]);
      const fb = h('div', 'rl-rune-fb'), row = h('div', 'rl-runes');
      const back = btn('rl-btn is-ghost', '', () => { if (done) return; done = true; coachOff(); sfx('ui_back'); me.close(); if (s.alive) res(null); }, '收回手牌');
      fb.append(back);
      const me = pop('is-rune', h('div', 'rl-rune-in', h('div', 'rl-rune-card', cardEl(card, { fx })),
        h('div', 'rl-rune-side', h('p', 'rl-rune-ask', '哪個字能組成', h('strong', '', `「${def.zh}」`), '？'), line, row, fb)), { closable: false });
      const finish = mode => { me.close(); if (s.alive) res(mode); };
      words.forEach((w, k) => {
        const b = btn('rl-rune', '', () => choose(b, w), svgEl('0 0 160 72', '<path class="s" d="M14 3H146L157 14V58L146 69H14L3 58V14Z"/><path class="l" d="M18 9H142L151 18V54L142 63H18L9 54V18Z"/><path class="d" d="M3 36L9 30L15 36L9 42ZM157 36L151 30L145 36L151 42Z"/>'),
          h('span', '', w), svgEl('0 0 160 72', '<path d="M62 2L74 24L58 38L82 52L72 70M74 24L104 18M82 52L118 60M58 38L30 46"/>', 'rl-crack'));
        b.lang = 'en'; b.dataset.word = w; b.style.setProperty('--i', k);
        row.append(b);
      });
      if (!save.tut.c2) coach('c2', '選出能組成這個意思的字。選錯牌還是會發動，只是威力減半。', row);
      function choose(b, w) {
        if (done) return;
        done = true;
        coachOff();
        const ok = w === def.gap, kids = [...row.children], good = kids.find(x => x.dataset.word === def.gap);
        me.panel.classList.add(ok ? 'is-right' : 'is-wrong');
        kids.forEach(x => { x.disabled = true; if (x !== b && x !== good) x.classList.add('is-dim'); });
        good.classList.add('is-good');
        if (!ok) b.classList.add('is-broken');
        sfx(ok ? 'rune_right' : 'rune_wrong');
        later(ok ? 60 : 420, () => {
          const a = boxOf(good), z = boxOf(slot), dx = a.x + a.w / 2 - z.x - z.w / 2, dy = a.y + a.h / 2 - z.y - z.h / 2;
          const ghost = h('span', 'rl-runeghost', def.gap);
          ghost.style.left = (z.x + z.w / 2) + 'px'; ghost.style.top = (z.y + z.h / 2) + 'px';
          el.pop.append(ghost);
          anim(ghost, [{ transform: `translate(calc(-50% + ${dx.toFixed(0)}px), calc(-50% + ${dy.toFixed(0)}px)) scale(.8)`, opacity: 0.6 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], 380);
          later(reduced() ? 0 : 370, () => { ghost.remove(); slot.replaceChildren(def.gap); slot.classList.add('is-full'); });
        });
        later(ok ? 200 : 700, () => say(def.phrase));
        if (ok) {
          const n = (save.mastery[card.id] || 0) + 1;
          fb.replaceChildren(h('p', 'rl-fb-ok', n >= MASTER_AT ? '精通！' : '正確', h('small', '', n >= MASTER_AT ? '這張牌從此不必再作答' : `精通進度 ${n} / ${MASTER_AT}`)));
          later(1200, () => finish('right'));
        } else {
          fb.replaceChildren(h('p', 'rl-fb-line', def.zh, ' 是 ', en('strong', '', def.phrase)), def.note ? h('p', 'rl-fb-note', def.note) : '', btn('rl-btn is-main', '', () => finish('missed'), '繼續（威力減半）'));
        }
      }
    });
  }

  /* ----- first-battle coach marks ----- */
  let coachEl = null;
  function coach(key, text, anchor) {
    coachOff();
    save.tut[key] = true; persist();
    later(450, () => {
      if (!anchor.isConnected) return;
      const c = coachEl = h('div', 'rl-coach', h('p', '', text), btn('rl-btn', '', coachOff, '知道了'));
      el.pop.append(c);
      const b = boxOf(anchor), W = el.stage.offsetWidth, w = c.offsetWidth, hh = c.offsetHeight;
      const x = Math.max(10, Math.min(W - w - 10, b.x + b.w / 2 - w / 2));
      const below = key === 'c2' && b.y + b.h + 14 + hh < el.stage.offsetHeight;
      c.style.left = x + 'px';
      c.style.top = (below ? b.y + b.h + 14 : Math.max(8, b.y - hh - 16)) + 'px';
      c.classList.toggle('is-below', below);
      c.style.setProperty('--ax', Math.max(20, Math.min(w - 20, b.x + b.w / 2 - x)) + 'px');
    });
  }
  function coachOff() { if (coachEl) { coachEl.remove(); coachEl = null; } }

  /* ================= rewards ================= */
  // Tap a card to read and hear it, then confirm.
  function cardPicker(ids, onTake) {
    const row = h('div', 'rl-offer' + (ids.length > 3 ? ' is-many' : '')), side = h('div', 'rl-offer-side');
    let sel = null;
    const draw = () => {
      [...row.children].forEach((b, i) => b.classList.toggle('is-sel', ids[i] === sel));
      row.classList.toggle('has-sel', !!sel);
      const d = sel && cardDef(sel);
      if (!d) { side.replaceChildren(h('p', 'rl-offer-tip', '點一張牌，聽聽看它的搭配詞')); return; }
      side.replaceChildren(h('p', 'rl-offer-en', en('strong', '', phraseNodes(d, false)), h('span', '', d.zh), btn('rl-btn is-round', '再聽一次', () => say(d.phrase), icon('sound'))),
        en('p', 'rl-offer-ex', phraseNodes(d, false, d.ex)), btn('rl-btn is-main', '', () => onTake(sel), '加入牌組'));
    };
    ids.forEach((id, i) => {
      const d = cardDef(id);
      const b = btn('rl-cardbtn', cardLabel(d), () => { if (sel !== id) { sel = id; sfx('card_pick'); say(d.phrase); draw(); } }, cardEl({ id, up: false }, { full: true }), h('span', `rl-raretag q-${d.rarity}`, RARITY_ZH[d.rarity]));
      b.style.setProperty('--i', i);
      row.append(b);
      sawCard(id);
    });
    draw();
    return h('div', 'rl-picker', row, side);
  }
  function leaveNode(text) {
    if (!run() || !run().pend) return;
    run().pend = null;
    persist();
    renderMap();
    if (text) notice(text);
  }
  function renderReward() {
    const r = run(), p = r.pend, region = regionDef(r.region);
    go('reward');
    GameEngine.setDeferLevelUp(false);
    GameEngine.flushPendingLevelUps();
    setBackdrop(region.id);
    if (p.from === 'treasure') { setMode('treasure'); sfx('chest_open'); } else if (p.from === 'puzzle') setMode('map');
    drawTop();
    music(region.music && region.music.explore);
    const T = { battle: ['戰利品', 'SPOILS'], elite: ['強敵的收藏', 'A WORTHY PRIZE'], puzzle: ['機關開啟', 'THE CHAMBER OPENS'], treasure: ['塵封的寶藏', 'BURIED TREASURE'] }[p.from];
    const box = h('div', 'rl-reward f-' + p.from, h('div', 'rl-head', h('small', '', T[1]), h('h2', '', T[0]), rule()));
    if (p.from === 'puzzle') box.append(h('div', 'rl-stars', [1, 2, 3].map(i => svgEl('-50 -50 100 100', `<path d="${star(0, 0, 44, 8, 3, -Math.PI / 2)}"/><circle r="15"/>`, i <= p.stars ? 'on' : ''))));
    if (p.gold || p.gems || p.xp) box.append(h('div', 'rl-gains', p.gold ? h('span', 'rl-gain', icon('coin'), `+${p.gold}`) : null, p.gems ? h('span', 'rl-gain is-gem', icon('jade'), `寶石 +${p.gems}`) : null, p.xp ? h('span', 'rl-gain is-xp', `+${p.xp} XP`) : null));
    if (p.relic) {
      const d = relicDef(p.relic);
      sfx('relic_get');
      box.append(h('div', 'rl-bigrelic', relicBadge(p.relic, 'is-big'), h('div', '', h('strong', '', d.name), h('small', '', d.en), h('p', '', d.desc))));
    }
    if (p.pickRelic) {
      const d = relicDef(p.pickRelic);
      box.append(h('p', 'rl-or', '三星獎勵：帶走遺物，或一張稀有牌'), h('div', 'rl-relicpick', relicBadge(d.id), h('div', '', h('strong', '', d.name), h('p', '', d.desc)),
        btn('rl-btn is-main', '', () => { gainRelic(d.id); sfx('relic_get'); leaveNode(`得到遺物「${d.name}」`); }, '帶走')));
    }
    const pick = p.cards.length || p.pickRelic;
    if (p.cards.length) {
      if (!p.pickRelic) box.append(h('p', 'rl-or', '選一張牌加入牌組'));
      box.append(cardPicker(p.cards, id => { r.deck.push({ id, up: false }); sfx('card_upgrade'); leaveNode(`「${cardDef(id).zh}」加入牌組`); }));
    }
    box.append(btn('rl-btn' + (pick ? ' is-ghost' : ' is-main'), '', () => { sfx('ui_tap'); leaveNode(); }, pick ? '跳過' : '繼續前進'));
    el.ui.append(box);
    if (p.gold) later(300, () => sfx('coin'));
    persist();
  }

  /* ================= camp ================= */
  function renderCamp() {
    go('camp');
    const r = run();
    setBackdrop(r.region);
    setMode('camp');
    drawTop();
    sfx('camp_fire');
    flavour('Rest here. The night is quiet.', 'guide');
    const heal = Math.round(r.max * 0.3) + fireRunHook('campRest').heal, can = r.deck.filter(c => !c.up);
    let used = false;
    const choice = (ic, t, d, fn, off) => { const b = btn('rl-choice', t, fn, icon(ic), h('strong', '', t), h('p', '', d)); b.disabled = !!off; return b; };
    async function spend(text) { r.pend = null; persist(); drawTop(); notice(text); await wait(1100); renderMap(); }
    el.ui.append(h('div', 'rl-room is-camp', h('div', 'rl-head', h('small', '', 'CAMPFIRE'), h('h2', '', '營地'), rule(), h('p', '', '守護者就在前方。天亮之前，還能做一件事。')),
      h('div', 'rl-choices',
        choice('camp', '休息', `回復 ${heal} 點生命（目前 ${r.hp}/${r.max}）`, () => {
          if (used) return;
          used = true;
          const n = healRun(heal);
          sfx('heal'); pulse('heal');
          spend(n ? `回復了 ${n} 點生命` : '好好睡了一覺');
        }),
        choice('up', '精煉', '永久強化牌組中的一張牌', () => {
          if (used) return;
          sfx('ui_tap');
          deckView(can, '選一張牌精煉', { onPick: (c, list) => {
            const ask = pop('is-upgrade', h('div', 'rl-upg', h('div', 'rl-upg-pair', cardEl(c, { full: true }), icon('arrow'), cardEl({ id: c.id, up: true }, { full: true })),
              btn('rl-btn is-main', '', () => {
                if (used) return;
                used = true;
                c.up = true;
                sfx('card_upgrade'); pulse('gold');
                ask.close(); list.close();
                spend(`「${cardDef(c.id).zh}」精煉完成`);
              }, '精煉這張牌')), { title: '精煉' });
          } });
        }, !can.length)),
      btn('rl-btn is-ghost', '', () => { if (!used) { used = true; leaveNode(); } }, '直接出發')));
  }

  /* ================= merchant ================= */
  const PRICE = { common: 45, rare: 70, epic: 100, relic: { common: 100, rare: 130, epic: 170 }, remove: 50 };
  const shopRate = () => 1 - Math.min(80, Engine.passiveOf(run().relics, 'discount')) / 100;
  function makeShop(region, rng) {
    const price = n => Math.round(n * (0.92 + rng() * 0.16) * shopRate()), deck = run().deck.map(c => c.id);
    const cards = Engine.offerCards(region, 3, rng, { deck });
    const fine = Engine.offerCards(region, 1, rng, { deck: deck.concat(cards), rarity: ['rare', 'epic'], high: true }).filter(id => !cards.includes(id));
    const a = Engine.offerRelic(run().relics, rng), b = Engine.offerRelic(run().relics, rng, [a]);
    return { t: 'shop', cards: cards.concat(fine).map(id => ({ id, price: price(PRICE[cardDef(id).rarity] || 50), sold: false })),
      relics: [a, b].filter(Boolean).map(id => ({ id, price: price(PRICE.relic[relicDef(id).rarity] || 120), sold: false })), removed: false };
  }
  function renderShop() {
    go('merchant');
    const r = run(), p = r.pend, box = h('div', 'rl-room is-shop'), removeCost = Math.round(PRICE.remove * shopRate());
    setBackdrop(r.region);
    setMode('merchant');
    drawTop();
    flavour('Welcome, traveller. Take your time.', 'trader');
    el.ui.append(box);
    const poor = n => { if (r.gold >= n) return false; sfx('card_fizzle'); notice('金幣不夠'); return true; };
    const paid = n => { r.gold -= n; persist(); sfx('coin'); drawTop(); draw(); };
    function buy(it, fn) {
      if (it.sold || poor(it.price)) return false;
      it.sold = true; fn(); paid(it.price);
      flavour('A fine choice. Safe travels!', 'trader');
      return true;
    }
    function draw() {
      const tag = (n, gone) => h('span', 'rl-price' + (!gone && r.gold < n ? ' is-poor' : ''), gone ? '已完成' : [icon('coin'), String(n)]);
      const noRemove = p.removed || r.deck.length <= MIN_DECK;
      box.replaceChildren(h('div', 'rl-head', h('small', '', 'THE TRADER'), h('h2', '', '沙路行商'), rule()),
        h('div', 'rl-shopcards', p.cards.map(it => {
          sawCard(it.id);
          const b = btn('rl-cardbtn' + (it.sold ? ' is-sold' : ''), cardLabel(cardDef(it.id)), () => {
            say(cardDef(it.id).phrase); sfx('card_pick');
            const me = pop('is-inspect', inspectBody({ id: it.id, up: false }, false,
              btn('rl-btn is-main', '', () => { if (buy(it, () => r.deck.push({ id: it.id, up: false }))) me.close(); }, icon('coin'), `買下 ${it.price}`)));
          }, cardEl({ id: it.id, up: false }, { full: true }), tag(it.price, it.sold));
          b.disabled = it.sold;
          return b;
        })),
        h('div', 'rl-shoprow', p.relics.map(it => {
          const d = relicDef(it.id), b = btn('rl-ware' + (it.sold ? ' is-sold' : ''), d.name, () => buy(it, () => { gainRelic(it.id); sfx('relic_get'); }), relicBadge(it.id), h('div', '', h('strong', '', d.name), h('p', '', d.desc)), tag(it.price, it.sold));
          b.disabled = it.sold;
          return b;
        }), (() => {
          const b = btn('rl-ware' + (noRemove ? ' is-sold' : ''), '移除一張牌', () => {
            if (poor(removeCost)) return;
            const attacks = r.deck.filter(c => cardDef(c.id).kind === 'attack').length;
            deckView(r.deck.filter(c => attacks > 1 || cardDef(c.id).kind !== 'attack'), '移除哪一張？', { onPick: (c, list) => {
              const ask = pop('is-upgrade', h('div', 'rl-upg', cardEl(c, { full: true }), btn('rl-btn is-main', '', () => {
                if (p.removed || poor(removeCost)) return;
                p.removed = true; r.deck.splice(r.deck.indexOf(c), 1);
                ask.close(); list.close(); paid(removeCost); notice(`移除了「${cardDef(c.id).zh}」`);
              }, icon('coin'), `移除 ${removeCost}`)), { title: '移除這張牌？' });
            } });
          }, h('span', 'rl-relic', icon('trash')), h('div', '', h('strong', '', '精簡牌組'), h('p', '', '移除一張牌，更容易抽到好牌')), tag(removeCost, p.removed));
          b.disabled = noRemove;
          return b;
        })()),
        btn('rl-btn is-main', '', () => { sfx('ui_tap'); leaveNode(); }, '離開'));
    }
    draw();
    persist();
  }

  /* ================= puzzle chambers ================= */
  const DATA_PUZ = ['riddle', 'plates', 'beam', 'cipher', 'scales', 'sundial', 'bridge', 'bells', 'wheels', 'abacus', 'urns', 'knots', 'oracle', 'tablet', 'scrolls', 'glyphs', 'gates', 'forge', 'chronicle', 'signs',
    'heralds', 'looms', 'seals', 'misfit', 'rhymes', 'ledger',
    'mirrors', 'altar', 'echoes', 'drums', 'decrees', 'twins'];
  const LATE_TIER = [2, 3, 3, 2, 3, 3, 3, 3, 3]; // chamber tier from region 4 on
  const puzzleTypes = () => (typeof RelicPuzzles !== 'undefined' && Array.isArray(RelicPuzzles.types) ? RelicPuzzles.types : [])
    .filter(t => !DATA_PUZ.includes(t) || (PUZ()[t] || []).length);
  const puzzleReady = () => art.ok() && typeof RelicPuzzles !== 'undefined' && typeof RelicPuzzles.start === 'function' && puzzleTypes().length > 0;
  let puzzleLive = false;
  function stopPuzzle() {
    if (!puzzleLive) return;
    puzzleLive = false;
    try { if (RelicPuzzles.stop) RelicPuzzles.stop(); } catch (e) { console.warn('RelicPuzzles.stop', e); }
  }
  // The chamber cannot run (no WebGL, or it died mid-way): it becomes a treasure room.
  function puzzleFallback() { stopPuzzle(); startNode('treasure'); notice('機關早已停擺，門後留著寶藏'); }
  async function startPuzzle(type, tier) {
    if (!puzzleReady()) { puzzleFallback(); return; }
    go('puzzle');
    GameEngine.setDeferLevelUp(true);
    scope.cleanup.push(() => { stopPuzzle(); art.call('clearStage'); GameEngine.setDeferLevelUp(false); });
    drawTop();
    const s = scope, r = run(), region = regionDef(r.region), rng = nodeRng('puzzle');
    if (!type) {
      // the kind seen longest ago; the shuffle breaks ties
      type = Engine.shuffle(rng, puzzleTypes()).sort((a, b) => ((save.puz[a] || {}).last || 0) - ((save.puz[b] || {}).last || 0))[0];
    }
    if (!tier) {
      const t = region.tiers || [region.no];
      tier = region.no > 3 ? (LATE_TIER[region.no - 4] || 3) : rng() < (r.path.length >= 3 ? 0.45 : 0.2) ? t[t.length - 1] : t[0];
    }
    await until(setMode('puzzle', { type }), 6000);
    if (!puzzleReady()) { puzzleFallback(); return; }
    el.pz.classList.add('is-on');
    puzzleLive = true;
    let finished = false;
    try {
      RelicPuzzles.start(type, { tier, regionId: region.id, rng, hostEl: el.pz, kit: RelicArt.kit,
        say: (t, o) => say(t, o), sayAll: (l, o) => Promise.resolve(snd.call('sayAll', l, o)), sfx,
        onMistake: () => pulse('dark'),
        onDone: res => { if (!finished && s.alive) { finished = true; puzzleDone(type, res || {}); } } });
    } catch (e) { console.warn('RelicPuzzles.start', e); if (s.alive) puzzleFallback(); }
  }
  async function puzzleDone(type, res) {
    const r = run(), region = regionDef(r.region), rng = nodeRng('puzloot');
    const stars = clampInt(res.stars, 0, 3, 0), xp = stars ? xpOf('puzzleXp') : 0;
    const rec = save.puz[type] || (save.puz[type] = { n: 0, stars3: 0, last: 0 });
    rec.last = Object.values(save.puz).reduce((m, p) => Math.max(m, p.last || 0), 0) + 1;
    rec.n++; if (stars === 3) rec.stars3++;
    commitNode();
    let gold = 0;
    if (stars) {
      const hook = fireRunHook('onPuzzle');
      gold = addGold(8 + stars * 9 + hook.gold);
      healRun(hook.heal);
    }
    r.pend = { t: 'reward', from: 'puzzle', gold, gems: stars, xp, stars, relic: null, pickRelic: stars === 3 ? Engine.offerRelic(r.relics, rng) : null,
      cards: stars === 3 ? Engine.offerCards(region, 1, rng, { deck: r.deck.map(c => c.id), rarity: ['rare', 'epic'] }) : [] };
    persist();
    gainXP(xp); gainGems(stars);
    if (stars) GameEngine.recordRelicPuzzle(stars);
    persist();
    await wait(700);
    renderReward();
  }

  /* ================= the end of a run ================= */
  async function endRun(quit) {
    const r = run();
    if (!r) { renderTitle(); return; }
    const region = regionDef(r.region);
    save.run = null;
    persist();
    if (!quit) {
      music(null);
      el.ui.classList.add('is-leaving'); el.top.classList.remove('is-on'); el.foes.replaceChildren();
      el.stage.classList.add('is-fallen');
      scope.cleanup.push(() => el.stage.classList.remove('is-fallen'));
      await cineDefeat(region);
    }
    renderResult(false, r, { quit });
  }
  // a third of the way, by region.no: what the end of an old journey says now that there is more road
  const PROUD = { 9: '九境都記住了你的名字，旅程還在繼續', 12: '十二境都在傳誦你的故事，遠方還有路', 15: '連深海都記得你的名字，群星正在等你' };
  function renderResult(win, r, o) {
    go('result');
    GameEngine.setDeferLevelUp(true); // nothing pops over this screen; leaving it does
    setMode(win ? 'victory' : 'defeat');
    el.back.classList.toggle('is-dawn', win);
    scope.cleanup.push(() => el.back.classList.remove('is-dawn'));
    drawTop();
    const region = regionDef(r.region), total = r.stat.right + r.stat.wrong, next = o.opened ? REGIONS()[region.no] : null, last = region.no === REGIONS().length;
    selRegion = o.opened ? -1 : region.no - 1;
    music(region.music && region.music.explore);
    const cell = (v, t) => h('div', 'rl-cell', h('b', '', v), h('span', '', t));
    el.ui.append(h('div', 'rl-result ' + (win ? 'is-win' : 'is-lose'),
      h('div', 'rl-head', h('small', '', win ? 'EXPEDITION COMPLETE' : 'EXPEDITION OVER'), h('h2', '', win ? '遠征完成' : '遠征結束'), rule(),
        h('p', '', win ? `${ENEMIES()[region.boss].name}倒下了，${region.name}重歸寧靜。` : `你走到了${region.name}的第 ${Math.min(FLOORS, r.path.length + 1)} 層。學會的搭配詞都還在。`)),
      h('div', 'rl-cells', cell(r.stat.foes, '擊倒敵人'), cell(total ? Math.round(r.stat.right / total * 100) + '%' : '—', '首答正確'), cell('+' + r.stat.xp, 'XP'), cell('+' + r.stat.gems, '寶石')),
      next ? h('p', 'rl-unlock', icon('key'), `新的秘境開放：${next.name}`) : null,
      win && o.first && !r.heat && last ? h('p', 'rl-unlock is-final', icon('boss'), `${NO_ZH[region.no]}座秘境的守護者，都已倒下`) : null,
      win && o.first && !r.heat && last ? h('p', 'rl-unlock-more', '一路上的每一句話，都是你自己找回來的。') : null,
      win && o.first && !r.heat && PROUD[region.no] && !last ? h('p', 'rl-unlock', icon('boss'), PROUD[region.no]) : null,
      win && o.first && r.heat < 3 ? h('p', 'rl-unlock', icon('burn'), `${region.name}可以挑戰「${HEAT_ZH[r.heat + 1]}」了`) : null,
      r.newMaster.length ? h('div', 'rl-review', h('h4', '', `這次精通了 ${r.newMaster.length} 張`), r.newMaster.map(id => phraseRow(id))) : null,
      r.miss.length ? h('div', 'rl-review', h('h4', '', '出發前再聽一次'), r.miss.slice(-8).map(id => phraseRow(id))) : null,
      h('div', 'rl-result-btns', btn('rl-btn', '', () => { sfx('ui_tap'); renderTitle(); }, '回到標題'),
        btn('rl-btn is-main', '', () => { sfx('door_open'); if (next) { selRegion = region.no; renderTitle(); } else startRun(region.id, r.heat); }, next ? `前往${next.name}` : '再次出發'))));
    holdForToasts(el.ui.lastElementChild);
  }
  // A guardian's fall can pay out ten toasts at once, and they land on top of
  // this screen. Let them have their moment first; a tap brings the result up at once.
  function holdForToasts(panel) {
    const s = scope, until = performance.now() + 4000;
    const covered = () => {
      const q = panel.getBoundingClientRect();
      // where they come to rest: they slide in from outside the window, so ask the column, not the toast
      return [...document.querySelectorAll('#toast-container .toast')].some(t => {
        const b = t.getBoundingClientRect(), x = t.parentNode.getBoundingClientRect().left + t.offsetLeft;
        return b.bottom > q.top + 70 && x < q.right - 8 && b.top < q.bottom;
      });
    };
    if (!covered()) return;
    panel.classList.add('is-held');
    const show = () => { panel.classList.remove('is-held'); el.stage.removeEventListener('pointerdown', show); document.removeEventListener('keydown', show); };
    const look = () => { if (!s.alive || !panel.classList.contains('is-held')) return; if (covered() && performance.now() < until) later(120, look); else show(); };
    el.stage.addEventListener('pointerdown', show);
    document.addEventListener('keydown', show);
    s.cleanup.push(show);
    later(120, look);
  }

  /* ================================================================
     6. ZONE LIFE CYCLE
     ================================================================ */
  function onKey(e) {
    if (!shown || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.modal.active')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) return;
    if (cine) {
      if ((e.key === 'Enter' || e.key === ' ') && cine.skipOn()) { e.preventDefault(); cine.finish(true); } else if (e.key !== 'Escape') cine.reveal();
      return;
    }
    const topPop = pops[pops.length - 1], n = Number(e.key);
    if (topPop) {
      if (e.key === 'Escape' && topPop.closable) topPop.close();
      const opts = topPop.panel.querySelectorAll('.rl-rune, .rl-ask-opt');
      if (n >= 1 && opts[n - 1]) opts[n - 1].click();
      return;
    }
    if (screen === 'battle' && battle && !battle.busy) {
      if (n >= 1 && battle.B.hand[n - 1]) battle.tryPlay(battle.B.hand[n - 1].u);
      else if (e.key === 'e' || e.key === 'E') battle.endTurn();
    }
  }

  function onHide() {
    if (!shown) return;
    // A half-played battle or chamber restarts from the map; everything already
    // earned was written the moment it was earned.
    go('idle');
    GameEngine.setDeferLevelUp(false);
    GameEngine.flushPendingLevelUps();
    ['cueStop', 'stopVoice'].forEach(n => snd.stop(n));
    snd.stop('ambience', null);
    art.call('show', false);
    drawTop();
    shown = false;
  }
  function onShow() {
    if (!el.stage || shown) return;
    shown = true;
    fitHud();
    startArt();
    art.call('claim', el.art);   // another game may have been using the canvas
    art.call('show', true);
    art.call('resize');
    syncArt();
    const zone = document.getElementById('zone-relic');
    if (zone && zone.scrollIntoView) zone.scrollIntoView({ block: 'start' });
    if (!save.tut.seenOpening) {
      go('opening');
      drawTop();
      cineOpening().then(renderTitle);
      return;
    }
    if (run() && run().path.length) resume(); else renderTitle();
  }

  function init() {
    loadSave();
    if (!buildShell()) return;
    scope = newScope();
    snd.stop('init');
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', () => { if (shown) fitHud(); });
    const zone = document.getElementById('zone-relic');
    if (zone) new MutationObserver(() => { if (!zone.classList.contains('active')) onHide(); }).observe(zone, { attributes: true, attributeFilter: ['class'] });
    if (isLocal) installTest();
  }

  /* ----- test hooks (localhost only) ----- */
  function installTest() {
    const T = window.__relicTest;
    const nap = ms => new Promise(r => setTimeout(r, ms));
    const asking = () => [...el.pop.querySelectorAll('.rl-pop.is-rune, .rl-pop.is-ask')].find(p => !p.classList.contains('is-out') && p.querySelector('.rl-rune:not(:disabled), .rl-ask-opt:not(:disabled)'));
    const settle = async () => { for (let i = 0; i < 1200 && battle && battle.busy && !asking(); i++) await nap(20); };
    Object.assign(T, {
      state: () => {
        const map = run() ? Engine.makeMap(run().seed, run().region) : null, a = asking();
        return { screen, cine: !!cine, art: art.ok(), shown, save: JSON.parse(JSON.stringify(save)), map, open: map ? Engine.openNodes(map, run().path) : [],
          prompt: a ? (a.classList.contains('is-rune') ? 'rune' : 'ask') : null,
          battle: battle ? { busy: battle.busy, over: battle.B.over, turn: battle.B.turn, energy: battle.B.energy, hero: { ...battle.B.hero },
            foes: battle.B.foes.map(f => ({ ...Engine.foeSnap(f), id: f.id, dead: f.dead, asked: f.asked })),
            hand: battle.B.hand.map(c => ({ ...c, cost: Engine.costNow(battle.B, c), can: Engine.canPlay(battle.B, c) })),
            draw: battle.B.draw.length, discard: battle.B.discard.length, exhaust: battle.B.exhaust.length } : null };
      },
      start: (regionId = 'dunes', seed = 1, heat = 0) => { save.unlocked = Math.max(save.unlocked, regionDef(regionId).no); loadRegion(regionId); startRun(regionId, heat, seed, true); },
      goto: kind => {
        if (!run()) return false;
        run().pend = null;
        pickedNode = Engine.openNodes(Engine.makeMap(run().seed, run().region), run().path)[0];
        startNode(kind);
        return true;
      },
      deal: async n => { // fill the hand up to n cards, for looking at crowded hands
        await settle();
        if (!battle) return 0;
        const B = battle.B;
        while (B.hand.length < n && (B.draw.length || B.discard.length)) B.hand.push((B.draw.length ? B.draw : B.discard).pop());
        await battle.redraw();
        return B.hand.length;
      },
      win: async () => { await settle(); return battle ? battle.win() : false; },
      playCard: async (i, target) => {
        await settle();
        if (!battle || !battle.B.hand[i]) return false;
        const f = target === undefined ? Engine.alive(battle.B)[0] : battle.B.foes[target];
        battle.tryPlay(battle.B.hand[i].u, f && f.uid);
        await nap(30);
        return true;
      },
      answer: ok => {
        const a = asking();
        if (!a) return false;
        const b = a.classList.contains('is-rune') ? [...a.querySelectorAll('.rl-rune')].find(k => (k.dataset.word === battle.gap) === !!ok)
          : [...a.querySelectorAll('.rl-ask-opt')].find(k => !!k.dataset.ok === !!ok);
        if (b) b.click();
        return !!b;
      },
      next: () => { const b = el.pop.querySelector('.rl-rune-fb .rl-btn.is-main, .rl-ask-fb .rl-btn.is-main'); if (b) b.click(); return !!b; },
      endTurn: async () => { await settle(); return battle ? battle.endTurn() : false; },
      puzzle: (type, tier) => { if (!run()) T.start(); pickedNode = 0; return startPuzzle(type, tier); },
      settle,
      cine: name => {
        const g = regionDef(run() ? run().region : 'dunes');
        return ({ opening: cineOpening, region_intro: () => cineRegion(g), boss_intro: () => cineBoss(g, 'f0'), victory: () => cineVictory(g, 'f0'), defeat: () => cineDefeat(g) }[name] || cineOpening)();
      },
      skip: () => { if (cine) cine.finish(true); },
      fast: k => { speed = k === undefined ? 0.05 : k; },
    });
  }
  // The rules are usable headlessly (balance simulation) without init().
  if (isLocal && typeof window !== 'undefined') window.__relicTest = { engine: Engine, battleGold };

  return { init, onShow };
})();
