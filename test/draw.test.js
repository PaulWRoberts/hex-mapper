import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawHexMap, junctions, LOOKS, routeLine, STYLES } from '../src/index.js';
import { ornateFrame } from '../src/frame.js';
import { inset, loops } from '../src/outline.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const LIB = path.join(here, '../src');
const grid = { orientation: 'flat', shifted: 'even', cols: 8, rows: 6, first: 1, scheme: 'ccrr' };
const map = {
  grid,
  hexes: [
    { hex: '0202', look: 'forest' }, { hex: '0302', look: 'forest' }, { hex: '0303', look: 'grass' },
    { hex: '0403', look: 'water' }, { hex: '0503', look: 'water' }, { hex: '0204', look: 'hills' },
    { hex: '0304', look: 'fields' }, { hex: '0605', look: 'mountains' }, { hex: '0101', look: 'no such look' },
  ],
  routes: [
    { id: 'a', kind: 'river', hexes: ['0201', '0302', '0403'] },
    { id: 'b', kind: 'road', hexes: ['0103', '0203', '0303', '0404'] },
    { id: 'c', kind: 'road', hexes: ['0302', '0303', '0304'] },
  ],
  places: [{ id: 'p', hex: '0303', kind: 'stronghold', name: 'Our <keep>' }],
  labels: [{ id: 'l', hex: '0605', text: 'The Teeth' }],
  here: '0303',
};

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

