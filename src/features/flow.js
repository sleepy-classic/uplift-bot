// v1.14.0: one shared flow for every command that needs input.
//
// A flow is a short line of steps. Step 1 is always a choice (a select or
// buttons, never a blank prompt). A later step is a modal with one line and a
// hint that says what to write and why it matters. Every step says where it is
// ("Step 1 of 2"), has a Cancel, and a Back where going back makes sense. A
// destructive step is a confirm modal with the exact thing being removed named
// in it.
//
// The result is always a panel from the shared builder. A problem is one clear
// line that says what to change, never a crash and never a silent stop.
//
// v1.15.0: /build and /upgrade use the same shape. A style or a strength is a
// select, the one line is a modal, and a job that costs something is confirmed
// before it runs.

import {
  ActionRowBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import {
  AGE_CONFIRM_ID,
  AGE_DECLINE_ID,
  ageDeclinePayload,
  ageGateSpec,
  needsAgeGate,
  recordAgeConfirmation,
} from './age-gate.js';
import { t } from '../i18n.js';
import { S, SITE_STYLES } from '../ui/theme.js';
import { linkButton } from '../ui/components.js';
import {
  actionButton,
  buildPanelPayload,
  buttonRow,
  choicePanel,
  page,
  replyPanel,
  row,
  section,
  selectMenu,
  updatePanel,
} from '../ui/panel.js';
import { config } from '../config.js';
import { log } from '../logger.js';
import { accountUrl, linkWithCode, showMyBuilds, showMySites, unlinkFlow } from './link.js';
import { uplink } from './upl-api.js';
import { deferFirst } from './network-reply.js';
import { failureCopy, failureLang, failureSpec, siteFailureKind } from './failure.js';
// v1.15.0: the two public site functions, and the strength the site offers.
import { STRENGTHS, gotFlags, publicUrl, siteApi, urlInText } from './site-build.js';

export const CANCEL_ID = 'flow:cancel';
export const BACK_ID = 'flow:back';
export const PICK_ID = 'flow:pick';
export const MODAL_ID = 'flow:modal';
export const CONFIRM_ID = 'flow:confirm';

// The commands that start with a flow instead of a bare answer.
export const FLOW_COMMANDS = ['link', 'unlink', 'my-sites', 'my-builds', 'build', 'upgrade'];
export const MORE_THAN = 5;

// One state per member and guild: the command, the step and the answers.
const states = new Map();

export function stateKey(interaction) {
  return `${interaction.guildId ?? 'dm'}:${interaction.user?.id ?? '?'}`;
}
export function setState(interaction, value) {
  states.set(stateKey(interaction), value);
  return value;
}
export function getState(interaction) {
  return states.get(stateKey(interaction)) ?? null;
}
export function dropState(interaction) {
  states.delete(stateKey(interaction));
}
export function stateCount() {
  return states.size;
}

// ---------------------------------------------------------------- the pieces

// "Step 1 of 2"
export function stepLine(lang, step, steps) {
  return t(lang, 'flow.step', { step, steps });
}

export function cancelButton(lang) {
  return actionButton(CANCEL_ID, t(lang, 'flow.cancel'), ButtonStyle.Secondary);
}

export function backButton(lang) {
  return actionButton(BACK_ID, `${S.arrow} ${t(lang, 'flow.back')}`, ButtonStyle.Secondary);
}

// The one clear line of a problem.
export function errorSpec(lang, line, { title = null, back = false, cancel = true, next = null } = {}) {
  const row = [];
  if (back) row.push(backButton(lang));
  if (cancel) row.push(cancelButton(lang));
  return {
    lang,
    image: 'support',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: title ?? t(lang, 'flow.problem'),
        intro: line,
        sections: next ? [section(t(lang, 'failures.nextLabel'), next)] : [],
      }),
    ],
    buttons: row.length > 0 ? [buttonRow(...row)] : [],
  };
}

function expiredSpec(lang, options = {}) {
  const copy = failureCopy(lang, 'expired');
  return errorSpec(lang, copy.what, { ...options, next: copy.next });
}

