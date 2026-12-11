// /ask: one private question for the Uplift assistant.
// /assistant-stats: what the assistant did today. Staff only.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { isStaff } from '../guards.js';
import { registerPage } from '../ui/pages.js';
import { page, replyPanel } from '../ui/panel.js';
import { answerSpec, askAssistant, intentOf, statsSpec } from '../features/assistant.js';
import { rememberAnswer, recordAnswer, withVotes, voteStats } from '../features/answer-votes.js';

const E = MessageFlags.Ephemeral;

async function ask(interaction, { lang, store }) {
  // A link runs the ten checks, so the answer can take a few seconds.
  if (interaction.deferReply) await interaction.deferReply({ flags: E }).catch(() => {});

  const question = interaction.options.getString('question', true);
  const result = await askAssistant({
    question,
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
    data: { lang: result.lang, transcript: `You asked: ${question}\n\nUplift assistant: ${result.text}` },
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
