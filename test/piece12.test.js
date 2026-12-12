// Piece 12 (v1.13.0): the ticket categories, the three form steps, the summary
// card, the claim/close rules, the per-category count and the DM.
// No Discord connection and no network: the guild, the thread and the client are
// fakes.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  CANCEL_ID,
  CLAIM_ID,
  FORM_ID,
  ICONS,
  MAX,
  OPEN_ID,
  PICKER_ID,
  REOPEN_ID,
  SHUT_FORM_ID,
  SHUT_ID,
  SKIP_ID,
  STEPS,
  STEP_ID,
  TICKET_CATEGORIES,
  berlinTime,
  cardSections,
  closeModal,
  draftKey,
  dropDraft,
  formModal,
  handleTicketFlow,
  pickerSpec,
  reasonFrom,
  recentSpec,
  stepSpec,
  threadTitle,
  ticketCardSpec,
  thanksSpec,
} from '../src/features/ticket-flow.js';
import { createTicketLog, claimRules, closeRules, countByCategory, reopenRules, REASONS } from '../src/features/ticket-log.js';
import { buildPanelPayload } from '../src/ui/panel.js';
import { t } from '../src/i18n.js';

const LANGS = ['en', 'de'];
const USER = { id: 'u1', username: 'ada', tag: 'ada#1' };
const ADMIN = { id: 'm9', permissions: { has: () => true }, roles: { cache: new Map() } };
const MEMBER = { id: 'u1', permissions: { has: () => false }, roles: { cache: new Map() } };

function json(payload = {}) {
  return JSON.parse(JSON.stringify(payload));
}

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-tickets-'));
}

function fakeThread() {
  const sent = [];
  return {
    id: 't1',
    name: '',
    sent,
    locked: false,
    members: { add: async () => {} },
    async send(payload) {
      sent.push(payload);
      return { id: `m${sent.length}` };
    },
    async setLocked(value) {
      this.locked = Boolean(value);
    },
  };
}

function fakeGuild(thread = fakeThread()) {
  const support = { id: 'c-support', name: 'support', threads: { create: async (options) => {
    thread.name = options.name;
    return thread;
  } } };
  return {
    id: 'g1',
    support,
    thread,
    channels: { cache: new Map([['c-support', support]]) },
    roles: { cache: new Map([['r-admin', { id: 'r-admin', name: 'Admin' }]]) },
    members: { cache: new Map([['m9', { id: 'm9', roles: { cache: new Map([['r-admin', {}]]) } }]]) },
  };
}

function fakeClient() {
  const dms = [];
  return {
    dms,
    users: {
      fetch: async (id) => ({
        id,
        send: async (payload) => {
          dms.push(payload);
          return payload;
        },
      }),
    },
  };
}

