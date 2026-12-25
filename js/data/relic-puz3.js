/* ===== 秘境遠征 puzzle content, expansion v3 =====
   Adds six keys to RELIC_PUZ. Every entry has tier 1-3; each must have exactly
   ONE acceptable answer. All zh is Traditional Chinese.

   wheels  { tier, s, forms:[4], a, zh, why }
           `s` has one "___"; `a` indexes `forms`. A form may be two or more
           words ("will visit"). Spoken after locking: s with ___ replaced by
           forms[a] (guard the capital when the gap starts the sentence: the
           forms there are already capitalised).
   abacus  { tier, say, digits, zh, fmt? }
           `digits` is a string of 3-5 digits, one per dial. fmt 'price' and
           'dec' both put the point before the LAST TWO digits (1250 = 12.50,
           314 = 3.14). Spoken: exactly `say`.
   urns    { tier, zh, urns:[2-3 labels], tiles:[6 of { w, u }], note }
           `u` indexes `urns`. A tile containing "___" is a frame: the urn label
           fills it. For -ed/-ing the blank is a word ending. Nothing spoken.
   knots   { tier, a, b, conj, wrong:[3], zh }
           The sentence is a + ' ' + conj + ' ' + b. Spoken after tying.
   oracle  { tier, q, a, wrong:[2], zh, azh }
           `q` spoken by the keeper; `a` spoken by the guide after solving.
           zh translates q, azh translates a.
   tablet  { tier, words, bad, fix, wrong:[2], zh, why }
           One stone per entry of `words` (punctuation stays on its word);
           words[bad] is the only mistake and only `fix` repairs it. Spoken only
           after solving: the words joined, with words[bad] replaced by fix.
*/

