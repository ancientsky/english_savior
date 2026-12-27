/* ===== 秘境遠征 puzzle content, expansion v5 =====
   Adds six keys to RELIC_PUZ. Every entry has tier 1-3; each must have exactly
   ONE acceptable answer. All zh is Traditional Chinese; spelling is American.

   heralds  { tier, say, q, a, wrong:[2], zh, qzh }
            `say` (<= 35 words) is spoken (keeper) and NOT printed until the
            puzzle is solved or the hint is used; zh translates say. The answer
            plaques are a + wrong.
   looms    { tier, pairs:[[head, tail] x3 (tier 1-2) or x4 (tier 3)], zh:[...] }
            pairs are listed matched; shuffle the tails. A completed sentence
            is head + ' ' + tail; zh[i] translates pairs[i]. Spoken (guide) when
            a pair is tied.
   seals    { tier, s, a, wrong:[3], zh, why }
            `s` has one "___"; labels are already capitalised when the gap
            opens the sentence. Spoken: s with ___ replaced by a.
   misfit   { tier, words:[4], a: idx, zh:[4], why }
            words[a] is the odd one out; `why` says what the other three share.
            Show the busts in shuffled order. Not spoken.
   rhymes   { tier, w, zh, a, azh, wrong:[2] }
            Choose the word that rhymes with `w` (General American). Spoken:
            w, a, each wrong word, and the pair line "<w>, <a>."
   ledger   { tier, title, cols:[2-3], rows:[[cell, ...] x3-4], q, a, wrong:[2],
              zh, qzh }
            Every row has cols.length cells of <= 14 characters. zh describes
            the table. Not spoken.
*/

