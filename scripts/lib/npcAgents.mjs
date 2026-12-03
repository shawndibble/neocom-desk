import { factionNames } from './certifiedPlans.mjs';

export const BASIC_AGENT_TYPE_ID = 2;

const isId = (value) => Number.isInteger(value) && value > 0;

export function bakeAgents(npcCharacters, divisionRecords) {
  const agents = [];
  for (const character of npcCharacters) {
    const { agent } = character;
    if (agent?.agentTypeID !== BASIC_AGENT_TYPE_ID) continue;
    const name = character.name?.en;
    if (
      !isId(character._key) ||
      typeof name !== 'string' ||
      name === '' ||
      !Number.isInteger(agent.level) ||
      agent.level < 1 ||
      agent.level > 5 ||
      !isId(agent.divisionID) ||
      !isId(character.corporationID) ||
      !isId(character.locationID)
    ) {
      continue;
    }
    agents.push([
      character._key,
      name,
      agent.level,
      agent.divisionID,
      character.corporationID,
      character.locationID,
      agent.isLocator ? 1 : 0,
    ]);
  }
  agents.sort((a, b) => a[4] - b[4] || a[0] - b[0]);
  const used = new Set(agents.map((row) => row[3]));
  const divisions = {};
  for (const record of divisionRecords) {
    if (used.has(record._key) && typeof record.internalName === 'string') {
      divisions[record._key] = record.internalName;
    }
  }
  return { divisions, agents };
}

export function bakeNpcCorporations(corporationRecords, factionRecords, stationRecords) {
  const corporations = [];
  for (const record of corporationRecords) {
    const name = record.name?.en;
    if (
      record.deleted ||
      !isId(record._key) ||
      typeof name !== 'string' ||
      name === '' ||
      typeof record.tickerName !== 'string'
    ) {
      continue;
    }
    const corporation = { id: record._key, name, ticker: record.tickerName };
    if (isId(record.factionID)) corporation.factionId = record.factionID;
    if (isId(record.stationID)) corporation.hqStationId = record.stationID;
    if (typeof record.taxRate === 'number' && record.taxRate > 0) {
      corporation.taxRate = record.taxRate;
    }
    corporations.push(corporation);
  }
  corporations.sort((a, b) => a.id - b.id);
  const factionByCorporation = new Map(corporations.map((c) => [c.id, c.factionId]));
  const stationsByFaction = new Map();
  for (const station of stationRecords) {
    const factionId = factionByCorporation.get(station.ownerID);
    if (factionId === undefined) continue;
    const systems = stationsByFaction.get(factionId) ?? { stations: 0, systems: new Set() };
    systems.stations++;
    systems.systems.add(station.solarSystemID);
    stationsByFaction.set(factionId, systems);
  }
  const recordById = new Map(factionRecords.map((r) => [r._key, r]));
  const factions = [...factionNames(factionRecords)]
    .map(([id, name]) => {
      const r = recordById.get(id);
      const owned = stationsByFaction.get(id);
      const faction = { id, name, description: r.description?.en ?? '' };
      if (isId(r.corporationID)) faction.corporationId = r.corporationID;
      if (isId(r.militiaCorporationID)) faction.militiaCorporationId = r.militiaCorporationID;
      if (isId(r.solarSystemID)) faction.solarSystemId = r.solarSystemID;
      return {
        ...faction,
        sizeFactor: r.sizeFactor ?? 0,
        isUnique: r.uniqueName === true,
        stationCount: owned?.stations ?? 0,
        stationSystemCount: owned?.systems.size ?? 0,
      };
    })
    .sort((a, b) => a.id - b.id);
  return { factions, corporations };
}
