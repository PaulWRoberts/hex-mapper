// Maps drawn with fine detail: things at their own spots, bent routes, lakes,
// names, and the helpers that turn a free hand into them.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { extend, harbour } from '../examples/harbour.mjs';
import { island } from '../examples/island.mjs';
import { between, freeLake, freeRoute, moved, placeAt, records, roundLake, sameMark } from '../src/editing.js';
import { drawHexMap, PLACES, placeIcon, STYLES } from '../src/index.js';

const styles = Object.keys(STYLES);
const grid = { orientation: 'flat', shifted: 'even', cols: 7, rows: 5 };

test('a map without fine detail says nothing of it in any style', () => {
  for (const style of styles) {
    const plain = drawHexMap(island, { style, seed: 'island' }).svg;
    const same = drawHexMap({ ...island, lakes: [], routes: island.routes.map((r) => ({ ...r, bends: null })) }, { style, seed: 'island' }).svg;
    assert.equal(createHash('sha1').update(plain).digest('hex'), createHash('sha1').update(same).digest('hex'), style);
    assert.ok(!/data-way-name/.test(plain), style);
  }
});

test('every style draws the harbour: names, route names and every kind of place', () => {
  for (const style of styles) {
    const art = drawHexMap(harbour, { style, seed: 'harbour', extend });
    assert.ok(!/NaN|undefined/.test(art.svg), style);
    for (const name of ['Saltmouth', 'Old Tom', 'Black', 'Salt Bay', 'The Withy', 'SALT MARCH']) assert.ok(art.svg.includes(name), `${style}: ${name}`);
  }
  for (const kind of PLACES) for (const style of styles) assert.match(placeIcon(kind, { style }), /^<svg[^]*<\/svg>$/, `${style} ${kind}`);
});

test('a quiet place keeps its name off the map, and names are escaped', () => {
  const map = { ...harbour, places: [{ id: 'a', hex: '0303', kind: 'inn', name: 'Secret', quiet: true }, { id: 'b', hex: '0403', kind: 'inn', name: '<b>&' }] };
  const { svg } = drawHexMap(map, { style: 'fairytale-forest' });
  assert.ok(!svg.includes('Secret'));
  assert.ok(svg.includes('&lt;b&gt;&amp;') && !svg.includes('<b>'));
});

test('a spot goes to the drawing and back, and things are picked up where they stand', () => {
  const art = drawHexMap(harbour, { size: 50 });
  const [x, y] = art.point({ hex: '0303', at: [-10, 20] });
  assert.deepEqual(art.spotAt(x, y), { hex: '0303', at: [-10, 20] });
  const port = art.point({ hex: '0202', at: [40, 10] });
  assert.equal(art.thingsAt(...port, 12)[0].id, 'port');
  const mere = art.point({ hex: '0603', at: [0, 0] });
  assert.ok(art.thingsAt(...mere, 12).some((t) => t.id === 'mere'));
});

test('a river running on under a lake keeps its name to its own banks', () => {
  const lakes = [{ id: 'l', hex: '0303', points: roundLake('0303', 90, 90).points }];
  const river = (hexes) => drawHexMap({ grid, detail: 'fine', lakes, routes: [{ id: 'r', kind: 'river', name: 'Ash', hexes, bends: hexes.map(() => [[0, 0]]) }] }, { size: 60 });
  assert.deepEqual(river(['0303', '0304', '0305']).unprinted, []);
  assert.deepEqual(drawHexMap({ grid, detail: 'fine', lakes, routes: [{ id: 'r', kind: 'river', name: 'Ash', hexes: ['0303'], bends: [[[-60, 0], [60, 0]]] }] }, { size: 60 }).unprinted, ['r']);
});

test('a route too short for its name says so', () => {
  const map = { ...harbour, routes: [{ id: 'short', kind: 'track', name: 'A very long name for a short way', hexes: ['0303', '0304'], bends: [[[0, 60]], [[0, -60]]] }] };
  assert.deepEqual(drawHexMap(map).unprinted, ['short']);
});

test('a free hand becomes a route: its hexes, its bends and the ends it joins', () => {
  const spots = [{ hex: '0202', at: [5, 5] }, { hex: '0202', at: [60, 40] }, { hex: '0303', at: [0, 0] }, { hex: '0403', at: [-10, 30] }];
  const route = freeRoute(grid, spots, { joins: [[{ hex: '0202', at: [0, 0] }]] });
  assert.deepEqual(route.hexes, ['0202', '0303', '0403']);
  assert.deepEqual(route.bends[0][0], [0, 0]);
  assert.equal(route.bends.length, 3);
  assert.equal(route.off, undefined);
});