RELIC_PUZ.heralds = [
  { tier: 1, say: "Attention, riders. The evening meal will be served in the red tent at six o'clock.", q: 'When is the evening meal?', a: 'at six', wrong: ['at seven', 'at five'], zh: '各位騎手請注意。晚餐六點在紅色帳篷供應。', qzh: '晚餐幾點開始？' },
  { tier: 1, say: 'Good morning, travelers. A bottle of fresh water costs two dollars at the north gate.', q: 'How much is a bottle of water?', a: 'two dollars', wrong: ['five dollars', 'ten dollars'], zh: '旅人們早安。北門的瓶裝清水一瓶兩元。', qzh: '一瓶水多少錢？' },
  { tier: 1, say: 'Listen, everyone. The music lesson has moved to the library for today.', q: 'Where is the music lesson today?', a: 'in the library', wrong: ['in the garden', 'in the gym'], zh: '大家聽好。今天音樂課改到圖書館上。', qzh: '今天音樂課在哪裡上？' },
  { tier: 1, say: 'To all divers: please return your lamps to the blue box after the trip.', q: 'Where should divers put their lamps?', a: 'in the blue box', wrong: ['on the boat seat', 'in their own bags'], zh: '潛水員請注意：行程結束後請把燈放回藍色箱子。', qzh: '潛水員該把燈放到哪裡？' },
  { tier: 1, say: 'A brown leather glove was found near the old bridge. Please ask the guard for it.', q: 'What was found near the bridge?', a: 'a glove', wrong: ['a hat', 'a map'], zh: '舊橋附近拾獲一只棕色皮手套。請向守衛領取。', qzh: '橋邊撿到什麼？' },
  { tier: 1, say: 'Children, the storyteller will begin after lunch. Bring your own cushion to sit on.', q: 'What should the children bring?', a: 'a cushion', wrong: ['a drum', 'a lunch box'], zh: '孩子們，說故事的人午餐後開講。請自備坐墊。', qzh: '孩子們要帶什麼？' },
  { tier: 1, say: 'The ferry to Heron Island leaves from dock number three.', q: 'Which dock does the ferry leave from?', a: 'dock three', wrong: ['dock two', 'dock eight'], zh: '往蒼鷺島的渡輪從三號碼頭出發。', qzh: '渡輪從幾號碼頭出發？' },
  { tier: 2, say: 'The shop sells bread in the morning and soup in the evening. On Fridays it also sells fish pies.', q: 'What can you buy there only on Fridays?', a: 'fish pies', wrong: ['bread', 'soup'], zh: '這家店早上賣麵包，傍晚賣湯。星期五還賣魚派。', qzh: '什麼只有星期五買得到？' },
  { tier: 2, say: 'Anna, I left your boots by the door and your coat on the chair. Please take the coat, because it will be cold.', q: 'Where is the coat?', a: 'on the chair', wrong: ['by the door', 'under the bed'], zh: '安娜，我把靴子放在門邊，外套放在椅子上。請帶外套，天氣會很冷。', qzh: '外套在哪裡？' },
  { tier: 2, say: 'The blue team will paint the fence, and the green team will water the trees. Lunch is for both teams at noon.', q: "What is the green team's job?", a: 'watering the trees', wrong: ['painting the fence', 'making lunch'], zh: '藍隊負責油漆籬笆，綠隊負責澆樹。兩隊中午一起吃午餐。', qzh: '綠隊的工作是什麼？' },
  { tier: 2, say: 'Adult tickets are eight dollars and children pay three. Members get a free drink.', q: 'What do members get for free?', a: 'a drink', wrong: ['a ticket', 'a second visit'], zh: '成人票八元，兒童三元。會員可獲得一杯免費飲料。', qzh: '會員免費得到什麼？' },
  { tier: 2, say: 'Our hike starts at the mill, stops at the waterfall for a rest, and ends at the tower.', q: 'Where will the hikers rest?', a: 'at the waterfall', wrong: ['at the mill', 'at the tower'], zh: '健行從磨坊出發，在瀑布休息，最後到高塔。', qzh: '健行者在哪裡休息？' },
  { tier: 2, say: 'Leo is bringing the rope and Mia is bringing the lamp. I will bring the food myself.', q: 'Who is bringing the lamp?', a: 'Mia', wrong: ['Leo', 'the speaker'], zh: '利歐帶繩子，米亞帶燈。食物我自己帶。', qzh: '誰帶燈？' },
  { tier: 2, say: 'The museum is closed on Monday. It opens late on Thursday, until nine in the evening.', q: 'On which day is the museum open late?', a: 'Thursday', wrong: ['Monday', 'Saturday'], zh: '博物館週一休館。週四延長開放到晚上九點。', qzh: '哪一天博物館開得比較晚？' },
  { tier: 3, say: 'The boat was going to leave at nine, but the wind is too strong. We will now sail at eleven.', q: 'What time will the boat sail now?', a: 'at eleven', wrong: ['at nine', 'at ten'], zh: '船原定九點出發，但風太大了。現在改成十一點開船。', qzh: '船現在幾點開？' },
  { tier: 3, say: 'We had planned a picnic by the lake. It is pouring now, so let us eat in the barn instead.', q: 'Why did the plan change?', a: 'because of the rain', wrong: ['because the lake is frozen', 'because the food is gone'], zh: '我們本來計畫在湖邊野餐。現在下起大雨，改到穀倉裡吃吧。', qzh: '計畫為什麼改變？' },
  { tier: 3, say: 'Please speak softly and turn off your lights. The baby owls in this tree have just fallen asleep.', q: 'What is the speaker trying to do?', a: 'keep the owls from waking', wrong: ['teach people about lamps', 'sell tickets to see birds'], zh: '請小聲說話並關燈。樹上的小貓頭鷹剛睡著。', qzh: '說話的人想做什麼？' },
  { tier: 3, say: 'I wanted to buy the red kite, but it was sold out. In the end I chose a yellow one shaped like a fish.', q: 'Which kite did the speaker buy?', a: 'a yellow fish kite', wrong: ['a red kite', 'a blue bird kite'], zh: '我本來想買紅色風箏，但賣完了。最後挑了一個黃色的魚形風箏。', qzh: '說話者買了哪個風箏？' },
  { tier: 3, say: 'Tom usually walks to school. Today his bike is fixed, but his dad offered him a ride, so he went by car.', q: 'How did Tom get to school today?', a: 'by car', wrong: ['on foot', 'by bike'], zh: '湯姆平常走路上學。今天腳踏車修好了，但爸爸說要載他，所以他搭車去。', qzh: '湯姆今天怎麼去學校？' },
  { tier: 3, say: 'Runners, the hill path is covered in mud. The race will follow the river road, so it is now a little longer.', q: 'What has changed about the race?', a: 'its route', wrong: ['its date', 'its prize'], zh: '各位跑者，山路滿是泥濘。比賽改走河邊道路，路程稍微變長。', qzh: '比賽有什麼改變？' },
];

