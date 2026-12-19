// Piece 51: the build request carries the member's address, only when it is
// a public http(s) link, so the build card can show before and after pictures.
import test from 'node:test';
import assert from 'node:assert/strict';

import { MODAL_ID, PICK_ID, buildCard, dropState, handleFlow, startBuild } from '../src/features/flow.js';
import { createSiteApi, normalizeBuild, publicUrl } from '../src/features/site-build.js';

const STORE = { language: () => 'en', link: () => null };
const A = 'https://img.example/before.jpg';
const B = 'https://img.example/after.jpg';

function json(value) {
  return JSON.parse(JSON.stringify(value ?? {}));
}

function text(value) {
  return JSON.stringify(json(value));
}

function fake(customId = '', { kind = 'button' } = {}) {
  const state = {
    customId,
    guildId: 'g1',
    user: { id: 'u1', username: 'ada' },
    member: { id: 'u1', permissions: { has: () => false }, roles: { cache: new Map() } },
    replied: null,
    updated: null,
    edits: [],
    modal: null,
    deferred: false,
    isButton: () => kind === 'button',
    isStringSelectMenu: () => kind === 'select',
    isModalSubmit: () => kind === 'modal',
    async reply(payload) {
      state.replied = payload;
      return payload;
    },
    async editReply(payload) {
      state.edits.push(payload);
      return payload;
    },
    async update(payload) {
      state.updated = payload;
      return payload;
    },
    async showModal(modal) {
      state.modal = modal;
      return modal;
    },
    async deferUpdate() {
      state.deferred = true;
    },
    message: { edit: async () => {} },
  };
  return state;
}

function answer(body, { status = 200, ok = true } = {}) {
  return { ok, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) };
}

function mockSite(result = null) {
  const calls = { build: [], upgrade: [] };
  return {
    calls,
    async build(args) {
      calls.build.push(args);
      return result ?? { ok: true, name: 'Leipzig Bakery', style: 'quiet', previewUrl: 'https://x/preview', zipUrl: 'https://x/site.zip', pages: 4 };
    },
    async upgrade(args) {
      calls.upgrade.push(args);
      return { ok: true };
    },
  };
}

function reset() {
  dropState(fake());
}

async function runBuildFlow(about, result = null) {
  reset();
  const site = mockSite(result);
  await startBuild(fake(), { lang: 'en' });
  const pick = fake(PICK_ID, { kind: 'select' });
  pick.values = ['quiet'];
  await handleFlow(pick, { store: STORE, site });
  const form = fake(`${MODAL_ID}:build:about`, { kind: 'modal' });
  form.fields = { getTextInputValue: () => about };
  await handleFlow(form, { store: STORE, site });
  const choose = fake(PICK_ID, { kind: 'select' });
  choose.values = ['en'];
  const interaction = choose;
  await handleFlow(choose, { store: STORE, site });
  return { calls: site.calls, interaction };
}

function apiWith(seen, response = { ok: true, name: 'Ada', style: 'quiet', pages: 2 }) {
  return createSiteApi({
    base: 'https://site/functions/v1',
    key: 'anon-key',
    fetchImpl: async (url, options) => {
      seen.push({ url, options });
      return answer(response);
    },
  });
}

test('a valid address is sent as a top-level url', async () => {
  const seen = [];
  await apiWith(seen).build({
    style: 'quiet',
    about: 'A bakery in Leipzig, https://leipzig-bakery.example',
    language: 'en',
    url: 'https://leipzig-bakery.example',
  });
  const body = JSON.parse(seen[0].options.body);
  assert.equal(body.url, 'https://leipzig-bakery.example');
  assert.equal(body.about, 'A bakery in Leipzig, https://leipzig-bakery.example');
  assert.equal(body.source, 'discord');

  const flow = await runBuildFlow('A bakery in Leipzig, https://leipzig-bakery.example');
  assert.equal(flow.calls.build.length, 1);
  assert.equal(flow.calls.build[0].url, 'https://leipzig-bakery.example');
  assert.equal(flow.calls.build[0].about, 'A bakery in Leipzig, https://leipzig-bakery.example');
});

test('a missing address sends no url key at all', async () => {
  const seen = [];
  await apiWith(seen).build({ style: 'quiet', about: 'A bakery in Leipzig.', language: 'en' });
  const body = JSON.parse(seen[0].options.body);
  assert.equal('url' in body, false);
  assert.deepEqual(body, {
    style: 'quiet',
    about: 'A bakery in Leipzig.',
    language: 'en',
    discordId: '',
    discordName: '',
    source: 'discord',
  });

  const flow = await runBuildFlow('A bakery in Leipzig, open since 1998.');
  assert.equal('url' in flow.calls.build[0], false);
  assert.deepEqual(flow.calls.build[0], {
    style: 'quiet',
    about: 'A bakery in Leipzig, open since 1998.',
    language: 'en',
    discordId: 'u1',
    discordName: 'ada',
  });
});

test('a bad or private address sends no url', async () => {
  const bad = [
    'not a link',
    'javascript:alert(1)',
    'ftp://shop.example.com',
    'http://localhost:3000',
    'http://127.0.0.1',
    'http://10.0.0.8',
    'http://172.20.0.1',
    'http://192.168.1.4',
    'http://169.254.1.1',
    'http://[::1]/',
    'http://intranet',
    'https://shop.local',
  ];
  for (const url of bad) {
    assert.equal(publicUrl(url), '', url);
    const seen = [];
    await apiWith(seen).build({ style: 'quiet', about: 'A shop', url });
    assert.equal('url' in JSON.parse(seen[0].options.body), false, url);
  }
  const flow = await runBuildFlow('My old site http://192.168.1.4 is nice.');
  assert.equal('url' in flow.calls.build[0], false);
  assert.equal(publicUrl('https://leipzig-bakery.example'), 'https://leipzig-bakery.example');
});

test('the build card shows before and after pictures when the response has them', async () => {
  const seen = [];
  const api = apiWith(seen, {
    ok: true,
    name: 'Ada Shop',
    style: 'quiet',
    pages: 2,
    previewUrl: 'https://x/preview',
    beforeImage: A,
    afterImage: B,
  });
  const result = await api.build({ style: 'quiet', about: 'A shop', language: 'en', url: 'https://ada-shop.example' });
  assert.equal(result.beforeImage, A);
  assert.equal(result.afterImage, B);
  const spec = buildCard('en', { style: 'quiet', about: 'A shop' }, result);
  assert.deepEqual(spec.pages[0].gallery, [A, B]);

  const flow = await runBuildFlow('A shop at https://ada-shop.example', {
    ok: true,
    name: 'Ada Shop',
    style: 'quiet',
    pages: 2,
    previewUrl: 'https://x/preview',
    beforeImage: A,
    afterImage: B,
  });
  const card = text(flow.interaction.edits.at(-1));
  assert.ok(card.includes(A), 'the before picture is missing');
  assert.ok(card.includes(B), 'the after picture is missing');
  assert.ok(card.indexOf(A) < card.indexOf(B), 'the pictures are not before first');
  // The normalized build result keeps both pictures and rejects bad links.
  const plain = normalizeBuild({ ok: true, name: 'Ada', beforeImage: 'not a link', afterImage: B });
  assert.equal(plain.beforeImage, '');
  assert.equal(plain.afterImage, B);
});
