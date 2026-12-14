// The Uplift studio commands: audit, compare, theme, colors, demos, price, links, faq.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { scoreSite } from '../score.js';
import { cooldownWait } from '../guards.js';
import { auditCard, beforeAfterCard, card, colorsCard, errorCard, fixText, priceCard, themeCard } from '../ui/embeds.js';
import { linkButton, row, selectRow, siteRows } from '../ui/components.js';
// v1.28.0: the FAQ shows the facts the team saved.
import { faqItems } from '../features/learn.js';
import { buildPanelPayload, buttonRow, page, replyPanel, section } from '../ui/panel.js';
import { DESIGNS, S, bullets, formatNumber, meter, mono } from '../ui/theme.js';
import { normalizeSites } from '../features/wall.js';
import {
  badgeCodeBlock,
  badgeSnippet,
  cleanHost,
  referralCode,
  referralUrl,
  shareCardPayload,
  shareText,
} from '../features/share.js';

const E = MessageFlags.Ephemeral;

const DEMO_PATHS = [
  { key: 'bakery', path: '/demos/sommer/' },
  { key: 'electric', path: '/demos/meyer/' },
  { key: 'nora', path: '/demos/feld/' },
];

const FAQ_KEYS = ['1', '2', '3', '4', '5', '6'];

function scoreError(lang, result) {
  if (result.error === 'badUrl') return t(lang, 'score.badUrl');
  if (result.error === 'timeout') return t(lang, 'score.timeout');
  if (result.error === 'notHtml') return t(lang, 'score.notHtml');
  return t(lang, 'score.failFetch', { error: result.detail ?? 'unknown' });
}

async function audit(interaction, { lang, store = null }) {
  const wait = cooldownWait(store, interaction.guildId, interaction.user?.id, 'audit');
  if (wait !== null) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.hurry', { seconds: wait }))], flags: E });
  }
  const input = interaction.options.getString('url', true);
  await interaction.deferReply();
  const result = await scoreSite(input);
  if (result.error) return interaction.editReply({ embeds: [errorCard(lang, scoreError(lang, result))] });

  return interaction.editReply({
    embeds: [auditCard(lang, result)],
    components: [row(linkButton(t(lang, 'score.openSite'), `${config.siteUrl}/#check`))],
  });
}

async function compare(interaction, { lang, store = null }) {
  const wait = cooldownWait(store, interaction.guildId, interaction.user?.id, 'compare');
  if (wait !== null) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.hurry', { seconds: wait }))], flags: E });
  }
  const input = interaction.options.getString('url', true);
  await interaction.deferReply();
  const result = await scoreSite(input);
  if (result.error) return interaction.editReply({ embeds: [errorCard(lang, scoreError(lang, result))] });

  const failing = result.failing ?? [];
  const wouldFix =
    failing.length === 0
      ? `${S.tick} ${t(lang, 'compare.none')}`
      : bullets(failing.slice(0, 3).map((key) => fixText(lang, key, result))).slice(0, 3000);

  // The score after the three biggest fixes: their own weights, nothing invented.
  const gain = (result.results ?? [])
    .filter((entry) => !entry.pass)
    .slice(0, 3)
    .reduce((sum, entry) => sum + Number(entry.weight ?? 0), 0);
  const after = Math.min(100, result.score + gain);
  const host = new URL(result.finalUrl ?? result.url).host;

  const embed = beforeAfterCard(lang, {
    host,
    before: result.score,
    after,
    extra: [
      { name: t(lang, 'compare.fieldWouldFix'), value: wouldFix },
      { name: t(lang, 'compare.fieldKeep'), value: t(lang, 'compare.keep') },
      { name: t(lang, 'score.fieldUrl'), value: `[${host}](${result.finalUrl ?? result.url})` },
    ],
  });

  return interaction.editReply({ embeds: [embed], components: siteRows(lang, ['check', 'demo']) });
}

