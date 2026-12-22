// Classic Atlas: a hex map in the manner of the old printed hexed atlases,
// in our own game-neutral style. Bright flat country, with each run of
// hexes of one kind a region whose edge wanders past the hex lines as a
// printer's colour plate does: woods a mass of small hand-inked trees,
// hills orange with inked humps, mountains brown with inked peaks. Water
// is printed in bands, pale at the shore and deeper the further from land,
// each band's edge its own wandering contour. Rivers are thin and blue and
// run into the water they reach; roads are red-brown.

import { label as labelOf, neighbours as around } from '../grid.js';
import { closed, loops, resample, smooth, wobble } from '../outline.js';
import { noise, rng } from '../random.js';
import { gridAndNumbers, marks, network, spots } from './common.js';

const LAND = '#8be05e';
// each region's printed colour, over the land's
const REGION = {
  forest: '#5fd05a', dense_forest: '#36a444', open_forest: '#78d860', thorny_forest: '#8cc24a',
  fungal_forest: '#a3c46a', boggy_forest: '#5cc4a0', craggy_forest: '#5fd05a', hilly_forest: '#9cd050',
  pine_forest: '#4a9c86', ice: '#e4f3fa', jungle: '#2b7a44', grass: '#b4ec74', fields: '#c9ec74', hills: '#f7a540', broken: '#d9b27a',
  mountains: '#c27a36', volcano: '#a8503a', desert: '#f6d88e', swamp: '#7ad9a8', bog: '#b3b878', city: '#ece4cc',
};
const WOODS = new Set(['forest', 'dense_forest', 'open_forest', 'pine_forest', 'thorny_forest', 'fungal_forest', 'boggy_forest',
  'craggy_forest', 'hilly_forest', 'jungle']);
// shallows to deep, by hexes from the shore; the first is the shore's halo
const SEA = ['#a6f2ff', '#4fd0fa', '#2f8af0', '#1f4fe0'];
const PAPER = '#f4f1e2';
const INK = '#111a0c';
const TREE_INK = '#145214';
const f = (n) => n.toFixed(1);
const pts = (list) => list.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');

