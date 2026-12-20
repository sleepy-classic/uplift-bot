// The first minute in a new server: the on-join card, the channel fallback,
// and the short setup flow with its language step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ButtonStyle, ChannelType, MessageFlags, PermissionFlagsBits } from 'discord.js';

import { createStore } from '../src/store.js';
import { t } from '../src/i18n.js';
import { VERSION } from '../src/ui/theme.js';
import {
  FIRST_HELP_PREFIX,
  FIRST_LANG_PREFIX,
  FIRST_RUN_PREFIX,
  FIRST_SETUP_PREFIX,
  SETUP_BUTTON_MAX,
  chooseSetupLanguage,
  findInviter,
  findPostableChannel,
  getSetupFlow,
  handleJoinInteraction,
  joinWelcomePayload,
  onGuildCreate,
  resetSetupFlows,
  sendJoinWelcome,
  startSetupFlow,
} from '../src/features/join-welcome.js';

const json = (payload) => JSON.parse(JSON.stringify(payload));
const text = (payload) => JSON.stringify(json(payload));
const MARKS = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2500}-\u{257F}]/gu;

function allKeys(value, out = []) {
  if (Array.isArray(value)) {
    for (const item of value) allKeys(item, out);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      out.push(key);
      allKeys(child, out);
    }
  }
  return out;
}

function rowsOf(payload) {
  const container = json(payload.components[0]);
  return (container.components ?? []).filter((child) => child.type === 1).map((row) => row.components ?? []);
}

function buttonsOf(payload) {
  return rowsOf(payload).flat();
}

function permissions(allow = true, flags = []) {
  return { has: (flag) => (allow ? true : flags.includes(flag)) };
}

function channel(id, { canSend = true, position = 0 } = {}) {
  const sent = [];
  const allowed = canSend
    ? [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]
    : [PermissionFlagsBits.ViewChannel];
  return {
    id,
    name: `room-${id}`,
    type: ChannelType.GuildText,
    rawPosition: position,
    sent,
    permissionsFor: () => permissions(false, allowed),
    send: async (payload) => {
      sent.push(payload);
      return payload;
    },
  };
}

function fakeGuild({ channels = [], systemChannel = null, joinedTimestamp = Date.now(), audit = null, ownerId = 'owner1' } = {}) {
  const cache = new Map(channels.map((entry) => [entry.id, entry]));
  return {
    id: 'g1',
    name: 'New Server',
    joinedTimestamp,
    ownerId,
    channels: { cache },
    systemChannel,
    members: { me: { id: 'bot1' } },
    fetchAuditLogs: async () => {
      if (!audit) throw new Error('no audit log');
      return { entries: new Map(audit.map((entry, index) => [String(index), entry])) };
    },
    fetchOwner: async () => ({ user: { id: ownerId, send: async () => ({}) } }),
  };
}

function setupInteraction(customId, { userId = 'u1', guildId = 'g1', reply, update } = {}) {
  const calls = { replies: [], updates: [] };
  return {
    customId,
    guildId,
    user: { id: userId },
    isButton: () => true,
    reply: async (payload) => {
      calls.replies.push(payload);
      if (reply) await reply(payload);
      return payload;
    },
    update: async (payload) => {
      calls.updates.push(payload);
      if (update) await update(payload);
      return payload;
    },
    calls,
  };
}

test('the join welcome card has one line, one Primary button and a link row', () => {
  const payload = joinWelcomePayload('en', { guildId: 'g1', siteUrl: 'https://uplift.example' });
  const body = text(payload);
  assert.ok(body.includes(t('en', 'firstMinute.intro')), 'no one-line description');
  assert.ok(body.includes(`v${VERSION}`), 'no version');
  const buttons = buttonsOf(payload);
  const primary = buttons.filter((button) => button.style === ButtonStyle.Primary);
  assert.equal(primary.length, 1, 'only one Primary button');
  assert.equal(primary[0].label, 'Set up in 2 minutes');
  assert.ok(primary[0].label.length <= SETUP_BUTTON_MAX, 'the setup label is too long');
  assert.ok(primary[0].custom_id.startsWith(FIRST_SETUP_PREFIX));
  assert.ok(body.includes('g1'));
  const linkRow = rowsOf(payload).find((row) => row.some((button) => button.style === ButtonStyle.Link));
  assert.ok(linkRow, 'no link row');
  const link = linkRow.find((button) => button.style === ButtonStyle.Link);
  assert.equal(link.url, 'https://uplift.example');
  const help = linkRow.find((button) => button.label === '/help');
  assert.ok(help, 'the link row has no help command');
  assert.ok(help.custom_id.startsWith(FIRST_HELP_PREFIX));
  assert.equal(rowsOf(payload).length, 2, 'one button row and one link row');
  assert.equal(allKeys(json(payload)).includes('fields'), false, 'inline fields');
  const marks = [...new Set(body.match(MARKS) ?? [])].filter((mark) => mark !== '\u2571');
  assert.deepEqual(marks, [], `forbidden marks ${marks.join(' ')}`);
  for (const lang of ['en', 'de']) {
    assert.ok(t(lang, 'firstMinute.setup').length <= SETUP_BUTTON_MAX, `${lang}: setup label too long`);
  }
});

