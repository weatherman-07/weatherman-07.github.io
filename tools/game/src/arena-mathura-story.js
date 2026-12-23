// The Mathura story, told in scenes. The order of events follows the Bhagavata Purana, canto 10, chapters 42 to 44:
// Kamsa's omens, the elephant at the gate, the brothers entering with its tusks, each onlooker seeing Krishna in their
// own way, Chanura's challenge, the wrestlers falling, Krishna leaping to the dais, Kamsa dragged down by the hair,
// his liberation, his brothers, the parents freed and Ugrasena crowned. The jokes are at Kamsa's expense.
//   every scene is a generator driving the engine E and the match M, yielding seconds to wait

const PI = Math.PI, TAU = PI * 2;
export const DAIS_Z = -10.6, DAIS = 1.9;
const THRONE = [0, -11.2], THRONE_Y = DAIS - 0.1;
const CHAINED = { devaki: [-3.7, -9.3], vasudeva: [-4.9, -8.9], ugrasena: [-6.1, -8.2] };
const SPOT = { nanda: [-9.5, -4.1], mantri: [9.5, -4.1] };

function* line(E, who, text, secs = 2.2) { E.say(who, text, secs); yield secs - 0.2; }

// put someone somewhere at once
function place(E, a, rx, rz, pose = "idle", face = [0, 0], floor = 0) {
  E.upright(a); a.floor = floor; E.put(a, rx, rz, floor); E.faceTo(a, face[0], face[1]); a.pose = pose; a.sm = null; E.unhide(a);
}
function flute(a, playing) { a.pup.setTag("flute", playing); a.pup.setTag("fluteBelt", !playing); }
const onThrone = (E, M) => { const k = M.cast.kans; place(E, k, THRONE[0], THRONE[1], "sit", [0, 0], THRONE_Y); };

/** everyone where the story starts: also the state reset() restores */
export function setStage(E, M) {
  const c = M.cast;
  M.elephant.visible = false;
  for (const a of c.list) { a.floor = 0; E.upright(a); a.pup.setTag("stars", false); a.scale = a.size; E.hide(a); }
  for (const a of [c.krishna, ...c.echoes]) { flute(a, false); a.pup.setTag("tusk", false); }
  c.balarama.pup.setTag("tusk", false); c.balarama.pup.setTag("plough", true);
  c.kans.pup.setTag("crown", true); c.kans.pup.setTag("sword", false); c.kans.pup.setTag("shield", false);
  c.ugrasena.pup.setTag("crown", false);
  for (const a of [c.devaki, c.vasudeva, c.ugrasena]) a.pup.setTag("chains", true);
  onThrone(E, M);
  place(E, c.mantri, 2.1, -10.7, "idle", [0, 0], DAIS);
  place(E, c.devaki, ...CHAINED.devaki, "namaste"); place(E, c.vasudeva, ...CHAINED.vasudeva, "idle"); place(E, c.ugrasena, ...CHAINED.ugrasena, "idle");
  place(E, c.nanda, ...SPOT.nanda, "idle");
  place(E, c.narada, 8.2, -5.4, "flute"); E.hovering.set(c.narada, E.FY + 1.6);
  place(E, c.chanura, 4.6, -7.4, "flex"); place(E, c.mushtika, 6.4, -6.2, "flex");
  place(E, c.krishna, -12.1, 0.9, "idle"); place(E, c.balarama, -12.1, -0.9, "idle");
}

