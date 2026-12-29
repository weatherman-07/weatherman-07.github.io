// The townsfolk's conversations (owner: people). One entry per role:
//   { noun, hello: [first meeting], again: [met before], bye: [...], sky: {weatherOrPhase: [...]} (optional), talks: [talk] }
//   talk   = { t: line | [pages], c: [choice] }              choice = [what you say, reply line | [pages], more?]   more = { c: [choice] }
// Any line may be a function of K (talk-world.js). "{n}" is the speaker's name.

const devotee = {
  noun: "devotee",
  hello: ["Namaskaram. I am {n}. You have the face of someone who skipped breakfast.", "Om Namah Shivaya. {n}, that is my name. You are new in the city, no?"],
  again: ["Again you! The gods are sending you to me, or you are lost.", "Namaste, shoulder-bag friend. {n} remembers.", "Ah, you came back. Good. Good people circle back, like pradakshina."],
  bye: ["Go safely.", "May your lamp never go out.", "Take prasadam if anybody offers. Always."],
  sky: { storm: ["The rain is washing the steps for us. Free service."], dawn: ["Dawn darshan is the best. No queue, only sleepy elephant."] },
  talks: [
    {
      t: "I am doing my rounds of the temple. Seven times. I have lost count at four, twice.",
      c: [
        ["Shall I count for you?", ["So kind! But then who gets the blessing, you or me?", "Walk with me one round. We will split it, fifty-fifty."]],
        ["Where should a newcomer go?", [(K) => `Start at the Gopuram Gate, ${K.place(/gopuram/i)}. Look up until your neck complains.`, (K) => `Then the Lotus Pavilion, ${K.place(/lotus/i)}. Very peaceful. Only the frogs argue.`]],
        ["Any advice for a traveller?", [(K) => K.tip()]],
      ],
    },
    {
      t: "I asked for one thing at the shrine today. Only one. I am trying not to be greedy.",
      c: [
        ["What did you ask for?", ["That my son will answer his phone. Big ask, I know.", "Last week he sent a thumbs up. I lit two lamps."], {
          c: [
            ["Maybe call him again?", ["Calling, calling. He says message me. I say the gods take calls, why not you?"]],
            ["A thumbs up is something.", ["You are correct. From that boy it is a full epic."]],
          ],
        }],
        ["Wishes work better in secret.", ["Who told you that? My aunty says the same. Fine, I did not tell you anything."]],
      ],
    },
    {
      t: "Someone phoned saying he is calling on behalf of the temple, donate now to this number. Very sweet voice.",
      c: [
        ["Did you pay?", ["Not one paisa. I said I will put it in the hundi with my own hand.", "He cut the call. Devotion does not come with a countdown timer."]],
        ["Good. Check at the counter first.", ["Exactly. The counter man is rude but he is real. Real rude is better than fake sweet."]],
      ],
    },
    {
      t: [(K) => `I hear you are collecting the pandits' scrolls. ${K.scrolls()} so far, the flower seller says.`, "News travels fast here. Faster than the rickshaw."],
      c: [
        ["Which one is closest?", [(K) => K.hint()]],
        ["Why do pandits carry hacking notes?", ["Knowledge is knowledge, kanna. Once it was grammar and stars. Now it is stacks and heaps.", "Same head nodding, same patience. Only the homework changed."]],
      ],
    },
  ],
};

