export const MAP_FILES = [
  'mapSolarSystems.jsonl',
  'mapStargates.jsonl',
  'mapRegions.jsonl',
  'mapPlanets.jsonl',
  'mapConstellations.jsonl',
  'npcStations.jsonl',
  'stationOperations.jsonl',
  'stationServices.jsonl',
];

export function mapSystems(records) {
  return records
    .map((r) => ({
      id: r._key,
      name: r.name.en,
      security: r.securityStatus ?? 0,
      regionId: r.regionID,
      constellationId: r.constellationID,
      position2D: r.position2D ?? null,
      x: r.position?.x ?? 0,
      y: r.position?.y ?? 0,
      z: r.position?.z ?? 0,
    }))
    .sort((a, b) => a.id - b.id);
}

export function mapRegions(records) {
  return records.map((r) => ({ id: r._key, name: r.name.en })).sort((a, b) => a.id - b.id);
}

export const STAR_MAP_SIZE = 10_000;

export function bakeStarMap(systems, constellationRecords, regions) {
  const drawn = systems.filter((s) => s.position2D).sort((a, b) => a.id - b.id);
  const xs = drawn.map((s) => s.position2D.x);
  const ys = drawn.map((s) => -s.position2D.y);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
  const flat = drawn.flatMap((s, i) => [
    s.id,
    Math.round(((xs[i] - x0) / span) * STAR_MAP_SIZE),
    Math.round(((ys[i] - y0) / span) * STAR_MAP_SIZE),
    s.constellationId,
  ]);
  const used = new Set(drawn.map((s) => s.constellationId));
  const constellations = {};
  for (const c of [...constellationRecords].sort((a, b) => a._key - b._key)) {
    if (used.has(c._key)) constellations[c._key] = c.name.en;
  }
  return {
    size: STAR_MAP_SIZE,
    systems: flat,
    constellations,
    regions: Object.fromEntries(regions.map((r) => [r.id, r.name])),
  };
}

const STATION_SERVICES = [
  ['clone', 'Cloning'],
  ['repair', 'Repair Facilities'],
  ['fitting', 'Fitting'],
  ['reprocessing', 'Reprocessing Plant'],
  ['insurance', 'Insurance'],
];

export function bakeStationServices(stations, operations, serviceRecords) {
  const idByName = new Map(serviceRecords.map((r) => [r.serviceName?.en, r._key]));
  const bitById = new Map(
    STATION_SERVICES.map(([, en], bit) => {
      if (!idByName.has(en)) throw new Error(`stationServices.jsonl has no "${en}" service`);
      return [idByName.get(en), 1 << bit];
    })
  );
  const maskByOperation = new Map(
    operations.map((o) => [
      o._key,
      (o.services ?? []).reduce((mask, id) => mask | (bitById.get(id) ?? 0), 0),
    ])
  );
  const flat = [];
  for (const s of [...stations].sort((a, b) => a._key - b._key)) {
    const mask = maskByOperation.get(s.operationID) ?? 0;
    if (mask) flat.push(s._key, s.solarSystemID, mask);
  }
  return { services: STATION_SERVICES.map(([key]) => key), stations: flat };
}

export function mapJumpPairs(stargates) {
  return stargates.map((g) => [g.solarSystemID, g.destination.solarSystemID]);
}

export function bakeGatePositions(stargates) {
  const bySystem = new Map();
  for (const g of stargates) {
    const p = g.position;
    if (!p) continue;
    const flat = bySystem.get(g.solarSystemID) ?? [];
    flat.push([
      g.destination.solarSystemID,
      Math.round(p.x / 1e6),
      Math.round(p.y / 1e6),
      Math.round(p.z / 1e6),
    ]);
    bySystem.set(g.solarSystemID, flat);
  }
  const out = {};
  for (const id of [...bySystem.keys()].sort((a, b) => a - b)) {
    out[id] = bySystem
      .get(id)
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .flat();
  }
  return out;
}

function flattenBySystem(records, row) {
  const bySystem = new Map();
  for (const r of [...records].sort((a, b) => a._key - b._key)) {
    const flat = bySystem.get(r.solarSystemID) ?? [];
    flat.push(...row(r));
    bySystem.set(r.solarSystemID, flat);
  }
  return Object.fromEntries([...bySystem].sort(([a], [b]) => a - b));
}

export function bakeStargates(stargates) {
  return flattenBySystem(stargates, (g) => [
    g._key,
    g.destination.solarSystemID,
    Math.round(g.position.x / 1000),
    Math.round(g.position.y / 1000),
    Math.round(g.position.z / 1000),
  ]);
}

export function bakePlanets(planets) {
  return flattenBySystem(planets, (p) => [p._key, p.typeID, p.celestialIndex]);
}

export function planetRadiiKm(planets) {
  const out = {};
  for (const p of planets) {
    if (!Number.isFinite(p.radius) || p.radius <= 0) continue;
    out[p._key] = Math.round(p.radius / 1000);
  }
  return out;
}

export const GATE_COUNT_MIN = 6_000;
export const GATE_COUNT_MAX = 20_000;

export function gatePositionProblems(gates, jumps, jitaId) {
  const problems = [];
  const count = Object.values(gates).reduce((n, flat) => n + flat.length / 4, 0);
  if (count < GATE_COUNT_MIN || count > GATE_COUNT_MAX) {
    problems.push(
      `gate count ${count} outside the plausible ${GATE_COUNT_MIN}-${GATE_COUNT_MAX} range`
    );
  }
  if (!(gates[jitaId]?.length > 0)) problems.push('Jita has no gate positions');
  let missing = 0;
  for (const [from, tos] of Object.entries(jumps)) {
    const flat = gates[from] ?? [];
    for (const to of tos) {
      let found = false;
      for (let i = 0; i < flat.length; i += 4) if (flat[i] === to) found = true;
      if (!found) missing++;
    }
  }
  if (missing > 0) problems.push(`${missing} jump graph edges have no gate position`);
  return problems;
}