RELIC_PUZ.looms = [
  { tier: 1, pairs: [['If it rains tomorrow, we will', 'stay at home.'], ['When I called, my mother was', 'cooking dinner.'], ['The boy who lives next door has', 'eaten all the cookies.']], zh: ['如果明天下雨，我們會待在家。', '我打電話時，媽媽正在煮晚餐。', '住隔壁的男孩把餅乾全吃光了。'] },
  { tier: 1, pairs: [['Because it is late, you should', 'go to bed.'], ['Look! The horses are', 'running across the field.'], ['The girl who sits beside me', 'sings very well.']], zh: ['因為很晚了，你該去睡了。', '看！馬兒正跑過田野。', '坐我旁邊的女孩唱歌很好聽。'] },
  { tier: 1, pairs: [['My grandfather has', 'written three books.'], ['My little brother enjoys', 'drawing big ships.'], ['To catch the first bus, we must', 'be at the stop by seven.']], zh: ['我爺爺寫了三本書。', '我弟弟喜歡畫大船。', '要趕上首班車，我們七點前得到站牌。'] },
  { tier: 1, pairs: [['The man who sells these masks', 'comes from a small village.'], ['After a long walk, we wanted to', 'take a rest.'], ['Please be quiet, because the baby is', 'sleeping upstairs.']], zh: ['賣這些面具的男人來自一個小村子。', '走了很久之後，我們想休息一下。', '請安靜，寶寶正在樓上睡覺。'] },
  { tier: 1, pairs: [['She is so hungry that she could', 'eat two bowls of noodles.'], ['He is not here because he has', 'gone to the market.'], ['The clock that hangs in the hall', 'tells us the time.']], zh: ['她餓到可以吃兩碗麵。', '他不在，因為他去市場了。', '掛在大廳的鐘為我們報時。'] },
  { tier: 1, pairs: [['Before you cross the road, you must', 'look both ways.'], ['The children have', 'taken their seats.'], ['While we ate, the dog kept', 'barking at the door.']], zh: ['過馬路前，你一定要看兩邊。', '孩子們已經就座。', '我們吃飯時，狗一直對著門叫。'] },
  { tier: 1, pairs: [['If you feel cold, you can', 'wear my coat.'], ['I am sorry, but I have', 'forgotten your name.'], ['The woman who teaches us art', 'knows many old songs.']], zh: ['你覺得冷的話，可以穿我的外套。', '很抱歉，我忘了你的名字。', '教我們美術的那位女士會很多老歌。'] },
  { tier: 2, pairs: [['The box is too heavy for us to', 'lift without help.'], ['Since last summer, my aunt has', 'grown many tomatoes.'], ['The bridge that joins the two towns', 'needs a new coat of paint.']], zh: ['那箱子太重，沒有人幫忙我們抬不起來。', '從去年夏天起，阿姨種出很多番茄。', '連接兩鎮的橋需要重新上漆。'] },
  { tier: 2, pairs: [['Not only can she', 'swim, but she can also dive.'], ['By the time we arrived, they had', 'begun the show.'], ['As soon as the sun set, the wolves started', 'howling on the hill.']], zh: ['她不但會游泳，還會潛水。', '我們到達時，他們已經開演了。', '太陽一下山，狼群就開始在山丘上嚎叫。'] },
  { tier: 2, pairs: [['Unless you hurry, you will', 'miss the last boat.'], ['I could not sleep because someone was', 'playing the drums.'], ['The hunter whose dog found the path', 'deserves a warm meal.']], zh: ['除非你快一點，否則會錯過末班船。', '我睡不著，因為有人在打鼓。', '他的狗找到了路，這位獵人值得一頓熱飯。'] },
  { tier: 2, pairs: [['He studied hard so that he could', 'be a doctor.'], ['This is the first time that I have', 'seen a shooting star.'], ['Instead of waiting, why are you not', 'helping your sister?']], zh: ['他努力讀書，好能當醫生。', '這是我第一次看到流星。', '與其乾等，你為什麼不幫你妹妹？'] },
  { tier: 2, pairs: [['The tower is old enough to', 'be called a treasure.'], ['Although he was tired, he finished', 'mending the net.'], ['The only person who can open this lock', 'is my uncle.']], zh: ['這座塔夠古老，稱得上寶物。', '他雖然累，還是把網補完了。', '唯一打得開這把鎖的人是我叔叔。'] },
  { tier: 2, pairs: [['We were about to', 'leave when the phone rang.'], ['This old letter was written by', 'a famous sailor.'], ['My cousin is very good', 'at playing the flute.']], zh: ['我們正要出門，電話就響了。', '這封舊信是一位有名的水手寫的。', '我表哥很會吹長笛。'] },
  { tier: 2, pairs: [['If I were you, I would', 'choose the shorter road.'], ['Ever since he was little, he has', 'been afraid of thunder.'], ['The girl whose mother is a sailor', 'wants to see the world.']], zh: ['如果我是你，我會選比較短的路。', '他從小就怕打雷。', '那位母親是水手的女孩想看看世界。'] },
  { tier: 3, pairs: [['Not until the rain stopped did we', 'go outside.'], ['No sooner had we sat down than the wind began', 'blowing the tent away.'], ['The statue has stood there since the city was built, and nobody has ever', 'taken it down.'], ['A person who reads every day usually', 'learns new words quickly.']], zh: ['直到雨停了，我們才出去。', '我們才剛坐下，風就開始把帳篷吹走。', '石像從建城起就立在那裡，從來沒人把它拆下。', '每天閱讀的人通常很快學會新字。'] },
  { tier: 3, pairs: [['She spoke so softly that I could hardly', 'hear a word.'], ['It is no use', 'crying over a broken jar.'], ['The more the old captain talks about the sea, the more he', 'misses it.'], ['If they had asked me earlier, I would have', 'given them my map.']], zh: ['她說得太小聲，我幾乎一個字也聽不見。', '為打破的罐子哭泣是沒有用的。', '老船長越談起大海，就越想念它。', '如果他們早點問我，我就把地圖給他們了。'] },
  { tier: 3, pairs: [['Neither the guide nor the riders want to', 'travel at night.'], ['My grandmother spends her evenings', 'telling stories by the fire.'], ['Never before have I', 'ridden such a fast horse.'], ['Every player on our team', 'has a different job.']], zh: ['嚮導和騎手們都不想走夜路。', '奶奶晚上都在火邊說故事。', '我從來沒騎過這麼快的馬。', '我們隊上每位球員都有不同的任務。'] },
  { tier: 3, pairs: [['The harder you practice, the better you will', 'be at it.'], ['He left the room without', 'saying goodbye.'], ['The vase has just', 'fallen off the shelf.'], ['Whoever finds the golden key', 'gets to open the chest.']], zh: ['你練得越勤，就會越拿手。', '他沒說再見就離開了房間。', '花瓶剛從架子上掉下來。', '誰找到金鑰匙，誰就能開寶箱。'] },
  { tier: 3, pairs: [['Please let the tired travelers', 'drink from your well.'], ['We are looking forward to', 'visiting the island again.'], ['The village, which lies beyond the hills,', 'has no school of its own.'], ['By next spring the builders will have', 'drawn up new plans.']], zh: ['請讓疲倦的旅人喝你的井水。', '我們期待再次造訪那座島。', '那個位在山後的村子沒有自己的學校。', '到明年春天，工匠們將已擬好新計畫。'] },
  { tier: 3, pairs: [['Were it not for your help, I could not', 'finish the job.'], ['Would you mind', 'closing the gate behind you?'], ['The songs she sings are ones her mother has', 'known since childhood.'], ['Only one of the lamps still', 'gives any light.']], zh: ['要不是你幫忙，我無法完成工作。', '麻煩你隨手把大門關上好嗎？', '她唱的歌，是她母親從小就熟悉的。', '那些燈只剩一盞還會發光。'] },
];

