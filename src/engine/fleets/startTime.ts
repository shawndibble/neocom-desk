import { MINUTE_MS } from '../../lib/age';

export function startInPast(startsAt: number, now: number, saved?: number): boolean {
  return startsAt !== saved && startsAt < now - (now % MINUTE_MS);
}