test('a line over a corner leaves that hex out', () => {
  const art = drawHexMap({ grid });
  const at = (x, y) => art.spotAt(...[x, y].map((v, i) => v + art.centre('0303')[i]));
  const route = freeRoute(grid, [at(0, 0), at(23, 35), at(0, 69)], { clip: 0.25 });
  assert.deepEqual([route.hexes[0], route.hexes.at(-1)], ['0303', '0304']);
  assert.ok(route.hexes.length === 2, String(route.hexes));
});

test('a line drawn off the map runs on past it, without doubling back', () => {
  const route = freeRoute(grid, [{ hex: '0101', at: [0, -160] }, { hex: '0101', at: [0, -40] }, { hex: '0102', at: [0, 0] }]);
  assert.equal(route.off, 'start');
  assert.deepEqual(route.hexes, ['0101', '0102']);
  const downs = route.bends.flat().map((b) => b[1]);
  assert.ok(downs[0] < downs[1]);
  assert.equal(freeRoute(grid, [{ hex: '0101', at: [0, -180] }, { hex: '0101', at: [50, -170] }]), null);
});

test('a free hand becomes a lake, and a crossed or tiny one is refused', () => {
  const round = roundLake('0303', 60, 40);
  const spots = round.points.map((at) => ({ hex: '0303', at }));
  const lake = freeLake(grid, spots);
  assert.equal(lake.hex, '0303');
  assert.ok(lake.points.length >= 3 && lake.points.length <= 48);
  assert.ok(freeLake(grid, [[0, 0], [80, 80], [80, 0], [0, 80]].map((at) => ({ hex: '0303', at }))).refused);
  assert.ok(freeLake(grid, spots.slice(0, 2)).refused);
});

test('a spot moved over a hex\'s edge belongs to the next hex', () => {
  const there = moved(grid, { hex: '0303', at: [0, 80] }, [0, 20]);
  assert.equal(there.hex, '0304');
  assert.ok(Math.abs(between(grid, { hex: '0303', at: [0, 80] }, there) - 0.2) < 0.02);
  assert.equal(moved(grid, { hex: '0101', at: [0, -80] }, [0, -40]), null);
  const shapes = [{ id: 'a', kind: 'place', hex: '0303', what: 'inn' }, { id: 'b', kind: 'place', hex: '0303', at: [50, 0], what: 'ruin' }];
  assert.equal(placeAt(grid, shapes, { hex: '0303', at: [40, 0] }).id, 'b');
  assert.equal(placeAt(grid, shapes, { hex: '0305', at: [0, 0] }), null);
});

test('shapes carry it all to the drawing, the setup with them', () => {
  const out = records(grid, [{ id: 's', kind: 'setup', detail: 'fine', edge: 'bare' }, { id: 'l', kind: 'lake', ...roundLake('0303'), name: 'Mere' },
    { id: 'r', kind: 'route', what: 'track', hexes: ['0303', '0304'], name: 'X' }]);
  assert.equal(out.detail, 'fine');
  assert.equal(out.lakes[0].name, 'Mere');
  assert.equal(out.routes[0].name, 'X');
});

test('a line that leaves the map in one quick move, brushes it or runs too long is still a good one', () => {
  const fast = freeRoute(grid, [{ hex: '0101', at: [0, 0] }, { hex: '0101', at: [-900, 0] }]);
  assert.equal(fast.off, 'end');
  assert.ok(fast.bends.flat().every((b) => b.every((v) => Math.abs(v) <= 200)));
  assert.equal(freeRoute(grid, [[-20, -88], [0, -86], [20, -88]].map((at) => ({ hex: '0101', at }))), null);
  const out = freeRoute(grid, [[0, 0], [0, -600], [300, -600], [300, 0]].map((at) => ({ hex: '0101', at })));
  assert.ok(out.bends.flat().every((b) => b.every((v) => Math.abs(v) <= 200)));
  const long = freeRoute({ ...grid, cols: 70, rows: 3 }, [{ hex: '0101', at: [0, 0] }, { hex: '7001', at: [190, 0] }]);
  assert.equal(long.hexes.length, 60);
  assert.equal(long.off, undefined);
});

