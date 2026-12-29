/* ===== 秘境遠征 puzzle chambers, expansion v6 (chambers 31-36) =====
   Six data sets of 20 items, three tiers (7 / 7 / 6). Every item has exactly
   one right answer. Spelling and usage are American.

   mirrors  { tier, mode: 'opp'|'syn', w, zh, a, azh, wrong: [2], wzh: [2] }
            'opp' asks for the opposite of w, 'syn' for the word that means
            the same (tier 3 only, half of it). In 'opp' mode no wrong word is
            an antonym of w; in 'syn' mode no wrong word is a synonym.
            Spoken (guide): w on entry, then the pair line "<w>, <a>."
   altar    { tier, scene, say, a: spotId, zh }
            CANONICAL SCENE / SPOT TABLE (ART and PUZZLE build from this).
            The camera is fixed and in front: "left" and "right" are the
            player's (screen) left and right, "front" is nearer the camera,
            "behind" is farther from it.
              scene 'vases'   two vases side by side with a gap between them
                              spots: between, left, right, behind, front
              scene 'chest'   one open chest
                              spots: in, on, beside, behind, front
                              (lid open, tipped back. in = down inside the box,
                              below the rim; on = resting on top of the lid,
                              clearly apart from 'in'; beside = at its side,
                              screen right)
              scene 'table'   one table, empty space under it
                              spots: on, under, next, behind
                              (next = at its side, screen right)
              scene 'statue'  one statue on the floor, facing the player
                              spots: front, behind, left, right
            There are no other scene or spot ids. A puzzle shows 4 of its
            scene's spots, always including a. A spot behind an object must
            stay visible enough to pick. Spoken (guide): say.
   echoes   { tier, s (with ___), a, wrong: [2], zh, why }
            The gap is the question tag. Spoken (guide): the completed sentence.
   drums    { tier, w, syl: [2-4], stress: index, zh }
            syl.join('') === w; one standard General American stress.
            Spoken (guide): w.
   decrees  { tier, sit (zh, at most 24 characters), s (with ___), a,
              wrong: [2], zh, why }
            Spoken (guide): the completed sentence.
   twins    { tier, s (with ___), a, wrong: [1-2], zh, azh, wzh: [...] }
            a and wrong sound the same in General American.
            Spoken (guide): the completed sentence.
*/

RELIC_PUZ.mirrors = [
  { tier: 1, mode: 'opp', w: 'empty', zh: '空的', a: 'full', azh: '滿的', wrong: ['clean', 'heavy'], wzh: ['乾淨的', '重的'] },
  { tier: 1, mode: 'opp', w: 'hot', zh: '熱的', a: 'cold', azh: '冷的', wrong: ['dry', 'loud'], wzh: ['乾的', '吵的'] },
  { tier: 1, mode: 'opp', w: 'big', zh: '大的', a: 'small', azh: '小的', wrong: ['large', 'tall'], wzh: ['大的', '高的'] },
  { tier: 1, mode: 'opp', w: 'open', zh: '打開', a: 'close', azh: '關上', wrong: ['carry', 'paint'], wzh: ['搬運', '油漆'] },
  { tier: 1, mode: 'opp', w: 'fast', zh: '快的', a: 'slow', azh: '慢的', wrong: ['quick', 'strong'], wzh: ['迅速的', '強壯的'] },
  { tier: 1, mode: 'opp', w: 'happy', zh: '快樂的', a: 'sad', azh: '難過的', wrong: ['glad', 'funny'], wzh: ['高興的', '好笑的'] },
  { tier: 1, mode: 'opp', w: 'early', zh: '早的', a: 'late', azh: '晚的', wrong: ['soon', 'young'], wzh: ['很快', '年輕的'] },
  { tier: 2, mode: 'opp', w: 'ancient', zh: '古代的', a: 'modern', azh: '現代的', wrong: ['old', 'famous'], wzh: ['古老的', '有名的'] },
  { tier: 2, mode: 'opp', w: 'accept', zh: '接受', a: 'refuse', azh: '拒絕', wrong: ['receive', 'agree'], wzh: ['收到', '同意'] },
  { tier: 2, mode: 'opp', w: 'include', zh: '包含', a: 'exclude', azh: '排除', wrong: ['contain', 'collect'], wzh: ['含有', '收集'] },
  { tier: 2, mode: 'opp', w: 'arrive', zh: '抵達', a: 'depart', azh: '出發離開', wrong: ['reach', 'visit'], wzh: ['到達', '拜訪'] },
  { tier: 2, mode: 'opp', w: 'increase', zh: '增加', a: 'decrease', azh: '減少', wrong: ['grow', 'improve'], wzh: ['成長', '改善'] },
  { tier: 2, mode: 'opp', w: 'victory', zh: '勝利', a: 'defeat', azh: '失敗', wrong: ['success', 'prize'], wzh: ['成功', '獎品'] },
  { tier: 2, mode: 'opp', w: 'borrow', zh: '借入', a: 'lend', azh: '借出', wrong: ['keep', 'buy'], wzh: ['保留', '購買'] },
  { tier: 3, mode: 'opp', w: 'generous', zh: '慷慨的', a: 'stingy', azh: '小氣的', wrong: ['kind', 'wealthy'], wzh: ['親切的', '富有的'] },
  { tier: 3, mode: 'opp', w: 'permanent', zh: '永久的', a: 'temporary', azh: '暫時的', wrong: ['lasting', 'frequent'], wzh: ['持久的', '頻繁的'] },
  { tier: 3, mode: 'opp', w: 'expand', zh: '擴大', a: 'shrink', azh: '縮小', wrong: ['stretch', 'spread'], wzh: ['伸展', '散布'] },
  { tier: 3, mode: 'syn', w: 'rapid', zh: '快速的', a: 'swift', azh: '迅速的', wrong: ['slow', 'steady'], wzh: ['緩慢的', '穩定的'] },
  { tier: 3, mode: 'syn', w: 'invaluable', zh: '無價的、極珍貴的', a: 'priceless', azh: '無價的', wrong: ['worthless', 'cheap'], wzh: ['毫無價值的', '便宜的'] },
  { tier: 3, mode: 'syn', w: 'reluctant', zh: '不情願的', a: 'unwilling', azh: '不願意的', wrong: ['eager', 'careless'], wzh: ['熱切的', '粗心的'] },
];

