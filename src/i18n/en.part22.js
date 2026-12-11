// English texts, part 22 (v1.23.0): one picture with the question.
export default {
  ask: {
    picture: {
      reject: 'One picture, 8 MB at most, and only png, jpg or webp. Nothing was sent.',
      failed: 'I could not read that picture. Try again with a smaller one.',
      only: 'I can look at a customer picture and say what is on it: a page, colours, text or a broken layout. I cannot open a link inside a picture, score a page from it, or keep it. What do you want to know about it?',
      attached: 'Picture attached',
    },
  },
  release: {
    items: {
      v1230: {
        l1: '`/ask` takes one picture: png, jpg or webp, 8 MB at most. The bot reads the size and the type first and says in one line what is allowed.',
        l2: 'With a picture, the answer is about the words and the picture together. A picture with no words gets a short answer and one question.',
        l3: 'The picture is used for that one answer. Nothing writes it to disk.',
        l4: 'The card in the ticket says "Picture attached" and carries a small copy, so staff see what the member saw.',
        l5: 'The answer prompt calls the picture "a customer picture". The bot never repeats private text from a picture, and never a phone number or an email address.',
        l6: 'The command count stays 81.',
      },
    },
  },
};
