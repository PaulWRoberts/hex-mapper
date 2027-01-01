// Modern Setting: the wilds as a present-day campaign book paints them. The land
// is modelled in soft washes with few hard outlines, and the ink is short flecks
// laid along its shape: rings round each hill, swells in the grass, waves along a
// shore. Woods are leafy crowns standing where they grow, and a dark crest with
// its spurs runs through every range. Roads are red, edged in cream.
//
// Every mark is made from where it lies on the map, never from the order things
// are drawn in, so painting a hex changes only the ground about it.

import { lakePath } from '../fine.js';
import { ornateFrame } from '../frame.js';
import { hexAt, label as labelOf, neighbours } from '../grid.js';
import { chance, lattice, plain } from '../lattice.js';
import { closed, open } from '../outline.js';
import { field, hash, rng } from '../random.js';
import { gridAndNumbers, lines, marks, network } from './common.js';

const INK = '#17150f';
const HALO = '#f8f3df';
const FACE = 'Alegreya, Georgia, serif';
const TAU = Math.PI * 2;
const { cos, sin, hypot, max, min, floor, round, sqrt } = Math;
const f = (n) => String(round(n * 10) / 10);

const WOOD = new Set(['forest', 'dense_forest', 'open_forest', 'pine_forest', 'thorny_forest', 'fungal_forest', 'boggy_forest', 'craggy_forest', 'hilly_forest', 'jungle']);
const PEAK = new Set(['mountains', 'volcano']);
const HILL = new Set(['hills', 'broken']);
const MIRE = new Set(['swamp', 'bog']);
const BASE = '#c4d6a8';
const PAPER = '#ece0c0';        // hexes nobody has painted
const HAZE = '#ecdcb6';         // the bare edge the land fades into
const MARGIN = '#c3a277';       // the aged margin outside the frame
// each look's ground, washed into its neighbours'
const GROUND = { clear: BASE, grass: '#93c391', fields: '#d9cf97', desert: '#ead9ab', hills: '#cfc48f', broken: '#c3b48d', mountains: '#b9ad92', volcano: '#b9a78f',
  swamp: '#a4c9b8', bog: '#b5ad80', ice: '#eaf3f3', city: '#e2d5a6', water: '#c3d2a6' };
const UNDERWOOD = '#a9c99c';
// a wood's crowns: their lit middle, body and shaded rim
const CROWN = { forest: ['#9cc7a0', '#6fa384', '#3f7159'], dense_forest: ['#7dad8b', '#52876a', '#2d5a48'], pine_forest: ['#83b09b', '#4f8371', '#2b564b'],
  jungle: ['#a3c78c', '#72a069', '#42724a'], thorny_forest: ['#a6a877', '#767c50', '#474f30'], boggy_forest: ['#a9b588', '#7d8f62', '#4c6042'], fungal_forest: ['#a9b7a8', '#7b9488', '#4d665f'] };
const SPIKY = new Set(['pine_forest', 'thorny_forest']);
const [ROUND, SPIKED] = [9, 4];       // how many crowns of each kind there are
// where a clearing in a wood, or a rock in broken land, lies: [how many, how far out, how wide]
const GAPS = { craggy_forest: [2, 0.44, 0.4], hilly_forest: [2, 0.42, 0.4], broken: [2, 0.45, 0.38] };
// the washes that round a mound (its height, colour and shift from the light), and those that light and shade rock
const MOUND = [[-0.05, '#b48f55', 0.035], [-0.015, '#c39f63', 0.02], [0.015, '#d6b67b', 0.004], [0.05, '#e2c88e', -0.012], [0.09, '#ecd7a2', -0.028], [0.135, '#f4e5bb', -0.042]];
const LIT = [[0.1, '#c4beb0'], [0.32, '#d0cbbd'], [0.55, '#ddd9cc'], [0.74, '#ebe8dc']];
const SHADED = [[0.08, '#a8a195'], [0.27, '#989286'], [0.48, '#87827a'], [0.68, '#77736e']];

/* ---- the mounds: one scatter of bent hills, the same for every map ------- */

const SPREAD = 11;       // the scatter repeats every so many hex sizes
const bent = (x, y, turn, bend, l) => Array.from({ length: 7 }, (_, k) => { const u = k / 6 - 0.5; const e = turn + bend * u; return [x + cos(e) * u * l, y + sin(e) * u * l * 0.9]; });
let scattered = null;
/** Mounds laid biggest first, a dale's width apart: [{x, y, turn, bend, w, l}]. */
function scatter() {
  if (scattered) return scattered;
  const r = rng('mounds'); const laid = []; const wrap = (d) => d - SPREAD * round(d / SPREAD);
  for (const big of [1, 0.75, 0.5, 0.34]) for (let i = 0; i < 1250; i += 1) {
    const x = r() * SPREAD; const y = r() * SPREAD; const turn = -0.35 + (r() - 0.5) * 2.2; const bend = (r() - 0.5) * 1.9;
    const w = (0.175 + r() * 0.07) * (0.55 + big * 0.45); const l = (0.2 + r() * 0.42) * big; const spine = bent(0, 0, turn, bend, l);
    const meets = laid.some((o) => {
      const dx = wrap(o.x - x); const dy = wrap(o.y - y); const far = (o.l + l) / 2 + o.w + w + 0.085; if (dx * dx + dy * dy > far * far) return false;
      const least = (o.w + w + 0.085) ** 2; return o.spine.some(([a, b]) => spine.some(([c, d]) => (a + dx - c) ** 2 + (b + dy - d) ** 2 < least));
    });
    if (!meets) laid.push({ x, y, turn, bend, w, l, spine });
  }
  scattered = laid;
  return laid;
}

/* ---- the crowns: drawn once each, 100 across, and set down everywhere ---- */

function crown(n, spiky) {
  const r = rng(`crown${n}${spiky}`); const k = 13 + floor(r() * 4);
  const p = Array.from({ length: k }, (_, i) => { const t = ((i + (r() - 0.5) * 0.45) / k) * TAU; const q = 84 + r() * 20; return [cos(t) * q, sin(t) * q * 0.96]; });
  const rim = `M${f(p[0][0])},${f(p[0][1])}${p.map((a, i) => {
    const b = p[(i + 1) % k]; const g = spiky ? 1.3 : 1.24 + r() * 0.12; const mid = `${f(((a[0] + b[0]) / 2) * g)},${f(((a[1] + b[1]) / 2) * g)}`;
    return spiky ? `L${mid}L${f(b[0] * 0.86)},${f(b[1] * 0.86)}` : `Q${mid} ${f(b[0])},${f(b[1])}`;
  }).join('')}Z`;
  // leaves curl round the shaded side, thinning towards the light
  let ink = ''; let shade = '';
  for (let i = 0; i < 64; i += 1) {
    const t = r() * TAU; const q = 30 + sqrt(r()) * 62; const x = cos(t) * q; const y = sin(t) * q; const s = (x * 0.55 + y * 0.83) / 90; if (r() > 0.42 + s * 0.75) continue;
    const w = 5 + r() * 6; const tx = -y / q; const ty = x / q;
    ink += `M${f(x - tx * w)},${f(y - ty * w)}q${f(tx * w + (x / q) * w * 0.9)},${f(ty * w + (y / q) * w * 0.9)} ${f(tx * w * 2)},${f(ty * w * 2)}`;
    if (s > 0.25) shade += `M${f(x * 0.95)},${f(y * 0.95)}h.1`;
  }
  return { rim, ink, shade };
}
let crowns = null;

