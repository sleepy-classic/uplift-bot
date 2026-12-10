// /apply: a modal with four questions. The answer goes to #applications as a panel.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { replyPanel, page } from '../ui/panel.js';

export const APPLY_MODAL_ID = 'apply:modal';

export function applyModal(lang) {
  return {
    custom_id: APPLY_MODAL_ID,
    title: t(lang, 'apply.modalTitle').slice(0, 45),
    components: [
      {
        type: 1,
        components: [
          {
            type: 4,
            custom_id: 'name',
            label: t(lang, 'apply.fieldName').slice(0, 45),
            style: 1,
            min_length: 2,
            max_length: 80,
            required: true,
            placeholder: t(lang, 'apply.nameHint').slice(0, 100),
          },
        ],
      },
      {
        type: 1,
        components: [
          {
            type: 4,
            custom_id: 'experience',
            label: t(lang, 'apply.fieldExperience').slice(0, 45),
            style: 2,
            min_length: 10,
            max_length: 700,
            required: true,
          },
        ],
      },
      {
        type: 1,
        components: [
          {
            type: 4,
            custom_id: 'why',
            label: t(lang, 'apply.fieldWhy').slice(0, 45),
            style: 2,
            min_length: 10,
            max_length: 700,
            required: true,
          },
        ],
      },
      {
        type: 1,
        components: [
          {
            type: 4,
            custom_id: 'link',
            label: t(lang, 'apply.fieldLink').slice(0, 45),
            style: 1,
            min_length: 0,
            max_length: 300,
            required: false,
            placeholder: 'https://',
          },
        ],
      },
    ],
  };
}

// One modal per member per minute: the button cannot be hammered.
async function apply(interaction, { lang, store }) {
  if (!store.allow(interaction.guildId, `apply:modal:${interaction.user.id}`, 60_000)) {
    return replyPanel(interaction, {
      lang,
      image: 'profile',
      ephemeral: true,
      pages: [page({ title: t(lang, 'apply.title'), intro: t(lang, 'apply.slowDown'), sections: [] })],
    });
  }
  return interaction.showModal(applyModal(lang));
}

export const handlers = { apply };

export { MessageFlags };
