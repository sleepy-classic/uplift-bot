// v1.13.0: real ticket categories.
// The ticket button opens a picker, the picker opens three short steps
// (what, details, an optional link), and the finish creates one private thread
// in #support with a gold summary card at the top.
// The staff claim, close with a reason and reopen. The person who asked gets a
// thank-you panel and a DM with the reason.
//
// Every step is a panel with its own buttons and a "Step 1 of 3" line, so nobody
// lands on a blank prompt. Every modal field is required except the link.

import {
  ActionRowBuilder,
  ButtonStyle,
  ChannelType,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { t } from '../i18n.js';
import { failureCopy } from './failure.js';
import { config } from '../config.js';
import { isStaff } from '../guards.js';
import { findInCache, findRole } from '../setup.js';
import { logError } from '../logger.js';
import { logAction } from './log.js';
import { deferFirst } from './network-reply.js';
import { createTicketLog, REASONS } from './ticket-log.js';
import { S, clamp, mono } from '../ui/theme.js';
import { errorCard, okCard } from '../ui/embeds.js';
// Piece 41: the rating after a close, one tap.
import { ratingPayload } from './ticket-rating.js';
// Piece 42: the three short questions of a new member.
import {
  ONBOARD_ANSWER_ID,
  ONBOARD_CANCEL_ID,
  ONBOARD_CATEGORY,
  ONBOARD_FORM_ID,
  ONBOARD_MAX,
  ONBOARD_START_ID,
  nextStep,
  onboardingComplete,
  onboardingFrom,
  onboardingLines,
  onboardingModal,
  onboardingSpec,
  stepOf,
} from './onboarding.js';
// Piece 42: the transcript of a staff close, and its line in the index.
import { buildTranscript, saveTranscript } from './tickets.js';
import { addTranscript } from './transcripts.js';
// Piece 43: the questions asked inside the ticket.
import { INTAKE_FORM_ID, INTAKE_OPEN_ID, intakeDoneSpec, intakeFrom, intakeModal, intakeSpec, intakeToTicket } from './intake.js';
// Piece 42: the saved answers, as a menu on the ticket card.
import { CANNED_OPEN_ID, cannedSpec } from './canned.js';
import { answers } from './learn.js';
import {
  actionButton,
  buttonRow,
  buildPanelPayload,
  choicePanel,
  page,
  replyPanel,
  row,
  section,
  selectMenu,
  updatePanel,
} from '../ui/panel.js';

const E = MessageFlags.Ephemeral;

export const TICKET_CATEGORIES = ['apply', 'help', 'bug', 'billing', 'idea', 'other'];
export const ICONS = { apply: '✦', help: '?', bug: '!', billing: '€', idea: '✧', other: '·' };
export const STEPS = ['what', 'details', 'link'];
export const MAX = { what: 100, details: 1500, link: 200 };
export const THREAD_TAG = '[';

export const PICKER_ID = 'ticket:cat';
export const CANCEL_ID = 'ticket:cancel';
export const SKIP_ID = 'ticket:skip';
export const STEP_ID = 'ticket:step';
export const FORM_ID = 'ticket:form';
export const CLAIM_ID = 'ticket:claim';
export const SHUT_ID = 'ticket:shut';
export const SHUT_FORM_ID = 'ticket:shutform';
export const REOPEN_ID = 'ticket:reopen';
export const OPEN_ID = 'support:human';

// The drafts live in memory: a category, then the answers, then the thread.
const drafts = new Map();
export function draftKey(interaction) {
  return `${interaction.guildId ?? 'dm'}:${interaction.user?.id ?? '?'}`;
}
export function setDraft(key, value) {
  drafts.set(key, value);
  return value;
}
export function getDraft(key) {
  return drafts.get(key) ?? null;
}
export function dropDraft(key) {
  drafts.delete(key);
}
export function draftCount() {
  return drafts.size;
}

export function ticketLog(dir = config.dataDir) {
  return createTicketLog({ dir });
}

export function categoryLabel(lang, key) {
  const name = TICKET_CATEGORIES.includes(String(key)) ? String(key) : 'other';
  return t(lang, `ticketCategories.${name}.label`);
}

export function categoryIcon(key) {
  return ICONS[TICKET_CATEGORIES.includes(String(key)) ? String(key) : 'other'];
}

// Berlin time, the way the team reads a clock.
export function berlinTime(at = Date.now()) {
  try {
    const text = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Berlin',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(Number(at) || Date.now()));
    return `${text} Berlin`;
  } catch {
    return new Date(Number(at) || Date.now()).toISOString().slice(0, 16).replace('T', ' ');
  }
}

// The thread title: [category] · what · username
export function threadTitle(draft, user) {
  const name = String(user?.username ?? 'member');
  return `[${draft.category}] ${S.dot} ${String(draft.what ?? '').trim()} ${S.dot} ${name}`.slice(0, 100);
}

// ------------------------------------------------------------- the picker

export function pickerSpec(lang) {
  return choicePanel({
    lang,
    title: t(lang, 'ticketForm.pickTitle'),
    intro: t(lang, 'ticketForm.pickIntro'),
    rows: TICKET_CATEGORIES.map((key) => row(`${ICONS[key]} ${categoryLabel(lang, key)}`, t(lang, `ticketCategories.${key}.hint`))),
    select: selectMenu(
      PICKER_ID,
      t(lang, 'ticketForm.pickPlaceholder'),
      TICKET_CATEGORIES.map((key) => ({
        label: categoryLabel(lang, key),
        value: key,
        description: t(lang, `ticketCategories.${key}.hint`),
      })),
    ),
    buttons: [buttonRow(actionButton(CANCEL_ID, t(lang, 'ticketForm.cancel')))],
    picture: 'support',
    ephemeral: true,
  });
}

// --------------------------------------------------------------- the steps

// A step panel: where you are, what is asked, what you already wrote, and the
// buttons. The link step offers a Skip, and every step offers a Cancel.
export function stepSpec(lang, step, draft = {}) {
  const key = STEPS.includes(String(step)) ? String(step) : 'what';
  const here = STEPS.indexOf(key) + 1;
  const sections = [
    section(`${categoryIcon(draft.category)} ${categoryLabel(lang, draft.category)}`, t(lang, `ticketForm.${key}.hint`)),
  ];
  if (draft.what) sections.push(section(t(lang, 'ticketCard.what'), draft.what));
  if (draft.details) sections.push(section(t(lang, 'ticketCard.details'), clamp(draft.details, 300)));
  const write = actionButton(`${STEP_ID}:${key}`, `${S.arrow} ${t(lang, `ticketForm.${key}.button`)}`, ButtonStyle.Primary);
  const buttons =
    key === 'link'
      ? [
          buttonRow(
            write,
            actionButton(SKIP_ID, t(lang, 'ticketForm.skip')),
            actionButton(CANCEL_ID, t(lang, 'ticketForm.cancel')),
          ),
        ]
      : [buttonRow(write, actionButton(CANCEL_ID, t(lang, 'ticketForm.cancel')))];
  return {
    lang,
    image: 'support',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, `ticketForm.${key}.title`),
        intro: t(lang, 'ticketForm.of', { step: here, steps: STEPS.length }),
        sections,
      }),
    ],
    buttons,
  };
}

