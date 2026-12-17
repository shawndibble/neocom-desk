export function lpCorpStationSystems(lpCorporations, npcStations, hosts = {}) {
  const storesAt = new Map();
  for (const corp of lpCorporations) {
    for (const owner of [corp.id, ...(hosts[corp.id] ?? [])]) {
      if (!storesAt.has(owner)) storesAt.set(owner, []);
      storesAt.get(owner).push(corp.id);
    }
  }
  const byCorp = new Map();
  for (const station of npcStations) {
    const stores = storesAt.get(station.ownerCorporationId);
    if (stores === undefined || !Number.isInteger(station.systemId)) continue;
    for (const corpId of stores) {
      let systems = byCorp.get(corpId);
      if (systems === undefined) byCorp.set(corpId, (systems = new Set()));
      systems.add(station.systemId);
    }
  }
  const result = {};
  for (const corpId of [...byCorp.keys()].sort((a, b) => a - b)) {
    result[corpId] = [...byCorp.get(corpId)].sort((a, b) => a - b);
  }
  return result;
}