RELIC_PUZ.wheels = [
  { tier: 1, s: 'She ___ to the market yesterday.', forms: ['goes', 'went', 'gone', 'going'], a: 1, zh: '她昨天去了市場。', why: 'yesterday → 過去式' },
  { tier: 1, s: 'Every morning now, he ___ milk for breakfast.', forms: ['drink', 'drinks', 'drinking', 'to drink'], a: 1, zh: '他現在每天早上喝牛奶當早餐。', why: '現在的習慣，主詞 he → drinks' },
  { tier: 1, s: 'We ___ our grandmother next Sunday.', forms: ['visited', 'will visit', 'visiting', 'have visited'], a: 1, zh: '我們下星期天會去看奶奶。', why: 'next Sunday → will + 原形' },
  { tier: 1, s: 'I ___ a strange noise last night.', forms: ['hear', 'heard', 'hearing', 'have heard'], a: 1, zh: '我昨晚聽到一個奇怪的聲音。', why: 'last night → 過去式' },
  { tier: 1, s: 'The sun ___ in the east every day.', forms: ['rise', 'rises', 'to rise', 'rising'], a: 1, zh: '太陽每天從東方升起。', why: '不變的事實用現在式；the sun → rises' },
  { tier: 1, s: 'They ___ in Tainan two years ago.', forms: ['live', 'lived', 'living', 'have lived'], a: 1, zh: '他們兩年前住在台南。', why: 'two years ago → 過去式' },
  { tier: 1, s: 'My father ___ dinner for us tomorrow evening.', forms: ['cooked', 'will cook', 'cooking', 'has cooked'], a: 1, zh: '我爸爸明天晚上會煮晚餐給我們吃。', why: 'tomorrow → will + 原形' },
  { tier: 1, s: '___ you see the parade last Saturday?', forms: ['Do', 'Did', 'Does', 'Are'], a: 1, zh: '你上星期六看到遊行了嗎？', why: 'last Saturday → 用 Did 問' },
  { tier: 2, s: 'Be quiet! The baby ___.', forms: ['sleeping', 'is sleeping', 'sleep', 'was sleep'], a: 1, zh: '安靜！寶寶正在睡覺。', why: '此刻正在發生 → is + V-ing' },
  { tier: 2, s: 'I ___ here since 2020.', forms: ['live', 'have lived', 'am living', 'lived'], a: 1, zh: '我從 2020 年起就住在這裡。', why: 'since → 現在完成式' },
  { tier: 2, s: 'She ___ her homework already.', forms: ['finish', 'has finished', 'finishing', 'is finish'], a: 1, zh: '她已經寫完功課了。', why: 'already → has + 過去分詞' },
  { tier: 2, s: 'We ___ each other for ten years.', forms: ['know', 'have known', 'are knowing', 'knowing'], a: 1, zh: '我們認識彼此十年了。', why: '持續到現在的 for → 現在完成式' },
  { tier: 2, s: 'When I called, he ___ a shower.', forms: ['takes', 'was taking', 'is taking', 'has taken'], a: 1, zh: '我打電話時，他正在洗澡。', why: '過去某一刻正在做 → was + V-ing' },
  { tier: 2, s: 'Listen! Someone ___ at the door.', forms: ['knock', 'is knocking', 'knocking', 'are knocking'], a: 1, zh: '你聽！有人在敲門。', why: '此刻正在發生，someone 用 is' },
  { tier: 2, s: 'Have you ever ___ a real camel?', forms: ['see', 'saw', 'seen', 'seeing'], a: 2, zh: '你曾經看過真正的駱駝嗎？', why: 'Have you ever + 過去分詞' },
  { tier: 2, s: 'They ___ for the bus for an hour, and it is still not here.', forms: ['wait', 'have been waiting', 'are waiting', 'were waited'], a: 1, zh: '他們等公車等了一個小時，車還沒來。', why: '從過去一直等到現在 → have been + V-ing' },
  { tier: 3, s: 'This bridge ___ more than a hundred years ago.', forms: ['built', 'was built', 'has been built', 'is building'], a: 1, zh: '這座橋是一百多年前建造的。', why: '橋是被建造的，又有 ago → was built' },
  { tier: 3, s: 'By the time we arrived, the ship ___.', forms: ['leaves', 'had left', 'has left', 'leaving'], a: 1, zh: '我們到達時，船已經開走了。', why: '比過去更早發生 → had + 過去分詞' },
  { tier: 3, s: 'If it rains tomorrow, we ___ at home.', forms: ['stayed', 'will stay', 'would stay', 'have stayed'], a: 1, zh: '如果明天下雨，我們會待在家。', why: '真實條件句：if 現在式，主句 will' },
  { tier: 3, s: 'If I ___ you, I would take the other road.', forms: ['am', 'were', 'will be', 'have been'], a: 1, zh: '如果我是你，我會走另一條路。', why: '與事實相反 → If I were you' },
  { tier: 3, s: 'The letters ___ by the guard every morning.', forms: ['deliver', 'are delivered', 'delivering', 'are delivering'], a: 1, zh: '這些信每天早上由衛兵送達。', why: '信是被送的 → are + 過去分詞' },
  { tier: 3, s: 'If she had studied the map, she ___ the way.', forms: ['will not lose', 'would not have lost', 'does not lose', 'has not lost'], a: 1, zh: '如果她研究過地圖，就不會迷路了。', why: '與過去事實相反 → would have + 過去分詞' },
  { tier: 3, s: 'The thief ___ by the police last week.', forms: ['caught', 'was caught', 'has caught', 'is catching'], a: 1, zh: '那個小偷上星期被警察抓到了。', why: '被抓 + last week → was caught' },
  { tier: 3, s: 'He told me that he ___ the film before.', forms: ['sees', 'had seen', 'will see', 'seeing'], a: 1, zh: '他告訴我他以前看過那部電影。', why: '比 told 更早的事 → had seen' },
];

