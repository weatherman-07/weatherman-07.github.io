// Story mode (owner: story agent): every conversation. Pure data and small closures (no three, no DOM) so story-test.mjs can walk
// each script to its end. Original writing. The ground it stands on: stone records of lamp endowments in old South Indian temples,
// the Arthashastra's rule of believing a report only when three unconnected sources agree, and the riddle tales of the vetala.
//
// A script is what ctx.dialogue.start() takes. `m` is the mission machine (story-machine.js); `act` is what the story lets a line do:
//   advance(step) heard(w) clue(id) item(id) drop(id) set(key, value) lore(key) cue(mood) sfx(name, place) after(name)
// Everything that moves the mission forward happens in the `do` of a closing line, so a cancelled talk can simply be had again.
import { CIPHER_TEXT, unshift } from "./story-logic.js";

export const PEOPLE = {
  meenu: ["Meenu", "child"], dev: ["Devayani-amma", "elder"], velu: ["Velu", "man"], ponni: ["Ponni-paati", "woman"], gopal: ["Gopal-anna", "man"],
  ten: ["The Tenant", "mystic"], sahaj: ["Baba Sahaj", "villain"], nandu: ["Nandu", "man"], you: ["You", "man"], stone: ["The stone", "mystic"],
};
const n = (p, text, extra) => Object.assign({ who: PEOPLE[p][0], voice: PEOPLE[p][1], text }, extra);
const c = (text, next, extra) => Object.assign({ text, next }, extra);
const script = (nodes, start = "a") => ({ start, nodes });
const one = (p, text) => script({ a: n(p, text) });

// ------------------------------------------------------------------------------------------------ chapter 1
function opening(m, act) {
  return script({
    a: n("meenu", ["Blue shirt! Over here! Good, you're awake.", "Have you looked at the sky? I mean really looked."], { do: () => act.cue("mystery"), choices: [c("It has been raining for a while.", "b"), c("Who are you?", "who")] }),
    who: n("meenu", ["Meenu. I carry messages, I carry tea, I carry gossip. Tonight it is a message."], { next: "b" }),
    b: n("meenu", [
      "Three nights ago Devayani-amma closed the Lamp Ledger. Every lamp anyone gave this year, read out loud, and the Rain Seal pressed on the last leaf.",
      "Then the rain goes home. That is how it has always been.",
      "It did not go home.",
    ], { choices: [c("So the rain is waiting for something?", "c"), c("Maybe it is only weather.", "d")] }),
    c: n("meenu", ["Amma says the sky never leaves a thanks unpaid. So someone is owed, or someone wrote a lie in the book."], { next: "e" }),
    d: n("meenu", ["Say that to Amma's face. I want to watch."], { next: "c" }),
    e: n("meenu", ["She is at the pillared mandapa, past the great gate. She will not say it, but she is frightened.", "She said: find someone with no side to take. You have a bag on your shoulder and no side."], { choices: [c("I'll go to her.", "f"), c("What can a stranger do?", "g")] }),
    g: n("meenu", ["Ask questions nobody here is allowed to ask. Please."], { next: "f" }),
    f: n("meenu", ["Walk, or take your rickshaw if your feet complain. Look for the marker. I will run ahead!"], { do: () => act.advance("opening") }),
  });
}

function keeperFirst(m, act) {
  return script({
    a: n("dev", ["So Meenu has found somebody. Come under the roof. No, do not sit, that stone is wet.", "I am Devayani. My grandmother's grandmother kept this Ledger. A lamp, a vow, a goat for the kitchen, ninety ewes for a light that never goes out. Each gift written, each name read when the rains close."], { choices: [c("Why would the rain care about names?", "why"), c("Show me what went wrong.", "b")] }),
    why: n("dev", ["Because thanks given to the wrong person is not thanks. The sky hears it, and waits, the way a creditor waits."], { next: "b" }),
    b: n("dev", ["Here is the last leaf. The Rain Seal in wax: an eight-petalled lotus. I pressed it with my own hand.", "And yet when I read it back the next morning, it did not feel like my seal."], { choices: [c("Could someone have copied it?", "c"), c("Could you be tired?", "d")] }),
    d: n("dev", ["I have seen eighty monsoons, child. I am always tired. I am not often wrong."], { next: "c" }),
    c: n("dev", [
      "Then we do not argue with wax. We compare it with something that cannot be edited at night.",
      "The stonecutters carved the same seal into the old endowment stone at the watchtower ruins, west of here. Take this rubbing of the last leaf and hold it to the stone.",
    ], { do: () => { act.item("rubbing"); act.clue("ledger"); act.advance("meet_keeper"); } }),
  });
}

