// The comedy between the punches: entrances, corner breaks with each fighter's advisor, epilogues, and the things people
// shout. Pure script: every scene is a generator that drives the engine's director `d` and yields seconds to wait.
// Affectionate slapstick only (catchphrases, chai, momos, yatra, tiffin, whiteboards).

const CUT = Symbol("cut");                                    // inside a corner scene: "now show the other corner"
const lastPick = {};                                          // so the same gag does not play twice in a row

function fresh(d, key, list) {
  const x = d.pick(list.filter((s) => s !== lastPick[key]));
  lastPick[key] = x;
  return x;
}

// say a line and give the audience time to read it
function* line(d, actor, text, secs = 2.1) { d.say(actor, text, secs); yield secs - 0.2; }

// run two scenes like a film editor: each plays until its next CUT, then we jump to the other one
function* intercut(scenes) {
  const live = scenes.slice();
  for (let i = 0; live.length;) {
    const at = i % live.length, step = live[at].next();
    if (step.done) live.splice(at, 1);
    else if (step.value === CUT) i++;
    else yield step.value;
  }
}

const sideOf = (d, who) => Math.sign(d.corner[who][0]) || (who === "modi" ? -1 : 1);
const beside = (p, gap = 2.4) => [p[0] - (Math.sign(p[0]) || 1) * gap, p[1] + 0.5];
const everyone = (d) => [d.modi, d.rahul, d.amit, d.sonia, d.ref];
const emptyHands = (d) => { for (const a of everyone(d)) d.hold(a, null); };

// pass something across: it leaves one hand, flies, and lands in the other
function* pass(d, item, from, to, secs = 0.6) {
  d.hold(from, null); d.sfx("whoosh"); d.toss(item, from, to, secs);
  yield secs;
  d.hold(to, item); d.sfx("plop");
}

// send the advisors home and the fighters to their fighting marks
function* backToMarks(d, secs = 2) {
  const { modi, rahul, amit, sonia, ref, advisorSpot } = d;
  emptyHands(d);
  d.shot("live");
  d.move(amit, advisorSpot.amit[0], advisorSpot.amit[1], secs, "idle");
  d.move(sonia, advisorSpot.sonia[0], advisorSpot.sonia[1], secs, "idle");
  d.move(modi, sideOf(d, "modi") * 4, 0, secs, "guard", "bounce");
  d.move(rahul, sideOf(d, "rahul") * 4, 0, secs, "guard", "bounce");
  d.move(ref, 0, -3.5, secs, "idle");
  yield secs + 0.1;
  d.face(modi, rahul); d.face(rahul, modi); d.face(ref, [0, 0]); d.face(amit, [0, 0]); d.face(sonia, [0, 0]);
  d.crowd("watch", 2);
}

