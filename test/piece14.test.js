// Piece 14 (v1.15.0): /build and /upgrade. The two site functions are mocked:
// a success, an error with the function's own words, a missing key, and the
// twenty-second timeout. No network and no Discord.

import test from 'node:test';
import assert from 'node:assert/strict';
import { ButtonStyle } from 'discord.js';

import {
  BUILD_AGAIN_ID,
  BUILD_RETRY_ID,
  FLOW_COMMANDS,
  MODAL_ID,
  PICK_ID,
  UPGRADE_START_ID,
  buildCard,
  dropState,
  handleFlow,
  modalTitle,
  reasonLine,
  startBuild,
  startUpgrade,
  upgradeCard,
  upgradeConfirmSpec,
} from '../src/features/flow.js';
import { SITE_TIMEOUT_MS, STRENGTHS, createSiteApi, normalizeBuild, normalizeUpgrade } from '../src/features/site-build.js';
import { COMMAND_NAMES } from '../src/commands/index.js';
import { SITE_STYLES } from '../src/ui/theme.js';
import { t } from '../src/i18n.js';

const LANGS = ['en', 'de'];
const STORE = { language: () => 'en', link: () => null };

function json(value) {
  return JSON.parse(JSON.stringify(value ?? {}));
}

function text(value) {
  return JSON.stringify(json(value));
}

// An interaction the flow can answer.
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

// A mock of the two functions, with the answers a test needs.
function mockSite({ build = null, upgrade = null } = {}) {
  const calls = { build: [], upgrade: [] };
  return {
    calls,
    async build(args) {
      calls.build.push(args);
      if (build?.throw) {
        const error = new Error('slow');
        error.name = build.throw;
        throw error;
      }
      return build?.result ?? { ok: true, name: 'Leipzig Bakery', style: 'quiet', previewUrl: 'https://x/preview', zipUrl: 'https://x/site.zip', pages: 4 };
    },
    async upgrade(args) {
      calls.upgrade.push(args);
      return upgrade?.result ?? { ok: true, before: 61, after: 91, facts: 12, pictures: 5, resultUrl: 'https://x/result', codeUrl: 'https://x/code.zip' };
    },
  };
}

function reset() {
  dropState(fake());
}

// --------------------------------------------------------------- the steps

test('/build starts with a select of the 11 styles, and says where it is', async () => {
  for (const lang of LANGS) {
    reset();
    const interaction = fake();
    await startBuild(interaction, { lang });
    const body = text(interaction.replied);
    assert.equal(SITE_STYLES.length, 11);
    for (const style of SITE_STYLES) assert.ok(body.includes(style.name), `${lang}: ${style.name} is missing`);
    assert.ok(body.includes(PICK_ID), `${lang}: no select`);
    assert.ok(body.includes('flow:cancel'), `${lang}: no Cancel`);
    assert.ok(body.includes(t(lang, 'flow.step', { step: 1, steps: 3 })), `${lang}: no step line`);
  }
});

test('the style pick opens one line about the business, capped at 200', async () => {
  reset();
  await startBuild(fake(), { lang: 'en' });
  const pick = fake(PICK_ID, { kind: 'select' });
  pick.values = ['quiet'];
  assert.equal(await handleFlow(pick, { store: STORE, site: mockSite() }), true);
  assert.ok(pick.modal, 'no modal');
  const modal = json(pick.modal.toJSON());
  assert.equal(modal.custom_id, `${MODAL_ID}:build:about`);
  assert.equal(modal.components[0].components[0].max_length, 200);
  assert.match(modal.title, /2/, 'the modal title does not say the step');
});

test('the modal title carries the step, because a modal has no footer', () => {
  assert.match(modalTitle('en', 2, 3, 'About the business'), /2/);
  assert.ok(modalTitle('de', 2, 3, 'Über das Geschäft').length <= 45);
});

