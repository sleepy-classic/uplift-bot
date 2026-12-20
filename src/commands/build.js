// /build and /upgrade are started by the shared flow in src/features/flow.js,
// which runs before the handler. The two handlers exist so the registry is
// complete, and if the flow did not start, the member gets one clear line.

import { replyPanel } from '../ui/panel.js';
import { failureSpec } from '../features/failure.js';

function again(lang) {
  return failureSpec(lang, 'expired');
}

export const handlers = {
  build: async (interaction, { lang }) => replyPanel(interaction, again(lang)),
  upgrade: async (interaction, { lang }) => replyPanel(interaction, again(lang)),
};
