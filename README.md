# hex-mapper

Draws illustrated hex maps as SVG from plain records: terrain, rivers, roads,
places and labels, in four styles. It has no dependencies, needs no
framework, and runs in the browser and in Node 18 or later.

![An island drawn in Classic Setting, Fairytale Forest, Ink and Parchment and Modern Setting](examples/island.png)

## Install

It isn't on npm. Install it from GitHub, which needs no account:

```sh
npm install github:PaulWRoberts/hex-mapper
```

Your lock file pins the commit. Add `#` and a commit to choose one yourself.

Without a build step, copy `src/` into your site and import `./src/index.js`
from a `<script type="module">`.

## Use

```js
import { drawHexMap } from 'hex-mapper';

const map = drawHexMap({
  grid: { orientation: 'flat', shifted: 'even', cols: 5, rows: 4 },
  hexes: [
    { hex: '0202', look: 'mountains' },
    { hex: '0302', look: 'forest' },
    { hex: '0303', look: 'forest' },
    { hex: '0403', look: 'water' },
  ],
  routes: [{ id: 'r1', kind: 'river', hexes: ['0202', '0302', '0402', '0403'] }],
  places: [{ id: 'p1', hex: '0303', kind: 'village', name: 'Mossford' }],
  labels: [{ id: 'l1', hex: '0202', text: 'The Teeth' }],
  here: '0302',
}, { style: 'fairytale-forest' });

document.querySelector('#map').innerHTML = map.svg;
```

The names and labels you pass are escaped, so the SVG is safe to put in a page.

`examples/index.html` is a small working editor, and `npm run example` writes
the picture above as SVG files.

## The map

A hex is named by its printed number: column then row, `'0805'`, or `'08.05'`
with `scheme: 'cc.rr'`. Records with an unknown look or kind, or a hex number
that doesn't parse, are left out.

| Field | What it holds |
|---|---|
| `grid` | `orientation` (`flat` or `pointy`), `shifted` (`even` or `odd`: the columns, or rows on a pointy grid, that sit half a hex further along), `cols`, `rows`, `first` (the first number, default 1), `scheme` (default `ccrr`), `frame` (the part of the grid the map is, below) |
| `hexes` | `{hex, look}`, with a look from the list below |
| `routes` | `{id, kind, hexes, bends, off, name}`: a `river`, `road` or `track` through two hexes or more, each next to the one before |
| `places` | `{id, hex, kind, name, at, side, quiet}`: a `city`, `town`, `village`, `hamlet`, `inn`, `stronghold`, `ruin`, `lair`, `bridge`, `waterfall` or `mark` |
| `labels` | `{id, hex, text, at, what}`: a region's name, set larger; `what: 'water'` letters it as a water's |
| `lakes` | `{id, hex, points, name, side}`: a water drawn by its own shore |
| `detail`, `edge` | `'fine'` and `'bare'`: see Fine detail |
| `here` | the hex marked "we are here?", or `null` |

**Looks:** `clear`, `grass`, `fields`, `forest`, `dense_forest`, `open_forest`,
`pine_forest`, `thorny_forest`, `fungal_forest`, `boggy_forest`,
`craggy_forest`, `hilly_forest`, `jungle`, `hills`, `broken`, `mountains`,
`volcano`, `desert`, `ice`, `swamp`, `bog`, `water`, `city`.

They are generic on purpose. Map your own game's terrains onto them.

### Fine detail

Left alone, a map is drawn hex by hex: each place in the middle of its hex, and each
route through the middles. To draw one as a cartographer would, put things where you
want them and set `detail: 'fine'`, which makes icons smaller and letters names so they
keep clear of each other. A route's `name` prints along it on any map.

A spot in a hex is `[across, down]` from its centre, in hundredths of the hex's size
(centre to corner). `[0, -50]` is halfway up to the top. It may reach 200 each
way; only a lake's shore runs as far as the lake does.

- `at` is where a place or label stands. A hex can hold several places.
- `side` (`left`, `right`, `above`, `below`) fixes which side of its icon, or of its lake, a name stands. Without it the map picks.
- `quiet: true` keeps a place's name off the map.
- `bends` are the spots a route runs through, a list for each of its `hexes`. An empty
  list means the centre. A route with bends may lie in one hex.
