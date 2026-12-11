// v1.12.0: the three badge chips of the profile card.
// They are drawn here in plain JavaScript at 64 px, and each file is a few
// kilobytes, so the repository keeps readable text instead of a binary blob and
// every picture stays well under the 40 KB widget limit.
// A missing file is written on the first load, the same way assets.js writes its
// pictures.

import fs from 'node:fs';
import path from 'node:path';
import { ASSET_DIR, encodePNG } from './assets.js';

export const BADGE_FILES = {
  badge1: path.join(ASSET_DIR, 'badge1.png'),
  badge2: path.join(ASSET_DIR, 'badge2.png'),
  badge3: path.join(ASSET_DIR, 'badge3.png'),
};

// The shape of each place on the card: ring, chevron, diamond.
export const BADGE_SHAPES = { badge1: 'ring', badge2: 'chevron', badge3: 'diamond' };

export const BADGE_SIZE = 64;
export const BADGE_MAX_BYTES = 40 * 1024;

const clamp = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);

function distance(x, y, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : clamp(((x - ax) * dx + (y - ay) * dy) / length);
  return Math.hypot(ax + t * dx - x, ay + t * dy - y);
}

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// One small badge: an ink disc with a soft gold rim and one gold mark.
export function renderBadge(size = BADGE_SIZE, shape = 'ring') {
  const data = new Float32Array(size * size * 3);
  const add = (x, y, color, amount) => {
    if (x < 0 || y < 0 || x >= size || y >= size || amount <= 0) return;
    const index = (y * size + x) * 3;
    data[index] += color[0] * amount;
    data[index + 1] += color[1] * amount;
    data[index + 2] += color[2] * amount;
  };

  const rnd = random(shape === 'ring' ? 91 : shape === 'chevron' ? 92 : 93);
  const GOLD = [1.0, 0.78, 0.36];
  const CREAM = [1.0, 0.95, 0.84];
  const centre = size / 2;
  const radius = centre - 1.5;

  // the disc and its rim
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - centre, y + 0.5 - centre) - radius;
      if (d > 2.5) continue;
      const cover = clamp((1.6 - d) / 1.6);
      add(x, y, [0.06, 0.05, 0.05], cover);
      const rim = Math.exp(-((d / 1.3) ** 2));
      add(x, y, CREAM, rim * 0.7);
      add(x, y, GOLD, rim * 0.55);
    }
  }

  // one gold stroke, used by all three marks
  const stroke = (ax, ay, bx, by, half) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = distance(x + 0.5, y + 0.5, ax, ay, bx, by);
        const cover = clamp((half - d) / 1.4);
        if (cover <= 0) continue;
        add(x, y, GOLD, cover * 0.95);
        add(x, y, CREAM, cover * 0.25);
      }
    }
  };

  if (shape === 'ring') {
    const r = size * 0.2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.abs(Math.hypot(x + 0.5 - centre, y + 0.5 - centre) - r);
        const cover = clamp((1.2 - d) / 1.2);
        if (cover <= 0) continue;
        add(x, y, GOLD, cover * 0.95);
        add(x, y, CREAM, cover * 0.22);
      }
    }
  } else if (shape === 'chevron') {
    stroke(centre - size * 0.22, centre + size * 0.16, centre, centre - size * 0.13, size * 0.055);
    stroke(centre, centre - size * 0.13, centre + size * 0.22, centre + size * 0.16, size * 0.055);
  } else {
    const arm = size * 0.2;
    stroke(centre, centre - arm, centre + arm, centre, 1.1);
    stroke(centre + arm, centre, centre, centre + arm, 1.1);
    stroke(centre, centre + arm, centre - arm, centre, 1.1);
    stroke(centre - arm, centre, centre, centre - arm, 1.1);
  }

  // grain, then the bytes
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (Math.hypot(x + 0.5 - centre, y + 0.5 - centre) > radius + 2) continue;
      const index = (y * size + x) * 3;
      const grain = (rnd() - 0.5) * 0.01;
      data[index] = clamp(data[index] + grain);
      data[index + 1] = clamp(data[index + 1] + grain);
      data[index + 2] = clamp(data[index + 2] + grain);
    }
  }

  const rgb = Buffer.alloc(size * size * 3);
  for (let i = 0; i < data.length; i++) rgb[i] = Math.round(clamp(data[i]) * 255);
  return encodePNG(size, size, rgb);
}

// Write the chips when they are missing. `force` rebuilds them.
export function ensureBadgeFiles({ force = false } = {}) {
  fs.mkdirSync(ASSET_DIR, { recursive: true });
  const written = [];
  for (const [key, file] of Object.entries(BADGE_FILES)) {
    if (!force && fs.existsSync(file)) continue;
    fs.writeFileSync(file, renderBadge(BADGE_SIZE, BADGE_SHAPES[key]));
    written.push(file);
  }
  return written;
}

// The panels ask for a chip by name, so a fresh checkout has its pictures.
ensureBadgeFiles();