RELIC_PUZ.altar = [
  { tier: 1, scene: 'chest', say: 'Put the gem in the chest.', a: 'in', zh: '把寶石放進寶箱裡面。' },
  { tier: 1, scene: 'chest', say: 'Put the gem on the chest.', a: 'on', zh: '把寶石放在寶箱上面。' },
  { tier: 1, scene: 'table', say: 'Put the gem on the table.', a: 'on', zh: '把寶石放在桌子上。' },
  { tier: 1, scene: 'table', say: 'Put the gem under the table.', a: 'under', zh: '把寶石放在桌子下面。' },
  { tier: 1, scene: 'table', say: 'Put the gem next to the table.', a: 'next', zh: '把寶石放在桌子旁邊。' },
  { tier: 1, scene: 'chest', say: 'Put the gem in front of the chest.', a: 'front', zh: '把寶石放在寶箱前面。' },
  { tier: 1, scene: 'chest', say: 'Put the gem next to the chest.', a: 'beside', zh: '把寶石放在寶箱旁邊。' },
  { tier: 2, scene: 'vases', say: 'Put the gem between the two vases.', a: 'between', zh: '把寶石放在兩個花瓶中間。' },
  { tier: 2, scene: 'vases', say: 'Put the gem behind the vases.', a: 'behind', zh: '把寶石放在花瓶後面。' },
  { tier: 2, scene: 'vases', say: 'Put the gem to the left of the vases.', a: 'left', zh: '把寶石放在花瓶的左邊。' },
  { tier: 2, scene: 'statue', say: 'Put the gem to the right of the statue.', a: 'right', zh: '把寶石放在雕像的右邊。' },
  { tier: 2, scene: 'statue', say: 'Put the gem behind the statue.', a: 'behind', zh: '把寶石放在雕像後面。' },
  { tier: 2, scene: 'vases', say: 'Put the gem in front of the vases.', a: 'front', zh: '把寶石放在花瓶前面。' },
  { tier: 2, scene: 'statue', say: 'Put the gem to the left of the statue.', a: 'left', zh: '把寶石放在雕像的左邊。' },
  { tier: 3, scene: 'statue', say: 'Put the gem between you and the statue.', a: 'front', zh: '把寶石放在你和雕像之間。' },
  { tier: 3, scene: 'statue', say: 'Put the gem on the far side of the statue.', a: 'behind', zh: '把寶石放在雕像的另一側（離你較遠的那一側）。' },
  { tier: 3, scene: 'vases', say: "Don't put the gem between the vases. Put it on their right.", a: 'right', zh: '不要把寶石放在花瓶中間，要放在花瓶右邊。' },
  { tier: 3, scene: 'chest', say: 'Do not leave the gem inside the chest; set it on top.', a: 'on', zh: '別把寶石留在箱子裡面，要放到箱子頂上。' },
  { tier: 3, scene: 'chest', say: 'Do not put the gem in front of the chest. Put it behind the chest.', a: 'behind', zh: '不要把寶石放在寶箱前面，要放在寶箱後面。' },
  { tier: 3, scene: 'table', say: "Don't leave the gem on top of the table. Put it underneath.", a: 'under', zh: '別把寶石留在桌面上，要放到桌子底下。' },
];

