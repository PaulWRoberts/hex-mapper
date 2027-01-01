// Classic Setting: a hex map in the manner of the printed setting maps of the
// 1990s, in our own game-neutral style. Every hex is one flat colour to its
// edges and carries one small symbol, the same in every hex of its kind, as a
// printer's plates laid them down. A heavy hex line shows through everything.
// Water alone ignores the hexes: its shore is one smooth curve. Rivers are the
// water's own blue, roads heavy black lines, tracks round black dots, and
// places black silhouettes standing on the foot of their hex. The sheet is
// framed in two rows of cracked stone bars, and the country runs out to it.
//
// Symbols are drawn once, in units of a hex's size round 0, 0, and used many times.

import { corners as unitCorners, label as labelOf, neighbours as around } from '../grid.js';
import { inLake, lakePath, shores } from '../fine.js';
import { closed, loops, open, smooth } from '../outline.js';
import { field, rng } from '../random.js';
import { gridAndNumbers, lines, marks, network } from './common.js';

const PAPER = '#fbfaf4';
const INK = '#14130f';
const SERIF = "Alegreya, 'Book Antiqua', Georgia, serif";
const RED = '#d9262b';
const WATER = '#69aefa';
const SHORE = '#3f7cc8';
const LEAF = '#1f6440';       // the woods' and grasses' second ink
const REED = '#2d7a62';       // the wet grounds'
const STONE = '#6f8488';      // the frame's bars
// each kind of ground's printed colour
const PLATE = {
  clear: '#78ab58', grass: '#dfe94e', fields: '#a4c65a', city: '#78ab58',
  forest: '#5f9845', dense_forest: '#467f38', open_forest: '#78ab58', pine_forest: '#4c8567', thorny_forest: '#84983f',
  fungal_forest: '#96a45c', boggy_forest: '#6fa583', craggy_forest: '#578f40', hilly_forest: '#5f9845', jungle: '#5f9a42',
  hills: '#dba93c', broken: '#b89d4e', mountains: '#965f2e', volcano: '#965f2e', desert: '#f2c04c', ice: '#c9c5be',
  swamp: '#c4e08e', bog: '#86b294',
};
const f = (n) => n.toFixed(1);
const n3 = (n) => String(Math.round(n * 1000) / 1000);

/* ---- the symbols ------------------------------------------------------ */

const poly = (points) => `M${points.map(([x, y]) => `${n3(x)},${n3(y)}`).join('L')}Z`;
const fill = (d, ink = INK) => `<path d="${d}" fill="${ink}"/>`;
const line = (d, w, ink = INK) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const at = (x, y, k, body) => `<g transform="translate(${n3(x)} ${n3(y)}) scale(${n3(k)})">${body}</g>`;

// one fold of a hill: a pen line over a low crest, its near side in shade
const fold = (ink = INK) => line('M-.46,.07C-.32,.05 -.2,-.05 -.07,-.1C.02,-.09 .07,.01 .17,-.01C.26,-.04 .34,.02 .46,.02', 0.03, ink)
  + fill('M-.33,.1C-.24,.07 -.15,.01 -.07,-.03L-.1,.03L-.02,.03L-.09,.08L-.05,.1L-.2,.12Z', ink);
// a peak lit from the right: its left face black and torn, the ridge a thin line
const summit = fill('M0,-.5L-.05,-.27L-.02,-.2L-.1,.02L-.05,.06L-.17,.24L-.15,.33L-.29,.27L-.37,.36L-.3,.12L-.2,-.08L-.17,-.2Z')
  + line('M0,-.5C.05,-.36 .13,-.28 .17,-.16C.23,-.08 .28,.04 .37,.13', 0.028);
// a mountain's: broader, its foot running out in spurs
const massif = fill('M.02,-.5L-.02,-.3L.03,-.2L-.05,-.06L.0,.04L-.1,.16L-.06,.28L-.2,.2L-.28,.35L-.33,.22L-.46,.33L-.36,.08L-.26,.0L-.24,-.14L-.13,-.24Z')
  + line('M.02,-.5C.08,-.34 .16,-.3 .2,-.16C.27,-.09 .32,.03 .43,.12', 0.03) + line('M.1,-.12L.07,.02L.12,.1M.24,.02L.22,.12', 0.022);
