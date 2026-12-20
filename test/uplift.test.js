// v1.31.0: the site brief, the plan card, the referral card and /help.
// No network and no Discord: the store is in memory and every reply is captured.

import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageFlags } from 'discord.js';

import { createStore } from '../src/store.js';
import { handlers as general } from '../src/commands/general.js';
import { brief, plan, referral } from '../src/commands/uplift.js';
import {
  MAX_BRIEFS,
  MODAL_ID,
  PLAN_ID,
  addBrief,
  briefsOf,
  handleBriefInteraction,
  latestBrief,
  monthStart,
  monthlyBriefs,
  planPayload,
  validateBrief,
} from '../src/features/briefs.js';
import {
  CONTACT_EMAIL,
  PARTNER_CODE,
  PLAN_KEYS,
  PLANS,
  cleanCode,
  codeValid,
  planLine,
  priceText,
} from '../src/features/plans.js';
import { referralCode } from '../src/features/share.js';
import { CHECK_COOLDOWN_MS, cooldownWait } from '../src/guards.js';
import { COMMAND_COUNT, docsGaps } from '../src/features/command-docs.js';
import { payloads } from '../src/commands/definitions.js';
import { strings } from '../src/i18n.js';
import { helpView } from '../src/features/help-pages.js';
import { VERSION } from '../src/ui/theme.js';

const GUILD = '1580588452624212041';
const USER = '111111111111111111';
const E = MessageFlags.Ephemeral;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const text = (payload) => JSON.stringify(payload);
const bodyOf = (payload) => {
  const embed = payload?.embeds?.[0];
  if (!embed) return JSON.stringify(payload ?? {});
  const json = embed.toJSON ? embed.toJSON() : embed;
  return JSON.stringify({ title: json.title, description: json.description, fields: json.fields ?? [] });
};

function member(staff = false) {
  return { permissions: { has: () => staff }, roles: { highest: null, cache: new Map() } };
}

function modalInteraction(values = {}) {
  const sent = [];
  const thread = { id: 'thread-1', sent: [], send: async (payload) => (thread.sent.push(payload), payload) };
  const interaction = {
    guildId: GUILD,
    user: { id: USER, username: 'ada' },
    channelId: 'chan-1',
    channel: { threads: { create: async () => thread } },
    fields: { getTextInputValue: (id) => values[id] ?? '' },
    isModalSubmit: () => true,
    customId: MODAL_ID,
    reply: async (payload) => (sent.push(payload), payload),
  };
  return { interaction, sent, thread };
}

// ---------------------------------------------------------------- the plans

test('the four plans carry the prices of the offer', () => {
  assert.deepEqual(PLAN_KEYS, ['free', 'premium', 'max', 'code']);
  assert.equal(PLANS.premium.price, 24.99);
  assert.equal(PLANS.premium.sites, 5);
  assert.equal(PLANS.max.price, 49.99);
  assert.equal(PLANS.max.sites, null);
  assert.equal(PLANS.code.price, 19);
  assert.equal(PLANS.free.price, 0);
  assert.equal(priceText('en', 24.99), '24.99 EUR');
  assert.equal(priceText('de', 24.99), '24,99 EUR');
  assert.equal(priceText('en', 0), strings.en.plan.freePrice);
  for (const key of PLAN_KEYS) {
    const line = planLine('en', key);
    assert.ok(line.includes(strings.en.plan.name[key]), `${key}: no name`);
    assert.doesNotMatch(line, EMOJI);
  }
  assert.match(planLine('en', 'premium'), /24\.99 EUR a month/);
  assert.match(planLine('de', 'premium'), /24,99 EUR im Monat/);
  assert.match(planLine('en', 'max'), /unlimited/);
  assert.match(planLine('en', 'code'), /19\.00 EUR once/);
});

// ---------------------------------------------------------------- the code

