// The site brief (v1.30.0): /brief opens a short form, saves the answer and
// opens a private thread. The thread holds one card with the brief and the plan
// picker, so the member and the team keep one place per site.
//
// Nothing is sent to a network. The brief lives in store.json under DATA_DIR,
// so /plan reads it after a restart too.

import { ChannelType, MessageFlags } from 'discord.js';
import { deferFirst, replyAfter } from './network-reply.js';
import { t } from '../i18n.js';
import { card, errorCard } from '../ui/embeds.js';
import { failureLang, failureSpec } from './failure.js';
import { replyPanel } from '../ui/panel.js';
import { linkButton, row, selectRow } from '../ui/components.js';
import { config } from '../config.js';
import { isStaff } from '../guards.js';
import { logError } from '../logger.js';
import { CONTACT_EMAIL, PLAN_KEYS, planLine, planOf, priceText, sitesText } from './plans.js';

export const MODAL_ID = 'brief:modal';
export const PLAN_ID = 'brief:plan';
export const MAX_BRIEFS = 20;
export const MAX_NAME = 80;
export const MAX_WHAT = 600;
export const MAX_LOOK = 120;
const E = MessageFlags.Ephemeral;

export function briefsOf(store, guildId, userId) {
  const meta = store.meta(guildId);
  meta.briefs ??= {};
  const list = meta.briefs[String(userId)] ?? [];
  meta.briefs[String(userId)] = list;
  return list;
}

export function briefById(store, guildId, briefId) {
  const meta = store.meta(guildId);
  for (const list of Object.values(meta.briefs ?? {})) {
    const found = (list ?? []).find((brief) => String(brief.id) === String(briefId));
    if (found) return found;
  }
  return null;
}

export function latestBrief(store, guildId, userId) {
  const list = briefsOf(store, guildId, userId);
  return list.length > 0 ? list[list.length - 1] : null;
}

// The month starts on the first day of the calendar month, UTC.
export function monthStart(now = Date.now()) {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

export function monthlyBriefs(list, now = Date.now()) {
  const start = monthStart(now);
  return list.filter((brief) => Number(brief.at ?? 0) >= start);
}

export function addBrief(store, guildId, userId, input = {}) {
  const list = briefsOf(store, guildId, userId);
  const id = Math.max(0, ...list.map((brief) => Number(brief.id) || 0)) + 1;
  const brief = {
    id,
    userId: String(userId),
    name: String(input.name ?? '').trim().slice(0, MAX_NAME),
    what: String(input.what ?? '').trim().slice(0, MAX_WHAT),
    look: String(input.look ?? '').trim().slice(0, MAX_LOOK),
    email: String(input.email ?? '').trim().slice(0, 120),
    plan: planOf(input.plan).key,
    at: Date.now(),
    threadId: String(input.threadId ?? ''),
    channelId: String(input.channelId ?? ''),
  };
  list.push(brief);
  if (list.length > MAX_BRIEFS) list.splice(0, list.length - MAX_BRIEFS);
  store.save();
  return brief;
}

export function setPlan(store, guildId, briefId, planKey) {
  const brief = briefById(store, guildId, briefId);
  if (!brief) return { ok: false, reason: 'missing' };
  brief.plan = planOf(planKey).key;
  brief.planAt = Date.now();
  store.save();
  return { ok: true, brief };
}

// A wrong or empty field comes back as one clear line, never a crash.
export function validateBrief(input = {}) {
  const problems = [];
  const name = String(input.name ?? '').trim();
  const what = String(input.what ?? '').trim();
  const look = String(input.look ?? '').trim();
  const email = String(input.email ?? '').trim();
  if (name.length < 2) problems.push(t(input.lang ?? 'en', 'brief.problemName'));
  if (what.length < 10) problems.push(t(input.lang ?? 'en', 'brief.problemWhat'));
  if (look.length < 2) problems.push(t(input.lang ?? 'en', 'brief.problemLook'));
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) problems.push(t(input.lang ?? 'en', 'brief.problemEmail'));
  return problems;
}

// ---------------------------------------------------------------- the cards

