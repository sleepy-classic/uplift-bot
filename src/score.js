// Simple website score out of 100, no dependency, no paid API.
// Ten checks with fixed weights that add up to 100.
//
// v1.31.0: a page read in the last five minutes answers from the cache, so the
// same link costs no network and no wait. An error is never kept.

import { createCache } from './features/cache.js';

export const SCORE_CACHE_MS = 5 * 60 * 1000;
export const scoreCache = createCache({ ttlMs: SCORE_CACHE_MS, max: 200 });

export const MAX_BYTES = 3 * 1024 * 1024;

export const CHECKS = [
  { key: 'https', weight: 10 },
  { key: 'title', weight: 12 },
  { key: 'description', weight: 10 },
  { key: 'viewport', weight: 10 },
  { key: 'lang', weight: 8 },
  { key: 'imgAlt', weight: 12 },
  { key: 'h1', weight: 10 },
  { key: 'headingOrder', weight: 10 },
  { key: 'labels', weight: 8 },
  { key: 'size', weight: 10 },
];

export function normalizeUrl(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (!url.hostname.includes('.')) return null;
    return url;
  } catch {
    return null;
  }
}

// Fetches the page with a hard timeout and a byte limit. Never throws.
export async function fetchSite(url, { timeoutMs = 9000, maxBytes = MAX_BYTES, fetchImpl = globalThis.fetch } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url.toString(), {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; UpliftBot/1.0; +https://uplift-nro00c.freebuff.site)',
        accept: 'text/html,application/xhtml+xml',
      },
    });
    const contentType = response.headers.get('content-type') ?? '';
    const reader = response.body?.getReader?.();
    const chunks = [];
    let bytes = 0;
    let tooBig = false;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maxBytes) {
          tooBig = true;
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
      }
    } else {
      const text = await response.text();
      bytes = Buffer.byteLength(text);
      chunks.push(Buffer.from(text));
    }
    const html = Buffer.concat(chunks).toString('utf8');
    return {
      ok: response.ok,
      status: response.status,
      finalUrl: response.url || url.toString(),
      contentType,
      tooBig,
      bytes,
      html,
    };
  } catch (error) {
    return { ok: false, error: error?.name === 'AbortError' ? 'timeout' : error?.message || 'fetch failed' };
  } finally {
    clearTimeout(timer);
  }
}