test('a reshaped lake or line is another mark, and the same one is not', () => {
  const lake = { kind: 'lake', ...roundLake('0303') };
  assert.ok(sameMark(lake, { ...lake, points: lake.points.map((p) => [...p]) }));
  assert.ok(!sameMark(lake, { ...lake, ...roundLake('0303', 60) }));
});

test('an icon for an unknown kind is a mark, and a strange side is no side', () => {
  for (const kind of ['"><script>', 'constructor']) assert.equal(placeIcon(kind), placeIcon('mark'));
  const map = { grid, detail: 'fine', places: [{ id: 'a', hex: '0303', kind: 'inn', name: 'The Bell', side: 'constructor' }] };
  assert.ok(drawHexMap(map).svg.includes('The Bell'));
});

test('a lake told a side has its name there, though it would fit inside', () => {
  const at = (side) => Number(drawHexMap({ grid, detail: 'fine', lakes: [{ id: 'l', ...roundLake('0303', 180, 100), name: 'Mere', side }] }).svg.match(/<text x="([\d.]+)"[^>]*data-lake-name/)[1]);
  assert.ok(at('left') < at(undefined) && at(undefined) < at('right'));
});

test('a caller\'s own places and lines are drawn in every style, in its dress', () => {
  for (const style of styles) {
    const { svg } = drawHexMap(harbour, { style, extend });
    assert.ok(svg.includes('data-place="lighthouse"') && svg.includes('data-routes="border"'), style);
    assert.equal(svg.includes('#ffe34d'), style === 'fairytale-forest', style);
    const plain = drawHexMap({ ...harbour, detail: undefined }, { style, extend }).svg;
    assert.ok(plain.includes('data-place="lighthouse"') && !/NaN|undefined/.test(plain), style);
    assert.notEqual(placeIcon('lighthouse', { style, extend }), placeIcon('mark', { style }));
    assert.ok(!drawHexMap(harbour, { style }).svg.includes('lighthouse'), 'unknown without it');
  }
  assert.ok(drawHexMap(harbour, { extend }).thingsAt(...drawHexMap(harbour).point({ hex: '0103', at: [20, -10] }), 5).some((t) => t.id === 'light'));
});

test('a kind of one\'s own can\'t carry markup, or replace a standard one', () => {
  const bad = { places: { inn: { path: 'M0,0H1' }, 'a"b': { path: 'M0,0H1' }, hole: { path: '"/><script>' }, tower: { path: 'M0,0H1', fill: '"/><script>', glow: { colour: 'url(#x)' } } },
    routes: { road: { colour: '#123456' }, wall: { colour: '"><script>', width: '9"' } } };
  const map = { grid, places: ['inn', 'a"b', 'hole', 'tower'].map((kind, i) => ({ id: kind, hex: `030${i + 1}`, kind })),
    routes: [{ id: 'r', kind: 'road', hexes: ['0101', '0102'] }, { id: 'w', kind: 'wall', hexes: ['0201', '0202'], name: 'W' }] };
  const { svg } = drawHexMap(map, { extend: bad });
  assert.ok(!svg.includes('script') && !svg.includes('#123456') && !svg.includes('a"b') && !svg.includes('data-place="hole"'));
  assert.ok(svg.includes('data-place="tower"') && svg.includes('data-routes="wall"'));
  assert.equal(placeIcon('inn', { extend: bad }), placeIcon('inn'));
});

test('a caller\'s own line lies over water, and odd names and values are taken as they are', () => {
  const map = { grid, cells: [{ hex: '0101', look: 'water' }, { hex: '0201', look: 'water' }],
    lakes: [{ hex: '0302', points: [[-60, -50], [60, -50], [60, 50], [-60, 50]] }],
    routes: [{ id: 'b', hexes: ['0101', '0201', '0301', '0302', '0402'], kind: 'constructor' }], places: [{ id: 'p', hex: '0403', kind: 'road' }] };
  const mine = { routes: { constructor: { colour: '#12345', opacity: 0, overlay: true } }, places: { road: { path: 'M1e-1,0H6V6Z' }, blank: { path: 'L1,1' } } };
  for (const style of styles) {
    const { svg } = drawHexMap(map, { style, extend: mine });
    const line = svg.indexOf('data-routes="constructor"');
    assert.ok(line > svg.indexOf('data-lake'), style);
    assert.match(svg.slice(svg.lastIndexOf('<g', line), line), /stroke="#555".*opacity="0"/);
    assert.ok(svg.includes('data-place="road"'), style);
  }
  assert.equal(placeIcon('blank', { extend: mine }), placeIcon('mark'));
});