export function cancelledSpec(lang) {
  return {
    lang,
    ephemeral: true,
    pages: [page({ title: t(lang, 'ticketForm.pickTitle'), intro: t(lang, 'ticketForm.cancelled'), sections: [] })],
  };
}

export function expiredSpec(lang) {
  const copy = failureCopy(lang, 'ticketExpired');
  return {
    lang,
    ephemeral: true,
    image: 'support',
    pages: [
      page({
        title: t(lang, 'ticketForm.pickTitle'),
        intro: copy.what,
        sections: [section(t(lang, 'failures.nextLabel'), copy.next)],
      }),
    ],
  };
}

export function noticeSpec(lang, line) {
  return { lang, ephemeral: true, pages: [page({ title: t(lang, 'ticketForm.pickTitle'), intro: line, sections: [] })] };
}

// One modal per step. The label says what is wanted, the field is required.
export function formModal(lang, step) {
  const key = STEPS.includes(String(step)) ? String(step) : 'what';
  const field = new TextInputBuilder()
    .setCustomId('value')
    .setLabel(String(t(lang, `ticketForm.${key}.label`)).slice(0, 45))
    .setStyle(key === 'details' ? TextInputStyle.Paragraph : TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(MAX[key])
    .setPlaceholder(String(t(lang, `ticketForm.${key}.placeholder`)).slice(0, 100));
  if (key !== 'link') field.setMinLength(1);
  return new ModalBuilder()
    .setCustomId(`${FORM_ID}:${key}`)
    .setTitle(String(t(lang, `ticketForm.${key}.title`)).slice(0, 45))
    .addComponents(new ActionRowBuilder().addComponents(field));
}

// ---------------------------------------------------------------- the card

// One gold card: the category with its icon, who asked, what, the details, the
// link, the Berlin time, and then who claimed it or why it closed.
export function cardSections(lang, ticket) {
  const sections = [
    section(`${categoryIcon(ticket.category)} ${categoryLabel(lang, ticket.category)}`, t(lang, `ticketCategories.${ticket.category}.hint`)),
    section(t(lang, 'ticketCard.requester'), `<@${ticket.userId}> ${mono(ticket.username)}`),
    section(t(lang, 'ticketCard.what'), ticket.what || t(lang, 'common.none')),
    section(t(lang, 'ticketCard.details'), ticket.details || t(lang, 'common.none')),
  ];
  if (ticket.link) sections.push(section(t(lang, 'ticketCard.link'), ticket.link));
  // Piece 42: the three answers of a new member, so nobody asks again.
  if (ticket.onboarding) {
    const told = onboardingLines(lang, ticket.onboarding);
    if (told.length > 0) sections.push(section(t(lang, 'onboarding.cardTitle'), told.join('\n')));
  }
  sections.push(section(t(lang, 'ticketCard.opened'), berlinTime(ticket.openedAt)));
  if (ticket.claimedBy) sections.push(section(t(lang, 'ticketCard.claimed'), `<@${ticket.claimedBy}>`));
  if (ticket.closedAt) {
    sections.push(
      section(
        t(lang, 'ticketCard.closed'),
        `${t(lang, `ticketReasons.${ticket.reason ?? 'solved'}`)} ${S.dot} <@${ticket.closedBy}> ${S.dot} ${berlinTime(ticket.closedAt)}`,
      ),
    );
  }
  return sections;
}

export function ticketCardSpec(lang, ticket) {
  const claimed = Boolean(ticket.claimedBy);
  const closed = Boolean(ticket.closedAt);
  return {
    lang,
    image: 'support',
    footer: `${t(lang, 'ticketCard.ticket')} #${ticket.id}`,
    pages: [
      page({
        title: `${categoryLabel(lang, ticket.category)} ${S.dot} ${ticket.username}`,
        intro: t(lang, 'ticketCard.intro'),
        sections: cardSections(lang, ticket),
      }),
    ],
    buttons: [
      buttonRow(
        actionButton(`${CLAIM_ID}:${ticket.id}`, t(lang, 'ticketCard.claim'), ButtonStyle.Primary, claimed || closed),
        actionButton(`${SHUT_ID}:${ticket.id}`, t(lang, 'ticketCard.close'), ButtonStyle.Danger, closed),
        actionButton(`${REOPEN_ID}:${ticket.id}`, t(lang, 'ticketCard.reopen'), ButtonStyle.Secondary, !closed),
        // Piece 42: the saved answers, one tap away for the team.
        actionButton(CANNED_OPEN_ID, t(lang, 'canned.open'), ButtonStyle.Secondary),
      ),
    ],
  };
}

// The thank-you panel in the room: the number, the promise, and a Close button
// for the person who opened it.
export function thanksSpec(lang, ticket) {
  return {
    lang,
    pages: [
      page({
        title: t(lang, 'ticketThanks.title'),
        intro: t(lang, 'ticketThanks.line', { number: ticket.id }),
        sections: [
          section(t(lang, 'ticketCard.opened'), berlinTime(ticket.openedAt)),
          section(t(lang, 'ticketCard.requester'), `<@${ticket.userId}>`),
        ],
      }),
    ],
    buttons: [buttonRow(actionButton(`${SHUT_ID}:${ticket.id}`, t(lang, 'ticketThanks.close'), ButtonStyle.Danger))],
  };
}

export function openedSpec(lang, { number, channel }) {
  return {
    lang,
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'ticketThanks.title'),
        intro: t(lang, 'ticketCard.openedLine', { channel: `<#${channel}>`, number }),
        sections: [],
      }),
    ],
  };
}

