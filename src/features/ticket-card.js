// v1.31.0: one ticket path. One card, one category menu, one short form,
// then a private room with Claim and Close. Every press is deferred at once,
// so Discord gets an answer well inside three seconds, and the card is edited
// after that.

import {
  ActionRowBuilder,
  ButtonStyle,
  ChannelType,
  ModalBuilder,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { MessageFlags } from 'discord.js';
import { S } from '../ui/theme.js';
import { actionButton, buttonRow, buildPanelPayload, page, section, selectMenu } from '../ui/panel.js';

const E = MessageFlags.Ephemeral;

export const CARD_OPEN_ID = 'tc:open';
export const CARD_CAT_ID = 'tc:cat';
export const CARD_FORM_ID = 'tc:form';
export const CLAIM_ID = 'tc:claim';
export const CLOSE_ID = 'tc:close';

// Four categories, short names, no icons: the theme has no emoji.
export const CATEGORIES = ['upgrade', 'account', 'bug', 'other'];

const WORDS = {
  en: {
    upgrade: 'Site upgrade',
    'upgrade.hint': 'A new look, a faster page, more pages.',
    account: 'Account and billing',
    'account.hint': 'A plan, a payment, the linked account.',
    bug: 'Bug',
    'bug.hint': 'Something does not work as it should.',
    other: 'Other',
    'other.hint': 'Anything else. We will find the right person.',
    title: 'Open a ticket',
    intro: 'Pick a category. One short form follows, then a private room.',
    placeholder: 'What is it about?',
    formTitle: 'A few words',
    formLabel: 'What happened?',
    formHint: 'Two or three lines are enough.',
    cardTitle: 'Your ticket',
    opener: 'Opened by',
    when: 'Opened',
    waiting: 'Waiting for the team',
    claimed: 'Claimed by',
    claim: 'Claim',
    close: 'Close',
    closed: 'This ticket is closed.',
    closedBy: 'Closed by',
    notYet: 'No ticket yet.',
    dm: 'A member of the team answered your ticket.',
    openIt: 'Open the room',
    tooMany: 'You already have a ticket open.',
    failed: 'I could not open the room. Try again in a minute.',
  },
  de: {
    upgrade: 'Seiten-Upgrade',
    'upgrade.hint': 'Neuer Look, schnellere Seite, mehr Seiten.',
    account: 'Konto und Abrechnung',
    'account.hint': 'Ein Plan, eine Zahlung, das verknüpfte Konto.',
    bug: 'Fehler',
    'bug.hint': 'Etwas funktioniert nicht wie es soll.',
    other: 'Anderes',
    'other.hint': 'Alles andere. Wir finden die richtige Person.',
    title: 'Ticket öffnen',
    intro: 'Wähle eine Kategorie. Danach ein kurzes Formular, dann ein privater Raum.',
    placeholder: 'Worum geht es?',
    formTitle: 'Ein paar Worte',
    formLabel: 'Was ist passiert?',
    formHint: 'Zwei oder drei Zeilen genügen.',
    cardTitle: 'Dein Ticket',
    opener: 'Geöffnet von',
    when: 'Geöffnet',
    waiting: 'Wartet auf das Team',
    claimed: 'Übernommen von',
    claim: 'Übernehmen',
    close: 'Schließen',
    closed: 'Dieses Ticket ist geschlossen.',
    closedBy: 'Geschlossen von',
    notYet: 'Noch kein Ticket.',
    dm: 'Ein Mitglied des Teams hat dein Ticket beantwortet.',
    openIt: 'Raum öffnen',
    tooMany: 'Du hast schon ein offenes Ticket.',
    failed: 'Ich konnte den Raum nicht öffnen. Versuch es in einer Minute noch einmal.',
  },
};

export function words(lang, key) {
  const table = WORDS[String(lang)] ?? WORDS.en;
  return table[key] ?? WORDS.en[key] ?? key;
}

export function categoryOf(key) {
  const wanted = String(key ?? '');
  return CATEGORIES.includes(wanted) ? wanted : 'other';
}

export function categoryOptions(lang) {
  return CATEGORIES.map((key) => ({
    label: words(lang, key),
    value: key,
    description: words(lang, `${key}.hint`),
  }));
}

// The one card. No picture: a ticket card is short and it loads at once.
export function ticketOpenSpec(lang) {
  return {
    lang,
    ephemeral: true,
    pages: [
      page({
        title: words(lang, 'title'),
        intro: words(lang, 'intro'),
        sections: [],
      }),
    ],
    menus: [selectMenu(CARD_CAT_ID, words(lang, 'placeholder'), categoryOptions(lang))],
  };
}

// The form: one short paragraph. The category is already known.
export function ticketModal(lang, key) {
  const category = categoryOf(key);
  return new ModalBuilder()
    .setCustomId(`${CARD_FORM_ID}:${category}`)
    .setTitle(String(words(lang, 'formTitle')).slice(0, 45))
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('text')
          .setLabel(String(words(lang, 'formLabel')).slice(0, 45))
          .setPlaceholder(String(words(lang, 'formHint')).slice(0, 100))
          .setStyle(TextInputStyle.Paragraph)
          .setMinLength(4)
          .setMaxLength(600)
          .setRequired(true),
      ),
    );
}

