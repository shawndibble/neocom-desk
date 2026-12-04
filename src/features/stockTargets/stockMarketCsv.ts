import type { CsvColumn, CsvTranslate } from '@/lib/csv';
import { marketNeed } from '@/engine/stockTargets/markets';
import type { StockMarketRow } from './stockTargetsData';

export function stockMarketCsvColumns(t: CsvTranslate): CsvColumn<StockMarketRow>[] {
  return [
    { header: t('stockTargets.markets.market'), value: (market) => market.name },
    { header: t('stockTargets.markets.items'), value: (market) => market.items },
    { header: t('stockTargets.markets.out'), value: (market) => market.out },
    { header: t('stockTargets.markets.low'), value: (market) => market.low },
    { header: t('stockTargets.markets.ready'), value: (market) => market.readyToList },
    {
      header: t('stockTargets.markets.toSource'),
      value: (market) => (market.unpricedShort > 0 ? undefined : market.costToFill),
    },
    {
      header: t('stockTargets.markets.need'),
      value: (market) => {
        const need = marketNeed(market);
        return need === 'stocked'
          ? t('stockTargets.need.stocked')
          : t(`stockTargets.status.${need}`);
      },
    },
  ];
}
