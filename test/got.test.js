// The short "What your site got" block on the build and upgrade cards. The
// site's details object fills four short lines, missing details add no lines,
// and the block keeps the gold card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ButtonStyle } from 'discord.js';

import { MODAL_ID, PICK_ID, UPGRADE_START_ID, buildCard, dropState, gotItems, handleFlow, startBuild, startUpgrade, upgradeCard } from '../src/features/flow.js';
import { DETAILS_QUERY, createSiteApi, gotFlags, normalizeBuild, normalizeUpgrade } from '../src/features/site-build.js';
import { t } from '../src/i18n.js';
import { buildPanelPayload } from '../src/ui/panel.js';

const LANGS = ['en', 'de'];
const NO_DETAILS = {
  hasDetails: false,
  rhythm: false,
  rhythmPhrase: '',
  legalPages: false,
  searchPack: false,
  thirdPartyReplaced: false,
};
const PHRASE = 'Cream surfaces with one gold line and soft corners.';
const DETAILS = {
  rhythmPhrase: PHRASE,
  legalPages: true,
  searchPack: false,
  thirdPartyReplaced: true,
};
const STORE = { language: () => 'en', link: () => null };

function json(value) {
  return JSON.parse(JSON.stringify(value ?? {}));
}

function text(value) {
  return JSON.stringify(json(value));
}

function answer(body, { status = 200, ok = true } = {}) {
  return { ok, status, text: async () => JSON.stringify(body) };
}

function linesOf(spec, lang) {
  const got = spec.pages?.[0]?.sections?.find((entry) => entry.label === t(lang, 'got.title'));
  return got ? got.value.split('\n') : null;
}

function primaryCount(spec) {
  let count = 0;
  for (const row of spec.buttons ?? []) {
    for (const component of json(row).components ?? []) {
      if (component.style === ButtonStyle.Primary) count += 1;
    }
  }
  return count;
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
    async deferUpdate() {},
    message: { edit: async () => {} },
  };
  return state;
}

test('the build and upgrade requests ask for details with the optional query', async () => {
  assert.equal(DETAILS_QUERY, 'details=1');
  const seen = [];
  const api = createSiteApi({
    base: 'https://site/functions/v1',
    key: 'anon-key',
    fetchImpl: async (url, options) => {
      seen.push({ url, options });
      return answer({ ok: true, name: 'Ada', style: 'quiet', pages: 2 });
    },
  });
  await api.build({ style: 'quiet', about: 'A shop', language: 'en' });
  await api.upgrade({ url: 'https://ada.example', strength: 'standard' });
  assert.equal(seen[0].url, 'https://site/functions/v1/upl-build?details=1');
  assert.equal(seen[1].url, 'https://site/functions/v1/upl-upgrade?details=1');
  assert.equal(JSON.parse(seen[0].options.body).about, 'A shop');
  assert.equal(JSON.parse(seen[1].options.body).url, 'https://ada.example');
});

test('the build answer shows all four lines and says the search pack comes after publish', () => {
  for (const lang of LANGS) {
    const result = normalizeBuild({
      ok: true,
      build: { title: 'Ada Shop', style: 'quiet', files: { 'index.html': '<html></html>' } },
      details: DETAILS,
    });
    assert.equal(result.ok, true);
    assert.equal(result.rhythmPhrase, PHRASE);
    assert.equal(result.legalPages, true);
    assert.equal(result.searchPack, false);
    assert.equal(result.thirdPartyReplaced, true);

    const card = buildCard(lang, { style: 'quiet', language: lang }, { name: 'Ada Shop', ...result });
    assert.deepEqual(linesOf(card, lang), [
      t(lang, 'got.rhythm', { phrase: PHRASE }),
      t(lang, 'got.legal'),
      t(lang, 'got.searchLater'),
      t(lang, 'got.thirdParty'),
    ]);
    assert.equal(text(card).includes(t(lang, 'got.search')), false, `${lang}: the in-place search line shown before publish`);
  }
});

test('the publish answer puts the search pack in place, and the upgrade card uses the same block', () => {
  for (const lang of LANGS) {
    const result = normalizeUpgrade({
      ok: true,
      scoreBefore: 40,
      scoreAfter: 90,
      details: { ...DETAILS, searchPack: true },
    });
    const card = upgradeCard(lang, result);
    assert.deepEqual(linesOf(card, lang), [
      t(lang, 'got.rhythm', { phrase: PHRASE }),
      t(lang, 'got.legal'),
      t(lang, 'got.search'),
      t(lang, 'got.thirdParty'),
    ]);
    assert.equal(text(card).includes(t(lang, 'got.searchLater')), false, `${lang}: the after-publish line shown for a live pack`);

    // A flat answer also fills the same block.
    const flat = normalizeUpgrade({ ok: true, scoreBefore: 40, scoreAfter: 90, ...DETAILS, searchPack: true });
    assert.deepEqual(linesOf(upgradeCard(lang, flat), lang), linesOf(card, lang));
  }
});