RELIC_PUZ.seals = [
  { tier: 1, s: 'Tom has a dog. ___ name is Lucky.', a: 'Its', wrong: ['It', "It's", 'Itself'], zh: '湯姆有一隻狗。牠的名字叫 Lucky。', why: '名詞前面用所有格 its' },
  { tier: 1, s: 'Please give ___ the map.', a: 'me', wrong: ['I', 'my', 'myself'], zh: '請把地圖給我。', why: 'give 後面的受詞用 me' },
  { tier: 1, s: 'My brother and I are hungry. ___ want some noodles.', a: 'We', wrong: ['Us', 'Our', 'Ourselves'], zh: '我弟弟和我餓了。我們想吃麵。', why: '當主詞用 We' },
  { tier: 1, s: 'The girls lost ___ way in the forest.', a: 'their', wrong: ['they', 'them', 'theirs'], zh: '女孩們在森林裡迷了路。', why: '名詞 way 前面用所有格' },
  { tier: 1, s: 'My aunt is a nurse. I often visit ___.', a: 'her', wrong: ['she', 'he', 'herself'], zh: '我阿姨是護理師。我常去看她。', why: 'visit 後面的受詞用 her' },
  { tier: 1, s: 'Look at those birds! ___ wings are bright blue.', a: 'Their', wrong: ['They', 'Them', 'Theirs'], zh: '看那些鳥！牠們的翅膀是亮藍色。', why: '名詞 wings 前面用 Their' },
  { tier: 1, s: 'Mr. Lin is very kind. Everyone likes ___.', a: 'him', wrong: ['he', 'himself', 'his'], zh: '林先生很親切，大家都喜歡他。', why: '受詞用 him' },
  { tier: 2, s: "This bag isn't yours. It's ___.", a: 'mine', wrong: ['my', 'I', 'myself'], zh: '這個袋子不是你的，是我的。', why: '後面沒有名詞，用 mine' },
  { tier: 2, s: 'Nobody helped me. I made this mask ___.', a: 'myself', wrong: ['my', 'mine', 'himself'], zh: '沒人幫我，這面具是我自己做的。', why: '「我自己」是 myself' },
  { tier: 2, s: 'Her drum is louder than ___.', a: 'ours', wrong: ['our', "we're", 'ourselves'], zh: '她的鼓比我們的鼓大聲。', why: 'ours = our drum' },
  { tier: 2, s: 'The children really enjoyed ___ at the festival.', a: 'themselves', wrong: ['they', 'their', 'ourselves'], zh: '孩子們在慶典上玩得很開心。', why: 'enjoy oneself，主詞 children → themselves' },
  { tier: 2, s: 'Be careful, Amy, or you will cut ___.', a: 'yourself', wrong: ['you', 'your', 'herself'], zh: '小心點，艾咪，不然你會割傷自己。', why: '主詞是 you → yourself' },
  { tier: 2, s: 'We have our tickets. Do the boys have ___?', a: 'theirs', wrong: ['their', 'they', 'themselves'], zh: '我們拿到票了。男孩們拿到他們的了嗎？', why: 'theirs = their tickets' },
  { tier: 2, s: 'He never had a teacher. He taught ___ to play the harp.', a: 'himself', wrong: ['him', 'his', 'he'], zh: '他沒有老師，豎琴是自學的。', why: '自學 = teach himself' },
  { tier: 3, s: 'The cat is licking ___ paw.', a: 'its', wrong: ['it', "it's", 'itself'], zh: '貓正在舔牠的腳掌。', why: 'its 是所有格，不加撇號' },
  { tier: 3, s: 'Take an umbrella. ___ starting to rain.', a: "It's", wrong: ['It', 'Its', 'Itself'], zh: '帶把傘，開始下雨了。', why: "It's = It is" },
  { tier: 3, s: '___ boots are these by the door?', a: 'Whose', wrong: ['Who', 'Whom', "Who's"], zh: '門邊這雙靴子是誰的？', why: '問「誰的」用 Whose' },
  { tier: 3, s: 'The man ___ lives next door is a sailor.', a: 'who', wrong: ['whom', 'whose', 'which'], zh: '住在隔壁的男人是水手。', why: '指人、當主詞用 who' },
  { tier: 3, s: 'The two friends have not spoken to ___ since May.', a: 'each other', wrong: ['they', 'theirs', 'each'], zh: '那兩個朋友五月以後就沒跟彼此說話。', why: '互相 = each other' },
  { tier: 3, s: 'The tower, ___ was built in 1600, is closed today.', a: 'which', wrong: ['who', 'whose', 'what'], zh: '那座建於 1600 年的塔今天關閉。', why: '非限定子句指物用 which' },
];

