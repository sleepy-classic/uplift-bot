// The two pictures of the server: the banner that sits in the top cards and
// the guild icon. They are drawn here, in plain JavaScript, so the repository
// keeps readable text instead of a binary blob. `ensureAssets()` writes
// docs/assets/banner.png and docs/assets/icon.png when they are missing.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const ASSET_DIR = fileURLToPath(new URL('../../docs/assets', import.meta.url));
export const BANNER_FILE = path.join(ASSET_DIR, 'banner.png');
export const ICON_FILE = path.join(ASSET_DIR, 'icon.png');
export const SUPPORT_FILE = path.join(ASSET_DIR, 'support.png');
export const COMMANDS_FILE = path.join(ASSET_DIR, 'commands.png');
export const SITES_FILE = path.join(ASSET_DIR, 'sites.png');
export const PROFILE_FILE = path.join(ASSET_DIR, 'profile.png');
// v1.26.0: the one header picture, 1200 x 300, gold glass on ink.
export const HEADER_FILE = path.join(ASSET_DIR, 'header.png');

// ------------------------------------------------------------------ PNG out

const TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([head, body, tail]);
}

// 8-bit RGB. `filter` 0 stores each row raw, 2 stores the difference to the row
// above, which keeps a smooth picture small.
export function encodePNG(width, height, rgb, filter = 0) {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const at = y * (stride + 1);
    raw[at] = filter;
    for (let x = 0; x < stride; x++) {
      const value = rgb[y * stride + x];
      raw[at + 1 + x] = filter === 2 && y > 0 ? (value - rgb[(y - 1) * stride + x] + 256) & 0xff : value;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------- small helpers

export const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function distance(x, y, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : clamp(((x - ax) * dx + (y - ay) * dy) / len);
  const px = ax + t * dx - x;
  const py = ay + t * dy - y;
  return Math.sqrt(px * px + py * py);
}

export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// One picture is a float buffer while it is drawn, then written to RGB bytes.
export function canvas(width, height) {
  const data = new Float32Array(width * height * 3);
  const add = (x, y, [r, g, b], amount) => {
    if (x < 0 || y < 0 || x >= width || y >= height || amount <= 0) return;
    const i = (y * width + x) * 3;
    data[i] += r * amount;
    data[i + 1] += g * amount;
    data[i + 2] += b * amount;
  };
  // `step` rounds the colours, which keeps a smooth picture small. Default 1 keeps
  // every value, as the older pictures do.
  const toPNG = (filter = 0, step = 1) => {
    const out = Buffer.alloc(width * height * 3);
    for (let i = 0; i < data.length; i++) {
      const value = Math.round(clamp(data[i]) * 255);
      out[i] = step > 1 ? Math.min(255, Math.round(value / step) * step) : value;
    }
    return encodePNG(width, height, out, filter);
  };
  return { width, height, data, add, toPNG };
}

// ------------------------------------------------------------- the banner

// Ink black, a gold aurora and the wireframe sail of the site.
export function renderBanner(width = 1200, height = 675) {
  const c = canvas(width, height);
  const rnd = random(1580);
  const GOLD = [1.0, 0.78, 0.36];
  const CREAM = [1.0, 0.96, 0.84];

  // 1. the ink, with a low bloom in the lower left
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx = (x / width - 0.16) / 0.6;
      const gy = (y / height - 0.92) / 0.5;
      const bloom = Math.exp(-(gx * gx + gy * gy)) * 0.1;
      c.add(x, y, [0.05, 0.05, 0.06], 1);
      c.add(x, y, GOLD, bloom);
    }
  }

  // 2. the aurora: a wide halo, a bright crest, and a haze below it
  const crest = (u) => 0.9 - 0.17 * u * u - 0.022 * Math.sin(u * 9.1);
  const halo = 0.05 * height;
  const core = 0.008 * height;
  const haze = 0.16 * height;
  for (let x = 0; x < width; x++) {
    const u = x / width;
    const line = crest(u) * height;
    const reach = 0.55 - 0.35 * u;
    const top = Math.max(0, Math.floor(line - halo * 3));
    const bottom = Math.min(height - 1, Math.floor(line + haze * 2.5));
    for (let y = top; y <= bottom; y++) {
      const d = y - line;
      const wide = Math.exp(-((d / halo) ** 2)) * 0.5 * (1 - 0.45 * u);
      const thin = Math.exp(-((d / core) ** 2)) * 0.95 * (1 - 0.3 * u);
      const below = d > 0 ? Math.exp(-((d / haze) ** 2)) * 0.12 * (1 - u * 0.5) : 0;
      c.add(x, y, GOLD, wide * reach + below);
      c.add(x, y, CREAM, thin);
    }
  }

  // 3. the wireframe sail
  const apex = [0.365 * width, 0.055 * height];
  const left = [0.125 * width, 0.715 * height];
  const right = [0.44 * width, 0.7 * height];
  const foot = [0.285 * width, 0.72 * height];
  const spar = (t) => [left[0] + (right[0] - left[0]) * t, left[1] + (right[1] - left[1]) * t];
  const lines = [
    [apex, left],
    [apex, right],
    [left, right],
    [apex, foot],
    [left, spar(0.42)],
    [spar(0.42), spar(0.42).map((v, i) => v + (apex[i] - v) * 0.55)],
    [spar(0.72), spar(0.72).map((v, i) => v + (apex[i] - v) * 0.28)],
  ];
  const LINE = [0.86, 0.72, 0.44];
  for (const [a, b] of lines) {
    const x0 = Math.floor(Math.min(a[0], b[0]) - 6);
    const x1 = Math.ceil(Math.max(a[0], b[0]) + 6);
    const y0 = Math.floor(Math.min(a[1], b[1]) - 6);
    const y1 = Math.ceil(Math.max(a[1], b[1]) + 6);
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
        const d = distance(x + 0.5, y + 0.5, a[0], a[1], b[0], b[1]);
        c.add(x, y, LINE, Math.exp(-((d / 1.1) ** 2)) * 0.55 + Math.exp(-((d / 5) ** 2)) * 0.1);
      }
    }
  }

  // 4. the small diamond that marks the point of the sail
  const dx = 0.405 * width;
  const dy = 0.305 * height;
  const r = 0.011 * width;
  for (let y = Math.floor(dy - r - 4); y <= dy + r + 4; y++) {
    for (let x = Math.floor(dx - r - 4); x <= dx + r + 4; x++) {
      const d = Math.abs(x - dx) + Math.abs(y - dy);
      const edge = Math.abs(d - r);
      c.add(x, y, [0.95, 0.82, 0.5], Math.exp(-((edge / 1.4) ** 2)) * 0.8);
    }
  }

  // 5. a few soft sparks, then grain and vignette
  for (let i = 0; i < 22; i++) {
    const x = rnd() * width;
    const y = rnd() * height * 0.75;
    const size = 1 + rnd() * 2.2;
    const amount = 0.25 + rnd() * 0.5;
    for (let yy = Math.floor(y - size * 2); yy <= y + size * 2; yy++) {
      for (let xx = Math.floor(x - size * 2); xx <= x + size * 2; xx++) {
        const d = Math.hypot(xx - x, yy - y);
        c.add(xx, yy, CREAM, Math.exp(-((d / size) ** 2)) * amount);
      }
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const cx = x / width - 0.5;
      const cy = y / height - 0.5;
      const vignette = 1 - 0.55 * clamp((cx * cx + cy * cy) * 1.9);
      const grain = (rnd() - 0.5) * 0.012;
      c.data[i] = (c.data[i] + grain) * vignette;
      c.data[i + 1] = (c.data[i + 1] + grain) * vignette;
      c.data[i + 2] = (c.data[i + 2] + grain) * vignette;
    }
  }
  return c.toPNG();
}