test('missing legal pages get a plain line that the owner must add them', () => {
  for (const lang of LANGS) {
    const result = normalizeBuild({ ok: true, details: { ...DETAILS, legalPages: false } });
    const lines = gotItems(lang, result);
    assert.ok(lines.includes(t(lang, 'got.legalMissing')), `${lang}: no missing legal line`);
    assert.equal(lines.includes(t(lang, 'got.legal')), false, `${lang}: the in-site legal line shown when pages are missing`);
    assert.match(t(lang, 'got.legalMissing'), /owner/i);
  }
});

test('a replaced third-party script gets a line only when the flag is true', () => {
  for (const lang of LANGS) {
    const yes = gotItems(lang, normalizeBuild({ ok: true, details: { ...DETAILS, thirdPartyReplaced: true } }));
    assert.ok(yes.includes(t(lang, 'got.thirdParty')), `${lang}: no third-party line`);

    const no = gotItems(lang, normalizeBuild({ ok: true, details: { ...DETAILS, thirdPartyReplaced: false } }));
    assert.equal(no.includes(t(lang, 'got.thirdParty')), false, `${lang}: the third-party line shown when the flag is false`);
    assert.equal(text(buildCard(lang, {}, normalizeBuild({ ok: true, details: { ...DETAILS, thirdPartyReplaced: false } }))).includes(t(lang, 'got.thirdParty')), false);
  }
});

test('no details means no block, no empty lines, and no error to the member', () => {
  for (const lang of LANGS) {
    const build = normalizeBuild({ ok: true, build: { title: 'Ada', style: 'quiet', files: { 'index.html': '<html></html>' } } });
    assert.deepEqual(gotFlags(build), NO_DETAILS);
    const buildSpec = buildCard(lang, { style: 'quiet', language: lang }, { name: 'Ada', ...build });
    assert.equal(linesOf(buildSpec, lang), null);
    assert.equal(text(buildSpec).includes(t(lang, 'got.title')), false);
    for (const line of [
      'got.rhythm',
      'got.legal',
      'got.legalMissing',
      'got.search',
      'got.searchLater',
      'got.thirdParty',
    ]) {
      assert.equal(text(buildSpec).includes(t(lang, line, { phrase: '' })), false, `${lang}: ${line} leaked`);
    }
    for (const entry of buildSpec.pages[0].sections) {
      assert.ok(String(entry.value ?? '').trim().length > 0, `${lang}: an empty normal line was added`);
      assert.equal(String(entry.value).includes('\n\n'), false, `${lang}: an empty line was added`);
    }

    const upgrade = normalizeUpgrade({ ok: true, scoreBefore: 40, scoreAfter: 90 });
    assert.deepEqual(gotFlags(upgrade), NO_DETAILS);
    const upgradeSpec = upgradeCard(lang, upgrade);
    assert.equal(linesOf(upgradeSpec, lang), null);
    assert.equal(text(upgradeSpec).includes(t(lang, 'got.title')), false);
    assert.equal(linesOf(upgradeCard(lang, { before: 40, after: 90, facts: 2, pictures: 1 }), lang), null);
  }
});

test('a build without details still shows its normal card and writes one log line', async () => {
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  try {
    dropState(fake());
    const site = {
      async build() {
        return normalizeBuild({
          ok: true,
          build: { title: 'Ada Bakery', style: 'quiet', files: { 'index.html': '<html></html>' } },
          brief: 'secret brief text',
          url: 'https://secret-address.example',
        });
      },
    };
    await startBuild(fake(), { lang: 'en' });
    const pick = fake(PICK_ID, { kind: 'select' });
    pick.values = ['quiet'];
    await handleFlow(pick, { store: STORE, site });
    const about = fake(`${MODAL_ID}:build:about`, { kind: 'modal' });
    about.fields = { getTextInputValue: () => 'A bakery in Leipzig.' };
    await handleFlow(about, { store: STORE, site });
    const choose = fake(PICK_ID, { kind: 'select' });
    choose.values = ['en'];
    await handleFlow(choose, { store: STORE, site });

    const card = text(choose.edits.at(-1));
    assert.ok(card.includes('Ada Bakery'), 'the normal answer is missing');
    assert.equal(card.includes(t('en', 'got.title')), false, 'an empty block was added');
    assert.equal(card.includes(t('en', 'got.legalMissing')), false, 'a missing legal line was added without details');

    const detailLogs = logs.filter((line) => /no details/i.test(line));
    assert.equal(detailLogs.length, 1, 'expected one log line for the missing details');
    const logLine = detailLogs[0];
    assert.match(logLine, /build/);
    assert.equal(logLine.includes('secret brief text'), false);
    assert.equal(logLine.includes('secret-address.example'), false);
    assert.equal(logLine.includes('anon-key'), false);
  } finally {
    console.log = original;
  }
});