/** A line drawn by hand: its points nudged a little, joined by curves. */
function hand(r, list, amt) {
  const p = list.map(([x, y]) => [x + (r() - 0.5) * amt, y + (r() - 0.5) * amt]);
  let d = `M${f(p[0][0])},${f(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i += 1) {
    const mx = (p[i][0] + p[i + 1][0]) / 2; const my = (p[i][1] + p[i + 1][1]) / 2;
    d += `Q${f(p[i][0])},${f(p[i][1])} ${f(mx)},${f(my)}`;
  }
  const last = p[p.length - 1];
  return `${d}L${f(last[0])},${f(last[1])}`;
}

// a broadleaf tree: a lumpy crown of five or six lobes on a short trunk
function tree(r, x, y, s, fill = '#8fe878') {
  const lobes = 5 + Math.floor(r() * 2);
  let d = '';
  for (let i = 0; i <= lobes; i += 1) {
    const a = Math.PI + (i * Math.PI * 2) / lobes;
    const rr = s * (0.42 + r() * 0.1);
    const px = x + Math.cos(a) * rr; const py = y - s * 0.15 + Math.sin(a) * rr * 0.85;
    if (i === 0) d += `M${f(px)},${f(py)}`;
    else d += `A${f(s * 0.2)},${f(s * 0.2)} 0 0 1 ${f(px)},${f(py)}`;
  }
  const trunk = `<path d="M${f(x)},${f(y + s * 0.2)}l${f((r() - 0.5) * s * 0.1)},${f(s * 0.32)}" stroke="${TREE_INK}" stroke-width="${f(s * 0.1)}" stroke-linecap="round"/>`;
  const shade = `<path d="M${f(x + s * 0.05)},${f(y + s * 0.12)}q${f(s * 0.2)},${f(-s * 0.05)} ${f(s * 0.28)},${f(-s * 0.3)}" fill="none" stroke="${TREE_INK}" stroke-width="${f(s * 0.06)}" stroke-linecap="round" opacity=".7"/>`;
  return `${trunk}<path d="${d}Z" fill="${fill}" stroke="${TREE_INK}" stroke-width="${f(s * 0.08)}" stroke-linejoin="round"/>${shade}`;
}
// a pine: three tiers of boughs to a sharp tip, one side in shade
function pine(r, x, y, s) {
  const w = s * (0.36 + r() * 0.06); const h = s * (1.05 + r() * 0.2); const b = y + s * 0.3;
  const right = [[0, -h], [w * 0.55, -h * 0.62], [w * 0.3, -h * 0.62], [w * 0.8, -h * 0.32], [w * 0.45, -h * 0.32], [w, 0]];
  const left = right.slice(1).reverse().map(([a, c]) => [-a, c]);
  const at = (list) => pts(list.map(([a, c]) => [x + a, b + c])).replaceAll(' ', 'L');
  return `<path d="M${f(x)},${f(b)}v${f(s * 0.2)}" stroke="#0e3a34" stroke-width="${f(s * 0.12)}" stroke-linecap="round"/>`
    + `<path d="M${at([...right, ...left])}Z" fill="#5fc0a0" stroke="#0e3a34" stroke-width="${f(s * 0.07)}" stroke-linejoin="round"/>`
    + `<path d="M${at([...right, [0, 0]])}Z" fill="#0e3a34" opacity=".4"/>`;
}
// a volcano: one broad cone, its crater alight and smoking
function volcano(r, x, y, s) {
  const h = s * 1.5; const w = s * 1.15; const t = y - h;
  const cone = [[x - w, y], [x - s * 0.55, y - h * 0.5], [x - s * 0.26, t], [x + s * 0.26, t], [x + s * 0.6, y - h * 0.5], [x + w, y]];
  return `<path d="M${f(x)},${f(t)}q${f(-s * 0.35)},${f(-s * 0.3)} ${f(s * 0.05)},${f(-s * 0.5)}q${f(s * 0.45)},${f(-s * 0.25)} ${f(s * 0.7)},${f(s * 0.02)}q${f(-s * 0.35)},${f(s * 0.02)} ${f(-s * 0.4)},${f(s * 0.25)}q0,${f(s * 0.15)} ${f(-s * 0.2)},${f(s * 0.23)}z" fill="#f4f1ea" stroke="${INK}" stroke-width="${f(s * 0.05)}" stroke-linejoin="round"/>`
    + `<path d="M${pts(cone)}Z" fill="#7a5040"/><path d="M${pts([[x + s * 0.26, t], [x + s * 0.6, y - h * 0.5], [x + w, y], [x + s * 0.2, y]])}Z" fill="#3a1c14" opacity=".55"/>`
    + `<path d="M${f(x - s * 0.26)},${f(t)}h${f(s * 0.52)}l${f(-s * 0.08)},${f(s * 0.3)}l${f(-s * 0.1)},${f(-s * 0.1)}l${f(-s * 0.06)},${f(s * 0.6)}l${f(-s * 0.12)},${f(-s * 0.5)}l${f(-s * 0.08)},${f(s * 0.1)}z" fill="#ff3b1f"/>`
    + `<path d="${hand(r, cone, s * 0.04)}" fill="none" stroke="${INK}" stroke-width="${f(s * 0.08)}" stroke-linejoin="round" stroke-linecap="round"/>`;
}
// ice: a ridge of broken floes and a crack running from it
function floe(r, x, y, s) {
  const a = s * (0.5 + r() * 0.2);
  return `<path d="M${f(x - a)},${f(y)}l${f(a * 0.5)},${f(-s * 0.42)}l${f(a * 0.45)},${f(s * 0.16)}l${f(a * 0.4)},${f(-s * 0.3)}l${f(a * 0.6)},${f(s * 0.5)}z" fill="#fff" stroke="#3f7fa8" stroke-width="${f(s * 0.06)}" stroke-linejoin="round"/>`
    + `<path d="M${f(x + a * 0.35)},${f(y - s * 0.56)}l${f(a * 0.6)},${f(s * 0.5)}h${f(-a * 0.55)}z" fill="#8cc4e0" opacity=".8"/>`
    + `<path d="M${f(x - a * 0.3)},${f(y + s * 0.12)}l${f(s * 0.3)},${f(s * 0.12)}l${f(-s * 0.05)},${f(s * 0.14)}l${f(s * 0.35)},${f(s * 0.08)}" fill="none" stroke="#3f7fa8" stroke-width="${f(s * 0.05)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
// a bramble for the thorny woods: a tangled bush bristling with thorns
function bramble(r, x, y, s) {
  const n = 9;
  let d = '';
  for (let i = 0; i <= n * 2; i += 1) {
    const a = (i * Math.PI) / n; const rr = (i % 2 ? 0.48 : 0.26) * s * (0.9 + r() * 0.2);
    d += `${i ? 'L' : 'M'}${f(x + Math.cos(a) * rr)},${f(y - s * 0.1 + Math.sin(a) * rr * 0.8)}`;
  }
  const curl = `<path d="M${f(x - s * 0.22)},${f(y - s * 0.05)}q${f(s * 0.2)},${f(-s * 0.25)} ${f(s * 0.4)},0" fill="none" stroke="${TREE_INK}" stroke-width="${f(s * 0.06)}" stroke-linecap="round"/>`;
  return `<path d="${d}Z" fill="#6fa238" stroke="${TREE_INK}" stroke-width="${f(s * 0.07)}" stroke-linejoin="round"/>${curl}`;
}
// a toadstool for the mushroom woods: a red cap, white spots, a pale stalk
function toadstool(r, x, y, s) {
  const w = s * (0.34 + r() * 0.08);
  const stalk = `<path d="M${f(x - w * 0.28)},${f(y)}l${f(w * 0.06)},${f(-s * 0.32)}h${f(w * 0.44)}l${f(w * 0.06)},${f(s * 0.32)}z" fill="#f6efdc" stroke="${INK}" stroke-width="${f(s * 0.06)}" stroke-linejoin="round"/>`;
  const cap = `<path d="M${f(x - w)},${f(y - s * 0.3)}q${f(w)},${f(-s * 0.75)} ${f(w * 2)},0z" fill="#d83a2a" stroke="${INK}" stroke-width="${f(s * 0.07)}" stroke-linejoin="round"/>`;
  const dots = [[-0.45, -0.42], [0.05, -0.58], [0.5, -0.4]].map(([dx, dy]) => `<circle cx="${f(x + dx * w)}" cy="${f(y + dy * s)}" r="${f(s * 0.06)}" fill="#fff"/>`).join('');
  return stalk + cap + dots;
}
function palm(x, y, s) {
  const d = `M${f(x)},${f(y + s * 0.6)}v${f(-s)}M${f(x - s * 0.5)},${f(y - s * 0.3)}q${f(s * 0.5)},${f(-s * 0.4)} ${f(s)},0M${f(x - s * 0.4)},${f(y - s * 0.55)}q${f(s * 0.4)},${f(s * 0.1)} ${f(s * 0.8)},0`;
  // light fronds edged in dark ink, to read on the jungle's dark plate
  return `<g fill="none" stroke-linecap="round"><path d="${d}" stroke="#0a2a16" stroke-width="${f(s * 0.24)}"/><path d="${d}" stroke="#8fd873" stroke-width="${f(s * 0.11)}"/></g>`;
}
// a hill as the old atlases ink it: a hump, its shadow side ticked
function hill(r, x, y, s, fill = '') {
  const top = [x + (r() - 0.5) * s * 0.15, y - s * (0.42 + r() * 0.1)];
  const outline = hand(r, [[x - s * 0.62, y], [x - s * 0.5, y - s * 0.25], [x - s * 0.25, y - s * 0.4], top,
    [x + s * 0.25, y - s * 0.38], [x + s * 0.5, y - s * 0.22], [x + s * 0.62, y]], s * 0.05);
  let ticks = '';
  for (let i = 0; i < 3; i += 1) {
    const tx = top[0] + s * (0.08 + i * 0.13); const ty = top[1] + s * (0.14 + i * 0.12);
    ticks += `M${f(tx)},${f(ty)}l${f(s * 0.12)},${f(s * 0.16)}`;
  }
  // on a wooded hill the hump is filled, so it stands in front of the trees
  const ground = fill ? `<path d="${outline}Z" fill="${fill}" stroke="none"/>` : '';
  return `${ground}<path d="${outline}" fill="none" stroke="${INK}" stroke-width="${f(s * 0.075)}" stroke-linecap="round"/><path d="${ticks}" stroke="${INK}" stroke-width="${f(s * 0.06)}" stroke-linecap="round"/>`;
}
// a mountain: a sharp peak, its shadow side hatched
function peak(r, x, y, s) {
  const top = [x + (r() - 0.5) * s * 0.2, y - s * (0.9 + r() * 0.25)];
  const left = [x - s * 0.62, y]; const right = [x + s * 0.62, y];
  const shoulder = [x + s * 0.3, y - s * 0.4];
  const body = `<path d="M${pts([left, [x - s * 0.25, y - s * 0.5], top, shoulder, right])}Z" fill="#e3a35a" stroke="none"/>`;
  const shadow = `<path d="M${pts([top, shoulder, right, [x + s * 0.05, y]])}Z" fill="#8a4f1c" opacity=".55"/>`;
  const outline = `<path d="${hand(r, [left, [x - s * 0.25, y - s * 0.5], top, shoulder, right], s * 0.05)}" fill="none" stroke="${INK}" stroke-width="${f(s * 0.07)}" stroke-linejoin="round" stroke-linecap="round"/>`;
  let hatch = '';
  for (let i = 1; i < 4; i += 1) hatch += `M${f(top[0] + s * 0.08 * i)},${f(top[1] + s * 0.25 * i)}l${f(-s * 0.1)},${f(s * 0.22)}`;
  return `${body}${shadow}${outline}<path d="${hatch}" stroke="${INK}" stroke-width="${f(s * 0.05)}" stroke-linecap="round"/>`;
}
function tuft(x, y, s, ink = '#16609a') {
  return `<path d="M${f(x - s * 0.3)},${f(y)}l${f(-s * 0.1)},${f(-s * 0.4)}M${f(x)},${f(y)}v${f(-s * 0.5)}M${f(x + s * 0.3)},${f(y)}l${f(s * 0.1)},${f(-s * 0.4)}M${f(x - s * 0.45)},${f(y)}h${f(s * 0.9)}" stroke="${ink}" stroke-width="${f(s * 0.09)}" fill="none" stroke-linecap="round"/>`;
}
// a bog as the old maps mark it: a tuft over broken lines of standing water
function marsh(x, y, s) {
  const lines = `<path d="M${f(x - s * 0.55)},${f(y + s * 0.2)}h${f(s * 0.35)}M${f(x - s * 0.05)},${f(y + s * 0.2)}h${f(s * 0.6)}M${f(x - s * 0.35)},${f(y + s * 0.4)}h${f(s * 0.7)}" stroke="#4a3e12" stroke-width="${f(s * 0.08)}" stroke-linecap="round"/>`;
  return tuft(x, y, s * 0.8, '#4a3e12') + lines;
}
// a swamp's open water between the reeds
function pool(r, x, y, s) {
  return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s * (0.4 + r() * 0.15))}" ry="${f(s * 0.17)}" fill="#4fb8e8" stroke="#16609a" stroke-width="${f(s * 0.05)}"/>`;
}
// grassland: a few blades in a darker green
function blades(x, y, s) {
  return `<path d="M${f(x - s * 0.25)},${f(y)}q${f(-s * 0.05)},${f(-s * 0.25)} ${f(-s * 0.15)},${f(-s * 0.4)}M${f(x)},${f(y)}v${f(-s * 0.5)}M${f(x + s * 0.25)},${f(y)}q${f(s * 0.05)},${f(-s * 0.25)} ${f(s * 0.15)},${f(-s * 0.4)}" stroke="#3c9a2c" stroke-width="${f(s * 0.09)}" fill="none" stroke-linecap="round"/>`;
}
function furrows(r, x, y, R) {
  let out = '';
  for (let i = -2; i <= 2; i += 1) out += `<path d="${hand(r, [[x - R * 0.45, y + i * R * 0.15], [x, y + i * R * 0.15], [x + R * 0.45, y + i * R * 0.15]], R * 0.03)}" fill="none" stroke="#6f8f22" stroke-width="${f(R * 0.03)}"/>`;
  return out;
}
function dunes(x, y, s) {
  return `<path d="M${f(x - s)},${f(y)}q${f(s * 0.5)},${f(-s * 0.4)} ${f(s)},0t${f(s)},0" stroke="#a8823a" stroke-width="${f(s * 0.08)}" fill="none"/>`;
}
function town(x, y, s) {
  return `<path d="M${f(x - s * 0.5)},${f(y + s * 0.3)}v${f(-s * 0.4)}h${f(s * 0.3)}v${f(-s * 0.25)}h${f(s * 0.35)}v${f(s * 0.25)}h${f(s * 0.35)}v${f(s * 0.4)}z" fill="#b8a888" stroke="${INK}" stroke-width="${f(s * 0.07)}"/>`;
}

