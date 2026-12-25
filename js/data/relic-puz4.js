/* ===== 秘境遠征 puzzle content, expansion v4 =====
   Adds six keys to RELIC_PUZ. Every entry has tier 1-3; each must have exactly
   ONE acceptable answer. All zh is Traditional Chinese.

   scrolls   { tier, text, q, a, wrong:[2], zh, qzh }
             `text` is at most 45 words; zh translates text, qzh translates q.
             The answer plaques are a + wrong. Nothing spoken.
   glyphs    { tier, w, zh, s, extra }
             `w` is lowercase a-z; `s` has one "___" where w goes (printed
             only). Stones are the letters of w plus those of `extra`; the rail
             has w.length slots. Spoken: exactly `w`.
   gates     { tier, ans, focus, q, a, wrong:[3], zh }
             `focus` is the part of `ans` to highlight; `q` has one "___" for
             the question word(s). Gates are a + wrong. zh translates ans.
             Spoken: q with ___ replaced by a (labels are already capitalised).
   forge     { tier, s, root, forms:[4], a, zh, why }
             `a` indexes `forms` (a form may be two words). Spoken: s with ___
             replaced by forms[a].
   chronicle { tier, title_zh, lines, zh }
             `lines` are in the CORRECT order (4 at tiers 1-2, 5 at tier 3);
             zh[i] translates lines[i]. Scramble before showing. Not spoken.
   signs     { tier, sign, a, wrong:[2], zh }
             `sign` is painted in capitals; a + wrong are the plaques; zh
             translates the sign. Spoken: `a`.
*/

