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

import {
  ActionRowBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { t } from '../i18n.js';
import { S } from '../ui/theme.js';
import { linkButton } from '../ui/components.js';
import {
  actionButton,
  buttonRow,
  choicePanel,
  page,
  replyPanel,
  section,
  selectMenu,
  updatePanel,
} from '../ui/panel.js';
import { config } from '../config.js';
import { accountUrl, linkWithCode, showMyBuilds, showMySites, unlinkFlow } from './link.js';
import { uplink } from './upl-api.js';

export const CANCEL_ID = 'flow:cancel';
export const BACK_ID = 'flow:back';
export const PICK_ID = 'flow:pick';
export const MODAL_ID = 'flow:modal';
export const CONFIRM_ID = 'flow:confirm';

// The commands that start with a flow instead of a bare answer.
export const FLOW_COMMANDS = ['link', 'unlink', 'my-sites', 'my-builds'];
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
export function errorSpec(lang, line, { title = null, back = false, cancel = true } = {}) {
  const row = [];
  if (back) row.push(backButton(lang));
  if (cancel) row.push(cancelButton(lang));
  return {
    lang,
    image: 'support',
    picture: 'small',
    ephemeral: true,
    pages: [page({ title: title ?? t(lang, 'flow.problem'), intro: line, sections: [] })],
    buttons: row.length > 0 ? [buttonRow(...row)] : [],
  };
}

// Step 1: a choice. A select for many entries, buttons for two or three.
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
  const view = await api.me(interaction.user.id, {});
  const word = name === 'my-sites' ? 'mySites' : 'myBuilds';
  if (!view.ok) {
    if (view.reason === 'none') return replyPanel(interaction, errorSpec(lang, t(lang, `${word}.noneLine`)));
    if (view.reason === 'noKey') return replyPanel(interaction, errorSpec(lang, t(lang, 'link.notReady')));
    return replyPanel(interaction, errorSpec(lang, t(lang, `${word}.failed`)));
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

export async function startFlow(interaction, options = {}) {
  const name = String(interaction.commandName ?? '');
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
  await startList(interaction, { lang, store, api, name });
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

export async function handleFlow(interaction, { store = null, client = null } = {}) {
  const id = String(interaction.customId ?? '');
  if (!id.startsWith('flow:')) return false;
  const lang = (interaction.guildId && store?.language?.(interaction.guildId)) || config.defaultLanguage || 'en';
  const state = getState(interaction);

  if (typeof interaction.isButton === 'function' && interaction.isButton()) {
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
      await replyPanel(interaction, errorSpec(lang, t(lang, 'flow.expired'), { cancel: false }));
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
    return false;
  }

  if (typeof interaction.isStringSelectMenu === 'function' && interaction.isStringSelectMenu() && id === PICK_ID) {
    if (!state) {
      await replyPanel(interaction, errorSpec(lang, t(lang, 'flow.expired'), { cancel: false }));
      return true;
    }
    const value = String(interaction.values?.[0] ?? '');
    state.picked = value;
    setState(interaction, state);
    await updatePanel(interaction, pickedSpec(lang, { name: state.flow, value, view: state.view }));
    return true;
  }

  if (typeof interaction.isModalSubmit === 'function' && interaction.isModalSubmit()) {
    const value = String(interaction.fields?.getTextInputValue?.('value') ?? '').trim();
    if (id === `${MODAL_ID}:code`) {
      if (!/^\d{6}$/.test(value)) {
        await replyPanel(interaction, errorSpec(lang, t(lang, 'flow.link.badCode')));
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
          errorSpec(lang, t(lang, 'flow.wrongName', { thing: account }), { title: t(lang, 'flow.unlink.title') }),
        );
        return true;
      }
      dropState(interaction);
      await unlinkFlow(interaction, { lang, store });
      return true;
    }
  }

  return false;
}
