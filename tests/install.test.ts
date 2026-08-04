import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { parseArgs, UsageError } from '../src/cli.ts';
import { discoverHooks, installHooks } from '../src/install.ts';
import { encodeEvent, summarize, tally } from '../src/manifest.ts';

type Repo = {
  root: string;
  hooks: string;
  git: string;
};

async function makeRepo(): Promise<Repo> {
  const root = await mkdtemp(join(tmpdir(), 'hookinstall-'));
  const hooks = join(root, 'hooks');
  const git = join(root, '.git');
  await mkdir(hooks, { recursive: true });
  await mkdir(git, { recursive: true });
  return { root, hooks, git };
}

async function writeHook(dir: string, name: string, body: string): Promise<void> {
  await writeFile(join(dir, name), body, 'utf8');
}

test('discovery skips dotfiles and sample hooks', async () => {
  const repo = await makeRepo();
  await writeHook(repo.hooks, 'pre-push', '#!/bin/sh\nexit 0\n');
  await writeHook(repo.hooks, 'pre-commit', '#!/bin/sh\nexit 0\n');
  await writeHook(repo.hooks, 'pre-commit.sample', '#!/bin/sh\nexit 0\n');
  await writeHook(repo.hooks, '.hidden', '#!/bin/sh\nexit 0\n');
  const hooks = await discoverHooks(repo.hooks);
  assert.deepEqual(hooks.map((hook) => hook.name), ['pre-commit', 'pre-push']);
});

test('install copies hooks with mode 0755', async () => {
  const repo = await makeRepo();
  await writeHook(repo.hooks, 'pre-commit', '#!/bin/sh\necho checking\n');
  const hooks = await discoverHooks(repo.hooks);
  const events = await installHooks(hooks, { gitDir: repo.git, force: false, dryRun: false });
  assert.equal(events[0].kind, 'copied');
  const installed = join(repo.git, 'hooks', 'pre-commit');
  const info = await stat(installed);
  assert.equal(info.mode & 0o777, 0o755);
  const body = await readFile(installed, 'utf8');
  assert.match(body, /echo checking/);
});

test('existing hooks are skipped unless force is set', async () => {
  const repo = await makeRepo();
  await writeHook(repo.hooks, 'pre-commit', '#!/bin/sh\necho fresh\n');
  await mkdir(join(repo.git, 'hooks'), { recursive: true });
  await writeHook(join(repo.git, 'hooks'), 'pre-commit', '#!/bin/sh\necho old\n');
  const hooks = await discoverHooks(repo.hooks);
  const skipped = await installHooks(hooks, { gitDir: repo.git, force: false, dryRun: false });
  assert.equal(skipped[0].kind, 'skipped');
  const forced = await installHooks(hooks, { gitDir: repo.git, force: true, dryRun: false });
  assert.equal(forced[0].kind, 'copied');
  const body = await readFile(join(repo.git, 'hooks', 'pre-commit'), 'utf8');
  assert.match(body, /echo fresh/);
});

test('hooks without a shebang are reported as invalid', async () => {
  const repo = await makeRepo();
  await writeHook(repo.hooks, 'pre-commit', 'echo missing header\n');
  const hooks = await discoverHooks(repo.hooks);
  const events = await installHooks(hooks, { gitDir: repo.git, force: false, dryRun: false });
  assert.equal(events[0].kind, 'invalid');
});

test('dry runs report plans without writing files', async () => {
  const repo = await makeRepo();
  await writeHook(repo.hooks, 'pre-push', '#!/bin/sh\nexit 0\n');
  const hooks = await discoverHooks(repo.hooks);
  const events = await installHooks(hooks, { gitDir: repo.git, force: false, dryRun: true });
  assert.equal(events[0].kind, 'planned');
  await assert.rejects(stat(join(repo.git, 'hooks', 'pre-push')));
});

test('manifest helpers encode one JSON object per line', () => {
  const line = encodeEvent({ kind: 'skipped', hook: 'pre-commit', reason: 'target exists' });
  assert.equal(line.endsWith('\n'), true);
  assert.equal(JSON.parse(line).hook, 'pre-commit');
  const counts = tally([
    { kind: 'planned', hook: 'a', target: '/tmp/a' },
    { kind: 'copied', hook: 'b', target: '/tmp/b', mode: '755' },
  ]);
  assert.equal(counts.planned, 1);
  assert.equal(counts.copied, 1);
  assert.match(summarize([]), /0 hooks planned/);
});

test('parseArgs reads flags and rejects unknown ones', () => {
  const options = parseArgs(['hooks', '--force', '--git-dir', 'meta', '--jsonl', 'events.jsonl']);
  assert.equal(options.hooksDir, 'hooks');
  assert.equal(options.gitDir, 'meta');
  assert.equal(options.force, true);
  assert.equal(options.jsonl, 'events.jsonl');
  assert.throws(() => parseArgs(['hooks', '--nope']), UsageError);
});