RELIC_PUZ.scrolls = [
  { tier: 1, text: 'The gondola leaves the bridge at seven. A ticket costs five coins. Children under six ride free.', q: 'How much is one ticket?', a: 'five coins', wrong: ['seven coins', 'six coins'], zh: '貢多拉七點從橋邊出發。一張票五枚硬幣。六歲以下兒童免費。', qzh: '一張票多少錢？' },
  { tier: 1, text: 'Lina has a green mask with three white feathers. Her brother has a plain black one. They bought both masks at the night market.', q: "What color is Lina's mask?", a: 'green', wrong: ['black', 'white'], zh: '莉娜有一個綠色面具，上面有三根白羽毛。她哥哥的是素面黑色面具。兩個面具都是在夜市買的。', qzh: '莉娜的面具是什麼顏色？' },
  { tier: 1, text: 'Turtles lay their eggs on this beach at night. The villagers turn off their torches so the turtles are not disturbed.', q: 'Where do the turtles lay their eggs?', a: 'on the beach', wrong: ['in the lagoon', 'inside the village'], zh: '海龜夜裡在這片沙灘產卵。村民會熄滅火炬，以免打擾牠們。', qzh: '海龜在哪裡產卵？' },
  { tier: 1, text: 'The island has one school. It is next to the harbor. Twenty pupils study there, and the teacher comes by boat every Monday.', q: 'How does the teacher get to the island?', a: 'by boat', wrong: ['by plane', 'by bicycle'], zh: '島上只有一所學校，就在港口旁。有二十名學生，老師每週一搭船過來。', qzh: '老師怎麼到島上？' },
  { tier: 1, text: 'A baobab can store a lot of water in its thick trunk. This helps it live through the long dry season.', q: 'Where does a baobab store water?', a: 'in its trunk', wrong: ['in its leaves', 'in its flowers'], zh: '猴麵包樹能在粗大的樹幹裡儲存大量水分，幫助它度過漫長的旱季。', qzh: '猴麵包樹把水存在哪裡？' },
  { tier: 1, text: 'The market opens on Wednesdays and Saturdays. Omar sells honey there, and his aunt sells baskets.', q: 'What does Omar sell?', a: 'honey', wrong: ['baskets', 'fruit'], zh: '市集在星期三和星期六開張。歐瑪在那裡賣蜂蜜，他阿姨賣籃子。', qzh: '歐瑪賣什麼？' },
  { tier: 1, text: 'Our guide is called Marco. He is sixteen years old and speaks three languages. He has a small brown dog.', q: 'How old is Marco?', a: 'sixteen', wrong: ['three', 'thirteen'], zh: '我們的嚮導叫馬可。他十六歲，會說三種語言，還有一隻棕色小狗。', qzh: '馬可幾歲？' },
  { tier: 2, text: 'Nia and her father built a small wall. She carried the stones while he placed them.', q: 'In the second sentence, who carried the stones?', a: 'Nia', wrong: ["Nia's father", 'Nobody carried them'], zh: '妮亞和爸爸砌了一道小牆。她搬石頭，爸爸負責擺放。', qzh: '第二句中，誰搬石頭？' },
  { tier: 2, text: 'First, the fishermen mend their nets. Then they push the canoes into the water. After that, they row out past the reef.', q: 'What do the fishermen do just before they row out?', a: 'push the canoes into the water', wrong: ['mend their nets', 'sell the fish'], zh: '漁夫先補網，接著把獨木舟推下水，然後划到礁石外。', qzh: '划出去之前一刻，漁夫做了什麼？' },
  { tier: 2, text: 'Paolo lost his hat on the bridge. A girl picked it up and gave it back to him. He thanked her and bought her a lemon ice.', q: 'Who bought the lemon ice?', a: 'Paolo', wrong: ['the girl', "the girl's mother"], zh: '保羅在橋上弄丟帽子。一個女孩撿起來還給他。他向她道謝，並買了一支檸檬冰給她。', qzh: '誰買了檸檬冰？' },
  { tier: 2, text: 'The statues face the village, not the sea. The islanders say this is because they protect the people who live there.', q: 'What does "they" refer to?', a: 'the statues', wrong: ['the islanders', 'the people in the village'], zh: '石像面向村莊而不是大海。島民說這是因為它們守護住在那裡的人。', qzh: 'they 指的是什麼？' },
  { tier: 2, text: 'Before the rains came, the herd walked north to find grass. When the rivers filled again, the animals returned to the old city.', q: 'When did the animals return?', a: 'after the rivers filled again', wrong: ['before the rains came', 'while they were walking north'], zh: '雨季來臨前，獸群往北走找草。河水再度漲滿時，牠們回到古城附近。', qzh: '動物什麼時候回來？' },
  { tier: 2, text: 'Sara put the key under a red pot. Later her brother moved it to the drawer. He forgot to tell her.', q: 'Where is the key now?', a: 'in the drawer', wrong: ['under the red pot', "in Sara's pocket"], zh: '莎拉把鑰匙放在紅花盆下。後來她弟弟把它移到抽屜，卻忘了告訴她。', qzh: '鑰匙現在在哪裡？' },
  { tier: 2, text: 'Kofi made two drums. He kept the small one and gave the large one to his teacher, who played it at the festival.', q: 'Which drum was played at the festival?', a: 'the large one', wrong: ['the small one', 'both of them'], zh: '科菲做了兩面鼓。他留下小的，把大的送給老師，老師在慶典上敲它。', qzh: '慶典上敲的是哪一面鼓？' },
  { tier: 3, text: 'Elena looked at the dark clouds and ran to bring in the washing. She shut every window on her way back.', q: 'What will probably happen soon?', a: 'It will rain.', wrong: ['It will get hotter and drier.', 'Someone will paint the house.'], zh: '艾蓮娜看到烏雲，跑去收衣服，回程時把窗戶全關上。', qzh: '接下來很可能發生什麼事？' },
  { tier: 3, text: 'The boy kept yawning in class and nearly fell off his chair. He had been at the carnival until three in the morning.', q: 'Why was the boy yawning?', a: 'He had not slept enough.', wrong: ['The lesson was about sleeping.', 'His chair was too high.'], zh: '男孩上課一直打呵欠，差點從椅子上摔下來。他在嘉年華待到凌晨三點。', qzh: '男孩為什麼打呵欠？' },
  { tier: 3, text: 'When Amara opened the basket, only crumbs were left. Her little goat was licking its lips beside the table.', q: 'What probably happened to the bread?', a: 'The goat ate it.', wrong: ['Amara sold it.', 'It was never put in the basket.'], zh: '阿瑪拉打開籃子，只剩麵包屑。她的小羊正在桌邊舔嘴唇。', qzh: '麵包很可能怎麼了？' },
  { tier: 3, text: 'The sea suddenly pulled far back from the shore. The old woman shouted at everyone to climb the hill at once.', q: 'Why did she want them to climb the hill?', a: 'She feared a huge wave was coming.', wrong: ['She wanted them to watch the sunset.', 'The beach was too crowded for swimming.'], zh: '海水突然從岸邊退得很遠。老婦人大喊要大家立刻爬上山丘。', qzh: '她為什麼要大家爬上山丘？' },
  { tier: 3, text: 'Tendai has packed his boots, a water bottle and a map of the hills. He has set his alarm for five.', q: 'What is Tendai most likely going to do tomorrow?', a: 'go hiking', wrong: ['stay in bed all morning', 'take a swimming test'], zh: '騰戴打包了靴子、水壺和山區地圖，還把鬧鐘設在五點。', qzh: '騰戴明天最可能做什麼？' },
  { tier: 3, text: 'The baker has sold out every day this week. Tomorrow she will get up an hour earlier and buy twice as much flour.', q: 'Why will she buy more flour?', a: 'to make more bread', wrong: ['to close the shop early', 'to lower the number of customers'], zh: '麵包師這週天天賣光。明天她要早一小時起床，買兩倍的麵粉。', qzh: '她為什麼要多買麵粉？' },
];