// ================================================================================================ ENTRANCE
export function* entrance(d) {
  const { modi, rahul, amit, sonia, ref, gate, advisorSpot } = d;
  const sm = sideOf(d, "modi"), sr = sideOf(d, "rahul"), gm = gate.modi, gr = gate.rahul;

  emptyHands(d); d.gates(0);
  d.move(modi, gm[0], gm[1], 0.05, "idle"); d.move(amit, gm[0] + sm, gm[1] - 0.8, 0.05, "idle");
  d.move(rahul, gr[0], gr[1], 0.05, "idle"); d.move(sonia, gr[0] + sr, gr[1] - 0.8, 0.05, "idle");
  d.move(ref, 0, -3.5, 0.05, "idle");
  yield 0.1;
  d.face(rahul, [gr[0] * 2, gr[1] * 2]);                      // Rahul has arrived facing the wrong way
  d.face(ref, [0, 6]);

  d.shot("wide"); d.call("LADIES, GENTLEMEN... AND MITRON!", 2.2); d.sfx("rumble"); d.crowd("watch", 2);
  yield 1.4;
  d.gong(); d.sfx("gong"); d.shake(0.3);
  yield 0.6;
  for (let i = 1; i <= 8; i++) { d.gates(i / 8); d.sfx("tick"); yield 0.1; }

  // ---- Modi: the grand entry
  d.sfx("fanfare"); d.crowd("cheer", 4); d.shot("low", modi);
  d.call("THE CHEST! THE BEARD! MODI JI!", 2.4);
  d.move(modi, sm * 2.2, 0.8, 2.3, "flex", "strut");
  d.move(amit, sm * 5, -0.8, 2.3, "idle");
  yield 2.4;
  d.fx("confetti", modi); d.hold(modi, "megaphone"); d.pose(modi, "drink"); d.shot("close", modi);
  d.say(modi, "MITRONNNNNNN!!!", 1.7); d.sfx("horn"); d.shake(0.5);
  yield 0.7;
  d.pain(ref, "MY EARS!"); d.crowd("bow", 1.5);
  yield 1.1;
  yield* pass(d, "megaphone", modi, ref, 0.5);
  d.pose(modi, "flex");
  d.hold(amit, "whiteboard"); d.board(["PLAN A: WIN", "PLAN B:", "SEE PLAN A"]); d.pose(amit, "point");
  d.shot("two", amit, 0, modi); d.sfx("tick");
  yield* line(d, amit, "Plan is ready. Since last Tuesday.", 2.2);
  d.move(amit, advisorSpot.amit[0], advisorSpot.amit[1], 1.6, "idle");

  // ---- Rahul: walked all the way here
  d.shot("close", rahul); d.pose(rahul, "wave"); d.call("AND... RAHUL JI!", 1.4);
  yield* line(d, rahul, "Hello! Is this kilometre 4000?", 2.1);
  d.shot("two", sonia, 0, rahul); d.pose(sonia, "point"); d.face(sonia, rahul);
  yield* line(d, sonia, "Beta! The arena is THIS side!", 1.9);
  d.face(rahul, [0, 0]); d.pose(rahul, "shock"); d.sfx("boing"); d.fx("sweat", rahul);
  yield 0.6;
  d.hold(rahul, "potatoGun"); d.crowd("cheer", 3); d.shot("low", rahul); d.sfx("fanfare");
  d.move(rahul, sr * 2.2, 0.8, 2, "windup");
  yield 2.1;
  d.sfx("kaching"); d.fx("sparkle", rahul); d.say(rahul, "Potato in... GOLD out!", 1.7); d.toss("laddoo", rahul, modi, 0.9);
  yield 0.9;
  d.hold(modi, "laddoo"); d.pose(modi, "drink"); d.sfx("plop"); d.shot("face", modi);
  yield* line(d, modi, "It's a laddoo. Acche din!", 1.9);
  d.hold(modi, null); d.pose(modi, "idle"); d.hold(rahul, null); d.pose(rahul, "idle");

  // ---- the tiffin
  d.hold(sonia, "tiffin");
  d.move(sonia, sr * 4.4, 0.8, 0.8, "idle");
  d.shot("two", rahul, 0, sonia);
  yield 0.9;
  d.face(sonia, rahul); d.face(rahul, sonia);
  yield* line(d, sonia, "You forgot your tiffin!", 1.6);
  d.pose(rahul, "facepalm"); d.crowd("cheer", 1.5);
  yield* line(d, rahul, "MUMMY! Not on camera!", 1.7);
  d.hold(sonia, null);
  d.move(sonia, advisorSpot.sonia[0], advisorSpot.sonia[1], 1.6, "idle");

  // ---- face to face
  d.move(modi, sm * 1.5, 0.8, 1.1, "guard"); d.move(rahul, sr * 1.5, 0.8, 1.1, "guard"); d.move(ref, 0, -1.4, 1.1, "stop");
  d.shot("two", modi, 0, rahul); d.sfx("rumble");
  yield 1.2;
  d.face(modi, rahul); d.face(rahul, modi); d.face(ref, [0, 6]); d.pose(ref, "drink");
  yield* line(d, ref, "No biting. No speeches over one hour.", 2.2);
  d.pose(modi, "shock"); d.fx("shock", modi); d.sfx("gasp"); d.pose(ref, "idle");
  yield* line(d, modi, "NO SPEECHES?!", 1.4);
  d.pose(rahul, "laugh");
  yield* line(d, rahul, "Ha! He is finished already!", 1.7);
  d.pose(modi, "point"); d.pose(rahul, "point"); d.fx("anger", modi); d.fx("anger", rahul);
  d.say(modi, "Your time is up, mitron!", 1.8); d.say(rahul, "Your chai is cold!", 1.8);
  yield 1.9;
  d.hold(ref, null); d.pose(ref, "raise"); d.gong(); d.sfx("bell"); d.call("LET THE DHISHOOM BEGIN!", 1.6);
  d.hop(modi, sm * 4, 0, 0.7, 1.6, "guard"); d.hop(rahul, sr * 4, 0, 0.7, 1.6, "guard");
  d.crowd("cheer", 3); d.shot("live");
  for (let i = 1; i <= 8; i++) { d.gates(1 - i / 8); yield 0.1; }
  d.face(modi, rahul); d.face(rahul, modi);
  yield 0.3;
  d.pose(ref, "idle"); d.face(ref, [0, 0]); d.face(amit, [0, 0]); d.face(sonia, [0, 0]);
  emptyHands(d);
}

