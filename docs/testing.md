# How we test Uplift

## Rule one: a test never hardcodes the version

Import the version. Do not write a number.

```js
import { VERSION } from '../src/version.js';
assert.match(FOOTER, new RegExp(`v${VERSION.replace(/\./g, '\\.')}`));
```

`src/version.js` reads `package.json`, so a bump is one line there and nothing
else changes. A literal like `'1.31.0'` in a test means the next bump must
edit that test, and every edit has to be sent as a whole file. That is how one
cosmetic number ate three runs. Do not do it again.

The old test files still carry literals. They are left alone on purpose: each
one costs a whole-file upload to change. New tests follow the rule from the
first line.

## Rule two: no network, no Discord

Every test runs offline. A store is `createStore({ memory: true })`, an
interaction is a small object with the fields the code reads, and a fetch is a
stub passed in.

## Rule three: both languages

A card is checked in `en` and in `de`. If a key is added to one language, it is
added to the other in the same commit, and `flattenKeys` proves it.

## Rule four: answer first

A press defers or opens its modal before any slow work. A test that walks a
button checks the order of those calls, not only the final text.

## Run it

```
npm test            # the whole suite
node --test test/piece45.test.js   # one file
DRY_RUN=1 node src/index.js        # 94 commands, no login
```
