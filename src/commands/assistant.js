// /ask: one private question for the Uplift assistant, with one picture or not.
// /answer: the same knowledge file, quoted, with no model at all.
// /unanswered: the answers that did not help, for staff.
// /assistant-stats: what the assistant did today. Staff only.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { isStaff } from '../guards.js';
import { registerPage } from '../ui/pages.js';
import { page, replyPanel } from '../ui/panel.js';
import { card } from '../ui/embeds.js';
import { quietButton, row } from '../ui/components.js';
import { S } from '../ui/theme.js';
import { answerSpec, askAssistant, intentOf, statsSpec } from '../features/assistant.js';
import { failureLang } from '../features/failure.js';
import { openTicket } from '../features/tickets.js';
import { PICTURE_OPTION, checkPicture, failedText, readPicture, rejectText } from '../features/ask-picture.js';
import { rememberAnswer, recordAnswer, withVotes, voteStats } from '../features/answer-votes.js';
import { quoteOf, searchKnowledge, titleOf } from '../knowledge/search.js';

const E = MessageFlags.Ephemeral;
export const UNANSWERED_LIMIT = 10;

// One short line, no vote row and no further action.
function oneLine(interaction, lang, intro) {
  return replyPanel(interaction, {
    lang,
    image: 'support',
    ephemeral: true,
    pages: [page({ title: t(lang, 'assistant.title'), intro, sections: [] })],
  });
}

// A ticket opened from an answer: the question, the answer and the talk go in.
export function priorOf(store, guildId, entry) {
  if (!entry) return null;
  return {
    question: entry.question,
    answer: entry.answer,
    messages: store?.talkOf?.(guildId, entry.userId) ?? [],
  };
}

export function transcriptOf(prior) {
  if (!prior) return '';
  const lines = ['Uplift assistant: what they asked before', '', `Question: ${prior.question}`, '', `Answer: ${prior.answer}`, ''];
  for (const entry of prior.messages ?? []) {
    lines.push(`${entry.role === 'assistant' ? 'Assistant' : 'Member'}: ${entry.text}`);
  }
  return `${lines.join('\n')}\n`;
}

// The "Open a ticket" button under a "Not quite" answer, and in /unanswered.
export async function openAnswerTicket(interaction, { lang, store = null, answerId = '', owner = null }) {
  const entry = store?.answerEntry?.(interaction.guildId, answerId) ?? null;
  const prior = priorOf(store, interaction.guildId, entry);
  return openTicket(interaction, { lang, store, prior, owner, transcript: transcriptOf(prior) });
}

async function ask(interaction, { lang, store }) {
  // A link runs the ten checks, so the answer can take a few seconds.
  if (interaction.deferReply) await interaction.deferReply({ flags: E }).catch(() => {});

  const question = interaction.options.getString('question') ?? '';
  const attachment = interaction.options.getAttachment?.(PICTURE_OPTION) ?? null;

  // v1.23.0: the size and the type come first. A bad picture gets one line.
  let picture = null;
  if (attachment) {
    const checked = checkPicture(attachment);
    if (!checked.ok) return oneLine(interaction, lang, rejectText(lang));
    const loaded = await readPicture(attachment);
    if (!loaded.ok) return oneLine(interaction, lang, failedText(lang));
    // Memory only: the model sees these bytes once, and nothing writes them to disk.
    picture = { name: loaded.name, mime: loaded.mime, data: loaded.data };
  }

  const result = await askAssistant({
    question,
    picture,
    lang,
    failureLang: failureLang(interaction, store, lang),
    store,
    guildId: interaction.guildId,
    userId: interaction.user.id,
  });

  // v1.26.0: every answer leaves one line on the server, so a ticket and
  // /unanswered can read the question and the answer again.
  const answerId = recordAnswer({
    store,
    guildId: interaction.guildId,
    command: 'ask',
    topic: result.source === 'score' ? 'score' : intentOf(question),
    lang: result.lang,
  });
  if (result.ok) {
    store?.logAnswer?.(interaction.guildId, {
      id: answerId,
      userId: interaction.user.id,
      question: question.trim() || t(result.lang, 'ask.picture.attached'),
      answer: result.text,
      lang: result.lang,
    });
  }
  store?.pushTalk?.(interaction.guildId, interaction.user.id, { role: 'user', text: question.trim() || t(result.lang, 'ask.picture.attached') });
  if (result.ok) store?.pushTalk?.(interaction.guildId, interaction.user.id, { role: 'assistant', text: result.text });

  // The conversation is kept for ten minutes, so the ticket can carry it.
  const pageId = registerPage({
    userId: interaction.user.id,
    pages: 1,
    kind: 'assistant',
    data: {
      lang: result.lang,
      transcript: `You asked: ${question.trim() || t(result.lang, 'ask.picture.attached')}\n\nUplift assistant: ${result.text}`,
      picture,
    },
    render: () => ({}),
  });

  // v1.19.0: the small vote row under every answer, and the answer's own id.
  const spec = answerSpec(result.lang, result, { humanTarget: pageId });
  if (result.ok) {
    rememberAnswer(answerId, withVotes(spec, answerId, result.lang));
    return replyPanel(interaction, withVotes(spec, answerId, result.lang));
  }

  // The reply is already deferred and ephemeral: the flags must not change.
  return replyPanel(interaction, spec);
}

