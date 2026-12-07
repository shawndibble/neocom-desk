import type { WalletJournalEntry } from '@/esi/endpoints';
import { HOUR_MS, MINUTE_MS } from '@/lib/age';
import type { RattingWidgetData } from './data/rattingLoader';

export const RATTING_NOW = Date.UTC(2026, 11, 7, 18, 0);

const EFA = 30003892;
const TAMA = 30002813;
const KEDAMA = 30045346;
const RANCER = 30002718;

const PLANS: readonly [
  daysAgo: number,
  hour: number,
  ticks: number,
  system: number,
  perTick: number,
][] = [
  [27, 19, 9, KEDAMA, 9_100_000],
  [24, 18, 12, KEDAMA, 9_600_000],
  [21, 20, 6, RANCER, 7_400_000],
  [18, 17, 10, TAMA, 11_200_000],
  [15, 19, 8, TAMA, 10_700_000],
  [10, 18, 11, EFA, 13_800_000],
  [8, 19, 7, TAMA, 11_000_000],
  [6, 17, 13, EFA, 14_400_000],
  [4, 20, 9, EFA, 13_200_000],
  [2, 18, 10, EFA, 14_100_000],
  [1, 19, 8, EFA, 14_800_000],
];

const REASONS = ['1: 14, 2: 3', '2: 11, 4: 4', '3: 12, 1: 2'];

export function rattingJournal(taxed = true): WalletJournalEntry[] {
  const day = Math.floor(RATTING_NOW / (24 * HOUR_MS)) * 24 * HOUR_MS;
  const rows: WalletJournalEntry[] = [];
  PLANS.forEach(([daysAgo, hour, ticks, system, perTick], s) => {
    const start = day - daysAgo * 24 * HOUR_MS + hour * HOUR_MS;
    for (let i = 0; i < ticks; i += 1) {
      const gross =
        Math.round((perTick * (0.85 + (((i * 7 + s * 3) % 9) / 9) * 0.3)) / 1000) * 1000;
      const tax = taxed && system === KEDAMA ? Math.round(gross * 0.1) : 0;
      rows.push({
        id: 9_000_000 + s * 100 + i,
        date: new Date(start + i * 20 * MINUTE_MS).toISOString(),
        ref_type: 'bounty_prizes',
        description: '',
        amount: gross - tax,
        tax,
        context_id: system,
        context_id_type: 'system_id',
        reason: REASONS[(i + s) % REASONS.length],
      });
    }
  });
  rows.push({
    id: 9_090_000,
    date: new Date(day - 24 * HOUR_MS + 22 * HOUR_MS).toISOString(),
    ref_type: 'ess_escrow_transfer',
    description: '',
    amount: 24_800_000,
  });
  return rows;
}

export function rattingFeed(
  entries: readonly WalletJournalEntry[] = rattingJournal()
): RattingWidgetData {
  return {
    journals: [{ characterId: 91, entries: [...entries] }],
    needsReauth: false,
    fetchedAt: new Date(RATTING_NOW),
    fromCache: false,
    factions: new Map<number, string | null>([
      [1, 'Guristas'],
      [2, 'Serpentis'],
      [3, 'Angel Cartel'],
      [4, "Sansha's Nation"],
    ]),
    systems: new Map([
      [EFA, 'Efa'],
      [TAMA, 'Tama'],
      [KEDAMA, 'Kedama'],
      [RANCER, 'Rancer'],
    ]),
  };
}