RELIC_PUZ.misfit = [
  { tier: 1, words: ['lion', 'monkey', 'chair', 'elephant'], a: 2, zh: ['獅子', '猴子', '椅子', '大象'], why: '其他三個都是動物' },
  { tier: 1, words: ['red', 'green', 'happy', 'purple'], a: 2, zh: ['紅色', '綠色', '快樂的', '紫色'], why: '其他三個都是顏色' },
  { tier: 1, words: ['apple', 'banana', 'carrot', 'grape'], a: 2, zh: ['蘋果', '香蕉', '紅蘿蔔', '葡萄'], why: '其他三個都是水果' },
  { tier: 1, words: ['doctor', 'school', 'teacher', 'nurse'], a: 1, zh: ['醫生', '學校', '老師', '護理師'], why: '其他三個都是職業' },
  { tier: 1, words: ['April', 'Monday', 'Friday', 'Sunday'], a: 0, zh: ['四月', '星期一', '星期五', '星期日'], why: '其他三個都是星期幾' },
  { tier: 1, words: ['piano', 'violin', 'ticket', 'drum'], a: 2, zh: ['鋼琴', '小提琴', '票', '鼓'], why: '其他三個都是樂器' },
  { tier: 1, words: ['nose', 'ear', 'shoe', 'mouth'], a: 2, zh: ['鼻子', '耳朵', '鞋子', '嘴巴'], why: '其他三個都是臉上或頭上的部位' },
  { tier: 2, words: ['run', 'jump', 'happy', 'swim'], a: 2, zh: ['跑', '跳', '快樂的', '游泳'], why: '其他三個都是動詞' },
  { tier: 2, words: ['eagle', 'bat', 'parrot', 'owl'], a: 1, zh: ['老鷹', '蝙蝠', '鸚鵡', '貓頭鷹'], why: '其他三個都是鳥類' },
  { tier: 2, words: ['kitten', 'puppy', 'horse', 'calf'], a: 2, zh: ['小貓', '小狗', '馬', '小牛'], why: '其他三個都是動物寶寶' },
  { tier: 2, words: ['water', 'bread', 'milk', 'juice'], a: 1, zh: ['水', '麵包', '牛奶', '果汁'], why: '其他三個都是飲料' },
  { tier: 2, words: ['quickly', 'slowly', 'friendly', 'loudly'], a: 2, zh: ['快速地', '緩慢地', '友善的', '大聲地'], why: '其他三個都是副詞' },
  { tier: 2, words: ['triangle', 'square', 'banana', 'circle'], a: 2, zh: ['三角形', '正方形', '香蕉', '圓形'], why: '其他三個都是形狀' },
  { tier: 2, words: ['Japan', 'Peru', 'Paris', 'Thailand'], a: 2, zh: ['日本', '祕魯', '巴黎', '泰國'], why: '其他三個都是國家' },
  { tier: 3, words: ['went', 'saw', 'eaten', 'took'], a: 2, zh: ['去了', '看見了', '吃過（過去分詞）', '拿了'], why: '其他三個都是過去式' },
  { tier: 3, words: ['huge', 'enormous', 'tiny', 'massive'], a: 2, zh: ['巨大的', '龐大的', '微小的', '巨大厚重的'], why: '其他三個都表示很大' },
  { tier: 3, words: ['children', 'mice', 'books', 'teeth'], a: 2, zh: ['孩子們', '老鼠們', '書本', '牙齒'], why: '其他三個是不規則複數' },
  { tier: 3, words: ['information', 'furniture', 'chair', 'advice'], a: 2, zh: ['資訊', '家具', '椅子', '建議'], why: '其他三個是不可數名詞' },
  { tier: 3, words: ['happiness', 'kindness', 'witness', 'darkness'], a: 2, zh: ['快樂', '善良', '目擊者', '黑暗'], why: '其他三個是形容詞加 -ness' },
  { tier: 3, words: ['whale', 'dolphin', 'shark', 'manatee'], a: 2, zh: ['鯨魚', '海豚', '鯊魚', '海牛'], why: '其他三個是哺乳動物' },
];

