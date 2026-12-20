// v1.33.0: /mydata. What the bot really stores per member, the typed confirm,
// the full member purge, the separate guild settings path and both languages.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ButtonStyle, MessageFlags } from 'discord.js';

import { createStore } from '../src/store.js';
import { flattenKeys, strings } from '../src/i18n.js';
import { addBrief } from '../src/features/briefs.js';
import { recordVote } from '../src/features/vote-store.js';
import { readLog, writeLog } from '../src/features/ticket-log.js';
import { readIndex, transcriptDir, writeIndex } from '../src/features/transcripts.js';
import {
  ITEM_KEYS,
  MYDATA_IDS,
  collectMemberData,
  confirmModal,
  deleteMemberData,
  formatMemberData,
  handleMyDataInteraction,
  listPayload,
  purgeMemberFiles,
  showMyData,
} from '../src/features/my-data.js';

const GUILD = '1580588452624212041';
const USER = '111111111111111111';
const OWNER = '222222222222222222';
const OTHER = '333333333333333333';
const STAFF = '444444444444444444';
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const E = MessageFlags.Ephemeral;
const T = Date.UTC(2026, 11, 1, 10, 0, 0);

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-mydata-'));
}

function memberWith(permissions = false) {
  return { permissions: { has: () => permissions }, roles: { cache: new Map() } };
}

function replyFake({ userId = USER, ownerId = OWNER, member = memberWith(false), guildId = GUILD } = {}) {
  const sent = [];
  const modals = [];
  const interaction = {
    guildId,
    guild: { id: guildId, ownerId },
    user: { id: userId, username: userId === OWNER ? 'owner' : 'ada' },
    member,
    isButton: () => false,
    isModalSubmit: () => false,
    reply: async (payload) => {
      sent.push(payload);
      return payload;
    },
    followUp: async (payload) => {
      sent.push(payload);
      return payload;
    },
    editReply: async (payload) => {
      sent.push(payload);
      return payload;
    },
    showModal: async (modal) => {
      modals.push(modal);
      return modal;
    },
  };
  return { interaction, sent, modals };
}

function buttonFake(customId, options = {}) {
  const fake = replyFake(options);
  fake.interaction.customId = customId;
  fake.interaction.isButton = () => true;
  return fake;
}

function modalFake(customId, values = {}, options = {}) {
  const fake = replyFake(options);
  fake.interaction.customId = customId;
  fake.interaction.isModalSubmit = () => true;
  fake.interaction.fields = { getTextInputValue: (name) => values[name] ?? '' };
  return fake;
}

function payloadText(payload) {
  const embeds = (payload?.embeds ?? []).map((embed) => (embed?.toJSON ? embed.toJSON() : embed));
  return JSON.stringify({ content: payload?.content ?? '', embeds });
}

function buttonStyles(payload) {
  const styles = [];
  for (const row of payload?.components ?? []) {
    const json = row?.toJSON ? row.toJSON() : row;
    for (const child of json?.components ?? []) {
      if (child.style !== undefined) styles.push(child.style);
    }
  }
  return styles;
}

