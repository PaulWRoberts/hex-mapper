// Helpers for editing a hex map: what each kind of mark draws as, which
// hexes are in sight, and what a tap or a drag with each tool does. Pure
// functions over plain data: no DOM, no state kept. The caller owns the
// pointer events, undo and saving.
//
// A map being edited is a list of shapes, oldest first, each with an `id`:
// `hex` {hex, look}, `route` {what, hexes, bends, off, name}, `place` {hex, what, name,
// at, side, quiet}, `hex_label` {hex, text, at, what}, `lake` {hex, points, name, side},
// `here` {hex} and `setup` {detail, edge} (how the whole map is drawn). Each names hexes by their
// printed numbers, and a spot in one as {hex, at: [x, y]}, hundredths of a hex's size
// from its centre. `records` turns them into what drawHexMap takes.

import { centre, hexAt, hexesIn, hexLine, label, nearestHex, neighbours, onGrid, parseLabel } from './grid.js';

/** drawHexMap's records for the shapes (and a route being
 *  laid, `laying`: its hexes so far). */
export function records(grid, shapes, laying = null) {
  const out = { grid, hexes: [], routes: [], places: [], labels: [], lakes: [], here: null };
  // what a mark leaves unsaid stays unsaid
  const said = (s, ...keys) => Object.fromEntries(keys.filter((k) => s[k] != null && s[k] !== '').map((k) => [k, s[k]]));
  for (const s of shapes) {
    if (s.kind === 'hex') out.hexes.push({ hex: s.hex, look: s.look });
    else if (s.kind === 'route') out.routes.push({ id: s.id, kind: s.what, hexes: s.hexes, ...said(s, 'bends', 'off', 'name') });
    else if (s.kind === 'place') out.places.push({ id: s.id, hex: s.hex, kind: s.what, name: s.name ?? '', ...said(s, 'at', 'side', 'quiet') });
    else if (s.kind === 'hex_label') out.labels.push({ id: s.id, hex: s.hex, text: s.text, ...said(s, 'at', 'what') });
    else if (s.kind === 'lake') out.lakes.push({ id: s.id, hex: s.hex, points: s.points, ...said(s, 'name', 'side') });
    else if (s.kind === 'setup') Object.assign(out, said(s, 'detail', 'edge'));
    else if (s.kind === 'here') out.here = s.hex;
  }
  if (laying?.hexes?.length > 1) out.routes.push({ id: 'laying', kind: laying.what, hexes: laying.hexes, ...said(laying, 'bends', 'off') });
  return out;
}

/** Every hex a shape names. */
export function hexesOf(shape) {
  return shape.kind === 'route' ? shape.hexes ?? [] : shape.hex ? [shape.hex] : [];
}

/**
 * The hexes in sight: all of the grid's frame when it has one, the whole
 * grid when it is small (a book's map), else a window round what is drawn and `focus` (We are here?, else the newest
 * mark). It never moves while what is drawn stays `margin` hexes inside the
 * window kept from before (`kept`, the last answer's `bounds`), so the
 * paper doesn't jump under the mapper's pen; it grows `grow` hexes further
 * when it must. It is at least `cols` × `rows`, and at most `most` each way,
 * centred on `focus` when what is drawn spans more, always inside the grid.
 *
 * It comes back in only when asked: given `was` (an earlier answer's `need`,
 * from before something was erased), each side what is drawn has drawn in
 * from comes in after it, to as much room as growing leaves, never smaller
 * than `cols` × `rows` nor past the kept window. The caller picks the moment,
 * so the hexes don't move between two rubs of the eraser.
 *
 * Answers {bounds: [c0, c1, r0, r1], hexes: [[col, row], …], need}: `need`
 * is the box of what is drawn (and `focus`), in the same order as `bounds`,
 * or null when nothing is.
 */
