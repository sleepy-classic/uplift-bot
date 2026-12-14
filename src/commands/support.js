// /support: the main door of the bot.
// v1.12.0: one gold panel with the categories as a select menu, the questions on
// page two, a ticket and the assistant under them. A category opens a private
// answer panel with a back button to the door and a close button.
// Both buttons use the page registry, so they work with the handler the bot
// already has and nothing has to be added to the router.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { openTicket } from '../features/tickets.js';
import { linkButton, primaryButton, quietButton } from '../ui/components.js';
import { S } from '../ui/theme.js';
import { buildPanelPayload, buttonRow, page, replyPanel, section, selectMenu } from '../ui/panel.js';
import { registerPage } from '../ui/pages.js';
import { rememberAnswer, recordAnswer, withVotes } from '../features/answer-votes.js';
// v1.31.0: the one-tap site check behind the last step of the check flow.
import { CHECK_OPEN_ID } from '../features/quick-check.js';

export const CATEGORIES = ['check', 'upgrade', 'price', 'account', 'bug', 'other'];
export const QUESTIONS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

const SITE = config.siteUrl;
const LINKS = { check: '/#check', upgrade: '/#examples', price: '/#price', account: '/', bug: '/', other: '/' };
const E = MessageFlags.Ephemeral;

// The main door. One gold container: header, the six categories as rows, the
// select menu, then a ticket and a person.
export function supportSpec(lang) {
  return {
    lang,
    // v1.26.0: the one header picture, full width on the first page.
    image: 'header',
    picture: 'big',
    footer: `${t(lang, 'support.responseTime')} ${S.dot} ${SITE.replace(/^https?:\/\//, '')}`,
    pages: [
      page({
        title: t(lang, 'support.title'),
        intro: t(lang, 'support.intro'),
        sections: [
          section(
            t(lang, 'support.pick'),
            CATEGORIES.map((key) => `${S.arrow} ${t(lang, `support.categories.${key}.label`)} — ${t(lang, `support.categories.${key}.hint`)}`).join('\n'),
          ),
        ],
      }),
      page({
        title: t(lang, 'support.search'),
        intro: t(lang, 'support.askLine'),
        sections: [section(t(lang, 'support.search'), QUESTIONS.slice(0, 3).map((key) => `${S.dot} ${t(lang, `support.questions.${key}.q`)}`).join('\n'))],
      }),
    ],
    menus: [
      selectMenu(
        'support:cat',
        t(lang, 'support.pick'),
        CATEGORIES.map((key) => ({
          label: t(lang, `support.categories.${key}.label`),
          value: key,
          description: t(lang, `support.categories.${key}.hint`),
        })),
      ),
    ],
    buttons: [
      buttonRow(
        primaryButton('support:human', t(lang, 'support.ticket')),
        quietButton('support:assistant', t(lang, 'assistant.start')),
      ),
      // v1.30.0: the same command list, and /help is one command of the bot again.
      buttonRow(quietButton('support:cmds', t(lang, 'main.commands'))),
    ],
    // The question menu belongs to the second page.
    pageMenus: {
      1: [
        selectMenu(
          'support:q',
          t(lang, 'support.search'),
          QUESTIONS.map((key) => ({ label: t(lang, `support.questions.${key}.q`), value: key })),
        ),
      ],
    },
  };
}

// The panel a closed answer turns into: one line, no buttons.
export function closedSpec(lang) {
  return {
    lang,
    image: 'none',
    pages: [page({ title: t(lang, 'support.title'), intro: t(lang, 'support.closedLine'), sections: [] })],
  };
}

// Two pages for one answer: the door behind the back button, and the closed line
// behind the close button. They live ten minutes, like every panel.
function answerPages(interaction, lang) {
  const userId = interaction.user.id;
  const make = (spec) =>
    registerPage({
      kind: 'panel',
      userId,
      pages: 1,
      data: { lang },
      render: () => buildPanelPayload(spec, 0, null),
    });
  return { door: make(supportSpec(lang)), close: make(closedSpec(lang)) };
}

