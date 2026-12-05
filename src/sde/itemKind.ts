import { SHIP_CATEGORY_ID, SKILL_CATEGORY_ID } from './categories';
import { loadGroupCategories, loadTypes } from './loadSde';

export type ItemKind = 'skill' | 'ship' | 'item';

export function itemKindOfGroup(
  groupId: number | undefined,
  categories: Readonly<Record<string, number>>
): ItemKind {
  const category = groupId === undefined ? undefined : categories[String(groupId)];
  if (category === SKILL_CATEGORY_ID) return 'skill';
  if (category === SHIP_CATEGORY_ID) return 'ship';
  return 'item';
}

export async function loadItemKind(typeId: number): Promise<ItemKind> {
  try {
    const [types, categories] = await Promise.all([loadTypes(), loadGroupCategories()]);
    return itemKindOfGroup(types[String(typeId)]?.groupID, categories);
  } catch {
    return 'item';
  }
}
