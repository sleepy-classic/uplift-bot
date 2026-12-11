// /ask: one private question for the Uplift assistant, with one picture or not.
// /assistant-stats: what the assistant did today. Staff only.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { isStaff } from '../guards.js';
import { registerPage } from '../ui/pages.js';
import { page, replyPanel } from '../ui/panel.js';
import { answerSpec, askAssistant, intentOf, statsSpec } from '../features/assistant.js';
import { PICTURE_OPTION, checkPicture, failedText, readPicture, rejectText } from '../features/ask-picture.js';
import { rememberAnswer, recordAnswer, withVotes, voteStats } from '../features/answer-votes.js';

const E = MessageFlags.Ephemeral;

// One short line, no vote row and no further action.
function oneLine(interaction, lang, intro) {
  return replyPanel(interaction, {
    lang,
    image: 'support',
    ephemeral: true,
    pages: [page({ title: t(lang, 'assistant.title'), intro, sections: [] })],
  });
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
    store,
    guildId: interaction.guildId,
    userId: interaction.user.id,
  });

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
    const answerId = recordAnswer({
      store,
      guildId: interaction.guildId,
      command: 'ask',
      topic: result.source === 'score' ? 'score' : intentOf(question),
      lang: result.lang,
    });
    rememberAnswer(answerId, withVotes(spec, answerId, result.lang));
    return replyPanel(interaction, withVotes(spec, answerId, result.lang));
  }

  // The reply is already deferred and ephemeral: the flags must not change.
  return replyPanel(interaction, spec);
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

export const handlers = { ask, 'assistant-stats': assistantStats };

export { E };