function seedAll(store, dir) {
  store.touchMember(GUILD, USER, { displayName: 'Ada', at: T });
  store.confirmAge(GUILD, USER, { at: T + 500 });
  store.setLanguage(GUILD, 'de');
  store.setMemberLanguage(GUILD, USER, 'de');
  store.addBuildRun(GUILD, USER, { at: T + 1000, url: 'https://ada.example' });
  store.addUpgradeRun(GUILD, USER, { at: T + 2000, url: 'https://ada.example/upgrade' });
  store.setLink(GUILD, USER, { name: 'Ada', sites: 2, builds: 3 });
  store.addCheck(GUILD, USER, 'ada.example', T + 3000);

  writeLog(
    {
      seq: 9,
      items: [
        {
          id: 7,
          guildId: GUILD,
          channelId: 'ticket-7',
          category: 'help',
          userId: USER,
          username: 'ada',
          what: 'My site is slow',
          details: '',
          link: 'https://ada.example',
          openedAt: T + 4000,
          claimedBy: STAFF,
          closedBy: STAFF,
        },
        {
          id: 8,
          guildId: GUILD,
          channelId: 'ticket-8',
          category: 'bug',
          userId: OTHER,
          username: 'other',
          what: 'A bug',
          openedAt: T + 5000,
          claimedBy: USER,
          closedBy: USER,
        },
      ],
    },
    dir,
  );
  store.ticketRoomOpened(GUILD, 'chan-open', USER);
  store.addTicketRating(GUILD, { ticketId: '7', stars: 5, by: USER, staffId: STAFF });
  store.addTicketRating(GUILD, { ticketId: '8', stars: 4, by: OTHER, staffId: USER });

  const transcriptFile = path.join(transcriptDir(dir), 'ticket-7.txt');
  fs.mkdirSync(transcriptDir(dir), { recursive: true });
  fs.writeFileSync(transcriptFile, 'Ticket 7 transcript\n');
  writeIndex(
    [
      {
        memberId: USER,
        name: 'ticket-7.txt',
        number: 7,
        category: 'help',
        messages: 4,
        reason: 'solved',
        closedBy: STAFF,
        at: T + 6000,
      },
      {
        memberId: OTHER,
        name: 'ticket-8.txt',
        number: 8,
        category: 'bug',
        messages: 2,
        reason: 'solved',
        closedBy: USER,
        at: T + 7000,
      },
    ],
    dir,
  );

  store.addWarn(GUILD, USER, { reason: 'Spam', by: STAFF });
  store.addNote(GUILD, USER, { text: 'VIP member', by: STAFF });
  store.addNote(GUILD, OTHER, { text: 'Other note', by: USER });
  store.addApplication(GUILD, { userId: USER, name: 'Ada', experience: 'Sites', why: 'I like design', link: 'https://ada.example' });
  store.addApplication(GUILD, { userId: OTHER, name: 'Other', experience: 'None', why: 'Help', link: '' });
  store.decideApplication(GUILD, 2, { status: 'accepted', by: USER });
  store.addIdea(GUILD, { text: 'A dark style', by: USER });
  const ownPoll = store.addPoll(GUILD, { question: 'Which style?', options: ['A', 'B'], by: USER });
  const otherPoll = store.addPoll(GUILD, { question: 'Next topic?', options: ['X', 'Y'], by: OTHER });
  store.pollVote(GUILD, otherPoll.id, 1, USER);
  assert.ok(ownPoll.id > 0);
  store.addFeedback(GUILD, { stars: 5, by: USER, name: 'Ada' });
  store.addReminder(GUILD, { userId: USER, text: 'Check my site', due: T + 8000 });
  store.addGiveaway(GUILD, { prize: 'Sticker', hostId: USER, at: T + 9000, endsAt: T + 9000 });
  const entered = store.addGiveaway(GUILD, { prize: 'Mug', hostId: STAFF, at: T + 10000, endsAt: T + 10000 });
  store.giveawayEntry(GUILD, entered.id, USER);
  const won = store.addGiveaway(GUILD, { prize: 'Poster', hostId: STAFF, at: T + 11000, endsAt: T + 11000 });
  store.giveawayEnd(GUILD, won.id, { winnerId: USER });
  store.subscribe(GUILD, USER);
  store.setLevel(GUILD, USER, { xp: 120, at: T + 12000 });
  store.awardBadges(GUILD, USER, ['earlyMember'], T + 13000);
  addBrief(store, GUILD, USER, {
    name: 'Ada Site',
    what: 'A small site for Ada',
    look: 'Clean and light',
    email: 'ada@example.com',
    plan: 'premium',
    threadId: 'thread-brief',
  });
  store.useReferral(GUILD, 'UP-ABCDE', USER);
  store.assistantAsk(GUILD, USER, { now: T + 14000 });
  store.assistantThreadOpen(GUILD, 'thread-assistant', USER);
  store.pushTalk(GUILD, USER, { role: 'user', text: 'How do I start?', at: T + 14000 });
  store.logAnswer(GUILD, { id: 'a1', userId: USER, question: 'How do I start?', answer: 'Run /start.', at: T + 15000 });
  recordVote({ store, guildId: GUILD, answerId: 'a1', userId: USER, vote: 'yes', at: T + 16000 });
  store.addVote(GUILD, 'style:minimal', USER, 'up');
  store.rateMark(GUILD, `referral:${USER}`, T + 17000);
  store.setResetPending(GUILD, { by: USER, at: Date.now() });
  store.setGuess(GUILD, 'chan-guess', {
    starter: USER,
    guesses: { [USER]: 88 },
    wins: { [USER]: 1 },
    last: { winners: [USER] },
  });
}

