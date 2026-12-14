import { useCallback, useState } from 'react';
import { MAX_PAYOUT_ISK } from '@/engine/communities/fleetPayouts';
import { useSavedPayoutDefaults } from '@/features/fleets/fleetSettings';
import { appraisePaste } from '@/features/market/appraisalData';
import { useMarketHub } from '@/features/market/hub';
import { isValidPricePercent, useMarketPricePercent } from '@/features/market/pricePercent';
import { parsePercent } from '@/lib/parsePercent';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { TRADE_HUBS, getTradeHub, type TradeHub } from '@/market/hubs';

const DEBOUNCE_MS = 400;

export type LootBasis = 'buy' | 'sell';

export function useLootPricing(lootText: string) {
  const defaults = useSavedPayoutDefaults();
  const [basisPick, setBasis] = useState<LootBasis | null>(null);
  const basis = basisPick ?? defaults.basis;
  const [hubPick, setHubPick] = useState<TradeHub['id'] | null>(null);
  const [percentPick, setPercentPick] = useState<string | null>(null);
  const savedHub = useMarketHub((state) => state.value);
  const savedPercent = useMarketPricePercent((state) => state.value);
  useHydratedStore(useMarketHub, useMarketPricePercent);
  const hub =
    getTradeHub(hubPick ?? (defaults.hubId as TradeHub['id'] | null) ?? savedHub) ?? TRADE_HUBS[0];
  const percentText = percentPick ?? String(savedPercent);
  const percent = parsePercent(percentText) ?? NaN;
  const percentValid = isValidPricePercent(percent);

  const wanted = lootText.trim() !== '' && percentValid;
  const request = `${lootText}|${hub.id}|${percent}`;
  const [settledRequest] = useDebouncedValue(request, DEBOUNCE_MS);
  const load = useCallback(
    () => appraisePaste(lootText, hub, percent, null, { textQuantityAsOne: true }),
    [lootText, hub, percent]
  );
  const read = useKeyedLoad(wanted && settledRequest === request ? request : null, load);
  const outcome = wanted && read.status === 'ready' ? read.data : null;
  const failed = wanted && read.status === 'failed';
  const pricing = wanted && !outcome && !failed;
  const total = outcome ? outcome.appraisal.totals[basis] : 0;
  const pile = Math.min(MAX_PAYOUT_ISK, Math.floor(total));
  const unpricedRows =
    !outcome || outcome.pricesUnreachable
      ? []
      : outcome.appraisal.rows.filter(
          (row) => (basis === 'buy' ? row.buyTotal : row.sellTotal) === null
        );
  const unpriced = [...(outcome?.unmatched ?? []), ...unpricedRows].map((line) => line.name);

  return {
    hub,
    setHubPick,
    percentText,
    setPercentPick,
    percentValid,
    basis,
    setBasis,
    outcome,
    pricing,
    failed,
    pile,
    unpriced,
  };
}

export type LootPricing = ReturnType<typeof useLootPricing>;
