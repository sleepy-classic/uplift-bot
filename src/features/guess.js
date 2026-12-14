// The score quiz: show the before score, let each member guess the after
// score. One guess per member per round, closest wins, three rounds.

import { ButtonStyle, MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { S, bar, mono } from '../ui/theme.js';
import { actionButton, buildPanelPayload, buttonRow, page, section } from '../ui/panel.js';
import { card } from '../ui/embeds.js';

export const GUESS_ROUNDS = 3;
export const GUESS_MODAL = 'guess:number';
const E = MessageFlags.Ephemeral;

function pickSites(sites, random = Math.random, count = GUESS_ROUNDS) {
  const pool = (Array.isArray(sites) ? sites : []).filter(
    (site) => typeof site?.scoreBefore === 'number' && typeof site?.scoreAfter === 'number',
  );
  const list = [...pool];
  const out = [];
  while (out.length < count && list.length > 0) {
    const index = Math.min(list.length - 1, Math.floor(random() * list.length));
    out.push(list.splice(index, 1)[0]);
  }
  return out;
}

export function startGuess(store, guildId, channelId, userId, sites, random = Math.random) {
  const picks = pickSites(sites, random);
  if (picks.length === 0) return null;
  const state = {
    channelId: String(channelId),
    round: 0,
    rounds: picks.length,
    sites: picks.map((site) => ({
      host: site.host,
      title: site.title ?? site.host,
      before: site.scoreBefore,
      after: site.scoreAfter,
    })),
    guesses: {},
    wins: {},
    revealed: false,
    last: null,
    starter: String(userId),
    at: Date.now(),
  };
  store.setGuess(guildId, channelId, state);
  return state;
}

export function currentRound(state) {
  if (!state) return null;
  return state.sites?.[state.round] ?? null;
}

export function submitGuess(state, userId, value) {
  const round = currentRound(state);
  if (!state || !round) return { ok: false, reason: 'missing' };
  if (state.revealed) return { ok: false, reason: 'revealed' };
  const key = String(userId);
  if (state.guesses[key] !== undefined) return { ok: false, reason: 'once' };
  const guess = Math.round(Number(value));
  if (!Number.isFinite(guess) || guess < 0 || guess > 100) return { ok: false, reason: 'range' };
  state.guesses[key] = guess;
  return { ok: true, guess };
}

export function revealRound(state) {
  const round = currentRound(state);
  if (!state || !round || state.revealed) return null;
  const guesses = Object.entries(state.guesses ?? {}).map(([id, value]) => ({ id, value: Number(value) }));
  state.revealed = true;
  if (guesses.length === 0) {
    state.last = { after: round.after, winners: [], best: null, count: 0 };
    return state.last;
  }
  const best = Math.min(...guesses.map((entry) => Math.abs(entry.value - round.after)));
  const winners = guesses.filter((entry) => Math.abs(entry.value - round.after) === best).map((entry) => entry.id);
  for (const id of winners) state.wins[id] = Number(state.wins[id] ?? 0) + 1;
  state.last = { after: round.after, winners, best, count: guesses.length };
  return state.last;
}

export function nextRound(state) {
  if (!state) return null;
  if (state.round + 1 >= state.rounds) return null;
  state.round += 1;
  state.guesses = {};
  state.revealed = false;
  state.last = null;
  state.at = Date.now();
  return state;
}

export function guessWinner(state) {
  const table = state?.wins ?? {};
  const best = Math.max(0, ...Object.values(table).map(Number));
  if (best === 0) return { winners: [], best: 0 };
  return { winners: Object.keys(table).filter((id) => Number(table[id]) === best), best };
}

export function isFinal(state) {
  return Boolean(state) && state.round + 1 >= state.rounds && state.revealed;
}

export function guessSpec(lang, state) {
  const round = currentRound(state) ?? { host: '', title: '', before: 0, after: 0 };
  const guesses = Object.keys(state?.guesses ?? {}).length;
  const sections = [
    section(t(lang, 'guess.before'), `## ${mono(String(round.before))} ${bar(round.before, 100, 10)}\n-# ${round.host}`),
    section(t(lang, 'guess.how'), guesses === 0 ? t(lang, 'guess.first') : t(lang, 'guess.count', { count: guesses })),
  ];

  if (state?.revealed) {
    const last = state.last ?? { after: round.after, winners: [], best: null, count: 0 };
    const winners = last.winners.length > 0 ? last.winners.map((id) => `<@${id}>`).join(' ') : t(lang, 'guess.nobody');
    sections.push(
      section(
        t(lang, 'guess.answer'),
        `## ${mono(String(last.after))}\n-# ${t(lang, 'guess.winners', { winners, best: last.best ?? '-' })}`,
      ),
    );
    if (isFinal(state)) {
      const { winners: champions, best } = guessWinner(state);
      sections.push(
        section(
          t(lang, 'guess.final'),
          champions.length > 0
            ? `${S.mark} ${champions.map((id) => `<@${id}>`).join(' ')} ${t(lang, 'guess.finalWins', { count: best })}`
            : t(lang, 'guess.nobody'),
        ),
      );
    }
  }

  const buttons = [];
  const row = [];
  if (!state?.revealed) {
    row.push(actionButton(`guess:open:${state?.channelId ?? ''}`, `${S.arrow} ${t(lang, 'guess.guess')}`, ButtonStyle.Primary));
    row.push(actionButton(`guess:reveal:${state?.channelId ?? ''}`, t(lang, 'guess.reveal'), ButtonStyle.Secondary));
  } else if (!isFinal(state)) {
    row.push(actionButton(`guess:next:${state?.channelId ?? ''}`, `${t(lang, 'guess.next')} ${S.arrow}`, ButtonStyle.Primary));
  }
  if (row.length > 0) buttons.push(buttonRow(...row));

  return {
    lang,
    pages: [
      page({
        title: t(lang, 'guess.title', { round: (state?.round ?? 0) + 1, rounds: state?.rounds ?? GUESS_ROUNDS }),
        intro: t(lang, 'guess.intro'),
        sections,
      }),
    ],
    buttons,
  };
}

export function guessPayload(lang, state) {
  return buildPanelPayload(guessSpec(lang, state), 0, null);
}

export function guessModal(lang, channelId) {
  return {
    title: t(lang, 'guess.modalTitle').slice(0, 45),
    custom_id: `${GUESS_MODAL}:${channelId}`,
    components: [
      {
        type: 1,
        components: [
          {
            type: 4,
            custom_id: 'score',
            label: t(lang, 'guess.modalLabel').slice(0, 45),
            style: 1,
            min_length: 1,
            max_length: 3,
            required: true,
            placeholder: '0 - 100',
          },
        ],
      },
    ],
  };
}

// v1.30.0: the notice is one card.
export function guessNotice(lang, text) {
  return {
    embeds: [card({ lang, title: t(lang, 'guess.title'), fields: [{ name: t(lang, 'common.note'), value: String(text) }] })],
    flags: E,
  };
}

export { E as GUESS_FLAGS };