test('a referral code is UP- plus five characters, and case does not matter', () => {
  assert.equal(codeValid('UP-1ED82'), true);
  assert.equal(codeValid(' up-1ed82 '), true);
  assert.equal(codeValid('UP-12'), false);
  assert.equal(codeValid(''), false);
  assert.equal(cleanCode(' up-1ed82 '), 'UP-1ED82');
  assert.equal(PARTNER_CODE, 'UP-1ED82');
  assert.equal(referralCode(GUILD, USER), `UP-${referralCode(GUILD, USER).slice(3)}`);
  assert.match(referralCode(GUILD, USER), /^UP-[A-F0-9]{5}$/);
});

test('the three checks share one slow down, ten seconds each', () => {
  const store = createStore({ memory: true });
  assert.equal(CHECK_COOLDOWN_MS, 10_000);
  assert.equal(cooldownWait(store, GUILD, USER, 'score'), null, 'the first check runs');
  const wait = cooldownWait(store, GUILD, USER, 'score');
  assert.ok(wait >= 1 && wait <= 10, `the wait is ${wait} seconds`);
  assert.equal(cooldownWait(store, GUILD, USER, 'audit'), null, 'each command has its own clock');
  assert.equal(cooldownWait(null, GUILD, USER, 'score'), null, 'a store without the table never blocks');
});

// ---------------------------------------------------------------- the brief

test('a wrong brief gives one clear line for each wrong field, in both languages', () => {
  const problems = validateBrief({ name: 'a', what: 'short', look: '', email: 'nope', lang: 'en' });
  assert.equal(problems.length, 4);
  assert.deepEqual(problems, [
    strings.en.brief.problemName,
    strings.en.brief.problemWhat,
    strings.en.brief.problemLook,
    strings.en.brief.problemEmail,
  ]);
  const german = validateBrief({ name: 'a', what: 'short', look: '', email: 'nope', lang: 'de' });
  assert.deepEqual(german, [
    strings.de.brief.problemName,
    strings.de.brief.problemWhat,
    strings.de.brief.problemLook,
    strings.de.brief.problemEmail,
  ]);
  assert.deepEqual(validateBrief({ name: 'Ada Shop', what: 'A shop for bread and cake.', look: 'warm', email: 'ada@example.com' }), []);
});

test('a brief is saved once, with the free plan, and the list stays capped', () => {
  const store = createStore({ memory: true });
  const brief = addBrief(store, GUILD, USER, {
    name: 'Ada Shop',
    what: 'Bread and cake, six days a week.',
    look: 'warm and quiet',
    email: 'ada@example.com',
    threadId: 't-1',
  });
  assert.equal(brief.id, 1);
  assert.equal(brief.plan, 'free');
  assert.equal(brief.userId, USER);
  assert.equal(brief.threadId, 't-1');
  assert.equal(briefsOf(store, GUILD, USER).length, 1);
  assert.equal(latestBrief(store, GUILD, USER).name, 'Ada Shop');

  for (let index = 0; index < MAX_BRIEFS + 5; index += 1) {
    addBrief(store, GUILD, USER, { name: `Site ${index}`, what: 'One line about it.', look: 'quiet', email: 'ada@example.com' });
  }
  assert.equal(briefsOf(store, GUILD, USER).length, MAX_BRIEFS);
});

test('the month count starts on the first of the month', () => {
  const now = Date.UTC(2026, 11, 14);
  const inside = { at: Date.UTC(2026, 11, 1) };
  const before = { at: Date.UTC(2026, 10, 28) };
  assert.equal(monthStart(now), Date.UTC(2026, 11, 1));
  assert.deepEqual(monthlyBriefs([inside, before], now), [inside]);
});

test('/brief opens the form, and the form is short and clear', async () => {
  let modal = null;
  await brief({ showModal: (value) => (modal = value) }, { lang: 'en' });
  const json = modal.toJSON();
  assert.equal(json.custom_id, MODAL_ID);
  assert.equal(json.title, strings.en.brief.modalTitle);
  assert.equal(json.components.length, 4, 'four fields');
  assert.deepEqual(
    json.components.map((row) => row.components[0].custom_id),
    ['brief_name', 'brief_what', 'brief_look', 'brief_email'],
  );
  for (const row of json.components) assert.equal(row.components[0].required, true);
});