RELIC_PUZ.echoes = [
  { tier: 1, s: "You're coming with us, ___?", a: "aren't you", wrong: ['are you', "don't you"], zh: '你要跟我們一起來，對吧？', why: "前面肯定的 are，附加問句用否定 aren't" },
  { tier: 1, s: 'She can swim, ___?', a: "can't she", wrong: ['can she', "doesn't she"], zh: '她會游泳，不是嗎？', why: "前面用 can，後面用 can't" },
  { tier: 1, s: 'He likes mangoes, ___?', a: "doesn't he", wrong: ["isn't he", 'does he'], zh: '他喜歡芒果，對吧？', why: "一般動詞 likes，借用 doesn't" },
  { tier: 1, s: "It isn't cold today, ___?", a: 'is it', wrong: ["isn't it", 'does it'], zh: '今天不冷，對吧？', why: '前面否定，附加問句用肯定' },
  { tier: 1, s: "They don't eat meat, ___?", a: 'do they', wrong: ["don't they", 'are they'], zh: '他們不吃肉，是嗎？', why: "don't 對應肯定的 do" },
  { tier: 1, s: 'Your sister is a pilot, ___?', a: "isn't she", wrong: ["isn't it", "doesn't she"], zh: '你姊姊是飛行員，對吧？', why: '主詞 your sister 用 she' },
  { tier: 1, s: "You can't ride a camel, ___?", a: 'can you', wrong: ["can't you", 'do you'], zh: '你不會騎駱駝，對吧？', why: "前面否定 can't，後面用 can" },
  { tier: 2, s: 'They visited the old temple, ___?', a: "didn't they", wrong: ["don't they", "weren't they"], zh: '他們參觀了那座古廟，對吧？', why: "過去式一般動詞用 didn't" },
  { tier: 2, s: "We'll meet at the bridge, ___?", a: "won't we", wrong: ["don't we", "aren't we"], zh: '我們會在橋邊會合，對吧？', why: "We'll = We will，用 won't" },
  { tier: 2, s: "You've seen this map before, ___?", a: "haven't you", wrong: ['have you', "aren't you"], zh: '你以前看過這張地圖，對吧？', why: "You've = You have，用 haven't" },
  { tier: 2, s: 'There is a boat at the dock, ___?', a: "isn't there", wrong: ["isn't it", 'is there'], zh: '碼頭有一艘船，不是嗎？', why: 'there is 的附加問句保留 there' },
  { tier: 2, s: "Ben wasn't at home, ___?", a: 'was he', wrong: ["wasn't he", 'did he'], zh: 'Ben 當時不在家，對吧？', why: "wasn't 對應肯定的 was" },
  { tier: 2, s: 'She has finished her drawing, ___?', a: "hasn't she", wrong: ["doesn't she", "isn't she"], zh: '她已經畫完了，對吧？', why: "現在完成式用 hasn't" },
  { tier: 2, s: "The children didn't break the jar, ___?", a: 'did they', wrong: ["didn't they", 'do they'], zh: '孩子們沒有打破罐子，對吧？', why: "didn't 對應肯定的 did" },
  { tier: 3, s: "I'm your partner today, ___?", a: "aren't I", wrong: ['am I', "isn't it"], zh: '今天我是你的搭檔，對吧？', why: "I am 的附加問句習慣用 aren't I" },
  { tier: 3, s: "Let's cross the river, ___?", a: 'shall we', wrong: ['do we', "don't we"], zh: '我們過河吧，好嗎？', why: "Let's 開頭用 shall we" },
  { tier: 3, s: 'Close the gate behind you, ___?', a: 'will you', wrong: ['do you', 'are you'], zh: '請隨手關上大門，好嗎？', why: '祈使句用 will you' },
  { tier: 3, s: 'Nobody was hurt, ___?', a: 'were they', wrong: ["weren't they", 'was nobody'], zh: '沒有人受傷，對吧？', why: 'Nobody 是否定，附加問句用肯定，代名詞用 they' },
  { tier: 3, s: 'He never tells lies, ___?', a: 'does he', wrong: ["doesn't he", "isn't he"], zh: '他從不說謊，對吧？', why: 'never 有否定意思，後面用肯定' },
  { tier: 3, s: 'Everyone enjoyed the show, ___?', a: "didn't they", wrong: ["don't they", "wasn't it"], zh: '大家都很喜歡這場表演，對吧？', why: "everyone 用 they 代替，過去式用 didn't" },
];

