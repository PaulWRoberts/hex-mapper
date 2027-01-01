// Fairytale Forest: a hex map as an illuminated woodland, in our own
// game-neutral style. The wooded hexes merge into one green table of leaves,
// seen a little from the south: its edge is a heavy scalloped line, and where
// it faces the reader the trunks show below it, hatched brown over a shadow.
// Leaves are inked only near an edge, so the wood itself stays open for
// names. Beyond it is pale parchment, with hills in one brushed line, bogs
// smudged in, hedged fields in patchwork, and flat teal water. Roads are gilt.
//
// The wood's edge is made a hex side at a time, from where that side is on
// the map, so painting one hex never redraws the edge anywhere else.

import { label as labelOf, neighbours } from '../grid.js';
import { lakePath } from '../fine.js';
import { closed, loops, resample, smooth } from '../outline.js';
import { field, rng } from '../random.js';
import { cull, gridAndNumbers, marks, network, spots } from './common.js';

const INK = '#0d0a05';
const PAPER = '#ecdba8';
const LEAF = '#92ab2f';        // the wood, its lit leaves and its shaded ones
const LIT = '#c6d74c';
const SHADE = '#5f7015';
const BARK = '#7a5a40';
const BONE = '#ecdfc2';        // a cliff's bare face
const MIRE = '#a48a63';
const TEAL = '#009da2';
const REED = '#5d7434';
const GILT = '#c79a06';
const YELLOW = '#ffec2b';
const WOOD = new Set(['forest', 'dense_forest', 'open_forest', 'pine_forest', 'thorny_forest', 'fungal_forest', 'boggy_forest',
  'craggy_forest', 'hilly_forest', 'jungle']);
// the woods whose leaves are another colour than the rest
const TINT = { forest: ['#a6bc42', 0.6], dense_forest: ['#86a024', 0.6], thorny_forest: ['#5f6a30', 0.85], boggy_forest: ['#838010', 0.9], pine_forest: ['#4c7848', 0.85],
  jungle: ['#5a8a2a', 0.85], fungal_forest: ['#6f9a22', 0.45] };
// the smudges on open ground
const SMUDGE = { bog: [MIRE, 0.95], swamp: [MIRE, 1], grass: ['#c3cc62', 0.55], desert: ['#e2b866', 0.5], broken: ['#c9ae7c', 0.45], volcano: ['#a8937a', 0.6] };
const f = (n) => n.toFixed(1);
const n2 = (n) => Math.round(n * 100) / 100;

/* ---- ink: many marks of one colour, gathered into one path -------------- */

function pen() {
  const inks = new Map();
  const into = (key) => { if (!inks.has(key)) inks.set(key, []); return inks.get(key); };
  return {
    /** A filled shape. */
    fill: (colour, d) => into(`fill="${colour}"`).push(d),
    /** A line `w` wide. */
    line: (colour, w, d) => into(`fill="none" stroke="${colour}" stroke-width="${w.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"`).push(d),
    /** What was drawn, each ink in the order it was first used. */
    drawn: () => [...inks].map(([how, ds]) => `<path d="${ds.join('')}" ${how}/>`).join(''),
  };
}
// a leaf cluster's upper edge: one small uneven arch
const arch = (r, x, y, w) => `M${f(x - w * 0.5)},${f(y + (r() - 0.3) * w * 0.3)}q${f(w * (0.3 + r() * 0.2))},${f(-w * (0.5 + r() * 0.3))} ${f(w)},${f((r() - 0.5) * w * 0.35)}`;
// a daub of leaf colour
const daub = (r, x, y, w) => { const h = w * (0.55 + r() * 0.25); return `M${f(x - w * 0.5)},${f(y)}q${f(w * 0.1)},${f(-h)} ${f(w * 0.55)},${f(-h * 0.8)}q${f(w * 0.5)},${f(h * 0.25)} ${f(w * 0.4)},${f(h * 0.8)}q${f(-w * 0.45)},${f(h * 0.6)} ${f(-w * 0.95)},0z`; };
// a stroke that swells and tapers, from (x, y) to (x + dx, y + dy), bent by `bend`
const brush = (x, y, dx, dy, w, bend = 0) => {
  const len = Math.hypot(dx, dy) || 1; const nx = -dy / len; const ny = dx / len;
  const q = (k) => `${f(dx * 0.45 + nx * (bend * len + k))},${f(dy * 0.45 + ny * (bend * len + k))}`;
  return `M${f(x)},${f(y)}q${q(w)} ${f(dx)},${f(dy)}q${f(-dx * 0.55 + nx * (bend * len - w))},${f(-dy * 0.55 + ny * (bend * len - w))} ${f(-dx)},${f(-dy)}z`;
};
// a low tuft of leaves on the ground
function tuft(r, ink, x, y, s) {
  ink.fill(SHADE, daub(r, x - s * 0.2, y + s * 0.12, s * 0.7));
  ink.fill(LIT, daub(r, x + s * 0.25, y + s * 0.05, s * 0.55));
  for (const [dx, dy] of [[-0.55, 0.1], [-0.12, -0.12], [0.35, 0.02], [0.05, 0.22]]) ink.line(INK, s * 0.09, arch(r, x + dx * s, y + dy * s, s * 0.42));
}
// blades of grass
const blades = (r, ink, colour, x, y, s) => {
  for (const [dx, h] of [[-0.3, 0.55], [-0.08, 0.85], [0.12, 0.7], [0.34, 0.5]]) ink.fill(colour, brush(x + dx * s, y, dx * s * 0.6 + (r() - 0.5) * s * 0.15, -h * s, s * 0.09, 0.05));
};
// still water in a mire: a dark line, a teal one under it, and a blade or two
function wet(r, ink, x, y, s) {
  ink.line(TEAL, s * 0.09, `M${f(x - s * 0.35)},${f(y + s * 0.12)}h${f(s * 0.8)}`);
  ink.line(INK, s * 0.08, `M${f(x - s * 0.5)},${f(y)}h${f(s * (0.8 + r() * 0.3))}`);
  ink.fill(REED, brush(x - s * 0.05, y, s * 0.14, -s * (0.6 + r() * 0.4), s * 0.09, 0.05));
  if (r() < 0.6) ink.fill(REED, brush(x - s * 0.12, y, -s * 0.2, -s * 0.45, s * 0.08, -0.05));
}

/* ---- the canopy's edge -------------------------------------------------- */

