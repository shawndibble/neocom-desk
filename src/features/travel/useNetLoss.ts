import { useCallback, useMemo } from 'react';
import { computeNetLoss, matchInsurance, type LossInsurance } from '@/engine/losses/netLoss';
import { useMutaplasmidLookup } from '@/features/abyssal/mutaplasmidData';
import { loadWalletJournal } from '@/features/character/wallet';
import { getHubPricesAt } from '@/features/market/hubPricesAtPercent';
import { DEFAULT_PRICE_PERCENT } from '@/features/market/pricePercent';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { KillmailDetail } from '@/lib/zkillboard';
import { DEFAULT_TRADE_HUB, getTradeHub, type TradeHub } from '@/market/hubs';
import { useActiveCharacter } from '@/stores/activeCharacter';

export interface LossPricing {
  hub: TradeHub;
  percent: number;
}

type Insurance =
  { state: 'loading' } | { state: 'failed' } | { state: 'done'; value: LossInsurance | null };

const JITA_PRICING: LossPricing = {
  hub: getTradeHub('jita') ?? DEFAULT_TRADE_HUB,
  percent: DEFAULT_PRICE_PERCENT,
};

export function useNetLoss(
  detail: KillmailDetail,
  zkbValue: number | null,
  pricing: LossPricing = JITA_PRICING
) {
  const { hub, percent } = pricing;
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const mutaplasmids = useMutaplasmidLookup();

  const typeKey = useMemo(() => {
    const ids = new Set([detail.victim.ship_type_id]);
    for (const item of detail.victim.items ?? []) ids.add(item.item_type_id);
    return idSetKey(ids);
  }, [detail]);

  const loadPrices = useCallback(
    () =>
      getHubPricesAt(hub, typeKey.split(',').map(Number), percent).then((aggregates) => {
        const map = new Map<number, number | null>();
        for (const [id, aggregate] of aggregates) map.set(id, aggregate?.sellMin ?? null);
        return map as ReadonlyMap<number, number | null>;
      }),
    [typeKey, hub, percent]
  );
  const pricesLoad = useKeyedLoad(`${hub.id}:${percent}:${typeKey}`, loadPrices);
  const prices = pricesLoad.data ?? null;
  const pricesFailed = pricesLoad.status === 'failed';

  const isOwnLoss =
    activeCharacterId !== null && detail.victimParty?.characterId === activeCharacterId;
  const loadPayout = useCallback(
    () =>
      loadWalletJournal(activeCharacterId ?? 0).then((result) =>
        result === null ? null : matchInsurance(result.data, Date.parse(detail.time ?? ''))
      ),
    [activeCharacterId, detail.time]
  );
  const payoutLoad = useKeyedLoad(
    isOwnLoss && activeCharacterId !== null && detail.time
      ? `${activeCharacterId}:${detail.time}`
      : null,
    loadPayout
  );
  const payout: Insurance =
    payoutLoad.status === 'ready'
      ? { state: 'done', value: payoutLoad.data }
      : payoutLoad.status === 'failed'
        ? { state: 'failed' }
        : { state: 'loading' };

  const loss =
    prices === null
      ? null
      : computeNetLoss({
          victim: detail.victim,
          prices,
          insurance: payout.state === 'done' ? payout.value : null,
          zkbValue,
          isAbyssalType: mutaplasmids?.isAbyssalType,
        });
  return { loss, pricesFailed, isOwnLoss, payout, zkbValue, pricing };
}

export type NetLossState = ReturnType<typeof useNetLoss>;