// ================================================================================================ ENTRANCE
export function* entrance(E, M) {
  const { krishna, balarama, kans, chanura, mushtika, nanda, mantri, narada, devaki, vasudeva } = M.cast;
  const { say, call, shot, sfx, moveTo, hopTo, faceTo } = E;
  const ele = M.elephant, gaj = M.gaj;

  shot("wide"); call("MATHURA. THE BOW CEREMONY.", 2.4); sfx("horn"); E.crowdPose("watch"); yield 2.6;
  yield* line(E, narada, "Narayan, Narayan! What a lovely day for a prophecy.", 3);
  shot("close", kans); kans.pose = "shock";
  yield* line(E, kans, "Last night my reflection had NO HEAD!", 2.8);
  mantri.pose = "advise"; yield* line(E, mantri, "Maharaj, try a bigger mirror.", 2.4);
  kans.pose = "angry"; yield* line(E, kans, "The EIGHTH child. Nobody say eight!", 2.6);
  yield* line(E, mantri, "Of course. Seven... plus one.", 2.2);
  kans.pose = "facepalm"; yield 0.6;
  shot("close", devaki);
  yield* line(E, devaki, "He is coming, my lord. I can feel it.", 2.6);
  yield* line(E, vasudeva, "He was a baby when I carried him across the Yamuna...", 2.8);
  kans.pose = "point"; shot("close", kans);
  yield* line(E, kans, "DRUMS! Let Kuvalayapida welcome our guests!", 2.6);

  // ---- the elephant at the gate
  ele.visible = true; gaj.yaw = PI / 2; M.setElephant(-1, -0.4, 0); E.gates(1);
  shot("two", krishna, 0, gaj); sfx("trumpet"); call("KUVALAYAPIDA!", 2); E.crowdPose("watch"); E.jolt(0.4);
  moveTo(krishna, -9.4, 0.5, 1.6, "idle"); moveTo(balarama, -9.8, -1.5, 1.6, "idle");
  E.tween(1.7, (u) => { M.setElephant(-1 - 3.2 * u, -0.4 + 0.6 * u, 0); ele.userData.pose(E.clock(), 1, 0); }, () => ele.userData.pose(E.clock(), 0, 0));
  yield 1.9; faceTo(krishna, gaj.rx, gaj.rz);
  yield* line(E, krishna, "Mahout ji, would your friend mind moving aside?", 2.6);
  E.tween(1.3, (u) => ele.userData.pose(E.clock(), 0, Math.sin(u * PI))); sfx("trumpet"); E.jolt(0.5); E.fx.smoke(E.V(gaj.x + 0.5, E.FY, gaj.z), 8); yield 1.3;
  yield* line(E, balarama, "I think that was a no, Kanha.", 2);
  shot("slam", gaj); say(krishna, "Then let us play!", 1.8); sfx("boing");
  hopTo(krishna, gaj.rx + 4.4, gaj.rz, 0.8, 4.5, "grip"); yield 1.0; faceTo(krishna, gaj.rx, gaj.rz);
  // he takes it by the tail and swings it right round, a toy for a child
  krishna.pose = "drag"; call("BY THE TAIL!", 1.6); sfx("whoosh"); sfx("trumpet");
  const px = gaj.rx + 2.4, pz = gaj.rz;
  E.tween(2.6, (u) => {
    const s = u * u * (3 - 2 * u), a = PI + s * TAU * 2, x = px + Math.cos(a) * 3.2, z = pz + Math.sin(a) * 3.2 * 0.7;
    gaj.yaw = Math.atan2(-(x - px), -(z - pz)); M.setElephant(x, z, Math.sin(u * PI) * 1.4); ele.userData.pose(E.clock(), 1, 0.4);
    E.put(krishna, px + Math.cos(a) * 0.5, pz + Math.sin(a) * 0.5); E.faceTo(krishna, x, z);
  });
  yield 1.0; sfx("whoosh"); yield 0.8; sfx("whoosh"); yield 0.9;
  // down it goes, and one tusk comes away in each hand
  shot("slam", gaj); sfx("boom"); E.jolt(1); E.explode(E.V(gaj.x, E.FY + 0.3, gaj.z), [0xd8b684, 0xf0dcae, 0xffffff], 1.3);
  ele.rotation.z = -PI / 2.3; ele.position.y = E.FY + 0.9; ele.userData.pose(0, 0, 0.6); E.fx.pain(() => E.V(gaj.x, E.FY + 3.6, gaj.z), "HAATHI DOWN!"); yield 1.2;
  ele.userData.tusks[0].visible = false; krishna.pup.setTag("tusk", true); sfx("plop"); krishna.pose = "celebrate"; yield 0.6;
  ele.userData.tusks[1].visible = false; balarama.pup.setTag("tusk", true); balarama.pup.setTag("plough", false); sfx("plop"); yield 0.8;
  E.fx.smoke(E.V(gaj.x, E.FY + 1, gaj.z), 30); sfx("whoosh"); ele.visible = false; yield 0.4;

  // ---- each sees him in their own way (10.43.17)
  moveTo(krishna, -1.4, 1.2, 2.2, "idle"); moveTo(balarama, 1.4, 1.2, 2.2, "idle"); shot("live"); E.crowdPose("cheer", 2.4); sfx("roar", 1.1); yield 2.3;
  krishna.yaw = PI; balarama.yaw = PI;
  call("EACH ONE SAW HIM DIFFERENTLY", 2.6); shot("low", krishna); E.fx.burst(E.chest(krishna), { n: 40, colors: [0xfff0a0, 0x9fd4ff], speed: 2, up: 1.5, size: 0.1, life: 1.8, gravity: -0.5 }); sfx("bells"); yield 2.4;
  shot("close", chanura); chanura.pose = "shock"; E.fx.beam(() => E.V(chanura.x, E.FY + 11, chanura.z), () => E.head(chanura), 0xfff6a0, 0.5, 0.12); sfx("zap"); E.flash(0.4);
  yield* line(E, chanura, "To the wrestlers: a THUNDERBOLT.", 2.4);
  shot("close", devaki); devaki.pose = "cry";
  yield* line(E, devaki, "To his mother: my little baby.", 2.4);
  shot("close", nanda); nanda.pose = "cheer";
  yield* line(E, nanda, "To the cowherds: our own naughty Kanha!", 2.4);
  shot("close", kans); kans.pose = "shock"; E.flash(0.7); sfx("rumble"); E.jolt(0.5);
  M.glimpse(true); yield* line(E, kans, "To Kamsa: ...DEATH. In a yellow dhoti.", 2.8); M.glimpse(false);
  devaki.pose = "namaste"; nanda.pose = "idle"; kans.pose = "sit";

  // ---- the challenge (10.43.32-38)
  shot("two", krishna, 0, chanura); moveTo(chanura, -0.5, -1.8, 1.0, "flex"); moveTo(mushtika, 3.4, -1.4, 1.0, "flex"); krishna.yaw = 0; balarama.yaw = 0; yield 1.2;
  faceTo(chanura, krishna.rx, krishna.rz); faceTo(krishna, chanura.rx, chanura.rz);
  yield* line(E, chanura, "The king wants a match. You with me, your brother with Mushtika!", 3.2);
  yield* line(E, krishna, "We are only boys. Give us equals, or all who watch share the wrong.", 3.4);
  shot("close", chanura); chanura.pose = "laugh"; yield* line(E, chanura, "Boy?! You just swung my elephant!", 2.4);
  call("THE WOMEN OF MATHURA: \u201CTHIS IS NOT FAIR!\u201D", 2.6); E.crowdPose("cheer", 1.4); yield 2.2;

  krishna.pup.setTag("tusk", false); balarama.pup.setTag("tusk", false); balarama.pup.setTag("plough", true); shot("live");
  moveTo(krishna, -4, 0.5, 0.9, "guard", "bounce"); moveTo(chanura, 4, 0, 0.9, "guard", "bounce");
  moveTo(balarama, 4.4, -8.9, 1.2, "guard", "bounce"); moveTo(mushtika, 6.3, -7.8, 1.2, "guard", "bounce");
  moveTo(narada, 0, -6.5, 1.0, "flute"); yield 1.4;
  faceTo(balarama, mushtika.rx, mushtika.rz); faceTo(mushtika, balarama.rx, balarama.rz); faceTo(krishna, chanura.rx, chanura.rz); faceTo(chanura, krishna.rx, krishna.rz);
}

