// Helpers for editing a hex map: what each kind of mark draws as, which
// hexes are in sight, and what a tap or a drag with each tool does. Pure
// functions over plain data: no DOM, no state kept. The caller owns the
// pointer events, undo and saving.
//
// A map being edited is a list of shapes, oldest first, each with an `id`:
// `hex` {hex, look}, `route` {what, hexes}, `place` {hex, what, name},
// `hex_label` {hex, text} and `here` {hex}. Each names hexes by their
// printed numbers. `records` turns them into what drawHexMap takes.

import { hexesIn, hexLine, label, neighbours, onGrid, parseLabel } from './grid.js';

/** drawHexMap's records for the shapes (and a route being
 *  laid, `laying`: its hexes so far). */
export function records(grid, shapes, laying = null) {
  const out = { grid, hexes: [], routes: [], places: [], labels: [], here: null };
  for (const s of shapes) {
    if (s.kind === 'hex') out.hexes.push({ hex: s.hex, look: s.look });
    else if (s.kind === 'route') out.routes.push({ id: s.id, kind: s.what, hexes: s.hexes });
    else if (s.kind === 'place') out.places.push({ id: s.id, hex: s.hex, kind: s.what, name: s.name ?? '' });
    else if (s.kind === 'hex_label') out.labels.push({ id: s.id, hex: s.hex, text: s.text });
    else if (s.kind === 'here') out.here = s.hex;
  }
  if (laying?.hexes?.length > 1) out.routes.push({ id: 'laying', kind: laying.what, hexes: laying.hexes });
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

/** What a tap with the eraser on `hex` takes off: the topmost thing there,
 *  We are here? first, then a label, a place, the newest route through it,
 *  then the hex's own mark. Answers its id, or ''. */
export function eraseAt(shapes, hex) {
  const on = shapes.filter((s) => hexesOf(s).includes(hex));
  for (const kind of ['here', 'hex_label', 'place', 'route', 'hex']) {
    const found = on.filter((s) => s.kind === kind).at(-1);
    if (found) return found.id;
  }
  return '';
}

/** What a hex holds one of: a new one takes the old one's place. The sheet
 *  holds one We are here?, and a hex any number of routes. */
const ONE_A_HEX = new Set(['hex', 'place', 'hex_label']);

/** The shape already on the sheet that a new one of `kind` on `hex` takes
 *  the place of, or null: the topmost, if several are there. */
export function replaced(shapes, kind, hex) {
  if (kind === 'here') return shapes.find((s) => s.kind === 'here') ?? null;
  if (ONE_A_HEX.has(kind)) return shapes.findLast((s) => s.kind === kind && s.hex === hex) ?? null;
  return null;
}

/** Whether marking `shape` would change nothing: `old` says the same. */
export function sameMark(old, shape) {
  return ['kind', 'hex', 'look', 'what', 'name', 'text'].every((k) => (old?.[k] ?? '') === (shape[k] ?? ''));
}

/** Plain words for each look, route and place, for a toolbar. */
export const LOOK_NAMES = {
  clear: 'Clear', grass: 'Grassland', fields: 'Fields', forest: 'Forest', dense_forest: 'Deep woods',
  open_forest: 'Light woods', pine_forest: 'Pine woods',
  thorny_forest: 'Bramble thicket', fungal_forest: 'Mushroom wood', boggy_forest: 'Wet woods',
  craggy_forest: 'Rocky woods', hilly_forest: 'Wooded hills', jungle: 'Jungle', hills: 'Hills', broken: 'Broken lands',
  mountains: 'Mountains', volcano: 'Volcano', desert: 'Desert', ice: 'Ice', swamp: 'Swamp', bog: 'Bog', water: 'Water', city: 'City',
};
export const ROUTE_NAMES = { river: 'River', road: 'Road', track: 'Track' };
export const PLACE_NAMES = { town: 'Town', village: 'Village', ruin: 'Ruin', lair: 'Lair', stronghold: 'Stronghold', mark: 'Mark' };