export function sightOf(grid, shapes, focus = null, { kept: given = null, was = null, cols = 11, rows = 9, margin = 1, grow = 2, whole = 400, most = 41 } = {}) {
  const f = grid.first ?? 1;
  const scheme = grid.scheme ?? 'ccrr';
  const lastCol = f + grid.cols - 1; const lastRow = f + grid.rows - 1;
  let kept = given;
  let bounds = grid.frame ?? [f, lastCol, f, lastRow];
  let drawn = null;
  if (!grid.frame && grid.cols * grid.rows > whole) {
    const seen = [...shapes.flatMap(hexesOf), ...(focus ? [focus] : [])].map((h) => parseLabel(h, scheme)).filter(Boolean);
    const middle = [f + Math.floor(grid.cols / 2), f + Math.floor(grid.rows / 2)];
    const at = parseLabel(focus ?? '', scheme) ?? seen.at(-1) ?? middle;
    const cs = seen.length ? seen.map((h) => h[0]) : [middle[0]];
    const rs = seen.length ? seen.map((h) => h[1]) : [middle[1]];
    const need = [Math.min(...cs), Math.max(...cs), Math.min(...rs), Math.max(...rs)];
    drawn = seen.length ? need : null;
    if (kept && was) kept = drawnIn(kept, was, drawn, middle, { cols, rows, room: margin + grow });
    const inside = kept && need[0] - margin >= kept[0] && need[1] + margin <= kept[1]
      && need[2] - margin >= kept[2] && need[3] + margin <= kept[3];
    if (inside) bounds = kept;
    else {
      const span = (lo, hi, was, want, centre, low, high) => {
        let a = Math.min(lo - margin - (was ? grow : 0), was ? was[0] : Infinity);
        let b = Math.max(hi + margin + (was ? grow : 0), was ? was[1] : -Infinity);
        if (b - a + 1 < want) { const more = want - (b - a + 1); a -= Math.floor(more / 2); b += Math.ceil(more / 2); }
        if (b - a + 1 > most) { a = centre - Math.floor(most / 2); b = a + most - 1; }
        if (a < low) { b += low - a; a = low; }
        if (b > high) { a -= b - high; b = high; }
        return [Math.max(low, a), Math.min(high, b)];
      };
      const [c0, c1] = span(need[0], need[1], kept && [kept[0], kept[1]], cols, at[0], f, lastCol);
      const [r0, r1] = span(need[2], need[3], kept && [kept[2], kept[3]], rows, at[1], f, lastRow);
      bounds = [c0, c1, r0, r1];
    }
  }
  return { bounds, hexes: hexesIn(bounds), need: drawn };
}

/** The kept window with each side brought in that what is drawn (`need`) has
 *  drawn in from since `was`; `middle` stands for a sheet with nothing on it. */
function drawnIn(kept, was, need, middle, { cols, rows, room }) {
  const along = (i, want, home) => {
    const [low, high] = [kept[i], kept[i + 1]];
    if (high - low + 1 <= want) return [low, high];
    const at = Math.min(high, Math.max(low, home));
    let a = !need || need[i] > was[i] ? Math.max(low, (need ? need[i] : at) - room) : low;
    let b = !need || need[i + 1] < was[i + 1] ? Math.min(high, (need ? need[i + 1] : at) + room) : high;
    const short = want - (b - a + 1);
    if (short > 0) {
      a = Math.max(low, a - Math.floor(short / 2));
      b = Math.min(high, a + want - 1);
      a = Math.max(low, b - want + 1);
    }
    return [a, b];
  };
  return [...along(0, cols, middle[0]), ...along(2, rows, middle[1])];
}

/** Whether two printed hexes are next to each other on the grid. */
export function adjacent(grid, a, b) {
  const scheme = grid.scheme ?? 'ccrr';
  const at = parseLabel(a, scheme);
  return Boolean(at) && neighbours(grid, at).some(([, h]) => label(h, scheme) === b);
}

/**
 * A tap on `hex` while laying a route ({what, hexes}): answers {laying,
 * done, refused}. The first tap starts it; a tap next to its last hex
 * extends it; a tap on its last hex finishes it (done: the route, when it
 * has two hexes or more); stepping back onto the hex before takes the last
 * one off; any other hex is refused (with the line to say).
 */
