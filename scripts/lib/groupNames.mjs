export function bakeGroupNames(records) {
  const out = {};
  for (const r of [...records].sort((a, b) => a._key - b._key)) {
    const name = r.name?.en;
    if (typeof name === 'string' && name !== '') out[r._key] = name;
  }
  return out;
}
