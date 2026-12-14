// v1.31.0: the one ticket card, the claim and close, the DM to the opener and
// the member menu. No Discord connection and no network.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CARD_CAT_ID,
  CARD_FORM_ID,
  CARD_OPEN_ID,
  CATEGORIES,
  CLAIM_ID,
  CLOSE_ID,
  categoryOptions,
  handleTicketCard,
  maybeNotify,
  roomFromChannel,
  ticketModal,
  ticketOpenSpec,
  ticketRoomSpec,
  words,
} from '../src/features/ticket-card.js';
import {
  PROFILE_CARD_NAME,
  factsOf,
  handleProfileCard,
  isProfileCard,
  profileCardPayload,
  profileCardSpec,
} from '../src/features/profile-card.js';
import { buildPanelPayload } from '../src/ui/panel.js';

const json = (value) => JSON.parse(JSON.stringify(value));
const GUILD = '900000000000000009';

// ------------------------------------------------------------ the one card

test('the ticket card is one message with one menu and four categories', () => {
  const spec = ticketOpenSpec('en');
  const payload = json(buildPanelPayload(spec, 0, null));
  assert.equal(payload.components.length, 1, 'one container, one card');
  const text = JSON.stringify(payload);
  assert.ok(text.includes(CARD_CAT_ID), 'no category menu');
  const menu = JSON.parse(text).components[0].components.find((entry) => JSON.stringify(entry).includes(CARD_CAT_ID));
  assert.deepEqual(menu.components[0].options.map((option) => option.value), ['upgrade', 'account', 'bug', 'other']);
  assert.deepEqual(CATEGORIES, ['upgrade', 'account', 'bug', 'other']);
  for (const lang of ['en', 'de']) {
    assert.equal(categoryOptions(lang).length, 4, `${lang}: four choices`);
    for (const option of categoryOptions(lang)) {
      assert.ok(option.label.length > 0 && option.description.length > 0, `${lang}: a bare choice`);
    }
  }
});

test('the card and the room card never carry an emoji', () => {
  for (const spec of [ticketOpenSpec('en'), ticketRoomSpec('de', { category: 'bug', userId: 'u1', opened: 'now' })]) {
    const body = JSON.stringify(json(buildPanelPayload(spec, 0, null)));
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(body), 'no emoji');
  }
});

// ------------------------------------------------------- select, then form

test('a category asks for the form at once, with the category in its id', async () => {
  const press = fakePress({ customId: CARD_CAT_ID, values: ['bug'] });
  assert.equal(await handleTicketCard(press, { lang: 'en' }), true);
  assert.equal(press.modal, true, 'the form did not open');
  const modal = json(press.modalPayload);
  assert.equal(modal.custom_id, `${CARD_FORM_ID}:bug`);
  assert.ok(modal.title.length <= 45);
  assert.equal(modal.components[0].components[0].custom_id, 'text');
  assert.equal(modal.components[0].components[0].style, 2, 'the form asks for a paragraph');
  // A modal is its own ack: nothing is deferred first.
  assert.deepEqual(press.order, ['modal'], 'the form must not wait for a defer');
  assert.equal(json(ticketModal('de', 'account')).custom_id, `${CARD_FORM_ID}:account`);
});

test('the form answers at once, then opens one private room and one link', async () => {
  const store = { roomOpened: null, ticketRoomOpened: (g, c, u) => (store.roomOpened = { g, c, u }) };
  const press = fakePress({
    customId: `${CARD_FORM_ID}:upgrade`,
    modal: true,
    fields: { text: 'The page is slow on a phone.' },
    store,
  });
  assert.equal(await handleTicketCard(press, { lang: 'en', store }), true);
  assert.deepEqual(press.order.slice(0, 2), ['defer', 'create'], 'the ack must come first');
  assert.equal(press.room.name, 'upgrade-ada');
  assert.equal(press.room.options.parent, null);
  assert.ok(press.room.options.permissionOverwrites.length >= 2, 'the room is private');
  assert.equal(store.roomOpened.c, 'room1');
  const sent = JSON.stringify(press.room.sent[0]);
  assert.ok(sent.includes(CLAIM_ID) && sent.includes(CLOSE_ID), 'the room card has no buttons');
  assert.ok(sent.includes('Waiting for the team'), 'no waiting line');
  assert.ok(sent.includes('The page is slow on a phone.'), 'the words are missing');
  const answer = JSON.stringify(press.lastEdit);
  assert.ok(answer.includes('<#room1>'), 'no link to the room');
});