export function layRoute(grid, laying, hex, most = 60) {
  const hexes = laying?.hexes ?? [];
  if (!onGrid(grid, parseLabel(hex, grid.scheme ?? 'ccrr') ?? [0, 0])) return { laying, done: null, refused: 'That hex is off the sheet.' };
  if (!hexes.length) return { laying: { ...laying, hexes: [hex] }, done: null, refused: '' };
  const last = hexes.at(-1);
  if (hex === last) {
    return hexes.length > 1 ? { laying: { ...laying, hexes: [] }, done: { what: laying.what, hexes }, refused: '' }
      : { laying: { ...laying, hexes: [] }, done: null, refused: '' };
  }
  if (hexes.length > 1 && hex === hexes.at(-2)) return { laying: { ...laying, hexes: hexes.slice(0, -1) }, done: null, refused: '' };
  if (!adjacent(grid, last, hex)) return { laying, done: null, refused: `Pick a hex next to ${last}, or tap ${last} again to finish.` };
  const longer = [...hexes, hex];
  if (longer.length >= most) return { laying: { ...laying, hexes: [] }, done: { what: laying.what, hexes: longer }, refused: '' };
  return { laying: { ...laying, hexes: longer }, done: null, refused: '' };
}

/**
 * A drag through `hex` while tracing a route ({what, hexes}): answers
 * {laying, refused}. The first hex starts it; moving on lays the hex, and
 * every hex on the way when the hand skipped some; moving back onto the hex
 * before takes the last one off; staying in a hex changes nothing. A route
 * stops growing at `most` hexes, and off the sheet. Letting go finishes it
 * (the caller keeps it when it has two hexes or more).
 */
export function traceRoute(grid, laying, hex, most = 60) {
  const scheme = grid.scheme ?? 'ccrr';
  const hexes = laying?.hexes ?? [];
  const at = parseLabel(hex, scheme);
  if (!at || !onGrid(grid, at)) return { laying, refused: '' };
  if (!hexes.length) return { laying: { ...laying, hexes: [hex] }, refused: '' };
  if (hex === hexes.at(-1)) return { laying, refused: '' };
  if (hexes.length > 1 && hex === hexes.at(-2)) return { laying: { ...laying, hexes: hexes.slice(0, -1) }, refused: '' };
  const longer = [...hexes];
  // along the sheet's edge, the side that stays on the sheet
  const from = parseLabel(hexes.at(-1), scheme);
  let line = hexLine(grid, from, at);
  if (!line.every((h) => onGrid(grid, h))) line = hexLine(grid, from, at, -1);
  for (const step of line) {
    if (!onGrid(grid, step)) break;
    if (longer.length >= most) return { laying: { ...laying, hexes: longer }, refused: `A ${laying.what} runs through ${most} hexes at most.` };
    longer.push(label(step, scheme));
  }
  return { laying: { ...laying, hexes: longer }, refused: '' };
}

/** The hexes a brush covers with its middle on `hex`: those within `reach`
 *  steps of it (0: that hex alone, 1: three across, 2: five), on the map. */
export function brushOver(grid, hex, reach = 0) {
  const scheme = grid.scheme ?? 'ccrr';
  const at = parseLabel(hex, scheme);
  if (!at) return [];
  // stepped over the map's edge and back, so a brush half off it still covers what is on it
  const open = { ...grid, first: -999, cols: 9999, rows: 9999, frame: null };
  const found = new Map([[String(at), at]]);
  let edge = [at];
  for (let step = 0; step < reach; step += 1) {
    edge = edge.flatMap((h) => neighbours(open, h).map(([, there]) => there)).filter((h) => !found.has(String(h)) && found.set(String(h), h));
  }
  return [...found.values()].filter((h) => onGrid(grid, h)).map((h) => label(h, scheme));
}