// ================================================================================ the wrestlers fall (10.44.22-27)
export function* wrestlersFall(E, M) {
  const { krishna, balarama, chanura, mushtika, narada } = M.cast;
  const { say, call, shot, sfx, moveTo, faceTo } = E;

  E.cine(true); chanura.pose = "dazed"; chanura.pup.setTag("stars", true); moveTo(krishna, -1.6, 0.6, 0.6, "guard", "bounce"); moveTo(chanura, 1.2, 0.6, 0.6, "dazed");
  shot("two", krishna, 0, chanura); yield 0.8; faceTo(krishna, chanura.rx, chanura.rz);
  say(krishna, "Come, teacher. One last lesson!", 2); krishna.pose = "grip"; yield 1.6;
  // taken by the arms and whirled round and round
  call("THE WHIRL!", 1.8); shot("slam", krishna); sfx("whoosh");
  E.tween(2.4, (u) => {
    const a = u * u * TAU * 4, r = 2.4;
    E.put(chanura, krishna.rx + Math.cos(a) * r, krishna.rz + Math.sin(a) * r, Math.min(1, u * 2) * 1.8);
    E.faceTo(chanura, krishna.rx, krishna.rz); chanura.pitch = -Math.min(1.35, u * 3); E.faceTo(krishna, chanura.rx, chanura.rz);
  });
  for (let k = 0; k < 4; k++) { sfx("whoosh"); yield 0.6 - k * 0.07; }
  yield 0.5;
  const x0 = chanura.rx, z0 = chanura.rz;
  chanura.pose = "hit"; shot("wide");
  E.tween(0.55, (u) => { E.put(chanura, x0 + (6.5 - x0) * u, z0 + (2.5 - z0) * u, 1.8 * (1 - u) + 0.4 * u + Math.sin(u * PI) * 2); chanura.pitch = -1.35 - u * (TAU - 1.35 - PI / 2); },
    () => { chanura.pose = "lie"; chanura.pitch = PI / 2; sfx("punch"); sfx("boom"); E.jolt(1); E.explode(E.V(chanura.x, E.FY + 0.4, chanura.z), [0xd8b684, 0xffffff, 0xffc21a], 1.4); E.fx.pain(() => E.head(chanura, 0.6), "DHADAAM!"); });
  yield 1.2; krishna.pose = "idle"; E.fr.hp = 0; E.bars(); shot("flat", chanura); call("CHANURA IS DOWN!", 1.8); sfx("roar", 1.5); yield 1.6;
  // Balarama needs only the flat of his hand
  shot("two", balarama, 0, mushtika); moveTo(balarama, mushtika.rx - 1.9, mushtika.rz - 0.5, 0.4, "slapWind"); yield 0.6; faceTo(balarama, mushtika.rx, mushtika.rz);
  say(balarama, "My turn.", 1.2); yield 0.8;
  balarama.pose = "slap"; sfx("slap"); E.flash(0.5); E.fx.pain(() => E.head(mushtika, 0.6), "CHATAAK!"); mushtika.pup.setTag("stars", true); mushtika.pose = "hit";
  const mx = mushtika.rx, mz = mushtika.rz;
  E.tween(1.0, (u) => { E.put(mushtika, mx + (9.4 - mx) * u, mz + (-3.4 - mz) * u, Math.sin(u * PI) * 4); mushtika.pitch = u * PI * 4.5; }, () => { mushtika.pose = "lie"; mushtika.pitch = PI / 2; sfx("punch"); E.jolt(0.6); });
  yield 1.4; balarama.yaw = PI; balarama.pose = "flex"; E.crowdPose("cheer", 3); shot("low", balarama);
  yield* line(E, narada, "Kuta, Shala and Toshala have remembered other appointments!", 2.8);
  // the fallen are carried off in a puff
  for (const a of [chanura, mushtika]) { E.fx.smoke(E.V(a.x, E.FY + 0.6, a.z), 14); E.hide(a); }
  sfx("whoosh"); yield 0.6;
}

