// Seeded randomness: the same map and seed always
// draw the same trees, wiggles and wobbles, on every screen and every time.

/** A 32-bit hash of a string (FNV-1a). */
export function hash(text) {
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** A seeded random number generator (mulberry32): () => [0, 1). */
export function rng(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth one-dimensional noise in [-1, 1], seeded: t => value. */
export function noise(seed) {
  const r = rng(seed);
  const table = Array.from({ length: 512 }, () => r() * 2 - 1);
  const at = (i) => table[((i % 512) + 512) % 512];
  const one = (t) => {
    const i = Math.floor(t); const f = t - i; const u = f * f * (3 - 2 * f);
    return at(i) * (1 - u) + at(i + 1) * u;
  };
  return (t) => one(t) * 0.65 + one(t * 2.3 + 17) * 0.25 + one(t * 5.1 + 3) * 0.1;
}

/** Smooth two-dimensional noise in [-1, 1], seeded: (x, y) => value. Pushing
 *  every outline by one field moves an edge two regions share the same way for
 *  both, so no gap opens between them. */
export function field(seed) {
  const r = rng(`${seed}:field`);
  const table = Array.from({ length: 1024 }, () => r() * 2 - 1);
  const at = (i, j) => table[(((i * 73856093) ^ (j * 19349663)) >>> 0) % 1024];
  const one = (x, y) => {
    const i = Math.floor(x); const j = Math.floor(y); const u = x - i; const v = y - j;
    const su = u * u * (3 - 2 * u); const sv = v * v * (3 - 2 * v);
    const top = at(i, j) * (1 - su) + at(i + 1, j) * su; const bottom = at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su;
    return top * (1 - sv) + bottom * sv;
  };
  return (x, y) => one(x, y) * 0.7 + one(x * 2.3 + 11, y * 2.3 + 5) * 0.3;
}