const waterwoman = {
  noun: "woman with the pot",
  hello: ["Careful, the pot! I am {n}. This pot and I have been together since my wedding.", "Namaste. {n}. Talk, but don't make me laugh, it spills."],
  again: ["You again. The pot also recognises you.", "Blue shirt! {n} is still carrying water. Some things never finish.", "Back so soon? Either you like me or you like gossip."],
  bye: ["I must go. The rice is not going to wash itself.", "Stay dry. Well, drier.", "Come to the ghat sometime, we have all the news."],
  sky: { storm: ["Water from below in the pot, water from above on my head. Very complete."], drizzle: ["Drizzle is good. The pot fills itself while I gossip."] },
  talks: [
    {
      t: "You know the stepwell? I go there for water and for news. The water is sometimes clean.",
      c: [
        ["What's the news?", ["Kamala's goat ate a wedding invitation. So now the goat is invited.", "Also the elephant sneezed on the priest. Both are fine. One is embarrassed."]],
        ["Where is the stepwell?", [(K) => `The Stepwell is ${K.place(/stepwell/i)}. Go down slowly. The steps are older than our quarrels.`]],
        ["That pot looks heavy.", ["Heavy? After thirty years the neck does not ask anymore.", "My husband carried it once. He still talks about it. Bravery story."]],
      ],
    },
    {
      t: "My neighbour asked for my phone, only to see one photo. She saw all four thousand.",
      c: [
        ["Lock your gallery, didi.", [(K) => `Lock I put now. ${K.tip()}`]],
        ["Did she like them?", ["She said why so many photos of one brinjal. It was a very handsome brinjal."]],
      ],
    },
    {
      t: "If you are walking to the river, the fish at the ghat come when they see a shadow. Very hopeful fellows.",
      c: [
        ["How do I get to the ghat?", [(K) => `River Ghat, ${K.place(/ghat/i)}. Sit on the third step. It is the only dry one.`]],
        ["I'll bring them puffed rice.", ["Good heart. Only a fistful. Last Tuesday one man fed them a whole packet and they filed no complaint."]],
      ],
    },
  ],
};

const aunty = {
  noun: "aunty",
  hello: ["Beta, stand properly, let me see you. So thin! I am {n} aunty.", "Hello, hello. {n} aunty. Who is your mother, does she know you are out in this?"],
  again: ["There you are. I was just telling someone you are too thin.", "Beta! {n} aunty never forgets a face or an unfinished plate.", "Again without sweater. I am not saying anything. I am only looking."],
  bye: ["Eat something.", "Go, go. And message your mother.", "Don't come late. To where, I don't know. Just don't."],
  talks: [
    {
      t: "I made extra murukku. Extra means I made enough for the whole street and two visiting armies.",
      c: [
        ["I'll take one.", ["One? Take four. One for now, one for the road, one for your emergency, one because I said.", "Careful, it is loud to chew. Don't eat near the sanctum."]],
        ["No thank you, I'm full.", ["Full! Such a word. Nobody has ever been full in front of me and survived it."], {
          c: [
            ["All right, just one.", ["See? Stomach also listens to reason."]],
            ["Save it for later?", ["Wrapping it now. Newspaper, thread, finished. No refunds."]],
          ],
        }],
      ],
    },
    {
      t: "My nephew works in computers. When anything happens he says, aunty, did you click something?",
      c: [
        ["Did you click something?", ["Of course I clicked! It said I won a scooter. I don't even drive.", "Now I ask myself first: did I enter any contest? No? Then no scooter."]],
        ["Show him before you click.", [(K) => `He says the same, only with more sighing. But this one I remember: ${K.tip()}`]],
      ],
    },
    {
      t: "Have you seen the elephant? Every morning she gets a bath and a garland. I get neither.",
      c: [
        ["You deserve both.", ["Finally! Somebody with sense. Go tell my husband, use exactly those words."]],
        ["Where is she?", [(K) => `Near Elephant Avenue, ${K.place(/elephant/i)}. Do not give her your murukku. My murukku.`]],
      ],
    },
  ],
};