RELIC_PUZ.drums = [
  { tier: 1, w: 'table', syl: ['ta', 'ble'], stress: 0, zh: '桌子' },
  { tier: 1, w: 'about', syl: ['a', 'bout'], stress: 1, zh: '關於' },
  { tier: 1, w: 'begin', syl: ['be', 'gin'], stress: 1, zh: '開始' },
  { tier: 1, w: 'water', syl: ['wa', 'ter'], stress: 0, zh: '水' },
  { tier: 1, w: 'hotel', syl: ['ho', 'tel'], stress: 1, zh: '旅館' },
  { tier: 1, w: 'window', syl: ['win', 'dow'], stress: 0, zh: '窗戶' },
  { tier: 1, w: 'machine', syl: ['ma', 'chine'], stress: 1, zh: '機器' },
  { tier: 2, w: 'banana', syl: ['ba', 'na', 'na'], stress: 1, zh: '香蕉' },
  { tier: 2, w: 'elephant', syl: ['el', 'e', 'phant'], stress: 0, zh: '大象' },
  { tier: 2, w: 'tomorrow', syl: ['to', 'mor', 'row'], stress: 1, zh: '明天' },
  { tier: 2, w: 'computer', syl: ['com', 'put', 'er'], stress: 1, zh: '電腦' },
  { tier: 2, w: 'remember', syl: ['re', 'mem', 'ber'], stress: 1, zh: '記得' },
  { tier: 2, w: 'beautiful', syl: ['beau', 'ti', 'ful'], stress: 0, zh: '美麗的' },
  { tier: 2, w: 'volcano', syl: ['vol', 'ca', 'no'], stress: 1, zh: '火山' },
  { tier: 3, w: 'photography', syl: ['pho', 'tog', 'ra', 'phy'], stress: 1, zh: '攝影' },
  { tier: 3, w: 'information', syl: ['in', 'for', 'ma', 'tion'], stress: 2, zh: '資訊' },
  { tier: 3, w: 'invisible', syl: ['in', 'vis', 'i', 'ble'], stress: 1, zh: '看不見的' },
  { tier: 3, w: 'watermelon', syl: ['wa', 'ter', 'mel', 'on'], stress: 0, zh: '西瓜' },
  { tier: 3, w: 'experiment', syl: ['ex', 'per', 'i', 'ment'], stress: 1, zh: '實驗' },
  { tier: 3, w: 'population', syl: ['pop', 'u', 'la', 'tion'], stress: 2, zh: '人口' },
];