RELIC_PUZ.abacus = [
  { tier: 1, say: 'three hundred and fifty-two', digits: '352', zh: '三百五十二' },
  { tier: 1, say: 'seven hundred and fifteen', digits: '715', zh: '七百一十五' },
  { tier: 1, say: 'a hundred and five', digits: '105', zh: '一百零五' },
  { tier: 1, say: 'four hundred and thirty', digits: '430', zh: '四百三十' },
  { tier: 1, say: 'eight hundred and nineteen', digits: '819', zh: '八百一十九' },
  { tier: 1, say: 'six hundred and sixty-four', digits: '664', zh: '六百六十四' },
  { tier: 1, say: 'two hundred and ninety', digits: '290', zh: '兩百九十' },
  { tier: 2, say: 'four thousand two hundred and fifteen', digits: '4215', zh: '四千兩百一十五' },
  { tier: 2, say: 'six thousand and eighty', digits: '6080', zh: '六千零八十' },
  { tier: 2, say: 'nineteen eighty-four', digits: '1984', zh: '1984 年' },
  { tier: 2, say: 'two thousand and six', digits: '2006', zh: '2006 年' },
  { tier: 2, say: 'twelve dollars fifty', digits: '1250', zh: '12.50 元', fmt: 'price' },
  { tier: 2, say: 'nine dollars ninety-nine', digits: '999', zh: '9.99 元', fmt: 'price' },
  { tier: 2, say: 'seventeen seventy', digits: '1770', zh: '1770 年' },
  { tier: 3, say: 'thirteen thousand and fifty', digits: '13050', zh: '一萬三千零五十' },
  { tier: 3, say: 'fifty thousand four hundred', digits: '50400', zh: '五萬零四百' },
  { tier: 3, say: 'ninety thousand and nine', digits: '90009', zh: '九萬零九' },
  { tier: 3, say: 'three point one four', digits: '314', zh: '3.14', fmt: 'dec' },
  { tier: 3, say: 'sixteen point zero five', digits: '1605', zh: '16.05', fmt: 'dec' },
  { tier: 3, say: 'the one hundred and twenty-third', digits: '123', zh: '第一百二十三（個）' },
];

