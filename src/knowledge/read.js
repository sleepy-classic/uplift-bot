// What one live page of the Uplift site says (v1.27.0).
// No dependencies: a little HTML in, the words we care about out. Never throws.

// The words we look for on every page.
const STYLES = [
  'Quiet', 'Editorial', 'Noir', 'Soft', 'Brand', 'Aurora', 'Neon', 'Space', 'Solar',
  'Chrome', 'Hologram', 'Liquid', 'Prism', 'Obsidian',
];

export function textOf(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    // A block ends a sentence, so a heading never runs into the next line.
    .replace(/<\/(p|h[1-6]|li|div|section|article|tr|td|dt|dd)>/gi, '. ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

// The sentences of a page, short and clean enough to quote.
export function sentences(text) {
  return String(text ?? '')
    .split(/(?<=[.!?])\s+/)
    .map((line) => line.replace(/^[.\s—–-]+/, '').replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 20 && line.length <= 220)
    .filter((line) => /[a-zäöü]/i.test(line));
}

export function headingsOf(html) {
  const out = [];
  for (const match of String(html ?? '').matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const text = textOf(match[2]);
    if (text && !out.includes(text)) out.push(text);
  }
  return out.slice(0, 12);
}

export function titleOf(html) {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(String(html ?? ''));
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(String(html ?? ''));
  return {
    title: textOf(title?.[1]).replace(/\s+[—|-]\s+Uplift$/i, '').trim(),
    h1: textOf(h1?.[1]),
  };
}

// The first sentence about money, and the first about "free".
export function moneyOf(text) {
  const list = sentences(text).map((line) => line.replace(/^\.+/, '').replace(/\.{2,}$/, '.').trim());
  const price = list.find((line) => /€|\beur(o|os)?\b/i.test(line) && !/free/i.test(line)) ?? list.find((line) => /€/.test(line)) ?? '';
  const free = list.find((line) => /\bfree\b/i.test(line) && line !== price) ?? '';
  return { price, free };
}

export function stylesOf(text) {
  const words = String(text ?? '');
  return STYLES.filter((name) => new RegExp(`\\b${name}\\b`).test(words));
}

export function demosOf(html) {
  const out = [];
  for (const match of String(html ?? '').matchAll(/href="([^"]*\/demos\/[^"]*)"/gi)) {
    const name = decodeURIComponent(match[1]).replace(/^https?:\/\/[^/]+/i, '');
    if (!out.includes(name)) out.push(name);
  }
  return out.slice(0, 6);
}

// One page in, one small record out. Every field may be empty.
export function readPage(html, { url = '/' } = {}) {
  const raw = String(html ?? '');
  const text = textOf(raw);
  const head = titleOf(raw);
  const headings = headingsOf(raw);
  const money = moneyOf(text);
  const styles = stylesOf(text);
  const demos = demosOf(raw);
  return {
    url,
    title: head.title || head.h1 || url,
    h1: head.h1,
    headings,
    price: money.price,
    free: money.free,
    styles,
    demos,
    words: text.split(/\s+/).filter(Boolean).length,
    size: Buffer.byteLength(raw, 'utf8'),
  };
}

// The page as the assistant may quote it: a title, a quote, three short lines.
export function pageEntry(id, facts) {
  const quote = facts.h1 || facts.headings[0] || facts.title || facts.url;
  const dot = (text) => (/[.!?:]$/.test(text) ? text : `${text}.`);
  const lines = [];
  if (facts.title && facts.title !== quote) lines.push(dot(facts.title));
  for (const heading of facts.headings.slice(0, 3)) {
    if (heading && heading !== quote && !lines.includes(dot(heading))) lines.push(dot(heading));
  }
  if (facts.price) lines.push(facts.price);
  if (facts.free && facts.free !== facts.price) lines.push(facts.free);
  if (facts.styles.length > 0) lines.push(`Styles: ${facts.styles.slice(0, 6).join(', ')}.`);
  if (facts.demos.length > 0) lines.push(`Demos: ${facts.demos.slice(0, 4).join(', ')}.`);
  const clean = lines.filter((line) => line.length > 3).slice(0, 5);
  return {
    id,
    url: facts.url,
    title: quote.slice(0, 90),
    tags: [facts.title, quote, ...facts.headings, ...facts.styles]
      .join(' ')
      .toLowerCase()
      .slice(0, 400),
    quote: quote.slice(0, 220),
    lines: clean.length > 0 ? clean : [`The page at ${facts.url} has no words I can quote.`],
    size: facts.size,
  };
}
