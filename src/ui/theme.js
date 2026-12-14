// The one design system of the bot.
// Palette, marks, bars and text helpers live here. No command styles anything itself.
//
// Palette is taken from the Uplift site: ink, cream, gold, warm grey.
// Marks are plain unicode shapes, never emoji, so every phone draws the same thing.

import { t } from '../i18n.js';

import { VERSION as VERSION_FROM_PACKAGE } from '../version.js';

// v1.32.0: the version comes from package.json, through src/version.js.
export const VERSION = VERSION_FROM_PACKAGE;
export const FOOTER = `Uplift · v${VERSION}`;

export const C = {
  ink: 0x0b0b0c,
  cream: 0xf4f2ee,
  // v1.26.0: the site's gold glass. The page ground is ink, so the gold is light.
  gold: 0xe6d6b8,
  warm: 0x82622a,
  red: 0xb04a3f,
  green: 0x4f8a5b,
  slate: 0x6f6a63,
};

// Gold is the accent of every card. Red only for errors, green only for a pass.
export const TONE = {
  calm: C.gold,
  ok: C.green,
  error: C.red,
  quiet: C.warm,
};

// v1.31.0: text marks only. No box characters, no block bars, no emoji.
export const S = {
  mark: '◆',
  arrow: '▸',
  // An em dash is typography, not a box character.
  line: '—',
  slash: '╱',
  // A filled diamond for a full step and a hollow one for an empty step.
  on: '◆',
  off: '◇',
  tick: '✓',
  // No cross anywhere. A check that did not pass gets a hollow circle.
  cross: '○',
  dot: '·',
};

// A reply may hold more than this in theory. The bot keeps each card below it.
export const MAX_REPLY = 4000;

// v1.12.0: the glass look, in one place. Gold on ink, a soft gold rule and the
// footer with the version. A panel, a card and a fallback embed all read this.
export const GLASS = Object.freeze({
  ink: C.ink,
  gold: C.gold,
  soft: 0xd8b16a,
  accent: C.gold,
  text: C.cream,
  muted: C.warm,
  spacing: 1,
});

// The accent of a container block and of every embed.
export const ACCENT = GLASS.gold;

// Soft gold rule as text, for the cards that cannot carry a separator.
export function softRule(width = 14) {
  return divider(width);
}

// The heading of a container block: ## ◆ Profile
export function header(text) {
  return `## ${S.mark} ${String(text ?? '').trim()}`.slice(0, 100);
}

// v1.26.0: the one shape of every reply. A gold-trimmed title line, one bold
// headline, a thin rule of box characters, the content, the footer.
export function headline(text) {
  return `**${String(text ?? '').trim()}**`.slice(0, 950);
}

export function rule(width = 18) {
  return divider(width);
}

// A row of a ranked card: the place, the name, a bar and the number.
export function rankLine(place, name, value, max = 100, { mine = false, width = 8 } = {}) {
  const mark = mine ? S.arrow : place === 1 ? S.mark : S.dot;
  const label = mine ? `**${String(name)}**` : String(name);
  return `${mark} ${mono(`#${place}`.padStart(3, ' '))} ${label} ${S.dot} ${bar(value, max, width)} ${mono(String(Math.round(Number(value ?? 0))))}`;
}

// The one footer line of every panel, always with the version:
// · Uplift · v1.24.0 · Page 1 of 2 ·
// `extra` is a short line of the panel's own, like its answer time.
export function panelFooter({ lang = 'en', extra = '', page = null, pages = null } = {}) {
  const parts = [];
  if (extra) parts.push(String(extra));
  parts.push(FOOTER);
  if (Number.isFinite(page) && Number.isFinite(pages) && pages > 0) {
    parts.push(t(lang, 'panel.page', { page: page + 1, pages }));
  }
  return `-# ${S.dot} ${parts.join(` ${S.dot} `)} ${S.dot}`;
}

export function title(text) {
  return `${S.mark} ${String(text ?? '').trim()}`.slice(0, 256);
}

export function intro(text) {
  return `${S.slash} *${String(text ?? '').trim()}*`.slice(0, 900);
}

export function divider(width = 14) {
  return S.line.repeat(Math.max(3, width));
}

export function mono(text) {
  return `\`${text}\``;
}

// 91 of 100 with room for 10 blocks -> nine full, one empty.
export function bar(value, max = 100, width = 10) {
  const ceiling = Number(max) > 0 ? Number(max) : 100;
  const ratio = Math.max(0, Math.min(1, Number(value ?? 0) / ceiling));
  const filled = Math.round(ratio * width);
  return S.on.repeat(filled) + S.off.repeat(Math.max(0, width - filled));
}