RELIC_PUZ.urns = [
  { tier: 1, zh: '時間介系詞：放進 in、on 或 at', urns: ['in', 'on', 'at'], tiles: [{ w: 'July', u: 0 }, { w: 'Monday', u: 1 }, { w: "seven o'clock", u: 2 }, { w: '2025', u: 0 }, { w: 'my birthday', u: 1 }, { w: 'noon', u: 2 }], note: 'in 月份年份；on 某一天；at 時刻' },
  { tier: 1, zh: '位置介系詞：空格該填哪一個？', urns: ['in', 'on', 'at'], tiles: [{ w: 'live ___ Japan', u: 0 }, { w: 'a poster ___ the wall', u: 1 }, { w: 'He is not ___ home.', u: 2 }, { w: 'milk ___ the cup', u: 0 }, { w: 'a fly ___ the ceiling', u: 1 }, { w: 'meet ___ the front door', u: 2 }], note: 'in 在裡面或大地方；on 在表面上；at 在某一點' },
  { tier: 1, zh: '放進 a 或 an 的甕', urns: ['a', 'an'], tiles: [{ w: 'apple', u: 1 }, { w: 'banana', u: 0 }, { w: 'umbrella', u: 1 }, { w: 'uniform', u: 0 }, { w: 'hour', u: 1 }, { w: 'university', u: 0 }], note: '看開頭的「聲音」：an hour，a uniform' },
  { tier: 1, zh: 'much 還是 many？', urns: ['much', 'many'], tiles: [{ w: 'water', u: 0 }, { w: 'books', u: 1 }, { w: 'money', u: 0 }, { w: 'friends', u: 1 }, { w: 'homework', u: 0 }, { w: 'people', u: 1 }], note: '不可數用 much，可數複數用 many' },
  { tier: 1, zh: 'make 還是 do？', urns: ['make', 'do'], tiles: [{ w: 'a mistake', u: 0 }, { w: 'homework', u: 1 }, { w: 'a noise', u: 0 }, { w: 'the laundry', u: 1 }, { w: 'a wish', u: 0 }, { w: 'exercise', u: 1 }], note: 'make 多半是「做出」，do 多半是「執行」' },
  { tier: 2, zh: 'say 還是 tell？', urns: ['say', 'tell'], tiles: [{ w: '___ hello', u: 0 }, { w: '___ me the way', u: 1 }, { w: '___ sorry', u: 0 }, { w: '___ a lie', u: 1 }, { w: '___ goodbye', u: 0 }, { w: '___ a story', u: 1 }], note: 'tell 後面常接人、謊話、故事' },
  { tier: 2, zh: '空格的字尾是 -ed 還是 -ing？', urns: ['-ed', '-ing'], tiles: [{ w: 'I am interest___ in maps.', u: 0 }, { w: 'a very interest___ book', u: 1 }, { w: 'We were surpris___ at the news.', u: 0 }, { w: 'What a surpris___ answer!', u: 1 }, { w: 'She was excit___ about the trip.', u: 0 }, { w: 'That was an amaz___ show.', u: 1 }], note: '-ed 是人的感受，-ing 是事物給人的感覺' },
  { tier: 2, zh: 'since 還是 for？', urns: ['since', 'for'], tiles: [{ w: '___ Monday', u: 0 }, { w: '___ two hours', u: 1 }, { w: '___ 2020', u: 0 }, { w: '___ a long time', u: 1 }, { w: '___ I was six', u: 0 }, { w: '___ three weeks', u: 1 }], note: 'since 接起點，for 接一段時間' },
  { tier: 2, zh: 'a few 還是 a little？', urns: ['a few', 'a little'], tiles: [{ w: 'apples', u: 0 }, { w: 'water', u: 1 }, { w: 'coins', u: 0 }, { w: 'salt', u: 1 }, { w: 'questions', u: 0 }, { w: 'help', u: 1 }], note: '可數用 a few，不可數用 a little' },
  { tier: 2, zh: 'There is 還是 There are？', urns: ['There is', 'There are'], tiles: [{ w: '___ a map on the wall.', u: 0 }, { w: '___ two lamps by the door.', u: 1 }, { w: '___ some milk in the jar.', u: 0 }, { w: '___ many people here.', u: 1 }, { w: '___ a lot of sand in my shoe.', u: 0 }, { w: '___ some children outside.', u: 1 }], note: '看後面的名詞是單數、不可數還是複數' },
  { tier: 2, zh: 'play 還是 go？', urns: ['play', 'go'], tiles: [{ w: 'tennis', u: 0 }, { w: 'swimming', u: 1 }, { w: 'chess', u: 0 }, { w: 'fishing', u: 1 }, { w: 'the piano', u: 0 }, { w: 'shopping', u: 1 }], note: '球類、棋類、樂器用 play；V-ing 活動常用 go' },
  { tier: 3, zh: 'so 還是 such？', urns: ['so', 'such'], tiles: [{ w: 'The water is ___ cold.', u: 0 }, { w: 'They are ___ nice people.', u: 1 }, { w: 'I have never seen ___ many stars.', u: 0 }, { w: 'It was ___ a long road.', u: 1 }, { w: 'The tower is ___ tall.', u: 0 }, { w: 'That is ___ good advice.', u: 1 }], note: 'so 接形容詞或 many；such 接名詞片語' },
  { tier: 3, zh: 'raise 還是 rise？', urns: ['raise', 'rise'], tiles: [{ w: 'Please ___ your hand.', u: 0 }, { w: 'The sun will ___ soon.', u: 1 }, { w: 'They want to ___ money for the school.', u: 0 }, { w: 'Smoke began to ___.', u: 1 }, { w: '___ the flag at dawn.', u: 0 }, { w: 'Prices may ___ next year.', u: 1 }], note: 'raise 要接受詞，rise 自己上升' },
  { tier: 3, zh: 'borrow 還是 lend？', urns: ['borrow', 'lend'], tiles: [{ w: 'Can I ___ your pen?', u: 0 }, { w: 'Can you ___ me your pen?', u: 1 }, { w: 'I need to ___ some money from her.', u: 0 }, { w: 'She will ___ her bike to Tom.', u: 1 }, { w: 'You can ___ books from the library.', u: 0 }, { w: 'The library will ___ you three books.', u: 1 }], note: 'borrow 是借入，lend 是借出' },
  { tier: 3, zh: 'to go 還是 going？', urns: ['to go', 'going'], tiles: [{ w: 'I want ___ there.', u: 0 }, { w: 'I enjoy ___ there.', u: 1 }, { w: 'We decided ___ there.', u: 0 }, { w: 'He keeps ___ there.', u: 1 }, { w: 'They hope ___ there.', u: 0 }, { w: 'Would you mind ___ there?', u: 1 }], note: 'want、decide、hope 接 to V；enjoy、keep、mind 接 V-ing' },
  { tier: 3, zh: 'because 還是 because of？', urns: ['because', 'because of'], tiles: [{ w: 'We stayed in ___ it was raining.', u: 0 }, { w: 'We stayed in ___ the storm.', u: 1 }, { w: 'She smiled ___ she was happy.', u: 0 }, { w: 'The game stopped ___ a dog.', u: 1 }, { w: 'He is late ___ he missed the bus.', u: 0 }, { w: 'They rested ___ the heat.', u: 1 }], note: 'because 接句子，because of 接名詞' },
];