// The card inside the room. Claim and Close, one press each.
export function ticketRoomSpec(lang, room = {}) {
  const category = categoryOf(room.category);
  const sections = [
    section(words(lang, 'opener'), `<@${room.userId ?? '0'}>`),
    section(words(lang, 'when'), String(room.opened ?? '')),
  ];
  if (room.closed) {
    sections.push(section(words(lang, 'closed'), `${words(lang, 'closedBy')} <@${room.closedBy ?? '0'}>`));
  } else if (room.claimedBy) {
    sections.push(section(words(lang, 'claimed'), `<@${room.claimedBy}>`));
  } else {
    sections.push(section(words(lang, 'waiting'), `${S.dot} ${room.category ? words(lang, category) : words(lang, 'other')}`));
  }
  const buttons = room.closed
    ? []
    : [
        buttonRow(
          actionButton(CLAIM_ID, words(lang, 'claim'), ButtonStyle.Secondary, Boolean(room.claimedBy)),
          actionButton(CLOSE_ID, words(lang, 'close'), ButtonStyle.Secondary),
        ),
      ];
  return {
    lang,
    sections,
    pages: [page({ title: `${words(lang, 'cardTitle')} ${S.dot} ${words(lang, category)}`, intro: room.text ?? '', sections })],
    buttons,
  };
}

export function roomName(key, username) {
  const clean = String(username ?? 'member')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 18) || 'member';
  return `${categoryOf(key)}-${clean}`;
}

// The room itself: private, one opener, the team above.
export async function createRoom(interaction, { category, text }) {
  const guild = interaction.guild;
  const opener = interaction.user;
  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: opener.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
  ];
  const supportId = interaction.client?.supportRoleId ?? null;
  if (supportId) {
    overwrites.push({
      id: supportId,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
    });
  }
  return guild.channels.create({
    name: roomName(category, opener.username),
    type: ChannelType.GuildText,
    parent: interaction.channel?.parentId ?? null,
    topic: `ticket ${S.dot} ${category} ${S.dot} opener:${opener.id}`,
    permissionOverwrites: overwrites,
    reason: `Ticket from ${opener.tag ?? opener.username}`,
  });
}

export function isTicketRoom(channel) {
  return String(channel?.topic ?? '').startsWith('ticket ');
}

// The DM that tells the opener the team answered. It runs after the reply to
// the staff member, so the staff reply is never slowed by it.
export function notifyOpener(client, userId, lang = 'en') {
  const id = String(userId ?? '');
  if (!id) return Promise.resolve(false);
  return client.users
    .fetch(id)
    .then((user) => user.send({ content: words(lang, 'dm') }))
    .then(() => true)
    .catch(() => false);
}

// The facts a room carries in its topic: category, opener, maybe the claim.
export function roomFromChannel(channel) {
  const topic = String(channel?.topic ?? '');
  const parts = topic.split(' ').filter(Boolean);
  const pick = (prefix) => parts.find((part) => part.startsWith(prefix))?.slice(prefix.length) ?? null;
  return {
    category: categoryOf(parts[2]),
    userId: pick('opener:'),
    claimedBy: pick('claimed:'),
    roomId: channel?.id ?? null,
  };
}