/* ---- a place's mark ------------------------------------------------------ */

const edge = `stroke="${HALO}" stroke-width="5" stroke-linejoin="round" paint-order="stroke"`;
const cross = `<path d="M-5.500-7.500L5.500 7.500M5.500-7.500L-5.500 7.500" stroke="${HALO}" stroke-width="9"/><path d="M-5.500-7.500L5.500 7.500M5.500-7.500L-5.500 7.500" stroke="#111" stroke-width="4.600"/>`;
const MARK = {
  town: '<circle r="8.500" fill="#fffaf0" stroke="#111" stroke-width="2.600"/>',
  village: '<circle r="6" fill="#fffaf0" stroke="#111" stroke-width="2.200"/>',
  stronghold: `<path d="M-8 7v-14h4v3h2.500v-3h3v3h2.500v-3h4v14z" ${edge}/>`,
  ruin: `<path d="M-7 7v-10h4v3h3v-8l4 3v6h4v6z" ${edge}/>`,
  lair: `<path d="M-9 7q0-15 9-15t9 15h-5q0-8-4-8t-4 8z" ${edge}/>`,
};

// fine detail: the icons' colours and the lettering (../fine.js); settlements stay circles
const DRESS = { k: 0.022, ink: '#111', halo: HALO, glow: ['#f6dc7a', 6, 0.7], water: '#5f9fb8', falls: '#fff', cross: '#111',
  own: {
    city: '<circle r="8.500" fill="#fffaf0" stroke="#111" stroke-width="2.600"/><circle r="4" fill="#111"/>',
    town: '<circle r="7.500" fill="#fffaf0" stroke="#111" stroke-width="2.600"/>', village: '<circle r="6" fill="#fffaf0" stroke="#111" stroke-width="2.200"/>',
    hamlet: '<circle r="4.200" fill="#fffaf0" stroke="#111" stroke-width="2.200"/>' } };
const LIGHT = { font: FACE, halo: HALO };
const FACES = {
  region: { ...LIGHT, weight: 700, italic: true, size: 0.5, fill: '#1d5a44', haloWidth: 0.12 },
  water: { ...LIGHT, weight: 600, italic: true, size: 0.28, fill: '#245a75', haloWidth: 0.08 },
  settlement: { ...LIGHT, weight: 600, size: 0.26, fill: INK, haloWidth: 0.08 }, site: { ...LIGHT, weight: 500, size: 0.24, fill: INK, haloWidth: 0.08 },
  road: { ...LIGHT, weight: 500, italic: true, size: 0.21, fill: '#7d1f1a', haloWidth: 0.07 }, track: { ...LIGHT, weight: 500, italic: true, size: 0.21, fill: '#7d1f1a', haloWidth: 0.07 },
  river: { ...LIGHT, weight: 500, italic: true, size: 0.21, fill: '#245a75', haloWidth: 0.07 }, ley: { font: FACE, weight: 600, size: 0.34, spacing: 0.08, fill: '#8a4a86' },
};

/* ---- what lies under a map whatever is painted on it ---------------------- */

let last = {};       // the last map's, so that a stroke of the brush doesn't make it again
function underlay(L, grid, seed, [n1, n2, n3, n4]) {
  const key = [seed, grid.orientation, grid.shifted, grid.first, L.step, L.i0, L.j0, L.nx, L.ny].join();
  if (last.key === key) return last;
  const hexes = new Map(); const hexOf = new Uint32Array(L.size);      // each hex's own number, and the one each point lies in
  L.make((x, y, k) => { const [c, r] = hexAt(grid, x + n1(x * 1.5, y * 1.5) * 0.5, y + n2(x * 1.5, y * 1.5) * 0.5); const name = c * 4096 + r; let n = hexes.get(name); if (n === undefined) { n = hexes.size; hexes.set(name, n); } hexOf[k] = n; return 0; });
  last = {
    key, hexes, hexOf,
    lie: L.blur(L.make((x, y) => n3(x * 0.42 + 9, y * 0.85 + 4 + n1(x * 0.5, y * 0.5) * 0.5)), 0.2),      // the swells of open ground
    swell: L.blur(L.make((x, y) => n2(x * 0.45 + n1(x * 0.4, y * 0.4), y)), 0.2),                          // and of open water
    rough: L.make((x, y) => n3(x * 2.1, y * 2.1)), fine: L.make((x, y) => n4(x * 3.4, y * 3.4)),
  };
  return last;
}

/** Where the frame lies in the sheet's margin; null when `pad` leaves it no room. */
function sheetEdge({ R, width, height, pad }) {
  const u = R / 42; const m = R * 0.38;       // small enough to leave the corner hexes their numbers
  return pad < 0.7 * R ? null : { u, m, across: width - 2 * m, down: height - 2 * m };
}