RELIC_PUZ.decrees = [
  { tier: 1, sit: '牌子寫著「禁止進入」', s: 'The sign says NO ENTRY. You ___ go in.', a: "mustn't", wrong: ['must', 'should'], zh: '牌子寫著禁止進入，你不可以進去。', why: "禁止的事用 mustn't" },
  { tier: 1, sit: '小鳥有一雙翅膀，會飛', s: 'A bird has wings. It ___ fly.', a: 'can', wrong: ["can't", "shouldn't"], zh: '鳥有翅膀，牠會飛。', why: '能力用 can' },
  { tier: 1, sit: '魚沒有腳，爬不了樹', s: 'A fish has no legs. It ___ climb a tree.', a: "can't", wrong: ['can', 'must'], zh: '魚沒有腳，牠爬不了樹。', why: "做不到用 can't" },
  { tier: 1, sit: '紅燈亮了，規定要停下', s: 'The light is red. We ___ wait.', a: 'must', wrong: ["mustn't", "shouldn't"], zh: '紅燈了，我們必須等。', why: '規定必須做的事用 must' },
  { tier: 1, sit: '朋友很累，給他建議', s: 'You look very tired. You ___ get some rest.', a: 'should', wrong: ["can't", "shouldn't"], zh: '你看起來很累，應該休息一下。', why: '給建議用 should' },
  { tier: 1, sit: '上了一夏天課，會游泳了', s: 'I took lessons all summer, so now I ___ swim.', a: 'can', wrong: ["can't", "mustn't"], zh: '我上了整個夏天的課，現在會游泳了。', why: '學會的能力用 can' },
  { tier: 1, sit: '糖吃太多對牙齒不好', s: 'Sweets are bad for your teeth. You ___ eat too many.', a: "shouldn't", wrong: ['should', 'must'], zh: '甜食對牙齒不好，你不應該吃太多。', why: "勸人不要做用 shouldn't" },
  { tier: 2, sit: '明天週日，可以睡晚一點', s: 'Tomorrow is Sunday, so you ___ get up early.', a: "don't have to", wrong: ["mustn't", 'had better'], zh: '明天是星期天，你不必早起。', why: "不必做是 don't have to，禁止才用 mustn't" },
  { tier: 2, sit: '圖書館嚴禁大聲喊叫', s: 'This is a library. You ___ shout in here.', a: "mustn't", wrong: ["don't have to", 'might'], zh: '這裡是圖書館，不可以在這裡大叫。', why: "嚴格禁止用 mustn't" },
  { tier: 2, sit: '天色很暗，可能下雨', s: 'Take an umbrella. It ___ rain later.', a: 'might', wrong: ["can't", "mustn't"], zh: '帶把傘吧，等一下可能會下雨。', why: '不確定的可能性用 might' },
  { tier: 2, sit: '很有禮貌地向老師借筆', s: '___ I borrow your pencil, please?', a: 'May', wrong: ['Must', 'Am'], zh: '請問我可以借您的鉛筆嗎？', why: '禮貌地請求許可用 May I' },
  { tier: 2, sit: '公車快開了，勸他快點', s: 'The bus leaves soon. You ___ hurry.', a: 'had better', wrong: ["don't have to", "mustn't"], zh: '公車快開了，你最好快一點。', why: '強烈勸告用 had better' },
  { tier: 2, sit: '牙痛不能拖，快去看醫生', s: 'Your tooth hurts. You ___ wait; see a dentist now.', a: "shouldn't", wrong: ['should', 'had better'], zh: '你牙痛，不該再等了，現在就去看牙醫。', why: "不該做的事用 shouldn't" },
  { tier: 2, sit: '午餐免費供應，不必自備', s: 'Lunch is free here, so we ___ bring any food.', a: "don't have to", wrong: ["mustn't", 'had better'], zh: '這裡午餐免費，我們不必帶食物。', why: "沒有必要是 don't have to" },
  { tier: 3, sit: '她一整天都沒吃東西', s: 'She has not eaten all day. She ___ be very hungry.', a: 'must', wrong: ["can't", "shouldn't"], zh: '她整天沒吃東西，一定很餓。', why: '有根據的肯定推測用 must' },
  { tier: 3, sit: '剛剛才在市場看到他', s: 'I saw Leo at the market a minute ago. He ___ be at home.', a: "can't", wrong: ['must', 'has to'], zh: '一分鐘前我在市場看到 Leo，他不可能在家。', why: "有根據的否定推測用 can't" },
  { tier: 3, sit: '早上地面全濕了', s: 'The ground is wet. It ___ rained last night.', a: 'must have', wrong: ["can't have", 'must'], zh: '地上是濕的，昨晚一定下過雨。', why: '推測過去用 must have + 過去分詞' },
  { tier: 3, sit: '沒念書考壞了，很後悔', s: 'I failed the test. I ___ studied harder.', a: 'should have', wrong: ['must have', "can't have"], zh: '我考不及格，早該更用功的。', why: '後悔沒做的事用 should have' },
  { tier: 3, sit: '剛剛差點從屋頂摔下來', s: 'Be careful next time! You ___ fallen off the roof.', a: 'could have', wrong: ['should have', "can't have"], zh: '下次小心！你剛才可能會從屋頂掉下去。', why: '差點發生的事用 could have' },
  { tier: 3, sit: '不確定鑰匙放在哪裡', s: 'I am not sure where my key is. I ___ left it on the bus.', a: 'might have', wrong: ["can't have", 'should have'], zh: '我不確定鑰匙在哪，可能掉在公車上了。', why: '不確定的過去推測用 might have' },
];