// ------------------------------------------------------------------------------------------------ chapter 2
function stonePuzzle(m, act) {
  return script({
    a: n("stone", ["Cut deep into dark stone, older than anyone's grandmother:", "'VALLI, WIDOW, GAVE NINETY EWES, THAT ONE LAMP BURN AT THE RIVER WITHOUT END. LET NO ONE AFTER HER CLAIM IT.'"], { next: "b" }),
    b: n("you", ["Under the words, a lotus in a ring. Seven petals are long and full. The lower one stops short, as if the carver ran out of stone.", "Three ways it could have been copied. Which one matches the stone?"], { choices: [c("Eight petals, all the same length.", "perfect"), c("Eight petals, the lower one cut short.", "right"), c("Seven petals and an empty space.", "gap")] }),
    perfect: n("you", "Too neat. The stone is not neat. Look at the lower petal again.", { next: "b" }),
    gap: n("you", "Nobody forgot a petal here. It is there, only short. That was done on purpose.", { next: "b" }),
    right: n("you", ["That is the seal. Now the rubbing from the last leaf.", "Eight petals, every one full. Whoever made this had seen the seal, and 'mended' what looked like a mistake."], { do: () => { act.clue("notch"); act.sfx("reveal", "stone"); act.cue("mystery"); }, next: "d" }),
    d: n("you", ["And where Valli's line should stand on that leaf, another name sits:", "'Sahaj, servant of the sky. Ninety ewes.'"], { do: () => act.clue("valli"), next: "e" }),
    e: n("meenu", ["I followed you! Do not tell Amma.", "She says: never act on one voice. She says the teacher Chanakya would not believe a spy until three who did not know each other told him the same thing."], { choices: [c("Who was awake on closing night?", "f"), c("A stone is a very good voice.", "g")] }),
    g: n("meenu", ["It is one voice. It says the leaf is wrong. It does not say who did it."], { next: "f" }),
    f: n("meenu", ["Velu sells chai in the plaza till the last lamp. Ponni-paati ties flowers at the river ghat. Gopal-anna watches the great gate.", "Go and hear all three, in any order."], { do: () => act.advance("stone") }),
  });
}

// ------------------------------------------------------------------------------------------------ chapter 3
function velu(m, act) {
  return script({
    a: n("velu", ["Chai? Put your money away, the whole sky is crying, tonight it is on the house.", "Closing night? I chalk every cup on this wall, see. Here: three cups for one customer, not paid. A holy man."], { choices: [c("What did he look like?", "look"), c("What did he say?", "say")] }),
    look: n("velu", ["Beard to here, ash to there. Saffron cloth. Or maybe it was my lamp, everything is saffron under my lamp.", "Under that much ash he could be my own brother."], { next: "say" }),
    say: n("velu", ["He asked where the keeper sleeps. Then he leans in: 'Tell no one I asked, the omen is not safe to speak of.'", "Then: 'Hurry, hurry, fill the cup, there is no time.' Three cups, for a man with no time."], { choices: [c("When was this?", "when"), c("Thank you, Velu.", "end")] }),
    when: n("velu", "After the third drum. My chalk says so. Chalk does not forget. It only smudges.", { next: "end" }),
    end: n("velu", "You keep that somewhere. Men who drink without paying tend to come back.", { do: () => { act.clue("velu"); act.heard("velu"); } }),
  });
}