// ----------------------------------------------------------- the close form

// A modal with the three reasons as one select.
export function closeModal(lang, id) {
  const menu = new StringSelectMenuBuilder()
    .setCustomId('reason')
    .setPlaceholder(t(lang, 'ticketReasons.hint'))
    .addOptions(REASONS.map((key) => ({ label: t(lang, `ticketReasons.${key}`), value: key })));
  return new ModalBuilder()
    .setCustomId(`${SHUT_FORM_ID}:${id}`)
    .setTitle(String(t(lang, 'ticketCard.close')).slice(0, 45))
    .addLabelComponents(new LabelBuilder().setLabel(String(t(lang, 'ticketReasons.label')).slice(0, 45)).setStringSelectMenuComponent(menu));
}

// The reason from a select inside a modal. Older shapes are read too.
export function reasonFrom(interaction) {
  const fields = interaction?.fields;
  const field = fields?.getField?.('reason');
  const raw =
    field?.values?.[0] ??
    field?.value ??
    fields?.getStringSelectValues?.('reason')?.[0] ??
    interaction?.values?.[0] ??
    '';
  return REASONS.includes(String(raw)) ? String(raw) : '';
}

// ------------------------------------------------------------------ the flow

export async function openPicker(interaction, { lang }) {
  return replyPanel(interaction, pickerSpec(lang));
}