// the lobes along a closed run of points, each bulging away from the leaves:
// [{a, b, c (the curve's control), n (outward), w}]
function lobes(points, bulge = 0.85) {
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    const dx = b[0] - a[0]; const dy = b[1] - a[1]; const w = Math.hypot(dx, dy) || 1;
    const n = [dy / w, -dx / w];
    return { a, b, w, n, c: [(a[0] + b[0]) / 2 + n[0] * w * bulge, (a[1] + b[1]) / 2 + n[1] * w * bulge] };
  });
}
const edgePath = (run) => `M${f(run[0].a[0])},${f(run[0].a[1])}${run.map(({ b, c }) => `Q${f(c[0])},${f(c[1])} ${f(b[0])},${f(b[1])}`).join('')}Z`;
const on = ({ a, b, c }, t) => [0, 1].map((i) => a[i] * (1 - t) ** 2 + 2 * c[i] * t * (1 - t) + b[i] * t * t);

// what hangs below an edge that faces the reader: the trunks and their hatching
function trunks(run, R, r, h, ink, bark = BARK) {
  const steps = 5;
  for (const lobe of run) {
    let [px, py] = lobe.a;
    for (let j = 1; j <= steps; j += 1) {
      const [x, y] = on(lobe, j / steps);
      if (x < px) {
        ink.fill(bark, `M${f(px)},${f(py)}L${f(x)},${f(y)}v${f(h)}L${f(px)},${f(py + h)}z`);
        for (let k = 0, n = Math.max(1, Math.round((px - x) / (R * 0.045))); k < n; k += 1) {
          const t = (k + r() * 0.6) / n;
          ink.line(INK, R * 0.021, `M${f(px + (x - px) * t)},${f(py + (y - py) * t)}v${f(h * (0.62 + r() * 0.55))}`);
        }
      }
      [px, py] = [x, y];
    }
  }
}
// the leaves inked just inside an edge: thick at it, soon thinning out
function leaves(run, R, r, ink, reach = 1) {
  for (const { a, b, n } of run) {
    const mx = (a[0] + b[0]) / 2; const my = (a[1] + b[1]) / 2; const lit = n[0] - n[1] * 0.2 + (r() - 0.5) * 1.2 > 0;
    const inward = (d, side) => [mx - n[0] * d * R - n[1] * side * R, my - n[1] * d * R + n[0] * side * R];
    ink.fill(lit ? SHADE : LIT, daub(r, ...inward(0.15 * reach, (r() - 0.5) * 0.1), R * 0.11));
    ink.fill(lit ? LIT : SHADE, daub(r, ...inward(0.05, 0), R * 0.12));
    if (r() < 0.6) ink.fill(LIT, daub(r, ...inward(0.13 * reach, 0.05), R * 0.09));
    ink.line(INK, R * 0.02, arch(r, ...inward(0.055, -0.03), R * 0.08));
    ink.line(INK, R * 0.02, arch(r, ...inward(0.13 * reach, 0.04), R * 0.085));
    if (r() < 0.55) ink.line(INK, R * 0.018, arch(r, ...inward((0.2 + r() * 0.08) * reach, (r() - 0.5) * 0.16), R * 0.08));
    if (r() < 0.3) ink.line(INK, R * 0.018, arch(r, ...inward((0.3 + r() * 0.12) * reach, (r() - 0.5) * 0.2), R * 0.09));
  }
}
// a ragged ring of `n` points round (x, y), running the way the wood's edge
// does (`hole`: the other way, so the leaves are outside it)
function ring(r, x, y, rx, ry, n, turn = 0, hole = false, ragged = 0.5) {
  const points = Array.from({ length: n }, (_, i) => {
    const t = ((i + (r() - 0.5) * 0.3) / n) * Math.PI * 2; const k = 0.97 + (r() - 0.5) * ragged;
    const px = Math.cos(t) * rx * k; const py = Math.sin(t) * ry * k;
    return [x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)];
  });
  return hole ? points.reverse() : points;
}

/* ---- what stands on the ground ------------------------------------------ */