function ponniAsk(m, act) {
  return script({
    a: n("ponni", ["Flowers, flowers. Oh. You are asking about closing night.", "I saw something. But my knees are old, and my jasmine basket is still lying on the stone bridge where I dropped it in the thunder."], { choices: [c("I'll fetch it for you.", "yes"), c("Perhaps later.", "no")] }),
    yes: n("ponni", "Good child. It is on the bridge, just there, by the parapet. Bring it and we will talk properly.", { do: () => act.set("basket", "asked") }),
    no: n("ponni", "Later is fine. I am old, not going anywhere. Jasmine is."),
  });
}
const ponniWait = () => one("ponni", "My basket, child. On the stone bridge. The jasmine is not improving in the rain.");
function basketFind(m, act) {
  return script({ a: n("you", "A cane basket of jasmine, wet and still sweet. This must be hers.", { do: () => { act.item("basket"); act.set("basket", "taken"); act.sfx("paper", "basket"); } }) });
}
function ponniTell(m, act) {
  return script({
    a: n("ponni", ["Ah, my jasmine. Sit under the awning.", "Closing night I was tying garlands late. A man in plain grey cloth, no saffron at all, came down the steps and washed the ash off his face in the river.", "Washed it off! A holy man does not rinse away his holiness."], { choices: [c("Did he say anything?", "b"), c("Are you sure it was him?", "sure")] }),
    sure: n("ponni", "He had the same staff, and he was counting on his fingers. I have watched people for seventy years.", { next: "b" }),
    b: n("ponni", ["He muttered to himself: 'Before the rain ends, before anyone thinks to ask.'", "Then he saw me. 'Old mother,' he said, 'tell no one you saw me. Go home, quickly.'"], { next: "c" }),
    c: n("ponni", ["One more thing. Valli, the widow with the ninety ewes. She was my grandmother's mother.", "That lamp at the river is the only thing of hers that is still hers."], { do: () => { act.drop("basket"); act.set("basket", "given"); act.clue("ponni"); act.heard("ponni"); } }),
  });
}

function gopal(m, act) {
  return script({
    a: n("gopal", ["Halt! I am joking. Walk. I sit here all night so that nobody believes there is no one sitting here.", "Closing night a sadhu came to this gate. Saffron? Grey? It was dark. I am a watchman, not a painter."], { choices: [c("What do you remember, then?", "b"), c("Why did you let him in?", "why")] }),
    why: n("gopal", ["Because he showed me the keeper's own token, on its red thread. He said she had sent for him.", "I did not walk over to ask her. That is the part I think about."], { next: "b" }),
    b: n("gopal", ["He would not sit. He would not let me wake anyone. 'Quickly, quickly, before the omen passes, and say nothing.'", "In twenty years at this gate, the only people in a hurry not to be seen are people who should not be."], { next: "c" }),
    c: n("gopal", "He went in empty handed. He came out with his fist closed.", { do: () => { act.clue("gopal"); act.heard("gopal"); } }),
  });
}

function deduce(m, act) {
  return script({
    a: n("dev", ["Three voices. Good. Now do not tell me what one of them said loudly.", "Tell me only what all three agree on."], { choices: [c("He wore saffron and much ash.", "colour"), c("He had a long beard.", "beard"), c("He hurried them and asked each to tell no one.", "right")] }),
    colour: n("dev", "Ponni saw grey, and saw him wash the ash away. Velu's lamp paints everything saffron. Again.", { next: "a" }),
    beard: n("dev", "Only one of them spoke of a beard, and a beard can be tied on. Again.", { next: "a" }),
    right: n("dev", ["Yes. Cloth can be borrowed. A face can be painted and washed.", "The hurry and the secrecy he could not leave at home, because they are how the trick works."], { do: () => { act.clue("method"); act.sfx("reveal", "keeper"); }, next: "b" }),
    b: n("dev", [
      "Then I must say what I have not said.",
      "Three nights ago a holy man came to my door. The omen was closing, he said. The ledger key must be blessed before dawn or the river would take the ghat. And I must tell no one, or the blessing would break.",
      "I gave him the key for one night. I, who teach others.",
    ], { do: () => act.cue("calm"), choices: [c("Anyone can be rushed. You have told it now, and that counts.", "kind", { do: () => act.set("comfort", "kind") }), c("You should have asked someone before handing it over.", "blame", { do: () => act.set("comfort", "blame") })] }),
    kind: n("dev", "Hm. You are kind. Late and honest is still far better than silent.", { next: "c" }),
    blame: n("dev", "Yes. One question to Gopal would have done it. Remember that the next time someone hurries you.", { next: "c" }),
    c: n("dev", [
      "He calls himself Baba Sahaj. He has been sleeping somewhere near the old banyan, west of the bridge road.",
      "The old people say something lives in that tree. It hears every word spoken under it, and it sells answers for riddles. Go and ask.",
    ], { do: () => { act.clue("confession"); act.advance("deduce"); } }),
  });
}