// /answer <words>: the closest pages of the knowledge file, with short quotes.
async function answerCommand(interaction, { lang }) {
  const words = String(interaction.options.getString('words') ?? '').trim();
  const matches = searchKnowledge(words, { limit: 3 });
  if (matches.length === 0) {
    return interaction.reply({
      embeds: [
        card({
          lang,
          title: t(lang, 'answer.title'),
          intro: t(lang, 'ask.unknown'),
          fields: [{ name: t(lang, 'answer.wordsLabel'), value: words.slice(0, 200) || t(lang, 'common.none') }],
        }),
      ],
      components: [row(quietButton('support:human', t(lang, 'assistant.vote.human')))],
      flags: E,
    });
  }
  const fields = matches.map(({ entry }) => ({
    name: `${titleOf(entry, lang)} ${S.dot} ${entry.url}`,
    value: `${quoteOf(entry, lang)}`,
  }));
  return interaction.reply({
    embeds: [
      card({
        lang,
        title: t(lang, 'answer.title'),
        intro: t(lang, 'answer.intro', { count: String(matches.length) }),
        fields,
      }),
    ],
    flags: E,
  });
}

// /unanswered: the last questions where "Not quite" was pressed, newest first.
async function unansweredCommand(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) return oneLine(interaction, lang, t(lang, 'unanswered.notStaff'));
  const entries = store?.unanswered?.(interaction.guildId, { limit: UNANSWERED_LIMIT }) ?? [];
  if (entries.length === 0) return oneLine(interaction, lang, t(lang, 'unanswered.empty'));

  const nameOf = (userId) => interaction.guild?.members?.cache?.get?.(userId)?.displayName ?? `<@${userId}>`;
  const fields = entries.map((entry, index) => ({
    name: `#${index + 1} ${S.dot} ${nameOf(entry.userId)}`,
    value: `"${String(entry.question).slice(0, 160)}"\n${t(lang, 'unanswered.when', { time: `<t:${Math.floor(Number(entry.notQuiteAt ?? entry.at) / 1000)}:R>` })}`,
  }));
  const buttons = entries.slice(0, UNANSWERED_LIMIT).map((entry, index) =>
    quietButton(`unanswered:ticket:${entry.id}`, `#${index + 1}`),
  );
  const rows = [row(...buttons.slice(0, 5))];
  if (buttons.length > 5) rows.push(row(...buttons.slice(5, 10)));

  return interaction.reply({
    embeds: [
      card({
        lang,
        title: t(lang, 'unanswered.title'),
        intro: t(lang, 'unanswered.intro', { count: String(entries.length) }),
        fields,
      }),
    ],
    components: rows,
    flags: E,
  });
}

async function assistantStats(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) {
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [page({ title: t(lang, 'assistant.stats.title'), intro: t(lang, 'assistant.stats.notStaff'), sections: [] })],
    });
  }
  const stats = store.assistantStats?.(interaction.guildId) ?? { questions: 0, answered: 0, handovers: 0, averageMs: null };
  // v1.19.0: answers and votes of this week, counts only.
  return replyPanel(interaction, statsSpec(lang, { ...stats, votes: voteStats({ store, guildId: interaction.guildId }) }));
}

export const handlers = { ask, answer: answerCommand, unanswered: unansweredCommand, 'assistant-stats': assistantStats };

export { E };