test('the welcome goes to the first channel it can post in, then the system channel', () => {
  const noSend = channel('c0', { canSend: false, position: 0 });
  const first = channel('c1', { canSend: true, position: 1 });
  const second = channel('c2', { canSend: true, position: 2 });
  const guild = fakeGuild({ channels: [noSend, first, second] });
  assert.equal(findPostableChannel(guild, guild.members.me).id, 'c1');

  const system = channel('sys', { canSend: true, position: 5 });
  const blocked = fakeGuild({ channels: [noSend], systemChannel: system });
  assert.equal(findPostableChannel(blocked, blocked.members.me).id, 'sys');
});

test('sendJoinWelcome shares one message in the channel and falls back to a DM to the inviter', async () => {
  const store = createStore({ memory: true });
  const first = channel('c1');
  const guild = fakeGuild({ channels: [channel('c0', { canSend: false }), first] });
  const result = await sendJoinWelcome(guild, { store, client: { user: { id: 'bot1' } } });
  assert.equal(result.sent, true);
  assert.equal(result.via, 'channel');
  assert.equal(first.sent.length, 1);
  assert.equal(text(first.sent[0]), text(joinWelcomePayload('en', { guildId: 'g1' })));

  const dms = [];
  const inviter = {
    id: 'inviter1',
    send: async (payload) => {
      dms.push(payload);
      return payload;
    },
  };
  const empty = fakeGuild({
    channels: [],
    systemChannel: null,
    audit: [{ targetId: 'bot1', executorId: 'inviter1' }],
  });
  const client = { user: { id: 'bot1' }, users: { fetch: async (id) => (id === 'inviter1' ? inviter : null) } };
  const fallback = await sendJoinWelcome(empty, { store, client });
  assert.equal(fallback.sent, true);
  assert.equal(fallback.via, 'dm');
  assert.equal(dms.length, 1);
  assert.equal(text(dms[0]), text(joinWelcomePayload('en', { guildId: 'g1' })));
  assert.equal((await findInviter(empty, client)).id, 'inviter1');
});

test('a new guild gets one welcome, and an old guild on restart gets none', async () => {
  const store = createStore({ memory: true });
  const fresh = fakeGuild({ channels: [channel('c1')], joinedTimestamp: Date.now() });
  const first = await onGuildCreate(fresh, { store, client: { user: { id: 'bot1' } } });
  assert.equal(first.sent, true);
  const again = await onGuildCreate(fresh, { store, client: { user: { id: 'bot1' } } });
  assert.equal(again.sent, false);
  assert.equal(again.reason, 'already');

  const old = fakeGuild({ channels: [channel('c2')], joinedTimestamp: Date.now() - 60 * 60 * 1000 });
  const skipped = await onGuildCreate(old, { store, client: { user: { id: 'bot1' } } });
  assert.equal(skipped.sent, false);
  assert.equal(skipped.reason, 'notNew');
});