// a broadleaf's crown: a scalloped ring, heavy and hatched on its shaded side
function crown(seed, r, ink) {
  const rnd = rng(seed); const lobes = 8; let ring = ''; let shade = '';
  const p = (a, k) => `${n3(Math.cos(a) * r * k)},${n3(Math.sin(a) * r * k * 0.92)}`;
  for (let i = 0; i <= lobes; i += 1) {
    const a = 0.3 + (i * Math.PI * 2) / lobes;
    ring += i ? `A${n3(r * 0.42)},${n3(r * 0.42)} 0 0 1 ${p(a, i === lobes ? 1 : 0.92 + ((i * 7) % 3) * 0.06)}` : `M${p(a, 1)}`;
  }
  // leaves massed at the lower left, thinning to the light
  for (let i = 0; i < 9; i += 1) {
    const a = 1.5 + i * 0.29; const k = 0.86 - rnd() * 0.12; const s = r * (0.17 + rnd() * 0.1);
    const x = Math.cos(a) * r * k; const y = Math.sin(a) * r * k * 0.92;
    shade += `M${n3(x - s)},${n3(y)}a${n3(s)},${n3(s * 0.85)} 0 1 0 ${n3(2 * s)},0a${n3(s)},${n3(s * 0.85)} 0 1 0 ${n3(-2 * s)},0`;
  }
  const dabs = [[-0.32, -0.05], [-0.05, 0.35], [0.1, -0.35], [0.38, 0.1]].map(([x, y]) => `M${n3((x - 0.12) * r)},${n3(y * r)}q${n3(0.12 * r)},${n3(-0.16 * r)} ${n3(0.24 * r)},0`).join('');
  return `${line(`${ring}Z`, 0.036, ink)}${fill(shade, ink)}${line(dabs, 0.032, ink)}`;
}
const broadleaf = (seed, ink = LEAF, r = 0.27) => at(0, -0.12, 1, crown(seed, r, ink))
  + fill(`M-.05,${n3(r - 0.18)}L-.035,.3L-.11,.37L.13,.37L.05,.3L.045,${n3(r - 0.18)}Z`, ink);
const pine = fill('M0,-.42L.05,-.2L.02,-.21L.1,-.02L.05,-.04L.16,.2L.03,.17L.03,.32L-.03,.32L-.03,.17L-.16,.2L-.06,-.04L-.1,-.02L-.02,-.21L-.05,-.2Z', '#0f5c4c');
const palm = (() => {
  const fronds = [[-0.3, 0.1], [-0.31, -0.06], [-0.14, -0.2], [0.13, -0.21], [0.31, -0.07], [0.29, 0.1]]
    .map(([x, y]) => `M0,0Q${n3(x * 0.6)},${n3(y - 0.13)} ${n3(x)},${n3(y)}Q${n3(x * 0.55)},${n3(y - 0.01)} 0,.03Z`).join('');
  return at(0.03, -0.2, 1, fill(fronds, LEAF)) + fill('M.01,-.2Q-.04,.08 -.04,.34L.03,.34Q.02,.08 .055,-.2Z', LEAF) + line('M-.16,.36Q0,.31 .17,.36', 0.03, LEAF);
})();
const tuft = (ink = LEAF) => line('M-.17,.03Q-.13,-.05 -.2,-.1M-.1,.03Q-.08,-.09 -.12,-.17M-.03,.03V-.22M.04,.03Q.03,-.09 .09,-.18M.11,.03Q.1,-.05 .18,-.1M-.22,.05H.18', 0.026, ink);
// a reed bed: a dark clump at the water's foot, its blades and one bulrush
const reeds = (ink = REED) => fill('M-.13,.12Q-.13,.02 -.05,-.02Q.02,-.1 .06,0Q.15,.04 .12,.13Q0,.19 -.13,.12Z', ink)
  + line('M-.06,.02Q-.09,-.1 -.17,-.17M-.02,0Q-.05,-.14 -.08,-.25M.03,0V-.2M.07,.02Q.12,-.07 .17,-.11M-.2,.17H-.02M.05,.2H.22', 0.024, ink)
  + line('M.03,-.24V-.35', 0.06, ink);