// ================================================================== Kamsa loses his temper (10.44.31-37)
export function* kansRises(E, M) {
  const { krishna, balarama, kans, nanda, mantri, narada } = M.cast;
  const { say, call, shot, sfx, moveTo, hopTo, faceTo } = E;

  moveTo(balarama, -9.9, -1.9, 0.9, "idle"); kans.pose = "angry"; shot("close", kans); sfx("rumble");
  yield* line(E, kans, "STOP THE MUSIC! Throw those boys out!", 2.6);
  yield* line(E, kans, "Seize Nanda! Take the cows! Take EVERYTHING!", 2.6);
  shot("close", nanda); nanda.pose = "shock"; yield* line(E, nanda, "Me? I only came to pay my taxes!", 2.4);
  shot("close", mantri); mantri.pose = "listen"; yield* line(E, mantri, "Maharaj, perhaps a short holiday? Very far?", 2.6);
  shot("close", krishna); krishna.pose = "idle"; faceTo(krishna, 0, -11);
  yield* line(E, krishna, "Uncle. You have been shouting from up there long enough.", 2.8);
  // he leaps, light as anything, straight on to the royal dais
  call("THE LEAP!", 1.4); sfx("whoosh"); sfx("gasp"); shot("wide"); E.hide(mantri);
  place(E, mantri, ...SPOT.mantri, "shock", [0, 0]);
  krishna.floor = DAIS; hopTo(krishna, 0, -9.7, 0.9, 3.4, "idle"); yield 1.0; krishna.y = E.FY + DAIS; faceTo(krishna, 0, -11.2);
  E.crowdPose("cheer", 2); shot("close", krishna); sfx("bells"); yield 1.0;
  kans.floor = DAIS; E.put(kans, 0, -10.7, DAIS); kans.pose = "sword"; kans.pup.setTag("sword", true); kans.pup.setTag("shield", true); sfx("clang"); E.jolt(0.4); shot("low", kans);
  yield* line(E, kans, "Nobody stands on MY platform!", 2.4);
  // and both come down to the sand
  krishna.floor = 0; kans.floor = 0; shot("wide");
  hopTo(krishna, -4, 0, 0.9, 3, "guard"); hopTo(kans, 4, 0, 1.0, 4, "sword"); yield 1.1;
  sfx("boom"); E.jolt(0.7); E.fx.shock(E.V(kans.x, E.FY + 0.1, kans.z), 0xffd060, 5, 0.7); faceTo(kans, krishna.rx, krishna.rz); faceTo(krishna, kans.rx, kans.rz);
  call("KRISHNA vs KANS!", 2.4); sfx("gong"); E.stadium.strikeGong(); moveTo(narada, 0, -6.5, 0.5, "flute"); yield 2.2;
  E.shot("live");
}

