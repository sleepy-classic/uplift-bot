// Piece 39 (v1.28.0): ticket care with a fake clock, and the four close reasons.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  careAction,
  carePass,
  quietOf,
  CLOSE_REASONS,
  QUIET_NUDGE_MS,
  QUIET_CLOSE_MS,
} from '../src/features/ticket-care.js';
import { reasonSelect, TICKET_REASON_SELECT, TICKET_CLOSE_ID } from '../src/features/tickets.js';
import { reasonLabel } from '../src/features/ticket-care.js';

// A sent payload is one gold card. The words sit in the embed, never in content.
function bodyOf(payload) {
  const embed = payload?.embeds?.[0];
  const json = embed?.toJSON ? embed.toJSON() : embed ?? {};
  return [json.title, json.description, ...(json.fields ?? []).map((field) => field.value)].join('\n');
}

const DAY = 86_400_000;
const NOW = 1_700_000_000_000;

function fakeGuild(room) {
  const sent = [];
  let deleted = 0;
  const channel = {
    id: 'ticket-1',
    name: 'ticket-1',
    type: 0,
    send: async (payload) => {
      sent.push(payload);
      return {};
    },
    permissionOverwrites: { edit: async () => {} },
    setTopic: async () => {},
    delete: async () => {
      deleted += 1;
    },
  };
  const guild = { id: 'g1', channels: { cache: new Map([['ticket-1', channel]]) }, roles: { everyone: { id: 'everyone' } } };
  return { guild, channel, sent, deleted: () => deleted, room };
}

function fakeStore(room) {
  const rooms = { 'ticket-1': room };
  return {
    ticketRoom: () => rooms['ticket-1'] ?? null,
    ticketRoomClosed: () => {
      delete rooms['ticket-1'];
    },
    ticketClosed: () => {},
    ticketNudged: (guildId, channelId, at) => {
      rooms[channelId].nudged = at;
    },
  };
}

test('seven quiet days get one calm line, and not a second one', async () => {
  const room = { userId: 'm1', openedAt: NOW - 20 * DAY, lastAt: NOW - 7 * DAY - 1000 };
  assert.equal(careAction(room, NOW), 'nudge');
  const { guild, sent } = fakeGuild(room);
  const store = fakeStore(room);

  await carePass({ guild, store, now: NOW, lang: 'en' });
  assert.equal(sent.length, 1);
  assert.match(bodyOf(sent[0]), /This ticket is still open\. Write here if you need help\./);
  assert.ok(room.nudged);
  assert.equal(careAction(room, NOW + 1000), 'none');

  await carePass({ guild, store, now: NOW + 1000, lang: 'en' });
  assert.equal(sent.length, 1);
});

test('fourteen quiet days close the ticket, with the exact line', async () => {
  const room = { userId: 'm1', openedAt: NOW - 30 * DAY, lastAt: NOW - 14 * DAY };
  assert.equal(careAction(room, NOW), 'close');
  const { guild, sent } = fakeGuild(room);
  await carePass({ guild, store: fakeStore(room), now: NOW, lang: 'en' });
  assert.equal(sent.length, 1);
  assert.match(bodyOf(sent[0]), /Closed itself after 14 days quiet\./);
  assert.equal(careAction({ lastAt: NOW - 13 * DAY, nudged: NOW - 5 * DAY }, NOW), 'none');
  assert.equal(QUIET_NUDGE_MS, 7 * DAY);
  assert.equal(QUIET_CLOSE_MS, 14 * DAY);
  assert.equal(quietOf({ lastAt: NOW - DAY }, NOW), DAY);
});

test('a fresh message restarts the clock', () => {
  const room = { openedAt: NOW - 40 * DAY, lastAt: NOW - 1000 };
  assert.equal(careAction(room, NOW), 'none');
  assert.equal(careAction({ openedAt: NOW - 8 * DAY }, NOW), 'nudge');
});

test('the care line speaks German too', async () => {
  const room = { lastAt: NOW - 8 * DAY };
  const { guild, sent } = fakeGuild(room);
  await carePass({ guild, store: fakeStore(room), now: NOW, lang: 'de' });
  assert.match(bodyOf(sent[0]), /Dieses Ticket ist noch offen/);
});

test('a staff close asks one of four plain reasons and keeps it', () => {
  assert.deepEqual(CLOSE_REASONS, ['solved', 'noReply', 'byHand', 'wrongPlace']);
  for (const lang of ['en', 'de']) {
    const select = reasonSelect(lang, 'ticket-1');
    const menu = select.components[0];
    assert.equal(menu.custom_id, `${TICKET_REASON_SELECT}:ticket-1`);
    assert.deepEqual(
      menu.options.map((option) => option.value),
      CLOSE_REASONS,
    );
  }
  assert.equal(reasonLabel('en', 'solved'), 'Solved');
  assert.equal(reasonLabel('en', 'noReply'), 'No reply');
  assert.equal(reasonLabel('en', 'byHand'), 'Made by hand');
  assert.equal(reasonLabel('en', 'wrongPlace'), 'Wrong place');
  assert.equal(reasonLabel('de', 'solved'), 'Gelöst');
  assert.equal(reasonLabel('de', 'wrongPlace'), 'Falscher Ort');
  assert.equal(TICKET_CLOSE_ID, 'ticket:close');
});
