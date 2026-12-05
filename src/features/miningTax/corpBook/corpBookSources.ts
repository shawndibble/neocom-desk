import { resolveNames } from '@/features/character/names';
import { loadDatedUnitPricesByHub, type DatedUnitPrices } from '@/features/miningTax/pricing';
import type { PriceScope } from '@/engine/corpTaxBook/bookPriceScope';
import {
  readCorpBooks,
  trackedCharacterCorporations,
  type CorpBooksRead,
  type LoadedCorpBook,
} from './corpBookStore';

export async function loadTrackedCorpBooks(): Promise<LoadedCorpBook[]> {
  return (await readTrackedCorpBooks()).books;
}

export function readTrackedCorpBooks(): Promise<CorpBooksRead & { unreadable: boolean }> {
  return trackedCharacterCorporations().then(
    async (characters) => ({ ...(await readCorpBooks(characters)), unreadable: false }),
    () => ({ books: [], failed: [], unreadable: true })
  );
}

export function withStoredBooks(
  read: CorpBooksRead & { unreadable: boolean },
  stored: readonly LoadedCorpBook[]
): LoadedCorpBook[] {
  if (read.unreadable) return [...stored];
  const kept = stored.filter((b) => read.failed.includes(b.corporationId));
  return [...read.books, ...kept];
}

export function loadCorpNames(books: readonly LoadedCorpBook[]): Promise<Map<number, string>> {
  return resolveNames(books.map((b) => b.corporationId)).catch(() => new Map<number, string>());
}

export async function loadBookPrices(
  books: readonly LoadedCorpBook[],
  scopes: ReadonlyMap<number, PriceScope>
): Promise<Map<number, DatedUnitPrices>> {
  const entries = await Promise.all(
    books.map(async (book) => {
      const scope = scopes.get(book.corporationId);
      if (!scope) return null;
      const { typeIds, dates } = scope;
      const prices = await loadDatedUnitPricesByHub(
        typeIds,
        [book.hubId],
        dates,
        book.oreForm === 'compressed'
      ).catch(() => null);
      return prices ? ([book.corporationId, prices] as const) : null;
    })
  );
  return new Map(entries.filter((e): e is NonNullable<typeof e> => e !== null));
}
