import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as drawing from 'hex-mapper';
import * as editing from 'hex-mapper/editing';
import * as frame from 'hex-mapper/frame';
import * as grid from 'hex-mapper/grid';

const read = (name) => fs.readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
const quoted = (text) => [...text.matchAll(/'([a-z_-]+)'/g)].map((m) => m[1]);

test('the type definitions declare exactly what each module exports', () => {
  for (const [name, module] of Object.entries({ index: drawing, editing, frame, grid })) {
    const text = read(`${name}.d.ts`);
    const declared = [...text.matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]);
    for (const [, list] of text.matchAll(/^export \{([^}]*)\}/gm)) declared.push(...list.split(',').map((s) => s.trim()));
    assert.deepEqual(declared.sort(), Object.keys(module).sort(), name);
  }
});

test('the types list every look, route, place, font and style', () => {
  const text = read('index.d.ts');
  const union = (type) => quoted(text.match(new RegExp(`export type ${type} =([^;]*);`))[1]);
  assert.deepEqual(union('Look'), drawing.LOOKS);
  assert.deepEqual(union('RouteKind'), drawing.ROUTES);
  assert.deepEqual(union('PlaceKind'), drawing.PLACES);
  assert.deepEqual(union('FontKind'), drawing.FONTS);
  assert.deepEqual(union('StyleId'), Object.keys(drawing.STYLES));
});

test('the README lists every look', () => {
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const listed = readme.match(/\*\*Looks:\*\*([^.]*)\./)[1];
  assert.deepEqual([...listed.matchAll(/`(\w+)`/g)].map((m) => m[1]), drawing.LOOKS);
});