function themePayload(lang, design) {
  const others = DESIGNS.filter((entry) => entry.key !== design.key)
    .map((entry) => `${S.dot} ${entry.name} — ${entry.line}`)
    .join('\n');
  return {
    embeds: [themeCard(lang, design, { others })],
    components: [
      selectRow(
        'theme:pick',
        t(lang, 'themes.pick'),
        DESIGNS.map((entry) => ({ label: entry.name, value: entry.key, description: entry.line })),
      ),
      row(linkButton(t(lang, 'score.openSite'), `${config.siteUrl}/#designs`)),
    ],
  };
}

async function theme(interaction, { lang }) {
  return interaction.reply(themePayload(lang, DESIGNS[0]));
}

async function colors(interaction, { lang }) {
  return interaction.reply({ embeds: [colorsCard(lang)] });
}

async function demos(interaction, { lang }) {
  const embed = card({
    lang,
    title: t(lang, 'demos.title'),
    intro: t(lang, 'demos.intro'),
    fields: [
      {
        name: t(lang, 'demos.fieldShops'),
        value: bullets(DEMO_PATHS.map((demo) => t(lang, `demos.${demo.key}`))),
      },
      { name: t(lang, 'demos.fieldWhat'), value: t(lang, 'demos.what') },
    ],
  });
  const buttons = DEMO_PATHS.map((demo, index) =>
    linkButton(
      ['Bäckerei Sommer', 'Elektro Meyer', 'Nora Feld'][index],
      `${config.siteUrl}${demo.path}`,
    ),
  );
  return interaction.reply({ embeds: [embed], components: [row(...buttons)] });
}

// v1.26.0: one big price line, the free promise, two buttons.
async function price(interaction, { lang }) {
  const embed = priceCard(lang, { extra: [{ name: t(lang, 'price.fieldNote'), value: t(lang, 'price.note') }] });
  return interaction.reply({ embeds: [embed], components: siteRows(lang, ['free', 'code']) });
}

// v1.10.0: the share tools. /links stays the panel it was; the tool picks one.
async function links(interaction, { lang, store }) {
  const tool = interaction.options.getString('tool');
  if (tool === 'referral') return referralTool(interaction, { lang, store });
  if (tool === 'badge' || tool === 'sharecard') return shareTool(interaction, { lang, store, tool });

  const embed = card({
    lang,
    title: t(lang, 'links.title'),
    intro: t(lang, 'links.intro'),
    fields: [
      { name: t(lang, 'links.fieldSite'), value: config.siteUrl },
      { name: t(lang, 'links.fieldDemos'), value: `${config.siteUrl}/#examples` },
      { name: t(lang, 'links.fieldOther'), value: t(lang, 'links.note') },
    ],
  });
  return interaction.reply({
    embeds: [embed],
    components: [
      row(
        linkButton(t(lang, 'links.site'), config.siteUrl),
        linkButton(t(lang, 'links.demos'), `${config.siteUrl}/#examples`),
        linkButton(t(lang, 'links.discord'), config.discordInvite),
      ),
      row(
        linkButton(t(lang, 'links.price'), `${config.siteUrl}/#price`),
        linkButton(t(lang, 'links.questions'), `${config.siteUrl}/#questions`),
        linkButton(t(lang, 'links.audit'), `${config.siteUrl}/#check`),
      ),
    ],
  });
}

function faqPayload(lang, key = '1', saved = faqItems()) {
  const fields = [
    { name: t(lang, `faq.q${key}`), value: t(lang, `faq.a${key}`) },
    { name: t(lang, 'faq.fieldAnswer'), value: t(lang, 'links.note') },
  ];
  // v1.28.0: the facts the team saved as FAQ, newest first, up to five.
  if (saved.length > 0) {
    fields.push({
      name: t(lang, 'learn.faqList'),
      value: saved
        .slice(-5)
        .reverse()
        .map((item) => `**${item.question.slice(0, 120)}**\n${item.answer.slice(0, 200)}`)
        .join('\n\n'),
    });
  }
  const embed = card({
    lang,
    title: t(lang, 'faq.title'),
    intro: t(lang, 'faq.intro'),
    fields,
  });
  return {
    embeds: [embed],
    components: [
      selectRow(
        'faq:pick',
        t(lang, 'faq.pick'),
        FAQ_KEYS.map((entry) => ({ label: t(lang, `faq.q${entry}`), value: entry })),
      ),
    ],
  };
}

