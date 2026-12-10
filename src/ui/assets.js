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

// 8-bit RGB, one filter byte (0) per row.
export function encodePNG(width, height, rgb) {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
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

const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function distance(x, y, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : clamp(((x - ax) * dx + (y - ay) * dy) / len);
  const px = ax + t * dx - x;
  const py = ay + t * dy - y;
  return Math.sqrt(px * px + py * py);
}

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// One picture is a float buffer while it is drawn, then written to RGB bytes.
function canvas(width, height) {
  const data = new Float32Array(width * height * 3);
  const add = (x, y, [r, g, b], amount) => {
    if (x < 0 || y < 0 || x >= width || y >= height || amount <= 0) return;
    const i = (y * width + x) * 3;
    data[i] += r * amount;
    data[i + 1] += g * amount;
    data[i + 2] += b * amount;
  };
  const toPNG = () => {
    const out = Buffer.alloc(width * height * 3);
    for (let i = 0; i < data.length; i++) out[i] = Math.round(clamp(data[i]) * 255);
    return encodePNG(width, height, out);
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
  return written;
}