// Step 1: a choice. A select for many, buttons for two or three.
export function choiceSpec({
  lang,
  title,
  intro,
  hint = '',
  options = [],
  buttons = [],
  step = 1,
  steps = 2,
  picture = 'support',
}) {
  const useSelect = options.length > 3;
  const menu = useSelect
    ? selectMenu(
        PICK_ID,
        t(lang, 'flow.pick'),
        options.map((option) => ({
          label: String(option.label).slice(0, 100),
          value: String(option.value).slice(0, 100),
          description: option.description ? String(option.description).slice(0, 100) : undefined,
        })),
      )
    : null;

  const spec = choicePanel({
    lang,
    title,
    intro,
    rows: options.map((option) => ({ label: option.label, value: option.description ?? '' })),
    select: menu,
    buttons: useSelect
      ? [buttonRow(cancelButton(lang))]
      : [
          buttonRow(
            ...buttons.map((entry) => actionButton(entry.id, entry.label, entry.style ?? ButtonStyle.Primary)),
            cancelButton(lang),
          ),
        ],
    picture,
    ephemeral: true,
    footer: stepLine(lang, step, steps),
  });
  if (hint) spec.pages[0].sections.push(section(t(lang, 'flow.hint'), hint));
  return spec;
}

// A later step: one line in a modal, with a hint that says why it matters.
export function inputModal(lang, { name, title, label, hint = '', placeholder = '', max = 100, paragraph = false }) {
  const field = new TextInputBuilder()
    .setCustomId('value')
    .setLabel(String(label ?? title).slice(0, 45))
    .setStyle(paragraph ? TextInputStyle.Paragraph : TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(Math.min(4000, Math.max(1, max)))
    .setPlaceholder(String(placeholder || hint).slice(0, 100));
  const modal = new ModalBuilder()
    .setCustomId(`${MODAL_ID}:${name}`)
    .setTitle(String(title).slice(0, 45))
    .addComponents(new ActionRowBuilder().addComponents(field));
  return { modal, hint };
}

// A destructive step names the exact thing that goes away.
export function confirmModal(lang, { name, thing, label, placeholder = '', max = 100 }) {
  const field = new TextInputBuilder()
    .setCustomId('value')
    .setLabel(String(label).slice(0, 45))
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMinLength(1)
    .setMaxLength(Math.min(100, Math.max(1, max)))
    .setPlaceholder(String(placeholder || thing).slice(0, 100));
  return new ModalBuilder()
    .setCustomId(`${CONFIRM_ID}:${name}`)
    .setTitle(String(t(lang, 'flow.confirmTitle')).slice(0, 45))
    .addComponents(new ActionRowBuilder().addComponents(field));
}

// The word typed in the confirm must be the name of the thing.
export function namesMatch(given, thing) {
  const clean = (value) => String(value ?? '').trim().toLowerCase();
  if (!clean(given) || !clean(thing)) return false;
  return clean(given) === clean(thing);
}

// -------------------------------------------------------------- step one

// /link: the action first, then the code in a modal.
export async function startLink(interaction, { lang }) {
  setState(interaction, { flow: 'link', step: 1 });
  const spec = choiceSpec({
    lang,
    title: t(lang, 'flow.link.title'),
    intro: t(lang, 'flow.link.intro'),
    hint: t(lang, 'flow.link.hint'),
    step: 1,
    steps: 2,
    options: [
      { label: t(lang, 'flow.link.withCode'), value: 'code', description: t(lang, 'flow.link.withCodeHint') },
      { label: t(lang, 'flow.link.sites'), value: 'sites', description: t(lang, 'flow.link.sitesHint') },
    ],
    buttons: [
      { id: 'flow:link:code', label: t(lang, 'flow.link.withCode'), style: ButtonStyle.Primary },
      { id: 'flow:link:sites', label: t(lang, 'flow.link.sites'), style: ButtonStyle.Secondary },
    ],
  });
  spec.buttons = [
    buttonRow(
      actionButton('flow:link:code', t(lang, 'flow.link.withCode'), ButtonStyle.Primary),
      actionButton('flow:link:sites', t(lang, 'flow.link.sites'), ButtonStyle.Secondary),
      linkButton(t(lang, 'link.openAccount'), accountUrl()),
    ),
    buttonRow(cancelButton(lang)),
  ];
  return replyPanel(interaction, spec);
}

// /unlink: a confirm modal with the account name in it.
export async function startUnlink(interaction, { lang, store }) {
  const link = store?.link?.(interaction.guildId, interaction.user.id) ?? null;
  const account = String(link?.name ?? '').trim() || String(interaction.user?.username ?? 'member');
  setState(interaction, { flow: 'unlink', step: 1, account });
  return replyPanel(interaction, {
    lang,
    image: 'profile',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'flow.unlink.title'),
        intro: t(lang, 'flow.unlink.intro', { account }),
        sections: [
          section(t(lang, 'flow.unlink.what'), t(lang, 'flow.unlink.whatLine', { account })),
          section(stepLine(lang, 1, 1), t(lang, 'flow.unlink.hint', { account })),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        actionButton('flow:unlink:go', t(lang, 'flow.unlink.confirm'), ButtonStyle.Danger),
        cancelButton(lang),
      ),
    ],
  });
}