// ============================================================================= between rounds two and three
export function* cornerBreak(E, M) {
  const { krishna, balarama, kans, nanda, mantri, narada } = M.cast;
  const { say, call, shot, sfx, moveTo, faceTo } = E;

  moveTo(krishna, -6.9, -2.3, 1.2, "guard", "bounce"); moveTo(kans, 6.9, -2.3, 1.2, "sword", "walk");
  moveTo(nanda, -9.3, -2.5, 0.8, "idle"); moveTo(balarama, -7.4, -5, 1.0, "idle"); moveTo(mantri, 9.3, -2.5, 0.8, "idle"); moveTo(narada, 3, -6.5, 1.0, "flute"); yield 1.4;
  faceTo(krishna, -8.6, 0.6); faceTo(nanda, -7.4, 0.2); faceTo(balarama, -6.4, -1); faceTo(kans, 8.6, 0.6); faceTo(mantri, 7.4, 0.2);
  krishna.pose = "idle"; kans.pose = "dazed";

  shot("two", nanda, 0, krishna); nanda.pose = "advise";
  yield* line(E, nanda, "Lalla! Look at your clothes. What will Yashoda say?", 3);
  yield* line(E, krishna, "Baba, he started it.", 2);
  balarama.pose = "advise"; shot("close", balarama);
  yield* line(E, balarama, "Here, butter. Eat fast, finish him, home by dinner.", 3);
  E.fx.throwIt(M.props.matki(), E.hand(balarama), E.head(krishna, -0.1), 0.5, { arc: 1.2 }); sfx("plop"); yield 0.6;
  shot("face", krishna); E.fx.burst(E.head(krishna), { n: 24, colors: [0xffffff, 0xfff6d0, 0xffd060], speed: 1.6, up: 1, size: 0.09, life: 1.2 }); say(krishna, "Mmm... MAKHAN!", 2); E.crowdPose("cheer", 1.5); yield 2.2;

  shot("two", kans, 0, mantri); mantri.pose = "advise";
  yield* line(E, mantri, "Maharaj, your horoscope! It says: avoid flutes.", 2.8);
  kans.pose = "angry"; yield* line(E, kans, "He is a CHILD! I have a SWORD!", 2.4);
  yield* line(E, mantri, "Yes. Also avoid butter, hills, cows and the number eight.", 3);
  kans.pose = "facepalm"; yield 0.8;
  moveTo(narada, 4.7, -2.3, 0.8, "flute"); yield 0.9; faceTo(narada, 6, 1); shot("close", narada);
  yield* line(E, narada, "Narayan! Only came to remind you: he is the EIGHTH.", 3);
  shot("close", kans); kans.pose = "cry"; sfx("boing"); yield* line(E, kans, "WHO INVITED HIM?!", 2.2);

  shot("live"); moveTo(narada, 0, -6.5, 0.8, "flute"); moveTo(balarama, -9.3, -6.2, 0.8, "idle");
  moveTo(krishna, -4, 0, 0.9, "guard", "bounce"); moveTo(kans, 4, 0, 0.9, "sword", "walk"); yield 1.2;
  moveTo(nanda, ...SPOT.nanda, 0.4, "idle"); moveTo(mantri, ...SPOT.mantri, 0.4, "idle"); yield 0.5; faceTo(balarama, 0, 0); faceTo(mantri, 0, 0); faceTo(nanda, 0, 0); mantri.pose = "idle"; nanda.pose = "idle";
}

