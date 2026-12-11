// Piece 34 (v1.27.0): the site at boot. A page that answers, a 404, a page that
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

test('the reader takes the title, the headings, the price, the free line, the styles and the demos', () => {
  const facts = readPage(PAGE, { url: `${SITE}/` });
  assert.match(facts.title, /Uplift/);
  assert.match(facts.h1, /Better web pages/);
  assert.ok(facts.headings.includes('What we do'));
  assert.match(facts.price, /29 €/);
  assert.match(facts.free, /free/i);
  assert.deepEqual(facts.styles, ['Quiet', 'Aurora', 'Neon']);
  assert.deepEqual(facts.demos, ['/demos/bakery/']);
  assert.ok(facts.size > 100);
});

test('one short read: a plain user agent, a 2 s page and a 3 s budget', async () => {
  assert.equal(FETCH_MS, 2000);
  assert.equal(TOTAL_MS, 3000);
  assert.match(USER_AGENT, /^UpliftBot\//);
  const impl = network();
  const result = await refreshKnowledge({ site: SITE, fetchImpl: impl, now: 5_000 });
  assert.equal(result.pages.length, 9, 'every page of the list answered');
  assert.ok(impl.calls.every((call) => call.headers['user-agent'] === USER_AGENT), 'no plain user agent');
  assert.ok(impl.calls.every((call) => call.url.startsWith(SITE)), 'a page left the site');
});

test('a page that answers replaces the built-in words, and marks itself live', async () => {
  resetKnowledge();
  await loadKnowledge({ site: SITE, dir: tempDir(), fetchImpl: network(), now: 5_000 });
  const home = pageById('home');
  assert.equal(home.source, 'live');
  assert.match(home.quote, /Better web pages/);
  assert.ok(home.lines.some((line) => /29 €/.test(line)), 'the live price line is missing');
  assert.ok(home.size > 100, 'the size of the page is kept');
  assert.equal(home.at, 5_000);
  const hits = searchKnowledge('what do you do');
  assert.ok(hits.some((hit) => hit.entry.id === 'home'), 'the live words answer the question');
});
