// Which writeup zones the player has visited (saved in localStorage).
const KEY = "weather-zones";
export function createProgress(posts) {
  const slugs = posts.map((p) => p.slug), visited = new Set();
  try { JSON.parse(localStorage.getItem(KEY) || "[]").forEach((s) => { const i = slugs.indexOf(s); if (i >= 0) visited.add(i); }); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...visited].map((i) => slugs[i]))); } catch (e) {} };
  return {
    visited, total: posts.length,
    has: (i) => visited.has(i),
    mark(i) { if (visited.has(i)) return false; visited.add(i); save(); return true; },   // true the first time
    get count() { return visited.size; },
    get done() { return posts.length > 0 && visited.size >= posts.length; },
    reset() { visited.clear(); save(); },
  };
}