// the wandering edge round a set of hexes (all of them, past the window, so
// an edge keeps still as the window moves)
// a smooth push at every point of the map, the same for every region: two
// regions that share an edge push it the same way, so no gap opens between
// them (the map's own colour never shows between hills and mountains)
function field(seed) {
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

function shared(ctx, hexes, wander, scale = 0.9) {
  const R = ctx.R;
  // read on the map, not the drawing, so an edge keeps still as the window moves
  const [ox, oy] = ctx.origin; const k = R * scale;
  const fx = field(`${ctx.seed}:x`); const fy = field(`${ctx.seed}:y`);
  return cull(ctx, hexes).map(({ loop }) => smooth(resample(loop, R * 0.2), 4).map(([x, y]) =>
    [x + fx((x - ox) / k, (y - oy) / k) * R * wander, y + fy((x - ox) / k, (y - oy) / k) * R * wander]));
}

// the hexes' outline loops that reach the drawing, each with its index in
// the whole map's (so a seed keeps still as the window moves)
function cull(ctx, hexes) {
  const R = ctx.R;
  return loops(hexes.map((c) => ctx.corners(c.at))).map((loop, i) => {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const [x, y] of loop) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return x1 < -R || y1 < -R || x0 > ctx.width + R || y0 > ctx.height + R ? null : { loop, i };
  }).filter(Boolean);
}

