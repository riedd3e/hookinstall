import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { run } from '../src/cli.ts';

type Fixture = {
  hooks: string;
  git: string;
  log: string;
};

async function setup(): Promise<Fixture> {
  const root = await mkdtemp(join(tmpdir(), 'hookinstall-cli-'));
  const hooks = join(root, 'hooks');
  const git = join(root, '.git');
  const log = join(root, 'events.jsonl');
  await mkdir(hooks, { recursive: true });
  await mkdir(git, { recursive: true });
  await writeFile(join(hooks, 'pre-commit'), '#!/bin/sh\nexit 0\n', 'utf8');
  return { hooks, git, log };
}

test('run appends events to the jsonl log', async () => {
  const { hooks, git, log } = await setup();
  const code = await run({
    hooksDir: hooks,
    gitDir: git,
    force: false,
    dryRun: false,
    jsonl: log,
    quiet: true,
    help: false,
  });
  assert.equal(code, 0);
  const lines = (await readFile(log, 'utf8')).trim().split('\n');
  assert.equal(lines.length, 1);
  assert.equal(JSON.parse(lines[0]).kind, 'copied');
});

test('run returns 1 when a hook is invalid', async () => {
  const { hooks, git } = await setup();
  await writeFile(join(hooks, 'pre-push'), 'echo no header\n', 'utf8');
  const code = await run({
    hooksDir: hooks,
    gitDir: git,
    force: false,
    dryRun: true,
    jsonl: null,
    quiet: true,
    help: false,
  });
  assert.equal(code, 1);
});
