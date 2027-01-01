// Kinds of place and line a caller adds to the standard ones, for what only
// its own world has. They are plain data (see README.md, "Your own places and
// lines"): what isn't safe to put in a drawing is left out, or its default used.

const ID = /^[a-z][a-z0-9_-]{0,39}$/i;
const PATH = /^\s*M[MLHVCSQTAZE\d\s.,+-]{1,4000}$/i;
const COLOUR = /^(#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|[a-z]{3,30})$/i;
const colour = (c) => (typeof c === 'string' && COLOUR.test(c) ? c : '');
const number = (n, least, most, other) => (typeof n === 'number' && n >= least && n <= most ? n : other);

function place({ path, solid, half, fill, glow }) {
  if (typeof path !== 'string' || !PATH.test(path)) return null;
  const light = glow && colour(glow.colour) && { colour: glow.colour, width: number(glow.width, 0, 20, 7), opacity: number(glow.opacity, 0, 1, 0.8) };
  return { path, solid: Boolean(solid), half: number(half, 0, 14, 10), fill: colour(fill), glow: light || null };
}

function route({ colour: ink, width, opacity, dash, overlay }) {
  return {
    colour: colour(ink) || '#555', width: number(width, 0.005, 0.5, 0.06), opacity: number(opacity, 0, 1, 1), overlay: Boolean(overlay),
    dash: Array.isArray(dash) && dash.length && dash.length <= 8 && dash.every((d) => number(d, 0, 10, null) !== null) ? dash : null,
  };
}

/** What `extend` adds in `style`: {places, routes}, each a Map by kind. A
 *  standard kind can't be replaced. */
export function additions(extend, style, standard) {
  const read = (given, make, known) => new Map(Object.entries(given ?? {}).filter(([kind, d]) => ID.test(kind) && !known.includes(kind) && d)
    .map(([kind, d]) => [kind, make({ ...d, ...(d.styles && Object.hasOwn(d.styles, style) ? d.styles[style] : null) })]).filter(([, made]) => made));
  return { places: read(extend?.places, place, standard.places), routes: read(extend?.routes, route, standard.routes) };
}