export function briefFields(lang, brief) {
  const plan = planOf(brief.plan);
  return [
    { name: t(lang, 'brief.fieldName'), value: brief.name },
    { name: t(lang, 'brief.fieldWhat'), value: brief.what },
    { name: t(lang, 'brief.fieldLook'), value: brief.look },
    { name: t(lang, 'brief.fieldPlan'), value: `${planLine(lang, plan.key)}\n${t(lang, 'brief.contactLine', { email: brief.email })}` },
  ];
}

export function planSelect(lang, brief) {
  return selectRow(
    `${PLAN_ID}:${brief.id}`,
    t(lang, 'brief.pickPlan'),
    PLAN_KEYS.map((key) => ({
      label: t(lang, `plan.name.${key}`),
      value: key,
      description: `${priceText(lang, planOf(key).price)} - ${sitesText(lang, key)}`.slice(0, 100),
    })),
  );
}

// The card in the thread: the brief, the plan and the next step.
export function briefThreadPayload(lang, brief) {
  const embed = card({
    lang,
    title: t(lang, 'brief.threadTitle', { name: brief.name }),
    intro: t(lang, 'brief.threadIntro'),
    tone: 'calm',
    fields: [
      ...briefFields(lang, brief),
      { name: t(lang, 'brief.fieldNext'), value: t(lang, 'brief.threadNext') },
    ],
  });
  return {
    embeds: [embed],
    components: [
      planSelect(lang, brief),
      row(linkButton(t(lang, 'brief.priceButton'), `${config.siteUrl}/#price`)),
    ],
  };
}

// The plan card of /plan: what the member chose, what is used, what is left.
export function planPayload(lang, { brief = null, used = 0 } = {}) {
  const plan = planOf(brief?.plan);
  const limit = plan.sites;
  const left = limit === null ? null : Math.max(0, limit - used);
  const usage =
    limit === null
      ? t(lang, 'plan.usageUnlimited', { used })
      : t(lang, 'plan.usage', { used, limit, left });
  const reset = new Date(monthStart()).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const embed = card({
    lang,
    title: t(lang, 'plan.title'),
    intro: t(lang, 'plan.intro'),
    tone: 'calm',
    fields: [
      { name: t(lang, 'plan.current'), value: brief ? planLine(lang, plan.key) : t(lang, 'plan.noPlan') },
      { name: t(lang, 'plan.thisMonth'), value: `${usage}\n${t(lang, 'plan.reset', { date: reset })}` },
      { name: t(lang, 'plan.all'), value: PLAN_KEYS.map((key) => planLine(lang, key)).join('\n') },
      { name: t(lang, 'plan.contact'), value: t(lang, 'plan.contactLine', { email: CONTACT_EMAIL }) },
    ],
  });
  const buttons = row(linkButton(t(lang, 'plan.briefButton'), `${config.siteUrl}/#check`));
  return { embeds: [embed], components: [buttons] };
}

// ------------------------------------------------------------------ the flow

function threadName(user) {
  const base = String(user?.username ?? 'site').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  return `brief-${base || 'site'}`.slice(0, 90);
}

async function openThread(channel, user) {
  if (!channel?.threads?.create) return null;
  const name = threadName(user);
  for (const type of [ChannelType.PrivateThread, ChannelType.PublicThread]) {
    try {
      const options = { name, type, reason: 'Uplift site brief' };
      // Only a private thread takes this flag.
      if (type === ChannelType.PrivateThread) options.invitable = false;
      return await channel.threads.create(options);
    } catch (error) {
      logError('brief: thread', error);
    }
  }
  return null;
}

