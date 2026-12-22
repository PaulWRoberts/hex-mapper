// Fairytale Forest: a hex map as an illuminated woodland, in our own
// game-neutral style. The wooded hexes merge into one green wood with an
// inked canopy edge and a soft watercolour wash; beyond it is parchment,
// with bogs smudged in, hills inked, fields in patchwork, and teal water.
// Rivers run teal under the water they reach; roads are gilt.

import { closed, loops, resample, smooth, wobble } from '../outline.js';
import { noise, rng } from '../random.js';
import { gridAndNumbers, marks, network, spots } from './common.js';

const WOOD = new Set(['forest', 'dense_forest', 'open_forest', 'pine_forest', 'thorny_forest', 'fungal_forest', 'boggy_forest',
  'craggy_forest', 'hilly_forest', 'jungle']);
const TINT = { dense_forest: '#4a6a1a', thorny_forest: '#6a6a22', fungal_forest: '#7a6a2a', boggy_forest: '#4f7048',
  craggy_forest: '#77922a', hilly_forest: '#8fae32', open_forest: '#a6c440', pine_forest: '#2f6a5a', jungle: '#2f6a2a' };
const INK = '#140f08';
const f = (n) => n.toFixed(1);

function grass(x, y, s, ink = INK) {
  return `<path d="M${f(x - s * 0.35)},${f(y)}l${f(-s * 0.15)},${f(-s * 0.55)}M${f(x - s * 0.12)},${f(y)}l${f(-s * 0.05)},${f(-s * 0.75)}M${f(x + s * 0.1)},${f(y)}l${f(s * 0.08)},${f(-s * 0.7)}M${f(x + s * 0.32)},${f(y)}l${f(s * 0.18)},${f(-s * 0.5)}" stroke="${ink}" stroke-width="${f(s * 0.1)}" stroke-linecap="round" fill="none"/>`;
}
// a round tree crown, lit from the top left, its trunk peeping below
function crown(x, y, s, id, dark = false) {
  const trunk = `<path d="M${f(x)},${f(y + s * 0.15)}v${f(s * 0.3)}" stroke="#3c2810" stroke-width="${f(s * 0.12)}" stroke-linecap="round"/>`;
  const ball = `<circle cx="${f(x)}" cy="${f(y - s * 0.12)}" r="${f(s * 0.42)}" fill="${dark ? '#3f5f16' : `url(#${id('crown')})`}" stroke="${INK}" stroke-width="${f(s * 0.06)}"/>`;
  const lit = `<circle cx="${f(x - s * 0.13)}" cy="${f(y - s * 0.25)}" r="${f(s * 0.14)}" fill="${dark ? '#6f8f2a' : '#d6e27a'}" opacity=".75"/>`;
  return trunk + ball + lit;
}
// a pine: a tall dark spire of three tiers, lit down its left side
function pine(r, x, y, s) {
  const h = s * (1.05 + r() * 0.25); const w = s * 0.36;
  let out = `<path d="M${f(x)},${f(y)}v${f(s * 0.25)}" stroke="#3c2810" stroke-width="${f(s * 0.11)}" stroke-linecap="round"/>`;
  for (const [k, up] of [[1, 0], [0.76, 0.3], [0.5, 0.58]]) {
    const b = y + s * 0.1 - h * up; const t = b - h * 0.45;
    out += `<path d="M${f(x)},${f(t)}Q${f(x + w * k * 0.4)},${f(b - h * 0.1)} ${f(x + w * k)},${f(b)}Q${f(x)},${f(b + s * 0.1)} ${f(x - w * k)},${f(b)}Q${f(x - w * k * 0.4)},${f(b - h * 0.1)} ${f(x)},${f(t)}Z" fill="#2c5c4a" stroke="${INK}" stroke-width="${f(s * 0.055)}" stroke-linejoin="round"/>`
      + `<path d="M${f(x - w * k * 0.12)},${f(t + h * 0.14)}Q${f(x - w * k * 0.35)},${f(b - h * 0.08)} ${f(x - w * k * 0.65)},${f(b - s * 0.03)}" stroke="#9cc8a0" stroke-width="${f(s * 0.06)}" fill="none" stroke-linecap="round"/>`;
  }
  return out;
}
// a volcano: one broad cream cone, its crater alight and smoking
function volcano(r, x, y, s) {
  const h = s * (1.45 + r() * 0.1); const w = s * 1.15; const t = y - h; let hatch = '';
  for (let i = 0; i < 6; i += 1) hatch += `M${f(x + s * (0.2 + i * 0.1))},${f(t + h * (0.2 + i * 0.13))}l${f(-s * 0.08)},${f(h * 0.22)}`;
  return `<path d="M${f(x)},${f(t)}q${f(-s * 0.4)},${f(-s * 0.25)} ${f(s * 0.02)},${f(-s * 0.45)}q${f(s * 0.45)},${f(-s * 0.25)} ${f(s * 0.7)},${f(s * 0.02)}q${f(-s * 0.32)},0 ${f(-s * 0.35)},${f(s * 0.2)}q0,${f(s * 0.15)} ${f(-s * 0.2)},${f(s * 0.23)}z" fill="#b9ab94" stroke="${INK}" stroke-width="${f(s * 0.05)}" stroke-linejoin="round"/>`
    + `<path d="M${f(x - w)},${f(y)}Q${f(x - s * 0.4)},${f(y - h * 0.4)} ${f(x - s * 0.26)},${f(t)}h${f(s * 0.52)}Q${f(x + s * 0.4)},${f(y - h * 0.4)} ${f(x + w)},${f(y)}Z" fill="#cdb48a" stroke="${INK}" stroke-width="${f(s * 0.07)}" stroke-linejoin="round"/>`
    + `<path d="M${f(x - s * 0.26)},${f(t)}h${f(s * 0.52)}l${f(-s * 0.06)},${f(s * 0.35)}l${f(-s * 0.1)},${f(-s * 0.12)}l${f(-s * 0.08)},${f(s * 0.6)}l${f(-s * 0.12)},${f(-s * 0.5)}l${f(-s * 0.08)},${f(s * 0.1)}z" fill="#c8402a" stroke="#6a1c10" stroke-width="${f(s * 0.04)}" stroke-linejoin="round"/>`
    + `<path d="${hatch}" stroke="#4a3218" stroke-width="${f(s * 0.05)}" fill="none" stroke-linecap="round"/>`;
}
// ice: a shard standing out of the sheet, and a crack beside it
function shard(r, x, y, s) {
  const h = s * (0.6 + r() * 0.3); const w = s * 0.3;
  return `<path d="M${f(x - w)},${f(y)}L${f(x - w * 0.3)},${f(y - h)}L${f(x + w * 0.4)},${f(y - h * 0.55)}L${f(x + w * 1.2)},${f(y)}Z" fill="#f6fbfa" stroke="#3a6a7a" stroke-width="${f(s * 0.06)}" stroke-linejoin="round"/>`
    + `<path d="M${f(x - w * 0.3)},${f(y - h)}L${f(x + w * 0.4)},${f(y - h * 0.55)}L${f(x + w * 1.2)},${f(y)}H${f(x + w * 0.1)}Z" fill="#8fbfc8" opacity=".75"/>`
    + `<path d="M${f(x - w * 1.8)},${f(y + s * 0.2)}l${f(s * 0.35)},${f(s * 0.06)}l${f(s * 0.15)},${f(s * 0.14)}l${f(s * 0.4)},${f(-s * 0.04)}" stroke="#5a8fa0" stroke-width="${f(s * 0.05)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
}
// a palm for the jungle: a bent trunk and four drooping fronds
function palm(x, y, s) {
  const tx = x + s * 0.12; const ty = y - s * 0.6;
  let fronds = '';
  for (const [dx, dy] of [[-0.45, 0.2], [-0.25, -0.15], [0.3, -0.12], [0.48, 0.22]]) fronds += `M${f(tx)},${f(ty)}q${f(dx * s * 0.6)},${f(-s * 0.25)} ${f(dx * s)},${f(dy * s)}`;
  return `<path d="M${f(x)},${f(y)}q${f(s * 0.02)},${f(-s * 0.35)} ${f(s * 0.12)},${f(-s * 0.6)}" stroke="#4a3218" stroke-width="${f(s * 0.09)}" fill="none" stroke-linecap="round"/><path d="${fronds}" stroke="#1f4a12" stroke-width="${f(s * 0.16)}" fill="none" stroke-linecap="round"/><path d="${fronds}" stroke="#6fa22a" stroke-width="${f(s * 0.07)}" fill="none" stroke-linecap="round"/>`;
}
// a bramble: a dark tangle of thorny stems
function bramble(r, x, y, s) {
  let d = '';
  for (let i = 0; i < 4; i += 1) {
    const a = -Math.PI * (0.15 + 0.7 * (i / 3)) + (r() - 0.5) * 0.3; const ex = x + Math.cos(a) * s * 0.5; const ey = y + Math.sin(a) * s * 0.55;
    d += `M${f(x)},${f(y)}Q${f((x + ex) / 2 + (r() - 0.5) * s * 0.3)},${f((y + ey) / 2)} ${f(ex)},${f(ey)}`;
    for (const t of [0.45, 0.75]) d += `M${f(x + (ex - x) * t)},${f(y + (ey - y) * t)}l${f(s * 0.1)},${f(-s * 0.06)}m${f(-s * 0.1)},${f(s * 0.06)}l${f(-s * 0.1)},${f(-s * 0.06)}`;
  }
  return `<path d="${d}" stroke="${INK}" stroke-width="${f(s * 0.08)}" fill="none" stroke-linecap="round"/><circle cx="${f(x + s * 0.18)}" cy="${f(y - s * 0.3)}" r="${f(s * 0.06)}" fill="#8a1f3a"/>`;
}
// a pool of standing water
function pool(x, y, s) {
  return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s * 0.42)}" ry="${f(s * 0.17)}" fill="#21a7b8" stroke="#0c6b78" stroke-width="${f(s * 0.05)}"/>`;
}
// reeds: tall stems with brown heads
function reeds(x, y, s) {
  let d = ''; let heads = '';
  for (const [dx, h] of [[-0.18, 0.7], [0, 0.9], [0.2, 0.65]]) {
    d += `M${f(x + dx * s)},${f(y)}l${f(dx * s * 0.3)},${f(-h * s)}`;
    heads += `<ellipse cx="${f(x + dx * s * 1.3)}" cy="${f(y - h * s + s * 0.08)}" rx="${f(s * 0.05)}" ry="${f(s * 0.12)}" fill="#5a3a14"/>`;
  }
  return `<path d="${d}" stroke="#2e4a14" stroke-width="${f(s * 0.06)}" stroke-linecap="round"/>${heads}`;
}
// peat: a cut turf, dark and crumbled
function peat(r, x, y, s) {
  let dots = '';
  for (let i = 0; i < 5; i += 1) dots += `<circle cx="${f(x + (r() - 0.5) * s * 0.7)}" cy="${f(y + (r() - 0.5) * s * 0.25)}" r="${f(s * 0.06)}" fill="#2e2010"/>`;
  return `<path d="M${f(x - s * 0.35)},${f(y - s * 0.08)}h${f(s * 0.7)}v${f(s * 0.16)}h${f(-s * 0.7)}z" fill="#4a3418" opacity=".7"/>${dots}`;
}
function crag(x, y, s, flip, high = false) {
  const k = flip ? -1 : 1; const h = high ? 1.7 : 1;
  const top = [[x - s, y], [x - s * 0.55, y - s * 0.35 * k * h], [x - s * 0.1, y - s * 0.2 * k * h], [x + s * 0.35, y - s * 0.5 * k * h], [x + s, y - s * 0.1 * k * h]];
  const d = `M${top.map(([a, b]) => `${f(a)},${f(b)}`).join('L')}L${f(x + s * 0.8)},${f(y + s * 0.18)}L${f(x - s * 0.6)},${f(y + s * 0.22)}Z`;
  let hatch = '';
  for (let i = 0; i < 6; i += 1) hatch += `<line x1="${f(x - s * 0.8 + i * s * 0.28)}" y1="${f(y + s * 0.12)}" x2="${f(x - s * 0.7 + i * s * 0.28)}" y2="${f(y - s * 0.25 * h)}" stroke="${INK}" stroke-width="${f(s * 0.05)}"/>`;
  let fringe = '';
  if (!high) for (let i = 0; i < 6; i += 1) fringe += `<circle cx="${f(x - s + i * s * 0.4)}" cy="${f(y + s * 0.25)}" r="${f(s * 0.13)}" fill="#6f9422" stroke="${INK}" stroke-width="${f(s * 0.04)}"/>`;
  return `<g><path d="${d}" fill="#efe0bb" stroke="#3c2810" stroke-width="${f(s * 0.08)}" stroke-linejoin="round"/>${hatch.replaceAll(INK, '#4a3218')}${fringe}</g>`;
}
// a hill as a picture-book map draws it: a cream mound in brown ink, its far
// side shaded and hatched down the slope
function hillOut(r, x, y, s, sharp = false) {
  const h = s * (sharp ? 1.25 + r() * 0.35 : 0.62 + r() * 0.2); const lean = (r() - 0.5) * s * 0.2;
  const k = sharp ? 0.1 : 0.45;
  const top = [x + lean, y - h];
  const d = `M${f(x - s)},${f(y)}C${f(x - s * 0.7)},${f(y - h * 0.7)} ${f(top[0] - s * k)},${f(top[1] + h * (sharp ? 0.15 : 0))} ${f(top[0])},${f(top[1])}C${f(top[0] + s * k)},${f(top[1] + h * (sharp ? 0.15 : 0))} ${f(x + s * 0.7)},${f(y - h * 0.7)} ${f(x + s)},${f(y)}`;
  const shade = `M${f(top[0])},${f(top[1])}C${f(top[0] + s * k)},${f(top[1] + h * (sharp ? 0.15 : 0))} ${f(x + s * 0.7)},${f(y - h * 0.7)} ${f(x + s)},${f(y)}L${f(x + s * 0.15)},${f(y)}C${f(x + s * 0.3)},${f(y - h * 0.5)} ${f(top[0] + s * 0.1)},${f(top[1] + h * 0.3)} ${f(top[0])},${f(top[1])}Z`;
  let hatch = '';
  for (let i = 0; i < 5; i += 1) {
    const t = 0.2 + i * 0.16; const hx = top[0] + (x + s - top[0]) * t; const hy = top[1] + (y - top[1]) * t * t;
    hatch += `M${f(hx)},${f(hy + s * 0.03)}l${f(-s * 0.08)},${f(s * 0.22)}`;
  }
  return `<path d="${d}Z" fill="#f2e4bf"/><path d="${shade}" fill="#cdb183" opacity=".8"/><path d="${hatch}" stroke="#4a3218" stroke-width="${f(s * 0.045)}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#3c2810" stroke-width="${f(s * 0.075)}" stroke-linecap="round"/>`;
}
function hillIn(x, y, s) {
  let lines = '';
  for (let i = 0; i < 4; i += 1) lines += `<line x1="${f(x + s * 0.1 + i * s * 0.18)}" y1="${f(y - s * 0.4 + i * s * 0.07)}" x2="${f(x + s * 0.05 + i * s * 0.18)}" y2="${f(y - s * 0.1)}" stroke="${INK}" stroke-width="${f(s * 0.045)}"/>`;
  return `<path d="M${f(x - s)},${f(y)}q${f(s)},${f(-s * 1.1)} ${f(s * 2)},0" fill="#9cbf3a" stroke="${INK}" stroke-width="${f(s * 0.065)}"/>${lines}`;
}
function shroom(x, y, s, cap) {
  return `<path d="M${f(x - s * 0.08)},${f(y)}v${f(-s * 0.3)}h${f(s * 0.16)}v${f(s * 0.3)}z" fill="#f2ead6" stroke="${INK}" stroke-width="${f(s * 0.045)}"/><path d="M${f(x - s * 0.32)},${f(y - s * 0.28)}q${f(s * 0.32)},${f(-s * 0.45)} ${f(s * 0.64)},0z" fill="${cap}" stroke="${INK}" stroke-width="${f(s * 0.045)}"/>`;
}
function stipple(rnd, x, y, R) {
  let out = '';
  for (let i = 0; i < 26; i += 1) out += `<circle cx="${f(x + (rnd() - 0.5) * R * 1.3)}" cy="${f(y + (rnd() - 0.5) * R * 1.1)}" r="${f(R * 0.025)}" fill="#8a6a3a"/>`;
  return out;
}
function houses(rnd, x, y, s) {
  let out = '';
  for (const [dx, dy] of [[-0.35, 0.1], [0.05, -0.15], [0.35, 0.15], [-0.05, 0.3]]) {
    const hx = x + dx * s * 2; const hy = y + dy * s * 2;
    out += `<path d="M${f(hx - s * 0.2)},${f(hy + s * 0.15)}v${f(-s * 0.2)}l${f(s * 0.2)},${f(-s * 0.18)}l${f(s * 0.2)},${f(s * 0.18)}v${f(s * 0.2)}z" fill="#efe6d0" stroke="${INK}" stroke-width="${f(s * 0.06)}"/>`;
  }
  return out;
}

function fields(rnd, x, y, R) {
  const n = 4; const s = R * 1.25; const pts = {};
  for (let i = 0; i <= n; i += 1) for (let j = 0; j <= n; j += 1) {
    pts[`${i},${j}`] = [x - s + (i * 2 * s) / n + (rnd() - 0.5) * R * 0.27, y - s + (j * 2 * s) / n + (rnd() - 0.5) * R * 0.27];
  }
  const cols = ['#d8cf55', '#e6dc78', '#b9b04a', '#cfc06a', '#a89f45', '#e9e38f'];
  let out = '';
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) {
    const q = [pts[`${i},${j}`], pts[`${i + 1},${j}`], pts[`${i + 1},${j + 1}`], pts[`${i},${j + 1}`]];
    out += `<path d="${closed([q])}" fill="${cols[Math.floor(rnd() * cols.length)]}" stroke="#3a2d12" stroke-width="${f(R * 0.025)}"/>`;
  }
  return out;
}

