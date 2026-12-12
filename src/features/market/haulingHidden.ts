import { createLocalSetting } from '@/lib/useLocalSetting';
import { clearHaulingScanCache } from './haulingData';

export interface HiddenHaulingItem {
  typeId: number;
  name: string;
}

function parseHidden(raw: unknown): readonly HiddenHaulingItem[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.filter(
    (item): item is HiddenHaulingItem =>
      typeof item === 'object' &&
      item !== null &&
      typeof item.typeId === 'number' &&
      typeof item.name === 'string'
  );
}

export const useHaulingHidden = createLocalSetting<readonly HiddenHaulingItem[]>({
  key: 'haulingHiddenItems',
  defaultValue: [],
  parse: parseHidden,
});

export async function loadHiddenHaulingItems(): Promise<readonly HiddenHaulingItem[]> {
  await useHaulingHidden.getState().hydrate();
  return useHaulingHidden.getState().value;
}

async function update(
  change: (items: readonly HiddenHaulingItem[]) => readonly HiddenHaulingItem[]
): Promise<void> {
  await loadHiddenHaulingItems();
  const { value, setValue } = useHaulingHidden.getState();
  clearHaulingScanCache();
  await setValue(change(value));
}

export function hideHaulingItem(item: HiddenHaulingItem): Promise<void> {
  return update((items) => [...items.filter((i) => i.typeId !== item.typeId), item]);
}

export function restoreHaulingItem(typeId: number): Promise<void> {
  return update((items) => items.filter((i) => i.typeId !== typeId));
}
