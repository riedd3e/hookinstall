import { chmod, copyFile, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export type HookSource = {
  name: string;
  path: string;
  size: number;
};

export type InstallEvent =
  | { kind: 'planned'; hook: string; target: string }
  | { kind: 'copied'; hook: string; target: string; mode: string }
  | { kind: 'skipped'; hook: string; reason: string }
  | { kind: 'invalid'; hook: string; reason: string };

export type InstallOptions = {
  gitDir: string;
  force: boolean;
  dryRun: boolean;
};

export const HOOK_MODE = 0o755;
const SAMPLE_SUFFIX = '.sample';
const SHEBANG = '#!';

export async function discoverHooks(hooksDir: string): Promise<HookSource[]> {
  const root = resolve(hooksDir);
  const entries = await readdir(root, { withFileTypes: true });
  const hooks: HookSource[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.name.startsWith('.')) continue;
    if (entry.name.endsWith(SAMPLE_SUFFIX)) continue;
    const path = join(root, entry.name);
    const info = await stat(path);
    hooks.push({ name: entry.name, path, size: info.size });
  }
  return hooks.sort((left, right) => left.name.localeCompare(right.name));
}

async function hasShebang(path: string): Promise<boolean> {
  const text = await readFile(path, 'utf8');
  return text.startsWith(SHEBANG);
}

async function targetExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

export async function installHooks(
  hooks: HookSource[],
  options: InstallOptions,
): Promise<InstallEvent[]> {
  const target = resolve(options.gitDir, 'hooks');
  const events: InstallEvent[] = [];
  if (!options.dryRun) {
    await mkdir(target, { recursive: true });
  }
  for (const hook of hooks) {
    const dest = join(target, hook.name);
    if (!(await hasShebang(hook.path))) {
      events.push({ kind: 'invalid', hook: hook.name, reason: 'missing shebang line' });
      continue;
    }
    if ((await targetExists(dest)) && !options.force) {
      events.push({ kind: 'skipped', hook: hook.name, reason: 'target exists' });
      continue;
    }
    if (options.dryRun) {
      events.push({ kind: 'planned', hook: hook.name, target: dest });
      continue;
    }
    await copyFile(hook.path, dest);
    await chmod(dest, HOOK_MODE);
    events.push({ kind: 'copied', hook: hook.name, target: dest, mode: HOOK_MODE.toString(8) });
  }
  return events;
}
