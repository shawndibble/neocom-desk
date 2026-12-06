import { useCallback } from 'react';
import { maxMarketOrders } from '@/engine/market/orderSlots';
import { loadOrders } from '@/features/character/orders';
import { loadCorrectedSkills } from '@/features/skills/correctedSkills';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';

export interface OrderSlots {
  free: number;
  total: number;
}

export function useOrderSlots(characterId: number | null): {
  slots: OrderSlots | null;
  reload: () => void;
} {
  const load = useCallback(async (): Promise<OrderSlots | null> => {
    if (characterId === null) return null;
    const [corrected, open] = await Promise.all([
      loadCorrectedSkills(characterId, Date.now(), { skipQueueWithoutScope: true }),
      loadOrders(characterId),
    ]);
    if (!corrected.skillsResult || !open.cached) return null;
    const total = maxMarketOrders(corrected.trained);
    return { free: Math.max(0, total - open.cached.data.length), total };
  }, [characterId]);
  const key = characterId === null ? null : String(characterId);
  const loaded = useKeptLoad(useKeyedLoad(key, load), key ?? '');
  return { slots: loaded.data ?? null, reload: loaded.retry };
}
