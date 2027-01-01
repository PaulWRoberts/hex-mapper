// Draws the example maps in every style to an .svg file:
//   node examples/draw.mjs [folder]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { drawHexMap, STYLES } from 'hex-mapper';
import { extend, harbour } from './harbour.mjs';
import { island } from './island.mjs';

const folder = process.argv[2] ?? 'out';
mkdirSync(folder, { recursive: true });
for (const style of Object.keys(STYLES)) {
  for (const [name, map] of Object.entries({ island, harbour })) {
    const file = join(folder, name === 'island' ? `${style}.svg` : `${name}-${style}.svg`);
    writeFileSync(file, drawHexMap(map, { style, seed: name, id: name, extend }).svg);
    console.log(file);
  }
}
