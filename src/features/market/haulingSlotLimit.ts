import { createLocalSetting } from '@/lib/useLocalSetting';
import type { OrderSlots } from './useOrderSlots';

export const useHaulingSlotLimit = createLocalSetting<number | null>({
  key: 'haulingSlotLimit',
  defaultValue: null,
  parse: (raw) => (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 ? raw : null),
});

export function plannedSlots(actual: OrderSlots | null, limit: number | null): OrderSlots | null {
  if (actual === null) return null;
  return limit === null ? actual : { ...actual, free: limit };
}

export function slotLimitAfterEdit(typed: number, actualFree: number): number | null {
  return typed === actualFree ? null : typed;
}
