// Ink and Parchment: a hex map drawn by hand with a black brush pen on stained
// paper, in our own game-neutral style. No ground has a colour: woods are
// packed crowns, hills long humps hatched on their left, mountains tall
// stones in heavy shadow. A shore is one thick line with thin ones trailing
// it in the water, a river two banks that open into the sea, and the grid is
// red dashes that show through the ink.
//
// Each kind of stamp is drawn a few ways once (a group in the defs) and used many times, so a big wood stays a small picture. Stamps are
// drawn in units of a hex's size, their foot at 0, 0, light from the right.

import { inLake, lakePath, standing as standsAt } from '../fine.js';
import { label as labelOf, neighbours as around } from '../grid.js';
import { closed, inset, resample, smooth } from '../outline.js';
import { field, hash, rng } from '../random.js';
import { cull, gridAndNumbers, lines, marks, network } from './common.js';

// the same parchment as the dungeon-mapper's style of this name: a tan sheet,
// what is mapped pale on it, and water between the two
const SHEET = '#d4b688';
const PAPER = '#f3e6cb';
const WATER = '#e2cca4';
const INK = '#120e0a';
const RED = '#9c1812';
const NUMBER = '#7d0f0b';
const f = (n) => n.toFixed(1);

/* ---- the pen -------------------------------------------------------- */