async function startSteps(interaction, { lang, category }) {
  const key = draftKey(interaction);
  const draft = setDraft(key, {
    category: TICKET_CATEGORIES.includes(String(category)) ? String(category) : 'other',
    what: '',
    details: '',
    link: '',
  });
  return updatePanel(interaction, stepSpec(lang, 'what', draft));
}

async function showForm(interaction, { lang, step }) {
  return interaction.showModal(formModal(lang, step));
}

// A modal answer moves the draft one step on, and finishes after the link.
async function takeAnswer(interaction, { lang, step, store, client, log = ticketLog() }) {
  const key = draftKey(interaction);
  const draft = getDraft(key);
  const value = String(interaction.fields?.getTextInputValue?.('value') ?? '').trim();
  if (!draft) return replyPanel(interaction, expiredSpec(lang));
  if (step === 'link') {
    if (!/^https?:\/\//i.test(value)) {
      return replyPanel(interaction, {
        ...stepSpec(lang, 'link', draft),
        pages: [
          page({
            title: t(lang, 'ticketForm.link.title'),
            intro: t(lang, 'ticketForm.link.bad'),
            sections: [section(t(lang, 'ticketCard.link'), clamp(value, 200))],
          }),
        ],
      });
    }
    draft.link = value.slice(0, MAX.link);
  } else {
    draft[STEPS.includes(String(step)) ? String(step) : 'what'] = value.slice(0, MAX[step] ?? 100);
  }
  setDraft(key, draft);
  if (step === 'what') return replyPanel(interaction, stepSpec(lang, 'details', draft));
  if (step === 'details') return replyPanel(interaction, stepSpec(lang, 'link', draft));
  return finishTicket(interaction, { lang, store, client, log });
}