/**
 * A drag through `hex` with a brush, to paint or rub out: answers the stroke
 * so far, {at, hexes}, each hex once in the order the brush came to it.
 * Start with null. Hexes a quick hand skipped are covered too.
 */
export function brushStroke(grid, stroke, hex, reach = 0) {
  const scheme = grid.scheme ?? 'ccrr';
  const at = parseLabel(hex, scheme);
  if (!at || hex === stroke?.at) return stroke;
  const way = stroke ? hexLine(grid, parseLabel(stroke.at, scheme), at).filter((h) => onGrid(grid, h)) : [at];
  const hexes = new Set(stroke?.hexes);
  for (const h of way) for (const covered of brushOver(grid, label(h, scheme), reach)) hexes.add(covered);
  return { at: hex, hexes: [...hexes] };
}

/* ---- drawn by a free hand ------------------------------------------------ */

const MOST_BENDS = 4;
const FAR = 200;                // how far from its hex's centre a bend may be
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// a spot on the plane where a hex's centre to corner is 1, and back
const onPlane = (grid, { hex, at }) => { const [x, y] = centre(grid, parseLabel(hex, grid.scheme ?? 'ccrr')); return [x + (at?.[0] ?? 0) / 100, y + (at?.[1] ?? 0) / 100]; };
const inHex = (grid, hex, [x, y]) => { const [cx, cy] = centre(grid, hex); return [Math.round((x - cx) * 100), Math.round((y - cy) * 100)]; };
const offLine = (p, a, b) => {
  const ux = b[0] - a[0]; const uy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / (ux * ux + uy * uy || 1)));
  return apart(p, [a[0] + ux * t, a[1] + uy * t]);
};
// the corners a hand's line can't do without (Douglas-Peucker), as indexes
function corners(points, by) {
  const keep = new Set([0, points.length - 1]); const todo = [[0, points.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(); let far = by; let at = -1;
    for (let i = a + 1; i < b; i += 1) { const d = offLine(points[i], points[a], points[b]); if (d > far) { far = d; at = i; } }
    if (at > 0) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return [...keep].sort((a, b) => a - b);
}

/** The spot {hex, at} moved by [x, y] hundredths, in the hex it then stands in.
 *  Null when that is off the map. */
export function moved(grid, spot, [dx, dy]) {
  const [x, y] = onPlane(grid, spot); const q = [x + dx / 100, y + dy / 100];
  const hex = hexAt(grid, ...q);
  return onGrid(grid, hex) ? { hex: label(hex, grid.scheme ?? 'ccrr'), at: inHex(grid, hex, q) } : null;
}

/** How far apart two spots are, in hexes' sizes. */
export const between = (grid, a, b) => apart(onPlane(grid, a), onPlane(grid, b));

/**
 * The route a free hand drew: `spots` ({hex, at}, in the order drawn, some
 * maybe off the map) as {hexes, bends, off}, or null when it never touches the
 * map. A stretch past the map's edge belongs to the hexes beside it. Each end joins the nearest spot within `reach` of it in
 * `joins` ([[spot, …], …], the first list with one near wins). A hex whose
 * corner it only clips (under `clip` of a hex's size) is left out, so the
 * party doesn't travel through it. Ends drawn off the map carry on past it.
 */
export function freeRoute(grid, spots, { joins = [], reach = 0.2, clip = 0.25, tolerance = 0.04, most = 60 } = {}) {
  const on = (q) => onGrid(grid, hexAt(grid, ...q));
  let drawn = spots.map((s) => onPlane(grid, s));
  // as far towards `b` from `a` as `near` holds
  const cut = (a, b, near) => {
    let [low, high] = [0, 1]; const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let i = 0; i < 20; i += 1) { const t = (low + high) / 2; if (near(at(t))) low = t; else high = t; }
    return at(low);
  };
  const start = drawn.findIndex(on);
  if (start < 0) return null;
  let end = drawn.findLastIndex(on);
  // a quick hand goes over the edge between two spots: one is put where it does
  if (end < drawn.length - 1) { drawn.splice(end + 1, 0, cut(drawn[end], drawn[end + 1], on)); end += 1; }
  if (start > 0) { drawn.splice(start, 0, cut(drawn[start], drawn[start - 1], on)); end += 1; }
  const off = [start > 0 && 'start', end < drawn.length - 1 && 'end'].filter(Boolean);
  // the tail past the edge is kept as far as the offsets of the hex it leaves by reach
  const by = (to) => { const [x, y] = centre(grid, hexAt(grid, ...drawn[to])); return (q) => Math.abs(q[0] - x) < 1.9 && Math.abs(q[1] - y) < 1.9; };
  const [nearStart, nearEnd] = [by(start), by(end)];
  const first = drawn.findLastIndex((q, i) => i < start && !nearStart(q));
  const past = drawn.findIndex((q, i) => i > end && !nearEnd(q));
  drawn = [...(first < 0 ? [] : [cut(drawn[first + 1], drawn[first], nearStart)]), ...drawn.slice(first + 1, past < 0 ? undefined : past),
    ...(past < 0 ? [] : [cut(drawn[past - 1], drawn[past], nearEnd)])];
  const join = (q) => {
    for (const list of joins) {
      const near = list.map((s) => onPlane(grid, s)).map((p) => [apart(p, q), p]).sort((a, b) => a[0] - b[0])[0];
      if (near && near[0] <= reach) return near[1];
    }
    return q;
  };
  if (!off.includes('start')) drawn.unshift(join(drawn[0]));
  if (!off.includes('end')) drawn.push(join(drawn.at(-1)));
  drawn = drawn.filter((q, i) => !i || apart(q, drawn[i - 1]) > 1e-4);
  if (drawn.length < 2) return null;
  const line = corners(drawn, tolerance).map((i) => drawn[i]);
  // walked in small steps, to see which hexes it goes through and how far in each
  let runs = [];
  const step = 0.02;
  line.forEach((a, i) => {
    const b = line[i + 1]; if (!b) return;
    const n = Math.max(1, Math.ceil(apart(a, b) / step));
    for (let j = i ? 1 : 0; j <= n; j += 1) {
      const q = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]; const hex = nearestHex(grid, ...q); const corner = j === 0 || j === n;
      if (String(runs.at(-1)?.hex) !== String(hex)) runs.push({ hex, walk: [], length: 0 });
      const run = runs.at(-1); run.on ||= on(q); run.walk.push({ q, corner }); run.length += apart(a, b) / n;
    }
  });
  // those tails belong to the hex the line comes in or goes out by
  const tail = (gone, run, before) => {
    for (const g of gone) run.length += g.length;
    const walk = gone.flatMap((g) => g.walk);
    run.walk = before ? [...walk, ...run.walk] : [...run.walk, ...walk];
  };
  const [into, out] = [runs.findIndex((r) => r.on), runs.findLastIndex((r) => r.on)];
  if (into < 0) return null;                   // it only brushed the map's edge
  tail(runs.slice(out + 1), runs[out], false); tail(runs.slice(0, into), runs[into], true);
  runs = runs.slice(into, out + 1);
  const beside = (a, b) => neighbours(grid, a).some(([, h]) => String(h) === String(b));
  // the shortest clipped hex goes first, as long as those either side of it touch
  for (;;) {
    const at = runs.map((r, i) => [r.length, i]).filter(([l, i]) => l < clip && i > 0 && i < runs.length - 1
      && (beside(runs[i - 1].hex, runs[i + 1].hex) || String(runs[i - 1].hex) === String(runs[i + 1].hex))).sort((a, b) => a[0] - b[0])[0]?.[1];
    if (at === undefined) break;
    const [before, gone, after] = runs.slice(at - 1, at + 2); const half = Math.ceil(gone.walk.length / 2);
    before.walk.push(...gone.walk.slice(0, half)); before.length += gone.length / 2;
    after.walk.unshift(...gone.walk.slice(half)); after.length += gone.length / 2;
    runs.splice(at, 1);
    if (String(before.hex) === String(after.hex)) { before.walk.push(...after.walk); before.length += after.length; runs.splice(runs.indexOf(after), 1); }
  }
  // a line along a corner, or round the map's edge, can step over the hex between
  runs = runs.flatMap((r, i) => {
    if (!i || beside(runs[i - 1].hex, r.hex)) return [r];
    const a = runs[i - 1].walk.at(-1).q; const b = r.walk[0].q;
    const between = hexLine(grid, runs[i - 1].hex, r.hex).slice(0, -1).filter((h) => onGrid(grid, h));
    return [...between.map((hex, j) => { const t = (j + 1) / (between.length + 1); return { hex, walk: [{ q: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }] }; }), r];
  });
  if (runs.length > most) { runs = runs.slice(0, most); if (off.at(-1) === 'end') off.pop(); }
  const bends = runs.map(({ hex, walk }, i) => {
    let kept = walk.filter((w) => w.corner).map((w) => w.q);
    const ends = [i === 0 && walk[0].q, i === runs.length - 1 && walk.at(-1).q];
    if (ends[0] && kept[0] !== ends[0]) kept.unshift(ends[0]);
    if (ends[1] && kept.at(-1) !== ends[1]) kept.push(ends[1]);
    if (!kept.length) kept = [walk[Math.floor(walk.length / 2)].q];
    while (kept.length > (runs.length > 1 ? MOST_BENDS : MOST_BENDS * 2)) {
      const least = kept.map((q, j) => [j && kept[j + 1] ? offLine(q, kept[j - 1], kept[j + 1]) : Infinity, j]).sort((a, b) => a[0] - b[0])[0][1];
      kept.splice(least, 1);
    }
    return kept.map((q) => inHex(grid, hex, q).map((v) => Math.max(-FAR, Math.min(FAR, v))));
  });
  return { hexes: runs.map(({ hex }) => label(hex, grid.scheme ?? 'ccrr')), bends, ...(off.length ? { off: off.length === 2 ? 'both' : off[0] } : {}) };
}

