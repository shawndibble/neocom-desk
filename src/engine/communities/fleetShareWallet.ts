import type { WalletJournalEntry } from '@/esi/endpoints';
import { LINK_CLOCK_SLACK_MS } from './buybackContracts';
import type { FleetShare } from './fleetPayouts';

export interface ShareWalletEntry {
  journalEntryId: number;
  date: string;
}

const DONATION = 'player_donation';

function donationsSince(
  createdAt: number,
  journal: readonly WalletJournalEntry[]
): WalletJournalEntry[] {
  return journal
    .filter(
      (entry) =>
        entry.ref_type === DONATION && Date.parse(entry.date) >= createdAt - LINK_CLOCK_SLACK_MS
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

const linkOf = (entry: WalletJournalEntry): ShareWalletEntry => ({
  journalEntryId: entry.id,
  date: entry.date,
});

export function sentShareEntries(
  createdAt: number,
  shares: readonly FleetShare[],
  journal: readonly WalletJournalEntry[]
): ReadonlyMap<string, ShareWalletEntry> {
  const unused = donationsSince(createdAt, journal);
  const sent = new Map<string, ShareWalletEntry>();
  for (const share of shares) {
    if (share.characterId === null) continue;
    const at = unused.findIndex(
      (entry) => entry.second_party_id === share.characterId && entry.amount === -share.isk
    );
    if (at === -1) continue;
    sent.set(share.id, linkOf(unused[at]));
    unused.splice(at, 1);
  }
  return sent;
}

export function receivedShareEntry(
  createdAt: number,
  bossCharacterId: number | null,
  share: FleetShare,
  journal: readonly WalletJournalEntry[]
): ShareWalletEntry | null {
  if (bossCharacterId === null) return null;
  const found = donationsSince(createdAt, journal).find(
    (entry) => entry.first_party_id === bossCharacterId && entry.amount === share.isk
  );
  return found ? linkOf(found) : null;
}

export function autoTickKey(payoutId: string, shareId: string): string {
  return `${payoutId}:${shareId}`;
}

export function autoTickShareIds(
  payoutId: string,
  shares: readonly FleetShare[],
  sent: ReadonlyMap<string, ShareWalletEntry>,
  autoTicked: ReadonlySet<string>
): string[] {
  return shares
    .filter(
      (share) =>
        !share.paid && sent.has(share.id) && !autoTicked.has(autoTickKey(payoutId, share.id))
    )
    .map((share) => share.id);
}