test('the form saves the brief, opens a private thread and posts one card there', async () => {
  const store = createStore({ memory: true });
  const { interaction, sent, thread } = modalInteraction({
    brief_name: 'Ada Shop',
    brief_what: 'Bread and cake, six days a week.',
    brief_look: 'warm and quiet',
    brief_email: 'ada@example.com',
  });
  const handled = await handleBriefInteraction(interaction, { store, lang: 'en' });
  assert.equal(handled, true);
  assert.equal(briefsOf(store, GUILD, USER).length, 1);
  assert.equal(sent[0].flags, E, 'the answer to the member is private');
  assert.match(bodyOf(sent[0]), /thread-1/, 'the card names the thread');
  assert.equal(thread.sent.length, 1, 'one card in the thread');
  const card = bodyOf(thread.sent[0]);
  assert.match(card, /Ada Shop/);
  assert.match(card, /warm and quiet/);
  assert.match(card, /ada@example\.com/);
  assert.match(card, /Free/);
  assert.match(thread.sent[0].components.map((row) => row.toJSON().components[0].custom_id).join(' '), new RegExp(`${PLAN_ID}:1`));
});

test('a wrong form comes back as one error card and saves nothing', async () => {
  const store = createStore({ memory: true });
  const { interaction, sent } = modalInteraction({ brief_name: 'a', brief_what: 'no', brief_look: '', brief_email: 'x' });
  await handleBriefInteraction(interaction, { store, lang: 'en' });
  assert.equal(sent[0].embeds[0].toJSON().color, 0xb04a3f, 'an error card is red');
  assert.equal(briefsOf(store, GUILD, USER).length, 0);
});

test('with no thread the brief is still saved, and the card says so', async () => {
  const store = createStore({ memory: true });
  const sent = [];
  const interaction = {
    guildId: GUILD,
    user: { id: USER, username: 'ada' },
    channel: { threads: { create: async () => { throw new Error('no permission'); } } },
    fields: {
      getTextInputValue: (id) =>
        ({ brief_name: 'Ada Shop', brief_what: 'Bread and cake, six days a week.', brief_look: 'warm', brief_email: 'ada@example.com' })[id] ?? '',
    },
    isModalSubmit: () => true,
    customId: MODAL_ID,
    reply: async (payload) => (sent.push(payload), payload),
  };
  await handleBriefInteraction(interaction, { store, lang: 'en' });
  assert.equal(briefsOf(store, GUILD, USER).length, 1);
  assert.match(bodyOf(sent[0]), /could not open a private thread/);
});

test('the free plan holds one draft a month, and a paid plan opens the form again', async () => {
  const store = createStore({ memory: true });
  const filled = { brief_name: 'Ada Two', brief_what: 'A portfolio of quiet work.', brief_look: 'clean', brief_email: 'ada@example.com' };
  const make = () => modalInteraction(filled);

  addBrief(store, GUILD, USER, { name: 'Ada Shop', what: 'Bread and cake, six days a week.', look: 'warm', email: 'ada@example.com', plan: 'free' });
  const blocked = make();
  await handleBriefInteraction(blocked.interaction, { store, lang: 'en' });
  assert.equal(store.meta(GUILD).briefs[USER].length, 1, 'nothing is saved over the limit');
  assert.match(bodyOf(blocked.sent[0]), /free plan holds 1 site draft/);

  store.meta(GUILD).briefs[USER][0].plan = 'premium';
  const allowed = make();
  await handleBriefInteraction(allowed.interaction, { store, lang: 'en' });
  assert.equal(store.meta(GUILD).briefs[USER].length, 2, 'a paid plan opens the form again');
});