/** The lake a free hand drew round `spots`: {hex, points}, or {refused: why not}. */
export function freeLake(grid, spots, { tolerance = 0.03, most = 48 } = {}) {
  let round = spots.map((s) => onPlane(grid, s)).filter((q, i, all) => !i || apart(q, all[i - 1]) > 1e-4);
  const size = (pts) => pts.reduce((s, [x, y], i) => { const [a, b] = pts[(i + 1) % pts.length]; return s + x * b - a * y; }, 0) / 2;
  if (round.length < 3 || Math.abs(size(round)) < 0.03) return { refused: 'Draw right round the lake, a little bigger.' };
  for (let by = tolerance, whole = round; ; by *= 1.3) {
    round = corners([...whole, whole[0]], by).slice(0, -1).map((i) => whole[i]);
    if (round.length <= most) break;
  }
  if (round.length < 3) return { refused: 'Draw right round the lake, a little bigger.' };
  const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const n = round.length;
  for (let i = 0; i < n; i += 1) for (let j = i + 2; j < n; j += 1) {
    if (i === 0 && j === n - 1) continue;
    const [a, b, c, d] = [round[i], round[i + 1], round[j], round[(j + 1) % n]];
    if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return { refused: 'Draw round the shore without crossing it.' };
  }
  const area = size(round); let [x, y] = [0, 0];
  round.forEach(([px, py], i) => { const [qx, qy] = round[(i + 1) % n]; const k = (px * qy - qx * py) / (6 * area); x += (px + qx) * k; y += (py + qy) * k; });
  let hex = hexAt(grid, x, y);
  if (!onGrid(grid, hex)) hex = round.map((q) => hexAt(grid, ...q)).find((h) => onGrid(grid, h));
  return hex ? { hex: label(hex, grid.scheme ?? 'ccrr'), points: round.map((q) => inHex(grid, hex, q)) } : { refused: 'That is off the map.' };
}