// The back and close row. Nothing is drawn when the ids are missing.
export function answerRow(lang, ids = {}) {
  if (!ids?.door || !ids?.close) return null;
  return buttonRow(
    quietButton(`page:${ids.door}:0`, `${S.arrow} ${t(lang, 'support.back')}`),
    quietButton(`page:${ids.close}:0`, t(lang, 'panel.close')),
  );
}

function stepCount(lang, category) {
  let count = 0;
  while (count < 5 && t(lang, `support.flow.${category}.steps.${count + 1}.title`) !== `support.flow.${category}.steps.${count + 1}.title`) {
    count += 1;
  }
  return Math.max(1, count);
}

export function flowSpec(lang, category, ids = {}) {
  const key = CATEGORIES.includes(String(category)) ? String(category) : 'other';
  const total = stepCount(lang, key);
  const pages = [];
  for (let step = 1; step <= total; step += 1) {
    const stepPage = page({
      title: t(lang, `support.flow.${key}.steps.${step}.title`),
      intro: t(lang, `support.step`, { step, steps: total }),
      sections: [section(t(lang, 'support.answer'), t(lang, `support.flow.${key}.steps.${step}.body`))],
    });
    stepPage.buttons = [
      buttonRow(
        linkButton(
          t(lang, `support.flow.${key}.steps.${step}.button`),
          `https://uplift-nro00c.freebuff.site${LINKS[key] ?? '/'}`,
        ),
      ),
    ];
    // v1.12.0: back to the door, and a way to close the answer.
    const back = answerRow(lang, ids);
    if (back) stepPage.buttons.push(back);
    // v1.31.0: the site check is one tap away, not a text answer.
    if (step === total && key === 'check') {
      stepPage.buttons.push(buttonRow(primaryButton(CHECK_OPEN_ID, t(lang, 'support.checkNow'))));
    }
    if (step === total) {
      stepPage.buttons.push(
        buttonRow(
          quietButton('support:human', t(lang, 'support.ticket')),
          quietButton('support:done', t(lang, 'panel.done')),
        ),
      );
    }
    pages.push(stepPage);
  }
  return {
    lang,
    image: 'support',
    ephemeral: true,
    footer: `${t(lang, 'support.responseTime')} ${S.dot} ${SITE.replace(/^https?:\/\//, '')}`,
    pages,
  };
}

export function questionSpec(lang, value, ids = {}) {
  const key = QUESTIONS.includes(String(value)) ? String(value) : '1';
  const back = answerRow(lang, ids);
  return {
    lang,
    image: 'support',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, `support.questions.${key}.q`),
        intro: t(lang, 'support.responseTime'),
        sections: [section(t(lang, 'support.answer'), t(lang, `support.questions.${key}.a`))],
      }),
    ],
    buttons: [
      buttonRow(
        quietButton('support:human', t(lang, 'support.ticket')),
        linkButton(t(lang, 'support.linkSite'), SITE),
      ),
      ...(back ? [back] : []),
    ],
  };
}

async function support(interaction, { lang }) {
  return replyPanel(interaction, supportSpec(lang));
}

// v1.19.0: every support answer carries the small vote row.
function withAnswerVotes(interaction, { lang, store, command, topic, spec }) {
  const answerId = recordAnswer({ store, guildId: interaction.guildId, command, topic, lang });
  const voted = withVotes(spec, answerId, lang);
  rememberAnswer(answerId, voted);
  return voted;
}

export async function openSupportFlow(interaction, { lang, category, store = null }) {
  const topic = CATEGORIES.includes(String(category)) ? String(category) : 'other';
  return replyPanel(
    interaction,
    withAnswerVotes(interaction, { lang, store, command: 'support', topic, spec: flowSpec(lang, category, answerPages(interaction, lang)) }),
  );
}

export async function answerQuestion(interaction, { lang, value, store = null }) {
  const topic = QUESTIONS.includes(String(value)) ? `q${value}` : 'q1';
  return replyPanel(
    interaction,
    withAnswerVotes(interaction, { lang, store, command: 'support', topic, spec: questionSpec(lang, value, answerPages(interaction, lang)) }),
  );
}

export async function openHuman(interaction, { lang }) {
  const sent = await openTicket(interaction, { lang });
  return sent;
}

// v1.24.0: /help now shows the command list with examples (commands/general.js).
export const handlers = { support };

export { E };