RELIC_PUZ.glyphs = [
  { tier: 1, w: 'friend', zh: '朋友', s: 'My best ___ lives next door.', extra: 'ao' },
  { tier: 1, w: 'because', zh: '因為', s: 'I stayed home ___ I was ill.', extra: 'kz' },
  { tier: 1, w: 'school', zh: '學校', s: 'We walk to ___ every morning.', extra: 'ak' },
  { tier: 1, w: 'people', zh: '人們', s: 'Many ___ came to the festival.', extra: 'ak' },
  { tier: 1, w: 'house', zh: '房子', s: 'They live in a small ___ by the sea.', extra: 'ak' },
  { tier: 1, w: 'water', zh: '水', s: 'Please give me a glass of ___.', extra: 'oi' },
  { tier: 1, w: 'night', zh: '夜晚', s: 'The stars come out at ___.', extra: 'ak' },
  { tier: 2, w: 'beautiful', zh: '美麗的', s: 'What a ___ sunset!', extra: 'so' },
  { tier: 2, w: 'different', zh: '不同的', s: 'The two masks are ___ from each other.', extra: 'sa' },
  { tier: 2, w: 'favorite', zh: '最喜愛的', s: 'Blue is my ___ color.', extra: 'ds' },
  { tier: 2, w: 'restaurant', zh: '餐廳', s: 'We had dinner at a ___ near the canal.', extra: 'ik' },
  { tier: 2, w: 'tomorrow', zh: '明天', s: 'See you ___ morning.', extra: 'ai' },
  { tier: 2, w: 'library', zh: '圖書館', s: 'You can borrow books from the ___.', extra: 'eo' },
  { tier: 2, w: 'island', zh: '島嶼', s: 'The statues stand on a lonely ___.', extra: 'ey' },
  { tier: 3, w: 'necessary', zh: '必要的', s: 'Water is ___ for life.', extra: 'kt' },
  { tier: 3, w: 'separate', zh: '分開的', s: 'The twins sleep in ___ rooms.', extra: 'io' },
  { tier: 3, w: 'believe', zh: '相信', s: 'I can hardly ___ my eyes.', extra: 'sk' },
  { tier: 3, w: 'receive', zh: '收到', s: 'Did you ___ my letter?', extra: 'sk' },
  { tier: 3, w: 'vegetable', zh: '蔬菜', s: 'A carrot is a ___.', extra: 'io' },
  { tier: 3, w: 'knowledge', zh: '知識', s: 'Reading gives us ___.', extra: 'st' },
];