// ------------------------------------------------------------- the icon

// A gold chevron on ink. Square, so Discord can use it as the guild icon.
export function renderIcon(size = 512) {
  const c = canvas(size, size);
  const u = size / 512;
  const rnd = random(7);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x - size * 0.5) / (size * 0.42);
      const gy = (y - size * 0.52) / (size * 0.42);
      const bloom = Math.exp(-(gx * gx + gy * gy));
      c.add(x, y, [0.09, 0.085, 0.08], 1);
      c.add(x, y, [1.0, 0.76, 0.34], bloom * 0.16);
    }
  }

  // The chevron: two strokes, brighter at the top.
  const a = [168 * u, 330 * u];
  const b = [256 * u, 196 * u];
  const d = [344 * u, 330 * u];
  const half = 23 * u;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const dist = Math.min(
        distance(px, py, a[0], a[1], b[0], b[1]),
        distance(px, py, b[0], b[1], d[0], d[1]),
      );
      const cover = clamp((half - dist) / (1.5 * u));
      if (cover <= 0) continue;
      const mix = clamp((py - 180 * u) / (170 * u));
      const colour = [
        0.98 - 0.3 * mix,
        0.89 - 0.36 * mix,
        0.65 - 0.46 * mix,
      ];
      c.add(x, y, colour, cover);
      c.add(x, y, [1.0, 0.85, 0.55], Math.exp(-(((dist - half) / (6 * u)) ** 2)) * 0.18 * cover);
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 3;
      const grain = (rnd() - 0.5) * 0.01;
      c.data[i] = clamp(c.data[i] + grain);
      c.data[i + 1] = clamp(c.data[i + 1] + grain);
      c.data[i + 2] = clamp(c.data[i + 2] + grain);
    }
  }
  return c.toPNG();
}