// ================================================================================================ CORNER BREAKS

// ---------------------------------------------------------------- first words, depending on how the round went
const OPEN_MODI = {
  down: [["You fell down.", "I bowed to the public."], ["Why were you on the floor?", "Yoga, mitron. Very advanced."]],
  behind: [["We are behind.", "Good. Easier to punch his back."], ["The graph is going down.", "Then hold the graph upside down."]],
  ahead: [["We are ahead. Do not smile.", "I am not smiling. I'm glowing."], ["Good round. Only ten mistakes.", "Only ten? Acche din!"]],
  even: [["Score is level. Unacceptable.", "Mitron, I am building suspense."], ["It is a tie. I did not plan a tie.", "Relax. Have some chai."]],
};
const OPEN_RAHUL = {
  down: [["Why were you lying there?", "Ground-level research, Mummy."], ["Your t-shirt is dirty now.", "It has survived 4000 km, Mummy."]],
  behind: [["Beta, he is winning.", "I am letting him get tired."], ["Are you even trying?", "Yes! I blocked with my face!"]],
  ahead: [["Very good, beta!", "I hit him! ON PURPOSE!"], ["You are winning! Sit straight.", "Winners can slouch, Mummy."]],
  even: [["Finish it before dinner.", "What is for dinner?"], ["It is equal, beta.", "Equal is my new personal best!"]],
};
const mood = (mine, theirs, downs) => (downs > 0 ? "down" : mine < theirs - 6 ? "behind" : mine > theirs + 6 ? "ahead" : "even");

function* openModi(d) {
  const s = d.state, m = mood(s.hpModi, s.hpRahul, s.downsModi), [a, b] = d.pick(OPEN_MODI[m]);
  d.shot("two", d.modi, 0, d.amit); d.pose(d.amit, "advise");
  if (m === "down" || m === "behind") d.fx("sweat", d.modi);
  yield* line(d, d.amit, a, 1.6);
  d.pose(d.amit, "listen");
  yield* line(d, d.modi, b, 1.8);
}
function* openRahul(d) {
  const s = d.state, m = mood(s.hpRahul, s.hpModi, s.downsRahul), [a, b] = d.pick(OPEN_RAHUL[m]);
  d.shot("two", d.rahul, 0, d.sonia); d.pose(d.sonia, "advise");
  if (m === "down" || m === "behind") d.fx("sweat", d.rahul);
  yield* line(d, d.sonia, a, 1.6);
  d.pose(d.sonia, "listen");
  yield* line(d, d.rahul, b, 1.8);
}

