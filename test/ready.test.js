// Piece 91: npm run ready and HOSTING.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ALL_VARS, REQUIRED_VARS, redact } from '../scripts/ready.mjs';
import { VERSION } from '../src/version.js';
import { commands } from '../src/commands/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'ready.mjs');
const PACKAGE = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

function goodEnv(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-ready-'));
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    LANG: process.env.LANG,
    TMPDIR: process.env.TMPDIR,
    DISCORD_TOKEN: 'fake-token-value-123456',
    DISCORD_APPLICATION_ID: '123456789012345678',
    DATA_DIR: dir,
    ...extra,
  };
  return { env, dir };
}

function runReady(env) {
  return spawnSync(process.execPath, [SCRIPT], { cwd: ROOT, env, encoding: 'utf8', timeout: 60_000 });
}

test('npm run ready passes with a good environment and every line is PASS or optional', () => {
  assert.equal(PACKAGE.scripts.ready, 'node scripts/ready.mjs', 'package.json has no ready script');
  const { env, dir } = goodEnv();
  try {
    const result = runReady(env);
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    const lines = result.stdout.trim().split(/\r?\n/).filter(Boolean);
    assert.ok(lines.length > 0, 'no output');
    for (const line of lines) assert.match(line, /^(PASS|optional)\b/, `unexpected line: ${line}`);
    const memory = new RegExp(
      `^PASS mem rss=\\d+(?:\\.\\d+)? heapUsed=\\d+(?:\\.\\d+)? version=${VERSION.replace(/\./g, '\\.')} commands=${commands.size}$`,
    );
    assert.match(lines.at(-1), memory, `last line is not the memory line: ${lines.at(-1)}`);
    assert.ok(
      lines.some((line) => line.startsWith('PASS ') && line.includes('permissions=1460557540470')),
      'the invite link does not carry the real permissions integer',
    );
    assert.ok(lines.some((line) => line.startsWith('PASS ') && line.includes('state file')), 'no state file check');
    assert.ok(lines.some((line) => line.startsWith('PASS ') && /data folder .* writable/.test(line)), 'no data folder check');
    assert.ok(lines.some((line) => line.startsWith('PASS ') && line.includes('language files are complete')), 'no language check');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('each required variable removed in turn exits 1 and names exactly that variable MISSING', () => {
  for (const name of REQUIRED_VARS) {
    const { env, dir } = goodEnv();
    delete env[name];
    if (name === 'DISCORD_TOKEN') delete env.DISCORD_BOT_TOKEN;
    try {
      const result = runReady(env);
      assert.equal(result.status, 1, `${name}: expected exit 1\n${result.stdout}\n${result.stderr}`);
      const lines = result.stdout.trim().split(/\r?\n/).filter(Boolean);
      const missing = lines.filter((line) => line.startsWith('MISSING '));
      assert.equal(missing.length, 1, `${name}: expected one MISSING line, got: ${missing.join(' | ')}`);
      assert.match(missing[0], new RegExp(`^MISSING ${name}\\b`), `${name}: wrong MISSING line: ${missing[0]}`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('HOSTING.md and the ready script name the same variables', () => {
  const doc = fs.readFileSync(path.join(ROOT, 'HOSTING.md'), 'utf8');
  const docNames = [...new Set([...doc.matchAll(/`([A-Z][A-Z0-9_]*)`/g)].map((match) => match[1]))].sort();
  assert.deepEqual(docNames, [...ALL_VARS].sort(), 'HOSTING.md and the ready script drifted apart');
  for (const name of REQUIRED_VARS) {
    assert.ok(docNames.includes(name), `HOSTING.md must name required variable ${name}`);
  }
});

test('the ready script never prints a secret value', () => {
  const secrets = {
    DISCORD_TOKEN: 'fake-discord-token-value-123456',
    GEMINI_API_KEY: 'fake-gemini-key-value-123456',
    UPL_BOT_KEY: 'fake-upl-bot-key-value-123456',
    SUPABASE_ANON_KEY: 'fake-supabase-anon-key-value-123456',
    UPLIFT_STATS_KEY: 'fake-stats-key-value-123456',
    GITHUB_TOKEN: 'fake-github-token-value-123456',
    ROBLOSECURITY: 'fake-cookie-value-123456',
  };
  const { env, dir } = goodEnv(secrets);
  try {
    const result = runReady(env);
    const output = `${result.stdout}\n${result.stderr}`;
    for (const [name, value] of Object.entries(secrets)) {
      assert.equal(output.includes(value), false, `${name} value leaked into the output`);
    }
    assert.ok(output.includes(env.DISCORD_APPLICATION_ID), 'the invite link should hold the public application id');
    const tokenLike = `${'A'.repeat(24)}.${'B'.repeat(6)}.${'C'.repeat(30)}`;
    assert.equal(redact(`token=${tokenLike}`, { DISCORD_TOKEN: '' }).includes(tokenLike), false, 'redact did not hide a token-like value');
    const bearerLike = `Bearer ${'x'.repeat(40)}`;
    assert.equal(redact(bearerLike, { DISCORD_TOKEN: '' }).includes('x'.repeat(40)), false, 'redact did not hide a Bearer value');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
