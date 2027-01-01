// What every style draws the same way, in its own colours: the
// mapper's routes, places, We are here?, labels, the grid and its numbers.

import { bentLine, icon, lettering, SHARED, standing } from '../fine.js';
import { loops, open } from '../outline.js';
import { rng } from '../random.js';
import { routeLine } from '../routes.js';

const f = (n) => n.toFixed(1);

/** Up to `n` points scattered in a hex around (cx, cy), apart, top first. */
export function spots(rnd, cx, cy, n, R, spread = 0.62, gap = 0.27) {
  const pts = [];
  for (let tries = 0; pts.length < n && tries < 500; tries += 1) {
    const dx = (rnd() * 2 - 1) * R * spread; const dy = (rnd() * 2 - 1) * R * spread * 0.8;
    if (pts.some(([a, b]) => Math.hypot(dx - a, dy - b) < R * gap)) continue;
    pts.push([dx, dy]);
  }
  return pts.map(([a, b]) => [cx + a, cy + b]).sort((p, q) => p[1] - q[1]);
}

/** The hexes' outline loops that reach the drawing, each with its index in
 *  the whole map's (so a seed keeps still as the window moves). */
export function cull(ctx, hexes) {
  const R = ctx.R;
  return loops(hexes.map((c) => ctx.corners(c.at))).map((loop, i) => {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const [x, y] of loop) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return x1 < -R || y1 < -R || x0 > ctx.width + R || y0 > ctx.height + R ? null : { loop, i };
  }).filter(Boolean);
}

/** The lines of every route of `kind`, as [{route, points}]. */
export function lines(ctx, kind, amp, wiggles) {
  return ctx.routes.filter((r) => r.kind === kind).map((route) => ({
    route,
    points: route.bent ? bentLine(ctx, route) : routeLine(route.hexes.map((h) => ctx.centre(h)), { amp: amp * ctx.R, wiggles, seed: `${ctx.seed}:${route.id ?? route.hexes.join('')}` }),
  }));
}

/**
 * Routes of one kind as a network: every casing first, then every fill
 * over them, so where two meet or cross they read as one joined line.
 * `layers`: [{stroke, width (× R), dash?, opacity?}], bottom first.
 */
export function network(ctx, kind, { amp, wiggles, layers }) {
  const found = lines(ctx, kind, amp, wiggles);
  if (!found.length) return '';
  return layers.map((layer) => `<g fill="none" stroke="${layer.stroke}" stroke-width="${f(layer.width * ctx.R)}" stroke-linecap="round" stroke-linejoin="round"${layer.dash ? ` stroke-dasharray="${layer.dash.map((d) => f(d * ctx.R)).join(' ')}"` : ''}${layer.opacity != null ? ` opacity="${layer.opacity}"` : ''} data-routes="${kind}">${
    found.map(({ points }) => `<path d="${open(points)}"/>`).join('')}</g>`).join('');
}

/** The lines of the caller's own kinds, straight from bend to bend. */
export const added = (ctx) => [...ctx.added.routes].map(([kind, { colour, width, opacity, dash }]) =>
  network(ctx, kind, { amp: 0, wiggles: 1, layers: [{ stroke: colour, width, opacity, dash }] })).join('');

const INK = '#1a140c';