// ---------------------------------------------------------------- Modi's corner: Amit ji has a plan
const MODI_SCENES = [
  function* whiteboard(d) {
    const { modi, amit } = d;
    d.shot("two", amit, 0, modi); d.hold(amit, "whiteboard"); d.board(["1. PUNCH", "2. ???", "3. ACCHE DIN"]); d.pose(amit, "point"); d.sfx("tick");
    yield* line(d, amit, "Listen. Three-step masterplan.", 1.9);
    yield* line(d, modi, "And what is step two?", 1.7);
    d.pose(amit, "whisper"); d.shot("face", amit);
    yield* line(d, amit, "So secret, even I don't know it.", 2.2);
    yield CUT;
    d.shot("two", amit, 0, modi); d.board(["1. PUNCH", "2. MORE PUNCH", "3. ACCHE DIN"]); d.pose(amit, "point"); d.sfx("kaching"); d.fx("sparkle", amit);
    yield* line(d, amit, "Updated. Step two: MORE punch.", 1.9);
    d.pose(modi, "shock"); d.fx("stars", modi);
    yield* line(d, modi, "Genius! Why didn't I think of it?", 2);
    d.pose(modi, "sit"); d.pose(amit, "nod");
  },
  function* chai(d) {
    const { modi, amit } = d;
    d.shot("two", amit, 0, modi); d.hold(amit, "chai"); d.pose(amit, "advise");
    yield* line(d, amit, "My advice is inside this cup.", 1.8);
    d.pose(amit, "throw"); yield* pass(d, "chai", amit, modi);
    d.pose(modi, "drink"); d.shot("face", modi); d.fx("smoke", modi);
    yield* line(d, modi, "Aaah. Chai pe charcha with fists.", 2.1);
    yield CUT;
    d.shot("close", modi); d.hold(modi, null); d.pose(modi, "flex"); d.sfx("boing"); d.fx("sparkle", modi);
    yield* line(d, modi, "56 inches... now 57!", 1.7);
    d.shot("two", amit, 0, modi); d.hold(amit, "notebook"); d.pose(amit, "advise");
    yield* line(d, amit, "Noting it. We announce it Sunday.", 2);
    d.pose(modi, "sit");
  },
  function* speech(d) {
    const { modi, amit, ref, rahul } = d;
    d.shot("two", amit, 0, modi); d.pose(amit, "whisper");
    yield* line(d, amit, "Weaken him. Give a long speech.", 1.9);
    d.hold(modi, "megaphone"); d.pose(modi, "drink"); d.shot("low", modi); d.sfx("horn"); d.shake(0.3);
    yield* line(d, modi, "Mitrooon... a short history of chai...", 2.2);
    yield CUT;
    d.shot("close", modi); d.sfx("horn");
    yield* line(d, modi, "...and that was only point ONE...", 1.8);
    d.shot("wide"); d.pain(ref, "ZZZ..."); d.fx("stars", rahul); d.pose(ref, "dazed");
    yield 1.2;
    d.shot("two", amit, 0, modi); d.pose(amit, "laugh"); d.hold(modi, null); d.pose(modi, "sit"); d.pose(ref, "idle");
    yield* line(d, amit, "Excellent. Even the referee is asleep.", 2);
  },
  function* helpline(d) {
    const { modi, amit } = d;
    d.shot("two", amit, 0, modi); d.hold(amit, "whiteboard"); d.board(["MOVE 1-13: ??", "MOVE 14: WIN"]); d.pose(amit, "point");
    yield* line(d, amit, "I have planned fourteen moves ahead.", 2);
    yield* line(d, modi, "What are the first thirteen?", 1.8);
    d.pose(amit, "shrug"); d.sfx("bonk");
    yield* line(d, amit, "...Details.", 1.4);
    yield CUT;
    d.shot("close", amit); d.hold(amit, "phone"); d.pose(amit, "listen"); d.sfx("rattle");
    yield* line(d, amit, "Wait. Calling my strategist.", 1.7);
    d.shot("two", amit, 0, modi);
    yield* line(d, modi, "YOU are the strategist!", 1.6);
    d.pose(amit, "stop");
    yield* line(d, amit, "Shh. I am on hold.", 1.7);
  },
  function* selfie(d) {
    const { modi, amit } = d;
    d.shot("two", modi, 0, amit); d.pose(modi, "stop");
    yield* line(d, modi, "Strategy later. Important work first.", 2);
    d.hold(modi, "phone"); d.pose(modi, "raise"); d.pose(amit, "namaste"); d.shot("close", modi); d.sfx("tick");
    yield* line(d, modi, "Smile, Amit ji! Say 'acche din'!", 1.9);
    yield CUT;
    d.shot("two", modi, 0, amit); d.sfx("tick"); d.fx("sparkle", modi);
    yield* line(d, amit, "This IS my smile.", 1.6);
    d.pose(modi, "laugh");
    yield* line(d, modi, "One more. Left side is the good side.", 2.1);
    d.sfx("tick"); d.hold(modi, null); d.pose(modi, "sit");
    yield 0.4;
  },
];

