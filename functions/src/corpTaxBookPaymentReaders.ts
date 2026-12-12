import { minerUidsOf } from './corpTaxBookClaims.js';
import { currentMinerOf, type MatchMiner } from './corpTaxBookDonationMatch.js';

export interface ReaderMiner extends MatchMiner {
  officerClaimed?: readonly number[];
  pendingConfirmation?: readonly number[];
  ownerChangedIds?: readonly number[];
}

export function paymentReaders(
  minerId: string | undefined,
  miners: readonly ReaderMiner[]
): string[] {
  if (minerId === undefined) return [];
  const current = currentMinerOf(minerId, miners);
  return minerUidsOf(
    current,
    miners.find((m) => m.id === current)
  ).sort();
}

const sameReaders = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

export function paymentReaderFixes(
  payments: readonly { id: string; minerId?: string; uids?: readonly string[] }[],
  miners: readonly ReaderMiner[]
): { id: string; uids: string[] }[] {
  return payments.flatMap((p) => {
    if (p.uids === undefined && p.minerId === undefined) return [];
    const uids = paymentReaders(p.minerId, miners);
    return p.uids !== undefined && sameReaders(p.uids, uids) ? [] : [{ id: p.id, uids }];
  });
}
