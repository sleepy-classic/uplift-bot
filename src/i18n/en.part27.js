// English texts, part 27 (v1.26.0): grounded answers, votes, tickets, /answer.
export default {
  help: {
    commands: {
      answer: { example: '/answer words: price wall demo' },
      unanswered: { example: '/unanswered', note: 'Staff only. The ten newest "Not quite" answers, with one button each.' },
    },
  },
  ask: {
    unknown: 'That is not in what I know, so I will not guess. I know the site pages, the price line and the commands here. Press "Open a ticket" and a person reads it.',
    next: 'Next step: ask a second question, or open a ticket. Everything I say comes from {site}.',
  },
  answer: {
    title: 'What the file says',
    intro: 'The {count} closest pages, quoted word for word. No AI was used.',
    wordsLabel: 'Your words',
  },
  unanswered: {
    title: 'Answers that did not help',
    intro: 'The last {count} questions where "Not quite" was pressed, newest first.',
    when: 'Pressed {time}',
    empty: 'No "Not quite" yet. Every answer did its job.',
    notStaff: 'Only staff see the answers that did not help.',
  },
  assistant: {
    vote: {
      yes: 'That helped',
      no: 'Not quite',
      human: 'Open a ticket',
    },
  },
  ticket: {
    priorQuestion: 'What they asked before',
    priorAnswer: 'The answer they got',
    priorMessages: 'The three last messages',
    roleMember: 'Member',
    roleAssistant: 'Uplift assistant',
  },
  release: {
    items: {
      v1260: {
        l1: '`/ask` now answers from a small local file of the site pages and the commands. Nothing else. No price, no time and no promise from anywhere else.',
        l2: 'A question the file cannot answer gets one plain line and a ticket button. The bot does not guess.',
        l3: 'Every answer ends with two buttons: "That helped" and "Not quite". One tap, counted on the server. "Not quite" offers "Open a ticket".',
        l4: 'The ticket carries what they asked before: the question, the answer and the three last messages.',
        l5: '`/unanswered` shows the ten newest "Not quite" questions for staff, each with one button. `/answer <words>` quotes the closest pages and uses no AI.',
        l6: 'Two commands are new, so the count is 83.',
      },
    },
  },
};