/** A round lake in the middle of `hex`, for a hand without a pointer. */
export const roundLake = (hex, across = 45, down = across) => ({ hex, points: Array.from({ length: 12 }, (_, i) => [Math.round(Math.cos((i * Math.PI) / 6) * across), Math.round(Math.sin((i * Math.PI) / 6) * down)]) });

/** The place whose icon is within `reach` hundredths of a spot, the nearest, or null. */
export function placeAt(grid, shapes, spot, reach = 30) {
  return shapes.filter((s) => s.kind === 'place' && parseLabel(s.hex, grid.scheme ?? 'ccrr')).map((s) => [between(grid, s, spot) * 100, s]).filter(([d]) => d <= reach).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
}

/** What a tap with the eraser on `hex` takes off: the topmost thing there,
 *  We are here? first, then a label, a place, the newest route through it,
 *  then the hex's own mark. Answers its id, or ''. */
export function eraseAt(shapes, hex) {
  const on = shapes.filter((s) => hexesOf(s).includes(hex));
  for (const kind of ['here', 'hex_label', 'place', 'route', 'lake', 'hex']) {
    const found = on.filter((s) => s.kind === kind).at(-1);
    if (found) return found.id;
  }
  return '';
}

/** What a hex holds one of: a new one takes the old one's place (unless it is
 *  given its own spot: see `placeAt`). The sheet holds one We are here? and one setup, and a hex any number of routes. */
