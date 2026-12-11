// The live pages of the Uplift site (v1.27.0).
// At boot the bot reads the site once, with a short timeout, and puts the words
// on top of the built-in file. No key, no network? The built-in copy answers.
import { SITE_URL } from '../knowledge.js';
import { pageEntry, readPage } from './read.js';
import { PAGES, mergeLive } from './search.js';
import { FETCH_MS, TOTAL_MS, USER_AGENT, cachePath, fetchPage, idOf, readCache, writeCache } from './fetch.js';

export { FETCH_MS, TOTAL_MS, USER_AGENT, cachePath, readCache, writeCache } from './fetch.js';

export const PAGE_PATHS = ['/', '/ai/', '/build/', '/best', '/wall', '/for/', '/numbers', '/status', '/support'];

// Read every page once. A page that answers and has words replaces the built-in
// copy; a 404, a hang or no network keeps the old words and leaves a note.
export async function refreshKnowledge({
  site = SITE_URL,
  fetchImpl = globalThis.fetch,
  now = Date.now(),
  perPageMs = FETCH_MS,
  totalMs = TOTAL_MS,
} = {}) {
  const base = String(site ?? SITE_URL).replace(/\/+$/, '');
  // Every page waits at most 2 s, and none waits past the 3 s of the read.
  const limit = Math.min(perPageMs, totalMs);
  const rows = await Promise.all(
    PAGE_PATHS.map(async (pagePath) => {
      const id = idOf(pagePath);
      const url = `${base}${pagePath}`;
      const result = await fetchPage(url, { fetchImpl, timeoutMs: limit });
      if (!result.ok) return { id, url, ok: false, status: result.status ?? 0, reason: result.reason ?? 'failed', size: 0 };
      const facts = readPage(result.html, { url });
      const entry = pageEntry(id, facts);
      if (!entry.quote || facts.words < 5) return { id, url, ok: false, status: result.status, reason: 'no words', size: facts.size };
      return { id, url, ok: true, status: result.status, size: facts.size, page: { ...entry, at: now } };
    }),
  );
  const pages = rows.filter((row) => row.ok).map((row) => row.page);
  const results = rows.map(({ id, url, ok, status, reason = '', size = 0 }) => ({ id, url, ok, status, reason, size }));
  return { at: pages.length > 0 ? now : 0, pages, results };
}

// What /knowledge shows and what the boot logs.
export function knowledgeReport() {
  return PAGES.map((entry) => ({
    id: entry.id,
    url: entry.url,
    source: entry.source ?? 'builtin',
    size: Number(entry.size ?? 0),
    at: Number(entry.at ?? 0),
  }));
}

// v1.28.0: the last read, so /recap can name the pages that failed.
let last = { at: 0, failed: [] };
export function lastRead() {
  return last;
}

// At boot: the copy on disk first, then one read of the site. Never throws.
export async function loadKnowledge({ site = SITE_URL, dir = './data', fetchImpl = globalThis.fetch, now = Date.now(), perPageMs, totalMs } = {}) {
  let cached = null;
  try {
    cached = readCache(dir);
  } catch {
    cached = null;
  }
  if (cached) mergeLive(cached.pages.map((page) => ({ ...page, source: 'cached' })), { at: cached.at });

  let fresh = { at: 0, pages: [], results: [] };
  try {
    fresh = await refreshKnowledge({ site, fetchImpl, now, perPageMs, totalMs });
  } catch {
    fresh = { at: 0, pages: [], results: [] };
  }
  if (fresh.pages.length > 0) {
    mergeLive(fresh.pages);
    writeCache(dir, { at: fresh.at, pages: fresh.pages });
  }
  const report = knowledgeReport();
  const failed = fresh.results.filter((row) => !row.ok).map((row) => `${row.id}: ${row.reason}`);
  last = { at: fresh.at || cached?.at || 0, failed };
  return {
    at: fresh.at || cached?.at || 0,
    cachedAt: cached?.at ?? 0,
    live: fresh.pages.length,
    cached: cached ? cached.pages.length : 0,
    builtin: report.filter((entry) => entry.source === 'builtin').length,
    failed,
    results: fresh.results,
    report,
  };
}