test('a room that cannot be made answers with one short card', async () => {
  const press = fakePress({ customId: `${CARD_FORM_ID}:other`, modal: true, fields: { text: 'Help.' }, fail: true });
  assert.equal(await handleTicketCard(press, { lang: 'en' }), true);
  assert.ok(JSON.stringify(press.lastEdit).includes(words('en', 'failed')), 'no clear answer');
});

// ------------------------------------------------------------ claim, close

test('claim is one press and the card names the one who took it', async () => {
  const channel = fakeChannel();
  const press = fakePress({ customId: CLAIM_ID, channel });
  assert.equal(await handleTicketCard(press, { lang: 'en' }), true);
  assert.deepEqual(press.order, ['defer', 'edit'], 'the ack must come first');
  assert.ok(channel.topic.includes('claimed:staff1'), 'the claim is not kept');
  assert.ok(JSON.stringify(press.lastEdit).includes('Claimed by'), 'no claim line');
});

test('close marks the room closed, renames it and clears the record', async () => {
  const channel = fakeChannel();
  const closed = [];
  const store = { ticketRoomClosed: (g, c) => closed.push(c) };
  const press = fakePress({ customId: CLOSE_ID, channel });
  assert.equal(await handleTicketCard(press, { lang: 'de', store }), true);
  assert.deepEqual(press.order, ['defer', 'edit'], 'the ack must come first');
  assert.equal(channel.name, 'closed-bug-ada');
  assert.deepEqual(closed, ['room1']);
  assert.ok(JSON.stringify(press.lastEdit).includes(words('de', 'closed')), 'no closed line');
});

test('the room facts come from the topic, and a foreign id is not ours', async () => {
  const channel = fakeChannel();
  const room = roomFromChannel(channel);
  assert.equal(room.category, 'bug');
  assert.equal(room.userId, 'u1');
  assert.equal(await handleTicketCard(fakePress({ customId: 'check:open' }), { lang: 'en' }), false);
  // Claim twice is still one claim.
  const once = fakePress({ customId: CLAIM_ID, channel });
  await handleTicketCard(once, { lang: 'en' });
  const twice = fakePress({ customId: CLAIM_ID, channel, user: 'staff2' });
  await handleTicketCard(twice, { lang: 'en' });
  assert.ok(!channel.topic.includes('claimed:staff2'), 'a second claim must not move it');
});

// ----------------------------------------------------------------- the DM

test('the opener gets one DM when the team answers, and only one', async () => {
  const sent = [];
  const store = (() => {
    let answered = false;
    return {
      ticketFirstAnswer: () => {
        if (answered) return null;
        answered = true;
        return 5000;
      },
    };
  })();
  const channel = fakeChannel();
  const client = { users: { fetch: async (id) => ({ id, send: async (payload) => sent.push(payload) }) } };
  const staff = { channel, client, guildId: GUILD, author: { id: 'staff1' }, member: { permissions: { has: () => true } } };
  assert.equal(await maybeNotify(staff, { store }), true);
  assert.equal(sent.length, 1, 'no DM');
  assert.ok(String(sent[0].content).includes(words('en', 'dm')));
  assert.equal(await maybeNotify(staff, { store }), false, 'a second answer sends a second DM');
  // The opener writing in their own room sends nothing.
  const opener = { ...staff, author: { id: 'u1' } };
  assert.equal(await maybeNotify(opener, { store }), false);
  // A member without staff rights sends nothing either.
  const member = { ...staff, author: { id: 'u9' }, member: { permissions: { has: () => false } } };
  assert.equal(await maybeNotify(member, { store }), false);
});

// ---------------------------------------------------------- the member menu