// ------------------------------------------------------------------------------------------------ chapter 4
function vetala(m, act) {
  return script({
    a: n("ten", ["A check shirt under my roots. Seen from here you are the one hanging upside down.", "I am the Tenant. I hang, I listen, I ask."], { do: () => act.cue("mystery"), choices: [c("Do you know where Baba Sahaj sleeps?", "b"), c("Are you the one from the old tales?", "old")] }),
    old: n("ten", "My cousin rode a king's back through twenty-five stories. I prefer a branch. Kings fidget.", { next: "b" }),
    b: n("ten", "I know. Answers cost a tale, answered. Listen.", { next: "q" }),
    q: n("ten", [
      "A weaver's wife receives two letters in one evening, each sealed with her husband's seal.",
      "The first: 'I am in danger. Give the gold tonight to the man who brings this. Tell no one.'",
      "The second: 'I am delayed. Come to the well at noon, and bring your brother.'",
      "Which does she trust, and why?",
    ], { choices: [c("The first. Danger cannot wait.", "danger"), c("The second. It welcomes a witness and can be checked.", "right"), c("Neither. A seal can never be trusted.", "never"), c("I honestly don't know.", "dunno", { when: () => !m.state.honest })] }),
    danger: n("ten", "Then her gold walks off with a stranger. Danger that forbids questions is very often a costume. Again.", { next: "q" }),
    never: n("ten", "Do you put out every lamp because one moth burned? A seal is worth something once you know how to check it. Again.", { next: "q" }),
    dunno: n("ten", "Honest! Rare, in this valley. Here is a crumb: which letter lets her ask someone else first?", { do: () => act.set("honest", true), next: "q" }),
    right: n("ten", ["Just so. A true message has no quarrel with daylight.", "And a seal she can check at noon, with her brother beside her, is worth two that must be obeyed tonight."], { do: () => act.clue("tale"), next: "price" }),
    price: n("ten", [
      "Your price, paid. Look: there he goes, leaving my shade with something under his cloth. He walks to the stepwell.",
      "Follow softly. Come too near and he turns. Fall too far behind and the dark has him. And leave your noisy cart behind.",
    ], { do: () => { act.cue("danger"); act.sfx("whisper", "vetala"); act.advance("vetala"); } }),
  });
}

// ------------------------------------------------------------------------------------------------ chapter 5
function cipher(m, act) {
  const show = (k) => unshift(CIPHER_TEXT, k);
  return script({
    a: n("you", ["Fresh chalk on wet stone:", CIPHER_TEXT, "Beside it, three little lamps drawn in a row."], { next: "b" }),
    b: n("you", ["These are not words. Perhaps every letter has been walked forward along the alphabet by the same number of steps.", "Walk them back. By how many?"], { choices: [c("One step back.", "one"), c("Three steps back.", "right"), c("Five steps back.", "five")] }),
    one: n("you", [show(1), "Still nonsense. Something here counts the steps for me."], { next: "b" }),
    five: n("you", [show(5), "No. Look again at what he drew beside the letters."], { next: "b" }),
    right: n("you", [show(3), "Three lamps, three steps. He drew the key to his lock right beside the lock."], { do: () => { act.sfx("unlock", "cipher"); act.clue("cipher"); }, next: "d" }),
    d: n("meenu", ["Only twenty-five ways to walk an alphabet. Amma says a patient person can try all of them before the rice boils.", "The pond! There is an old water-lock on the near shore, with four bells."], { do: () => act.advance("cipher") }),
  });
}
const cipherDone = () => one("you", ["The chalk is running in the rain.", unshift(CIPHER_TEXT, 3)]);

