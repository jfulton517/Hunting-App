// Generates HuntCoach's two original camo background tiles (seamless SVG):
//   src/assets/camo-timber.svg     deer mode: hardwood trunks, bark, branches and fall oak leaves
//   src/assets/camo-bottomland.svg turkey mode: green-brown ground cover, grass, leaves and saplings
// Run: node scripts/camo.mjs  (deterministic: same output every run)
import { writeFileSync, mkdirSync } from 'node:fs';

const W = 480;
const H = 480;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n) => Math.round(n * 10) / 10;

/** Draw an element, repeated across the tile edges so the pattern tiles seamlessly. */
function wrap(svg, x, y, r, draw) {
  for (const dx of [-W, 0, W])
    for (const dy of [-H, 0, H]) {
      const X = x + dx;
      const Y = y + dy;
      if (X + r < 0 || X - r > W || Y + r < 0 || Y - r > H) continue;
      svg.push(draw(X, Y));
    }
}

/** A lobed oak leaf outline (unit size, pointing up). */
function oakLeaf(rand, lobes = 7) {
  const pts = [];
  const n = 64;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    const lobe = 1 + 0.28 * Math.sin(t * lobes) + 0.05 * (rand() - 0.5);
    const rx = 0.42 * lobe;
    const ry = 1 * (0.85 + 0.15 * Math.cos(t));
    pts.push([Math.sin(t) * rx, -Math.cos(t) * ry]);
  }
  return 'M' + pts.map(([x, y]) => `${f(x * 10)} ${f(y * 10)}`).join('L') + 'Z';
}

/** A plain pointed leaf (bottomland). */
const broadLeaf = 'M0 -10C5 -5 5 4 0 10C-5 4 -5 -5 0 -10Z';

function leaf(svg, rand, x, y, size, color, path) {
  const rot = Math.round(rand() * 360);
  const s = size / 10;
  wrap(svg, x, y, size * 1.2, (X, Y) => `<path transform="translate(${f(X)} ${f(Y)}) rotate(${rot}) scale(${f(s)})" d="${path}" fill="${color}"/>` + `<path transform="translate(${f(X)} ${f(Y)}) rotate(${rot}) scale(${f(s)})" d="M0 -9V10" stroke="rgba(0,0,0,.35)" stroke-width="${f(0.9 / s)}" fill="none"/>`);
}

function branch(svg, rand, x, y, len, angle, width, color) {
  const pts = [[x, y]];
  let a = angle;
  let cx = x;
  let cy = y;
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    a += (rand() - 0.5) * 0.5;
    cx += (Math.cos(a) * len) / steps;
    cy += (Math.sin(a) * len) / steps;
    pts.push([cx, cy]);
  }
  const d = 'M' + pts.map(([px, py]) => `${f(px)} ${f(py)}`).join('L');
  const r = len + 10;
  wrap(svg, x, y, r, (X, Y) => `<path transform="translate(${f(X - x)} ${f(Y - y)})" d="${d}" stroke="${color}" stroke-width="${f(width)}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`);
  return pts;
}

function timber() {
  const rand = rng(1907);
  const svg = [];
  svg.push(`<rect width="${W}" height="${H}" fill="#3b342b"/>`);
  // Soft background mottling
  for (let i = 0; i < 26; i++) {
    const x = rand() * W, y = rand() * H, r = 30 + rand() * 60;
    const c = ['#4a4236', '#2f2a23', '#554b3d', '#3f3a30'][i % 4];
    wrap(svg, x, y, r * 1.4, (X, Y) => `<ellipse cx="${f(X)}" cy="${f(Y)}" rx="${f(r * 1.3)}" ry="${f(r)}" fill="${c}" opacity=".7"/>`);
  }
  // Hardwood trunks: full-height, with irregular edges and vertical bark furrows
  const trunks = [
    { x: 70, w: 64, c: '#6d6152' },
    { x: 250, w: 92, c: '#7a6d5c' },
    { x: 400, w: 46, c: '#5f5546' },
  ];
  for (const t of trunks) {
    const left = [];
    const right = [];
    for (let y = 0; y <= H; y += 24) {
      left.push([t.x - t.w / 2 + (rand() - 0.5) * 6, y]);
      right.push([t.x + t.w / 2 + (rand() - 0.5) * 6, y]);
    }
    // Make the trunk edge meet itself at the tile seam
    left[left.length - 1][0] = left[0][0];
    right[right.length - 1][0] = right[0][0];
    // Extend past the tile edge so there's no gap at the seam
    left[0][1] = -2;
    left[left.length - 1][1] = H + 2;
    right[0][1] = -2;
    right[right.length - 1][1] = H + 2;
    const d = 'M' + left.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'L' + right.reverse().map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
    svg.push(`<path d="${d}" fill="${t.c}"/>`);
    // Shade one side
    svg.push(`<rect x="${f(t.x + t.w * 0.12)}" y="0" width="${f(t.w * 0.38)}" height="${H}" fill="#000" opacity=".16"/>`);
    // Bark furrows
    for (let k = 0; k < Math.round(t.w / 6); k++) {
      const bx = t.x - t.w / 2 + 4 + rand() * (t.w - 8);
      let y = rand() * H;
      const len = 40 + rand() * 120;
      const pts = [];
      for (let s = 0; s <= 6; s++) pts.push([bx + (rand() - 0.5) * 4, y + (len * s) / 6]);
      const dd = 'M' + pts.map(([x, yy]) => `${f(x)} ${f(yy)}`).join('L');
      const col = rand() < 0.6 ? '#3a3229' : '#9a8d78';
      wrap(svg, bx, y + len / 2, len, (X, Y) => `<path transform="translate(${f(X - bx)} ${f(Y - y - len / 2)})" d="${dd}" stroke="${col}" stroke-width="${f(1 + rand() * 2.2)}" fill="none" stroke-linecap="round" opacity=".85"/>`);
    }
  }
  // Branches and twigs across the trunks
  for (let i = 0; i < 9; i++) {
    const x = rand() * W, y = rand() * H;
    const a = (rand() < 0.5 ? -1 : 1) * (0.3 + rand() * 0.9) + (rand() < 0.5 ? Math.PI : 0);
    const pts = branch(svg, rand, x, y, 90 + rand() * 110, a, 4 + rand() * 4, rand() < 0.5 ? '#4b4033' : '#6a5d4b');
    for (let j = 1; j < pts.length - 1; j += 2) branch(svg, rand, pts[j][0], pts[j][1], 30 + rand() * 40, a + (rand() - 0.5) * 1.6, 1.6 + rand() * 1.4, '#5a4d3d');
  }
  // Fall oak leaves: tan, rust, brown, a little faded green
  const leafColors = ['#8c6f4a', '#a0703f', '#6e4f33', '#b38b5a', '#7b5a3a', '#6b6a45'];
  for (let i = 0; i < 70; i++) {
    const path = oakLeaf(rand, 5 + Math.floor(rand() * 3) * 2);
    leaf(svg, rand, rand() * W, rand() * H, 12 + rand() * 16, leafColors[i % leafColors.length], path);
  }
  return svg;
}

