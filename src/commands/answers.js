// /answers (staff, v1.28.0): the facts the team saved, newest first.
// Ten per page, each with a Remove button and a plain confirm before it goes.
import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { isStaff } from '../guards.js';
import { card, errorCard, okCard } from '../ui/embeds.js';
import { quietButton, row } from '../ui/components.js';
import { answers, removeFact, saveFact } from '../features/learn.js';
import { isTicketChannel } from '../features/tickets.js';

export const PER_PAGE = 10;
const E = MessageFlags.Ephemeral;

export function pageOf(items, page = 0) {
  const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
  const index = Math.min(Math.max(0, Number(page) || 0), pages - 1);
  return { items: items.slice(index * PER_PAGE, index * PER_PAGE + PER_PAGE), index, pages };
}

export function answerFields(lang, items) {
  return items.map((item, index) => ({
    name: `${index + 1}. ${item.question}`.slice(0, 250),
    value: `> ${String(item.answer).slice(0, 300)}\n${t(lang, 'answers.by', { staff: item.staff || t(lang, 'learn.staff'), date: new Date(Number(item.at)).toISOString().slice(0, 10) })}`,
  }));
}

// The list: ten facts, one Remove under each, and the page arrows.
export function answersPayload(lang, items, page = 0) {
  const view = pageOf(items, page);
  const fields = view.items.length > 0 ? answerFields(lang, view.items) : [{ name: t(lang, 'answers.empty'), value: t(lang, 'answers.emptyLine') }];
  const embed = card({
    lang,
    title: t(lang, 'answers.title'),
    intro: view.items.length > 0 ? t(lang, 'answers.intro', { count: items.length, page: view.index + 1, pages: view.pages }) : t(lang, 'answers.introZero'),
    fields,
  });
  const buttons = view.items.map((item) => quietButton(`ans:rm:${item.id}`, t(lang, 'answers.remove')));
  const rows = [];
  for (let index = 0; index < buttons.length; index += 5) rows.push(row(...buttons.slice(index, index + 5)));
  if (view.pages > 1) {
    rows.push(
      row(
        quietButton(`ans:page:${view.index - 1}`, t(lang, 'answers.prev'), view.index === 0),
        quietButton(`ans:page:${view.index + 1}`, t(lang, 'answers.next'), view.index >= view.pages - 1),
      ),
    );
  }
  return { embeds: [embed], components: rows, flags: E };
}

// The plain confirm: one line and two buttons.
export function confirmPayload(lang, id) {
  const embed = card({ lang, title: t(lang, 'answers.confirmTitle'), intro: t(lang, 'answers.confirm'), fields: [] });
  return {
    embeds: [embed],
    components: [row(quietButton(`ans:yes:${id}`, t(lang, 'answers.yes')), quietButton('ans:no', t(lang, 'answers.no')))],
    flags: E,
  };
}

async function answersCommand(interaction, { lang }) {
  if (!isStaff(interaction.member)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'answers.notStaff'))], flags: E });
  }

  // Piece 43: save a new answer with /answers add:<question> answer:<text>.
  const question = String(interaction.options?.getString?.('add') ?? '').trim();
  const text = String(interaction.options?.getString?.('answer') ?? '').trim();
  if (question || text) {
    if (!question || !text) {
      return interaction.reply({ embeds: [errorCard(lang, t(lang, 'canned.needText'))], flags: E });
    }
    const fact = saveFact({ question, answer: text, lang, staff: interaction.user?.username ?? '' });
    if (!fact) return interaction.reply({ embeds: [errorCard(lang, t(lang, 'canned.needText'))], flags: E });
    return interaction.reply({ embeds: [okCard(lang, t(lang, 'canned.added'))], flags: E });
  }

  // Piece 43: send one into the ticket, by its number in the list.
  const send = interaction.options?.getInteger?.('send');
  if (send !== null && send !== undefined) {
    if (!isTicketChannel(interaction.channel)) {
      return interaction.reply({ embeds: [errorCard(lang, t(lang, 'canned.noTicket'))], flags: E });
    }
    const item = answers()[Number(send) - 1];
    if (!item) return interaction.reply({ embeds: [errorCard(lang, t(lang, 'canned.notFound'))], flags: E });
    return interaction.reply({
      embeds: [
        card({
          lang,
          title: t(lang, 'canned.title'),
          fields: [
            { name: t(lang, 'canned.answerTitle'), value: String(item.answer).slice(0, 900) },
            { name: t(lang, 'answers.title'), value: String(item.question).slice(0, 200), inline: false },
          ],
        }),
      ],
      allowedMentions: { parse: [] },
    });
  }

  const page = Number(interaction.options?.getInteger?.('page') ?? 1) - 1;
  return interaction.reply(answersPayload(lang, answers(), page));
}

// Every button of /answers. Returns true when it handled the press.
export async function handleAnswersPress(interaction, { lang }) {
  const id = String(interaction.customId ?? '');
  if (!isStaff(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'answers.notStaff'))], flags: E }).catch(() => {});
    return true;
  }
  if (id.startsWith('ans:rm:')) {
    return interaction.update(confirmPayload(lang, id.slice('ans:rm:'.length)));
  }
  if (id === 'ans:no') {
    return interaction.update(answersPayload(lang, answers(), 0));
  }
  if (id.startsWith('ans:yes:')) {
    removeFact(id.slice('ans:yes:'.length));
    return interaction.update(answersPayload(lang, answers(), 0));
  }
  if (id.startsWith('ans:page:')) {
    return interaction.update(answersPayload(lang, answers(), Number(id.slice('ans:page:'.length))));
  }
  return false;
}

export const handlers = { answers: answersCommand };
