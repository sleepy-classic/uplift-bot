// Answers every button and menu that is not a command:
// panels, the support flow, profile buttons, votes, pages, the help menu,
// the theme picker, the FAQ, the fix page, the setup fix and tickets.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { DESIGNS, designByKey } from '../ui/theme.js';
import { errorCard, fixCard, okCard } from '../ui/embeds.js';
import { askConfirm } from '../ui/components.js';
import { getPage, handlePageButton } from '../ui/pages.js';
import { buildPanelPayload, page, replyPanel, section } from '../ui/panel.js';
import { hasPerm, isAdmin } from '../guards.js';
import { setupGuild } from '../setup.js';
import { checkSetup } from './setupcheck.js';
import { closeQuestion, closeTicket, TICKET_CLOSE_ID } from './tickets.js';
import { faqPayload, themePayload } from '../commands/studio.js';
import { faqSpec, themeSpec } from '../commands/panels.js';
import { leaderboardSpec, profileSpec } from '../commands/profile.js';
import { roadmapSpec, suggestSpec } from '../commands/extras.js';
import { answerQuestion, openHuman, openSupportFlow } from '../commands/support.js';
import { helpAnswer, welcomeAnswer } from '../ui/posts.js';
import { helpPayload } from '../commands/general.js';
import { setupCard } from '../commands/community.js';
import { levelInfo, rankOf, topLevels } from '../features/levels.js';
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
    if (id === 'support:human') {
      await openHuman(interaction, { lang });
      return true;
    }
    if (id === 'support:done') {
      await replyPanel(interaction, {
        lang,
        image: 'support',
        ephemeral: true,
        pages: [page({ title: t(lang, 'support.title'), intro: t(lang, 'support.responseTime'), sections: [] })],
      });
      return true;
    }
    if (id.startsWith('profile:')) {
      await profileButton(interaction, { lang, store, id });
      return true;
    }
    if (id.startsWith('roadmap:vote:')) {
      await voteRoadmap(interaction, { lang, store, id });
      return true;
    }
    if (id.startsWith('suggest:')) {
      await suggestButton(interaction, { lang, store, id });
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
      if (confirmed) await closeTicket(interaction, { lang, confirmed: true, store });
      return true;
    }
    if (id.startsWith('confirm:') || id.startsWith('cancel:')) {
      await interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.expired'))], flags: E });
      return true;
    }
    return false;
  }

  if (interaction.isStringSelectMenu()) {
    if (id === 'support:cat') {
      await openSupportFlow(interaction, { lang, category: interaction.values[0] ?? 'other' });
      return true;
    }
    if (id === 'support:q') {
      await answerQuestion(interaction, { lang, value: interaction.values[0] ?? '1' });
      return true;
    }
    if (id === 'theme:pick') {
      const spec = themeSpec(lang, designByKey(interaction.values[0]) ?? DESIGNS[0]);
      await interaction.update(buildPanelPayload(spec, 0, null));
      return true;
    }
    if (id === 'faq:pick') {
      await interaction.update(buildPanelPayload(faqSpec(lang, interaction.values[0] ?? '1'), 0, null));
      return true;
    }
    if (id === 'help:group') {
      await interaction.update(helpPayload(lang, interaction.values[0] ?? 'start'));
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

// Refresh, compare and the rank: all from the profile panel.
async function profileButton(interaction, { lang, store, id }) {
  const [, action, rawId] = id.split(':');
  const guild = interaction.guild;

  if (action === 'board') {
    const entries = topLevels(store, guild.id, 100);
    const place = rankOf(store, guild.id, interaction.user.id);
    const nameOf = (userId) => guild.members?.cache?.get?.(userId)?.displayName ?? `member ${String(userId).slice(-4)}`;
    await replyPanel(
      interaction,
      leaderboardSpec(lang, { entries, nameOf, myPlace: place.place, myTotal: Math.max(place.total, 1) }),
    );
    return;
  }

  const targetId = rawId || interaction.user.id;

  if (action === 'rank') {
    const place = rankOf(store, guild.id, interaction.user.id);
    const info = levelInfo(store.level(guild.id, interaction.user.id).xp);
    await replyPanel(interaction, {
      lang,
      image: 'profile',
      ephemeral: true,
      pages: [
        page({
          title: t(lang, 'profile.myRank'),
          intro: t(lang, 'profile.pageLine', { place: place.place, total: Math.max(place.total, 1) }),
          sections: [
            section(t(lang, 'profile.level'), `L${info.level} ${t(lang, 'profile.xp')} ${info.xp}`),
            section(t(lang, 'profile.rank'), `#${place.place} / ${Math.max(place.total, 1)}`),
          ],
        }),
      ],
    });
    return;
  }

  const member = await guild.members.fetch(targetId).catch(() => null);
  if (!member) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.memberNotFound'))], flags: E });
    return;
  }

  if (action === 'compare') {
    const mine = store.level(guild.id, interaction.user.id).xp;
    const theirs = store.level(guild.id, member.id).xp;
    const myInfo = levelInfo(mine);
    const theirInfo = levelInfo(theirs);
    const myPlace = rankOf(store, guild.id, interaction.user.id);
    const theirPlace = rankOf(store, guild.id, member.id);
    await replyPanel(interaction, {
      lang,
      image: 'profile',
      ephemeral: true,
      pages: [
        page({
          title: t(lang, 'profile.compare'),
          intro: t(lang, 'profile.intro'),
          sections: [
            section(`${interaction.user.username}`, `L${myInfo.level} ${t(lang, 'profile.xp')} ${mine} ${t(lang, 'profile.rank')} #${myPlace.place}`),
            section(`${member.user.username}`, `L${theirInfo.level} ${t(lang, 'profile.xp')} ${theirs} ${t(lang, 'profile.rank')} #${theirPlace.place}`),
          ],
        }),
      ],
    });
    return;
  }

  const place = rankOf(store, guild.id, member.id);
  const spec = profileSpec(lang, {
    member,
    xp: store.level(guild.id, member.id).xp,
    place: place.place,
    total: Math.max(place.total, 1),
    topCommands: [],
    guildCreated: guild.createdTimestamp,
    targetId: member.id,
  });
  await interaction.update(buildPanelPayload(spec, 0, null));
}

async function voteRoadmap(interaction, { lang, store, id }) {
  const key = String(id).split(':')[2];
  store.addVote(interaction.guildId, `roadmap:${key}`, interaction.user.id, 'up');
  const spec = roadmapSpec(lang, store, interaction.guildId);
  await interaction.update(buildPanelPayload(spec, 0, null));
}

async function suggestButton(interaction, { lang, store, id }) {
  const [, rawId, action] = id.split(':');
  if (action === 'thread') {
    await interaction.reply({ embeds: [okCard(lang, t(lang, 'suggest.title'), t(lang, 'suggest.thread'))], flags: E });
    return;
  }
  const idea = store.ideas(interaction.guildId).find((entry) => String(entry.id) === String(rawId));
  if (!idea) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.expired'))], flags: E });
    return;
  }
  store.addVote(interaction.guildId, `suggest:${rawId}`, interaction.user.id, action === 'down' ? 'down' : 'up');
  const spec = suggestSpec(lang, {
    id: rawId,
    text: idea.text,
    userLabel: `<@${idea.by}>`,
    store,
    guildId: interaction.guildId,
  });
  await interaction.update(buildPanelPayload(spec, 0, null));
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
