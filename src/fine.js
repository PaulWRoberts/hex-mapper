// What a map may hold beyond a mark in the middle of each hex: lines bent by
// hand, lakes of any shape, places that stand anywhere, and names that find
// room for themselves. Every style draws these through here, in its own
// colours. An offset is [x, y] in hundredths of a hex's size from its centre.


const f = (n) => n.toFixed(1);
const number = (n) => typeof n === 'number' && Number.isFinite(n);

/** The offset a record gives, or null. */
export const offset = (at) => (Array.isArray(at) && at.length === 2 && at.every(number) ? at : null);

/** Where a record with a `hex` and maybe an `at` stands in the drawing. */
export function standing(ctx, { hex, at }) {
  const [x, y] = ctx.centre(hex);
  const o = offset(at);
  return o ? [x + (o[0] * ctx.R) / 100, y + (o[1] * ctx.R) / 100] : [x, y];
}

/* ---- lines and shores ---------------------------------------------------- */

/** A smooth curve through `points`, a point about every `step`; `loop` joins its ends. */
export function curve(points, step, loop = false) {
  const p = points.filter((q, i) => !i || Math.hypot(q[0] - points[i - 1][0], q[1] - points[i - 1][1]) > 1e-3);
  const n = p.length;
  if (n < 3) return p;
  const at = (i) => (loop ? p[(i + n) % n] : p[Math.min(n - 1, Math.max(0, i))]);
  // spaced by the root of each step's length, so an uneven hand never loops or overshoots
  const gap = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  const out = [];
  for (let i = 0; i < (loop ? n : n - 1); i += 1) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const [d0, d1, d2] = [gap(p0, p1), gap(p1, p2), gap(p2, p3)];
    const slope = (k) => [
      d1 * ((p1[k] - p0[k]) / d0 - (p2[k] - p0[k]) / (d0 + d1) + (p2[k] - p1[k]) / d1),
      d1 * ((p2[k] - p1[k]) / d1 - (p3[k] - p1[k]) / (d1 + d2) + (p3[k] - p2[k]) / d2)];
    const [mx, my] = [slope(0), slope(1)];
    const pieces = Math.min(400, Math.max(1, Math.ceil((d1 * d1) / step)));
    for (let j = 0; j < pieces; j += 1) {
      const t = j / pieces; const t2 = t * t; const t3 = t2 * t;
      const mix = (k, [a, b]) => (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * a + (3 * t2 - 2 * t3) * p2[k] + (t3 - t2) * b;
      out.push([mix(0, mx), mix(1, my)]);
    }
  }
  if (!loop) out.push(p[n - 1]);
  return out;
}

/** The line of a route that says where it bends, or runs off the paper. */
export function bentLine(ctx, { hexes, bends, off }) {
  const points = hexes.flatMap((hex, i) => (bends?.[i]?.length ? bends[i].map((at) => standing(ctx, { hex, at })) : [ctx.centre(hex)]));
  // straight on past the paper's edge from its last two points
  const on = (b, a) => {
    const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; const d = ctx.pad + ctx.R * 3;
    return [a[0] + ((a[0] - b[0]) / l) * d, a[1] + ((a[1] - b[1]) / l) * d];
  };
  const [first, last] = [points.length > 1 && on(points[1], points[0]), points.length > 1 && on(points.at(-2), points.at(-1))];
  if (first && (off === 'start' || off === 'both')) points.unshift(first);
  if (last && (off === 'end' || off === 'both')) points.push(last);
  return curve(points, ctx.R * 0.08);
}

/** Each lake's shore as a closed line: [{lake, points}]. */
export function shores(ctx) {
  ctx.shoreLines ??= ctx.lakes.map((lake) => ({ lake, points: curve(lake.points.map((at) => standing(ctx, { hex: lake.hex, at })), ctx.R * 0.1, true) }));
  return ctx.shoreLines;
}
/** Every lake as one path's d ('' without any). */
export const lakePath = (ctx) => shores(ctx).map(({ points }) => `M${points.map(([x, y]) => `${f(x)},${f(y)}`).join('L')}Z`).join('');

