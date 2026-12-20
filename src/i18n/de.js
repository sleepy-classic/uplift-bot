// German texts. Same parts as English, key for key.
// The test compares both trees, so a missing word fails the suite.
import part1 from './de.part1.js';
import part2 from './de.part2.js';
import part3 from './de.part3.js';
import part4 from './de.part4.js';
import part5 from './de.part5.js';
import part6 from './de.part6.js';
import part7 from './de.part7.js';
import part8 from './de.part8.js';
import part9 from './de.part9.js';
import part10 from './de.part10.js';
import part11 from './de.part11.js';
import part12 from './de.part12.js';
import part13 from './de.part13.js';
import part14 from './de.part14.js';
import part15 from './de.part15.js';
import part16 from './de.part16.js';
import part17 from './de.part17.js';
import part18 from './de.part18.js';
import part19 from './de.part19.js';
import part20 from './de.part20.js';
import part21 from './de.part21.js';
import part22 from './de.part22.js';
import part23 from './de.part23.js';
import part24 from './de.part24.js';
import part25 from './de.part25.js';
import part26 from './de.part26.js';
import part27 from './de.part27.js';
import part28 from './de.part28.js';
import part29 from './de.part29.js';
import part30 from './de.part30.js';
import part31 from './de.part31.js';
import part32 from './de.part32.js';
import part33 from './de.part33.js';
import part34 from './de.part34.js';
import part35 from './de.part35.js';
import part36 from './de.part36.js';
import part37 from './de.part37.js';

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
