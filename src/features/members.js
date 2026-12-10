// Welcomes new members in #welcome and gives them the Member role.

import { findChannel, findRole } from '../setup.js';
import { welcomeCard } from '../ui/embeds.js';
import { logError } from '../logger.js';

export async function onMemberAdd(member, { store }) {
  if (!member?.guild) return;
  const guild = member.guild;
  const lang = store.language(guild.id);

  const memberRole = findRole(guild, 'Member');
  if (memberRole && member.roles && !member.roles.cache.has(memberRole.id)) {
    await member.roles.add(memberRole, 'Uplift: new member').catch((error) => {
      logError('welcome role', error);
    });
  }

  const channel = await findChannel(guild, 'welcome');
  if (!channel) return;

  await channel
    .send({
      content: `<@${member.id}>`,
      embeds: [welcomeCard(lang, member)],
      allowedMentions: { users: [member.id] },
    })
    .catch((error) => logError('welcome post', error));
}