const uncle = {
  noun: "uncle",
  hello: ["Yes, young person? {n} here. Retired. Twenty-nine years in the water board, never once got wet.", "Myself {n}. Your good name? No, don't tell, I will forget."],
  again: ["Ah, my young friend. Where were we? I was giving advice.", "You again! Sit. Stand. Whatever, I will talk.", "{n} at your service. Mostly at your ear."],
  bye: ["Okay, okay. I have to go and do nothing.", "Carry an umbrella next time. A man without umbrella has no plan.", "Regards at home."],
  sky: { storm: ["This umbrella has seen nineteen monsoons. Today it is reconsidering."], noon: ["Umbrella in noon also. Sun is just dry rain."] },
  talks: [
    {
      t: "Young people want everything fast. In my time a letter took nine days and we were grateful for the eighth.",
      c: [
        ["How did you spot fake letters?", ["Simple. My brother never says please. A letter from him with please, we burnt it.", "Today also same. If your friend suddenly writes like a bank, phone the fellow."]],
        ["Things are better now.", ["Better! Now a stranger can cheat me from another continent while I am in my banian.", "Progress."]],
      ],
    },
    {
      t: "I have a theory about passwords. You want to hear? Wrong question. You are hearing.",
      c: [
        ["Go on, uncle.", ["I use the name of my first scooter, the year it broke down, and the thing I shouted.", "Very long. Very private. The last part I cannot repeat in a temple town."]],
        ["Please tell me it's not 1234.", ["Do I look like a man with 1234? It is 12345. One extra. Joking, joking!", (K) => K.tip()]],
      ],
    },
    {
      t: (K) => `You want a shortcut anywhere? I know all the shortcuts. The chai stall is ${K.chaiStall()}, for example.`,
      c: [
        ["Shortcut to the next scroll?", [(K) => K.hint(), "That is not a shortcut, that is only the way. But said confidently."]],
        ["And the Ramlila ground?", [(K) => `The maidan is ${K.arena()}. In the evening go and see. Ravana has ten heads and still no good ideas.`]],
      ],
    },
  ],
};

const elder = {
  noun: "old gentleman",
  hello: ["Come closer, child. These knees do not come to you. I am {n}.", "{n} is my name. I was old before your rickshaw was a wheel."],
  again: ["The one with the bag returns. Sit, the stone is warm enough.", "Hm, I know that walk. Come, come."],
  bye: ["Walk gently. The stones are older than me, and that is saying.", "Go. And lift your feet at the thresholds."],
  talks: [
    {
      t: "When I was a boy, the watchman slept every afternoon and nothing was stolen. You know why?",
      c: [
        ["Because people were honest?", ["Because we had nothing! Hah. Now you have everything inside a small glass slab.", "So now you must be your own watchman, and no sleeping."]],
        ["Because of the dogs?", ["The dogs also slept. It was a union.", "These days, the watchman is an update. Let him in when he knocks, hah?"]],
      ],
    },
    {
      t: "This city has many doors. Only a few are locked, and those few have big stories.",
      c: [
        ["Tell me about the cave temple.", [(K) => `The Cave Temple is ${K.place(/cave/i)}. Cut from one rock, by people who never once said it cannot be done.`, "Inside, speak softly. The echo has a long memory and no discretion."]],
        ["And the hill shrine?", [(K) => `The Hill Shrine, ${K.place(/hill/i)}. Climb it once. From there all our troubles are the size of jasmine buds.`]],
        ["Any wisdom for me?", [(K) => K.tip(), "That one I learnt from my granddaughter. Wisdom goes upwards also."]],
      ],
    },
  ],
};

const kid = {
  noun: "kid",
  hello: ["Hello! I'm {n}. Are you an off-duty superhero?", "I am {n}. I am seven and three quarters. The quarters are important."],
  again: ["YOU! The banana person! {n} remembers!", "You came back! Did you bring anything? No? Okay, you can still stay.", "Hi hi! Watch me! Okay you missed it."],
  bye: ["Bye! Race you!", "Okay bye, I'm busy now. Very busy.", "Don't tell my amma I was here."],
  sky: { storm: ["Amma says come inside. I am inside. Inside the outside."], drizzle: ["I can catch drops on my tongue. My record is forty."], night: ["I'm not supposed to be awake. So you didn't see me."], midnight: ["Shhh. I am sleep-walking. Very carefully."] },
  talks: [
    {
      t: "Do you want to know a secret? It is a very big secret. I will tell you for one question.",
      c: [
        ["Ask your question.", ["Why do frogs talk at night but not in school? ...Wrong! Nobody knows. You pass.", "The secret: if you honk near a peacock, he opens his whole tail. He thinks it's his fans."]],
        ["Secrets should stay secret.", ["Okay, you are good at this. I told my sister one and by lunch the goat knew."]],
      ],
    },
    {
      t: "I made a password for our hideout. It is very strong. Want to guess?",
      c: [
        ["Is it 'password'?", ["How did you... NO. It is 'password' with a mango at the end. Nobody likes guessing mangoes."]],
        ["Don't tell me the real one!", ["Correct answer! You're allowed in. Amma says a secret told is a secret sold."]],
        ["Make it a silly long sentence.", ["Purple elephant eats seven idlis on Tuesday! ...Oh no, I said it out loud.", "New one. New one. Don't listen."]],
      ],
    },
    {
      t: "When I grow up I am going to be an elephant driver. Or a hacker. Or both, on the same elephant.",
      c: [
        ["A good hacker asks permission.", ["Even from the elephant?", "Okay. I will ask her nicely. With a banana. That is called a scope."]],
        ["Which is faster?", ["Elephant is slow but nobody stops her. Very high privileges."]],
      ],
    },
    {
      t: "A man online said he is also eight years old and wants my address. He has a moustache in his photo.",
      c: [
        ["Tell a grown-up right away.", ["I told Amma. Amma told Appa. Appa told him many things.", "Now the moustache man is blocked and I got a jalebi for telling."]],
        ["Never give your address.", ["I didn't! I gave him the address of the monkeys. Then Amma said don't answer at all. So, don't answer at all."]],
      ],
    },
  ],
};

