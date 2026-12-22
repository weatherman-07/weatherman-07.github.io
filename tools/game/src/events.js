// Tiny pub/sub shared by every module (ctx.events). See CONTRACT.md for the event list.
export function createEvents() {
  const map = new Map();
  return {
    on(name, fn) { (map.get(name) || map.set(name, new Set()).get(name)).add(fn); return () => map.get(name).delete(fn); },
    emit(name, data) { const s = map.get(name); if (s) for (const fn of [...s]) fn(data); },
    clear() { map.clear(); },
  };
}
