import { isSameJournalTransfer } from '../../../../functions/src/corpTaxBookTransferMatch';
import { minerIdFor, type Miner } from '@/engine/corpTaxBook/charges';
import type {
  DaySettlement,
  RunningAccountPayment,
} from '@/engine/corpTaxBook/minerRunningAccount';
import type { TaxPayment } from '@/engine/corpTaxBook/payments';
import type { WalletJournalEntry } from '@/esi/endpoints';
import type { CorpBookView } from './corpBookView';

export type PayerJournalEntry = Pick<
  WalletJournalEntry,
  'id' | 'ref_type' | 'amount' | 'date' | 'second_party_id'
> & { characterId: number };

export const isOutgoingDonation = (entry: Pick<WalletJournalEntry, 'ref_type' | 'amount'>) =>
  entry.ref_type === 'player_donation' && (entry.amount ?? 0) < 0;

export interface DonationLinkBook {
  corporationId: number;
  miners: readonly Miner[];
  accounts: readonly {
    minerId: string;
    payments: readonly Pick<TaxPayment, 'id' | 'characterId' | 'amount' | 'at'>[];
    account: {
      applications: { payments: readonly Pick<RunningAccountPayment, 'paymentId' | 'days'>[] };
      byDay: ReadonlyMap<string, Pick<DaySettlement, 'tax'>>;
    };
  }[];
  rows: readonly {
    id: string;
    corporationId: number;
    characterId: number;
    date: string;
    minerId?: string;
  }[];
}

export interface MiningTaxEntryLink {
  href: string;
  date: string;
  amount: number;
  dayTotal?: number;
}

export function donationLinkBooks(view: CorpBookView): DonationLinkBook[] {
  return view.books.map((b) => ({
    corporationId: b.loaded.corporationId,
    miners: b.loaded.miners,
    accounts: b.summary.miners,
    rows: view.overlay.rows
      .filter((r) => r.corporationId === b.loaded.corporationId)
      .map((r) => ({
        id: r.id,
        corporationId: r.corporationId,
        characterId: r.characterId,
        date: r.date,
        ...(r.minerId !== undefined ? { minerId: r.minerId } : {}),
      })),
  }));
}

function paidDays(book: DonationLinkBook, entry: PayerJournalEntry, claimed: Set<string>) {
  const sent = { characterId: entry.characterId, amount: -(entry.amount ?? 0), at: entry.date };
  for (const miner of book.accounts) {
    const payment = miner.payments.find(
      (p) => !claimed.has(p.id) && isSameJournalTransfer(p, sent)
    );
    if (!payment) continue;
    claimed.add(payment.id);
    const applied = miner.account.applications.payments.find((a) => a.paymentId === payment.id);
    const byDate = new Map<string, number>();
    for (const d of applied?.days ?? []) byDate.set(d.date, (byDate.get(d.date) ?? 0) + d.amount);
    return { minerId: miner.minerId, byDate, byDay: miner.account.byDay };
  }
  return null;
}

export function bookDonationLinks(
  books: readonly DonationLinkBook[],
  entries: readonly PayerJournalEntry[],
  hrefOf: (rowId: string) => string
): Map<number, MiningTaxEntryLink[]> {
  const out = new Map<number, MiningTaxEntryLink[]>();
  const claimed = new Set<string>();
  const donations = entries
    .filter(isOutgoingDonation)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  for (const entry of donations) {
    const book = books.find((b) => b.corporationId === entry.second_party_id);
    const paid = book && paidDays(book, entry, claimed);
    if (!book || !paid) continue;
    const rowsByDate = new Map<string, DonationLinkBook['rows'][number][]>();
    for (const r of book.rows) {
      if ((r.minerId ?? minerIdFor(r.characterId, book.miners, r.date)) !== paid.minerId) continue;
      rowsByDate.set(r.date, [...(rowsByDate.get(r.date) ?? []), r]);
    }
    const links = [...paid.byDate]
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([date, amount]) => {
        const day = (rowsByDate.get(date) ?? []).sort((a, b) => a.id.localeCompare(b.id));
        const shown = day.find((r) => r.characterId === entry.characterId) ?? day[0];
        if (!shown) return [];
        const dayTax = paid.byDay.get(date)?.tax;
        const part = dayTax !== undefined && Math.round(amount) < Math.round(dayTax);
        return [{ href: hrefOf(shown.id), date, amount, ...(part ? { dayTotal: dayTax } : {}) }];
      });
    if (links.length > 0) out.set(entry.id, links);
  }
  return out;
}
