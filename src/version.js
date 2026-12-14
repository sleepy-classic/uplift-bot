// v1.32.0: one source of truth for the version.
// The version lives in package.json. The code reads it from there, so a bump is
// one line in package.json and one line in package-lock.json, and nothing else.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PACKAGE = JSON.parse(readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'));

export const VERSION = String(PACKAGE.version ?? '0.0.0');
export const PACKAGE_JSON = PACKAGE;
export default VERSION;