/** Whether a point is inside a closed line. */
export function inside([x, y], points) {
  let is = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [ax, ay] = points[i]; const [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) is = !is;
  }
  return is;
}
/** Whether a point is in a lake, or within `by` of its shore. */
export const inLake = (ctx, q, by = 0) => shores(ctx).some(({ points }) => inside(q, points) || (by > 0 && points.some(([x, y]) => Math.hypot(x - q[0], y - q[1]) < by)));

/** How far a point is from a line, and where on it: {d, i, at}. */
export function fromLine([x, y], points) {
  let best = { d: Infinity, i: 0, at: points[0] };
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [ax, ay] = points[i]; const ux = points[i + 1][0] - ax; const uy = points[i + 1][1] - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)));
    const q = [ax + ux * t, ay + uy * t]; const d = Math.hypot(x - q[0], y - q[1]);
    if (d < best.d) best = { d, i, at: q };
  }
  return best;
}

/* ---- the icons ----------------------------------------------------------- */

// black silhouettes in a box about -10..10, their foot at 6
const SHAPE = {
  city: 'M-10,6V-3H-8.5V-5H-7V-3H-5.5V0H-3V-8L0,-12L3,-8V0H5.5V-3H7V-5H8.5V-3H10V6H2V2.5H-2V6Z',
  town: 'M-10,6V-2L-6,-6L-2,-2V-7L1,-13L4,-7V0L7,-3L11,1V6H3V2H0V6Z',
  village: 'M-9,6V-1L-4.5,-6L0,-1V1L4,-3L8.5,1.5V6H5.5V3H3V6H-3V2H-6V6Z',
  hamlet: 'M-4.5,6V-1H-6L0,-7L6,-1H4.5V6H1.5V2H-1.5V6Z',
  inn: 'M-9.500,6V0H-10.500L-5,-6L.5,0H-.5V6H-3.500V2H-6.500V6ZM2.500,6V-8H9.500V-6H4.500V6ZM6.500,-4.500H9.500V.5H6.500Z',
  ruin: 'M-9,6V-6H-6V-3H-4V-8L-1,-5V2H2V-2L5,0V3H9V6Z',
  lair: 'M-9,6Q-9,-8 0,-8Q9,-8 9,6H4.5Q4.5,-2 0,-2Q-4.5,-2 -4.5,6Z',
  stronghold: 'M-9,6V-9H-6.5V-7H-5V-9H-2.5V-2H2.5V-9H5V-7H6.5V-9H9V6H2.5V2.5H-2.5V6Z',
};
/** The places every style draws from the shapes here, at any scale. */
export const SHARED = ['city', 'hamlet', 'inn', 'waterfall', 'bridge'];
const SETTLED = new Set(['city', 'town', 'village', 'hamlet', 'inn']);
const KEEPS = new Set(['stronghold', 'ruin']);

/**
 * A place's icon, its middle at (x, y) and `k` pixels to a unit. `dress`:
 * {ink, halo, haloWidth, paper (drawn in outline on this), water, falls,
 * cross, own: {kind: markup}}. `added` is what the caller says of a kind of
 * its own (extend.js). `part` 'glow' is the light under one of those alone,
 * drawn before every icon.
 */
