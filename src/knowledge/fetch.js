// The small parts of the live read (v1.27.0): one page, a short timeout and the
// copy on disk. Nothing here throws.
import fs from 'node:fs';
import path from 'node:path';

export const FETCH_MS = 2000;
export const TOTAL_MS = 3000;
export const MAX_BYTES = 400_000;
export const CACHE_FILE = 'knowledge.json';
export const USER_AGENT = 'UpliftBot/1.27 (+https://uplift-nro00c.freebuff.site)';

export function idOf(pagePath) {
  return String(pagePath).replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'home';
}

export function cachePath(dir = './data') {
  return path.join(dir, CACHE_FILE);
}

export function readCache(dir = './data') {
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath(dir), 'utf8'));
    if (!parsed || !Array.isArray(parsed.pages)) return null;
    return { at: Number(parsed.at ?? 0), pages: parsed.pages.filter((page) => page?.id && page?.quote) };
  } catch {
    return null;
  }
}

export function writeCache(dir, state) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const file = cachePath(dir);
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ at: state.at, pages: state.pages }, null, 2));
    fs.renameSync(tmp, file);
    return file;
  } catch {
    return null;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// One page, never longer than the timeout, even when the other side is silent.
export async function fetchPage(url, { fetchImpl = globalThis.fetch, timeoutMs = FETCH_MS } = {}) {
  const controller = new AbortController();
  const work = (async () => {
    const response = await fetchImpl(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
      signal: controller.signal,
      redirect: 'follow',
    });
    if (!response?.ok) return { ok: false, status: response?.status ?? 0, reason: `HTTP ${response?.status ?? 0}` };
    const html = await response.text();
    if (Buffer.byteLength(html, 'utf8') > MAX_BYTES) return { ok: false, status: response.status, reason: 'too big' };
    return { ok: true, status: response.status, html };
  })().catch((error) => ({ ok: false, reason: error?.name === 'AbortError' ? 'timeout' : 'network', status: 0 }));
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const result = await Promise.race([work, sleep(timeoutMs + 20).then(() => ({ ok: false, reason: 'timeout', status: 0 }))]);
  clearTimeout(timer);
  return result;
}

