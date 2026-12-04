import { isSameJournalTransfer } from '../../../../functions/src/corpTaxBookTransferMatch';
import { minerIdFor, type Miner } from '@/engine/corpTaxBook/charges';
import type { RunningAccountPayment } from '@/engine/corpTaxBook/minerRunningAccount';
import type { TaxPayment } from '@/engine/corpTaxBook/payments';
import type { CorpBookView } from './corpBookView';
import { bookRowTax } from './corpRows';

export interface PayerJournalEntry {
  id: number;
  characterId: number;
  refType: string;
  amount: number | undefined;
  date: string;
  secondPartyId: number | undefined;
}

export interface DonationLinkBook {
  corporationId: number;
  miners: readonly Miner[];
  accounts: readonly {
    minerId: string;
    payments: readonly Pick<TaxPayment, 'id' | 'characterId' | 'amount' | 'at'>[];
    account: {
      applications: { payments: readonly Pick<RunningAccountPayment, 'paymentId' | 'days'>[] };
    };
  }[];
  rows: readonly {
    id: string;
    corporationId: number;
    characterId: number;
    date: string;
    minerId?: string;
    tax: number;
  }[];
}

export interface BookDonationLink {
  href: string;
  date: string;
  taxOwed: number;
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
        tax: bookRowTax(r),
      })),
  }));
}

function paidDays(book: DonationLinkBook, entry: PayerJournalEntry) {
  const sent = { characterId: entry.characterId, amount: -(entry.amount ?? 0), at: entry.date };
  for (const miner of book.accounts) {
    const payment = miner.payments.find((p) => isSameJournalTransfer(p, sent));
    if (!payment) continue;
    const applied = miner.account.applications.payments.find((a) => a.paymentId === payment.id);
    return { minerId: miner.minerId, dates: new Set(applied?.days.map((d) => d.date)) };
  }
  return null;
}

export function bookDonationLinks(
  books: readonly DonationLinkBook[],
  entries: readonly PayerJournalEntry[],
  hrefOf: (rowId: string) => string
): Map<number, BookDonationLink[]> {
  const out = new Map<number, BookDonationLink[]>();
  for (const entry of entries) {
    if (entry.refType !== 'player_donation' || (entry.amount ?? 0) >= 0) continue;
    const book = books.find((b) => b.corporationId === entry.secondPartyId);
    const paid = book && paidDays(book, entry);
    if (!book || !paid) continue;
    const links = book.rows
      .filter(
        (r) =>
          paid.dates.has(r.date) &&
          (r.minerId ?? minerIdFor(r.characterId, book.miners, r.date)) === paid.minerId
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({ href: hrefOf(r.id), date: r.date, taxOwed: r.tax }));
    if (links.length > 0) out.set(entry.id, links);
  }
  return out;
}