// bare rock, all outline: a jagged crest over tumbled stones
const outcrop = (ink = INK) => line('M-.45,-.08L-.36,-.16L-.31,-.12L-.18,-.3L-.12,-.24L-.02,-.42L.05,-.3L.1,-.33L.2,-.17L.27,-.2L.42,-.05', 0.03, ink)
  + line('M-.02,-.4L-.07,-.26L-.03,-.2L-.1,-.1M.1,-.3L.08,-.2L.13,-.12M-.18,-.28L-.22,-.15', 0.022, ink)
  + line('M-.42,.33L-.36,.19L-.24,.15L-.2,.3M-.13,.34L-.1,.1L-.02,.04L.04,.16L.05,.34M.1,.33L.17,.2L.29,.17L.38,.24L.42,.34', 0.03, ink)
  + fill('M-.1,.1L-.02,.04L-.04,.2L-.08,.34L-.13,.34ZM.17,.2L.29,.17L.21,.25L.2,.34L.1,.33ZM-.36,.19L-.24,.15L-.32,.24L-.33,.33L-.42,.33Z', ink);
const mushroom = fill('M-.21,-.02Q-.19,-.27 0,-.28Q.19,-.27 .21,-.02Q0,.05 -.21,-.02ZM-.05,.02L-.07,.26H.07L.05,.02Z', '#6b3a56')
  + `<g fill="${PLATE.fungal_forest}"><circle cx="-.08" cy="-.13" r=".035"/><circle cx=".07" cy="-.18" r=".03"/><circle cx=".11" cy="-.06" r=".025"/></g>`;
const thorn = line('M0,.36Q.04,.12 -.02,-.02Q-.08,-.18 -.24,-.26M0,.1Q.12,-.06 .1,-.32M.03,-.02Q.16,-.08 .28,-.05M-.06,-.1Q-.2,-.06 -.3,.04', 0.045, '#3f5a12')
  + line('M-.13,-.19L-.12,-.28M-.2,-.24L-.27,-.18M.1,-.16L.18,-.22M.1,-.26L.02,-.31M.18,-.06L.2,-.14M-.18,-.06L-.17,.02M-.24,-.02L-.31,-.05M.02,.2L.1,.16M.01,.12L-.07,.1M-.1,.38H.12', 0.026, '#3f5a12');

// sand: grains strewn to the hex's edge, clear of its number
function sand(orientation) {
  const r = rng('sand'); const spots = []; let d = '';
  const hex = unitCorners({ orientation, shifted: 'even' }, [0, 0]);
  const inside = (x, y) => hex.every(([ax, ay], i) => { const [bx, by] = hex[(i + 1) % 6]; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0.06; });
  for (let tries = 0; tries < 900 && spots.length < 95; tries += 1) {
    const x = r() * 2 - 1; const y = r() * 2 - 1;
    if (!inside(x, y) || (y < -0.5 && Math.abs(x) < 0.34) || spots.some(([a, b]) => Math.hypot(a - x, b - y) < 0.12)) continue;
    spots.push([x, y]); d += `M${n3(x)},${n3(y)}l${n3(0.012 + r() * 0.02)},${n3(r() * 0.012)}`;
  }
  return line(d, 0.034, '#4a3714');
}