// a run of hills: each one brushed line, the next rising from its shoulder,
// shaded down its left and lit on its right
function hills(r, ink, shade, light, x, y, s, n, sharp = 0) {
  let left = x - s * (0.45 + 0.42 * (n - 1)); let foot = y;
  for (let i = 0; i < n; i += 1) {
    const w = s * (0.95 + r() * 0.3); const h = w * (0.4 + r() * 0.12 + sharp * (0.38 + r() * 0.25));
    const px = left + w * (0.5 + (r() - 0.5) * 0.08); const py = y - h; const rx = left + w; const ry = y - h * 0.08;
    const k = sharp ? 0.1 : 0.24;
    const t = s * 0.05;
    // up the left slope, over the crest and down the right, thick at the crest
    ink.fill(INK, `M${f(left)},${f(foot)}C${f(left + w * 0.2)},${f(foot - (foot - py) * 0.3)} ${f(px - w * k)},${f(py - t)} ${f(px)},${f(py - t)}S${f(rx - w * 0.2)},${f(ry - h * 0.3)} ${f(rx)},${f(ry)}C${f(rx - w * 0.24)},${f(ry - h * 0.22)} ${f(px + w * k * 0.9)},${f(py + t)} ${f(px)},${f(py + t)}S${f(left + w * 0.24)},${f(foot - (foot - py) * 0.22)} ${f(left)},${f(foot)}z`);
    shade.push(`M${f(left + w * 0.08)},${f(foot)}Q${f(px - w * 0.2)},${f(py + h * 0.15)} ${f(px - w * 0.02)},${f(py + h * 0.12)}Q${f(px - w * 0.02)},${f(y)} ${f(px - w * 0.2)},${f(y + h * 0.35)}Q${f(left + w * 0.15)},${f(y + h * 0.35)} ${f(left + w * 0.08)},${f(foot)}z`);
    light.push(`M${f(px + w * 0.03)},${f(py + h * 0.15)}Q${f(px + w * 0.25)},${f(py + h * 0.3)} ${f(rx - w * 0.08)},${f(ry)}Q${f(px + w * 0.25)},${f(y + h * 0.3)} ${f(px + w * 0.05)},${f(y)}z`);
    if (sharp) for (let j = 0; j < 4; j += 1) {
      const q = 0.18 + j * 0.17;
      ink.fill(INK, brush(px - w * 0.42 * q, py + h * q * 1.05, -w * 0.02 + w * 0.06 * r(), h * (0.2 + r() * 0.15), s * 0.035, 0.05));
      if (j < 3) ink.fill(INK, brush(px + w * 0.03 * j, py + h * (0.1 + j * 0.17), w * 0.07, h * 0.14, s * 0.03, 0.1));
    }
    left = px + w * 0.27; foot = py + h * 0.5;
  }
}
// a wooded hill: leaves heaped in rows under a rounded brow
function mound(r, ink, x, y, w, h) {
  const rows = 5; const s = w * 0.125;
  for (let j = 0; j < rows; j += 1) {
    const v = 1 - j / (rows - 0.6); const half = w * 0.5 * (1 - v ** 1.5) + s * 0.4; const n = Math.max(1, Math.round((half * 2) / (s * 1.05)));
    for (let i = 0; i < n; i += 1) {
      const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
      const px = x + u * half + (r() - 0.5) * s * 0.6; const py = y - v * h * (1 - 0.15 * u * u) + (r() - 0.5) * s * 0.5;
      const side = u + (r() - 0.5) * 0.9;
      ink.fill(side < 0 ? SHADE : LIT, daub(r, px + s * 0.1, py + s * 0.35, s * 1.15));
      ink.line(INK, s * (j < 2 || Math.abs(u) > 0.8 ? 0.24 : 0.17), arch(r, px, py, s * 1.15));
    }
  }
}
// a thicket: spines crossed in a leaning clump
function thicket(r, ink, x, y, s) {
  const slope = (r() - 0.5) * 0.7; const n = 15 + Math.floor(r() * 7);
  for (let i = 0; i < n; i += 1) {
    const u = (i / (n - 1)) * 2 - 1; const h = s * (0.26 + r() * 0.3) * (1 - 0.4 * u * u); const lean = r() < 0.72 ? 0.25 + r() * 0.45 : -0.2 - r() * 0.5;
    const bx = x + u * s * 0.5; const by = y + u * slope * s * 0.6 + (r() - 0.5) * s * 0.25;
    if (i % 4 === 1) ink.fill('#a3b04c', brush(bx + s * 0.05, by + s * 0.03, h * lean, -h * 0.8, s * 0.05));
    ink.fill(INK, brush(bx, by, h * lean, -h, s * 0.07, (r() - 0.5) * 0.12));
  }
}
function toadstool(r, ink, x, y, s, red) {
  const w = s * (0.3 + r() * 0.12); const h = s * 0.3; const tilt = (r() - 0.5) * s * 0.08; const line = s * 0.055;
  ink.line(INK, s * 0.15, `M${f(x)},${f(y)}v${f(-h)}`); ink.line('#e9e2d0', s * 0.06, `M${f(x)},${f(y - line)}v${f(-h)}`);
  const cap = `M${f(x - w)},${f(y - h + tilt)}q${f(w * 0.1)},${f(-w * 0.85)} ${f(w)},${f(-w * 0.85 - tilt)}q${f(w * 0.95)},${f(w * 0.05)} ${f(w)},${f(w * 0.85 - tilt)}q${f(-w)},${f(w * 0.45 + tilt)} ${f(-w * 2)},${f(tilt * 2)}z`;
  ink.line(INK, line * 2, cap); ink.fill(red ? '#c8262c' : r() < 0.5 ? '#f2efe8' : '#b9b0a0', cap);
  if (red) for (const [dx, dy] of [[-0.45, -0.3], [0.05, -0.55], [0.45, -0.25], [0, -0.1]]) ink.line('#fff', s * 0.07, `M${f(x + dx * w)},${f(y - h + dy * w)}h.1`);
}
// a pine: a dark spire, its boughs ragged, lit down one side
function pine(r, ink, x, y, s) {
  const h = s * (0.95 + r() * 0.3); const w = s * 0.27;
  ink.line(INK, s * 0.1, `M${f(x)},${f(y + s * 0.1)}v${f(-s * 0.2)}`);
  let d = `M${f(x)},${f(y - h)}`;
  const side = (k) => [[0.35, 0.68], [0.18, 0.64], [0.68, 0.36], [0.38, 0.33], [1, 0.02]].map(([u, v]) => [x + u * w * k, y - h * v]);
  d += side(1).map(([a, b]) => `L${f(a)},${f(b)}`).join('') + side(-1).reverse().map(([a, b]) => `L${f(a)},${f(b)}`).join('');
  ink.line(INK, s * 0.09, `${d}Z`); ink.fill('#2f6a4d', `${d}Z`);
  ink.fill('#86b46a', `M${f(x)},${f(y - h)}L${f(x + w * 0.35)},${f(y - h * 0.68)}L${f(x + w * 0.1)},${f(y - h * 0.62)}zM${f(x + w * 0.18)},${f(y - h * 0.6)}L${f(x + w * 0.68)},${f(y - h * 0.36)}L${f(x + w * 0.22)},${f(y - h * 0.32)}zM${f(x + w * 0.38)},${f(y - h * 0.3)}L${f(x + w)},${f(y - h * 0.02)}L${f(x + w * 0.35)},${f(y - h * 0.02)}z`);
}
function palm(r, ink, x, y, s) {
  const tx = x + (r() - 0.4) * s * 0.3; const ty = y - s * (0.6 + r() * 0.2);
  ink.line(INK, s * 0.13, `M${f(x)},${f(y)}Q${f(x)},${f((y + ty) / 2)} ${f(tx)},${f(ty)}`); ink.line('#a5835a', s * 0.05, `M${f(x)},${f(y)}Q${f(x)},${f((y + ty) / 2)} ${f(tx)},${f(ty)}`);
  const fronds = [[-0.5, 0.16], [-0.42, -0.16], [-0.08, -0.36], [0.34, -0.24], [0.52, 0.1], [0.2, 0.3]].map(([dx, dy]) => brush(tx, ty, dx * s, dy * s, s * 0.16, dx < 0 ? 0.22 : -0.22));
  for (const d of fronds) ink.line(INK, s * 0.08, d);
  fronds.forEach((d, i) => ink.fill(i > 2 ? LIT : '#4f8a22', d));
}
function volcano(r, ink, shade, light, x, y, s) {
  const h = s * 1.5; const w = s * 1.2; const t = y - h;
  const side = (k) => `C${f(x + k * w * 0.55)},${f(y - h * 0.15)} ${f(x + k * w * 0.32)},${f(y - h * 0.65)} ${f(x + k * s * 0.24)},${f(t)}`;
  for (const [dx, dy, k] of [[0.02, -0.22, 0.2], [0.2, -0.45, 0.26], [0.5, -0.62, 0.32]]) {
    const puff = `M${f(x + (dx - k) * s)},${f(t + dy * s)}a${f(k * s)},${f(k * s * 0.8)} 0 1 1 ${f(k * s * 2)},0a${f(k * s)},${f(k * s * 0.7)} 0 1 1 ${f(-k * s * 2)},0z`;
    ink.line(INK, s * 0.09, puff); ink.fill('#cfc4ae', puff);
  }
  shade.push(`M${f(x - w * 0.95)},${f(y)}${side(-1)}L${f(x - s * 0.05)},${f(y)}z`); light.push(`M${f(x + w * 0.8)},${f(y)}${side(1)}L${f(x + s * 0.2)},${f(y)}z`);
  ink.line(INK, s * 0.075, `M${f(x - w)},${f(y)}${side(-1)}M${f(x + w)},${f(y)}${side(1)}`);
  const lava = `M${f(x - s * 0.24)},${f(t)}l${f(s * 0.12)},${f(-s * 0.05)}h${f(s * 0.24)}l${f(s * 0.12)},${f(s * 0.05)}l${f(-s * 0.07)},${f(s * 0.36)}l${f(-s * 0.09)},${f(-s * 0.14)}l${f(-s * 0.07)},${f(s * 0.62)}l${f(-s * 0.11)},${f(-s * 0.52)}l${f(-s * 0.08)},${f(s * 0.12)}z`;
  ink.line(INK, s * 0.09, lava); ink.fill('#d8402a', lava);
  for (let i = 0; i < 6; i += 1) ink.fill(INK, brush(x - s * (0.32 + i * 0.1), t + h * (0.3 + i * 0.11), -s * 0.05, h * (0.16 + r() * 0.1), s * 0.035, 0.05));
}
function shard(r, ink, x, y, s) {
  const h = s * (0.75 + r() * 0.35); const w = s * 0.55; const px = x + (r() - 0.5) * s * 0.2;
  const d = `M${f(x - w)},${f(y)}L${f(x - w * 0.62)},${f(y - h * 0.5)}L${f(x - w * 0.4)},${f(y - h * 0.42)}L${f(px)},${f(y - h)}L${f(x + w * 0.45)},${f(y - h * 0.5)}L${f(x + w * 0.62)},${f(y - h * 0.58)}L${f(x + w)},${f(y)}L${f(x + w * 0.2)},${f(y + s * 0.12)}Z`;
  ink.line(INK, s * 0.09, d); ink.fill('#f7fbf8', d);
  ink.fill('#8dc2c9', `M${f(x - w)},${f(y)}L${f(x - w * 0.62)},${f(y - h * 0.5)}L${f(x - w * 0.5)},${f(y - h * 0.1)}L${f(x - w * 0.4)},${f(y - h * 0.42)}L${f(px)},${f(y - h)}L${f(x - w * 0.05)},${f(y - h * 0.4)}L${f(x + w * 0.2)},${f(y + s * 0.12)}Z`);
  ink.line('#3f7f8c', s * 0.05, `M${f(x - w * 1.3)},${f(y + s * 0.22)}l${f(s * 0.35)},${f(s * 0.06)}l${f(s * 0.15)},${f(s * 0.14)}l${f(s * 0.4)},${f(-s * 0.04)}`);
}
function dune(r, ink, shade, x, y, s) {
  const w = s * (1 + r() * 0.4);
  ink.fill(INK, brush(x - w * 0.5, y, w * 0.55, -s * 0.24, s * 0.06, -0.12)); ink.fill(INK, brush(x + w * 0.04, y - s * 0.24, w * 0.46, s * 0.2, s * 0.05, -0.1));
  shade.push(`M${f(x + w * 0.02)},${f(y - s * 0.2)}Q${f(x + w * 0.3)},${f(y - s * 0.1)} ${f(x + w * 0.45)},${f(y)}Q${f(x + w * 0.1)},${f(y + s * 0.15)} ${f(x + w * 0.02)},${f(y - s * 0.2)}z`);
  for (let i = 0; i < 6; i += 1) ink.line('#7a5a24', s * 0.06, `M${f(x + (r() - 0.5) * w * 1.3)},${f(y + s * (0.12 + r() * 0.3))}h.1`);
}
function houses(r, ink, x, y, s) {
  for (const [dx, dy, k] of [[-0.1, -0.5, 1.15], [0.62, -0.22, 0.9], [-0.75, -0.12, 0.95], [0.12, 0.18, 1], [-0.42, 0.52, 0.9], [0.66, 0.5, 1]]) {
    const w = s * 0.24 * k; const hx = x + dx * s; const hy = y + dy * s; const h = s * 0.26 * k;
    const wall = `M${f(hx - w)},${f(hy)}v${f(-h)}h${f(w * 2)}v${f(h)}z`; const roof = `M${f(hx - w * 1.2)},${f(hy - h)}l${f(w * 0.5)},${f(-h * 0.95)}h${f(w * 1.4)}l${f(w * 0.5)},${f(h * 0.95)}z`;
    ink.line(INK, s * 0.09, wall + roof); ink.fill('#f3ead2', wall); ink.fill('#a8452c', roof);
    ink.fill(INK, `M${f(hx - w * 0.2)},${f(hy)}v${f(-h * 0.6)}h${f(w * 0.45)}v${f(h * 0.6)}z`);
  }
}