// The badge and the share card both start with the score of the site right now.
async function shareTool(interaction, { lang, store, tool }) {
  const host = cleanHost(interaction.options.getString('url'));
  if (!host) {
    return replyPanel(interaction, {
      lang,
      image: 'commands',
      picture: 'small',
      ephemeral: true,
      pages: [page({ title: t(lang, 'common.errorTitle'), intro: t(lang, 'score.badUrl'), sections: [] })],
    });
  }

  await interaction.deferReply();
  const result = await scoreSite(`https://${host}`);

  if (tool === 'badge') {
    const score = result.error ? null : result.score;
    return replyPanel(interaction, {
      lang,
      image: 'commands',
      picture: 'small',
      pages: [
        page({
          title: t(lang, 'share.badgeTitle'),
          intro: t(lang, 'share.badgeIntro'),
          sections: [
            section(
              t(lang, 'share.scoreNow'),
              result.error ? t(lang, 'score.failFetch', { error: result.detail ?? result.error }) : `${mono(`${score}/100`)} ${meter(score)}`,
            ),
            section(t(lang, 'share.badgeHtml'), badgeCodeBlock({ host, score })),
            // One line only: the badge is optional.
            section(t(lang, 'common.note'), t(lang, 'share.badgeNote')),
          ],
        }),
      ],
      buttons: [buttonRow(linkButton(t(lang, 'wall.openNew'), `https://${host}`))],
    });
  }

  // The before score comes from the wall; the after score is the one right now.
  const wall = normalizeSites(store?.meta?.(interaction.guildId)?.['wall.sites']).find((site) => site.host === host);
  const site = {
    host,
    title: wall?.title && wall.title !== wall.host ? wall.title : host,
    scoreBefore: wall?.scoreBefore ?? null,
    scoreAfter: result.error ? wall?.scoreAfter ?? null : result.score,
    style: wall?.style ?? '',
    tookUpgrade: wall?.tookUpgrade ?? false,
    visits: wall?.visits ?? null,
    afterUrl: `https://${host}`,
    beforeUrl: `https://${host}`,
  };

  const payload = shareCardPayload(lang, { ...site, title: site.title || host });
  const note = site.scoreBefore === null ? `\n-# ${t(lang, 'share.sharecardNoBefore')}` : '';
  const embeds = payload.embeds.map((embed) =>
    note ? { ...embed, description: `${embed.description ?? ''}${note}`.slice(0, 4000) } : embed,
  );
  return interaction.editReply({ ...payload, embeds });
}

// The member's own code, the link to share and how many used it.
async function referralTool(interaction, { lang, store }) {
  const guildId = interaction.guildId;
  const mine = referralCode(guildId, interaction.user.id);
  const asked = (interaction.options.getString('code') ?? '').trim().toUpperCase();
  let note = null;

  if (asked) {
    if (asked === mine) note = t(lang, 'share.referralSelf');
    else if (!/^UP-[0-9A-F]{5}$/.test(asked)) note = t(lang, 'share.referralUnknown');
    else {
      const saved = store.useReferral(guildId, asked, interaction.user.id);
      note = saved.ok ? t(lang, 'share.referralSaved', { code: asked }) : t(lang, 'share.referralOne');
    }
  }

  const count = store.referralCount(guildId, mine);
  return replyPanel(interaction, {
    lang,
    image: 'profile',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'share.referralTitle'),
        intro: t(lang, 'share.referralIntro'),
        sections: [
          section(t(lang, 'share.referralCode'), `## ${mono(mine)}\n-# ${t(lang, 'share.referralCount', { count })}`),
          section(t(lang, 'share.referralLink'), referralUrl(mine)),
          ...(note ? [section(t(lang, 'common.note'), note)] : []),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'share.referralLink'), referralUrl(mine)))],
  });
}

async function faq(interaction, { lang }) {
  return interaction.reply(faqPayload(lang, '1'));
}

export const handlers = { audit, compare, theme, colors, demos, price, links, faq };
export { faqPayload, themePayload, DEMO_PATHS };
