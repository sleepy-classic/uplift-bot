// /build and /upgrade are started by the shared flow in src/features/flow.js,
// which runs before the handler. The two handlers exist so the registry is
// complete, and if the flow did not start, the member gets one clear line.

import { replyPanel } from '../ui/panel.js';
import { t } from '../i18n.js';
import { errorSpec } from '../features/flow.js';

function again(lang) {
  return errorSpec(lang, t(lang, 'flow.expired'));
}

export const handlers = {
  build: async (interaction, { lang }) => replyPanel(interaction, again(lang)),
  upgrade: async (interaction, { lang }) => replyPanel(interaction, again(lang)),
};
