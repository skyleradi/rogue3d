// Deterministic PRNG: a run is reproducible from its seed, so a bug reported at
// floor 7 can be replayed exactly. mulberry32 with a seed mixer.
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n) => Math.floor(next() * n);
  const range = (lo, hi) => lo + int(hi - lo + 1);
  const pick = (arr) => arr[int(arr.length)];
  const shuffle = (arr) => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(i + 1);
      const t = out[i];
      out[i] = out[j];
      out[j] = t;
    }
    return out;
  };
  const weighted = (entries) => {
    let total = 0;
    for (const e of entries) total += e.w;
    let roll = next() * total;
    for (const e of entries) {
      roll -= e.w;
      if (roll <= 0) return e.v;
    }
    return entries[entries.length - 1].v;
  };
  const pick3 = (arr) => shuffle(arr).slice(0, 3);
  return { next, int, range, pick, pick3, shuffle, weighted };
}

export function seedFromString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