function bottomland() {
  const rand = rng(4242);
  const svg = [];
  svg.push(`<rect width="${W}" height="${H}" fill="#38392a"/>`);
  for (let i = 0; i < 30; i++) {
    const x = rand() * W, y = rand() * H, r = 30 + rand() * 60;
    const c = ['#454631', '#2d2e22', '#4f4a34', '#3c4230'][i % 4];
    wrap(svg, x, y, r * 1.4, (X, Y) => `<ellipse cx="${f(X)}" cy="${f(Y)}" rx="${f(r * 1.3)}" ry="${f(r)}" fill="${c}" opacity=".75"/>`);
  }
  // Thin saplings
  for (let i = 0; i < 5; i++) {
    const x = rand() * W;
    const w = 8 + rand() * 10;
    svg.push(`<rect x="${f(x)}" y="0" width="${f(w)}" height="${H}" fill="${['#5c5444', '#6b604c', '#4d4638'][i % 3]}"/>`);
    if (x + w > W) svg.push(`<rect x="${f(x - W)}" y="0" width="${f(w)}" height="${H}" fill="#5c5444"/>`);
  }
  // Branches
  for (let i = 0; i < 8; i++) {
    const x = rand() * W, y = rand() * H;
    const a = rand() * Math.PI * 2;
    branch(svg, rand, x, y, 70 + rand() * 90, a, 2.5 + rand() * 3, rand() < 0.5 ? '#4a4030' : '#625642');
  }
  // Grass blades and weeds
  const grass = ['#6a7340', '#56602f', '#7d7a49', '#8a7d52', '#4b5228'];
  for (let i = 0; i < 160; i++) {
    const x = rand() * W, y = rand() * H;
    const len = 30 + rand() * 60;
    const lean = (rand() - 0.5) * 40;
    const d = `M0 0Q${f(lean * 0.3)} ${f(-len * 0.55)} ${f(lean)} ${f(-len)}`;
    const col = grass[i % grass.length];
    const sw = 1.5 + rand() * 2.5;
    wrap(svg, x, y - len / 2, len, (X, Y) => `<path transform="translate(${f(X)} ${f(Y + len / 2)})" d="${d}" stroke="${col}" stroke-width="${f(sw)}" fill="none" stroke-linecap="round"/>`);
  }
  // Leaves: spring greens with last fall's browns
  const leafColors = ['#5f6b36', '#73803f', '#4c5a2b', '#7d6a45', '#8c7a4f', '#566234'];
  for (let i = 0; i < 80; i++) {
    const usesOak = rand() < 0.3;
    leaf(svg, rand, rand() * W, rand() * H, 10 + rand() * 14, leafColors[i % leafColors.length], usesOak ? oakLeaf(rand, 7) : broadLeaf);
  }
  return svg;
}

mkdirSync('src/assets', { recursive: true });
for (const [name, parts] of [
  ['camo-timber', timber()],
  ['camo-bottomland', bottomland()],
]) {
  const out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join('')}</svg>`;
  writeFileSync(`src/assets/${name}.svg`, out);
  console.log(name, (out.length / 1024).toFixed(1) + ' KB');
}
