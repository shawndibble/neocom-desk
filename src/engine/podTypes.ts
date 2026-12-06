export const POD_TYPE_IDS: ReadonlySet<number> = new Set([670, 33328]);

export function isPodTypeId(typeId: number | null | undefined): boolean {
  return typeId != null && POD_TYPE_IDS.has(typeId);
}
