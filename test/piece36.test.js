// Piece 36 (v1.27.0): the site at boot when things go wrong. A 404, a page that
// hangs, no network at all, and the saved copy for the next start.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { FETCH_MS, TOTAL_MS, USER_AGENT, loadKnowledge, refreshKnowledge, cachePath, readCache } from '../src/knowledge/live.js';
import { PAGES, pageById, resetKnowledge, searchKnowledge } from '../src/knowledge/search.js';
import { readPage } from '../src/knowledge/read.js';

const SITE = 'https://example.test';

const PAGE = `<!doctype html><html><head><title>Uplift — a better site</title></head><body>
<h1>Better web pages for small shops</h1>
<h2>What we do</h2><p>We check your page and build it again.</p>
<h2>Price</h2><p>Free to look. 29 € to keep the code.</p>
<p>The first check is free and takes two minutes.</p>
<h2>Styles</h2><p>Quiet, Aurora and Neon are the three favourites.</p>
<a href="/demos/bakery/">Bakery</a></body></html>`;

function htmlResponse(html = PAGE, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => html };
}

// A network where every page answers except the ones that behave badly.
function network({ missing = [], hang = [], fails = false } = {}) {
  const calls = [];
  const impl = async (url, options) => {
    calls.push({ url, headers: options?.headers });
    if (fails) throw new Error('no network');
    if (hang.some((part) => url.endsWith(part))) return new Promise(() => {});
    if (missing.some((part) => url.endsWith(part))) return htmlResponse('Not found', 404);
    return htmlResponse();
  };
  impl.calls = calls;
  return impl;
}

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-knowledge-'));
}

test('a 404 keeps the built-in copy and leaves a note', async () => {
  resetKnowledge();
  const before = pageById('best');
  const summary = await loadKnowledge({ site: SITE, dir: tempDir(), fetchImpl: network({ missing: ['/best'] }), now: 6_000 });
  const after = pageById('best');
  assert.equal(after.source, 'builtin', 'a 404 must not mark a page live');
  assert.deepEqual(after.lines, before.lines, 'the built-in words stayed');
  assert.ok(summary.failed.some((line) => line.startsWith('best: HTTP 404')), summary.failed.join(' | '));
});

test('a page that hangs ends in a timeout, and the bot still has its words', async () => {
  resetKnowledge();
  const started = Date.now();
  const summary = await loadKnowledge({
    site: SITE,
    dir: tempDir(),
    fetchImpl: network({ hang: ['/wall'] }),
    perPageMs: 40,
  });
  const spent = Date.now() - started;
  assert.ok(spent < 1500, `the hang held the bot for ${spent} ms`);
  assert.ok(summary.failed.includes('wall: timeout'), summary.failed.join(' | '));
  assert.ok(pageById('wall').lines.length > 0, 'the built-in page is still there');
  assert.ok(PAGES.length > 0);
});

test('no network at all: the built-in file answers, and nothing throws', async () => {
  resetKnowledge();
  const summary = await loadKnowledge({ site: SITE, dir: tempDir(), fetchImpl: network({ fails: true }), now: 7_000 });
  assert.equal(summary.live, 0);
  assert.equal(summary.at, 0);
  assert.equal(summary.builtin + summary.docs, PAGES.length);
  assert.equal(summary.failed.length, 9);
  assert.ok(searchKnowledge('what does it cost').length > 0, 'the built-in copy answers the price');
});

test('the last good copy waits on disk and is used at the next boot', async () => {
  resetKnowledge();
  const dir = tempDir();
  const first = await loadKnowledge({ site: SITE, dir, fetchImpl: network(), now: 9_000 });
  assert.ok(fs.existsSync(cachePath(dir)), 'no copy on disk');
  assert.equal(readCache(dir).at, 9_000);
  assert.equal(first.live, 9);

  // The next boot has no network: the words of 9 000 are still there.
  resetKnowledge();
  const second = await loadKnowledge({ site: SITE, dir, fetchImpl: network({ fails: true }) });
  assert.equal(second.live, 0);
  assert.equal(second.cached, 9);
  assert.equal(second.at, 9_000, 'the last good time is kept');
  assert.equal(pageById('home').source, 'cached');
  assert.match(pageById('home').quote, /Better web pages/);
});

test('a broken copy on disk is ignored, not fatal', async () => {
  resetKnowledge();
  const dir = tempDir();
  fs.writeFileSync(cachePath(dir), '{not json');
  const summary = await loadKnowledge({ site: SITE, dir, fetchImpl: network({ fails: true }) });
  assert.equal(summary.cached, 0);
  assert.equal(summary.builtin + summary.docs, PAGES.length);
});