function bellbox(m, act) {
  return script({
    a: n("you", ["A stone box sits half in the shallows, with no keyhole anywhere. Above it hang four bells, each with its own light.", "A water-lock. It opens when the bells are rung in the right order, three times over, each time longer."], { next: "b" }),
    b: n("meenu", "Amma rings them at dusk. Somebody must have watched her. Look, the wind is moving them: it is showing you!", { choices: [c("Watch the bells, then ring them back.", "go"), c("Not yet.", "no")] }),
    go: n("you", "Watch the order of the lights. Then ring the same order back.", { do: () => act.after("bells") }),
    no: n("you", "The box can wait a moment."),
  });
}
function bellsOpen(m, act) {
  return script({
    a: n("you", ["The box sighs and lifts. Inside, wrapped in oilcloth: a brass key on a red thread.", "And under it, a little wooden block carved as a lotus. Eight petals, all the same."], { do: () => { act.item("key"); act.item("forged"); act.clue("forged"); act.cue("triumph"); }, next: "b" }),
    b: n("meenu", ["His seal! And Amma's key!", "He watched her ring these once, at dusk. A secret shown once in the open is not a secret any more, she says."], { next: "c" }),
    c: n("meenu", [
      "Listen. Valli's lamp at the river went dark when her name was struck. Amma can light it again only before the closing lamp at the mandapa burns down.",
      "Get in your rickshaw by the pond and drive. I am only a stranger shouting hurry, I know. So look: that is the lamp, and you can see it yourself.",
    ], { do: () => act.advance("bells") }),
  });
}

// ------------------------------------------------------------------------------------------------ chapter 7
function confront(m, act) {
  return script({
    a: n("dev", ["The key. Still warm from your hand. Now I will change the lock before anyone..."], { do: () => act.after("sahaj"), next: "b" }),
    b: n("sahaj", ["Before anyone what, Amma?", "Walker! Give it to me. Quickly. Can you not hear how angry the sky is? The omen closes with this lamp.", "Ask nobody, there is no time. You alone can save them. You are braver than these old people."], { do: () => act.cue("danger"), next: "q" }),
    q: n("sahaj", "Well? The key.", { choices: [
      c("Very well. Take it.", "take"),
      c("Then it can wait while we ask the others.", "ask"),
      c("You know the seal so well. Carve us its lower petal.", "seal"),
    ] }),
    take: n("gopal", ["Twenty years at the gate, walker. Who hurries in the dark?"], { next: "take2" }),
    take2: n("dev", "Think. He praised you, he rushed you, and he asked you to check with nobody. All three at once.", { next: "q" }),
    ask: n("sahaj", "There is no time to ask anyone!", { next: "ask2" }),
    ask2: n("you", "There is time for three questions. Velu. Ponni-paati. Gopal-anna.", { do: () => act.after("witnesses"), next: "w1" }),
    w1: n("velu", "Three cups, chalked on my wall. You owe me.", { next: "w2" }),
    w2: n("ponni", "You washed your face in my river, and then you told me to hurry home.", { next: "w3" }),
    w3: n("gopal", "You showed me her token, and went out with your fist closed.", { next: "fall" }),
    seal: n("sahaj", ["Gladly. A child could do it. There: eight petals, every one perfect."], { do: () => act.after("witnesses"), next: "seal2" }),
    seal2: n("dev", ["My grandmother cut the lower petal short, on purpose, so that a copy would give itself away.", "Only someone who learned it from wax would think it a mistake."], { next: "fall" }),
    fall: n("you", "The rain has found the glue. His beard slides off into his hands.", { do: () => { act.after("unmask"); act.sfx("thunder", "keeper"); act.cue("calm"); }, next: "nandu" }),
    nandu: n("nandu", [
      "My name is Nandu. I learned my sums at this Ledger, as a boy. I made one wrong and was sent away.",
      "I have slept on steps since. I thought: if the book says a lamp burns for me, somebody will have to keep me.",
    ], { do: () => act.clue("nandu"), next: "judge" }),
    judge: n("dev", "You caught him, walker. What would you have us do?", { choices: [
      c("He writes the true line himself, in front of everyone.", "restore", { do: () => act.set("judgement", "restore") }),
      c("The elders should hear it, with all the evidence.", "magistrate", { do: () => act.set("judgement", "magistrate") }),
      c("He tends Valli's lamp every night until the debt is paid.", "tend", { do: () => act.set("judgement", "tend") }),
    ] }),
    restore: n("ponni", "Let him. Let his hand shake while he spells her name.", { next: "end" }),
    magistrate: n("gopal", "I will walk him to the elders. Gently. He looks as if he has not eaten.", { next: "end" }),
    tend: n("ponni", "Then he eats with us on the nights he keeps it. A lamp-keeper must eat.", { next: "end" }),
    end: n("dev", ["So be it. Now the Ledger. We do not burn the false leaf. We strike the line through, so everyone can see it, and write the truth below.", "The book is here beside me. You read the stone; you tell me what to write."], { do: () => { act.drop("key"); act.clue("kept"); act.advance("confront"); } }),
  });
}

