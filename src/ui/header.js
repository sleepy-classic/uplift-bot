// v1.25.0: the one header picture of the bot. Gold glass on ink, 1200 x 300,
// drawn once by the same code as the other pictures, then kept in the repo.
// No sign and no letter: the material carries the look.

import fs from 'node:fs';
import { HEADER_FILE, canvas, clamp, distance, random } from './assets.js';

// Point in polygon, for the faces of the slab.
function inside(px, py, poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

// One face: every pixel inside takes the colour that `tone` gives for (u, v).
function face(c, poly, tone) {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)));
  const x1 = Math.min(c.width - 1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(c.height - 1, Math.ceil(Math.max(...ys)));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!inside(x + 0.5, y + 0.5, poly)) continue;
      const paint = tone((x - x0) / Math.max(1, x1 - x0), (y - y0) / Math.max(1, y1 - y0));
      if (paint) c.add(x, y, paint.colour, paint.amount);
    }
  }
}

// A gold rim along one edge: a thin line and a soft halo.
function rim(c, a, b, strength = 1, halo = 5) {
  const GOLD = [1.0, 0.86, 0.62];
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - halo * 2));
  const x1 = Math.min(c.width - 1, Math.ceil(Math.max(a[0], b[0]) + halo * 2));
  const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - halo * 2));
  const y1 = Math.min(c.height - 1, Math.ceil(Math.max(a[1], b[1]) + halo * 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = distance(x + 0.5, y + 0.5, a[0], a[1], b[0], b[1]);
      c.add(x, y, [1.0, 0.97, 0.9], Math.exp(-((d / 1.4) ** 2)) * 0.7 * strength);
      c.add(x, y, GOLD, Math.exp(-((d / 1.4) ** 2)) * 0.55 * strength + Math.exp(-((d / halo) ** 2)) * 0.2 * strength);
    }
  }
}

export function renderHeader(width = 1200, height = 300) {
  const c = canvas(width, height);
  const rnd = random(2520);
  const GOLD = [1.0, 0.84, 0.58];
  const W = (u) => width * u;
  const H = (v) => height * v;

  // ink, with a warm halo behind the slab
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx = (x / width - 0.55) / 0.5;
      const gy = (y / height - 0.6) / 0.75;
      c.add(x, y, [0.042, 0.042, 0.048], 1);
      c.add(x, y, GOLD, Math.exp(-(gx * gx + gy * gy)) * 0.14);
    }
  }

  // a smaller slab behind: it gives the picture its depth
  const back = [[W(0.3), H(0.24)], [W(0.78), H(0.14)], [W(0.92), H(0.4)], [W(0.46), H(0.52)]];
  face(c, back, (u, v) => ({ colour: [0.6, 0.55, 0.46], amount: 0.05 + 0.07 * (1 - v) }));
  for (let i = 0; i < back.length; i++) rim(c, back[i], back[(i + 1) % back.length], 0.28, 3.5);

  // the front slab: top face, side face, then the glass front
  const front = [[W(0.1), H(0.5)], [W(0.68), H(0.36)], [W(0.86), H(0.78)], [W(0.24), H(0.94)]];
  const top = [[W(0.1), H(0.5)], [W(0.68), H(0.36)], [W(0.74), H(0.2)], [W(0.17), H(0.32)]];
  const side = [[W(0.68), H(0.36)], [W(0.74), H(0.2)], [W(0.93), H(0.62)], [W(0.86), H(0.78)]];

  // the reflection goes under the slab
  face(c, front.map(([x, y]) => [x, Math.min(height - 1, H(1.02) - (y - H(0.5)) * 0.55)]), (u, v) => ({
    colour: GOLD,
    amount: 0.13 * (1 - v) * (1 - v),
  }));
  face(c, top, (u, v) => ({ colour: [1.0, 0.97, 0.9], amount: 0.16 + 0.1 * (1 - v) }));
  face(c, side, (u, v) => ({ colour: [0.34, 0.3, 0.26], amount: 0.3 + 0.16 * (1 - v) }));
  face(c, front, (u, v) => ({ colour: [0.5, 0.48, 0.46], amount: 0.1 + (1 - v) * 0.2 }));
  // one long specular streak across the glass
  face(c, [[W(0.18), H(0.9)], [W(0.42), H(0.42)], [W(0.5), H(0.42)], [W(0.26), H(0.9)]], (u, v) => ({
    colour: [1.0, 0.97, 0.9],
    amount: 0.1 * (1 - v),
  }));

  // the gold rim: front edges bright, back edges softer
  rim(c, front[0], front[1], 1);
  rim(c, front[1], front[2], 0.85);
  rim(c, front[2], front[3], 0.75);
  rim(c, front[3], front[0], 0.7);
  rim(c, top[2], top[3], 0.5, 4);
  rim(c, side[1], side[2], 0.6, 4);
  rim(c, side[2], side[3], 0.45, 4);

  // a few sparks on the glass
  for (let i = 0; i < 14; i++) {
    c.add(Math.floor(W(0.12) + rnd() * W(0.78)), Math.floor(H(0.2) + rnd() * H(0.6)), [1.0, 0.97, 0.9], 0.16 + rnd() * 0.24);
  }

  // a light vignette, and no grain: the file stays small
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const cx = x / width - 0.5;
      const cy = y / height - 0.5;
      const shade = 1 - 0.4 * clamp(cx * cx + cy * cy);
      c.data[i] *= shade;
      c.data[i + 1] *= shade;
      c.data[i + 2] *= shade;
    }
  }
  return c.toPNG(0, 6);
}

// Writes the header once, when the repo copy is missing.
export function ensureHeader({ force = false } = {}) {
  if (force || !fs.existsSync(HEADER_FILE)) {
    fs.mkdirSync(new URL('../../docs/assets', import.meta.url), { recursive: true });
    fs.writeFileSync(HEADER_FILE, renderHeader());
    return HEADER_FILE;
  }
  return null;
}
