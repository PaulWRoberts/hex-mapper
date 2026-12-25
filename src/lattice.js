// Fields sampled on a square lattice: how far inside a region a point lies, or
// how high the ground stands there, with the contours through any of them.
// Everything is in hex sizes from the grid's own origin, and the lattice always
// falls on the same points, so a drawing keeps still as its window moves.

const { floor, ceil, max, min, sqrt, abs, imul } = Math;

/** A number in [0, 1) that is always the same for a lattice point and `salt`. */
export function chance(i, j, salt = 0) {
  let h = imul(i, 0x27d4eb2d) ^ imul(j, 0x165667b1) ^ imul(salt + 1, 0x9e3779b1);
  h = imul(h ^ (h >>> 15), 0x85ebca6b); h = imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The lattice over a box, a point every `step`. */
export function lattice([left, top, right, bottom], step) {
  const i0 = floor(left / step); const j0 = floor(top / step);
  const nx = ceil(right / step) - i0 + 1; const ny = ceil(bottom / step) - j0 + 1; const size = nx * ny;
  const x0 = i0 * step; const y0 = j0 * step;

  /** A field: `of(x, y, k)` at every point, k its place in the array. */
  const make = (of) => {
    const a = new Float32Array(size);
    for (let j = 0, k = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1, k += 1) a[k] = of(x0 + i * step, y0 + j * step, k);
    return a;
  };
  /** The place in a field's array nearest (x, y). */
  const index = (x, y) => max(0, min(ny - 1, Math.round((y - y0) / step))) * nx + max(0, min(nx - 1, Math.round((x - x0) / step)));
  /** A field's value at (x, y). */
  const at = (a, x, y) => {
    const u = min(nx - 1.001, max(0, (x - x0) / step)); const v = min(ny - 1.001, max(0, (y - y0) / step));
    const i = floor(u); const j = floor(v); const p = u - i; const q = v - j; const k = j * nx + i;
    return (a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + nx] * (1 - p) + a[k + nx + 1] * p) * q;
  };
  /** The lattice points in a box, as [first i, last i, first j, last j]. */
  const within = (l, t, r, b) => [max(0, floor((l - x0) / step)), min(nx - 1, ceil((r - x0) / step)), max(0, floor((t - y0) / step)), min(ny - 1, ceil((b - y0) / step))];

  /** A field smoothed over `radius`, twice. */
  const blur = (a, radius, passes = 2) => {
    const n = max(1, Math.round(radius / step)); let from = a; let line = new Float32Array(max(nx, ny));
    for (let p = 0; p < passes; p += 1) for (const [len, count, di, dl] of [[nx, ny, 1, nx], [ny, nx, nx, 1]]) {
      const to = new Float32Array(size); if (line.length < len) line = new Float32Array(len);
      for (let l = 0; l < count; l += 1) {
        const o = l * dl; for (let i = 0; i < len; i += 1) line[i] = from[o + i * di];
        let sum = 0; for (let i = -n; i <= n; i += 1) sum += line[min(len - 1, max(0, i))];
        for (let i = 0; i < len; i += 1) { to[o + i * di] = sum / (2 * n + 1); sum += line[min(len - 1, i + n + 1)] - line[max(0, i - n)]; }
      }
      from = to;
    }
    return from;
  };

  // how far each point is from the nearest where `inside` is `side`, up to FAR
  const FAR = 1.6;
  const away = (inside, side) => {
    const d = new Float32Array(size); const s = step; const t = step * 1.36;
    for (let k = 0; k < size; k += 1) d[k] = inside[k] === side ? 0 : FAR;
    for (let j = 0; j < ny; j += 1) for (let i = 0, k = j * nx; i < nx; i += 1, k += 1) {
      let v = d[k]; if (!v) continue;
      if (i) v = min(v, d[k - 1] + s);
      if (j) { v = min(v, d[k - nx] + s); if (i) v = min(v, d[k - nx - 1] + t); if (i < nx - 1) v = min(v, d[k - nx + 1] + t); }
      d[k] = v;
    }
    for (let j = ny - 1; j >= 0; j -= 1) for (let i = nx - 1, k = j * nx + i; i >= 0; i -= 1, k -= 1) {
      let v = d[k]; if (!v) continue;
      if (i < nx - 1) v = min(v, d[k + 1] + s);
      if (j < ny - 1) { v = min(v, d[k + nx] + s); if (i < nx - 1) v = min(v, d[k + nx + 1] + t); if (i) v = min(v, d[k + nx - 1] + t); }
      d[k] = v;
    }
    return d;
  };
  /** How far inside a region each point lies, and below nothing how far outside:
   *  `inside` is 1 in it and 0 elsewhere, a value a point. */
  const depth = (inside, soft = 0.12) => {
    const into = away(inside, 0); const out = away(inside, 1);
    for (let k = 0; k < size; k += 1) into[k] -= out[k];
    return blur(into, soft);
  };

  // two links a crossing, kept between calls
  const links = new Int32Array(size * 4).fill(-1);
  /** The closed loops round everywhere above `level`, shut along the lattice's edge. */
  const loopsAbove = (a, level) => {
    const val = (i, j) => (i <= 0 || j <= 0 || i >= nx - 1 || j >= ny - 1 ? level - 1 : a[j * nx + i]);
    const used = [];
    const link = (p, q) => { for (const [s, t] of [[p, q], [q, p]]) { if (links[s * 2] < 0) { links[s * 2] = t; used.push(s); } else links[s * 2 + 1] = t; } };
    for (let j = 0; j < ny - 1; j += 1) for (let i = 0; i < nx - 1; i += 1) {
      const k = j * nx + i; const edge = !i || !j || i === nx - 2 || j === ny - 2;
      const c = edge ? (val(i, j) > level) | ((val(i + 1, j) > level) << 1) | ((val(i + 1, j + 1) > level) << 2) | ((val(i, j + 1) > level) << 3)
        : (a[k] > level) | ((a[k + 1] > level) << 1) | ((a[k + nx + 1] > level) << 2) | ((a[k + nx] > level) << 3);
      if (!c || c === 15) continue;
      const T = k * 2; const B = (k + nx) * 2; const L = k * 2 + 1; const Q = k * 2 + 3;
      if (c === 1 || c === 14) link(L, T); else if (c === 2 || c === 13) link(T, Q); else if (c === 3 || c === 12) link(L, Q);
      else if (c === 4 || c === 11) link(Q, B); else if (c === 6 || c === 9) link(T, B); else if (c === 7 || c === 8) link(L, B);
      else if (c === 5) { link(L, T); link(Q, B); } else { link(T, Q); link(L, B); }
    }
    const point = (e) => {
      const k = e >> 1; const i = k % nx; const j = (k - i) / nx; const p = val(i, j); const q = e & 1 ? val(i, j + 1) : val(i + 1, j); const t = (level - p) / (q - p || 1);
      return e & 1 ? [x0 + i * step, y0 + (j + t) * step] : [x0 + (i + t) * step, y0 + j * step];
    };
    const found = [];
    for (const start of used) {
      if (links[start * 2] < 0) continue;
      const loop = []; let from = -1; let e = start;
      do {
        loop.push(point(e)); const next = links[e * 2] !== from ? links[e * 2] : links[e * 2 + 1];
        links[e * 2] = -1; links[e * 2 + 1] = -1; from = e; e = next;
      } while (e >= 0 && e !== start && links[e * 2] >= 0);
      if (loop.length > 4) found.push(loop);
    }
    return found;
  };

  /**
   * Where a pen would set short strokes along a field's contours: `each(x, y,
   * dx, dy, l, i, j)` a stroke, (dx, dy) the contour's direction there, `l` the
   * level's place in `levels` and (i, j) the lattice point it belongs to. A
   * contour steps from square to square, so every other square spaces them evenly.
   */
  const strokes = (a, levels, each) => {
    const low = levels[0]; const high = levels.at(-1);
    for (let j = 0; j < ny - 1; j += 1) for (let i = (i0 + j0 + j) & 1; i < nx - 1; i += 2) {
      const k = j * nx + i; const p = a[k]; const q = a[k + 1]; const r = a[k + nx]; const s = a[k + nx + 1];
      const least = min(p, q, r, s); const most = max(p, q, r, s); if (most <= low || least > high || most === least) continue;
      for (let l = 0; l < levels.length; l += 1) {
        const level = levels[l]; if (least > level || most <= level) continue;
        const gx = (q + s - p - r) / 2; const gy = (r + s - p - q) / 2; const g = gx * gx + gy * gy; if (g < 1e-9) continue;
        const t = max(-0.7, min(0.7, (level - (p + q + r + s) / 4) / sqrt(g))) / sqrt(g); const len = sqrt(g);
        each(x0 + (i + 0.5 + gx * t) * step, y0 + (j + 0.5 + gy * t) * step, -gy / len, gx / len, l, i + i0, j + j0);
      }
    }
  };
  /** Which way a field rises at (x, y): [x, y, how steeply]. */
  const slope = (a, x, y, by = step) => {
    const gx = at(a, x + by, y) - at(a, x - by, y); const gy = at(a, x, y + by) - at(a, x, y - by); const l = sqrt(gx * gx + gy * gy) || 1;
    return [gx / l, gy / l, l / (2 * by)];
  };
  return { step, i0, j0, nx, ny, size, x0, y0, make, index, at, within, blur, depth, loopsAbove, strokes, slope };
}

/** A loop without the points that lie within `off` of the line past them. */
export function plain(loop, off) {
  const out = [loop[0]];
  for (let i = 1; i < loop.length - 1; i += 1) {
    const [ax, ay] = out[out.length - 1]; const [x, y] = loop[i]; const [bx, by] = loop[i + 1]; const dx = bx - ax; const dy = by - ay;
    if (abs((x - ax) * dy - (y - ay) * dx) > off * (sqrt(dx * dx + dy * dy) || 1) || dx * dx + dy * dy > 400 * off * off) out.push(loop[i]);
  }
  out.push(loop[loop.length - 1]);
  return out;
}