test('the plan picker saves the choice, and only the owner or staff may use it', async () => {
  const store = createStore({ memory: true });
  const saved = addBrief(store, GUILD, USER, {
    name: 'Ada Shop',
    what: 'Bread and cake, six days a week.',
    look: 'warm',
    email: 'ada@example.com',
  });
  const made = [];
  const pick = (values, memberOf) => ({
    guildId: GUILD,
    user: { id: USER },
    member: memberOf,
    customId: `${PLAN_ID}:${saved.id}`,
    values,
    isStringSelectMenu: () => true,
    update: async (payload) => (made.push(payload), payload),
    reply: async (payload) => (made.push(payload), payload),
  });

  await handleBriefInteraction(pick(['premium'], member(false)), { store, lang: 'en' });
  assert.equal(latestBrief(store, GUILD, USER).plan, 'premium');
  assert.match(bodyOf(made.at(-1)), /Premium/);

  const before = latestBrief(store, GUILD, USER).plan;
  await handleBriefInteraction(pick(['max'], member(false)), { store, lang: 'en' });
  // The same member may change the plan again.
  assert.equal(latestBrief(store, GUILD, USER).plan, 'max');
  assert.notEqual(before, 'max');

  const stranger = { ...pick(['code'], member(false)), user: { id: '999' } };
  await handleBriefInteraction(stranger, { store, lang: 'en' });
  assert.equal(latestBrief(store, GUILD, USER).plan, 'max', 'a stranger may not change it');

  const bad = pick(['nonsense'], member(false));
  await handleBriefInteraction(bad, { store, lang: 'en' });
  assert.equal(latestBrief(store, GUILD, USER).plan, 'max', 'an unknown plan changes nothing');
});

test('the router leaves a press that is not the brief alone', async () => {
  const store = createStore({ memory: true });
  const other = { guildId: GUILD, isButton: () => true, customId: 'other', isModalSubmit: () => false, isStringSelectMenu: () => false };
  assert.equal(await handleBriefInteraction(other, { store, lang: 'en' }), false);
});

// ---------------------------------------------------------------- the plan

test('/plan shows the plan, the month and all four plans, in both languages', () => {
  const store = createStore({ memory: true });
  addBrief(store, GUILD, USER, { name: 'Ada Shop', what: 'Bread and cake, six days a week.', look: 'warm', email: 'ada@example.com', plan: 'premium' });
  addBrief(store, GUILD, USER, { name: 'Ada Two', what: 'A small portfolio of work.', look: 'clean', email: 'ada@example.com', plan: 'premium' });
  for (const lang of ['en', 'de']) {
    const payload = planPayload(lang, { brief: latestBrief(store, GUILD, USER), used: 2 });
    const body = bodyOf(payload);
    assert.match(body, /2/, 'the used count');
    assert.match(body, new RegExp(strings[lang].plan.name.premium));
    assert.match(body, new RegExp(strings[lang].plan.name.max));
    assert.match(body, new RegExp(strings[lang].plan.name.code));
    assert.ok(body.includes(CONTACT_EMAIL), 'the contact address');
    assert.doesNotMatch(body, EMOJI);
    assert.equal(payload.components.length, 1);
  }
});

test('/plan answers with one private card, and a member may not read another plan', async () => {
  const store = createStore({ memory: true });
  const sent = [];
  const mine = {
    guildId: GUILD,
    user: { id: USER },
    member: member(false),
    options: { getUser: () => null },
    reply: async (payload) => (sent.push(payload), payload),
  };
  await plan(mine, { lang: 'en', store });
  assert.equal(sent[0].flags, E);
  assert.match(bodyOf(sent[0]), /No brief yet/);

  const other = {
    ...mine,
    options: { getUser: () => ({ id: '999' }) },
    reply: async (payload) => (sent.push(payload), payload),
  };
  await plan(other, { lang: 'en', store });
  assert.equal(sent.at(-1).embeds[0].toJSON().color, 0xb04a3f, 'a member gets an error card');

  const staff = { ...other, member: member(true) };
  await plan(staff, { lang: 'en', store });
  assert.equal(sent.at(-1).embeds[0].toJSON().color, 0xe6d6b8, 'staff get the card');
});

// ------------------------------------------------------------- the referral

test('/referral shows the code, the partner code and the count', async () => {
  const store = createStore({ memory: true });
  const sent = [];
  const interaction = {
    guildId: GUILD,
    user: { id: USER },
    options: { getString: () => null },
    reply: async (payload) => (sent.push(payload), payload),
  };
  await referral(interaction, { lang: 'en', store });
  const body = bodyOf(sent[0]);
  assert.ok(body.includes(referralCode(GUILD, USER)), 'the own code');
  assert.ok(body.includes(PARTNER_CODE), 'the partner code');
  assert.ok(body.includes(CONTACT_EMAIL));
  assert.equal(sent[0].flags, E);
  assert.equal(sent[0].components[0].toJSON().components[0].style, 5, 'a link button');
});