// One card, sent to the person who asked. Never a new message per press.
export async function openTicketCard(interaction, { lang = 'en', store = null } = {}) {
  const payload = { ...buildPanelPayload(ticketOpenSpec(lang), 0, store), flags: E };
  if (interaction.deferred || interaction.replied) return interaction.followUp(payload);
  return interaction.reply(payload);
}

// Every press lands here. The first line of each branch is the ack.
export async function handleTicketCard(interaction, { store = null, lang = 'en' } = {}) {
  const id = String(interaction.customId ?? '');
  if (!id.startsWith('tc:')) return false;

  if (id === CARD_OPEN_ID) {
    await openTicketCard(interaction, { lang, store });
    return true;
  }

  // The category menu asks for the form at once: a modal is its own ack.
  if (id === CARD_CAT_ID) {
    await interaction.showModal(ticketModal(lang, interaction.values?.[0]));
    return true;
  }

  if (id.startsWith(`${CARD_FORM_ID}:`)) {
    const category = categoryOf(id.slice(CARD_FORM_ID.length + 1));
    let text = '';
    try {
      text = String(interaction.fields?.getTextInputValue?.('text') ?? '').trim().slice(0, 600);
    } catch {
      text = '';
    }
    await interaction.deferReply({ flags: E });
    let room = null;
    try {
      room = await createRoom(interaction, { category, text });
    } catch {
      room = null;
    }
    if (!room) {
      await interaction.editReply(buildPanelPayload(shortCard(lang, words(lang, 'failed')), 0, store));
      return true;
    }
    store?.ticketRoomOpened?.(interaction.guildId, room.id, interaction.user.id);
    const opened = { ...roomFromChannel(room), userId: interaction.user.id, text, opened: `<t:${Math.floor(Date.now() / 1000)}:f>` };
    const card = buildPanelPayload(ticketRoomSpec(lang, opened), 0, store);
    room.send(card).catch(() => {});
    await interaction.editReply(buildPanelPayload(shortCard(lang, `<#${room.id}>`), 0, store));
    return true;
  }

  // Claim: one press, no menu. The card names the one who took it.
  if (id === CLAIM_ID) {
    await interaction.deferUpdate();
    const channel = interaction.channel;
    const room = roomFromChannel(channel);
    if (!room.claimedBy) {
      const topic = String(channel?.topic ?? '');
      await channel?.setTopic(`${topic} ${S.dot} claimed:${interaction.user.id}`).catch(() => {});
    }
    const next = { ...room, claimedBy: room.claimedBy ?? interaction.user.id };
    await interaction.editReply(buildPanelPayload(ticketRoomSpec(lang, next), 0, store)).catch(() => {});
    return true;
  }

  if (id === CLOSE_ID) {
    await interaction.deferUpdate();
    const channel = interaction.channel;
    const room = roomFromChannel(channel);
    const next = { ...room, closed: true, closedBy: interaction.user.id };
    await interaction.editReply(buildPanelPayload(ticketRoomSpec(lang, next), 0, store)).catch(() => {});
    store?.ticketRoomClosed?.(interaction.guildId, channel?.id);
    if (channel?.name && !channel.name.startsWith('closed-')) {
      await channel.setName(`closed-${channel.name}`.slice(0, 95)).catch(() => {});
    }
    return true;
  }

  return false;
}

function shortCard(lang, line) {
  return { lang, ephemeral: true, pages: [page({ title: words(lang, 'cardTitle'), intro: line, sections: [] })] };
}

// The team answered: one DM to the opener, sent after the staff reply.
export async function maybeNotify(message, { store = null } = {}) {
  const channel = message.channel;
  if (!channel || !isTicketRoom(channel)) return false;
  const room = roomFromChannel(channel);
  if (!room.userId) return false;
  if (String(room.userId) === String(message.author?.id)) return false;
  if (!message.member?.permissions?.has?.(PermissionFlagsBits.ManageMessages)) return false;
  const saved = store?.ticketFirstAnswer?.(message.guildId, channel.id, message.author.id);
  if (saved === null || saved === undefined) return false;
  await notifyOpener(message.client, room.userId, 'en');
  return true;
}
