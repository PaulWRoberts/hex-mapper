// A hex map drawn from plain records, as SVG. No dependencies, no framework
// and no game's data: plain records in, an SVG string out:
//
//   drawHexMap({
//     grid:   {orientation: 'flat' | 'pointy', shifted: 'even' | 'odd',
//              cols, rows, first: 1, scheme: 'ccrr' | 'cc.rr', frame: [2, 9, 1, 6]},
//     hexes:  [{hex: '0805', look: 'forest'}, …],      // what each hex is
//     routes: [{id, kind: 'river' | 'road' | 'track', hexes: ['0401', …],   // two hexes or more
//               bends, off, name}],
//     places: [{id, hex, kind (PLACES below), name, at, side, quiet}],
//     labels: [{id, hex, text, at, what}],
//     lakes:  [{id, hex, points, name, side}],
//     edge: 'bare', detail: 'fine',                 // both optional
//     here:   '0907',                                 // or null
//   }, {style: 'classic-atlas' | 'fairytale-forest' | 'pen-and-ink' |
//      'modern-setting', size: 40, seed,
//      numbers: true, id: 'hm', fonts, textures})
//   → {svg, width, height, centre(label) → [x, y], hexAt(x, y) → label | null,
//      spotAt(x, y) → {hex, at}, point({hex, at}) → [x, y], thingsAt(x, y, reach), unprinted}
//
// A look is generic (LOOKS below), never a game's terrain id: the caller
// maps its own terrains onto them. Every random choice is seeded by the hex
// and `seed`, so a map draws the same everywhere. The styles name web fonts
// but load none: the page does, or `fonts` names others (see the README).

import { additions } from './extend.js';
import { centre as unitCentre, corners as unitCorners, hexAt as unitHexAt, label, nearestHex, neighbours, onGrid, parseLabel, windowOf } from './grid.js';
import { bentLine, icon, offset, standing, thingsAt } from './fine.js';
import { lines } from './styles/common.js';
import classicAtlas from './styles/classic-atlas.js';
import fairytaleForest from './styles/fairytale-forest.js';
import modernSetting from './styles/modern-setting.js';
import penAndInk from './styles/pen-and-ink.js';

export { hexLine, label, neighbours, onGrid, parseLabel } from './grid.js';
export { junctions, routeLine } from './routes.js';

/** The looks a hex can have. */
export const LOOKS = ['clear', 'grass', 'fields', 'forest', 'dense_forest', 'open_forest', 'pine_forest', 'thorny_forest',
  'fungal_forest', 'boggy_forest', 'craggy_forest', 'hilly_forest', 'jungle', 'hills', 'broken', 'mountains', 'volcano',
  'desert', 'ice', 'swamp', 'bog', 'water', 'city'];
/** The kinds of route and place. */
export const ROUTES = ['river', 'road', 'track'];
export const PLACES = ['city', 'town', 'village', 'hamlet', 'inn', 'stronghold', 'ruin', 'lair',
  'bridge', 'waterfall', 'mark'];
/** The kinds of lettering `fonts` can name a font family for. */
export const FONTS = ['place', 'label', 'number'];
/** What `textures` can lay a tiling picture under, in the styles that take one. */
export const TEXTURES = ['paper', 'wood'];
/** The styles, by id. */
export const STYLES = { 'classic-atlas': classicAtlas, 'fairytale-forest': fairytaleForest, 'pen-and-ink': penAndInk, 'modern-setting': modernSetting };
const STANDARD = { places: PLACES, routes: ROUTES };

