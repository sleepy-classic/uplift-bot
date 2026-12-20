// The short "What your site got" block on the build and upgrade cards. It lists
// only true details, is absent without details, and keeps the gold card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ButtonStyle } from 'discord.js';

import { buildCard, gotItems, upgradeCard } from '../src/features/flow.js';
import { DETAILS_QUERY, createSiteApi, gotFlags, normalizeBuild, normalizeUpgrade } from '../src/features/site-build.js';
import { t } from '../src/i18n.js';
import { buildPanelPayload } from '../src/ui/panel.js';

const LANGS = ['en', 'de'];
const NO_DETAILS = {
  rhythm: false,
  rhythmPhrase: '',
  legalPages: false,
  searchPack: false,
  thirdPartyReplaced: false,
};
const ALL_DETAILS = {
  rhythm: true,
  rhythmPhrase: 'Two light tints and one gold accent, gently rounded corners.',
  legalPages: true,
  searchPack: true,
  thirdPartyReplaced: true,
};
const ALL_LINES = {
  en: [
    'One accent, two surfaces',
    'Legal and privacy pages',
    'Search files: sitemap and robots',
    'Nothing loads from another company',
  ],
  de: [
    'Ein Akzent, zwei Flächen',
    'Impressum und Datenschutzseiten',
    'Suchdateien: Sitemap und robots',
    'Nichts wird von einem anderen Unternehmen geladen',
  ],
};

function json(value) {
  return JSON.parse(JSON.stringify(value ?? {}));
}

function text(value) {
  return JSON.stringify(json(value));
}

