// The world's own clock and weather (ctx.clock). Owned by the integrator. Pure state: it never touches the scene.
// Atmosphere reads it to light and colour everything, audio reads it for ambience, ui shows it and edits it.
const LS = "weather-clock";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// A named time of day: `hour` is where the "jump to" buttons land; `from` is where the phase starts on the clock.
export const PRESETS = [
  { id: "midnight", label: "Midnight", hour: 0, from: 23 },
  { id: "dawn", label: "Dawn", hour: 5.75, from: 4.75 },
  { id: "morning", label: "Morning", hour: 8.5, from: 7 },
  { id: "noon", label: "Noon", hour: 12.5, from: 11 },
  { id: "afternoon", label: "Afternoon", hour: 15.5, from: 14 },
  { id: "sunset", label: "Sunset", hour: 17.85, from: 17 },
  { id: "evening", label: "Evening", hour: 19.5, from: 18.75 },
  { id: "night", label: "Night", hour: 21.75, from: 20.5 },
];
export const WEATHERS = [
  { id: "clear", label: "Clear" }, { id: "cloudy", label: "Cloudy" }, { id: "drizzle", label: "Drizzle" },
  { id: "storm", label: "Storm" }, { id: "fog", label: "Fog" },
];
// Continuous weather parameters (all 0..1) that each discrete weather eases towards.
const TARGET = {
  clear: { rain: 0, cloud: 0.12, fog: 0.06, lightning: 0, wind: 0.15 },
  cloudy: { rain: 0, cloud: 0.7, fog: 0.15, lightning: 0, wind: 0.35 },
  drizzle: { rain: 0.45, cloud: 0.85, fog: 0.25, lightning: 0, wind: 0.3 },
  storm: { rain: 1, cloud: 1, fog: 0.3, lightning: 1, wind: 0.9 },
  fog: { rain: 0, cloud: 0.5, fog: 1, lightning: 0, wind: 0.1 },
};
export const phaseAt = (h) => { h = ((h % 24) + 24) % 24; if (h < 4.75 || h >= 23) return PRESETS[0]; let best = PRESETS[1]; for (const p of PRESETS) if (p.id !== "midnight" && h >= p.from) best = p; return best; };

