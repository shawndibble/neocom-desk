export function pickerPayees<P extends { id: string }>(
  pickable: readonly P[],
  current: readonly P[]
): readonly P[] {
  const listed = new Set(pickable.map((p) => p.id));
  const extra = new Map(current.filter((p) => !listed.has(p.id)).map((p) => [p.id, p]));
  return extra.size > 0 ? [...pickable, ...extra.values()] : pickable;
}
