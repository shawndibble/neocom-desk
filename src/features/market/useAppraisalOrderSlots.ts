import { useCallback } from 'react';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { freeOrderSlots, maxMarketOrders } from '@/engine/market/orderSlots';
import type { EsiEndpointId } from '@/esi/registry';
import { loadOrders } from '@/features/character/orders';
import { loadCorrectedSkills } from '@/features/skills/correctedSkills';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

const ORDER_SLOT_ENDPOINTS: readonly EsiEndpointId[] = ['getCharacterOrders', 'getCharacterSkills'];

export interface OrderSlotsReadout {
  limit: number;
  open: number;
  free: number;
}

async function loadOrderSlots(characterId: number): Promise<OrderSlotsReadout | null> {
  const [orders, skills] = await Promise.all([
    loadOrders(characterId),
    loadCorrectedSkills(characterId, Date.now(), { skipQueueWithoutScope: true }),
  ]);
  if (orders.cached === null || skills.skillsResult === null) return null;
  const limit = maxMarketOrders(skills.trained);
  const open = orders.cached.data.length;
  return { limit, open, free: freeOrderSlots(limit, open) };
}

export function useAppraisalOrderSlots(
  characterId: number | null,
  paste: string
): OrderSlotsReadout | null {
  const lacks = useCharacterLacksEndpoints(characterId, ORDER_SLOT_ENDPOINTS);
  const load = useKeyedLoad(
    characterId === null || lacks ? null : `${characterId}:${paste}`,
    useCallback(() => loadOrderSlots(characterId!), [characterId])
  );
  return load.status === 'ready' ? load.data : null;
}