RELIC_PUZ.knots = [
  { tier: 1, a: 'He ate three bowls of rice', b: 'he was very hungry.', conj: 'because', wrong: ['so', 'although', 'unless'], zh: '他吃了三碗飯，因為他很餓。' },
  { tier: 1, a: 'We lit the lamps', b: 'the cave was dark.', conj: 'because', wrong: ['so', 'although', 'unless'], zh: '我們點了燈，因為洞穴很暗。' },
  { tier: 1, a: 'She drank a lot of water', b: 'she was thirsty.', conj: 'because', wrong: ['so', 'although', 'unless'], zh: '她喝了很多水，因為她口渴了。' },
  { tier: 1, a: 'The box was very heavy', b: 'I could not lift it.', conj: 'so', wrong: ['because', 'although', 'unless'], zh: '箱子很重，所以我抬不起來。' },
  { tier: 1, a: 'My shoes were full of holes', b: 'I bought a new pair.', conj: 'so', wrong: ['because', 'unless', 'if'], zh: '我的鞋子破洞連連，所以我買了一雙新的。' },
  { tier: 1, a: 'He is very small', b: 'he is very strong.', conj: 'but', wrong: ['so', 'because', 'unless'], zh: '他個子很小，但是力氣很大。' },
  { tier: 1, a: 'The old map looks simple', b: 'it is very hard to read.', conj: 'but', wrong: ['so', 'because', 'unless'], zh: '這張舊地圖看起來簡單，但是很難讀懂。' },
  { tier: 2, a: 'She swam in the lake yesterday', b: 'the water was freezing.', conj: 'although', wrong: ['so', 'unless', 'because'], zh: '雖然水冷得要命，她昨天還是在湖裡游泳。' },
  { tier: 2, a: 'He went out in a T-shirt this morning', b: 'it was snowing.', conj: 'although', wrong: ['so', 'unless', 'because'], zh: '雖然在下雪，他今天早上還是穿 T 恤出門。' },
  { tier: 2, a: 'She carried the bag all the way home', b: 'it was very heavy.', conj: 'although', wrong: ['so', 'unless', 'as soon as'], zh: '雖然袋子很重，她還是一路提回家。' },
  { tier: 2, a: 'Put on a coat', b: 'you feel cold.', conj: 'if', wrong: ['unless', 'although', 'so'], zh: '如果你覺得冷，就穿上外套。' },
  { tier: 2, a: 'You will miss the boat', b: 'you hurry.', conj: 'unless', wrong: ['because', 'so', 'until'], zh: '除非你快一點，否則會錯過船。' },
  { tier: 2, a: 'The fire will go out', b: 'someone adds more wood.', conj: 'unless', wrong: ['because', 'so', 'until'], zh: '除非有人添柴，否則火會熄滅。' },
  { tier: 2, a: 'Do not open your eyes', b: 'I finish counting.', conj: 'until', wrong: ['so', 'but', 'because'], zh: '在我數完之前，不要睜開眼睛。' },
  { tier: 3, a: 'Someone took my bag', b: 'I was asleep.', conj: 'while', wrong: ['so', 'unless', 'until'], zh: '我睡著的時候，有人拿走了我的袋子。' },
  { tier: 3, a: 'Please watch the fire', b: 'I fetch some water.', conj: 'while', wrong: ['but', 'because', 'although'], zh: '我去打水的時候，請幫忙看著火。' },
  { tier: 3, a: 'We will leave', b: 'the rain stops.', conj: 'as soon as', wrong: ['so', 'but', 'although'], zh: '雨一停，我們就出發。' },
  { tier: 3, a: 'Call me', b: 'you reach the village.', conj: 'as soon as', wrong: ['because', 'but', 'although'], zh: '你一到村子就打電話給我。' },
  { tier: 3, a: 'He stopped to help us yesterday', b: 'he was in a great hurry.', conj: 'even though', wrong: ['until', 'unless', 'if'], zh: '儘管非常趕時間，他昨天還是停下來幫我們。' },
  { tier: 3, a: 'You cannot enter the hall', b: 'you show your ticket.', conj: 'unless', wrong: ['because', 'so', 'as soon as'], zh: '除非出示門票，否則不能進入大廳。' },
];