export function analyzeSite({ url, html = '', bytes = 0, contentType = 'text/html', tooBig = false }) {
  const source = stripNoise(html);
  const results = [];
  const data = {};

  const isHttps = String(url).startsWith('https://');
  results.push({ key: 'https', pass: isHttps });

  const title = matchFirst(source, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const titleText = decodeEntities(collapse(title ?? ''));
  const titleOk = titleText.length >= 5 && titleText.length <= 80;
  data.title = titleText;
  results.push({ key: 'title', pass: titleOk });

  const metas = [...source.matchAll(/<meta\b[^>]*>/gi)].map((m) => parseAttrs(m[0]));
  const description = metas.find((meta) => (meta.name ?? '').toLowerCase() === 'description')?.content ?? '';
  const viewport = metas.find((meta) => (meta.name ?? '').toLowerCase() === 'viewport')?.content ?? '';
  results.push({ key: 'description', pass: String(description).trim().length >= 20 });
  results.push({ key: 'viewport', pass: /width\s*=\s*device-width/i.test(viewport) });

  const htmlTag = matchFirst(source, /<html\b[^>]*>/i) ?? '';
  const lang = (parseAttrs(htmlTag).lang ?? '').trim();
  results.push({ key: 'lang', pass: lang.length >= 2 });
  data.lang = lang;

  const images = [...source.matchAll(/<img\b[^>]*>/gi)].map((m) => parseAttrs(m[0]));
  const imagesWithoutAlt = images.filter((img) => img.alt === undefined || String(img.alt).trim() === '');
  results.push({ key: 'imgAlt', pass: imagesWithoutAlt.length === 0 });
  data.images = images.length;
  data.imagesWithoutAlt = imagesWithoutAlt.length;

  const headings = [...source.matchAll(/<h([1-6])\b[^>]*>/gi)].map((m) => Number(m[1]));
  const h1Count = headings.filter((level) => level === 1).length;
  data.h1Count = h1Count;
  results.push({ key: 'h1', pass: h1Count === 1 });

  let orderOk = headings.length > 0 && headings[0] <= 2;
  for (let i = 1; i < headings.length && orderOk; i += 1) {
    if (headings[i] > headings[i - 1] + 1) orderOk = false;
  }
  data.headings = headings.length;
  results.push({ key: 'headingOrder', pass: orderOk });

  const labelIds = new Set(
    [...source.matchAll(/<label\b[^>]*>/gi)]
      .map((m) => (parseAttrs(m[0]).for ?? '').trim())
      .filter(Boolean),
  );
  const fields = [...source.matchAll(/<(input|select|textarea)\b[^>]*>/gi)]
    .map((m) => ({ tag: m[1].toLowerCase(), attrs: parseAttrs(m[0]) }))
    .filter((field) => {
      if (field.tag !== 'input') return true;
      const type = String(field.attrs.type ?? 'text').toLowerCase();
      return !['hidden', 'submit', 'button', 'reset', 'image'].includes(type);
    });
  const unlabeled = fields.filter((field) => {
    const id = (field.attrs.id ?? '').trim();
    if (id && labelIds.has(id)) return false;
    if ((field.attrs['aria-label'] ?? '').trim()) return false;
    if ((field.attrs['aria-labelledby'] ?? '').trim()) return false;
    if (field.attrs.title && String(field.attrs.title).trim()) return false;
    return !labelIds.has(`${id}`);
  });
  data.unlabeledFields = unlabeled.length;
  data.fields = fields.length;
  results.push({ key: 'labels', pass: unlabeled.length === 0 });

  const isHtml = /html/i.test(contentType ?? '') || /<html|<body|<!doctype/i.test(html.slice(0, 500));
  results.push({ key: 'size', pass: isHtml && !tooBig && bytes <= MAX_BYTES });
  data.bytes = bytes;

  const score = results.reduce((sum, result) => {
    const check = CHECKS.find((c) => c.key === result.key);
    return sum + (result.pass ? check.weight : 0);
  }, 0);

  return {
    score,
    results: results.map((r) => ({ ...r, weight: CHECKS.find((c) => c.key === r.key).weight })),
    failing: results.filter((r) => !r.pass).map((r) => r.key),
    passed: results.filter((r) => r.pass).length,
    total: results.length,
    isHtml,
    tooBig,
    data,
  };
}

export async function scoreSite(input, options = {}) {
  const url = normalizeUrl(input);
  if (!url) return { error: 'badUrl' };
  const { force = false, fetchImpl = null, ...rest } = options;
  // A caller with its own fetch (a test, a stub) reads the page itself, so the
  // cache never holds a stand-in.
  if (typeof fetchImpl === 'function') return readSite(url, { ...rest, fetchImpl });
  const key = url.toString();
  // Two presses for one link share one read, and the answer stays for a while.
  const { value, cached, ageMs, shared } = await scoreCache.memo(key, () => readSite(url, rest), { force });
  if (!cached && value?.error) scoreCache.delete(key);
  return { ...value, cached, ageMs: cached ? ageMs : 0, shared };
}

async function readSite(url, options = {}) {
  const page = await fetchSite(url, options);
  if (page.error) return { error: page.error === 'timeout' ? 'timeout' : 'fetch', detail: page.error, url: url.toString() };
  const analysis = analyzeSite({
    url: page.finalUrl || url.toString(),
    html: page.html,
    bytes: page.bytes,
    contentType: page.contentType,
    tooBig: page.tooBig,
  });
  if (!analysis.isHtml) return { error: 'notHtml', url: url.toString() };
  return { url: url.toString(), finalUrl: page.finalUrl || url.toString(), ...analysis };
}

function stripNoise(html) {
  return String(html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<template\b[\s\S]*?<\/template>/gi, ' ');
}

function matchFirst(text, regex) {
  const match = text.match(regex);
  return match ? match[1] ?? match[0] : undefined;
}

function parseAttrs(tag) {
  const attrs = {};
  const body = String(tag).replace(/^<\s*\/?\s*[\w-]+/, '').replace(/\/?>$/, '');
  for (const match of body.matchAll(/([\w:@.-]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g)) {
    const name = match[1].toLowerCase();
    let value = match[2] ?? '';
    if (value.startsWith('"') || value.startsWith("'")) value = value.slice(1, -1);
    attrs[name] = decodeEntities(value);
  }
  return attrs;
}

function decodeEntities(text) {
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

function collapse(text) {
  return String(text).replace(/\s+/g, ' ').trim();
}