test('the one line goes to the language step, then the build runs', async () => {
  reset();
  const site = mockSite();
  await startBuild(fake(), { lang: 'en' });

  const pick = fake(PICK_ID, { kind: 'select' });
  pick.values = ['editorial'];
  await handleFlow(pick, { store: STORE, site });

  const about = fake(`${MODAL_ID}:build:about`, { kind: 'modal' });
  about.fields = { getTextInputValue: () => 'A bakery in Leipzig, open since 1998.' };
  await handleFlow(about, { store: STORE, site });
  const language = text(about.replied);
  assert.ok(language.includes('English (en)'), 'no language choice');
  assert.ok(language.includes(t('en', 'flow.step', { step: 3, steps: 3 })), 'no step line');

  const choose = fake(PICK_ID, { kind: 'select' });
  choose.values = ['de'];
  await handleFlow(choose, { store: STORE, site });

  assert.equal(site.calls.build.length, 1);
  assert.deepEqual(
    { style: site.calls.build[0].style, about: site.calls.build[0].about, language: site.calls.build[0].language },
    { style: 'editorial', about: 'A bakery in Leipzig, open since 1998.', language: 'de' },
  );
  // The building panel first, then the card in its place.
  assert.ok(text(choose.replied).includes(t('en', 'build.buildingTitle')), 'no building panel');
  assert.equal(choose.edits.length, 1);
  const card = text(choose.edits.at(-1));
  assert.ok(card.includes('Leipzig Bakery'), 'no site name');
  assert.ok(card.includes('https://x/preview'), 'no preview link');
  assert.ok(card.includes('https://x/site.zip'), 'no zip link');
  assert.ok(card.includes('4'), 'no page count');
  assert.ok(card.includes(t('en', 'build.again')), 'no Build another');
  assert.ok(card.includes(BUILD_AGAIN_ID));
});

test('Build another starts the flow again at step one', async () => {
  reset();
  await startBuild(fake(), { lang: 'en' });
  const again = fake(BUILD_AGAIN_ID);
  assert.equal(await handleFlow(again, { store: STORE, site: mockSite() }), true);
  const body = text(again.replied);
  assert.ok(body.includes(t('en', 'build.styleTitle')));
  assert.ok(body.includes(t('en', 'flow.step', { step: 1, steps: 3 })));
});

// ------------------------------------------------------- the site functions

test('a good answer from the build function is read in any wrapper', () => {
  const flat = normalizeBuild({ name: 'Ada', style: 'quiet', previewUrl: 'https://p', zipUrl: 'https://z', pages: 3 });
  assert.equal(flat.ok, true);
  assert.deepEqual({ name: flat.name, pages: flat.pages }, { name: 'Ada', pages: 3 });
  const wrapped = normalizeBuild({ ok: true, result: { title: 'Ada', style_key: 'quiet', pages: ['a', 'b'] } });
  assert.deepEqual({ name: wrapped.name, style: wrapped.style, pages: wrapped.pages }, { name: 'Ada', style: 'quiet', pages: 2 });
  const upgrade = normalizeUpgrade({ ok: true, data: { scoreBefore: 52, scoreAfter: 90, factsKept: 7, pictures: ['a'] } });
  assert.deepEqual({ before: upgrade.before, after: upgrade.after, facts: upgrade.facts, pictures: upgrade.pictures }, { before: 52, after: 90, facts: 7, pictures: 1 });
});

test('the call sends the anon key in both headers, and the body the function needs', async () => {
  const seen = [];
  const api = createSiteApi({
    base: 'https://site/functions/v1',
    key: 'anon-key',
    fetchImpl: async (url, options) => {
      seen.push({ url, options });
      return answer({ ok: true, name: 'Ada', style: 'quiet', pages: 2 });
    },
  });
  const result = await api.build({ style: 'quiet', about: 'A shop', language: 'en' });
  assert.equal(result.ok, true);
  assert.equal(seen[0].url, 'https://site/functions/v1/upl-build?details=1');
  assert.equal(seen[0].options.headers.apikey, 'anon-key');
  assert.equal(seen[0].options.headers.authorization, 'Bearer anon-key');
  assert.equal(JSON.parse(seen[0].options.body).about, 'A shop');
});