function restore(m, act) {
  return script({
    a: n("dev", "Which line is the true one?", { choices: [c("Sahaj, servant of the sky: ninety ewes.", "w1"), c("Valli, widow: ninety ewes, for one lamp without end.", "right"), c("Devayani, keeper: one lamp.", "w2")] }),
    w1: n("dev", "That is the line we are striking out. What did the stone say?", { next: "a" }),
    w2: n("dev", "Kind, but no. I have never owned ninety of anything. What did the stone say?", { next: "a" }),
    right: n("dev", ["Valli. Written. And now the seal. Which do I press?"], { choices: [c("The lotus with eight full petals.", "w3"), c("The lotus with the lower petal cut short.", "true")] }),
    w3: n("dev", "You would seal the truth with the thief's own tool? Look at the stone in your mind.", { next: "right" }),
    true: n("dev", ["There. Her name, my seal, and his line still showing underneath its stroke.", "And today I change the lock. A key that has walked out of the house is finished, even if it walks back. The new chest takes two keys, held by two people."], { do: () => { act.sfx("stone", "ledger"); act.sfx("bell", "ledger"); act.cue("triumph"); }, next: "last" }),
    last: n("dev", ["One thing is left. A thanks has to arrive.", "Take Valli's lamp to the river ghat and set it on the water. Ponni will be waiting. We all will."], { do: () => { act.item("lamp"); act.advance("restore"); } }),
  });
}

function lampFloat(m, act) {
  return script({
    a: n("ponni", "This is the lamp. Say her name as you set it down, or say nothing. She will know.", { choices: [c("For Valli.", "b"), c("Set it down quietly.", "b")] }),
    b: n("you", "The little flame tips, steadies, and goes out onto the river.", { do: () => { act.drop("lamp"); act.sfx("splash", "lampDrift"); act.sfx("conch", "ghatLamp"); act.after("float"); act.advance("lamp"); } }),
  });
}

function ending(m, act) {
  const s = m.state;
  const who = s.judgement === "magistrate" ? "The elders heard Nandu at noon. They gave him a debt to work off, and a meal first."
    : s.judgement === "tend" ? "Nandu keeps the lamp now. He is very particular about the wick."
      : "Nandu wrote her name with a shaking hand, then asked if the Ledger needs someone who can do sums. I said: ask me in a year.";
  const me = s.comfort === "blame" ? "You told me I should have asked. I have repeated it to every child in the valley, as my own idea." : "You did not shame me for being rushed. So I can tell it to others, and they can be warned.";
  return script({
    a: n("meenu", "Look! Look up! The rain is going home!", { next: "b" }),
    b: n("ponni", "Grandmother's name, read beside the river. Let it burn.", { next: "c" }),
    c: n("dev", [who, me], { next: "d" }),
    d: n("dev", [
      "Keep what you learned, walker. A true seal hides its flaw where only keepers look. Hurry and secrecy are the thief's tools.",
      "Ask three who do not share a supper. Keep the stone as well as the leaf. And when a key has walked, change the lock.",
    ], { next: "e" }),
    e: n("ten", s.honest ? "You told me once that you did not know. Come back next monsoon. I have a harder one." : "You answered well. Come back next monsoon. I have a harder one.", { do: () => { act.cue("triumph"); act.set("ended", true); } }),
  });
}