function button(customId, { guild = fakeGuild(), member = ADMIN, user = USER } = {}) {
  const state = {
    customId,
    guildId: guild.id,
    guild,
    user,
    member,
    replied: null,
    updated: null,
    modal: null,
    deferred: false,
    edited: null,
    channel: guild.thread,
    isButton: () => true,
    isStringSelectMenu: () => false,
    isModalSubmit: () => false,
    async reply(payload) {
      state.replied = payload;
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
    message: {
      async edit(payload) {
        state.edited = payload;
        return payload;
      },
    },
  };
  return state;
}

// The fake objects keep their state in a closure, so the kind is set on the same
// object and never on a copy.
function select(customId, value, options = {}) {
  const fake = button(customId, options);
  fake.isButton = () => false;
  fake.isStringSelectMenu = () => true;
  fake.values = [value];
  return fake;
}

function modal(customId, value, options = {}) {
  const fake = button(customId, options);
  fake.isButton = () => false;
  fake.isModalSubmit = () => true;
  fake.fields = { getTextInputValue: () => value };
  return fake;
}

function modalReason(customId, reason, options = {}) {
  const fake = button(customId, options);
  fake.isButton = () => false;
  fake.isModalSubmit = () => true;
  fake.fields = { getField: () => ({ values: [reason] }) };
  return fake;
}

const STORE = { language: () => 'en' };

// ------------------------------------------------------------------ picker

test('the ticket button opens the picker: six categories, one select, a Cancel', () => {
  for (const lang of LANGS) {
    const spec = pickerSpec(lang);
    const payload = json(buildPanelPayload(spec, 0, null));
    const text = JSON.stringify(payload.components);
    assert.equal(payload.components[0].type, 17, `${lang}: no container`);
    const menu = payload.components[0].components.find((entry) => JSON.stringify(entry).includes(PICKER_ID));
    assert.ok(menu, `${lang}: no category select`);
    assert.deepEqual(menu.components[0].options.map((option) => option.value), TICKET_CATEGORIES);
    assert.equal(menu.components[0].options.length, 6);
    assert.ok(text.includes(CANCEL_ID), `${lang}: no cancel button`);
  }
});

test('the door button runs through the ticket flow, not the old room', async () => {
  const interaction = button(OPEN_ID);
  const handled = await handleTicketFlow(interaction, { store: STORE, dir: tempDir() });
  assert.equal(handled, true);
  assert.match(JSON.stringify(interaction.replied), /ticket:cat/);
});

// ------------------------------------------------------------- the steps

test('each step says where it is, has a Cancel, and the link step has a Skip', () => {
  for (const lang of LANGS) {
    const draft = { category: 'bug', what: 'It breaks', details: '', link: '' };
    for (const [index, step] of STEPS.entries()) {
      const spec = stepSpec(lang, step, draft);
      const payload = json(buildPanelPayload(spec, 0, null));
      const text = JSON.stringify(payload.components);
      const where = t(lang, 'ticketForm.of', { step: index + 1, steps: 3 }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      assert.match(text, new RegExp(where), `${lang}: step ${step} does not say where it is`);
      assert.ok(text.includes(CANCEL_ID), `${lang}: step ${step} has no Cancel`);
      assert.ok(text.includes(`${STEP_ID}:${step}`), `${lang}: step ${step} has no form button`);
      assert.ok(!text.includes('expired'), `${lang}: a stray line`);
    }
    const last = JSON.stringify(json(buildPanelPayload(stepSpec(lang, 'link', draft), 0, null)).components);
    assert.ok(last.includes(SKIP_ID), `${lang}: the link step has no Skip`);
    for (const step of STEPS) {
      const modal = json(formModal(lang, step).toJSON());
      assert.equal(modal.custom_id, `${FORM_ID}:${step}`);
      const field = modal.components[0].components[0];
      assert.equal(field.required, true, `${lang}: ${step} is not required`);
      assert.equal(field.max_length, MAX[step], `${lang}: ${step} has the wrong limit`);
    }
    assert.equal(MAX.what, 100);
    assert.equal(MAX.details, 1500);
  }
});

test('the three steps run in order and hand the answers over', async () => {
  const guild = fakeGuild();
  const dir = tempDir();
  const picked = select(PICKER_ID, 'bug', { guild });
  assert.equal(await handleTicketFlow(picked, { store: STORE, dir }), true);
  assert.match(JSON.stringify(picked.updated), /1/);
  assert.ok(JSON.stringify(picked.updated).includes(t('en', 'ticketForm.of', { step: 1, steps: 3 })));

  const first = modal(`${FORM_ID}:what`, 'It breaks on my phone', { guild });
  assert.equal(await handleTicketFlow(first, { store: STORE, dir }), true);
  assert.ok(JSON.stringify(first.replied).includes(t('en', 'ticketForm.of', { step: 2, steps: 3 })));

  const second = modal(`${FORM_ID}:details`, 'The grid is broken under 400 px.', { guild });
  assert.equal(await handleTicketFlow(second, { store: STORE, dir }), true);
  assert.ok(JSON.stringify(second.replied).includes(t('en', 'ticketForm.of', { step: 3, steps: 3 })));

  // A link that does not start with http is refused, and the step stays.
  const bad = modal(`${FORM_ID}:link`, 'example.com', { guild });
  assert.equal(await handleTicketFlow(bad, { store: STORE, dir }), true);
  assert.match(JSON.stringify(bad.replied), /http/);
  assert.equal(guild.thread.sent.length, 0, 'no room for a bad link');

  // Skip goes on without a link and opens the room.
  const skip = button(SKIP_ID, { guild });
  assert.equal(await handleTicketFlow(skip, { store: STORE, dir }), true);
  // Piece 43: the card, the thank-you panel, and the questions of this ticket.
  assert.equal(guild.thread.sent.length, 3, 'card, thanks panel and the three questions');
  assert.match(JSON.stringify(guild.thread.sent[2]), /intake:open/);
  dropDraft(draftKey(skip));
});

test('a cancel drops the draft and says so', async () => {
  const guild = fakeGuild();
  const dir = tempDir();
  const pick = select(PICKER_ID, 'idea', { guild });
  await handleTicketFlow(pick, { store: STORE, dir });
  const cancel = button(CANCEL_ID, { guild });
  assert.equal(await handleTicketFlow(cancel, { store: STORE, dir }), true);
  assert.match(JSON.stringify(cancel.updated), /Cancelled|cancel/i);
  assert.equal(guild.thread.sent.length, 0);
});

// -------------------------------------------------------------- the room

test('the room is a private thread with the title of the piece', async () => {
  const guild = fakeGuild();
  const dir = tempDir();
  const log = createTicketLog({ dir });
  const pick = select(PICKER_ID, 'apply', { guild });
  await handleTicketFlow(pick, { store: STORE, dir });
  await handleTicketFlow(modal(`${FORM_ID}:what`, 'A build for my coffee shop', { guild }), { store: STORE, dir });
  await handleTicketFlow(modal(`${FORM_ID}:details`, 'Small page, fast, one page.', { guild }), { store: STORE, dir });
  await handleTicketFlow(modal(`${FORM_ID}:link`, 'https://example.com', { guild }), { store: STORE, dir });

  assert.equal(guild.thread.name, '[apply] · A build for my coffee shop · ada');
  assert.equal(threadTitle({ category: 'apply', what: 'A build for my coffee shop' }, USER), guild.thread.name);
  assert.equal(guild.thread.locked, false);

  const entry = log.recent(1)[0];
  assert.equal(entry.category, 'apply');
  assert.equal(entry.userId, 'u1');
  assert.equal(entry.link, 'https://example.com');
  assert.equal(entry.claimedBy, null);
  assert.equal(entry.closedAt, null);
  assert.deepEqual(log.perCategory(), { apply: 1, help: 0, bug: 0, billing: 0, idea: 0, other: 0 });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the card reads line by line: icon, requester, what, details, link, Berlin time', () => {
  const ticket = {
    id: 7,
    category: 'billing',
    userId: 'u1',
    username: 'ada',
    what: 'A refund for the build',
    details: 'I paid twice on Monday.',
    link: 'https://example.com/invoice',
    openedAt: Date.parse('2026-12-11T09:30:00Z'),
    claimedBy: 'm9',
    closedAt: null,
    reason: null,
  };
  for (const lang of LANGS) {
    const spec = ticketCardSpec(lang, ticket);
    const payload = json(buildPanelPayload(spec, 0, null));
    const text = JSON.stringify(payload.components);
    assert.equal(payload.components[0].accent_color, 0xe6d6b8, `${lang}: no gold accent`);
    assert.ok(text.includes(ICONS.billing), `${lang}: no category icon`);
    assert.ok(text.includes('<@u1>'), `${lang}: no requester`);
    assert.ok(text.includes('A refund for the build'), `${lang}: no what line`);
    assert.ok(text.includes('I paid twice on Monday.'), `${lang}: no details`);
    assert.ok(text.includes('https://example.com/invoice'), `${lang}: no link`);
    assert.ok(text.includes('10:30'), `${lang}: no Berlin time`);
    assert.ok(text.includes('<@m9>'), `${lang}: no claim line`);
    assert.ok(text.includes(`#7`), `${lang}: no ticket number`);
    assert.equal(cardSections(lang, ticket).length, 7);
    const claim = spec.buttons[0].components[0].toJSON();
    assert.equal(claim.disabled, true, `${lang}: the claim button stays open`);
    const shut = spec.buttons[0].components[1].toJSON();
    assert.equal(shut.custom_id, `${SHUT_ID}:7`);
    const reopen = spec.buttons[0].components[2].toJSON();
    assert.equal(reopen.custom_id, `${REOPEN_ID}:7`);
    assert.equal(reopen.disabled, true, `${lang}: reopen is on while the ticket is open`);
  }
});

test('the thanks panel carries the number and a Close button for the person', () => {
  for (const lang of LANGS) {
    const payload = json(buildPanelPayload(thanksSpec(lang, { id: 12, userId: 'u1', openedAt: Date.now() }), 0, null));
    const text = JSON.stringify(payload.components);
    assert.ok(text.includes('12'), `${lang}: no ticket number`);
    assert.ok(text.includes(`${SHUT_ID}:12`), `${lang}: no close button`);
    assert.match(berlinTime(Date.parse('2026-12-11T09:30:00Z')), /10:30 Berlin/);
  }
});

// ------------------------------------------------------------- the rules

test('a claim goes to one person, the team only, and never to a closed ticket', () => {
  const ticket = { id: 1, userId: 'u1', claimedBy: null, closedAt: null };
  assert.deepEqual(claimRules(null, 'm9', { staff: true }), { ok: false, reason: 'missing' });
  assert.equal(claimRules(ticket, 'u9', { staff: false }).reason, 'staff');
  assert.equal(claimRules(ticket, 'm9', { staff: true }).ok, true);
  const taken = { ...ticket, claimedBy: 'm8' };
  assert.equal(claimRules(taken, 'm9', { staff: true }).reason, 'taken');
  assert.equal(claimRules(taken, 'm8', { staff: true }).reason, 'mine');
  assert.equal(claimRules({ ...ticket, closedAt: 1 }, 'm9', { staff: true }).reason, 'closed');
});

test('a close needs a real reason, the team or the person, and an open ticket', () => {
  const ticket = { id: 1, userId: 'u1', claimedBy: 'm9', closedAt: null };
  assert.equal(closeRules(ticket, 'u9', { staff: false, reason: 'solved' }).reason, 'staff');
  assert.equal(closeRules(ticket, 'u1', { staff: false, reason: 'solved' }).ok, true);
  assert.equal(closeRules(ticket, 'm9', { staff: true, reason: 'made-up' }).reason, 'reason');
  assert.equal(closeRules({ ...ticket, closedAt: 1 }, 'm9', { staff: true }).reason, 'closed');
  assert.deepEqual(REASONS, ['solved', 'duplicate', 'notForUs']);
  assert.equal(reopenRules(ticket, 'm9', { staff: true }).reason, 'open');
  assert.equal(reopenRules({ ...ticket, closedAt: 1 }, 'm9', { staff: true }).ok, true);
  assert.equal(reopenRules({ ...ticket, closedAt: 1 }, 'u1', { staff: false }).reason, 'staff');
});

test('the log keeps every ticket over a restart, with the count per category', () => {
  const dir = tempDir();
  const first = createTicketLog({ dir });
  first.add({ guildId: 'g1', channelId: 't1', category: 'bug', userId: 'u1', username: 'ada', what: 'A' });
  first.add({ guildId: 'g1', channelId: 't2', category: 'bug', userId: 'u2', username: 'bea', what: 'B' });
  first.add({ guildId: 'g1', channelId: 't3', category: 'billing', userId: 'u3', username: 'cy', what: 'C' });
  first.add({ guildId: 'g1', channelId: 't4', category: 'nonsense', userId: 'u4', username: 'di', what: 'D' });

  const second = createTicketLog({ dir });
  assert.equal(second.count(), 4, 'the file is read again');
  assert.deepEqual(second.perCategory(), { apply: 0, help: 0, bug: 2, billing: 1, idea: 0, other: 1 });
  assert.deepEqual(countByCategory([]), { apply: 0, help: 0, bug: 0, billing: 0, idea: 0, other: 0 });
  assert.equal(second.recent(10).length, 4);
  assert.equal(second.recent(2).length, 2);
  assert.equal(second.add({ category: 'idea' }).id, 5, 'the number never repeats');

  const claimed = second.claim(1, 'm9', { staff: true });
  assert.equal(claimed.ok, true);
  assert.equal(claimed.ticket.claimedBy, 'm9');
  const closed = second.close(1, 'm9', { staff: true, reason: 'duplicate' });
  assert.equal(closed.ok, true);
  assert.equal(createTicketLog({ dir }).get(1).reason, 'duplicate', 'the reason survives');
  const reopened = second.reopen(1, 'm9', { staff: true });
  assert.equal(reopened.ok, true);
  assert.equal(reopened.ticket.closedAt, null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the card buttons keep the rules: a stranger claims nothing, a claim sticks', async () => {
  const dir = tempDir();
  const log = createTicketLog({ dir });
  const entry = log.add({ guildId: 'g1', channelId: 't1', category: 'help', userId: 'u1', username: 'ada', what: 'Help' });

  const member = button(`${CLAIM_ID}:${entry.id}`, { member: MEMBER });
  assert.equal(await handleTicketFlow(member, { store: STORE, dir }), true);
  assert.match(JSON.stringify(member.replied), /team/i);
  assert.equal(log.get(entry.id).claimedBy, null);

  const staff = button(`${CLAIM_ID}:${entry.id}`, { user: { id: 'm9', username: 'sam' } });
  assert.equal(await handleTicketFlow(staff, { store: STORE, dir }), true);
  assert.equal(log.get(entry.id).claimedBy, 'm9');
  assert.match(JSON.stringify(staff.updated), /m9/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('closing asks for one of three reasons, then DMs the person', async () => {
  const dir = tempDir();
  const log = createTicketLog({ dir });
  const entry = log.add({ guildId: 'g1', channelId: 't1', category: 'bug', userId: 'u1', username: 'ada', what: 'Broken' });
  const guild = fakeGuild();
  const client = fakeClient();

  const ask = button(`${SHUT_ID}:${entry.id}`, { guild });
  assert.equal(await handleTicketFlow(ask, { store: STORE, dir }), true);
  const modal = json(ask.modal.toJSON());
  assert.equal(modal.custom_id, `${SHUT_FORM_ID}:${entry.id}`);
  const menu = modal.components[0].component;
  assert.deepEqual(menu.options.map((option) => option.value), REASONS);

  const answer = modalReason(`${SHUT_FORM_ID}:${entry.id}`, 'duplicate', { guild });
  assert.equal(reasonFrom(answer), 'duplicate');
  assert.equal(await handleTicketFlow(answer, { store: STORE, dir, client }), true);
  assert.equal(log.get(entry.id).reason, 'duplicate');
  assert.ok(log.get(entry.id).closedAt);
  assert.equal(guild.thread.locked, true, 'the room is locked, not deleted');
  // Piece 41: two DMs. The reason first, then the one-tap rating.
  assert.equal(client.dms.length, 2, 'no DM to the person');
  const dm = JSON.stringify(client.dms[0]);
  assert.match(dm, /#1|\b1\b/);
  assert.match(dm, /Duplicate/);
  assert.match(JSON.stringify(client.dms[1]), /rate:/, 'the rating card is missing');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('reopen works while the room is there, and never on an open ticket', async () => {
  const dir = tempDir();
  const log = createTicketLog({ dir });
  const entry = log.add({ guildId: 'g1', channelId: 't1', category: 'idea', userId: 'u1', username: 'ada', what: 'A dark mode' });
  const guild = fakeGuild();
  const again = button(`${REOPEN_ID}:${entry.id}`, { guild });
  await handleTicketFlow(again, { store: STORE, dir });
  assert.match(JSON.stringify(again.replied), /open/i, 'nothing to reopen');

  log.close(entry.id, 'm9', { staff: true, reason: 'solved' });
  const reopen = button(`${REOPEN_ID}:${entry.id}`, { guild });
  assert.equal(await handleTicketFlow(reopen, { store: STORE, dir }), true);
  assert.equal(log.get(entry.id).closedAt, null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the last ten view is read only and counts the categories', () => {
  const items = [
    { id: 3, category: 'bug', userId: 'u1', claimedBy: null, closedAt: null },
    { id: 2, category: 'bug', userId: 'u2', claimedBy: 'm9', closedAt: null },
    { id: 1, category: 'billing', userId: 'u3', claimedBy: 'm9', closedAt: 1, reason: 'solved' },
  ];
  for (const lang of LANGS) {
    const spec = recentSpec(lang, items);
    const payload = json(buildPanelPayload(spec, 0, null));
    const text = JSON.stringify(payload.components);
    assert.ok(text.includes('#3'), `${lang}: the newest is missing`);
    assert.ok(text.includes('#1'), `${lang}: the oldest is missing`);
    assert.equal(payload.components[0].components.some((entry) => entry.type === 1), false, `${lang}: the view has buttons`);
    assert.equal(spec.pages[0].sections.length, 2);
    assert.ok(text.includes(String(1)), `${lang}: no per-category count`);
  }
  assert.equal(recentSpec('en', items.slice(0, 10)).pages[0].sections[0].value.split('\n').length, 3);
  assert.equal(json(buildPanelPayload(recentSpec('en', []), 0, null)).components.length, 1);
  assert.ok(!JSON.stringify(json(buildPanelPayload(recentSpec('en', []), 0, null))).includes('ticket:claim'));
});

test('the form wording is the same in both languages', () => {
  for (const lang of LANGS) {
    for (const step of STEPS) {
      assert.notEqual(t(lang, `ticketForm.${step}.title`), `ticketForm.${step}.title`);
      assert.notEqual(t(lang, `ticketForm.${step}.label`), `ticketForm.${step}.label`);
    }
    assert.match(t(lang, 'ticketForm.of', { step: 2, steps: 3 }), /2|3/);
    assert.notEqual(t(lang, 'ticketForm.cancelled'), 'ticketForm.cancelled');
  }
  assert.deepEqual(TICKET_CATEGORIES, ['apply', 'help', 'bug', 'billing', 'idea', 'other']);
  assert.equal(TICKET_CATEGORIES.length, 6);
});

test('a close modal with a select keeps the three reasons as data', () => {
  const modal = json(closeModal('en', 5).toJSON());
  assert.equal(modal.components[0].type, 18, 'the reason sits in a label');
  assert.equal(modal.components[0].component.type, 3);
  assert.equal(modal.components[0].component.options.length, 3);
  assert.equal(modal.title.length <= 45, true);
});