// a place: a black silhouette with a white edge, its foot a little below (x, y)
const MARK = {
  town: 'M-10,6V-2L-6,-6L-2,-2V-7L1,-13L4,-7V0L7,-3L11,1V6H3V2H0V6Z',
  village: 'M-9,6V-1L-4.500,-6L0,-1V1L4,-3L8.500,1.500V6H5.500V3H3V6H-3V2H-6V6Z',
  ruin: 'M-9,6V-6H-6V-3H-4V-8L-1,-5V2H2V-2L5,0V3H9V6Z',
  lair: 'M-9,6Q-9,-8 0,-8Q9,-8 9,6H4.500Q4.500,-2 0,-2Q-4.500,-2 -4.500,6Z',
  stronghold: 'M-9,6V-9H-6.500V-7H-5V-9H-2.500V-2H2.500V-9H5V-7H6.500V-9H9V6H2.500V2.500H-2.500V6Z',
};
function place(kind, x, y, R) {
  const k = (R * 0.03).toFixed(3); const at = `<g transform="translate(${f(x)},${f(y)}) scale(${k})" data-place="${kind}">`;
  if (!MARK[kind]) return `${at}<path d="M-6,-6L6,6M6,-6L-6,6" stroke="#fffbe9" stroke-width="7" stroke-linecap="round"/><path d="M-6,-6L6,6M6,-6L-6,6" stroke="#c2231b" stroke-width="3.500" stroke-linecap="round"/></g>`;
  return `${at}<path d="${MARK[kind]}" fill="${INK}" stroke="#fffbe9" stroke-width="3.600" stroke-linejoin="round" paint-order="stroke"/></g>`;
}

