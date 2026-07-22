import type { InstallEvent } from './install.ts';

export type Tally = {
  planned: number;
  copied: number;
  skipped: number;
  invalid: number;
};

export function encodeEvent(event: InstallEvent): string {
  return `${JSON.stringify(event)}\n`;
}

export function tally(events: InstallEvent[]): Tally {
  const counts: Tally = { planned: 0, copied: 0, skipped: 0, invalid: 0 };
  for (const event of events) {
    counts[event.kind] += 1;
  }
  return counts;
}

export function summarize(events: InstallEvent[]): string {
  const counts = tally(events);
  return `${counts.planned} hooks planned, ${counts.copied} copied, ${counts.skipped} skipped, ${counts.invalid} invalid`;
}
