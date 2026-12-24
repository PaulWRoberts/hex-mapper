import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adjacent, eraseAt, layRoute, records, replaced, sameMark, sightOf, traceRoute } from '../src/editing.js';
import { LOOKS, PLACES, ROUTES } from '../src/index.js';
import { LOOK_NAMES, PLACE_NAMES, ROUTE_NAMES } from '../src/editing.js';

const small = { orientation: 'flat', shifted: 'even', cols: 19, rows: 12, first: 1, scheme: 'ccrr' };
const big = { orientation: 'flat', shifted: 'even', cols: 99, rows: 99, first: 1, scheme: 'ccrr' };

test('the shapes become the library records, a route being laid among them', () => {
  const shapes = [
    { id: 'a', kind: 'hex', hex: '0304', look: 'forest' },
    { id: 'b', kind: 'route', what: 'river', hexes: ['0304', '0305'] },
    { id: 'c', kind: 'place', hex: '0305', what: 'town', name: 'Mill' },
    { id: 'd', kind: 'hex_label', hex: '0306', text: 'The Wood' },
    { id: 'e', kind: 'here', hex: '0304' },
  ];
  const r = records(small, shapes, { what: 'road', hexes: ['0101', '0102'] });
  assert.deepEqual(r.hexes, [{ hex: '0304', look: 'forest' }]);
  assert.deepEqual(r.routes.map((x) => x.kind), ['river', 'road']);
  assert.equal(r.places[0].kind, 'town');
  assert.equal(r.labels[0].text, 'The Wood');
  assert.equal(r.here, '0304');
});

test('a small grid is seen whole; a big one round what is drawn, inside the grid', () => {
  assert.equal(sightOf(small, []).hexes.length, 19 * 12);
  const empty = sightOf(big, []);
  assert.equal(empty.hexes.length, 11 * 9);
  assert.ok(empty.hexes.some(([c, r]) => c === 50 && r === 50));
  const corner = sightOf(big, [{ kind: 'hex', hex: '0101' }]);
  assert.ok(corner.hexes.every(([c, r]) => c >= 1 && r >= 1));
  assert.ok(corner.hexes.some(([c, r]) => c === 1 && r === 1));
  const wide = sightOf(big, [{ kind: 'route', hexes: ['1010', '3010'] }]);
  const cols = new Set(wide.hexes.map(([c]) => c));
  assert.ok(cols.has(9) && cols.has(31) && !cols.has(8) && !cols.has(32));
});

test('the window holds still while marks stay inside it, and grows past them', () => {
  const first = sightOf(big, []);
  // a mark well inside: nothing moves
  assert.deepEqual(sightOf(big, [{ kind: 'hex', hex: '4848' }], null, { kept: first.bounds }).bounds, first.bounds);
  // a mark at the edge: the window grows that way and keeps what it showed
  const grown = sightOf(big, [{ kind: 'hex', hex: '4350' }], null, { kept: first.bounds }).bounds;
  assert.ok(grown[0] < 43 - 1 && grown[1] >= first.bounds[1] && grown[2] <= first.bounds[2]);
});

test('once what made it grow is erased, the window comes back in when asked', () => {
  const at = (...hexes) => hexes.map((hex) => ({ kind: 'hex', hex }));
  const first = sightOf(big, []);
  assert.equal(first.need, null);
  const grown = sightOf(big, at('4350'), null, { kept: first.bounds });
  assert.deepEqual(grown.need, [43, 43, 50, 50]);
  // erased, it holds still until `was` says it may come in: then it is as it began
  assert.deepEqual(sightOf(big, [], null, { kept: grown.bounds }).bounds, grown.bounds);
  assert.deepEqual(sightOf(big, [], null, { kept: grown.bounds, was: grown.need }).bounds, first.bounds);

  // grown both ways, only the side erased comes in, as far as growing leaves
  const both = sightOf(big, at('4050', '6050'));
  const wide = sightOf(big, at('3050', '4050', '6050'), null, { kept: both.bounds });
  const back = sightOf(big, at('4050', '6050'), null, { kept: wide.bounds, was: wide.need });
  assert.deepEqual(back.bounds, [37, wide.bounds[1], wide.bounds[2], wide.bounds[3]]);
  // and nothing erased, nothing moves
  assert.deepEqual(sightOf(big, at('3050', '4050', '6050'), null, { kept: wide.bounds, was: wide.need }).bounds, wide.bounds);
});

