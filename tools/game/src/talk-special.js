// Conversations for the named and the unusual (owner: people): the writeup pandits, the Sherlock and Chanakya cameos, the elephant's
// mahout and the bullock cart driver. Same format as talk-lines.js. The pandits' talk is built from the writeup they hold.
// The two political caricatures are deliberately not talkable: no new dialogue about real politicians.

// K.post is the writeup of this pandit's zone (null for everybody else)
const pandit = {
  noun: "pandit",
  hello: ["Namaste, beta. I am {n}. Come in out of the wet, though I have no roof to offer.", "Welcome. {n}. I keep a scroll, and the scroll keeps me."],
  again: ["My returning student. Sit, the manuscript is dry.", "Ah, you again. A second reading is where learning starts.", "{n} is pleased. Few come back."],
  bye: ["Read slowly. Patch quickly.", "Go well, beta.", "Mind the kernel."],
  talks: [
    {
      t: [(K) => `This scroll is called '${K.shortTitle(K.post)}'. It concerns ${K.topic(K.post)}.`],
      c: [
        ["Where can I read it?", ["Stand with me a moment and the card opens, with the link. Very modern manuscript.", "The pictures are the author's own. I only do the chanting."]],
        ["Is it difficult?", ["The first time, like climbing to the hill shrine. The third time, like your own front steps.", "Read it once for the story, once for the how, once to ask how you would stop it."]],
        ["Where to after this?", [(K) => K.hint()]],
      ],
    },
    {
      t: "A scholar who finds a flaw holds a lamp. Where he points it is his character.",
      c: [
        ["Where should he point it?", ["First at the owner of the house, quietly. Then, when the door is mended, at the whole street so they learn."]],
        ["And if nobody listens?", ["Knock again, politely, with a date written down. Patience is also a tool.", "What you never do is walk in and rearrange their furniture."]],
      ],
    },
    {
      t: "Before you go: one small shloka of my own composing. Do not look for it in any old book.",
      c: [
        ["Please, recite it.", ["'Trust the input not at all, check the length before the fall, log the knock upon the wall.'", "The metre is poor. The advice is sound."]],
        ["Give it to me in plain words.", [(K) => K.tip()]],
      ],
    },
  ],
};

const sherlock = {
  noun: "detective",
  hello: ["Holmes. Sherlock Holmes. You walked here, you dislike puddles, and you have not eaten. Don't deny it."],
  again: ["The blue check shirt again. Fresh mud on the left shoe: you came by way of temptation.", "We meet once more. I deduced it, naturally."],
  bye: ["The game is afoot. Do watch where you put yours.", "Good day. Or night. The evidence is mixed."],
  sky: { storm: ["This rain is destroying footprints by the thousand. A criminal's delight."], fog: ["Fog! I feel quite at home. Baker Street, but with better food."] },
  talks: [
    {
      t: "The case of the vanished laddoos. A locked kitchen, no broken window, one very quiet cousin.",
      c: [
        ["How did the thief get in?", ["With the key, my dear friend. Under the mat, where all the world keeps it.", "Never look for a clever attack until you have ruled out a stupid lock."]],
        ["Was it the monkeys?", ["The monkeys leave a mess. This thief replaced the lid. A monkey has no sense of closure."], {
          c: [
            ["So it was the cousin.", ["Sugar on the collar. Elementary. He had access, and nobody was reviewing it."]],
            ["Perhaps it was you.", ["...I shall say only that the evidence was delicious, and move on."]],
          ],
        }],
      ],
    },
    {
      t: "I have been studying the logs of the temple office. They end abruptly on Tuesday. What does that tell you?",
      c: [
        ["The disk was full?", ["Possibly. But a silent log is like a silent dog at night: somebody taught it to be silent. Always ask."]],
        ["Someone wiped them.", ["Good! And therefore one keeps a second copy where the burglar cannot reach. You have promise."]],
      ],
    },
    {
      t: "You seek the pandits' manuscripts. Don't ask how I know. You have the look.",
      c: [
        ["Can you find the next one?", [(K) => K.hint(), "I found it by observation. Also he waved."]],
        ["What should I look for?", ["The small thing that does not belong. A byte too many, a lamp lit at noon, a stranger who knows your pet's name."]],
      ],
    },
  ],
};

