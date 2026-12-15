import type { WalletJournalEntry } from '@/esi/endpoints';
import { LINK_CLOCK_SLACK_MS } from './buybackContracts';
import type { FleetPayout, FleetShare } from './fleetPayouts';

export interface ShareWalletEntry {
  journalEntryId: number;
  date: string;
}

export type ShareLink = ({ kind: 'journal' } & ShareWalletEntry) | { kind: 'kept' };

export interface LinkWindow {
  from: number;
  until: number;
}

type WindowPayout = Pick<FleetPayout, 'id' | 'ownerUid' | 'createdAt' | 'expiresAt'>;

const DONATION = 'player_donation';

export function linkWindow(payout: WindowPayout, payouts: readonly WindowPayout[]): LinkWindow {
  const later = payouts
    .filter((p) => p.ownerUid === payout.ownerUid && p.createdAt > payout.createdAt)
    .map((p) => p.createdAt);
  return { from: payout.createdAt, until: Math.min(payout.expiresAt, ...later) };
}

function donationsIn(
  window: LinkWindow,
  journal: readonly WalletJournalEntry[]
): WalletJournalEntry[] {
  return journal
    .filter((entry) => {
      const at = Date.parse(entry.date);
      return (
        entry.ref_type === DONATION && at >= window.from - LINK_CLOCK_SLACK_MS && at < window.until
      );
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

const entryOf = (entry: WalletJournalEntry): ShareWalletEntry => ({
  journalEntryId: entry.id,
  date: entry.date,
});

export function sentShareLinks(
  window: LinkWindow,
  bossCharacterId: number | null,
  shares: readonly Pick<FleetShare, 'id' | 'characterId' | 'isk'>[],
  journal: readonly WalletJournalEntry[]
): ReadonlyMap<string, ShareLink> {
  const unused = donationsIn(window, journal);
  const links = new Map<string, ShareLink>();
  for (const share of shares) {
    if (share.characterId === null) continue;
    if (share.characterId === bossCharacterId) {
      links.set(share.id, { kind: 'kept' });
      continue;
    }
    const at = unused.findIndex(
      (entry) => entry.second_party_id === share.characterId && entry.amount === -share.isk
    );
    if (at === -1) continue;
    links.set(share.id, { kind: 'journal', ...entryOf(unused[at]) });
    unused.splice(at, 1);
  }
  return links;
}

export function receivedShareEntry(
  window: LinkWindow,
  bossCharacterId: number | null,
  share: FleetShare,
  journal: readonly WalletJournalEntry[]
): ShareWalletEntry | null {
  if (bossCharacterId === null) return null;
  const found = donationsIn(window, journal).find(
    (entry) => entry.first_party_id === bossCharacterId && entry.amount === share.isk
  );
  return found ? entryOf(found) : null;
}

export function autoTickKey(payoutId: string, shareId: string): string {
  return `${payoutId}:${shareId}`;
}

export function autoTickShareIds(
  payoutId: string,
  shares: readonly Pick<FleetShare, 'id' | 'paid'>[],
  links: ReadonlyMap<string, ShareLink>,
  touched: ReadonlySet<string>
): string[] {
  return shares
    .filter(
      (share) => !share.paid && links.has(share.id) && !touched.has(autoTickKey(payoutId, share.id))
    )
    .map((share) => share.id);
}
