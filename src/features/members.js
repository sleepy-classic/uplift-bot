// v1.16.0: a new member gets the Member role and the welcome panel by DM.
// The panel in #start-here is the standing copy the setup keeps in step, so a
// join never posts a second one in the room.

import { findRole } from '../setup.js';
import { logError } from '../logger.js';
import { sendWelcomePanel } from './welcome.js';

export async function onMemberAdd(member, { store }) {
  if (!member?.guild) return;
  const guild = member.guild;
  // A bot gets neither a role nor a welcome.
  if (member.user?.bot) return;
  const lang = store.language(guild.id);

  const memberRole = findRole(guild, 'Member');
  if (memberRole && member.roles && !member.roles.cache.has(memberRole.id)) {
    await member.roles.add(memberRole, 'Uplift: new member').catch((error) => {
      logError('welcome role', error);
    });
  }

  // A closed DM is skipped quietly: no error line and no log noise.
  await sendWelcomePanel(member, { lang });
}