test('the member menu is a user command with one compact card', async () => {
  const payload = profileCardPayload();
  assert.equal(payload.type, 2, 'a context menu is a user command');
  assert.equal(payload.name, PROFILE_CARD_NAME);
  assert.equal(isProfileCard(PROFILE_CARD_NAME), true);
  assert.equal(isProfileCard('ticket'), false);

  const store = {
    checks: () => ({ u1: { hosts: { 'one.example': 1000, 'two.example': 5000 } } }),
  };
  const facts = factsOf(store, GUILD, 'u1');
  assert.equal(facts.sites, 2);
  assert.equal(facts.lastCheckHost, 'two.example');
  assert.equal(facts.lastCheckAt, 5000);

  for (const lang of ['en', 'de']) {
    const spec = profileCardSpec(lang, { member: { displayName: 'Ada', joinedTimestamp: Date.now() }, facts });
    const body = JSON.stringify(json(buildPanelPayload(spec, 0, null)));
    assert.ok(body.includes('Ada'), `${lang}: no name`);
    assert.ok(body.includes('two.example'), `${lang}: no last check`);
    assert.ok(spec.pages[0].sections.length >= 4, `${lang}: the card is too thin`);
  }

  const press = fakePress({ customId: 'ctx', targetId: 'u1' });
  press.targetMember = { displayName: 'Ada', joinedTimestamp: Date.now() };
  await handleProfileCard(press, { lang: 'en', store });
  assert.equal(press.deferredCount, 1, 'the card must be deferred first');
  assert.ok(JSON.stringify(press.lastEdit).includes('Ada'), 'no card after the defer');
});

// ----------------------------------------------------------------- helpers

function fakeChannel() {
  return {
    id: 'room1',
    name: 'bug-ada',
    topic: 'ticket \u00b7 bug \u00b7 opener:u1',
    setTopic(topic) {
      this.topic = topic;
      return Promise.resolve(this);
    },
    setName(name) {
      this.name = name;
      return Promise.resolve(this);
    },
  };
}

function fakePress({ customId, values = [], modal = false, fields = null, channel = null, user = 'staff1', fail = false, store = null, targetId = null }) {
  const order = [];
  const press = {
    order,
    customId,
    values,
    deferred: false,
    replied: false,
    deferredCount: 0,
    modal: false,
    modalPayload: null,
    lastReply: null,
    lastEdit: null,
    targetId,
    user: { id: user, username: 'ada', tag: 'ada#1' },
    guildId: GUILD,
    channel: channel ?? fakeChannel(),
    guild: {
      id: GUILD,
      roles: { everyone: { id: 'everyone' } },
      channels: {
        create: async (options) => {
          order.push('create');
          if (fail) throw new Error('no');
          return {
            ...fakeChannel(),
            id: 'room1',
            name: options.name,
            options,
            topic: `ticket \u00b7 upgrade \u00b7 opener:${press.user.id}`,
            sent: [],
            send: async (payload) => {
              press.room.sent.push(payload);
              return payload;
            },
          };
        },
      },
    },
    fields: fields ? { getTextInputValue: (name) => fields[name] ?? '' } : undefined,
    isStringSelectMenu: () => values.length > 0,
    isButton: () => !modal && values.length === 0,
    isModalSubmit: () => modal,
    showModal: async (payload) => {
      order.push('modal');
      press.modal = true;
      press.modalPayload = payload;
    },
    deferReply: async () => {
      order.push('defer');
      press.deferred = true;
      press.deferredCount += 1;
    },
    deferUpdate: async () => {
      order.push('defer');
      press.deferred = true;
      press.deferredCount += 1;
    },
    reply: async (payload) => {
      press.replied = true;
      press.lastReply = payload;
    },
    followUp: async (payload) => {
      press.lastReply = payload;
    },
    editReply: async (payload) => {
      order.push('edit');
      press.lastEdit = payload;
    },
    update: async (payload) => {
      order.push('edit');
      press.lastEdit = payload;
    },
  };
  // The room is reachable from the create stub for the send check.
  Object.defineProperty(press, 'room', {
    get() {
      return this.created ?? null;
    },
    set(value) {
      this.created = value;
    },
  });
  const create = press.guild.channels.create;
  press.guild.channels.create = async (options) => {
    const room = await create(options);
    press.room = room;
    return room;
  };
  return press;
}

test('the store keeps the opener of a room', () => {
  const store = fakeStore();
  store.ticketRoomOpened(GUILD, 'c1', 'u1');
  assert.equal(store.ticketRoom(GUILD, 'c1').userId, 'u1');
  store.ticketRoomClosed(GUILD, 'c1');
  assert.equal(store.ticketRoom(GUILD, 'c1'), null);
});

function fakeStore() {
  const rooms = {};
  return {
    ticketRoomOpened: (g, channelId, userId) => (rooms[channelId] = { userId }),
    ticketRoom: (g, channelId) => rooms[channelId] ?? null,
    ticketRoomClosed: (g, channelId) => {
      delete rooms[channelId];
    },
  };
}