// ------------------------------------------------------------- glass shapes

// Rounded box: distance to the rounded border, in pixels.
function boxDistance(x, y, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(x - cx) - (halfW - radius);
  const dy = Math.abs(y - cy) - (halfH - radius);
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - radius;
}

// A slab of liquid glass: a warm rim, a faint inner light and a soft shadow.
function glass(c, cx, cy, halfW, halfH, radius, { rim = 1, glow = 0.22, shade = 0.06 } = {}) {
  const GOLD = [1.0, 0.8, 0.42];
  const CREAM = [1.0, 0.94, 0.8];
  const x0 = Math.floor(cx - halfW - 10);
  const x1 = Math.ceil(cx + halfW + 10);
  const y0 = Math.floor(cy - halfH - 10);
  const y1 = Math.ceil(cy + halfH + 10);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = boxDistance(x + 0.5, y + 0.5, cx, cy, halfW, halfH, radius);
      if (d > 12) continue;
      const line = Math.exp(-((d / 1.6) ** 2)) * rim;
      const halo = Math.exp(-((d / 9) ** 2)) * glow * 0.5;
      c.add(x, y, CREAM, line * 0.7);
      c.add(x, y, GOLD, line * 0.5 + halo);
      if (d < 0) {
        // inside: liquid glass, lighter at the top, darker at the bottom
        const lift = clamp(1 - (y + 0.5 - (cy - halfH)) / (halfH * 2));
        c.add(x, y, [0.62, 0.6, 0.56], shade * (0.35 + lift * 1.25));
        c.add(x, y, [0.3, 0.3, 0.32], shade * 0.4);
      } else {
        c.add(x, y, [0.02, 0.02, 0.02], 0.04);
      }
    }
  }
}

function inkBase(c, seed = 44) {
  const rnd = random(seed);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const gx = (x / c.width - 0.5) / 0.62;
      const gy = (y / c.height - 0.5) / 0.62;
      const bloom = Math.exp(-(gx * gx + gy * gy)) * 0.05;
      const grain = (rnd() - 0.5) * 0.01;
      c.add(x, y, [0.05, 0.05, 0.055], 1 + grain);
      c.add(x, y, [1.0, 0.78, 0.36], bloom);
    }
  }
}

function sparks(c, seed, count = 26) {
  const rnd = random(seed);
  for (let i = 0; i < count; i++) {
    const x = rnd() * c.width;
    const y = rnd() * c.height;
    const size = 1 + rnd() * 2;
    const amount = 0.2 + rnd() * 0.45;
    c.add(Math.floor(x), Math.floor(y), [1.0, 0.95, 0.82], amount);
    if (size > 2.4) c.add(Math.floor(x) + 1, Math.floor(y), [1.0, 0.95, 0.82], amount * 0.5);
  }
}