const SYMBOL = {
  grass: () => at(-0.22, -0.1, 1, tuft()) + at(0.3, 0.06, 0.85, tuft()) + at(-0.12, 0.42, 0.9, tuft()),
  fields: () => line('M-.5,-.18L-.1,-.34M-.5,-.04L-.04,-.23M-.5,.1L.01,-.11M-.44,.21L.05,.01M.12,-.34L.24,.05M.24,-.34L.36,.05M.36,-.33L.46,.02M-.3,.36L.42,.2M-.2,.46L.36,.33', 0.028, '#7d9a2c'),
  open_forest: () => broadleaf('one', LEAF, 0.3),
  forest: () => at(0.24, -0.12, 0.92, broadleaf('b')) + at(-0.26, -0.05, 1, broadleaf('a')) + at(0.08, 0.24, 0.9, broadleaf('c')),
  dense_forest: () => [[-0.05, -0.3, 0.9, 'd'], [0.36, -0.12, 0.95, 'b'], [-0.42, -0.06, 0.95, 'a'], [0.0, 0.08, 0.95, 'e'], [0.33, 0.3, 0.85, 'c'], [-0.3, 0.34, 0.85, 'g']]
    .map(([x, y, k, s]) => at(x * 0.9, y * 0.88 + 0.04, k * 0.88, broadleaf(s, '#06603c', 0.28))).join(''),
  pine_forest: () => at(-0.03, -0.2, 0.9, pine) + at(-0.36, 0.0, 1, pine) + at(0.33, -0.02, 1, pine) + at(-0.05, 0.24, 1.05, pine),
  thorny_forest: () => at(-0.26, 0, 1, thorn) + at(0.28, 0.12, 0.85, thorn),
  fungal_forest: () => at(0.2, -0.08, 1, broadleaf('b')) + at(-0.24, 0.02, 1.15, mushroom) + at(0.16, 0.36, 0.7, mushroom),
  boggy_forest: () => at(-0.18, -0.08, 1.05, broadleaf('a', '#0b6a5c')) + at(0.33, 0.18, 1, reeds()),
  craggy_forest: () => at(-0.24, -0.1, 0.95, broadleaf('a', INK)) + at(0.24, 0.08, 0.95, summit),
  hilly_forest: () => at(-0.22, -0.13, 0.95, broadleaf('a', INK)) + at(0.24, -0.02, 0.62, fold()) + at(0.06, 0.38, 0.85, fold()),
  jungle: () => at(-0.17, -0.02, 1.15, palm) + at(0.32, 0.16, 0.8, palm),
  hills: () => at(-0.02, -0.26, 0.95, fold()) + at(0.05, 0.05, 1, fold()) + at(-0.03, 0.36, 0.95, fold()),
  broken: () => at(0, 0.05, 1.05, outcrop()),
  mountains: () => at(0.33, 0.02, 0.88, massif) + at(-0.2, -0.06, 1.05, massif) + at(0.02, 0.34, 0.66, massif)
    + fill('M.5,.34L.54,.29L.56,.34ZM.36,.48L.39,.44L.42,.48ZM-.42,.46L-.39,.42L-.37,.46Z'),
  volcano: () => at(0, 0.04, 0.88, fill('M-.1,-.28L-.62,.48L.62,.48L.14,-.28Z') + fill('M.0,-.28L-.02,-.1L.06,.02L-.06,.2L.08,.48L.62,.48L.14,-.28Z', '#e63a26')
    + `<path d="M-.16,-.34Q-.36,-.38 -.28,-.5Q-.28,-.64 -.1,-.6Q0,-.72 .14,-.62Q.32,-.64 .31,-.5Q.38,-.36 .17,-.35Q0,-.29 -.16,-.34Z" fill="#fffdf2" stroke="${INK}" stroke-width=".03"/>`),
  desert: (orientation) => sand(orientation),
  ice: () => at(0, 0.02, 1.05, outcrop('#4b5358')) + line('M-.5,.46H-.2M-.05,.5H.3M.36,.44H.5M-.62,.02H-.5M.5,.08H.64', 0.024, '#7b8a92'),
  swamp: () => at(-0.26, -0.08, 1.05, reeds()) + at(0.27, 0.2, 1.05, reeds()),
  bog: () => at(-0.24, -0.14, 1, reeds('#12605f')) + at(0.3, 0.1, 0.9, reeds('#12605f')) + at(-0.12, 0.4, 0.9, tuft('#12605f')),
};

