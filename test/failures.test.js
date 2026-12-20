// Piece 53: every failure says what happened and one next step, in the
// guild language. English and German, private gold card, no raw server words.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';
import { flattenKeys, t } from '../src/i18n.js';
import en36 from '../src/i18n/en.part36.js';
import de36 from '../src/i18n/de.part36.js';
import {
  FAILURE_KINDS,
  failureCopy,
  failureLang,
  failureSpec,
  failureText,
  replyFailure,
  siteFailureKind,
} from '../src/features/failure.js';
import { PANEL_FLAGS, buildPanelPayload } from '../src/ui/panel.js';
import * as flow from '../src/features/flow.js';
import { answerSpec, askAssistant } from '../src/features/assistant.js';
import { handleQuickCheck } from '../src/features/quick-check.js';
import { clearWalls, handleWallButton, registerWall } from '../src/features/wall.js';
import { MODAL_ID, addBrief, handleBriefInteraction } from '../src/features/briefs.js';
import { handlers, postAnnouncement } from '../src/commands/general.js';
import { handleUiInteraction } from '../src/features/ui-router.js';
import { expiredSpec } from '../src/features/ticket-flow.js';
import { registerPage } from '../src/ui/pages.js';

const LANGS = ['en', 'de'];
const GUILD = 'g-failure';