test('a window that comes back in never cuts off a mark, nor goes under its least size', () => {
  let seed = 7;
  const roll = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  const two = (n) => String(n).padStart(2, '0');
  for (let run = 0; run < 200; run += 1) {
    let marks = [];
    let sight = sightOf(big, marks);
    for (let step = 0; step < 12; step += 1) {
      const before = sight.need;
      if (marks.length && roll(2)) marks = marks.filter((_, i) => i !== roll(marks.length));
      else marks = [...marks, { kind: 'hex', hex: two(35 + roll(30)) + two(35 + roll(30)) }];
      sight = sightOf(big, marks, null, { kept: sight.bounds, was: before });
      const [c0, c1, r0, r1] = sight.bounds;
      assert.ok(c1 - c0 + 1 >= 11 && r1 - r0 + 1 >= 9);
      for (const { hex } of marks) {
        const [c, r] = [Number(hex.slice(0, 2)), Number(hex.slice(2))];
        assert.ok(c >= c0 && c <= c1 && r >= r0 && r <= r1, `${hex} is outside ${sight.bounds}`);
      }
    }
  }
});

test('marks spread past the most in sight keep We are here? in view', () => {
  const shapes = [{ kind: 'hex', hex: '1050' }, { kind: 'hex', hex: '6050' }, { kind: 'here', hex: '6050' }];
  const { bounds } = sightOf(big, shapes, '6050');
  assert.ok(bounds[0] <= 60 && bounds[1] >= 60 && bounds[1] - bounds[0] + 1 <= 41);
});

test('a route is laid hex by hex, next to the last, and finished by tapping the last again', () => {
  let r = layRoute(small, { what: 'river', hexes: [] }, '0303');
  assert.deepEqual(r.laying.hexes, ['0303']);
  r = layRoute(small, r.laying, '0304');
  assert.deepEqual(r.laying.hexes, ['0303', '0304']);
  const far = layRoute(small, r.laying, '0910');
  assert.match(far.refused, /next to 0304/);
  assert.deepEqual(far.laying.hexes, ['0303', '0304']);
  const back = layRoute(small, r.laying, '0303');
  assert.deepEqual(back.laying.hexes, ['0303']);
  const done = layRoute(small, r.laying, '0304');
  assert.deepEqual(done.done, { what: 'river', hexes: ['0303', '0304'] });
  assert.deepEqual(done.laying.hexes, []);
  assert.match(layRoute(small, { what: 'road', hexes: [] }, '2001').refused, /off the sheet/);
});