// /my-sites and /my-builds: a pick when there are more than five.
export async function startList(interaction, { lang, store, api = uplink, name }) {
  await deferFirst(interaction, { ephemeral: true });
  const view = await api.me(interaction.user.id, {});
  const word = name === 'my-sites' ? 'mySites' : 'myBuilds';
  if (!view.ok) {
    if (view.reason === 'none') return replyPanel(interaction, errorSpec(lang, t(lang, `${word}.noneLine`)));
    if (view.reason === 'noKey') return replyPanel(interaction, failureSpec(lang, 'noKey'));
    return replyPanel(interaction, failureSpec(lang, 'siteHttp', { title: t(lang, 'flow.problem') }));
  }

  const items =
    name === 'my-sites'
      ? (view.sites ?? []).map((site) => ({
          label: site.title || site.slug || 'site',
          value: String(site.slug ?? site.url ?? ''),
          description: site.url ?? '',
        }))
      : (view.builds ?? []).map((build) => ({
          label: String(build.score ?? '-'),
          value: String(build.id ?? build.createdAt ?? ''),
          description: String(build.style ?? ''),
        }));

  // Five or fewer: the card the command always sent.
  if (items.length <= MORE_THAN) {
    dropState(interaction);
    return name === 'my-sites'
      ? showMySites(interaction, { lang, store, api })
      : showMyBuilds(interaction, { lang, store, api });
  }

  setState(interaction, { flow: name, step: 1, view });
  return replyPanel(
    interaction,
    choiceSpec({
      lang,
      title: t(lang, name === 'my-sites' ? 'flow.sites.title' : 'flow.builds.title'),
      intro: t(lang, 'flow.many', { count: items.length }),
      hint: t(lang, name === 'my-sites' ? 'flow.sites.hint' : 'flow.builds.hint'),
      step: 1,
      steps: 2,
      options: items.slice(0, 25),
    }),
  );
}

// One plain confirmation before the first build or upgrade in a guild.
async function gateOrStart(interaction, { lang, store, command }) {
  if (!needsAgeGate(store, interaction.guildId, interaction.user?.id)) return false;
  setState(interaction, { flow: 'age-gate', command, answers: {} });
  await replyPanel(interaction, ageGateSpec(lang));
  return true;
}

export async function startFlow(interaction, options = {}) {
  // v1.33.2: a grouped command passes its real command name, so the flow keeps working.
  const name = String(options.name ?? interaction.commandName ?? '');
  if (!FLOW_COMMANDS.includes(name)) return false;
  const { lang = 'en', store = null, api = uplink } = options;
  if (name === 'link') {
    await startLink(interaction, { lang });
    return true;
  }
  if (name === 'unlink') {
    await startUnlink(interaction, { lang, store });
    return true;
  }
  // v1.15.0: the two site commands, in the same shape.
  if (name === 'build') {
    if (await gateOrStart(interaction, { lang, store, command: 'build' })) return true;
    await startBuild(interaction, { lang });
    return true;
  }
  if (name === 'upgrade') {
    if (await gateOrStart(interaction, { lang, store, command: 'upgrade' })) return true;
    await startUpgrade(interaction, { lang });
    return true;
  }
  await startList(interaction, { lang, store, api, name });
  return true;
}

// ---------------------------------------------------------- /build (v1.15.0)

export const BUILD_AGAIN_ID = 'flow:build:again';
export const BUILD_RETRY_ID = 'flow:build:retry';
export const UPGRADE_LINK_ID = 'flow:upgrade:link';
export const UPGRADE_FILE_ID = 'flow:upgrade:file';
export const UPGRADE_STRENGTH_ID = 'flow:upgrade:strength';
export const UPGRADE_START_ID = 'flow:upgrade:start';
export const UPGRADE_AGAIN_ID = 'flow:upgrade:again';
export const UPGRADE_RETRY_ID = 'flow:upgrade:retry';

// A modal has no footer, so the step goes in its title.
export function modalTitle(lang, step, steps, text) {
  return `${stepLine(lang, step, steps)} ${S.dot} ${text}`.slice(0, 45);
}

// One plain line for a failed call. Raw server words are classified, never echoed.
export function reasonLine(lang, result) {
  return failureCopy(lang, siteFailureKind(result)).what;
}

// A problem with one clear way out: the retry, and a cancel.
function failedSpec(lang, kindOrResult, options = {}) {
  return failureSpec(lang, kindOrResult, {
    image: 'support',
    secondary: [{ id: CANCEL_ID, label: t(lang, 'flow.cancel') }],
    ...options,
  });
}