/** A place's mark at (x, y), `s` across, in `ink` on `paper`. */
export function placeMark(kind, x, y, s, { ink = INK, paper = '#fbf6e8', flag = '#b3341f', dot = '#0c6b78' } = {}) {
  const g = (body) => `<g transform="translate(${f(x)},${f(y)})" data-place="${kind}">${body}</g>`;
  const k = s / 20;
  switch (kind) {
    case 'town':
      return g(`<path d="M${-9 * k},${6 * k}v${-7 * k}l${4 * k},${-4 * k}l${4 * k},${4 * k}v${7 * k}zM${-1 * k},${6 * k}v${-10 * k}l${5 * k},${-5 * k}l${5 * k},${5 * k}v${10 * k}z" fill="${paper}" stroke="${ink}" stroke-width="${f(1.4 * k)}"/>`);
    case 'village':
      return g(`<circle r="${f(5 * k)}" fill="${paper}" stroke="${dot}" stroke-width="${f(2.4 * k)}"/>`);
    case 'ruin':
      return g(`<path d="M${-6 * k},${7 * k}v${-11 * k}h${3 * k}v${3 * k}h${3 * k}v${-5 * k}l${4 * k},${3 * k}v${10 * k}z" fill="${paper}" stroke="${ink}" stroke-width="${f(1.4 * k)}" stroke-dasharray="${f(3 * k)} ${f(1.5 * k)}"/>`);
    case 'lair':
      return g(`<path d="M${-8 * k},${6 * k}q0,${-13 * k} ${8 * k},${-13 * k}q${8 * k},0 ${8 * k},${13 * k}z" fill="${ink}"/><path d="M${-4 * k},${6 * k}q0,${-7 * k} ${4 * k},${-7 * k}q${4 * k},0 ${4 * k},${7 * k}z" fill="${paper}"/>`);
    case 'stronghold':
      return g(`<path d="M${-9 * k},${8 * k}v${-12 * k}h${4 * k}v${4 * k}h${3 * k}v${-4 * k}h${4 * k}v${4 * k}h${3 * k}v${-4 * k}h${4 * k}v${12 * k}z" fill="${paper}" stroke="${ink}" stroke-width="${f(1.6 * k)}"/><path d="M0,${-4 * k}v${-9 * k}l${8 * k},${3 * k}l${-8 * k},${3 * k}" fill="${flag}" stroke="${ink}" stroke-width="${f(k)}"/>`);
    default:
      return g(`<path d="M${-5 * k},${-5 * k}L${5 * k},${5 * k}M${5 * k},${-5 * k}L${-5 * k},${5 * k}" stroke="${flag}" stroke-width="${f(2.6 * k)}" stroke-linecap="round"/>`);
  }
}

/**
 * Places, We are here? and labels, over everything but the grid. A place's
 * name and a label each have their own face: `name` and `label` are
 * {font, size (× R), weight, fill, halo, haloWidth (× R), spacing (× R),
 * caps, italic, turn (degrees)}, any left out from `font`, `ink` and `halo`, or a function of the
 * place or label that answers one. `fine` {dress, faces} is what a map in fine detail is
 * lettered with instead (../fine.js), and what the newer kinds of place wear on any map. `mark(kind, x, y, hex)`
 * draws a place in the style's own way, dead centre on its hex, and
 * `nameAt(x, y)` says where its name then goes.
 */
export function marks(ctx, { ink = INK, paper = '#fbf6e8', here = '#b3241a', hereHalo = '', hereScale = 1, font = 'Georgia, serif', halo = '#fbf6e8', dot, name = {}, label = {}, mark = null, fine, nameAt = (x, y) => [x, y + ctx.R * 0.42] } = {}) {
  const R = ctx.R;
  const out = [];
  out.push(lettering(ctx, fine));
  for (const p of ctx.fine ? [] : ctx.places) {
    if (!ctx.inWindow.has(p.hex)) continue;
    const [x, y] = standing(ctx, p);
    const r = rng(`${ctx.seed}:${p.id ?? p.hex}`);
    const added = ctx.added.places.get(p.kind);
    const mx = mark ? x : x + (r() - 0.5) * R * 0.3; const my = mark ? y : y + (r() - 0.5) * R * 0.2;
    out.push(SHARED.includes(p.kind) || added ? icon(p.kind, mx, my, R * 0.03, fine.dress, { part: 'glow', added }) + icon(p.kind, mx, my, R * 0.03, fine.dress, { added }) : mark ? mark(p.kind, mx, my, p.hex) : placeMark(p.kind, mx, my, R * 0.62, { ink, paper, dot }));
    if (p.name && !p.quiet) out.push(text(ctx, ...nameAt(mx, my), p.name, { font, size: 0.24, fill: ink, halo, haloWidth: 0.07, ...faceOf(name, p), ...own(ctx, 'place') }, 'data-place-name=""'));
  }
  for (const l of ctx.fine ? [] : ctx.labels) {
    if (!ctx.inWindow.has(l.hex)) continue;
    const [x, y] = standing(ctx, l);
    out.push(text(ctx, x, y + R * 0.1, l.text, { font, size: 0.32, weight: 'bold', spacing: 0.03, fill: ink, halo, haloWidth: 0.09, ...faceOf(label, l), ...own(ctx, 'label') }, 'data-label=""'));
  }
  if (ctx.here && ctx.inWindow.has(ctx.here)) {
    const [x, y] = ctx.centre(ctx.here);
    out.push(`<g transform="translate(${f(x)},${f(y + R * 0.15)})${hereScale === 1 ? '' : ` scale(${hereScale})`}" data-here="${ctx.here}">${hereHalo && `<circle r="${f(R * 0.24)}" fill="none" stroke="${hereHalo}" stroke-width="${f(R * 0.14)}"/><circle r="${f(R * 0.1)}" fill="${hereHalo}"/>`}<circle r="${f(R * 0.24)}" fill="none" stroke="${here}" stroke-width="${f(R * 0.07)}"/><circle r="${f(R * 0.06)}" fill="${here}"/><text x="${f(R * 0.3)}" y="${f(-R * 0.16)}" font-family="${font}" font-size="${f(R * 0.3)}" font-weight="bold" fill="${here}"${hereHalo && ` stroke="${hereHalo}" stroke-width="${f(R * 0.07)}" paint-order="stroke"`}>?</text></g>`);
  }
  return out.join('');
}