test('a friend code is saved once, and never twice', async () => {
  const store = createStore({ memory: true });
  const sent = [];
  const withCode = (code) => ({
    guildId: GUILD,
    user: { id: USER },
    options: { getString: () => code },
    reply: async (payload) => (sent.push(payload), payload),
  });
  await referral(withCode(PARTNER_CODE), { lang: 'en', store });
  assert.match(bodyOf(sent[0]), /Code saved/);
  assert.equal(store.referralCount(GUILD, PARTNER_CODE), 1);

  store.rateMark(GUILD, `referral:${USER}`, 0);
  await referral(withCode(PARTNER_CODE), { lang: 'en', store });
  assert.match(bodyOf(sent.at(-1)), /already used/);
  assert.equal(store.referralCount(GUILD, PARTNER_CODE), 1);
});

test('a wrong code, an own code and a quick second try each get a clear card', async () => {
  const store = createStore({ memory: true });
  const sent = [];
  const withCode = (code) => ({
    guildId: GUILD,
    user: { id: USER },
    options: { getString: () => code },
    reply: async (payload) => (sent.push(payload), payload),
  });
  await referral(withCode('nope'), { lang: 'en', store });
  assert.match(bodyOf(sent[0]), /not an Uplift code/);

  store.rateMark(GUILD, `referral:${USER}`, 0);
  await referral(withCode(referralCode(GUILD, USER)), { lang: 'en', store });
  assert.match(bodyOf(sent.at(-1)), /your own code/);

  store.rateMark(GUILD, `referral:${USER}`, 0);
  await referral(withCode(PARTNER_CODE), { lang: 'en', store });
  const count = sent.length;
  await referral(withCode(PARTNER_CODE), { lang: 'en', store });
  assert.equal(sent.length, count + 1);
  assert.match(bodyOf(sent.at(-1)), /Wait a few seconds/);
});

// ---------------------------------------------------------------- the help

test('/help answers with the five start commands, in both languages, and it is registered', async () => {
  assert.ok(payloads.has('help'));
  assert.equal(COMMAND_COUNT, 95);
  assert.equal(payloads.size, 95);
  assert.deepEqual(docsGaps(['help', 'brief', 'plan', 'referral']), []);

  for (const lang of ['en', 'de']) {
    const store = createStore({ memory: true });
    store.setLanguage(GUILD, lang);
    const sent = [];
    const interaction = {
      guildId: GUILD,
      user: { id: USER },
      member: member(false),
      reply: async (payload) => (sent.push(payload), payload),
    };
    await general.help(interaction, { lang, store });
    const payload = sent[0];
    assert.equal(payload.flags, E | MessageFlags.IsComponentsV2, `${lang}: private container`);
    assert.equal(payload.embeds, undefined, `${lang}: a container has no embed`);
    assert.ok(payload.components.length >= 1, `${lang}: no card`);
    assert.match(text(payload), /\/setup-check/);
    assert.ok(text(payload).includes(`Uplift · v${VERSION}`), `${lang}: no footer`);
    const view = helpView(lang, 'home', { guildLang: lang });
    assert.equal(text(payload.components), JSON.stringify(view.components), `${lang}: the reply differs from the help view`);
    assert.equal(text(payload.files), JSON.stringify(view.files), `${lang}: the pictures differ`);
    assert.doesNotMatch(text(payload), EMOJI);
  }
});

test('every new text exists in English and German', () => {
  for (const key of ['brief', 'plan', 'referral']) {
    assert.deepEqual(Object.keys(strings.en[key]).sort(), Object.keys(strings.de[key]).sort(), `${key}: en and de differ`);
  }
  for (const name of ['help', 'brief', 'plan', 'referral']) {
    const example = strings.en.help.commands[name];
    assert.ok(example?.example?.startsWith('/'), `${name}: no English example`);
    assert.ok(strings.de.help.commands[name]?.example?.startsWith('/'), `${name}: no German example`);
  }
});
