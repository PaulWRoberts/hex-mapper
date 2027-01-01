// The hex grid's geometry: hexes by their printed number, the hex under a
// point, and each hex's neighbours. A hex is [col, row] as the map prints
// it; underneath it is worked in axial coordinates. Centres lie in a plane
// where a hex's centre to corner is 1 and y grows southward. `grid` is
// {orientation: 'flat' | 'pointy', shifted: 'even' | 'odd', cols, rows,
// first, scheme: 'ccrr' | 'cc.rr', frame}: `shifted` names the columns (flat)
// or rows (pointy) that sit half a hex further along. `frame` is the part of
// the grid the map is, [first column, last column, first row, last row],
// numbered as the whole grid is; without one the map is the whole grid.

const ROOT3 = Math.sqrt(3);
const FLAT = [['N', [0, -1]], ['NE', [1, -1]], ['SE', [1, 0]], ['S', [0, 1]], ['SW', [-1, 1]], ['NW', [-1, 0]]];
const POINTY = [['NE', [1, -1]], ['E', [1, 0]], ['SE', [0, 1]], ['SW', [-1, 1]], ['W', [-1, 0]], ['NW', [0, -1]]];

const sign = (grid) => (grid.shifted === 'odd' ? -1 : 1);
const first = (grid) => grid.first ?? 1;

/** Printed [col, row] to axial [q, r]. */
export function toAxial(grid, [col, row]) {
  if (grid.orientation === 'flat') return [col, row - Math.floor((col + sign(grid) * (col & 1)) / 2)];
  return [col - Math.floor((row + sign(grid) * (row & 1)) / 2), row];
}

/** Axial [q, r] to printed [col, row]. */
export function fromAxial(grid, [q, r]) {
  if (grid.orientation === 'flat') return [q, r + Math.floor((q + sign(grid) * (q & 1)) / 2)];
  return [q + Math.floor((r + sign(grid) * (r & 1)) / 2), r];
}

/** Whether a hex is on the map: inside the grid's numbered bounds, and its frame. */
export function onGrid(grid, [col, row]) {
  const f = first(grid);
  if (grid.frame && !(col >= grid.frame[0] && col <= grid.frame[1] && row >= grid.frame[2] && row <= grid.frame[3])) return false;
  return col >= f && col < f + grid.cols && row >= f && row < f + grid.rows;
}

/** Every hex from the first column and row to the last, a column at a time. */
export function hexesIn([c0, c1, r0, r1]) {
  const found = [];
  for (let c = c0; c <= c1; c += 1) for (let r = r0; r <= r1; r += 1) found.push([c, r]);
  return found;
}

/** Where a hex's centre lies: [x, y]. */
export function centre(grid, hex) {
  const [q, r] = toAxial(grid, hex);
  if (grid.orientation === 'flat') return [1.5 * q, ROOT3 * (r + q / 2)];
  return [ROOT3 * (q + r / 2), 1.5 * r];
}

/** The six corners of a hex around its centre, as [[x, y], …]. */
export function corners(grid, hex) {
  const [cx, cy] = centre(grid, hex);
  const start = grid.orientation === 'flat' ? 0 : 30;
  return Array.from({ length: 6 }, (_, i) => {
    const a = ((start + 60 * i) * Math.PI) / 180;
    return [cx + Math.cos(a), cy + Math.sin(a)];
  });
}

function round(q, r) {
  const s = -q - r;
  let rq = Math.round(q); let rr = Math.round(r); const rs = Math.round(s);
  const dq = Math.abs(rq - q); const dr = Math.abs(rr - r); const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return [rq, rr];
}

/** The hex whose area holds the point, whether or not it is on the grid. */
export function hexAt(grid, x, y) {
  let q; let r;
  if (grid.orientation === 'flat') { q = x / 1.5; r = y / ROOT3 - q / 2; } else { r = y / 1.5; q = x / ROOT3 - r / 2; }
  return fromAxial(grid, round(q, r));
}

/** The hex on the map nearest a point: the one it is in, or off the map's edge the one beside it. */
export function nearestHex(grid, x, y) {
  const at = hexAt(grid, x, y);
  if (onGrid(grid, at)) return at;
  const f = first(grid); const [c0, c1, r0, r1] = grid.frame ?? [f, f + grid.cols - 1, f, f + grid.rows - 1];
  const held = (n, low, high) => Math.min(high, Math.max(low, n));
  const near = [held(at[0], c0, c1), held(at[1], r0, r1)]; const far = (h) => { const [a, b] = centre(grid, h); return Math.hypot(a - x, b - y); };
  return [near, ...neighbours(grid, near).map(([, h]) => h)].sort((a, b) => far(a) - far(b))[0];
}

/** The hexes a straight line from hex `a` to hex `b` passes through, in
 *  order, `a` left out and `b` last (each next to the one before): a hand
 *  dragged quicker than a hex at a time still lays every hex between. A
 *  line along hexes' edges could go either side: `side` picks the other. */
export function hexLine(grid, a, b, side = 1) {
  const [aq, ar] = toAxial(grid, a);
  const [bq, br] = toAxial(grid, b);
  const n = Math.max(Math.abs(aq - bq), Math.abs(ar - br), Math.abs(aq + ar - bq - br));
  const out = [];
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    // nudged off the hexes' edges, so a line along one picks a side (`side`: 1 or -1)
    out.push(fromAxial(grid, round(aq + (bq - aq) * t + side * 1e-6, ar + (br - ar) * t + side * 2e-6)));
  }
  return out;
}

/** The hexes around one on the grid, as [[point, hex], …] in compass order. */
export function neighbours(grid, hex) {
  const [q, r] = toAxial(grid, hex);
  return (grid.orientation === 'flat' ? FLAT : POINTY)
    .map(([name, [dq, dr]]) => [name, fromAxial(grid, [q + dq, r + dr])])
    .filter(([, there]) => onGrid(grid, there));
}

/** How the map prints a hex's number. */
export function label([col, row], scheme = 'ccrr') {
  const two = (n) => String(n).padStart(2, '0');
  return scheme === 'cc.rr' ? `${two(col)}.${two(row)}` : `${two(col)}${two(row)}`;
}

/** The hex a printed number names, or null. */
export function parseLabel(text, scheme = 'ccrr') {
  const match = (scheme === 'cc.rr' ? /^(\d{2})\.(\d{2})$/ : /^(\d{2})(\d{2})$/).exec((text ?? '').trim());
  return match ? [Number(match[1]), Number(match[2])] : null;
}

/** The hexes to draw: all of the grid's frame when it has one, or of a
 *  small grid (a book's map), else a window of `cols` × `rows` around `at` kept inside the grid. */
export function windowOf(grid, at, { cols = 17, rows = 13, whole = 400 } = {}) {
  if (grid.frame) return hexesIn(grid.frame);
  const f = first(grid);
  let c0 = f; let r0 = f; let w = grid.cols; let h = grid.rows;
  if (grid.cols * grid.rows > whole) {
    w = Math.min(cols, grid.cols); h = Math.min(rows, grid.rows);
    const [ac, ar] = at ?? [f, f];
    c0 = Math.max(f, Math.min(ac - Math.floor(w / 2), f + grid.cols - w));
    r0 = Math.max(f, Math.min(ar - Math.floor(h / 2), f + grid.rows - h));
  }
  return hexesIn([c0, c0 + w - 1, r0, r0 + h - 1]);
}