function draw(ctx) {
  const { R, width: W, height: H, origin: [ox, oy], seed } = ctx;
  const out = []; const add = (s) => { if (s) out.push(s); }; const defs = [];
  const id = (n) => `${ctx.uid}-${n}`; const use = (n) => `url(#${id(n)})`;
  const box = [-ox / R - 0.9, -oy / R - 0.9, (W - ox) / R + 0.9, (H - oy) / R + 0.9];
  const L = lattice(box, 0.065); const { at, index } = L;
  // the drawing's own units, from hex sizes; and back, for a hex's centre
  const X = ([x, y]) => [x * R + ox, y * R + oy];
  const middle = (hex) => { const [x, y] = ctx.centre(hex); return [(x - ox) / R, (y - oy) / R]; };
  const salt = hash(seed) & 0xffff;
  const [n1, n2, n3, n4] = ['a', 'b', 'c', 'd'].map((n) => field(`${seed}:${n}`));

  /* ---- the regions: every edge pushed about by one field ---- */
  const looks = [...ctx.look.values()]; const kinds = ['', ...new Set(looks)]; const code = new Map(kinds.map((k, i) => [k, i]));
  const { hexes, hexOf, lie, rough, fine, swell } = underlay(L, ctx.grid, seed, [n1, n2, n3, n4]);
  const codeOf = new Uint8Array(hexes.size); for (const c of ctx.all) { const n = hexes.get(c.at[0] * 4096 + c.at[1]); if (n !== undefined) codeOf[n] = code.get(c.look); }
  const ground = new Uint8Array(L.size); for (let k = 0; k < L.size; k += 1) ground[k] = codeOf[hexOf[k]];
  const lookAt = (x, y) => kinds[ground[index(x, y)]];
  const any = (is) => looks.some(is);
  const region = (is, soft) => { if (!any(is)) return null; const yes = kinds.map((k) => (is(k) ? 1 : 0)); const inside = new Uint8Array(L.size); for (let k = 0; k < L.size; k += 1) inside[k] = yes[ground[k]]; return L.depth(inside, soft); };
  let wood = region((l) => WOOD.has(l)); const sea = region((l) => l === 'water'); const peak = region((l) => PEAK.has(l));
  const hill = region((l) => HILL.has(l)); const mire = region((l) => MIRE.has(l));
  const v = (a, x, y) => (a ? at(a, x, y) : -4);
  // the rocks and knolls that stand in broken land and in some woods, and clear the trees from round them
  const rocks = []; const knolls = [];
  for (const c of ctx.all) {
    const gap = GAPS[c.look]; if (!gap) continue;
    const r = rng(`${seed}:gap${c.hex}`); const [x, y] = middle(c.at); const turn = r() * TAU;
    for (let i = 0; i < gap[0]; i += 1) { const t = turn + (i * TAU) / gap[0] + (r() - 0.5) * 0.7; (c.look === 'hilly_forest' ? knolls : rocks).push({ hex: `${c.hex}.${i}`, x: x + cos(t) * gap[1], y: y + sin(t) * gap[1] * 0.9, reach: gap[2] * (0.85 + r() * 0.3), turn: r() * Math.PI }); }
  }
  const about = (list) => {
    const a = new Float32Array(L.size).fill(-1.6);
    for (const { x, y, reach } of list) { const m = reach + 0.8; const [i0, i1, j0, j1] = L.within(x - m, y - m, x + m, y + m); for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) { const k = j * L.nx + i; a[k] = max(a[k], reach - hypot(L.x0 + i * L.step - x, L.y0 + j * L.step - y)); } }
    return a;
  };
  const rock = rocks.length ? about(rocks) : null;
  const crag = peak || rock ? L.make((x, y, k) => max(peak ? peak[k] : -4, rock ? rock[k] : -4)) : null;
  if (wood && (rock || knolls.length)) { const cut = about([...rocks, ...knolls]); const whole = wood; wood = L.make((x, y, k) => min(whole[k], -cut[k])); }

  /* ---- the brush and the pen ---- */
  const area = (a, level = 0) => (a ? closed(L.loopsAbove(a, level).map((l) => plain(l, 0.012).map(X))) : '');
  const pen = () => {
    const bins = [[], [], []];
    /** A stroke from (x, y) by (dx, dy), of the pen's `w`th width. */
    const mark = (x, y, dx, dy, w = 0) => { bins[w].push(`M${f(x * R + ox)},${f(y * R + oy)}l${f(dx * R)},${f(dy * R)}`); };
    /** Flecks along a field's contours: `heed(x, y, l)` is how likely one is there. */
    const along = (a, levels, heed, { len = 0.075, heavy = [0.3], tag = 0 } = {}) => L.strokes(a, levels, (x, y, dx, dy, l, i, j) => {
      const s = salt + tag * 64 + l * 5; const k = heed(x, y, l); if (chance(i, j, s) >= k) return;
      const n = len * (0.55 + chance(i, j, s + 1) * 0.8); const tilt = (chance(i, j, s + 2) - 0.5) * 0.35; const w = chance(i, j, s + 3);
      mark(x - dx * n * 0.5, y - dy * n * 0.5, (dx - dy * tilt) * n, (dy + dx * tilt) * n, w < (heavy[l] ?? heavy[0]) * k ? 2 : w > 0.65 ? 0 : 1);
    });
    const drawn = (opacity) => bins.map((d, i) => (d.length ? `<path d="${d.join('')}" stroke="${INK}" stroke-width="${f(max(0.3, [0.019, 0.028, 0.038][i] * R))}" stroke-linecap="round" fill="none" opacity="${opacity}"/>` : '')).join('');
    return { mark, along, drawn };
  };
  const wash = (n, by) => defs.push(`<filter id="${id(n)}" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="${(R * by).toFixed(2)}"/></filter>`);
  wash('wash', 0.34); wash('mist', 0.2); wash('soft', 0.11); wash('dab', 0.045);
  const mottle = (n, fx, fy, octaves, s, matrix) => defs.push(`<filter id="${id(n)}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${fx.toFixed(4)} ${fy.toFixed(4)}" numOctaves="${octaves}" seed="${s}"/><feColorMatrix values="${matrix}"/></filter>`);
  mottle('streak', 0.28 / R, 0.8 / R, 3, 7, '0 0 0 0 .22  0 0 0 0 .5  0 0 0 0 .4  2.3 0 0 0 -1');
  mottle('lift', 0.25 / R, 0.6 / R, 3, 21, '0 0 0 0 1  0 0 0 0 .97  0 0 0 0 .78  0 2.4 0 0 -1.05');
  mottle('grain', 0.6, 0.6, 2, 3, '0 0 0 0 .15  0 0 0 0 .13  0 0 0 0 .08  0 0 1.5 0 -.68');
  const sheet = (n, opacity) => `<rect width="${W}" height="${H}" filter="${use(n)}" opacity="${opacity}"/>`;
  const whole = `maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"`;

  /* ---- the ground ---- */
  add(`<rect width="${W}" height="${H}" fill="${ground.includes(0) ? PAPER : BASE}"/>`);
  const tones = new Map();
  for (const c of ctx.all) { const colour = GROUND[c.look] ?? UNDERWOOD; tones.set(colour, `${tones.get(colour) ?? ''}${closed([ctx.corners(c.at, 1.05)])}`); }
  add(`<g filter="${use('wash')}">${[...tones].map(([colour, d]) => `<path d="${d}" fill="${colour}"/>`).join('')}</g>${sheet('streak', 0.4)}${sheet('lift', 0.7)}`);
  // a hex nobody has painted is bare paper, so the unknown never passes for open country
  if (ground.includes(0)) {
    const blank = L.depth(ground.map((n) => (n ? 0 : 1)));
    add(`<path fill-rule="evenodd" d="${area(blank, -0.04)}" fill="${PAPER}" filter="${use('soft')}"/>`);
  }
  const grass = pen();
  const bare = (x, y) => v(wood, x, y) < -0.22 && v(sea, x, y) < -0.12 && v(crag, x, y) < -0.1 && v(hill, x, y) < -0.05;
  const settled = ctx.places.map((p) => middle(p.hex));
  // stacked arcs of flecks along the lie of the land, in patches
  const steps = Array.from({ length: 22 }, (_, i) => -0.6 + i * 0.055);
  grass.along(lie, steps, (x, y, l) => {
    if (!bare(x, y) || settled.some(([a, b]) => hypot(a - x, b - y) < 0.42)) return 0;
    const look = lookAt(x, y); if (!look) return 0; if (n4(x * 0.9 + steps[l] * 4, y * 1.3) < -0.1) return 0.03;
    return look === 'ice' ? 0 : look === 'desert' || look === 'fields' ? 0.3 : 0.86;
  }, { len: 0.07, heavy: [0.22] });
  // and round the foot of the hills and woods
  if (hill) grass.along(hill, [-0.24, -0.13], (x, y, l) => (lookAt(x, y) && v(wood, x, y) < -0.1 && v(sea, x, y) < -0.12 && v(crag, x, y) < -0.1 && n4(x * 1.2, y * 1.2 + l * 0.1) > -0.05 ? 0.8 : 0), { tag: 1 });
  if (wood) grass.along(wood, [-0.4, -0.3], (x, y, l) => (lookAt(x, y) && v(hill, x, y) < -0.2 && v(sea, x, y) < -0.12 && v(crag, x, y) < -0.1 && n4(x * 1.2, y * 1.2 + l * 0.1) > -0.05 ? 0.8 : 0), { tag: 2 });

  const free = (x, y) => v(wood, x, y) < -0.15 && v(sea, x, y) < -0.12 && v(crag, x, y) < -0.05;
  let crops = '';
  for (const c of ctx.cells) {
    const { look } = c; if (!['desert', 'fields', 'grass', 'swamp', 'bog'].includes(look)) continue;
    const [cx, cy] = middle(c.at); const r = rng(`${seed}:${c.hex}`);
    const strewn = (n, reach, each) => { for (let i = 0; i < n; i += 1) { const t = r() * TAU; const d = sqrt(r()) * reach; const x = cx + cos(t) * d; const y = cy + sin(t) * d; if (free(x, y)) each(x, y); } };
    if (look === 'desert') strewn(26, 0.88, (x, y) => grass.mark(x, y, 0.004, 0, 1));
    else if (look === 'fields') for (const [dx, dy] of [[-0.4, -0.3], [0.3, -0.42], [-0.28, 0.4], [0.42, 0.26]]) {
      const t = -0.25 + (r() < 0.5 ? TAU / 4 : 0) + (r() - 0.5) * 0.3; const colour = ['#cdb068', '#e4cf86', '#a9bb6e'][floor(r() * 3)];
      const q = (a, b) => [cx + dx + a * 0.33 * cos(t) - b * 0.27 * sin(t), cy + dy + a * 0.33 * sin(t) + b * 0.27 * cos(t)];
      if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, b]) => free(...q(a, b)))) continue;
      crops += `<path d="${closed([[q(-1, -1), q(1, -0.92), q(0.95, 1), q(-1, 0.95)].map(X)])}" fill="${colour}"/>`;
      for (let k = -0.85; k < 1; k += 0.28) for (let j = -0.9; j < 0.8; j += 0.3) if (r() < 0.85) { const p = q(j + r() * 0.08, k); const e = q(j + 0.2 + r() * 0.08, k); grass.mark(p[0], p[1], e[0] - p[0], e[1] - p[1]); }
    } else strewn(look === 'grass' ? 11 : 9, 0.8, (x, y) => { for (const [a, b] of [[-0.05, -0.08], [0, -0.12], [0.055, -0.07]]) grass.mark(x + a * 0.4, y, a, b); });
  }
  if (crops) add(`<g filter="${use('dab')}" opacity=".8">${crops}</g>`);
  if (mire) {
    const pool = L.make((x, y, k) => min(mire[k] - 0.05, n3(x * 1.4, y * 1.9) + (kinds[ground[k]] === 'bog' ? -0.2 : -0.06), wood ? -wood[k] - 0.2 : 1, sea ? -sea[k] - 0.15 : 1));
    add(`<path fill-rule="evenodd" d="${area(pool)}" fill="#8fbcc6" opacity=".85" filter="${use('dab')}"/><path fill-rule="evenodd" d="${area(pool, 0.12)}" fill="#c0dde0" opacity=".8" filter="${use('soft')}"/>`);
    grass.along(pool, [-0.08, 0, 0.08], (x, y, l) => (l === 1 ? 0.95 : 0.55), { heavy: [0.1, 0.4, 0.1], tag: 3 });
  }
  // a settlement's ground is cleared, and worn by those who come and go
  let worn = '';
  for (const p of ctx.places) if (p.kind === 'town' || p.kind === 'village') {
    const [x, y] = middle(p.hex); const [a, b] = X([x, y]); const big = p.kind === 'town' ? 1.25 : 1; const r = rng(`${seed}:worn${p.hex}`);
    worn += `<circle cx="${f(a)}" cy="${f(b)}" r="${f(R * 0.4 * big)}" fill="#eadfa9"/>`;
    for (let i = 0; i < 40; i += 1) { const t = (i / 40) * TAU; const s = (0.19 + r() * 0.05) * big; const e = (0.1 + r() * 0.13) * big; if (sin(t * 2 + 1) > -0.55) grass.mark(x + cos(t) * s, y + sin(t) * s, cos(t) * e, sin(t) * e); }
  }
  if (worn) add(`<g filter="${use('soft')}">${worn}</g>`);
  add(grass.drawn(0.74));

  if (any((l) => l === 'ice')) {
    const floe = region((l) => l === 'ice'); const ink = pen();
    add(`<path fill-rule="evenodd" d="${area(floe)}" fill="#8fb9c9" filter="${use('soft')}"/><path fill-rule="evenodd" d="${area(floe, 0.05)}" fill="#f3f8f7" filter="${use('dab')}"/>`);
    ink.along(floe, [0], (x, y) => (bare(x, y) ? 0.85 : 0), { tag: 4 });
    for (const c of ctx.cells) if (c.look === 'ice') {      // cracks that wander and branch
      const r = rng(`${seed}:ice${c.hex}`); const [cx, cy] = middle(c.at);
      for (let i = 0; i < 5; i += 1) {
        let x = cx + (r() - 0.5) * 1.1; let y = cy + (r() - 0.5) * 1.1; let e = r() * TAU;
        for (let k = 0; k < 6; k += 1) { const l = 0.09 + r() * 0.09; const [dx, dy] = [cos(e) * l, sin(e) * l]; const fork = r(); if (v(floe, x + dx, y + dy) > 0.03) { ink.mark(x, y, dx, dy, k < 2 ? 1 : 0); if (fork < 0.4) ink.mark(x + dx, y + dy, cos(e + 1) * 0.09, sin(e + 1) * 0.09); } x += dx; y += dy; e += (r() - 0.5) * 1.5; }
      }
    }
    add(ink.drawn(0.75));
  }

  /* ---- hills ---- */
  if (hill || knolls.length) {
    const laid = knolls.map(({ hex, x, y, turn }) => { const r = rng(`${seed}:knoll${hex}`); const l = 0.2 + r() * 0.14; return { w: 0.15, l, x, y, spine: bent(x, y, turn * 0.6 - 1, 1, l) }; });
    const [sx, sy] = [(salt % 100) * 0.11, floor(salt / 100) * 0.017];       // each map starts somewhere else in the scatter
    if (hill) for (let a = floor((box[0] - sx) / SPREAD); a <= (box[2] - sx) / SPREAD; a += 1) for (let b = floor((box[1] - sy) / SPREAD); b <= (box[3] - sy) / SPREAD; b += 1) for (const m of scatter()) {
      const x = m.x + a * SPREAD + sx; const y = m.y + b * SPREAD + sy; if (v(hill, x, y) < 0.02 || x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
      // one that won't fit whole lies there smaller, or not at all
      for (const k of lookAt(x, y) === 'broken' ? [0.7, 0.5] : [1, 0.7, 0.5]) {
        const w = m.w * k; const spine = bent(x, y, m.turn, m.bend, m.l * k);
        if (spine.some(([p, q]) => v(hill, p, q) < 0.02 || v(wood, p, q) > -w - 0.02 || v(sea, p, q) > -w - 0.14 || v(crag, p, q) > -w - 0.02)) continue;
        laid.push({ x, y, w, l: m.l * k, spine }); break;
      }
    }
    const h = new Float32Array(L.size).fill(-0.6);
    for (const { x, y, w, l, spine } of laid) {
      const m = l / 2 + w + 0.34; const [i0, i1, j0, j1] = L.within(x - m, y - m, x + m, y + m); const legs = spine.slice(1).map(([p, q], k) => { const [a, b] = spine[k]; return [a, b, p - a, q - b, (p - a) ** 2 + (q - b) ** 2 || 1]; });
      for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
        const a = L.x0 + i * L.step; const b = L.y0 + j * L.step; let d = 9;
        for (const [p, q, ux, uy, uu] of legs) { const t = max(0, min(1, ((a - p) * ux + (b - q) * uy) / uu)); d = min(d, (a - p - ux * t) ** 2 + (b - q - uy * t) ** 2); }
        const z = w - sqrt(d); const k = j * L.nx + i; if (z > h[k]) h[k] = z;
      }
    }
    for (let k = 0; k < L.size; k += 1) if (h[k] > -0.4) h[k] += fine[k] * 0.022;
    const shifted = (by) => `transform="translate(${(by * R).toFixed(2)},${(by * 1.3 * R).toFixed(2)})"`;
    if (hill) add(`<path fill-rule="evenodd" d="${area(hill, 0.02)}" fill="#c0a163" opacity=".35" filter="${use('mist')}"/>`);
    add(`<path fill-rule="evenodd" d="${area(h, -0.2)}" fill="#c3a263" opacity=".75" filter="${use('mist')}"/><g filter="${use('soft')}"><path fill-rule="evenodd" d="${area(h, -0.1)}" fill="#8f6a34" opacity=".5" ${shifted(0.05)}/></g>`);
    add(`<g filter="${use('dab')}">${MOUND.map(([level, colour, by]) => `<path fill-rule="evenodd" d="${area(h, level)}" fill="${colour}" ${shifted(by)}/>`).join('')}</g>`);
    // rings of flecks, thicker on the side away from the light
    const ink = pen(); const rings = [[-0.115, 0.5, 0.3], [-0.055, 0.68, 0.3], [0.004, 0.74, 0.5], [0.04, 0, 0.42]];
    ink.along(h, rings.map(([l]) => l), (x, y, l) => { if (v(wood, x, y) > -0.06 || v(sea, x, y) > -0.08 || v(crag, x, y) > 0) return 0; const [a, b] = L.slope(h, x, y); return rings[l][1] - rings[l][2] * (a * 0.5 + b * 0.86); }, { len: 0.066, heavy: [0.1, 0.2, 0.6, 0], tag: 5 });
    add(ink.drawn(0.86));
  }

  /* ---- mountains: the ink falls away from a crest and its spurs ---- */
  if (crag) mountains();
  function mountains() {
    const crests = [];       // {points, top (its height), rank (0 the crest, 1 a spur, 2 a spur's own)}
    const jagged = (r, [ax, ay], [bx, by], n, k) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; const w = i && i < n ? (r() - 0.5) * 2 * k : 0; return [ax + (bx - ax) * t - (by - ay) * w, ay + (by - ay) * t + (bx - ax) * w]; });
    const out2 = ([x, y], t, l) => [x + cos(t) * l, y + sin(t) * l];
    const tops = new Map();
    for (const c of ctx.all) if (PEAK.has(c.look)) { const r = rng(`${seed}:top${c.hex}`); const [x, y] = middle(c.at); const k = c.look === 'volcano' ? 0 : 1; tops.set(c.hex, { hex: c.hex, at: c.at, p: [x + (r() - 0.5) * 0.6 * k, y + (r() - 0.5) * 0.5 * k], turns: [] }); }
    // a crest joins two summits side by side, but of any three only the two likeliest pairs
    const near = (t) => neighbours({ ...ctx.grid, frame: null, cols: 1e6, rows: 1e6, first: -5e5 }, t.at).map(([, n]) => tops.get(labelOf(n, ctx.scheme))).filter(Boolean);
    const pair = (a, b) => (a.hex < b.hex ? `${a.hex}-${b.hex}` : `${b.hex}-${a.hex}`);
    const cost = (a, b) => Math.abs(b.p[1] - a.p[1] + (b.p[0] - a.p[0]) * 0.3) * 0.5 + rng(`${seed}:join${pair(a, b)}`)() * 1.1;
    for (const a of tops.values()) { const round1 = near(a); for (const b of round1) {
      if (a.hex > b.hex) continue; const own = cost(a, b); const both = near(b); if (own > 1.6 || round1.some((c) => both.includes(c) && cost(a, c) < own && cost(b, c) < own)) continue;
      const r = rng(`${seed}:crest${pair(a, b)}`); const turn = Math.atan2(b.p[1] - a.p[1], b.p[0] - a.p[0]); const points = jagged(r, a.p, b.p, 9, 0.085);
      a.turns.push(turn); b.turns.push(turn + Math.PI); crests.push({ points, top: 1, rank: 0 });
      for (const i of [3, 6]) { const [side, lean, l] = [r(), r(), r()]; if (r() < 0.75) crests.push({ points: jagged(r, points[i], out2(points[i], turn + (side < 0.5 ? 1 : -1) * (0.95 + lean * 0.5), 0.3 + l * 0.35), 5, 0.1), top: 0.9, rank: 1 }); }
    } }
    for (const { hex, p, turns } of tops.values()) {
      const start = rng(`${seed}:lone${hex}`); if (!turns.length) for (const t of [-0.9 + start(), -0.9 + start() + Math.PI]) { turns.push(t); crests.push({ points: jagged(start, p, out2(p, t, 0.55), 5, 0.09), top: 1, rank: 0 }); }
      for (let i = 0; i < 7; i += 1) {
        const r = rng(`${seed}:spur${hex}.${i}`); const t = (i / 7) * TAU + r() * 0.8; if (turns.some((o) => cos(o - t) > 0.81)) continue;
        turns.push(t); const l = 0.42 + r() * 0.36; const half = out2(p, t, l / 2); crests.push({ points: jagged(r, p, out2(p, t, l), 6, 0.1), top: 0.94, rank: 1 });
        if (r() < 0.6) crests.push({ points: jagged(r, half, out2(half, t + (r() < 0.5 ? 0.75 : -0.75), l / 2), 4, 0.1), top: 0.75, rank: 2 });
      }
    }
    for (const { hex, x, y, reach, turn } of rocks) { const r = rng(`${seed}:rock${hex}`); const t = turn * 0.5 - 0.8; const l = reach * 0.75; crests.push({ points: jagged(r, out2([x, y], t, -l), out2([x, y], t, l), 5, 0.12), top: 0.6, rank: 1 }, { points: jagged(r, [x, y], out2([x, y], t + TAU / 4, l * 0.8), 3, 0.1), top: 0.5, rank: 2 }); }
    // each spot falls away from whichever crest stands highest over it
    const rise = new Float32Array(L.size).fill(-9); const fx = new Float32Array(L.size); const fy = new Float32Array(L.size);
    for (const { points, top, rank } of crests) for (let s = 0; s + 1 < points.length; s += 1) {
      const [ax, ay] = points[s]; const ux = points[s + 1][0] - ax; const uy = points[s + 1][1] - ay; const uu = ux * ux + uy * uy || 1; const high = top - (rank ? (s / points.length) * 0.35 : 0);
      const [i0, i1, j0, j1] = L.within(min(ax, ax + ux) - 0.95, min(ay, ay + uy) - 0.95, max(ax, ax + ux) + 0.95, max(ay, ay + uy) + 0.95);
      for (let j = j0; j <= j1; j += 1) for (let i = i0, k = j * L.nx + i0; i <= i1; i += 1, k += 1) {
        const px = L.x0 + i * L.step - ax; const py = L.y0 + j * L.step - ay; const t = max(0, min(1, (px * ux + py * uy) / uu)); const dx = px - ux * t; const dy = py - uy * t; const d = sqrt(dx * dx + dy * dy); const z = high - d * 1.1;
        if (z > rise[k]) { rise[k] = z; fx[k] = d ? dx / d : 0; fy[k] = d ? dy / d : 0; }
      }
    }
    const lit = L.blur(L.make((x, y, k) => (rise[k] < -8 ? 0 : -(fx[k] * 0.52 + fy[k] * 0.85) * (0.62 + rise[k] * 0.4) + fine[k] * 0.16)), 0.05, 1);
    const foot = L.make((x, y, k) => (crag[k] < -0.6 ? crag[k] : crag[k] + rough[k] * 0.14 - (sea ? max(0, sea[k] + 0.12) * 3 : 0)));
    const [bright, dim] = [L.make((x, y, k) => (foot[k] < -0.35 ? -1 : lit[k])), L.make((x, y, k) => (foot[k] < -0.35 ? -1 : -lit[k]))];
    defs.push(`<mask id="${id('peaks')}" ${whole}><path fill-rule="evenodd" d="${area(foot, 0.07)}" fill="#fff" filter="${use('soft')}"/></mask>`);
    add(`<g filter="${use('mist')}"><path fill-rule="evenodd" d="${area(foot)}" fill="#7d6238" opacity=".6" transform="translate(${f(R * 0.05)},${f(R * 0.09)})"/></g>`);
    add(`<g mask="${use('peaks')}"><path fill-rule="evenodd" d="${area(foot, -0.2)}" fill="#b9b2a4"/><g filter="${use('dab')}">${LIT.map(([l, c]) => `<path fill-rule="evenodd" d="${area(bright, l)}" fill="${c}"/>`).join('')}${SHADED.map(([l, c]) => `<path fill-rule="evenodd" d="${area(dim, l)}" fill="${c}"/>`).join('')}</g></g>`);
    const ink = pen();
    for (let j = 1; j < L.ny - 1; j += 1) for (let i = 1; i < L.nx - 1; i += 1) {
      const k = j * L.nx + i; const e = foot[k]; if (e < -0.02) continue;
      const [gi, gj] = [i + L.i0, j + L.j0]; const s = lit[k]; const high = max(0, rise[k]); const dark = s < -0.06;
      if (chance(gi, gj, salt + 900) > (dark ? 0.36 + high * 0.52 : 0.075 + high * high * 0.38) * (e < 0.12 ? 0.5 : 1)) continue;
      const l = (dark ? 0.075 : 0.05) * (0.6 + chance(gi, gj, salt + 901) * 0.9); const w = (chance(gi, gj, salt + 902) - 0.5) * 0.45;
      ink.mark(L.x0 + (i + chance(gi, gj, salt + 903)) * L.step, L.y0 + (j + chance(gi, gj, salt + 904)) * L.step, (fx[k] - fy[k] * w) * l, (fy[k] + fx[k] * w) * l, s < -0.3 && chance(gi, gj, salt + 905) < 0.16 ? 1 : 0);
    }
    ink.along(foot, [-0.15, -0.06], (x, y) => (v(sea, x, y) > -0.1 || v(wood, x, y) > -0.02 || v(hill, x, y) > 0.05 ? 0 : 0.45), { heavy: [0.1], tag: 6 });
    add(ink.drawn(0.8));
    const drawn = ['', '', ''];
    for (const { points, rank } of crests) { let run = []; const end = () => { if (run.length > 1) drawn[rank] += open(run.map(X)); run = []; }; for (const p of points) if (v(foot, p[0], p[1]) < 0.03) end(); else run.push(p); end(); }
    add(drawn.map((d, i) => (d ? `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f(R * [0.042, 0.029, 0.021][i])}" stroke-linecap="round" stroke-linejoin="round" opacity=".92"/>` : '')).join(''));
    for (const c of ctx.cells) if (c.look === 'volcano') {
      const [x, y] = ctx.centre(c.at); const ring = (rx, ry, how) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(R * rx)}" ry="${f(R * ry)}" ${how}/>`;
      add(`<g filter="${use('soft')}">${ring(0.24, 0.17, 'fill="#e8853a" opacity=".9"')}<path d="M${f(x)},${f(y)}q${f(R * 0.2)},${f(-R * 0.35)} ${f(R * 0.75)},${f(-R * 0.5)}q${f(R * 0.35)},${f(R * 0.25)} ${f(-R * 0.1)},${f(R * 0.4)}z" fill="#fff" opacity=".85"/></g>${ring(0.13, 0.085, `fill="#c93a1e" stroke="${INK}" stroke-width="${f(R * 0.03)}"`)}${ring(0.06, 0.035, 'fill="#ffce62"')}`);
    }
  }

  /* ---- rivers, then the water over their ends ---- */
  const course = { amp: 0.62, wiggles: 2.1 };
  const river = network(ctx, 'river', { ...course, layers: [{ stroke: INK, width: 0.135 }, { stroke: '#8dbbd6', width: 0.09 }, { stroke: '#c3e2ee', width: 0.04 }] });
  if (river) {
    const ink = pen();
    for (const { route, points } of lines(ctx, 'river', course.amp, course.wiggles)) {
      const r = rng(`${seed}:bank${route.id ?? route.hexes.join('')}`); const along = points.map(([x, y]) => [(x - ox) / R, (y - oy) / R]);
      for (let i = 0; i + 1 < along.length; i += 1) for (const side of [-0.15, 0.15]) { const [x, y] = along[i]; const dx = along[i + 1][0] - x; const dy = along[i + 1][1] - y; const l = hypot(dx, dy) || 1; const [go, n] = [r(), 0.04 + r() * 0.04]; const a = x - (dy / l) * side; const b = y + (dx / l) * side; if (go < 0.72 && v(sea, a, b) < -0.1) ink.mark(a, b, (dx / l) * n, (dy / l) * n, go < 0.36 ? 1 : 0); }
    }
    add(`<g filter="${use('dab')}">${network(ctx, 'river', { ...course, layers: [{ stroke: '#5f5a36', width: 0.3, opacity: 0.4 }] })}</g>${ink.drawn(0.8)}${river}`);
  }
  if (sea) {
    const d = area(sea); const shoal = L.make((x, y, k) => (sea[k] < -0.1 ? sea[k] : sea[k] + rough[k] * 0.07));
    defs.push(`<clipPath id="${id('sea')}"><path clip-rule="evenodd" d="${d}"/></clipPath>`);
    add(`<path d="${d}" fill="none" stroke="#6e6238" stroke-width="${f(R * 0.3)}" opacity=".5" filter="${use('soft')}"/><path d="${d}" fill="#a3ccd6" fill-rule="evenodd" data-water=""/>`);
    add(`<g clip-path="${use('sea')}"><path fill-rule="evenodd" d="${area(sea, 0.5)}" fill="#74aabf" filter="${use('wash')}"/><path d="${d}" fill="none" stroke="#dcefee" stroke-width="${f(R * 0.32)}" opacity=".85" filter="${use('soft')}"/>${sheet('streak', 0.3)}${sheet('lift', 0.45)}</g>`);
    // waves follow the shore, breaking up as they leave it, and roll on over the deeps
    const ink = pen();
    ink.along(shoal, [0.11, 0.21, 0.33, 0.48, 0.66], (x, y, l) => (n4(x * 1.3 + l * 3, y * 1.3) > -0.42 + l * 0.13 ? 0.94 - l * 0.05 : 0.06), { len: 0.095, heavy: [0.45, 0.37, 0.29, 0.21, 0.13], tag: 7 });
    const swells = Array.from({ length: 10 }, (_, i) => -0.5 + i * 0.1 + 0.013);
    ink.along(swell, swells, (x, y, l) => (at(sea, x, y) > 0.8 && n3(x * 0.9 + 30 + l * 0.5, y * 1.3) > 0.08 ? 0.92 : 0), { len: 0.09, heavy: [0.2], tag: 8 });
    add(`${ink.drawn(0.8)}<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f(R * 0.04)}" stroke-linejoin="round"/>`);
  }

  /* ---- woods ---- */
  if (wood) {
    if (any((l) => l === 'boggy_forest')) {      // a wet wood stands over its own pools
      const pool = L.blur(L.make((x, y, k) => (kinds[ground[k]] === 'boggy_forest' ? min(wood[k] - 0.12, n3(x * 2.1, y * 2.6) - 0.02) : -1)), 0.08); const ink = pen(); ink.along(pool, [0], () => 0.85, { tag: 9 });
      add(`<path fill-rule="evenodd" d="${area(pool)}" fill="#7fb0b8" filter="${use('dab')}"/><path fill-rule="evenodd" d="${area(pool, 0.1)}" fill="#bcdbdc" opacity=".8" filter="${use('soft')}"/>${ink.drawn(0.8)}`);
    }
    const trees = []; const gap = 0.4; const row = gap * 0.92; const glade = (x, y) => n4(x * 1.3 + 5, y * 1.3) > -0.02;
    for (let j = floor(box[1] / row) - 1; j < box[3] / row + 1; j += 1) for (let i = floor(box[0] / gap) - 1; i < box[2] / gap + 1; i += 1) {
      const c = (n) => chance(i, j, salt + 950 + n); const x = (i + (j & 1) * 0.5 + (c(0) - 0.5) * 0.55) * gap; const y = (j + (c(1) - 0.5) * 0.5) * row; const s = 0.18 + c(2) ** 1.5 * 0.19; const e = at(wood, x, y);
      if (x < box[0] || y < box[1] || x > box[2] || y > box[3] || e < 0.05 || v(sea, x, y) > -s - 0.03 || v(peak, x, y) > -s * 0.4) continue;
      const look = lookAt(x, y); if ((look === 'open_forest' && glade(x, y)) || (look === 'boggy_forest' && n3(x * 2.1, y * 2.6) > 0.14)) continue;
      trees.push({ p: X([x, y]), s: (e < 0.24 ? s * 0.88 : s) * R, n: SPIKY.has(look) ? ROUND + floor(c(3) * SPIKED) : floor(c(3) * ROUND), look: CROWN[look] ? look : 'forest', over: c(4) });
    }
    crowns ??= Array.from({ length: ROUND + SPIKED }, (_, i) => crown(i, i >= ROUND));
    for (const n of new Set(trees.map((t) => t.n))) { const { rim, ink, shade } = crowns[n]; defs.push(`<path id="${id(`rim${n}`)}" d="${rim}"/><g id="${id(`crown${n}`)}"><path d="${rim}"/><path d="${shade}" stroke="#23483a" stroke-width="26" stroke-linecap="round" opacity=".28"/><path d="${ink}" fill="none" stroke="#13221a" stroke-width="5.500" stroke-linecap="round" opacity=".8"/><path d="${rim}" fill="none" stroke="#1d3a2d" stroke-width="7" opacity=".38"/></g>`); }
    for (const look of new Set(trees.map((t) => t.look))) { const [a, b, c] = CROWN[look]; defs.push(`<radialGradient id="${id(look)}" cx=".4" cy=".36" r=".68"><stop offset="0" stop-color="${a}"/><stop offset=".2" stop-color="${a}"/><stop offset=".62" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`); }
    const set = (part, t, how = '') => `<use href="#${id(`${part}${t.n}`)}" transform="translate(${f(t.p[0])},${f(t.p[1])}) scale(${(t.s / 100).toFixed(3)})"${how}/>`;
    // the dark under the leaves, never where the wood is thin
    const under = area(L.make((x, y, k) => { const look = kinds[ground[k]]; return look === 'open_forest' || look === 'boggy_forest' ? -0.1 : min(wood[k] - 0.32, sea ? -sea[k] - 0.5 : 9, peak ? -peak[k] - 0.2 : 9); }));
    const dots = trees.map(({ p: [x, y], s }) => `M${f(x - s)},${f(y)}a${f(s)},${f(s)} 0 1 0 ${f(s * 2)},0a${f(s)},${f(s)} 0 1 0 ${f(-s * 2)},0z`).join('');
    add(`<g filter="${use('soft')}"><path d="${dots}" fill="#2a2614" opacity=".55" transform="translate(${f(R * 0.08)},${f(R * 0.12)})"/></g><g fill="#14201a" stroke="#14201a" stroke-width="15" stroke-linejoin="round">${trees.map((t) => set('rim', t)).join('')}</g><path fill-rule="evenodd" d="${under}" fill="#3a6a54"/>`);
    add(trees.sort((a, b) => a.over - b.over).map((t) => set('crown', t, ` fill="${use(t.look)}"`)).join(''));
  }

  /* ---- a hex's own things: toadstools and a walled city ---- */
  let caps = ''; let town = ''; let floors = '';
  for (const c of ctx.cells) if (c.look === 'fungal_forest' || c.look === 'city') {
    const r = rng(`${seed}:own${c.hex}`); const [cx, cy] = middle(c.at);
    if (c.look === 'fungal_forest') for (let i = 0; i < 6; i += 1) {
      const t = (i / 6) * TAU + r(); const d = 0.25 + r() * 0.45; const [x, y] = X([cx + cos(t) * d, cy + sin(t) * d * 0.9]); const k = (R * (0.13 + r() * 0.07)) / 10;
      caps += `<g transform="translate(${f(x)},${f(y)}) scale(${k.toFixed(2)})"><ellipse cx="1.500" cy="9" rx="8" ry="2.600" fill="#1c2015" opacity=".45"/><path d="M-2.500 0q.8 5-.8 8.500h6.600q-1.600-3.500-.8-8.500z" fill="#efe6cf" stroke="${INK}" stroke-width="1.300"/><path d="M-10 1.500q-.5-10.500 10-10.500t10 10.500q-10 4-20 0z" fill="${r() < 0.4 ? '#b9604f' : '#d8bfa0'}" stroke="${INK}" stroke-width="1.500"/><path d="M-3-2h.1M3-4.500h.1M5.500.2h.1" stroke="#fff4dc" stroke-width="2.600" stroke-linecap="round"/></g>`;
    } else {
      const [x, y] = X([cx, cy]); floors += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * 0.66)}"/>`;
      const wall = Array.from({ length: 11 }, (_, i) => { const t = (i / 11) * TAU; const q = 0.6 + (r() - 0.5) * 0.1; return X([cx + cos(t) * q, cy + sin(t) * q * 0.94]); });
      town += `<path d="${closed([wall])}" fill="none" stroke="${INK}" stroke-width="${f(R * 0.075)}" stroke-linejoin="round"/><path d="${closed([wall])}" fill="none" stroke="#cfc6b2" stroke-width="${f(R * 0.035)}"/>${wall.map(([a, b]) => `<circle cx="${f(a)}" cy="${f(b)}" r="${f(R * 0.052)}" fill="#e4dcc8" stroke="${INK}" stroke-width="${f(R * 0.02)}"/>`).join('')}`;
      // roofs in rings, with four streets between them
      for (const [q, n] of [[0.18, 5], [0.33, 9], [0.47, 14]]) for (let i = 0; i < n; i += 1) {
        const t = ((i + (r() - 0.5) * 0.3) / n) * TAU; const w = R * (0.1 + r() * 0.04); const h = R * (0.065 + r() * 0.025); const roof = ['#a5644c', '#b57a55', '#8e6a55', '#c08d62'][floor(r() * 4)]; if (Math.abs(sin(t * 2)) < 0.14) continue;
        const [a, b] = X([cx + cos(t) * q, cy + sin(t) * q * 0.94]); town += `<g transform="translate(${f(a)},${f(b)}) rotate(${f((t * 360) / TAU + 90)})"><path d="M${f(-w / 2)},${f(-h / 2)}h${f(w)}v${f(h)}h${f(-w)}z" fill="${roof}" stroke="${INK}" stroke-width="${f(R * 0.016)}"/></g>`;
      }
    }
  }
  if (floors) add(`<g filter="${use('soft')}" fill="#eadfb4">${floors}</g>${town}`);
  add(caps);
  add(network(ctx, 'ley', { amp: 0, wiggles: 1, layers: [{ stroke: '#8a4a86', width: 0.045, opacity: 0.55 }] }));
  // a river shows where it runs through a wood
  if (river && wood) { defs.push(`<mask id="${id('dry')}" ${whole}><rect width="${W}" height="${H}" fill="#fff"/>${sea ? `<path fill-rule="evenodd" d="${area(sea, -0.02)}" fill="#000"/>` : ''}</mask>`); add(`<g mask="${use('dry')}">${river}</g>`); }

  // lakes drawn by hand, over whatever grows there
  const pools = lakePath(ctx);
  if (pools) {
    defs.push(`<clipPath id="${id('lakes')}"><path d="${pools}"/></clipPath>`);
    add(`<path d="${pools}" fill="none" stroke="#4d4a2a" stroke-width="${f(R * 0.2)}" opacity=".45" filter="${use('soft')}"/><path d="${pools}" fill="#8fbfce" data-lake=""/><g clip-path="${use('lakes')}"><path d="${pools}" fill="none" stroke="#dcefee" stroke-width="${f(R * 0.22)}" opacity=".85" filter="${use('soft')}"/></g><path d="${pools}" fill="none" stroke="${INK}" stroke-width="${f(R * 0.035)}" stroke-linejoin="round"/>`);
  }

  /* ---- the paper, the grid, the ways and the lettering ---- */
  add(`${sheet('grain', 0.3)}`);
  // the land fades into the paper before it meets the frame, most at the corners
  const edge = sheetEdge(ctx);
  if (edge) {
    const { m, u, across, down } = edge; const c = 74 * u;
    add(`<g filter="${use('wash')}" fill="${HAZE}"><path fill-rule="evenodd" d="M${f(-R)},${f(-R)}H${f(W + R)}V${f(H + R)}H${f(-R)}ZM${f(m + 14 * u)},${f(m + 14 * u)}v${f(down - 28 * u)}h${f(across - 28 * u)}v${f(28 * u - down)}Z" opacity=".85"/>`
      + `<path d="${[[m, m, 1, 1], [m + across, m, -1, 1], [m, m + down, 1, -1], [m + across, m + down, -1, -1]].map(([x, y, a, b]) => `M${f(x)},${f(y)}h${f(a * c)}q${f(-a * c * 0.15)},${f(b * c * 0.85)} ${f(-a * c)},${f(b * c)}z`).join('')}"/></g>`);
  }
  const dim = { fill: '#eef5dc', halo: '#1d3a2c' };
  const grid = gridAndNumbers(ctx, { stroke: '#1c2418', opacity: 0.42, width: 0.017, fill: '#3a3a2a', halo: HALO, haloWidth: 0.045, size: 0.19, weight: 500, font: FACE, on: Object.fromEntries([...WOOD].map((l) => [l, dim])) });
  add(network(ctx, 'track', { amp: 0.3, wiggles: 1.1, layers: [{ stroke: HALO, width: 0.13, opacity: 0.9 }, { stroke: '#a8322a', width: 0.066, dash: [0.001, 0.118] }] }));
  add(network(ctx, 'road', { amp: 0.28, wiggles: 0.9, layers: [{ stroke: HALO, width: 0.145 }, { stroke: '#a62a24', width: 0.068 }] }));
  add(grid);
  // a region's name takes the colour of its ground, and leans across it
  const tint = (l) => (WOOD.has(l) ? '#1d5a44' : l === 'water' || MIRE.has(l) ? '#22577c' : HILL.has(l) || PEAK.has(l) ? '#553a1c' : INK);
  add(marks(ctx, { font: FACE, ink: INK, halo: HALO, here: '#c2231b', hereHalo: '#fffbe9', fine: { dress: DRESS, faces: FACES }, nameAt: (x, y) => [x, y + R * 0.44],
    mark: (kind, x, y) => `<g transform="translate(${f(x)},${f(y)}) scale(${(R * 0.0165).toFixed(3)})" data-place="${kind}">${MARK[kind] ?? cross}</g>`,
    name: { size: 0.34, weight: 500, haloWidth: 0.1 },
    label: ({ hex }) => ({ size: 0.62, weight: 700, italic: true, fill: tint(ctx.look.get(hex)), haloWidth: 0.14, turn: -8 }) }));
  if (edge) {
    const { m, u, across, down } = edge; const ring = `M0,0H${W}V${H}H0ZM${f(m)},${f(m)}v${f(down)}h${f(across)}v${f(-down)}Z`;
    mottle('age', 0.012 / u, 0.018 / u, 4, 11, '0 0 0 0 .32  0 0 0 0 .2  0 0 0 0 .1  2.6 0 0 0 -1.05');
    defs.push(`<clipPath id="${id('ring')}"><path clip-rule="evenodd" d="${ring}"/></clipPath>`);
    add(`<g data-frame="" pointer-events="none"><g clip-path="${use('ring')}"><rect width="${W}" height="${H}" fill="${MARGIN}"/>${sheet('age', 0.6)}<path d="M0,0H${W}V${H}H0Z" fill="none" stroke="#4a3018" stroke-width="${f(12 * u)}" opacity=".5" filter="${use('soft')}"/></g>`
      + `<g transform="translate(${f(m)},${f(m)})">${ornateFrame(across, down, { size: u })}</g></g>`);
  }
  return `<defs>${defs.join('')}</defs>${out.join('')}`;
}

export default { id: 'modern-setting', name: 'Modern Setting', pad: 0.95, draw, dress: DRESS, ways: { river: [0.62, 2.1], track: [0.3, 1.1], road: [0.28, 0.9] } };      // a margin wide enough for its frame