function workingSpec(lang, title, line) {
  return {
    lang,
    image: 'sites',
    picture: 'small',
    ephemeral: true,
    pages: [page({ title, intro: line, sections: [section(stepLine(lang, 1, 1), t(lang, 'flow.hint'))] })],
    buttons: [],
  };
}

// Step 1: the 11 styles, each with its one line.
export async function startBuild(interaction, { lang }) {
  setState(interaction, { flow: 'build', step: 1, answers: {} });
  return replyPanel(
    interaction,
    choiceSpec({
      lang,
      title: t(lang, 'build.styleTitle'),
      intro: t(lang, 'build.styleIntro'),
      hint: t(lang, 'build.styleHint'),
      step: 1,
      steps: 3,
      picture: 'sites',
      options: SITE_STYLES.map((style) => ({
        label: style.name,
        value: style.key,
        description: style.line,
      })),
    }),
  );
}

// Step 3: the language. Back goes to the styles.
function languageSpec(lang) {
  return choicePanel({
    lang,
    title: t(lang, 'build.langTitle'),
    intro: t(lang, 'build.langIntro'),
    rows: [row(t(lang, 'flow.hint'), t(lang, 'build.langHint'))],
    select: selectMenu(PICK_ID, t(lang, 'flow.pick'), [
      { label: 'English (en)', value: 'en' },
      { label: 'Deutsch (de)', value: 'de' },
    ]),
    buttons: [buttonRow(backBuildButton(lang), cancelButton(lang))],
    picture: 'sites',
    ephemeral: true,
    footer: stepLine(lang, 3, 3),
  });
}

function backBuildButton(lang) {
  return actionButton(BUILD_AGAIN_ID, `${S.arrow} ${t(lang, 'flow.back')}`, ButtonStyle.Secondary);
}

// The short "what your site got" block. A missing answer adds no block and one
// log line; a false flag gives its plain line, except the third-party line.
export function gotItems(lang, result = {}) {
  const flags = gotFlags(result);
  if (!flags.hasDetails) return [];
  const lines = [];
  if (flags.rhythmPhrase) lines.push(t(lang, 'got.rhythm', { phrase: flags.rhythmPhrase }));
  lines.push(t(lang, flags.legalPages ? 'got.legal' : 'got.legalMissing'));
  lines.push(t(lang, flags.searchPack ? 'got.search' : 'got.searchLater'));
  if (flags.thirdPartyReplaced) lines.push(t(lang, 'got.thirdParty'));
  return lines.filter((line) => Boolean(String(line ?? '').trim()));
}

function gotSection(lang, result = {}) {
  const lines = gotItems(lang, result);
  return lines.length ? section(t(lang, 'got.title'), lines.join('\n')) : null;
}

// One line when the site sends no details. The card still shows the normal answer.
function noteMissingDetails(kind, result) {
  if (result?.ok && !result?.hasDetails) {
    log(`${kind}: the site sent no details; the card shows the normal answer`);
  }
}

// The card that comes back from the build function.
export function buildCard(lang, answers = {}, result = {}) {
  const style = String(result.style || answers.style || '');
  const gallery = cardGallery(result);
  const got = gotSection(lang, result);
  const buttons = [];
  if (result.previewUrl) buttons.push(linkButton(t(lang, 'build.open'), result.previewUrl));
  buttons.push(actionButton(BUILD_AGAIN_ID, t(lang, 'build.again'), ButtonStyle.Primary));
  return {
    lang,
    image: 'sites',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'build.doneTitle'),
        intro: t(lang, 'build.doneIntro'),
        ...(gallery.length ? { gallery } : {}),
        sections: [
          section(t(lang, 'build.doneName'), String(result.name || answers.about || t(lang, 'common.none')).slice(0, 120)),
          section(t(lang, 'build.doneStyle'), `${style || t(lang, 'common.none')} ${S.dot} ${answers.language ?? 'en'}`),
          section(t(lang, 'build.donePages'), String(Number(result.pages ?? 0))),
          section(t(lang, 'build.donePreview'), result.previewUrl || t(lang, 'common.none')),
          section(t(lang, 'build.doneZip'), result.zipUrl || t(lang, 'common.none')),
          ...(got ? [got] : []),
        ],
      }),
    ],
    buttons: [buttonRow(...buttons)],
  };
}