RELIC_PUZ.oracle = [
  { tier: 1, q: 'How are you today?', a: "I'm fine, thanks.", wrong: ["I'm ten years old.", 'Yes, I am.'], zh: '你今天好嗎？', azh: '我很好，謝謝。' },
  { tier: 1, q: 'Thank you so much!', a: "You're welcome.", wrong: ['No, thanks.', 'Yes, please.'], zh: '非常謝謝你！', azh: '不客氣。' },
  { tier: 1, q: 'How old are you?', a: "I'm thirteen.", wrong: ["I'm very well.", 'Yes, I am old.'], zh: '你幾歲？', azh: '我十三歲。' },
  { tier: 1, q: 'Would you like some tea?', a: 'Yes, please.', wrong: ['Yes, I like.', "You're welcome."], zh: '你想喝點茶嗎？', azh: '好的，麻煩你。' },
  { tier: 1, q: 'Can you swim?', a: 'Yes, I can.', wrong: ['Yes, I do.', 'Yes, I am.'], zh: '你會游泳嗎？', azh: '是的，我會。' },
  { tier: 1, q: 'Nice to meet you.', a: 'Nice to meet you, too.', wrong: ["You're welcome.", 'Yes, please.'], zh: '很高興認識你。', azh: '我也很高興認識你。' },
  { tier: 1, q: 'What day is it today?', a: "It's Friday.", wrong: ["It's sunny.", "It's ten o'clock."], zh: '今天星期幾？', azh: '星期五。' },
  { tier: 2, q: 'Would you mind opening the window?', a: 'Not at all.', wrong: ['Yes, please.', "I'm fine, thank you."], zh: '你介意開一下窗戶嗎？', azh: '一點也不介意。' },
  { tier: 2, q: 'How do you do?', a: 'How do you do?', wrong: ['I do my homework.', 'By bus.'], zh: '您好（初次見面）。', azh: '您好。' },
  { tier: 2, q: 'Have you ever been to Japan?', a: "No, I haven't.", wrong: ["No, I didn't.", "No, I wasn't."], zh: '你去過日本嗎？', azh: '沒有，我沒去過。' },
  { tier: 2, q: "What's your new teacher like?", a: "She's kind and funny.", wrong: ['Yes, I like her.', 'She would like some tea.'], zh: '你的新老師是什麼樣的人？', azh: '她很親切又風趣。' },
  { tier: 2, q: 'What does your brother like?', a: 'He likes drawing.', wrong: ["He's tall and quiet.", 'Yes, he does.'], zh: '你哥哥喜歡什麼？', azh: '他喜歡畫畫。' },
  { tier: 2, q: 'How long have you lived here?', a: 'For five years.', wrong: ['Five years ago.', 'About five meters.'], zh: '你在這裡住多久了？', azh: '五年了。' },
  { tier: 2, q: 'Do you mind if I sit here?', a: 'No, go ahead.', wrong: ["Yes, I'd love to.", "I'm fine, thank you."], zh: '你介意我坐這裡嗎？', azh: '不介意，請坐。' },
  { tier: 3, q: 'Excuse me, do you have the time?', a: "It's a quarter to three.", wrong: ["Yes, I'm free all day.", 'About two hours.'], zh: '不好意思，請問現在幾點？', azh: '兩點四十五分。' },
  { tier: 3, q: 'What do you do?', a: "I'm a nurse.", wrong: ["I'm doing fine.", "I'm doing my homework."], zh: '你是做什麼工作的？', azh: '我是護理師。' },
  { tier: 3, q: "You haven't finished it, have you?", a: "No, I haven't.", wrong: ['No, I have.', "Yes, I haven't."], zh: '你還沒做完，對吧？', azh: '對，我還沒做完。' },
  { tier: 3, q: "How come you're so late?", a: 'I missed the bus.', wrong: ['By bus.', "Yes, I'm coming."], zh: '你怎麼這麼晚？', azh: '我錯過公車了。' },
  { tier: 3, q: 'Would you rather walk or take the boat?', a: "I'd rather take the boat.", wrong: ['Yes, I would rather.', "No, I wouldn't."], zh: '你想走路還是搭船？', azh: '我寧願搭船。' },
  { tier: 3, q: 'I passed the test!', a: 'Congratulations!', wrong: ['Bless you.', 'Never mind.'], zh: '我考過了！', azh: '恭喜！' },
];