function draw(ctx) {
  const { R, uid, width: W, height: H } = ctx;
  const id = (name) => `${uid}-${name}`;
  const out = [];
  const add = (s) => out.push(s);
  add(`<defs>
<filter id="${id('paper')}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(0.6 / R).toFixed(4)}" numOctaves="4" seed="3"/><feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.4  0 0 0 0 0.2  0 0 0 1.25 -0.3"/></filter>
<filter id="${id('grain')}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 0.2  0 0 0 0 0.15  0 0 0 0 0.05  0 0 0 0.45 0"/></filter>
<filter id="${id('fibre')}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.35" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.1  0 0 0 0.6 -0.22"/></filter>
<radialGradient id="${id('rim')}" cx="50%" cy="50%" r="75%"><stop offset="0.6" stop-color="#5a3a12" stop-opacity="0"/><stop offset="1" stop-color="#5a3a12" stop-opacity=".35"/></radialGradient>
<filter id="${id('soft')}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${f(R * 0.5)}"/></filter>
<filter id="${id('smudge')}" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="${(1 / R).toFixed(4)}" numOctaves="3" seed="11" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${f(R * 1.15)}"/><feGaussianBlur stdDeviation="${f(R * 0.27)}"/></filter>
<filter id="${id('shadow')}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${f(R * 0.1)}"/><feOffset dx="${f(R * 0.1)}" dy="${f(R * 0.13)}"/></filter>
<filter id="${id('wash')}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(1.5 / R).toFixed(4)}" numOctaves="3" seed="21"/><feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.3  0 0 0 0 0.05  0 0 0 0.55 -0.12"/></filter>
<radialGradient id="${id('crown')}" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#b3cf45"/><stop offset="0.6" stop-color="#7fa52a"/><stop offset="1" stop-color="#4e6e17"/></radialGradient>
</defs>`);
  add(`<rect width="${W}" height="${H}" fill="#e9d6a8"/><rect width="${W}" height="${H}" filter="url(#${id('paper')})"/><rect width="${W}" height="${H}" filter="url(#${id('fibre')})" opacity=".5"/>`);

  // smudges beyond the wood: brown bogs, olive swamps, green meadows
  const SMUDGE = { bog: ['#6e5a3e', 0.55], swamp: ['#4f6a3a', 0.6], grass: ['#9cc040', 0.6] };
  for (const c of ctx.cells) {
    if (SMUDGE[c.look]) {
      const [x, y] = ctx.centre(c.at); const [fill, o] = SMUDGE[c.look];
      add(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * 1.05)}" fill="${fill}" opacity="${o}" filter="url(#${id('smudge')})"/>`);
    }
  }

  // the wood: one mass with an inked canopy edge
  const wood = ctx.cells.filter((c) => WOOD.has(c.look));
  if (wood.length) {
    const edge = loops(ctx.all.filter((c) => WOOD.has(c.look)).map((c) => ctx.corners(c.at))).map((l, i) => wobble(smooth(resample(l, R * 0.27), 4), R * 0.38, 0.022, noise(`${ctx.seed}:wood${i}`)));
    const d = closed(edge);
    add(`<path d="${d}" fill="#2b1d0c" opacity="0.55" fill-rule="evenodd" filter="url(#${id('shadow')})"/>`);
    const bumps = [];
    edge.forEach((l, i) => {
      const r = rng(`${ctx.seed}:bumps${i}`);
      for (let j = 0; j < l.length; j += 4) {
        const [bx, by] = l[j];
        // only the bumps on the drawing (the wood's edge runs the whole map)
        if (bx < -R || by < -R || bx > W + R || by > H + R) { r(); r(); r(); continue; }
        bumps.push([l[j][0] + (r() - 0.5) * R * 0.05, l[j][1] + (r() - 0.5) * R * 0.05, R * (0.09 + r() * 0.06)]);
      }
    });
    add(`<g fill="#16200a">${bumps.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r + R * 0.05)}"/>`).join('')}</g>`);
    add(`<g fill="#a9c63c">${bumps.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`).join('')}</g>`);
    add(`<g fill="#d6e27a" opacity=".7">${bumps.map(([x, y, r]) => `<circle cx="${f(x - r * 0.25)}" cy="${f(y - r * 0.25)}" r="${f(r * 0.45)}"/>`).join('')}</g>`);
    add(`<clipPath id="${id('wood')}"><path d="${d}" clip-rule="evenodd"/></clipPath>`);
    add(`<path d="${d}" fill="#86ad2c" fill-rule="evenodd"/>`);
    add(`<path d="${d}" fill="none" stroke="#c4d861" stroke-width="${f(R * 0.09)}" opacity=".55" clip-path="url(#${id('wood')})"/>`);
    add(`<g clip-path="url(#${id('wood')})"><g filter="url(#${id('soft')})">${wood.filter((c) => TINT[c.look]).map((c) => {
      const [x, y] = ctx.centre(c.at);
      return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * 0.95)}" fill="${TINT[c.look]}" opacity="0.75"/>`;
    }).join('')}</g><rect width="${W}" height="${H}" filter="url(#${id('wash')})"/></g>`);
  }

  // fields in patchwork, over the run of fields hexes
  const farms = ctx.cells.filter((c) => c.look === 'fields');
  if (farms.length) {
    const edge = loops(ctx.all.filter((c) => c.look === 'fields').map((c) => ctx.corners(c.at))).map((l, i) => wobble(smooth(resample(l, R * 0.23), 3), R * 0.19, 0.05, noise(`${ctx.seed}:farm${i}`)));
    add(`<clipPath id="${id('farms')}"><path d="${closed(edge)}"/></clipPath>`);
    add(`<g clip-path="url(#${id('farms')})" opacity=".93">${farms.map((c) => fields(rng(`${ctx.seed}:${c.hex}`), ...ctx.centre(c.at), R)).join('')}</g>`);
  }

  // ice: a pale sheet over the run of ice hexes
  if (ctx.cells.some((c) => c.look === 'ice')) {
    const edge = loops(ctx.all.filter((c) => c.look === 'ice').map((c) => ctx.corners(c.at))).map((l, i) => wobble(smooth(resample(l, R * 0.23), 3), R * 0.22, 0.05, noise(`${ctx.seed}:ice${i}`)));
    add(`<path d="${closed(edge)}" fill="#dcecec" stroke="#7aa9b4" stroke-width="${f(R * 0.05)}" stroke-linejoin="round" fill-rule="evenodd" opacity=".95"/>`);
  }

  // what each hex holds, top to bottom
  const glyphs = [];
  for (const c of [...ctx.cells].sort((a, b) => ctx.centre(a.at)[1] - ctx.centre(b.at)[1])) {
    const [x, y] = ctx.centre(c.at); const r = rng(`${ctx.seed}:${c.hex}`); const s = R * 0.42;
    const at = (n, spread, gap) => spots(r, x, y, n, R, spread, gap);
    switch (c.look) {
      case 'bog': at(7, 0.7, 0.24).forEach(([a, b], i) => glyphs.push(i % 2 ? grass(a, b, s * 0.5) : peat(r, a, b, s))); break;
      case 'swamp': at(8, 0.7, 0.22).forEach(([a, b], i) => glyphs.push(i % 3 === 0 ? pool(a, b, s) : reeds(a, b, s * 0.8))); break;
      case 'grass': for (const [a, b] of at(7, 0.7, 0.24)) glyphs.push(grass(a, b, s * 0.55, '#3d5a12')); break;
      case 'forest': for (const [a, b] of at(7, 0.68, 0.26)) glyphs.push(crown(a, b, s * 0.9, id)); break;
      case 'dense_forest': for (const [a, b] of at(13, 0.78, 0.17)) glyphs.push(crown(a, b, s * 0.85, id, true)); break;
      case 'open_forest': at(5, 0.68, 0.3).forEach(([a, b], i) => glyphs.push(i % 2 ? grass(a, b, s * 0.5) : crown(a, b, s * 0.85, id))); break;
      case 'pine_forest': for (const [a, b] of at(9, 0.72, 0.21)) glyphs.push(pine(r, a, b + s * 0.3, s * 0.9)); break;
      case 'volcano': glyphs.push(volcano(r, x, y + s * 0.8, s)); break;
      case 'ice': for (const [a, b] of at(4, 0.6, 0.36)) glyphs.push(shard(r, a, b + s * 0.2, s * 0.9)); break;
      case 'jungle': for (const [a, b] of at(8, 0.7, 0.23)) glyphs.push(palm(a, b + s * 0.3, s * 0.9)); break;
      case 'clear': for (const [a, b] of at(4, 0.6, 0.35)) glyphs.push(grass(a, b, s * 0.4)); break;
      case 'hills': for (const [a, b] of at(6, 0.62, 0.3)) glyphs.push(hillOut(r, a, b + s * 0.3, s * 0.78)); break;
      case 'broken': for (const [a, b] of at(4, 0.55, 0.36)) glyphs.push(hillOut(r, a, b + s * 0.4, s * 0.75, r() < 0.5)); break;
      case 'mountains': for (const [a, b] of at(4, 0.5, 0.38)) glyphs.push(hillOut(r, a, b + s * 0.7, s * 0.85, true)); break;
      case 'craggy_forest': for (const [a, b] of at(2, 0.4, 0.6)) glyphs.push(crag(a, b, s * 1.45, r() < 0.5)); break;
      case 'hilly_forest':
        // humps and trees together, back to front
        glyphs.push([...at(2, 0.45, 0.55).map(([a, b]) => [b + s * 0.4, hillIn(a, b + s * 0.4, s * 1.1)]),
          ...at(3, 0.7, 0.35).map(([a, b]) => [b, crown(a, b, s * 0.75, id)])].sort((p, q) => p[0] - q[0]).map((g) => g[1]).join(''));
        break;
      case 'thorny_forest': for (const [a, b] of at(7, 0.65, 0.24)) glyphs.push(bramble(r, a, b + s * 0.2, s * 0.8)); break;
      case 'boggy_forest': at(7, 0.65, 0.24).map(([a, b], i) => [b, i % 2 ? crown(a, b, s * 0.8, id) : pool(a, b, s * 0.9)]).sort((p, q) => p[0] - q[0]).forEach((g) => glyphs.push(g[1])); break;
      case 'fungal_forest': for (const [a, b] of at(6, 0.62, 0.26)) glyphs.push(shroom(a, b, s * 1.1, ['#c7553f', '#e2d6c2', '#b78ac0'][Math.floor(r() * 3)])); break;
      case 'desert':
        glyphs.push(stipple(r, x, y, R));
        for (const [a, b] of at(3, 0.55, 0.4)) glyphs.push(`<path d="M${f(a - s * 0.5)},${f(b)}q${f(s * 0.3)},${f(-s * 0.35)} ${f(s * 0.6)},${f(-s * 0.1)}t${f(s * 0.4)},${f(s * 0.1)}" fill="none" stroke="#8a6a3a" stroke-width="${f(s * 0.07)}" stroke-linecap="round"/>`);
        break;
      case 'city': glyphs.push(houses(r, x, y, s * 1.45)); break;
      default: break;
    }
  }
  add(glyphs.join(''));

  // rivers, then the water over their ends, so a river runs into a lake
  add(network(ctx, 'river', { amp: 0.5, wiggles: 1.1, layers: [{ stroke: '#0c6b78', width: 0.135 }, { stroke: '#21a7b8', width: 0.086 }] }));
  const water = ctx.cells.filter((c) => c.look === 'water');
  if (water.length) {
    const edge = loops(ctx.all.filter((c) => c.look === 'water').map((c) => ctx.corners(c.at))).map((l, i) => wobble(smooth(resample(l, R * 0.23), 4), R * 0.23, 0.03, noise(`${ctx.seed}:water${i}`)));
    add(`<path d="${closed(edge)}" fill="#1f9fb0" stroke="#0f6f7d" stroke-width="${f(R * 0.04)}" fill-rule="evenodd" data-water=""/>`);
  }
  add(network(ctx, 'track', { amp: 0.25, wiggles: 1, layers: [{ stroke: '#6b4c06', width: 0.07, opacity: 0.7 }, { stroke: '#e8b400', width: 0.05, dash: [0.18, 0.12] }] }));
  add(network(ctx, 'road', { amp: 0.23, wiggles: 0.8, layers: [{ stroke: '#6b4c06', width: 0.135, opacity: 0.8 }, { stroke: '#e8b400', width: 0.096 }, { stroke: '#fff27a', width: 0.03 }] }));
  // the lettering: names in cream capitals edged in dark ink,
  // a region's name larger in a calligraphic hand
  add(marks(ctx, { ink: INK, paper: '#fbf6e8', font: "'IM Fell English', Georgia, serif", halo: '#f3ead2', dot: '#0c6b78',
    name: { font: "'IM Fell English SC', 'IM Fell English', Georgia, serif", size: 0.27, spacing: 0.01, fill: '#fbf3dc', halo: '#2a1a08', haloWidth: 0.09 },
    label: { font: "Almendra, 'IM Fell English', Georgia, serif", weight: 'bold', size: 0.4, spacing: 0.02, fill: '#fbf3dc', halo: '#2a1a08', haloWidth: 0.11 } }));
  add(gridAndNumbers(ctx, { stroke: '#3a2a12', opacity: 0.4, width: 0.016, fill: '#2a1c0c', halo: '#f1e3bf', font: "Alegreya, 'IM Fell English', Georgia, serif", size: 0.22 }));
  add(`<rect width="${W}" height="${H}" filter="url(#${id('grain')})" opacity=".7" pointer-events="none"/>`);
  add(`<rect width="${W}" height="${H}" fill="url(#${id('rim')})" pointer-events="none"/>`);
  return out.join('');
}

export default { id: 'fairytale-forest', name: 'Fairytale Forest', draw };
