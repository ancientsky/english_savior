/* ===== 秘境遠征 puzzle content =====
   Rule for every entry: one defensible answer only. Before adding a distractor
   ask "could a sharp twelve-year-old argue for it?" — if yes, swap it.

   riddle  text + answer `a` + three wrong tablets `no`
   plates  4 rows, each a definition `clue`, the plate `ok` and two wrong plates.
           A row's wrong plates must not fit that row's clue.
   beam    a clue (opposite / another word) and three crystals: `a` + two `no`
   cipher  a short passage (numbers written as words, it is a listening task),
           a question, `calc` over those numbers and the 2-3 digit `code`
*/

const RELIC_PUZ = {
  riddle: [
    /* tier 1 */
    { tier: 1, text: 'I have hands but I cannot clap. I have a face but I cannot smile. What am I?', a: 'clock', no: ['mirror', 'glove', 'mask'], zh: '時鐘有指針(hands)和鐘面(face)' },
    { tier: 1, text: 'I have many keys, but I cannot open a single door. What am I?', a: 'piano', no: ['lock', 'map', 'drum'], zh: '鋼琴的琴鍵也叫 keys' },
    { tier: 1, text: 'The more I dry, the wetter I get. What am I?', a: 'towel', no: ['sun', 'soap', 'fan'], zh: '毛巾把別人擦乾(dry)，自己卻變濕' },
    { tier: 1, text: 'You have to break me before you can cook what is inside me. What am I?', a: 'egg', no: ['cup', 'bell', 'pen'], zh: '蛋要打破(break)才能煮裡面的東西' },
    { tier: 1, text: 'I have one eye, but I cannot see. What am I?', a: 'needle', no: ['cat', 'lamp', 'spoon'], zh: '針孔的英文是 the eye of a needle' },
    { tier: 1, text: 'I have many teeth, but I never eat. What am I?', a: 'comb', no: ['shark', 'spoon', 'plate'], zh: '梳子的齒也叫 teeth' },
    { tier: 1, text: 'I follow you all day in the sun, but I never say a word. What am I?', a: 'shadow', no: ['echo', 'bird', 'clock'], zh: '影子(shadow)跟著你，卻不出聲' },
    { tier: 1, text: 'I am tall when I am young and short when I am old. What am I?', a: 'candle', no: ['tree', 'tower', 'ladder'], zh: '蠟燭越燒越短' },
    { tier: 1, text: 'I have a neck, but I have no head. What am I?', a: 'bottle', no: ['giraffe', 'chair', 'drum'], zh: '瓶頸是 the neck of a bottle' },
    { tier: 1, text: 'I can travel around the world while I stay in one corner. What am I?', a: 'stamp', no: ['ship', 'bird', 'wheel'], zh: '郵票貼在信封角落，跟著信環遊世界' },
    /* tier 2 */
    { tier: 2, text: 'I have no mouth, but I answer when you shout in the mountains. What am I?', a: 'echo', no: ['wind', 'radio', 'parrot'], zh: '山谷裡回答你的是回音(echo)' },
    { tier: 2, text: 'I have cities but no houses, and rivers but no water. What am I?', a: 'map', no: ['desert', 'island', 'painting'], zh: '地圖上有城市和河流，卻都不是真的' },
    { tier: 2, text: 'The more of me you take, the more of me you leave behind. What am I?', a: 'footsteps', no: ['coins', 'gifts', 'naps'], zh: '走越多步(take steps)，身後留下越多腳印' },
    { tier: 2, text: 'If you have me, you may want to share me. If you share me, you lose me. What am I?', a: 'secret', no: ['story', 'smile', 'song'], zh: '秘密一說出去就不再是秘密' },
    { tier: 2, text: 'I am not alive, but I grow. I need air, and water can kill me. What am I?', a: 'fire', no: ['tree', 'fish', 'stone'], zh: '火不是生物卻會變大，需要空氣、怕水' },
    { tier: 2, text: 'The more you take away from me, the bigger I get. What am I?', a: 'hole', no: ['pile', 'cake', 'sandwich'], zh: '洞：挖走越多就越大' },
    { tier: 2, text: 'If you say my name, you break me. What am I?', a: 'silence', no: ['secret', 'echo', 'shadow'], zh: '一開口說 silence，安靜就被打破了' },
    { tier: 2, text: 'I run but never walk. I have a mouth but never talk. What am I?', a: 'river', no: ['road', 'horse', 'clock'], zh: '河流會 run(流動)，河口叫 mouth' },
    { tier: 2, text: 'I copy everything you do, but I am not alive. Your left hand is my right.', a: 'mirror', no: ['echo', 'parrot', 'camera'], zh: '鏡子裡左右相反' },
    { tier: 2, text: 'I go up over your head when the rain comes down. What am I?', a: 'umbrella', no: ['kite', 'ladder', 'bucket'], zh: '下雨時雨傘撐到頭上' },
    /* tier 3 */
    { tier: 3, text: 'I am always coming, but I never arrive. What am I?', a: 'tomorrow', no: ['yesterday', 'river', 'winter'], zh: '明天到了就變成今天' },
    { tier: 3, text: 'I go up every year, but I never come down. What am I?', a: 'age', no: ['rain', 'sun', 'bird'], zh: '年齡只會增加' },
    { tier: 3, text: 'It belongs to you, but other people use it much more than you do.', a: 'name', no: ['phone', 'shadow', 'bed'], zh: '你的名字，多半是別人在叫' },
    { tier: 3, text: 'I can fill a whole room, but I take up no space. What am I?', a: 'light', no: ['air', 'water', 'smoke'], zh: '光能照滿房間卻不占空間' },
    { tier: 3, text: 'I have a spine but no bones, and many leaves but no roots. What am I?', a: 'book', no: ['tree', 'snake', 'ladder'], zh: '書背叫 spine，書頁也叫 leaves' },
    { tier: 3, text: 'You can break me without touching me, so think before you make me.', a: 'promise', no: ['window', 'glass', 'stick'], zh: '承諾(promise)不用碰也能被打破' },
    { tier: 3, text: 'I am lighter than a feather, yet the strongest person cannot hold me for long.', a: 'breath', no: ['stone', 'rope', 'sword'], zh: '呼吸很輕，但誰也憋不久' },
    { tier: 3, text: 'I am full of holes, but I can still hold water. What am I?', a: 'sponge', no: ['net', 'ladder', 'ring'], zh: '海綿(sponge)滿是孔洞卻能吸住水' },
    { tier: 3, text: 'I have a needle, but I never sew. Travellers trust me to find north.', a: 'compass', no: ['clock', 'thread', 'arrow'], zh: '指南針的指針也叫 needle' },
    { tier: 3, text: 'I hold a little desert inside me. Turn me over, and time starts again.', a: 'hourglass', no: ['pyramid', 'camel', 'bucket'], zh: '沙漏裡裝著沙，翻過來重新計時' },
  ],

  plates: [
    /* tier 1 */
    { tier: 1, title: 'What to Wear', rows: [
      { clue: 'You wear these on your feet, inside your shoes.', ok: 'socks', no: ['gloves', 'scarf'] },
      { clue: 'You wear these on your hands when it is cold.', ok: 'gloves', no: ['boots', 'belt'] },
      { clue: 'You wear this around your neck in winter.', ok: 'scarf', no: ['cap', 'socks'] },
      { clue: 'You wear this around your waist to hold up your pants.', ok: 'belt', no: ['hat', 'glasses'] } ] },
    { tier: 1, title: 'Desert and Forest Animals', rows: [
      { clue: 'This animal has a hump on its back and walks in the desert.', ok: 'camel', no: ['monkey', 'frog'] },
      { clue: 'This animal has a very long nose called a trunk.', ok: 'elephant', no: ['lion', 'rabbit'] },
      { clue: 'This animal has no legs and moves on its belly.', ok: 'snake', no: ['turtle', 'spider'] },
      { clue: 'This animal carries its hard shell home on its back.', ok: 'turtle', no: ['bat', 'horse'] } ] },
    { tier: 1, title: 'In the Kitchen', rows: [
      { clue: 'You use this to eat soup.', ok: 'spoon', no: ['fork', 'knife'] },
      { clue: 'You use this to cut bread.', ok: 'knife', no: ['spoon', 'cup'] },
      { clue: 'This machine keeps food cold.', ok: 'fridge', no: ['oven', 'stove'] },
      { clue: 'You drink tea from this.', ok: 'cup', no: ['plate', 'fork'] } ] },
    { tier: 1, title: 'At School', rows: [
      { clue: 'You use this to rub out pencil marks.', ok: 'eraser', no: ['ruler', 'glue'] },
      { clue: 'You use this to draw a straight line.', ok: 'ruler', no: ['eraser', 'bag'] },
      { clue: 'You go to this place to borrow books.', ok: 'library', no: ['gym', 'kitchen'] },
      { clue: 'This person helps students learn in class.', ok: 'teacher', no: ['driver', 'farmer'] } ] },
    { tier: 1, title: 'Under the Sky', rows: [
      { clue: 'It shines in the sky during the day and warms us.', ok: 'sun', no: ['moon', 'cloud'] },
      { clue: 'Water falls from clouds as this.', ok: 'rain', no: ['sand', 'smoke'] },
      { clue: 'This is land with water all around it.', ok: 'island', no: ['mountain', 'forest'] },
      { clue: 'This is a very dry place full of sand.', ok: 'desert', no: ['lake', 'jungle'] } ] },
    { tier: 1, title: 'Your Body', rows: [
      { clue: 'You hear with these.', ok: 'ears', no: ['eyes', 'knees'] },
      { clue: 'You smell flowers with this.', ok: 'nose', no: ['elbow', 'back'] },
      { clue: 'It is in the middle of your leg, and it bends.', ok: 'knee', no: ['elbow', 'neck'] },
      { clue: 'Your hand has five of these.', ok: 'fingers', no: ['toes', 'teeth'] } ] },
    /* tier 2 */
    { tier: 2, title: 'People at Work', rows: [
      { clue: 'This person puts out fires.', ok: 'firefighter', no: ['farmer', 'dentist'] },
      { clue: 'This person takes care of your teeth.', ok: 'dentist', no: ['baker', 'pilot'] },
      { clue: 'This person flies a plane.', ok: 'pilot', no: ['sailor', 'driver'] },
      { clue: 'This person makes bread and cakes to sell.', ok: 'baker', no: ['butcher', 'fisherman'] } ] },
    { tier: 2, title: 'Around the City', rows: [
      { clue: 'You go here to see old and important things from history.', ok: 'museum', no: ['bakery', 'bank'] },
      { clue: 'You go here to buy medicine.', ok: 'pharmacy', no: ['library', 'bakery'] },
      { clue: 'You wait here to get on a train.', ok: 'station', no: ['harbor', 'garage'] },
      { clue: 'This is built over a river so people can cross.', ok: 'bridge', no: ['tunnel', 'tower'] } ] },
    { tier: 2, title: 'Wild Weather', rows: [
      { clue: 'A very strong wind with heavy rain from the sea.', ok: 'typhoon', no: ['drought', 'rainbow'] },
      { clue: 'A bright flash of electricity in the sky.', ok: 'lightning', no: ['thunder', 'fog'] },
      { clue: 'A cloud close to the ground that makes it hard to see.', ok: 'fog', no: ['frost', 'breeze'] },
      { clue: 'A long time with no rain at all.', ok: 'drought', no: ['flood', 'storm'] } ] },
    { tier: 2, title: 'The Explorer\'s Bag', rows: [
      { clue: 'It shows you which way is north.', ok: 'compass', no: ['ladder', 'whistle'] },
      { clue: 'You sleep inside it when you camp outdoors.', ok: 'tent', no: ['boat', 'bucket'] },
      { clue: 'You carry a light in your hand with this.', ok: 'lantern', no: ['hammer', 'blanket'] },
      { clue: 'It is long and strong, and you tie things with it.', ok: 'rope', no: ['stick', 'mirror'] } ] },
    { tier: 2, title: 'At the Market', rows: [
      { clue: 'The amount of money you pay for something.', ok: 'price', no: ['weight', 'size'] },
      { clue: 'A person who buys things from a shop.', ok: 'customer', no: ['owner', 'guard'] },
      { clue: 'The money you get back after you pay too much.', ok: 'change', no: ['tip', 'tax'] },
      { clue: 'Costing very little money.', ok: 'cheap', no: ['rare', 'heavy'] } ] },
    { tier: 2, title: 'How Do You Feel?', rows: [
      { clue: 'You feel this way when you need water.', ok: 'thirsty', no: ['hungry', 'sleepy'] },
      { clue: 'You feel this way just before a big test.', ok: 'nervous', no: ['bored', 'full'] },
      { clue: 'You feel this way when there is nothing interesting to do.', ok: 'bored', no: ['afraid', 'proud'] },
      { clue: 'You feel this way after you do something very well.', ok: 'proud', no: ['sorry', 'lonely'] } ] },
    /* tier 3 */
    { tier: 3, title: 'Lost Kingdoms', rows: [
      { clue: 'A huge stone building with four sides shaped like triangles.', ok: 'pyramid', no: ['statue', 'fountain'] },
      { clue: 'Gold, jewels and other things of great value.', ok: 'treasure', no: ['furniture', 'rubbish'] },
      { clue: 'The broken parts of very old buildings.', ok: 'ruins', no: ['roots', 'ropes'] },
      { clue: 'A man who rules a country and wears a crown.', ok: 'king', no: ['merchant', 'soldier'] } ] },
    { tier: 3, title: 'On the Journey', rows: [
      { clue: 'A group of people and animals who travel together across a desert.', ok: 'caravan', no: ['village', 'library'] },
      { clue: 'A place in the desert with water and trees.', ok: 'oasis', no: ['volcano', 'glacier'] },
      { clue: 'A person who shows the way to other people.', ok: 'guide', no: ['guest', 'thief'] },
      { clue: 'A long trip from one place to another.', ok: 'journey', no: ['journal', 'joke'] } ] },
    { tier: 3, title: 'What Kind of Person?', rows: [
      { clue: 'Someone who is not afraid to face danger.', ok: 'brave', no: ['shy', 'lazy'] },
      { clue: 'Someone who always tells the truth.', ok: 'honest', no: ['greedy', 'rude'] },
      { clue: 'Someone who can wait for a long time without getting angry.', ok: 'patient', no: ['careless', 'selfish'] },
      { clue: 'Someone who likes to give things to others.', ok: 'generous', no: ['jealous', 'stubborn'] } ] },
    { tier: 3, title: 'Actions of an Explorer', rows: [
      { clue: 'To find something that nobody knew about before.', ok: 'discover', no: ['destroy', 'decorate'] },
      { clue: 'To go away and become impossible to see.', ok: 'disappear', no: ['appear', 'arrive'] },
      { clue: 'To keep someone or something safe from harm.', ok: 'protect', no: ['punish', 'attack'] },
      { clue: 'To say that you will surely do something.', ok: 'promise', no: ['refuse', 'forget'] } ] },
    { tier: 3, title: 'Time and Numbers', rows: [
      { clue: 'A period of one hundred years.', ok: 'century', no: ['decade', 'season'] },
      { clue: 'A group of twelve things.', ok: 'dozen', no: ['pair', 'score'] },
      { clue: 'Twelve o\'clock at night.', ok: 'midnight', no: ['noon', 'sunset'] },
      { clue: 'The time when the sun first comes up.', ok: 'dawn', no: ['dusk', 'midday'] } ] },
    { tier: 3, title: 'Secrets of the Temple', rows: [
      { clue: 'A figure of a person or animal made of stone or metal.', ok: 'statue', no: ['ceiling', 'curtain'] },
      { clue: 'You climb these to go up or down in a building.', ok: 'stairs', no: ['walls', 'windows'] },
      { clue: 'A long narrow way that goes under the ground.', ok: 'tunnel', no: ['balcony', 'roof'] },
      { clue: 'Something hidden that very few people know.', ok: 'secret', no: ['signal', 'sample'] } ] },
  ],

  beam: [
    /* tier 1 */
    { tier: 1, clue: "the opposite of 'hot'", a: 'cold', no: ['dry', 'tall'], zh: 'hot 熱的 ↔ cold 冷的' },
    { tier: 1, clue: "the opposite of 'big'", a: 'small', no: ['heavy', 'long'], zh: 'big 大的 ↔ small 小的' },
    { tier: 1, clue: "the opposite of 'open'", a: 'closed', no: ['empty', 'clean'], zh: 'open 開著的 ↔ closed 關著的' },
    { tier: 1, clue: "the opposite of 'fast'", a: 'slow', no: ['soft', 'short'], zh: 'fast 快的 ↔ slow 慢的' },
    { tier: 1, clue: "the opposite of 'old' (for a person)", a: 'young', no: ['new', 'weak'], zh: '形容人時 old 年老的 ↔ young 年輕的' },
    { tier: 1, clue: "the opposite of 'full'", a: 'empty', no: ['tall', 'round'], zh: 'full 滿的 ↔ empty 空的' },
    { tier: 1, clue: "another word for 'happy'", a: 'glad', no: ['angry', 'tired'], zh: 'happy ≈ glad 高興的' },
    { tier: 1, clue: "another word for 'begin'", a: 'start', no: ['finish', 'wait'], zh: 'begin ≈ start 開始' },
    { tier: 1, clue: "another word for 'large'", a: 'big', no: ['thin', 'low'], zh: 'large ≈ big 大的' },
    { tier: 1, clue: "the opposite of 'up'", a: 'down', no: ['over', 'near'], zh: 'up 向上 ↔ down 向下' },
    /* tier 2 */
    { tier: 2, clue: "the opposite of 'ancient'", a: 'modern', no: ['heavy', 'narrow'], zh: 'ancient 古老的 ↔ modern 現代的' },
    { tier: 2, clue: "the opposite of 'dangerous'", a: 'safe', no: ['strong', 'wild'], zh: 'dangerous 危險的 ↔ safe 安全的' },
    { tier: 2, clue: "the opposite of 'arrive'", a: 'leave', no: ['enter', 'reach'], zh: 'arrive 抵達 ↔ leave 離開' },
    { tier: 2, clue: "the opposite of 'remember'", a: 'forget', no: ['forgive', 'follow'], zh: 'remember 記得 ↔ forget 忘記' },
    { tier: 2, clue: "the opposite of 'expensive'", a: 'cheap', no: ['rich', 'useful'], zh: 'expensive 昂貴的 ↔ cheap 便宜的' },
    { tier: 2, clue: "the opposite of 'shallow'", a: 'deep', no: ['wide', 'wet'], zh: 'shallow 淺的 ↔ deep 深的' },
    { tier: 2, clue: "another word for 'quick'", a: 'fast', no: ['quiet', 'late'], zh: 'quick ≈ fast 快的' },
    { tier: 2, clue: "another word for 'silent'", a: 'quiet', no: ['quick', 'bright'], zh: 'silent ≈ quiet 安靜的' },
    { tier: 2, clue: "another word for 'difficult'", a: 'hard', no: ['easy', 'short'], zh: 'difficult ≈ hard 困難的' },
    { tier: 2, clue: "another word for 'shout'", a: 'yell', no: ['whisper', 'yawn'], zh: 'shout ≈ yell 大叫' },
    /* tier 3 */
    { tier: 3, clue: "the opposite of 'victory'", a: 'defeat', no: ['prize', 'battle'], zh: 'victory 勝利 ↔ defeat 失敗' },
    { tier: 3, clue: "the opposite of 'increase'", a: 'decrease', no: ['improve', 'collect'], zh: 'increase 增加 ↔ decrease 減少' },
    { tier: 3, clue: "the opposite of 'brave'", a: 'cowardly', no: ['careful', 'polite'], zh: 'brave 勇敢的 ↔ cowardly 膽小的' },
    { tier: 3, clue: "the opposite of 'accept'", a: 'refuse', no: ['receive', 'agree'], zh: 'accept 接受 ↔ refuse 拒絕' },
    { tier: 3, clue: "the opposite of 'rough'", a: 'smooth', no: ['tough', 'thick'], zh: 'rough 粗糙的 ↔ smooth 光滑的' },
    { tier: 3, clue: "another word for 'enormous'", a: 'huge', no: ['tiny', 'ugly'], zh: 'enormous ≈ huge 巨大的' },
    { tier: 3, clue: "another word for 'strange'", a: 'weird', no: ['strong', 'ordinary'], zh: 'strange ≈ weird 奇怪的' },
    { tier: 3, clue: "another word for 'choose'", a: 'select', no: ['refuse', 'search'], zh: 'choose ≈ select 挑選' },
    { tier: 3, clue: "another word for 'purchase'", a: 'buy', no: ['sell', 'lend'], zh: 'purchase ≈ buy 購買' },
    { tier: 3, clue: "another word for 'assist'", a: 'help', no: ['insist', 'attack'], zh: 'assist ≈ help 幫助' },
  ],

  cipher: [
    /* tier 1 */
    { tier: 1, text: 'The temple gate opens at seven fifteen. Do not be late.', ask: 'What time does the gate open?', calc: '715', code: '715', zh: 'seven fifteen = 7:15' },
    { tier: 1, text: 'The old map is in room two hundred and six. The door is blue.', ask: 'What is the room number?', calc: '206', code: '206', zh: 'two hundred and six = 206' },
    { tier: 1, text: 'A trader has twenty lanterns. He sells eight of them at the market.', ask: 'How many lanterns does he have now?', calc: '20-8', code: '12', zh: '20 − 8 = 12' },
    { tier: 1, text: 'There are nine camels by the well. Six more camels walk in from the desert.', ask: 'How many camels are there now?', calc: '9+6', code: '15', zh: '9 + 6 = 15' },
    { tier: 1, text: 'Lina finds eleven gold coins. Then she finds thirteen silver coins.', ask: 'How many coins does she find in all?', calc: '11+13', code: '24', zh: '11 + 13 = 24' },
    { tier: 1, text: 'The boat leaves the harbor at eight forty, when the tide is high.', ask: 'What time does the boat leave?', calc: '840', code: '840', zh: 'eight forty = 8:40' },
    { tier: 1, text: 'The tower has thirty steps. The guard has already climbed seventeen of them.', ask: 'How many steps are left?', calc: '30-17', code: '13', zh: '30 − 17 = 13' },
    { tier: 1, text: 'There are five baskets in the tent. Each basket holds four oranges.', ask: 'How many oranges are there?', calc: '5*4', code: '20', zh: '5 × 4 = 20' },
    /* tier 2 */
    { tier: 2, text: 'The caravan left with twelve camels. Three ran away in the storm. Then the trader bought five more.', ask: 'How many camels are there now?', calc: '12-3+5', code: '14', zh: '12 − 3 + 5 = 14' },
    { tier: 2, text: 'The night market has six rows of stalls. Each row has eight stalls. Two stalls are closed.', ask: 'How many stalls are open?', calc: '6*8-2', code: '46', zh: '6 × 8 − 2 = 46' },
    { tier: 2, text: 'A carpet costs ninety coins. A lamp costs thirty-five coins. You buy one of each.', ask: 'How many coins do you pay?', calc: '90+35', code: '125', zh: '90 + 35 = 125' },
    { tier: 2, text: 'The priest lit forty candles in the temple. The wind blew out half of them. Then he lit three again.', ask: 'How many candles are burning now?', calc: '40/2+3', code: '23', zh: '40 ÷ 2 + 3 = 23' },
    { tier: 2, text: 'The ship was due at six fifty. Because of the fog, it came twenty minutes late.', ask: 'What time did the ship come?', calc: '710', code: '710', zh: '6:50 晚 20 分鐘 = 7:10' },
    { tier: 2, text: 'Omar has one hundred coins. He pays forty-five for a map and twenty for a rope.', ask: 'How many coins does he have left?', calc: '100-45-20', code: '35', zh: '100 − 45 − 20 = 35' },
    { tier: 2, text: 'Four explorers share the dates equally. Each of them gets seven dates, and two are left over.', ask: 'How many dates were there at first?', calc: '4*7+2', code: '30', zh: '4 × 7 + 2 = 30' },
    { tier: 2, text: 'The first tower is fifty meters tall. The second tower is eighteen meters shorter.', ask: 'How tall is the second tower, in meters?', calc: '50-18', code: '32', zh: '50 − 18 = 32' },
    /* tier 3 */
    { tier: 3, text: 'A dozen jars stood in the tomb. Each jar held nine pearls. Thieves took fifteen pearls.', ask: 'How many pearls are left?', calc: '12*9-15', code: '93', zh: '12 × 9 − 15 = 93（a dozen = 12）' },
    { tier: 3, text: 'The caravan travels twenty-five kilometers a day. It walks for six days, then rests.', ask: 'How many kilometers has it travelled?', calc: '25*6', code: '150', zh: '25 × 6 = 150' },
    { tier: 3, text: 'The merchant bought eighty lanterns. He sold a quarter of them on Monday and ten on Tuesday.', ask: 'How many lanterns are left?', calc: '80-80/4-10', code: '50', zh: '80 − 80 ÷ 4 − 10 = 50（a quarter = 四分之一）' },
    { tier: 3, text: 'There are thirty-six sailors on the ship. Twice as many traders are on board.', ask: 'How many people are there, counting both sailors and traders?', calc: '36+36*2', code: '108', zh: '36 + 36 × 2 = 108' },
    { tier: 3, text: 'The tide comes in at nine forty-five. The cave stays dry until thirty minutes before that.', ask: 'Until what time does the cave stay dry?', calc: '915', code: '915', zh: '9:45 往前 30 分鐘 = 9:15' },
    { tier: 3, text: 'The king had two hundred guards. He sent sixty north and twice that number south.', ask: 'How many guards stayed with the king?', calc: '200-60-60*2', code: '20', zh: '200 − 60 − 120 = 20' },
    { tier: 3, text: 'Each map piece costs fifteen coins. You have one hundred coins and buy as many pieces as you can.', ask: 'How many coins do you have left?', calc: '100-6*15', code: '10', zh: '最多買 6 片：100 − 90 = 10' },
    { tier: 3, text: 'The old bridge has seventy-two boards. One in every eight boards is broken.', ask: 'How many boards are not broken?', calc: '72-72/8', code: '63', zh: '72 − 72 ÷ 8 = 63' },
  ],
};