const ONE_A_HEX = new Set(['hex', 'place', 'hex_label']);

/** The shape already on the sheet that a new one of `kind` on `hex` takes
 *  the place of, or null: the topmost, if several are there. */
export function replaced(shapes, kind, hex) {
  if (kind === 'here' || kind === 'setup') return shapes.findLast((s) => s.kind === kind) ?? null;
  if (ONE_A_HEX.has(kind)) return shapes.findLast((s) => s.kind === kind && s.hex === hex) ?? null;
  return null;
}

/** Whether marking `shape` would change nothing: `old` says the same. */
export function sameMark(old, shape) {
  return ['kind', 'hex', 'look', 'what', 'name', 'text', 'at', 'side', 'quiet', 'detail', 'edge', 'hexes', 'bends', 'off', 'points']
    .every((k) => JSON.stringify(old?.[k] || '') === JSON.stringify(shape[k] || ''));
}

/** Plain words for each look, route and place, for a toolbar. */
export const LOOK_NAMES = {
  clear: 'Clear', grass: 'Grassland', fields: 'Fields', forest: 'Forest', dense_forest: 'Deep woods',
  open_forest: 'Light woods', pine_forest: 'Pine woods',
  thorny_forest: 'Bramble thicket', fungal_forest: 'Mushroom wood', boggy_forest: 'Wet woods',
  craggy_forest: 'Rocky woods', hilly_forest: 'Wooded hills', jungle: 'Jungle', hills: 'Hills', broken: 'Broken lands',
  mountains: 'Mountains', volcano: 'Volcano', desert: 'Desert', ice: 'Ice', swamp: 'Swamp', bog: 'Bog', water: 'Water', city: 'City',
};
export const ROUTE_NAMES = { river: 'River', road: 'Road', track: 'Track', ley: 'Ley line' };
export const PLACE_NAMES = { city: 'City', town: 'Town', village: 'Village', hamlet: 'Hamlet', inn: 'Inn', stronghold: 'Stronghold', ruin: 'Ruin',
  lair: 'Lair', standing_stone: 'Standing stone', stone_circle: 'Stone circle', bridge: 'Bridge', waterfall: 'Waterfall', mark: 'Mark' };
/** The same, in the groups a picker shows them in. */
export const PLACE_GROUPS = [['Settlements', ['city', 'town', 'village', 'hamlet', 'inn']],
  ['Sites', ['stronghold', 'ruin', 'lair', 'standing_stone', 'stone_circle']], ['On the way', ['bridge', 'waterfall']], ['Other', ['mark']]];
