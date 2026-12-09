import { createLocalSetting } from '@/lib/useLocalSetting';
import type { OrderSlots } from './useOrderSlots';

export const MAX_PLANNED_SLOTS = 1000;

export interface SlotLimit {
  characterId: number;
  slots: number;
}

export const useHaulingSlotLimit = createLocalSetting<SlotLimit | null>({
  key: 'haulingSlotLimit',
  defaultValue: null,
  parse: (raw) => {
    if (raw === null || typeof raw !== 'object') return null;
    const { characterId, slots } = raw as Record<string, unknown>;
    return Number.isInteger(characterId) && parseSlotCount(slots) !== null
      ? { characterId: characterId as number, slots: slots as number }
      : null;
  },
});

export function parseSlotCount(raw: unknown): number | null {
  const text = typeof raw === 'string' ? raw.replace(/[\s,]/g, '') : null;
  const typed = text === null ? raw : text === '' ? Number.NaN : Number(text);
  return typeof typed === 'number' &&
    Number.isInteger(typed) &&
    typed >= 0 &&
    typed <= MAX_PLANNED_SLOTS
    ? typed
    : null;
}

export function plannedSlots(
  actual: OrderSlots | null,
  limit: SlotLimit | null,
  characterId: number | null
): OrderSlots | null {
  if (actual === null) return null;
  return limit !== null && limit.characterId === characterId
    ? { ...actual, free: limit.slots }
    : actual;
}

export function slotLimitAfterEdit(
  typed: number,
  actualFree: number,
  characterId: number
): SlotLimit | null {
  return typed === actualFree ? null : { characterId, slots: typed };
}