export function icon(kind, x, y, k, dress, { turn = 0, part = '', added = null } = {}) {
  const { ink, halo, haloWidth = 3.6, paper = '', water, falls, cross, own = {} } = dress;
  const wrap = (body, how = '') => `<g transform="translate(${f(x)},${f(y)})${turn ? ` rotate(${f(turn)})` : ''} scale(${k.toFixed(3)})"${how}>${body}</g>`;
  if (part === 'glow') return added?.glow ? wrap(`<path d="${added.path}" fill="none" stroke="${added.glow.colour}" stroke-width="${haloWidth + added.glow.width}" stroke-linejoin="round" opacity="${added.glow.opacity}"/>`) : '';
  const named = ` data-place="${kind}"`;
  if (Object.hasOwn(own, kind)) return wrap(own[kind], named);
  if (kind === 'waterfall') {
    return wrap(`<circle r="7" fill="${water}" stroke="${halo}" stroke-width="${haloWidth}" paint-order="stroke"/>${paper ? `<circle r="7" fill="none" stroke="${ink}" stroke-width="1.6"/>` : ''}<path d="M-3,-4V2M0,-4V4M3,-4V2" fill="none" stroke="${falls}" stroke-width="1.6" stroke-linecap="round"/>`, named);
  }
  if (kind === 'bridge') {
    const rails = 'M-10,-5L-7,-3H7L10,-5M-10,5L-7,3H7L10,5';
    return wrap(`<path d="${rails}" fill="none" stroke="${halo}" stroke-width="4" stroke-linejoin="round"/><path d="M-8,-2.5H8V2.5H-8Z" fill="${ink}"/><path d="${rails}" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>`, named);
  }
  const shape = added?.path ?? SHAPE[kind];
  if (!shape) return wrap(`<path d="M-6,-6L6,6M6,-6L-6,6" stroke="${halo}" stroke-width="${3.4 + haloWidth}" stroke-linecap="round"/><path d="M-6,-6L6,6M6,-6L-6,6" stroke="${cross}" stroke-width="3.5" stroke-linecap="round"/>`, named);
  const line = (fill, stroke, w) => `<path d="${shape}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" paint-order="stroke"/>`;
  const light = line(halo, halo, haloWidth + (paper || added?.fill ? 1.4 : 0));
  if (added?.fill) return wrap(light + line(added.fill, ink, 2.4), named);
  return wrap(paper && !added?.solid ? light + line(paper, ink, 2.8) : line(ink, halo, haloWidth), named);
}

/** How a bridge lies and where: on the road within reach of it, else across
 *  the river, else level. */
function bridged(ctx, [x, y]) {
  const near = (kinds, reach) => ctx.lineOf.filter(({ route }) => kinds.includes(route.kind))
    .map(({ points }) => ({ ...fromLine([x, y], points), points })).filter(({ d }) => d < ctx.R * reach).sort((a, b) => a.d - b.d)[0];
  const way = ({ points, i }) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 2)]];
    const t = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    return t > 90 ? t - 180 : t <= -90 ? t + 180 : t;
  };
  const road = near(['road', 'track'], 0.3);
  if (road) return { at: road.at, turn: way(road) };
  const river = near(['river'], 0.3);
  return river ? { at: river.at, turn: way(river) > 0 ? way(river) - 90 : way(river) + 90 } : { at: [x, y], turn: 0 };
}

/* ---- the lettering ------------------------------------------------------- */

const SIDES = ['left', 'right', 'above', 'below'];
const wide = (words, face, R) => {
  const text = face.caps ? words.toUpperCase() : words;
  return text.length * R * (face.size * (face.caps ? 0.62 : face.small ? 0.58 : 0.52) + (face.spacing ?? 0));
};
const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/** A long name in two lines, broken at the space nearest its middle. */
export function broken(words, face, R) {
  if (wide(words, face, R) <= R * 1.7) return [words];
  const spaces = [...words.matchAll(/ /g)].map((m) => m.index).filter((i) => i >= 3 && words.length - i - 1 >= 3);
  if (!spaces.length) return [words];
  const at = spaces.reduce((a, b) => (Math.abs(b - words.length / 2) < Math.abs(a - words.length / 2) ? b : a));
  return [words.slice(0, at), words.slice(at + 1)];
}