// ------------------------------------------------------------------------------------------------ optional stones
const lore = (key, pages) => (m, act) => script({ a: n("stone", pages, { do: () => { act.lore(key); act.sfx("stone", key); } }) });
const loreHill = lore("loreHill", ["'LET THE PASS BE SEALED AT THE GATE AND LOOKED AT AGAIN ON THE ROAD.", "LET THE SECOND OFFICER NOT SHARE HIS SUPPER WITH THE FIRST.'"]);
const loreHoysala = lore("loreHoysala", ["'WHO ADDS A LINE LATE, OR SCRAPES AWAY A TOTAL, PAYS TWICE.", "A MISTAKE IS STRUCK THROUGH. IT IS NOT RUBBED OUT.'"]);
const loreTorana = lore("loreTorana", ["'AS NONE CAN SEE WHEN THE FISH DRINKS THE WATER IT SWIMS IN,", "SO THE KEEPER OF THE STORE SHALL BE COUNTED BY ONE WHO DOES NOT KEEP IT.'"]);

// ------------------------------------------------------------------------------------------------ small talk (hints: nobody is ever a dead end)
const hintLine = (m) => {
  const o = m.objective();
  return o ? o.text + "." : "Nothing to chase. Enjoy the rain while it lasts.";
};
function meenuTalk(m, act) {
  if (m.step === "done") return script({
    a: n("meenu", "The sky is clear and Amma is humming. Do you want to hear it all again from the beginning?", { choices: [c("Not now.", "no"), c("Yes, start the story again.", "sure")] }),
    no: n("meenu", "Then drink some chai. You have earned it."),
    sure: n("meenu", "All of it? The book will forget everything you did.", { choices: [c("Keep things as they are.", "no"), c("Start again.", "yes")] }),
    yes: n("meenu", "Back to the beginning, then!", { do: () => act.after("restart") }),
  });
  return one("meenu", ["Stuck? Here is where we are.", hintLine(m)]);
}
function keeperTalk(m) {
  if (m.step === "deliver") return one("dev", "Not like this. The run starts at the lotus pond, in your rickshaw, so that the lamp does not beat you. Go and start it there.");
  if (m.step === "done") return one("dev", "Two keys, two keepers, and a chalk tally at the gate. I sleep better.");
  return one("dev", ["Patience, then speed.", hintLine(m)]);
}
const veluTalk = (m) => one("velu", m.step === "done" ? "He paid for the three cups. With a broom. I accept brooms." : m.state.heard.velu ? "It is all on the wall, friend. Three cups." : "Chai is hot. Come back when you have questions.");
const ponniTalk = (m) => one("ponni", m.step === "done" ? "I read her name aloud every evening now. The river listens." : m.state.heard.ponni ? "Grey cloth, a clean face, and in a hurry. Do not forget it." : "Jasmine, two bundles for one. Come back when the night is older.");
const gopalTalk = (m) => one("gopal", m.step === "done" ? "Now everyone who says the keeper sent him waits here while I go and ask her. They hate it. Good." : m.state.heard.gopal ? "He went out with his fist closed. I should have asked." : "Walk on. I am watching. Mostly.");
const tenTalk = (m) => one("ten", m.step === "follow" ? "Why are you talking to a tree? Your man is walking!" : m.step === "done" ? "Twenty-six. Twenty-seven. I am composing. Do not interrupt." : m.past("vetala") ? "You had your answer. Come back with a longer night." : "Not yet. Tales ripen. Come when you have a reason.");

export const SCRIPTS = {
  opening, keeperFirst, stonePuzzle, velu, ponniAsk, ponniWait, ponniTell, basketFind, gopal, deduce, vetala, cipher, cipherDone, bellbox, bellsOpen,
  confront, restore, lampFloat, ending, loreHill, loreHoysala, loreTorana, meenuTalk, keeperTalk, veluTalk, ponniTalk, gopalTalk, tenTalk,
};