// ===================================================================================== THE END OF KAMSA (10.44.34-39)
export function* finisher(E, M) {
  const { krishna, echoes, kans, narada, devaki } = M.cast;
  const { say, call, shot, sfx, moveTo, hopTo, faceTo } = E;

  E.cine(true); call("THE HOUR HAS COME", 2); sfx("gong"); E.stadium.strikeGong(); E.crowdPose("watch");
  moveTo(kans, 1.5, 0, 0.8, "shock", "walk"); moveTo(krishna, -3.8, 0, 0.8, "idle", "walk"); moveTo(narada, 0, -7, 0.8, "namaste"); yield 1.0;
  faceTo(kans, krishna.rx, krishna.rz); faceTo(krishna, kans.rx, kans.rz);
  shot("close", kans); yield* line(E, kans, "Stay back! I have... I have a SWORD!", 2.2);
  // everywhere he looks, Krishna with the discus
  shot("wide"); sfx("divine"); call("HE SAW HIM EVERYWHERE", 3);
  const around = (i, a) => [kans.rx + Math.cos(a + (i / 7) * TAU) * 4.4, kans.rz + Math.sin(a + (i / 7) * TAU) * 4.4];
  echoes.forEach((e, i) => { const [x, z] = around(i, 0); e.floor = 0; E.put(e, x, z); E.faceTo(e, kans.rx, kans.rz); e.pose = i % 2 ? "flute" : "lift"; flute(e, !!(i % 2)); e.sm = null; E.unhide(e); E.fx.flash(E.V(e.x, E.FY + 2, e.z), 0x9fd4ff, 1.2, 0.4); });
  krishna.pose = "flute"; flute(krishna, true); sfx("flute");
  E.tween(5.2, (u) => echoes.forEach((e, i) => { const [x, z] = around(i, u * 3.2); E.put(e, x, z); E.faceTo(e, kans.rx, kans.rz); if (!(i % 2)) M.discus(e, u); }), () => M.discus(null));
  yield 1.6; kans.pose = "shock"; shot("close", kans); say(kans, "Krishna! And Krishna! AND KRISHNA!", 2.4); yield 2.4;
  shot("two", kans, 0, krishna); say(kans, "Eating... sleeping... I only ever see you!", 2.4); kans.pose = "cry"; yield 2.6;
  for (const e of echoes) { E.fx.flash(E.V(e.x, E.FY + 2, e.z), 0xffffff, 1.4, 0.4); E.hide(e); } M.discus(null); flute(krishna, false); sfx("zap"); yield 0.8;

  // ---- seized by the hair, the crown rolls in the sand
  say(krishna, "It is time, uncle.", 1.8); shot("two", kans, 0, krishna); kans.pose = "sword"; yield 1.4;
  call("BY THE HAIR!", 1.6); sfx("whoosh"); hopTo(krishna, kans.rx - 1.9, kans.rz, 0.45, 2.6, "grip"); yield 0.5; faceTo(krishna, kans.rx, kans.rz);
  kans.pup.setTag("sword", false); kans.pup.setTag("shield", false); kans.pup.setTag("crown", false); kans.pose = "hit"; sfx("clang"); E.jolt(0.6);
  const crown = M.props.crown(); crown.scale.setScalar(kans.size); E.root.add(crown);
  const cx = kans.x, cz = kans.z;
  E.tween(1.1, (u) => { crown.position.set(cx + u * 3.6, E.FY + 6 * (1 - u) * (1 - u) + Math.abs(Math.sin(u * PI * 2.5)) * 1.2 * (1 - u), cz + u * 2.2); crown.rotation.z = u * 9; }, () => M.litter(crown));
  shot("close", kans); say(kans, "NOT THE CROWN!", 1.4); yield 1.3;
  // dragged the length of the arena like an elephant by a lion
  krishna.pose = "drag"; kans.pose = "lie"; shot("two", krishna, 0, kans); call("DRAGGED DOWN!", 1.6); sfx("rumble");
  const k0 = [krishna.rx, krishna.rz];
  E.tween(2.6, (u) => {
    const x = k0[0] + (-4.6 - k0[0]) * u, z = k0[1] + (1.6 - k0[1]) * u;
    E.put(krishna, x, z); E.faceTo(krishna, -4.6, 1.6 + 0.01); kans.yaw = krishna.yaw + PI; kans.pitch = PI / 2 * Math.min(1, u * 5);
    E.put(kans, x + 2.1, z - 0.4, 0.45);
    if (Math.random() < 0.3) E.fx.smoke(E.V(kans.x, E.FY + 0.2, kans.z), 1, 0xc9b98a);
  });
  yield 2.8;
  // thrown to the middle
  kans.pose = "hit"; sfx("whoosh"); const x1 = kans.rx, z1 = kans.rz;
  E.tween(0.8, (u) => { E.put(kans, x1 + (0.5 - x1) * u, z1 + (0.8 - z1) * u, 0.45 + Math.sin(u * PI) * 4); kans.pitch = PI / 2 + u * TAU; }, () => { kans.pose = "lie"; kans.pitch = PI / 2; sfx("punch"); E.jolt(0.8); kans.pup.setTag("stars", true); E.fx.shock(E.V(kans.x, E.FY + 0.1, kans.z), 0xffffff, 3.4, 0.5); });
  yield 1.4; shot("flat", kans); say(kans, "...uncle's... back...", 1.6); yield 1.8;

  // ---- the lord of the universe comes down upon him
  krishna.pose = "levitate"; shot("rise", krishna); sfx("conch"); E.jolt(0.4); call("THE WEIGHT OF THE UNIVERSE", 3, 2);
  const kx = krishna.rx, kz = krishna.rz;
  E.tween(2.4, (u) => { const s = 0.5 - 0.5 * Math.cos(PI * u); E.put(krishna, kx + (kans.rx - kx) * s, kz + (kans.rz - kz) * s, 7 * s); krishna.yaw = PI + s * TAU; });
  yield 2.5; M.glimpse(true); sfx("divine"); E.flash(0.8); shot("sky", krishna); E.crowdPose("bow");
  devaki.pose = "namaste"; narada.pose = "namaste"; yield 2.6;
  shot("slam", kans); sfx("whoosh");
  E.tween(0.45, (u) => { E.put(krishna, kans.rx, kans.rz, 7 - 6 * u * u); }, () => {
    const at = E.V(kans.x, E.FY + 0.8, kans.z);
    E.flash(1); E.explode(at, [0xffd060, 0xffffff, 0x3c78ff], 2.8); E.fx.shock(E.V(kans.x, E.FY + 0.1, kans.z), 0xffd060, 9, 1); sfx("slap"); E.fx.pain(() => E.head(kans, 0.8), "K.O.!");
  });
  yield 0.5; M.glimpse(false); call("JAI!", 1.4); sfx("roar", 1.6); E.fr.hp = 0; E.bars(); krishna.pose = "idle"; yield 1.8;

  // ---- liberation: even his enemy, who thought of nothing but him
  hopTo(krishna, kans.rx - 2.8, kans.rz + 0.2, 0.7, 2.2, "bless"); yield 0.8; faceTo(krishna, kans.rx, kans.rz);
  krishna.pose = "raise"; kans.pup.setTag("stars", false); shot("two", krishna, 0, kans); call("MOKSHA", 3.4, 2); sfx("divine");
  const from = E.chest(kans);
  E.tween(2.8, (u) => {
    const to = E.chest(krishna), p = from.clone().lerp(to, u); p.y += Math.sin(u * PI) * 4;
    M.soul(p, 1 - u * 0.6);
    if (Math.random() < 0.6) E.fx.burst(p, { n: 4, colors: [0xfff6c0, 0xffffff, 0x9fd4ff], speed: 0.5, up: 0.4, size: 0.1, life: 1, gravity: -0.3 });
  }, () => { M.soul(null); E.fx.flash(E.chest(krishna), 0xffffff, 2.4, 0.6); });
  yield 3.0;
  yield* line(E, narada, "Friend or foe, whoever thinks only of him reaches him.", 3.2);
  E.fx.smoke(E.V(kans.x, E.FY + 0.4, kans.z), 16); E.fx.burst(E.V(kans.x, E.FY + 1, kans.z), { n: 40, colors: [0xfff6c0, 0xffd060], speed: 1.4, up: 2, size: 0.11, life: 1.6, gravity: -0.5 }); E.hide(kans); sfx("bells"); yield 0.8;
}

