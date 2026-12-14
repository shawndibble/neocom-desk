import { DAY_MS } from '../../lib/age';

export function startTooOld(startsAt: number, now: number, saved?: number): boolean {
  return startsAt !== saved && startsAt < now - DAY_MS;
}
