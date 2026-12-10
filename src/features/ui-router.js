// Answers every button and menu that is not a command:
// pages, the help menu, the theme picker, the FAQ, the fix page, the setup fix and tickets.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { DESIGNS, designByKey } from '../ui/theme.js';
import { errorCard, fixCard, okCard } from '../ui/embeds.js';
import { askConfirm } from '../ui/components.js';
import { getPage, handlePageButton } from '../ui/pages.js';
import { hasPerm, isAdmin } from '../guards.js';
import { setupGuild } from '../setup.js';
import { checkSetup } from './setupcheck.js';
import { closeQuestion, closeTicket, TICKET_CLOSE_ID } from './tickets.js';
import { faqPayload, themePayload } from '../commands/studio.js';
import { helpAnswer, welcomeAnswer } from '../ui/posts.js';
import { helpPayload } from '../commands/general.js';
import { setupCard } from '../commands/community.js';
import { logError } from '../logger.js';

const E = MessageFlags.Ephemeral;

// Returns true when the interaction was handled here.
export async function handleUiInteraction(interaction, { store }) {
  const lang = store.language(interaction.guildId);
  const id = String(interaction.customId ?? '');

  if (interaction.isButton()) {
    if (id.startsWith('page:')) {
      await handlePageButton(interaction);
      return true;
    }
    if (id.startsWith('fix:')) {
      await showFix(interaction, lang, id);
      return true;
    }
    if (id === 'setup:fix') {
      await fixSetup(interaction, { lang, store });
      return true;
    }
    if (id === TICKET_CLOSE_ID) {
      const question = closeQuestion(lang);
      const confirmed = await askConfirm(interaction, {
        lang,
        title: question.title,
        body: question.body,
        confirmLabel: t(lang, 'ticket.button'),
      });
      if (confirmed) await closeTicket(interaction, { lang, confirmed: true });
      return true;
    }
    if (id.startsWith('confirm:') || id.startsWith('cancel:')) {
      await interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.expired'))], flags: E });
      return true;
    }
    return false;
  }

  if (interaction.isStringSelectMenu()) {
    if (id === 'help:group') {
      await interaction.update(helpPayload(lang, interaction.values[0] ?? 'start'));
      return true;
    }
    if (id === 'theme:pick') {
      await interaction.update(themePayload(lang, designByKey(interaction.values[0]) ?? DESIGNS[0]));
      return true;
    }
    if (id === 'faq:pick') {
      await interaction.update(faqPayload(lang, interaction.values[0] ?? '1'));
      return true;
    }
    if (id === 'welcome:pick') {
      await interaction.reply({ ...welcomeAnswer(lang, interaction.values[0]), flags: E });
      return true;
    }
    if (id === 'help:pick') {
      await interaction.reply({ ...helpAnswer(lang, interaction.values[0]), flags: E });
      return true;
    }
  }
  return false;
}

async function showFix(interaction, lang, customId) {
  const [, pageId] = customId.split(':');
  const entry = getPage(pageId);
  if (!entry || entry.kind !== 'fix') {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.expired'))], flags: E });
    return;
  }
  if (entry.userId && entry.userId !== interaction.user.id) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.notYours'))], flags: E });
    return;
  }
  await interaction.reply({ embeds: [fixCard(entry.data.lang ?? lang, entry.data.result)], flags: E });
}

async function fixSetup(interaction, { lang, store }) {
  if (!hasPerm(interaction.member, 'ManageGuild') && !isAdmin(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'setupCheck.needPerm'))], flags: E });
    return;
  }

  await interaction.deferReply({ flags: E });
  try {
    const summary = await setupGuild(interaction.guild, {
      store,
      botUserId: interaction.client.user.id,
      lang,
    });
    const report = await checkSetup(interaction.guild, { store, lang });
    const created = summary.created.length > 0 ? summary.created.join(', ') : t(lang, 'setupCheck.nothingToFix');
    await interaction.editReply({
      embeds: [
        setupCard(lang, interaction.guild.name, report),
        okCard(lang, t(lang, 'setupCheck.title'), t(lang, 'setupCheck.fixed', { created })),
      ],
      components: [],
    });
  } catch (error) {
    logError('setup fix', error);
    await interaction.editReply({ embeds: [errorCard(lang, t(lang, 'common.somethingWrong'))] });
  }
}