RELIC_PUZ.gates = [
  { tier: 1, ans: 'She left at noon.', focus: 'at noon', q: '___ did she leave?', a: 'When', wrong: ['Where', 'Why', 'Who'], zh: '她中午離開。' },
  { tier: 1, ans: 'They live in Venice.', focus: 'in Venice', q: '___ do they live?', a: 'Where', wrong: ['When', 'Why', 'Who'], zh: '他們住在威尼斯。' },
  { tier: 1, ans: 'Marco broke the window.', focus: 'Marco', q: '___ broke the window?', a: 'Who', wrong: ['When', 'Where', 'Why'], zh: '馬可打破了窗戶。' },
  { tier: 1, ans: 'He bought a mask.', focus: 'a mask', q: '___ did he buy?', a: 'What', wrong: ['Who', 'Where', 'When'], zh: '他買了一個面具。' },
  { tier: 1, ans: 'She is crying because she lost her dog.', focus: 'because she lost her dog', q: '___ is she crying?', a: 'Why', wrong: ['Where', 'What', 'Who'], zh: '她在哭，因為她的狗不見了。' },
  { tier: 1, ans: 'We go to school by boat.', focus: 'by boat', q: '___ do you go to school?', a: 'How', wrong: ['What', 'Who', 'Which'], zh: '我們搭船上學。' },
  { tier: 1, ans: "This is Nia's drum.", focus: "Nia's", q: '___ drum is this?', a: 'Whose', wrong: ['Who', 'Where', 'When'], zh: '這是妮亞的鼓。' },
  { tier: 2, ans: 'There are seven statues on the hill.', focus: 'seven', q: '___ statues are there on the hill?', a: 'How many', wrong: ['How much', 'How long', 'How often'], zh: '山丘上有七座石像。' },
  { tier: 2, ans: 'The ticket costs ten dollars.', focus: 'ten dollars', q: '___ does the ticket cost?', a: 'How much', wrong: ['How many', 'How long', 'How often'], zh: '票價十元。' },
  { tier: 2, ans: 'The trip takes three hours.', focus: 'three hours', q: '___ does the trip take?', a: 'How long', wrong: ['How many', 'How often', 'When'], zh: '這趟旅程要三小時。' },
  { tier: 2, ans: 'I visit my grandmother twice a month.', focus: 'twice a month', q: '___ do you visit your grandmother?', a: 'How often', wrong: ['How much', 'How long', 'How many'], zh: '我一個月去看奶奶兩次。' },
  { tier: 2, ans: 'I want the red mask, not the blue one.', focus: 'the red mask', q: '___ mask do you want?', a: 'Which', wrong: ['Who', 'Where', 'How'], zh: '我要紅色面具，不是藍色的。' },
  { tier: 2, ans: 'She is thirteen years old.', focus: 'thirteen years old', q: '___ old is she?', a: 'How', wrong: ['What', 'When', 'Who'], zh: '她十三歲。' },
  { tier: 2, ans: 'The shop opens at nine.', focus: 'at nine', q: '___ does the shop open?', a: 'When', wrong: ['Where', 'Why', 'Who'], zh: '商店九點開門。' },
  { tier: 3, ans: 'He opened the gate with an iron key.', focus: 'with an iron key', q: '___ did he open the gate?', a: 'How', wrong: ['Why', 'Where', 'Who'], zh: '他用鐵鑰匙打開大門。' },
  { tier: 3, ans: 'She sold her boat to buy a farm.', focus: 'to buy a farm', q: '___ did she sell her boat?', a: 'Why', wrong: ['How', 'Where', 'Who'], zh: '她賣掉船是為了買農場。' },
  { tier: 3, ans: 'The elders have ruled the city for fifty years.', focus: 'for fifty years', q: '___ have the elders ruled the city?', a: 'How long', wrong: ['How often', 'How many', 'When'], zh: '長老們治理這座城五十年了。' },
  { tier: 3, ans: 'That basket belongs to my aunt.', focus: 'my aunt', q: '___ does that basket belong to?', a: 'Who', wrong: ['Whose', 'Where', 'When'], zh: '那個籃子是我阿姨的。' },
  { tier: 3, ans: 'We need two bags of flour.', focus: 'two bags', q: '___ flour do we need?', a: 'How much', wrong: ['How many', 'How long', 'How often'], zh: '我們需要兩袋麵粉。' },
  { tier: 3, ans: 'The guide told us a story about the lions.', focus: 'a story about the lions', q: '___ did the guide tell you?', a: 'What', wrong: ['Who', 'Where', 'When'], zh: '嚮導跟我們說了一個獅子的故事。' },
];

