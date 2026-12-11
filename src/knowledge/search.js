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

// v1.27.0: a question made only of small words still asks something. These are
// the questions we know, with the words that find the page.
const INTENT = [
  ['what do you do', ['site', 'build'], 'home'],
  ['what do you offer', ['site', 'build'], 'home'],
  ['what is uplift', ['site', 'build'], 'home'],
  ['who are you', ['site', 'build'], 'home'],
  ['was machst du', ['seite', 'bauen'], 'home'],
  ['was bietet ihr an', ['seite', 'bauen'], 'home'],
  ['was ist uplift', ['seite', 'bauen'], 'home'],
  ['wer seid ihr', ['seite', 'bauen'], 'home'],
].map(([key, terms, page]) => ({ key, terms, page }));

// The question in plain words, without marks, to find its intent.
export function intentOf(text) {
  const key = String(text ?? '')
    .toLowerCase()
    .replace(/[^a-zäöüß0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return INTENT.find((entry) => entry.key === key) ?? null;
}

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
const BUILT = en.map((entry) => {
  const german = GERMAN.get(entry.id) ?? {};
  return {
    ...entry,
    tags: `${entry.tags} ${german.tags ?? ''}`,
    de: { title: german.title ?? entry.title, quote: german.quote ?? entry.quote, lines: german.lines ?? entry.lines },
  };
});
const BUILT_TAGS = new Map(BUILT.map((entry) => [entry.id, entry.tags]));

// v1.27.0: the pages the bot reads now. A live page marks itself.
export const PAGES = BUILT.map((entry) => ({ ...entry, source: 'builtin' }));

// Back to the built-in file, as shipped.
export function resetKnowledge() {
  PAGES.length = 0;
  for (const entry of BUILT) PAGES.push({ ...entry, source: 'builtin' });
  return PAGES.length;
}

// The words from the network sit on top of the built-in copy. A page the file
// does not have yet is added; a German line stays as it was written here.
export function mergeLive(pages = [], { at = Date.now() } = {}) {
  for (const page of pages) {
    const source = page.source === 'cached' ? 'cached' : 'live';
    const found = PAGES.find((entry) => entry.id === page.id);
    const tags = [BUILT_TAGS.get(page.id) ?? '', page.tags ?? ''].join(' ').trim();
    if (found) {
      found.title = page.title || found.title;
      found.quote = page.quote || found.quote;
      found.lines = page.lines?.length > 0 ? page.lines : found.lines;
      found.url = page.url || found.url;
      found.tags = tags;
    } else {
      PAGES.push({
        id: page.id,
        url: page.url,
        title: page.title,
        tags,
        quote: page.quote,
        lines: page.lines ?? [],
        de: { title: page.title, quote: page.quote, lines: page.lines ?? [] },
      });
    }
    const entry = PAGES.find((item) => item.id === page.id);
    entry.source = source;
    entry.size = Number(page.size ?? 0);
    entry.at = Number(page.at ?? at);
  }
  return PAGES;
}

// Piece 41: knowledge that is not a page of the site: the design library on
// disk and the command list. It sits on top like a live page, with its source.
export function mergeExtra(entries = [], { source = 'docs' } = {}) {
  let count = 0;
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry?.id || !entry?.title) continue;
    const de = entry.de ?? { title: entry.title, quote: entry.quote, lines: entry.lines ?? [] };
    const found = PAGES.find((item) => item.id === entry.id);
    const clean = {
      id: entry.id,
      url: entry.url ?? '',
      title: entry.title,
      tags: entry.tags ?? '',
      quote: entry.quote ?? '',
      lines: entry.lines ?? [],
      de,
      source,
      at: Number(entry.at ?? Date.now()),
    };
    if (found) Object.assign(found, clean);
    else PAGES.push(clean);
    count += 1;
  }
  return count;
}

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
  const intent = intentOf(question);
  const wanted = [...new Set([...terms(question), ...(intent?.terms ?? [])])];
  if (wanted.length === 0) return [];
  const found = [];
  for (const entry of PAGES) {
    const tagWords = new Set(entry.tags.split(/\s+/).filter(Boolean));
    const body = [entry.title, entry.quote, ...entry.lines, entry.de.title, entry.de.quote, ...entry.de.lines]
      .join(' ')
      .toLowerCase();
    let score = intent?.page === entry.id ? 6 : 0;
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
