// What people in the city know (owner: people): directions, writeup hints, folk security tips and remarks on the sky.
// createLore(ctx) returns the `K` object handed to every line written as a function in talk-lines*.js.

export const pick = (a) => a[(Math.random() * a.length) | 0];

// folk-style security advice, shared by everyone
const TIPS = [
  "Never tell your OTP to anybody. Not even to the man who says he is from the bank. Specially not to him.",
  "One key for every door. If your house key also opens your scooter, one thief gets two presents.",
  "Keep a password manager. It is like my grandmother: remembers everything, tells only family.",
  "Two locks on the trunk, beta. Password and then the phone. Thief gets tired and goes home.",
  "Mend the roof before the monsoon and update the phone before the trouble. Same thing only.",
  "A message that says URGENT in big letters can wait for one cup of chai. Real urgent does not shout so much.",
  "Found a pen drive on the road? Do not put it in your computer. You also don't eat a laddoo you found on the road.",
  "That square code pasted on a shop, check nobody pasted their own on top. My neighbour paid a stranger for brinjals.",
  "Free wifi is like a free haircut. Ask yourself who is holding the scissors.",
  "Keep a second pot of water and a second copy of your photos. Pots break. Phones also.",
  "Your mother's name, your dog's name, your birthday: the whole street knows. Don't make them your password.",
  "Before clicking a link, read where it goes. Before boarding a bus, read where it goes. Why one and not other?",
  "A long password is better than a clever one. A whole silly sentence. Even the monkeys cannot guess.",
  "Lock the screen when you go for tea. In this town, even the goat reads over your shoulder.",
  "When someone knows your name and your order number, it does not mean he is from the company.",
  "Don't give an app everything it asks. A torch does not need your contacts. What will it light, your uncle?",
  "If you did not ask for a code and a code arrives, somebody is knocking. Change the lock.",
  "Old apps you never use are like windows you forgot to shut. Close them.",
];

const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

// what a writeup is about, in words a chaiwala would use
const TOPICS = [
  [/kernel|driver|byovd|defender|windows/i, "Windows kernel mischief"],
  [/heap|uaf|libc|pie\b|binary|pwn|fsop|srand|shell/i, "tricking a program through its own memory"],
  [/xss|csp|css|react|html|cookie|csrf|web|client side/i, "clever web page trickery"],
  [/pentest|pro ?labs|htb/i, "how one learns to break in, with permission"],
];

export function createLore(ctx) {
  const zoneName = (i) => (ctx.world.zoneSlots && ctx.world.zoneSlots[i] && ctx.world.zoneSlots[i].name) || "the old stones";

  // "about 60 steps to the north-east" (+X is east, -Z is north)
  function dir(x, z) {
    const p = ctx.focus && ctx.focus.position; if (!p) return "somewhere close";
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < 4) return "right here only";
    const c = COMPASS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
    return d < 14 ? `just there, to the ${c}` : `about ${Math.round(d / 7.5) * 10} steps to the ${c}`;
  }

  // direction phrase to the landmark whose name matches
  function place(re) {
    const slots = ctx.world.zoneSlots || [];
    const z = slots.find((s) => re.test(s.name || ""));
    return z ? dir(z.x, z.z) : "past the big gopuram, ask again there";
  }

  const shortTitle = (post) => { const t = String((post && post.title) || "a scroll").split(/[:(]/)[0].trim(); return t.length > 44 ? t.slice(0, 42).replace(/\s+\S*$/, "") + "..." : t; };
  const topic = (post) => { const s = `${(post && post.title) || ""} ${(post && post.summary) || ""}`; for (const [re, t] of TOPICS) if (re.test(s)) return t; return "something very clever"; };

  // the nearest unread writeup: who holds it, where, and what it is about
  function hint() {
    const zones = ctx.zones || [], p = ctx.focus && ctx.focus.position;
    let best = null, bd = 1e12;
    for (const z of zones) {
      if (ctx.progress.has(z.index)) continue;
      const d = p ? (z.x - p.x) ** 2 + (z.z - p.z) ** 2 : z.index;
      if (d < bd) { bd = d; best = z; }
    }
    if (!best) return "You have collected every single scroll. Even the storm has given up. What more can I tell you, professor?";
    const who = ctx.life && ctx.life.pandits && ctx.life.pandits[best.index];
    return `${who ? who.name : "A pandit"} is waiting at the ${zoneName(best.index)}, ${dir(best.x, best.z)}. His scroll is about ${topic(best.post)}.`;
  }

  function chaiStall() {
    const props = (ctx.life && ctx.life.env && ctx.life.env.props) || [];
    const s = props.find((q) => q.steam);
    return s ? dir(s.x, s.z) : "where the steam is";
  }

  function arena() {
    const a = ctx.world.arena;
    return a ? dir(a.x, a.z) : "where the drums are";
  }

  function scrolls() {
    const n = ctx.progress.count || 0, total = ctx.progress.total || 0;
    return n === 0 ? "not one scroll yet" : n >= total ? "all the scrolls" : `${n} of ${total} scrolls`;
  }

  return { dir, place, hint, chaiStall, arena, scrolls, shortTitle, topic, zoneName, tip: () => pick(TIPS), get read() { return ctx.progress.count || 0; } };
}

// ------------------------------------------------------------------------------------------------ the sky, by weather then hour
const SKY = {
  storm: ["What a storm! Even the frogs are asking for umbrellas.", "This rain! My washing has given up all hope.", "Thunder like my father-in-law clearing his throat.", "Don't stand under the tall tree, hah? Lightning has no manners."],
  drizzle: ["Nice little drizzle. Perfect weather for something fried.", "This is not rain, this is rain practising.", "Drizzle only. Still my hair has opinions about it."],
  fog: ["So much fog. I said good morning to a pillar for five minutes.", "Fog like this, the gopuram hides and only the bells know where it is.", "Walk slowly in the fog. Cows are very well camouflaged."],
  cloudy: ["Clouds are sitting there, thinking about it.", "Heavy sky. Bring the clothes in, I say."],
  dawn: ["Look at that pink sky. Worth waking up for, almost.", "Dawn only. The city is still rubbing its eyes."],
  morning: ["Fine morning! The stones are still cool under the feet.", "Good morning. Had your tiffin? Don't lie."],
  noon: ["Aiyo, this noon sun. The shade is the best temple today.", "Too hot. Even the monkeys have stopped committing crimes."],
  afternoon: ["Sleepy afternoon. In my house this is called resting the eyes.", "Afternoon light makes even my slippers look golden."],
  sunset: ["Sunset time. Soon the arati bells start.", "See the orange on the gopuram? No painter gets that right."],
  evening: ["Evening lamps are on. Best hour of the day, ask anybody.", "Good evening. The Ramlila people are tuning their drums."],
  night: ["Late you are roaming! Those white shoes are brighter than my lamp.", "Quiet night. Only frogs, and frogs are never quiet."],
  midnight: ["Midnight! Either you are very devoted or very lost.", "At this hour only ghosts, sadhus and people finishing assignments are awake."],
};
export function skyKey(clock) {
  if (!clock) return "night";
  if (clock.rain > 0.7) return "storm";
  if (clock.rain > 0.2) return "drizzle";
  if (clock.fog > 0.6) return "fog";
  if (clock.weather === "cloudy" && Math.random() < 0.5) return "cloudy";
  return clock.phase || "night";
}
export const skyLine = (clock, own) => { const k = skyKey(clock); return pick((own && own[k]) || SKY[k] || SKY.night); };