test('an error keeps the words the function gave, and offers a Retry', async () => {
  const api = createSiteApi({
    key: 'anon-key',
    fetchImpl: async () => answer({ ok: false, error: 'The page is behind a login.' }),
  });
  const result = await api.upgrade({ url: 'https://x', strength: 'standard' });
  assert.equal(result.ok, false);
  assert.equal(result.said, 'The page is behind a login.');
  assert.match(reasonLine('en', result), /behind a login/);

  reset();
  await startBuild(fake(), { lang: 'en' });
  const pick = fake(PICK_ID, { kind: 'select' });
  pick.values = ['quiet'];
  await handleFlow(pick, { store: STORE, site: mockSite() });
  const about = fake(`${MODAL_ID}:build:about`, { kind: 'modal' });
  about.fields = { getTextInputValue: () => 'A shop' };
  await handleFlow(about, { store: STORE, site: mockSite() });
  const choose = fake(PICK_ID, { kind: 'select' });
  choose.values = ['en'];
  const failing = mockSite({ build: { result: { ok: false, reason: 'busy', said: 'The page is behind a login.' } } });
  await handleFlow(choose, { store: STORE, site: failing });
  const card = text(choose.edits.at(-1));
  assert.ok(card.includes('behind a login'), 'the line does not say why');
  assert.ok(card.includes(BUILD_RETRY_ID), 'no Retry');
});

test('a missing key is one clear line, and never a crash', async () => {
  const api = createSiteApi({ key: '', fetchImpl: async () => answer({ ok: true }) });
  const result = await api.build({ style: 'quiet', about: 'A shop' });
  assert.deepEqual({ ok: result.ok, reason: result.reason }, { ok: false, reason: 'noKey' });
  assert.match(reasonLine('en', result), /not set up/);
  assert.match(reasonLine('de', result), /nicht eingerichtet/);
});

test('the call stops after twenty seconds', async () => {
  assert.equal(SITE_TIMEOUT_MS, 20_000);
  const api = createSiteApi({
    key: 'anon-key',
    fetchImpl: async () => {
      const error = new Error('too slow');
      error.name = 'TimeoutError';
      throw error;
    },
  });
  const result = await api.upgrade({ url: 'https://x', strength: 'strong' });
  assert.deepEqual({ ok: result.ok, reason: result.reason }, { ok: false, reason: 'timeout' });
  assert.match(reasonLine('en', result), /20 seconds/);
  assert.equal(api.timeoutMs, 20_000);
});

// ------------------------------------------------------------- /upgrade

test('/upgrade starts with a link or a file, and says where it is', async () => {
  for (const lang of LANGS) {
    reset();
    const interaction = fake();
    await startUpgrade(interaction, { lang });
    const body = text(interaction.replied);
    assert.ok(body.includes(t(lang, 'upgrade.byLink')), `${lang}: no link button`);
    assert.ok(body.includes(t(lang, 'upgrade.byFile')), `${lang}: no file button`);
    assert.ok(body.includes('flow:cancel'), `${lang}: no Cancel`);
    assert.ok(body.includes('upgrade:file'), `${lang}: no file action`);
  }
});

test('a file goes to the site, with a way back to a link', async () => {
  reset();
  await startUpgrade(fake(), { lang: 'en' });
  const file = fake('flow:upgrade:file');
  assert.equal(await handleFlow(file, { store: STORE, site: mockSite() }), true);
  const body = text(file.replied);
  assert.ok(body.includes('/upgrade'), 'no site page');
  assert.ok(body.includes(t('en', 'upgrade.fileLine')));
  assert.ok(body.includes('flow:upgrade:link'), 'no way back to a link');
});

test('a link that does not start with http gets one clear line', async () => {
  reset();
  await startUpgrade(fake(), { lang: 'en' });
  const modal = fake(`${MODAL_ID}:upgrade:url`, { kind: 'modal' });
  modal.fields = { getTextInputValue: () => 'example.com' };
  await handleFlow(modal, { store: STORE, site: mockSite() });
  const body = text(modal.replied);
  assert.ok(body.includes(t('en', 'upgrade.badUrl')));
  assert.ok(body.includes('flow:upgrade:link'), 'no way to try again');
});