const cyclist = {
  noun: "cyclist",
  hello: ["Ting ting! {n}. I deliver flowers. Faster than your rickshaw in traffic.", "Brakes are wet, so I stop when I can. I am {n}, hello."],
  again: ["You! Still walking? Sit on my carrier. No, don't, the jasmine.", "{n} again. We must stop meeting at wheel speed."],
  bye: ["Flowers are wilting, I fly!", "Ting ting. That means goodbye.", "Left side, always left side."],
  sky: { storm: ["Cycling in this is basically swimming with a bell."], noon: ["Noon delivery. The marigolds are fine, I am cooking."] },
  talks: [
    {
      t: "I lock my cycle even when I stop for one minute. People laugh. My cycle is still here.",
      c: [
        ["One minute is enough for a thief.", ["Thirty seconds, says my cousin, and he would know. He is slow and still lost two.", "Phone also. Screen lock. One second to lock, one month to regret."]],
        ["Can I borrow it?", ["For you, no. For anyone, no. This is called access control."]],
      ],
    },
    {
      t: "I have been to every corner of the city today. Ask me any distance.",
      c: [
        ["Where's the nearest scroll?", [(K) => K.hint()]],
        ["Where's the best ride?", [(K) => `Bamboo Run, ${K.place(/bamboo/i)}. The bamboo creaks like it is gossiping about you.`, "Take the rickshaw. On foot your knees will file a report."]],
      ],
    },
    {
      t: "A customer sent a payment screenshot. Very neat. Money, not so much.",
      c: [
        ["Check your own bank app.", ["Correct! A screenshot is a painting of money. I deliver when the real one lands."]],
        ["Did you give the flowers?", ["I gave him a drawing of flowers. Fair exchange, no?"]],
      ],
    },
  ],
};

const priest = {
  noun: "priest",
  hello: ["Om Shanti. I am {n}. The bell you heard was me, sorry and you're welcome.", "Blessings, child. {n}. Leave your slippers, keep your bag."],
  again: ["The blue shirt. The lamp flickered, I thought you might come.", "Welcome again. The doors know you now."],
  bye: ["May all your paths be swept.", "Go with a quiet mind.", "Ayushman bhava."],
  sky: { dawn: ["The dawn arati is just done. You missed it beautifully."], sunset: ["Arati hour. Stand a while. The bells will do your thinking."] },
  talks: [
    {
      t: "I ring the bell to say: we are here, we are awake. Some people need it for the second part.",
      c: [
        ["It's a beautiful sound.", ["Bronze, five metals, and a crack we do not discuss.", "Stand and listen to the end. The last hum is the best part, and nobody waits for it."]],
        ["Any blessing for my writeups?", ["May you explain clearly, credit your teachers, and publish only after the fix.", "That last one is the difference between a scholar and a nuisance."]],
      ],
    },
    {
      t: "Devotees ask, shall I send the offering by phone? I say yes, but read the name on the screen aloud.",
      c: [
        ["Why aloud?", ["Because the eye skips and the tongue does not. 'Temple Trust' is one thing. 'Temple Trvst' is another gentleman."]],
        ["Cash is safer?", ["Cash also had its problems. Ask the monkeys, they have my change.", (K) => K.tip()]],
      ],
    },
    {
      t: "You walk as if you are looking for something.",
      c: [
        ["I'm looking for scrolls.", [(K) => K.hint()]],
        ["Just looking at the temples.", [(K) => `Then see the Pillared Mandapa, ${K.place(/mandapa/i)}. Touch one pillar, not all, they are tired.`]],
      ],
    },
  ],
};