// ---------------------------------------------------------------- Rahul's corner: Mummy knows best
const RAHUL_SCENES = [
  function* tiffin(d) {
    const { rahul, sonia } = d;
    d.shot("two", sonia, 0, rahul); d.hold(sonia, "tiffin"); d.pose(sonia, "advise");
    yield* line(d, sonia, "First eat something.", 1.5);
    yield* line(d, rahul, "Mummy, I am in the middle of a FIGHT.", 2);
    yield* line(d, sonia, "Then fight on a full stomach.", 1.8);
    d.pose(sonia, "throw"); yield* pass(d, "tiffin", sonia, rahul);
    d.pose(rahul, "drink"); d.shot("face", rahul);
    yield* line(d, rahul, "MOMOS!", 1.1);
    yield CUT;
    d.shot("close", rahul); d.hold(rahul, null); d.pose(rahul, "flex"); d.fx("sparkle", rahul); d.sfx("roar");
    yield* line(d, rahul, "MOMO POWER ACTIVATED!", 1.6);
    d.pose(rahul, "dazed"); d.sfx("plop"); d.fx("stars", rahul);
    yield* line(d, rahul, "...now I am very sleepy.", 1.8);
    d.shot("two", sonia, 0, rahul); d.pose(sonia, "facepalm");
    yield 1;
    d.pose(rahul, "sit");
  },
  function* notes(d) {
    const { rahul, sonia, ref } = d;
    d.shot("two", sonia, 0, rahul); d.hold(sonia, "notebook"); d.pose(sonia, "advise");
    yield* line(d, sonia, "I made notes. Point one: hit HIM.", 2);
    yield* line(d, rahul, "Not the referee?", 1.4);
    yield* line(d, sonia, "Point two: NOT the referee.", 1.8);
    d.say(ref, "Thank you, madam!", 1.6); d.pose(ref, "namaste");
    yield 1.4;
    yield CUT;
    d.shot("two", sonia, 0, rahul); d.pose(ref, "idle"); d.pose(sonia, "point");
    yield* line(d, sonia, "Point three: wear a sweater.", 1.7);
    d.pose(rahul, "angry"); d.fx("anger", rahul);
    yield* line(d, rahul, "I walked 4000 km in a t-shirt!", 1.9);
    d.shot("face", sonia);
    yield* line(d, sonia, "Yes. And did you wash it?", 1.8);
    d.pose(rahul, "sit"); d.fx("sweat", rahul);
    yield 0.6;
  },
  function* yatra(d) {
    const { rahul, sonia, modi, corner } = d;
    const sm = sideOf(d, "modi"), sr = sideOf(d, "rahul");
    d.shot("two", rahul, 0, sonia);
    yield* line(d, rahul, "I need to clear my head.", 1.7);
    d.shot("close", rahul); d.say(rahul, "Small yatra! Back soon!", 1.8); d.sfx("boing");
    d.move(rahul, sr * 2.5, 5, 1.7, "walk");
    yield 0.8;
    d.say(sonia, "Where are you GOING?!", 1.6); d.pose(sonia, "shock");
    yield 1;
    yield CUT;
    d.shot("close", rahul); d.call("HE IS WALKING. OF COURSE HE IS.", 1.8, 0);
    d.move(rahul, sm * 3.8, 0.5, 1.8, "wave");
    yield 1.9;
    d.shot("two", rahul, 0, modi); d.say(rahul, "Namaste ji! Nice corner!", 1.7); d.say(modi, "...Namaste?", 1.7);
    yield 1.8;
    d.move(rahul, corner.rahul[0], corner.rahul[1], 1.9, "sit"); d.shot("close", rahul); d.hold(rahul, "laddoo");
    yield 2;
    d.shot("two", rahul, 0, sonia); d.face(rahul, sonia);
    yield* line(d, rahul, "A fan gave me a laddoo!", 1.6);
    d.pose(sonia, "facepalm");
    yield 0.7;
    d.hold(rahul, null);
  },
  function* science(d) {
    const { rahul, sonia } = d;
    d.shot("two", rahul, 0, sonia); d.hold(rahul, "potatoGun"); d.pose(sonia, "listen");
    yield* line(d, rahul, "New idea! Potato becomes gold...", 1.9);
    yield* line(d, rahul, "...we sell gold, and BUY the win!", 1.9);
    d.pose(sonia, "facepalm"); d.sfx("bonk");
    yield* line(d, sonia, "Who taught you this maths?", 1.7);
    yield CUT;
    d.shot("close", rahul); d.pose(rahul, "windup"); d.sfx("rattle"); d.fx("smoke", rahul);
    yield* line(d, rahul, "Watch and learn. Three, two...", 1.6);
    d.sfx("kaching"); d.fx("sparkle", rahul); d.toss("laddoo", rahul, sonia, 0.8);
    yield 0.8;
    d.hold(sonia, "laddoo"); d.pose(sonia, "idle"); d.shot("two", sonia, 0, rahul);
    yield* line(d, sonia, "Beta. This is a laddoo.", 1.7);
    d.pose(rahul, "celebrate");
    yield* line(d, rahul, "A GOLD-COLOURED laddoo! Science!", 1.9);
    d.hold(sonia, null); d.hold(rahul, null); d.pose(rahul, "sit");
  },
  function* hype(d) {
    const { rahul, sonia } = d;
    d.shot("two", sonia, 0, rahul); d.hold(sonia, "towel"); d.pose(sonia, "fan"); d.sfx("whoosh");
    yield* line(d, sonia, "Listen. You are strong. You are smart.", 2);
    yield* line(d, sonia, "You even finished your vegetables.", 1.9);
    d.pose(rahul, "flex"); d.fx("sparkle", rahul);
    yield* line(d, rahul, "I DID finish them!", 1.5);
    yield CUT;
    d.shot("close", sonia); d.hold(sonia, null); d.pose(sonia, "cry"); d.sfx("boing");
    yield* line(d, sonia, "My champion. So big now...", 1.8);
    d.shot("two", sonia, 0, rahul); d.pose(rahul, "facepalm"); d.crowd("cheer", 2);
    d.call("CROWD: AWWWW!", 1.6, 0);
    yield* line(d, rahul, "Mummy, the whole crowd is watching.", 2);
    d.pose(rahul, "sit");
  },
];

