// Writes docs/assets/banner.png and docs/assets/icon.png.
// Usage: node scripts/make-assets.mjs [--force]

import { ensureAssets } from '../src/ui/assets.js';

const written = ensureAssets({ force: process.argv.includes('--force') });
console.log(written.length ? `wrote ${written.join(', ')}` : 'the pictures are already there');