// The whole ticket in one card. The room is a private thread in #support.
export async function createTicket(interaction, { lang, draft, log = ticketLog(), store = null }) {
  const guild = interaction.guild;
  const support = findInCache(guild?.channels?.cache, 'support');
  if (!support?.threads?.create) {
    return { ok: false, reason: 'channel' };
  }

  const user = interaction.user;
  const title = threadTitle(draft, user);
  let thread = null;
  try {
    thread = await support.threads.create({
      name: title,
      type: ChannelType.PrivateThread,
      invitable: false,
      autoArchiveDuration: 10080,
      reason: `Ticket from ${user.tag ?? user.username}`,
    });
    await thread.members.add(user.id).catch((error) => logError('ticket: cannot add the requester', error));
    const adminRole = findRole(guild, 'Admin');
    if (adminRole) {
      const team = guild.members?.cache?.filter?.((member) => member.roles?.cache?.has?.(adminRole.id)) ?? [];
      for (const member of [...team.values()].slice(0, 20)) {
        await thread.members.add(member.id).catch(() => {});
      }
    }
  } catch (error) {
    logError('ticket: cannot open the thread', error);
    return { ok: false, reason: 'thread' };
  }

  // Piece 42: a ticket from the three questions carries them on the card.
  const told = draft.onboarding ? onboardingFrom(draft.onboarding) : null;
  const onboarding = told && onboardingComplete(told) ? told : null;
  const entry = log.add({
    guildId: guild.id,
    channelId: thread.id,
    category: draft.category,
    userId: user.id,
    username: user.username,
    what: onboarding ? onboarding.kind : draft.what,
    details: onboarding ? onboarding.goal : draft.details,
    link: onboarding && /^https?:\/\//i.test(onboarding.domain) ? onboarding.domain : draft.link,
    onboarding,
    openedAt: Date.now(),
  });

  await thread
    .send({ ...buildPanelPayload(ticketCardSpec(lang, entry), 0, null), allowedMentions: { parse: [] } })
    .catch((error) => logError('ticket: the card did not send', error));
  await thread
    .send({ ...buildPanelPayload(thanksSpec(lang, entry), 0, null), allowedMentions: { parse: [] } })
    .catch((error) => logError('ticket: the thanks panel did not send', error));
  // Piece 43: the questions of this ticket, asked in the room before staff look.
  if (!entry.onboarding) {
    await thread
      .send({ ...buildPanelPayload(intakeSpec(lang, entry), 0, null), allowedMentions: { parse: [] } })
      .catch((error) => logError('ticket: the intake card did not send', error));
  }

  await logAction(
    guild,
    {
      tone: 'quiet',
      title: t(lang, 'log.ticketOpened'),
      fields: [
        { name: t(lang, 'log.moderator'), value: `<@${user.id}> (${user.id})` },
        { name: t(lang, 'ticketCard.ticket'), value: `#${entry.id} ${categoryLabel(lang, entry.category)}` },
        { name: t(lang, 'log.channel'), value: `<#${thread.id}>` },
      ],
    },
    lang,
  ).catch?.((error) => logError('ticket log', error));

  store?.ticketOpened?.(guild.id);
  return { ok: true, entry, thread };
}

async function finishTicket(interaction, { lang, store, client, log = ticketLog() }) {
  const key = draftKey(interaction);
  const draft = getDraft(key);
  if (!draft) return replyPanel(interaction, expiredSpec(lang));
  dropDraft(key);
  await deferFirst(interaction, { ephemeral: true });
  const result = await createTicket(interaction, { lang, draft, store, log });
  if (!result.ok) {
    return replyPanel(interaction, {
      ...expiredSpec(lang),
      pages: [
        page({
          title: t(lang, 'ticketForm.pickTitle'),
          intro: t(lang, result.reason === 'channel' ? 'mySites.failed' : 'common.somethingWrong'),
          sections: [],
        }),
      ],
    });
  }
  return replyPanel(interaction, openedSpec(lang, { number: result.entry.id, channel: result.thread.id }));
}

// ------------------------------------------------------------------ staff

function noticeFor(lang, reason, extra = {}) {
  if (reason === 'taken') return t(lang, 'ticketNotice.taken', { user: `<@${extra.by ?? '?'}>` });
  if (reason === 'mine') return t(lang, 'ticketNotice.mine');
  if (reason === 'closed') return t(lang, 'ticketNotice.closed');
  if (reason === 'open') return t(lang, 'ticketNotice.open');
  if (reason === 'missing') return t(lang, 'ticketNotice.missing');
  if (reason === 'reason') return t(lang, 'ticketNotice.reason');
  return t(lang, 'ticketNotice.staff');
}

