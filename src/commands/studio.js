// The Uplift studio commands: audit, compare, theme, colors, demos, price, links, faq.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { scoreSite } from '../score.js';
import { auditCard, card, colorsCard, errorCard, fixText, themeCard } from '../ui/embeds.js';
import { linkButton, row, selectRow } from '../ui/components.js';
import { DESIGNS, S, bullets, meter } from '../ui/theme.js';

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

async function audit(interaction, { lang }) {
  const input = interaction.options.getString('url', true);
  await interaction.deferReply();
  const result = await scoreSite(input);
  if (result.error) return interaction.editReply({ embeds: [errorCard(lang, scoreError(lang, result))] });

  return interaction.editReply({
    embeds: [auditCard(lang, result)],
    components: [row(linkButton(t(lang, 'score.openSite'), `${config.siteUrl}/#check`))],
  });
}

async function compare(interaction, { lang }) {
  const input = interaction.options.getString('url', true);
  await interaction.deferReply();
  const result = await scoreSite(input);
  if (result.error) return interaction.editReply({ embeds: [errorCard(lang, scoreError(lang, result))] });

  const failing = result.failing ?? [];
  const wouldFix =
    failing.length === 0
      ? `${S.tick} ${t(lang, 'compare.none')}`
      : bullets(failing.slice(0, 5).map((key) => fixText(lang, key, result))).slice(0, 3000);

  const embed = card({
    lang,
    title: t(lang, 'compare.title'),
    intro: t(lang, 'compare.intro', { host: new URL(result.finalUrl ?? result.url).host }),
    tone: failing.length === 0 ? 'ok' : 'calm',
    fields: [
      {
        name: t(lang, 'compare.fieldNow'),
        value: `${meter(result.score)}\n${t(lang, 'score.checks', { passed: result.passed, total: result.total })}`,
      },
      { name: t(lang, 'compare.fieldWouldFix'), value: wouldFix },
      { name: t(lang, 'compare.fieldKeep'), value: t(lang, 'compare.keep') },
      {
        name: t(lang, 'score.fieldUrl'),
        value: `[${new URL(result.finalUrl ?? result.url).host}](${result.finalUrl ?? result.url})`,
      },
    ],
  });

  return interaction.editReply({
    embeds: [embed],
    components: [row(linkButton(t(lang, 'compare.button'), config.siteUrl))],
  });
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

async function price(interaction, { lang }) {
  const embed = card({
    lang,
    title: t(lang, 'price.title'),
    intro: t(lang, 'price.intro'),
    fields: [
      { name: t(lang, 'price.fieldLook'), value: t(lang, 'price.look') },
      { name: t(lang, 'price.fieldKeep'), value: t(lang, 'price.keep') },
      { name: t(lang, 'price.fieldNote'), value: t(lang, 'price.note') },
    ],
  });
  return interaction.reply({
    embeds: [embed],
    components: [
      row(
        linkButton(t(lang, 'price.button'), `${config.siteUrl}/#check`),
        linkButton(t(lang, 'links.price'), `${config.siteUrl}/#price`),
      ),
    ],
  });
}

async function links(interaction, { lang }) {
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

function faqPayload(lang, key = '1') {
  const embed = card({
    lang,
    title: t(lang, 'faq.title'),
    intro: t(lang, 'faq.intro'),
    fields: [
      { name: t(lang, `faq.q${key}`), value: t(lang, `faq.a${key}`) },
      { name: t(lang, 'faq.fieldAnswer'), value: t(lang, 'links.note') },
    ],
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

async function faq(interaction, { lang }) {
  return interaction.reply(faqPayload(lang, '1'));
}

export const handlers = { audit, compare, theme, colors, demos, price, links, faq };
export { faqPayload, themePayload, DEMO_PATHS };