test('the eraser takes the topmost thing on a hex, and a hex keeps one look', () => {
  const shapes = [
    { id: 'a', kind: 'hex', hex: '0304', look: 'forest' },
    { id: 'b', kind: 'route', what: 'river', hexes: ['0304', '0305'] },
    { id: 'c', kind: 'place', hex: '0304', what: 'town' },
  ];
  assert.equal(eraseAt(shapes, '0304'), 'c');
  assert.equal(eraseAt(shapes.slice(0, 2), '0304'), 'b');
  assert.equal(eraseAt(shapes.slice(0, 1), '0304'), 'a');
  assert.equal(eraseAt(shapes, '0909'), '');
  assert.equal(replaced(shapes, 'hex', '0304').id, 'a');
  assert.equal(replaced(shapes, 'hex', '0305'), null);
  assert.equal(replaced([{ id: 'h', kind: 'here', hex: '0101' }], 'here', '0909').id, 'h');
  // one label and one place a hex: the topmost, if several are there
  const labels = [{ id: 'l1', kind: 'hex_label', hex: '0304', text: 'Old' }, { id: 'l2', kind: 'hex_label', hex: '0304', text: 'New' }];
  assert.equal(replaced([...shapes, ...labels], 'hex_label', '0304').id, 'l2');
  assert.equal(replaced(labels, 'hex_label', '0305'), null);
  const places = [{ id: 'p1', kind: 'place', hex: '0304', what: 'ruin', name: '' }, { id: 'p2', kind: 'place', hex: '0304', what: 'lair', name: '' }];
  assert.equal(replaced([...places, ...labels], 'place', '0304').id, 'p2');
  assert.equal(replaced(places, 'place', '0305'), null);
  assert.equal(replaced(shapes, 'route', '0304'), null);          // any number of routes cross a hex
  // marking what is there already changes nothing
  assert.ok(sameMark(places[1], { id: 'p3', kind: 'place', hex: '0304', what: 'lair', name: '' }));
  assert.ok(!sameMark(places[1], { id: 'p3', kind: 'place', hex: '0304', what: 'ruin', name: '' }));
  assert.ok(!sameMark(null, { id: 'p3', kind: 'place', hex: '0304', what: 'ruin', name: '' }));
});

test('every look, route and place has its words', () => {
  assert.deepEqual(Object.keys(LOOK_NAMES).sort(), [...LOOKS].sort());
  assert.deepEqual(Object.keys(ROUTE_NAMES).sort(), [...ROUTES].sort());
  assert.deepEqual(Object.keys(PLACE_NAMES).sort(), [...PLACES].sort());
});

test('a route traced by dragging lays every hex the hand passes, hex to hex', () => {
  let laying = { what: 'road', hexes: [] };
  const drag = (hex) => { laying = traceRoute(small, laying, hex).laying; };
  drag('0303');
  drag('0303');                                                   // staying in a hex changes nothing
  assert.deepEqual(laying.hexes, ['0303']);
  drag('0304');
  drag('0307');                                                   // a quick hand skipped two: both laid
  assert.deepEqual(laying.hexes, ['0303', '0304', '0305', '0306', '0307']);
  drag('0306');                                                   // back a hex: the last comes off
  assert.deepEqual(laying.hexes, ['0303', '0304', '0305', '0306']);
  drag('0706');                                                   // across, on a slant
  for (let i = 1; i < laying.hexes.length; i += 1) assert.ok(adjacent(small, laying.hexes[i - 1], laying.hexes[i]), laying.hexes.join(' '));
  assert.equal(laying.hexes.at(-1), '0706');
  assert.deepEqual(traceRoute(small, laying, '2525').laying, laying);   // off the sheet: nothing
  const long = traceRoute(small, { what: 'river', hexes: ['0101'] }, '0112', 5);
  assert.deepEqual(long.laying.hexes, ['0101', '0102', '0103', '0104', '0105']);
  assert.equal(long.refused, 'A river runs through 5 hexes at most.');
});

test('a traced route stays hex to hex on a pointy grid as well', () => {
  const pointy = { orientation: 'pointy', shifted: 'odd', cols: 20, rows: 20, first: 1, scheme: 'ccrr' };
  const { laying } = traceRoute(pointy, { what: 'river', hexes: ['0202'] }, '0911');
  for (let i = 1; i < laying.hexes.length; i += 1) assert.ok(adjacent(pointy, laying.hexes[i - 1], laying.hexes[i]), laying.hexes.join(' '));
  assert.equal(laying.hexes.at(-1), '0911');
});

test('a route traced along the sheet\'s edge stays on the sheet', () => {
  const edge = { orientation: 'flat', shifted: 'even', cols: 12, rows: 12, first: 1, scheme: 'ccrr' };
  const { laying } = traceRoute(edge, { what: 'road', hexes: ['0212'] }, '0412');
  assert.equal(laying.hexes.at(-1), '0412');
  for (let i = 1; i < laying.hexes.length; i += 1) assert.ok(adjacent(edge, laying.hexes[i - 1], laying.hexes[i]), laying.hexes.join(' '));
});