// what using a person or a thing does right now: { script, label } or null when there is nothing to do with it
export function interaction(target, m, flags = {}) {
  const s = m.state, step = s.step, use = (scr, label) => ({ script: scr, label });
  const talk = (name) => "talk to " + name;
  switch (target) {
    case "meenu": return step === "opening" ? use("opening", talk("Meenu")) : use("meenuTalk", talk("Meenu"));
    case "keeper":
      if (step === "meet_keeper") return use("keeperFirst", talk("Devayani-amma"));
      if (step === "deduce") return use("deduce", "tell Devayani-amma what you learned");
      if (step === "confront") return use("confront", "give her the key");
      if (step === "restore") return use("restore", "restore the Ledger");
      return use("keeperTalk", talk("Devayani-amma"));
    case "velu": return step === "witnesses" && !s.heard.velu ? use("velu", "ask Velu about closing night") : use("veluTalk", talk("Velu"));
    case "ponni":
      if (step === "witnesses" && !s.heard.ponni) return use(s.basket === "none" ? "ponniAsk" : s.basket === "asked" ? "ponniWait" : "ponniTell", s.basket === "taken" ? "give Ponni-paati her basket" : "ask Ponni-paati about closing night");
      return use("ponniTalk", talk("Ponni-paati"));
    case "gopal": return step === "witnesses" && !s.heard.gopal ? use("gopal", "ask Gopal-anna about closing night") : use("gopalTalk", talk("Gopal-anna"));
    case "vetala": return step === "vetala" ? use("vetala", "speak to the thing in the banyan") : use("tenTalk", "look up into the banyan");
    case "stone": return step === "stone" ? use("stonePuzzle", "read the endowment stone") : null;
    case "basket": return step === "witnesses" && s.basket === "asked" ? use("basketFind", "pick up the jasmine basket") : null;
    case "cipher": return step === "cipher" ? use("cipher", "read the chalk") : m.past("cipher") ? use("cipherDone", "read the chalk") : null;
    case "bellbox": return step !== "bells" ? null : flags.boxOpen ? use("bellsOpen", "look inside the box") : use("bellbox", "look at the water-lock");
    case "ledger": return step === "restore" ? use("restore", "restore the Ledger") : null;
    case "ghatLamp": return step === "lamp" ? use("lampFloat", "set Valli's lamp afloat") : null;
    case "loreHill": case "loreHoysala": case "loreTorana": return use(target, "read the old stone");
    default: return null;
  }
}
export const TARGETS = ["meenu", "keeper", "velu", "ponni", "gopal", "vetala", "stone", "basket", "cipher", "bellbox", "ledger", "ghatLamp", "loreHill", "loreHoysala", "loreTorana"];
export const AUTO_SCRIPTS = ["opening", "bellsOpen", "ending"];     // also started by the story itself, not only by a prompt

// who stands where: actor -> a PLACES key, or null when off stage. `flags` are this session's staging moments.
export function staging(m, flags = {}) {
  const s = m.state, step = s.step, done = step === "done";
  const out = { meenu: "meenuKeeper", keeper: "keeper", velu: "velu", ponni: "ponni", gopal: "gopal", vetala: "vetala", sahaj: null };
  if (step === "opening") out.meenu = "meenuStart";
  if (step === "stone") out.meenu = "meenuStone";
  if (step === "bells" || step === "deliver" || step === "cipher") out.meenu = "meenuPond";
  if (step === "follow") out.sahaj = "tail";
  if (step === "confront") {
    if (flags.sahaj) out.sahaj = "finSahaj";
    if (flags.witnesses) { out.velu = "finVelu"; out.gopal = "finGopal"; out.ponni = "finPonni"; }
  }
  if (step === "restore") { out.velu = "finVelu"; out.gopal = "finGopal"; out.ponni = "finPonni"; out.sahaj = s.judgement === "magistrate" ? null : "finSahaj"; }
  if (step === "lamp" || (done && flags.gathered)) {
    out.meenu = "ghatMeenu"; out.keeper = "ghatDevayani"; out.velu = "ghatVelu"; out.ponni = "ghatPonni"; out.gopal = "ghatGopal";
    out.sahaj = s.judgement === "magistrate" ? null : "ghatSahaj";
  } else if (done) out.sahaj = s.judgement === "tend" ? "ghatSahaj" : null;
  return out;
}