RELIC_PUZ.rhymes = [
  { tier: 1, w: 'cat', zh: '貓', a: 'hat', azh: '帽子', wrong: ['cut', 'car'] },
  { tier: 1, w: 'ball', zh: '球', a: 'tall', azh: '高的', wrong: ['bell', 'bull'] },
  { tier: 1, w: 'cake', zh: '蛋糕', a: 'lake', azh: '湖', wrong: ['cook', 'kick'] },
  { tier: 1, w: 'ring', zh: '戒指', a: 'king', azh: '國王', wrong: ['rain', 'run'] },
  { tier: 1, w: 'night', zh: '夜晚', a: 'light', azh: '燈光', wrong: ['note', 'nut'] },
  { tier: 1, w: 'hill', zh: '小山丘', a: 'will', azh: '意志', wrong: ['hall', 'hole'] },
  { tier: 1, w: 'nose', zh: '鼻子', a: 'rose', azh: '玫瑰', wrong: ['nest', 'news'] },
  { tier: 2, w: 'blue', zh: '藍色', a: 'shoe', azh: '鞋子', wrong: ['show', 'bus'] },
  { tier: 2, w: 'eight', zh: '八', a: 'late', azh: '遲的', wrong: ['light', 'eat'] },
  { tier: 2, w: 'said', zh: '說了', a: 'bed', azh: '床', wrong: ['seed', 'sad'] },
  { tier: 2, w: 'bear', zh: '熊', a: 'chair', azh: '椅子', wrong: ['bar', 'bee'] },
  { tier: 2, w: 'two', zh: '二', a: 'zoo', azh: '動物園', wrong: ['toe', 'toy'] },
  { tier: 2, w: 'sea', zh: '海', a: 'key', azh: '鑰匙', wrong: ['sky', 'sew'] },
  { tier: 2, w: 'head', zh: '頭', a: 'red', azh: '紅色', wrong: ['heat', 'heed'] },
  { tier: 3, w: 'though', zh: '雖然', a: 'go', azh: '去', wrong: ['tough', 'through'] },
  { tier: 3, w: 'blood', zh: '血', a: 'mud', azh: '泥巴', wrong: ['food', 'load'] },
  { tier: 3, w: 'move', zh: '移動', a: 'prove', azh: '證明', wrong: ['love', 'drove'] },
  { tier: 3, w: 'heard', zh: '聽見了', a: 'bird', azh: '鳥', wrong: ['beard', 'hard'] },
  { tier: 3, w: 'enough', zh: '足夠', a: 'stuff', azh: '東西', wrong: ['though', 'cough'] },
  { tier: 3, w: 'height', zh: '高度', a: 'kite', azh: '風箏', wrong: ['weight', 'hate'] },
];

