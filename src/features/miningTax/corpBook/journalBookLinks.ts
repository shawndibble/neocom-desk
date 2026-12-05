import { loadTrackedCorpBooks } from './corpBookSources';
import {
  bookDonationLinks,
  donationLinkBooks,
  type MiningTaxEntryLink,
  type PayerJournalEntry,
} from './bookDonationLinks';
import { loadSnapshotCorpBookView } from '../owedNow';
import { miningTaxEntryHref } from '../paymentDeepLink';
import { loadMoonMiningTaxSnapshot } from '../snapshot';

export async function loadJournalBookLinks(
  entries: readonly PayerJournalEntry[]
): Promise<Map<number, MiningTaxEntryLink[]>> {
  const books = await loadTrackedCorpBooks();
  const corps = new Set(books.map((b) => b.corporationId));
  const toBooks = entries.filter(
    (e) => e.second_party_id !== undefined && corps.has(e.second_party_id)
  );
  if (toBooks.length === 0) return new Map();
  const { corpView } = await loadSnapshotCorpBookView(await loadMoonMiningTaxSnapshot(), books);
  return corpView
    ? bookDonationLinks(donationLinkBooks(corpView), toBooks, miningTaxEntryHref)
    : new Map();
}
