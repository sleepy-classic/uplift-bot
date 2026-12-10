// v1.8.0 staff and member cards: /feedback, /docs, /note and /permissions.
// Every one answers with a panel, so the look stays the same.

import { ButtonStyle, MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { isStaff } from '../guards.js';
import { ACCESS, ACCESS_LEVELS, accessOf } from './definitions.js';
import { actionButton, buildPanelPayload, page, replyPanel, section } from '../ui/panel.js';
import { linkButton, selectRow } from '../ui/components.js';
import { buttonRow } from '../ui/panel.js';

const E = MessageFlags.Ephemeral;
const REPO = 'https://github.com/sleepy-classic/uplift-bot';

function notice(lang, text, title = null) {
  return { lang, image: 'support', picture: 'small', pages: [page({ title: title ?? t(lang, 'common.errorTitle'), intro: text, sections: [] })] };
}

// ------------------------------------------------------------------- feedback

async function feedback(interaction, { lang }) {
  return replyPanel(interaction, {
    lang,
    image: 'support',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'feedback.title'),
        intro: t(lang, 'feedback.intro'),
        sections: [section(t(lang, 'feedback.fieldHow'), t(lang, 'feedback.how'))],
      }),
    ],
    // Staff gets one more door: the numbers behind the stars.
    buttons: isStaff(interaction.member)
      ? [buttonRow(actionButton('feedback:stats', t(lang, 'feedbackStats.open'), ButtonStyle.Secondary))]
      : [],
    menus: [
      selectRow(
        'feedback:stars',
        t(lang, 'feedback.pick'),
        [1, 2, 3, 4, 5].map((stars) => ({
          label: `${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} ${stars}/5`,
          value: String(stars),
          description: t(lang, `feedback.star.${stars}`).slice(0, 100),
        })),
      ),
    ],
  });
}

// ----------------------------------------------------------------------- docs

async function docs(interaction, { lang }) {
  return replyPanel(interaction, {
    lang,
    image: 'commands',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'docs.title'),
        intro: t(lang, 'docs.intro'),
        sections: [
          section(t(lang, 'docs.fieldSite'), `[${t(lang, 'docs.siteLink')}](${config.siteUrl})`),
          section(t(lang, 'docs.fieldDemos'), `${config.siteUrl}/demos/sommer/ ${t(lang, 'common.entries')}\n${t(lang, 'docs.demosLine')}`),
          section(t(lang, 'docs.fieldReadme'), `[README](${REPO}#readme)\n[DEPLOY](${REPO}/blob/main/DEPLOY.md)`),
        ],
      }),
      // v1.9.0: the assistant and the wall have their own page.
      page({
        title: t(lang, 'docs.moreTitle'),
        intro: t(lang, 'docs.intro'),
        sections: [
          section(t(lang, 'docs.fieldAssistant'), `[AI chat](${config.siteUrl}/ai/)\n${t(lang, 'docs.assistantLine')}`),
          section(t(lang, 'docs.fieldWall'), t(lang, 'docs.wallLine')),
          // v1.10.0: the score by direct message.
          section(t(lang, 'docs.fieldDm'), t(lang, 'docs.dmLine')),
          section(t(lang, 'docs.fieldHelp'), t(lang, 'docs.helpLine')),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        linkButton(t(lang, 'docs.siteLink'), config.siteUrl),
        linkButton(t(lang, 'docs.demosLink'), `${config.siteUrl}/#examples`),
        linkButton(t(lang, 'docs.deployLink'), `${REPO}/blob/main/DEPLOY.md`),
      ),
    ],
  });
}

// ----------------------------------------------------------------------- note

async function note(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) return replyPanel(interaction, { ...notice(lang, t(lang, 'note.staffOnly')), ephemeral: true });

  const user = interaction.options.getUser('member', true);
  const text = (interaction.options.getString('text', true) ?? '').trim();
  if (text.length < 2) return replyPanel(interaction, { ...notice(lang, t(lang, 'note.needText')), ephemeral: true });

  const saved = store.addNote(interaction.guildId, user.id, { text, by: interaction.user.id });
  const all = store.notes(interaction.guildId, user.id);

  return replyPanel(interaction, {
    lang,
    image: 'profile',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'note.title'),
        intro: t(lang, 'note.saved', { user: `<@${user.id}>`, count: all.length }),
        sections: [
          section(t(lang, 'note.fieldText'), saved.text),
          section(t(lang, 'note.fieldWhere'), t(lang, 'note.where')),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'docs.siteLink'), `${config.siteUrl}`))],
  });
}

// ---------------------------------------------------------------- permissions

export function permissionPages(lang) {
  const byLevel = new Map(ACCESS_LEVELS.map((level) => [level, []]));
  for (const name of [...ACCESS.keys()].sort()) {
    const access = accessOf(name);
    const list = byLevel.get(access.level) ?? byLevel.get('everyone');
    list.push(name);
  }
  return ACCESS_LEVELS.map((level) => {
    const names = byLevel.get(level) ?? [];
    return page({
      title: t(lang, `permissions.level.${level}`),
      intro: t(lang, `permissions.about.${level}`),
      sections: [
        section(
          t(lang, 'permissions.fieldCommands'),
          names.length === 0 ? t(lang, 'common.none') : names.map((name) => `**/${name}**`).join(' · ').slice(0, 900),
        ),
        section(t(lang, 'permissions.fieldDm'), t(lang, 'permissions.dmLine')),
      ],
    });
  });
}

async function permissions(interaction, { lang }) {
  if (!isStaff(interaction.member)) return replyPanel(interaction, { ...notice(lang, t(lang, 'permissions.staffOnly')), ephemeral: true });
  return replyPanel(interaction, {
    lang,
    image: 'commands',
    picture: 'small',
    ephemeral: true,
    pages: permissionPages(lang),
  });
}

export const handlers = { feedback, docs, note, permissions };

export { notice as staffNotice, REPO };
