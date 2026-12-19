// Move-host prep: the startup gate and the doc use the same required list.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { REQUIRED_ENV } from '../src/required-env.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function docRequiredNames() {
  const doc = fs.readFileSync(path.join(ROOT, 'MOVE-HOST.md'), 'utf8');
  const lines = doc.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === '## Required environment variables');
  assert.ok(start >= 0, 'MOVE-HOST.md has no Required environment variables section');
  const names = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^## /.test(lines[index])) break;
    const match = /^- `([A-Z][A-Z0-9_]*)`/.exec(lines[index]);
    if (match) names.push(match[1]);
  }
  return names;
}

function runStart(entry, extraEnv) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-start-'));
  try {
    return spawnSync(process.execPath, [path.join(ROOT, entry)], {
      cwd,
      env: { PATH: process.env.PATH, ...extraEnv },
      encoding: 'utf8',
      timeout: 15_000,
    });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}

test('MOVE-HOST.md lists the same required variables as the startup check', () => {
  assert.deepEqual(docRequiredNames(), REQUIRED_ENV.map((item) => item.name));
});

test('a missing required variable names itself and its purpose, then exits non-zero', () => {
  for (const entry of ['src/index.js', 'index.js']) {
    const result = runStart(entry, { DRY_RUN: '1' });
    assert.notEqual(result.status, 0, `${entry}: exit code must be non-zero`);
    const lines = result.stderr.trim().split(/\r?\n/).filter(Boolean);
    assert.equal(lines.length, 1, `${entry}: expected one clear line, got: ${result.stderr}`);
    assert.match(lines[0], /DISCORD_TOKEN/, `${entry}: variable name missing`);
    assert.match(lines[0], /login/i, `${entry}: purpose missing`);
    assert.doesNotMatch(lines[0], /\n\s+at\s+/, `${entry}: stack trace printed`);
    assert.equal(result.stdout.trim(), '', `${entry}: unexpected stdout`);
  }
});

test('a full required set starts normally in dry mode', () => {
  const values = { DISCORD_TOKEN: 'test-token', GUILD_ID: '1580588452624212041', DRY_RUN: '1' };
  const env = { DRY_RUN: '1' };
  for (const item of REQUIRED_ENV) env[item.name] = values[item.name] ?? 'test-value';
  for (const entry of ['src/index.js', 'index.js']) {
    const result = runStart(entry, env);
    assert.equal(result.status, 0, `${entry}: ${result.stderr}`);
    assert.match(result.stdout, /Dry run:/, `${entry}: dry run report missing`);
  }
});