RELIC_PUZ.forge = [
  { tier: 1, s: 'The garden looks ___.', root: 'beauty', forms: ['beauty', 'beautiful', 'beautifully', 'beautify'], a: 1, zh: '花園看起來很美。', why: 'look 後面接形容詞' },
  { tier: 1, s: 'The choir sang the song ___.', root: 'beauty', forms: ['beauty', 'beautiful', 'beautifully', 'beautify'], a: 2, zh: '合唱團把那首歌唱得很美。', why: '修飾動詞 sang 用副詞' },
  { tier: 1, s: 'Please be ___ on the wet stones.', root: 'care', forms: ['care', 'careful', 'carefully', 'cares'], a: 1, zh: '在濕石頭上請小心。', why: 'be 後面接形容詞' },
  { tier: 1, s: 'The old man walked ___ down the stairs.', root: 'slow', forms: ['slows', 'slowly', 'slowness', 'slowed'], a: 1, zh: '老人慢慢走下樓梯。', why: '修飾 walked 用副詞' },
  { tier: 1, s: 'Her ___ made everyone smile.', root: 'kind', forms: ['unkind', 'kindly', 'kindness', 'kinder'], a: 2, zh: '她的善意讓大家都笑了。', why: 'Her 後面接名詞' },
  { tier: 1, s: 'Money cannot buy ___.', root: 'happy', forms: ['happy', 'happily', 'happiness', 'happier'], a: 2, zh: '金錢買不到快樂。', why: 'buy 的受詞要用名詞' },
  { tier: 1, s: 'It is ___ to swim near the reef at night.', root: 'danger', forms: ['danger', 'dangerous', 'dangerously', 'endanger'], a: 1, zh: '夜裡在礁石附近游泳很危險。', why: 'It is ___ to … 用形容詞' },
  { tier: 2, s: 'We had to make a quick ___.', root: 'decide', forms: ['decide', 'decision', 'decisive', 'decisively'], a: 1, zh: '我們必須快速做決定。', why: 'a quick 後面接名詞' },
  { tier: 2, s: 'The builders will ___ the old wall.', root: 'strong', forms: ['strong', 'strength', 'strengthen', 'strongly'], a: 2, zh: '工匠們會加固舊牆。', why: 'will 後面接動詞原形' },
  { tier: 2, s: 'The map was not very ___.', root: 'use', forms: ['use', 'useful', 'usefully', 'usage'], a: 1, zh: '那張地圖不太有用。', why: 'very 後面接形容詞' },
  { tier: 2, s: 'The ___ of the telephone changed the world.', root: 'invent', forms: ['invent', 'invention', 'inventive', 'invented'], a: 1, zh: '電話的發明改變了世界。', why: 'The ___ of …：指「發明」這件事' },
  { tier: 2, s: 'She ___ answered all the questions.', root: 'correct', forms: ['correct', 'correctly', 'correction', 'correctness'], a: 1, zh: '她把所有問題都答對了。', why: '修飾動詞 answered 用副詞' },
  { tier: 2, s: 'You need a lot of ___ to climb that cliff.', root: 'brave', forms: ['brave', 'bravely', 'bravery', 'braver'], a: 2, zh: '爬那座懸崖需要很大的勇氣。', why: 'a lot of 後面接名詞' },
  { tier: 2, s: 'The news was so ___ that we all cheered.', root: 'excite', forms: ['excite', 'excited', 'exciting', 'excitement'], a: 2, zh: '消息太令人興奮，我們都歡呼起來。', why: '形容事物給人的感覺用 -ing' },
  { tier: 3, s: 'The volcano can erupt ___, without any warning.', root: 'sudden', forms: ['sudden', 'suddenly', 'suddenness', 'suddener'], a: 1, zh: '火山可能毫無預警地突然爆發。', why: '修飾 erupt 用副詞' },
  { tier: 3, s: 'Good ___ between the tribes kept the peace.', root: 'communicate', forms: ['communicate', 'communication', 'communicative', 'communicator'], a: 1, zh: '部落間良好的溝通維持了和平。', why: 'Good 後面接不可數名詞' },
  { tier: 3, s: 'It is ___ to cross the river without a boat.', root: 'possible', forms: ['possibility', 'impossible', 'impossibly', 'possibly'], a: 1, zh: '沒有船不可能過河。', why: 'It is ___ to … 用形容詞' },
  { tier: 3, s: 'He was ___ to find the door unlocked.', root: 'surprise', forms: ['surprise', 'surprised', 'surprising', 'surprisingly'], a: 1, zh: '他發現門沒鎖，很驚訝。', why: '形容人的感受用 -ed' },
  { tier: 3, s: 'Scientists hope to ___ new kinds of fish.', root: 'discovery', forms: ['discovery', 'discover', 'discovered', 'discoverer'], a: 1, zh: '科學家希望發現新的魚種。', why: 'hope to 後面接動詞原形' },
  { tier: 3, s: 'The queen is known for her ___.', root: 'wise', forms: ['wise', 'wisely', 'wisdom', 'wiser'], a: 2, zh: '女王以智慧聞名。', why: 'her 後面接名詞' },
];