test('the library imports nothing from outside itself', () => {
  for (const file of files(LIB)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const [, , , spec] of text.matchAll(/(from|import)\s*\(?\s*(['"])([^'"]+)\2/g)) {
      assert.ok(spec.startsWith('.'), `${file} imports ${spec}`);
      assert.ok(path.resolve(path.dirname(file), spec).startsWith(LIB), `${file} reaches outside the library: ${spec}`);
    }
  }
});

test('a map draws the same every time, in every style', () => {
  for (const style of Object.keys(STYLES)) {
    const one = drawHexMap(map, { style, size: 30 });
    const two = drawHexMap(map, { style, size: 30 });
    assert.equal(one.svg, two.svg);
    assert.match(one.svg, new RegExp(`data-style="${style}"`));
    assert.ok(one.width > 0 && one.height > 0);
    assert.match(one.svg, /Our &lt;keep&gt;/);            // the mapper's words are escaped
    assert.doesNotMatch(one.svg, /no such look/);
    assert.match(one.svg, /data-here="0303"/);
  }
  assert.ok(LOOKS.includes('dense_forest') && LOOKS.includes('water'));
});

test("the woods', ice's and volcano's marks are drawn in every style, not only their colour", () => {
  // an ink only that look's own mark uses
  const inks = {
    'classic-atlas': { pine_forest: '#0f5c4c', ice: '#4b5358', volcano: '#e63a26', thorny_forest: '#3f5a12' },
    'fairytale-forest': { pine_forest: '#2f6a4d', ice: '#3f7f8c', volcano: '#d8402a', desert: '#7a5a24' },
  };
  for (const [style, marks] of Object.entries(inks)) {
    for (const look of LOOKS) {
      const { svg } = drawHexMap({ grid: map.grid, hexes: [{ hex: '0303', look }] }, { style, size: 30 });
      for (const [k, ink] of Object.entries(marks)) assert.equal(svg.includes(ink), k === look, `${style}: ${k} ink on ${look}`);
    }
  }
});

test('Ink and Parchment has no colours, so every look but the plainest stands on stamps of its own', () => {
  const stamps = (look) => {
    const { svg } = drawHexMap({ grid: map.grid, hexes: [{ hex: '0303', look }] }, { style: 'pen-and-ink', size: 30 });
    for (const [, name] of svg.matchAll(/<use href="#([^"]+)"/g)) assert.ok(svg.includes(`<g id="${name}">`), `${look}: ${name} is not drawn`);
    return [...new Set([...svg.matchAll(/<use href="#hm-map-([a-z]+)/g)].map((m) => m[1]))].sort().join(' ');
  };
  const own = { pine_forest: 'pine', thorny_forest: 'thorn tree', fungal_forest: 'mushroom tree', boggy_forest: 'pool still tree', craggy_forest: 'crag tree',
    hilly_forest: 'hill tree', jungle: 'palm tree', hills: 'hill', broken: 'crag tuft', mountains: 'peak', volcano: 'volcano', desert: 'dune', ice: 'shard',
    swamp: 'reed still', bog: 'pool still tuft', water: 'ripple', city: 'city', open_forest: 'tree tuft', forest: 'tree' };
  for (const [look, expected] of Object.entries(own)) assert.equal(stamps(look), expected, look);
});

test("Ink and Parchment's stamps and shore keep still as the window grows", () => {
  const hexes = [['0404', 'forest'], ['0505', 'water'], ['0405', 'hills']].map(([hex, look]) => ({ hex, look }));
  const span = (from) => { const w = []; for (let c = from; c <= 6; c += 1) for (let r = from; r <= 6; r += 1) w.push([c, r]); return w; };
  const drawn = (from) => {
    const d = drawHexMap({ grid: map.grid, hexes }, { style: 'pen-and-ink', size: 30, window: span(from) });
    const [x, y] = d.centre('0404');
    const shore = d.svg.match(/<path d="([^"]*)"[^>]*data-water/)[1];
    return [...d.svg.matchAll(/<use href="[^"]*" x="([^"]*)" y="([^"]*)"/g), ...shore.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [m[1] - x, m[2] - y]);
  };
  const [near, far] = [drawn(3), drawn(1)];
  assert.equal(near.length, far.length);
  near.forEach(([x, y], i) => assert.ok(Math.hypot(x - far[i][0], y - far[i][1]) < 0.3, `point ${i} moved`));
});

test('Ink and Parchment inks a shore only where water meets ground: the sea runs on past the grid', () => {
  const sea = Array.from({ length: 8 }, (_, c) => Array.from({ length: 6 }, (__, r) => `0${c + 1}0${r + 1}`)).flat();
  const inked = (ground) => drawHexMap({ grid, hexes: sea.map((hex) => ({ hex, look: hex === ground ? 'grass' : 'water' })) }, { style: 'pen-and-ink', size: 30 }).svg.includes('data-shore');
  assert.equal(inked(null), false);
  assert.equal(inked('0403'), true);
});

const span = (from) => { const w = []; for (let c = from; c <= 6; c += 1) for (let r = from; r <= 6; r += 1) w.push([c, r]); return w; };

test("Fairytale Forest's wood keeps its edge and its marks as the window grows, and as a far hex is painted", () => {
  const drawn = (from, more = []) => {
    const hexes = [['0404', 'craggy_forest'], ['0405', 'swamp'], ...more].map(([hex, look]) => ({ hex, look }));
    const d = drawHexMap({ grid, hexes }, { style: 'fairytale-forest', size: 30, window: span(from) });
    const [x, y] = d.centre('0404');
    return [...d.svg.match(/<clipPath id="hm-map-wood"><path d="([^"]*)"/)[1].matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [m[1] - x, m[2] - y]);
  };
  const near = drawn(3);
  for (const [i, other] of [drawn(1), drawn(3, [['0604', 'forest']])].entries()) {
    const kept = near.filter(([x, y]) => other.some(([a, b]) => Math.hypot(x - a, y - b) < 0.3));
    assert.equal(kept.length, near.length, `case ${i}`);
  }
});

// every point of a Modern Setting map's marks near a hex, measured from that hex
const modern = (hexes, from, near = '0404', reach = 75) => {
  const d = drawHexMap({ grid: { ...grid, cols: 12, rows: 9 }, hexes, routes: [], places: [] }, { style: 'modern-setting', size: 30, window: from, numbers: false });
  const [x, y] = d.centre(near);
  return { flecks: [...d.svg.matchAll(/M(-?[\d.]+),(-?[\d.]+)l(-?[\d.]+),(-?[\d.]+)(?=[M"])/g)].map((m) => [m[1] - x, m[2] - y, +m[3], +m[4]]).filter(([a, b]) => Math.hypot(a, b) < reach),
    trees: [...d.svg.matchAll(/<use href="#hm-map-crown(\d+)" transform="translate\(([-\d.]+),([-\d.]+)\)/g)].map((m) => [m[2] - x, m[3] - y, +m[1], 0]).filter(([a, b]) => Math.hypot(a, b) < reach) };
};
const lost = (one, two) => one.filter((p) => !two.some((q) => p.every((n, i) => Math.abs(n - q[i]) < 0.35))).length;
const square = (from, to) => { const w = []; for (let c = from; c <= to; c += 1) for (let r = from; r <= to; r += 1) w.push([c, r]); return w; };

test('Modern Setting keeps every mark still as the window grows, and as a far hex is painted', () => {
  for (const look of ['hills', 'mountains', 'forest', 'grass', 'craggy_forest', 'hilly_forest', 'broken', 'swamp', 'water', 'ice', 'desert']) {
    const hexes = ['0403', '0404', '0504'].map((hex) => ({ hex, look }));
    const here = modern(hexes, square(2, 7));
    assert.ok(here.flecks.length + here.trees.length > 20, look);
    for (const [why, there] of [['window', modern(hexes, square(1, 9))], ['paint', modern([...hexes, { hex: '0807', look }, { hex: '0808', look: 'mountains' }], square(2, 7))]]) {
      for (const part of ['flecks', 'trees']) assert.ok(lost(here[part], there[part]) <= here[part].length * 0.02, `${look}, ${why}: ${lost(here[part], there[part])} of ${here[part].length} ${part} moved`);
    }
  }
});

test('Modern Setting leaves an island dry: whatever is washed or clipped round a hole keeps it', () => {
  const ring = ['0302', '0402', '0502', '0303', '0503', '0404', '0304', '0504'].map((hex) => ({ hex, look: 'water' }));
  const { svg } = drawHexMap({ grid, hexes: [...ring, { hex: '0403', look: 'hills' }] }, { style: 'modern-setting', size: 30 });
  const [clips, body] = [svg.slice(0, svg.indexOf('</defs>')), svg.slice(svg.indexOf('url(#hm-map-lift)'))];      // past the ground's own hexes
  const washed = [...(clips + body).matchAll(/<path [^>]*d="([^"]*Z[^"]*)"[^>]*>/g)].filter((m) => m[1].match(/Z/g).length > 1 && m[1].match(/L/g)?.length > 25 && !/fill="none"/.test(m[0]));
  assert.ok(washed.length > 1);
  for (const [tag] of washed) assert.match(tag, /(fill|clip)-rule="evenodd"/);
});

test('Modern Setting leaves a hex nobody has painted as bare paper', () => {
  const flecks = (hexes) => (drawHexMap({ grid, hexes }, { style: 'modern-setting', size: 30 }).svg.match(/M[\d.-]+,[\d.-]+l/g) ?? []).length;
  assert.equal(flecks([]), 0);
  assert.ok(flecks([{ hex: '0403', look: 'clear' }]) > 0);
});

test('Modern Setting stands in an ornate frame, clear of every hex number, unless the margin has no room for it', () => {
  for (const orientation of ['flat', 'pointy']) for (const shifted of ['even', 'odd']) {
    const map = drawHexMap({ grid: { ...grid, orientation, shifted }, hexes: [] }, { style: 'modern-setting', size: 42 });
    assert.match(map.svg, /<g data-frame=""/);
    // the corner scrollwork's own outline, in the drawing's units (42: one of its own is one of these)
    const deep = (x) => (x < 48 ? 44 : x < 64 ? 40 - (x - 48) * 0.7 : x < 82 ? 28 - (x - 64) * 0.6 : 18);
    for (const [, x, y, name] of map.svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>(\d{4})</g)) {
      const [a, b] = [Math.min(+x, map.width - x), Math.min(+y, map.height - y)].map((n) => n - 42 * 0.38);
      assert.ok(b - 8 > deep(a - 10) || a - 10 > deep(b - 8), `${orientation} ${shifted}: ${name} lies under the frame`);
    }
  }
  assert.doesNotMatch(drawHexMap({ grid, hexes: [] }, { style: 'modern-setting', pad: 4 }).svg, /data-frame/);
});

test('the frame keeps its bars and corners inside a box of any size, and takes other colours', () => {
  const drawn = ornateFrame(800, 600);
  assert.equal(drawn.match(/<g transform="matrix\(-?1 0 0 -?1 [\d. ]+\)"><path d="M0 0/g).length, 4);
  assert.match(drawn, /^<g transform="scale\(1\)">/);
  assert.match(ornateFrame(110, 600), /^<g transform="scale\(0.5\)">/);
  assert.match(ornateFrame(800, 600, { colours: { gold: '#abcdef' } }), /#abcdef/);
});

test('Modern Setting draws every look in a way of its own', () => {
  const drawn = new Map(LOOKS.map((look) => [look, drawHexMap({ grid, hexes: [{ hex: '0303', look }] }, { style: 'modern-setting', size: 30 }).svg]));
  assert.equal(new Set(drawn.values()).size, LOOKS.length);
  const has = (part) => LOOKS.filter((look) => drawn.get(look).includes(part));
  assert.deepEqual(has('id="hm-map-crown').sort(), LOOKS.filter((l) => l.endsWith('forest') || l === 'jungle').sort());
  assert.deepEqual(has('id="hm-map-peaks"').sort(), ['broken', 'craggy_forest', 'mountains', 'volcano']);      // rock, wherever it stands
  assert.deepEqual(has('data-water'), ['water']);
});

test('a lake with only wood about it lies in the wood, with no edge between them', () => {
  const ring = ['0302', '0402', '0502', '0303', '0503', '0404', '0304', '0504'];
  const edge = (looks) => drawHexMap({ grid, hexes: looks }, { style: 'fairytale-forest', size: 30 }).svg.match(/<clipPath id="hm-map-wood"><path d="([^"]*)"/)[1].match(/M/g).length;
  const wood = ring.map((hex) => ({ hex, look: 'forest' }));
  assert.equal(edge([...wood, { hex: '0403', look: 'water' }]), 1);
  assert.equal(edge([...wood, { hex: '0403', look: 'grass' }]), 2);
  // at the map's own edge the wood stops short of the water
  const acrosses = (looks) => [...drawHexMap({ grid, hexes: looks }, { style: 'fairytale-forest', size: 30 }).svg.match(/<clipPath id="hm-map-wood"><path d="([^"]*)"/)[1].matchAll(/(-?[\d.]+),/g)].map((m) => Number(m[1]));
  assert.equal(Math.min(...acrosses([{ hex: '0203', look: 'forest' }, { hex: '0103', look: 'water' }])), Math.min(...acrosses([{ hex: '0203', look: 'forest' }])));
});

test("Classic Setting's shore and symbols keep still as the window grows", () => {
  const drawn = (from) => {
    const d = drawHexMap({ grid, hexes: [{ hex: '0404', look: 'water' }, { hex: '0505', look: 'hills' }] }, { style: 'classic-atlas', size: 30, window: span(from) });
    const [x, y] = d.centre('0404');
    const shore = d.svg.match(/<path d="([^"]*)"[^>]*data-water/)[1];
    return [...shore.matchAll(/(-?[\d.]+),(-?[\d.]+)/g), ...d.svg.matchAll(/<use [^>]*translate\(([-\d.]+) ([-\d.]+)\)/g)].map((m) => [m[1] - x, m[2] - y]);
  };
  const [near, far] = [drawn(3), drawn(1)];
  assert.equal(near.length, far.length);
  near.forEach(([x, y], i) => assert.ok(Math.hypot(x - far[i][0], y - far[i][1]) < 0.3, `point ${i} moved`));
});

test('Classic Setting prints one symbol a hex, none under a place, and only the plainest ground has none', () => {
  const uses = (look, places = []) => [...drawHexMap({ grid, hexes: [{ hex: '0303', look }], places }, { style: 'classic-atlas', size: 30 }).svg.matchAll(/<use href="#hm-map-([\w-]+)"/g)].map((m) => m[1]);
  for (const look of LOOKS) {
    assert.deepEqual(uses(look), ['clear', 'water'].includes(look) ? [] : [look]);
    assert.deepEqual(uses(look, [{ id: 'p', hex: '0303', kind: 'town', name: '' }]), ['place-town']);
  }
});

test("Classic Setting's country runs out to the frame, but never past ground on the map that isn't drawn", () => {
  const plates = (hexes, window) => [...drawHexMap({ grid, hexes }, { style: 'classic-atlas', size: 30, window }).svg.matchAll(/<path d="([^"]*)"[^>]*data-region/g)].map((m) => m[1].split('M').length - 1);
  assert.ok(plates([{ hex: '0101', look: 'hills' }])[0] > 1, 'the corner hex carries on past the grid');
  assert.deepEqual(plates([{ hex: '0303', look: 'hills' }]), [1]);     // blank paper round a hex inside it stays blank
});

test('a route passes through the centre of every hex it crosses, so crossings meet', () => {
  const centres = [[0, 0], [30, 17], [60, 0], [90, 17]];
  const line = routeLine(centres, { amp: 12, seed: 'x', steps: 10 });
  for (const [i, c] of centres.entries()) {
    const at = line[i * 10];
    assert.ok(Math.hypot(at[0] - c[0], at[1] - c[1]) < 1e-9, `point ${i} is off its centre: ${at}`);
  }
  const straight = routeLine(centres, { amp: 0, seed: 'x', steps: 10 });
  assert.ok(line.some(([x, y], i) => Math.hypot(x - straight[i][0], y - straight[i][1]) > 1), 'it meanders between');
  assert.deepEqual(junctions(map.routes.filter((r) => r.kind === 'road')), { '0303': 2 });
});

test('roads draw every casing before any fill, and rivers go under the water', () => {
  for (const style of Object.keys(STYLES)) {
    const { svg } = drawHexMap(map, { style, size: 30 });
    const roads = [...svg.matchAll(/<g [^>]*data-routes="road"[^>]*>/g)];
    // Classic Setting's roads are one plain black line, with no casing
    if (style !== 'classic-atlas') assert.ok(roads.length >= 2 && roads[0][0] !== roads[1][0], style);
    assert.ok(roads.length, style);
    // the casing group holds both roads; so does the fill group above it
    const groups = svg.split('data-routes="road"').slice(1).map((g) => (g.split('</g>')[0].match(/<path /g) ?? []).length);
    assert.ok(groups.every((n) => n === 2), `${style}: ${groups}`);
    const river = svg.indexOf('data-routes="river"');
    const water = svg.indexOf('data-water');
    assert.ok(river > 0 && water > river, `${style}: the water is drawn over the river's end`);
  }
});

test('the outline of two neighbouring hexes is one loop, a hole is another', () => {
  const hex = (cx, cy) => Array.from({ length: 6 }, (_, i) => [cx + Math.cos((i * Math.PI) / 3), cy + Math.sin((i * Math.PI) / 3)]);
  assert.equal(loops([hex(0, 0), hex(1.5, Math.sqrt(3) / 2)]).length, 1);
  const ring = [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0]].map(([q, r]) => hex(1.5 * q, Math.sqrt(3) * (r + q / 2)));
  assert.equal(loops(ring).length, 2);                    // the ring round an empty middle
});

test('the hex under a point is found back from its centre, on any grid', () => {
  for (const orientation of ['flat', 'pointy']) for (const shifted of ['even', 'odd']) for (const [scheme, first] of [['ccrr', 1], ['cc.rr', 3]]) {
    const g = { orientation, shifted, cols: 6, rows: 5, first, scheme };
    const name = scheme === 'cc.rr' ? '05.04' : '0403';
    const drawn = drawHexMap({ grid: g, hexes: [{ hex: name, look: 'water' }] }, { size: 30, style: 'fairytale-forest' });
    assert.equal(drawn.hexAt(...drawn.centre(name)), name, JSON.stringify(g));
    assert.equal(drawn.hexAt(-500, -500), null);
    assert.doesNotMatch(drawn.svg, /NaN|Infinity|undefined/);
  }
});

test('a hex given twice is drawn once, and an empty map still draws', () => {
  const twice = { grid, hexes: [{ hex: '0202', look: 'forest' }, { hex: '0302', look: 'forest' }, { hex: '0202', look: 'water' }] };
  for (const style of Object.keys(STYLES)) {
    const { svg } = drawHexMap(twice, { style, size: 30 });
    assert.ok(svg.length > 0);
    const empty = drawHexMap({ grid: { ...grid, cols: 0, rows: 0 } }, { style, size: 0 });
    assert.doesNotMatch(empty.svg, /NaN|Infinity/);
  }
});

test('an inset pulls an edge into what it bounds: an outer edge shrinks, a hole grows', () => {
  const hex = (cx, cy) => Array.from({ length: 6 }, (_, i) => [cx + Math.cos((i * Math.PI) / 3), cy + Math.sin((i * Math.PI) / 3)]);
  const ring = [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0]].map(([q, r]) => hex(1.5 * q, Math.sqrt(3) * (r + q / 2)));
  const area = (l) => Math.abs(l.reduce((a, [x1, y1], i) => { const [x2, y2] = l[(i + 1) % l.length]; return a + x1 * y2 - x2 * y1; }, 0)) / 2;
  const [outer, hole] = loops(ring).sort((a, b) => area(b) - area(a));
  assert.ok(area(inset(outer, 0.1)) < area(outer), 'the outer edge shrinks');
  assert.ok(area(inset(hole, 0.1)) > area(hole), 'the hole grows');
});

test('a caller can name its own fonts, one kind of lettering at a time', () => {
  for (const style of Object.keys(STYLES)) {
    const plain = drawHexMap(map, { style, size: 30 }).svg;
    const label = drawHexMap(map, { style, size: 30, fonts: { label: '"My <Font>", serif' } }).svg;
    const families = (svg) => [...svg.matchAll(/font-family="([^"]*)"/g)].map((m) => m[1]);
    const changed = families(label).filter((f, i) => f !== families(plain)[i]);
    assert.deepEqual(changed, ["'My &lt;Font&gt;', serif"], style);      // the one label, and safely quoted
    const all = drawHexMap(map, { style, size: 30, fonts: { place: 'P', label: 'L', number: 'N' } }).svg;
    for (const f of ['P', 'L', 'N']) assert.ok(families(all).includes(f), `${style}: ${f}`);
  }
});

test('Ink and Parchment lays land pale on the sheet, and water apart from both', () => {
  const { svg } = drawHexMap({ grid: { orientation: 'flat', shifted: 'even', cols: 6, rows: 6 }, hexes: [{ hex: '0303', look: 'grass' }, { hex: '0304', look: 'water' }] }, { style: 'pen-and-ink', size: 30 });
  const fill = (part) => svg.match(new RegExp(`<path [^>]*fill="(#\\w+)"[^>]*${part}=""`))[1];
  const sheet = svg.match(/<rect [^>]*fill="(#\w+)"/)[1];
  assert.equal(new Set([sheet, fill('data-land'), fill('data-water')]).size, 3);
});

test('water painted to the map\'s edge runs on to the border, on every side and in every style', () => {
  for (const orientation of ['flat', 'pointy']) {
    for (const style of Object.keys(STYLES)) {
      for (const frame of [[4, 12, 5, 11], null]) {          // a size on a larger grid, and a whole small one
        const grid = { orientation, shifted: 'even', cols: frame ? 30 : 9, rows: frame ? 30 : 7, first: 1, scheme: 'ccrr', frame };
        const [c0, c1, r0, r1] = frame ?? [1, 9, 1, 7];
        const hexes = [];
        for (let c = c0; c <= c1; c += 1) for (let r = r0; r <= r1; r += 1) hexes.push({ hex: `${String(c).padStart(2, '0')}${String(r).padStart(2, '0')}`, look: 'water' });
        const { svg, width, height } = drawHexMap({ grid, hexes }, { style, size: 30 });
        const tag = svg.match(/<path[^>]*data-water=""[^>]*>/)[0];
        const points = [...tag.match(/ d="([^"]+)"/)[1].matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
        const inside = points.filter(([x, y]) => x > 0 && x < width && y > 0 && y < height);
        assert.equal(inside.length, 0, `${style} ${orientation}: the shore shows inside the border`);
      }
    }
  }
});

test('a hex short of the edge does not run on, nor does one left past the map\'s size', () => {
  const grid = { orientation: 'flat', shifted: 'even', cols: 30, rows: 30, first: 1, scheme: 'ccrr', frame: [4, 12, 5, 11] };
  const regions = (hex) => drawHexMap({ grid, hexes: [{ hex, look: 'hills' }] }, { size: 30 }).svg.match(/<path d="([^"]*)"[^>]*data-region="hills"/)?.[1].split('M').length - 1;
  assert.equal(regions('0808'), 1);
  assert.ok(regions('0805') > 1);
  assert.ok(!regions('0804'));
});

test("Fairytale Forest lays a caller's paper and leaves in place of its own, and no other style does", () => {
  const wooded = { grid, hexes: [{ hex: '0202', look: 'forest' }, { hex: '0302', look: 'dense_forest' }] };
  const textures = { paper: { href: '/p.webp?a=1&b="2"', size: 10, opacity: 0.5 }, wood: { href: '/leaves.webp' } };
  const draw = (style, given) => drawHexMap(wooded, { style, size: 30, id: 'm', seed: 's', textures: given }).svg;
  const images = (svg) => [...svg.matchAll(/<pattern [^>]*><image href="([^"]*)" width="([^"]*)"/g)].map((m) => m.slice(1));
  const own = draw('fairytale-forest');
  assert.deepEqual(images(own), []);
  const both = draw('fairytale-forest', textures);
  assert.deepEqual(images(both), [['/p.webp?a=1&amp;b=&quot;2&quot;', '300.0'], ['/leaves.webp', '360.0']]);
  assert.match(both, /fill="url\(#[^"]*paper\)" opacity="0.5"/);
  // each is its own choice, and one with no picture is as if not given
  assert.deepEqual(images(draw('fairytale-forest', { wood: textures.wood })).length, 1);
  assert.equal(draw('fairytale-forest', { paper: {}, wood: null }), own);
  for (const style of ['classic-atlas', 'pen-and-ink', 'modern-setting']) assert.equal(draw(style, textures), draw(style), style);
  // the picture holds still on the map as the window moves: tiles start at the map's own corner
  const start = (window) => {
    const drawn = drawHexMap(wooded, { style: 'fairytale-forest', size: 30, id: 'm', seed: 's', textures, window });
    const [, x, y] = drawn.svg.match(/<pattern [^>]*x="([^"]*)" y="([^"]*)"/).map(Number);
    const [cx, cy] = drawn.centre('0302');
    return [cx - x, cy - y];
  };
  const [a, b] = [start([[2, 1], [3, 1]]), start([[1, 1], [2, 1], [3, 1], [3, 2]])];
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.2, `${a} / ${b}`);
});

test('Ink and Parchment prints its numbers big on what is mapped, and quietly on the bare sheet', () => {
  const { svg } = drawHexMap(map, { style: 'pen-and-ink', size: 30 });
  const number = (hex) => svg.match(new RegExp(`<text [^>]*>${hex}</text>`))[0];
  assert.ok(!number('0303').includes('opacity') && number('0806').includes('opacity="0.6"'));
  assert.ok(Number(svg.match(/font-size="([\d.]+)"[^>]* style="font-variant-numeric/)[1]) >= 9);
  // no other style tells them apart
  assert.ok(!/<text [^>]*opacity[^>]*>0806</.test(drawHexMap(map, { style: 'classic-atlas', size: 30 }).svg));
});
