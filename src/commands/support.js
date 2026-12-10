// /support: one big panel with a picture, a category menu, a search menu and a
// way to a human. A category opens a private flow of two or three short steps.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { openTicket } from '../features/tickets.js';
import { linkButton, primaryButton, quietButton } from '../ui/components.js';
import { S } from '../ui/theme.js';
import { buttonRow, page, replyPanel, section, selectMenu } from '../ui/panel.js';

export const CATEGORIES = ['check', 'upgrade', 'price', 'account', 'bug', 'other'];
export const QUESTIONS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

const SITE = config.siteUrl;
const LINKS = { check: '/#check', upgrade: '/#examples', price: '/#price', account: '/', bug: '/', other: '/' };
const E = MessageFlags.Ephemeral;

export function supportSpec(lang) {
  return {
    lang,
    image: 'support',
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
        primaryButton('support:assistant', t(lang, 'assistant.start')),
        quietButton('support:human', t(lang, 'support.human')),
      ),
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

function stepCount(lang, category) {
  let count = 0;
  while (count < 5 && t(lang, `support.flow.${category}.steps.${count + 1}.title`) !== `support.flow.${category}.steps.${count + 1}.title`) {
    count += 1;
  }
  return Math.max(1, count);
}

export function flowSpec(lang, category) {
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
    if (step === total) {
      stepPage.buttons.push(
        buttonRow(
          quietButton('support:human', t(lang, 'support.human')),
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

export function questionSpec(lang, value) {
  const key = QUESTIONS.includes(String(value)) ? String(value) : '1';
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
    buttons: [buttonRow(quietButton('support:human', t(lang, 'support.human')), linkButton(t(lang, 'support.linkSite'), SITE))],
  };
}

async function support(interaction, { lang }) {
  return replyPanel(interaction, supportSpec(lang));
}

// The old /help, kept as an alias: same panel, one line that says so.
async function help(interaction, { lang }) {
  return replyPanel(interaction, supportSpec(lang));
}

export async function openSupportFlow(interaction, { lang, category }) {
  return replyPanel(interaction, flowSpec(lang, category));
}

export async function answerQuestion(interaction, { lang, value }) {
  return replyPanel(interaction, questionSpec(lang, value));
}

export async function openHuman(interaction, { lang }) {
  const sent = await openTicket(interaction, { lang });
  return sent;
}

export const handlers = { support, help };

export { E };