test('the upgrade without details logs one line and still shows its normal card', async () => {
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  try {
    dropState(fake());
    const site = {
      async upgrade() {
        return normalizeUpgrade({ ok: true, scoreBefore: 40, scoreAfter: 90, facts: 2, pictures: 1, resultUrl: 'https://result.example' });
      },
    };
    await startUpgrade(fake(), { lang: 'en' });
    const modal = fake(`${MODAL_ID}:upgrade:url`, { kind: 'modal' });
    modal.fields = { getTextInputValue: () => 'https://example.com' };
    await handleFlow(modal, { store: STORE, site });
    const pick = fake(PICK_ID, { kind: 'select' });
    pick.values = ['standard'];
    await handleFlow(pick, { store: STORE, site });
    const go = fake(UPGRADE_START_ID);
    await handleFlow(go, { store: STORE, site });

    const card = text(go.edits.at(-1));
    assert.ok(card.includes('90'), 'the normal upgrade answer is missing');
    assert.equal(card.includes(t('en', 'got.title')), false, 'an empty block was added');
    const detailLogs = logs.filter((line) => /no details/i.test(line));
    assert.equal(detailLogs.length, 1);
    assert.match(detailLogs[0], /upgrade/);
  } finally {
    console.log = original;
  }
});

test('the block never shows the brief, legal details, the address or a key', () => {
  for (const lang of LANGS) {
    const raw = {
      ok: true,
      build: { title: 'Ada', style: 'quiet', files: { 'index.html': '<html></html>' } },
      brief: 'BRIEF-VALUE-XYZ',
      briefText: 'BRIEF-VALUE-XYZ',
      legalDetails: 'LEGAL-VALUE-XYZ',
      legal: { owner: 'LEGAL-VALUE-XYZ', address: 'ADDRESS-VALUE-XYZ' },
      address: 'https://ADDRESS-VALUE-XYZ.example',
      apikey: 'KEY-VALUE-XYZ',
      key: 'KEY-VALUE-XYZ',
      details: {
        ...DETAILS,
        brief: 'BRIEF-VALUE-XYZ',
        legalDetails: 'LEGAL-VALUE-XYZ',
        legalPageText: 'LEGAL-VALUE-XYZ',
        address: 'https://ADDRESS-VALUE-XYZ.example',
        apikey: 'KEY-VALUE-XYZ',
        key: 'KEY-VALUE-XYZ',
      },
    };
    const cardText = text(buildCard(lang, { style: 'quiet' }, normalizeBuild(raw)));
    for (const secret of ['BRIEF-VALUE-XYZ', 'LEGAL-VALUE-XYZ', 'ADDRESS-VALUE-XYZ', 'KEY-VALUE-XYZ']) {
      assert.equal(cardText.includes(secret), false, `${lang}: ${secret} leaked into the card`);
    }
    assert.ok(cardText.includes(PHRASE), `${lang}: the rhythm phrase is missing`);
  }
});

test('the block keeps one column, the gold card, privacy and one Primary button', () => {
  for (const lang of LANGS) {
    const spec = buildCard(lang, { style: 'quiet', language: lang }, {
      name: 'Ada',
      style: 'quiet',
      pages: 7,
      previewUrl: 'https://uplift.example/p',
      ...normalizeBuild({ ok: true, details: DETAILS }),
    });
    assert.equal(spec.ephemeral, true);
    assert.equal(primaryCount(spec), 1);
    const payload = buildPanelPayload(spec, 0, null);
    const container = json(payload.components[0]);
    assert.equal(container.accent_color, 15128248);
    // No emoji or box characters in the card text; the bot's own slash is not used here.
    const cardText = JSON.stringify(container);
    const marks = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2500}-\u{257F}]/gu;
    const found = [...new Set(cardText.match(marks) ?? [])].filter((mark) => mark !== '\u2571');
    assert.deepEqual(found, []);
    const buttons = spec.buttons.flatMap((entry) => json(entry).components);
    assert.equal(buttons.filter((button) => button.style === ButtonStyle.Primary).length, 1);
    assert.ok(cardText.includes(t(lang, 'got.title')));
    assert.ok(cardText.includes(t(lang, 'got.rhythm', { phrase: PHRASE })));
  }
  const upgraded = upgradeCard('en', normalizeUpgrade({ ok: true, scoreBefore: 40, scoreAfter: 90, details: DETAILS }));
  assert.equal(upgraded.ephemeral, true);
  assert.equal(primaryCount(upgraded), 1);
});