const sadhu = {
  noun: "sadhu",
  hello: ["Sit, traveller. They call me {n}. I have renounced everything except conversation.", "Bom bom. {n}. You are wet. The soul is dry, but you are wet."],
  again: ["The traveller returns. The fire told me. Also I saw your white shoes from far.", "Again! Good. The one who returns, learns."],
  bye: ["Go lightly.", "Bom bom. Mind the step.", "Be at peace. Be also at home before the big rain."],
  talks: [
    {
      t: "I own one cloth, one pot, one fire. Nobody has ever hacked me.",
      c: [
        ["Is that your security policy?", ["Smallest attack surface in the district.", "But you have a phone, so listen: delete what you do not use. Renounce one app a day."]],
        ["Don't you miss anything?", ["Pickle. I have made great spiritual progress on everything except pickle."]],
      ],
    },
    {
      t: "A man came asking my mother's maiden name, to find my lost fortune. I have no fortune.",
      c: [
        ["What did you tell him?", ["I told him the self has no mother. He wrote it in his form and went away very confused."]],
        ["That's a security question!", ["Exactly. Answer such questions with nonsense only you remember.", "My first pet: the monsoon. My birth city: here and now."]],
      ],
    },
    {
      t: "Watch the fire. It never clicks anything.",
      c: [
        ["Teach me patience.", ["Sit until the kettle of your mind stops whistling.", "Then read the link again. Ninety in a hundred tricks die from one slow breath."]],
        ["Where does this road lead?", [(K) => `Behind the water at the Waterfall Temple, ${K.place(/waterfall/i)}, there is quiet. Loud quiet. You will see.`]],
      ],
    },
  ],
};

const chaiwala = {
  noun: "chaiwala",
  hello: ["Welcome to the finest tea stall between here and the other tea stall! I am {n}.", "Sit sit! {n}. First chai for a new face, I only pretend to charge."],
  again: ["My regular! Second visit and you are regular, that is the rule.", "{n} has already put the water on. I saw the blue check shirt.", "Ah! Less sugar or more gossip today?"],
  bye: ["Drink it while it burns.", "Come again, bring your friends, bring exact change.", "Go well. Kettle stays on."],
  sky: { storm: ["Storm! Best business of the year. Thunder is my advertisement."], noon: ["Hot day, hot chai. Heat cuts heat, my grandfather said, and then he sat down."], night: ["Night chai. For watchmen, students and people with ideas."], midnight: ["Midnight chai is not tea, it is a decision."], morning: ["First boil of the morning. The crows are already in queue."] },
  talks: [
    {
      t: "Ginger, elaichi, and a small secret. What will you have?",
      c: [
        ["One cutting chai.", ["One cutting, coming! Half glass, full attention.", "Careful, it is hotter than the neta arguments on the west stage."]],
        ["What is the secret?", ["A good cook never tells. A good admin also never tells.", "Fine, fine. It is black pepper. Now change the recipe, I have been breached."]],
        ["Heard any news?", [(K) => `All news passes my counter. Today: ${K.hint()}`]],
      ],
    },
    {
      t: "See my new square code for payment. Yesterday I found another fellow's sticker pasted on top. His face, my chai.",
      c: [
        ["What did you do?", ["Peeled it off and now I check it every morning, before the milk.", "Customers: read the name it shows. If it says 'Lucky Enterprises' and I am {n}, run."]],
        ["People really do that?", ["Beta, people will paste their sticker on a sleeping cow if it pays.", (K) => K.tip()]],
      ],
    },
    {
      t: "A scholar sat here last week, typing, typing. Stood up, left the laptop open, went to see the elephant.",
      c: [
        ["Did anyone touch it?", ["Only the goat. He sent seven messages. All of them 'jjjjjj'.", "Lock the screen, my friend. The goat has no ethics."]],
        ["You guarded it, I hope.", ["I guarded. Charged him one chai for security services. Very reasonable rates."]],
      ],
    },
    {
      t: "You walk too much. A walking person should know the city. Ask.",
      c: [
        ["Where's the Lotus Pavilion?", [(K) => `Lotus Pavilion is ${K.place(/lotus/i)}. Sit by the water and the frogs will review your life choices.`]],
        ["Where are the old ruins?", [(K) => `Watchtower Ruins ${K.place(/watchtower/i)}, and the Banyan Ruins ${K.place(/banyan/i)}. Banyan has the better shade, watchtower has the better drama.`]],
        ["Where's the Rope Bridge?", [(K) => `Rope Bridge is ${K.place(/rope/i)}. It swings. It has always swung. Don't write a complaint.`]],
      ],
    },
  ],
};