const style = (ctx, face, R) => `font-family="${face.font}" font-size="${f(R * face.size)}"${face.weight ? ` font-weight="${face.weight}"` : ''}${face.italic ? ' font-style="italic"' : ''}${face.spacing ? ` letter-spacing="${f(R * face.spacing)}"` : ''} fill="${face.fill}"${face.halo ? ` stroke="${face.halo}" stroke-width="${f(R * face.haloWidth)}" stroke-linejoin="round" paint-order="stroke"` : ''}`;
const say = (ctx, face, words) => ctx.esc(face.caps ? words.toUpperCase() : words);

// one or two lines of a name at a spot: `anchor` start, middle or end, y the first baseline
function lettered(ctx, face, lines, x, y, anchor, attr) {
  const size = ctx.R * face.size;
  return lines.map((words, i) => `<text x="${f(x)}" y="${f(y + i * size)}" text-anchor="${anchor}" ${style(ctx, face, ctx.R)} ${attr}>${say(ctx, face, words)}</text>`).join('');
}

// where a name may go round an icon that reaches `w` either side of it, `up` above and `down` below
function spots(x, y, w, up, down, tw, th, size, gap) {
  const top = (v) => v + size * 0.78;            // a box's top to its first baseline
  const mid = y + (down - up) / 2;
  const at = (bx, by, anchor, tx) => ({ box: [bx, by, bx + tw, by + th], x: tx, y: top(by), anchor });
  const right = x + w + gap; const left = x - w - gap; const below = y + down + gap * 0.6; const above = y - up - gap * 0.6 - th;
  return {
    right: at(right, mid - th / 2, 'start', right), left: at(left - tw, mid - th / 2, 'end', left),
    below: at(x - tw / 2, below, 'middle', x), above: at(x - tw / 2, above, 'middle', x),
    ne: at(right - gap, above + th * 0.3, 'start', right - gap), se: at(right - gap, below - th * 0.3, 'start', right - gap),
    nw: at(left + gap - tw, above + th * 0.3, 'end', left + gap), sw: at(left + gap - tw, below - th * 0.3, 'end', left + gap),
  };
}

