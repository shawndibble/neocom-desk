export const VISITOR_OWNER_ID = -1;

export function ownerIdFor(activeCharacterId: number | null): number {
  return activeCharacterId ?? VISITOR_OWNER_ID;
}