// ================================================================================================ EPILOGUE (10.44.40-51)
export function* epilogue(E, M) {
  const { krishna, balarama, brothers, nanda, mantri, narada, devaki, vasudeva, ugrasena } = M.cast;
  const { say, call, shot, sfx, moveTo, faceTo } = E;

  E.cine(true); moveTo(krishna, -1.6, -1, 0.9, "idle");
  brothers.forEach((b, i) => { place(E, b, 7.5 + i * 0.8, -5.5 + i * 2.2, "walk"); moveTo(b, 1.6 + i * 0.9, -1.6 + i * 1.7, 1.4, "angry"); });
  moveTo(balarama, -0.4, 1.2, 1.0, "flex"); shot("wide"); sfx("roar", 1); call("KAMSA'S BROTHERS!", 1.8); yield 1.5;
  faceTo(balarama, 4, 0); shot("two", balarama, 0, brothers[1]);
  yield* line(E, brothers[0], "Kanka says: you will pay for this!", 2.2);
  yield* line(E, balarama, "Kanha, you rest. I have this plough for a reason.", 2.6);
  balarama.pose = "slapWind"; yield 0.6; balarama.pose = "slap"; sfx("bonk"); sfx("slap"); E.flash(0.4); E.jolt(0.8); shot("wide");
  brothers.forEach((b, i) => {
    const x0 = b.rx, z0 = b.rz, x1 = 10 + i * 2.5, z1 = -8 + i * 6; b.pose = "hit"; b.pup.setTag("stars", true); E.fx.pain(() => E.head(b, 0.6), ["BOING!", "AIYO!", "BYE!"][i]);
    E.tween(1.3 + i * 0.15, (u) => { E.put(b, x0 + (x1 - x0) * u, z0 + (z1 - z0) * u, Math.sin(u * PI * 0.6) * 9); b.pitch = u * PI * 7; }, () => E.hide(b));
  });
  yield 1.9;
  // flowers from the sky
  call("THE GODS SHOWER FLOWERS", 2.6); sfx("divine");
  for (let k = 0; k < 18; k++) { E.fx.burst(E.V(E.C.x + E.rand(-8, 8), E.FY + 11, E.C.z + E.rand(-7, 4)), { n: 11, colors: [0xff6fa8, 0xffa51a, 0xfff0a0, 0xffffff], speed: 1, up: -0.5, size: 0.2, life: 4.4, gravity: 0.6 }); yield 0.11; }
  E.hovering.delete(narada); narada.y = E.FY; moveTo(narada, 6, -4, 0.8, "dance"); mantri.pose = "dance"; say(mantri, "Always supported you, Prabhu!", 2.2); shot("close", mantri); yield 2.2;

  // ---- the parents
  moveTo(krishna, -3.3, -7, 1.4, "idle"); moveTo(balarama, -1.6, -7.6, 1.4, "idle"); shot("live"); yield 1.6;
  faceTo(krishna, devaki.rx, devaki.rz); faceTo(devaki, krishna.rx, krishna.rz); faceTo(vasudeva, krishna.rx, krishna.rz); shot("two", krishna, 0, devaki);
  krishna.pose = "grip"; sfx("clang"); yield 0.5; for (const a of [devaki, vasudeva, ugrasena]) { a.pup.setTag("chains", false); E.fx.burst(E.hand(a), { n: 20, colors: [0xffd060, 0xffffff], speed: 3, size: 0.1 }); } call("THE CHAINS FALL", 2); sfx("bells"); yield 1.6;
  krishna.pose = "kneel"; balarama.pose = "kneel"; shot("close", krishna);
  yield* line(E, krishna, "Mother, Father. Forgive us for coming so late.", 3);
  devaki.pose = "cry"; vasudeva.pose = "namaste"; shot("two", devaki, 0, vasudeva);
  yield* line(E, devaki, "My child... have you eaten?", 2.6);
  yield* line(E, vasudeva, "Lord of all the worlds, and she asks if you have eaten.", 2.8);

  // ---- the old king gets his crown back
  krishna.pose = "idle"; moveTo(ugrasena, -1, -3, 1.0, "idle"); moveTo(krishna, 0.9, -2.6, 1.0, "idle"); balarama.pose = "idle"; yield 1.2;
  faceTo(ugrasena, -1, 8); faceTo(krishna, ugrasena.rx, ugrasena.rz); shot("two", ugrasena, 0, krishna);
  const crown = M.props.crown(); crown.scale.setScalar(ugrasena.size); E.root.add(crown);
  krishna.pose = "lift"; const c0 = E.head(krishna, 1.2);
  E.tween(1.1, (u) => { const to = E.head(ugrasena, 0.2); crown.position.copy(c0).lerp(to, u); crown.position.y += Math.sin(u * PI) * 1.5; crown.rotation.y = u * 6; }, () => { E.root.remove(crown); ugrasena.pup.setTag("crown", true); sfx("kaching"); E.fx.burst(E.head(ugrasena, 0.4), { n: 30, colors: [0xffd060, 0xffffff], speed: 2, size: 0.1 }); });
  yield 1.4; krishna.pose = "namaste"; call("LONG LIVE KING UGRASENA!", 2.4); sfx("fanfare"); E.crowdPose("cheer", 8);
  yield* line(E, ugrasena, "Keep the throne yourself, child.", 2.4);
  yield* line(E, krishna, "Grandfather, I have cows to look after.", 2.4);
  faceTo(nanda, krishna.rx, krishna.rz); nanda.pose = "dance"; yield 0.6;
  krishna.yaw = PI; krishna.pose = "flute"; flute(krishna, true); sfx("flute"); shot("low", krishna); call("JAI SHRI KRISHNA!", 4, 2);
  for (let k = 0; k < 16; k++) { E.fx.throwIt(M.props.note(), E.head(krishna, 0.1), E.head(krishna, 1.6).add(E.V(E.rand(-3, 3), E.rand(0, 1.5), E.rand(-1, 2))), 1.6, { arc: 0.6 }); yield 0.22; }
  moveTo(devaki, -2.6, -2.2, 0.8, "namaste"); moveTo(vasudeva, -3.8, -1.6, 0.8, "namaste"); shot("wide"); E.confetti(E.head(krishna, 2), [0xffc21a, 0xff8a1a, 0xffffff, 0x2aa05a]); yield 3.6;
}