export function createClock(ctx) {
  const { THREE } = ctx;
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(LS) || "{}") || {}; } catch (e) {}
  const first = typeof saved.hour !== "number";
  const c = {
    hour: first ? 22.5 : clamp(saved.hour, 0, 24) % 24, day: 0,
    mode: saved.mode === "fixed" ? "fixed" : "cycle",              // "cycle" = time flows, "fixed" = frozen at `hour`
    cycleMinutes: [3, 6, 12, 24, 48].includes(saved.cycleMinutes) ? saved.cycleMinutes : 12,   // real minutes per 24 h
    weatherMode: saved.weatherMode && (saved.weatherMode === "auto" || TARGET[saved.weatherMode]) ? saved.weatherMode : "auto",
    weather: first ? "storm" : (TARGET[saved.weather] ? saved.weather : "clear"),   // the discrete weather currently aimed at
    rain: 0, cloud: 0, fog: 0, lightning: 0, wind: 0,                 // smoothed, what the renderers should use
    sunDir: new THREE.Vector3(), moonDir: new THREE.Vector3(),        // unit vectors from the scene towards the bodies (+X east, -Z north)
    sunElev: 0, daylight: 0, twilight: 0, night: 1, lampLevel: 1, overcast: 0,
    phase: "night", phaseLabel: "Night", timeString: "22:30", lapsing: false, fast: false,   // fast = hold-to-fast-forward (F)
  };
  Object.assign(c, { rain: TARGET[c.weather].rain, cloud: TARGET[c.weather].cloud, fog: TARGET[c.weather].fog, lightning: TARGET[c.weather].lightning, wind: TARGET[c.weather].wind });
  let weatherTimer = 120 + Math.random() * 80, lapse = null, hold = 0, saveT = 0, lastPhase = "";

  const derive = () => {
    const th = (2 * Math.PI * (c.hour - 6)) / 24, e = Math.sin(th);
    c.sunElev = e;
    c.sunDir.set(Math.cos(th) * 0.92, e, -0.38).normalize();
    c.moonDir.set(-Math.cos(th) * 0.92 + 0.15, -e, 0.38).normalize();
    c.daylight = smooth(-0.1, 0.22, e);
    c.twilight = Math.exp(-((e / 0.17) ** 2)) * (1 - 0.6 * c.rain);
    c.night = 1 - smooth(-0.2, 0.0, e);
    c.overcast = clamp(c.cloud * 0.8 + c.rain * 0.4 + c.fog * 0.2, 0, 1);
    c.lampLevel = clamp(1 - smooth(-0.02, 0.3, e) + 0.45 * c.overcast * c.daylight, 0, 1);
    const hh = Math.floor(c.hour), mm = Math.floor((c.hour - hh) * 60);
    c.timeString = String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
    const p = phaseAt(c.hour); c.phase = p.id; c.phaseLabel = p.label;
  };
  const save = () => { try { localStorage.setItem(LS, JSON.stringify({ hour: +c.hour.toFixed(3), mode: c.mode, cycleMinutes: c.cycleMinutes, weatherMode: c.weatherMode, weather: c.weather })); } catch (e) {} };
  const pickWeather = () => {
    const w = { clear: 1, cloudy: 1, drizzle: 0.7, storm: 0.5, fog: 0.4 }, day = c.daylight, h = c.hour;
    if (c.night > 0.6) { w.storm *= 1.8; w.drizzle *= 1.3; w.clear *= 0.7; }
    if (day > 0.6) { w.clear *= 2; w.storm *= 0.5; }
    if (h > 4.5 && h < 7.5) w.fog *= 3;
    w[c.weather] = 0;
    let sum = 0; for (const k in w) sum += w[k];
    let r = Math.random() * sum; for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return "clear";
  };
  const setWeatherTarget = (id) => { if (c.weather !== id) { c.weather = id; ctx.events.emit("clock:weather", { type: id }); } };

  Object.assign(c, {
    PRESETS, WEATHERS,
    setHour(h, instant = true) {
      const target = ((h % 24) + 24) % 24;
      if (instant) { c.hour = target; lapse = null; c.lapsing = false; }
      else c.timeLapseTo(target, 5);
      derive(); ctx.events.emit("clock:set", { hour: c.hour }); save();
    },
    setPreset(id, lapseSeconds = 0) { const p = PRESETS.find((x) => x.id === id); if (!p) return; lapseSeconds > 0 ? c.timeLapseTo(p.hour, lapseSeconds) : c.setHour(p.hour); },
    setMode(m) { c.mode = m === "fixed" ? "fixed" : "cycle"; save(); ctx.events.emit("clock:set", { mode: c.mode }); },
    setCycleMinutes(m) { if ([3, 6, 12, 24, 48].includes(m)) { c.cycleMinutes = m; save(); } },
    setWeather(id) {                                                   // "auto" or one of WEATHERS
      c.weatherMode = id === "auto" || TARGET[id] ? id : "auto"; hold = 0;
      if (c.weatherMode !== "auto") setWeatherTarget(c.weatherMode); else weatherTimer = 4;
      save();
    },
    // Fast-forward (never backwards) to `hour` over `seconds`: a time-lapse. Used for the finale.
    timeLapseTo(hour, seconds) {
      let to = ((hour % 24) + 24) % 24; if (to <= c.hour) to += 24;
      lapse = { from: c.hour, to, t: 0, dur: Math.max(0.5, seconds) }; c.lapsing = true;
    },
    // All writeups found: the weather clears for a while and the clock races to sunrise.
    celebrate() { c.timeLapseTo(6.15, 14); setWeatherTarget("clear"); hold = 150; },
    update(dt) {
      if (lapse) {
        lapse.t += dt; const k = clamp(lapse.t / lapse.dur, 0, 1), e = k * k * (3 - 2 * k);
        const h = lapse.from + (lapse.to - lapse.from) * e;
        if (h >= 24 && !lapse.wrapped) { lapse.wrapped = true; c.day++; }   // crossed midnight
        c.hour = ((h % 24) + 24) % 24;
        if (k >= 1) { lapse = null; save(); }
      } else if (c.fast) {                                            // hold F: a whole day in about 20 s, even if time is frozen
        c.hour += dt * 1.2;
        if (c.hour >= 24) { c.hour -= 24; c.day++; }
      } else if (c.mode === "cycle") {
        c.hour += (dt * 24) / (c.cycleMinutes * 60);
        if (c.hour >= 24) { c.hour -= 24; c.day++; }
      }
      c.lapsing = !!lapse || c.fast;                                  // the HUD/audio treat both as a time-lapse
      // weather: pick the next discrete state now and then, ease the continuous values towards it
      if (hold > 0) hold -= dt;
      else if (c.weatherMode === "auto" && (weatherTimer -= dt) <= 0) { setWeatherTarget(pickWeather()); weatherTimer = 100 + Math.random() * 120; }
      else if (c.weatherMode !== "auto") setWeatherTarget(c.weatherMode);
      const T = TARGET[c.weather], k = 1 - Math.exp(-dt / 6);
      for (const key of ["rain", "cloud", "fog", "lightning", "wind"]) c[key] += (T[key] - c[key]) * k;
      derive();
      if (c.phase !== lastPhase) { if (lastPhase) ctx.events.emit("clock:phase", { phase: c.phase, label: c.phaseLabel, hour: c.hour }); lastPhase = c.phase; }
      if ((saveT += dt) > 5) { saveT = 0; save(); }
    },
    dispose() { save(); },
  });
  derive(); lastPhase = c.phase;
  return c;
}