// The support picture: a glass speech bubble with a gold rim.
export function renderSupport(width = 1200, height = 675) {
  const c = canvas(width, height);
  inkBase(c, 51);
  const cx = width * 0.42;
  const cy = height * 0.5;
  const a = width * 0.21;
  const b = height * 0.24;
  const GOLD = [1.0, 0.8, 0.42];
  const CREAM = [1.0, 0.95, 0.84];
  for (let y = Math.floor(cy - b - 14); y <= Math.ceil(cy + b + 14); y++) {
    for (let x = Math.floor(cx - a - 14); x <= Math.ceil(cx + a + 14); x++) {
      const nx = (x + 0.5 - cx) / a;
      const ny = (y + 0.5 - cy) / b;
      const d = (Math.sqrt(nx * nx + ny * ny) - 1) * Math.min(a, b);
      if (d > 12) continue;
      const line = Math.exp(-((d / 1.8) ** 2));
      c.add(x, y, CREAM, line * 0.75);
      c.add(x, y, GOLD, line * 0.45 + Math.exp(-((d / 10) ** 2)) * 0.16);
      if (d < 0) {
        const lift = clamp(1 - (y + 0.5 - (cy - b)) / (b * 2));
        c.add(x, y, [0.6, 0.58, 0.55], 0.11 * (0.3 + lift * 1.4));
        c.add(x, y, [0.25, 0.25, 0.27], 0.05);
      }
    }
  }
  // the tail of the bubble
  const tail = [
    [cx - a * 0.56, cy + b * 0.8],
    [cx - a * 0.66, cy + b * 1.08],
    [cx - a * 0.3, cy + b * 0.93],
  ];
  for (let i = 0; i < 3; i++) {
    const p = tail[i];
    const q = tail[(i + 1) % 3];
    const steps = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]));
    for (let s = 0; s <= steps; s++) {
      const x = p[0] + ((q[0] - p[0]) * s) / steps;
      const y = p[1] + ((q[1] - p[1]) * s) / steps;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const d = Math.hypot(dx, dy);
          if (d > 2.1) continue;
          c.add(Math.round(x) + dx, Math.round(y) + dy, CREAM, Math.exp(-((d / 1.4) ** 2)) * 0.6);
          c.add(Math.round(x) + dx, Math.round(y) + dy, GOLD, Math.exp(-((d / 2) ** 2)) * 0.2);
        }
      }
    }
  }
  sparks(c, 52);
  return c.toPNG();
}

// The commands picture: a glass panel with three gold bars.
export function renderCommands(width = 1200, height = 675) {
  const c = canvas(width, height);
  inkBase(c, 61);
  const cx = width * 0.5;
  const cy = height * 0.48;
  const halfW = width * 0.25;
  const halfH = height * 0.34;
  glass(c, cx, cy, halfW, halfH, 8, { rim: 0.95, glow: 0.22, shade: 0.085 });
  const GOLD = [1.0, 0.83, 0.46];
  const bars = [
    [0.34, 0.9],
    [0.47, 0.74],
    [0.6, 0.58],
  ];
  for (const [fy, ratio] of bars) {
    const y = cy - halfH + halfH * 2 * (fy - 0.2);
    const x0 = cx - halfW + 34;
    const x1 = x0 + (halfW * 2 - 70) * ratio;
    for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
      for (let dy = -4; dy <= 8; dy++) {
        const round = Math.min(1, (x - x0) / 10, (x1 - x) / 10);
        const light = Math.exp(-(((dy - 1) / 3.2) ** 2)) * 0.85 * round;
        c.add(x, Math.round(y) + dy, GOLD, light);
        c.add(x, Math.round(y) + dy, [1, 0.96, 0.84], light * 0.3);
        if (dy > 4) c.add(x, Math.round(y) + dy, [0.12, 0.09, 0.05], 0.35 * round);
      }
    }
  }
  sparks(c, 62);
  return c.toPNG();
}

