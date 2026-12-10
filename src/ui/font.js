// A tiny 5x7 font and the square before-and-after card for /sharecard.
// The card is drawn in code, like the other pictures of the bot: no file is
// committed and no service is called. Only the letters a site name needs.

import { encodePNG } from './assets.js';
import { C } from './theme.js';

// 5 bits per row, the leftmost pixel is bit 4. Seven rows per glyph.
export const GLYPHS = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14],
  1: [4, 12, 4, 4, 4, 4, 14],
  2: [14, 17, 1, 2, 4, 8, 31],
  3: [31, 2, 4, 2, 1, 17, 14],
  4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 30, 1, 1, 17, 14],
  6: [6, 8, 16, 30, 17, 17, 14],
  7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 2, 12],
  '.': [0, 0, 0, 0, 0, 12, 12],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '>': [8, 12, 14, 15, 14, 12, 8],
  '/': [1, 1, 2, 4, 8, 16, 16],
  '?': [14, 17, 1, 2, 4, 0, 4],
  ':': [0, 12, 12, 0, 12, 12, 0],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};

export const GLYPH_W = 5;
export const GLYPH_H = 7;
export const GLYPH_GAP = 1;

export function glyphOf(char) {
  return GLYPHS[String(char ?? ' ').toUpperCase()] ?? GLYPHS['?'];
}

export function textWidth(text, scale = 1) {
  const chars = [...String(text ?? '')].length;
  if (chars === 0) return 0;
  return (chars * (GLYPH_W + GLYPH_GAP) - GLYPH_GAP) * scale;
}

// ------------------------------------------------------------------- canvas

function canvas(width, height) {
  const data = new Float32Array(width * height * 3);
  const mix = (x, y, [r, g, b], amount) => {
    if (x < 0 || y < 0 || x >= width || y >= height || amount <= 0) return;
    const index = (y * width + x) * 3;
    data[index] += r * amount;
    data[index + 1] += g * amount;
    data[index + 2] += b * amount;
  };
  const set = (x, y, [r, g, b]) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = (y * width + x) * 3;
    data[index] = r;
    data[index + 1] = g;
    data[index + 2] = b;
  };
  return { width, height, data, mix, set };
}

function rgb(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function drawText(c, text, x, y, scale, colour) {
  const ink = rgb(colour);
  let cursor = Math.round(x);
  for (const char of String(text ?? '')) {
    const rows = glyphOf(char);
    for (let row = 0; row < GLYPH_H; row += 1) {
      for (let column = 0; column < GLYPH_W; column += 1) {
        if (!(rows[row] & (1 << (GLYPH_W - 1 - column)))) continue;
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            c.set(cursor + column * scale + dx, Math.round(y) + row * scale + dy, ink);
          }
        }
      }
    }
    cursor += (GLYPH_W + GLYPH_GAP) * scale;
  }
  return cursor;
}

function rule(c, x0, x1, y, colour = C.gold, thickness = 3) {
  const ink = rgb(colour);
  for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(c.width - 1, Math.ceil(x1)); x += 1) {
    for (let dy = 0; dy < thickness; dy += 1) c.mix(x, y + dy, ink, 1);
  }
}

function toPNG(c) {
  const out = Buffer.alloc(c.width * c.height * 3);
  for (let index = 0; index < c.data.length; index += 1) {
    const value = c.data[index];
    out[index] = Math.round((value < 0 ? 0 : value > 1 ? 1 : value) * 255);
  }
  return encodePNG(c.width, c.height, out);
}

// The picture of /sharecard: ink, a gold rule, the site, the two scores.
// 1080 x 1080, the size a social post wants.
export function renderShareCard({ title = '', host = '', before = null, after = null, version = '' } = {}, size = 1080) {
  const c = canvas(size, size);
  const base = rgb(C.ink);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const cx = x / size - 0.5;
      const cy = y / size - 0.42;
      const bloom = Math.exp(-((cx * cx + cy * cy) / 0.09)) * 0.05;
      c.set(x, y, [base[0] + bloom, base[1] + bloom * 0.8, base[2] + bloom * 0.4]);
    }
  }

  const left = 78;
  const right = size - 78;

  // The wordmark and the rule under it.
  drawText(c, 'UPLIFT', left, 84, 4, C.gold);
  drawText(c, 'BEFORE / AFTER', right - textWidth('BEFORE / AFTER', 2), 96, 2, C.warm);
  rule(c, left, right, 168);

  // The site name, on two lines at most.
  const name = String(title || host || 'A site').toUpperCase().slice(0, 30);
  const scale = name.length > 18 ? 6 : 8;
  const first = name.slice(0, Math.floor((right - left) / ((GLYPH_W + GLYPH_GAP) * scale)));
  drawText(c, first, left, 250, scale, C.cream);
  const rest = name.slice(first.length).trim();
  if (rest) drawText(c, rest, left, 250 + (GLYPH_H + 3) * scale, scale, C.cream);
  if (host) {
    const hostScale = String(host).length > 34 ? 3 : 4;
    drawText(c, String(host).toUpperCase(), left, 250 + (GLYPH_H + 3) * scale + 40, hostScale, C.slate);
  }

  // The two scores: before in cream, after in gold.
  const big = size / 15;
  drawText(c, 'BEFORE', left, 590, 5, C.warm);
  drawText(c, before === null || before === undefined ? '?' : String(before), left, 660, big, C.cream);
  const arrowX = size * 0.47;
  drawText(c, '>', arrowX, 700, 10, C.warm);
  const afterX = size * 0.57;
  drawText(c, 'AFTER', afterX, 590, 5, C.warm);
  drawText(c, after === null || after === undefined ? '?' : String(after), afterX, 660, big, C.gold);

  // The rule again, then the small print.
  rule(c, left, right, 900);
  drawText(c, 'FREE SCORE IN A MINUTE', left, 936, 3, C.cream);
  drawText(
    c,
    version ? `V${version}` : 'UPLIFT',
    right - textWidth(version ? `V${version}` : 'UPLIFT', 3),
    936,
    3,
    C.gold,
  );

  return toPNG(c);
}