RELIC_PUZ.twins = [
  { tier: 1, s: "I can't ___ you. Speak up, please.", a: 'hear', wrong: ['here'], zh: '我聽不到你，請大聲一點。', azh: '聽見', wzh: ['這裡'] },
  { tier: 1, s: 'We swim in the ___ every summer.', a: 'sea', wrong: ['see'], zh: '我們每年夏天都在海裡游泳。', azh: '海', wzh: ['看見'] },
  { tier: 1, s: 'Please ___ your name on this card.', a: 'write', wrong: ['right'], zh: '請把你的名字寫在這張卡片上。', azh: '寫', wzh: ['正確的、右邊'] },
  { tier: 1, s: 'The ___ rises early in summer.', a: 'sun', wrong: ['son'], zh: '夏天太陽很早升起。', azh: '太陽', wzh: ['兒子'] },
  { tier: 1, s: 'She has ___ cats and a parrot.', a: 'two', wrong: ['too', 'to'], zh: '她有兩隻貓和一隻鸚鵡。', azh: '兩個', wzh: ['太、也', '到、向'] },
  { tier: 1, s: 'This soup is ___ hot to drink.', a: 'too', wrong: ['two', 'to'], zh: '這碗湯太燙了，喝不下。', azh: '太', wzh: ['兩個', '到、向'] },
  { tier: 1, s: 'Come ___ and look at the boat.', a: 'here', wrong: ['hear'], zh: '過來這裡看看這艘船。', azh: '這裡', wzh: ['聽見'] },
  { tier: 2, s: '___ going to be late again.', a: "They're", wrong: ['Their', 'There'], zh: '他們又要遲到了。', azh: '他們是（They are）', wzh: ['他們的', '那裡'] },
  { tier: 2, s: 'The birds are building ___ nest.', a: 'their', wrong: ['there', "they're"], zh: '那些鳥正在築牠們的巢。', azh: '牠們的', wzh: ['那裡', '他們是'] },
  { tier: 2, s: 'Is that ___ bag on the chair?', a: 'your', wrong: ["you're"], zh: '椅子上那個是你的袋子嗎？', azh: '你的', wzh: ['你是（you are）'] },
  { tier: 2, s: 'The dog is wagging ___ tail.', a: 'its', wrong: ["it's"], zh: '那隻狗在搖牠的尾巴。', azh: '牠的', wzh: ['牠是（it is）'] },
  { tier: 2, s: '___ coat is this?', a: 'Whose', wrong: ["Who's"], zh: '這是誰的外套？', azh: '誰的', wzh: ['誰是（who is）'] },
  { tier: 2, s: 'I want to ___ a new drum.', a: 'buy', wrong: ['by', 'bye'], zh: '我想買一個新鼓。', azh: '購買', wzh: ['在旁邊、藉由', '再見'] },
  { tier: 2, s: 'She waved and called, "___! See you soon!"', a: 'Bye', wrong: ['By', 'Buy'], zh: '她揮手喊道：「掰掰！很快再見！」', azh: '再見', wzh: ['在旁邊、藉由', '購買'] },
  { tier: 3, s: 'We will go ___ it rains or not.', a: 'whether', wrong: ['weather'], zh: '不管下不下雨，我們都會去。', azh: '是否', wzh: ['天氣'] },
  { tier: 3, s: 'He ate a ___ of mango cake.', a: 'piece', wrong: ['peace'], zh: '他吃了一塊芒果蛋糕。', azh: '一塊', wzh: ['和平'] },
  { tier: 3, s: 'The boy ___ a stone into the river.', a: 'threw', wrong: ['through'], zh: '男孩把一顆石頭丟進河裡。', azh: '丟（過去式）', wzh: ['穿過'] },
  { tier: 3, s: 'Nobody is ___ to touch the crown.', a: 'allowed', wrong: ['aloud'], zh: '沒有人可以碰那頂王冠。', azh: '被允許', wzh: ['出聲地'] },
  { tier: 3, s: 'We ___ the old temple on our way home.', a: 'passed', wrong: ['past'], zh: '我們回家路上經過了那座古廟。', azh: '經過（過去式）', wzh: ['過去'] },
  { tier: 3, s: 'The ___ of our school gave a speech.', a: 'principal', wrong: ['principle'], zh: '我們學校的校長發表了演說。', azh: '校長', wzh: ['原則'] },
];