- `off` (`start`, `end`, `both`) runs that end of a route on off the paper.
- A lake's `points` are its shore, from the centre of its `hex`.
- `edge: 'bare'` leaves plain paper past the map's edge.

`examples/harbour.mjs` uses all of it. A map without these fields draws exactly as it did before they existed.

## Your own places and lines

The library keeps to what any map might have. Give `extend` the kinds only your world
has, and use them in records like the others:

```js
const extend = {
  places: {
    lighthouse: {
      path: 'M-4,6L-2,-7H2L4,6ZM-3,-8V-12H3V-8Z',
      half: 5,
      styles: { 'fairytale-forest': { glow: { colour: '#ffe34d' } } },
    },
  },
  routes: { border: { colour: '#7a2f2f', width: 0.05, dash: [0.3, 0.1], overlay: true } },
};
drawHexMap(map, { style, extend });
placeIcon('lighthouse', { style, extend });
```

- A place is a silhouette: SVG path data in a box about -10 to 10 each way, its foot at
  6. Each style draws it in its own ink. It may have a `fill`, a `glow`, `solid: true` (never
  drawn in outline) and `half` its width, for its name to keep clear.
- A line has a `colour` (`#` and hex digits, or a CSS name), an `opacity`, and a `width` and `dash` in hexes' sizes. `overlay: true` is for one that isn't
  on the ground, such as a border: its name stands on it, and other names may cross it.
- `styles` says what differs in one style.

It is plain data, so it can come from a file. A standard kind can't be replaced, and anything that isn't
a path, a colour or a number is left out.

## Options

| Option | Default | |
|---|---|---|
| `style` | `'classic-atlas'` (Classic Setting) | or `'fairytale-forest'`, `'pen-and-ink'` (Ink and Parchment) or `'modern-setting'` |
| `size` | `40` | a hex's centre to corner, in pixels |
| `pad` | 0.6 of `size` | the margin, in pixels |
| `seed` | fixed | the same map and seed always draw the same picture |
| `numbers` | `true` | print the hex numbers |
| `id` | `'map'` | give each map on one page its own |
| `window` | see below | the hexes to draw, as `[[col, row], …]` |
| `fonts` | the style's | `{place, label, number}`: CSS font families |
| `extend` | none | kinds of place and line of your own (above) |
| `textures` | none | `{paper, wood}`: tiling pictures for Fairytale Forest, each `{href, size, opacity}` (below) |

To make a map of part of a larger grid, give the grid a `frame`: `[3, 27, 1, 18]`
is columns 3 to 27 and rows 1 to 18. It is always drawn whole, and the editing
helpers keep to it. Hexes keep their numbers, so you can move any edge later.

Terrain in the hexes at the map's edge is drawn on to the border, past the last
hex, so ground painted to the edge leaves no gap there. A window inside a larger
grid does the same only where it meets the map's own edge.

Without a frame, a grid of up to 400 hexes is drawn whole. On a bigger one you get 17 by 13
hexes round `here`, or round the first hex given, unless you pass `window`.

### Textures

Fairytale Forest makes its own paper grain and leaf wash. To use painted ones,
pass seamless pictures. The library has none of its own:

```js
drawHexMap(map, {
  style: 'fairytale-forest',
  textures: { paper: { href: '/parchment.webp', size: 14 }, wood: { href: '/leaves.webp', size: 11, opacity: 0.6 } },
});
```

`size` is how many times a hex's size one tile spans, and `opacity` how strongly
it shows over the flat colour. The other styles ignore them.

Modern Setting models the land rather than stamping it, so it takes four or five
times as long to draw as the others: about half a second for a map of 250 hexes.
On a map being painted, draw it when a stroke ends rather than as the pointer moves.

It stands in an ornate frame, in the margin. The same frame is yours to put round
something else: `ornateFrame(width, height, { size, colours })` from
`hex-mapper/frame` gives its SVG elements, corners `REACH` units long and bars
`DEPTH` deep. A `pad` under 0.7 of a hex's `size` leaves no room, so none is drawn.

## The answer

`drawHexMap` returns `{svg, width, height, style, centre, hexAt, spotAt, point, thingsAt, unprinted}`.
`centre('0303')` is where that hex sits in the drawing, and `hexAt(x, y)` is
the number of the hex at a point, or `null`. Both use the drawing's own units,
so scale a pointer's position first if the page shows the map at another size:

```js
const box = svgElement.getBoundingClientRect();
const hex = map.hexAt(
  (event.clientX - box.left) * (map.width / box.width),
  (event.clientY - box.top) * (map.height / box.height),
);
```

`spotAt(x, y)` is the spot at a point, as `{hex, at}`, and `point({hex, at})` is where
a spot is. `thingsAt(x, y, reach)` lists the places, labels, routes and lakes drawn near
a point as `{kind, id, d}`, to pick one up. `unprinted` lists the ids of routes too short
for their names.

`placeIcon(kind, { style, size, extend })` gives one place's icon as SVG, for a key or a picker.

## Fonts

The styles name these fonts but don't load or include them. All are free on
Google Fonts under the SIL Open Font License. Without them, the lettering falls
back to Georgia.

| Style | Places | Labels | Hex numbers |
|---|---|---|---|
| Classic Setting | Alegreya (800) | Alegreya (800) | Alegreya |
| Fairytale Forest | IM Fell English SC | Almendra (700) | Alegreya |
| Ink and Parchment | Alegreya Sans SC (700) | Alegreya Sans SC (800) | Alegreya Sans SC (700) |
| Modern Setting | Alegreya (500) | Alegreya (700 italic) | Alegreya (500) |

To load them all in a page:

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alegreya:ital,wght@0,400;0,500;0,800;1,700&family=Alegreya+Sans+SC:wght@700;800&family=Almendra:wght@700&family=IM+Fell+English&family=IM+Fell+English+SC&display=swap">
```

Or use your own: `drawHexMap(map, { fonts: { label: "'Cinzel', serif" } })`.

A page's fonts don't reach an SVG shown through `<img>` or opened as a file.
There, the fonts must be installed, or embedded in the SVG with `@font-face`.

## Editing helpers

`hex-mapper/editing` holds the logic of an editor as pure functions. You keep
the pointer events, undo and saving. The map is a list of shapes, each with an
`id`, that `records` turns into what `drawHexMap` takes:

```js
import { drawHexMap } from 'hex-mapper';
import { eraseAt, records, replaced, traceRoute } from 'hex-mapper/editing';

let shapes = [
  { id: 'a', kind: 'hex', hex: '0302', look: 'forest' },
  { id: 'b', kind: 'route', what: 'road', hexes: ['0302', '0303'] },
  { id: 'c', kind: 'place', hex: '0303', what: 'town', name: 'Mill' },
  { id: 'd', kind: 'hex_label', hex: '0304', text: 'The Wood' },
  { id: 'e', kind: 'here', hex: '0302' },
];
const { svg } = drawHexMap(records(grid, shapes));
```

| Function | What it does |
|---|---|
| `layRoute(grid, laying, hex)` | lays a route a tap at a time |
| `traceRoute(grid, laying, hex)` | lays one by dragging, filling in the hexes a quick hand skips |
| `brushStroke(grid, stroke, hex, reach)` | the hexes a brush has covered in a drag, to paint or rub out |
| `brushOver(grid, hex, reach)` | the hexes a brush covers at one spot |
| `freeRoute(grid, spots, {joins})` | turns a line drawn freely into a route with bends, its ends joined to what they nearly touch |
| `freeLake(grid, spots)` | turns a loop drawn freely into a lake, or says why it can't |
| `roundLake(hex, across, down)` | a round lake, for a tool without a pointer |
| `moved(grid, spot, by)` | a spot moved, in the hex it then stands in |
| `between(grid, a, b)` | how far apart two spots are |
| `placeAt(grid, shapes, spot)` | the place whose icon is at a spot |
| `eraseAt(shapes, hex)` | the id of the topmost shape on a hex |
| `replaced(shapes, kind, hex)` | the shape a new one takes the place of |
| `sameMark(old, shape)` | whether a mark would change nothing |
| `sightOf(grid, shapes, focus, {kept, was})` | a window for a big grid that holds still while the marks stay inside it, grows past them, and comes back in once they are erased |
| `LOOK_NAMES`, `ROUTE_NAMES`, `PLACE_NAMES`, `PLACE_GROUPS` | English words for a toolbar |

`hex-mapper/grid` has the hex geometry on its own: neighbours, lines, axial
coordinates and the hex under a point. Type definitions are included for all
three modules.

## Working on it

`npm test` runs the tests. There is nothing to build or install.

## Licence

MIT. See [LICENSE](LICENSE).
