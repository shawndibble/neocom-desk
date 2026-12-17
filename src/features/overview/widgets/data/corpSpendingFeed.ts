import { CorpReadFailed } from '@/features/corp/corpRead';
import { MASTER_WALLET_DIVISION } from '@/features/corp/boardData';
import { loadCorpSpending } from '@/features/corp/walletSpending';
import { readCorpFeed } from './corpFeedRead';
import type { CorpSpendingFeed } from './corpFeeds';

export function loadCorpSpendingRows(characterId: number): Promise<CorpSpendingFeed> {
  return readCorpFeed<CorpSpendingFeed>(characterId, {
    capability: 'canReadWallet',
    empty: { rows: null },
    read: async ({ corporationId }) => {
      const spending = await loadCorpSpending(characterId, corporationId, MASTER_WALLET_DIVISION);
      if (spending.needsReauth) return { needsReauth: true };
      if (spending.fetchedAt === null) throw new CorpReadFailed('spending');
      return {
        age: { fetchedAt: spending.fetchedAt, fromCache: false },
        body: { rows: spending.rows },
      };
    },
  });
}