RELIC_PUZ.ledger = [
  { tier: 1, title: 'Snack Stall', cols: ['Item', 'Price'], rows: [['Juice', '$2'], ['Bread', '$3'], ['Soup', '$5']], q: 'How much is the soup?', a: '$5', wrong: ['$3', '$2'], zh: '小吃攤價目表', qzh: '湯多少錢？' },
  { tier: 1, title: 'Ferry Times', cols: ['To', 'Leaves'], rows: [['North Pier', '8:15'], ['Old Fort', '9:40'], ['Lighthouse', '11:05']], q: 'When does the boat to Old Fort leave?', a: '9:40', wrong: ['8:15', '11:05'], zh: '渡輪時刻表', qzh: '往 Old Fort 的船幾點開？' },
  { tier: 1, title: 'Museum Rooms', cols: ['Room', 'Floor'], rows: [['Maps', '1st'], ['Masks', '2nd'], ['Drums', '3rd']], q: 'Which floor is the Masks room on?', a: '2nd', wrong: ['1st', '3rd'], zh: '博物館展間樓層表', qzh: '面具展間在幾樓？' },
  { tier: 1, title: 'Weather Board', cols: ['Day', 'Weather'], rows: [['Monday', 'Sunny'], ['Tuesday', 'Rainy'], ['Wednesday', 'Windy']], q: 'What will Tuesday be like?', a: 'Rainy', wrong: ['Sunny', 'Windy'], zh: '天氣看板', qzh: '星期二天氣如何？' },
  { tier: 1, title: 'Score Board', cols: ['Team', 'Points'], rows: [['Wolves', '12'], ['Eagles', '9'], ['Turtles', '15']], q: 'How many points do the Eagles have?', a: '9', wrong: ['12', '15'], zh: '比賽記分板', qzh: 'Eagles 隊幾分？' },
  { tier: 1, title: 'Our Stables', cols: ['Horse', 'Color'], rows: [['Storm', 'gray'], ['Amber', 'brown'], ['Snow', 'white']], q: 'What color is Amber?', a: 'brown', wrong: ['gray', 'white'], zh: '馬廄名冊', qzh: 'Amber 是什麼顏色？' },
  { tier: 1, title: 'Morning Classes', cols: ['Time', 'Class'], rows: [['9:00', 'Music'], ['10:00', 'Art'], ['11:00', 'Science']], q: 'Which class starts at 10:00?', a: 'Art', wrong: ['Music', 'Science'], zh: '上午課表', qzh: '十點開始的是什麼課？' },
  { tier: 2, title: 'Bus Station', cols: ['Bus', 'Leaves'], rows: [['Bus A', '9:20'], ['Bus B', '8:50'], ['Bus C', '10:10']], q: 'Which bus leaves first?', a: 'Bus B', wrong: ['Bus A', 'Bus C'], zh: '公車站時刻表', qzh: '哪一班公車最早開？' },
  { tier: 2, title: 'Boat Rental', cols: ['Boat', 'Per hour'], rows: [['Raft', '$12'], ['Canoe', '$6'], ['Kayak', '$8']], q: 'Which boat is the cheapest?', a: 'Canoe', wrong: ['Raft', 'Kayak'], zh: '租船價目表', qzh: '哪種船最便宜？' },
  { tier: 2, title: 'Bakery Hours', cols: ['Day', 'Hours'], rows: [['Monday', '9 to 5'], ['Tuesday', 'Closed'], ['Wednesday', '9 to 8']], q: 'On which day is the bakery closed?', a: 'Tuesday', wrong: ['Monday', 'Wednesday'], zh: '麵包店營業時間', qzh: '麵包店哪天休息？' },
  { tier: 2, title: 'Race Results', cols: ['Runner', 'Time'], rows: [['Bo', '42 sec'], ['Amy', '39 sec'], ['Cal', '45 sec']], q: 'Who won the race?', a: 'Amy', wrong: ['Cal', 'Bo'], zh: '賽跑成績表', qzh: '誰贏了比賽？' },
  { tier: 2, title: 'Noon Weather', cols: ['City', 'Temp'], rows: [['Oslo', '5°C'], ['Cairo', '28°C'], ['Lima', '19°C']], q: 'Which city is the warmest?', a: 'Cairo', wrong: ['Oslo', 'Lima'], zh: '各城市中午氣溫', qzh: '哪個城市最暖？' },
  { tier: 2, title: 'Library', cols: ['Day', 'Closes at'], rows: [['Monday', '5 p.m.'], ['Friday', '8 p.m.'], ['Saturday', '1 p.m.']], q: 'On which day does it close the latest?', a: 'Friday', wrong: ['Monday', 'Saturday'], zh: '圖書館閉館時間', qzh: '哪天最晚閉館？' },
  { tier: 2, title: "Today's Shows", cols: ['Show', 'Price', 'Starts'], rows: [['Puppets', '$4', '1:00'], ['Magic', '$7', '3:00'], ['Dance', '$5', '5:00']], q: 'Which show costs the least?', a: 'Puppets', wrong: ['Magic', 'Dance'], zh: '今日表演節目表', qzh: '哪場表演最便宜？' },
  { tier: 3, title: 'Hill Train', cols: ['Stop', 'Time'], rows: [['Hilltop', '2:10'], ['River', '2:35'], ['Harbor', '3:00']], q: 'How long is the ride from Hilltop to River?', a: '25 minutes', wrong: ['35 minutes', '50 minutes'], zh: '山線列車時刻表', qzh: '從 Hilltop 到 River 要多久？' },
  { tier: 3, title: 'Cave Tickets', cols: ['Visitor', 'Price'], rows: [['Adult', '$9'], ['Child', '$5'], ['Senior', '$6']], q: 'How much for one adult and two children?', a: '$19', wrong: ['$14', '$23'], zh: '洞窟門票價目表', qzh: '一位大人加兩位兒童多少錢？' },
  { tier: 3, title: 'Town Buses', cols: ['Bus', 'Leaves'], rows: [['Red', '9:45'], ['Blue', '10:05'], ['Green', '10:30']], q: 'It is 9:50 now. How long until the next bus?', a: '15 minutes', wrong: ['40 minutes', '5 minutes'], zh: '市區公車時刻表', qzh: '現在 9:50，距離下一班車還要多久？' },
  { tier: 3, title: 'Two-Day Games', cols: ['Team', 'Day 1', 'Day 2'], rows: [['Lions', '8', '7'], ['Bears', '9', '4'], ['Hawks', '6', '6']], q: 'Which team has the most points in total?', a: 'Lions', wrong: ['Bears', 'Hawks'], zh: '兩天賽事積分表', qzh: '兩天合計哪隊分數最高？' },
  { tier: 3, title: 'Tea House', cols: ['Item', 'Price'], rows: [['Tea', '$2'], ['Cake', '$4'], ['Pie', '$6']], q: 'You pay $10 for a cake and a tea. What is your change?', a: '$4', wrong: ['$6', '$8'], zh: '茶屋價目表', qzh: '付 10 元買蛋糕和茶，找多少錢？' },
  { tier: 3, title: 'Island Ferry', cols: ['Trip', 'Leaves', 'Arrives'], rows: [['Morning', '7:30', '9:00'], ['Noon', '12:15', '1:30'], ['Evening', '5:00', '6:45']], q: 'Which trip takes the least time?', a: 'Noon', wrong: ['Morning', 'Evening'], zh: '離島渡輪班次表', qzh: '哪一班航程最短？' },
];
