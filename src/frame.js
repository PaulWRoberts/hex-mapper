// An ornate frame for a sheet: black bars inlaid with gold, and at each corner
// a gold boss, two panels with a scroll in each, a pair of red stones and
// scrollwork running out along the sides. Drawn as SVG in units of its own,
// so a page can put the same one round something else (as a border-image, say).

const f = (n) => String(Math.round(n * 100) / 100);

/** How far along a side a corner's scrollwork runs, in the frame's units. */
export const REACH = 110;
/** How deep its bars are. */
export const DEPTH = 10;
/** The frame's own colours. */
export const COLOURS = { ink: '#15100c', gold: '#d3b04e', stone: '#c8604a', paper: '#ecd9b4' };

// half a corner: what lies along the top. The other half is this one turned over the diagonal.
const half = ({ ink, gold, paper }) => `<path fill="${ink}" d="M19.200 0H43.500C41.600 12 41 22.500 36.600 33.600L14.400 12.200C17.500 9 19 5 19.200 0Z`
  // the scrollwork: a dark root by the stones, swelling under the bar and running out along it
  + `M45.500 8.700H104C93 10.400 83 10 77.500 12.800C71.500 15.800 69.500 20.500 63 22.800C55.500 25.500 51 30.500 48.300 38.500C47 41.500 44 42.500 41.200 41C44.500 33 45.300 21 45.500 8.700Z`
  + `M51.600 38.300C53 32.500 57 28.800 63.500 26.800C62.800 31.300 58.500 32.500 56 35.500C54.500 37.300 53.500 38.800 51.600 38.300Z`
  + `M92.500 12H106.500C101.500 12.900 98 14.500 94 18.200C94.300 15.800 93.900 13.600 92.500 12Z"/>`
  + `<g fill="${ink}"><circle cx="52.500" cy="41.800" r="1.300"/><circle cx="84.500" cy="14.300" r="1.300"/></g>`
  + `<path fill="none" stroke="${gold}" stroke-width="1.700" d="M20.900 8.600L22.300 2.900H40.300"/>`
  + `<g fill="${gold}"><path d="M55.300 34C56.500 31.300 58.500 29.700 61.300 28.600C60.500 31 57.500 31.600 55.300 34Z"/><path d="M69.300 16.600C71 13.300 74 11.800 78.500 11.200C75.500 12.800 73.500 15.600 69.300 16.600Z"/><path d="M95.200 13.200H100.500C98.500 13.900 96.900 14.700 95.500 15.900Z"/></g>`
  + `<circle cx="31.300" cy="15.700" r="9" fill="${paper}"/><path fill="none" stroke="${ink}" stroke-width="2.500" stroke-linecap="round" d="M39.300 18.600C35.500 24.200 25.800 22.300 25.500 15.500C25.300 10.300 30.300 7.900 34 9.900C37.500 11.900 36.700 17.100 33.300 17.700C30.700 18.100 29.500 15.500 31.300 14"/>`
  + `<path fill="none" stroke="${paper}" stroke-width="1.500" stroke-linecap="round" d="M46.700 34.500C48.500 26.500 53.500 22.700 59.500 21C66 19 67.500 14 63.800 12.300C60.800 11 58.200 14 60.200 16.200"/>`
  + `<circle cx="51.300" cy="14.800" r="2.900" fill="none" stroke="${paper}" stroke-width="1.500"/>`;

const gem = (at, r, { ink, stone }) => `<path d="M${f(at - r)} ${f(at)}L${f(at)} ${f(at - r)}L${f(at + r)} ${f(at)}L${f(at)} ${f(at + r)}Z" fill="${stone}" stroke="${ink}" stroke-width="1.700" stroke-linejoin="round"/>`;

function corner(c) {
  return `<path d="M0 0H16.500C16 10 10 16 0 16.500Z" fill="${c.ink}"/><path d="M2.400 2.400H13.800C12.700 8.900 8.900 12.700 2.400 13.800Z" fill="${c.gold}"/>`
    // a four-pointed star on the boss
    + `<path d="M7 3.300Q7.400 6.600 10.700 7Q7.400 7.400 7 10.700Q6.600 7.400 3.300 7Q6.600 6.600 7 3.300Z" fill="${c.ink}"/>`
    + `${half(c)}<g transform="matrix(0 1 1 0 0 0)">${half(c)}</g>${gem(37.4, 3.1, c)}${gem(46, 2.6, c)}`;
}

/** The frame round a `width` by `height` box, its outer edge on the box's own, as SVG
 *  elements. `size` is a unit's size; a box too small for its corners gets a smaller frame. */
export function ornateFrame(width, height, { size = 1, colours = {} } = {}) {
  const c = { ...COLOURS, ...colours };
  const u = Math.min(size, width / (2 * REACH), height / (2 * REACH));
  const [w, h] = [width / u, height / u];
  const bars = [[w, ''], [h, 'matrix(0 1 1 0 0 0)'], [w, `matrix(1 0 0 -1 0 ${f(h)})`], [h, `matrix(0 1 -1 0 ${f(w)} 0)`]].map(([long, turn]) => (
    `<g${turn && ` transform="${turn}"`}><path d="M45.500 0H${f(long - 45.5)}V6.500H45.500ZM45.500 8.700H${f(long - 45.5)}V${DEPTH}H45.500Z" fill="${c.ink}"/><path d="M47.800 2.300H${f(long - 47.8)}V4.200H47.800Z" fill="${c.gold}"/></g>`)).join('');
  const corners = [[1, 1, 0, 0], [-1, 1, w, 0], [1, -1, 0, h], [-1, -1, w, h]].map(([a, b, x, y]) => `<g transform="matrix(${a} 0 0 ${b} ${f(x)} ${f(y)})">${corner(c)}</g>`).join('');
  return `<g transform="scale(${Math.round(u * 1e4) / 1e4})">${bars}${corners}</g>`;
}
