export const DESTROYED_R2_PREFIX = 'destroyed-per-day/';
export const DESTROYED_SHARD_COUNT = 1024;

export function destroyedShardKey(typeId: number): string {
  return `${DESTROYED_R2_PREFIX}shards/${typeId % DESTROYED_SHARD_COUNT}.json`;
}