const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// a caller's CSS font family, safe inside a double-quoted attribute
const family = (text) => String(text).replace(/"/g, "'").replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// the map's edge hexes run on past it: each hex up to two past the edge of
// the shown ones takes the look of the map's own hex nearest it, so ground
// painted to the edge reaches the border. [{hex, at, look, ring: 1 | 2}]
function runOn(grid, scheme, shown, look) {
  const boundless = { ...grid, frame: null, cols: 1e6, rows: 1e6, first: -5e5 };
  const f = grid.first ?? 1;
  const [c0, c1, r0, r1] = grid.frame ?? [f, f + grid.cols - 1, f, f + grid.rows - 1];
  const into = (n, low, high) => Math.min(high, Math.max(low, n));
  const seen = new Set(shown.map((h) => label(h, scheme)));
  const found = [];
  let edge = shown;
  for (let ring = 1; ring <= 2; ring += 1) {
    const next = [];
    for (const from of edge) for (const [, at] of neighbours(boundless, from)) {
      const hex = label(at, scheme);
      if (seen.has(hex) || onGrid(grid, at)) continue;
      seen.add(hex); next.push(at);
      const same = look.get(label([into(at[0], c0, c1), into(at[1], r0, r1)], scheme));
      if (same) found.push({ hex, at, look: same, ring });
    }
    edge = next;
  }
  return found;
}

// a caller's tiling pictures: {href (escaped), size (× a hex's size), opacity}
const pictures = (given) => Object.fromEntries(TEXTURES.filter((k) => given?.[k]?.href).map((k) => {
  const { href, size, opacity } = given[k];
  return [k, { href: esc(href), size: size > 0 ? Number(size) : 12, opacity: opacity >= 0 && opacity <= 1 ? Number(opacity) : 1 }];
}));

// the ends of a route that may run off the paper
const ENDS = ['start', 'end', 'both'];

/** A place's icon alone, as an <svg> `size` pixels across: for a picker or a key. */
export function placeIcon(kind, { style = 'classic-atlas', size = 24, extend } = {}) {
  const { dress, id } = STYLES[style] ?? classicAtlas;
  const added = additions(extend, id, STANDARD).places.get(kind);
  if (!added && !PLACES.includes(kind)) kind = 'mark';
  size = Number(size) || 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -16 28 28" width="${size}" height="${size}" aria-hidden="true">${icon(kind, 0, 0, 1, dress, { part: 'glow', added })}${icon(kind, 0, 0, 1, dress, { added })}</svg>`;
}

/** Draw the map. See the top of this file for the records and options. */
export function drawHexMap(map, options = {}) {
  const grid = { ...map.grid, frame: null };     // the frame says what shows; the ground runs on past it
  const scheme = grid.scheme ?? 'ccrr';
  const style = STYLES[options.style] ?? classicAtlas;
  const R = Math.max(1, options.size ?? 40);
  const pad = options.pad ?? Math.round(R * (style.pad ?? 0.6));
  // the drawing's ids start with a letter; pass `id` to tell two maps on one page apart
  const uid = `hm-${String(options.id ?? 'map').replace(/[^A-Za-z0-9_-]/g, '')}`;
  const seed = options.seed ?? 'hexmap';
  const parse = (text) => parseLabel(text, scheme);

  // one record a hex, the last for a hex winning
  const found = new Map();
  for (const h of map.hexes ?? []) {
    const at = parse(h.hex);
    if (at && LOOKS.includes(h.look)) found.set(label(at, scheme), { hex: label(at, scheme), at, look: h.look });
  }
  let cells = [...found.values()];
  let shown = options.window ?? windowOf(map.grid, parse(map.here ?? '') ?? cells[0]?.at ?? null);
  if (!shown.length) shown = [[grid.first ?? 1, grid.first ?? 1]];     // nothing to show: one hex of paper
  // the drawing's frame: every shown hex's corners, scaled by R, plus a margin
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const hex of shown) {
    for (const [x, y] of unitCorners(grid, hex)) {
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
  }
  const ox = pad - minX * R; const oy = pad - minY * R;
  const width = Math.ceil((maxX - minX) * R + 2 * pad); const height = Math.ceil((maxY - minY) * R + 2 * pad);
  const px = ([x, y]) => [x * R + ox, y * R + oy];
  const centre = (hex) => px(unitCentre(grid, typeof hex === 'string' ? parse(hex) : hex));
  const corners = (hex, scale = 1) => {
    const at = typeof hex === 'string' ? parse(hex) : hex;
    const [cx, cy] = px(unitCentre(grid, at));
    return unitCorners(grid, at).map((p) => { const [x, y] = px(p); return [cx + (x - cx) * scale, cy + (y - cy) * scale]; });
  };
  const inWindow = new Set(shown.map((h) => label(h, scheme)));
  // a mark left past the frame doesn't show, nor hold the edge back
  if (map.grid.frame) cells = cells.filter((c) => onGrid(map.grid, c.at));
  const past = map.edge === 'bare' ? [] : runOn(map.grid, scheme, shown, new Map(cells.map((c) => [c.hex, c.look])));
  const more = additions(options.extend, style.id, STANDARD);
  const ctx = {
    added: more,
    grid, scheme, R, pad, width, height, origin: [ox, oy], uid, seed, esc, centre, corners, inWindow,
    shown: shown.map((h) => ({ hex: label(h, scheme), at: h })),
    // the hexes to fill: the window's, and those of `ring` 1 just past the map's edge
    // (a city or a volcano is one thing in one hex, so it isn't drawn again there)
    cells: [...cells.filter((c) => inWindow.has(c.hex)), ...past.filter((c) => c.ring === 1 && c.look !== 'city' && c.look !== 'volcano')],
    all: [...cells, ...past],      // outlines and water depth run past the window's edge
    look: new Map([...cells, ...past].map((c) => [c.hex, c.look])),
    routes: (map.routes ?? []).filter((r) => ROUTES.includes(r.kind) || more.routes.has(r.kind))
      .map((r) => {
        const through = (r.hexes ?? []).map((h, i) => ({ at: parse(h), bends: (r.bends?.[i] ?? []).filter(offset) })).filter(({ at }) => at);
        const bent = through.some(({ bends }) => bends.length) || ENDS.includes(r.off);
        return { ...r, hexes: through.map(({ at }) => label(at, scheme)), bends: bent ? through.map(({ bends }) => bends) : null, bent };
      })
      // bent by hand, a line may lie in one hex
      .filter((r) => r.hexes.length > 1 || (r.hexes.length && r.bends?.[0].length > 1)),
    lakes: (map.lakes ?? []).map((l) => ({ ...l, points: (l.points ?? []).filter(offset) })).filter((l) => parse(l.hex) && l.points.length > 2),
    fine: map.detail === 'fine',
    unprinted: [],
    places: (map.places ?? []).filter((p) => (PLACES.includes(p.kind) || more.places.has(p.kind)) && parse(p.hex)),
    labels: (map.labels ?? []).filter((l) => parse(l.hex) && String(l.text ?? '').trim()),
    here: map.here && parse(map.here) ? label(parse(map.here), scheme) : null,
    numbers: options.numbers !== false,
    textures: pictures(options.textures),
    // each kind of lettering's font family in place of the style's own
    fonts: Object.fromEntries(FONTS.filter((k) => options.fonts?.[k]).map((k) => [k, family(options.fonts[k])])),
  };
  // each route's line as the style draws it, kept as it goes by, for names, bridges and taps
  ctx.lineOf = ctx.routes.filter((r) => r.bent).map((route) => ({ route, points: bentLine(ctx, route) }));
  const ways = style.ways ?? {};
  for (const kind of [...ROUTES, ...more.routes.keys()]) {
    const [amp, wiggles] = Object.hasOwn(ways, kind) ? ways[kind] : [0, 1];
    ctx.lineOf.push(...lines({ ...ctx, routes: ctx.routes.filter((r) => !r.bent) }, kind, amp, wiggles));
  }
  const body = style.draw(ctx);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" data-style="${style.id}">${body}</svg>`;
  return {
    svg, width, height, style: style.id, centre,
    unprinted: ctx.unprinted,
    spotAt: (x, y) => {
      const at = nearestHex(map.grid, (x - ox) / R, (y - oy) / R);
      const [cx, cy] = px(unitCentre(grid, at));
      return { hex: label(at, scheme), at: [Math.round(((x - cx) / R) * 100), Math.round(((y - cy) / R) * 100)] };
    },
    point: (spot) => standing(ctx, spot),
    thingsAt: (x, y, reach = R * 0.5) => thingsAt(ctx, [x, y], reach),
    hexAt: (x, y) => {
      const at = unitHexAt(grid, (x - ox) / R, (y - oy) / R);
      const name = label(at, scheme);
      return inWindow.has(name) ? name : null;
    },
  };
}