/* ---- the fields: one crooked patchwork laid under the whole map ---------- */

const CROP = [['#d3c232', 'wheat'], ['#cfd07a', ''], ['#ad946c', 'plough'], ['#d9c93f', 'wheat'], ['#c5cb6c', ''], ['#b59d74', 'plough']];
function fields(ctx, farms) {
  const { R, seed, origin: [ox, oy] } = ctx; const step = 0.6; const turn = -0.2; const cos = Math.cos(turn); const sin = Math.sin(turn);
  const lies = new Map(farms.map((c) => [c.hex, ctx.centre(c.at)]));
  // a patch's corner on the page: the lattice's, pushed about by where it is
  const corner = (i, j) => {
    const r = rng(`${seed}:post${i},${j}`); const u = (i + (r() - 0.5) * 0.55) * step; const v = (j + (r() - 0.5) * 0.55) * step * 0.9;
    return [ox + (u * cos - v * sin) * R, oy + (u * sin + v * cos) * R];
  };
  const found = new Map();
  for (const [hex, [cx, cy]] of lies) {
    const x = (cx - ox) / R; const y = (cy - oy) / R; const i0 = Math.round((x * cos + y * sin) / step); const j0 = Math.round((-x * sin + y * cos) / (step * 0.9));
    for (let i = i0 - 3; i <= i0 + 2; i += 1) for (let j = j0 - 3; j <= j0 + 2; j += 1) {
      const u = (i + 0.5) * step; const v = (j + 0.5) * step * 0.9; const px = u * cos - v * sin - x; const py = u * sin + v * cos - y;
      const [a, b] = ctx.grid.orientation === 'flat' ? [Math.abs(px), Math.abs(py)] : [Math.abs(py), Math.abs(px)];
      if (b <= 0.866 && a * 0.866 + b * 0.5 <= 0.866) found.set(`${i},${j}`, [i, j, hex]);
    }
  }
  const ground = pen(); const ink = pen(); const hedges = new Map();
  for (const [i, j] of found.values()) {
    const r = rng(`${seed}:patch${i},${j}`); const [colour, crop] = CROP[Math.floor(r() * CROP.length)];
    const q = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
    ground.fill(colour, closed([q]));
    const mix = (u, v) => [0, 1].map((k) => (q[0][k] * (1 - u) + q[1][k] * u) * (1 - v) + (q[3][k] * (1 - u) + q[2][k] * u) * v);
    if (crop === 'plough') for (let n = 1; n < 8; n += 1) { const [a, b] = [mix(0.1 + r() * 0.12, n / 8), mix(0.78 + r() * 0.12, n / 8)]; ink.line('#7d6242', R * 0.012, `M${f(a[0])},${f(a[1])}L${f(b[0])},${f(b[1])}`); }
    if (crop === 'wheat') for (let n = 0; n < 2; n += 1) { const [a, b] = mix(0.25 + r() * 0.4, 0.35 + r() * 0.4); for (let m = 0; m < 6; m += 1) ink.line('#9a8412', R * 0.014, `M${f(a + m * R * 0.03)},${f(b + (r() - 0.5) * R * 0.05)}l${f(R * 0.01)},${f(-R * (0.05 + r() * 0.04))}`); }
    [[i, j, i + 1, j], [i, j + 1, i + 1, j + 1], [i, j, i, j + 1], [i + 1, j, i + 1, j + 1]].forEach((e) => hedges.set(e.join(), [e, (hedges.get(e.join())?.[1] ?? 0) + 1]));
  }
  // a hedge stands between two patches; the outermost are left open
  const lines = [...hedges.values()].filter(([, n]) => n > 1).map(([[a, b, c, d]]) => { const p = corner(a, b); const q = corner(c, d); const over = 0.06; return [p, q].map((e, k) => { const o = k ? p : q; return [e[0] + (e[0] - o[0]) * over, e[1] + (e[1] - o[1]) * over]; }); });
  const d = lines.map(([p, q]) => `M${f(p[0])},${f(p[1])}L${f(q[0])},${f(q[1])}`).join('');
  return { ground: ground.drawn(), ink: `${ink.drawn()}<path d="${d}" stroke="#6b5732" stroke-width="${f(R * 0.09)}" opacity=".45" transform="translate(${f(R * 0.02)},${f(R * 0.025)})"/><path d="${d}" stroke="#1c2408" stroke-width="${f(R * 0.062)}" stroke-linecap="round"/><path d="${d}" stroke="#6f9427" stroke-width="${f(R * 0.034)}" stroke-linecap="round"/>` };
}

// fine detail: the icons' colours and the lettering (../fine.js)
const DRESS = { k: 0.023, ink: INK, halo: '#fffbe9', stone: '#8d8878', glow: ['#ffe34d', 7, 0.9], water: TEAL, falls: '#e6fbff', cross: '#c2231b' };
const FELL = "'IM Fell English', Georgia, serif";
const CARVED = "'IM Fell English SC', 'IM Fell English', Georgia, serif";
const FACES = {
  region: { font: "Almendra, 'IM Fell English', Georgia, serif", weight: 'bold', size: 0.4, spacing: 0.02, fill: '#fffbe9', halo: '#120d04', haloWidth: 0.1 },
  water: { font: FELL, italic: true, size: 0.28, spacing: 0.01, fill: '#a9f1ff', halo: '#053c44', haloWidth: 0.07 },
  settlement: { font: CARVED, small: true, size: 0.26, spacing: 0.01, fill: '#ffc862', halo: '#120d04', haloWidth: 0.08 },
  site: { font: CARVED, small: true, size: 0.24, spacing: 0.01, fill: '#fff3b8', halo: '#120d04', haloWidth: 0.08 },
  road: { font: FELL, italic: true, size: 0.21, fill: '#5b2413', halo: '#f3e3b5', haloWidth: 0.05 },
  track: { font: FELL, italic: true, size: 0.21, fill: '#5b2413', halo: '#f3e3b5', haloWidth: 0.05 },
  river: { font: FELL, italic: true, size: 0.21, fill: '#a9f1ff', halo: '#053c44', haloWidth: 0.06 },
  ley: { font: CARVED, small: true, size: 0.34, spacing: 0.08, fill: '#a04f93' },
};

/* ---- the map ------------------------------------------------------------- */