// an edge keeps still as the window moves; only loops that reach the
// drawing are smoothed and drawn (each keeps its own seed)
function outline(ctx, hexes, name, wander = 0.2, freq = 0.045) {
  const R = ctx.R;
  return loops(hexes.map((c) => ctx.corners(c.at))).map((l, i) => {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (x1 < -R || y1 < -R || x0 > ctx.width + R || y0 > ctx.height + R) return null;
    return wobble(smooth(resample(l, R * 0.2), 4), R * wander, freq, noise(`${ctx.seed}:${name}${i}`));
  }).filter(Boolean);
}

function draw(ctx) {
  const { R, uid, width: W, height: H } = ctx;
  const out = [];
  const add = (s) => out.push(s);
  const hexPath = (at, scale = 1.012) => `M${ctx.corners(at, scale).map(([x, y]) => `${f(x)},${f(y)}`).join('L')}Z`;
  add(`<defs><filter id="${uid}-tex" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="2"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0.1  0 0 0 0 0  0 0 0 0.09 0"/></filter></defs>`);
  add(`<rect width="${W}" height="${H}" fill="${PAPER}"/>`);

  // the land's plate: every mapped hex that isn't water
  const land = ctx.cells.filter((c) => c.look !== 'water');
  add(`<path d="${land.map((c) => hexPath(c.at)).join('')}" fill="${LAND}"/>`);
  const allWater = ctx.all.filter((c) => c.look === 'water');

  // the shore's pale halo, under the regions' edges (it runs onto the land
  // a little, as the printed shallows do)
  const shore = allWater.length ? outline(ctx, allWater, 'shore', 0.3, 0.03) : [];
  if (shore.length) {
    add(`<g clip-path="url(#${uid}-mapped)"><path d="${closed(shore)}" fill="${SEA[0]}" stroke="${SEA[0]}" stroke-width="${f(R * 0.45)}" stroke-linejoin="round" fill-rule="evenodd"/></g>`);
  }

  // each kind's region over the land, its edge wandering past the hex lines
  const regions = [];
  const kinds = [...new Set(ctx.all.map((c) => c.look))].filter((k) => REGION[k]);
  for (const k of kinds) {
    const edge = shared(ctx, ctx.all.filter((c) => c.look === k), 0.42);
    if (!edge.length) continue;
    // a thin edge of its own colour closes the seams where three regions meet
    regions.push(`<path d="${closed(edge)}" fill="${REGION[k]}" stroke="${REGION[k]}" stroke-width="${f(R * 0.06)}" stroke-linejoin="round" fill-rule="evenodd" data-region="${k}"/>`);
  }

  add(`<g clip-path="url(#${uid}-mapped)">${regions.join('')}</g>`);

  // what each hex holds, top to bottom, so nearer trees overlap further ones
  const glyphs = [];
  const sow = [];
  for (const c of land) {
    const [x, y] = ctx.centre(c.at); const r = rng(`${ctx.seed}:${c.hex}`); const s = R * 0.4;
    const at = (n, spread, gap) => spots(r, x, y, n, R, spread, gap);
    if (WOODS.has(c.look)) {
      // each kind of wood is told apart by what grows in it, not only its colour
      const N = { dense_forest: 18, open_forest: 7, pine_forest: 11, fungal_forest: 8, boggy_forest: 8, hilly_forest: 7, thorny_forest: 11 };
      const fill = c.look === 'dense_forest' ? '#4fc04a' : '#8fe878';
      const spots1 = at(N[c.look] ?? 12, 0.86, c.look === 'dense_forest' ? 0.15 : 0.17);
      spots1.forEach(([a, b], i) => {
        if (c.look === 'fungal_forest' && i % 3 === 0) sow.push([b, () => toadstool(r, a, b, s * 0.9)]);
        else if (c.look === 'boggy_forest' && i % 3 === 0) sow.push([b, () => pool(r, a, b, s) + tuft(a, b - s * 0.05, s * 0.7)]);
        else if (c.look === 'thorny_forest' && r() < 0.65) sow.push([b, () => bramble(r, a, b, s * 0.95)]);
        else if (c.look === 'pine_forest') sow.push([b, () => pine(r, a, b, s * 0.95)]);
        else if (c.look === 'jungle') sow.push([b, () => palm(a, b, s * 0.8)]);
        else sow.push([b, () => tree(r, a, b, s * 0.95, fill)]);
      });
      if (c.look === 'open_forest') for (const [a, b] of at(3, 0.7, 0.3)) glyphs.push(blades(a, b, s * 0.6));
      // a wooded hill's humps stand in front of its trees
      if (c.look === 'hilly_forest') for (const [a, b] of at(2, 0.45, 0.5)) sow.push([b + s * 2, () => hill(r, a, b + s * 0.5, s * 1.15, REGION.hilly_forest)]);
      if (c.look === 'craggy_forest') sow.push([y + s * 0.6, () => peak(r, x, y + s * 0.6, s * 1.1)]);
      continue;
    }
    switch (c.look) {
      case 'mountains': for (const [a, b] of at(4, 0.6, 0.38)) sow.push([b + s * 0.5, () => peak(r, a, b + s * 0.5, s * 1.25)]); break;
      case 'broken': for (const [a, b] of at(3, 0.55, 0.42)) sow.push([b + s * 0.4, () => (r() < 0.5 ? peak(r, a, b + s * 0.4, s * 0.9) : hill(r, a, b + s * 0.4, s * 1.1))]); break;
      case 'hills': for (const [a, b] of at(5, 0.62, 0.34)) sow.push([b + s * 0.3, () => hill(r, a, b + s * 0.3, s * 1.2)]); break;
      case 'swamp': at(7, 0.7, 0.26).forEach(([a, b], i) => sow.push([b, () => (i % 3 === 1 ? pool(r, a, b, s) : tuft(a, b, s * 0.85))])); break;
      case 'bog': for (const [a, b] of at(6, 0.7, 0.28)) sow.push([b, () => marsh(a, b, s * 0.85)]); break;
      case 'grass': for (const [a, b] of at(6, 0.7, 0.26)) glyphs.push(blades(a, b, s * 0.7)); break;
      case 'fields': glyphs.push(furrows(r, x, y, R)); break;
      case 'volcano': sow.push([y + s * 0.8, () => volcano(r, x, y + s * 0.8, s)]); break;
      case 'ice': for (const [a, b] of at(4, 0.6, 0.38)) sow.push([b, () => floe(r, a, b + s * 0.2, s * 0.85)]); break;
      case 'desert': for (const [a, b] of at(3, 0.5, 0.4)) glyphs.push(dunes(a, b, s * 0.7)); break;
      case 'city': for (const [a, b] of at(3, 0.4, 0.35)) glyphs.push(town(a, b, s)); break;
      default: break;
    }
  }
  sow.sort((a, b) => a[0] - b[0]);
  add(glyphs.join('') + sow.map(([, draw1]) => draw1()).join(''));

  // rivers under the water, which is printed in bands by how far it lies
  // from land: each band's edge its own contour
  add(network(ctx, 'river', { amp: 0.32, wiggles: 1.6, layers: [{ stroke: '#1a46c0', width: 0.07 }] }));
  if (shore.length) {
    const isLand = (hex) => ctx.look.has(hex) && ctx.look.get(hex) !== 'water';
    const far = new Map();
    // breadth first from the shore, across water hexes only, over all the
    // water (not just the window's), so a lake's bands keep still as the window moves
    let frontier = allWater.filter((c) => neighbourLabels(ctx, c.at).some(isLand));
    frontier.forEach((c) => far.set(c.hex, 0));
    const waterSet = new Map(allWater.map((c) => [c.hex, c]));
    while (frontier.length) {
      const next = [];
      for (const c of frontier) for (const n of neighbourLabels(ctx, c.at)) {
        if (waterSet.has(n) && !far.has(n)) { far.set(n, far.get(c.hex) + 1); next.push(waterSet.get(n)); }
      }
      frontier = next;
    }
    // water no mapped shore reaches (a sea past the map's edge) counts as deep
    const DEEP = 2;
    const bands = [];
    for (let band = 0; band < SEA.length - 1; band += 1) {
      // band 0 is all the water; each next is the water at least that far out,
      // drawn a little smaller than its hexes so the paler band shows round it
      const run = band === 0 ? allWater : allWater.filter((c) => (far.get(c.hex) ?? DEEP) >= band);
      const edge = outline(ctx, run, `sea${band}`, 0.34, 0.03).map((l) => (band === 0 ? l : inset(l, R * 0.22)));
      if (!edge.length) break;
      bands.push(`<path d="${closed(edge)}" fill="${SEA[band + 1]}" fill-rule="evenodd"/>`);
    }
    add(`<g data-water="" clip-path="url(#${uid}-mapped)">${bands.join('')}</g>`);
  }
  add(`<rect width="${W}" height="${H}" filter="url(#${uid}-tex)" pointer-events="none"/>`);
  add(network(ctx, 'track', { amp: 0.15, wiggles: 1, layers: [{ stroke: '#8a2f1a', width: 0.045, dash: [0.14, 0.1] }] }));
  add(network(ctx, 'road', { amp: 0.12, wiggles: 0.8, layers: [{ stroke: '#5a1a0a', width: 0.1 }, { stroke: '#d0482a', width: 0.06 }] }));
  // the atlas's lettering: names in a heavy sans, black on the colour; a
  // region's name in tall, thin, widely spaced capitals
  const SANS = "'Alegreya Sans SC', 'Arial Narrow', Arial, Helvetica, sans-serif";
  add(marks(ctx, { ink: '#111', paper: '#fff', font: SANS, halo: '#eaf8d2', dot: '#111',
    name: { font: "Arial, Helvetica, sans-serif", weight: 'bold', size: 0.25, fill: '#111', halo: 'rgba(234,248,210,.75)', haloWidth: 0.06 },
    label: { font: SANS, weight: '500', size: 0.42, spacing: 0.06, caps: true, fill: '#0d0d0d', halo: 'rgba(234,248,210,.6)', haloWidth: 0.05 } }));
  add(gridAndNumbers(ctx, { stroke: '#15301a', opacity: 0.7, width: 0.02, fill: '#3b4a3b', halo: '', font: 'Arial, Helvetica, sans-serif', size: 0.18,
    on: { jungle: { fill: '#eef8dc', halo: '#143d22' }, volcano: { fill: '#fdeedd', halo: '#4a1c10' } } }));
  // the plates stay within the mapped hexes
  add(`<defs><clipPath id="${uid}-mapped"><path d="${ctx.cells.map((c) => hexPath(c.at, 1.03)).join('')}"/></clipPath></defs>`);
  return out.join('');
}

// a loop pulled in by `d` towards the water it bounds: an outer edge
// shrinks and an island's grows (loops wind the two ways round)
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

// the labels of the six hexes round one, on the grid or not
function neighbourLabels(ctx, at) {
  return around({ ...ctx.grid, cols: 9999, rows: 9999, first: -999 }, at).map(([, h]) => labelOf(h, ctx.scheme));
}

export default { id: 'classic-atlas', name: 'Classic Atlas', draw };
