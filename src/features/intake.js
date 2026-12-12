// Piece 43: the questions of a ticket, asked inside the ticket itself.
// When a member opens a ticket, the bot asks three short questions in the room:
// what the site is, what is wrong, and the link. The answers go back into the
// ticket log as the onboarding block, so the staff card shows them.
//
// The spec and the modal are pure functions, so a test needs no Discord.

import { ActionRowBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { t } from '../i18n.js';
import { S } from '../ui/theme.js';
import { actionButton, buttonRow, page, section } from '../ui/panel.js';

export const INTAKE_OPEN_ID = 'intake:open';
export const INTAKE_FORM_ID = 'intake:save';
export const INTAKE_FIELDS = ['site', 'wrong', 'link'];
export const INTAKE_MAX = 200;

// The answers of the modal, cleaned and cut. A missing answer stays empty.
export function intakeFrom(values = {}) {
  const out = {};
  for (const key of INTAKE_FIELDS) out[key] = String(values?.[key] ?? '').trim().slice(0, INTAKE_MAX);
  return out;
}

// True when the member answered at least the two short questions.
export function intakeComplete(values = {}) {
  return INTAKE_FIELDS.slice(0, 2).every((key) => String(values?.[key] ?? '').trim().length > 0);
}

// The ticket log keeps these in its onboarding block: kind, goal and domain.
export function intakeToTicket(values = {}) {
  const clean = intakeFrom(values);
  return { kind: clean.site, goal: clean.wrong, domain: clean.link };
}

// The card in the ticket: what is asked, and one button.
export function intakeSpec(lang, ticket = {}) {
  const id = String(ticket?.id ?? '');
  return {
    lang,
    image: 'support',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'intake.title'),
        intro: t(lang, 'intake.intro'),
        sections: [
          section(
            t(lang, 'intake.questions'),
            INTAKE_FIELDS.map((key) => `${S.arrow} ${t(lang, `intake.${key}.q`)}`).join('\n'),
          ),
        ],
      }),
    ],
    buttons: [buttonRow(actionButton(`${INTAKE_OPEN_ID}:${id}`, `${S.arrow} ${t(lang, 'intake.open')}`, ButtonStyle.Primary))],
  };
}

// The modal with the three questions, one field each.
export function intakeModal(lang, id) {
  const modal = new ModalBuilder()
    .setCustomId(`${INTAKE_FORM_ID}:${String(id ?? '')}`)
    .setTitle(String(t(lang, 'intake.title')).slice(0, 45));
  for (const key of INTAKE_FIELDS) {
    const field = new TextInputBuilder()
      .setCustomId(key)
      .setLabel(String(t(lang, `intake.${key}.label`)).slice(0, 45))
      .setStyle(TextInputStyle.Short)
      .setRequired(key !== 'link')
      .setMaxLength(INTAKE_MAX)
      .setPlaceholder(String(t(lang, `intake.${key}.placeholder`)).slice(0, 100));
    modal.addComponents(new ActionRowBuilder().addComponents(field));
  }
  return modal;
}

// The line under the card once the answers are saved.
export function intakeDoneSpec(lang) {
  return {
    lang,
    image: 'support',
    picture: 'small',
    pages: [page({ title: t(lang, 'intake.doneTitle'), intro: t(lang, 'intake.done'), sections: [] })],
  };
}