// v1.32.0: the before and after pictures, before first, only real links.
function cardGallery(result = {}) {
  return [result.beforeImage, result.afterImage].filter((url) => /^https?:\/\//i.test(String(url ?? '')));
}

// Runs the build with the answers the flow already has.
export async function runBuild(interaction, { lang, site = siteApi, store = null } = {}) {
  const state = getState(interaction);
  const answers = state?.answers ?? {};
  if (!answers.style || !answers.about) {
    return replyPanel(interaction, expiredSpec(lang));
  }
  setState(interaction, { ...state, flow: 'build', step: 4, answers });
  await deferFirst(interaction, { ephemeral: true });

  // The building panel goes first, so the button is never a dead end.
  const wait = workingSpec(lang, t(lang, 'build.buildingTitle'), t(lang, 'build.buildingIntro'));
  if (interaction.deferred || interaction.replied) await interaction.editReply(buildPanelPayload(wait, 0, null));
  else await replyPanel(interaction, wait);

  // v1.32.0: the member's address goes with the build, only when it is a public link.
  const address = publicUrl(answers.url) || urlInText(answers.about);
  const result = await site.build({
    style: answers.style,
    about: answers.about,
    language: answers.language ?? 'en',
    discordId: interaction.user?.id ?? '',
    discordName: interaction.user?.username ?? '',
    ...(address ? { url: address } : {}),
  });

  if (result.ok) {
    store?.addBuildRun?.(interaction.guildId, interaction.user?.id, {
      url: address || result.previewUrl || result.resultUrl || result.url || '',
    });
    noteMissingDetails('build', result);
  }

  const spec = result.ok
    ? buildCard(lang, answers, result)
    : failedSpec(lang, siteFailureKind(result, 'build'), {
        title: t(lang, 'build.failed'),
        vars: { retryAfterMs: result?.retryAfterMs },
        action: { id: BUILD_RETRY_ID, label: t(lang, 'build.retry') },
      });
  if (result.ok) dropState(interaction);
  await interaction.editReply(buildPanelPayload(spec, 0, null));
  return true;
}

// -------------------------------------------------------- /upgrade (v1.15.0)

// Step 1: a link or a file.
export async function startUpgrade(interaction, { lang }) {
  setState(interaction, { flow: 'upgrade', step: 1, answers: {} });
  return replyPanel(interaction, {
    lang,
    image: 'sites',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'upgrade.linkTitle'),
        intro: t(lang, 'upgrade.linkIntro'),
        sections: [section(t(lang, 'flow.hint'), t(lang, 'upgrade.linkHint'))],
      }),
    ],
    buttons: [
      buttonRow(
        actionButton(UPGRADE_LINK_ID, t(lang, 'upgrade.byLink'), ButtonStyle.Primary),
        actionButton(UPGRADE_FILE_ID, t(lang, 'upgrade.byFile'), ButtonStyle.Secondary),
        cancelButton(lang),
      ),
    ],
  });
}

// Step 2 for a file: the site has the form, so the bot points there.
function fileSpec(lang) {
  return {
    lang,
    image: 'sites',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'upgrade.fileTitle'),
        intro: t(lang, 'upgrade.fileIntro'),
        sections: [section(stepLine(lang, 2, 4), t(lang, 'upgrade.fileLine'))],
      }),
    ],
    buttons: [
      buttonRow(
        linkButton(t(lang, 'upgrade.fileButton'), `${config.siteUrl}/upgrade`),
        actionButton(UPGRADE_LINK_ID, `${S.arrow} ${t(lang, 'upgrade.byLink')}`, ButtonStyle.Primary),
      ),
      buttonRow(cancelButton(lang)),
    ],
  };
}

// Step 3: the strength the site offers.
function strengthSpec(lang) {
  return choicePanel({
    lang,
    title: t(lang, 'upgrade.strengthTitle'),
    intro: t(lang, 'upgrade.strengthIntro'),
    rows: [row(t(lang, 'flow.hint'), t(lang, 'upgrade.strengthHint'))],
    select: selectMenu(
      PICK_ID,
      t(lang, 'flow.pick'),
      STRENGTHS.map((key) => ({ label: t(lang, `upgrade.${key}`), value: key, description: t(lang, `upgrade.${key}Line`) })),
    ),
    buttons: [buttonRow(actionButton(UPGRADE_LINK_ID, `${S.arrow} ${t(lang, 'flow.back')}`, ButtonStyle.Secondary), cancelButton(lang))],
    picture: 'sites',
    ephemeral: true,
    footer: stepLine(lang, 3, 4),
  });
}

