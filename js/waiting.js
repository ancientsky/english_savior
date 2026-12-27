/* ===== Waiting — what a child does while a game is being fetched and built =====
   Word bubbles drift up the loading screen (#zone-curtain in index.html): pop one and hear the English word. Below, a
   hero runs along the progress bar to the castle with a small animal behind. It pays nothing and never holds a game back.
     Waiting.open({ pic, name })   Waiting.progress(0..1)   Waiting.creep(ms)  the bar goes on by itself, when nothing can be counted
     Waiting.close()   Waiting.fail(text, onRetry, onHome)
   Building a 3D scene keeps the page busy for a second or more, so everything that moves here is a CSS transform or
   opacity animation (they run on without the page) and all bubbles exist from the start.
   Pictures: art/wait-items.webp and art/wait-hero.webp, rendered by tools/wait_sprites.js in the order of WORDS.
*/
const Waiting = (() => {
  const WORDS = `apple蘋果🍎 banana香蕉🍌 cake蛋糕🍰 burger漢堡🍔 pizza披薩🍕 strawberry草莓🍓 watermelon西瓜🍉 bread麵包🍞
    cat貓🐱 dog狗🐶 bird鳥🐦 frog青蛙🐸 fox狐狸🦊 pig豬🐷 elephant大象🐘 rabbit兔子🐰
    penguin企鵝🐧 dragon龍🐉 dinosaur恐龍🦖 fish魚🐟 turtle烏龜🐢 whale鯨魚🐳 bee蜜蜂🐝 butterfly蝴蝶🦋
    key鑰匙🔑 book書📖 ball球⚽ car車子🚗 rocket火箭🚀 tree樹🌳 moon月亮🌙 star星星⭐
    castle城堡🏰 robot機器人🤖 clock時鐘⏰ guitar吉他🎸 crown皇冠👑 umbrella雨傘☂️ boat船⛵ drum鼓🥁`.split(/\s+/).map(s => s.match(/^([a-z]+)([\u4e00-\u9fff]+)(.+)$/).slice(1));
  const COLS = 8, ROWS = Math.ceil(WORDS.length / COLS), PETS = ['dog', 'cat', 'penguin', 'dinosaur', 'rabbit'];
  const $ = id => document.getElementById(id), at = i => `${i % COLS / (COLS - 1) * 100}% ${(i / COLS | 0) / (ROWS - 1) * 100}%`;
  let deck = [], popped = 0, shown = false, timer = 0, talk = 0;

  const draw = () => { if (!deck.length) deck = WORDS.map((_, i) => i).sort(() => Math.random() - .5); return deck.pop(); };
  // a bubble keeps its lane; its word changes each time it is popped
  function fill(b) { const i = draw(); b.dataset.i = i; b.firstChild.firstChild.style.backgroundPosition = at(i); b.setAttribute('aria-label', WORDS[i][0]); }
  function build() {
    const sky = $('wt-sky'); if (sky.firstChild) return;
    const N = innerWidth < 700 ? 8 : 14;
    for (let k = 0; k < N; k++) {
      const b = document.createElement('button'); b.className = 'wt-bub'; b.type = 'button'; b.innerHTML = '<span><i></i></span>';
      const T = 11 + (k * 5 % 7), s = .82 + (k * 3 % 5) * .1;
      b.style.cssText = `left:${(k + .5) / N * 100}%;--s:${s};animation-duration:${T}s;animation-delay:${-T * ((k * 5 % N) / N * .82 + .1)}s`;
      b.addEventListener('pointerdown', e => { e.preventDefault(); pop(b); }); b.addEventListener('click', e => { if (!e.detail) pop(b); }); sky.appendChild(b); fill(b);
    }
  }
  function pop(b) {
    if (b.classList.contains('pop')) return;
    const i = +b.dataset.i, [w, zh] = WORDS[i], card = $('wt-card');
    b.classList.add('pop'); popped++;
    card.innerHTML = `<i style="background-position:${at(i)}"></i><b>${w}</b><span>${zh}</span>`; card.className = 'wt-card'; void card.offsetWidth; card.classList.add('on');
    $('wt-count').textContent = `🫧 戳破 ${popped} 個`;
    clearTimeout(talk); if (SoundManager.isEnabled()) SoundManager.playPop(); talk = setTimeout(() => { if (shown) TTSManager.speak(w); }, 130);
    setTimeout(() => { fill(b); b.classList.remove('pop'); b.style.animationDelay = '0s'; b.style.animationName = 'none'; void b.offsetWidth; b.style.animationName = ''; }, 420);
  }

  const bar = (f, ms) => { const r = $('wt-run'); r.style.transitionDuration = ms + 'ms'; r.style.transform = `translateX(${f * 100}%)`; const i = $('zc-bar'); i.style.transitionDuration = ms + 'ms'; i.style.transform = `translateX(${(f - 1) * 100}%)`; };
  function open({ pic, name }) {
    const box = $('zone-curtain'); clearTimeout(timer); build();
    popped = 0; shown = true; box.classList.remove('gone', 'failed'); box.hidden = false;
    $('zc-pic').style.backgroundImage = pic ? `url("${pic}")` : ''; $('zc-name').textContent = name || '';
    $('zc-text').textContent = '正在搬運道具…'; $('zc-btns').hidden = true;
    $('wt-card').className = 'wt-card'; $('wt-card').innerHTML = '<b>戳泡泡，聽英文！</b>'; $('wt-count').textContent = '';
    const pet = PETS[Math.random() * PETS.length | 0]; $('wt-pet').style.backgroundPosition = at(WORDS.findIndex(q => q[0] === pet));
    bar(.03, 0); void box.offsetWidth;
  }
  const progress = f => bar(.03 + f * .62, 260);
  function creep(ms) { $('zc-text').textContent = '正在搭建場景…'; bar(.94, ms); }
  function close() {
    const box = $('zone-curtain'); if (!shown) return; shown = false;
    clearTimeout(talk); bar(1, 220); box.classList.add('gone'); timer = setTimeout(() => { box.hidden = true; }, 420);
  }
  function fail(text, retry, home) { $('zone-curtain').classList.add('failed'); $('zc-text').textContent = text; $('zc-btns').hidden = false; $('zc-retry').onclick = retry; $('zc-home').onclick = home; }
  // the pictures are fetched once the home page is done, so that the bubbles are not empty on a slow line
  addEventListener('load', () => setTimeout(() => { for (const f of ['items', 'hero']) new Image().src = `art/wait-${f}.webp?v=83`; }, 600));

  return { open, progress, creep, close, fail, WORDS, get shown() { return shown; } };
})();