test('the list matches exactly the real store for a fixture member, in both languages', () => {
  const store = createStore({ memory: true });
  const dir = tempDir();
  seedAll(store, dir);

  const items = collectMemberData({ store, guildId: GUILD, userId: USER, dir });
  assert.deepEqual(items.map((item) => item.key), ITEM_KEYS, 'one missing or one extra item');

  // Another member has no records: only the shared guild language can show.
  const otherItems = collectMemberData({ store, guildId: GUILD, userId: '999999999999999999', dir });
  assert.deepEqual(otherItems.map((item) => item.key), ['language'], 'member records leaked into another member');
  assert.equal(otherItems[0].data.ownLang, null);

  for (const lang of ['en', 'de']) {
    const formatted = formatMemberData(lang, items);
    assert.equal(formatted.length, ITEM_KEYS.length);
    for (const entry of formatted) {
      assert.ok(entry.title && entry.why && entry.keep && entry.value, `${lang}/${entry.key}: empty text`);
    }
    const payload = listPayload(lang, items);
    assert.equal(payload.flags, E, `${lang}: not private`);
    assert.equal(payload.components.length, 1);
    assert.deepEqual(buttonStyles(payload), [ButtonStyle.Secondary], `${lang}: the delete button must be Secondary`);
    assert.doesNotMatch(payloadText(payload), EMOJI, `${lang}: emoji in the list`);
    const text = payloadText(payload);
    for (const entry of formatted) {
      assert.ok(text.includes(entry.title), `${lang}: missing title ${entry.key}`);
      assert.ok(text.includes(entry.why), `${lang}: missing why for ${entry.key}`);
      assert.ok(text.includes(entry.keep), `${lang}: missing keep time for ${entry.key}`);
    }
    assert.match(text, /https:\/\/ada\.example/, `${lang}: build address missing`);
    assert.match(text, /Ticket #7/, `${lang}: ticket line missing`);
  }
});

test('empty member gets a plain private message, not an empty card', async () => {
  const store = createStore({ memory: true });
  const dir = tempDir();
  for (const lang of ['en', 'de']) {
    const { interaction, sent } = replyFake();
    await showMyData(interaction, { lang, store, dir });
    const payload = sent[0];
    assert.equal(payload.flags, E);
    assert.equal(payload.embeds, undefined, `${lang}: empty member got a card`);
    assert.equal(payload.components, undefined, `${lang}: empty member got buttons`);
    assert.match(payload.content, new RegExp(strings[lang].mydata.emptyTitle));
    assert.match(payload.content, new RegExp(strings[lang].mydata.emptyText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('the confirm step is required before deletion, and accepts DELETE and LÖSCHEN', async () => {
  const store = createStore({ memory: true });
  const dir = tempDir();
  store.touchMember(GUILD, USER, { displayName: 'Ada', at: T });

  const press = buttonFake(MYDATA_IDS.DELETE);
  assert.equal(await handleMyDataInteraction(press.interaction, { lang: 'en', store, dir }), true);
  assert.equal(press.modals.length, 1, 'the delete button must open a confirm modal');
  assert.equal(press.modals[0].toJSON().custom_id, MYDATA_IDS.CONFIRM_MEMBER);
  assert.ok(store.member(GUILD, USER), 'a button press must not delete data');

  for (const wrong of ['', 'deletee', 'JA', 'DELETE please']) {
    const fake = modalFake(MYDATA_IDS.CONFIRM_MEMBER, { word: wrong });
    await handleMyDataInteraction(fake.interaction, { lang: 'en', store, dir });
    assert.match(fake.sent[0].content, new RegExp(strings.en.mydata.confirmMismatch));
    assert.ok(store.member(GUILD, USER), `"${wrong}" must not delete data`);
  }

  const okEn = modalFake(MYDATA_IDS.CONFIRM_MEMBER, { word: 'delete' });
  await handleMyDataInteraction(okEn.interaction, { lang: 'en', store, dir });
  assert.equal(store.member(GUILD, USER), null, 'DELETE must delete the profile');

  store.touchMember(GUILD, USER, { displayName: 'Ada', at: T });
  const okDe = modalFake(MYDATA_IDS.CONFIRM_MEMBER, { word: 'löschen' });
  await handleMyDataInteraction(okDe.interaction, { lang: 'de', store, dir });
  assert.equal(store.member(GUILD, USER), null, 'LÖSCHEN must delete the profile');
});

test('deletion removes every member record, clears references and reports what went', async () => {
  const store = createStore({ memory: true });
  const dir = tempDir();
  seedAll(store, dir);

  const before = collectMemberData({ store, guildId: GUILD, userId: USER, dir });
  const titles = formatMemberData('en', before).map((entry) => entry.title);
  const result = deleteMemberData({ store, guildId: GUILD, userId: USER, dir });

  assert.deepEqual(result.items.map((item) => item.key), ITEM_KEYS);
  assert.equal(result.files.tickets, 1);
  assert.equal(result.files.transcripts, 1);
  assert.equal(result.files.filesRemoved, 1);
  const left = collectMemberData({ store, guildId: GUILD, userId: USER, dir });
  assert.deepEqual(left.map((item) => item.key), ['language'], 'only the guild language may stay');
  assert.equal(left[0].data.ownLang, null);

  const entry = store.guild(GUILD);
  assert.equal(entry.members[USER], undefined);
  assert.equal(entry.ageConfirmations[USER], undefined, 'the age confirmation must be deleted');
  assert.equal(entry.warns[USER], undefined);
  assert.equal(entry.ideas.some((idea) => String(idea.by) === USER), false);
  assert.equal(entry.levels[USER], undefined);
  assert.deepEqual(entry.votes, {});
  assert.equal(entry.ticketRooms['chan-open'], undefined);
  assert.equal(entry.applications.some((app) => String(app.userId) === USER), false);
  assert.equal(entry.applications[0].decidedBy, '', 'staff reference on another application must be cleared');
  assert.equal(entry.applied[USER], undefined);
  assert.equal(entry.giveaways.some((giveaway) => String(giveaway.hostId) === USER), false);
  assert.equal(entry.giveaways.some((giveaway) => Array.isArray(giveaway.entries) && giveaway.entries.includes(USER)), false);
  assert.equal(entry.rate[`referral:${USER}`], undefined);
  assert.equal(entry.meta['lang.member'][USER], undefined);
  assert.equal((entry.meta.ratings ?? []).some((rating) => String(rating.by) === USER), false);
  assert.equal(entry.meta.ratings.find((rating) => rating.ticketId === '8').staffId, '');
  assert.equal(entry.meta['referral.by'][USER], undefined);
  assert.deepEqual(entry.meta.referrals, {});
  assert.equal(entry.meta.links[USER], undefined);
  assert.equal(entry.meta.badges[USER], undefined);
  assert.equal(entry.meta.briefs[USER], undefined);
  assert.equal(entry.meta.answers.some((answer) => String(answer.userId) === USER), false);
  assert.deepEqual(entry.meta.votes.seen, {});
  assert.equal(entry.meta.talks[USER], undefined);
  assert.equal(entry.notes[USER], undefined);
  assert.equal(entry.notes[OTHER][0].by, '', 'staff reference on another note must be cleared');
  assert.equal(entry.feedback.some((row) => String(row.by) === USER), false);
  assert.equal(entry.polls.some((poll) => String(poll.by) === USER), false);
  assert.equal(entry.polls.some((poll) => poll.options.some((option) => option.votes.includes(USER))), false);
  assert.equal(entry.reminders.some((row) => String(row.userId) === USER), false);
  assert.equal(entry.subscribers.includes(USER), false);
  assert.equal(entry.checks[USER], undefined);
  assert.equal(entry.assistant.members[USER], undefined);
  assert.equal(Object.values(entry.assistant.threads).some((thread) => String(thread.userId) === USER), false);
  assert.equal(entry.buildRuns[USER], undefined);
  assert.equal(entry.upgradeRuns[USER], undefined);
  assert.equal(entry.reset.pending, null);
  assert.equal(entry.guess['chan-guess'].guesses[USER], undefined);
  assert.equal(entry.guess['chan-guess'].wins[USER], undefined);

  // Guild settings stay after a member delete.
  assert.equal(store.language(GUILD), 'de');
  assert.equal(store.languageSet(GUILD), true);

  // File stores: own rows go, references on other members are cleared.
  const log = readLog(dir);
  assert.deepEqual(log.items.map((item) => item.id), [8]);
  assert.equal(log.items[0].claimedBy, '');
  assert.equal(log.items[0].closedBy, '');
  const index = readIndex(dir);
  assert.deepEqual(index.map((row) => row.name), ['ticket-8.txt']);
  assert.equal(index[0].closedBy, '');
  assert.equal(fs.existsSync(path.join(transcriptDir(dir), 'ticket-7.txt')), false);
  assert.equal(fs.existsSync(path.join(transcriptDir(dir), 'ticket-8.txt')), false);

  assert.ok(titles.includes('Profile'));
  assert.ok(titles.includes('Site builds'));
  assert.ok(titles.includes('Tickets and tracking'));

  // The report names what was deleted and what stayed.
  const store2 = createStore({ memory: true });
  const dir2 = tempDir();
  seedAll(store2, dir2);
  const confirm = modalFake(MYDATA_IDS.CONFIRM_MEMBER, { word: 'DELETE' });
  await handleMyDataInteraction(confirm.interaction, { lang: 'en', store: store2, dir: dir2 });
  const report = payloadText(confirm.sent[0]);
  assert.match(report, /Your data was deleted/);
  assert.match(report, /Profile/);
  assert.match(report, /Tickets and tracking/);
  assert.match(report, /No billing records are kept/);
  const left2 = collectMemberData({ store: store2, guildId: GUILD, userId: USER, dir: dir2 });
  assert.deepEqual(left2.map((item) => item.key), ['language']);
  assert.equal(left2[0].data.ownLang, null);
});

test('a member cannot delete guild settings; the owner path is separate', async () => {
  const store = createStore({ memory: true });
  const dir = tempDir();
  seedAll(store, dir);
  store.guild(GUILD).setup = { welcome: 'chan-1' };
  store.guild(GUILD).ids = { 'message.rules': 'm1' };
  store.setMeta(GUILD, 'wall.sites', [{ host: 'ada.example' }]);

  // A normal member has no guild button and cannot run the guild path.
  const memberList = listPayload('en', collectMemberData({ store, guildId: GUILD, userId: USER, dir }), {
    owner: false,
  });
  assert.equal(JSON.stringify(memberList).includes(MYDATA_IDS.GUILD), false);
  const memberGuild = buttonFake(MYDATA_IDS.GUILD);
  await handleMyDataInteraction(memberGuild.interaction, { lang: 'en', store, dir });
  assert.match(memberGuild.sent[0].content, /Only a guild owner or a guild admin/);
  const memberModal = modalFake(MYDATA_IDS.CONFIRM_GUILD, { word: 'DELETE' });
  await handleMyDataInteraction(memberModal.interaction, { lang: 'en', store, dir });
  assert.match(memberModal.sent[0].content, /Only a guild owner or a guild admin/);
  assert.equal(store.language(GUILD), 'de', 'member must not change guild language');
  assert.deepEqual(store.guild(GUILD).setup, { welcome: 'chan-1' });
  assert.deepEqual(store.guild(GUILD).ids, { 'message.rules': 'm1' });

  // The owner gets the guild button on their own list and a separate card.
  store.touchMember(GUILD, OWNER, { displayName: 'Owner', at: T });
  const owner = { userId: OWNER, ownerId: OWNER };
  const ownerReply = replyFake(owner);
  await showMyData(ownerReply.interaction, { lang: 'en', store, dir });
  const ownerPayload = ownerReply.sent[0];
  assert.match(payloadText(ownerPayload), /Guild records stay/);
  assert.ok(buttonStyles(ownerPayload).every((style) => style === ButtonStyle.Secondary));
  const ids = (ownerPayload.components[0].toJSON?.() ?? ownerPayload.components[0]).components.map((c) => c.custom_id);
  assert.deepEqual(ids, [MYDATA_IDS.DELETE, MYDATA_IDS.GUILD]);

  const guildCard = buttonFake(MYDATA_IDS.GUILD, owner);
  await handleMyDataInteraction(guildCard.interaction, { lang: 'en', store, dir });
  assert.match(payloadText(guildCard.sent[0]), /It affects every member in this server/);
  assert.equal(store.language(GUILD), 'de', 'opening the guild card changes nothing');

  const open = buttonFake(MYDATA_IDS.GUILD_OPEN, owner);
  await handleMyDataInteraction(open.interaction, { lang: 'en', store, dir });
  assert.equal(open.modals[0].toJSON().custom_id, MYDATA_IDS.CONFIRM_GUILD);

  const wrong = modalFake(MYDATA_IDS.CONFIRM_GUILD, { word: 'reset' }, owner);
  await handleMyDataInteraction(wrong.interaction, { lang: 'en', store, dir });
  assert.match(wrong.sent[0].content, /did not match/);
  assert.equal(store.language(GUILD), 'de', 'a wrong guild confirm changes nothing');

  const done = modalFake(MYDATA_IDS.CONFIRM_GUILD, { word: 'DELETE' }, owner);
  await handleMyDataInteraction(done.interaction, { lang: 'en', store, dir });
  assert.match(payloadText(done.sent[0]), /Guild settings deleted/);
  assert.equal(store.language(GUILD), 'en');
  assert.equal(store.languageSet(GUILD), false);
  assert.deepEqual(store.guild(GUILD).setup, {});
  assert.deepEqual(store.guild(GUILD).ids, {});
  assert.equal(store.guild(GUILD).meta['wall.sites'], undefined);
  assert.equal(store.guild(GUILD).members[OWNER].displayName, 'Owner', 'member records stay on the guild path');
  assert.ok(store.guild(GUILD).members[USER], 'other member records stay on the guild path');
});

test('English and German both carry every /mydata text, and the modal uses the right word', () => {
  assert.deepEqual(flattenKeys(strings.en.mydata), flattenKeys(strings.de.mydata));
  assert.equal(strings.en.mydata.confirmWord, 'DELETE');
  assert.equal(strings.de.mydata.confirmWord, 'LÖSCHEN');
  for (const key of ['title', 'emptyTitle', 'emptyText', 'deleteButton', 'guildButton', 'confirmTitle', 'deleteDoneTitle']) {
    assert.ok(strings.en.mydata[key]?.length > 0, `en missing ${key}`);
    assert.ok(strings.de.mydata[key]?.length > 0, `de missing ${key}`);
  }
  for (const lang of ['en', 'de']) {
    const modal = confirmModal(lang, 'member').toJSON();
    assert.equal(modal.custom_id, MYDATA_IDS.CONFIRM_MEMBER);
    assert.equal(modal.components[0].components[0].custom_id, 'word');
    assert.equal(modal.components[0].components[0].required, true);
  }
});