// ---------------------------------------------------------------- one last gag before the bell
const BUTTONS = [
  function* diplomacy(d) {
    const { amit, sonia } = d;
    d.shot("two", amit, 0, sonia);
    d.move(amit, sideOf(d, "modi") * 1.3, -0.5, 1.1, "idle"); d.move(sonia, sideOf(d, "rahul") * 1.3, -0.5, 1.1, "idle");
    yield 1.2;
    d.face(amit, sonia); d.face(sonia, amit); d.pose(amit, "point"); d.hold(sonia, "tiffin");
    yield* line(d, amit, "Sonia ji. My plan is unbeatable.", 1.8);
    yield* line(d, sonia, "Amit ji. Have you eaten?", 1.6);
    d.pose(amit, "shrug");
    yield* line(d, amit, "...No.", 1);
    d.pose(sonia, "throw"); yield* pass(d, "tiffin", sonia, amit, 0.5);
    d.pose(amit, "drink"); d.fx("sparkle", amit);
    yield* line(d, amit, "...This changes my whole strategy.", 1.9);
  },
  function* thirstyRef(d) {
    const { ref, modi } = d;
    d.shot("close", ref); d.hold(ref, "chai"); d.pose(ref, "drink"); d.sfx("plop");
    yield* line(d, ref, "Referee also needs chai break.", 1.9);
    d.shot("two", modi, 0, ref); d.face(modi, ref); d.pose(modi, "shock"); d.fx("shock", modi); d.sfx("gasp");
    yield* line(d, modi, "Mitron... that was MY cup!", 1.8);
    d.pose(ref, "shrug"); d.say(ref, "Was.", 1.3); d.sfx("bonk");
    yield 1.4;
    d.hold(ref, null); d.pose(modi, "sit");
  },
  function* lostChappal(d) {
    const { sonia, rahul, ref } = d;
    d.shot("two", sonia, 0, rahul); d.hold(sonia, "chappal"); d.pose(sonia, "point");
    yield* line(d, sonia, "Your flying chappal! Keep it safe!", 1.9);
    d.pose(sonia, "throw"); d.hold(sonia, null); d.sfx("whoosh"); d.toss("chappal", sonia, ref, 0.7);
    yield 0.7;
    d.shot("close", ref); d.pain(ref, "CHATAAK!"); d.pose(ref, "dazed"); d.fx("stars", ref); d.sfx("slap");
    yield* line(d, ref, "Why is it ALWAYS me?!", 1.8);
    d.shot("two", sonia, 0, rahul); d.pose(sonia, "shrug");
    yield* line(d, rahul, "Good throw, Mummy. Join my team.", 1.9);
    d.pose(ref, "idle");
  },
  function* mirror(d) {
    const { modi, rahul, ref } = d;
    d.shot("two", modi, 0, rahul); d.face(modi, rahul); d.face(rahul, modi); d.pose(modi, "flex"); d.sfx("boing");
    yield* line(d, modi, "See this? Fifty-six!", 1.6);
    d.pose(rahul, "flex"); d.sfx("boing");
    yield* line(d, rahul, "See this? Fifty-seven!", 1.6);
    d.pose(modi, "dance"); d.say(modi, "Can you do THIS?", 1.5);
    yield 1.2;
    d.pose(rahul, "dance"); d.say(rahul, "I can do it worse!", 1.5);
    yield 1.4;
    d.shot("close", ref); d.pose(ref, "facepalm");
    yield* line(d, ref, "I went to referee school for this.", 1.9);
    d.pose(modi, "sit"); d.pose(rahul, "sit"); d.pose(ref, "idle");
  },
];