function answer(body, { status = 200, ok = true } = {}) {
  return { ok, status, text: async () => JSON.stringify(body) };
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

function sectionLabels(spec) {
  return (spec.pages?.[0]?.sections ?? []).map((entry) => entry.label);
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

test('the current build answer gives rhythm, legal pages and the third-party result', () => {
  const raw = {
    ok: true,
    build: {
      title: 'Ada Shop',
      style: 'quiet',
      files: {
        'index.html': '<html></html>',
        'impressum.html': '<html></html>',
        'datenschutz.html': '<html></html>',
      },
      previews: {},
      rhythm: {
        version: 1,
        mode: 'light-dark',
        plain: 'A light tint and a dark tint and one gold accent, square corners.',
        report: {
          en: 'A light tint and a dark tint and one gold accent, square corners.',
          de: 'Ein heller und ein dunkler Ton und ein goldener Akzent, eckige Ecken.',
        },
      },
      thirdParty: {
        ok: true,
        clean: true,
        findings: [],
        actions: [],
        hosts: [],
        plain: { en: 'Nothing loads from another company.', de: 'Nichts wird von einem anderen Unternehmen geladen.' },
      },
    },
  };
  const result = normalizeBuild(raw);
  assert.equal(result.ok, true);
  assert.equal(result.name, 'Ada Shop');
  assert.equal(result.style, 'quiet');
  assert.equal(result.pages, 3);
  assert.equal(result.rhythm, true);
  assert.match(result.rhythmPhrase, /gold accent/);
  assert.equal(result.legalPages, true);
  assert.equal(result.searchPack, false);
  assert.equal(result.thirdPartyReplaced, true);

  // No search pack was written by the build: that line must stay out.
  assert.deepEqual(gotItems('en', result), [
    'One accent, two surfaces',
    'Legal and privacy pages',
    'Nothing loads from another company',
  ]);
});

test('optional detail fields work for both build and upgrade answers', () => {
  const body = {
    ok: true,
    details: {
      rhythmPhrase: 'One accent, two surfaces',
      legalPages: true,
      searchPack: true,
      thirdPartyReplaced: true,
    },
  };
  assert.deepEqual(gotFlags(normalizeBuild(body)), {
    ...ALL_DETAILS,
    rhythmPhrase: 'One accent, two surfaces',
  });
  assert.deepEqual(gotFlags(normalizeUpgrade(body)), {
    ...ALL_DETAILS,
    rhythmPhrase: 'One accent, two surfaces',
  });
  const upgraded = normalizeUpgrade({ ok: true, scoreBefore: 40, scoreAfter: 90, ...body.details });
  assert.equal(upgraded.legalPages, true);
  assert.equal(upgraded.searchPack, true);
  assert.equal(upgraded.thirdPartyReplaced, true);
});

test('the block lists only the items that are true, in both languages', () => {
  for (const lang of LANGS) {
    const built = buildCard(lang, { style: 'quiet', language: lang }, { name: 'Ada', ...ALL_DETAILS });
    const got = built.pages[0].sections.find((entry) => entry.label === t(lang, 'got.title'));
    assert.ok(got, `${lang}: the block is missing`);
    assert.deepEqual(got.value.split('\n'), ALL_LINES[lang]);

    const partial = buildCard(lang, { style: 'quiet' }, {
      name: 'Ada',
      rhythm: false,
      legalPages: true,
      searchPack: false,
      thirdPartyReplaced: true,
    });
    const onlyTrue = gotItems(lang, { legalPages: true, thirdPartyReplaced: true });
    assert.deepEqual(onlyTrue, [t(lang, 'got.legal'), t(lang, 'got.thirdParty')]);
    const cardText = text(partial);
    assert.ok(cardText.includes(t(lang, 'got.legal')), `${lang}: legal line missing`);
    assert.ok(cardText.includes(t(lang, 'got.thirdParty')), `${lang}: third-party line missing`);
    assert.equal(cardText.includes(t(lang, 'got.rhythm')), false, `${lang}: false rhythm line shown`);
    assert.equal(cardText.includes(t(lang, 'got.search')), false, `${lang}: false search line shown`);

    const upgraded = upgradeCard(lang, { before: 40, after: 90, ...ALL_DETAILS });
    const upgradeGot = upgraded.pages[0].sections.find((entry) => entry.label === t(lang, 'got.title'));
    assert.ok(upgradeGot, `${lang}: the upgrade block is missing`);
    assert.deepEqual(upgradeGot.value.split('\n'), ALL_LINES[lang]);
  }
});

test('the block is absent when the answer has no details or misses all four fields', () => {
  for (const lang of LANGS) {
    const oldBuild = buildCard(lang, { style: 'quiet', language: lang }, { name: 'Ada', style: 'quiet', pages: 2 });
    assert.equal(sectionLabels(oldBuild).includes(t(lang, 'got.title')), false);
    assert.equal(text(oldBuild).includes(t(lang, 'got.title')), false);
    assert.equal(text(oldBuild).includes(t(lang, 'got.rhythm')), false);
    assert.equal(text(oldBuild).includes(t(lang, 'got.legal')), false);
    assert.equal(text(oldBuild).includes(t(lang, 'got.search')), false);
    assert.equal(text(oldBuild).includes(t(lang, 'got.thirdParty')), false);

    const oldUpgrade = upgradeCard(lang, { before: 40, after: 90, facts: 2, pictures: 1 });
    assert.equal(sectionLabels(oldUpgrade).includes(t(lang, 'got.title')), false);
    assert.equal(text(oldUpgrade).includes(t(lang, 'got.title')), false);

    const emptyDetails = normalizeBuild({ ok: true, details: {} });
    assert.deepEqual(gotFlags(emptyDetails), NO_DETAILS);
    const missingBuild = normalizeBuild({ ok: true, build: { title: 'Ada', style: 'quiet', files: { 'index.html': '<html></html>' } } });
    assert.deepEqual(gotFlags(missingBuild), NO_DETAILS);
    const missingUpgrade = normalizeUpgrade({ ok: true, scoreBefore: 40, scoreAfter: 90 });
    assert.deepEqual(gotFlags(missingUpgrade), NO_DETAILS);
    assert.equal(sectionLabels(buildCard(lang, {}, missingBuild)).includes(t(lang, 'got.title')), false);
    assert.equal(sectionLabels(upgradeCard(lang, missingUpgrade)).includes(t(lang, 'got.title')), false);
  }
});

test('the build card keeps its gold shape, privacy and one Primary button', () => {
  for (const lang of LANGS) {
    const spec = buildCard(lang, { style: 'quiet', language: lang }, {
      name: 'Ada',
      style: 'quiet',
      pages: 7,
      previewUrl: 'https://uplift.example/p',
      ...ALL_DETAILS,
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
    assert.ok(cardText.includes(t(lang, 'got.rhythm')));
  }
  const upgraded = upgradeCard('en', { before: 40, after: 90, ...ALL_DETAILS });
  assert.equal(upgraded.ephemeral, true);
  assert.equal(primaryCount(upgraded), 1);
});