function draw(ctx) {
  const { R, uid, seed, width: W, height: H, origin: [ox, oy] } = ctx;
  const id = (name) => `${uid}-${name}`;
  const use = (name) => `url(#${id(name)})`;
  const out = [];
  const add = (s) => out.push(s);
  const noiseFill = (name, freq, octaves, n, matrix) => `<filter id="${id(name)}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${octaves}" seed="${n}"/><feColorMatrix values="${matrix}"/></filter>`;
  // over the whole drawing: a filter's own box leaves out a line's width and
  // how far a smudge is pushed, and would cut either off square
  const whole = `filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"`;
  const blur = (name, by) => `<filter id="${id(name)}" ${whole}><feGaussianBlur stdDeviation="${f(R * by)}"/></filter>`;
  // the caller's own painted paper and leaves, in place of the noise; tiled
  // from the map's own corner, so they hold still as the window moves
  const { paper, wood: leafWash } = ctx.textures;
  const tile = (name, t) => { const w = f(t.size * R); return `<pattern id="${id(name)}" patternUnits="userSpaceOnUse" x="${f(ox)}" y="${f(oy)}" width="${w}" height="${w}"><image href="${t.href}" width="${w}" height="${w}" preserveAspectRatio="none"/></pattern>`; };
  const sheet = (name, t) => `<rect width="${W}" height="${H}" ${t ? `fill="${use(name)}" opacity="${t.opacity}"` : `filter="${use(name)}"`}/>`;
  add(`<defs>${paper ? tile('paper', paper) : noiseFill('paper', (0.42 / R).toFixed(4), 4, 3, '0 0 0 0 .62  0 0 0 0 .48  0 0 0 0 .22  0 0 0 1.7 -.72')}${
    leafWash ? tile('wash', leafWash) : noiseFill('wash', (0.8 / R).toFixed(4), 3, 21, '0 0 0 0 .2  0 0 0 0 .27  0 0 0 0 .02  0 0 0 1.3 -.5')}${
    noiseFill('grain', '0.32 0.4', 4, 5, '0 0 0 0 .22  0 0 0 0 .15  0 0 0 0 .04  0 0 0 1.1 -.42')}
<filter id="${id('smudge')}" ${whole}><feTurbulence type="fractalNoise" baseFrequency="${(1.3 / R).toFixed(4)}" numOctaves="3" seed="11" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${f(R * 1.4)}" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="${f(R * 0.14)}"/></filter>
${blur('soft', 0.055)}${blur('glow', 0.13)}${blur('feather', 0.03)}
<radialGradient id="${id('rim')}" cx="50%" cy="50%" r="75%"><stop offset="0.6" stop-color="#6a4a1a" stop-opacity="0"/><stop offset="1" stop-color="#6a4a1a" stop-opacity=".28"/></radialGradient>
</defs>`);
  add(`<rect width="${W}" height="${H}" fill="${PAPER}"/>${sheet('paper', paper)}`);

  // colour smudged over whole hexes, a run of one kind as one shape
  const smudged = (table) => Object.entries(table).map(([look, [fill, opacity]]) => {
    const cells = ctx.cells.filter((c) => c.look === look);
    return cells.length ? `<path d="${closed(loops(cells.map((c) => ctx.corners(c.at))))}" fill="${fill}" fill-rule="evenodd" stroke="${fill}" stroke-width="${f(R * 0.3)}" opacity="${opacity}" filter="${use('smudge')}"/>` : '';
  }).join('');
  add(smudged(SMUDGE));

  const farms = ctx.cells.filter((c) => c.look === 'fields');
  if (farms.length) { const { ground, ink } = fields(ctx, farms); add(`<g filter="${use('feather')}" opacity=".9">${ground}</g>${ink}`); }

  if (ctx.cells.some((c) => c.look === 'ice')) {
    const push = field(`${seed}:ice`);
    const floe = cull(ctx, ctx.all.filter((c) => c.look === 'ice')).map(({ loop }) => smooth(resample(loop, R * 0.25), 2).map(([x, y]) => [x + push((x - ox) / R * 1.6, (y - oy) / R * 1.6) * R * 0.16, y + push((x - ox) / R * 1.6 + 40, (y - oy) / R * 1.6) * R * 0.16]));
    if (floe.length) add(`<path d="${closed(floe)}" fill="#e3efea" stroke="#6fa3ad" stroke-width="${f(R * 0.045)}" stroke-linejoin="round" fill-rule="evenodd" opacity=".95"/>`);
  }

  // what each hex holds: `low` lies on open ground, `leafy` on the wood
  const low = pen(); const shade = []; const light = []; const leafy = pen(); const top = pen();
  const islands = []; const holes = [];
  const ordered = [...ctx.cells].sort((a, b) => ctx.centre(a.at)[1] - ctx.centre(b.at)[1]);

  // the wood's edge, a hex side at a time
  const push = field(`${seed}:wood`);
  const nudge = ([x, y]) => { const u = (x - ox) / R; const v = (y - oy) / R; return [x + push(u * 1.7, v * 1.7) * R * 0.38, y + push(u * 1.7 + 50, v * 1.7 + 20) * R * 0.38]; };
  // a lake with nothing but wood about it lies in the wood, with no edge between
  // (never at the map's own edge, where the leaves would show past the water)
  const within = (c) => {
    const near = neighbours(ctx.grid, c.at).map(([, n]) => ctx.look.get(labelOf(n, ctx.scheme)));
    return near.length === 6 && near.some((l) => WOOD.has(l)) && near.every((l) => l === 'water' || WOOD.has(l));
  };
  const edges = cull(ctx, ctx.all.filter((c) => WOOD.has(c.look) || (c.look === 'water' && within(c)))).map(({ loop }) => {
    const points = [];
    loop.forEach((a, i) => {
      const b = loop[(i + 1) % loop.length];
      const r = rng(`${seed}:side${Math.round(((a[0] + b[0]) / 2 - ox) / R * 20)},${Math.round(((a[1] + b[1]) / 2 - oy) / R * 20)}`);
      for (let j = 0; j < 6; j += 1) { const t = (j + (j ? (r() - 0.5) * 0.9 : 0)) / 6; const out2 = (r() - 0.5) * 0.3 * R; const w = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; points.push([a[0] + (b[0] - a[0]) * t + ((b[1] - a[1]) / w) * out2, a[1] + (b[1] - a[1]) * t - ((b[0] - a[0]) / w) * out2]); }
    });
    // round the hexes' corners, then push the whole edge about
    const n = points.length;
    return lobes(points.map((p, i) => { const a = points[(i - 1 + n) % n]; const b = points[(i + 1) % n]; return nudge([p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[1] * 0.5 + (a[1] + b[1]) * 0.25]); }));
  });
  const seen = edges.flat().filter(({ a }) => a[0] > -R && a[1] > -R && a[0] < W + R && a[1] < H + R);
  const clear = (x, y, by) => seen.every(({ a }) => Math.hypot(a[0] - x, a[1] - y) > by);

  for (const c of ordered) {
    const [x, y] = ctx.centre(c.at); const r = rng(`${seed}:${c.hex}`); const s = R * 0.42;
    const at = (n, spread, gap) => spots(r, x, y + R * 0.08, n, R, spread, gap);
    switch (c.look) {
      case 'clear': for (const [a, b] of at(2, 0.55, 0.6)) blades(r, low, '#7d6d38', a, b, s * 0.46); break;
      case 'grass': for (const [a, b] of at(5, 0.68, 0.36)) blades(r, low, '#5f7420', a, b, s * 0.5); break;
      case 'bog': for (const [a, b] of at(8, 0.78, 0.3)) wet(r, low, a, b, s * 0.4); break;
      case 'swamp':
        for (const [a, b] of at(9, 0.8, 0.27)) wet(r, low, a, b, s * 0.36);
        for (const [a, b] of at(4, 0.62, 0.72)) if (clear(a, b, R * 0.46)) islands.push([b, lobes(ring(r, a, b, R * (0.36 + r() * 0.08), R * 0.22, 13, (r() - 0.5) * 1.2, false, 0.85)), r]);
        break;
      case 'hills': for (const [a, b] of at(3, 0.46, 0.6)) hills(r, low, shade, light, a, b + s * 0.3, s * 1.1, r() < 0.65 ? 2 : 1); break;
      case 'mountains': for (const [a, b] of at(3, 0.42, 0.56)) hills(r, low, shade, light, a, b + s * 0.6, s * 1.25, r() < 0.6 ? 2 : 1, 1); break;
      case 'broken': at(4, 0.52, 0.46).forEach(([a, b], i) => (i % 2 ? hills(r, low, shade, light, a, b + s * 0.3, s * 0.95, 1, 0.5) : holes.push([lobes(ring(r, a, b, R * 0.32, R * 0.15, 10, (r() - 0.5) * 0.8, true), 0.3), r, 'scar']))); break;
      case 'volcano': volcano(r, low, shade, light, x, y + s * 1.1, s); break;
      case 'desert': for (const [a, b] of at(5, 0.6, 0.42)) dune(r, low, shade, a, b, s * 0.75); break;
      case 'ice': for (const [a, b] of at(4, 0.6, 0.42)) shard(r, low, a, b + s * 0.25, s * 0.85); break;
      case 'city': houses(r, low, x, y + s * 0.3, s * 1.3); break;
      case 'forest': for (const [a, b] of at(1, 0.55, 0.6)) tuft(r, leafy, a, b, s * 0.4); break;
      case 'dense_forest': for (const [a, b] of at(3, 0.66, 0.5)) tuft(r, leafy, a, b, s * (0.36 + r() * 0.25)); break;
      case 'open_forest':
        for (const [a, b] of at(3, 0.56, 0.72)) { const k = 0.19 + r() * 0.08; if (clear(a, b, R * (k + 0.2))) holes.push([lobes(ring(r, a, b, R * (k + 0.08), R * k, 9, (r() - 0.5) * 1.5, true), 0.5), r, 'glade']); }
        break;
      case 'craggy_forest':
        for (const [a, b] of at(2, 0.5, 0.8)) if (clear(a, b, R * 0.42)) holes.push([lobes(ring(r, a, b, R * (0.36 + r() * 0.08), R * 0.15, 12, (r() < 0.5 ? -1 : 1) * (0.2 + r() * 0.6), true), 0.3), r, 'crag']);
        break;
      case 'hilly_forest':
        for (const [a, b] of at(3, 0.45, 0.52)) { const w = R * (0.68 + r() * 0.24); mound(r, leafy, a, b + R * 0.16, w, w * 0.4); }
        for (const [a, b] of at(2, 0.72, 0.6)) leafy.line(INK, R * 0.02, arch(r, a, b, R * 0.09) + arch(r, a + R * 0.09, b + R * 0.02, R * 0.08));
        break;
      case 'boggy_forest': for (const [a, b] of at(4, 0.62, 0.45)) wet(r, leafy, a, b, s * 0.36); break;
      case 'thorny_forest': for (const [a, b] of at(5, 0.62, 0.42)) thicket(r, leafy, a, b + s * 0.2, s * (0.85 + r() * 0.3)); break;
      case 'fungal_forest':
        for (const [a, b] of at(5, 0.6, 0.42)) {
          tuft(r, leafy, a, b + s * 0.12, s * 0.55);
          for (let i = r() < 0.55 ? 1 : 0; i >= 0; i -= 1) toadstool(r, top, a + (i ? s * 0.42 : 0), b + (i ? -s * 0.12 : s * 0.05), s * 0.75, r() < 0.2);
        }
        break;
      case 'pine_forest': for (const [a, b] of at(9, 0.7, 0.27)) pine(r, top, a, b + s * 0.3, s * 0.8); break;
      case 'jungle': for (const [a, b] of at(6, 0.64, 0.34)) palm(r, top, a, b + s * 0.35, s * 0.8); break;
      default: break;
    }
  }
  if (shade.length) add(`<g filter="${use('soft')}"><path d="${shade.join('')}" fill="#6d5f45" opacity=".62"/><path d="${light.join('')}" fill="#fdf5d6" opacity=".7"/></g>`);
  add(low.drawn());

  // the wood, its islands with it: shadow, trunks, leaves, then the edge
  islands.sort((a, b) => a[0] - b[0]);
  const runs = [...edges, ...islands.map((i) => i[1])];
  if (runs.length) {
    const h = R * 0.15; const bark = pen(); const fringe = pen();
    for (const lobe of seen) { const r = rng(`${seed}:leaf${Math.round((lobe.a[0] - ox) / R * 40)},${Math.round((lobe.a[1] - oy) / R * 40)}`); trunks([lobe], R, r, h, bark); leaves([lobe], R, r, fringe); }
    for (const [, run, r] of islands) { trunks(run, R, r, h, bark); leaves(run, R, r, fringe, 0.8); }
    const d = runs.map(edgePath).join('');
    add(`<clipPath id="${id('wood')}"><path d="${d}"/></clipPath>`);
    add(`<path d="${d}" fill="#3d3420" opacity=".5" transform="translate(${f(R * 0.07)},${f(h * 1.35)})"/>`);
    add(bark.drawn());
    add(`<path d="${d}" fill="${LEAF}"/>`);
    // painted leaves lie under each wood's own colour, and thinly over it, so it is never flat
    const painted = leafWash && sheet('wash', leafWash) + smudged(TINT) + sheet('wash', { ...leafWash, opacity: n2(leafWash.opacity * 0.25) });
    add(`<g clip-path="${use('wood')}">${leafWash ? painted : smudged(TINT) + sheet('wash')}${fringe.drawn()}${leafy.drawn()}</g>`);
    add(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f(R * 0.047)}" stroke-linejoin="round"/>`);
    add(top.drawn());
  }

  // glades and ravines cut down through it
  if (holes.length) {
    const around = pen(); const walls = pen(); const face = pen(); const rims = [];
    const d = { glade: [], crag: [], scar: [] };
    for (const [run, r, kind] of holes) {
      rims.push(edgePath(run)); d[kind].push(edgePath(run));
      if (kind !== 'scar') leaves(run, R, r, around, 0.9);
      if (kind === 'glade') trunks(run, R, r, R * 0.13, walls);
      else {
        // a cliff: its far wall dark, a ledge, and the bare face hatched below it
        trunks(run, R, r, R * 0.07, walls, '#5d4634');
        const xs = run.map(({ a }) => a); const n = xs.length;
        const mid = Array.from({ length: Math.floor(n / 2) - 1 }, (_, i) => { const p = xs[i + 1]; const q = xs[n - 1 - i]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + R * 0.03]; });
        face.line(INK, R * 0.026, `M${mid.map(([x, y]) => `${f(x)},${f(y)}`).join('L')}`);
        for (let i = 0; i < mid.length - 1; i += 1) for (let j = 0; j < 3; j += 1) { const t = (j + r() * 0.5) / 3; face.line(INK, R * 0.016, `M${f(mid[i][0] + (mid[i + 1][0] - mid[i][0]) * t)},${f(mid[i][1] + (mid[i + 1][1] - mid[i][1]) * t)}l${f(-R * 0.015)},${f(R * (0.05 + r() * 0.08))}`); }
      }
    }
    if (d.glade.length || d.crag.length) add(`<g clip-path="${use('wood')}">${around.drawn()}</g>`);
    add(`<clipPath id="${id('cut')}"><path d="${rims.join('')}"/></clipPath>`);
    add(`<path d="${d.glade.join('')}" fill="#dcc794"/><path d="${d.crag.join('')}${d.scar.join('')}" fill="${BONE}"/>`);
    add(`<g clip-path="${use('cut')}">${walls.drawn()}${face.drawn()}</g>`);
    add(`<path d="${rims.join('')}" fill="none" stroke="${INK}" stroke-width="${f(R * 0.045)}" stroke-linejoin="round"/>`);
  }

  // rivers, then the water over their ends, so a river runs into a lake; the
  // ground is dark and damp beside both. A shore is pushed about as the
  // wood's edge is, so the two keep together
  const lakes = cull(ctx, ctx.all.filter((c) => c.look === 'water')).map(({ loop }) => smooth(resample(loop, R * 0.33).map(nudge), 3));
  const lake = lakes.length ? closed(lakes) : '';
  const pools = lakePath(ctx);       // the lakes drawn by hand
  add(network(ctx, 'ley', { amp: 0, wiggles: 1, layers: [{ stroke: '#a04f93', width: 0.045, opacity: 0.55 }] }));
  const damp = network(ctx, 'river', { amp: 0.5, wiggles: 1.1, layers: [{ stroke: '#2b3208', width: 0.3 }] }) + (lake && `<path d="${lake}" fill="none" stroke="#2b3208" stroke-width="${f(R * 0.3)}"/>`)
    + (pools && `<path d="${pools}" fill="none" stroke="#2b3208" stroke-width="${f(R * 0.3)}"/>`);
  if (damp) add(`<g filter="${use('glow')}" opacity=".42">${damp}</g>`);
  add(network(ctx, 'river', { amp: 0.5, wiggles: 1.1, layers: [{ stroke: TEAL, width: 0.125 }] }));
  if (lake) add(`<path d="${lake}" fill="${TEAL}" fill-rule="evenodd" data-water=""/>`);
  if (pools) add(`<path d="${pools}" fill="${TEAL}" data-lake=""/>`);
  add(network(ctx, 'track', { amp: 0.25, wiggles: 1, layers: [{ stroke: '#5a4300', width: 0.095, opacity: 0.3 }, { stroke: YELLOW, width: 0.075, dash: [0.12, 0.13] }, { stroke: '#b08400', width: 0.03, dash: [0.12, 0.13] }] }));
  add(network(ctx, 'road', { amp: 0.23, wiggles: 0.8, layers: [{ stroke: '#5a4300', width: 0.155, opacity: 0.45 }, { stroke: YELLOW, width: 0.125 }, { stroke: GILT, width: 0.075 }] }));

  // the lettering: small capitals edged in black, a settlement's gold and any
  // other place's cream; a region's name larger, and a water's in blue italics
  add(marks(ctx, { ink: INK, font: "'IM Fell English', Georgia, serif", here: '#c2231b', hereHalo: '#fffbe9', fine: { dress: DRESS, faces: FACES },
    mark: (kind, x, y) => place(kind, x, y, R),
    name: ({ kind }) => ({ font: "'IM Fell English SC', 'IM Fell English', Georgia, serif", size: 0.27, spacing: 0.01, fill: kind === 'town' || kind === 'village' ? '#ffc862' : '#fff3b8', halo: '#120d04', haloWidth: 0.085 }),
    label: ({ hex }) => (ctx.look.get(hex) === 'water'
      ? { font: "'IM Fell English', Georgia, serif", italic: true, size: 0.34, spacing: 0.01, fill: '#a9f1ff', halo: '#053c44', haloWidth: 0.08 }
      : { font: "Almendra, 'IM Fell English', Georgia, serif", weight: 'bold', size: 0.4, spacing: 0.02, fill: '#fffbe9', halo: '#120d04', haloWidth: 0.1 }) }));
  add(gridAndNumbers(ctx, { stroke: INK, opacity: 0.5, width: 0.014, fill: '#fffef6', halo: INK, haloWidth: 0.06, weight: 700, font: "Alegreya, 'IM Fell English', Georgia, serif", size: 0.23 }));
  add(`<rect width="${W}" height="${H}" filter="${use('grain')}" opacity="${paper ? 0.2 : 0.34}" pointer-events="none"/>`);
  add(`<rect width="${W}" height="${H}" fill="${use('rim')}" pointer-events="none"/>`);
  return out.join('');
}

export default { id: 'fairytale-forest', name: 'Fairytale Forest', draw, dress: DRESS, ways: { river: [0.5, 1.1], track: [0.25, 1], road: [0.23, 0.8] } };