async function submitBrief(interaction, { store, lang }) {
  const fields = interaction.fields;
  const input = {
    name: fields?.getTextInputValue?.(`brief_name`) ?? '',
    what: fields?.getTextInputValue?.(`brief_what`) ?? '',
    look: fields?.getTextInputValue?.(`brief_look`) ?? '',
    email: fields?.getTextInputValue?.(`brief_email`) ?? '',
    lang,
  };
  const problems = validateBrief(input);
  if (problems.length > 0) {
    return interaction.reply({
      embeds: [errorCard(lang, problems.join('\n'), t(lang, 'brief.problemTitle'))],
      flags: E,
    });
  }

  const list = briefsOf(store, interaction.guildId, interaction.user.id);
  // The plan of the last saved brief counts, so an upgrade opens more sites.
  const plan = planOf(list.length > 0 ? list[list.length - 1].plan : 'free');
  const open = monthlyBriefs(list).length;
  if (plan.sites !== null && open >= plan.sites) {
    const failLang = failureLang(interaction, store, lang);
    return replyPanel(
      interaction,
      failureSpec(failLang, plan.key === 'free' ? 'freeSites' : 'planLimit', {
        title: t(failLang, 'brief.problemTitle'),
        vars: { count: plan.sites },
        image: 'sites',
      }),
    );
  }

  await deferFirst(interaction, { ephemeral: true });
  const thread = await openThread(interaction.channel, interaction.user);
  const brief = addBrief(store, interaction.guildId, interaction.user.id, {
    ...input,
    threadId: thread?.id ?? '',
    channelId: interaction.channelId ?? '',
  });

  if (!thread) {
    const payload = briefThreadPayload(lang, brief);
    return replyAfter(interaction, {
      embeds: [
        card({
          lang,
          title: t(lang, 'brief.savedTitle'),
          intro: t(lang, 'brief.noThread'),
          tone: 'calm',
          fields: briefFields(lang, brief),
        }),
      ],
      components: payload.components,
      flags: E,
    });
  }

  await thread.send(briefThreadPayload(lang, brief)).catch((error) => logError('brief: thread card', error));
  return replyAfter(interaction, {
    embeds: [
      card({
        lang,
        title: t(lang, 'brief.savedTitle'),
        intro: t(lang, 'brief.saved', { thread: `<#${brief.threadId}>` }),
        tone: 'calm',
        fields: [{ name: t(lang, 'brief.fieldNext'), value: t(lang, 'brief.savedNext') }],
      }),
    ],
    flags: E,
  });
}

function pickPlan(interaction, { store, lang }) {
  const id = String(interaction.customId ?? '').slice(`${PLAN_ID}:`.length);
  const brief = briefById(store, interaction.guildId, id);
  if (!brief) {
    const failLang = failureLang(interaction, store, lang);
    return replyPanel(interaction, failureSpec(failLang, 'briefExpired', { image: 'sites' }));
  }
  const mine = String(brief.userId) === String(interaction.user?.id);
  if (!mine && !isStaff(interaction.member)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'brief.notYours'))], flags: E });
  }
  const planKey = String(interaction.values?.[0] ?? '');
  if (!PLAN_KEYS.includes(planKey)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'brief.badPlan'))], flags: E });
  }
  const saved = setPlan(store, interaction.guildId, brief.id, planKey);
  const payload = briefThreadPayload(lang, saved.brief);
  if (typeof interaction.update === 'function') return interaction.update(payload);
  return interaction.reply({ ...payload, flags: E });
}

// Called from the interaction router. Returns true when it handled the press.
export async function handleBriefInteraction(interaction, { store, lang }) {
  if (!store || !interaction?.guildId) return false;
  if (interaction.isModalSubmit?.() && interaction.customId === MODAL_ID) {
    await submitBrief(interaction, { store, lang });
    return true;
  }
  if (interaction.isStringSelectMenu?.() && String(interaction.customId ?? '').startsWith(`${PLAN_ID}:`)) {
    await pickPlan(interaction, { store, lang });
    return true;
  }
  return false;
}

// The form. Four short fields, each with a hint that says why it matters.
export function briefModal(lang) {
  return {
    customId: MODAL_ID,
    title: t(lang, 'brief.modalTitle').slice(0, 45),
    inputs: [
      { id: 'brief_name', label: t(lang, 'brief.formName').slice(0, 45), placeholder: t(lang, 'brief.formNameHint').slice(0, 100), max: MAX_NAME },
      { id: 'brief_what', label: t(lang, 'brief.formWhat').slice(0, 45), placeholder: t(lang, 'brief.formWhatHint').slice(0, 100), max: MAX_WHAT, paragraph: true },
      { id: 'brief_look', label: t(lang, 'brief.formLook').slice(0, 45), placeholder: t(lang, 'brief.formLookHint').slice(0, 100), max: MAX_LOOK },
      { id: 'brief_email', label: t(lang, 'brief.formEmail').slice(0, 45), placeholder: t(lang, 'brief.formEmailHint').slice(0, 100), max: 120 },
    ],
  };
}
