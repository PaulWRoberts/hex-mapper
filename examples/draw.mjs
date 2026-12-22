// Draws the example map in every style to an .svg file:
//   node examples/draw.mjs [folder]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { drawHexMap, STYLES } from 'hex-mapper';
import { island } from './island.mjs';

const folder = process.argv[2] ?? 'out';
mkdirSync(folder, { recursive: true });
for (const style of Object.keys(STYLES)) {
  const file = join(folder, `${style}.svg`);
  writeFileSync(file, drawHexMap(island, { style, seed: 'island' }).svg);
  console.log(file);
}
