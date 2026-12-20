// English texts. Split into parts so no single file gets huge.
// Part 7 is merged key by key, so a later part can add words to an older card.
import part1 from './en.part1.js';
import part2 from './en.part2.js';
import part3 from './en.part3.js';
import part4 from './en.part4.js';
import part5 from './en.part5.js';
import part6 from './en.part6.js';
import part7 from './en.part7.js';
import part8 from './en.part8.js';
import part9 from './en.part9.js';
import part10 from './en.part10.js';
import part11 from './en.part11.js';
import part12 from './en.part12.js';
import part13 from './en.part13.js';
import part14 from './en.part14.js';
import part15 from './en.part15.js';
import part16 from './en.part16.js';
import part17 from './en.part17.js';
import part18 from './en.part18.js';
import part19 from './en.part19.js';
import part20 from './en.part20.js';
import part21 from './en.part21.js';
import part22 from './en.part22.js';
import part23 from './en.part23.js';
import part24 from './en.part24.js';
import part25 from './en.part25.js';
import part26 from './en.part26.js';
import part27 from './en.part27.js';
import part28 from './en.part28.js';
import part29 from './en.part29.js';
import part30 from './en.part30.js';
import part31 from './en.part31.js';
import part32 from './en.part32.js';
import part33 from './en.part33.js';
import part34 from './en.part34.js';
import part35 from './en.part35.js';
import part36 from './en.part36.js';
import part37 from './en.part37.js';

function merge(base, extra) {
  const out = { ...base };
  for (const [key, value] of Object.entries(extra ?? {})) {
    const current = out[key];
    out[key] =
      current && typeof current === 'object' && value && typeof value === 'object' ? merge(current, value) : value;
  }
  return out;
}

export default [part1, part2, part3, part4, part5, part6, part7, part8, part9, part10, part11, part12, part13, part14, part15, part16, part17, part18, part19, part20, part21, part22, part23, part24, part25, part26, part27, part28, part29, part30, part31, part32, part33, part34, part35, part36, part37].reduce(
  (all, part) => merge(all, part),
  {},
);