RELIC_PUZ.chronicle = [
  { tier: 1, title_zh: '泡一杯熱可可', lines: ['First, Mia boiled some water.', 'Then she poured the hot water onto the cocoa powder.', 'After that, she stirred the drink until the powder was gone.', 'Finally, she drank the whole cup and washed it.'], zh: ['首先，米亞燒了一些水。', '接著她把熱水沖進可可粉。', '然後她攪拌到粉末完全化開。', '最後她喝完整杯，並把杯子洗乾淨。'] },
  { tier: 1, title_zh: '種一棵樹', lines: ['First, Ben dug a hole in the ground.', 'Next, he put a young tree into the hole.', 'Then he filled the hole around its roots with soil.', 'Finally, he watered the soil he had just pressed down.'], zh: ['首先，班在地上挖了一個洞。', '接著，他把小樹放進洞裡。', '然後他用土把根部周圍填滿。', '最後他替剛壓實的土澆水。'] },
  { tier: 1, title_zh: '寄一封信', lines: ['First, Lily wrote a letter to her uncle.', 'Then she put it into an envelope and sealed it.', 'Next, she stuck a stamp on the sealed envelope.', 'At last, she dropped the stamped letter into the postbox.'], zh: ['首先，莉莉寫了一封信給叔叔。', '接著她把信裝進信封封好。', '然後在封好的信封上貼郵票。', '最後把貼好郵票的信投進郵筒。'] },
  { tier: 1, title_zh: '早晨出門', lines: ['At six, the alarm clock woke Tom up.', 'He got out of bed and put on his uniform.', 'Once he was dressed, he went downstairs for breakfast.', 'After breakfast, he left for school.'], zh: ['六點，鬧鐘把湯姆叫醒。', '他下床穿上制服。', '穿好衣服後，他下樓吃早餐。', '吃完早餐，他出門上學。'] },
  { tier: 1, title_zh: '做一個面具', lines: ['First, Anna cut a mask shape out of white card.', 'Next, she painted the white shape gold.', 'When the paint was dry, she glued feathers on it.', 'That night, she wore the finished mask to the party.'], zh: ['首先，安娜從白卡紙剪出面具形狀。', '接著她把白色面具塗成金色。', '顏料乾了以後，她黏上羽毛。', '當晚，她戴著完成的面具去派對。'] },
  { tier: 1, title_zh: '迷路的小狗', lines: ['One morning, a small dog got lost in the market.', 'A boy found the dog and read the name on its collar.', 'He used that name to ask the shopkeepers who owned it.', 'In the end, its grateful owner gave the boy a basket of fruit.'], zh: ['一天早上，一隻小狗在市場走失了。', '一個男孩發現牠，看了項圈上的名字。', '他用那個名字向店家打聽主人是誰。', '最後，感激的主人送男孩一籃水果。'] },
  { tier: 2, title_zh: '獨木舟出海', lines: ['The villagers chose a tall tree in the forest.', 'They cut it down and carried the trunk to the beach.', 'There they hollowed the trunk out to make a canoe.', 'When the canoe was ready, they rowed it across the lagoon.'], zh: ['村民在森林裡選了一棵高大的樹。', '他們把樹砍下，將樹幹抬到海灘。', '在那裡把樹幹挖空，做成獨木舟。', '獨木舟完成後，他們划過潟湖。'] },
  { tier: 2, title_zh: '石像的旅程', lines: ['Long ago, carvers found a huge rock near the volcano.', 'They slowly shaped the rock into a giant face.', 'Once the face was finished, people moved the statue to the coast.', 'There it has stood ever since, watching over the village.'], zh: ['很久以前，雕刻師在火山旁找到一塊巨石。', '他們慢慢把巨石雕成一張大臉。', '臉雕好後，人們把石像運到海岸。', '從那以後，它一直立在那裡守望村莊。'] },
  { tier: 2, title_zh: '水循環', lines: ['The sun heats the water in the sea.', 'Some of that water turns into vapor and rises.', 'High in the sky, the vapor cools and forms clouds.', 'Finally, the drops in those clouds fall as rain.'], zh: ['太陽加熱海水。', '部分海水變成水蒸氣上升。', '在高空，水蒸氣冷卻形成雲。', '最後，雲裡的水滴化為雨落下。'] },
  { tier: 2, title_zh: '蝴蝶的一生', lines: ['A butterfly lays a tiny egg on a leaf.', 'A caterpillar comes out of the egg and eats and eats.', 'When it is big enough, the caterpillar becomes a chrysalis.', 'At last, a new butterfly breaks out of the chrysalis.'], zh: ['蝴蝶在葉子上產下一顆小卵。', '毛毛蟲從卵裡出來，吃個不停。', '長得夠大後，毛毛蟲變成蛹。', '最後，一隻新的蝴蝶破蛹而出。'] },
  { tier: 2, title_zh: '比賽那天', lines: ['Kofi trained every evening for a month.', 'Thanks to that training, he felt strong on the day of the race.', 'Halfway through the race, however, he fell and hurt his knee.', 'In spite of the pain, he got up and reached the finish line.'], zh: ['科菲一個月來每天傍晚練跑。', '多虧那些訓練，比賽當天他覺得很有力。', '然而跑到一半，他跌倒傷了膝蓋。', '儘管很痛，他還是爬起來抵達終點。'] },
  { tier: 2, title_zh: '圖書館的書', lines: ['Last Monday, Zoe borrowed a book about lions.', 'She took it home and started reading it that evening.', 'By Friday, she had reached the last page.', 'So the next day, she returned it and chose another one.'], zh: ['上週一，柔伊借了一本關於獅子的書。', '她把書帶回家，當晚開始讀。', '到了星期五，她讀到最後一頁。', '所以隔天她還了書，又挑了一本。'] },
  { tier: 2, title_zh: '蓋石牆', lines: ['The king decided that the city needed a wall.', 'His workers then collected thousands of flat stones for it.', 'They fitted these stones together without any mortar.', 'The wall they built in this way is still standing today.'], zh: ['國王決定這座城需要一道牆。', '工人於是為此收集了數千塊扁石。', '他們不用灰泥，把這些石頭拼合起來。', '用這種方式砌成的牆至今仍然屹立。'] },
  { tier: 3, title_zh: '假面之夜', lines: ['A week before the carnival, Luca ordered a silver mask.', 'On the day of the carnival, he collected it from the shop.', 'Wearing it, he slipped into the crowd on the bridge.', 'Nobody there recognized him until a gust of wind blew it off.', 'As soon as they saw his face, his friends burst out laughing.'], zh: ['嘉年華前一週，盧卡訂了一個銀色面具。', '嘉年華當天，他到店裡取貨。', '他戴著面具混入橋上的人群。', '橋上沒人認出他，直到一陣風把面具吹掉。', '一看到他的臉，朋友們放聲大笑。'] },
  { tier: 3, title_zh: '火山警報', lines: ['One afternoon, the ground on the island began to shake.', 'Soon after the shaking started, smoke rose from the volcano.', 'Seeing the smoke, the chief told everyone to get into the boats.', 'From those boats, the people watched hot lava cover the path.', 'Only when the lava had cooled did they return home.'], zh: ['一天下午，島上的地面開始震動。', '震動開始不久後，火山冒出了煙。', '看到煙後，酋長要大家上船。', '人們在船上看著熾熱的熔岩淹沒小路。', '等熔岩冷卻後，他們才回家。'] },
  { tier: 3, title_zh: '尋水記', lines: ['The dry season lasted so long that the village well ran out.', 'Because of this, a girl named Ama set out to look for water.', 'On her way, she noticed an elephant digging in an old riverbed.', 'Where the animal had dug, she found clear water.', 'She ran back to share the good news about it with her neighbors.'], zh: ['旱季太長，村裡的井乾了。', '因此，名叫阿瑪的女孩出發尋找水源。', '途中，她注意到一頭大象在舊河床挖掘。', '在大象挖過的地方，她發現了清水。', '她跑回去把這個好消息告訴鄰居。'] },
  { tier: 3, title_zh: '科學實驗', lines: ['Our class wanted to know whether plants need light.', 'To find out, we planted beans in two identical pots.', 'One of the pots went by the window and the other into a dark box.', 'Two weeks later, we compared the two plants.', 'From this comparison, we concluded that light is important.'], zh: ['我們班想知道植物是否需要光。', '為了弄清楚，我們在兩個一樣的盆子種豆子。', '一盆放窗邊，另一盆放進黑箱子。', '兩週後，我們比較兩株植物。', '從比較中，我們得出光很重要的結論。'] },
  { tier: 3, title_zh: '失而復得的戒指', lines: ['Grandma lost her ring while she was swimming in the lagoon.', 'She searched for it until sunset but had no luck.', 'Years afterwards, a fisherman caught a large fish in the same water.', 'Inside its stomach, he discovered a gold ring with her name on it.', 'He took it to her at once, and she cried with joy.'], zh: ['奶奶在潟湖游泳時弄丟了戒指。', '她找到日落仍一無所獲。', '多年後，一位漁夫在同一片水域捕到大魚。', '他在魚肚裡發現一枚刻有她名字的金戒指。', '他立刻送去給她，她喜極而泣。'] },
  { tier: 3, title_zh: '烤麵包', lines: ['A baker begins by mixing flour, water and yeast.', 'This mixture is then kneaded into a smooth dough.', 'The dough is left in a warm place until it doubles in size.', 'After rising, it is shaped into loaves and put in the oven.', 'Once the loaves turn golden, they are taken out to cool.'], zh: ['麵包師先把麵粉、水和酵母混合。', '接著把混合物揉成光滑麵團。', '麵團放在溫暖處，直到膨脹成兩倍大。', '發酵後，整形成條放進烤箱。', '麵包烤成金黃色後，取出放涼。'] },
  { tier: 3, title_zh: '城門之謎', lines: ['A traveller arrived at a locked stone gate.', 'Carved above it was a riddle, which he read aloud.', 'He thought about its meaning for a whole night.', 'At dawn, the answer finally came to him, and he shouted it.', 'At the sound of that word, the gate swung open.'], zh: ['一位旅人來到上鎖的石門前。', '門上刻著一道謎語，他大聲唸出。', '他為謎語的含意想了一整夜。', '黎明時，他終於想出答案並大喊出來。', '聽到那個詞，石門應聲而開。'] },
];