/** A smooth line through `points`, `n` steps between each. */
function flow(points, n = 6) {
  const out = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[Math.max(0, i - 1)]; const b = points[i]; const c = points[i + 1]; const d = points[Math.min(points.length - 1, i + 2)];
    for (let j = 0; j < n; j += 1) {
      const t = j / n;
      out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  return [...out, points[points.length - 1]];
}

/** A brush's stroke along `points` as an outline, `width(t)` wide from t 0 to 1. */
function brush(points, width) {
  const n = points.length;
  const left = []; const right = [];
  points.forEach(([x, y], i) => {
    const a = points[Math.max(0, i - 1)]; const b = points[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = width(i / Math.max(1, n - 1)) / 2;
    const nx = (-(b[1] - a[1]) / len) * w; const ny = ((b[0] - a[0]) / len) * w;
    left.push([x + nx, y + ny]); right.push([x - nx, y - ny]);
  });
  return [...left, ...right.reverse()];
}

// a pen's pressure: thin at both ends, `w` in the middle
const press = (w, ends = 0.35) => (t) => w * (ends + (1 - ends) * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.6);

/** One stamp's drawing: paper laid down, ink filled and lines ruled. */
function pen(R) {
  const n = (v) => String(Math.round(v * R * 100) / 100);
  const path = (points, end = '') => `M${points.map(([x, y]) => `${n(x)},${n(y)}`).join('L')}${end}`;
  const out = []; let ink = ''; const ruled = new Map();
  const flush = () => {
    if (ink) out.push(`<path d="${ink}" fill="${INK}"/>`);
    for (const [w, d] of ruled) out.push(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"/>`);
    ink = ''; ruled.clear();
  };
  const self = {
    /** Bare paper, so a stamp hides what stands behind it. */
    paper(points) { flush(); out.push(`<path d="${path(points, 'Z')}" fill="${PAPER}"/>`); return self; },
    /** Solid ink. Every shape is wound one way, so overlapping ones never cancel. */
    fill(points) {
      const area = points.reduce((sum, [x, y], i) => { const [a, b] = points[(i + 1) % points.length]; return sum + x * b - a * y; }, 0);
      ink += path(area < 0 ? [...points].reverse() : points, 'Z');
      return self;
    },
    line(points, w = 0.022) { ruled.set(w, (ruled.get(w) ?? '') + path(points)); return self; },
    dot(x, y, w = 0.028) { return self.line([[x, y], [x + 0.004, y]], w); },
    stroke(points, w, ends) { return self.fill(brush(points, press(w, ends))); },
    done() { flush(); return out.join(''); },
  };
  return self;
}

/* ---- the stamps ------------------------------------------------------ */

const jig = (r, amt) => (r() - 0.5) * 2 * amt;

// a lumpy closed outline round (x, y), its lobes uneven: a crown, a pool, a puff of smoke
function lump(r, x, y, rx, ry, lobes, depth = 0.11) {
  const share = Array.from({ length: lobes }, () => 0.6 + r() * 0.9); const whole = share.reduce((a, b) => a + b, 0);
  const reach = share.map(() => 0.9 + r() * 0.2);
  const out = [];
  let a = r() * Math.PI * 2;
  share.forEach((part, i) => {
    const span = (part / whole) * Math.PI * 2;
    for (let j = 0; j < 5; j += 1) {
      const t = j / 5; const k = (reach[i] * (1 - t) + reach[(i + 1) % lobes] * t) * (1 - depth + depth * 1.7 * Math.sin(Math.PI * t) ** 0.6);
      out.push([x + Math.cos(a + span * t) * rx * k, y + Math.sin(a + span * t) * ry * k]);
    }
    a += span;
  });
  return out;
}
const loop = (points) => [...points, points[0]];

// strokes slanting like a "/", up to the right, from (x, y)
const slant = (p, x, y, len, w) => p.stroke([[x, y], [x + len * 0.28, y - len * 0.55], [x + len * 0.5, y - len]], w, 0.3);

const STAMPS = {
  // a broadleaf tree: a lumpy crown, dotted, on a peg of a trunk
  tree(p, r) {
    const w = 0.145 + r() * 0.025; const h = w * (0.95 + r() * 0.2); const y = -0.055 - h;
    p.line([[jig(r, 0.01), y + h * 0.8], [jig(r, 0.015), 0]], 0.036);
    const crown = lump(r, 0, y, w, h, 6 + Math.floor(r() * 3));
    p.paper(crown).line(loop(crown), 0.034);
    for (let i = 0, a = r() * 6; i < 6; i += 1, a += 2.4) p.dot(Math.cos(a) * w * (0.2 + i * 0.09), y + Math.sin(a) * h * (0.2 + i * 0.09), 0.024);
    const a = 2 + r() * 1.6;                         // a fold in the leaves
    p.line(flow([[Math.cos(a) * w * 0.92, y + Math.sin(a) * h * 0.92], [Math.cos(a) * w * 0.55, y + Math.sin(a) * h * 0.7], [Math.cos(a + 0.5) * w * 0.45, y + Math.sin(a + 0.5) * h * 0.45]], 3), 0.02);
  },
  // a pine: a narrow spire, its right side hatched
  pine(p, r) {
    const w = 0.085 + r() * 0.02; const h = 0.36 + r() * 0.12; const b = -0.045; const lean = jig(r, 0.015);
    const side = (k) => [[lean, b - h], [k * w * 0.42, b - h * 0.55], [k * w * 0.62, b - h * 0.3], [k * w, b + 0.005]];
    p.line([[0, b], [0, 0.01]], 0.034);
    const edge = [...side(-1).reverse(), ...side(1).slice(1)];
    p.paper(edge).line(loop([...edge, [0, b + 0.022]]), 0.024);
    for (let i = 1; i < 8; i += 1) {
      const t = i / 8; const y = b - h * (1 - t);
      p.line([[w * t * (0.75 + r() * 0.1), y + 0.015], [-w * t * (0.1 + r() * 0.35), y + 0.05 * t + 0.01]], 0.017);
    }
  },
  // a hill: a long hump running out to the right, hatched under its left
  hill(p, r) {
    const w = 0.37 + r() * 0.09; const h = 0.19 + r() * 0.07; const top = jig(r, 0.06) - 0.04;
    const edge = flow([[-w, 0], [-w * 0.62, -h * 0.5], [top - w * 0.18, -h * 0.97], [top + w * 0.14, -h * 0.96], [w * 0.5, -h * 0.48], [w * 0.85, -h * 0.12], [w * 1.3, 0.005]], 5);
    p.paper([...edge, [w * 0.6, 0.03], [-w * 0.6, 0.03]]);
    p.fill(brush(edge, press(0.048, 0.3)));
    // the shadow: strokes along the slope, row under row, solid at the foot
    const slope = (x) => { const i = Math.max(1, edge.findIndex(([ex]) => ex > x)); const [a, b] = [edge[i - 1], edge[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
    p.fill([[-w * 0.92, 0.012], [-w * 0.62, slope(-w * 0.62) + 0.012], [-w * 0.3, -h * 0.26], [-w * 0.42, 0.012]]);
    for (let k = 0; k < 4; k += 1) {
      for (let x = -w * 0.55 + k * 0.03; x < top + w * (0.3 - k * 0.16); x += 0.05) {
        const y = slope(x) + 0.024 + k * 0.036; const len = 0.085 + r() * 0.05;
        if (y < -0.015) p.stroke([[x + jig(r, 0.01), y], [x - len * 0.5, y + len * 0.36], [x - len, Math.min(0.015, y + len * 0.62)]], 0.03 - k * 0.003, 0.3);
      }
    }
    let x = -w * 0.5;                                // the ground's broken line
    while (x < w * 0.75) { const len = r() < 0.5 ? 0.004 : 0.03 + r() * 0.05; p.line([[x, 0.012 + jig(r, 0.006)], [x + len, 0.012]], 0.02); x += len + 0.045; }
  },
  // a mountain: a tall blunt stone, its left side black with hatching
  peak(p, r) {
    const w = 0.31 + r() * 0.08; const h = 0.44 + r() * 0.24; const top = jig(r, 0.09);
    const left = flow([[-w * 1.05, 0], [-w * (0.8 + r() * 0.1), -h * 0.36], [top - w * (0.46 + r() * 0.1), -h * 0.78], [top - w * 0.16, -h * 0.98]], 6);
    const right = flow([[top - w * 0.16, -h * 0.98], [top + w * 0.2, -h * 0.97], [top + w * (0.48 + r() * 0.1), -h * 0.74], [w * (0.74 + r() * 0.12), -h * 0.4], [w * 1.1, 0]], 5);
    const ridge = flow([[top + 0.01, -h * 0.94], [top + w * 0.12, -h * 0.72], [top - w * 0.1, -h * 0.5], [w * 0.08, -h * 0.26], [-w * 0.1, 0]], 5);
    p.paper([...left, ...right]);
    // black hard against the left edge, breaking into strokes that slant up the slope
    const rag = [];
    for (let i = left.length - 4; i >= 0; i -= 1) {
      const [x, y] = left[i]; const deep = w * (0.12 + 0.34 * (1 - i / left.length));
      rag.push([x + deep * (0.9 + r() * 0.9), y - 0.03 - r() * 0.04], [x + deep * (0.35 + r() * 0.35), y + 0.012]);
    }
    p.fill([...left.slice(0, -3), ...rag]);
    for (let i = 0; i < 12; i += 1) {
      const t = r() * 0.8; slant(p, -w * (0.6 - t * 0.5) + r() * w * 0.42, -h * 0.04 - h * 0.7 * t, 0.08 + r() * 0.1, 0.021);
    }
    p.fill(brush(left, press(0.05, 0.5))).fill(brush(right, press(0.046, 0.5)));
    p.line(ridge.slice(0, 9 + Math.floor(r() * 6)), 0.02);
    for (let i = 0; i < 5; i += 1) { const t = 0.2 + r() * 0.65; p.dot(top * (1 - t) + w * (0.12 + r() * 0.55) * t + 0.02, -h * (1 - t), i ? 0.024 : 0.036); }
  },
  // broken ground: a split outcrop of angular rock, its left faces black
  crag(p, r) {
    const w = 0.2 + r() * 0.07; const h = 0.17 + r() * 0.13;
    for (const [x, k, wide] of [[w * 0.55, 0.62, 0.5], [-w * 0.35, 1, 0.62]]) {
      const half = w * wide; const lean = jig(r, half * 0.3);
      const edge = [[x - half, 0], [x - half * 0.86, -h * k * 0.55], [x - half * 0.45 + lean, -h * k * (0.86 + r() * 0.1)], [x + half * 0.1 + lean, -h * k], [x + half * 0.5, -h * k * (0.68 + r() * 0.16)], [x + half * 0.66, -h * k * 0.34], [x + half * 1.05, 0]];
      const fold = [[x - half * 0.05 + lean, -h * k * 0.72], [x - half * 0.3, -h * k * 0.4], [x - half * 0.12, 0]];
      p.paper(edge).fill([edge[0], edge[1], edge[2], ...fold]);
      p.fill(brush(edge, press(0.036, 0.6)));
      p.line([edge[3], fold[0]], 0.02);
      p.line([[x + half * 0.2, -h * k * 0.62], [x + half * 0.12, -h * k * 0.3], [x + half * 0.3, -h * k * 0.1]], 0.018);
      p.stroke([[x + half * 0.15, 0], [x + half * 0.22, -h * k * 0.24]], 0.02).stroke([[x + half * 0.5, 0], [x + half * 0.5, -h * k * 0.18]], 0.02);
    }
    for (let i = 0; i < 5; i += 1) p.dot(w * (0.2 + r() * 1.1) * (i % 2 ? 1 : -1), 0.03 + r() * 0.03, 0.028);
  },
  // a volcano: one broad cone, a black throat, and smoke rising in rings
  volcano(p, r) {
    const w = 0.66; const h = 0.78;
    const left = flow([[-w, 0], [-w * 0.55, -h * 0.4], [-0.17, -h]], 8); const right = flow([[0.17, -h], [w * 0.5, -h * 0.42], [w, 0]], 8);
    for (const [x, y, s] of [[0.2, -0.46, 0.075], [0.1, -0.36, 0.11], [-0.02, -0.2, 0.115], [0.05, -0.08, 0.1]]) {
      const puff = lump(r, x, -h + y, s, s * 0.85, 6, 0.1);
      p.paper(puff).line(loop(puff), 0.024).dot(x - 0.02, -h + y, 0.02).dot(x + 0.03, -h + y + 0.02, 0.02);
    }
    p.paper([...left, ...right]);
    p.fill([[-0.17, -h], [-0.08, -h - 0.04], [0.08, -h - 0.035], [0.17, -h], [0.07, -h + 0.045], [-0.08, -h + 0.05]]);
    for (let i = 0; i < 26; i += 1) { const t = r(); slant(p, -w + t * w * 0.72 + r() * 0.36 * (1 - t * 0.7), -h * t * 0.85, 0.1 + r() * 0.12, 0.028); }
    for (const [x, k] of [[-0.05, 0.5], [0.06, 0.72], [0.13, 0.4]]) p.line(flow([[x, -h + 0.06], [x * 1.6 + 0.03, -h * (1 - k * 0.5)], [x * 2 - 0.02, -h * (1 - k)]], 4), 0.026);
    for (let i = 0; i < 9; i += 1) { const t = 0.35 + r() * 0.6; p.dot(w * t * (0.25 + r() * 0.55), -h * (1 - t), 0.026); }
    p.fill(brush(left, press(0.058, 0.5))).fill(brush(right, press(0.05, 0.5)));
  },
  // a tuft of grass: a few blades and a dot or two
  tuft(p, r) {
    const n = 2 + Math.floor(r() * 3);
    for (let i = 0; i < n; i += 1) { const x = (i - n / 2) * 0.034; p.stroke([[x, 0], [x + 0.006, -0.05], [x + (i - n / 2) * 0.014, -0.08 - r() * 0.06]], 0.024, 0.4); }
    p.dot(0.08, 0, 0.022).dot(0.12, 0.003, 0.02);
  },
  // the marsh's tall reed: a ragged head over a splay of leaves
  reed(p, r) {
    const h = 0.26 + r() * 0.1; const lean = jig(r, 0.05);
    p.line([[0, 0], [lean * 0.5, -h * 0.5], ...Array.from({ length: 7 }, (_, i) => [lean * (0.55 + i * 0.075) + (i % 2 ? 0.014 : -0.014), -h * (0.55 + i * 0.075)])], 0.021);
    for (const [dx, k] of [[-0.09, 0.09], [-0.045, 0.14], [0.05, 0.13], [0.09, 0.07]]) p.stroke([[dx * 0.2, 0], [dx * 0.6, -k * 0.7], [dx, -k]], 0.022, 0.4);
  },
  // standing water: short level strokes
  still(p, r) {
    p.line([[-0.16, 0], [-0.02, jig(r, 0.006)]], 0.021).line([[0.05, 0.004], [0.15 + r() * 0.05, 0]], 0.021);
    p.line([[-0.06, 0.05], [0.07 + r() * 0.05, 0.05]], 0.018);
  },
  // a bog's black pool, its far side bitten by the bank
  pool(p, r) {
    const edge = lump(r, 0, 0, 0.17 + r() * 0.03, 0.06, 6, 0.1);
    p.fill(edge);
    p.line([[-0.24, 0.05], [-0.12, 0.075]], 0.02).line([[0.02, 0.09], [0.2, 0.08]], 0.02);
  },
  // a mushroom: a dotted cap on a stalk
  mushroom(p, r) {
    const w = 0.12 + r() * 0.05; const h = 0.15 + r() * 0.08;
    const stalk = [[-0.032, -h], [-0.036, 0], [0.036, 0], [0.028, -h]];
    p.paper(stalk).line(stalk, 0.024);
    const cap = flow([[-w, -h], [-w * 0.72, -h - w * 0.72], [0, -h - w * 1.05], [w * 0.72, -h - w * 0.7], [w, -h]], 4);
    p.paper(cap).line([...cap, [0, -h + 0.028], cap[0]], 0.03);
    p.dot(-w * 0.4, -h - w * 0.4, 0.034).dot(w * 0.12, -h - w * 0.68, 0.036).dot(w * 0.48, -h - w * 0.28, 0.03).dot(0, -h - w * 0.2, 0.022);
  },
  // a bare thorn: a black twisted trunk bristling with spines
  thorn(p, r) {
    const h = 0.3 + r() * 0.08; const lean = jig(r, 0.06);
    const bough = (from, to, w) => {
      const mid = [(from[0] + to[0]) / 2 + jig(r, 0.03), (from[1] + to[1]) / 2 + 0.02];
      const line = flow([from, mid, to], 4);
      p.fill(brush(line, (t) => w * (1.1 - t)));
      for (const i of [3, 5, 7]) { const [x, y] = line[i]; p.line([[x - 0.022, y - 0.02], [x, y], [x + 0.024, y - 0.016]], 0.015); }
    };
    bough([0, 0], [lean, -h], 0.055);
    bough([0, -h * 0.28], [-0.14, -h * 0.72], 0.036); bough([0.01, -h * 0.4], [0.14, -h * 0.85], 0.034); bough([0.01, -h * 0.18], [0.13, -h * 0.42], 0.03);
    p.line([[-0.05, 0.01], [0, -0.01], [0.05, 0.01]], 0.024);
  },
  // a palm for the jungle: a bent ringed trunk under heavy fronds
  palm(p, r) {
    const h = 0.24 + r() * 0.08; const lean = 0.03 + r() * 0.05;
    p.line(flow([[0, 0], [lean * 0.2, -h * 0.5], [lean, -h]], 4), 0.034);
    for (const [dx, dy] of [[-0.17, 0.05], [-0.13, -0.07], [0.02, -0.12], [0.15, -0.06], [0.17, 0.06]]) {
      const frond = flow([[lean, -h], [lean + dx * 0.55, -h + dy * 0.5 - 0.055], [lean + dx, -h + dy]], 5);
      p.fill(brush(frond, press(0.062, 0.15)));
    }
  },
  // a dune: one long blown crest, dotted down its lee
  dune(p, r) {
    const w = 0.3 + r() * 0.08; const h = 0.08 + r() * 0.04;
    p.fill(brush(flow([[-w, 0], [-w * 0.45, -h * 0.8], [-0.02, -h], [w * 0.35, -h * 0.35], [w, 0.01]], 5), press(0.032, 0.25)));
    p.line(flow([[-0.02, -h], [0.02, -h * 0.5], [-0.04, 0.02]], 4), 0.018);
    for (let i = 0; i < 9; i += 1) p.dot(-0.04 + i * 0.032 - w * 0.4 * r(), -h * 0.45 * r() + 0.03, 0.02);
  },
  // ice: shards standing out of the sheet, and a crack running from them
  shard(p, r) {
    for (const [x, w, h] of [[-0.12, 0.08, 0.2 + r() * 0.06], [0.1, 0.075, 0.16 + r() * 0.06], [0, 0.1, 0.3 + r() * 0.1]]) {
      const tip = [x + 0.02, -h]; const edge = [[x - w, 0], [x - w * 0.4, -h * 0.72], tip, [x + w * 0.6, -h * 0.55], [x + w, 0]];
      p.paper(edge).line(edge, 0.028).line([tip, [x + w * 0.05, -h * 0.5], [x + w * 0.2, 0]], 0.018);
      p.fill([[x - w, 0], [x - w * 0.4, -h * 0.72], [x - w * 0.3, -h * 0.4], [x - w * 0.55, 0]]);
    }
    p.line([[-0.2, 0.05], [-0.06, 0.03], [0, 0.075], [0.14, 0.05], [0.2, 0.09]], 0.02);
  },
  // open water, far from any shore: a ripple
  ripple(p, r) {
    const w = 0.1 + r() * 0.05;
    p.line(flow([[-w, 0.004], [-w * 0.5, -0.016], [0, 0], [w * 0.5, 0.016], [w, -0.002]], 4), 0.017);
    p.line(flow([[-w * 0.2, 0.05], [w * 0.25, 0.036], [w * 0.8, 0.052]], 4), 0.015);
  },
  // a city: roofs and towers crowded together, nearer ones in front
  city(p, r) {
    const bounds = lump(r, 0, -0.17, 0.6, 0.4, 7, 0.08);
    for (let y = -0.5; y < 0.2; y += 0.082) {
      const row = bounds.filter(([, b]) => Math.abs(b - y) < 0.09).map(([x]) => x);
      if (row.length < 2) continue;
      const from = Math.min(...row); const to = Math.max(...row);
      for (let x = from + r() * 0.05; x < to; x += 0.09 + r() * 0.045) {
        const tower = r() < 0.07; const w = tower ? 0.04 : 0.036 + r() * 0.018; const h = tower ? 0.22 + r() * 0.12 : 0.045 + r() * 0.03; const b = y + jig(r, 0.018);
        const roof = tower || r() < 0.3 ? [] : [[x + jig(r, 0.008), b - h - 0.045]];
        const house = [[x - w, b], [x - w * (tower ? 0.8 : 1), b - h], ...roof, [x + w * (tower ? 0.8 : 1), b - h], [x + w, b]];
        p.paper(house).line(house, 0.021);
        if (tower || r() < 0.4) p.fill([[x - w, b], [x - w * 0.8, b - h], [x - w * 0.2, b - h], [x - w * 0.3, b]]);
        if (tower) p.line([[x - w, b - h], [x - w, b - h - 0.02]], 0.02).line([[x + w, b - h], [x + w, b - h - 0.02]], 0.02);
      }
    }
    for (let i = 0; i < 16; i += 1) { const a = i * 0.4; p.dot(Math.cos(a) * 0.66 + jig(r, 0.05), -0.13 + Math.sin(a) * 0.42 + jig(r, 0.04), 0.022); }
  },
};
const WAYS = { tree: 12, pine: 8, hill: 8, peak: 8, volcano: 2, city: 3 };
// how far a stamp keeps from a river or road, and how tall it stands (× R)
const ROOM = { tree: [0.13, 0.3], pine: [0.08, 0.4], hill: [0.24, 0.2], peak: [0.18, 0.4], crag: [0.14, 0.3], mushroom: [0.12, 0.3],
  thorn: [0.12, 0.3], palm: [0.14, 0.3], reed: [0.06, 0.2], pool: [0.18, 0], shard: [0.15, 0.2], dune: [0.2, 0.1], volcano: [0, 0], city: [0, 0] };

// what stands in each kind of ground, first the ones that must find room, with
// paper left between them so a wood or a range never closes up into grey:
// [stamp, how many, how far apart (× R), how much of the hex it may use]
const GROUND = {
  clear: [['tuft', 3, 0.5, 0.85]],
  grass: [['tuft', 13, 0.3, 0.92]],
  forest: [['tree', 15, 0.3, 0.93]],
  dense_forest: [['tree', 30, 0.215, 1]],
  open_forest: [['tree', 7, 0.36, 0.85], ['tuft', 5, 0.3, 0.9]],
  pine_forest: [['pine', 22, 0.24, 0.95]],
  thorny_forest: [['thorn', 11, 0.36, 0.88], ['tree', 6, 0.25, 0.9]],
  fungal_forest: [['mushroom', 9, 0.37, 0.85], ['tree', 10, 0.25, 0.92]],
  boggy_forest: [['pool', 3, 0.6, 0.7], ['tree', 12, 0.25, 0.92], ['still', 5, 0.3, 0.85]],
  craggy_forest: [['crag', 4, 0.6, 0.7], ['tree', 16, 0.23, 0.92]],
  hilly_forest: [['hill', 3, 0.6, 0.6], ['tree', 13, 0.24, 0.92]],
  jungle: [['palm', 11, 0.36, 0.9], ['tree', 5, 0.3, 0.95]],
  hills: [['hill', 6, 0.46, 0.82]],
  broken: [['crag', 7, 0.42, 0.85], ['tuft', 3, 0.35, 0.8]],
  mountains: [['peak', 7, 0.44, 0.85]],
  desert: [['dune', 5, 0.46, 0.75]],
  ice: [['shard', 5, 0.52, 0.75]],
  swamp: [['reed', 7, 0.4, 0.85], ['still', 10, 0.29, 0.88]],
  bog: [['pool', 5, 0.5, 0.78], ['still', 5, 0.3, 0.85], ['tuft', 6, 0.26, 0.85]],
  water: [['ripple', 1, 1, 0.5]],
};
// the grounds with grit strewn on them: how many dots
const GRIT = { clear: 14, grass: 8, hills: 8, broken: 18, desert: 34, open_forest: 8, mountains: 4, ice: 5, thorny_forest: 8, fungal_forest: 8 };

/* ---- the map --------------------------------------------------------- */

// closed loops, their sides sorted into level bands `size` high: point =>
// whether it is inside them
function inside(edges, size) {
  const bands = new Map();
  for (const l of edges) {
    l.forEach((a, i) => {
      const b = l[(i + 1) % l.length];
      for (let k = Math.floor(Math.min(a[1], b[1]) / size); k <= Math.floor(Math.max(a[1], b[1]) / size); k += 1) {
        if (bands.has(k)) bands.get(k).push([a, b]); else bands.set(k, [[a, b]]);
      }
    });
  }
  return ([x, y]) => {
    let odd = false;
    for (const [[ax, ay], [bx, by]] of bands.get(Math.floor(y / size)) ?? []) {
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
    }
    return odd;
  };
}

// points sorted into squares `size` across: (point, distance up to `size`) =>
// whether any lies nearer than that
function sorted(points, size) {
  const squares = new Map();
  for (const q of points) {
    const k = `${Math.floor(q[0] / size)},${Math.floor(q[1] / size)}`;
    if (squares.has(k)) squares.get(k).push(q); else squares.set(k, [q]);
  }
  return ([x, y], d) => {
    const i = Math.floor(x / size); const j = Math.floor(y / size);
    for (let a = i - 1; a <= i + 1; a += 1) for (let b = j - 1; b <= j + 1; b += 1) if (squares.get(`${a},${b}`)?.some(([u, v]) => Math.hypot(u - x, v - y) < d)) return true;
    return false;
  };
}

// fine detail: the icons' colours and the lettering (../fine.js)
const DRESS = { k: 0.025, ink: INK, halo: PAPER, haloWidth: 2.6, paper: PAPER, water: PAPER, falls: INK, cross: RED };
const PLAIN = { font: "'Alegreya Sans SC', 'Arial Narrow', Arial, Helvetica, sans-serif", small: true, fill: INK, halo: PAPER, haloWidth: 0.08 };
const FACES = {
  region: { ...PLAIN, weight: 800, size: 0.4, spacing: 0.08, caps: true, haloWidth: 0.13 }, water: { ...PLAIN, weight: 700, italic: true, size: 0.28 },
  settlement: { ...PLAIN, weight: 800, size: 0.26, spacing: 0.015 }, site: { ...PLAIN, weight: 700, size: 0.24, spacing: 0.015 },
  road: { ...PLAIN, weight: 500, italic: true, size: 0.21 }, track: { ...PLAIN, weight: 500, italic: true, size: 0.21 },
  river: { ...PLAIN, weight: 500, italic: true, size: 0.21 }, ley: { ...PLAIN, weight: 700, size: 0.34, spacing: 0.08, fill: '#7a2f5e', halo: '' },
};

function draw(ctx) {
  const { R, uid, width: W, height: H } = ctx;
  const [ox, oy] = ctx.origin;
  const id = (name) => `${uid}-${name}`;
  const out = []; const defs = [];
  const add = (s) => out.push(s);
  const everywhere = { ...ctx.grid, cols: 9999, rows: 9999, first: -999 };
  const beside = (at) => around(everywhere, at).map(([, h]) => labelOf(h, ctx.scheme));
  const isWater = (hex) => ctx.look.get(hex) === 'water';
  const isLand = (hex) => ctx.look.has(hex) && !isWater(hex);
  const near = ([x, y], points, d) => points.some(([a, b]) => Math.abs(a - x) < d && Math.hypot(a - x, b - y) < d);

  // the shore, its bends read on the map, not the drawing, so it keeps still as the window moves
  const bendX = field(`${ctx.seed}:x`); const bendY = field(`${ctx.seed}:y`);
  const push = ([x, y], size, amt) => { const u = (x - ox) / (R * size); const v = (y - oy) / (R * size); return [x + bendX(u, v) * R * amt, y + bendY(u, v) * R * amt]; };
  const straight = cull(ctx, ctx.all.filter((c) => c.look === 'water')).map(({ loop: l }) => smooth(resample(l, R * 0.5), 3));
  const shore = straight.map((l) => l.map((q) => push(push(q, 0.75, 0.46), 0.22, 0.09)));
  const inWater = inside(shore, R * 0.1);
  // the edges of the land's hexes that touch water, to ask what a stretch of shore meets
  const byLand = sorted(cull(ctx, ctx.all.filter((c) => isLand(c.hex)).filter((c) => beside(c.at).some(isWater)))
    .flatMap(({ loop: l }) => resample(l, R * 0.25)), R * 0.3);
  // and the edges of the hexes on the grid beside water that nobody has mapped
  const blank = new Map();
  for (const c of ctx.cells) if (isWater(c.hex)) for (const [, h] of around(ctx.grid, c.at)) if (!ctx.look.has(labelOf(h, ctx.scheme))) blank.set(labelOf(h, ctx.scheme), h);
  const byBlank = sorted(cull(ctx, [...blank.values()].map((at) => ({ at }))).flatMap(({ loop: l }) => resample(l, R * 0.25)), R * 0.3);

  const rivers = lines(ctx, 'river', 0.42, 1.5);
  const roads = [...lines(ctx, 'road', 0.2, 0.9), ...lines(ctx, 'track', 0.24, 1.1)];
  const flat = (list) => list.flatMap(({ points }) => resample(points, R * 0.12).slice(0, -8));
  const wet = flat(rivers); const trod = flat(roads);
  const sites = ctx.places.filter((p) => ctx.inWindow.has(p.hex)).map((p) => standsAt(ctx, p));
  const pools = lakePath(ctx);

  /* the stamps, each way of drawing one made the first time it is wanted */
  const made = new Set();
  const stamp = (kind, r, x, y) => {
    const way = Math.floor(r() * (WAYS[kind] ?? 5)); const name = id(`${kind}${way}`);
    if (!made.has(name)) {
      made.add(name);
      const p = pen(R);
      STAMPS[kind](p, rng(`${kind}${way}`));
      defs.push(`<g id="${name}">${p.done()}</g>`);
    }
    return `<use href="#${name}" x="${f(x)}" y="${f(y)}"/>`;
  };

  const ground = []; const standing = [];
  let grit = ''; let furrows = '';
  // how far inside a hex a point is: 0 at its middle, 1 on its edge
  const turn = ctx.grid.orientation === 'flat' ? Math.PI / 6 : 0;
  const [[ca, sa], [cb, sb], [cc, sc]] = [0, 1, 2].map((i) => [Math.cos(turn + (i * Math.PI) / 3), Math.sin(turn + (i * Math.PI) / 3)]);
  const deep = (dx, dy) => Math.max(Math.abs(dx * ca + dy * sa), Math.abs(dx * cb + dy * sb), Math.abs(dx * cc + dy * sc)) / (R * 0.866);
  for (const c of ctx.cells) {
    const [cx, cy] = ctx.centre(c.at); const r = rng(`${ctx.seed}:${c.hex}`);
    const mine = (list, d = 1.7) => list.filter(([x, y]) => Math.hypot(x - cx, y - cy) < R * d);
    const [river, road, site] = [mine(wet), mine(trod), mine(sites)];
    const coast = c.look !== 'water' && beside(c.at).some(isWater);
    const free = (q, room) => !near(q, river, R * (0.17 + room)) && !near(q, road, R * (0.06 + room))
      && !near(q, site, R * (0.32 + room)) && !(coast && inWater(q)) && !(pools && inLake(ctx, q, R * room));
    const taken = [];
    const scatter = (n, gap, reach) => {
      const found = [];
      for (let tries = 0; found.length < n && tries < n * 14; tries += 1) {
        const dx = jig(r, R); const dy = jig(r, R);
        if (deep(dx, dy) > reach || near([cx + dx, cy + dy], taken, R * gap)) continue;
        taken.push([cx + dx, cy + dy]); found.push([cx + dx, cy + dy]);
      }
      return found;
    };
    if (c.look === 'volcano' || c.look === 'city') {
      const y = cy + R * (c.look === 'city' ? 0.2 : 0.5);
      standing.push([y, stamp(c.look, r, cx, y)]);
    }
    for (const [kind, n, gap, reach] of GROUND[c.look] ?? []) {
      const [room, tall] = ROOM[kind] ?? [0.06, 0];
      for (const [x, y] of scatter(n, gap, reach)) {
        // its foot is set down so its body, not its foot, sits on the spot
        const foot = y + R * tall * 0.5;
        if (free([x, y], room) && (!coast || ![-1.6, 0, 1.6].some((k) => inWater([x + k * room * R, foot])))) (tall ? standing : ground).push([foot, stamp(kind, r, x, foot)]);
      }
    }
    for (let i = 0; i < (GRIT[c.look] ?? 0); i += 1) {
      const dx = jig(r, R); const dy = jig(r, R); const q = [cx + dx, cy + dy];
      if (deep(dx, dy) < 0.95 && free(q, 0.02)) grit += `M${f(q[0])},${f(q[1])}h${r() < 0.25 ? f(R * 0.04) : '.1'}`;
    }
    // ploughland: strips of furrows, each strip lying its own way
    if (c.look === 'fields') {
      const strips = Array.from({ length: 5 }, (_, i) => { const a = (i * 2.51) + r(); const d = i ? 0.55 : 0.1; return [Math.cos(a) * d * R, Math.sin(a) * d * R, r() * Math.PI]; });
      strips.forEach(([, , a], k) => {
        const [ux, uy] = [Math.cos(a), Math.sin(a)];
        for (let v = -1; v < 1; v += 0.12) {
          let from = null; let to = null;
          const cut = () => { if (from && Math.hypot(to[0] - from[0], to[1] - from[1]) > R * 0.05) furrows += `M${f(from[0])},${f(from[1])}L${f(to[0])},${f(to[1])}`; from = null; };
          for (let u = -1; u < 1; u += 0.05) {
            const dx = (ux * u - uy * v) * R; const dy = (uy * u + ux * v) * R;
            // on this strip: nearer its middle than any other's, with a gap between
            const own = Math.hypot(dx - strips[k][0], dy - strips[k][1]);
            const ours = deep(dx, dy) < 0.94 && strips.every(([sx, sy], i) => i === k || Math.hypot(dx - sx, dy - sy) - own > R * 0.06);
            if (ours && r() > 0.05 && free([cx + dx, cy + dy], 0.02)) {
              to = [cx + dx, cy + dy]; from ??= to;
            } else cut();
          }
          cut();
        }
      });
    }
  }
  standing.sort((a, b) => a[0] - b[0]);

  add(`<rect width="${W}" height="${H}" fill="${SHEET}"/>`);
  // the land lies pale on the sheet, its edge as unsteady as the shore's; the water goes over it
  const land = cull(ctx, ctx.all.filter((c) => isLand(c.hex))).map(({ loop: l }) => smooth(resample(l, R * 0.5), 3).map((q) => push(q, 0.75, 0.2)));
  if (land.length) add(`<path d="${closed(land)}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${f(R * 0.12)}" stroke-linejoin="round" data-land=""/>`);
  if (grit) add(`<path d="${grit}" stroke="${INK}" stroke-width="${f(R * 0.035)}" stroke-linecap="round" fill="none"/>`);
  if (furrows) add(`<path d="${furrows}" stroke="${INK}" stroke-width="${f(R * 0.02)}" stroke-linecap="round" fill="none"/>`);

  // the shore's thick line where there is land to meet; off the map's edge
  // the sea runs on, and beside a hex not yet mapped it is a thin guess
  const heavy = []; const thin = []; const banks = [];
  const swell = field(`${ctx.seed}:swell`);
  const runs = (l, keep) => {
    const found = []; let run = [];
    const start = Math.max(0, l.findIndex((q, i) => !keep(q, i)));
    for (let i = 0; i <= l.length; i += 1) {
      const k = (start + i) % l.length;
      if (keep(l[k], k)) run.push(l[k]); else { if (run.length > 2) found.push(run); run = []; }
    }
    if (run.length > 2) found.push(run);
    return found;
  };
  const width = ([x, y], w) => R * w * (1 + 0.35 * swell((x - ox) / (R * 0.5), (y - oy) / (R * 0.5)));
  const ribbon = (points, w) => { let i = 0; const n = points.length; return brush(points, () => width(points[Math.min(n - 1, i++)], w)); };
  const kept = new Map();
  // (what a point meets is asked of where it was before the shore was bent)
  shore.forEach((l, n) => {
    const known = straight[n].map((q) => byLand(q, R * 0.3));
    kept.set(l, known);
    for (const run of runs(l, (_, i) => known[i])) heavy.push(ribbon(run, 0.15));
    banks.push(...runs(l, (_, i) => known[i] && !byBlank(straight[n][i], R * 0.3)));
    for (const run of runs(l, (_, i) => !known[i] && byBlank(straight[n][i], R * 0.3))) thin.push(run);
  });
  const hand = (list, w, dash) => (list.length ? `<path d="${list.map((l) => `M${l.map(([x, y]) => `${f(x)},${f(y)}`).join('L')}`).join('')}" fill="none" stroke="${INK}" stroke-width="${f(R * w)}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash.map((d) => f(R * d)).join(' ')}"` : ''}/>` : '');
  // the shore bends away from the land's own edge: pale ground right up to it
  if (banks.length) add(`<path d="${banks.map((l) => `M${l.map(([x, y]) => `${f(x)},${f(y)}`).join('L')}`).join('')}" fill="none" stroke="${PAPER}" stroke-width="${f(R * 0.7)}" stroke-linejoin="round"/>`);
  if (heavy.length) add(`<path d="${closed(heavy)}" fill="${INK}" data-shore=""/>`);

  // rivers: both banks in ink, then paper between them, and the water's paper
  // over both, so a river opens into the lake or sea it reaches
  if (rivers.length) {
    const ends = new Map();
    for (const { route } of rivers) for (const h of new Set(route.hexes)) ends.set(h, (ends.get(h) ?? 0) + 1);
    const sides = rivers.map(({ route, points }) => {
      const n = points.length;
      // it springs from nothing, unless it meets another there or lies in water
      const source = (h) => ends.get(h) < 2 && !isWater(h);
      const on = (end) => route.off === end || route.off === 'both';     // it runs on past the paper there
      const [a, b] = [!on('start') && source(route.hexes[0]), !on('end') && source(route.hexes[route.hexes.length - 1])];
      const from = (i) => Math.min(a ? 0.25 + (i / 26) : 1, b ? 0.25 + (n - 1 - i) / 26 : 1, 1);
      const cut = (w, bank) => { let i = 0; return brush(points, () => { const k = i++; return Math.max(R * 0.02, R * w * from(k) + (bank ? width(points[k], bank) * from(k) : 0)); }); };
      return { ink: cut(0.17, 0.11), gap: cut(0.17, 0), points, wide: points.filter((_, i) => from(i) === 1) };
    });
    add(`<g fill="${INK}" stroke="${INK}" stroke-width="${f(R * 0.01)}" stroke-linejoin="round" data-routes="river">${sides.map(({ ink }) => `<path d="${closed([ink])}"/>`).join('')}</g>`);
    add(`<g fill="${WATER}">${sides.map(({ gap }) => `<path d="${closed([gap])}"/>`).join('')}</g>`);
    add(hand(sides.map(({ wide }) => wide).filter((l) => l.length > 2), 0.018, [0.5, 0.12, 0.3, 0.2]));
  }
  if (shore.length) {
    add(`<path d="${closed(shore)}" fill="${WATER}" fill-rule="nonzero" data-water=""/>`);
    add(hand(thin, 0.022, [0.1, 0.09]));
    // the thin lines that trail the shore, broken now and then, clear of river mouths
    const trail = [];
    const byRiver = sorted(wet, R * 0.25);
    for (const l of shore) {
      const known = kept.get(l); const byShore = sorted(l, R * 0.25);
      for (const [d, amt, gap] of [[0.13, 0.05, -0.62], [0.25, 0.12, -0.12]]) {
        const line = inset(l, R * d).map((q) => push(q, 0.3, amt));
        for (const run of runs(line, (q, i) => known[i] && swell((q[0] - ox) / (R * 0.7) + d * 90, (q[1] - oy) / (R * 0.7)) > gap
          && !byRiver(q, R * 0.17) && !byShore(q, R * d * 0.8) && inWater(q))) if (run.length > 6) trail.push(run);
      }
    }
    add(hand(trail, 0.02));
  }
  if (pools) add(`<path d="${pools}" fill="${WATER}" stroke="${INK}" stroke-width="${f(R * 0.055)}" stroke-linejoin="round" data-lake=""/>`);
  add(ground.map(([, s]) => s).join('') + standing.map(([, s]) => s).join(''));

  add(network(ctx, 'ley', { amp: 0, wiggles: 1, layers: [{ stroke: '#7a2f5e', width: 0.045, opacity: 0.55, dash: [0.3, 0.08] }] }));
  // roads: two thin edges with bare ground between; tracks a line of dashes
  add(network(ctx, 'track', { amp: 0.24, wiggles: 1.1, layers: [{ stroke: PAPER, width: 0.13 }, { stroke: INK, width: 0.035, dash: [0.12, 0.09] }] }));
  add(network(ctx, 'road', { amp: 0.2, wiggles: 0.9, layers: [{ stroke: PAPER, width: 0.2 }, { stroke: INK, width: 0.15, dash: [0.9, 0.09, 0.5, 0.07] }, { stroke: PAPER, width: 0.1 }] }));

  add(grid(ctx));
  const CAPS = "'Alegreya Sans SC', 'Arial Narrow', Arial, Helvetica, sans-serif";
  add(marks(ctx, { ink: INK, paper: PAPER, here: RED, hereHalo: PAPER, hereScale: 1.25, font: CAPS, halo: PAPER, dot: INK, fine: { dress: DRESS, faces: FACES },
    name: { weight: '700', size: 0.26, spacing: 0.015, haloWidth: 0.08 },
    label: { weight: '800', size: 0.4, spacing: 0.08, caps: true, haloWidth: 0.13 } }));
  // the grid is its own drawing here, so only the numbers come from the shared one:
  // big and bold on what is mapped, and quiet on the bare sheet around it
  add(gridAndNumbers(ctx, { opacity: 0, fill: NUMBER, halo: PAPER, font: CAPS, size: 0.32, weight: 700, haloWidth: 0.09, blank: { opacity: 0.6 } }));

  // the paper's stains lie over the ink, darkening the paper and never the black
  defs.push(`<filter id="${id('stain')}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(0.32 / R).toFixed(4)} ${(0.45 / R).toFixed(4)}" numOctaves="5" seed="8"/><feColorMatrix values="0 0 0 0 0.8  0 0 0 0 0.64  0 0 0 0 0.42  1.1 0 0 0 -0.5"/></filter>`
    + `<filter id="${id('grain')}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.42  0 0 0 0 0.26  0 0.5 0 0 -0.19"/></filter>`
    + `<radialGradient id="${id('rim')}" cx="50%" cy="50%" r="75%"><stop offset="0.62" stop-color="#8a5c30" stop-opacity="0"/><stop offset="1" stop-color="#8a5c30" stop-opacity=".2"/></radialGradient>`);
  add(`<g style="mix-blend-mode:multiply" pointer-events="none"><rect width="${W}" height="${H}" filter="url(#${id('stain')})"/><rect width="${W}" height="${H}" filter="url(#${id('grain')})"/><rect width="${W}" height="${H}" fill="url(#${id('rim')})"/></g>`);
  return `<defs>${defs.join('')}</defs>${out.join('')}`;
}

// the grid: at each corner three short arms, and between them dashes and
// dots. It is multiplied over the drawing, as red ink under black is, so it
// can be followed through a wood without cutting the trees
function grid(ctx) {
  const { R } = ctx;
  const edges = new Map(); const arms = new Map();
  const key = ([x, y]) => `${Math.round(x)},${Math.round(y)}`;
  for (const { at } of ctx.shown) {
    const ring = ctx.corners(at);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % 6];
      const [ka, kb] = [key(a), key(b)];
      const k = ka < kb ? `${ka} ${kb}` : `${kb} ${ka}`;
      if (edges.has(k)) return;
      edges.set(k, [a, b, `${ctx.seed}:${labelOf(at, ctx.scheme)}:${i}`]);
      for (const [p, q] of [[a, b], [b, a]]) { const list = arms.get(key(p)) ?? [p]; list.push([q[0] - p[0], q[1] - p[1]]); arms.set(key(p), list); }
    });
  }
  // [from, to] along an edge, as shares of it; a dot where they are the same
  const MIDDLE = [[[0.3, 0.42], [0.5, 0.5], [0.58, 0.7]], [[0.3, 0.3], [0.38, 0.52], [0.6, 0.6], [0.69, 0.69]], [[0.31, 0.31], [0.4, 0.4], [0.49, 0.7]], [[0.3, 0.46], [0.55, 0.55], [0.64, 0.64], [0.71, 0.71]]];
  let thick = ''; let fine = '';
  const bit = ([x, y], [dx, dy], from, to) => `M${f(x + dx * from)},${f(y + dy * from)}L${f(x + dx * Math.max(to, from + 0.002))},${f(y + dy * Math.max(to, from + 0.002))}`;
  for (const [a, b, seed] of edges.values()) {
    const d = [b[0] - a[0], b[1] - a[1]]; const n = hash(seed);
    thick += bit(a, d, 0, 0.2 + (n % 5) / 100) + bit(a, d, 0.8 - ((n >>> 3) % 5) / 100, 1);
    for (const [from, to] of MIDDLE[(n >>> 6) % MIDDLE.length]) fine += bit(a, d, from, to);
  }
  // past the last hex, an arm that trails off
  for (const [p, ...ways] of arms.values()) {
    if (ways.length !== 2) continue;
    const d = [-(ways[0][0] + ways[1][0]), -(ways[0][1] + ways[1][1])];
    thick += bit(p, d, 0, 0.14); fine += bit(p, d, 0.24, 0.24) + bit(p, d, 0.34, 0.34);
  }
  return `<g fill="none" stroke="${RED}" stroke-linecap="round" style="mix-blend-mode:multiply" data-grid=""><path d="${thick}" stroke-width="${f(R * 0.036)}"/><path d="${fine}" stroke-width="${f(R * 0.03)}"/></g>`;
}

export default { id: 'pen-and-ink', name: 'Ink and Parchment', draw, dress: DRESS, ways: { river: [0.42, 1.5], track: [0.24, 1.1], road: [0.2, 0.9] } };
