// /recap (staff, v1.28.0): the week in one card. Real numbers only.
import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { isStaff } from '../guards.js';
import { replyPanel, page, section } from '../ui/panel.js';
import { recapNumbers, recapSpec } from '../features/recap.js';
import { lastRead } from '../knowledge/live.js';

const E = MessageFlags.Ephemeral;

async function recap(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) {
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [page({ title: t(lang, 'recap.title'), intro: t(lang, 'recap.notStaff'), sections: [] })],
    });
  }
  const failed = lastRead()?.failed ?? [];
  const numbers = recapNumbers({ store, guildId: interaction.guildId, failed });
  const spec = recapSpec(lang, numbers);
  const sections = spec.fields.map((field) => section(field.name, field.value));
  return replyPanel(interaction, {
    lang,
    image: 'header',
    picture: 'small',
    ephemeral: true,
    pages: [page({ title: spec.title, intro: spec.intro, sections })],
  });
}

export const handlers = { recap };
export { E as RECAP_FLAGS };
