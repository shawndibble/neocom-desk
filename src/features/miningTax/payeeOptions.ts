export function payeeOptionsWith<P extends { id: string }>(
  pickable: readonly P[],
  held: readonly P[]
): P[] {
  const listed = new Set(pickable.map((p) => p.id));
  const extra = held.filter(
    (p, i) => !listed.has(p.id) && held.findIndex((q) => q.id === p.id) === i
  );
  return extra.length > 0 ? [...pickable, ...extra] : [...pickable];
}
