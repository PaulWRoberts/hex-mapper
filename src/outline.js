// Outlines: the edge round a run of hexes (a wood, a
// lake, a patch of fields) as closed loops, smoothed and given a hand-drawn
// wobble. Points are [x, y] in whatever units the corners are given in.

const key = ([x, y]) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;

/**
 * The boundary loops of the union of polygons (each hex's corners): every
 * edge two of them share is inside, the rest is the outline. Answers
 * [[point, …], …], one loop per outline (holes included).
 */
export function loops(polygons) {
  const edges = new Map();
  const points = new Map();
  for (const poly of polygons) {
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i]; const b = poly[(i + 1) % poly.length];
      const ka = key(a); const kb = key(b);
      points.set(ka, a); points.set(kb, b);
      const back = `${kb}>${ka}`;
      if (edges.has(back)) edges.delete(back); else edges.set(`${ka}>${kb}`, [ka, kb]);
    }
  }
  const next = new Map();
  for (const [ka, kb] of edges.values()) {
    if (!next.has(ka)) next.set(ka, []);
    next.get(ka).push(kb);
  }
  const out = [];
  while (next.size) {
    const start = next.keys().next().value;
    const loop = [points.get(start)];
    let at = start;
    for (let guard = 0; guard < 100000; guard += 1) {
      const list = next.get(at);
      if (!list) break;
      const to = list.pop();
      if (!list.length) next.delete(at);
      if (to === start) break;
      loop.push(points.get(to));
      at = to;
    }
    if (loop.length > 2) out.push(loop);
  }
  return out;
}

/** The loop with a point every `step` (or closer) along it. */
export function resample(loop, step) {
  const out = [];
  for (let i = 0; i < loop.length; i += 1) {
    const a = loop[i]; const b = loop[(i + 1) % loop.length];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j < n; j += 1) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  return out;
}

/** Corner cutting (Chaikin): a closed loop, rounder each pass. */
export function smooth(loop, passes = 3) {
  let pts = loop;
  for (let p = 0; p < passes; p += 1) {
    const out = [];
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i]; const b = pts[(i + 1) % pts.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = out;
  }
  return pts;
}

/** Each point pushed along the loop's normal by `wave(i * freq) * amp`. */
export function wobble(loop, amp, freq, wave) {
  const n = loop.length;
  return loop.map(([x, y], i) => {
    const a = loop[(i - 1 + n) % n]; const b = loop[(i + 1) % n];
    let nx = -(b[1] - a[1]); let ny = b[0] - a[0];
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;
    const d = wave(i * freq) * amp;
    return [x + nx * d, y + ny * d];
  });
}

/** An SVG path's d for closed loops. */
export function closed(loopsList) {
  return loopsList.map((l) => `M${l.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`).join('');
}

/** An SVG path's d for an open line. */
export function open(points) {
  return `M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}`;
}

/** A loop pulled in by `d` towards the middle of what it bounds: an outer
 *  edge shrinks and a hole's grows (loops wind the two ways round). */
export function inset(loop, d) {
  const n = loop.length;
  return loop.map(([x, y], i) => {
    const a = loop[(i - 1 + n) % n]; const b = loop[(i + 1) % n];
    let nx = -(b[1] - a[1]); let ny = b[0] - a[0];
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;
    return [x + nx * d, y + ny * d];
  });
}