test('the strength comes before the confirm, and the confirm names the job', async () => {
  reset();
  const site = mockSite();
  await startUpgrade(fake(), { lang: 'en' });
  const modal = fake(`${MODAL_ID}:upgrade:url`, { kind: 'modal' });
  modal.fields = { getTextInputValue: () => 'https://example.com' };
  await handleFlow(modal, { store: STORE, site });
  const strength = text(modal.replied);
  assert.equal(STRENGTHS.length, 3);
  for (const key of STRENGTHS) assert.ok(strength.includes(t('en', `upgrade.${key}`)), `no ${key}`);

  const pick = fake(PICK_ID, { kind: 'select' });
  pick.values = ['strong'];
  await handleFlow(pick, { store: STORE, site });
  const confirm = text(pick.updated);
  assert.ok(confirm.includes('https://example.com'), 'the confirm does not name the link');
  assert.ok(confirm.includes(t('en', 'upgrade.strong')), 'the confirm does not name the strength');
  assert.ok(confirm.includes(UPGRADE_START_ID), 'no confirm button');
  assert.equal(site.calls.upgrade.length, 0, 'the job ran before the confirm');

  const go = fake(UPGRADE_START_ID);
  await handleFlow(go, { store: STORE, site });
  assert.deepEqual(site.calls.upgrade[0].strength, 'strong');
  const card = text(go.edits.at(-1));
  assert.ok(card.includes('61') && card.includes('91'), 'no scores');
  assert.ok(card.includes('https://x/result'), 'no result page');
  assert.ok(card.includes(t('en', 'upgrade.code')), 'no Get the code');
});

test('the confirm names what it will do, in both languages', () => {
  for (const lang of LANGS) {
    const body = text(upgradeConfirmSpec(lang, 'https://example.com', 'standard'));
    assert.ok(body.includes('https://example.com'), `${lang}: no link`);
    assert.ok(body.includes(t(lang, 'upgrade.confirmButton')), `${lang}: no button`);
    assert.ok(body.includes(t(lang, 'flow.step', { step: 4, steps: 4 })), `${lang}: no step line`);
  }
});

test('both cards are the gold panel, and the buttons do what they say', () => {
  const built = buildCard('en', { style: 'quiet', language: 'en' }, { name: 'Ada', style: 'quiet', pages: 4, previewUrl: 'https://p' });
  assert.equal(built.pages.length, 1);
  assert.equal(built.ephemeral, true);
  const labels = built.buttons.flatMap((entry) => json(entry).components.map((part) => part.label));
  assert.ok(labels.includes(t('en', 'build.open')));
  assert.ok(labels.includes(t('en', 'build.again')));

  const upgraded = upgradeCard('en', { before: 40, after: 88, facts: 3, pictures: 2, resultUrl: 'https://r', codeUrl: 'https://c' });
  const upgradeLabels = upgraded.buttons.flatMap((entry) => json(entry).components.map((part) => part.label));
  assert.ok(upgradeLabels.includes(t('en', 'upgrade.result')));
  assert.ok(upgradeLabels.includes(t('en', 'upgrade.code')));
  assert.equal(ButtonStyle.Primary, 1);
});

test('the two commands keep their names, and the count is 74', () => {
  assert.equal(COMMAND_NAMES.length, 74);
  assert.ok(COMMAND_NAMES.includes('build'));
  assert.ok(COMMAND_NAMES.includes('upgrade'));
  for (const name of ['link', 'unlink', 'my-sites', 'my-builds', 'build', 'upgrade']) {
    assert.ok(FLOW_COMMANDS.includes(name), `${name} is not a flow command`);
  }
  for (const lang of LANGS) {
    assert.notEqual(t(lang, 'build.styleTitle'), 'build.styleTitle');
    assert.notEqual(t(lang, 'upgrade.confirmButton'), 'upgrade.confirmButton');
    assert.notEqual(t(lang, 'site.noKey'), 'site.noKey');
  }
});
