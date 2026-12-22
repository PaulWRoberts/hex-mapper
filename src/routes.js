// Rivers, roads and tracks: a route is the run of
// hexes the mapper drew it through, and its line is made from them. The
// line passes through every hex's centre and meanders only between them
// (the wiggle is zero at each centre), so two routes through one hex meet
// at the same point: a junction, whichever order they were drawn in. The
// styles draw every casing first and every fill after, so crossings and
// joins read as one network rather than lines laid over each other.

import { noise } from './random.js';

/** A Catmull-Rom point between p1 and p2 at t. */
function spline(p0, p1, p2, p3, t) {
  const t2 = t * t; const t3 = t2 * t;
  return [0, 1].map((i) => 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2
    + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}

/**
 * The line through `centres` ([[x, y], …], one per hex), as points: smooth
 * through each centre, meandering by up to `amp` between them with
 * `wiggles` bends a hex, seeded by `seed`.
 */
export function routeLine(centres, { amp = 0, wiggles = 1.5, seed = 'route', steps = 14 } = {}) {
  if (centres.length < 2) return centres.slice();
  const wave = noise(seed);
  const out = [];
  const n = centres.length;
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = centres[Math.max(0, i - 1)]; const p1 = centres[i];
    const p2 = centres[i + 1]; const p3 = centres[Math.min(n - 1, i + 2)];
    for (let j = 0; j < steps; j += 1) {
      const t = j / steps;
      const [x, y] = spline(p0, p1, p2, p3, t);
      const [ax, ay] = spline(p0, p1, p2, p3, Math.max(0, t - 0.02));
      const [bx, by] = spline(p0, p1, p2, p3, Math.min(1, t + 0.02));
      let nx = -(by - ay); let ny = bx - ax;
      const len = Math.hypot(nx, ny) || 1;
      nx /= len; ny /= len;
      const d = amp * Math.sin(Math.PI * t) * wave((i + t) * wiggles);
      out.push([x + nx * d, y + ny * d]);
    }
  }
  out.push(centres[n - 1]);
  return out;
}

/**
 * Where routes of one kind meet: the hexes two or more of them pass
 * through or end in, as {hex label: count}. `routes` are [{hexes: [label, …]}].
 */
export function junctions(routes) {
  const count = new Map();
  for (const route of routes) {
    for (const hex of new Set(route.hexes)) count.set(hex, (count.get(hex) ?? 0) + 1);
  }
  return Object.fromEntries([...count].filter(([, n]) => n > 1));
}