// places and cities: a black silhouette on the foot of the hex, `g` where the ground starts
const GROUND = 0.4;
const SILHOUETTE = {
  city: 'M-.58,.42V.12L-.5,.02L-.42,.12V.2H-.34V-.14L-.24,-.3L-.14,-.14V.0H-.08V-.3L-.05,-.33V-.44H-.01V-.52H.03V-.44H.07V-.33L.1,-.3V.04H.2V-.06L.29,-.18L.38,-.06V.18H.44V-.12H.42L.47,-.34L.52,-.12H.5V.18H.58V.42Z',
  town: 'M-.62,.42V.22L-.56,.1L-.42,.08L-.36,-.06L-.18,-.1L-.08,-.24H.12L.18,-.12H.26V-.24H.34V-.1L.46,-.04L.5,.12L.6,.18V.42Z',
  village: 'M-.56,.42V.06H-.62L-.36,-.2L-.33,-.18V-.27H-.26V-.12L-.08,.06H-.14V.42ZM.08,.42V.14H.02L.28,-.1L.54,.14H.48V.42Z',
  ruin: 'M-.48,.42L-.42,.2V-.2H-.48V-.4H-.4V-.32H-.33V-.4H-.25V-.32H-.18V-.38L-.1,-.2L-.14,-.08L-.08,.06L-.1,.2L.04,.26L.1,.12L.16,.2L.2,-.02L.27,.06L.32,-.14L.38,.1L.46,.14L.5,.42Z',
  lair: 'M-.62,.42Q-.56,.0 -.34,-.14Q-.26,-.34 -.04,-.32Q.2,-.4 .34,-.14Q.56,-.02 .62,.42Z',
  stronghold: 'M-.34,.42Q-.24,.3 -.22,.06V-.14L-.34,-.24V-.46H-.23V-.36H-.13V-.46H-.05V-.36H.05V-.46H.13V-.36H.23V-.46H.34V-.24L.22,-.14V.06Q.24,.3 .34,.42Z',
};
// windows and doors, in the hex's own colour (`color` on the <use>)
const OPENINGS = {
  city: 'M-.27,-.08H-.21V.04H-.27ZM.26,.02H.32V.12H.26Z',
  village: 'M-.44,.1H-.35V.24H-.44ZM-.27,.16H-.19V.42H-.27ZM.23,.16H.33V.3H.23Z',
  ruin: 'M-.32,-.14H-.25V.0H-.32Z',
  lair: 'M-.22,.42Q-.24,.02 0,-.02Q.24,.02 .22,.42Z',
  stronghold: 'M-.045,-.12Q0,-.18 .045,-.12V.04H-.045Z',
};
// the foot of a hex below GROUND, whichever way the hex stands
function foot(orientation) {
  if (orientation === 'flat') { const w = 1 - GROUND / Math.sqrt(3); return poly([[-w, GROUND], [w, GROUND], [0.5, 0.866], [-0.5, 0.866]]); }
  return poly([[-0.866, GROUND], [0.866, GROUND], [0.866, 0.5], [0, 1], [-0.866, 0.5]]);
}
function silhouette(kind, orientation) {
  if (!SILHOUETTE[kind]) return line('M-.26,-.26L.26,.26M.26,-.26L-.26,.26', 0.2) + line('M-.26,-.26L.26,.26M.26,-.26L-.26,.26', 0.12, RED);
  return `${fill(SILHOUETTE[kind])}${fill(foot(orientation))}${OPENINGS[kind] ? fill(OPENINGS[kind], 'currentColor') : ''}`;
}

// fine detail: the icons' colours and the lettering (../fine.js)
const DRESS = { k: 0.024, ink: INK, halo: '#f6f3e4', haloWidth: 3, water: WATER, falls: '#fff', cross: RED };
const PALE = { halo: 'rgba(246,243,228,.72)', haloWidth: 0.07 };
const FACES = {
  region: { font: SERIF, weight: 800, size: 0.4, spacing: 0.03, caps: true, fill: INK, ...PALE },
  water: { font: SERIF, weight: 700, italic: true, size: 0.28, fill: '#174f86', ...PALE },
  settlement: { font: SERIF, weight: 800, size: 0.26, fill: INK, ...PALE },
  site: { font: SERIF, weight: 700, size: 0.24, fill: INK, ...PALE },
  road: { font: SERIF, weight: 600, italic: true, size: 0.21, fill: INK, ...PALE },
  track: { font: SERIF, weight: 600, italic: true, size: 0.21, fill: INK, ...PALE },
  river: { font: SERIF, weight: 600, italic: true, size: 0.21, fill: '#174f86', ...PALE },
  ley: { font: SERIF, weight: 700, size: 0.34, spacing: 0.08, caps: true, fill: '#7a3b86' },
};

/* ---- the map ---------------------------------------------------------- */