RELIC_PUZ.tablet = [
  { tier: 1, words: ['She', "don't", 'like', 'spicy', 'food.'], bad: 1, fix: "doesn't", wrong: ["isn't", 'not'], zh: '她不喜歡辣的食物。', why: "主詞 she → doesn't" },
  { tier: 1, words: ['He', 'go', 'to', 'school', 'by', 'bike.'], bad: 1, fix: 'goes', wrong: ['going', 'gone'], zh: '他騎腳踏車上學。', why: '第三人稱單數現在式加 es' },
  { tier: 1, words: ['There', 'are', 'much', 'people', 'here.'], bad: 2, fix: 'many', wrong: ['lot', 'very'], zh: '這裡人很多。', why: 'people 是可數複數 → many' },
  { tier: 1, words: ['I', 'saw', 'a', 'elephant', 'yesterday.'], bad: 2, fix: 'an', wrong: ['these', 'many'], zh: '我昨天看到一頭大象。', why: '母音開頭用 an' },
  { tier: 1, words: ['My', 'sister', 'can', 'sings', 'very', 'well.'], bad: 3, fix: 'sing', wrong: ['singing', 'sang'], zh: '我妹妹唱歌很好聽。', why: 'can 後面接原形' },
  { tier: 1, words: ['We', 'went', 'to', 'the', 'park', 'in', 'Sunday.'], bad: 5, fix: 'on', wrong: ['at', 'to'], zh: '我們星期天去了公園。', why: '星期幾用 on' },
  { tier: 1, words: ['Where', 'does', 'your', 'parents', 'work?'], bad: 1, fix: 'do', wrong: ['is', 'are'], zh: '你的父母在哪裡工作？', why: 'parents 是複數 → do' },
  { tier: 2, words: ['This', 'box', 'is', 'more', 'bigger', 'than', 'that', 'one.'], bad: 3, fix: 'much', wrong: ['most', 'very'], zh: '這個箱子比那個大得多。', why: 'bigger 已經是比較級，不能再加 more' },
  { tier: 2, words: ['Last', 'night', 'I', 'seen', 'that', 'film.'], bad: 3, fix: 'saw', wrong: ['see', 'seeing'], zh: '昨晚我看了那部電影。', why: '過去時間用過去式 saw' },
  { tier: 2, words: ['She', 'is', 'interested', 'on', 'old', 'maps.'], bad: 3, fix: 'in', wrong: ['at', 'for'], zh: '她對古地圖很有興趣。', why: 'interested in' },
  { tier: 2, words: ['We', 'have', 'lived', 'here', 'since', 'five', 'years.'], bad: 4, fix: 'for', wrong: ['from', 'at'], zh: '我們在這裡住了五年。', why: '一段時間用 for' },
  { tier: 2, words: ['The', 'news', 'are', 'very', 'exciting', 'today.'], bad: 2, fix: 'is', wrong: ['am', 'be'], zh: '今天的消息很令人興奮。', why: 'news 是不可數名詞' },
  { tier: 2, words: ['I', 'look', 'forward', 'to', 'see', 'you.'], bad: 4, fix: 'seeing', wrong: ['saw', 'seen'], zh: '我期待見到你。', why: 'look forward to + V-ing' },
  { tier: 2, words: ['Everyone', 'in', 'the', 'team', 'were', 'happy.'], bad: 4, fix: 'was', wrong: ['are', 'be'], zh: '隊裡的每個人都很開心。', why: 'everyone 當單數看' },
  { tier: 3, words: ['The', 'bridge', 'was', 'build', 'a', 'hundred', 'years', 'ago.'], bad: 3, fix: 'built', wrong: ['builds', 'to'], zh: '這座橋是一百年前蓋的。', why: '被動語態 was + 過去分詞' },
  { tier: 3, words: ['She', 'is', 'one', 'of', 'the', 'best', 'singer', 'in', 'town.'], bad: 6, fix: 'singers', wrong: ['sing', 'sang'], zh: '她是鎮上最棒的歌手之一。', why: 'one of the + 複數名詞' },
  { tier: 3, words: ['I', 'am', 'used', 'to', 'get', 'up', 'early.'], bad: 4, fix: 'getting', wrong: ['got', 'gets'], zh: '我習慣早起。', why: 'be used to + V-ing' },
  { tier: 3, words: ['The', 'man', 'which', 'helped', 'us', 'is', 'my', 'uncle.'], bad: 2, fix: 'who', wrong: ['whose', 'whom'], zh: '幫助我們的那個人是我叔叔。', why: '指人當主詞用 who' },
  { tier: 3, words: ['I', 'wish', 'I', 'can', 'fly', 'like', 'a', 'bird.'], bad: 3, fix: 'could', wrong: ['will', 'am'], zh: '真希望我能像鳥一樣飛。', why: 'wish 後面用過去式助動詞' },
  { tier: 3, words: ['Neither', 'the', 'map', 'or', 'the', 'key', 'was', 'there.'], bad: 3, fix: 'nor', wrong: ['and', 'but'], zh: '地圖和鑰匙都不在那裡。', why: 'neither … nor' },
];
