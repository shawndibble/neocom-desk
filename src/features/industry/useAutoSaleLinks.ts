import { useEffect } from 'react';
import { useProductionLedger } from './useProductionLedger';
import { autoLinkMarketSales } from './autoLinkSales';

export function useAutoSaleLinks(characterId: number | null): void {
  const { runs, saleLinks, orderWatches, losses } = useProductionLedger(characterId ?? 0);
  const signature = [runs, saleLinks, orderWatches, losses]
    .map((rows) => `${rows.length}/${Math.max(0, ...rows.map((r) => r.updatedAt))}`)
    .join(':');
  useEffect(() => {
    if (characterId !== null) void autoLinkMarketSales(characterId);
  }, [characterId, signature]);
}