// a route's name along it: the straightest clear run, offset to ride above the line, or null
function along(ctx, points, words, face, boxes, centred) {
  const R = ctx.R; const need = wide(words, face, R) * 1.15;
  const step = R * 0.1; const even = [];
  // evenly spaced, then smoothed over half a hex
  let left = 0;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [a, b] = [points[i], points[i + 1]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (left <= l) { even.push([a[0] + ((b[0] - a[0]) * left) / (l || 1), a[1] + ((b[1] - a[1]) * left) / (l || 1)]); left += step; }
    left -= l;
  }
  const calm = even.map((_, i) => {
    const k = Math.min(3, i, even.length - 1 - i); const run = even.slice(i - k, i + k + 1);
    return [0, 1].map((c) => run.reduce((s, p) => s + p[c], 0) / run.length);
  });
  const many = Math.ceil(need / step); const heading = (i) => Math.atan2(calm[i + 2][1] - calm[i][1], calm[i + 2][0] - calm[i][0]);
  const wet = centred ? [] : calm.map((q) => inLake(ctx, q));
  let best = null;
  for (let s = 0; s + many < calm.length; s += 3) {
    const run = calm.slice(s, s + many + 1);
    if (run.some(([x, y]) => x < ctx.pad * 0.5 || y < ctx.pad * 0.5 || x > ctx.width - ctx.pad * 0.5 || y > ctx.height - ctx.pad * 0.5)) continue;
    // a river's name keeps to the river, where it runs on under a lake
    if (wet.slice(s, s + many + 1).filter(Boolean).length > many / 4) continue;
    let bend = 0;
    for (let i = s; i + 6 < s + many; i += 1) bend = Math.max(bend, Math.abs(Math.atan2(Math.sin(heading(i + 4) - heading(i)), Math.cos(heading(i + 4) - heading(i)))));
    if (bend > 0.61) continue;
    const hits = run.filter(([x, y]) => boxes.some((b) => x > b[0] - R * 0.08 && x < b[2] + R * 0.08 && y > b[1] - R * 0.05 && y < b[3] + R * 0.25)).length;
    const cost = hits * 2 + bend * 6 + Math.abs(s + many / 2 - calm.length / 2) * 0.02;
    if (!best || cost < best.cost) best = { cost, run };
  }
  if (!best) return null;
  const run = best.run.at(-1)[0] < best.run[0][0] ? best.run.slice().reverse() : best.run;
  const lift = centred ? -R * face.size * 0.33 : R * 0.13;
  return run.map(([x, y], i) => {
    const a = run[Math.max(0, i - 1)]; const b = run[Math.min(run.length - 1, i + 1)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [x + ((b[1] - a[1]) / l) * lift, y - ((b[0] - a[0]) / l) * lift];
  });
}

/**
 * The lettering and icons of a map, with lines and lakes named. `dress` is
 * the icons' (see `icon`) with `k` (× R) their scale; `faces` the lettering:
 * {settlement, site, water, region, road, track, river, other (a caller's own line)}, each {font,
 * size (× R), fill, halo, haloWidth, weight, italic, spacing, caps, small}.
 * On a map that isn't `fine` the places and labels are the style's own, so
 * only routes' and lakes' names are set here. The routes whose names have no
 * room are left on ctx.unprinted.
 */
export function lettering(ctx, { dress, faces }) {
  const R = ctx.R; const out = []; const boxes = [];      // [x0, y0, x1, y1, cost]
  const font = (kind, face) => (ctx.fonts[kind] ? { ...face, font: ctx.fonts[kind] } : face);
  const shown = (hex) => ctx.inWindow.has(hex);
  const k = R * dress.k;
  const places = ctx.fine ? ctx.places.filter((p) => shown(p.hex)) : [];
  const stood = places.map((p) => {
    const [x, y] = standing(ctx, p);
    return { p, ...(p.kind === 'bridge' ? bridged(ctx, [x, y]) : { at: [x, y], turn: 0 }) };
  });
  const lakes = shores(ctx).filter(({ lake }) => lake.name);
  const ways = ctx.lineOf.filter(({ route }) => route.name);
  if (ctx.fine || ways.length || lakes.length) {
    if (ctx.numbers) for (const { at } of ctx.shown) {
      const [x, y] = ctx.centre(at); const top = ctx.grid.orientation === 'flat' ? y - R * 0.84 : y - R * 0.84;
      boxes.push([x - R * 0.28, top, x + R * 0.28, top + R * 0.24, 6]);
    }
  }
  for (const { p, at: [x, y] } of stood) boxes.push([x - 9 * k, y - 9 * k, x + 9 * k, y + 7 * k, 8]);

  // a mapper's own labels stay where they are put
  const labels = ctx.fine ? ctx.labels.filter((l) => shown(l.hex)).map((l) => {
    const wet = l.what ? l.what === 'water' : ctx.look.get(l.hex) === 'water';
    const face = font('label', wet ? faces.water : faces.region); const words = String(l.text).trim(); const [x, y] = standing(ctx, l);
    const w = wide(words, face, R) / 2; const h = R * face.size;
    boxes.push([x - w, y - h * 0.5, x + w, y + h * 0.5, 10]);
    return { face, words, x, y: y + h * 0.3 };
  }) : [];

  const trodden = ctx.fine ? ctx.lineOf.filter(({ route }) => !ctx.added.routes.get(route.kind)?.overlay).flatMap(({ points }) => points.filter((_, i) => i % 2 === 0)) : [];
  const named = [];
  const place = (words, face, x, y, [w, up, down], side, attr) => {
    const lines = broken(words, face, R); const size = R * face.size;
    const tw = Math.max(...lines.map((l) => wide(l, face, R))); const th = size * lines.length;
    const all = spots(x, y, w, up, down, tw, th, size, R * 0.08);
    const cost = ({ box }) => boxes.reduce((s, b) => s + (over(box, b) > 1 ? b[4] : 0), 0)
      + (box[0] < 2 || box[1] < 2 || box[2] > ctx.width - 2 || box[3] > ctx.height - 2 ? 20 : 0)
      + (trodden.some(([a, b]) => a > box[0] && a < box[2] && b > box[1] && b < box[3]) ? 1 : 0);
    let best = SIDES.includes(side) ? all[side] : null;
    if (!best) { let low = Infinity; for (const spot of Object.values(all)) { const c = cost(spot); if (c < low) { low = c; best = spot; } } }
    boxes.push([...best.box, 10]);
    named.push(lettered(ctx, face, lines, best.x, best.y, best.anchor, attr));
  };
  const rank = ({ kind }) => (SETTLED.has(kind) ? 0 : KEEPS.has(kind) ? 1 : 2);
  const order = stood.filter(({ p }) => String(p.name ?? '').trim() && !p.quiet)
    .sort((a, b) => rank(a.p) - rank(b.p) || a.at[1] - b.at[1] || (String(a.p.id) < String(b.p.id) ? -1 : 1));
  const nameOf = ({ p, at: [x, y] }) => {
    const half = (ctx.added.places.get(p.kind)?.half ?? (p.kind === 'hamlet' ? 6.5 : 10)) * k;
    place(String(p.name).trim(), font('place', p.kind === 'waterfall' ? faces.water : SETTLED.has(p.kind) ? faces.settlement : faces.site),
      x, y, [half, 9 * k, 7 * k], p.side, 'data-place-name=""');
  };
  // those told which side to stand on first, then the waters, then whoever finds room
  for (const s of order) if (s.p.side) nameOf(s);
  for (const { lake, points } of lakes) {
    const face = font('label', faces.water); const words = String(lake.name).trim();
    const xs = points.map((q) => q[0]); const ys = points.map((q) => q[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const size = R * face.size;
    // inside, at the widest level reach of water that holds it, unless it is told which side of the shore
    const reach = (y) => {
      const cuts = points.flatMap((a, i) => { const b = points[(i + 1) % points.length]; return (a[1] > y) !== (b[1] > y) ? [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])] : []; }).sort((a, b) => a - b);
      let best = [0, 0]; for (let i = 0; i + 1 < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > best[1] - best[0]) best = [cuts[i], cuts[i + 1]];
      return best;
    };
    const lines = broken(words, face, R); const found = [];
    for (const text of lake.side ? [] : lines.length > 1 ? [[words], lines] : [lines]) {
      const tw = Math.max(...text.map((l) => wide(l, face, R))); const th = size * text.length;
      for (let y = y0 + th / 2; y <= y1 - th / 2; y += R * 0.08) {
        const spans = [y - th * 0.4, y, y + th * 0.4].map(reach); const [a, b] = [Math.max(...spans.map((s) => s[0])), Math.min(...spans.map((s) => s[1]))];
        if (b - a < tw / 0.85) continue;
        const middle = (a + b) / 2;
        for (const x of [middle, a + tw * 0.56, b - tw * 0.56]) {
          const box = [x - tw / 2, y - th / 2, x + tw / 2, y + th / 2];
          found.push({ text, x, y, box, cost: boxes.reduce((s, q) => s + (over(box, q) > 1 ? q[4] : 0), 0) + Math.abs(y - (y0 + y1) / 2) / R + Math.abs(x - middle) / R + text.length * 0.4 });
        }
      }
    }
    // or across a smaller one, its words running over the shore a little
    if (!found.length && !lake.side) {
      const text = words.includes(' ') ? [words.slice(0, words.lastIndexOf(' ')), words.slice(words.lastIndexOf(' ') + 1)] : [words];
      const tw = Math.max(...text.map((l) => wide(l, face, R))); const th = size * text.length; const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
      if (tw < (x1 - x0) * 2) found.push({ text, x, y, cost: 0, box: [x - tw / 2, y - th / 2, x + tw / 2, y + th / 2] });
    }
    const best = found.sort((a, b) => a.cost - b.cost)[0];
    if (best) {
      boxes.push([...best.box, 10]);
      named.push(lettered(ctx, face, best.text, best.x, best.box[1] + size * 0.78, 'middle', 'data-lake-name=""'));
    } else place(words, face, (x0 + x1) / 2, (y0 + y1) / 2, [(x1 - x0) / 2, (y1 - y0) / 2, (y1 - y0) / 2], lake.side, 'data-lake-name=""');
  }
  for (const s of order) if (!s.p.side) nameOf(s);

  ways.forEach(({ route, points }, i) => {
    // a line that lies over the map rather than on the ground carries its name on it
    const own = ctx.added.routes.get(route.kind); const laid = Boolean(own?.overlay);
    const face = font('place', own ? { ...faces.other, fill: own.colour } : faces[route.kind]); const words = String(route.name).trim();
    const run = along(ctx, points, words, face, boxes, laid);
    if (!run) { ctx.unprinted.push(route.id ?? ''); return; }
    const id = `${ctx.uid}-way${i}`;
    for (const [x, y] of run) boxes.push([x - R * 0.06, y - R * 0.2, x + R * 0.06, y, 4]);
    out.push(`<path id="${id}" d="M${run.map(([x, y]) => `${f(x)},${f(y)}`).join('L')}" fill="none"/><text text-anchor="middle" ${style(ctx, face, R)}${laid ? ' opacity=".8"' : ''} data-way-name=""><textPath href="#${id}" startOffset="50%">${say(ctx, face, words)}</textPath></text>`);
  });
  const mark = ({ p, at: [x, y], turn }, part = '') => icon(p.kind, x, y, p.kind === 'village' ? k * 0.9 : k, dress, { turn, part, added: ctx.added.places.get(p.kind) });
  out.push(stood.map((s) => mark(s, 'glow')).join(''));
  out.push(stood.filter(({ p }) => p.kind === 'bridge').map((s) => mark(s)).join(''));
  out.push(stood.filter(({ p }) => p.kind !== 'bridge').sort((a, b) => a.at[1] - b.at[1]).map((s) => mark(s)).join(''));
  out.push(labels.map(({ face, words, x, y }) => lettered(ctx, face, [words], x, y, 'middle', 'data-label=""')).join(''), named.join(''));
  return out.join('');
}

/* ---- finding what was drawn ---------------------------------------------- */

const FIRST = ['place', 'label', 'route', 'lake'];
/** The marks within `reach` of a point, a place first, then a label, a line
 *  and a lake, the nearest first of each: [{kind, id, d}]. */
export function thingsAt(ctx, q, reach) {
  const found = [];
  const add = (kind, id, d) => { if (d <= reach) found.push({ kind, id, d }); };
  for (const p of ctx.places) if (ctx.inWindow.has(p.hex)) { const [x, y] = standing(ctx, p); add('place', p.id, Math.hypot(x - q[0], y - q[1])); }
  for (const l of ctx.labels) if (ctx.inWindow.has(l.hex)) {
    const [x, y] = standing(ctx, l); const w = String(l.text).length * ctx.R * 0.1;
    add('label', l.id, Math.hypot(Math.max(0, Math.abs(x - q[0]) - w), y - q[1]));
  }
  for (const { route, points } of ctx.lineOf) add('route', route.id, fromLine(q, points).d);
  for (const { lake, points } of shores(ctx)) add('lake', lake.id, inside(q, points) ? 0 : fromLine(q, [...points, points[0]]).d);
  return found.sort((a, b) => FIRST.indexOf(a.kind) - FIRST.indexOf(b.kind) || a.d - b.d);
}

