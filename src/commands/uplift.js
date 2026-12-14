// v1.30.0: the site side of Uplift. /brief opens the form and the private
// thread, /plan reads what is stored, /referral shows and saves a code.
// Every reply is one gold card from src/ui/embeds.js.

import {
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { isStaff } from '../guards.js';
import { card, errorCard } from '../ui/embeds.js';
import { linkButton, row } from '../ui/components.js';
import { S, mono } from '../ui/theme.js';
import { referralCode, referralUrl } from '../features/share.js';
import { briefModal, briefsOf, latestBrief, monthlyBriefs, planPayload } from '../features/briefs.js';
import { CONTACT_EMAIL, PARTNER_CODE, cleanCode, codeValid } from '../features/plans.js';

const E = MessageFlags.Ephemeral;

// ---------------------------------------------------------------- the brief

export async function brief(interaction, { lang }) {
  const spec = briefModal(lang);
  const modal = new ModalBuilder().setCustomId(spec.customId).setTitle(spec.title);
  for (const input of spec.inputs) {
    const field = new TextInputBuilder()
      .setCustomId(input.id)
      .setLabel(input.label)
      .setPlaceholder(input.placeholder)
      .setRequired(true)
      .setMaxLength(input.max)
      .setStyle(input.paragraph ? TextInputStyle.Paragraph : TextInputStyle.Short);
    modal.addComponents(row(field));
  }
  return interaction.showModal(modal);
}

// ----------------------------------------------------------------- the plan

export async function plan(interaction, { lang, store }) {
  const member = interaction.options?.getUser?.('member') ?? null;
  const mine = !member || member.id === interaction.user.id;
  if (!mine && !isStaff(interaction.member)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'referral.staffOnly'))], flags: E });
  }
  const userId = member?.id ?? interaction.user.id;
  const list = briefsOf(store, interaction.guildId, userId);
  const brief = latestBrief(store, interaction.guildId, userId);
  const used = monthlyBriefs(list).length;
  const payload = planPayload(lang, { brief, used });
  return interaction.reply({ ...payload, flags: E });
}

// ------------------------------------------------------------- the referral

export function referralCard(lang, { code, count, shared }) {
  const fields = [
    { name: t(lang, 'referral.yourCode'), value: `## ${mono(code)}\n${t(lang, 'referral.yours', { count })}` },
    { name: t(lang, 'referral.partner'), value: `${mono(PARTNER_CODE)}\n${t(lang, 'referral.partnerLine', { code: PARTNER_CODE })}` },
    { name: t(lang, 'plan.contact'), value: t(lang, 'plan.contactLine', { email: CONTACT_EMAIL }) },
  ];
  return {
    embeds: [
      card({
        lang,
        title: t(lang, 'referral.title'),
        intro: t(lang, 'referral.intro'),
        tone: 'calm',
        fields: shared ? [{ name: t(lang, 'referral.partner'), value: shared }, ...fields] : fields,
      }),
    ],
    components: [row(linkButton(t(lang, 'referral.share'), referralUrl(code, config.siteUrl)))],
  };
}

export async function referral(interaction, { lang, store }) {
  const mine = referralCode(interaction.guildId, interaction.user.id);
  const asked = cleanCode(interaction.options?.getString?.('code') ?? '');

  if (!asked) {
    const count = store.referralCount?.(interaction.guildId, mine) ?? 0;
    return interaction.reply({ ...referralCard(lang, { code: mine, count }), flags: E });
  }

  if (!store.allow(interaction.guildId, `referral:${interaction.user.id}`, 8000)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'referral.slow'))], flags: E });
  }
  if (!codeValid(asked)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'referral.invalid'))], flags: E });
  }
  if (asked === mine) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'referral.own'))], flags: E });
  }

  const saved = store.useReferral(interaction.guildId, asked, interaction.user.id);
  if (!saved.ok) {
    return interaction.reply({
      embeds: [errorCard(lang, t(lang, saved.reason === 'once' ? 'referral.once' : 'referral.invalid'))],
      flags: E,
    });
  }

  const count = store.referralCount?.(interaction.guildId, mine) ?? 0;
  return interaction.reply({
    embeds: [
      card({
        lang,
        title: t(lang, 'referral.redeemed'),
        intro: t(lang, 'referral.redeemedLine', { code: asked }),
        tone: 'calm',
        fields: [
          { name: t(lang, 'referral.yourCode'), value: `${mono(mine)} ${S.dot} ${t(lang, 'referral.yours', { count })}` },
          { name: t(lang, 'plan.contact'), value: t(lang, 'plan.contactLine', { email: CONTACT_EMAIL }) },
        ],
      }),
    ],
    flags: E,
  });
}

export const handlers = { brief, plan, referral };
