// Piece 42: the three short questions of a new member.
// A new member presses "I need help" and answers three questions: what kind of
// site, whether a domain exists, what the site should do. The answers ride into
// the ticket, so the team never asks them again.
//
// The spec and the modal are pure functions, so a test needs no Discord.

import { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { t } from '../i18n.js';
import { S } from '../ui/theme.js';
import { actionButton, buttonRow, page, section } from '../ui/panel.js';

export const ONBOARD_STEPS = ['kind', 'domain', 'goal'];
export const ONBOARD_START_ID = 'join:help';
export const ONBOARD_ANSWER_ID = 'onboard:answer';
export const ONBOARD_FORM_ID = 'onboard:form';
export const ONBOARD_CANCEL_ID = 'onboard:cancel';
export const ONBOARD_MAX = 200;
export const ONBOARD_CATEGORY = 'help';

export function stepOf(step) {
  return ONBOARD_STEPS.includes(String(step)) ? String(step) : ONBOARD_STEPS[0];
}

export function nextStep(step) {
  const index = ONBOARD_STEPS.indexOf(stepOf(step));
  return index >= 0 && index < ONBOARD_STEPS.length - 1 ? ONBOARD_STEPS[index + 1] : null;
}

// The answers, cleaned and cut. A missing answer stays an empty line.
export function onboardingFrom(values = {}) {
  const out = {};
  for (const key of ONBOARD_STEPS) out[key] = String(values?.[key] ?? '').trim().slice(0, ONBOARD_MAX);
  return out;
}

export function onboardingComplete(values = {}) {
  return ONBOARD_STEPS.every((key) => String(values?.[key] ?? '').trim().length > 0);
}

// The three lines the staff card shows.
export function onboardingLines(lang, values = {}) {
  return ONBOARD_STEPS.filter((key) => String(values?.[key] ?? '').trim()).map(
    (key) => `${S.arrow} ${t(lang, `onboarding.${key}.q`)} ${String(values[key]).trim().slice(0, ONBOARD_MAX)}`,
  );
}

// One page per question, with the answers given so far under it.
export function onboardingSpec(lang, step, values = {}, { error = '' } = {}) {
  const key = stepOf(step);
  const index = ONBOARD_STEPS.indexOf(key);
  const given = onboardingLines(lang, values);
  const sections = [];
  if (given.length > 0) sections.push(section(t(lang, 'onboarding.cardTitle'), given.join('\n')));
  if (error) sections.push(section(t(lang, 'common.note'), error));
  return {
    lang,
    image: 'support',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, `onboarding.${key}.q`),
        intro: t(lang, 'onboarding.of', { step: index + 1, steps: ONBOARD_STEPS.length }),
        sections,
      }),
    ],
    buttons: [
      buttonRow(
        actionButton(`${ONBOARD_ANSWER_ID}:${key}`, `${S.arrow} ${t(lang, 'onboarding.answer')}`, 1),
        actionButton(ONBOARD_CANCEL_ID, t(lang, 'onboarding.cancel')),
      ),
    ],
  };
}

// One modal per question. One field, required, short on purpose.
export function onboardingModal(lang, step) {
  const key = stepOf(step);
  const field = new TextInputBuilder()
    .setCustomId('value')
    .setLabel(String(t(lang, `onboarding.${key}.label`)).slice(0, 45))
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(ONBOARD_MAX)
    .setPlaceholder(String(t(lang, `onboarding.${key}.placeholder`)).slice(0, 100));
  return new ModalBuilder()
    .setCustomId(`${ONBOARD_FORM_ID}:${key}`)
    .setTitle(String(t(lang, `onboarding.${key}.q`)).slice(0, 45))
    .addComponents(new ActionRowBuilder().addComponents(field));
}