// Step 4: the confirm. It names the link, the strength and the job.
export function upgradeConfirmSpec(lang, url, strength) {
  const line = t(lang, 'upgrade.confirmLine', { url, strength: t(lang, `upgrade.${strength}`) });
  return {
    lang,
    image: 'sites',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'upgrade.confirmTitle'),
        intro: t(lang, 'upgrade.confirmName'),
        sections: [section(t(lang, 'upgrade.result'), line), section(stepLine(lang, 4, 4), url)],
      }),
    ],
    buttons: [
      buttonRow(
        actionButton(UPGRADE_START_ID, t(lang, 'upgrade.confirmButton'), ButtonStyle.Danger),
        actionButton(UPGRADE_STRENGTH_ID, `${S.arrow} ${t(lang, 'flow.back')}`, ButtonStyle.Secondary),
        cancelButton(lang),
      ),
    ],
  };
}

// The card that comes back from the upgrade function.
export function upgradeCard(lang, result = {}) {
  const gallery = cardGallery(result);
  const got = gotSection(lang, result);
  const buttons = [];
  if (result.resultUrl) buttons.push(linkButton(t(lang, 'upgrade.result'), result.resultUrl));
  if (result.codeUrl) buttons.push(linkButton(t(lang, 'upgrade.code'), result.codeUrl));
  buttons.push(actionButton(UPGRADE_AGAIN_ID, t(lang, 'upgrade.again'), ButtonStyle.Primary));
  return {
    lang,
    image: 'profile',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'upgrade.doneTitle'),
        intro: t(lang, 'upgrade.doneIntro'),
        ...(gallery.length ? { gallery } : {}),
        sections: [
          section(t(lang, 'upgrade.before'), String(Number(result.before ?? 0))),
          section(t(lang, 'upgrade.after'), String(Number(result.after ?? 0))),
          section(t(lang, 'upgrade.facts'), String(Number(result.facts ?? 0))),
          section(t(lang, 'upgrade.pictures'), String(Number(result.pictures ?? 0))),
          section(t(lang, 'upgrade.result'), result.resultUrl || t(lang, 'common.none')),
          ...(got ? [got] : []),
        ],
      }),
    ],
    buttons: [buttonRow(...buttons)],
  };
}

// Runs the upgrade with the answers the flow already has.
export async function runUpgrade(interaction, { lang, site = siteApi, store = null } = {}) {
  const state = getState(interaction);
  const answers = state?.answers ?? {};
  if (!answers.url || !answers.strength) {
    return replyPanel(interaction, expiredSpec(lang));
  }
  setState(interaction, { ...state, flow: 'upgrade', step: 5, answers });
  await deferFirst(interaction, { ephemeral: true });

  const wait = workingSpec(lang, t(lang, 'build.buildingTitle'), t(lang, 'build.buildingIntro'));
  if (interaction.deferred || interaction.replied) await interaction.editReply(buildPanelPayload(wait, 0, null));
  else await replyPanel(interaction, wait);

  const result = await site.upgrade({
    url: answers.url,
    strength: answers.strength,
    discordId: interaction.user?.id ?? '',
    discordName: interaction.user?.username ?? '',
  });

  if (result.ok) {
    store?.addUpgradeRun?.(interaction.guildId, interaction.user?.id, {
      url: answers.url || result.resultUrl || '',
    });
    noteMissingDetails('upgrade', result);
  }

  const spec = result.ok
    ? upgradeCard(lang, result)
    : failedSpec(lang, siteFailureKind(result, 'upgrade'), {
        title: t(lang, 'upgrade.failed'),
        vars: { retryAfterMs: result?.retryAfterMs },
        action: { id: UPGRADE_RETRY_ID, label: t(lang, 'upgrade.retry') },
      });
  if (result.ok) dropState(interaction);
  await interaction.editReply(buildPanelPayload(spec, 0, null));
  return true;
}

// ------------------------------------------------------------------ output

// The pick is answered: the site with its link, or the build with its score.
export function pickedSpec(lang, { name, value, view }) {
  const site = (view?.sites ?? []).find((entry) => String(entry.slug ?? entry.url ?? '') === value) ?? null;
  const build = (view?.builds ?? []).find((entry) => String(entry.id ?? entry.createdAt ?? '') === value) ?? null;
  const url = site ? site.url ?? (site.slug ? `${config.siteUrl}/s/${site.slug}` : '') : '';
  const rows = site
    ? [
        section(t(lang, 'mySites.picked'), `${S.mark} ${site.title || site.slug}\n${url}`),
        section(t(lang, 'flow.picked'), t(lang, 'flow.pickedLine', { value })),
      ]
    : [
        section(t(lang, 'myBuilds.title'), `${build?.score ?? '-'} ${S.dot} ${build?.style ?? ''}`),
        section(t(lang, 'flow.picked'), t(lang, 'flow.pickedLine', { value })),
      ];
  const buttons = [];
  if (url) buttons.push(linkButton(t(lang, 'mySites.open'), url));
  buttons.push(actionButton(CANCEL_ID, t(lang, 'panel.close'), ButtonStyle.Secondary));
  return {
    lang,
    image: site ? 'sites' : 'profile',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: name === 'my-sites' ? t(lang, 'flow.sites.picked') : t(lang, 'flow.builds.picked'),
        intro: t(lang, 'flow.pickedIntro'),
        sections: rows,
      }),
    ],
    buttons: [buttonRow(...buttons)],
  };
}