RELIC_PUZ.signs = [
  { tier: 1, sign: 'OUT OF ORDER', a: 'This machine is not working.', wrong: ['You must wait in order.', 'All orders are finished.'], zh: '故障中' },
  { tier: 1, sign: 'KEEP OFF THE GRASS', a: 'Do not walk on the grass.', wrong: ['Do not cut the grass.', 'Keep the grass clean by watering it.'], zh: '請勿踐踏草皮' },
  { tier: 1, sign: 'WET PAINT', a: 'The paint is not dry yet, so do not touch it.', wrong: ['You may paint here with water.', 'Water paints are sold here.'], zh: '油漆未乾' },
  { tier: 1, sign: 'SOLD OUT', a: 'There are none left to buy.', wrong: ['Everything is on sale at a low price.', 'You can sell your things outside.'], zh: '已售完' },
  { tier: 1, sign: 'NO ENTRY', a: 'You must not go in.', wrong: ['You do not need to pay to go in.', 'There is no way out.'], zh: '禁止進入' },
  { tier: 1, sign: 'PLEASE QUEUE HERE', a: 'Wait in line at this place.', wrong: ['Pay your money at this place.', 'Ask your questions here.'], zh: '請在此排隊' },
  { tier: 1, sign: 'MIND THE STEP', a: 'Be careful, because there is a step here.', wrong: ['Remember to count the steps.', 'Do not move from where you are.'], zh: '小心台階' },
  { tier: 2, sign: 'STAFF ONLY', a: 'Only people who work here may go in.', wrong: ['There is only one worker here.', 'The staff will only help you once.'], zh: '員工專用' },
  { tier: 2, sign: 'THIS WAY UP', a: 'Keep this side of the box on top.', wrong: ['Walk this way to go upstairs.', 'Lift this box as high as you can.'], zh: '此面朝上' },
  { tier: 2, sign: 'FRAGILE', a: 'It breaks easily, so handle it gently.', wrong: ['It is very heavy, so get help.', 'It is free to take.'], zh: '易碎物品' },
  { tier: 2, sign: 'NO PARKING', a: 'Do not leave your car here.', wrong: ['There is no park near here.', 'Drivers must not slow down here.'], zh: '禁止停車' },
  { tier: 2, sign: 'BEWARE OF THE DOG', a: 'Be careful: there may be a dangerous dog here.', wrong: ['Dogs are not allowed to come in.', 'Please look after a lost dog.'], zh: '內有惡犬' },
  { tier: 2, sign: 'HELP WANTED', a: 'This business is looking for a new worker.', wrong: ['Someone here is in danger.', 'Free help is given to visitors.'], zh: '徵人啟事' },
  { tier: 2, sign: 'DO NOT DISTURB', a: 'Please leave the person inside alone.', wrong: ['The door is broken.', 'You must not turn around here.'], zh: '請勿打擾' },
  { tier: 3, sign: 'TRESPASSERS WILL BE PROSECUTED', a: 'If you enter without permission, you may be taken to court.', wrong: ['Visitors will be shown around by a guide.', 'People passing by will get a reward.'], zh: '擅闖者將依法究辦' },
  { tier: 3, sign: 'PLEASE DO NOT FEED THE ANIMALS', a: 'Do not give the animals anything to eat.', wrong: ['The animals have not been fed today.', 'Do not eat near the animals.'], zh: '請勿餵食動物' },
  { tier: 3, sign: 'ADMISSION FREE', a: 'You do not have to pay to get in.', wrong: ['You are free to leave at any time.', 'Only free members may enter.'], zh: '免費入場' },
  { tier: 3, sign: 'IN CASE OF FIRE, USE THE STAIRS', a: 'If there is a fire, do not take the lift.', wrong: ['Do not light a fire on the stairs.', 'The stairs are closed because of a fire.'], zh: '火災時請走樓梯' },
  { tier: 3, sign: 'UNDER CONSTRUCTION', a: 'Building work here is not finished yet.', wrong: ['This place is below a tall building.', 'You may build anything you like here.'], zh: '施工中' },
  { tier: 3, sign: 'LAST ORDERS AT 9 P.M.', a: 'You cannot order food or drink after nine.', wrong: ['The shop opens at nine at night.', 'Your food will arrive at nine.'], zh: '最後點餐時間晚上九點' },
];