// a face, or the one a function gives this place or label
const faceOf = (face, record) => (typeof face === 'function' ? face(record) : face);

// the caller's own font for a kind of lettering, over the style's
const own = (ctx, kind) => (ctx.fonts[kind] ? { font: ctx.fonts[kind] } : {});

// one line of text in a face (see marks)
function text(ctx, x, y, words, t, attr) {
  const R = ctx.R;
  const body = t.caps ? String(words).toUpperCase() : words;
  return `<text x="${f(x)}" y="${f(y)}" font-family="${t.font}" font-size="${f(R * t.size)}"${t.weight ? ` font-weight="${t.weight}"` : ''}${t.italic ? ' font-style="italic"' : ''}${t.spacing ? ` letter-spacing="${f(R * t.spacing)}"` : ''} text-anchor="middle"${t.turn ? ` transform="rotate(${t.turn} ${f(x)} ${f(y)})"` : ''} fill="${t.fill}"${t.halo ? ` stroke="${t.halo}" stroke-width="${f(R * t.haloWidth)}" stroke-linejoin="round" paint-order="stroke"` : ''} ${attr}>${ctx.esc(body)}</text>`;
}

/**
 * The grid's lines and the hexes' printed numbers. `on` gives a look's numbers
 * their own {fill, halo}; `blank` ({opacity}) quietens those of hexes nobody
 * has mapped, and drops their halo.
 */
export function gridAndNumbers(ctx, { stroke = '#1d1608', opacity = 0.45, width = 0.018, fill = '#fff', halo = '#1a1208', font = 'Georgia, serif', size = 0.24, weight = null, haloWidth = 0.06, on = {}, blank = null } = {}) {
  const R = ctx.R;
  const cells = ctx.shown.map(({ at }) => `M${ctx.corners(at).map(([x, y]) => `${f(x)},${f(y)}`).join('L')}Z`).join('');
  let out = `<path d="${cells}" fill="none" stroke="${stroke}" stroke-width="${f(width * R)}" opacity="${opacity}"/>`;
  if (ctx.numbers) {
    // lining figures, so a number reads 0101, not o1o1, in an old-style face
    out += `<g font-family="${ctx.fonts.number ?? font}" font-size="${f(size * R)}"${weight ? ` font-weight="${weight}"` : ''} style="font-variant-numeric:lining-nums" text-anchor="middle" fill="${fill}"${halo ? ` stroke="${halo}" stroke-width="${f(haloWidth * R)}" paint-order="stroke"` : ''}>${
      ctx.shown.map(({ hex, at }) => {
        const [x, y] = ctx.centre(at);
        const top = ctx.grid.orientation === 'flat' ? y - R * 0.866 + size * R * 1.15 : y - R * 0.62;
        // over a dark plate the number takes its own ink and halo
        const plate = on[ctx.look.get(hex)];
        const ink = blank && !ctx.look.has(hex) ? ` stroke="none" opacity="${blank.opacity}"` : plate ? ` fill="${plate.fill}" stroke="${plate.halo}" stroke-width="${f(haloWidth * R)}" paint-order="stroke"` : '';
        return `<text x="${f(x)}" y="${f(top)}"${ink}>${hex}</text>`;
      }).join('')}</g>`;
  }
  return out;
}