const customer = {
  noun: "chai drinker",
  hello: ["{n}. Don't mind me, I have been on this one glass since lunch.", "Hello. I am {n}, unofficial parliament of this tea stall."],
  again: ["You again. I have not moved either.", "{n} remembers. {n} has nothing else to do."],
  bye: ["I'll be here. Obviously.", "Go, go. Somebody must do something."],
  talks: [
    {
      t: "My forwarding group says the moon will turn green on Friday. Forward to ten people or lose your hair.",
      c: [
        ["Don't forward it.", ["But my hair!", "All right. It is already gone. I will be brave and break the chain."]],
        ["Who started it?", ["Nobody knows. That is how you know. Real news has a name on it and doesn't threaten your hair."]],
      ],
    },
    {
      t: "I am judging the chai today. Seven out of ten. Yesterday also seven. I am very consistent.",
      c: [
        ["What gets a ten?", ["A ten is chai you did not pay for. So far only theory."]],
        ["What else is good here?", [(K) => `The Torana Grove, ${K.place(/torana/i)}. Stone arches, no chai. Five out of ten.`, (K) => `The Hill Shrine, ${K.place(/hill/i)}. View is nine. Climb is two.`]],
      ],
    },
  ],
};

const watcher = {
  noun: "spectator",
  hello: ["Shh, good seats! I am {n}. I came at four to get this spot.", "Sit, sit, you are blocking. No? You are fine. {n}, hello."],
  again: ["Back for more? {n} saved you no seat, but saved you a wave.", "You! You missed the good part. There is always a good part."],
  bye: ["Now quiet, my favourite bit is coming.", "Enjoy the show, and hold your purse."],
  talks: [
    {
      t: "Two fights on two stages and then Ravana. In my village we had one goat on a drum.",
      c: [
        ["Who are you cheering for?", ["For Krishna, obviously. For Kamsa I cheer only when he falls.", "West stage, I cheer whoever trips more beautifully."]],
        ["When does Ravana burn?", ["In the evening Ram draws the bow. You will know. The sky will tell the whole district.", "And then he stands up again next evening. Bad habits are like that. You have to keep shooting."]],
      ],
    },
    {
      t: "Keep your phone and wallet inside the front pocket. Crowd is crowd, even a devotional one.",
      c: [
        ["Good tip.", [(K) => `I have one more, free: ${K.tip()}`]],
        ["I left mine in the rickshaw.", ["Unlocked rickshaw? ...You're sure it is still there? Go on believing, belief is good."]],
      ],
    },
    {
      t: "Ravana had ten heads and great learning. Still he lost. You know why, according to my grandmother?",
      c: [
        ["Why?", ["Ten heads and not one to say 'don't do it'.", "Always keep one friend who reviews your plans. Code also."]],
        ["Too many passwords?", ["Ten heads, one password. That was the whole problem, haha!"]],
      ],
    },
  ],
};

export default { devotee, waterwoman, aunty, uncle, elder, kid, cyclist, priest, sadhu, chaiwala, customer, watcher };