const chanakya = {
  noun: "strategist",
  hello: ["I am Chanakya. I advised a king. Now I advise whoever stands still long enough."],
  again: ["You return. A student who returns is worth ten who applaud.", "Good. I had not finished."],
  bye: ["Change the guards. And the keys.", "Go. Trust, then verify, then verify the verifier."],
  talks: [
    {
      t: "A fort with one great wall falls on one bad night. Tell me what you would build.",
      c: [
        ["A taller wall.", ["And when the gatekeeper is bribed? Height does not help an open door.", "Walls, moat, watch, sealed stores. Let the enemy succeed once and still have nothing."]],
        ["Many smaller walls.", ["Now you speak like a minister. Each servant holds only the key his work needs, and no other."]],
      ],
    },
    {
      t: "A messenger arrives at night with the king's seal and an urgent order to open the gate. What do you do?",
      c: [
        ["Obey the seal.", ["Then you are a gatekeeper for one night only. Seals are copied. Urgency is the oldest forgery."]],
        ["Send word to the king by another road.", ["Excellent. Confirm by a second channel that the sender cannot touch.", "In your time: they write 'send money now'. You telephone the person yourself."]],
      ],
    },
    {
      t: "Every kingdom has a forgotten gate. A servant's door, an old account, a lamp nobody trims.",
      c: [
        ["How do I find mine?", ["Walk your own walls before your rival does. Count the doors. Close what nobody can explain."]],
        ["Where should I walk next?", [(K) => K.hint()]],
      ],
    },
  ],
};

const mahout = {
  noun: "mahout",
  hello: ["Up here! I am {n}. Below me is Gajalakshmi. She is the senior partner."],
  again: ["Gajalakshmi remembers you. I also, but slower.", "Hello again! She is waving. Or it is an itch."],
  bye: ["Chalo, Gajalakshmi. Say bye. ...She says later.", "Walk on the side she can see you, friend."],
  talks: [
    {
      t: "She knows forty words. 'Stop' is not her favourite. 'Jaggery' she knows in three languages.",
      c: [
        ["Does she obey strangers?", ["Never. A stranger can shout the right word, she looks at him like he is a wrong password.", "She checks the voice, the smell and the snack. Three factors."]],
        ["Can I feed her?", ["One banana, open palm. No plastic. She will take your banana and, if you are slow, your hat."]],
      ],
    },
    {
      t: "An elephant never forgets. The mahout forgets everything, so I write in a small book.",
      c: [
        ["Is your passwords book in there?", ["In a locked trunk at home, not in my turban. A book on a trunk's reach is public."]],
        ["Where do you walk her?", [(K) => `Up the avenue and, when she insists, to the water. River Ghat, ${K.place(/ghat/i)}. Keep your distance while she bathes, she shares.`]],
      ],
    },
  ],
};

const driver = {
  noun: "cart driver",
  hello: ["Ho, ho! Stop, boys. I am {n}. The two in front are Ramu and Somu, don't ask which."],
  again: ["My oxen slowed down by themselves. They like you.", "You again! Walking also. We are the two slowest in the city."],
  bye: ["Chalo! Before they fall asleep.", "Namaste. Mind the wheels."],
  talks: [
    {
      t: "Your rickshaw is fast. My cart has never taken a wrong turn it could not apologise for.",
      c: [
        ["Do you use a phone map?", ["A voice in the phone told me turn right. Right was the pond.", "Now I look up also. Believe the machine, but not more than your own eyes."]],
        ["Want to race?", ["We raced once in our minds. The oxen won, they are very confident."]],
      ],
    },
    {
      t: "I carry rice, jaggery, and sometimes a sleeping uncle. All three I count before and after.",
      c: [
        ["Why count?", ["Because one day the sacks were ten and the paper said ten, and one sack was sawdust.", "Check the thing, not only the paper about the thing."]],
        ["Where are you headed?", [(K) => `Past the chai stall, ${K.chaiStall()}, and then wherever the oxen have voted for.`]],
      ],
    },
  ],
};

export default { pandit, sherlock, chanakya, mahout, driver };