// Edits the card in place. A client that cannot send a container keeps working
// through the panel fallback.
async function refreshCard(interaction, lang, ticket) {
  const payload = buildPanelPayload(ticketCardSpec(lang, ticket), 0, null);
  try {
    if (typeof interaction.update === 'function' && !interaction.deferred && !interaction.replied) {
      return await interaction.update(payload);
    }
  } catch (error) {
    logError('ticket: the card did not update', error);
  }
  return interaction.message?.edit?.(payload).catch(() => {});
}

async function onClaim(interaction, { lang, log }) {
  const id = String(interaction.customId).split(':')[2];
  const staff = isStaff(interaction.member);
  const result = log.claim(id, interaction.user.id, { staff });
  if (!result.ok) return replyPanel(interaction, noticeSpec(lang, noticeFor(lang, result.reason, result)));
  return refreshCard(interaction, lang, result.ticket);
}

async function onShut(interaction, { lang, log }) {
  const id = String(interaction.customId).split(':')[2];
  const ticket = log.get(id);
  const verdict = (() => {
    if (!ticket) return 'missing';
    if (ticket.closedAt) return 'closed';
    const opener = String(ticket.userId) === String(interaction.user.id);
    return opener || isStaff(interaction.member) ? '' : 'staff';
  })();
  if (verdict) return replyPanel(interaction, noticeSpec(lang, noticeFor(lang, verdict)));
  return interaction.showModal(closeModal(lang, id));
}

async function onShutForm(interaction, { lang, log, client }) {
  const id = String(interaction.customId).split(':')[2];
  const reason = reasonFrom(interaction);
  if (!reason) {
    return replyPanel(interaction, noticeSpec(lang, t(lang, 'ticketNotice.reason')));
  }
  const result = log.close(id, interaction.user.id, { staff: isStaff(interaction.member), reason });
  if (!result.ok) return replyPanel(interaction, noticeSpec(lang, noticeFor(lang, result.reason, result)));

  const ticket = result.ticket;
  await interaction.deferUpdate?.().catch(() => {});
  await refreshCard({ ...interaction, deferred: true }, lang, ticket);

  // The room stays, locked, with the Reopen button on the card.
  const thread = interaction.channel;
  await thread?.setLocked?.(true, 'Ticket closed').catch(() => {});

  // Piece 42: the transcript file and its line in the index, for the team.
  if (thread?.messages?.fetch) {
    const { text, count } = await buildTranscript(thread);
    const file = `${String(thread.name ?? 'ticket')}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`;
    saveTranscript(file, text);
    addTranscript({
      memberId: ticket.userId,
      name: file,
      number: ticket.id,
      category: ticket.category,
      messages: count,
      reason: t(lang, `ticketReasons.${result.reason}`),
      closedBy: interaction.user.id,
    });
  }
  await thread
    ?.send({
      embeds: [
        okCard(lang, t(lang, 'ticketCard.closed'), `${t(lang, `ticketReasons.${result.reason}`)} ${S.dot} <@${interaction.user.id}>`),
      ],
      allowedMentions: { parse: [] },
    })
    .catch(() => {});

  // The person who asked hears why, in a DM, and may rate the ticket.
  const opener = await (client?.users ?? interaction.client?.users)?.fetch?.(ticket.userId).catch(() => null);
  await opener
    ?.send({
      embeds: [
        okCard(
          lang,
          t(lang, 'ticketDm.title'),
          t(lang, 'ticketDm.line', {
            number: ticket.id,
            reason: t(lang, `ticketReasons.${result.reason}`),
            user: `<@${interaction.user.id}>`,
          }),
        ),
      ],
    })
    .catch(() => {});
  await opener
    ?.send(ratingPayload(lang, { ticketId: String(ticket.channelId ?? interaction.channelId ?? ticket.id), number: ticket.id }))
    .catch(() => {});
  return undefined;
}