export function* cornerBreak(d, round) {
  const { modi, rahul, amit, sonia, ref, corner } = d;
  const am = beside(corner.modi), so = beside(corner.rahul);
  emptyHands(d);
  d.call(round === 1 ? "CORNER BREAK!" : "LAST BREAK! PANIC NOW!", 1.8); d.shot("wide"); d.crowd("cheer", 1.5);
  d.move(modi, corner.modi[0], corner.modi[1], 1.8, "sit"); d.move(rahul, corner.rahul[0], corner.rahul[1], 1.8, "sit");
  d.move(amit, am[0], am[1], 1.6, "idle"); d.move(sonia, so[0], so[1], 1.6, "idle");
  d.move(ref, 0, -3.5, 1.4, "idle");
  yield 1.9;
  d.face(modi, amit); d.face(amit, modi); d.face(rahul, sonia); d.face(sonia, rahul); d.face(ref, [0, 6]);

  const one = fresh(d, "modi", MODI_SCENES), two = fresh(d, "rahul", RAHUL_SCENES);
  const left = (function* () { yield* openModi(d); yield CUT; yield* one(d); })();
  const right = (function* () { yield* openRahul(d); yield CUT; yield* two(d); })();
  yield* intercut(d.pick([true, false]) ? [left, right] : [right, left]);

  emptyHands(d);
  yield* fresh(d, "button", BUTTONS)(d);

  emptyHands(d); d.sfx("bell"); d.call("SECONDS OUT! ADVISORS TOO!", 1.6);
  yield* backToMarks(d, 1.8);
}

// ================================================================================================ EPILOGUES
export function* afterModiWins(d) {
  const { modi, rahul, amit, sonia, ref } = d;
  const sm = sideOf(d, "modi"), sr = sideOf(d, "rahul"), x = rahul.rx, z = rahul.rz;
  const near = (dx, dz) => [Math.max(-7, Math.min(7, x + dx)), Math.max(-6, Math.min(6, z + dz))];
  emptyHands(d);

  d.shot("low", modi); d.pose(modi, "dance"); d.crowd("cheer", 3); d.sfx("fanfare"); d.fx("confetti", modi);
  d.move(amit, sm * 4, 1.6, 1.1, "idle");
  yield 1.2;
  d.hold(amit, "whiteboard"); d.board(["PLAN A: WIN", "STATUS: DONE", "(AS PLANNED)"]); d.pose(amit, "point"); d.shot("two", amit, 0, modi); d.sfx("kaching");
  yield* line(d, amit, "Exactly as I planned. Mostly.", 1.8);

  const s = near(sr * 2.2, 0.4);
  d.move(sonia, s[0], s[1], 1, "idle"); d.hold(sonia, "tiffin"); d.shot("two", sonia, 0, rahul);
  yield 1.1;
  d.face(sonia, rahul); d.pose(sonia, "advise");
  yield* line(d, sonia, "Get up, beta. Momos getting cold.", 1.8);
  d.pose(rahul, "sit"); d.sfx("boing"); d.fx("sparkle", rahul); d.shot("face", rahul);
  yield* line(d, rahul, "MOMOS?! I am fully recovered!", 1.7);

  const m = near(sm * 2.4, 0);
  d.move(modi, m[0], m[1], 1.1, "idle"); d.shot("two", modi, 0, rahul);
  yield 1.2;
  d.face(modi, rahul); d.face(rahul, modi); d.pose(modi, "shrug");
  yield* line(d, modi, "Mitron... can I get one also?", 1.8);
  d.pose(sonia, "throw"); yield* pass(d, "tiffin", sonia, modi, 0.5);
  d.pose(modi, "drink"); d.fx("sparkle", modi); d.pose(rahul, "shock");
  yield* line(d, rahul, "Arre! That was MY tiffin!", 1.6);
  d.hold(modi, null); d.pose(modi, "laugh"); d.pose(rahul, "laugh"); d.pose(ref, "laugh"); d.crowd("cheer", 3); d.shot("wide");
  d.call("WHAT A MATCH, MITRON!", 1.8); d.fx("confetti", rahul);
  yield 1.8;
  yield* backToMarks(d, 1.6);
}

