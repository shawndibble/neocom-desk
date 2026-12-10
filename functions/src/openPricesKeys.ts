export const OPEN_PRICES_R2_PREFIX = 'open-prices/';

export const NEAR_BEST_BAND = 0.1;

export function openPricesR2Key(typeId: number): string {
  return `${OPEN_PRICES_R2_PREFIX}${typeId}.json`;
}

export const OPEN_PRICES_SHARD_COUNT = 4096;

export function openPricesShardR2Key(typeId: number): string {
  return `${OPEN_PRICES_R2_PREFIX}shards/${typeId % OPEN_PRICES_SHARD_COUNT}.json`;
}