// ------------------------------------------------------- piece 42 onboarding

async function startOnboarding(interaction, { lang }) {
  setDraft(draftKey(interaction), {
    category: ONBOARD_CATEGORY,
    what: '',
    details: '',
    link: '',
    onboarding: {},
  });
  return replyPanel(interaction, onboardingSpec(lang, 'kind', {}));
}

async function askOnboarding(interaction, { lang, step }) {
  const draft = getDraft(draftKey(interaction));
  if (!draft) return replyPanel(interaction, expiredSpec(lang));
  return interaction.showModal(onboardingModal(lang, step));
}

// One answer in, one step on. After the third the ticket opens.
async function takeOnboarding(interaction, { lang, step, store, client, log = ticketLog() }) {
  const key = draftKey(interaction);
  const draft = getDraft(key);
  if (!draft) return replyPanel(interaction, expiredSpec(lang));
  const here = stepOf(step);
  const value = String(interaction.fields?.getTextInputValue?.('value') ?? '').trim();
  draft.onboarding = { ...onboardingFrom(draft.onboarding), [here]: value.slice(0, ONBOARD_MAX) };
  setDraft(key, draft);
  const next = nextStep(here);
  if (next) return replyPanel(interaction, onboardingSpec(lang, next, draft.onboarding));
  return finishTicket(interaction, { lang, store, client, log });
}

async function onReopen(interaction, { lang, log }) {
  const id = String(interaction.customId).split(':')[2];
  const result = log.reopen(id, interaction.user.id, { staff: isStaff(interaction.member) });
  if (!result.ok) return replyPanel(interaction, noticeSpec(lang, noticeFor(lang, result.reason, result)));
  await interaction.channel?.setLocked?.(false, 'Ticket reopened').catch(() => {});
  return refreshCard(interaction, lang, result.ticket);
}

// ------------------------------------------------------------------ the view

// Read only: the last ten tickets and the count per category.
export function recentSpec(lang, items = [], { limit = 10 } = {}) {
  const list = items.slice(0, limit);
  const counts = Object.fromEntries(TICKET_CATEGORIES.map((key) => [key, 0]));
  for (const item of items) counts[TICKET_CATEGORIES.includes(String(item.category)) ? String(item.category) : 'other'] += 1;
  const lines = list.map((item) =>
    t(lang, 'ticketStaff.line', {
      number: item.id,
      category: `${categoryIcon(item.category)} ${categoryLabel(lang, item.category)}`,
      user: `<@${item.userId}>`,
      state:
        item.closedAt
          ? t(lang, 'ticketStaff.stateClosed')
          : item.claimedBy
            ? t(lang, 'ticketStaff.stateClaimed')
            : t(lang, 'ticketStaff.stateOpen'),
    }),
  );
  return {
    lang,
    image: 'support',
    pages: [
      page({
        title: t(lang, 'ticketStaff.recent'),
        intro: t(lang, 'ticketStaff.recentIntro'),
        sections: [
          section(t(lang, 'ticketStaff.recent'), lines.length > 0 ? lines.join('\n') : t(lang, 'ticketStaff.none')),
          section(
            t(lang, 'ticketStaff.perCategory'),
            TICKET_CATEGORIES.map((key) => `${ICONS[key]} ${categoryLabel(lang, key)} ${mono(String(counts[key]))}`).join('\n'),
          ),
        ],
      }),
    ],
  };
}

// ------------------------------------------------------------- piece 43 intake

// Reads the modal and writes the answers onto the ticket.
async function takeIntake(interaction, { lang, log, id }) {
  const ticket = log.get(id);
  if (!ticket) return updatePanel(interaction, intakeDoneSpec(lang));
  const own = String(ticket.userId) === String(interaction.user?.id);
  const values = intakeFrom({
    site: interaction.fields?.getTextInputValue?.('site'),
    wrong: interaction.fields?.getTextInputValue?.('wrong'),
    link: interaction.fields?.getTextInputValue?.('link'),
  });
  if (!own && !isStaff(interaction.member)) return updatePanel(interaction, intakeDoneSpec(lang));
  log.update(ticket.id, { onboarding: intakeToTicket(values) });
  return updatePanel(interaction, intakeDoneSpec(lang));
}