function draw(ctx) {
  const { R, uid, width: W, height: H, grid } = ctx;
  const [ox, oy] = ctx.origin;
  const id = (name) => `${uid}-${name}`;
  const out = []; const defs = [];
  const add = (s) => out.push(s);
  const name = (h) => labelOf(h, ctx.scheme);
  const everywhere = { ...grid, cols: 1e6, rows: 1e6, first: -5e5 };
  const beside = (h) => around(everywhere, h).map(([, there]) => there);

  // the frame's inner edge: the shown hexes' own box
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const { at: h } of ctx.shown) for (const [x, y] of ctx.corners(h)) {
    box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y);
  }

  // every hex in the frame and a little past it, so the country runs to the frame
  const near = new Map(ctx.shown.map((c) => [c.hex, c.at]));
  let edge = [...near.values()];
  for (let ring = 0; ring < 2; ring += 1) {
    const next = [];
    for (const h of edge) for (const there of beside(h)) if (!near.has(name(there))) { near.set(name(there), there); next.push(there); }
    edge = next;
  }
  const looks = new Map([...near.keys()].map((hex) => [hex, ctx.look.get(hex) ?? null]));
  const plate = (look) => PLATE[look] ?? PAPER;

  /* the flat colours. A water hex is first laid with the ground of the shores
     it touches, for its own curve pulls back from the hex's edge */
  const flats = new Map();
  const lay = (look, points) => flats.set(look, `${flats.get(look) ?? ''}M${points.map(([x, y]) => `${f(x)},${f(y)}`).join('L')}Z`);
  const wet = [];
  for (const [hex, h] of near) {
    const look = looks.get(hex);
    if (look !== 'water') { if (look) lay(look, ctx.corners(h)); continue; }
    const c = ctx.corners(h); const mid = ctx.centre(h);
    wet.push(c);
    const sides = c.map((a, i) => {
      const b = c[(i + 1) % 6];
      const there = beside(h).find((n) => { const [x, y] = ctx.centre(n); return Math.hypot(x - (a[0] + b[0] - mid[0]), y - (a[1] + b[1] - mid[1])) < R * 0.1; });
      const k = looks.get(name(there));
      return k === 'water' || k === undefined ? undefined : k;
    });
    sides.forEach((_, i) => {
      const k = [0, 1, -1, 2, -2, 3].map((d) => sides[(i + d + 6) % 6]).find((v) => v !== undefined);
      if (k) lay(k, [mid, c[i], c[(i + 1) % 6]]);
    });
  }

  /* the shore: read on the map, not the drawing, so it keeps still as the window moves */
  const bendX = field(`${ctx.seed}:x`); const bendY = field(`${ctx.seed}:y`);
  const push = ([x, y], size, amt) => { const u = (x - ox) / (R * size); const v = (y - oy) / (R * size); return [x + bendX(u, v) * R * amt, y + bendY(u, v) * R * amt]; };
  const shore = loops(wet).map((l) => smooth(l, 4).map((q) => push(push(q, 1.15, 0.62), 0.42, 0.1)));

  const rivers = lines(ctx, 'river', 0.2, 1.1);
  const isWater = (hex) => looks.get(hex) === 'water' || ctx.look.get(hex) === 'water';
  const joined = new Map();
  for (const { route } of rivers) for (const hex of new Set(route.hexes)) joined.set(hex, (joined.get(hex) ?? 0) + 1);
  // a river rises as a thread at a dry end no other river meets, and widens downstream
  const reaches = rivers.map(({ route, points }) => {
    const spring = (hex) => !isWater(hex) && joined.get(hex) === 1;
    const on = (end) => route.off === end || route.off === 'both';     // it comes from off the paper, so it has no spring there
    const [a, b] = [!on('start') && spring(route.hexes[0]), !on('end') && spring(route.hexes.at(-1))];
    const rise = a ? 0 : b ? 1 : null;
    return { points, wide: (t) => (rise === null ? 0.2 : 0.05 + 0.17 * Math.min(1, (rise ? 1 - t : t) * Math.max(1, (route.hexes.length - 1) / 2.5)) ** 0.7) };
  });
  const ribbon = ({ points, wide }, more = 0) => {
    const left = []; const right = []; const n = points.length;
    points.forEach(([x, y], i) => {
      const a = points[Math.max(0, i - 1)]; const b = points[Math.min(n - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const w = (R * (wide(i / Math.max(1, n - 1)) + more)) / 2;
      left.push([x - ((b[1] - a[1]) / len) * w, y + ((b[0] - a[0]) / len) * w]); right.push([x + ((b[1] - a[1]) / len) * w, y - ((b[0] - a[0]) / len) * w]);
    });
    return closed([[...left, ...right.reverse()]]);
  };
  // a round end and joint wherever two reaches meet
  const waterway = (more, colour) => `<g fill="${colour}" data-routes="river">${reaches.map((r) => `<path d="${ribbon(r, more)}"/>${[0, 1].map((t) => { const [x, y] = t ? r.points.at(-1) : r.points[0]; return `<circle cx="${f(x)}" cy="${f(y)}" r="${f((R * (r.wide(t) + more)) / 2)}"/>`; }).join('')}`).join('')}</g>`;

  /* one symbol a hex; where a river runs through, a smaller one on the wider bank */
  const made = new Set();
  const symbol = (kind, body, [x, y], k = 1, colour = '') => {
    if (!made.has(kind)) { made.add(kind); defs.push(`<g id="${id(kind)}">${body()}</g>`); }
    return `<use href="#${id(kind)}" transform="translate(${f(x)} ${f(y)}) scale(${f(R * k)})"${colour && ` color="${colour}"`}/>`;
  };
  const taken = new Set(ctx.places.map((p) => p.hex));
  const pools = lakePath(ctx);
  const stream = [...rivers.flatMap(({ points }) => points), ...shores(ctx).flatMap(({ points }) => points)];
  const signs = [];
  for (const c of ctx.cells) {
    if (c.ring || taken.has(c.hex)) continue;  // only the colour runs on past the map; a place stands alone on its hex's colour
    const mid = ctx.centre(c.at);
    if (c.look === 'city') { signs.push(symbol('city', () => silhouette('city', grid.orientation), mid, 1, PLATE.city)); continue; }
    if (!SYMBOL[c.look]) continue;
    const through = c.look === 'desert' ? [] : stream.filter(([x, y]) => Math.hypot(x - mid[0], y - mid[1]) < R);
    let spot = mid; let k = 1.08;
    if (through.length) {
      let best = -1; k = 0.62;
      for (let i = 0; i < 12; i += 1) {
        const q = [mid[0] + Math.cos((i * Math.PI) / 6) * R * 0.46, mid[1] + Math.sin((i * Math.PI) / 6) * R * 0.42];
        const room = Math.min(...through.map(([x, y]) => Math.hypot(x - q[0], y - q[1])));
        if (room > best + 1e-6) { best = room; spot = q; }
      }
    } else if (ctx.numbers) spot = [mid[0], mid[1] + R * 0.06];
    if (pools && inLake(ctx, spot)) continue;
    signs.push(symbol(c.look, () => SYMBOL[c.look](grid.orientation), spot, k));
  }

  /* laid down in order */
  add(`<rect width="${W}" height="${H}" fill="${PAPER}"/><g clip-path="url(#${id('mapped')})">`);
  // each colour's thin edge of itself closes the seams between hexes
  for (const [look, d] of flats) add(`<path d="${d}" fill="${plate(look)}" stroke="${plate(look)}" stroke-width="${f(R * 0.03)}" data-region="${look}"/>`);
  if (reaches.length) add(waterway(0.045, SHORE));
  if (pools) add(`<path d="${pools}" fill="none" stroke="${SHORE}" stroke-width="${f(R * 0.09)}" stroke-linejoin="round"/>`);
  if (shore.length) add(`<path d="${closed(shore)}" fill="none" stroke="${SHORE}" stroke-width="${f(R * 0.045)}" stroke-linejoin="round"/>`);
  if (reaches.length) add(waterway(0, WATER));
  if (shore.length) add(`<path d="${closed(shore)}" fill="${WATER}" fill-rule="evenodd" data-water=""/>`);
  if (pools) add(`<path d="${pools}" fill="${WATER}" data-lake=""/>`);
  // the symbols' ink runs over a shore that cuts close, as it was printed
  add(signs.join(''));
  // the hex lines, over ground and water alike, out to the frame
  const web = new Map();
  for (const h of near.values()) {
    const c = ctx.corners(h);
    c.forEach((a, i) => { const b = c[(i + 1) % 6]; web.set(`${Math.round(a[0] + b[0])},${Math.round(a[1] + b[1])}`, [a, b]); });
  }
  add(`<path d="${[...web.values()].map((l) => open(l)).join('')}" fill="none" stroke="#1f1d10" stroke-width="${f(R * 0.06)}" stroke-linecap="round" opacity=".62" data-grid=""/>`);
  add(network(ctx, 'ley', { amp: 0, wiggles: 1, layers: [{ stroke: '#7a3b86', width: 0.045, opacity: 0.55 }] }));
  add(network(ctx, 'track', { amp: 0.1, wiggles: 0.8, layers: [{ stroke: INK, width: 0.095, dash: [0.001, 0.19] }] }));
  add(network(ctx, 'road', { amp: 0.1, wiggles: 0.7, layers: [{ stroke: INK, width: 0.12 }] }));
  add('</g>');
  defs.push(`<clipPath id="${id('mapped')}"><rect x="${f(box.x0)}" y="${f(box.y0)}" width="${f(box.x1 - box.x0)}" height="${f(box.y1 - box.y0)}"/></clipPath>`);
  // the paper's tooth, showing through the ink
  defs.push(`<filter id="${id('tex')}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="2"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .17  0 0 0 0 .1  0 0 0 .5 -.17"/></filter>`);
  add(`<rect width="${W}" height="${H}" filter="url(#${id('tex')})" opacity=".55" pointer-events="none"/>`);
  add(frame(ctx, box));

  add(gridAndNumbers(ctx, { width: 0, opacity: 0, fill: INK, halo: '', font: SERIF, size: 0.2,
    on: Object.fromEntries(['mountains', 'volcano'].map((k) => [k, { fill: INK, halo: '#c4925e' }])) }));
  add(marks(ctx, { ink: INK, here: RED, hereHalo: PAPER, font: SERIF, fine: { dress: DRESS, faces: FACES },
    mark: (kind, x, y, hex) => `<g data-place="${kind}">${symbol(`place-${kind}`, () => silhouette(kind, grid.orientation), [x, y], 1, looks.get(hex) === 'water' ? WATER : plate(looks.get(hex)))}</g>`,
    // over the hex's top, clear of its number; in the top row, under it
    nameAt: (x, y) => [x, y - R * 0.96 > box.y0 + R * 0.2 ? y - R * 0.96 : y + R * 1.2],
    name: { weight: 800, size: 0.32, fill: INK, halo: 'rgba(246,243,228,.72)', haloWidth: 0.07 },
    label: { weight: 800, size: 0.42, spacing: 0.03, caps: true, fill: INK, halo: 'rgba(246,243,228,.6)', haloWidth: 0.08 } }));
  return `<defs>${defs.join('')}</defs>${out.join('')}`;
}

/** The sheet's frame, in the margin: two bars of cracked stone along each
 *  side, dark along the top, their ends cut to points. */
function frame({ R, width: W, height: H }, { x0, y0, x1, y1 }) {
  const room = Math.min(x0, y0, W - x1, H - y1);
  if (room < R * 0.3) return '';
  const u = room / 12; const w = 3.1 * u; const e = w / 2;
  const bar = (key, len, x, y, turn = '') => {
    const r = rng(`bar:${key}`); let cracks = '';
    for (let q = 9 * u; q < len - 3 * u; q += (14 + r() * 24) * u) cracks += `M${f(q)},${f(w * 0.45)}l${f(u * (r() + 0.4))},${f(w * 0.25)}l${f(-u * 0.6)},${f(w * 0.28)}`;
    return `<g transform="translate(${f(x)} ${f(y)})${turn}"><path d="M0,${f(e)}L${f(e)},0H${f(len - e)}L${f(len)},${f(e)}L${f(len - e)},${f(w)}H${f(e)}Z" fill="${STONE}" stroke="${INK}" stroke-width="${f(u * 0.5)}"/>`
      + `<path d="M${f(e * 0.3)},${f(e)}L${f(e)},0H${f(len - e)}L${f(len - e * 0.3)},${f(e)}Z" fill="${INK}"/><path d="${cracks}" fill="none" stroke="${INK}" stroke-width="${f(u * 0.25)}"/></g>`;
  };
  // [how far out a row lies, how far its bars stop short of the corner]
  const rows = [[1.7 * u, 0.6 * u], [6.6 * u, -1.5 * u]].map(([d, short], i) => {
    const [a, b, c, g] = [x0 - d, y0 - d, x1 + d, y1 + d]; const [across, down] = [c - a - 2 * short, g - b - 2 * short];
    return bar(`${i}n`, across, a + short, b - w) + bar(`${i}s`, across, a + short, g)
      + bar(`${i}w`, down, a - w, g - short, ' rotate(-90)') + bar(`${i}e`, down, c, g - short, ' rotate(-90)');
  });
  return `<g data-frame="" pointer-events="none"><path d="M0,0H${W}V${H}H0ZM${f(x0)},${f(y0)}V${f(y1)}H${f(x1)}V${f(y0)}Z" fill="${PAPER}"/>${rows.join('')}</g>`;
}

export default { id: 'classic-atlas', name: 'Classic Setting', draw, dress: DRESS, ways: { river: [0.2, 1.1], track: [0.1, 0.8], road: [0.1, 0.7] } };