export function* afterComeback(d) {
  const { modi, rahul, amit, sonia, ref } = d;
  const sm = sideOf(d, "modi"), sr = sideOf(d, "rahul"), x = rahul.rx, z = rahul.rz;
  const near = (dx, dz) => [Math.max(-7, Math.min(7, x + dx)), Math.max(-6, Math.min(6, z + dz))];
  emptyHands(d);

  d.shot("close", rahul);
  yield* line(d, rahul, "I'm staying down here. It's safe.", 1.9);
  const s = near(sr * 2.2, 0.4);
  d.move(sonia, s[0], s[1], 0.9, "idle"); d.shot("two", sonia, 0, rahul);
  yield 1;
  d.face(sonia, rahul); d.pose(sonia, "advise");
  yield* line(d, sonia, "Get up. Your pants will get dirty.", 1.8);

  d.move(amit, sm * 4, 1.6, 0.9, "idle"); d.shot("close", amit);
  yield 1;
  d.hold(amit, "whiteboard"); d.board(["PLAN A: ???", "(NOT MY", " PLAN)"]); d.pose(amit, "shrug"); d.sfx("bonk");
  yield* line(d, amit, "Even I did not plan THAT.", 1.8);

  const m = near(sm * 2.4, 0);
  d.move(modi, m[0], m[1], 1, "idle"); d.hold(modi, "chai"); d.shot("two", modi, 0, rahul);
  yield 1.1;
  d.face(modi, rahul); d.face(rahul, modi); d.pose(modi, "advise");
  yield* line(d, modi, "Rise, mitron. Have some chai.", 1.8);
  d.pose(modi, "throw"); yield* pass(d, "chai", modi, rahul, 0.5);
  d.pose(rahul, "drink"); d.pose(modi, "idle"); d.shot("face", rahul); d.fx("sparkle", rahul);
  yield* line(d, rahul, "Wah. This is actually good chai.", 1.8);
  d.shot("two", modi, 0, rahul); d.pose(modi, "namaste");
  yield* line(d, modi, "56 inch ka dil bhi hai.", 1.7);
  d.hold(rahul, null); d.pose(rahul, "namaste"); d.pose(amit, "namaste"); d.pose(sonia, "namaste"); d.pose(ref, "namaste");
  d.shot("wide"); d.crowd("cheer", 3); d.sfx("fanfare"); d.call("DOSTI! FOR FIVE MINUTES!", 1.8); d.fx("confetti", modi); d.fx("confetti", rahul);
  yield 1.9;
  d.say(rahul, "Rematch after my yatra?", 1.6);
  yield 0.6;
  d.say(modi, "Bring momos, mitron.", 1.6);
  yield* backToMarks(d, 1.6);
}

// ================================================================================================ SHOUTED MID-FIGHT
export const BANTER = {
  modi: [
    "Mitron, stand still!", "Mitron, whatsup!", "56 inches of cardio!", "Acche din for my fists!", "This is my Mann ki Punch!",
    "Chai break after this jab!", "Bhaiyon aur behno... DHISHOOM!", "Footwork, mitron. Footwork!", "Camera! Get my good side!",
    "One punch, one selfie!", "I woke up at 4 for this!", "Sabka saath, sabka dhishoom!",
  ],
  rahul: [
    "Potato in, gold out!", "Darr mat! Punch mat... no wait!", "I walked here, I can dodge!", "Momo speed!", "Too slow, Modi ji!",
    "Mummy, are you watching?!", "Yatra footwork! Left, left!", "I have a plan! I forgot it!", "Khatam! Tata! Bye bye!",
    "Catch me! 4000 km fitness!", "That one was a practice punch!", "My t-shirt is aerodynamic!",
  ],
  amit: [
    "Move 7! No, the other move 7!", "Left! Strategically left!", "This is all in the plan!", "Attack where he is not looking!",
    "Stop posing and punch!", "I have a chart for this!", "Chanakya says: duck!", "Plan B! Plan B!",
    "Smile less. Punch more.", "Good. I will take the credit.", "Do not improvise! I improvise!",
  ],
  sonia: [
    "Beta, hands up!", "Don't run on a full stomach!", "Tie your laces properly!", "Stand straight, beta!",
    "Drink water in between!", "That's my boy!", "Not with your face, beta!", "I packed extra momos!",
    "Watch out! Behind... in front!", "Finish fast, dinner is ready!", "Why are you not wearing a sweater?",
  ],
  ref: [
    "Break it up! Gently!", "No speeches in the clinch!", "Potatoes below the belt: foul!", "I am the referee, not a shield!",
    "No selfies during punches!", "Who threw that momo?!", "Keep it clean! Cleaner!", "Advisors, stay outside!",
    "That's not a legal move! Or is it?", "I only get paid in samosas!", "Mind the referee, please!",
  ],
};

export const COMMENTARY = [
  "THE CHEST MOVES FORWARD!", "POTATO ALERT!", "THAT'S A CERTIFIED DHISHOOM!", "FOOTWORK SPONSORED BY A LONG YATRA!",
  "CHAI LEVELS: CRITICAL!", "AMIT JI IS DRAWING SOMETHING!", "MUMMY IS NOT IMPRESSED!", "56 INCHES OF MOMENTUM!",
  "GOLD RATE JUST WENT UP!", "THE REF FEARS FOR HIS LIFE!", "ACCHE DIN FOR THE CROWD!", "NOBODY KNOWS THE PLAN!",
  "MOMOS HAVE ENTERED THE CHAT!", "HE DODGES LIKE AN AUTO IN TRAFFIC!", "SAMOSA SALES ARE THROUGH THE ROOF!",
];