// ------------------------------------------------------------------ routing

export async function handleFlow(interaction, { store = null, client = null, site = siteApi } = {}) {
  const id = String(interaction.customId ?? '');
  if (!id.startsWith('flow:') && !id.startsWith('age:')) return false;
  const lang = failureLang(interaction, store, config.defaultLanguage || 'en');
  const state = getState(interaction);

  if (typeof interaction.isButton === 'function' && interaction.isButton()) {
    // The 16+ gate: one press records the confirmation; No stores nothing.
    if (id === AGE_DECLINE_ID) {
      dropState(interaction);
      await interaction.reply(ageDeclinePayload(lang));
      return true;
    }
    if (id === AGE_CONFIRM_ID) {
      const command = state?.flow === 'age-gate' ? state.command : null;
      if (!command) {
        dropState(interaction);
        await replyPanel(interaction, expiredSpec(lang, { cancel: false }));
        return true;
      }
      recordAgeConfirmation(store, interaction.guildId, interaction.user?.id);
      dropState(interaction);
      if (command === 'upgrade') await startUpgrade(interaction, { lang });
      else await startBuild(interaction, { lang });
      return true;
    }
    if (id === CANCEL_ID) {
      dropState(interaction);
      await replyPanel(interaction, {
        lang,
        ephemeral: true,
        pages: [
          page({ title: t(lang, 'flow.done'), intro: t(lang, 'flow.cancelled'), sections: [] }),
        ],
      });
      return true;
    }
    if (id === BACK_ID) {
      dropState(interaction);
      await replyPanel(interaction, expiredSpec(lang, { cancel: false }));
      return true;
    }
    if (id === 'flow:link:code') {
      const { modal } = inputModal(lang, {
        name: 'code',
        title: t(lang, 'link.modalTitle'),
        label: t(lang, 'link.fieldLabel'),
        hint: t(lang, 'flow.link.codeHint'),
        placeholder: '123456',
        max: 6,
      });
      await interaction.showModal(modal);
      return true;
    }
    if (id === 'flow:link:sites') {
      dropState(interaction);
      await showMySites(interaction, { lang, store });
      return true;
    }
    if (id === 'flow:unlink:go') {
      const account = String(state?.account ?? interaction.user?.username ?? 'member');
      await interaction.showModal(
        confirmModal(lang, {
          name: 'unlink',
          thing: account,
          label: t(lang, 'flow.unlink.type', { account }),
          placeholder: account,
        }),
      );
      return true;
    }
    // v1.15.0: /build and /upgrade answer their own buttons.
    if (id === UPGRADE_LINK_ID) {
      const { modal } = inputModal(lang, {
        name: 'upgrade:url',
        title: modalTitle(lang, 2, 4, t(lang, 'upgrade.urlTitle')),
        label: t(lang, 'upgrade.urlLabel'),
        hint: t(lang, 'upgrade.urlHint'),
        placeholder: t(lang, 'upgrade.urlPlaceholder'),
        max: 500,
      });
      await interaction.showModal(modal);
      return true;
    }
    if (id === UPGRADE_FILE_ID) {
      setState(interaction, { flow: 'upgrade', step: 2, answers: state?.answers ?? {} });
      await replyPanel(interaction, fileSpec(lang));
      return true;
    }
    if (id === UPGRADE_STRENGTH_ID) {
      await replyPanel(interaction, strengthSpec(lang));
      return true;
    }
    if (id === UPGRADE_START_ID) {
      await runUpgrade(interaction, { lang, site, store });
      return true;
    }
    if (id === UPGRADE_AGAIN_ID) {
      if (await gateOrStart(interaction, { lang, store, command: 'upgrade' })) return true;
      await startUpgrade(interaction, { lang });
      return true;
    }
    if (id === UPGRADE_RETRY_ID) {
      await runUpgrade(interaction, { lang, site, store });
      return true;
    }
    if (id === BUILD_AGAIN_ID) {
      if (await gateOrStart(interaction, { lang, store, command: 'build' })) return true;
      await startBuild(interaction, { lang });
      return true;
    }
    if (id === BUILD_RETRY_ID) {
      await runBuild(interaction, { lang, site, store });
      return true;
    }
    return false;
  }

  if (typeof interaction.isStringSelectMenu === 'function' && interaction.isStringSelectMenu() && id === PICK_ID) {
    if (!state) {
      await replyPanel(interaction, expiredSpec(lang, { cancel: false }));
      return true;
    }
    const value = String(interaction.values?.[0] ?? '');

    // A site or a build from a long list.
    if (state.flow === 'my-sites' || state.flow === 'my-builds') {
      state.picked = value;
      setState(interaction, state);
      await updatePanel(interaction, pickedSpec(lang, { name: state.flow, value, view: state.view }));
      return true;
    }

    // /build: the style, then one line about the business.
    if (state.flow === 'build' && Number(state.step) === 1) {
      state.answers = { ...(state.answers ?? {}), style: value };
      state.step = 2;
      setState(interaction, state);
      const { modal } = inputModal(lang, {
        name: 'build:about',
        title: modalTitle(lang, 2, 3, t(lang, 'build.aboutTitle')),
        label: t(lang, 'build.aboutLabel'),
        hint: t(lang, 'build.aboutHint'),
        placeholder: t(lang, 'build.aboutPlaceholder'),
        max: 200,
      });
      await interaction.showModal(modal);
      return true;
    }

    // /build: the language, then the build itself.
    if (state.flow === 'build' && Number(state.step) === 3) {
      state.answers = { ...(state.answers ?? {}), language: value };
      state.step = 4;
      setState(interaction, state);
      return runBuild(interaction, { lang, site, store });
    }

    // /upgrade: the strength, then the confirm.
    if (state.flow === 'upgrade' && Number(state.step) === 3) {
      state.answers = { ...(state.answers ?? {}), strength: value };
      state.step = 4;
      setState(interaction, state);
      await updatePanel(interaction, upgradeConfirmSpec(lang, state.answers.url, value));
      return true;
    }

    await replyPanel(interaction, expiredSpec(lang, { cancel: false }));
    return true;
  }

  if (typeof interaction.isModalSubmit === 'function' && interaction.isModalSubmit()) {
    const value = String(interaction.fields?.getTextInputValue?.('value') ?? '').trim();
    if (id === `${MODAL_ID}:code`) {
      if (!/^\d{6}$/.test(value)) {
        const badCode = t(lang, 'flow.link.badCode');
        await replyPanel(interaction, errorSpec(lang, badCode, { next: t(lang, 'network.next.link') }));
        return true;
      }
      dropState(interaction);
      await linkWithCode(interaction, { lang, store, code: value });
      return true;
    }
    if (id === `${CONFIRM_ID}:unlink`) {
      const account = String(state?.account ?? '');
      if (!namesMatch(value, account)) {
        await replyPanel(
          interaction,
          errorSpec(lang, t(lang, 'flow.wrongName', { thing: account }), {
            title: t(lang, 'flow.unlink.title'),
            next: t(lang, 'failures.retryInOne'),
          }),
        );
        return true;
      }
      dropState(interaction);
      await unlinkFlow(interaction, { lang, store });
      return true;
    }

    // v1.15.0: the one line about the business, then the language.
    if (id === `${MODAL_ID}:build:about`) {
      if (!value) {
        await replyPanel(interaction, errorSpec(lang, t(lang, 'build.aboutHint'), { back: true }));
        return true;
      }
      const answers = { ...(state?.answers ?? {}), about: value.slice(0, 200) };
      setState(interaction, { flow: 'build', step: 3, answers });
      await replyPanel(interaction, languageSpec(lang));
      return true;
    }

    // The link of an upgrade. It must start with http.
    if (id === `${MODAL_ID}:upgrade:url`) {
      if (!/^https?:\/\//i.test(value)) {
        await replyPanel(
          interaction,
          failedSpec(lang, 'address', {
            title: t(lang, 'upgrade.failed'),
            what: t(lang, 'upgrade.badUrl'),
            action: { id: UPGRADE_LINK_ID, label: t(lang, 'failures.retry') },
          }),
        );
        return true;
      }
      const answers = { ...(state?.answers ?? {}), url: value.slice(0, 500) };
      setState(interaction, { flow: 'upgrade', step: 3, answers });
      await replyPanel(interaction, strengthSpec(lang));
      return true;
    }
  }

  return false;
}