// The show-your-site picture: three glass windows in a row.
export function renderSites(width = 1200, height = 675) {
  const c = canvas(width, height);
  inkBase(c, 71);
  const w = width * 0.24;
  const h = height * 0.3;
  glass(c, width * 0.6, height * 0.44, w, h, 8, { rim: 0.8, glow: 0.18, shade: 0.05 });
  glass(c, width * 0.5, height * 0.5, w, h, 8, { rim: 0.95, glow: 0.22, shade: 0.06 });
  glass(c, width * 0.4, height * 0.56, w, h, 8, { rim: 1, glow: 0.26, shade: 0.07 });
  // three window dots on the front pane
  const GOLD = [1.0, 0.82, 0.45];
  for (let i = 0; i < 3; i++) {
    const x = width * 0.4 - w + 14 + i * 14;
    const y = height * 0.56 - h + 14;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy > 5) continue;
        c.add(Math.round(x) + dx, Math.round(y) + dy, GOLD, 0.5);
      }
    }
  }
  sparks(c, 72);
  return c.toPNG();
}

// The profile picture: a glass card with a gold ring for the avatar.
export function renderProfile(width = 1200, height = 675) {
  const c = canvas(width, height);
  inkBase(c, 81);
  const halfW = width * 0.19;
  const halfH = height * 0.32;
  const cx = width * 0.5;
  const cy = height * 0.5;
  glass(c, cx, cy, halfW, halfH, 10, { rim: 0.9, glow: 0.2, shade: 0.06 });
  // the ring
  const r = height * 0.17;
  const ringY = cy - halfH * 0.32;
  const GOLD = [1.0, 0.82, 0.45];
  const CREAM = [1.0, 0.95, 0.85];
  for (let y = Math.floor(ringY - r - 8); y <= Math.ceil(ringY + r + 8); y++) {
    for (let x = Math.floor(cx - r - 8); x <= Math.ceil(cx + r + 8); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - ringY) - r;
      if (d > 8) continue;
      const line = Math.exp(-((d / 1.7) ** 2));
      c.add(x, y, CREAM, line * 0.7);
      c.add(x, y, GOLD, line * 0.5 + Math.exp(-((d / 7) ** 2)) * 0.12);
    }
  }
  // two bars under the ring, the profile lines
  for (const [fy, ratio] of [[0.2, 0.62], [0.28, 0.44]]) {
    const y = Math.round(ringY + r + height * fy * 0.35);
    const len = halfW * ratio;
    for (let x = Math.floor(cx - len); x <= Math.ceil(cx + len); x++) {
      for (let dy = -2; dy <= 2; dy++) {
        c.add(x, y + dy, GOLD, Math.exp(-((Math.abs(dy) / 1.5) ** 2)) * 0.55);
      }
    }
  }
  sparks(c, 82);
  return c.toPNG();
}

// ------------------------------------------------------------- on disk

// Write the pictures when they are missing. `force` rebuilds them.
export function ensureAssets({ force = false } = {}) {
  fs.mkdirSync(ASSET_DIR, { recursive: true });
  const written = [];
  if (force || !fs.existsSync(BANNER_FILE)) {
    fs.writeFileSync(BANNER_FILE, renderBanner());
    written.push(BANNER_FILE);
  }
  if (force || !fs.existsSync(ICON_FILE)) {
    fs.writeFileSync(ICON_FILE, renderIcon());
    written.push(ICON_FILE);
  }
  if (force || !fs.existsSync(SUPPORT_FILE)) {
    fs.writeFileSync(SUPPORT_FILE, renderSupport());
    written.push(SUPPORT_FILE);
  }
  if (force || !fs.existsSync(COMMANDS_FILE)) {
    fs.writeFileSync(COMMANDS_FILE, renderCommands());
    written.push(COMMANDS_FILE);
  }
  if (force || !fs.existsSync(SITES_FILE)) {
    fs.writeFileSync(SITES_FILE, renderSites());
    written.push(SITES_FILE);
  }
  if (force || !fs.existsSync(PROFILE_FILE)) {
    fs.writeFileSync(PROFILE_FILE, renderProfile());
    written.push(PROFILE_FILE);
  }
  return written;
}
