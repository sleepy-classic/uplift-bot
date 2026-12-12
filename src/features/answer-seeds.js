// Piece 43: the answers that ship with the bot.
// Ten in English, ten in German, all about a website upgrade. They sit in
// DATA_DIR/answers.json on the first start, so the team has a full list from
// day one and can change or delete every line.
//
// Each line is a short question and a short answer. The matching bar stays high:
// a seed answers only a question that is close to it.

export const SEED_ANSWERS = [
  {
    lang: 'en',
    question: 'What does an upgrade include?',
    answer: 'A design pass on your page, the phone view, speed work, and one round of changes after you see it.',
  },
  {
    lang: 'en',
    question: 'How long does an upgrade take?',
    answer: 'Most upgrades take five to ten working days after we agree on the plan.',
  },
  {
    lang: 'en',
    question: 'Do I keep my domain?',
    answer: 'Yes. We work with your domain and your host. Nothing has to move.',
  },
  {
    lang: 'en',
    question: 'Can you keep my current design?',
    answer: 'Yes. We keep the parts you like and change only what holds the page back.',
  },
  {
    lang: 'en',
    question: 'What do you need from me?',
    answer: 'Three things: the link to your site, a short list of what should change, and one contact person.',
  },
  {
    lang: 'en',
    question: 'Can I pay in two steps?',
    answer: 'Yes. We split the work into two steps, and you pay after each step.',
  },
  {
    lang: 'en',
    question: 'Do you write the text?',
    answer: 'We can. Send your notes and we write short text in your voice.',
  },
  {
    lang: 'en',
    question: 'What happens after the upgrade?',
    answer: 'You get a short handover: what changed, and how to edit the text yourself.',
  },
  {
    lang: 'en',
    question: 'Is my site fast enough?',
    answer: 'We measure the page first. If it is slow, the speed work is part of the plan.',
  },
  {
    lang: 'en',
    question: 'How do we start?',
    answer: 'Open a ticket with your link. We look at the page and send a short plan.',
  },
  {
    lang: 'de',
    question: 'Was ist in einem Upgrade enthalten?',
    answer: 'Ein Durchgang über das Design, die Handy-Ansicht, die Geschwindigkeit und eine Runde Änderungen.',
  },
  {
    lang: 'de',
    question: 'Wie lange dauert ein Upgrade?',
    answer: 'Meist fünf bis zehn Werktage, sobald der Plan steht.',
  },
  {
    lang: 'de',
    question: 'Behalte ich meine Domain?',
    answer: 'Ja. Wir arbeiten mit deiner Domain und deinem Hoster. Nichts muss umziehen.',
  },
  {
    lang: 'de',
    question: 'Könnt ihr das jetzige Design behalten?',
    answer: 'Ja. Wir behalten, was dir gefällt, und ändern nur, was die Seite bremst.',
  },
  {
    lang: 'de',
    question: 'Was braucht ihr von mir?',
    answer: 'Drei Dinge: den Link zur Seite, eine kurze Liste mit Änderungen und eine Kontaktperson.',
  },
  {
    lang: 'de',
    question: 'Kann ich in zwei Schritten zahlen?',
    answer: 'Ja. Wir teilen die Arbeit in zwei Schritte, du zahlst nach jedem Schritt.',
  },
  {
    lang: 'de',
    question: 'Schreibt ihr die Texte?',
    answer: 'Ja. Schick deine Notizen, wir schreiben kurze Texte in deinem Ton.',
  },
  {
    lang: 'de',
    question: 'Was passiert nach dem Upgrade?',
    answer: 'Du bekommst eine kurze Übergabe: was sich geändert hat und wie du Texte selbst bearbeitest.',
  },
  {
    lang: 'de',
    question: 'Ist meine Seite schnell genug?',
    answer: 'Wir messen zuerst. Ist sie langsam, gehört die Geschwindigkeit zum Plan.',
  },
  {
    lang: 'de',
    question: 'Wie fangen wir an?',
    answer: 'Öffne ein Ticket mit deinem Link. Wir sehen uns die Seite an und schicken einen kurzen Plan.',
  },
];

// The seed items in the shape of answers.json. Stable ids, so a second start
// does not double them.
export function seedItems({ at = Date.now() } = {}) {
  return SEED_ANSWERS.map((item, index) => ({
    id: `seed-${index + 1}`,
    question: item.question,
    answer: item.answer,
    lang: item.lang,
    staff: 'Uplift',
    at,
    faq: false,
    seed: true,
  }));
}