function fake(extra = {}) {
  const state = {
    guildId: GUILD,
    locale: 'en-US',
    user: { id: 'u1', username: 'ada' },
    member: { id: 'u1', permissions: { has: () => false }, roles: { cache: new Map() } },
    deferred: false,
    replied: false,
    replies: [],
    edits: [],
    isButton: () => false,
    isStringSelectMenu: () => false,
    isModalSubmit: () => false,
    async deferReply() {
      state.deferred = true;
      return true;
    },
    async reply(payload) {
      state.replies.push(payload);
      state.replied = true;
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
    ...extra,
  };
  return state;
}

const sent = (interaction) => JSON.stringify(interaction.edits.at(-1) ?? interaction.replies.at(-1) ?? {});

function storeWith(lang, guildId = GUILD) {
  const store = createStore({ memory: true });
  if (lang) store.setLanguage(guildId, lang);
  return store;
}

function assertCard(interaction, lang, kind, vars = {}) {
  const body = sent(interaction);
  const copy = failureCopy(lang, kind, vars);
  const other = failureCopy(lang === 'en' ? 'de' : 'en', kind, vars);
  assert.ok(body.length > 20, `${lang}: ${kind} reply is empty`);
  assert.ok(body.includes(copy.what), `${lang}: ${kind} misses what happened: ${body.slice(0, 400)}`);
  assert.ok(body.includes(copy.next), `${lang}: ${kind} misses the next step: ${body.slice(0, 400)}`);
  assert.ok(!body.includes(other.what), `${lang}: ${kind} leaked the other language`);
  assert.ok(!body.includes(other.next), `${lang}: ${kind} leaked the other language`);
  return body;
}

test('failure language: saved guild first, then German locale, else English', () => {
  const store = createStore({ memory: true });
  assert.equal(failureLang({ guildId: GUILD, locale: 'de-DE' }, store), 'de');
  assert.equal(failureLang({ guildId: GUILD, locale: 'en-US' }, store), 'en');
  assert.equal(failureLang({ guildId: GUILD, locale: 'fr-FR' }, store), 'en');
  store.setLanguage(GUILD, 'de');
  assert.equal(failureLang({ guildId: GUILD, locale: 'en-US' }, store), 'de');
  store.setLanguage(GUILD, 'en');
  assert.equal(failureLang({ guildId: GUILD, locale: 'de-DE' }, store), 'en');
  assert.equal(failureLang({ locale: 'de-AT' }, null), 'de');
  assert.equal(failureLang({ locale: 'en-GB' }, null), 'en');
  assert.equal(failureLang({ user: { locale: 'de' } }, null), 'de');
});

test('part 36 has the same keys in both languages', () => {
  assert.deepEqual(flattenKeys(en36), flattenKeys(de36));
});

test('every failure kind has what happened and one next step in both languages', () => {
  for (const kind of FAILURE_KINDS) {
    for (const lang of LANGS) {
      const copy = failureCopy(lang, kind, { minutes: 7, seconds: 7 });
      assert.ok(copy.what.length > 5, `${lang}: ${kind} what is empty`);
      assert.ok(copy.next.length > 5, `${lang}: ${kind} next is empty`);
      assert.match(copy.next, lang === 'de' ? /^Nächster Schritt:/ : /^Next step:/, `${lang}: ${kind} has no next step line`);
      assert.doesNotMatch(`${copy.what} ${copy.next}`, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, `${kind}: emoji`);
    }
    const en = failureCopy('en', kind);
    const de = failureCopy('de', kind);
    assert.notEqual(en.what, de.what, `${kind}: what is not translated`);
    assert.notEqual(en.next, de.next, `${kind}: next is not translated`);
    assert.doesNotMatch(`${de.what} ${de.next}`, /Next step|What to do|Try again|Something went wrong/i, `${kind}: English leak`);
    assert.doesNotMatch(
      `${de.what} ${de.next}`,
      /\b(badUrl|noKey|rateLimit|siteTimeout|assistantMember|modelLimit|permissionPost|notHtml|undefined|null|NaN|TypeError|stack)\b/i,
      `${kind}: internal identifier in German`,
    );
  }
});

test('unknown failures fall back to one generic sentence and /help', async () => {
  for (const lang of LANGS) {
    const copy = failureCopy(lang, 'no-such-kind');
    assert.equal(copy.kind, 'generic');
    assert.equal(copy.what, t(lang, 'failures.generic.what'));
    assert.match(copy.next, /\/help/);
    assert.ok(copy.what.length > 5);
    const text = failureText(lang, 'no-such-kind');
    assert.ok(text.includes('/help'));
    assert.ok(text.includes(copy.what));
  }
  const i = fake({ guildId: GUILD });
  await replyFailure(i, 'de', 'no-such-kind');
  const body = sent(i);
  assert.ok(body.includes(failureCopy('de', 'generic').what));
  assert.ok(body.includes(failureCopy('de', 'generic').next));
  assert.ok(body.includes('/help'));
});

test('failure cards are private gold panels with at most one Primary button', () => {
  const spec = failureSpec('en', 'build', {
    action: { id: 'retry', label: t('en', 'failures.retry') },
    secondary: [{ id: 'cancel', label: t('en', 'flow.cancel') }],
  });
  assert.equal(spec.ephemeral, true);
  assert.equal(spec.pages[0].sections[0].label, t('en', 'failures.nextLabel'));
  assert.match(spec.pages[0].sections[0].value, /^Next step:/);
  const payload = buildPanelPayload(spec, 0, null);
  assert.equal(payload.flags, PANEL_FLAGS);
  const primary = JSON.stringify(payload.components).match(/"style":1\b/g) ?? [];
  assert.equal(primary.length, 1, 'more than one Primary button');
  const plain = failureSpec('en', 'siteNotFound');
  assert.equal(plain.buttons.length, 0, 'no clear action, no button');
  assert.equal(plain.ephemeral, true);
  assert.equal(failureSpec('en', 'siteFetch', { ephemeral: false }).ephemeral, false);
});

test('rate limit replies say a limit was hit and name the retry time', () => {
  for (const lang of LANGS) {
    const rate = failureCopy(lang, 'rateLimit', { minutes: 7 });
    assert.match(rate.what, lang === 'de' ? /grenze/i : /limit/i);
    assert.match(rate.next, lang === 'de' ? /7 Minuten/ : /7 minutes/);
    const check = failureCopy(lang, 'checkLimit', { seconds: 9 });
    assert.match(check.next, lang === 'de' ? /9 Sekunden/ : /9 seconds/);
    const model = failureCopy(lang, 'modelLimit', { minutes: 3 });
    assert.match(model.what, lang === 'de' ? /grenze/i : /limit/i);
    assert.match(model.next, lang === 'de' ? /3 Minuten/ : /3 minutes/);
    for (const kind of ['modelLimit', 'assistantMember', 'rateLimit']) {
      assert.doesNotMatch(failureCopy(lang, kind, { minutes: 4 }).next, /\/support/, `${lang}: ${kind} sends a retry to support`);
    }
  }
});

test('build and upgrade failures show what happened and a retry in both languages', async () => {
  for (const lang of LANGS) {
    const b = fake({ guildId: GUILD });
    flow.setState(b, {
      flow: 'build',
      step: 4,
      answers: { style: 'quiet', about: 'Fresh bread baked every day', language: lang },
    });
    await flow.runBuild(b, {
      lang,
      site: { async build() { return { ok: false, reason: 'timeout' }; } },
    });
    const bBody = assertCard(b, lang, 'siteTimeout');
    assert.ok(bBody.includes(flow.BUILD_RETRY_ID), 'build retry button missing');

    const u = fake({ guildId: GUILD });
    flow.setState(u, {
      flow: 'upgrade',
      step: 4,
      answers: { url: 'https://ada.example', strength: 'clean' },
    });
    await flow.runUpgrade(u, {
      lang,
      site: { async upgrade() { return { ok: false, reason: 'rate', retryAfterMs: 120_000 }; } },
    });
    const uBody = assertCard(u, lang, 'rateLimit', { retryAfterMs: 120_000 });
    assert.match(uBody, lang === 'de' ? /2 Minuten/ : /2 minutes/);
    assert.ok(uBody.includes(flow.UPGRADE_RETRY_ID), 'upgrade retry button missing');
  }
});

test('a bad address is one clear card in both languages', async () => {
  for (const lang of LANGS) {
    const store = storeWith(lang);

    const modal = fake({
      guildId: GUILD,
      isModalSubmit: () => true,
      customId: `${flow.MODAL_ID}:upgrade:url`,
      fields: { getTextInputValue: () => 'example.com' },
    });
    await flow.handleFlow(modal, { store });
    const modalBody = assertCard(modal, lang, 'address');
    assert.ok(modalBody.includes(flow.UPGRADE_LINK_ID), 'upgrade link retry missing');

    const check = fake({
      guildId: GUILD,
      isModalSubmit: () => true,
      customId: 'check:form',
      fields: { getTextInputValue: () => 'not a link' },
    });
    await handleQuickCheck(check, { store, lang });
    assertCard(check, lang, 'address');
  }
});

test('a site that is not on the wall gets a clear card in both languages', async () => {
  clearWalls();
  try {
    for (const lang of LANGS) {
      const store = storeWith(lang);
      const wallId = registerWall({ sites: [], userId: 'u1' });
      const i = fake({ guildId: GUILD, isButton: () => true, customId: `wall:check:${wallId}:0` });
      await handleWallButton(i, { store, lang });
      assertCard(i, lang, 'siteNotFound');
    }
  } finally {
    clearWalls();
  }
});

test('no free site left gets a clear card in both languages', async () => {
  for (const lang of LANGS) {
    const store = storeWith(lang);
    addBrief(store, GUILD, 'u1', {
      name: 'Bakery',
      what: 'Fresh bread baked every day',
      look: 'Warm and quiet',
      email: 'ada@example.com',
      plan: 'free',
    });
    const fields = {
      brief_name: 'Second Bakery',
      brief_what: 'Cakes and bread for the whole street',
      brief_look: 'Clean and bright',
      brief_email: 'ada@example.com',
    };
    const i = fake({
      guildId: GUILD,
      isModalSubmit: () => true,
      customId: MODAL_ID,
      fields: { getTextInputValue: (name) => fields[name] ?? '' },
    });
    await handleBriefInteraction(i, { store, lang });
    assertCard(i, lang, 'freeSites');
  }
});

test('a language the bot does not speak gets one clear card in both languages', async () => {
  for (const lang of LANGS) {
    const store = storeWith(lang);
    const i = fake({
      guildId: GUILD,
      options: { getString: () => 'fr' },
    });
    await handlers.language(i, { lang, store });
    assertCard(i, lang, 'wrongLanguage');
  }
});

test('expired interactions answer with what happened and the one next step', async () => {
  for (const lang of LANGS) {
    const store = storeWith(lang);

    const back = fake({ guildId: GUILD, isButton: () => true, customId: flow.BACK_ID });
    flow.dropState(back);
    await flow.handleFlow(back, { store });
    assertCard(back, lang, 'expired');

    const wall = fake({ guildId: GUILD, isButton: () => true, customId: 'wall:check:missing-wall:0' });
    await handleWallButton(wall, { store, lang });
    assertCard(wall, lang, 'wallExpired');

    const check = fake({ guildId: GUILD, isButton: () => true, customId: 'check:again:missing-token' });
    await handleQuickCheck(check, { store, lang });
    assertCard(check, lang, 'checkExpired');

    const confirm = fake({ guildId: GUILD, isButton: () => true, customId: 'confirm:dead' });
    await handleUiInteraction(confirm, { store });
    assertCard(confirm, lang, 'expired');

    const ticket = expiredSpec(lang);
    const copy = failureCopy(lang, 'ticketExpired');
    assert.equal(ticket.pages[0].intro, copy.what);
    assert.equal(ticket.pages[0].sections[0].value, copy.next);
  }
});

test('missing permission to post gets one clear card in both languages', async () => {
  for (const lang of LANGS) {
    const store = storeWith(lang);
    const pageId = registerPage({
      kind: 'announce',
      userId: 'u1',
      pages: 1,
      data: { title: 'News', text: 'A short note for everyone.', channelId: 'missing', userId: 'u1', lang },
      render: () => ({}),
    });
    const guild = {
      id: GUILD,
      channels: { cache: new Map(), fetch: async () => new Map() },
    };
    const i = fake({
      guildId: GUILD,
      guild,
      customId: `announce:post:${pageId}`,
    });
    await postAnnouncement(i, { lang, store });
    assertCard(i, lang, 'permissionPost');
  }
});

test('assistant limits and model quota name a retry, never support', async () => {
  for (const lang of LANGS) {
    const memberStore = { assistantAsk: () => ({ ok: false, reason: 'member', retryAfterMs: 5 * 60_000 }) };
    const member = await askAssistant({ question: 'What is the price?', env: {}, store: memberStore, failureLang: lang });
    assert.equal(member.ok, false);
    assert.equal(member.failureKind, 'assistantMember');
    const memberCopy = failureCopy(lang, 'assistantMember', { minutes: 5 });
    assert.ok(member.text.includes(memberCopy.what));
    assert.ok(member.text.includes(memberCopy.next));
    assert.doesNotMatch(member.text, /\/support/);
    const payload = buildPanelPayload(answerSpec(member.lang, member), 0, null);
    assert.equal(payload.flags, PANEL_FLAGS);
    assert.ok(JSON.stringify(payload).includes(memberCopy.what));
    assert.ok(JSON.stringify(payload).includes(memberCopy.next));

    const serverStore = { assistantAsk: () => ({ ok: false, reason: 'server', retryAfterMs: 3_600_000 }) };
    const server = await askAssistant({ question: 'What is the price?', env: {}, store: serverStore, failureLang: lang });
    assert.equal(server.ok, false);
    assert.equal(server.failureKind, 'assistantServer');
    const serverCopy = failureCopy(lang, 'assistantServer');
    assert.ok(server.text.includes(serverCopy.what));
    assert.ok(server.text.includes(serverCopy.next));
    assert.doesNotMatch(server.text, /\/support/);

    const quotaFetch = async () => ({
      ok: false,
      status: 429,
      headers: { get: (name) => (String(name).toLowerCase() === 'retry-after' ? '120' : null) },
      json: async () => ({}),
    });
    const quota = await askAssistant({
      question: 'What is the price?',
      env: { GEMINI_API_KEY: 'test-key' },
      store: null,
      fetchImpl: quotaFetch,
      failureLang: lang,
    });
    assert.equal(quota.ok, false);
    assert.equal(quota.failureKind, 'modelLimit');
    const quotaCopy = failureCopy(lang, 'modelLimit', { minutes: 2 });
    assert.ok(quota.text.includes(quotaCopy.what));
    assert.ok(quota.text.includes(quotaCopy.next));
    assert.doesNotMatch(quota.text, /\/support/);
    assert.doesNotMatch(quota.text, /429|quota|GEMINI/i);
  }
});

test('German server text never leaks into a German failure reply', async () => {
  const store = storeWith('de');
  const i = fake({ guildId: GUILD });
  flow.setState(i, {
    flow: 'build',
    step: 4,
    answers: { style: 'quiet', about: 'Frisches Brot jeden Tag', language: 'de' },
  });
  await flow.runBuild(i, {
    lang: 'de',
    site: {
      async build() {
        return { ok: false, reason: 'badUrl', said: 'UPSTREAM_ERR_42 badUrl timeout at worker.js:12' };
      },
    },
  });
  const body = assertCard(i, 'de', 'address');
  assert.ok(!body.includes('UPSTREAM_ERR_42'), 'raw server text leaked');
  assert.ok(!body.includes('worker.js'), 'a stack trace leaked');
  assert.ok(!body.includes('Next step:'), 'English next step leaked');
  assert.ok(!body.includes('Try again'), 'English button leaked');
});

test('a German member locale with no guild language gets German failures', async () => {
  const store = createStore({ memory: true });
  const g = 'g-locale';
  const modal = fake({
    guildId: g,
    locale: 'de-DE',
    isModalSubmit: () => true,
    customId: `${flow.MODAL_ID}:upgrade:url`,
    fields: { getTextInputValue: () => 'example.com' },
  });
  await flow.handleFlow(modal, { store });
  const body = sent(modal);
  const de = failureCopy('de', 'address');
  const en = failureCopy('en', 'address');
  assert.ok(body.includes(de.what));
  assert.ok(body.includes(de.next));
  assert.ok(!body.includes(en.what));
  assert.ok(!body.includes(en.next));
  assert.ok(!body.includes('Next step:'));

  const expired = fake({ guildId: g, locale: 'de-DE', isButton: () => true, customId: 'confirm:dead' });
  await handleUiInteraction(expired, { store });
  const expiredBody = sent(expired);
  assert.ok(expiredBody.includes(failureCopy('de', 'expired').what));
  assert.ok(expiredBody.includes(failureCopy('de', 'expired').next));
  assert.ok(!expiredBody.includes('Next step:'));
});

test('site failure classification maps raw reasons to known kinds', () => {
  assert.equal(siteFailureKind({ reason: 'noKey' }), 'noKey');
  assert.equal(siteFailureKind({ reason: 'timeout' }), 'siteTimeout');
  assert.equal(siteFailureKind({ reason: 'busy', said: 'The page is behind a login.' }), 'siteLogin');
  assert.equal(siteFailureKind({ status: 429 }), 'rateLimit');
  assert.equal(siteFailureKind({ status: 404 }), 'siteNotFound');
  assert.equal(siteFailureKind({ reason: 'badUrl' }, 'upgrade'), 'address');
  assert.equal(siteFailureKind({ said: 'This language is not supported' }), 'wrongLanguage');
  assert.equal(siteFailureKind({ said: 'The free plan has no site drafts left' }), 'freeSites');
});