test('the setup flow asks for the language, saves it, then offers the first upgrade run', async () => {
  resetSetupFlows();
  const store = createStore({ memory: true });
  const start = setupInteraction(`${FIRST_SETUP_PREFIX}g1`);
  const state = await startSetupFlow(start, { store });
  assert.equal(state.step, 'language');
  assert.equal(start.calls.replies.length, 1);
  const languagePayload = start.calls.replies[0];
  assert.equal((languagePayload.flags & MessageFlags.Ephemeral) !== 0, true, 'language step must be private');
  const buttons = buttonsOf(languagePayload);
  assert.ok(buttons.some((button) => button.custom_id === `${FIRST_LANG_PREFIX}g1:en`));
  assert.ok(buttons.some((button) => button.custom_id === `${FIRST_LANG_PREFIX}g1:de`));
  assert.equal(getSetupFlow('g1', 'u1').step, 'language');

  const choose = setupInteraction(`${FIRST_LANG_PREFIX}g1:de`);
  const chosen = await chooseSetupLanguage(choose, { store });
  assert.equal(chosen.step, 'offer');
  assert.equal(chosen.lang, 'de');
  assert.equal(store.language('g1'), 'de');
  assert.equal(store.languageSet('g1'), true);
  assert.equal(choose.calls.updates.length, 1, 'the language step edits the same private card');
  const offer = text(choose.calls.updates[0]);
  assert.ok(offer.includes(`${FIRST_RUN_PREFIX}g1`), 'no first upgrade offer');
  assert.ok(offer.includes(t('de', 'firstMinute.offerTitle')), 'the offer is not in the chosen language');
  assert.equal(buttonsOf(choose.calls.updates[0]).filter((button) => button.style === ButtonStyle.Primary).length, 1);
});

test('a left-open flow resumes at the offer, and a configured language skips the language step', async () => {
  resetSetupFlows();
  const store = createStore({ memory: true });

  // First click, language chosen, then the member clicks the welcome button again.
  const first = setupInteraction(`${FIRST_SETUP_PREFIX}g1`);
  await startSetupFlow(first, { store });
  const choose = setupInteraction(`${FIRST_LANG_PREFIX}g1:en`);
  await chooseSetupLanguage(choose, { store });

  const resumed = setupInteraction(`${FIRST_SETUP_PREFIX}g1`);
  const state = await startSetupFlow(resumed, { store });
  assert.equal(state.step, 'offer', 'the flow must resume at the upgrade offer');
  const resumedButtons = buttonsOf(resumed.calls.replies[0]);
  assert.ok(resumedButtons.some((button) => button.custom_id === `${FIRST_RUN_PREFIX}g1`));
  assert.equal(resumedButtons.some((button) => String(button.custom_id).includes(':lang:')), false, 'language asked twice');

  // A fresh member on a guild whose language is already set goes straight to the offer.
  const second = setupInteraction(`${FIRST_SETUP_PREFIX}g1`, { userId: 'u2' });
  const skipped = await startSetupFlow(second, { store });
  assert.equal(skipped.step, 'offer');
  assert.equal(skipped.chosen, true);
  const skippedButtons = buttonsOf(second.calls.replies[0]);
  assert.ok(skippedButtons.some((button) => button.custom_id === `${FIRST_RUN_PREFIX}g1`));
  assert.equal(skippedButtons.some((button) => String(button.custom_id).includes(':lang:')), false);

  // A brand new guild with a language set before the first setup click skips it too.
  const preset = createStore({ memory: true });
  preset.setLanguage('g2', 'de');
  const presetClick = setupInteraction(`${FIRST_SETUP_PREFIX}g2`, { userId: 'u3' });
  const presetState = await startSetupFlow(presetClick, { store: preset });
  assert.equal(presetState.step, 'offer');
  assert.equal(presetState.lang, 'de');
});

test('the upgrade offer opens the real upgrade flow, and the help button opens /help privately', async () => {
  resetSetupFlows();
  const store = createStore({ memory: true });
  store.setLanguage('g1', 'en');

  const upgrades = [];
  const run = setupInteraction(`${FIRST_RUN_PREFIX}g1`);
  run.editReply = async (payload) => {
    upgrades.push(payload);
    return payload;
  };
  run.deferUpdate = async () => {
    run.deferred = true;
  };
  assert.equal(await handleJoinInteraction(run, { store }), true);
  assert.equal(upgrades.length, 1, 'the upgrade offer did not open');
  assert.ok(text(upgrades[0]).includes('flow:upgrade:link'), 'no upgrade start button');

  const help = setupInteraction(`${FIRST_HELP_PREFIX}g1`);
  assert.equal(await handleJoinInteraction(help, { store }), true);
  assert.equal(help.calls.replies.length, 1);
  const payload = help.calls.replies[0];
  assert.equal((payload.flags & MessageFlags.Ephemeral) !== 0, true, 'help must be private');
  assert.equal((payload.flags & MessageFlags.IsComponentsV2) !== 0, true, 'help must be a card');
  assert.ok(text(payload).includes(`v${VERSION}`), 'help has no version');
});
