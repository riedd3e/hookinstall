# hookinstall

Installs versioned git hooks: scripts kept in a tracked directory are copied
into `.git/hooks` and marked executable, so hook changes go through review
instead of living only on one machine.

## Quick start

```sh
git clone https://github.com/riedd3e/hookinstall
node --experimental-strip-types src/cli.ts hooks/ --dry-run
node --experimental-strip-types src/cli.ts hooks/ --force
```

The dry run prints the plan and leaves the repository untouched.

## Flags

| Flag | Default | Meaning |
| --- | --- | --- |
| `<hooks-dir>` | required | directory holding the hook scripts |
| `--git-dir <path>` | `.git` | metadata directory to install into |
| `--force` | off | overwrite hooks that already exist |
| `--dry-run` | off | report planned copies, write nothing |
| `--jsonl <path>` | none | append one JSON object per event to this file |
| `--quiet` | off | suppress per-hook event lines and the summary |

Discovery walks the directory once and ignores dotfiles and `*.sample` files.
A hook without a `#!` first line is reported as invalid and never copied.

## Sample output

```console
$ node --experimental-strip-types src/cli.ts hooks/ --dry-run
{"kind":"planned","hook":"pre-commit","target":"/repo/.git/hooks/pre-commit"}
{"kind":"planned","hook":"pre-push","target":"/repo/.git/hooks/pre-push"}
2 hooks planned, 0 copied, 0 skipped, 0 invalid
```

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | every hook was planned, copied, or skipped |
| 1 | a hook was invalid or a copy failed |
| 2 | usage error, nothing was read |

## Tests

```sh
npm test
```

The suite runs on `node:test` against temporary directories and covers
discovery filtering, overwrite behaviour, dry runs, and JSONL encoding.
