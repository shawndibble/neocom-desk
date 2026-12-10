import { createLocalSetting } from '@/lib/useLocalSetting';

export const PRICE_HISTORY_DAYS_OF_STOCK_KEY = 'marketPriceHistoryDaysOfStock';

export const usePriceHistoryDaysOfStock = createLocalSetting<boolean>({
  key: PRICE_HISTORY_DAYS_OF_STOCK_KEY,
  defaultValue: false,
});
