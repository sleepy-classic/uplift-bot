// The one search over what we know (v1.26.0).
// No model, no network: words in, pages out. The assistant and /answer both
// use this, so one answer never says more than the pages say.
import en from './site.en.js';
import de from './site.de.js';

const STOP = new Set([
  'the', 'and', 'for', 'you', 'your', 'can', 'how', 'what', 'why', 'when', 'where', 'who', 'does', 'did',
  'are', 'was', 'were', 'have', 'has', 'with', 'from', 'this', 'that', 'there', 'here', 'about', 'please',
  'tell', 'give', 'want', 'need', 'get', 'got', 'make', 'more', 'much', 'many', 'some', 'any', 'not',
  'und', 'oder', 'ich', 'du', 'wir', 'sie', 'ist', 'sind', 'war', 'wie', 'was', 'wer', 'wo', 'wann',
  'bitte', 'habe', 'haben', 'kann', 'koennen', 'muss', 'mehr', 'auch', 'noch', 'mal', 'eine', 'einen',
  'einem', 'einer', 'das', 'der', 'die', 'den', 'dem', 'mit', 'fuer', 'von', 'auf', 'aus', 'bei', 'zum',
]);

// A small stemmer: enough for "checks/check" and "preise/preis".
export function terms(text) {
  const words = String(text ?? '')
    .toLowerCase()
    .replace(/[äöü]/g, (letter) => ({ ä: 'a', ö: 'o', ü: 'u' })[letter])
    .match(/[a-z0-9]+/g) ?? [];
  const out = new Set();
  for (const word of words) {
    if (word.length < 3 || STOP.has(word)) continue;
    out.add(word);
    if (word.endsWith('en') && word.length > 5) out.add(word.slice(0, -2));
    else if (word.endsWith('s') && word.length > 4) out.add(word.slice(0, -1));
    else if (word.endsWith('e') && word.length > 4) out.add(word.slice(0, -1));
  }
  return [...out];
}

const GERMAN = new Map(de.map((entry) => [entry.id, entry]));

// Every page once, with the English and the German words.
export const PAGES = en.map((entry) => {
  const german = GERMAN.get(entry.id) ?? {};
  return {
    ...entry,
    tags: `${entry.tags} ${german.tags ?? ''}`,
    de: { title: german.title ?? entry.title, quote: german.quote ?? entry.quote, lines: german.lines ?? entry.lines },
  };
});

export function pageById(id) {
  return PAGES.find((entry) => entry.id === String(id)) ?? null;
}

export function titleOf(entry, lang = 'en') {
  return lang === 'de' ? entry.de.title : entry.title;
}

export function quoteOf(entry, lang = 'en') {
  return lang === 'de' ? entry.de.quote : entry.quote;
}

export function linesOf(entry, lang = 'en') {
  return lang === 'de' ? entry.de.lines : entry.lines;
}

// The pages that speak about these words, best first. A page needs two hits to
// count, so one common word never pulls an answer out of the file.
export function searchKnowledge(question, { limit = 3, min = 2 } = {}) {
  const wanted = terms(question);
  if (wanted.length === 0) return [];
  const found = [];
  for (const entry of PAGES) {
    const tagWords = new Set(entry.tags.split(/\s+/).filter(Boolean));
    const body = [entry.title, entry.quote, ...entry.lines, entry.de.title, entry.de.quote, ...entry.de.lines]
      .join(' ')
      .toLowerCase();
    let score = 0;
    for (const word of wanted) {
      if (tagWords.has(word)) score += 4;
      else if (body.includes(word)) score += 1;
    }
    if (score >= min) found.push({ entry, score });
  }
  return found.sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id)).slice(0, limit);
}

// The facts of the matched pages, for the model. Plain text, one line each.
export function knowledgeFor(matches, lang = 'en') {
  if (!matches || matches.length === 0) return '';
  return matches
    .map(({ entry }) => [`${titleOf(entry, lang)}: ${entry.url}`, `Quote: "${quoteOf(entry, lang)}"`, ...linesOf(entry, lang)].join('\n'))
    .join('\n\n');
}