// ------------------------------------------------------------------ routing

// Returns true when this module took the interaction. The bot calls it before
// the general UI router, so the ticket button never opens a bare room.
export async function handleTicketFlow(interaction, { store = null, client = null, dir = config.dataDir } = {}) {
  // Piece 42: a member's own language first, then the server setting.
  const lang =
    (interaction.guildId &&
      (store?.languageFor?.(interaction.guildId, interaction.user?.id) ?? store?.language?.(interaction.guildId))) ||
    config.defaultLanguage ||
    'en';
  const id = String(interaction.customId ?? '');
  const log = ticketLog(dir);

  if (typeof interaction.isButton === 'function' && interaction.isButton()) {
    // Piece 42: "I need help" asks three short questions first.
    if (id === ONBOARD_START_ID) {
      await startOnboarding(interaction, { lang });
      return true;
    }
    if (id === ONBOARD_CANCEL_ID) {
      dropDraft(draftKey(interaction));
      await updatePanel(interaction, cancelledSpec(lang));
      return true;
    }
    // Piece 43: the member opens the three questions of this ticket.
    if (id.startsWith(`${INTAKE_OPEN_ID}:`)) {
      await interaction.showModal(intakeModal(lang, id.split(':')[2]));
      return true;
    }
    // Piece 42: the saved answers, for the team only.
    if (id === CANNED_OPEN_ID) {
      if (!isStaff(interaction.member)) {
        await interaction
          .reply({ embeds: [errorCard(lang, t(lang, 'canned.staffOnly'))], flags: E })
          .catch(() => {});
        return true;
      }
      await replyPanel(interaction, cannedSpec(lang, answers()));
      return true;
    }
    if (id.startsWith(`${ONBOARD_ANSWER_ID}:`)) {
      await askOnboarding(interaction, { lang, step: id.split(':')[2] });
      return true;
    }
    if (id === OPEN_ID) {
      await openPicker(interaction, { lang });
      return true;
    }
    if (id === CANCEL_ID) {
      dropDraft(draftKey(interaction));
      await updatePanel(interaction, cancelledSpec(lang));
      return true;
    }
    if (id === SKIP_ID) {
      await finishTicket(interaction, { lang, store, client, log });
      return true;
    }
    if (id.startsWith(`${STEP_ID}:`)) {
      await showForm(interaction, { lang, step: id.split(':')[2] });
      return true;
    }
    if (id.startsWith(`${CLAIM_ID}:`)) {
      await onClaim(interaction, { lang, log });
      return true;
    }
    if (id.startsWith(`${SHUT_ID}:`)) {
      await onShut(interaction, { lang, log });
      return true;
    }
    if (id.startsWith(`${REOPEN_ID}:`)) {
      await onReopen(interaction, { lang, log });
      return true;
    }
    return false;
  }

  if (typeof interaction.isStringSelectMenu === 'function' && interaction.isStringSelectMenu() && id === PICKER_ID) {
    await startSteps(interaction, { lang, category: interaction.values?.[0] });
    return true;
  }

  if (typeof interaction.isModalSubmit === 'function' && interaction.isModalSubmit()) {
    // Piece 42: the three short questions, then the ticket.
    if (id.startsWith(`${ONBOARD_FORM_ID}:`)) {
      await takeOnboarding(interaction, { lang, step: id.split(':')[2], store, client, log });
      return true;
    }
    // Piece 43: the answers of the ticket questions go into the ticket log.
    if (id.startsWith(`${INTAKE_FORM_ID}:`)) {
      await takeIntake(interaction, { lang, log, id: id.split(':')[2] });
      return true;
    }
    if (id.startsWith(`${FORM_ID}:`)) {
      await takeAnswer(interaction, { lang, step: id.split(':')[2], store, client, log });
      return true;
    }
    if (id.startsWith(`${SHUT_FORM_ID}:`)) {
      await onShutForm(interaction, { lang, log, client });
      return true;
    }
  }
  return false;
}

export { E };
