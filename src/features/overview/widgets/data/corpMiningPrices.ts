import { doc, getDoc } from 'firebase/firestore/lite';
import { utcDay } from '@/engine/localDay';
import { parseBookSettings } from '@/engine/corpTaxBook/bookDocs';
import {
  loadObserverFeed,
  type FeedFailure,
  type ObserverFeed,
} from '@/features/corp/taxBook/esiFeed';
import { tradeHubIdFor } from '@/features/market/hub';
import { loadUnitPricesOnDate } from '@/features/miningTax/pricing';
import { readCompressedOre } from '@/features/miningTax/oreForm';
import { MINUTE_MS } from '@/lib/age';
import { DEFAULT_TRADE_HUB, getTradeHub, type TradeHub } from '@/market/hubs';
import { getSyncFirestore } from '@/sync/firebaseApp';
import { getDocUnlessKnownMissing, NOT_FOUND_TTL_MS } from '@/sync/notFoundCache';
import { ensureSignedIn } from '@/sync/syncAuth';
import { readCorpFeed } from './corpFeedRead';
import type { CorpMiningPricesFeed } from './corpFeeds';

const SHARE_MS = MINUTE_MS;
const observerReads = new Map<string, { at: number; read: Promise<ObserverFeed | FeedFailure> }>();

export function readObserverFeedShared(
  characterId: number,
  corporationId: number,
  now: number = Date.now()
): Promise<ObserverFeed | FeedFailure> {
  const key = `${characterId}:${corporationId}`;
  const hit = observerReads.get(key);
  if (hit && now - hit.at < SHARE_MS) return hit.read;
  const read = loadObserverFeed(characterId, corporationId);
  observerReads.set(key, { at: now, read });
  read.catch(() => observerReads.delete(key));
  return read;
}

export function forgetSharedObserverReads(): void {
  observerReads.clear();
}

async function bookHub(characterId: number, corporationId: number): Promise<TradeHub | undefined> {
  try {
    await ensureSignedIn(characterId);
    const book = await getDocUnlessKnownMissing(
      `corps/${corporationId}`,
      NOT_FOUND_TTL_MS.corpBook,
      () => getDoc(doc(getSyncFirestore(characterId), 'corps', String(corporationId)))
    );
    if (book?.active !== true) return undefined;
    return getTradeHub(parseBookSettings(book).hubId);
  } catch (error) {
    console.warn(
      'Corp Tax Book hub could not be read; pricing the ledger at the market hub',
      error
    );
    return undefined;
  }
}

export async function ledgerPriceHub(
  characterId: number,
  corporationId: number,
  hasBook: boolean
): Promise<TradeHub> {
  const own = hasBook ? await bookHub(characterId, corporationId) : undefined;
  if (own) return own;
  return getTradeHub(await tradeHubIdFor(characterId, 'market')) ?? DEFAULT_TRADE_HUB;
}

export function loadCorpMiningPrices(characterId: number): Promise<CorpMiningPricesFeed> {
  const empty = { unitPrices: null, hub: null, failed: false };
  return readCorpFeed<CorpMiningPricesFeed>(characterId, {
    capability: 'canReadMiningLedger',
    empty,
    read: async ({ corporationId, can }) => {
      const age = { fetchedAt: new Date(), fromCache: false };
      const feed = await readObserverFeedShared(characterId, corporationId);
      if (feed === 'needs-reauth') return { needsReauth: true };
      if (typeof feed === 'string') return { age, body: empty };
      const typeIds = [...new Set(feed.rows.map((row) => row.typeId))];
      if (typeIds.length === 0) return { age, body: empty };
      const hub = await ledgerPriceHub(characterId, corporationId, can('canViewTaxBook'));
      try {
        const compressed = await readCompressedOre();
        const { prices } = await loadUnitPricesOnDate(typeIds, hub, utcDay(), compressed);
        const priced = new Map([...prices].filter(([, price]) => price > 0));
        return {
          age,
          body: { unitPrices: priced.size > 0 ? priced : null, hub: hub.systemName, failed: false },
        };
      } catch (error) {
        console.warn('Moon mining ledger prices could not be read', hub.id, error);
        return { age, body: { unitPrices: null, hub: hub.systemName, failed: true } };
      }
    },
  });
}