// A number in monospace plus its bar: `91` ◆◆◆◆◆◆◆◆◆◇
export function meter(value, max = 100, width = 10) {
  return `${mono(String(Math.round(Number(value ?? 0))).padStart(2, ' '))} ${bar(value, max, width)}`;
}

export function bullets(lines) {
  return lines
    .filter((line) => line !== undefined && line !== null && String(line).length > 0)
    .map((line) => `${S.arrow} ${line}`)
    .join('\n');
}

export function ticks(entries) {
  return entries
    .map((entry) => `${entry.pass ? S.tick : S.cross} ${entry.text}`)
    .join('\n');
}

export function hex(color) {
  return `#${(Number(color) >>> 0).toString(16).padStart(6, '0').toUpperCase()}`;
}

export function clamp(text, max = 1024) {
  const value = String(text ?? '');
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(Number(ms ?? 0) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (!days && !hours) parts.push(`${seconds}s`);
  return parts.join(' ');
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(Number(value ?? 0));
}

export function formatMb(bytes) {
  return `${(Number(bytes ?? 0) / (1024 * 1024)).toFixed(2)} MB`;
}

// The 11 styles the site offers. The first four are the main directions the
// site and /theme show; the rest complete the set for the style vote.
export const SITE_STYLES = [
  { key: 'quiet', name: 'Quiet', line: 'Calm, warm, one light.' },
  { key: 'editorial', name: 'Editorial', line: 'Big serif, tight grid.' },
  { key: 'noir', name: 'Noir', line: 'Near black, sharp accent.' },
  { key: 'soft', name: 'Soft', line: 'Warm light, rounded, gentle.' },
  { key: 'bold', name: 'Bold', line: 'Heavy headline, loud number.' },
  { key: 'mono', name: 'Mono', line: 'One typeface, machine calm.' },
  { key: 'paper', name: 'Paper', line: 'Plain page, thin rules.' },
  { key: 'studio', name: 'Studio', line: 'Gallery quiet, wide margins.' },
  { key: 'signal', name: 'Signal', line: 'High contrast, one loud block.' },
  { key: 'terra', name: 'Terra', line: 'Clay tones, warm ground.' },
  { key: 'night', name: 'Night', line: 'Deep blue, soft light.' },
];

// The four Uplift directions, straight from the site.
export const DESIGNS = [
  {
    key: 'quiet',
    name: 'Quiet',
    line: 'Calm, warm, one light.',
    body: 'Cream paper, dark ink, one gold thread. Nothing shouts, so the words do the work.',
    colors: [0xf4f2ee, 0x0b0b0c, 0xc08a2e],
    type: 'Humanist sans, calm leading.',
  },
  {
    key: 'editorial',
    name: 'Editorial',
    line: 'Big serif, tight grid.',
    body: 'A large serif headline over a narrow column. Good for shops with stories and dates.',
    colors: [0xfbf9f4, 0x14110d, 0x7a2e2e],
    type: 'Serif headline, sans body.',
  },
  {
    key: 'noir',
    name: 'Noir',
    line: 'Near black, sharp accent.',
    body: 'Dark ground, high contrast, one sharp accent. Made for photos and a single clear action.',
    colors: [0x0b0b0c, 0xedeae3, 0xc08a2e],
    type: 'Grotesk, tight tracking.',
  },
  {
    key: 'soft',
    name: 'Soft',
    line: 'Warm light, rounded, gentle.',
    body: 'Warm light paper, soft corners, low contrast. Feels friendly and is easy to read.',
    colors: [0xf6efe7, 0x3a3230, 0xb8735a],
    type: 'Rounded sans, loose leading.',
  },
];

export const PALETTE = [
  { key: 'ink', name: 'Ink', color: C.ink, use: 'Text, dark ground' },
  { key: 'cream', name: 'Cream', color: C.cream, use: 'Page, cards' },
  { key: 'gold', name: 'Gold', color: C.gold, use: 'Accent, scores' },
  { key: 'warm', name: 'Warm grey', color: C.warm, use: 'Secondary text' },
  { key: 'green', name: 'Green', color: C.green, use: 'Pass, ok' },
  { key: 'red', name: 'Soft red', color: C.red, use: 'Fail, errors' },
];

export function designByKey(key) {
  return DESIGNS.find((design) => design.key === String(key ?? '').toLowerCase()) ?? null;
}

// A colour strip for the /theme card: three blocks in the design's own colours.
export function colourStrip(colors) {
  return colors.map((color) => mono(hex(color))).join('  ');
}
