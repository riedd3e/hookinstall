import { appendFile } from 'node:fs/promises';

import { discoverHooks, installHooks } from './install.ts';
import { encodeEvent, summarize } from './manifest.ts';

export type CliOptions = {
  hooksDir: string;
  gitDir: string;
  force: boolean;
  dryRun: boolean;
  jsonl: string | null;
  quiet: boolean;
  help: boolean;
};

const USAGE = `usage: hookinstall <hooks-dir> [options]

  --git-dir <path>   repository metadata directory (default: .git)
  --force            overwrite hooks that already exist
  --dry-run          report the plan without writing files
  --jsonl <path>     append one JSON object per event to this file
  --quiet            suppress per-hook event lines and the summary
  -h, --help         print this message
`;

export class UsageError extends Error {}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    hooksDir: '',
    gitDir: '.git',
    force: false,
    dryRun: false,
    jsonl: null,
    quiet: false,
    help: false,
  };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--force') {
      options.force = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--quiet') {
      options.quiet = true;
    } else if (arg === '-h' || arg === '--help') {
      options.help = true;
    } else if (arg === '--git-dir' || arg === '--jsonl') {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('-')) {
        throw new UsageError(`${arg} needs a value`);
      }
      if (arg === '--git-dir') {
        options.gitDir = value;
      } else {
        options.jsonl = value;
      }
      index += 1;
    } else if (arg.startsWith('-')) {
      throw new UsageError(`unknown flag: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (options.help) {
    return options;
  }
  if (positional.length !== 1) {
    throw new UsageError('exactly one hooks directory is required');
  }
  options.hooksDir = positional[0];
  return options;
}

export async function run(options: CliOptions): Promise<number> {
  const hooks = await discoverHooks(options.hooksDir);
  const events = await installHooks(hooks, options);
  if (options.jsonl !== null) {
    for (const event of events) {
      await appendFile(options.jsonl, encodeEvent(event), 'utf8');
    }
  }
  if (!options.quiet) {
    for (const event of events) {
      process.stdout.write(encodeEvent(event));
    }
    process.stdout.write(`${summarize(events)}\n`);
  }
  return events.some((event) => event.kind === 'invalid') ? 1 : 0;
}

export async function main(argv: string[]): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write(`${error.message}\n\n${USAGE}`);
      return 2;
    }
    throw error;
  }
  if (options.help) {
    process.stdout.write(USAGE);
    return 0;
  }
  try {
    return await run(options);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return 1;
  }
}

if (process.argv[1] !== undefined && process.argv[1].endsWith('cli.ts')) {
  void main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
